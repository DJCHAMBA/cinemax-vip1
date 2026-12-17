// PocoyiTUBE Music dentro de CineMax VIP.
// Motor de YouTube Music (InnerTube, igual que la app PocoyiTUBE para Windows):
//   /api/ytm/home                 -> secciones del inicio (Inicio + Éxitos)
//   /api/ytm/search?q=&tipo=      -> canciones | videos | albumes | listas | artistas
//   /api/ytm/browse?id=&params=   -> álbum, playlist o artista
//   /api/ytm/next?id=             -> "A continuación" (autoplay)
//   /api/ytm/audio/<videoId>      -> el audio, pasando por aquí (para el sonido de cine)
//   /api/ytm/estado               -> biblioteca guardada (favoritos, recientes, búsquedas)
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { spawn } = require('child_process');

const KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const WEB_REMIX = { clientName: 'WEB_REMIX', clientVersion: '1.20240122.01.00', hl: 'es', gl: 'MX' };
const WEB_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const VISION_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const VR_UA =
  'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';

const SEARCH_PARAMS = {
  canciones: ['EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D', 'song'],
  videos: ['EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D', 'video'],
  albumes: ['EgWKAQIYAWoKEAkQChAFEAMQBA%3D%3D', 'album'],
  listas: ['EgWKAQIoAWoKEAkQChAFEAMQBA%3D%3D', 'playlist'],
  artistas: ['EgWKAQIgAWoKEAkQChAFEAMQBA%3D%3D', 'artist'],
};

const PLAYER_CLIENTS = [
  {
    body: { clientName: 'VISIONOS', clientVersion: '1.02', deviceMake: 'Apple', deviceModel: 'RealityDevice17,1', osName: 'visionOS', osVersion: '26.5.23O471' },
    headers: { 'User-Agent': VISION_UA },
  },
  {
    body: { clientName: 'ANDROID_VR', clientVersion: '1.65.10', deviceMake: 'Oculus', deviceModel: 'Quest 3', osName: 'Android', osVersion: '12L', androidSdkVersion: 32 },
    headers: { 'User-Agent': VR_UA, 'X-YouTube-Client-Name': '28', 'X-YouTube-Client-Version': '1.65.10' },
  },
];

// ---------------- utilidades para leer las respuestas ----------------
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : '');
const nonBlank = (v) => (typeof v === 'string' && v.trim() ? v : null);
const dig = (node, keys) => {
  let cur = node;
  for (const k of keys) {
    if (typeof k === 'number') {
      if (!Array.isArray(cur)) return null;
    } else if (!isObj(cur)) return null;
    cur = cur[k];
  }
  return cur;
};
const runsText = (obj) => {
  if (!isObj(obj)) return '';
  if (!Array.isArray(obj.runs)) return str(obj.simpleText);
  return obj.runs.map((r) => str(r && r.text)).join('');
};
const parseLength = (text) => {
  const parts = String(text || '').trim().split(':').map((x) => parseInt(x, 10)).filter((n) => !isNaN(n));
  return parts.reduce((t, p) => t * 60 + p, 0);
};
const upgradeThumb = (url) => {
  if (!url || !url.includes('googleusercontent.com/')) return url || '';
  const i = url.indexOf('=w');
  return i < 0 ? url : `${url.slice(0, i)}=w600-h600-l90-rj`;
};
const largestThumb = (thumbs, upgrade = true) => {
  if (!Array.isArray(thumbs)) return '';
  let best = '';
  let bw = -1;
  for (const t of thumbs) {
    if (!isObj(t)) continue;
    const w = Number(t.width) || 0;
    if (str(t.url) && w >= bw) {
      bw = w;
      best = t.url;
    }
  }
  return upgrade ? upgradeThumb(best) : best;
};
const hasExplicit = (node) => {
  if (Array.isArray(node)) return node.some(hasExplicit);
  if (!isObj(node)) return false;
  if (node.iconType === 'MUSIC_EXPLICIT_BADGE') return true;
  return Object.values(node).some(hasExplicit);
};
const endpointInfo = (ep, text = '') => {
  const browse = isObj(ep) ? ep.browseEndpoint : null;
  return {
    text,
    browseId: nonBlank(browse && browse.browseId),
    browseParams: nonBlank(browse && browse.params),
    pageType: nonBlank(dig(browse, ['browseEndpointContextSupportedConfigs', 'browseEndpointContextMusicConfig', 'pageType'])),
    videoId: nonBlank(dig(ep, ['watchEndpoint', 'videoId'])),
  };
};
const ytmRuns = (obj) =>
  isObj(obj) && Array.isArray(obj.runs)
    ? obj.runs.filter(isObj).map((r) => endpointInfo(r.navigationEndpoint, str(r.text)))
    : [];
