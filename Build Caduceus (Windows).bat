@echo off
rem Double-click launcher: builds the Caduceus SD card files. It does not flash the camera.
rem Needs only Python 3.9+ (no venv, pip, numpy or internet). An existing .venv is used if present.
cd /d "%~dp0"
set "PY=python"
if exist .venv\Scripts\python.exe set "PY=.venv\Scripts\python.exe"
"%PY%" -c "import sys; sys.exit(sys.version_info < (3, 9))" 2>nul
if errorlevel 1 goto fail
"%PY%" port\scripts\caduceus_install.py %*
if errorlevel 1 (
  if not defined CADUCEUS_NONINTERACTIVE pause
  exit /b 1
)
exit /b
:fail
echo Python 3.9 or newer is needed. Install it from python.org and try again.
if not defined CADUCEUS_NONINTERACTIVE pause
exit /b 1
