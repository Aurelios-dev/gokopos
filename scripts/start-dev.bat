@echo off
echo 🚀 GOKOPOS Development Mode
echo ==========================

echo.
echo Checking prerequisites...

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js is not installed. Please install Node.js v16+ first.
    pause
    exit /b 1
)

REM Check if MongoDB is running
sc query MongoDB >nul 2>&1
if %errorlevel% neq 0 (
    echo ⚠️ MongoDB service not found. Please make sure MongoDB is installed and running.
    echo You can start MongoDB with: net start MongoDB
    pause
    exit /b 1
)

echo ✅ Prerequisites checked
echo.

REM Set environment variables
set NODE_ENV=development
set PORT=5000

echo 📦 Installing dependencies...
echo.

REM Install backend dependencies
echo Installing backend dependencies...
cd backend
call npm install
if %errorlevel% neq 0 (
    echo ❌ Backend dependency installation failed
    pause
    exit /b 1
)

REM Create .env file if it doesn't exist
if not exist .env (
    echo Creating .env file...
    copy .env.example .env
    echo ⚠️ Please edit backend\.env file with your configuration
)

cd ..

REM Install frontend dependencies
echo Installing frontend dependencies...
cd frontend
call npm install
if %errorlevel% neq 0 (
    echo ❌ Frontend dependency installation failed
    pause
    exit /b 1
)

REM Install Tailwind CSS if not already installed
if not exist node_modules\tailwindcss (
    echo Installing Tailwind CSS...
    call npm install -D tailwindcss postcss autoprefixer @tailwindcss/forms @tailwindcss/typography
    call npx tailwindcss init -p
)

cd ..

echo ✅ Dependencies installed
echo.

echo 🚀 Starting development servers...
echo.

REM Start backend in new window
echo Starting backend server...
start "Gokopos Backend" cmd /k "cd backend && npm run dev"

REM Wait a moment for backend to start
timeout /t 3 /nobreak >nul

REM Start frontend in new window
echo Starting frontend server...
start "Gokopos Frontend" cmd /k "cd frontend && npm start"

echo.
echo 🎉 Gokopos development mode started!
echo.
echo 📱 Frontend: http://localhost:3000
echo 🔧 Backend API: http://localhost:5000
echo 📊 Health Check: http://localhost:5000/api/health
echo.
echo 💡 Tips:
echo - Backend logs will appear in the "Gokopos Backend" window
echo - Frontend logs will appear in the "Gokopos Frontend" window
echo - Press Ctrl+C in each window to stop the respective server
echo - Make sure to configure backend\.env with your settings
echo.
echo 📚 Documentation:
echo - API Documentation: http://localhost:5000/api/health
echo - Chrome Extension: Load extension\ folder in Chrome developer mode
echo.

echo Press any key to open the application in your browser...
pause >nul

start http://localhost:3000

echo.
echo 🏪 Gokopos is ready to use!
echo.
