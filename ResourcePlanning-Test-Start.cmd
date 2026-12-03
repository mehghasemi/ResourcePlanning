@echo off
cd /d "%~dp0"
node tools\staging.mjs start
if errorlevel 1 pause
