// Navegador de CineMax VIP: una ventana invisible (offscreen) que se dibuja en la app
// y en la pantalla del cine, con bloqueador de anuncios y ventanas emergentes.
const { app, BrowserWindow, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

// bloqueador profesional (las mismas listas que uBlock / Ghostery: EasyList, EasyPrivacy, EasyList en español…)
let Ghostery = null;
try {
  Ghostery = require('@ghostery/adblocker-electron');
} catch {
  Ghostery = null;
}

const W = 1280;
const H = 720;
const HOME = 'https://www.google.com/';

// ---------------- bloqueador de anuncios ----------------
const AD_HOSTS = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com', 'pagead2.googlesyndication.com',
  'google-analytics.com', 'googletagservices.com', 'googletagmanager.com', 'adsystem.com', 'amazon-adsystem.com',
  'adnxs.com', 'adsrvr.org', 'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com', 'outbrainimg.com', 'revcontent.com',
  'mgid.com', 'propellerads.com', 'propellerclick.com', 'popads.net', 'popcash.net', 'popmyads.com', 'adsterra.com',
  'adsterratools.com', 'highperformanceformat.com', 'exoclick.com', 'exosrv.com', 'exdynsrv.com', 'juicyads.com',
  'trafficjunky.net', 'trafficstars.com', 'tsyndicate.com', 'hilltopads.net', 'a-ads.com', 'adcash.com', 'admaven.com',
  'ad-maven.com', 'clickadu.com', 'onclickads.net', 'onclkds.com', 'galaksion.com', 'monetag.com', 'richpush.co',
  'pushame.com', 'zeropark.com', 'adform.net', 'smartadserver.com', 'pubmatic.com', 'rubiconproject.com', 'openx.net',
  'casalemedia.com', 'indexww.com', 'yieldmo.com', 'sharethrough.com', 'teads.tv', 'moatads.com', 'scorecardresearch.com',
  'quantserve.com', 'zedo.com', 'media.net', 'adroll.com', 'bidswitch.net', 'contextweb.com', '33across.com',
  'spotxchange.com', 'spotx.tv', 'springserve.com', 'imasdk.googleapis.com', 'adskeeper.com', 'adskeeper.co.uk',
  'bidvertiser.com', 'infolinks.com', 'kiosked.com', 'lijit.com', 'sovrn.com', 'undertone.com', 'vidoomy.com',
  'clickaine.com', 'adnium.com', 'pemsrv.com', 'realsrv.com', 'ad.plus', 'dtscout.com', 'histats.com', 'hotjar.com',
  'facebook.net/tr', 'ads-twitter.com', 'ads.linkedin.com', 'analytics.tiktok.com', 'adtng.com', 'jads.co', 'stripchat.com/api/external',
  'betteradsystem.com', 'mobiright.com', 'dolohen.com', 'acint.net', 'udarem.com', 'whos.amung.us', 'disqusads.com',
  'yandex.ru/ads', 'an.yandex.ru', 'mc.yandex.ru', 'adriver.ru', 'servedby-buysellads.com', 'buysellads.com', 'carbonads.com',
];
const AD_PATHS = [/\/pagead\//, /\/ads\?/, /\/adserver/, /\/ad_banner/, /\/advert(s|isement)?[/._-]/i, /prebid(\.min)?\.js/, /\/pop(under|up)s?\.js/i, /\/api\/stats\/ads/, /\/ptracking/, /[?&]ad_type=/];
const ALLOW = [/youtube\.com\/youtubei\/v1\/player/, /googlevideo\.com/];

// filtros extra (formato uBlock) para anuncios de apuestas y sitios de partidos
const EXTRA_FILTERS = [
  ...AD_HOSTS.filter((h) => !h.includes('/')).map((h) => `||${h}^$third-party`),
  ...['caliente.mx', 'codere.mx', 'codere.com', 'betano.com', 'betano.mx', 'bet365.com', '1xbet.com', 'stake.com', 'stake.mx', 'betway.com', 'strendus.com.mx', 'playdoit.mx', 'ganabet.mx', 'winpot.mx', 'bodog.com', 'betsson.com', 'rushbet.co', 'wplay.co', 'jugabet.com', 'betcris.mx', 'sportium.es', '1win.com', 'melbet.com', 'mostbet.com', 'parimatch.com'].map((h) => `||${h}^$third-party`),
  '##a[href*="caliente.mx"]', '##a[href*="codere"]', '##a[href*="bet365"]', '##a[href*="1xbet"]', '##a[href*="betano"]', '##iframe[src*="caliente.mx"]',
  '##div[class*="popup"][class*="ad"]', '##div[id*="overlay-ad"]', '##.banner-apuestas',
].join('\n');

function baseDomain(h) {
  const p = String(h || '').split('.');
  if (p.length > 2 && ['com', 'net', 'org', 'gob', 'edu', 'co', 'ac'].includes(p[p.length - 2]) && p[p.length - 1].length === 2) return p.slice(-3).join('.');
  return p.slice(-2).join('.');
}
const LOGIN_HOSTS = /(^|\.)(accounts\.google\.com|facebook\.com|appleid\.apple\.com|login\.microsoftonline\.com|login\.live\.com|twitter\.com|x\.com|discord\.com|twitch\.tv)$/;

// sitios con protección anticopia (DRM): sus videos solo se ven en Chrome o Edge
const DRM_SITES = /(^|\.)(netflix\.com|paramountplus\.com|disneyplus\.com|max\.com|hbomax\.com|primevideo\.com|amazon\.com|tv\.apple\.com|vix\.com|starplus\.com|crunchyroll\.com|peacocktv\.com|blim\.com|clarovideo\.com|mubi\.com|dazn\.com|fubo\.tv|sling\.com|hulu\.com|spotify\.com)$/;

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}
function isAdHost(url) {
  const h = hostOf(url);
  return AD_HOSTS.some((d) => !d.includes('/') && (h === d || h.endsWith('.' + d)));
}
function isAd(url) {
  if (ALLOW.some((r) => r.test(url))) return false;
  const h = hostOf(url);
  const full = h + (url.split(h)[1] || '');
  for (const d of AD_HOSTS) {
    if (d.includes('/')) {
      if (full.includes(d)) return true;
    } else if (h === d || h.endsWith('.' + d)) return true;
  }
  return AD_PATHS.some((r) => r.test(url));
}

