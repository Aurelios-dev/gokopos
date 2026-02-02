#!/bin/bash

# Gokopos Ubuntu Deployment Script
# This script deploys Gokopos on Ubuntu servers

set -e

echo "🚀 GOKOPOS Ubuntu Deployment"
echo "============================"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
APP_NAME="gokopos"
APP_DIR="/var/www/$APP_NAME"
APP_USER="www-data"
NODE_VERSION="18"
PORT="5000"

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if running as root
if [[ $EUID -ne 0 ]]; then
   print_error "Bu script root olarak çalıştırılmalıdır!"
   exit 1
fi

# Update system
update_system() {
    print_status "Sistem güncelleniyor..."
    apt update && apt upgrade -y
    print_success "Sistem güncellendi"
}

# Install dependencies
install_dependencies() {
    print_status "Sistem bağımlılıkları kuruluyor..."
    
    # Install Node.js
    print_status "Node.js kuruluyor..."
    curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | bash -
    apt-get install -y nodejs
    
    # Install MongoDB
    print_status "MongoDB kuruluyor..."
    wget -qO - https://www.mongodb.org/static/pgp/server-7.0.asc | apt-key add -
    echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu focal/mongodb-org/7.0 multiverse" | tee /etc/apt/sources.list.d/mongodb-org-7.0.list
    apt-get update
    apt-get install -y mongodb-org
    
    # Install Nginx
    print_status "Nginx kuruluyor..."
    apt-get install -y nginx
    
    # Install PM2
    print_status "PM2 kuruluyor..."
    npm install -g pm2
    
    # Install other dependencies
    apt-get install -y git curl wget build-essential
    
    print_success "Bağımlılıklar kuruldu"
}

# Setup application directory
setup_app_directory() {
    print_status "Uygulama dizini ayarlanıyor..."
    
    # Create application directory
    mkdir -p $APP_DIR
    
    # Set permissions
    chown -R $APP_USER:$APP_USER $APP_DIR
    
    print_success "Uygulama dizini ayarlandı"
}

# Clone or update application
setup_application() {
    print_status "Uygulama kuruluyor..."
    
    # If this is a fresh deployment, clone the repository
    if [ ! -d "$APP_DIR/.git" ]; then
        print_status "Uygulama klonlanıyor..."
        # Note: Replace with your actual repository URL
        git clone https://github.com/your-username/gokopos.git $APP_DIR
    else
        print_status "Uygulama güncelleniyor..."
        cd $APP_DIR
        git pull origin main
    fi
    
    # Set permissions
    chown -R $APP_USER:$APP_USER $APP_DIR
    
    print_success "Uygulama kuruldu"
}

# Install application dependencies
install_app_dependencies() {
    print_status "Uygulama bağımlılıkları kuruluyor..."
    
    # Backend dependencies
    cd $APP_DIR/backend
    sudo -u $APP_USER npm install --production
    
    # Frontend dependencies and build
    cd $APP_DIR/frontend
    sudo -u $APP_USER npm install
    sudo -u $APP_USER npm run build
    
    print_success "Uygulama bağımlılıkları kuruldu"
}

# Setup environment files
setup_environment() {
    print_status "Environment dosyaları ayarlanıyor..."
    
    # Backend .env file
    if [ ! -f "$APP_DIR/backend/.env" ]; then
        cp $APP_DIR/backend/.env.example $APP_DIR/backend/.env
        
        # Generate random JWT secret
        JWT_SECRET=$(openssl rand -base64 32)
        sed -i "s/your_super_secret_jwt_key_here/$JWT_SECRET/g" $APP_DIR/backend/.env
        
        print_warning "Lütfen $APP_DIR/backend/.env dosyasını düzenleyerek gerekli ayarları yapın!"
    fi
    
    # Set permissions
    chown $APP_USER:$APP_USER $APP_DIR/backend/.env
    chmod 600 $APP_DIR/backend/.env
    
    print_success "Environment dosyaları ayarlandı"
}

