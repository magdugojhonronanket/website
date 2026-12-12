@echo off
REM Double-click this file to start MySQL, the PHP API and the tunnel.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-api.ps1" %*
pause
