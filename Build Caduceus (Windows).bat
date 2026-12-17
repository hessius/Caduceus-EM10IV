@echo off
rem Double-click launcher: builds the Caduceus SD card files. It does not flash the camera.
cd /d "%~dp0"
.venv\Scripts\python -c "import numpy" 2>nul
if errorlevel 1 (
  echo First run: setting up Python ^(.venv^) and numpy...
  if not exist .venv\Scripts\python.exe python -m venv .venv
  .venv\Scripts\python -m pip install -q numpy
  if errorlevel 1 goto fail
)
.venv\Scripts\python port\scripts\caduceus_install.py %*
if errorlevel 1 (
  if not defined CADUCEUS_NONINTERACTIVE pause
  exit /b 1
)
exit /b
:fail
echo Could not set up Python. Install Python 3.9 or newer from python.org and try again.
if not defined CADUCEUS_NONINTERACTIVE pause
exit /b 1
