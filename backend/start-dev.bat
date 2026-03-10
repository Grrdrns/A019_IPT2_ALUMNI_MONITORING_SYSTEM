@echo off
REM Batch script to start the development server
REM This script kills any process using port 5000 first, then starts the server

echo Starting development server...
echo.

REM Check for processes using port 5000
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :5000 ^| findstr LISTENING') do (
    echo Killing process %%a using port 5000...
    taskkill /PID %%a /F >nul 2>&1
)

REM Wait a moment for port to be released
timeout /t 2 /nobreak >nul

echo Starting server on port 5000...
echo.
npm.cmd run dev

