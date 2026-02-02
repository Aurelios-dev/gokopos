@echo off
echo 🏗️ GOKOPOS Production Build
echo =============================

echo.
echo Building Gokopos for production deployment...
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js is not installed. Please install Node.js v16+ first.
    pause
    exit /b 1
)

echo ✅ Node.js found
echo.

REM Clean previous builds
echo Cleaning previous builds...
if exist backend\dist rmdir /s /q backend\dist
if exist frontend\build rmdir /s /q frontend\build
echo ✅ Previous builds cleaned
echo.

REM Install production dependencies
echo Installing production dependencies...
cd backend
call npm ci --only=production
if %errorlevel% neq 0 (
    echo ❌ Backend dependency installation failed
    pause
    exit /b 1
)
cd ..

cd frontend
call npm ci
if %errorlevel% neq 0 (
    echo ❌ Frontend dependency installation failed
    pause
    exit /b 1
)
cd ..

echo ✅ Dependencies installed
echo.

REM Build frontend
echo Building frontend...
cd frontend
set NODE_ENV=production
call npm run build
if %errorlevel% neq 0 (
    echo ❌ Frontend build failed
    pause
    exit /b 1
)
cd ..

echo ✅ Frontend built successfully
echo.

REM Create production directory structure
echo Creating production package...
if not exist dist mkdir dist
if not exist dist\backend mkdir dist\backend
if not exist dist\frontend mkdir dist\frontend
if not exist dist\scripts mkdir dist\scripts
if not exist dist\docs mkdir dist\docs

REM Copy backend files
echo Copying backend files...
xcopy backend\*.js dist\backend\ /E /I /Y
xcopy backend\*.json dist\backend\ /E /I /Y
xcopy backend\models dist\backend\models\ /E /I /Y
xcopy backend\routes dist\backend\routes\ /E /I /Y
xcopy backend\services dist\backend\services\ /E /I /Y
xcopy backend\utils dist\backend\utils\ /E /I /Y
xcopy backend\middleware dist\backend\middleware\ /E /I /Y
if exist backend\.env.example copy backend\.env.example dist\backend\

REM Copy frontend build
echo Copying frontend build...
xcopy frontend\build\* dist\frontend\ /E /I /Y

REM Copy scripts
echo Copying scripts...
xcopy scripts\*.sh dist\scripts\ /E /I /Y
xcopy scripts\*.bat dist\scripts\ /E /I /Y

REM Copy documentation
echo Copying documentation...
copy README.md dist\
copy docs\* dist\docs\ /E /I /Y 2>nul

REM Create production startup script
echo Creating production startup script...
echo @echo off > dist\start.bat
echo echo 🚀 Starting Gokopos Production Server >> dist\start.bat
echo echo. >> dist\start.bat
echo cd backend >> dist\start.bat
echo set NODE_ENV=production >> dist\start.bat
echo node server.js >> dist\start.bat

REM Create production .env template
echo Creating production .env template...
echo # GOKOPOS Production Configuration > dist\backend\.env.production
echo NODE_ENV=production >> dist\backend\.env.production
echo PORT=5000 >> dist\backend\.env.production
echo MONGODB_URI=mongodb://localhost:27017/gokopos >> dist\backend\.env.production
echo JWT_SECRET=CHANGE_THIS_TO_A_SECURE_SECRET_KEY >> dist\backend\.env.production
echo TWILIO_ACCOUNT_SID=your_twilio_account_sid >> dist\backend\.env.production
echo TWILIO_AUTH_TOKEN=your_twilio_auth_token >> dist\backend\.env.production
echo TWILIO_FROM_NUMBER=+1234567890 >> dist\backend\.env.production
echo SMS_RECIPIENTS=+905441551260 >> dist\backend\.env.production
echo PRINTER_TYPE=epson >> dist\backend\.env.production
echo PRINTER_INTERFACE=usb >> dist\backend\.env.production
echo PRINTER_NAME=TM-T88V >> dist\backend\.env.production

REM Create deployment package
echo Creating deployment package...
cd dist
if exist ..\gokopos-production.zip del ..\gokopos-production.zip
powershell -command "Compress-Archive -Path * -DestinationPath ..\gokopos-production.zip"
cd ..

echo ✅ Production package created: gokopos-production.zip
echo.

REM Display build summary
echo 🎉 Production build completed successfully!
echo.
echo 📦 Build Summary:
echo - Backend: Built and ready for deployment
echo - Frontend: Optimized and built
echo - Package: gokopos-production.zip
echo.
echo 📁 Production directory: dist\
echo.
echo 🚀 Deployment Instructions:
echo 1. Extract gokopos-production.zip to your server
echo 2. Configure backend\.env.production with your settings
echo 3. Install dependencies: npm install --production
echo 4. Start MongoDB service
echo 5. Run: start.bat
echo.
echo 🔧 Configuration Required:
echo - Edit backend\.env.production with your database and service credentials
echo - Ensure MongoDB is installed and running
echo - Configure firewall to allow port 5000
echo - Set up reverse proxy (nginx/apache) for production
echo.
echo 📊 Production URLs:
echo - Backend API: http://your-server:5000
echo - Health Check: http://your-server:5000/api/health
echo.

echo Press any key to open the dist folder...
pause >nul
explorer dist

echo.
echo 🏪 Gokopos production build is ready!
echo.
