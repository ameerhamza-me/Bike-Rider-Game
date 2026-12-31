@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js LTS first.
  pause
  exit /b 1
)
if not exist node_modules (
  call npm.cmd install
  if errorlevel 1 goto failed
)
echo DESI RIDER - open http://localhost:3000 after server starts.
call npm.cmd start
goto end
:failed
echo Installation failed. Check the terminal error.
:end
pause