// esconde los recuadros de anuncios que quedan en la página
const HIDE_CSS = `
ins.adsbygoogle, .adsbygoogle, [id^="google_ads_"], [id^="div-gpt-ad"], [data-ad-slot], [data-ad-unit], [data-adunit],
iframe[src*="doubleclick"], iframe[src*="googlesyndication"], iframe[id^="google_ads_iframe"], iframe[src*="adnxs"],
.ad-container, .ad-wrapper, .ad-slot, .ad-banner, .adBanner, .adbox, .advertisement, .advertising, .sponsored-content,
.taboola, [id^="taboola-"], .OUTBRAIN, [data-widget-id^="AR_"], .trc_related_container,
ytd-ad-slot-renderer, ytd-banner-promo-renderer, ytd-in-feed-ad-layout-renderer, ytd-promoted-sparkles-web-renderer,
ytd-display-ad-renderer, ytd-companion-slot-renderer, ytd-action-companion-ad-renderer, #masthead-ad, #player-ads,
.ytp-ad-overlay-container, .ytp-ad-image-overlay, ytd-statement-banner-renderer, ytd-rich-item-renderer:has(ytd-ad-slot-renderer)
{ display: none !important; }`;

// quita burbujas y ventanitas de apuestas/anuncios que se ponen encima del video (en todos los marcos)
const KILL_OVERLAYS = `(() => {
  if (window.__cmxKill) return; window.__cmxKill = true;
  const RX = /(apuesta en vivo|apuesta ya|apuesta ahora|caliente\\.mx|codere|bet365|1xbet|betano|casino online|bono de bienvenida|reg[ií]strate y gana)/i;
  const W = () => innerWidth * innerHeight;
  const sweep = () => {
    document.querySelectorAll('a[href*="caliente"],a[href*="bet365"],a[href*="1xbet"],a[href*="codere"],a[href*="betano"],a[target="_blank"][rel*="sponsored"]').forEach((a) => {
      const box = a.closest('div') || a; box.style.setProperty('display', 'none', 'important');
    });
    document.querySelectorAll('body div, body iframe, body aside, body section, body a').forEach((el) => {
      if (el.__cmxSeen) return;
      el.__cmxSeen = 1;
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'absolute' && cs.position !== 'sticky') return;
      if (el.querySelector && el.querySelector('video')) return;
      const r = el.getBoundingClientRect();
      if (r.width * r.height > W() * 0.6 || r.width < 40) return;
      const t = (el.innerText || '').slice(0, 300);
      if (RX.test(t) || (el.tagName === 'IFRAME' && /ads|banner|pop/i.test(el.src || ''))) el.style.setProperty('display', 'none', 'important');
    });
  };
  sweep();
  let tm = 0;
  new MutationObserver(() => { if (!tm) tm = setTimeout(() => { tm = 0; sweep(); }, 400); }).observe(document.documentElement, { childList: true, subtree: true });
  // los que cambian su texto después (como la burbuja de apuestas) se vuelven a revisar cada tanto
  setInterval(() => { document.querySelectorAll('body div').forEach((el) => { const cs = el.style; if (cs.position === 'fixed' || cs.position === 'absolute') el.__cmxSeen = 0; }); sweep(); }, 3000);
  // evita que un clic en el reproductor abra ventanas o cambie de página a anuncios
  if (window.top !== window) window.open = function () { return null; };
})();`;

