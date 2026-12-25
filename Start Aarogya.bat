@echo off
title Aarogya
cd /d "%~dp0"
if not exist "env\Scripts\python.exe" (
  echo Setting up Aarogya for the first time...
  py -3.11 -m venv env || goto :failed
  "env\Scripts\python.exe" -m pip install -q -r requirements-server.txt || goto :failed
)
if not exist ".env" (
  echo Create a file named .env in this folder with the line SARVAM_API_KEY=your_key
  goto :failed
)
echo.
echo   Aarogya is starting. Keep this window open while you use it.
echo   On this computer:  http://localhost:8000
echo   On a phone on the same Wi-Fi, use one of these addresses with :8000 at the end:
ipconfig | findstr /c:"IPv4"
echo.
if not defined AAROGYA_NO_BROWSER start "" /min cmd /c "ping -n 6 127.0.0.1 >nul & start http://localhost:8000"
"env\Scripts\python.exe" backend\main.py
:failed
echo.
echo Aarogya has stopped.
if not defined AAROGYA_NO_BROWSER pause
