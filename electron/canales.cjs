// Canales en vivo guardados + "puente" para canales que no dejan verse desde otras apps.
// Los canales se guardan en: Documentos\CineMax VIP\canales.json
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { spawn } = require('child_process');

// ffmpeg viene incluido en la app (paquete ffmpeg-static)
let ffmpegPath = null;
try {
  ffmpegPath = require('ffmpeg-static');
  if (ffmpegPath && ffmpegPath.includes('app.asar')) {
    ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked');
  }
} catch {
  ffmpegPath = null;
}

function canalesFile() {
  return path.join(app.getPath('documents'), 'CineMax VIP', 'canales.json');
}

function readCanales() {
  try {
    const data = JSON.parse(fs.readFileSync(canalesFile(), 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeCanales(list) {
  const file = canalesFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const clean = list
    .filter((c) => c && typeof c.url === 'string' && /^https?:\/\//i.test(c.url))
    .slice(0, 500)
    .map((c) => ({
      nombre: String(c.nombre || 'Canal').slice(0, 80),
      url: c.url.slice(0, 2000),
    }));
  fs.writeFileSync(file, JSON.stringify(clean, null, 2), 'utf8');
  return clean;
}

function readBody(req, limit = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('muy grande'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

// ---- Puente para listas .m3u8: reescribe cada enlace para que pase por aquí ----
const proxify = (absUrl) => `/tv-proxy?url=${encodeURIComponent(absUrl)}`;

function rewritePlaylist(text, baseUrl) {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith('#')) {
        // URI="..." dentro de etiquetas (claves, audios, subtítulos)
        return line.replace(/URI="([^"]+)"/g, (_m, u) => {
          try {
            return `URI="${proxify(new URL(u, baseUrl).href)}"`;
          } catch {
            return _m;
          }
        });
      }
      try {
        return proxify(new URL(t, baseUrl).href);
      } catch {
        return line;
      }
    })
    .join('\n');
}

async function tvProxy(req, res, target) {
  const controller = new AbortController();
  req.on('close', () => controller.abort());
  const headers = { 'User-Agent': 'Mozilla/5.0 CineMaxVIP/1.0' };
  if (req.headers.range) headers.Range = req.headers.range;
  let up;
  try {
    up = await fetch(target, { headers, redirect: 'follow', signal: controller.signal });
  } catch {
    if (!res.headersSent) {
      res.writeHead(502);
      res.end();
    }
    return;
  }
  const type = (up.headers.get('content-type') || '').toLowerCase();
  const finalUrl = up.url || target;
  const looksM3u8 =
    type.includes('mpegurl') || /\.m3u8?(\?|$)/i.test(new URL(finalUrl).pathname);

  if (looksM3u8 && up.ok) {
    const text = await up.text();
    if (text.trimStart().startsWith('#EXTM3U')) {
      res.writeHead(200, {
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'no-store',
      });
      res.end(rewritePlaylist(text, finalUrl));
      return;
    }
    res.writeHead(up.status, { 'Content-Type': type || 'text/plain' });
    res.end(text);
    return;
  }

  const out = { 'Cache-Control': 'no-store' };
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const v = up.headers.get(h);
    if (v) out[h] = v;
  }
  res.writeHead(up.status, out);
  if (!up.body || req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = Readable.fromWeb(up.body);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

// ---- Canales con audio Dolby (AC-3) u otros formatos que la app no puede leer ----
// ffmpeg deja el video igual y convierte solo el audio a AAC, en vivo.
function tvTranscode(req, res, target, mode) {
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    res.writeHead(501, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ffmpeg no está disponible');
    return;
  }
  const args = [
    '-hide_banner',
    '-loglevel', 'error',
    '-user_agent', 'Mozilla/5.0 CineMaxVIP/1.0',
    '-reconnect', '1',
    '-reconnect_streamed', '1',
    '-reconnect_delay_max', '5',
    '-i', target,
    '-map', '0:v:0?',
    '-map', '0:a:0?',
    // Video: se vuelve a codificar en H.264 normal (quita el entrelazado de la TV),
    // porque muchos canales de TV traen un video que la app no puede mostrar tal cual.
    ...(mode === 'copy'
      ? ['-c:v', 'copy']
      : [
          '-vf', 'yadif=mode=0:deint=interlaced,scale=-2:720',
          '-c:v', 'libx264',
          '-preset', 'veryfast',
          '-tune', 'zerolatency',
          '-pix_fmt', 'yuv420p',
          '-profile:v', 'high',
          '-g', '60',
          '-bf', '0',
          '-b:v', '3500k',
          '-maxrate', '4500k',
          '-bufsize', '6000k',
        ]),
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ac', '2',
    '-f', 'mp4',
    '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
    'pipe:1',
  ];
  const ff = spawn(ffmpegPath, args, { windowsHide: true });
  let started = false;
  ff.stdout.once('data', () => {
    started = true;
  });
  res.writeHead(200, {
    'Content-Type': 'video/mp4',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
  });
  ff.stdout.pipe(res);
  ff.stderr.on('data', (d) => console.error('[ffmpeg]', String(d).trim()));
  const stop = () => {
    try {
      ff.kill('SIGKILL');
    } catch {
      /* ya terminó */
    }
  };
  req.on('close', stop);
  res.on('close', stop);
  ff.on('exit', () => {
    if (!started) res.destroy();
    else res.end();
  });
}

/** Devuelve true si la petición era de canales y ya se respondió. */
function handleCanalesRequest(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');

  if (url.pathname === '/api/canales') {
    if (req.method === 'POST') {
      readBody(req)
        .then((body) => sendJson(res, 200, { canales: writeCanales(JSON.parse(body)) }))
        .catch(() => sendJson(res, 400, { error: 'datos inválidos' }));
      return true;
    }
    sendJson(res, 200, { canales: readCanales() });
    return true;
  }

  if (url.pathname === '/tv-transcode') {
    const target = url.searchParams.get('url') || '';
    if (!/^https?:\/\//i.test(target)) {
      res.writeHead(400);
      res.end();
      return true;
    }
    tvTranscode(req, res, target, url.searchParams.get('mode') || 'x264');
    return true;
  }

  if (url.pathname === '/tv-proxy') {
    const target = url.searchParams.get('url') || '';
    if (!/^https?:\/\//i.test(target)) {
      res.writeHead(400);
      res.end();
      return true;
    }
    tvProxy(req, res, target).catch(() => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    return true;
  }

  return false;
}

module.exports = { handleCanalesRequest };
