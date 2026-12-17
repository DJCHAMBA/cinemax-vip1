// Internet Archive (archive.org): buscador de películas y videos libres.
// La app pide todo a este servidor local, y este lo trae de archive.org.
// Así el video se puede mostrar en la pantalla 3D y se puede adelantar.
const { Readable } = require('stream');

const ID_RE = /^[A-Za-z0-9._-]+$/;
const PLAYABLE_EXT = ['.mp4', '.m4v', '.webm', '.ogv'];

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

async function search(q) {
  const query = `(${q}) AND mediatype:movies`;
  const url =
    'https://archive.org/services/search/v1/scrape?' +
    new URLSearchParams({
      q: query,
      fields: 'identifier,title,year,downloads',
      sorts: 'downloads desc',
      count: '100',
    }).toString();
  const r = await fetch(url, { headers: { 'User-Agent': 'CineMaxVIP/1.0' } });
  if (!r.ok) throw new Error(`archive.org respondió ${r.status}`);
  const data = await r.json();
  const items = (data.items || []).slice(0, 60).map((it) => ({
    id: it.identifier,
    title: Array.isArray(it.title) ? it.title[0] : it.title || it.identifier,
    year: it.year || null,
    downloads: it.downloads || 0,
  }));
  return { items, total: data.total || items.length };
}

// Calidad preferida por formato (más alto = mejor)
function formatScore(f) {
  const name = (f.name || '').toLowerCase();
  const fmt = (f.format || '').toLowerCase();
  if (fmt === 'h.264' || fmt === 'h.264 ia' || fmt === 'mpeg4' ) return 5;
  if (name.endsWith('.mp4') && !fmt.includes('512kb')) return 4;
  if (fmt.includes('512kb')) return 3;
  if (name.endsWith('.webm')) return 2;
  if (name.endsWith('.ogv')) return 1;
  return 0;
}

async function files(id) {
  const r = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
    headers: { 'User-Agent': 'CineMaxVIP/1.0' },
  });
  if (!r.ok) throw new Error(`archive.org respondió ${r.status}`);
  const data = await r.json();
  const title =
    (data.metadata && (Array.isArray(data.metadata.title) ? data.metadata.title[0] : data.metadata.title)) || id;

  // Un video por "nombre base", con el mejor formato disponible
  const best = new Map();
  for (const f of data.files || []) {
    const name = f.name || '';
    const lower = name.toLowerCase();
    if (!PLAYABLE_EXT.some((e) => lower.endsWith(e))) continue;
    if (lower.includes('.thumbs/') || lower.endsWith('_sample.mp4')) continue;
    const base = lower.replace(/(_512kb)?\.(mp4|m4v|webm|ogv)$/, '');
    const score = formatScore(f);
    const prev = best.get(base);
    if (!prev || score > prev.score) best.set(base, { f, score });
  }
  const list = [...best.values()]
    .map(({ f }) => ({
      name: f.name,
      label: f.title || f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' '),
      length: f.length ? Number(f.length) : null,
      url: `/archive-media/${id}/${f.name.split('/').map(encodeURIComponent).join('/')}`,
      directUrl: `https://archive.org/download/${id}/${f.name.split('/').map(encodeURIComponent).join('/')}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  return { id, title, files: list.slice(0, 200) };
}

async function proxyMedia(req, res, id, filePath) {
  const target = `https://archive.org/download/${id}/${filePath}`;
  const controller = new AbortController();
  req.on('close', () => controller.abort());
  const headers = { 'User-Agent': 'CineMaxVIP/1.0' };
  if (req.headers.range) headers.Range = req.headers.range;
  let upstream;
  try {
    upstream = await fetch(target, { headers, redirect: 'follow', signal: controller.signal });
  } catch {
    if (!res.headersSent) {
      res.writeHead(502);
      res.end();
    }
    return;
  }
  const out = { 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  for (const h of ['content-type', 'content-length', 'content-range']) {
    const v = upstream.headers.get(h);
    if (v) out[h] = v;
  }
  res.writeHead(upstream.status, out);
  if (!upstream.body || req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = Readable.fromWeb(upstream.body);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

/** Devuelve true si la petición era del Internet Archive. */
function handleArchiveRequest(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const p = url.pathname;

  if (p === '/api/archive/search') {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
    if (!q) {
      sendJson(res, 200, { items: [], total: 0 });
      return true;
    }
    search(q)
      .then((d) => sendJson(res, 200, d))
      .catch((e) => sendJson(res, 502, { error: String(e.message || e) }));
    return true;
  }

  if (p === '/api/archive/files') {
    const id = url.searchParams.get('id') || '';
    if (!ID_RE.test(id)) {
      sendJson(res, 400, { error: 'id inválido' });
      return true;
    }
    files(id)
      .then((d) => sendJson(res, 200, d))
      .catch((e) => sendJson(res, 502, { error: String(e.message || e) }));
    return true;
  }

  const m = p.match(/^\/archive-media\/([A-Za-z0-9._-]+)\/(.+)$/);
  if (m) {
    // Re-codificar cada parte de la ruta del archivo (sin permitir "..")
    const parts = m[2].split('/').map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return '';
      }
    });
    if (parts.some((s) => !s || s === '.' || s === '..')) {
      res.writeHead(400);
      res.end();
      return true;
    }
    proxyMedia(req, res, m[1], parts.map(encodeURIComponent).join('/'));
    return true;
  }

  return false;
}

module.exports = { handleArchiveRequest };
