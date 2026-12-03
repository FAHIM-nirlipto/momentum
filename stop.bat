@echo off
rem MOMENTUM: stop (logic in scripts\stop.ps1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop.ps1" %*
if errorlevel 1 pause
