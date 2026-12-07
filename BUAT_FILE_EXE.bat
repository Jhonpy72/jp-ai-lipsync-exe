@echo off
title Pembuat Installer EXE - Jp Ai LipSync
color 0B
cd /d "%~dp0"

echo ====================================================================
echo   JP AI LIPSYNC - PEMBUAT SOFTWARE WINDOWS (.EXE) OTOMATIS
echo ====================================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    color 0E
    echo [!] Node.js belum terpasang di PC Anda.
    echo     Mencoba memasang Node.js LTS otomatis menggunakan Windows Winget...
    echo.
    winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    if %errorlevel% neq 0 (
        echo.
        echo [!] Silakan download dan instal Node.js LTS terlebih dahulu dari:
        echo     https://nodejs.org/
        echo     Setelah Node.js terinstal, klik 2x lagi file BUAT_FILE_EXE.bat ini.
        start https://nodejs.org/
        pause
        exit /b 1
    )
    echo.
    echo [OK] Node.js selesai dipasang! Silakan tutup jendela ini lalu klik 2x lagi BUAT_FILE_EXE.bat.
    pause
    exit /b 0
)

echo [1/2] Mengunduh komponen pembungkus aplikasi Windows (Electron)...
call npm install
if %errorlevel% neq 0 (
    color 0C
    echo [GAGAL] Pastikan koneksi internet Anda stabil lalu coba lagi.
    pause
    exit /b 1
)

echo.
echo [2/2] Merakit file Installer Setup.exe dan Portable.exe...
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run dist
if %errorlevel% neq 0 (
    echo.
    echo [INFO] Mencoba metode rakit cepat tanpa tanda tangan sertifikat Windows...
    call npm run dist:nosign
    if %errorlevel% neq 0 (
        color 0C
        echo [GAGAL] Gagal merakit file .exe. Coba klik kanan BUAT_FILE_EXE.bat lalu pilih "Run as administrator".
        pause
        exit /b 1
    )
)

color 0A
echo.
echo ====================================================================
echo   SELESAI! FILE .EXE ANDA SUDAH JADI DI DALAM FOLDER "dist":
echo   1. Jp-Ai-LipSync-Setup-1.0.0.exe    (Installer Setup untuk PC)
echo   2. Jp-Ai-LipSync-Portable-1.0.0.exe (Langsung jalan tanpa instal)
echo ====================================================================
echo.
explorer "%~dp0dist"
pause
