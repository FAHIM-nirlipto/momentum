@echo off
rem MOMENTUM: start (logic in scripts\start.ps1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start.ps1" %*
if errorlevel 1 pause
