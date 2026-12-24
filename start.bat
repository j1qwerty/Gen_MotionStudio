@echo off
setlocal
cd /d "%~dp0"
if not defined MOTIONSTUDIO_FRONTEND set MOTIONSTUDIO_FRONTEND=web
if not exist "..\.venv\Scripts\python.exe" goto missing
if not exist "%MOTIONSTUDIO_FRONTEND%\dist\index.html" goto missing
"..\.venv\Scripts\python.exe" launch.py
if errorlevel 1 pause
exit /b
:missing
echo Run powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 first.
pause
