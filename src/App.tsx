import { useCallback, useEffect, useRef, useState } from 'react';
import { CinemaViewport } from './components/CinemaViewport';
import { CinemaHUD } from './components/CinemaHUD';
import { VideoSourceModal } from './components/VideoSourceModal';
import { LobbyViewport } from './components/LobbyViewport';
import { LobbyHUD } from './components/LobbyHUD';
import { makeTraditionalLayout, MAIN_LAYOUT, VR_LAYOUT } from './cinema/cinemaGeometry';
import { ArrowLeft, Eye, EyeOff, Gamepad2, Maximize, Minimize } from 'lucide-react';
import { OnlinePanel } from './components/OnlinePanel';
import { Phone } from './components/Phone';
import { Navegador } from './components/Navegador';
import { MobileControls } from './components/MobileControls';
import { IS_MOBILE } from './mobile';
import { online, useOnline, VideoSyncMsg } from './online';
import {
  CameraPreset,
  CinemaLocation,
  DEFAULT_VIDEO_SOURCE,
  SalaInfo,
  GameMode,
  GameStats,
  LightingMode,
  Mode3D,
  QualityPreset,
  SNACK_MENU,
  VR_SALA,
  SnackType,
  StreamStatus,
  VideoSource,
} from './types/cinema';
import { cinemaAudio } from './audio/cinemaAudio';

const OCCUPIED_SEATS = [
  'A2', 'A6', 'A7',
  'B1', 'B3', 'B5', 'B8',
  'C2', 'C6', 'C7',
  'D1', 'D2', 'D7', 'D8',
  'E2', 'E3', 'E6', 'E8',
  'F1', 'F4', 'F5', 'F7',
];

const SNACK_TYPES: SnackType[] = ['popcorn', 'soda', 'nachos', 'hotdog'];

