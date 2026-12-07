@echo off
title Jp Ai LipSync Desktop
cd /d "%~dp0"
if not exist "node_modules\" (
    echo Menyiapkan mesin aplikasi pertama kali...
    call npm install
)
start "" npx electron .
