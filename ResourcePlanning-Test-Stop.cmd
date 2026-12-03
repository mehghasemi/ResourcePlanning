@echo off
cd /d "%~dp0"
node tools\staging.mjs stop
if errorlevel 1 pause
