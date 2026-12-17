// Salas del complejo: lee las carpetas "sala 2", "sala 3"... y sirve sus videos.
//
// Carpeta base:  Documentos\CineMax VIP\Salas\
//   sala 2\intro.mp4      <- sale primero
//   sala 2\trailer.mp4    <- (opcional) después de los intros
//   sala 2\Mi Pelicula.mp4 <- la película
//   sala 2\poster.jpg     <- (opcional) póster para la cartelera del lobby
const { app, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const VIDEO_EXT = new Set(['.mp4', '.m4v', '.webm', '.mkv', '.mov', '.ogv']);
const POSTER_NAMES = ['poster.jpg', 'poster.jpeg', 'poster.png', 'poster.webp'];
const MEDIA_MIME = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.ogv': 'video/ogg',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function getBaseDir() {
  return path.join(app.getPath('documents'), 'CineMax VIP', 'Salas');
}

const LEEME = `SALAS DE CINEMAX VIP
====================

Cada carpeta "sala N" es una sala del cine (la Sala 1 es la principal y no usa carpeta).

Cómo poner una película:
  1. Abre la carpeta de la sala, por ejemplo "sala 2".
  2. Copia ahí tu película (MP4 recomendado).
  3. Si pones un video llamado "intro.mp4", sale PRIMERO y luego la película.
     - Puedes poner varios: intro1.mp4, intro2.mp4... (salen en orden)
     - Los que se llamen "trailer..." o "anuncio..." salen después del intro.
  4. (Opcional) Pon una imagen "poster.jpg" para que salga en la cartelera del lobby.

¿Quieres más salas? Crea otra carpeta llamada "sala 5", "sala 6", etc.
Al volver al lobby de la app se actualizan solas.
`;

function ensureBaseDir() {
  const base = getBaseDir();
  try {
    if (!fs.existsSync(base)) {
      fs.mkdirSync(base, { recursive: true });
      for (const n of [2, 3, 4]) {
        fs.mkdirSync(path.join(base, `sala ${n}`), { recursive: true });
      }
    }
    const leeme = path.join(base, 'LEEME.txt');
    if (!fs.existsSync(leeme)) fs.writeFileSync(leeme, LEEME, 'utf8');
  } catch (err) {
    console.error('No se pudo crear la carpeta de salas:', err);
  }
  return base;
}

function listSalaDirs() {
  const base = ensureBaseDir();
  let entries = [];
  try {
    entries = fs.readdirSync(base, { withFileTypes: true });
  } catch {
    return [];
  }
  const salas = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const m = e.name.trim().match(/^sala\s*(\d+)$/i);
    if (!m) continue;
    const numero = parseInt(m[1], 10);
    if (numero < 2) continue; // la Sala 1 es la principal
    if (salas.some((s) => s.numero === numero)) continue;
    salas.push({ numero, dir: path.join(base, e.name) });
  }
  salas.sort((a, b) => a.numero - b.numero);
  return salas;
}

function findSalaDir(numero) {
  const sala = listSalaDirs().find((s) => s.numero === numero);
  return sala ? sala.dir : null;
}

// Orden: intro... -> trailer/anuncio... -> película(s)
function videoRank(name) {
  const n = name.toLowerCase();
  if (n.startsWith('intro')) return 0;
  if (/^(trailer|trailers|anuncio|anuncios|comercial|comerciales|promo)/.test(n)) return 1;
  return 2;
}

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

function describeSala({ numero, dir }) {
  let files = [];
  try {
    files = fs.readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile());
  } catch {
    files = [];
  }
  const videos = files
    .map((f) => f.name)
    .filter((name) => VIDEO_EXT.has(path.extname(name).toLowerCase()))
    .sort((a, b) => videoRank(a) - videoRank(b) || collator.compare(a, b))
    .map((name) => ({
      nombre: name,
      url: `/salas-media/${numero}/${encodeURIComponent(name)}`,
      tipo: ['intro', 'trailer', 'pelicula'][videoRank(name)],
    }));

  const posterFile = files.find((f) => POSTER_NAMES.includes(f.name.toLowerCase()));
  const pelicula = videos.find((v) => v.tipo === 'pelicula');
  const titulo = pelicula
    ? pelicula.nombre.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim()
    : null;

  return {
    numero,
    titulo,
    videos,
    poster: posterFile
      ? `/salas-media/${numero}/${encodeURIComponent(posterFile.name)}`
      : null,
  };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function serveMedia(req, res, filePath) {
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    const total = stats.size;
    const type = MEDIA_MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      // Necesario para poder adelantar/regresar el video
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? parseInt(m[1], 10) : 0;
      let end = m && m[2] ? parseInt(m[2], 10) : total - 1;
      if (m && !m[1] && m[2]) {
        start = Math.max(0, total - parseInt(m[2], 10));
        end = total - 1;
      }
      if (start >= total || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      end = Math.min(end, total - 1);
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Length': end - start + 1,
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': total,
      'Accept-Ranges': 'bytes',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

/** Devuelve true si la petición era de las salas y ya se respondió. */
function handleSalasRequest(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const p = url.pathname;

  if (p === '/api/salas') {
    const salas = listSalaDirs().map(describeSala);
    sendJson(res, 200, { carpeta: getBaseDir(), salas });
    return true;
  }

  if (p === '/api/abrir-carpeta') {
    const n = parseInt(url.searchParams.get('sala') || '', 10);
    const dir = (Number.isFinite(n) && findSalaDir(n)) || ensureBaseDir();
    shell.openPath(dir);
    sendJson(res, 200, { ok: true });
    return true;
  }

  const m = p.match(/^\/salas-media\/(\d+)\/([^/]+)$/);
  if (m) {
    const dir = findSalaDir(parseInt(m[1], 10));
    let name;
    try {
      name = decodeURIComponent(m[2]);
    } catch {
      name = '';
    }
    // Solo archivos que estén directo dentro de la carpeta de la sala
    if (!dir || !name || name !== path.basename(name)) {
      res.writeHead(404);
      res.end();
      return true;
    }
    serveMedia(req, res, path.join(dir, name));
    return true;
  }

  return false;
}

module.exports = { handleSalasRequest, ensureBaseDir };
