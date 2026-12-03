@echo off
cd /d "%~dp0"
echo ResourcePlanning UI review - synthetic test data only. CRM writes disabled.
node work/resources-ui-qa.mjs 3094
pause
