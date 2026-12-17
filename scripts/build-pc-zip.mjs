import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const ROOT = process.cwd();
const OUT_ZIP = path.join(ROOT, 'public', 'CineMax-VIP-PC.zip');
const APP_URL =
  'https://ais-pre-dpvaxkcs5ympujd5g22xqj-486636236727.us-west2.run.app';

const EXCLUDE_DIRS = new Set([
  'node_modules',
  '.git',
  '.aistudio',
  'aistudio',
  'dist',
  'release',
]);
const EXCLUDE_FILES = new Set(['CineMax-VIP-PC.zip']);

function addDirToZip(zipFolder, dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (EXCLUDE_DIRS.has(entry.name) || EXCLUDE_FILES.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      addDirToZip(zipFolder.folder(entry.name), fullPath);
    } else if (entry.isFile()) {
      zipFolder.file(entry.name, fs.readFileSync(fullPath));
    }
  }
}

async function main() {
  const zip = new JSZip();
  const rootFolder = zip.folder('CineMax-VIP-PC');

  const includeTopFiles = [
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'index.html',
    'metadata.json',
    '.env.example',
  ];
  for (const file of includeTopFiles) {
    const p = path.join(ROOT, file);
    if (fs.existsSync(p)) {
      rootFolder.file(file, fs.readFileSync(p));
    }
  }

  for (const dir of ['src', 'public', 'electron', 'scripts']) {
    const p = path.join(ROOT, dir);
    if (fs.existsSync(p)) {
      addDirToZip(rootFolder.folder(dir), p);
    }
  }

  // Copy icon.png right inside electron/ for electron-builder
  const iconSrc = path.join(ROOT, 'public', 'pwa-512x512.png');
  if (fs.existsSync(iconSrc)) {
    rootFolder.folder('electron').file('icon.png', fs.readFileSync(iconSrc));
  }

  // Include compiled dist/ at BOTH root dist/ and electron/dist/ (so electron-builder always packages it!)
  const distDir = path.join(ROOT, 'dist');
  if (fs.existsSync(distDir)) {
    addDirToZip(rootFolder.folder('dist'), distDir);
    addDirToZip(rootFolder.folder('electron').folder('dist'), distDir);
  }

  const winBat = `@echo off
title CineMax VIP - Modo Escritorio
echo Abriendo CineMax VIP en ventana de escritorio...
if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app=${APP_URL} --start-maximized
  exit /b
)
if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app=${APP_URL} --start-maximized
  exit /b
)
if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app=${APP_URL} --start-maximized
  exit /b
)
start "" "${APP_URL}"
`;
  rootFolder.file('Abrir_CineMax_VIP_Windows.bat', winBat);

  const buildExeBat = `@echo off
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
call npm install
if errorlevel 1 goto :error
call npm run build
if errorlevel 1 goto :error

echo [2/4] Preparando archivos dentro de electron\\dist...
if exist "electron\\dist" rmdir /s /q "electron\\dist"
xcopy /E /I /Y "dist" "electron\\dist" >nul
copy /Y "public\\pwa-512x512.png" "electron\\icon.png" >nul

echo [3/4] Instalando Electron Builder...
cd electron
call npm install
if errorlevel 1 goto :error

echo [4/4] Generando instalador .EXE para Windows...
call npm run build:win
if errorlevel 1 goto :error

echo.
echo LISTO! Tu instalador .EXE esta en: electron\\release\\
explorer "release"
pause
exit /b 0

:error
echo.
echo [ERROR] Ocurrio un problema durante la compilacion.
pause
exit /b 1
`;
  rootFolder.file('Crear_Instalador_EXE_Windows.bat', buildExeBat);

  const macCmd = `#!/bin/bash
if [ -d "/Applications/Google Chrome.app" ]; then
  open -a "Google Chrome" --args --app="${APP_URL}"
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -a "Microsoft Edge" --args --app="${APP_URL}"
else
  open "${APP_URL}"
fi
`;
  rootFolder.file('Abrir_CineMax_VIP_Mac.command', macCmd);

  const readme = `CINEMAX VIP — PAQUETE COMPLETO PARA PC
======================================

1) ABRIR COMO APP DE ESCRITORIO AL INSTANTE (SIN INSTALAR NODE.JS):
   - En Windows: haz doble clic en "Abrir_CineMax_VIP_Windows.bat".
     Se abrira CineMax VIP en una ventana independiente sin barras del navegador.
   - En Mac: haz doble clic en "Abrir_CineMax_VIP_Mac.command".

2) GENERAR INSTALADOR .EXE NATIVO DE WINDOWS (ELECTRON):
   - Requiere Node.js 18+ instalado en tu PC.
   - Haz doble clic en "Crear_Instalador_EXE_Windows.bat".
   - El instalador "CineMax VIP Setup.exe" se creara en: electron\\release\\

3) EJECUTAR DIRECTO EN ELECTRON (SIN INSTALADOR):
   - Entra a la carpeta electron\\ y ejecuta:
     npm install
     npm start
`;
  rootFolder.file('LEEME_INSTALAR_PC.txt', readme);

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  fs.writeFileSync(OUT_ZIP, buffer);
  console.log(
    `Generated ${OUT_ZIP} (${(buffer.length / 1024).toFixed(1)} KB)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
