@echo off
rem MOMENTUM: setup (logic in scripts\setup.ps1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1" %*
if errorlevel 1 pause