# Setup MongoDB
setup_mongodb() {
    print_status "MongoDB ayarlanıyor..."
    
    # Start MongoDB
    systemctl start mongod
    systemctl enable mongod
    
    # Create application database user (optional)
    # mongo admin --eval "db.createUser({user: 'gokopos', pwd: 'your_password', roles: [{role: 'readWrite', db: 'gokopos'}]})"
    
    print_success "MongoDB ayarlandı"
}

# Setup PM2
setup_pm2() {
    print_status "PM2 ayarlanıyor..."
    
    # Create PM2 ecosystem file
    sudo -u $APP_USER tee $APP_DIR/backend/ecosystem.config.js > /dev/null <<EOF
module.exports = {
  apps: [{
    name: 'gokopos-backend',
    script: 'server.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: $PORT
    },
    error_file: '../logs/err.log',
    out_file: '../logs/out.log',
    log_file: '../logs/combined.log',
    time: true,
    max_memory_restart: '1G',
    node_args: '--max_old_space_size=1024'
  }]
};
EOF

    # Create logs directory
    mkdir -p $APP_DIR/logs
    chown -R $APP_USER:$APP_USER $APP_DIR/logs

    # Start application with PM2
    cd $APP_DIR/backend
    sudo -u $APP_USER pm2 start ecosystem.config.js
    sudo -u $APP_USER pm2 save
    sudo -u $APP_USER pm2 startup
    
    print_success "PM2 ayarlandı"
}

