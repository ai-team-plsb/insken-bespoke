@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0infra\deploy.ps1" -Env test
pause
