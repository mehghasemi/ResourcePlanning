@echo off
cd /d "%~dp0"
node tools\staging.mjs restart
if errorlevel 1 pause
