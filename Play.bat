@echo off
title Periscope Crew
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and then run this again.
  pause
  exit /b 1
)
if not exist node_modules call npm install
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"
node server/server.js
pause