// en YouTube: salta solos los anuncios de video
const YT_SKIP = `(() => {
  if (window.__cmxSkip) return; window.__cmxSkip = true;
  setInterval(() => {
    const p = document.querySelector('.html5-video-player');
    const v = document.querySelector('video');
    const b = document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, button[id^="skip-button"]');
    if (b) b.click();
    if (p && p.classList.contains('ad-showing') && v && isFinite(v.duration)) { v.muted = true; v.currentTime = v.duration; }
  }, 300);
})();`;

// ---------------- estado ----------------
let win = null;
let lastFrame = null;
let lastFrameAt = 0;
let blocked = 0;
let adblock = true;
let muted = false;
const viewers = new Set();
const sockets = new Set();
let blocker = null;
let blockerReady = null;

function loadBlocker() {
  if (!Ghostery) return Promise.resolve(null);
  if (blockerReady) return blockerReady;
  const { ElectronBlocker } = Ghostery;
  const lists = [...(Ghostery.fullLists || Ghostery.adsAndTrackingLists || []), 'https://easylist-downloads.adblockplus.org/easylistspanish.txt', 'data:text/plain,' + encodeURIComponent(EXTRA_FILTERS)];
  const cache = path.join(app.getPath('userData'), 'bloqueador-anuncios.bin');
  blockerReady = ElectronBlocker.fromLists(fetch, lists, { enableCompression: true, loadCosmeticFilters: true }, { path: cache, read: fs.promises.readFile, write: fs.promises.writeFile })
    .catch(() => ElectronBlocker.fromPrebuiltAdsAndTracking(fetch))
    .then((b) => {
      blocker = b;
      b.on('request-blocked', () => blocked++);
      b.on('request-redirected', () => blocked++);
      return b;
    })
    .catch(() => null);
  return blockerReady;
}

function applyAdblock(ses) {
  if (blocker) {
    try {
      if (adblock) blocker.enableBlockingInSession(ses);
      else blocker.disableBlockingInSession(ses);
      return;
    } catch {}
  }
  // respaldo: lista propia
  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, cb) => {
    if (adblock && details.resourceType !== 'mainFrame' && isAd(details.url)) {
      blocked++;
      return cb({ cancel: true });
    }
    cb({});
  });
}

