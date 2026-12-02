@echo off
cd /d "%~dp0"
echo Starting CSE201 Data Structures VPL Sandbox...
start "" "http://localhost:3000"
node server.js
pause
