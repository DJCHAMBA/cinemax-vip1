// YouTube en la pantalla del cine.
// Muchos videos (sobre todo música y TV) NO dejan verse "incrustados" fuera de YouTube
// y salen con "Este video no está disponible". Para esos, la app abre la página normal
// de YouTube dentro de la pantalla y deja visible SOLO el video.
const { session, webFrameMain } = require('electron');

// Se ejecuta dentro de la página de YouTube: deja solo el video y acepta
// los mismos mensajes que el reproductor incrustado (play, pausa, volumen, adelantar).
const INJECT = `(() => {
  if (window.__cinemaxYT) return;
  window.__cinemaxYT = true;
  const css = document.createElement('style');
  css.textContent = \`
    html, body { background:#000 !important; overflow:hidden !important; }
  ytd-app { visibility:hidden !important; }
    #movie_player, #movie_player * { visibility:visible !important; }
    #movie_player {
      position:fixed !important; inset:0 !important; width:100vw !important; height:100vh !important;
      z-index:2147483647 !important; background:#000 !important; max-width:none !important;
    }
    #movie_player .html5-video-container, #movie_player video {
      position:absolute !important; left:0 !important; top:0 !important;
      width:100vw !important; height:100vh !important; object-fit:contain !important;
    }
    .ytp-chrome-bottom, .ytp-chrome-top, .ytp-pause-overlay, .ytp-ce-element, .ytp-endscreen-content, .ytp-watermark,
    .ytp-paid-content-overlay, .ytp-cards-teaser, .ytp-autonav-endscreen-countdown-overlay,
    ytd-popup-container, tp-yt-iron-overlay-backdrop { display:none !important; }
  \`;
  document.documentElement.appendChild(css);

  const getVideo = () => document.querySelector('#movie_player video') || document.querySelector('video');

  window.addEventListener('message', (e) => {
    let d;
    try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    if (!d || d.event !== 'command') return;
    const v = getVideo();
    if (!v) return;
    const a = d.args || [];
    switch (d.func) {
      case 'playVideo': v.play().catch(() => {}); break;
      case 'pauseVideo': v.pause(); break;
      case 'setVolume': v.volume = Math.max(0, Math.min(1, (a[0] ?? 100) / 100)); break;
      case 'mute': v.muted = true; break;
      case 'unMute': v.muted = false; break;
      case 'seekTo': v.currentTime = Number(a[0]) || 0; break;
    }
  });

  let lastW = 0;
  setInterval(() => {
    const v = getVideo();
    if (!v) return;
    // que el reproductor se acomode al tamaño completo
    if (window.innerWidth !== lastW) { lastW = window.innerWidth; window.dispatchEvent(new Event('resize')); }
    window.parent.postMessage(JSON.stringify({
      event: 'infoDelivery',
      info: { currentTime: v.currentTime, duration: isFinite(v.duration) ? v.duration : 0 },
    }), '*');
  }, 500);
})();`;

function setupYouTube(win) {
  // Permitir que la página de YouTube se muestre dentro de la pantalla del cine
  session.defaultSession.webRequest.onHeadersReceived(
    { urls: ['*://www.youtube.com/*', '*://m.youtube.com/*', '*://youtube.com/*'] },
    (details, callback) => {
      if (details.resourceType !== 'subFrame') {
        callback({});
        return;
      }
      const headers = { ...details.responseHeaders };
      for (const key of Object.keys(headers)) {
        const k = key.toLowerCase();
        if (k === 'x-frame-options') delete headers[key];
        if (k === 'content-security-policy') {
          headers[key] = headers[key].map((v) =>
            v
              .split(';')
              .filter((part) => !part.trim().toLowerCase().startsWith('frame-ancestors'))
              .join(';'),
          );
        }
      }
      callback({ responseHeaders: headers });
    },
  );

  // Al cargar la página de YouTube dentro de la pantalla, dejar solo el video
  win.webContents.on('did-frame-finish-load', (_event, isMainFrame, processId, routingId) => {
    if (isMainFrame) return;
    let frame;
    try {
      frame = webFrameMain.fromId(processId, routingId);
    } catch {
      return;
    }
    if (!frame || !/^https:\/\/(www\.|m\.)?youtube\.com\/watch/.test(frame.url)) return;
    frame.executeJavaScript(INJECT).catch(() => {});
  });
}

module.exports = { setupYouTube };
