@echo off
aws login --profile kuskop
echo.
aws sts get-caller-identity --profile kuskop
pause
