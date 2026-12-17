// Apps del iPhone de CineMax VIP: notas/ajustes guardados, cámara (fotos del cine) y búsqueda de YouTube
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const baseDir = () => path.join(app.getPath('documents'), 'CineMax VIP');
const stateFile = () => path.join(baseDir(), 'telefono.json');
const photosDir = () => path.join(baseDir(), 'Fotos');

function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function readBody(req, limit = 2e6) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (d) => {
      b += d;
      if (b.length > limit) req.destroy();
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

function mainWindow() {
  return BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && !w.webContents.isOffscreen()) || null;
}

// ---------- búsqueda de YouTube (videos normales) ----------
const KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const text = (o) => (!o ? '' : o.simpleText || (Array.isArray(o.runs) ? o.runs.map((r) => r.text).join('') : ''));
async function ytSearch(q) {
  const r = await fetch(`https://www.youtube.com/youtubei/v1/search?key=${KEY}&prettyPrint=false`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36' },
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: '2.20250312.04.00', hl: 'es', gl: 'MX' } }, query: q, params: 'EgIQAQ%3D%3D' }),
  });
  const d = await r.json();
  const out = [];
  const walk = (n) => {
    if (out.length >= 30 || !n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.videoRenderer && n.videoRenderer.videoId) {
      const v = n.videoRenderer;
      const th = (v.thumbnail && v.thumbnail.thumbnails) || [];
      out.push({
        id: v.videoId,
        title: text(v.title),
        channel: text(v.ownerText || v.longBylineText),
        duration: text(v.lengthText) || 'EN VIVO',
        views: text(v.shortViewCountText || v.viewCountText),
        ago: text(v.publishedTimeText),
        thumbnail: (th[th.length - 1] || {}).url || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      });
      return;
    }
    for (const k in n) walk(n[k]);
  };
  walk(d.contents);
  return out;
}

function handleTelefonoRequest(req, res) {
  const url = new URL(req.url || '/', 'http://x');
  const p = url.pathname;
  if (!p.startsWith('/api/telefono')) return false;

  if (p === '/api/telefono/estado') {
    if (req.method === 'POST') {
      readBody(req).then((b) => {
        try {
          fs.mkdirSync(baseDir(), { recursive: true });
          fs.writeFileSync(stateFile(), JSON.stringify(b));
          json(res, 200, { ok: true });
        } catch (e) {
          json(res, 500, { error: String(e.message || e) });
        }
      });
    } else {
      let d = {};
      try {
        d = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
      } catch {}
      json(res, 200, d);
    }
    return true;
  }

  // Cámara: toma foto de lo que se ve en la app (el área del visor)
  if (p === '/api/telefono/foto' && req.method === 'POST') {
    readBody(req).then(async (b) => {
      const w = mainWindow();
      if (!w) return json(res, 500, { error: 'sin ventana' });
      try {
        const rect = b && b.w > 10 && b.h > 10 ? { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.w), height: Math.round(b.h) } : undefined;
        const img = await w.webContents.capturePage(rect);
        fs.mkdirSync(photosDir(), { recursive: true });
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const name = `IMG_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.jpg`;
        fs.writeFileSync(path.join(photosDir(), name), img.toJPEG(90));
        json(res, 200, { name });
      } catch (e) {
        json(res, 500, { error: String(e.message || e) });
      }
    });
    return true;
  }
  if (p === '/api/telefono/fotos') {
    let list = [];
    try {
      list = fs
        .readdirSync(photosDir())
        .filter((n) => /\.(jpe?g|png)$/i.test(n))
        .map((n) => ({ name: n, t: fs.statSync(path.join(photosDir(), n)).mtimeMs }))
        .sort((a, b) => b.t - a.t);
    } catch {}
    json(res, 200, { fotos: list, carpeta: photosDir() });
    return true;
  }
  const fm = p.match(/^\/api\/telefono\/fotos\/([\w.-]+)$/);
  if (fm) {
    const f = path.join(photosDir(), fm[1]);
    if (req.method === 'DELETE') {
      try {
        fs.rmSync(f, { force: true });
      } catch {}
      json(res, 200, { ok: true });
      return true;
    }
    fs.readFile(f, (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': f.endsWith('.png') ? 'image/png' : 'image/jpeg', 'Cache-Control': 'max-age=3600' });
      res.end(data);
    });
    return true;
  }

  if (p === '/api/telefono/youtube') {
    const q = (url.searchParams.get('q') || '').trim();
    ytSearch(q || 'tendencias México')
      .then((items) => json(res, 200, { items }))
      .catch(() => json(res, 502, { error: 'Sin conexión a YouTube', items: [] }));
    return true;
  }

  json(res, 404, { error: 'no existe' });
  return true;
}

module.exports = { handleTelefonoRequest };
