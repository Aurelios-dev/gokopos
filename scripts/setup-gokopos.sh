#!/bin/bash

# Gokopos Setup Script
# This script sets up the complete Gokopos system

set -e

echo "🚀 GOKOPOS Kurulum Başlatılıyor..."
echo "================================"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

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
if [[ $EUID -eq 0 ]]; then
   print_error "Bu script root olarak çalıştırılmamalıdır!"
   exit 1
fi

# Check system requirements
check_requirements() {
    print_status "Sistem gereksinimleri kontrol ediliyor..."
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        print_error "Node.js kurulu değil. Lütfen Node.js v16+ kurun."
        exit 1
    fi
    
    NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VERSION" -lt 16 ]; then
        print_error "Node.js v16+ gerekiyor. Mevcut sürüm: $(node -v)"
        exit 1
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        print_error "npm kurulu değil!"
        exit 1
    fi
    
    # Check MongoDB
    if ! command -v mongod &> /dev/null; then
        print_warning "MongoDB kurulu değil. MongoDB'yi kurmanız gerekecek."
        echo "Ubuntu/Debian için: sudo apt install mongodb"
        echo "CentOS/RHEL için: sudo yum install mongodb-org"
        echo "macOS için: brew install mongodb-community"
    fi
    
    # Check Git
    if ! command -v git &> /dev/null; then
        print_error "Git kurulu değil!"
        exit 1
    fi
    
    print_success "Sistem gereksinimleri kontrol edildi"
}

# Install backend dependencies
install_backend() {
    print_status "Backend bağımlılıkları kuruluyor..."
    
    cd backend
    npm install
    
    # Create .env file if it doesn't exist
    if [ ! -f .env ]; then
        print_status ".env dosyası oluşturuluyor..."
        cp .env.example .env
        print_warning "Lütfen backend/.env dosyasını düzenleyerek gerekli ayarları yapın!"
    fi
    
    cd ..
    print_success "Backend bağımlılıkları kuruldu"
}

# Install frontend dependencies
install_frontend() {
    print_status "Frontend bağımlılıkları kuruluyor..."
    
    cd frontend
    npm install
    
    # Install Tailwind CSS dependencies
    npm install -D tailwindcss postcss autoprefixer @tailwindcss/forms @tailwindcss/typography
    npx tailwindcss init -p
    
    cd ..
    print_success "Frontend bağımlılıkları kuruldu"
}

# Setup MongoDB
setup_mongodb() {
    print_status "MongoDB ayarlanıyor..."
    
    # Create MongoDB data directory
    sudo mkdir -p /data/db
    sudo chown -R $USER:$USER /data/db
    
    # Start MongoDB if not running
    if ! pgrep -x "mongod" > /dev/null; then
        print_status "MongoDB başlatılıyor..."
        mongod --dbpath /data/db --fork --logpath /var/log/mongodb.log || true
    fi
    
    print_success "MongoDB ayarlandı"
}

# Create systemd service
create_systemd_service() {
    print_status "Systemd servisi oluşturuluyor..."
    
    sudo tee /etc/systemd/system/gokopos.service > /dev/null <<EOF
[Unit]
Description=Gokopos Restaurant Order Automation
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$(pwd)/backend
Environment=NODE_ENV=production
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

    sudo systemctl daemon-reload
    sudo systemctl enable gokopos
    
    print_success "Systemd servisi oluşturuldu"
}

# Setup PM2 (alternative to systemd)
setup_pm2() {
    print_status "PM2 ayarlanıyor..."
    
    # Install PM2 globally
    npm install -g pm2
    
    # Create PM2 ecosystem file
    cd backend
    cat > ecosystem.config.js <<EOF
module.exports = {
  apps: [{
    name: 'gokopos-backend',
    script: 'server.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    error_file: '../logs/err.log',
    out_file: '../logs/out.log',
    log_file: '../logs/combined.log',
    time: true
  }]
};
EOF
    
    # Start application with PM2
    pm2 start ecosystem.config.js
    pm2 save
    pm2 startup
    
    cd ..
    print_success "PM2 ayarlandı"
}

