@echo off
cd /d "%~dp0"
python port\scripts\caduceus_install.py %*
if errorlevel 1 pause