const thumbsOf = (renderer, key) =>
  largestThumb(dig(renderer, [key, 'musicThumbnailRenderer', 'thumbnail', 'thumbnails']));

const TYPE_WORDS = new Set(['Canción', 'Song', 'Video', 'Álbum', 'Album', 'Single', 'Sencillo', 'EP', 'Lista de reproducción', 'Lista', 'Playlist', 'Artista', 'Artist', 'Perfil', 'Profile']);

function buildItem({ title, subtitleRuns, videoId, browseId, browseParams, pageType, thumbnail, explicit, duration, forcedKind }) {
  if (!title.trim() && !videoId && !browseId) return null;
  const subtitle = subtitleRuns.map((r) => r.text).join('').trim();
  const parts = subtitle.split(' • ').map((p) => p.trim()).filter(Boolean);
  const first = parts[0] || '';
  const yearMatch = subtitle.match(/\b(19|20)\d{2}\b/);
  if (duration <= 0) {
    const d = [...parts].reverse().find((p) => /^\d{1,2}:\d{2}(:\d{2})?$/.test(p));
    if (d) duration = parseLength(d);
  }
  let kind;
  if (videoId) kind = forcedKind === 'video' || first === 'Video' ? 'video' : 'song';
  else if (pageType === 'MUSIC_PAGE_TYPE_ARTIST') kind = 'artist';
  else if (pageType === 'MUSIC_PAGE_TYPE_USER_CHANNEL') kind = 'profile';
  else if (pageType === 'MUSIC_PAGE_TYPE_ALBUM' || (browseId || '').startsWith('MPRE'))
    kind = first === 'Single' || first === 'Sencillo' ? 'single' : first === 'EP' ? 'ep' : 'album';
  else if (pageType === 'MUSIC_PAGE_TYPE_PLAYLIST' || /^(VL|PL|RD)/.test(browseId || '')) kind = 'playlist';
  else if (first === 'Artista') kind = 'artist';
  else if ((browseId || '').startsWith('UC')) kind = 'profile';
  else kind = forcedKind || 'playlist';

  const artistRun = subtitleRuns.find((r) => r.pageType === 'MUSIC_PAGE_TYPE_ARTIST' && r.browseId);
  const albumRun = subtitleRuns.find((r) => r.pageType === 'MUSIC_PAGE_TYPE_ALBUM' && r.browseId);
  const meaningful = parts.filter((p) => {
    const l = p.toLowerCase();
    return (
      !TYPE_WORDS.has(p) &&
      !/^\d{1,2}:\d{2}(:\d{2})?$/.test(p) &&
      !/^(19|20)\d{2}$/.test(p) &&
      !l.includes('oyentes mensuales') &&
      !l.includes('monthly listeners') &&
      !l.includes('visualizaciones') &&
      !l.includes('reproducciones') &&
      !l.includes('views')
    );
  });
  let channel;
  if (artistRun) channel = artistRun.text.trim();
  else if (kind === 'artist' || kind === 'profile') channel = parts.slice(1).join(' • ') || subtitle;
  else channel = meaningful[0] || '';

  const base = {
    title,
    channel,
    subtitle,
    thumbnail,
    explicit,
    kind,
    year: yearMatch ? Number(yearMatch[0]) : null,
    artistId: artistRun ? artistRun.browseId : null,
    albumId: albumRun ? albumRun.browseId : null,
    album: albumRun ? albumRun.text.trim() : null,
  };
  if (videoId) return { ...base, id: videoId, duration };
  if (browseId) return { ...base, id: browseId, browseId, browseParams, duration: 0 };
  return null;
}