# Setup Nginx reverse proxy
setup_nginx() {
    print_status "Nginx reverse proxy ayarlanıyor..."
    
    sudo tee /etc/nginx/sites-available/gokopos > /dev/null <<EOF
server {
    listen 80;
    server_name localhost;

    # Frontend
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }

    # Socket.IO
    location /socket.io/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

    sudo ln -sf /etc/nginx/sites-available/gokopos /etc/nginx/sites-enabled/
    sudo nginx -t && sudo systemctl reload nginx
    
    print_success "Nginx ayarlandı"
}

# Create logs directory
create_logs() {
    print_status "Log dizinleri oluşturuluyor..."
    
    mkdir -p logs
    mkdir -p backend/logs
    
    print_success "Log dizinleri oluşturuldu"
}

# Create startup scripts
create_startup_scripts() {
    print_status "Başlangıç scriptleri oluşturuluyor..."
    
    # Start script
    cat > start.sh <<'EOF'
#!/bin/bash
echo "🚀 Gokopos Başlatılıyor..."

# Start backend
cd backend
npm start &
BACKEND_PID=$!

# Start frontend
cd ../frontend
npm start &
FRONTEND_PID=$!

echo "Backend PID: $BACKEND_PID"
echo "Frontend PID: $FRONTEND_PID"
echo "Gokopos başlatıldı!"
echo "Frontend: http://localhost:3000"
echo "Backend: http://localhost:5000"

# Wait for user input to stop
echo "Durdurmak için Enter'a basın..."
read

# Kill processes
kill $BACKEND_PID $FRONTEND_PID
echo "Gokopos durduruldu."
EOF

    # Stop script
    cat > stop.sh <<'EOF'
#!/bin/bash
echo "🛑 Gokopos Durduruluyor..."

# Kill Node.js processes
pkill -f "node server.js"
pkill -f "react-scripts start"

echo "Gokopos durduruldu."
EOF

    # Development script
    cat > dev.sh <<'EOF'
#!/bin/bash
echo "🛠️ Gokopos Development Modu"

# Start backend in background
cd backend
npm run dev &
BACKEND_PID=$!

# Wait a bit for backend to start
sleep 5

# Start frontend
cd ../frontend
npm start &
FRONTEND_PID=$!

echo "Development modu başlatıldı!"
echo "Frontend: http://localhost:3000"
echo "Backend: http://localhost:5000"
echo "Durdurmak için Ctrl+C kullanın"

# Wait for processes
wait $BACKEND_PID $FRONTEND_PID
EOF

    chmod +x start.sh stop.sh dev.sh
    
    print_success "Başlangıç scriptleri oluşturuldu"
}

# Main installation function
main() {
    echo "Gokopos kurulumuna başlamak istiyor musunuz? (y/N)"
    read -r response
    
    if [[ ! "$response" =~ ^[Yy]$ ]]; then
        echo "Kurulum iptal edildi."
        exit 0
    fi
    
    check_requirements
    create_logs
    install_backend
    install_frontend
    setup_mongodb
    create_startup_scripts
    
    # Ask for process manager
    echo ""
    echo "Process manager seçin:"
    echo "1) PM2 (Önerilen)"
    echo "2) Systemd"
    echo "3) Hiçbiri (Manuel)"
    read -p "Seçiminiz (1-3): " -n 1 -r
    echo ""
    
    case $REPLY in
        1)
            setup_pm2
            ;;
        2)
            create_systemd_service
            ;;
        3)
            print_warning "Process manager kurulmadı. Uygulamayı manuel olarak çalıştırmanız gerekecek."
            ;;
        *)
            print_warning "Geçersiz seçim, PM2 kuruluyor."
            setup_pm2
            ;;
    esac
    
    # Ask for Nginx
    echo ""
    read -p "Nginx reverse proxy kurulacak mı? (y/N): " -n 1 -r
    echo ""
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        setup_nginx
    fi
    
    print_success "🎉 Gokopos kurulumu tamamlandı!"
    echo ""
    echo "Sonraki adımlar:"
    echo "1. backend/.env dosyasını düzenleyin"
    echo "2. MongoDB'yi başlatın: sudo systemctl start mongod"
    echo "3. Uygulamayı başlatın: ./start.sh"
    echo ""
    echo "Erişim adresleri:"
    echo "- Frontend: http://localhost:3000"
    echo "- Backend API: http://localhost:5000"
    echo "- API Dokümantasyonu: http://localhost:5000/api/health"
}

# Run main function
main "$@"
