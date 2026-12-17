// "Jugar en la pantalla": muestra la ventana de un juego (por ejemplo Roblox)
// en la pantalla de la Sala 1, y un "modo juego" para que el mouse y el teclado
// le lleguen al juego aunque el cine esté encima.
const { desktopCapturer, globalShortcut } = require('electron');

const EXIT_SHORTCUT = 'Control+Alt+C';
let currentWin = null;
let chosenSourceId = null;
let playMode = false;

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function setPlayMode(on) {
  const win = currentWin;
  if (!win || win.isDestroyed()) return;
  playMode = on;
  if (on) {
    // El cine queda encima, pero los clics y teclas pasan al juego de atrás
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true);
    win.setFocusable(false);
    try {
      globalShortcut.register(EXIT_SHORTCUT, () => setPlayMode(false));
    } catch {
      /* atajo ocupado */
    }
  } else {
    win.setIgnoreMouseEvents(false);
    win.setFocusable(true);
    win.setAlwaysOnTop(false);
    try {
      globalShortcut.unregister(EXIT_SHORTCUT);
    } catch {
      /* nada */
    }
    win.show();
    win.focus();
  }
  win.webContents
    .executeJavaScript(
      `window.dispatchEvent(new CustomEvent('cinemax-modo-juego', { detail: ${on ? 'true' : 'false'} }))`,
    )
    .catch(() => {});
}

function setupJuego(win) {
  currentWin = win;
  // Cuando la página pide capturar, se le da la ventana que eligió el usuario
  win.webContents.session.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['window', 'screen'] });
      const src = sources.find((s) => s.id === chosenSourceId) || null;
      if (src) callback({ video: src });
      else callback({});
    } catch {
      callback({});
    }
  });
  win.on('closed', () => {
    if (playMode) {
      try {
        globalShortcut.unregister(EXIT_SHORTCUT);
      } catch {
        /* nada */
      }
    }
    currentWin = null;
  });
}

/** Devuelve true si la petición era del modo juego y ya se respondió. */
function handleJuegoRequest(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');

  if (url.pathname === '/api/ventanas') {
    desktopCapturer
      .getSources({ types: ['window', 'screen'], thumbnailSize: { width: 320, height: 180 } })
      .then((sources) => {
        const list = sources
          .filter((s) => !/cin[eé]max vip/i.test(s.name))
          .map((s) => ({
            id: s.id,
            name: s.name || (s.id.startsWith('screen') ? 'Pantalla completa' : 'Ventana'),
            tipo: s.id.startsWith('screen') ? 'pantalla' : 'ventana',
            thumb: s.thumbnail && !s.thumbnail.isEmpty() ? s.thumbnail.toDataURL() : null,
            roblox: /roblox/i.test(s.name),
          }))
          .sort((a, b) => Number(b.roblox) - Number(a.roblox));
        sendJson(res, 200, { ventanas: list });
      })
      .catch((e) => sendJson(res, 500, { error: String(e) }));
    return true;
  }

  if (url.pathname === '/api/captura/elegir') {
    chosenSourceId = url.searchParams.get('id');
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (url.pathname === '/api/modo-juego') {
    const on = url.searchParams.get('on') === '1';
    setPlayMode(on);
    sendJson(res, 200, { ok: true, on, salir: 'Ctrl+Alt+C' });
    return true;
  }

  return false;
}

module.exports = { setupJuego, handleJuegoRequest };
