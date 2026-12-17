@echo off
setlocal
title Generador de Instalador EXE - CineMax VIP
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Necesitas Node.js 18+ instalado para compilar el .EXE.
  echo Descargalo en https://nodejs.org/ o usa "Abrir_CineMax_VIP_Windows.bat" sin instalar nada.
  pause
  exit /b 1
)

echo [1/4] Instalando dependencias web y compilando...
call npm install --legacy-peer-deps
if errorlevel 1 goto :error
call npm run build
if errorlevel 1 goto :error

echo [2/4] Preparando archivos dentro de electron\dist...
if exist "electron\dist" rmdir /s /q "electron\dist"
xcopy /E /I /Y "dist" "electron\dist" >nul
copy /Y "public\pwa-512x512.png" "electron\icon.png" >nul

echo [3/4] Instalando Electron Builder...
cd electron
call npm install --legacy-peer-deps
if errorlevel 1 goto :error

echo [4/4] Generando instalador .EXE para Windows...
call npm run build:win
if errorlevel 1 goto :error

echo.
echo LISTO! Tu instalador .EXE esta en: electron\release\
explorer "release"
pause
exit /b 0

:error
echo.
echo [ERROR] Ocurrio un problema durante la compilacion.
pause
exit /b 1