function parseItem(wrapper, forcedKind) {
  const two = isObj(wrapper) && wrapper.musicTwoRowItemRenderer;
  if (isObj(two)) {
    const nav = endpointInfo(two.navigationEndpoint);
    return buildItem({
      title: runsText(two.title),
      subtitleRuns: ytmRuns(two.subtitle),
      videoId: nav.videoId,
      browseId: nav.browseId,
      browseParams: nav.browseParams,
      pageType: nav.pageType,
      thumbnail: thumbsOf(two, 'thumbnailRenderer'),
      explicit: hasExplicit(two.subtitleBadges),
      duration: 0,
      forcedKind,
    });
  }
  const li = isObj(wrapper) && wrapper.musicResponsiveListItemRenderer;
  if (isObj(li)) {
    const cols = Array.isArray(li.flexColumns) ? li.flexColumns : [];
    const col = (i) => (cols[i] && cols[i].musicResponsiveListItemFlexColumnRenderer) || null;
    const titleRuns = ytmRuns(col(0) && col(0).text);
    const nav = endpointInfo(li.navigationEndpoint);
    let videoId = nav.videoId || (titleRuns.find((r) => r.videoId) || {}).videoId || null;
    videoId =
      videoId ||
      nonBlank(dig(li, ['overlay', 'musicItemThumbnailOverlayRenderer', 'content', 'musicPlayButtonRenderer', 'playNavigationEndpoint', 'watchEndpoint', 'videoId'])) ||
      nonBlank(dig(li, ['playlistItemData', 'videoId']));
    const titleBrowse = titleRuns.find((r) => r.browseId);
    let duration = 0;
    for (const raw of Array.isArray(li.fixedColumns) ? li.fixedColumns : []) {
      const t = runsText(dig(raw, ['musicResponsiveListItemFixedColumnRenderer', 'text']));
      if (t.includes(':') && parseLength(t) > 0) {
        duration = parseLength(t);
        break;
      }
    }
    // la tercera columna a veces trae el álbum
    const subRuns = [...ytmRuns(col(1) && col(1).text)];
    const c2 = ytmRuns(col(2) && col(2).text);
    if (c2.length && !subRuns.some((r) => r.pageType === 'MUSIC_PAGE_TYPE_ALBUM')) {
      subRuns.push({ text: ' • ' }, ...c2);
    }
    return buildItem({
      title: runsText(col(0) && col(0).text),
      subtitleRuns: subRuns,
      videoId,
      browseId: nav.browseId || (titleBrowse && titleBrowse.browseId) || null,
      browseParams: nav.browseParams || (titleBrowse && titleBrowse.browseParams) || null,
      pageType: nav.pageType || (titleBrowse && titleBrowse.pageType) || null,
      thumbnail: thumbsOf(li, 'thumbnail'),
      explicit: hasExplicit(li.badges),
      duration,
      forcedKind,
    });
  }
  return null;
}

function shelfTitle(shelf) {
  let t = runsText(shelf.title);
  if (!t.trim()) t = runsText(dig(shelf, ['header', 'musicCarouselShelfBasicHeaderRenderer', 'title']));
  if (!t.trim()) t = runsText(dig(shelf, ['header', 'musicShelfHeaderRenderer', 'title']));
  return t.trim();
}
function shelfSubtitle(shelf) {
  return runsText(dig(shelf, ['header', 'musicCarouselShelfBasicHeaderRenderer', 'strapline'])).trim();
}

function sectionContents(root) {
  const out = [];
  const addList = (node) => {
    const c = dig(node, ['sectionListRenderer', 'contents']);
    if (Array.isArray(c)) out.push(c);
  };
  const addTabs = (tabs) => {
    if (Array.isArray(tabs)) for (const t of tabs) addList(dig(t, ['tabRenderer', 'content']));
  };
  const contents = root && root.contents;
  addTabs(dig(contents, ['singleColumnBrowseResultsRenderer', 'tabs']));
  const two = dig(contents, ['twoColumnBrowseResultsRenderer']);
  addList(two && two.secondaryContents);
  addTabs(two && two.tabs);
  addList(contents);
  const cont = dig(root, ['continuationContents', 'sectionListContinuation', 'contents']);
  if (Array.isArray(cont)) out.push(cont);
  return out;
}

function parseSections(root, max = 20) {
  const out = [];
  for (const contents of sectionContents(root)) {
    for (const raw of contents) {
      if (!isObj(raw)) continue;
      const isListR = isObj(raw.musicShelfRenderer) || isObj(raw.musicPlaylistShelfRenderer);
      const shelf = raw.musicCarouselShelfRenderer || raw.musicShelfRenderer || raw.musicPlaylistShelfRenderer;
      if (!isObj(shelf)) continue;
      const title = shelfTitle(shelf);
      const items = (Array.isArray(shelf.contents) ? shelf.contents : [])
        .slice(0, max)
        .map((w) => parseItem(w))
        .filter(Boolean);
      if (!items.length) continue;
      const lt = title.toLowerCase();
      const isList =
        isListR ||
        lt === 'quick picks' ||
        lt === 'selección rápida' ||
        lt === 'escuchar de nuevo' ||
        lt === 'listen again' ||
        // carrusel de canciones sueltas (sin portada cuadrada grande): se ve como lista
        (items.every((i) => i.kind === 'song' || i.kind === 'video') &&
          isObj(raw.musicCarouselShelfRenderer) &&
          Array.isArray(shelf.contents) &&
          isObj(shelf.contents[0] && shelf.contents[0].musicResponsiveListItemRenderer));
      out.push({ title: title || 'Canciones', subtitle: shelfSubtitle(shelf), isList, items });
    }
  }
  return out;
}

