const { app, BrowserWindow } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { handleSalasRequest, ensureBaseDir } = require('./salas.cjs');
const { handleArchiveRequest } = require('./archive.cjs');
const { setupYouTube } = require('./youtube.cjs');
const { setupJuego, handleJuegoRequest } = require('./juego.cjs');
const { setupOnline, handleOnlineRequest, stopHost } = require('./online.cjs');
const { handleCanalesRequest } = require('./canales.cjs');
const { handleMusicRequest } = require('./music.cjs');
const { handleYtmRequest } = require('./ytmusic.cjs');
const { handleNavegadorRequest, attachNavegadorSocket } = require('./navegador.cjs');
const { handleTelefonoRequest } = require('./telefono.cjs');
setupOnline([handleSalasRequest, handleArchiveRequest, handleCanalesRequest, handleMusicRequest, handleYtmRequest, handleTelefonoRequest]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

let localServer = null;

function resolveDistDir() {
  const candidates = [
    path.join(__dirname, 'dist'),
    path.join(__dirname, '..', 'dist'),
    path.join(process.resourcesPath || '', 'dist'),
    path.join(process.resourcesPath || '', 'app', 'dist'),
  ];
  for (const dir of candidates) {
    if (dir && fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return path.join(__dirname, 'dist');
}

function startDistServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      // Salas 2, 3, 4... (videos de las carpetas del usuario)
      try {
        if (handleSalasRequest(req, res)) return;
        if (handleArchiveRequest(req, res)) return;
        if (handleCanalesRequest(req, res)) return;
        if (handleMusicRequest(req, res)) return;
        if (handleYtmRequest(req, res)) return;
        if (handleNavegadorRequest(req, res)) return;
        if (handleTelefonoRequest(req, res)) return;
        if (handleJuegoRequest(req, res)) return;
        if (handleOnlineRequest(req, res)) return;
        if (handleFullscreenRequest(req, res)) return;
      } catch (err) {
        console.error(err);
        res.writeHead(500);
        res.end();
        return;
      }
      const urlPath = (req.url || '/').split('?')[0];
      const safePath = path
        .normalize(decodeURIComponent(urlPath))
        .replace(/^(\.\.[/\\])+/, '');

      const relPath =
        safePath === '/' || safePath === '\\'
          ? 'index.html'
          : safePath.replace(/^[/\\]+/, '');
      let filePath = path.join(distDir, relPath);

      const serveFile = (targetPath) => {
        fs.readFile(targetPath, (err, data) => {
          if (err) {
            const fallback = path.join(distDir, 'index.html');
            fs.readFile(fallback, (fbErr, fbData) => {
              if (fbErr) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end(
                  `No se encontro index.html en ${distDir}. Ejecuta npm run build.`,
                );
                return;
              }
              res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'] });
              res.end(fbData);
            });
            return;
          }
          const ext = path.extname(targetPath).toLowerCase();
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          });
          res.end(data);
        });
      };

      fs.stat(filePath, (statErr, stats) => {
        if (!statErr && stats.isDirectory()) {
          filePath = path.join(filePath, 'index.html');
        }
        serveFile(filePath);
      });
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

let currentWindow = null;
function notifyFullscreen(win, on) {
  win.webContents
    .executeJavaScript(
      `window.dispatchEvent(new CustomEvent('cinemax-pantalla-completa', { detail: ${on ? 'true' : 'false'} }))`,
    )
    .catch(() => {});
}
function handleFullscreenRequest(req, res) {
  if (!req.url || !req.url.startsWith('/api/pantalla-completa')) return false;
  const win = currentWindow;
  if (win && !win.isDestroyed()) win.setFullScreen(!win.isFullScreen());
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ on: !!(win && !win.isDestroyed() && win.isFullScreen()) }));
  return true;
}

async function createWindow() {
  const distDir = resolveDistDir();
  const { server, port } = await startDistServer(distDir);
  localServer = server;
  attachNavegadorSocket(server);

  const iconPath = fs.existsSync(path.join(__dirname, 'icon.png'))
    ? path.join(__dirname, 'icon.png')
    : path.join(__dirname, '..', 'public', 'pwa-512x512.png');

  const win = new BrowserWindow({
    width: 1440,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: 'CinéMax VIP — Cine Interactivo 3D',
    backgroundColor: '#060B19',
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      // Permite que YouTube y los videos se reproduzcan con sonido al instante
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  setupYouTube(win);
  setupJuego(win);
  // Pantalla completa: tecla F11 (o el botón de la app)
  currentWindow = win;
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });
  win.on('enter-full-screen', () => notifyFullscreen(win, true));
  win.on('leave-full-screen', () => notifyFullscreen(win, false));
  win.loadURL(`http://127.0.0.1:${port}/`);
}

app.whenReady().then(() => {
  ensureBaseDir();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  stopHost();
  if (localServer) {
    localServer.close();
    localServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