// manda el último cuadro sin acumular retraso (si la conexión va lenta se salta cuadros)
let pending = null;
let encodeTimer = null;
function pushFrame(image) {
  pending = image;
  if (encodeTimer) return;
  const wait = Math.max(0, 28 - (Date.now() - lastFrameAt));
  encodeTimer = setTimeout(() => {
    encodeTimer = null;
    const img = pending;
    pending = null;
    if (!img || (!sockets.size && !viewers.size)) return;
    lastFrameAt = Date.now();
    lastFrame = img.toJPEG(72);
    for (const ws of sockets) if (ws.readyState === 1 && ws.bufferedAmount < 1.5e6) ws.send(lastFrame);
    for (const res of viewers) sendFrame(res, lastFrame);
  }, wait);
}

function ensureWindow() {
  if (win && !win.isDestroyed()) return win;
  const ses = session.fromPartition('persist:cinemax-navegador');
  ses.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  );
  const chromeMajor = (process.versions.chrome || '134').split('.')[0];
  const brands = `"Chromium";v="${chromeMajor}", "Google Chrome";v="${chromeMajor}", "Not:A-Brand";v="24"`;
  ses.setUserAgent(
    `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeMajor}.0.0.0 Safari/537.36`,
    'es-MX,es;q=0.9,en;q=0.8',
  );
  ses.webRequest.onBeforeSendHeaders({ urls: ['*://*/*'] }, (details, cb) => {
    const h = details.requestHeaders;
    for (const k of Object.keys(h)) if (/^sec-ch-ua$/i.test(k)) delete h[k];
    h['sec-ch-ua'] = brands;
    h['sec-ch-ua-mobile'] = '?0';
    h['sec-ch-ua-platform'] = '"Windows"';
    if (!h['Accept-Language'] && !h['accept-language']) h['Accept-Language'] = 'es-MX,es;q=0.9,en;q=0.8';
    cb({ requestHeaders: h });
  });
  applyAdblock(ses);
  loadBlocker().then(() => applyAdblock(ses));
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'fullscreen' || perm === 'clipboard-sanitized-write'));

  win = new BrowserWindow({
    show: false,
    width: W,
    height: H,
    useContentSize: true,
    webPreferences: {
      offscreen: true,
      partition: 'persist:cinemax-navegador',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  win.webContents.setFrameRate(60);
  win.webContents.setAudioMuted(muted);
  win.webContents.on('paint', (_e, _dirty, image) => pushFrame(image));
  // ventanas emergentes: los enlaces "abrir en otra pestaña" se abren aquí mismo; los popups de anuncios se bloquean
  // ventanas nuevas: todo se abre en la misma pestaña. Las ventanas emergentes de otros sitios (anuncios) se bloquean.
  win.webContents.setWindowOpenHandler(({ url, disposition }) => {
    if (!/^https?:/.test(url)) return { action: 'deny' };
    if (adblock) {
      const here = baseDomain(hostOf(win.webContents.getURL()));
      const there = hostOf(url);
      const sameSite = baseDomain(there) === here;
      const isLink = disposition === 'foreground-tab' || disposition === 'background-tab';
      if (isAd(url) || (!sameSite && !isLink && !LOGIN_HOSTS.test(there))) {
        blocked++;
        return { action: 'deny' };
      }
    }
    win.webContents.loadURL(url).catch(() => {});
    return { action: 'deny' };
  });
  // que una página no se quede trabada con "¿Seguro que quieres salir?" o con alertas
  win.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', () => {
    if (win && !win.isDestroyed()) win.webContents.reload();
  });
  win.webContents.on('unresponsive', () => {
    if (win && !win.isDestroyed()) win.webContents.forcefullyCrashRenderer();
  });
  // si una página no carga, se muestra un aviso con botón para reintentar
  win.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3 || !url || url.startsWith('data:')) return;
    const safe = (t) => String(t).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
    const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;background:#111317;color:#e5e7eb;font-family:Segoe UI,sans-serif;text-align:center">
      <div><div style="font-size:64px">🌐</div><h1 style="font-weight:600">No se pudo abrir la página</h1>
      <p style="color:#9ca3af;max-width:620px">${safe(url)}<br><br>Motivo: ${safe(desc || code)}</p>
      <p style="color:#9ca3af">Revisa tu internet. Si la página tiene protección contra bloqueadores, apaga el escudo verde y vuelve a intentar.</p>
      <a href="${safe(url)}" style="display:inline-block;margin-top:12px;padding:12px 26px;border-radius:12px;background:#0a84ff;color:#fff;text-decoration:none;font-size:18px">Reintentar</a></div></body>`;
    win.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).catch(() => {});
  });
  win.webContents.on('dom-ready', () => {
    win.webContents.executeJavaScript('window.alert=function(){};window.confirm=function(){return true};window.prompt=function(){return null};').catch(() => {});
    if (!adblock) return;
    win.webContents.insertCSS(HIDE_CSS).catch(() => {});
    if (/(^|\.)youtube\.com$/.test(hostOf(win.webContents.getURL()))) win.webContents.executeJavaScript(YT_SKIP).catch(() => {});
  });
  // también dentro de los reproductores (iframes) de las páginas
  win.webContents.on('did-frame-finish-load', () => {
    if (!adblock || !win) return;
    try {
      for (const f of win.webContents.mainFrame.framesInSubtree) {
        f.executeJavaScript(KILL_OVERLAYS).catch(() => {});
        if (f !== win.webContents.mainFrame) f.executeJavaScript(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(HIDE_CSS)}; (document.head || document.documentElement).appendChild(s); })()`).catch(() => {});
      }
    } catch {}
  });
  // una página no puede mandarte a otra de anuncios sin que tú le des clic
  win.webContents.on('will-navigate', (e, u) => {
    if (adblock && isAdHost(u)) {
      e.preventDefault();
      blocked++;
    }
  });
  win.webContents.on('did-navigate-in-page', () => {
    if (adblock && /(^|\.)youtube\.com$/.test(hostOf(win.webContents.getURL()))) win.webContents.executeJavaScript(YT_SKIP).catch(() => {});
  });
  win.loadURL(HOME);
  return win;
}

