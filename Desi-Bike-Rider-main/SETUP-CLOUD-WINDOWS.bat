@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0SETUP-CLOUD.ps1"
if errorlevel 1 (
 echo Setup was not completed.
 pause
 exit /b 1
)
echo Cloud configuration saved on this PC. Launch START-WINDOWS.bat.
pause
