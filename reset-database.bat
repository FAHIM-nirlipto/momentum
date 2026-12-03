@echo off
rem MOMENTUM: reset the local database (asks for confirmation; logic in scripts\reset-database.ps1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\reset-database.ps1" %*
pause
