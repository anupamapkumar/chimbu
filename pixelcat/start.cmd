@echo off
setlocal
set "PATH=C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0"

if exist "node_modules\electron\dist\electron.exe" (
  start "" "node_modules\electron\dist\electron.exe" .
  exit /b 0
)

where npm >nul 2>&1
if errorlevel 1 (
  echo Node.js is installed at C:\Program Files\nodejs but this terminal cannot see npm.
  echo Close this terminal tab, open a new one, then run:
  echo   "C:\Program Files\nodejs\npm.cmd" start
  exit /b 1
)

call npm start