function headerOf(root, keys) {
  const header = root && root.header;
  for (const k of keys) if (isObj(header && header[k])) return header[k];
  for (const contents of sectionContents(root)) {
    for (const raw of contents) {
      if (!isObj(raw)) continue;
      for (const k of keys) if (isObj(raw[k])) return raw[k];
    }
  }
  return null;
}
function headerThumb(h, upgrade) {
  if (!h) return '';
  const cands = [
    dig(h, ['thumbnail', 'musicThumbnailRenderer', 'thumbnail', 'thumbnails']),
    dig(h, ['thumbnail', 'croppedSquareThumbnailRenderer', 'thumbnail', 'thumbnails']),
    dig(h, ['thumbnail', 'thumbnails']),
    dig(h, ['foregroundThumbnail', 'musicThumbnailRenderer', 'thumbnail', 'thumbnails']),
  ];
  for (const c of cands) {
    const u = largestThumb(c, upgrade);
    if (u) return u;
  }
  return '';
}

function collectSongsAny(node) {
  const out = [];
  const seen = new Set();
  const walk = (n) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!isObj(n)) return;
    if (n.musicResponsiveListItemRenderer) {
      const it = parseItem(n);
      if (it && !it.browseId && !seen.has(it.id)) {
        seen.add(it.id);
        out.push(it);
      }
      return;
    }
    Object.values(n).forEach(walk);
  };
  walk(node);
  return out;
}

function collectSongs(root) {
  const out = [];
  const seen = new Set();
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!isObj(node)) return;
    if (node.musicResponsiveListItemRenderer) {
      const it = parseItem(node);
      if (it && !it.browseId && !seen.has(it.id)) {
        seen.add(it.id);
        out.push(it);
      }
      return;
    }
    for (const v of Object.values(node)) walk(v);
  };
  for (const c of sectionContents(root)) walk(c);
  const cont = dig(root, ['continuationContents']);
  if (cont) walk(cont);
  return out;
}

function panelItems(root, videoId, limit = 25) {
  const tabs = dig(root, ['contents', 'singleColumnMusicWatchNextResultsRenderer', 'tabbedRenderer', 'watchNextTabbedResultsRenderer', 'tabs']);
  if (!Array.isArray(tabs)) return { items: [], automix: null };
  let panel = null;
  for (const t of tabs) {
    const p = dig(t, ['tabRenderer', 'content', 'musicQueueRenderer', 'content', 'playlistPanelRenderer', 'contents']);
    if (Array.isArray(p)) {
      panel = p;
      break;
    }
  }
  if (!panel) return { items: [], automix: null };
  const items = [];
  const seen = new Set([videoId]);
  let automix = null;
  for (const raw of panel) {
    const am = dig(raw, ['automixPreviewVideoRenderer', 'content', 'automixPlaylistVideoRenderer', 'navigationEndpoint', 'watchPlaylistEndpoint']);
    if (am && nonBlank(am.playlistId)) automix = { playlistId: am.playlistId, params: nonBlank(am.params) };
    const r = isObj(raw) && raw.playlistPanelVideoRenderer;
    if (!isObj(r) || items.length >= limit) continue;
    const id = nonBlank(r.videoId) || nonBlank(dig(r, ['navigationEndpoint', 'watchEndpoint', 'videoId']));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const title = runsText(r.title);
    if (!title.trim()) continue;
    const by = dig(r, ['longBylineText', 'runs']);
    let artist = Array.isArray(by) && by[0] ? str(by[0].text) : '';
    if (!artist.trim()) artist = runsText(r.shortBylineText);
    const thumb = largestThumb(dig(r, ['thumbnail', 'thumbnails']));
    items.push({
      id,
      title,
      channel: artist.trim() || 'YouTube',
      thumbnail: thumb || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      duration: parseLength(runsText(r.lengthText)),
      kind: 'song',
    });
  }
  return { items, automix };
}

// ---------------- llamadas a YouTube Music ----------------
async function postMusic(endpoint, body) {
  const r = await fetch(`https://music.youtube.com/youtubei/v1/${endpoint}?key=${KEY}&prettyPrint=false`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': WEB_UA,
      Origin: 'https://music.youtube.com',
      Referer: 'https://music.youtube.com/',
    },
    body: JSON.stringify({ context: { client: WEB_REMIX }, ...body }),
  });
  if (!r.ok) throw new Error(`YouTube Music respondió ${r.status}`);
  return r.json();
}

let lastHome = [];
async function homePages() {
  const out = [];
  let root = await postMusic('browse', { browseId: 'FEmusic_home' });
  out.push(...parseSections(root));
  // el inicio viene por partes: pedir unas más
  for (let i = 0; i < 4; i++) {
    const token = nonBlank(
      dig(root, ['contents', 'singleColumnBrowseResultsRenderer', 'tabs', 0, 'tabRenderer', 'content', 'sectionListRenderer', 'continuations', 0, 'nextContinuationData', 'continuation']) ||
        dig(root, ['continuationContents', 'sectionListContinuation', 'continuations', 0, 'nextContinuationData', 'continuation']),
    );
    if (!token) break;
    root = await postMusic('browse', { continuation: token }).catch(() => null);
    if (!root) break;
    out.push(...parseSections(root));
  }
  return out;
}

