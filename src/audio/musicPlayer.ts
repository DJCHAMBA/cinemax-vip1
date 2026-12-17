import { remoteUrl } from '../mobile';
// Reproductor de música del teléfono (PocoyiTUBE Music)
// Suena con el mismo "sonido de cine" que las salas: bajos, presencia, eco de sala y volumen hasta 200 %.

export type MusicItem = {
  id: string;
  title: string;
  channel: string;
  subtitle?: string;
  thumbnail: string;
  explicit?: boolean;
  kind: 'song' | 'video' | 'album' | 'single' | 'ep' | 'playlist' | 'artist' | 'profile';
  year?: number | null;
  artistId?: string | null;
  albumId?: string | null;
  album?: string | null;
  duration: number;
  browseId?: string | null;
  browseParams?: string | null;
};

export type RepeatMode = 'off' | 'all' | 'one';

export type MusicState = {
  queue: MusicItem[];
  index: number;
  current: MusicItem | null;
  playing: boolean;
  loading: boolean;
  error: string | null;
  position: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number; // 0 – 2
  cinemaSound: boolean;
  favorites: MusicItem[];
  recents: MusicItem[];
  searches: string[];
};

type Listener = (s: MusicState) => void;

let impulse: AudioBuffer | null = null;
function cinemaImpulse(ctx: AudioContext): AudioBuffer {
  if (impulse && impulse.sampleRate === ctx.sampleRate) return impulse;
  const rate = ctx.sampleRate;
  const len = Math.floor(2.4 * rate);
  const buf = ctx.createBuffer(2, len, rate);
  const pre = Math.floor(0.025 * rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / rate;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - (i - pre) / (len - pre), 3.2) * (t < 0.08 ? 0.6 : 1);
    }
    let prev = 0;
    for (let i = 0; i < len; i++) {
      prev += 0.35 * (d[i] - prev);
      d[i] = prev;
    }
  }
  impulse = buf;
  return buf;
}

const slim = (t: MusicItem): MusicItem => ({
  id: t.id,
  title: t.title,
  channel: t.channel,
  thumbnail: t.thumbnail,
  explicit: t.explicit,
  kind: t.kind,
  duration: t.duration,
  artistId: t.artistId ?? null,
  albumId: t.albumId ?? null,
  album: t.album ?? null,
  browseId: t.browseId ?? null,
  browseParams: t.browseParams ?? null,
  subtitle: t.subtitle,
});

class MusicPlayer {
  private audio: HTMLAudioElement | null = null;
  private graph: {
    ctx: AudioContext;
    bass: BiquadFilterNode;
    presence: BiquadFilterNode;
    dry: GainNode;
    wet: GainNode;
    boost: GainNode;
  } | null = null;
  private listeners = new Set<Listener>();
  private order: number[] = []; // orden de reproducción (para aleatorio)
  private autoFilling = false;
  private saveTimer = 0;
  private loadedSaved = false;