function sendFrame(res, buf) {
  try {
    res.write(`--cmxframe\r\nContent-Type: image/jpeg\r\nContent-Length: ${buf.length}\r\n\r\n`);
    res.write(buf);
    res.write('\r\n');
  } catch {
    viewers.delete(res);
  }
}

function toUrl(text) {
  const t = String(text || '').trim();
  if (!t) return HOME;
  if (/^https?:\/\//i.test(t)) return t;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(t) && !t.includes(' ')) return 'https://' + t;
  return 'https://www.google.com/search?q=' + encodeURIComponent(t);
}

function stateJson() {
  const wc = win && !win.isDestroyed() ? win.webContents : null;
  return {
    url: wc ? wc.getURL() : '',
    title: wc ? wc.getTitle() : '',
    loading: wc ? wc.isLoading() : false,
    canGoBack: wc ? wc.navigationHistory.canGoBack() : false,
    canGoForward: wc ? wc.navigationHistory.canGoForward() : false,
    blocked,
    adblock,
    drm: wc ? DRM_SITES.test(hostOf(wc.getURL())) : false,
    muted,
    width: W,
    height: H,
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (d) => {
      b += d;
      if (b.length > 1e5) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(b || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

const KEYMAP = { Enter: 'Return', Backspace: 'Backspace', Tab: 'Tab', Escape: 'Escape', Delete: 'Delete', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', ' ': 'Space' };

function doInput(ev) {
  const w = ensureWindow();
  const wc = w.webContents;
  const x = Math.round(Math.max(0, Math.min(W, +ev.x || 0)));
  const y = Math.round(Math.max(0, Math.min(H, +ev.y || 0)));
  const mods = Array.isArray(ev.mods) ? ev.mods : [];
  switch (ev.type) {
    case 'move':
      wc.sendInputEvent({ type: 'mouseMove', x, y, modifiers: mods });
      break;
    case 'down':
      wc.focus();
      wc.sendInputEvent({ type: 'mouseDown', x, y, button: ev.button || 'left', clickCount: ev.clicks || 1, modifiers: mods });
      break;
    case 'up':
      wc.sendInputEvent({ type: 'mouseUp', x, y, button: ev.button || 'left', clickCount: ev.clicks || 1, modifiers: mods });
      break;
    case 'wheel':
      wc.sendInputEvent({ type: 'mouseWheel', x, y, deltaX: -(+ev.dx || 0), deltaY: -(+ev.dy || 0), canScroll: true });
      break;
    case 'key': {
      const key = String(ev.key || '');
      if (mods.includes('control') && key.length === 1) {
        const k = key.toLowerCase();
        if (k === 'v') return wc.paste();
        if (k === 'c') return wc.copy();
        if (k === 'x') return wc.cut();
        if (k === 'a') return wc.selectAll();
        if (k === 'z') return wc.undo();
      }
      const code = KEYMAP[key] || (key.length === 1 ? key : null);
      if (!code) return;
      wc.sendInputEvent({ type: 'keyDown', keyCode: code, modifiers: mods });
      if (key.length === 1) wc.sendInputEvent({ type: 'char', keyCode: key, modifiers: mods });
      wc.sendInputEvent({ type: 'keyUp', keyCode: code, modifiers: mods });
      break;
    }
    case 'text':
      wc.insertText(String(ev.text || ''));
      break;
  }
}

function handleNavegadorRequest(req, res) {
  const url = new URL(req.url || '/', 'http://x');
  const p = url.pathname;
  if (!p.startsWith('/api/navegador')) return false;

  if (p === '/api/navegador/stream') {
    ensureWindow();
    res.writeHead(200, {
      'Content-Type': 'multipart/x-mixed-replace; boundary=cmxframe',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    });
    viewers.add(res);
    if (lastFrame) sendFrame(res, lastFrame);
    else win.webContents.invalidate();
    req.on('close', () => viewers.delete(res));
    return true;
  }
  if (p === '/api/navegador/estado') {
    ensureWindow();
    json(res, 200, stateJson());
    return true;
  }
  if (req.method === 'POST') {
    readBody(req).then((b) => {
      const w = ensureWindow();
      const wc = w.webContents;
      try {
        if (p === '/api/navegador/ir') wc.loadURL(toUrl(b.url)).catch(() => {});
        else if (p === '/api/navegador/atras') wc.navigationHistory.canGoBack() && wc.navigationHistory.goBack();
        else if (p === '/api/navegador/adelante') wc.navigationHistory.canGoForward() && wc.navigationHistory.goForward();
        else if (p === '/api/navegador/recargar') wc.reload();
        else if (p === '/api/navegador/externo') {
          const u = String(b.url || wc.getURL());
          if (/^https?:\/\//.test(u)) shell.openExternal(u);
        }
        else if (p === '/api/navegador/detener') wc.stop();
        else if (p === '/api/navegador/input') doInput(b);
        else if (p === '/api/navegador/bloqueador') {
          adblock = !!b.on;
          applyAdblock(wc.session);
          wc.reload();
        } else if (p === '/api/navegador/silencio') {
          muted = !!b.on;
          wc.setAudioMuted(muted);
        } else if (p === '/api/navegador/cerrar') {
          sockets.forEach((s) => s.close());
          viewers.forEach((r) => r.end());
          viewers.clear();
          lastFrame = null;
          w.destroy();
          win = null;
        }
      } catch {}
      json(res, 200, win ? stateJson() : { closed: true });
    });
    return true;
  }
  json(res, 404, { error: 'no existe' });
  return true;
}

// conexión rápida: cuadros (binario) hacia la app y clics/teclas de regreso
function attachNavegadorSocket(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    if (!(req.url || '').startsWith('/api/navegador/ws')) return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      ensureWindow();
      sockets.add(ws);
      if (lastFrame) ws.send(lastFrame);
      win.webContents.invalidate();
      ws.on('message', (raw, isBinary) => {
        if (isBinary) return;
        try {
          doInput(JSON.parse(String(raw)));
        } catch {}
      });
      ws.on('close', () => sockets.delete(ws));
    });
  });
}

module.exports = { handleNavegadorRequest, attachNavegadorSocket };
