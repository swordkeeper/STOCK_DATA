@echo off
cd /d "%~dp0"
node src/cli.js serve --kph
if errorlevel 1 pause
