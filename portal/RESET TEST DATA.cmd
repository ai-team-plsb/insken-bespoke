@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0infra\reset-test.ps1"
pause