async function getHome() {
  const pages = await Promise.all([
    homePages().catch(() => []),
    postMusic('browse', { browseId: 'FEmusic_explore' }).then(parseSections).catch(() => []),
    postMusic('browse', { browseId: 'FEmusic_charts' }).then(parseSections).catch(() => []),
  ]);
  const seen = new Set();
  const sections = [...pages[0], ...pages[1], ...pages[2]].filter((sec) => {
    const t = sec.title.toLowerCase();
    if (seen.has(t) || /p[óo]dcast|episodio|[áa]nimo y g[ée]neros/.test(t)) return false;
    seen.add(t);
    return true;
  });
  if (sections.length) lastHome = sections;
  return sections.length ? sections : lastHome;
}

function findContinuation(node) {
  if (Array.isArray(node)) {
    for (const v of node) {
      const f = findContinuation(v);
      if (f) return f;
    }
    return null;
  }
  if (!isObj(node)) return null;
  const t = nonBlank(dig(node, ['continuationCommand', 'token'])) || nonBlank(dig(node, ['nextContinuationData', 'continuation']));
  if (t) return t;
  for (const v of Object.values(node)) {
    const f = findContinuation(v);
    if (f) return f;
  }
  return null;
}

async function search(q, tipo) {
  const [params, forced] = SEARCH_PARAMS[tipo] || SEARCH_PARAMS.canciones;
  const out = [];
  const seen = new Set();
  let cont = null;
  for (let page = 0; page < 3 && out.length < 40; page++) {
    const root = await postMusic('search', cont ? { continuation: cont } : { query: q, params });
    const wrappers = [];
    const collect = (node) => {
      if (Array.isArray(node)) return node.forEach(collect);
      if (!isObj(node)) return;
      if (isObj(node.musicResponsiveListItemRenderer)) return wrappers.push(node);
      Object.values(node).forEach(collect);
    };
    collect(root);
    for (const w of wrappers) {
      const it = parseItem(w, forced);
      if (!it) continue;
      const ok =
        forced === 'song' ? !it.browseId && it.kind === 'song'
        : forced === 'video' ? !it.browseId && it.kind === 'video'
        : forced === 'album' ? ['album', 'single', 'ep'].includes(it.kind)
        : forced === 'playlist' ? it.kind === 'playlist'
        : forced === 'artist' ? it.kind === 'artist' : true;
      const key = `${it.kind}:${it.id}`;
      if (ok && !seen.has(key)) {
        seen.add(key);
        out.push(it);
      }
    }
    const next = findContinuation(root);
    if (!next || next === cont) break;
    cont = next;
  }
  return out;
}

async function browse(id, params) {
  const root = await postMusic('browse', params ? { browseId: id, params } : { browseId: id });
  const isArtist = id.startsWith('UC');
  const h = headerOf(root, [
    'musicImmersiveHeaderRenderer',
    'musicVisualHeaderRenderer',
    'musicResponsiveHeaderRenderer',
    'musicDetailHeaderRenderer',
  ]);
  const title = runsText(h && h.title).trim();
  const subtitle = [runsText(h && h.subtitle), runsText(h && h.secondSubtitle)].filter((x) => x.trim()).join(' • ');
  const strap = runsText(h && h.straplineTextOne).trim();
  const desc = runsText(h && h.description).trim() || runsText(dig(h, ['description', 'musicDescriptionShelfRenderer', 'description'])).trim();
  const thumb = headerThumb(h, !isArtist);
  const header = { title, subtitle, artist: strap, description: desc.slice(0, 600), thumbnail: thumb, isArtist };
  if (isArtist) {
    return { header, sections: parseSections(root, 30), tracks: [] };
  }
  let tracks = collectSongs(root);
  // playlists largas: unas páginas más
  let cont = findContinuation(dig(root, ['contents', 'twoColumnBrowseResultsRenderer', 'secondaryContents']) || root.contents);
  for (let i = 0; i < 3 && cont && tracks.length < 300; i++) {
    try {
      const more = await postMusic('browse', { continuation: cont });
      const extra = collectSongsAny(more);
      const seen = new Set(tracks.map((t) => t.id));
      extra.forEach((t) => !seen.has(t.id) && tracks.push(t));
      const next = findContinuation(more);
      if (!next || next === cont) break;
      cont = next;
    } catch {
      break;
    }
  }
  tracks = tracks.map((t) => ({
    ...t,
    thumbnail: t.thumbnail || thumb,
    channel: t.channel || strap,
    album: id.startsWith('MPRE') ? title : t.album,
  }));
  return { header, sections: [], tracks };
}

