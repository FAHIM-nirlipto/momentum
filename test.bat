@echo off
rem MOMENTUM: test (logic in scripts\test.ps1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\test.ps1" %*
if errorlevel 1 pause
