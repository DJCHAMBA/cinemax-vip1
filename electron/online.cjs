// Modo online: el anfitrión abre un servidor en el puerto 47810 (para Radmin VPN o la misma red).
//  - /sync          -> WebSocket: posiciones de los personajes y cambios de video
//  - /api/salas, /salas-media, /archive-media, /tv-proxy, /tv-transcode -> videos para el invitado
// El invitado NO puede abrir carpetas ni tocar los canales guardados del anfitrión.
const http = require('http');
const os = require('os');
const { WebSocketServer } = require('ws');

const PORT = 47810;
const COLORS = ['#F5B700', '#38BDF8', '#F472B6', '#34D399', '#A78BFA', '#FB923C', '#F87171', '#FACC15'];
// también música (YouTube Music), letras y búsqueda de YouTube para el celular o el compa
const ALLOWED = /^\/(api\/salas$|salas-media\/|archive-media\/|api\/archive\/|tv-proxy$|tv-transcode$|api\/ytm\/|api\/musica\/|api\/telefono\/youtube$)/;

let server = null;
let wss = null;
let handlers = [];
let nextId = 1;
const videoState = {}; // último estado de video por sala

function localIps() {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) ips.push(a.address);
    }
  }
  // Radmin VPN usa direcciones 26.x.x.x: esas primero
  return ips.sort((a, b) => Number(b.startsWith('26.')) - Number(a.startsWith('26.')));
}

function info() {
  return { activo: !!server, puerto: PORT, ips: localIps(), personas: wss ? wss.clients.size : 0 };
}

function broadcast(data, except) {
  if (!wss) return;
  const text = JSON.stringify(data);
  for (const c of wss.clients) {
    if (c !== except && c.peer && c.readyState === 1) c.send(text);
  }
}

function startHost() {
  if (server) return Promise.resolve(info());
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      const p = new URL(req.url || '/', 'http://x').pathname;
      if (!ALLOWED.test(p)) {
        res.writeHead(404);
        res.end();
        return;
      }
      try {
        for (const h of handlers) if (h(req, res)) return;
      } catch (e) {
        console.error(e);
      }
      if (!res.headersSent) res.writeHead(404);
      res.end();
    });

    const ws = new WebSocketServer({ server: srv, path: '/sync', maxPayload: 64 * 1024 });
    ws.on('connection', (sock) => {
      sock.peer = null;
      sock.on('message', (raw) => {
        let msg;
        try {
          msg = JSON.parse(String(raw));
        } catch {
          return;
        }
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'hello') {
          const id = nextId++;
          sock.peer = {
            id,
            name: String(msg.name || 'Invitado').slice(0, 24),
            color: COLORS[(id - 1) % COLORS.length],
          };
          const peers = [...ws.clients]
            .filter((c) => c !== sock && c.peer)
            .map((c) => c.peer);
          sock.send(JSON.stringify({ type: 'welcome', you: sock.peer, peers, video: videoState, srvNow: Date.now() }));
          broadcast({ type: 'join', peer: sock.peer }, sock);
          return;
        }
        if (!sock.peer) return;

        if (msg.type === 'pose') {
          broadcast(
            {
              type: 'pose',
              id: sock.peer.id,
              loc: String(msg.loc || ''),
              x: +msg.x || 0,
              y: +msg.y || 0,
              z: +msg.z || 0,
              yaw: +msg.yaw || 0,
              sentado: !!msg.sentado,
            },
            sock,
          );
          return;
        }

        if (msg.type === 'video') {
          const sala = String(msg.sala);
          const prev = videoState[sala] || {};
          const next = { ...prev, ...msg, type: 'video', from: sock.peer.id, srvAt: Date.now() };
          videoState[sala] = next;
          broadcast(next, sock);
          return;
        }

        // mensajes del iPhone entre amigos
        if (msg.type === 'chat') {
          const t = String(msg.text || '').slice(0, 500);
          if (t.trim()) broadcast({ type: 'chat', from: sock.peer, text: t, at: Date.now() });
        }
      });
      sock.on('close', () => {
        if (sock.peer) broadcast({ type: 'leave', id: sock.peer.id });
      });
    });

    srv.on('error', (e) => {
      server = null;
      wss = null;
      reject(e);
    });
    srv.listen(PORT, '0.0.0.0', () => {
      server = srv;
      wss = ws;
      resolve(info());
    });
  });
}

function stopHost() {
  if (wss) {
    for (const c of wss.clients) c.terminate();
    wss.close();
  }
  if (server) server.close();
  wss = null;
  server = null;
  for (const k of Object.keys(videoState)) delete videoState[k];
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

/** Rutas para la app local (127.0.0.1): crear/cerrar la sala online. */
function handleOnlineRequest(req, res) {
  const p = new URL(req.url || '/', 'http://x').pathname;
  if (p === '/api/online/host') {
    startHost()
      .then((d) => sendJson(res, 200, d))
      .catch((e) =>
        sendJson(res, 500, {
          error:
            e && e.code === 'EADDRINUSE'
              ? `El puerto ${PORT} está ocupado (¿ya hay otra app de CineMax abierta?)`
              : String(e && e.message ? e.message : e),
        }),
      );
    return true;
  }
  if (p === '/api/online/stop') {
    stopHost();
    sendJson(res, 200, { ok: true });
    return true;
  }
  if (p === '/api/online/info') {
    sendJson(res, 200, info());
    return true;
  }
  return false;
}

function setupOnline(routeHandlers) {
  handlers = routeHandlers;
}

module.exports = { setupOnline, handleOnlineRequest, stopHost, ONLINE_PORT: PORT };