export default function App() {
  const [entered, setEntered] = useState(false);
  const [videoSource, setVideoSource] = useState<VideoSource>(DEFAULT_VIDEO_SOURCE);
  // Sala VR (Realidad Virtual): se controla igual que la Sala 1, con su propio video y modo 3D
  const [vrSource, setVrSource] = useState<VideoSource>({ kind: 'tv', url: '', label: 'Sala VR · elige qué ver con la tecla V' });
  const [mode3d, setMode3d] = useState<Mode3D>('2d');
  // ---- Complejo de salas ----
  const [location, setLocation] = useState<CinemaLocation>('lobby');
  const [salas, setSalas] = useState<SalaInfo[]>([]);
  const [salasAvailable, setSalasAvailable] = useState(false);
  // Qué video va en cada sala (intro -> película...), por número de sala
  const [salaPlays, setSalaPlays] = useState<Record<number, { idx: number; n: number }>>({});
  // Salas que siguen "encendidas" aunque salgas (como en un cine real)
  const [openSalas, setOpenSalas] = useState<number[]>([1]);
  const [ambientLevels, setAmbientLevels] = useState<Record<number, number>>({});
  const [lobbyHover, setLobbyHover] = useState<string | null>(null);
  const [uiHidden, setUiHidden] = useState(false);
  // Pantalla completa (también con la tecla F11)
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const onFs = (e: Event) => setFullscreen(!!(e as CustomEvent<boolean>).detail);
    const onDocFs = () => setFullscreen(!!document.fullscreenElement);
    window.addEventListener('cinemax-pantalla-completa', onFs);
    document.addEventListener('fullscreenchange', onDocFs);
    return () => {
      window.removeEventListener('cinemax-pantalla-completa', onFs);
      document.removeEventListener('fullscreenchange', onDocFs);
    };
  }, []);
  const toggleFullscreen = useCallback(() => {
    fetch('/api/pantalla-completa')
      .then((r) => {
        if (!r.ok) throw new Error();
      })
      .catch(() => {
        // versión navegador
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen().catch(() => {});
      });
  }, []);
  // Modo juego: Roblox (u otro juego) en la pantalla y controles pasan al juego
  const [showGameHelp, setShowGameHelp] = useState(false);
  const [playMode, setPlayMode] = useState(false);
  useEffect(() => {
    const onModo = (e: Event) => {
      const on = (e as CustomEvent<boolean>).detail;
      setPlayMode(on);
      if (!on) setUiHidden(false);
    };
    window.addEventListener('cinemax-modo-juego', onModo);
    return () => window.removeEventListener('cinemax-modo-juego', onModo);
  }, []);
  const startPlayMode = () => {
    setShowGameHelp(false);
    setCameraPreset('screen-focus');
    setUiHidden(true);
    setPlayMode(true);
    fetch('/api/modo-juego?on=1').catch(() => setPlayMode(false));
  };
  const [showSourceModal, setShowSourceModal] = useState(false);
  const lastBlobUrlRef = useRef<Record<string, string | null>>({});
  const [videoProgress, setVideoProgress] = useState({ current: 0, duration: 0 });
  const [seekRequest, setSeekRequest] = useState<{ time: number; id: number } | null>(null);
  const handleVideoProgress = useCallback((current: number, duration: number) => {
    setVideoProgress((prev) =>
      Math.abs(prev.current - current) < 0.2 && prev.duration === duration
        ? prev
        : { current, duration },
    );
  }, []);
  // Modo online: lo que hago yo se le manda al compa (se llena más abajo)
  const syncRef = useRef({
    seek: (_t: number) => {},
    toggle: (_playing: boolean) => {},
    select: (_s: VideoSource) => {},
  });
  const handleSeek = useCallback((time: number) => {
    setSeekRequest({ time, id: Date.now() });
    setVideoProgress((prev) => ({ ...prev, current: time }));
    syncRef.current.seek(time);
  }, []);
  const [streamStatus, setStreamStatus] = useState<StreamStatus>('loading');
  const [streamErrorMsg, setStreamErrorMsg] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const isPlayingRef = useRef(true);
  isPlayingRef.current = isPlaying;
  const [isMuted, setIsMuted] = useState(true);
  const [volume, setVolume] = useState(0.85);
  const [cinemaSound, setCinemaSound] = useState(() => {
    try { return localStorage.getItem('cinemax-cinema-sound') !== 'off'; } catch { return true; }
  });
  const setCinemaSoundPreference = useCallback((enabled: boolean) => {
    cinemaAudio.unlock();
    setCinemaSound(enabled);
    try { localStorage.setItem('cinemax-cinema-sound', enabled ? 'on' : 'off'); } catch { /* storage can be unavailable in private mode */ }
  }, []);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('vip-center');
  const [selectedSeatId, setSelectedSeatId] = useState(MAIN_LAYOUT.defaultSeatId);
  const [lightingMode, setLightingMode] = useState<LightingMode>('movie');
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>('fast');
  const [gameMode, setGameMode] = useState<GameMode>('cinema');
  const [selectedSnack, setSelectedSnack] = useState<SnackType>('popcorn');
  const [dockCollapsed, setDockCollapsed] = useState(IS_MOBILE);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [stats, setStats] = useState<GameStats>({
    score: 0,
    combo: 1,
    servedCount: 0,
    glareFixedCount: 0,
    activeOrders: [
      { seatId: 'C6', snack: 'popcorn', timeLeft: 28, maxTime: 28 },
      { seatId: 'D2', snack: 'soda', timeLeft: 34, maxTime: 34 },
    ],
    activePhoneSeatId: null,
    lastFeedback: null,
  });

  // Keyboard shortcut 'H' to collapse/expand controls dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.code === 'KeyH' && entered) {
        setDockCollapsed((prev) => !prev);
      }
      // Tecla O: ocultar / mostrar TODOS los botones
      if (e.code === 'KeyO' && entered) {
        setUiHidden((prev) => !prev);
      }
      // Tecla V: abrir/cerrar el menú para elegir qué se ve en la pantalla
      // (solo en la Sala 1; las otras salas pasan sus propias películas)
      if (e.code === 'KeyV' && entered && (location === 1 || location === VR_SALA)) {
        setShowSourceModal((prev) => !prev);
      }
      // Esc dentro de una sala: salir al lobby
      if (e.code === 'Escape' && entered && location !== 'lobby' && !showSourceModal) {
        setLocation('lobby');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entered, location, showSourceModal]);

  // Leer las carpetas "sala 2", "sala 3"... (cada vez que vuelves al lobby)
  const refreshSalas = useCallback(async () => {
    try {
      // Si eres invitado en el modo online, las salas son las de tu compa
      const res = await fetch(online.mediaUrl('/api/salas'), { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { salas: SalaInfo[] };
      const list = (Array.isArray(data.salas) ? data.salas : []).map((sl) => ({
        ...sl,
        poster: sl.poster ? online.mediaUrl(sl.poster) : null,
        videos: sl.videos.map((v) => ({ ...v, url: online.mediaUrl(v.url) })),
      }));
      setSalas(list);
      setSalasAvailable(true);
      // Estamos en la app de PC (sirve para el modo especial de YouTube)
      (window as unknown as { __cinemaxDesktop?: boolean }).__cinemaxDesktop = true;
    } catch {
      setSalasAvailable(false);
    }
  }, []);
  useEffect(() => {
    if (location === 'lobby') refreshSalas();
  }, [location, refreshSalas]);

  const currentSala =
    typeof location === 'number' && location >= 2 && location !== VR_SALA
      ? salas.find((s) => s.numero === location) ?? null
      : null;
  const layoutCache = useRef<Record<number, ReturnType<typeof makeTraditionalLayout>>>({});
  const layoutFor = (n: number) => {
    if (n === VR_SALA) return VR_LAYOUT;
    if (n < 2) return MAIN_LAYOUT;
    if (!layoutCache.current[n]) layoutCache.current[n] = makeTraditionalLayout(n);
    return layoutCache.current[n];
  };

  // Video de cada sala: intro(s) -> trailers -> película, y vuelve a empezar.
  // Se guarda en caché para que el video NO se reinicie al actualizar la cartelera.
  const sourceCache = useRef<Record<number, { key: string; src: VideoSource }>>({});
  const salaSourceFor = (n: number): VideoSource => {
    // Invitado online: la película la manda el anfitrión
    const ov = online.snap.role === 'guest' && online.active ? salaOverrideRef.current[n] : undefined;
    if (ov) {
      const cachedOv = sourceCache.current[n];
      const okey = `ov:${ov.url}:${ov.label}`;
      if (cachedOv && cachedOv.key === okey) return cachedOv.src;
      sourceCache.current[n] = { key: okey, src: ov };
      return ov;
    }
    const sala = salas.find((s) => s.numero === n);
    const vids = sala?.videos ?? [];
    const play = salaPlays[n] ?? { idx: 0, n: 0 };
    let key: string;
    let src: VideoSource;
    if (!sala || vids.length === 0) {
      key = 'vacia';
      src = { kind: 'sala', url: '', label: `Sala ${n} · sin película` };
    } else {
      const v = vids[play.idx % vids.length];
      const nombre = v.nombre.replace(/\.[^.]+$/, '');
      const tipo = v.tipo === 'intro' ? 'Intro' : v.tipo === 'trailer' ? 'Trailer' : 'Película';
      key = `${v.url}#${play.n}`;
      src = { kind: 'sala', url: v.url, label: `${tipo}: ${nombre}` };
    }
    const cached = sourceCache.current[n];
    if (cached && cached.key === key) return cached.src;
    sourceCache.current[n] = { key, src };
    return src;
  };

  const locationRef = useRef(location);
  locationRef.current = location;
  const nextSalaVideo = useCallback((n: number) => {
    // Invitado online: el anfitrión decide cuál video sigue
    if (online.snap.role === 'guest' && online.active && salaOverrideRef.current[n]) return;
    setSalaPlays((prev) => {
      const cur = prev[n] ?? { idx: 0, n: 0 };
      return { ...prev, [n]: { idx: cur.idx + 1, n: cur.n + 1 } };
    });
    if (locationRef.current === n) setVideoProgress({ current: 0, duration: 0 });
  }, []);

  const goToLocation = useCallback((loc: CinemaLocation, preset?: CameraPreset) => {
    cinemaAudio.playSeatClick();
    setLocation(loc);
    setVideoProgress({ current: 0, duration: 0 });
    setSeekRequest(null);
    setHoverInfo(null);
    if (typeof loc === 'number') {
      const layout = loc === VR_SALA ? VR_LAYOUT : loc >= 2 ? makeTraditionalLayout(loc) : MAIN_LAYOUT;
      setSelectedSeatId(layout.defaultSeatId);
      setCameraPreset(preset ?? 'vip-center');
      setIsPlaying(true);
      // La sala se queda "encendida" (máximo 6 a la vez para no gastar de más)
      setOpenSalas((prev) => {
        if (prev.includes(loc)) return [...prev.filter((x) => x !== loc), loc];
        const next = [...prev, loc];
        return next.length > 6 ? next.slice(next.length - 6) : next;
      });
    }
  }, []);

  // Game Loop: spawn snack orders, tick timers, occasional phone-glare usher event
  useEffect(() => {
    if (!entered || gameMode !== 'play') return;

    const timer = window.setInterval(() => {
      setStats((prev) => {
        let combo = prev.combo;
        let lastFeedback = prev.lastFeedback;

        // Tick down order timers
        const remaining = prev.activeOrders
          .map((o) => ({ ...o, timeLeft: o.timeLeft - 1 }))
          .filter((o) => {
            if (o.timeLeft <= 0) {
              combo = 1;
              lastFeedback = `Se enfrió el pedido de la butaca ${o.seatId}`;
              return false;
            }
            return true;
          });

        // Spawn a new guest order if fewer than 2 active
        if (remaining.length < 2 && Math.random() < 0.35) {
          const available = OCCUPIED_SEATS.filter(
            (id) =>
              !remaining.some((o) => o.seatId === id) &&
              id !== prev.activePhoneSeatId,
          );
          if (available.length > 0) {
            const seatId =
              available[Math.floor(Math.random() * available.length)];
            const snack =
              SNACK_TYPES[Math.floor(Math.random() * SNACK_TYPES.length)];
            remaining.push({
              seatId,
              snack,
              timeLeft: 32,
              maxTime: 32,
            });
          }
        }

        // Occasionally trigger a bright phone screen event
        let activePhoneSeatId = prev.activePhoneSeatId;
        if (!activePhoneSeatId && Math.random() < 0.08) {
          const available = OCCUPIED_SEATS.filter(
            (id) => !remaining.some((o) => o.seatId === id),
          );
          if (available.length > 0) {
            activePhoneSeatId =
              available[Math.floor(Math.random() * available.length)];
          }
        }

        return {
          ...prev,
          combo,
          activeOrders: remaining,
          activePhoneSeatId,
          lastFeedback,
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [entered, gameMode]);

  // Clear transient feedback message after 3.2s
  useEffect(() => {
    if (!stats.lastFeedback) return;
    const t = window.setTimeout(() => {
      setStats((prev) => ({ ...prev, lastFeedback: null }));
    }, 3200);
    return () => window.clearTimeout(t);
  }, [stats.lastFeedback]);

  const handleEnterTheater = useCallback(() => {
    cinemaAudio.unlock();
    cinemaAudio.playTicketStamp();
    setEntered(true);
    setIsPlaying(true);
    setIsMuted(false);
  }, []);

  const handleSelectVideoSource = useCallback((source: VideoSource) => {
    // Liberar el video local anterior para no gastar memoria
    const toVr = locationRef.current === VR_SALA;
    const blobKey = toVr ? 'vr' : 'uno';
    const prevBlob = lastBlobUrlRef.current[blobKey];
    if (prevBlob && prevBlob !== source.url) {
      URL.revokeObjectURL(prevBlob);
      lastBlobUrlRef.current[blobKey] = null;
    }
    if (source.kind === 'file') lastBlobUrlRef.current[blobKey] = source.url;
    if (toVr) setVrSource(source);
    else setVideoSource(source);
    setVideoProgress({ current: 0, duration: 0 });
    setIsPlaying(true);
    setShowSourceModal(false);
    setStats((prev) => ({ ...prev, lastFeedback: `En pantalla: ${source.label}` }));
    syncRef.current.select(source);
  }, []);

  const handleStreamStatusChange = useCallback(
    (status: StreamStatus, message?: string) => {
      setStreamStatus(status);
      setStreamErrorMsg(message ?? null);
    },
    [],
  );

  const handleSelectSeat = useCallback((seatId: string) => {
    setSelectedSeatId(seatId);
    setCameraPreset('vip-center');
    setStats((prev) => ({
      ...prev,
      lastFeedback: `Sentado en butaca ${seatId}`,
    }));
  }, []);

  const handleServeOrder = useCallback(
    (seatId: string) => {
      setStats((prev) => {
        const order = prev.activeOrders.find((o) => o.seatId === seatId);
        if (!order) return prev;

        const item = SNACK_MENU.find((m) => m.id === order.snack);
        if (order.snack === selectedSnack) {
          const nextCombo = Math.min(prev.combo + 1, 8);
          const earned = (item?.reward ?? 100) * prev.combo;
          cinemaAudio.playSnackServe(prev.combo);
          return {
            ...prev,
            score: prev.score + earned,
            combo: nextCombo,
            servedCount: prev.servedCount + 1,
            activeOrders: prev.activeOrders.filter((o) => o.seatId !== seatId),
            lastFeedback: `+${earned} pts · ¡${item?.shortLabel} entregados en ${seatId}!`,
          };
        } else {
          cinemaAudio.playErrorBuzz();
          const needed = SNACK_MENU.find((m) => m.id === order.snack);
          return {
            ...prev,
            combo: 1,
            lastFeedback: `La butaca ${seatId} pidió ${needed?.shortLabel ?? 'otro producto'}`,
          };
        }
      });
    },
    [selectedSnack],
  );

  const handleResolvePhoneGlare = useCallback((seatId: string) => {
    cinemaAudio.playGlareFixed();
    setStats((prev) => {
      if (prev.activePhoneSeatId !== seatId) return prev;
      const bonus = 180 * prev.combo;
      return {
        ...prev,
        score: prev.score + bonus,
        combo: Math.min(prev.combo + 1, 8),
        glareFixedCount: prev.glareFixedCount + 1,
        activePhoneSeatId: null,
        lastFeedback: `+${bonus} pts · ¡Celular apagado en butaca ${seatId}!`,
      };
    });
  }, []);

  const handleLightingModeChange = useCallback((mode: LightingMode) => {
    cinemaAudio.playLightsDim();
    setLightingMode(mode);
  }, []);

  const handleVolumeChange = useCallback((val: number) => {
    setVolume(val);
    setIsMuted(val <= 0.01);
  }, []);

  const handleToggleMute = useCallback(() => {
    cinemaAudio.unlock();
    setIsMuted((prev) => !prev);
  }, []);

  const handleTogglePlay = useCallback(() => {
    cinemaAudio.unlock();
    const next = !isPlayingRef.current;
    setIsPlaying(next);
    syncRef.current.toggle(next);
  }, []);

  const handleGameModeChange = useCallback((mode: GameMode) => {
    cinemaAudio.playSeatClick();
    setGameMode(mode);
    if (mode === 'cinema') {
      setLightingMode('movie');
    }
  }, []);

  // ================= MODO ONLINE (Radmin VPN) =================
  const onlineSnap = useOnline();
  const [salaOverride, setSalaOverride] = useState<Record<number, VideoSource>>({});
  const salaOverrideRef = useRef(salaOverride);
  salaOverrideRef.current = salaOverride;
  const videoSourceRef = useRef(videoSource);
  videoSourceRef.current = videoSource;
  const progressRef = useRef(videoProgress);
  progressRef.current = videoProgress;
  const pendingRef = useRef<Record<number, VideoSyncMsg>>({});

  const shareable = (src: VideoSource) => src.kind !== 'file' && src.kind !== 'captura';
  const seekableKind = (src: VideoSource) =>
    src.kind === 'youtube' || src.kind === 'archive' || src.kind === 'sala';
  const vrSourceRef = useRef(vrSource);
  vrSourceRef.current = vrSource;
  const sourceOf = (n: number) => (n === 1 ? videoSourceRef.current : n === VR_SALA ? vrSourceRef.current : salaSourceFor(n));
  // Las direcciones de videos se mandan "limpias" (sin la IP del anfitrión)
  const toWire = (src: VideoSource): VideoSource =>
    online.base && src.url.startsWith(online.base)
      ? { ...src, url: src.url.slice(online.base.length) }
      : src;
  const fromWire = (src: VideoSource): VideoSource => ({ ...src, url: online.mediaUrl(src.url) });

  syncRef.current = {
    seek: (t) => {
      const loc = locationRef.current;
      if (typeof loc !== 'number') return;
      online.sendVideo({ sala: loc, time: t, playing: isPlayingRef.current });
    },
    toggle: (playing) => {
      const loc = locationRef.current;
      if (typeof loc !== 'number') return;
      online.sendVideo({ sala: loc, playing, time: progressRef.current.current });
    },
    select: (src) => {
      if (!shareable(src)) return;
      online.sendVideo({ sala: locationRef.current === VR_SALA ? VR_SALA : 1, source: toWire(src), playing: true, time: 0 });
    },
  };

  // Aplicar play/pausa/tiempo que mandó el compa (si estoy en esa sala)
  const applyTiming = (m: VideoSyncMsg) => {
    const sala = Number(m.sala);
    if (typeof m.playing === 'boolean' && m.playing !== isPlayingRef.current) setIsPlaying(m.playing);
    if (typeof m.time === 'number' && seekableKind(sourceOf(sala))) {
      const t = m.time + (m.playing !== false ? online.secondsSince(m.srvAt) : 0);
      if (Math.abs(t - progressRef.current.current) > 2.5) {
        setSeekRequest({ time: t, id: Date.now() });
      }
    }
  };

  useEffect(() => {
    return online.onVideo((m) => {
      const sala = Number(m.sala);
      if (!Number.isFinite(sala)) return;
      if (m.source) {
        const src = fromWire(m.source);
        if (sala === 1) {
          const cur = videoSourceRef.current;
          if (cur.kind !== src.kind || cur.url !== src.url) {
            setVideoSource(src);
            setVideoProgress({ current: 0, duration: 0 });
          }
        } else if (sala === VR_SALA) {
          const cur = vrSourceRef.current;
          if (cur.kind !== src.kind || cur.url !== src.url) setVrSource(src);
        } else if (online.snap.role === 'guest') {
          setSalaOverride((prev) =>
            prev[sala]?.url === src.url && prev[sala]?.label === src.label ? prev : { ...prev, [sala]: src },
          );
        }
      }
      if (locationRef.current === sala) {
        // esperar un momento a que cargue el video nuevo antes de mover el tiempo
        if (m.source) window.setTimeout(() => applyTiming(m), 1500);
        else applyTiming(m);
      } else {
        pendingRef.current[sala] = { ...(pendingRef.current[sala] ?? {}), ...m };
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Al entrar a una sala, ponerse al corriente con lo que pasó mientras no estaba
  useEffect(() => {
    if (typeof location !== 'number') return;
    const m = pendingRef.current[location];
    if (!m || !online.active) return;
    delete pendingRef.current[location];
    window.setTimeout(() => applyTiming(m), 2000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location]);

  // Al conectarse o desconectarse: recargar la cartelera (el invitado ve la del anfitrión)
  useEffect(() => {
    if (onlineSnap.status === 'connected' || onlineSnap.status === 'off') {
      if (onlineSnap.status === 'off') setSalaOverride({});
      refreshSalas();
    }
  }, [onlineSnap.status, onlineSnap.role, refreshSalas]);

  // Anfitrión: avisar qué película va en cada sala (intro -> película...)
  const lastSentSala = useRef<Record<number, string>>({});
  useEffect(() => {
    if (onlineSnap.role !== 'host' || onlineSnap.status !== 'connected') {
      lastSentSala.current = {};
      return;
    }
    for (const n of openSalas) {
      if (n < 2 || n === VR_SALA) continue;
      const src = salaSourceFor(n);
      if (!src.url) continue;
      const key = `${src.url}#${(salaPlays[n] ?? { n: 0 }).n}`;
      if (lastSentSala.current[n] === key) continue;
      lastSentSala.current[n] = key;
      online.sendVideo({ sala: n, source: toWire(src), playing: true, time: 0 });
    }
    // Sala 1: lo que tengo puesto ahora
    if (!lastSentSala.current[1] && shareable(videoSource)) {
      lastSentSala.current[1] = 'ok';
      online.sendVideo({ sala: 1, source: toWire(videoSource) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineSnap.role, onlineSnap.status, salaPlays, openSalas, salas]);

  // Anfitrión: cada 4 segundos manda en qué segundo va el video de su sala
  useEffect(() => {
    if (onlineSnap.role !== 'host' || onlineSnap.status !== 'connected') return;
    const iv = window.setInterval(() => {
      const loc = locationRef.current;
      if (typeof loc !== 'number') return;
      if (!seekableKind(sourceOf(loc)) || progressRef.current.duration <= 0) return;
      online.sendVideo({ sala: loc, time: progressRef.current.current, playing: isPlayingRef.current });
    }, 4000);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineSnap.role, onlineSnap.status]);
  // ===========================================================

  const inVr = entered && location === VR_SALA;
  const inOtherSala = entered && typeof location === 'number' && location >= 2 && !inVr;
  const inLobby = entered && location === 'lobby';
  const activeSala = !entered ? 1 : typeof location === 'number' ? location : null;

  const noop = () => {};
  const viewportProps = (n: number) => {
    const isActive = activeSala === n;
    return {
      salaKey: String(n),
      cinemaSound,
      active: isActive,
      ambientLevel: inLobby ? ambientLevels[n] ?? 0 : 0,
      seekRequest: isActive ? seekRequest : null,
      onProgress: isActive ? handleVideoProgress : noop,
      entered,
      // afuera la función sigue corriendo aunque hayas pausado adentro de otra sala
      isPlaying: isActive ? isPlaying : true,
      isMuted,
      volume,
      cameraPreset,
      selectedSeatId,
      lightingMode,
      qualityPreset,
      gameMode,
      selectedSnack,
      activeOrders: stats.activeOrders,
      activePhoneSeatId: stats.activePhoneSeatId,
      onStreamStatusChange: isActive ? handleStreamStatusChange : noop,
      onSelectSeat: isActive ? handleSelectSeat : noop,
      onServeOrder: isActive ? handleServeOrder : noop,
      onResolvePhoneGlare: isActive ? handleResolvePhoneGlare : noop,
      onCameraPresetChange: isActive ? setCameraPreset : noop,
      onHoverInfoChange: isActive ? setHoverInfo : noop,
      onTogglePlayRequest: isActive ? handleTogglePlay : noop,
      onContextLostChange: isActive ? setContextLost : noop,
    };
  };

  const activeSource = inOtherSala ? salaSourceFor(location as number) : inVr ? vrSource : videoSource;
  const showUi = !uiHidden || !entered;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#060B19]">
      {entered && <Phone onChoose={handleSelectVideoSource} onStop={() => handleSelectVideoSource({ kind: 'tv', url: '', label: 'Pantalla de espera' })} progress={videoProgress} playing={isPlaying} onTogglePlay={handleTogglePlay} onSeek={handleSeek} cinemaSound={cinemaSound} />}
      {entered && !IS_MOBILE && <Navegador />}
      {entered && IS_MOBILE && showUi && !showSourceModal && (inLobby || dockCollapsed) && <MobileControls />}
      {openSalas.map((n) => {
        const isActive = activeSala === n;
        const sala = salas.find((s) => s.numero === n);
        return (
          <div
            key={`sala-${n}`}
            className="absolute inset-0"
            style={{
              visibility: isActive ? 'visible' : 'hidden',
              pointerEvents: isActive ? 'auto' : 'none',
              zIndex: isActive ? 1 : 0,
            }}
          >
            {n === 1 ? (
              <CinemaViewport videoSource={videoSource} {...viewportProps(1)} />
            ) : n === VR_SALA ? (
              <CinemaViewport
                layout={VR_LAYOUT}
                mode3d={mode3d}
                standbyText={{
                  header: 'CINÉMAX VIP · SALA VR',
                  title: 'REALIDAD VIRTUAL · 3D',
                  subtitle: 'Presiona V para elegir qué ver · Botón 3D para videos en 3D',
                }}
                videoSource={vrSource}
                {...viewportProps(VR_SALA)}
              />
            ) : (
              <CinemaViewport
                layout={layoutFor(n)}
                standbyText={{
                  header: `CINÉMAX VIP · SALA ${n}`,
                  title: sala?.videos.length ? 'LA FUNCIÓN ESTÁ POR COMENZAR' : 'SALA SIN PELÍCULA',
                  subtitle: sala?.videos.length
                    ? 'Apaga tu celular y disfruta la película'
                    : `Pon tu película en la carpeta "sala ${n}" de Documentos > CineMax VIP > Salas`,
                }}
                videoSource={salaSourceFor(n)}
                onEnded={() => nextSalaVideo(n)}
                {...viewportProps(n)}
              />
            )}
          </div>
        );
      })}

      {inLobby && (
        <div className="absolute inset-0 z-[2]">
          <LobbyViewport
            key={salas.map((s) => `${s.numero}:${s.titulo}:${s.poster}`).join('|')}
            salas={salas}
            qualityPreset={qualityPreset}
            onEnterSala={goToLocation}
            onHoverInfoChange={setLobbyHover}
            onAmbientChange={setAmbientLevels}
          />
          {showUi && (
            <LobbyHUD
              salas={salas}
              salasAvailable={salasAvailable}
              hoverInfo={lobbyHover}
              onEnterSala={goToLocation}
              onRefresh={refreshSalas}
              onHideUi={() => setUiHidden(true)}
              fullscreen={fullscreen}
              onToggleFullscreen={toggleFullscreen}
            />
          )}
        </div>
      )}

      {!inLobby && showUi && (
      <CinemaHUD
        entered={entered}
        onEnterTheater={handleEnterTheater}
        streamUrl={activeSource.label}
        onChangeStreamUrl={(url) =>
          handleSelectVideoSource({ kind: 'tv', url, label: 'Canal de TV' })
        }
        onOpenVideoSource={() => setShowSourceModal(true)}
        videoKind={activeSource.kind}
        videoTime={videoProgress.current}
        videoDuration={videoProgress.duration}
        onSeek={handleSeek}
        roomName={inOtherSala ? `Sala ${location}` : inVr ? 'Sala VR · Realidad Virtual' : 'Sala 1 Macro XE'}
        mode3d={inVr ? mode3d : undefined}
        onMode3dChange={inVr ? setMode3d : undefined}
        allowChangeVideo={!inOtherSala}
        onPlayGame={() => setShowGameHelp(true)}
        onSkipVideo={
          inOtherSala && (currentSala?.videos.length ?? 0) > 1
            ? () => nextSalaVideo(location as number)
            : undefined
        }
        streamStatus={streamStatus}
        streamErrorMsg={streamErrorMsg}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        volume={volume}
        onVolumeChange={handleVolumeChange}
        cinemaSound={cinemaSound}
        onCinemaSoundChange={setCinemaSoundPreference}
        cameraPreset={cameraPreset}
        onCameraPresetChange={setCameraPreset}
        selectedSeatId={selectedSeatId}
        lightingMode={lightingMode}
        onLightingModeChange={handleLightingModeChange}
        qualityPreset={qualityPreset}
        onQualityPresetChange={(q) => {
          cinemaAudio.playSeatClick();
          setQualityPreset(q);
        }}
        gameMode={gameMode}
        onGameModeChange={handleGameModeChange}
        selectedSnack={selectedSnack}
        onSelectSnack={(snack) => {
          cinemaAudio.playSeatClick();
          setSelectedSnack(snack);
        }}
        stats={stats}
        hoverInfo={hoverInfo}
        dockCollapsed={dockCollapsed}
        onToggleDock={() => setDockCollapsed((prev) => !prev)}
        contextLost={contextLost}
      />
      )}

      {entered && !inLobby && showUi && (
        <div className={`absolute z-20 flex items-center gap-2 ${IS_MOBILE ? 'left-2 top-2' : 'left-4 top-20'}`}>
          {IS_MOBILE && (location === 1 || location === VR_SALA) && (
            <button
              type="button"
              onClick={() => setShowSourceModal(true)}
              className="pointer-events-auto flex items-center gap-1.5 rounded-lg bg-[#F5B700] px-3 py-2 text-xs font-bold text-[#060B19] shadow-xl"
            >
              Cambiar video
            </button>
          )}
          <button
            type="button"
            onClick={() => goToLocation('lobby')}
            className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#070E20]/90 px-3 py-2 text-xs font-semibold text-slate-100 shadow-xl transition-colors hover:border-[#F5B700]/60 hover:text-[#F5B700] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {IS_MOBILE ? 'Lobby' : 'Salir al lobby (Esc)'}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className={`pointer-events-auto ${IS_MOBILE ? 'hidden' : 'flex'} items-center gap-1.5 rounded-lg border border-white/15 bg-[#070E20]/90 px-3 py-2 text-xs font-semibold text-slate-100 shadow-xl transition-colors hover:border-[#F5B700]/60 hover:text-[#F5B700] cursor-pointer`}
          >
            {fullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
            {fullscreen ? 'Salir de pantalla completa (F11)' : 'Pantalla completa (F11)'}
          </button>
          <button
            type="button"
            onClick={() => setUiHidden(true)}
            className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#070E20]/90 px-3 py-2 text-xs font-semibold text-slate-100 shadow-xl transition-colors hover:border-[#F5B700]/60 hover:text-[#F5B700] cursor-pointer"
          >
            <EyeOff className="h-3.5 w-3.5" />
            {IS_MOBILE ? 'Ocultar' : 'Ocultar botones (O)'}
          </button>
        </div>
      )}

      {entered && showUi && !playMode && (
        <div className={IS_MOBILE ? (inLobby ? 'absolute left-2 top-[6.4rem]' : 'absolute right-0 top-[-0.5rem]') : inLobby ? 'absolute right-[21.5rem] top-0' : 'absolute right-0 top-14'}>
          <OnlinePanel myLoc={location === 'lobby' ? 'lobby' : String(location)} alignLeft={IS_MOBILE && inLobby} />
        </div>
      )}

      {entered && uiHidden && (
        <button
          type="button"
          onClick={() => setUiHidden(false)}
          title="Mostrar botones (O)"
          className="absolute left-3 top-3 z-30 flex items-center gap-1.5 rounded-lg bg-black/40 px-2.5 py-1.5 text-[11px] text-white/50 opacity-40 transition-opacity hover:opacity-100 hover:text-white cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          {IS_MOBILE ? 'Mostrar botones' : 'Mostrar botones (O)'}
        </button>
      )}

      {showGameHelp && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#070E20] p-5 shadow-2xl">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Gamepad2 className="h-5 w-5 text-[#F5B700]" />
              Jugar en la pantalla del cine
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-300">
              <li>
                Deja <b>Roblox</b> abierto y <b>maximizado</b> detrás del cine (no lo minimices).
              </li>
              <li>
                Dale <b>"Empezar a jugar"</b>. El cine se queda encima, pero el mouse y el teclado le
                llegan a Roblox.
              </li>
              <li>Da un clic para que Roblox tome el control y juega normal.</li>
              <li>
                Para salir del modo juego presiona <b className="text-[#F5B700]">Ctrl + Alt + C</b>.
              </li>
            </ol>
            <p className="mt-3 text-[11px] text-slate-500">
              Los botones de Roblox (menús) pueden quedar un poco movidos respecto a lo que ves en la
              pantalla del cine. Para caminar y mover la cámara no hay problema.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGameHelp(false)}
                className="rounded-lg border border-white/10 px-3.5 py-2 text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={startPlayMode}
                className="rounded-lg bg-[#F5B700] px-4 py-2 text-xs font-bold text-[#060B19] hover:bg-[#ffca2c] cursor-pointer"
              >
                Empezar a jugar
              </button>
            </div>
          </div>
        </div>
      )}

      {playMode && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-lg bg-black/50 px-3 py-1.5 text-[11px] text-white/70">
          🎮 Modo juego · Para salir: Ctrl + Alt + C
        </div>
      )}

      {showSourceModal && (location === 1 || location === VR_SALA) && (
        <VideoSourceModal
          current={location === VR_SALA ? vrSource : videoSource}
          onSelect={handleSelectVideoSource}
          onClose={() => setShowSourceModal(false)}
        />
      )}
    </main>
  );
}