async function upNext(videoId) {
  const first = await postMusic('next', { videoId, playlistId: `RDAMVM${videoId}` }).catch(() => null);
  let res = first ? panelItems(first, videoId) : { items: [], automix: null };
  if (!res.items.length) {
    const plain = await postMusic('next', { videoId }).catch(() => null);
    if (plain) {
      res = panelItems(plain, videoId);
      if (!res.items.length && res.automix) {
        const am = await postMusic('next', { videoId, playlistId: res.automix.playlistId, params: res.automix.params }).catch(() => null);
        if (am) res = panelItems(am, videoId);
      }
    }
  }
  return res.items;
}

// ---------------- audio ----------------
const streamCache = new Map(); // videoId -> { url, at }

function pickAudio(root) {
  const st = dig(root, ['playabilityStatus', 'status']);
  if (st !== 'OK') return { error: runsText(dig(root, ['playabilityStatus', 'reason'])) || str(dig(root, ['playabilityStatus', 'reason'])) || st || 'No reproducible' };
  const sd = root.streamingData;
  if (!isObj(sd)) return null;
  const formats = [...(sd.adaptiveFormats || []), ...(sd.formats || [])].filter((f) => isObj(f) && nonBlank(f.url));
  const audio = formats.filter((f) => str(f.mimeType).startsWith('audio/'));
  for (const itag of [251, 140, 250, 139, 249]) {
    const f = audio.find((x) => x.itag === itag);
    if (f) return { url: f.url, mime: str(f.mimeType).split(';')[0] };
  }
  if (audio.length) {
    const f = audio.reduce((a, b) => ((a.bitrate || 0) >= (b.bitrate || 0) ? a : b));
    return { url: f.url, mime: str(f.mimeType).split(';')[0] };
  }
  return null;
}

async function resolveViaClients(videoId) {
  const tries = PLAYER_CLIENTS.map(async (c) => {
    const r = await fetch(`https://www.youtube.com/youtubei/v1/player?key=${KEY}&prettyPrint=false`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...c.headers },
      body: JSON.stringify({
        context: { client: { ...c.body, hl: 'es', gl: 'MX' } },
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      }),
    });
    if (!r.ok) throw new Error(String(r.status));
    const picked = pickAudio(await r.json());
    if (!picked || !picked.url) throw new Error((picked && picked.error) || 'sin audio');
    return picked;
  });
  return Promise.any(tries);
}

let ytdlpPath = null;
try {
  // yt-dlp viene incluido en la app (paquete youtube-dl-exec); si no, se usa el del sistema
  const name = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  const candidates = [path.join(__dirname, 'node_modules', 'youtube-dl-exec', 'bin', name)];
  try {
    candidates.push(path.join(path.dirname(require.resolve('youtube-dl-exec')), '..', 'bin', name));
  } catch {}
  ytdlpPath = candidates.find((p) => fs.existsSync(p)) || null;
} catch {
  ytdlpPath = null;
}

// Descarga la canción con yt-dlp a una carpeta de caché (funciona aunque YouTube pida verificación)
const os = require('os');
const cacheDir = path.join(os.tmpdir(), 'cinemax-musica');
const downloading = new Map(); // videoId -> Promise<file>

function findCached(videoId) {
  try {
    const f = fs.readdirSync(cacheDir).find((n) => n.startsWith(videoId + '.') && !n.endsWith('.part') && !n.endsWith('.ytdl'));
    return f ? path.join(cacheDir, f) : null;
  } catch {
    return null;
  }
}

