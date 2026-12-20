@echo off
setlocal
cd /d "%~dp0"
if not exist "..\..\.venv\Scripts\python.exe" goto missing
if not exist "web-astra\dist\index.html" goto missing
"..\..\.venv\Scripts\python.exe" launch.py
if errorlevel 1 pause
exit /b
:missing
echo Run powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 first.
pause

