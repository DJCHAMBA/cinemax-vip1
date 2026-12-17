const { spawn } = require('child_process');

function handleMusicRequest(req, res) {
  if (!req.url || (!req.url.startsWith('/api/musica/buscar') && !req.url.startsWith('/api/musica/letra'))) return false;
  const parsed = new URL(req.url, 'http://127.0.0.1');
  if (parsed.pathname === '/api/musica/letra') {
    const track = parsed.searchParams.get('track') || '';
    const artist = parsed.searchParams.get('artist') || '';
    fetch(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: track, artist_name: artist })}`, { headers: { 'User-Agent': 'CineMaxVIP/1.0 (desktop music player)' } })
      .then(r => r.ok ? r.json() : [])
      .then(items => {
        const item = (Array.isArray(items) ? items : []).find(x => x.syncedLyrics) || (Array.isArray(items) ? items : []).find(x => x.plainLyrics);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ lyrics: item?.syncedLyrics || item?.plainLyrics || null }));
      }).catch(() => { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ lyrics: null })); });
    return true;
  }
  const query = parsed.searchParams.get('q')?.trim();
  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(body));
  };
  if (!query) { send(400, { error: 'Escribe el nombre de una canción o artista.' }); return true; }

  const proc = spawn('yt-dlp', ['--dump-single-json', '--flat-playlist', '--playlist-end', '8', `ytsearch8:${query}`], { windowsHide: true });
  let output = '', error = '';
  proc.stdout.setEncoding('utf8'); proc.stderr.setEncoding('utf8');
  proc.stdout.on('data', chunk => { output += chunk; if (output.length > 2_000_000) proc.kill(); });
  proc.stderr.on('data', chunk => { error += chunk; });
  proc.on('error', () => send(503, { error: 'No se encontró yt-dlp. Instálalo y vuelve a abrir CineMax VIP.' }));
  proc.on('close', code => {
    if (res.writableEnded) return;
    try {
      const data = JSON.parse(output);
      const entries = (data.entries || []).filter(Boolean).map(item => ({
        id: item.id, title: item.title || 'Sin título', channel: item.channel || item.uploader || 'YouTube',
        thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${encodeURIComponent(item.id)}`,
        duration: Number(item.duration) || 0,
      }));
      send(200, { results: entries });
    } catch {
      send(502, { error: code === 0 ? 'No hubo resultados.' : (error.trim().split('\n').pop() || 'No se pudo buscar en YouTube.') });
    }
  });
  return true;
}

module.exports = { handleMusicRequest };