function trimCache() {
  try {
    const files = fs
      .readdirSync(cacheDir)
      .map((n) => ({ n, t: fs.statSync(path.join(cacheDir, n)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const f of files.slice(60)) fs.rmSync(path.join(cacheDir, f.n), { force: true });
  } catch {}
}

function downloadViaYtdlp(videoId) {
  const have = findCached(videoId);
  if (have) return Promise.resolve(have);
  if (downloading.has(videoId)) return downloading.get(videoId);
  const job = new Promise((resolve, reject) => {
    fs.mkdirSync(cacheDir, { recursive: true });
    const args = ['-f', 'bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio', '--no-playlist', '--no-part', '-o', path.join(cacheDir, '%(id)s.%(ext)s'), `https://www.youtube.com/watch?v=${videoId}`];
    const p = spawn(ytdlpPath || 'yt-dlp', args, { windowsHide: true });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', () => reject(new Error('yt-dlp no está instalado')));
    p.on('close', (code) => {
      const f = findCached(videoId);
      if (code === 0 && f) {
        trimCache();
        resolve(f);
      } else reject(new Error(err.split('\n').filter(Boolean).pop() || 'yt-dlp no pudo'));
    });
  }).finally(() => downloading.delete(videoId));
  downloading.set(videoId, job);
  return job;
}

function serveFile(req, res, file) {
  const size = fs.statSync(file).size;
  const mime = file.endsWith('.m4a') || file.endsWith('.mp4') ? 'audio/mp4' : 'audio/webm';
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
  if (m) {
    const start = Math.min(Number(m[1]), size - 1);
    const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    res.writeHead(206, { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${size}` });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Content-Length': size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  }
}

const directFailed = new Set(); // canciones donde el enlace directo no sirvió

// yt-dlp solo da el enlace (sin descargar): tarda 1-3 s y se reproduce al instante
function resolveViaYtdlpUrl(videoId) {
  return new Promise((resolve, reject) => {
    const args = ['-f', 'bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio', '-j', '--no-playlist', '--no-warnings', '--skip-download', `https://www.youtube.com/watch?v=${videoId}`];
    const p = spawn(ytdlpPath || 'yt-dlp', args, { windowsHide: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.on('error', () => reject(new Error('yt-dlp no está instalado')));
    p.on('close', () => {
      try {
        const j = JSON.parse(out);
        const f = j.requested_formats ? j.requested_formats[0] : j;
        if (!f.url || f.protocol && !/^https?$/.test(f.protocol)) throw new Error('sin enlace');
        resolve({ url: f.url, mime: f.ext === 'm4a' || f.ext === 'mp4' ? 'audio/mp4' : 'audio/webm', headers: f.http_headers || j.http_headers || null });
      } catch {
        reject(new Error('yt-dlp no pudo'));
      }
    });
  });
}

// si YouTube pide "confirma que no eres un bot", ya no se pierde tiempo intentándolo por 30 min
let directBrokenAt = 0;
const resolving = new Map();

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo')), ms))]);
}

async function resolveAudio(videoId) {
  const cached = streamCache.get(videoId);
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached;
  if (resolving.has(videoId)) return resolving.get(videoId);
  const job = (async () => {
    let picked = null;
    if (Date.now() - directBrokenAt > 30 * 60 * 1000) {
      try {
        picked = await withTimeout(resolveViaClients(videoId), 5000);
      } catch {
        directBrokenAt = Date.now();
      }
    }
    if (!picked) picked = await resolveViaYtdlpUrl(videoId);
    return picked;
  })().finally(() => resolving.delete(videoId));
  resolving.set(videoId, job);
  const picked = await job;
  const entry = { ...picked, at: Date.now() };
  if (streamCache.size > 40) streamCache.clear();
  streamCache.set(videoId, entry);
  return entry;
}

function headersFor(url) {
  const c = ((url.match(/[?&]c=([^&]+)/) || [])[1] || '').toUpperCase();
  if (c === 'ANDROID_VR') return { 'User-Agent': VR_UA, 'X-YouTube-Client-Name': '28', 'X-YouTube-Client-Version': '1.65.10' };
  if (c.startsWith('WEB')) return { 'User-Agent': WEB_UA, Origin: 'https://www.youtube.com', Referer: 'https://www.youtube.com/' };
  return { 'User-Agent': VISION_UA, Origin: 'https://www.youtube.com', Referer: 'https://www.youtube.com/' };
}

async function serveViaYtdlp(req, res, videoId) {
  try {
    const file = await downloadViaYtdlp(videoId);
    if (req.destroyed) return;
    serveFile(req, res, file);
  } catch (e) {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No se pudo obtener el audio: ' + ((e && e.message) || e));
    }
  }
}

async function proxyAudio(req, res, videoId, retry = true) {
  const local = findCached(videoId);
  if (local) return serveFile(req, res, local);
  if (directFailed.has(videoId)) return serveViaYtdlp(req, res, videoId);
  let entry;
  try {
    entry = await resolveAudio(videoId);
  } catch {
    directFailed.add(videoId);
    return serveViaYtdlp(req, res, videoId);
  }
  const controller = new AbortController();
  req.on('close', () => controller.abort());
  // YouTube corta pedazos muy grandes: se piden de 8 MB máximo
  let range = req.headers.range || 'bytes=0-';
  const m = /bytes=(\d+)-(\d*)/.exec(range);
  if (m) {
    const start = Number(m[1]);
    const end = m[2] ? Math.min(Number(m[2]), start + 8 * 1024 * 1024 - 1) : start + 8 * 1024 * 1024 - 1;
    range = `bytes=${start}-${end}`;
  }
  let up;
  try {
    up = await fetch(entry.url, { headers: { ...(entry.headers || headersFor(entry.url)), Range: range }, signal: controller.signal });
  } catch {
    if (req.destroyed) return;
    directFailed.add(videoId);
    return serveViaYtdlp(req, res, videoId);
  }
  if (up.status === 403 || up.status === 410 || up.status >= 500) {
    streamCache.delete(videoId);
    if (retry) return proxyAudio(req, res, videoId, false);
    directFailed.add(videoId);
    return serveViaYtdlp(req, res, videoId);
  }
  const headers = { 'Content-Type': entry.mime || up.headers.get('content-type') || 'audio/webm', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  for (const h of ['content-length', 'content-range']) {
    const v = up.headers.get(h);
    if (v) headers[h] = v;
  }
  res.writeHead(up.status === 200 && m ? 206 : up.status, headers);
  if (!up.body || req.method === 'HEAD') return res.end();
  const st = Readable.fromWeb(up.body);
  st.on('error', () => res.destroy());
  st.pipe(res);
}

// ---------------- biblioteca guardada ----------------
function estadoFile() {
  return path.join(app.getPath('documents'), 'CineMax VIP', 'musica.json');
}
function readEstado() {
  try {
    return JSON.parse(fs.readFileSync(estadoFile(), 'utf8'));
  } catch {
    return {};
  }
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 2 * 1024 * 1024) {
        reject(new Error('muy grande'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

/** Devuelve true si la petición era de la música y ya se respondió. */
function handleYtmRequest(req, res) {
  if (!req.url || !req.url.startsWith('/api/ytm/')) return false;
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const fail = (e) => sendJson(res, 502, { error: String((e && e.message) || e) });

  if (p === '/api/ytm/home') {
    getHome().then((sections) => sendJson(res, 200, { sections }), fail);
    return true;
  }
  if (p === '/api/ytm/search') {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
    if (!q) {
      sendJson(res, 200, { items: [] });
      return true;
    }
    search(q, url.searchParams.get('tipo') || 'canciones').then((items) => sendJson(res, 200, { items }), fail);
    return true;
  }
  if (p === '/api/ytm/browse') {
    const id = url.searchParams.get('id') || '';
    if (!/^[\w-]+$/.test(id)) {
      sendJson(res, 400, { error: 'id inválido' });
      return true;
    }
    browse(id, url.searchParams.get('params') || null).then((d) => sendJson(res, 200, d), fail);
    return true;
  }
  if (p === '/api/ytm/next') {
    const id = url.searchParams.get('id') || '';
    if (!/^[\w-]{11}$/.test(id)) {
      sendJson(res, 400, { error: 'id inválido' });
      return true;
    }
    upNext(id).then((items) => sendJson(res, 200, { items }), fail);
    return true;
  }
  if (p === '/api/ytm/img') {
    // portadas para la pantalla del cine (solo de YouTube/Google)
    let u;
    try {
      u = new URL(url.searchParams.get('u') || '');
    } catch {
      u = null;
    }
    if (!u || u.protocol !== 'https:' || !/(^|\.)(googleusercontent\.com|ytimg\.com|ggpht\.com)$/.test(u.hostname)) {
      sendJson(res, 400, { error: 'imagen no permitida' });
      return true;
    }
    fetch(u.href)
      .then(async (r) => {
        const buf = Buffer.from(await r.arrayBuffer());
        res.writeHead(r.ok ? 200 : 502, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'max-age=86400', 'Access-Control-Allow-Origin': '*' });
        res.end(buf);
      })
      .catch(() => {
        res.writeHead(502);
        res.end();
      });
    return true;
  }
  const prep = p.match(/^\/api\/ytm\/preparar\/([\w-]{11})$/);
  if (prep) {
    // deja lista la siguiente canción para que empiece sin esperar
    if (resolving.size < 2 && !findCached(prep[1]) && !directFailed.has(prep[1])) resolveAudio(prep[1]).catch(() => {});
    sendJson(res, 200, { ok: true });
    return true;
  }
  const a = p.match(/^\/api\/ytm\/audio\/([\w-]{11})$/);
  if (a) {
    proxyAudio(req, res, a[1]).catch(() => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    return true;
  }
  if (p === '/api/ytm/estado') {
    if (req.method === 'POST') {
      readBody(req)
        .then((body) => {
          const data = JSON.parse(body);
          fs.mkdirSync(path.dirname(estadoFile()), { recursive: true });
          fs.writeFileSync(estadoFile(), JSON.stringify(data), 'utf8');
          sendJson(res, 200, { ok: true });
        })
        .catch(() => sendJson(res, 400, { error: 'datos inválidos' }));
      return true;
    }
    sendJson(res, 200, readEstado());
    return true;
  }
  return false;
}

module.exports = { handleYtmRequest, _test: { parseSections, parseItem, collectSongs, panelItems, pickAudio, headerOf } };