  state: MusicState = {
    queue: [],
    index: -1,
    current: null,
    playing: false,
    loading: false,
    error: null,
    position: 0,
    duration: 0,
    shuffle: false,
    repeat: 'off',
    volume: 1,
    cinemaSound: true,
    favorites: [],
    recents: [],
    searches: [],
  };

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private set(patch: Partial<MusicState>, persist = false) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l(this.state));
    if (persist) this.save();
  }

  // ---------- guardado (favoritos, recientes, búsquedas) ----------
  async loadSaved() {
    if (this.loadedSaved) return;
    this.loadedSaved = true;
    try {
      const r = await fetch('/api/ytm/estado');
      const d = await r.json();
      this.set({
        favorites: Array.isArray(d.favorites) ? d.favorites : [],
        recents: Array.isArray(d.recents) ? d.recents : [],
        searches: Array.isArray(d.searches) ? d.searches : [],
        volume: typeof d.volume === 'number' ? d.volume : 1,
        shuffle: !!d.shuffle,
        repeat: d.repeat === 'all' || d.repeat === 'one' ? d.repeat : 'off',
      });
      this.applyAudio();
    } catch {
      /* sin guardado */
    }
  }

  private save() {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      const s = this.state;
      fetch('/api/ytm/estado', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ favorites: s.favorites, recents: s.recents, searches: s.searches, volume: s.volume, shuffle: s.shuffle, repeat: s.repeat }),
      }).catch(() => {});
    }, 400);
  }

  isFavorite(id: string) {
    return this.state.favorites.some((f) => f.id === id);
  }
  toggleFavorite(item: MusicItem) {
    const favs = this.isFavorite(item.id) ? this.state.favorites.filter((f) => f.id !== item.id) : [slim(item), ...this.state.favorites].slice(0, 500);
    this.set({ favorites: favs }, true);
  }
  addSearch(q: string) {
    const t = q.trim();
    if (!t) return;
    this.set({ searches: [t, ...this.state.searches.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 15) }, true);
  }
  removeSearch(q: string) {
    this.set({ searches: this.state.searches.filter((x) => x !== q) }, true);
  }
  clearSearches() {
    this.set({ searches: [] }, true);
  }
  addRecent(item: MusicItem) {
    this.set({ recents: [slim(item), ...this.state.recents.filter((r) => r.id !== item.id)].slice(0, 60) }, true);
  }

  // ---------- audio ----------
  private ensureAudio(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const a = new Audio();
    a.preload = 'auto';
    a.crossOrigin = 'anonymous';
    a.addEventListener('timeupdate', () => this.set({ position: a.currentTime }));
    a.addEventListener('durationchange', () => {
      if (Number.isFinite(a.duration) && a.duration > 0) this.set({ duration: a.duration });
    });
    a.addEventListener('playing', () => this.set({ playing: true, loading: false, error: null }));
    a.addEventListener('pause', () => this.set({ playing: false }));
    a.addEventListener('waiting', () => this.set({ loading: true }));
    a.addEventListener('canplay', () => this.set({ loading: false }));
    a.addEventListener('ended', () => this.onEnded());
    a.addEventListener('error', () => {
      if (!a.getAttribute('src')) return;
      this.set({ loading: false, playing: false, error: 'No se pudo reproducir esta canción. Intenta con otra.' });
    });
    this.audio = a;
    return a;
  }

  private ensureGraph() {
    if (this.graph || !this.audio) return;
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      const src = ctx.createMediaElementSource(this.audio);
      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 110;
      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 3200;
      presence.Q.value = 0.8;
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const reverb = ctx.createConvolver();
      reverb.buffer = cinemaImpulse(ctx);
      const boost = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.knee.value = 6;
      limiter.ratio.value = 14;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.25;
      src.connect(bass);
      bass.connect(presence);
      presence.connect(dry);
      presence.connect(reverb);
      reverb.connect(wet);
      dry.connect(boost);
      wet.connect(boost);
      boost.connect(limiter);
      limiter.connect(ctx.destination);
      this.graph = { ctx, bass, presence, dry, wet, boost };
    } catch {
      this.graph = null;
    }
  }

  private applyAudio() {
    const a = this.audio;
    if (!a) return;
    const vol = Math.max(0, Math.min(2, this.state.volume));
    const g = this.graph;
    if (!g) {
      a.volume = Math.min(1, vol);
      return;
    }
    if (g.ctx.state === 'suspended') g.ctx.resume().catch(() => {});
    a.volume = 1;
    const t = g.ctx.currentTime;
    const cine = this.state.cinemaSound;
    g.boost.gain.setTargetAtTime(vol, t, 0.08);
    g.bass.gain.setTargetAtTime(cine ? 5 : 0, t, 0.2);
    g.presence.gain.setTargetAtTime(cine ? 1.5 : 0, t, 0.2);
    g.dry.gain.setTargetAtTime(cine ? 0.94 : 1, t, 0.2);
    g.wet.gain.setTargetAtTime(cine ? 0.42 : 0, t, 0.2);
  }

  setVolume(v: number) {
    this.set({ volume: Math.max(0, Math.min(2, v)) }, true);
    this.applyAudio();
  }
  setCinemaSound(on: boolean) {
    if (on === this.state.cinemaSound) return;
    this.set({ cinemaSound: on });
    this.applyAudio();
  }

  private startCurrent() {
    const s = this.state;
    const track = s.queue[s.index];
    if (!track) return;
    const a = this.ensureAudio();
    this.ensureGraph();
    this.applyAudio();
    a.src = remoteUrl(`/api/ytm/audio/${track.id}`);
    this.set({ current: track, position: 0, duration: track.duration || 0, loading: true, error: null, playing: true });
    a.play().catch(() => {});
    this.addRecent(track);
    window.dispatchEvent(new CustomEvent('cinemax-musica-play'));
    // la siguiente canción se va preparando
    this.prefetchNext();
    this.maybeAutofill().then(() => this.prefetchNext());
  }

  private prefetched = new Set<string>();
  private prefetchNext() {
    const n = this.nextIndex();
    const t = n >= 0 ? this.state.queue[n] : null;
    if (!t || this.prefetched.has(t.id)) return;
    this.prefetched.add(t.id);
    fetch(`/api/ytm/preparar/${t.id}`).catch(() => {});
  }

  /** Prepara una canción antes de tocarla (al pasar el mouse) */
  prepare(id: string) {
    if (this.prefetched.has(id)) return;
    this.prefetched.add(id);
    fetch(`/api/ytm/preparar/${id}`).catch(() => {});
  }

  private rebuildOrder(keepCurrent = true) {
    const n = this.state.queue.length;
    const idx = [...Array(n).keys()];
    if (this.state.shuffle) {
      const cur = this.state.index;
      const rest = idx.filter((i) => !keepCurrent || i !== cur);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      this.order = keepCurrent && cur >= 0 ? [cur, ...rest] : rest;
    } else this.order = idx;
  }

  /** Reproduce una lista empezando en la canción `start` */
  playList(list: MusicItem[], start = 0, shuffle?: boolean) {
    const tracks = list.filter((t) => t.kind === 'song' || t.kind === 'video');
    if (!tracks.length) return;
    const startId = list[start]?.id;
    let idx = Math.max(0, tracks.findIndex((t) => t.id === startId));
    if (shuffle !== undefined) this.set({ shuffle }, true);
    if (shuffle) idx = Math.floor(Math.random() * tracks.length);
    this.set({ queue: tracks, index: idx });
    this.rebuildOrder();
    this.startCurrent();
  }

  /** Reproduce una sola canción y llena la cola con "a continuación" automáticamente */
  playOne(track: MusicItem) {
    this.set({ queue: [track], index: 0 });
    this.rebuildOrder();
    this.startCurrent();
  }

  playAt(queueIndex: number) {
    if (queueIndex < 0 || queueIndex >= this.state.queue.length) return;
    this.set({ index: queueIndex });
    this.startCurrent();
  }

  playNext(track: MusicItem) {
    if (!this.state.current) return this.playOne(track);
    const q = [...this.state.queue];
    q.splice(this.state.index + 1, 0, track);
    this.set({ queue: q });
    this.rebuildOrderAfterInsert(this.state.index + 1);
  }
  enqueue(track: MusicItem) {
    if (!this.state.current) return this.playOne(track);
    this.set({ queue: [...this.state.queue, track] });
    this.order.push(this.state.queue.length - 1);
  }
  removeFromQueue(i: number) {
    if (i === this.state.index) return;
    const q = this.state.queue.filter((_, k) => k !== i);
    this.set({ queue: q, index: i < this.state.index ? this.state.index - 1 : this.state.index });
    this.rebuildOrder();
  }
  private rebuildOrderAfterInsert(at: number) {
    this.order = this.order.map((i) => (i >= at ? i + 1 : i));
    const pos = this.order.indexOf(this.state.index);
    this.order.splice(pos + 1, 0, at);
  }

  private nextIndex(): number {
    const pos = this.order.indexOf(this.state.index);
    if (pos >= 0 && pos + 1 < this.order.length) return this.order[pos + 1];
    if (this.state.repeat === 'all' && this.order.length) return this.order[0];
    return -1;
  }

  private async maybeAutofill() {
    const s = this.state;
    const pos = this.order.indexOf(s.index);
    if (this.autoFilling || !s.current || this.order.length - pos > 3 || s.repeat !== 'off') return;
    this.autoFilling = true;
    try {
      const r = await fetch(`/api/ytm/next?id=${encodeURIComponent(s.current.id)}`);
      const d = await r.json();
      const have = new Set(this.state.queue.map((t) => t.id));
      const extra: MusicItem[] = (Array.isArray(d.items) ? d.items : [])
        .filter((t: MusicItem) => t && t.id && !have.has(t.id))
        .map((t: MusicItem) => ({ ...t, kind: t.kind || 'song' }));
      if (extra.length) {
        const start = this.state.queue.length;
        this.set({ queue: [...this.state.queue, ...extra] });
        extra.forEach((_, k) => this.order.push(start + k));
      }
    } catch {
      /* sin conexión */
    } finally {
      this.autoFilling = false;
    }
  }

  private onEnded() {
    if (this.state.repeat === 'one' && this.audio) {
      this.audio.currentTime = 0;
      this.audio.play().catch(() => {});
      return;
    }
    const n = this.nextIndex();
    if (n >= 0) this.playAt(n);
    else {
      this.set({ playing: false, position: 0 });
      this.maybeAutofill().then(() => {
        const m = this.nextIndex();
        if (m >= 0) this.playAt(m);
      });
    }
  }

  next() {
    const n = this.nextIndex();
    if (n >= 0) this.playAt(n);
    else
      this.maybeAutofill().then(() => {
        const m = this.nextIndex();
        if (m >= 0) this.playAt(m);
      });
  }

  prev() {
    const a = this.audio;
    if (a && a.currentTime > 4) {
      a.currentTime = 0;
      return;
    }
    const pos = this.order.indexOf(this.state.index);
    if (pos > 0) this.playAt(this.order[pos - 1]);
    else if (a) a.currentTime = 0;
  }

  toggle() {
    const a = this.audio;
    if (!a || !this.state.current) return;
    this.ensureGraph();
    this.applyAudio();
    if (a.paused) {
      a.play().catch(() => {});
      window.dispatchEvent(new CustomEvent('cinemax-musica-play'));
    } else a.pause();
  }
  pause() {
    this.audio?.pause();
  }

  seek(t: number) {
    const a = this.audio;
    if (!a) return;
    const d = Number.isFinite(a.duration) ? a.duration : this.state.duration;
    a.currentTime = Math.max(0, Math.min(d ? d - 0.3 : t, t));
    this.set({ position: a.currentTime });
  }

  toggleShuffle() {
    this.set({ shuffle: !this.state.shuffle }, true);
    this.rebuildOrder();
  }
  cycleRepeat() {
    const r: RepeatMode = this.state.repeat === 'off' ? 'all' : this.state.repeat === 'all' ? 'one' : 'off';
    this.set({ repeat: r }, true);
  }

  stop() {
    const a = this.audio;
    if (a) {
      a.pause();
      a.removeAttribute('src');
      a.load();
    }
    this.set({ current: null, queue: [], index: -1, playing: false, position: 0, duration: 0 });
  }

  upcoming(): { item: MusicItem; queueIndex: number }[] {
    const pos = this.order.indexOf(this.state.index);
    return this.order.slice(pos + 1).map((i) => ({ item: this.state.queue[i], queueIndex: i })).filter((x) => x.item);
  }
}

export const musicPlayer = new MusicPlayer();