# Setup Nginx
setup_nginx() {
    print_status "Nginx ayarlanıyor..."
    
    # Remove default site
    rm -f /etc/nginx/sites-enabled/default
    
    # Create Nginx configuration
    tee /etc/nginx/sites-available/$APP_NAME > /dev/null <<EOF
server {
    listen 80;
    server_name _;
    root $APP_DIR/frontend/build;
    index index.html;

    # Frontend static files
    location / {
        try_files \$uri \$uri/ /index.html;
        
        # Cache static assets
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        
        # Timeout settings
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Socket.IO
    location /socket.io/ {
        proxy_pass http://localhost:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer-when-downgrade" always;
    add_header Content-Security-Policy "default-src 'self' http: https: data: blob: 'unsafe-inline'" always;

    # Gzip compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_proxied expired no-cache no-store private must-revalidate auth;
    gzip_types text/plain text/css text/xml text/javascript application/x-javascript application/xml+rss application/javascript;
}
EOF

    # Enable site
    ln -sf /etc/nginx/sites-available/$APP_NAME /etc/nginx/sites-enabled/
    
    # Test and reload Nginx
    nginx -t
    systemctl reload nginx
    
    print_success "Nginx ayarlandı"
}

# Setup SSL with Let's Encrypt (optional)
setup_ssl() {
    echo ""
    read -p "SSL sertifikası kurulacak mı? (Let's Encrypt) (y/N): " -n 1 -r
    echo ""
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_status "SSL sertifikası kuruluyor..."
        
        # Install Certbot
        apt-get install -y certbot python3-certbot-nginx
        
        # Get SSL certificate
        read -p "Domain adını girin: " domain_name
        certbot --nginx -d $domain_name --non-interactive --agree-tos --email admin@$domain_name
        
        # Setup auto-renewal
        echo "0 12 * * * /usr/bin/certbot renew --quiet" | crontab -
        
        print_success "SSL sertifikası kuruldu"
    fi
}

# Setup firewall
setup_firewall() {
    print_status "Güvenlik duvarı ayarlanıyor..."
    
    # Allow SSH
    ufw allow OpenSSH
    
    # Allow HTTP/HTTPS
    ufw allow 'Nginx Full'
    
    # Enable firewall
    ufw --force enable
    
    print_success "Güvenlik duvarı ayarlandı"
}

# Setup monitoring
setup_monitoring() {
    print_status "İzleme ayarlanıyor..."
    
    # Create monitoring script
    tee /usr/local/bin/gokopos-monitor.sh > /dev/null <<'EOF'
#!/bin/bash
# Gokopos monitoring script

APP_NAME="gokopos"
LOG_FILE="/var/log/$APP_NAME-monitor.log"

# Check if PM2 process is running
if ! pm2 list | grep -q "$APP_NAME-backend.*online"; then
    echo "$(date): $APP_NAME backend is down, restarting..." >> $LOG_FILE
    pm2 restart $APP_NAME-backend
fi

# Check MongoDB
if ! systemctl is-active --quiet mongod; then
    echo "$(date): MongoDB is down, starting..." >> $LOG_FILE
    systemctl start mongod
fi

# Check Nginx
if ! systemctl is-active --quiet nginx; then
    echo "$(date): Nginx is down, starting..." >> $LOG_FILE
    systemctl start nginx
fi
EOF

    chmod +x /usr/local/bin/gokopos-monitor.sh
    
    # Add to crontab
    echo "*/5 * * * * /usr/local/bin/gokopos-monitor.sh" | crontab -
    
    print_success "İzleme ayarlandı"
}

# Create backup script
create_backup_script() {
    print_status "Yedekleme script'i oluşturuluyor..."
    
    tee /usr/local/bin/gokopos-backup.sh > /dev/null <<EOF
#!/bin/bash
# Gokopos backup script

APP_NAME="gokopos"
APP_DIR="/var/www/$APP_NAME"
BACKUP_DIR="/var/backups/$APP_NAME"
DATE=\$(date +%Y%m%d_%H%M%S)

# Create backup directory
mkdir -p \$BACKUP_DIR

# Backup MongoDB
mongodump --db gokopos --out \$BACKUP_DIR/mongodb_\$DATE

# Backup application files
tar -czf \$BACKUP_DIR/app_\$DATE.tar.gz -C \$APP_DIR .

# Keep only last 7 days of backups
find \$BACKUP_DIR -name "*.tar.gz" -mtime +7 -delete
find \$BACKUP_DIR -name "mongodb_*" -mtime +7 -exec rm -rf {} +

echo "Backup completed: \$DATE"
EOF

    chmod +x /usr/local/bin/gokopos-backup.sh
    
    # Add to crontab (daily at 2 AM)
    echo "0 2 * * * /usr/local/bin/gokopos-backup.sh" | crontab -
    
    print_success "Yedekleme script'i oluşturuldu"
}

# Main deployment function
main() {
    echo "Gokopos Ubuntu deployment başlatılıyor..."
    echo "Bu işlem sunucuyu yapılandıracaktır."
    echo ""
    read -p "Devam etmek istiyor musunuz? (y/N): " -n 1 -r
    echo ""
    
    if [[ ! "$REPLY" =~ ^[Yy]$ ]]; then
        echo "Deployment iptal edildi."
        exit 0
    fi
    
    update_system
    install_dependencies
    setup_app_directory
    setup_application
    install_app_dependencies
    setup_environment
    setup_mongodb
    setup_pm2
    setup_nginx
    setup_ssl
    setup_firewall
    setup_monitoring
    create_backup_script
    
    print_success "🎉 Gokopos deployment tamamlandı!"
    echo ""
    echo "Uygulama bilgileri:"
    echo "- Uygulama dizini: $APP_DIR"
    echo "- Frontend URL: http://your-domain"
    echo "- Backend API: http://your-domain/api"
    echo "- PM2 durum: pm2 status"
    echo "- Loglar: $APP_DIR/logs/"
    echo ""
    echo "Önemli komutlar:"
    echo "- Uygulamayı yeniden başlat: pm2 restart gokopos-backend"
    echo "- Logları görüntüle: pm2 logs gokopos-backend"
    echo "- Nginx yeniden başlat: systemctl restart nginx"
    echo "- MongoDB durumu: systemctl status mongod"
}

# Run main function
main "$@"
