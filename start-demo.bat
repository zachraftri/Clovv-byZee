@echo off
REM Taruh file ini di folder utama proyek (sejajar dengan package.json), lalu klik dua kali.
cd /d "%~dp0"

echo Menyalakan backend...
start "NEXORA Backend" cmd /k "cd /d %~dp0backend && npm run dev"

echo Menunggu backend siap...
timeout /t 6 /nobreak >nul

echo Menyalakan frontend...
start "NEXORA Frontend" cmd /k "cd /d %~dp0 && npm run dev"

timeout /t 5 /nobreak >nul
start http://localhost:8443
echo Selesai. Tutup kedua jendela hitam untuk mematikan.