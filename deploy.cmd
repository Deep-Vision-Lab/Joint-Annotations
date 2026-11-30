@echo off
rem Double-click to deploy. Checks for secrets, then commits and pushes.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy.ps1" %*
echo.
pause
