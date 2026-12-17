import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS3DObject, CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js';
import Hls from 'hls.js';
import {
  CameraPreset,
  GameMode,
  GuestOrder,
  LightingMode,
  Mode3D,
  QualityPreset,
  SnackType,
  StreamStatus,
  VideoSource,
} from '../types/cinema';
import { createCinemaTextures } from '../cinema/proceduralTextures';
import {
  buildCinemaAuditorium,
  buildPlayerSnackProp,
  HallLayout,
  MAIN_LAYOUT,
  SeatEntity,
} from '../cinema/cinemaGeometry';
import { createAvatarLayer } from '../cinema/avatars';
import { online } from '../online';
import { cinemaAudio } from '../audio/cinemaAudio';
import { createNowPlayingScreen } from '../cinema/nowPlayingScreen';
import { createBrowserScreen } from '../cinema/browserScreen';
import { createVrDecor } from '../cinema/vrDecor';

interface CinemaViewportProps {
  /** false = estás fuera de esta sala: no se dibuja, pero el video sigue sonando */
  active?: boolean;
  /** Qué tan fuerte se oye la sala desde afuera (0 = nada, 1 = como adentro) */
  /** Nombre de esta sala para el modo online ('1', '2'...) */
  /** true = bajos fuertes y eco de sala de cine */
  cinemaSound?: boolean;
  salaKey?: string;
  ambientLevel?: number;
  /** Medidas de la sala; si no se pasa, es la Sala 1 (Macro XE) */
  layout?: HallLayout;
  /** Texto en la pantalla mientras no hay video */
  standbyText?: { header: string; title: string; subtitle: string };
  /** Se llama cuando un video termina (para pasar al siguiente) */
  onEnded?: () => void;
  /** Modo 3D de la pantalla (Sala VR) */
  mode3d?: Mode3D;
  videoSource: VideoSource;
  seekRequest: { time: number; id: number } | null;
  onProgress: (current: number, duration: number) => void;
  entered: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  cameraPreset: CameraPreset;
  selectedSeatId: string;
  lightingMode: LightingMode;
  qualityPreset: QualityPreset;
  gameMode: GameMode;
  selectedSnack: SnackType;
  activeOrders: GuestOrder[];
  activePhoneSeatId: string | null;
  onStreamStatusChange: (status: StreamStatus, message?: string) => void;
  onSelectSeat: (seatId: string) => void;
  onServeOrder: (seatId: string) => void;
  onResolvePhoneGlare: (seatId: string) => void;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onHoverInfoChange: (info: string | null) => void;
  onTogglePlayRequest: () => void;
  onContextLostChange: (lost: boolean) => void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

const _vec3 = new THREE.Vector3();
const _vec3Forward = new THREE.Vector3();
const _vec3Right = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

// Un solo AudioContext para todas las salas (sonido "desde afuera" con filtro)
let sharedAudioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  try {
    if (!sharedAudioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

// Eco de una sala de cine grande (se genera una sola vez)
let cinemaImpulse: AudioBuffer | null = null;
function getCinemaImpulse(ctx: AudioContext): AudioBuffer {
  if (cinemaImpulse && cinemaImpulse.sampleRate === ctx.sampleRate) return cinemaImpulse;
  const seconds = 2.4;
  const rate = ctx.sampleRate;
  const len = Math.floor(seconds * rate);
  const buf = ctx.createBuffer(2, len, rate);
  const preDelay = Math.floor(0.025 * rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = preDelay; i < len; i++) {
      const t = (i - preDelay) / rate;
      // ruido que se apaga poco a poco (más rápido en agudos: suena "acolchado" como sala con butacas)
      const decay = Math.pow(1 - (i - preDelay) / (len - preDelay), 3.2);
      data[i] = (Math.random() * 2 - 1) * decay * (t < 0.08 ? 0.6 : 1);
    }
    // suavizar agudos
    let prev = 0;
    for (let i = 0; i < len; i++) {
      prev = prev + 0.35 * (data[i] - prev);
      data[i] = prev;
    }
  }
  cinemaImpulse = buf;
  return buf;
}

function lookAtScreen(
  pos: THREE.Vector3,
  L: HallLayout,
): { pos: THREE.Vector3; yaw: number; pitch: number } {
  const dx = 0 - pos.x;
  const dz = L.screenZ - pos.z;
  const dy = L.screenY - pos.y;
  return {
    pos: pos.clone(),
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
  };
}

function getPresetPose(
  preset: CameraPreset,
  seats: SeatEntity[],
  selectedSeatId: string,
  L: HallLayout,
): { pos: THREE.Vector3; yaw: number; pitch: number } {
  if (preset === 'screen-focus') {
    // Cámara flotando de frente a la pantalla: la pantallota llena toda la vista
    return {
      pos: new THREE.Vector3(0, L.screenY, L.screenZ + L.screenH * 0.66),
      yaw: 0,
      pitch: 0,
    };
  }
  if (preset === 'front-row') {
    return lookAtScreen(new THREE.Vector3(0, 1.6, L.rowStartZ - 0.4), L);
  }
  if (preset === 'balcony') {
    return lookAtScreen(new THREE.Vector3(0, L.landingH + 1.9, L.backWallZ - 2.6), L);
  }
  if (preset === 'projector') {
    return lookAtScreen(
      new THREE.Vector3(3.0, Math.min(L.landingH + 8.4, L.ceilingY - 2.5), L.backWallZ - 1.4),
      L,
    );
  }

  const seat =
    seats.find((s) => s.id === selectedSeatId) ??
    seats.find((s) => s.id === L.defaultSeatId) ??
    seats[0];

  if (seat) return lookAtScreen(seat.povPosition, L);

  return lookAtScreen(new THREE.Vector3(-1.74, 3.18, 3.7), L);
}

function aisleFloorHeightAt(z: number, L: HallLayout): number {
  if (z < L.rowStartZ - L.rowDepth / 2) return 0.0;
  if (z > L.lastRowZ + L.rowDepth / 2) return L.landingH;
  const rowFloat = (z - L.rowStartZ) / L.rowDepth;
  const clamped = Math.max(0, Math.min(L.rowLabels.length - 1, Math.round(rowFloat)));
  return 0.35 + clamped * L.rowStepH;
}

export function CinemaViewport({
  active = true,
  salaKey = '1',
  cinemaSound = true,
  ambientLevel = 0,
  layout = MAIN_LAYOUT,
  standbyText,
  mode3d = '2d',
  onEnded,
  videoSource,
  seekRequest,
  onProgress,
  entered,
  isPlaying,
  isMuted,
  volume,
  cameraPreset,
  selectedSeatId,
  lightingMode,
  qualityPreset,
  gameMode,
  selectedSnack,
  activeOrders,
  activePhoneSeatId,
  onStreamStatusChange,
  onSelectSeat,
  onServeOrder,
  onResolvePhoneGlare,
  onCameraPresetChange,
  onHoverInfoChange,
  onTogglePlayRequest,
  onContextLostChange,
}: CinemaViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  // La sala se arma una sola vez al montar; para otra sala se monta de nuevo
  const layoutRef = useRef(layout);
  const salaKeyRef = useRef(salaKey);
  const pendingSeekRef = useRef<number | null>(null);
  const standbyRef = useRef(standbyText);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const isSoftwareGlRef = useRef(false);
  // Control del reproductor de YouTube que va "dentro" de la pantalla 3D
  const ytApiRef = useRef<{
    setVideo: (id: string | null) => void;
    sync: () => void;
    seek: (seconds: number) => void;
  } | null>(null);

  const stateRef = useRef({
    mode3d,
    active,
    ambientLevel,
    videoSource,
    entered,
    isPlaying,
    isMuted,
    volume,
    cameraPreset,
    selectedSeatId,
    lightingMode,
    qualityPreset,
    gameMode,
    selectedSnack,
    activeOrders,
    activePhoneSeatId,
  });

  stateRef.current = {
    mode3d,
    active,
    ambientLevel,
    videoSource,
    entered,
    isPlaying,
    isMuted,
    volume,
    cameraPreset,
    selectedSeatId,
    lightingMode,
    qualityPreset,
    gameMode,
    selectedSnack,
    activeOrders,
    activePhoneSeatId,
  };

  const callbacksRef = useRef({
    onEnded,
    onProgress,
    onStreamStatusChange,
    onSelectSeat,
    onServeOrder,
    onResolvePhoneGlare,
    onCameraPresetChange,
    onHoverInfoChange,
    onTogglePlayRequest,
    onContextLostChange,
  });

  callbacksRef.current = {
    onEnded,
    onProgress,
    onStreamStatusChange,
    onSelectSeat,
    onServeOrder,
    onResolvePhoneGlare,
    onCameraPresetChange,
    onHoverInfoChange,
    onTogglePlayRequest,
    onContextLostChange,
  };

  const cameraSyncTriggerRef = useRef<{
    preset: CameraPreset;
    seatId: string;
    dirty: boolean;
  }>({
    preset: cameraPreset,
    seatId: selectedSeatId,
    dirty: true,
  });

  useEffect(() => {
    cameraSyncTriggerRef.current = {
      preset: cameraPreset,
      seatId: selectedSeatId,
      dirty: true,
    };
  }, [cameraPreset, selectedSeatId]);

  const snackPropDirtyRef = useRef<SnackType | null>(selectedSnack);
  useEffect(() => {
    snackPropDirtyRef.current = selectedSnack;
  }, [selectedSnack]);

  // Apply live pixelRatio changes when user switches quality preset
  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    if (isSoftwareGlRef.current) {
      r.setPixelRatio(1);
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    const targetRatio =
      qualityPreset === 'fast'
        ? 1
        : qualityPreset === 'balanced'
          ? Math.min(Math.max(dpr, 1.25), 1.5)
          : Math.min(Math.max(dpr, 1.5), 2);
    r.setPixelRatio(targetRatio);
  }, [qualityPreset]);

  // Video source setup: canal HLS / enlace directo / video local / YouTube
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // YouTube se muestra con un reproductor incrustado sobre la pantalla 3D
    ytApiRef.current?.setVideo(
      videoSource.kind === 'youtube' ? videoSource.url : null,
    );

    if (videoSource.kind === 'youtube') {
      video.pause();
      video.removeAttribute('src');
      video.load();
      callbacksRef.current.onStreamStatusChange('playing');
      return;
    }

    // Juego / ventana de la PC (por ejemplo Roblox) en la pantalla
    if (videoSource.kind === 'captura') {
      let stream: MediaStream | null = null;
      let cancelled = false;
      callbacksRef.current.onStreamStatusChange('loading', 'Conectando con la ventana del juego...');
      (async () => {
        try {
          await fetch(`/api/captura/elegir?id=${encodeURIComponent(videoSource.url)}`);
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: { ideal: 60 } },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          video.removeAttribute('src');
          video.srcObject = stream;
          await video.play().catch(() => {});
          callbacksRef.current.onStreamStatusChange('playing');
          const track = stream.getVideoTracks()[0];
          if (track) {
            track.onended = () => {
              if (!cancelled) {
                callbacksRef.current.onStreamStatusChange('error', 'La ventana del juego se cerró');
              }
            };
          }
        } catch {
          if (!cancelled) {
            callbacksRef.current.onStreamStatusChange(
              'error',
              'No se pudo mostrar esa ventana (¿está minimizada o cerrada?)',
            );
          }
        }
      })();
      return () => {
        cancelled = true;
        stream?.getTracks().forEach((t) => t.stop());
        video.srcObject = null;
      };
    }
    if (video.srcObject) video.srcObject = null;

    const sourceUrl = videoSource.url;
    if (!sourceUrl) {
      // Sala sin película: se queda el letrero en la pantalla
      video.pause();
      video.removeAttribute('src');
      video.load();
      callbacksRef.current.onStreamStatusChange('idle');
      return;
    }
    const isHls =
      videoSource.kind === 'tv' && /\.m3u8(\?|#|$)/i.test(sourceUrl);

    let hls: Hls | null = null;
    let destroyed = false;

    video.crossOrigin = 'anonymous';
    video.playsInline = true;
    video.loop = videoSource.kind === 'file';
    const onEndedEv = () => {
      if (!destroyed) callbacksRef.current.onEnded?.();
    };
    video.muted = stateRef.current.isMuted;
    video.volume = stateRef.current.volume;

    callbacksRef.current.onStreamStatusChange('loading');

    const tryPlay = () => {
      if (destroyed || !stateRef.current.isPlaying) return;
      video.play().catch(() => {
        if (!video.muted) {
          video.muted = true;
          video.play().catch(() => {});
        }
      });
    };

    const onPlaying = () => {
      if (!destroyed) callbacksRef.current.onStreamStatusChange('playing');
    };
    const onPause = () => {
      if (!destroyed && !video.ended) {
        callbacksRef.current.onStreamStatusChange('paused');
      }
    };
    const onWaiting = () => {
      if (!destroyed && stateRef.current.isPlaying) {
        callbacksRef.current.onStreamStatusChange('loading');
      }
    };
    let directProxied = false;
    const onError = () => {
      if (
        !destroyed &&
        !isHls &&
        videoSource.kind === 'tv' &&
        !directProxied &&
        (window as unknown as { __cinemaxDesktop?: boolean }).__cinemaxDesktop
      ) {
        directProxied = true;
        video.src = `/tv-proxy?url=${encodeURIComponent(sourceUrl)}`;
        video.addEventListener('loadedmetadata', tryPlay, { once: true });
        return;
      }
      if (!destroyed) {
        callbacksRef.current.onStreamStatusChange(
          'error',
          videoSource.kind === 'file'
            ? 'No se pudo abrir ese video (formato no compatible)'
            : 'Señal interrumpida, reintentando...',
        );
      }
    };

    let lastProgress = 0;
    const onTime = () => {
      if (destroyed) return;
      if (
        pendingSeekRef.current !== null &&
        Number.isFinite(video.duration) &&
        video.duration > 0
      ) {
        video.currentTime = Math.max(0, Math.min(video.duration - 0.2, pendingSeekRef.current));
        pendingSeekRef.current = null;
      }
      const now = performance.now();
      if (now - lastProgress < 250) return;
      lastProgress = now;
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      callbacksRef.current.onProgress(video.currentTime, dur);
    };
    const onDuration = () => {
      lastProgress = 0;
      onTime();
    };

    video.addEventListener('ended', onEndedEv);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('durationchange', onDuration);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPause);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('error', onError);

    if (!isHls) {
      // Video de la PC o enlace directo (.mp4, .webm...)
      video.src = sourceUrl;
      video.addEventListener('loadedmetadata', tryPlay, { once: true });
    } else if (Hls.isSupported()) {
      // Si el canal no deja verse desde otras apps, en la PC se pasa por el "puente" local
      let usingProxy = false;
      let gotManifest = false;
      let transcoding = false;
      const isDesktop = () =>
        !!(window as unknown as { __cinemaxDesktop?: boolean }).__cinemaxDesktop;
      // Canales con audio Dolby (AC-3/E-AC-3) u otro formato raro: la app de PC
      // convierte el audio en vivo con ffmpeg y lo pasa como video normal.
      const startTranscode = () => {
        if (transcoding) return false;
        transcoding = true;
        hls?.destroy();
        hls = null;
        callbacksRef.current.onStreamStatusChange('loading', 'Adaptando el audio del canal...');
        video.src = `/tv-transcode?url=${encodeURIComponent(sourceUrl)}`;
        video.addEventListener('loadedmetadata', tryPlay, { once: true });
        return true;
      };
      const startHls = (url: string) => {
        hls?.destroy();
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          capLevelToPlayerSize: true,
          liveSyncDurationCount: 3,
          maxBufferLength: 18,
          maxMaxBufferLength: 32,
        });
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
          gotManifest = true;
          const codecs = (data.levels || [])
            .map((l) => `${l.audioCodec ?? ''} ${l.attrs?.CODECS ?? ''}`)
            .join(' ');
          if (/(^|[\s,"])(ac-3|ec-3|mp4a\.a5|mp4a\.a6)/i.test(codecs) && isDesktop()) {
            startTranscode();
            return;
          }
          tryPlay();
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (destroyed || !data.fatal) return;
          const codecProblem = /codec/i.test(String(data.details));
          if (codecProblem && isDesktop() && startTranscode()) return;
          if (
            !usingProxy &&
            (!gotManifest || data.type === Hls.ErrorTypes.NETWORK_ERROR) &&
            isDesktop()
          ) {
            usingProxy = true;
            callbacksRef.current.onStreamStatusChange('loading', 'Conectando el canal por otra vía...');
            startHls(`/tv-proxy?url=${encodeURIComponent(sourceUrl)}`);
            return;
          }
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            callbacksRef.current.onStreamStatusChange(
              'loading',
              'Reconectando señal en vivo...',
            );
            hls?.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls?.recoverMediaError();
          } else {
            callbacksRef.current.onStreamStatusChange(
              'error',
              'No se pudo reproducir el canal',
            );
            hls?.destroy();
          }
        });
      };
      startHls(sourceUrl);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = sourceUrl;
      video.addEventListener('loadedmetadata', tryPlay, { once: true });
    } else {
      callbacksRef.current.onStreamStatusChange(
        'error',
        'Tu navegador no soporta reproducción HLS',
      );
    }

    return () => {
      destroyed = true;
      video.removeEventListener('ended', onEndedEv);
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('durationchange', onDuration);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('error', onError);
      video.removeEventListener('loadedmetadata', tryPlay);
      if (hls) hls.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [videoSource]);

  // Adelantar / regresar el video (YouTube o de la PC)
  useEffect(() => {
    if (!seekRequest) return;
    if (stateRef.current.videoSource.kind === 'youtube') {
      ytApiRef.current?.seek(seekRequest.time);
      return;
    }
    const video = videoRef.current;
    if (video && Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = Math.max(0, Math.min(video.duration - 0.2, seekRequest.time));
    } else {
      // el video todavía no carga: adelantarlo en cuanto esté listo
      pendingSeekRef.current = seekRequest.time;
    }
  }, [seekRequest]);

  // Mantener volumen / pausa de YouTube igual que los controles del cine
  useEffect(() => {
    ytApiRef.current?.sync();
  }, [isMuted, volume, isPlaying, active, ambientLevel]);

  // Sonido de la sala:
  //  - adentro: "sonido de cine" (bajos fuertes + eco de sala grande) y volumen hasta 200 %
  //  - afuera: bajito y "apagado" (filtro), como oírlo a través de la pared
  const audioGraphRef = useRef<{
    ctx: AudioContext;
    filter: BiquadFilterNode;
    bass: BiquadFilterNode;
    presence: BiquadFilterNode;
    dry: GainNode;
    wet: GainNode;
    boost: GainNode;
  } | null>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const vol = Math.max(0, Math.min(2, volume));
    const level = active ? 1 : Math.max(0, Math.min(1, ambientLevel));
    video.muted = isMuted;

    if (!audioGraphRef.current && entered) {
      const ctx = getAudioCtx();
      if (ctx) {
        try {
          const src = ctx.createMediaElementSource(video);
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 20000;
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
          reverb.buffer = getCinemaImpulse(ctx);
          const boost = ctx.createGain();
          // limitador: deja subir el volumen sin que truene
          const limiter = ctx.createDynamicsCompressor();
          limiter.threshold.value = -8;
          limiter.knee.value = 6;
          limiter.ratio.value = 14;
          limiter.attack.value = 0.003;
          limiter.release.value = 0.25;

          src.connect(filter);
          filter.connect(bass);
          bass.connect(presence);
          presence.connect(dry);
          presence.connect(reverb);
          reverb.connect(wet);
          dry.connect(boost);
          wet.connect(boost);
          boost.connect(limiter);
          limiter.connect(ctx.destination);
          audioGraphRef.current = { ctx, filter, bass, presence, dry, wet, boost };
        } catch {
          audioGraphRef.current = null;
        }
      }
    }

    const g = audioGraphRef.current;
    if (g) {
      if (g.ctx.state === 'suspended') g.ctx.resume().catch(() => {});
      video.volume = 1;
      const t = g.ctx.currentTime;
      const cine = cinemaSound;
      g.boost.gain.setTargetAtTime(vol * level, t, 0.12);
      g.filter.frequency.setTargetAtTime(active ? 20000 : 520, t, 0.12);
      g.bass.gain.setTargetAtTime(cine ? 5 : 0, t, 0.2);
      g.presence.gain.setTargetAtTime(cine ? 1.5 : 0, t, 0.2);
      g.dry.gain.setTargetAtTime(cine ? 0.94 : 1, t, 0.2);
      g.wet.gain.setTargetAtTime(cine ? (active ? 0.42 : 0.55) : 0, t, 0.2);
    } else {
      video.volume = Math.min(1, vol * level);
    }
  }, [isMuted, volume, active, ambientLevel, entered, cinemaSound]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) video.play().catch(() => {});
    else video.pause();
  }, [isPlaying, entered]);

  // Mount Three.js Scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    const video = videoRef.current;
    if (!container || !video) return;
    const L = layoutRef.current;
    const SCREEN_W = L.screenW;
    const SCREEN_H = L.screenH;
    const SCREEN_Y = L.screenY;
    const SCREEN_Z = L.screenZ;
    const videoEl: HTMLVideoElement = video;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    isSoftwareGlRef.current = isSoftwareGl;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl && stateRef.current.qualityPreset !== 'fast',
      powerPreference: 'high-performance',
    });
    rendererRef.current = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    // Shadows disabled for buttery 60 FPS across all PC GPUs
    renderer.shadowMap.enabled = false;

    const dpr = window.devicePixelRatio || 1;
    const initRatio = isSoftwareGl
      ? 1
      : stateRef.current.qualityPreset === 'fast'
        ? 1
        : stateRef.current.qualityPreset === 'balanced'
          ? Math.min(Math.max(dpr, 1.25), 1.5)
          : Math.min(Math.max(dpr, 1.5), 2);
    renderer.setPixelRatio(initRatio);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.position = 'relative';
    renderer.domElement.style.zIndex = '1';
    renderer.domElement.style.cursor = 'default';

    // Capa de YouTube: va DETRÁS del canvas y se ve por un "hueco" con la forma
    // de la pantalla, así las butacas y la gente siguen tapando el video.
    const cssRenderer = new CSS3DRenderer();
    cssRenderer.setSize(width, height);
    const cssEl = cssRenderer.domElement;
    cssEl.style.position = 'absolute';
    cssEl.style.inset = '0';
    cssEl.style.zIndex = '0';
    cssEl.style.pointerEvents = 'none';
    cssEl.style.display = 'none';
    container.style.position = 'relative';
    container.appendChild(cssEl);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x010207);
    scene.fog = new THREE.FogExp2(0x010207, 0.012);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(72, width / height, 0.1, 140);
    camera.rotation.order = 'YXZ';

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const textures = createCinemaTextures(maxAnisotropy, standbyRef.current);
    const cinema = buildCinemaAuditorium(scene, textures, L);
    const avatarLayer = createAvatarLayer(scene);
    const sconceBase = cinema.sconceEmissiveMat.color.clone();
    const aisleBase = cinema.aisleLedMat.color.clone();
    let lampCur = 1;

    // YouTube en Full HD (el reproductor elige la calidad según su tamaño)
    const YT_PX_W = 1920;
    const YT_PX_H = 1080;
    const cssScene = new THREE.Scene();
    const ytHolder = document.createElement('div');
    ytHolder.style.width = `${YT_PX_W}px`;
    ytHolder.style.height = `${YT_PX_H}px`;
    ytHolder.style.background = '#000';
    ytHolder.style.pointerEvents = 'none';
    const ytObject = new CSS3DObject(ytHolder);
    ytObject.position.set(0, SCREEN_Y, SCREEN_Z + 0.1);
    ytObject.scale.set(SCREEN_W / YT_PX_W, SCREEN_H / YT_PX_H, 1);
    cssScene.add(ytObject);

    const holeMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0,
      blending: THREE.NoBlending,
      fog: false,
      toneMapped: false,
    });
    const holeGeo = new THREE.PlaneGeometry(SCREEN_W, SCREEN_H);
    const holeMesh = new THREE.Mesh(holeGeo, holeMat);
    holeMesh.position.copy(ytObject.position);
    holeMesh.visible = false;
    scene.add(holeMesh);

    let ytIframe: HTMLIFrameElement | null = null;
    const ytTimers: number[] = [];
    const ytCommand = (func: string, args: unknown[] = []) => {
      ytIframe?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*',
      );
    };
    const syncYt = () => {
      if (!ytIframe) return;
      const st = stateRef.current;
      ytIframe.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: 1 }),
        '*',
      );
      const ytLevel = st.active ? 1 : Math.max(0, Math.min(1, st.ambientLevel)) * 0.6;
      ytCommand('setVolume', [Math.round(Math.max(0, Math.min(1, st.volume)) * ytLevel * 100)]);
      ytCommand(st.isMuted ? 'mute' : 'unMute');
      ytCommand(st.isPlaying ? 'playVideo' : 'pauseVideo');
    };
    let ytTime = 0;
    let ytDuration = 0;
    let ytId: string | null = null;
    let ytMode: 'embed' | 'watch' = 'embed';
    let ytWorking = false;
    let ytPendingSeek: number | null = null;
    // Some videos block embeds. Fall back inside the cinema screen, keeping the
    // main app and its room controls available.
    const ytFallback = () => {
      if (!ytId || ytWorking) return;
      if (ytMode === 'embed' && (window as unknown as { __cinemaxDesktop?: boolean }).__cinemaxDesktop) {
        ytMode = 'watch';
        callbacksRef.current.onStreamStatusChange('loading', 'Abriendo el reproductor compatible de YouTube…');
        makeYtIframe(`https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`);
        return;
      }
      callbacksRef.current.onStreamStatusChange('error', 'YouTube no permitió reproducir este video. Prueba otro.');
    };

    const onYtMessage = (ev: MessageEvent) => {
      if (!ytIframe || ev.source !== ytIframe.contentWindow) return;
      let data: {
        event?: string;
        info?: { currentTime?: number; duration?: number; playerState?: number } | number;
      };
      try {
        data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
      } catch {
        return;
      }
      if (data?.event === 'onError') {
        ytFallback();
        return;
      }
      if (data?.event !== 'infoDelivery' || !data.info || typeof data.info !== 'object') return;
      const info = data.info;
      if (typeof info.currentTime === 'number') ytTime = info.currentTime;
      if (typeof info.duration === 'number') ytDuration = info.duration;
      if (!ytWorking && (ytDuration > 0 || ytTime > 0)) {
        ytWorking = true;
        callbacksRef.current.onStreamStatusChange('playing');
        if (ytPendingSeek !== null) {
          ytCommand('seekTo', [Math.max(0, ytPendingSeek), true]);
          ytPendingSeek = null;
        }
      }
      callbacksRef.current.onProgress(ytTime, ytDuration);
    };
    window.addEventListener('message', onYtMessage);

    const makeYtIframe = (src: string) => {
      ytTimers.forEach((t) => clearTimeout(t));
      ytTimers.length = 0;
      ytHolder.innerHTML = '';
      const iframe = document.createElement('iframe');
      iframe.src = src;
      iframe.width = String(YT_PX_W);
      iframe.height = String(YT_PX_H);
      iframe.style.border = '0';
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.pointerEvents = 'none';
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.addEventListener('load', () => {
        [600, 1500, 3500, 6000].forEach((ms) => ytTimers.push(window.setTimeout(syncYt, ms)));
        // Si en 9 segundos no arrancó, probar la otra forma
        ytTimers.push(window.setTimeout(() => {
          if (!ytWorking) ytFallback();
        }, 9000));
      });
      ytHolder.appendChild(iframe);
      ytIframe = iframe;
    };

    const setYtVideo = (id: string | null) => {
      ytTime = 0;
      ytDuration = 0;
      ytId = id;
      ytMode = 'embed';
      ytWorking = false;
      ytTimers.forEach((t) => clearTimeout(t));
      ytTimers.length = 0;
      ytHolder.innerHTML = '';
      ytIframe = null;
      holeMesh.visible = !!id;
      cinema.screenMesh.visible = !id;
      cssEl.style.display = id ? 'block' : 'none';
      cssEl.style.pointerEvents = 'none';
      cssEl.style.zIndex = '0';
      ytHolder.style.pointerEvents = 'none';
      if (!id) return;

      const params = new URLSearchParams({
        autoplay: '1',
        controls: '0',
        rel: '0',
        playsinline: '1',
        enablejsapi: '1',
        iv_load_policy: '3',
        loop: '1',
        playlist: id,
        vq: 'hd1080',
        origin: window.location.origin,
      });
      makeYtIframe(`https://www.youtube.com/embed/${id}?${params.toString()}`);
    };
    const seekYt = (seconds: number) => {
      if (!ytWorking) ytPendingSeek = seconds; // todavía cargando: se hace al arrancar
      ytCommand('seekTo', [Math.max(0, seconds), true]);
      ytTime = seconds;
    };
    ytApiRef.current = { setVideo: setYtVideo, sync: syncYt, seek: seekYt };
    {
      const vs = stateRef.current.videoSource;
      setYtVideo(vs.kind === 'youtube' ? vs.url : null);
    }

    const videoTexture = new THREE.VideoTexture(videoEl);
    videoTexture.colorSpace = THREE.SRGBColorSpace;
    // nítida de cerca y sin "brillitos" de lejos o de lado
    const sharpVideo = !isSoftwareGl && stateRef.current.qualityPreset !== 'fast';
    videoTexture.minFilter = sharpVideo ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    videoTexture.magFilter = THREE.LinearFilter;
    videoTexture.generateMipmaps = sharpVideo;
    videoTexture.anisotropy = sharpVideo ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;

    // 3D: videos "lado a lado" o "arriba-abajo" se convierten a 3D con lentes rojo-azul
    const mode3dUniform = { value: 0 };
    cinema.screenMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.u3dMode = mode3dUniform;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          'void main() {',
          `uniform int u3dMode;
#ifdef USE_MAP
vec4 cmxSample(vec2 uv) {
  vec4 c = texture2D(map, uv);
  #ifdef DECODE_VIDEO_TEXTURE
    c = sRGBTransferEOTF(c);
  #endif
  return c;
}
#endif
void main() {`,
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
  vec4 sampledDiffuseColor;
  if (u3dMode == 1) {
    vec4 eyeL = cmxSample(vec2(vMapUv.x * 0.5, vMapUv.y));
    vec4 eyeR = cmxSample(vec2(0.5 + vMapUv.x * 0.5, vMapUv.y));
    sampledDiffuseColor = vec4(eyeL.r, eyeR.g, eyeR.b, 1.0);
  } else if (u3dMode == 2) {
    vec4 eyeL = cmxSample(vec2(vMapUv.x, 0.5 + vMapUv.y * 0.5));
    vec4 eyeR = cmxSample(vec2(vMapUv.x, vMapUv.y * 0.5));
    sampledDiffuseColor = vec4(eyeL.r, eyeR.g, eyeR.b, 1.0);
  } else if (u3dMode == 3) {
    sampledDiffuseColor = cmxSample(vec2(vMapUv.x * 0.5, vMapUv.y));
  } else {
    sampledDiffuseColor = cmxSample(vMapUv);
  }
  diffuseColor *= sampledDiffuseColor;
#endif`,
        );
    };
    cinema.screenMaterial.customProgramCacheKey = () => 'cmx-3d';

    // Sala VR: luces neón
    const vrDecor = L.theme === 'vr' ? createVrDecor(scene, L) : null;

    // canción del teléfono en la pantalla
    const nowPlaying = createNowPlayingScreen(scene, { w: SCREEN_W, h: SCREEN_H, y: SCREEN_Y, z: SCREEN_Z }, () => !!stateRef.current.active);
    // navegador en la pantalla
    const browserScreen = createBrowserScreen(scene, { w: SCREEN_W, h: SCREEN_H, y: SCREEN_Y, z: SCREEN_Z }, () => !!stateRef.current.active);

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 4;
    sampleCanvas.height = 4;
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

    const heldSnackHolder = new THREE.Group();
    scene.add(heldSnackHolder);
    let currentHeldProp: THREE.Group | null = null;

    const rebuildHeldProp = (snack: SnackType) => {
      if (currentHeldProp) {
        heldSnackHolder.remove(currentHeldProp);
        currentHeldProp.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry.dispose();
            if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
            else m.material.dispose();
          }
        });
      }
      currentHeldProp = buildPlayerSnackProp(snack);
      heldSnackHolder.add(currentHeldProp);
    };
    rebuildHeldProp(stateRef.current.selectedSnack);

    const particles: BurstParticle[] = [];
    const particleGeo = new THREE.SphereGeometry(0.055, 5, 5);
    const spawnBurst = (origin: THREE.Vector3, hexColor: number) => {
      for (let i = 0; i < 12; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: hexColor,
          transparent: true,
          opacity: 1,
        });
        const mesh = new THREE.Mesh(particleGeo, mat);
        mesh.position.copy(origin);
        mesh.position.y += 1.05;
        cinema.particleGroup.add(mesh);
        particles.push({
          mesh,
          velocity: new THREE.Vector3(
            (Math.random() - 0.5) * 3.2,
            1.8 + Math.random() * 2.3,
            (Math.random() - 0.5) * 3.2,
          ),
          life: 0,
          maxLife: 0.7 + Math.random() * 0.3,
        });
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const initialPose = getPresetPose(
      stateRef.current.cameraPreset,
      cinema.seats,
      stateRef.current.selectedSeatId,
      L,
    );
    camera.position.copy(initialPose.pos);
    let camYaw = initialPose.yaw;
    let camPitch = initialPose.pitch;
    const targetPos = initialPose.pos.clone();
    let targetYaw = initialPose.yaw;
    let targetPitch = initialPose.pitch;

    const keys: Record<string, boolean> = {};
    let jumpHeight = 0;
    let jumpVelocity = 0;
    const onJump = () => {
      if (stateRef.current.active && stateRef.current.cameraPreset === 'free-walk' && jumpHeight === 0) jumpVelocity = 5.2;
    };
    // Cámara: se gira manteniendo el CLIC DERECHO. El clic izquierdo es para butacas.
    let isDragging = false;
    let clickCandidate = false;
    let clickStartX = 0;
    let clickStartY = 0;
    let dragDistance = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let hoveredSeatId: string | null = null;
    let lastHoverCheck = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (!stateRef.current.active) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      keys[e.code] = true;
      if (e.code === 'KeyJ' && stateRef.current.entered && stateRef.current.cameraPreset === 'free-walk' && jumpHeight === 0) {
        e.preventDefault();
        jumpVelocity = 5.2;
      }
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          e.code,
        ) &&
        stateRef.current.entered &&
        stateRef.current.cameraPreset !== 'free-walk'
      ) {
        callbacksRef.current.onCameraPresetChange('free-walk');
      }
      if (e.code === 'Space' && stateRef.current.entered) {
        e.preventDefault();
        callbacksRef.current.onTogglePlayRequest();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const raycastSeatAt = (clientX: number, clientY: number): SeatEntity | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.layers.set(1);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(cinema.hitProxies, false);
      if (hits.length === 0) return null;
      const seatId = hits[0].object.userData.seatId as string | undefined;
      if (!seatId) return null;
      return cinema.seats.find((s) => s.id === seatId) ?? null;
    };

    const onPointerDown = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch';
      if (e.button === 2 || isTouch) {
        isDragging = true;
        dragDistance = 0;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        renderer.domElement.style.cursor = 'grabbing';
      }
      if (e.button === 0) {
        clickCandidate = true;
        clickStartX = e.clientX;
        clickStartY = e.clientY;
      }
    };

    const onContextMenu = (e: Event) => {
      e.preventDefault();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        dragDistance += Math.abs(dx) + Math.abs(dy);
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;

        targetYaw += dx * 0.0032;
        targetPitch = THREE.MathUtils.clamp(
          targetPitch + dy * 0.0026,
          -0.75,
          1.0,
        );
      }

      const now = performance.now();
      if (now - lastHoverCheck < 75) return;
      lastHoverCheck = now;

      if (!stateRef.current.entered) return;

      const hitSeat = raycastSeatAt(e.clientX, e.clientY);
      if (hitSeat) {
        hoveredSeatId = hitSeat.id;
        renderer.domElement.style.cursor = 'pointer';

        const { activeOrders: orders, activePhoneSeatId: phoneId, gameMode: mode } =
          stateRef.current;
        if (mode === 'play' && phoneId === hitSeat.id) {
          callbacksRef.current.onHoverInfoChange(
            `Butaca ${hitSeat.id} · Clic para pedir que apague el celular`,
          );
        } else {
          const order = orders.find((o) => o.seatId === hitSeat.id);
          if (mode === 'play' && order) {
            callbacksRef.current.onHoverInfoChange(
              `Butaca ${hitSeat.id} · Clic para entregar pedido`,
            );
          } else if (!hitSeat.occupied) {
            callbacksRef.current.onHoverInfoChange(
              `Butaca ${hitSeat.id} libre · Clic para sentarte aquí`,
            );
          } else {
            callbacksRef.current.onHoverInfoChange(
              `Butaca ${hitSeat.id} · Ocupada`,
            );
          }
        }
      } else if (hoveredSeatId !== null) {
        hoveredSeatId = null;
        renderer.domElement.style.cursor = isDragging ? 'grabbing' : 'default';
        callbacksRef.current.onHoverInfoChange(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && (e.button === 2 || e.pointerType === 'touch')) {
        isDragging = false;
        renderer.domElement.style.cursor = hoveredSeatId ? 'pointer' : 'default';
      }
      if (e.button !== 0 || !clickCandidate) return;
      clickCandidate = false;
      const moved =
        Math.abs(e.clientX - clickStartX) + Math.abs(e.clientY - clickStartY);

      if (moved < 8 && stateRef.current.entered) {
        const hitSeat = raycastSeatAt(e.clientX, e.clientY);
        if (hitSeat) {
          const {
            activeOrders: orders,
            activePhoneSeatId: phoneId,
            gameMode: mode,
            selectedSnack: snack,
          } = stateRef.current;

          if (mode === 'play' && phoneId === hitSeat.id) {
            spawnBurst(hitSeat.seatPosition, 0x38bdf8);
            callbacksRef.current.onResolvePhoneGlare(hitSeat.id);
            return;
          }

          const order = orders.find((o) => o.seatId === hitSeat.id);
          if (mode === 'play' && order) {
            spawnBurst(
              hitSeat.seatPosition,
              order.snack === snack ? 0xf5b700 : 0xef4444,
            );
            callbacksRef.current.onServeOrder(hitSeat.id);
            return;
          }

          if (!hitSeat.occupied) {
            cinemaAudio.playSeatClick();
            callbacksRef.current.onSelectSeat(hitSeat.id);
          }
        }
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      cssRenderer.setSize(w, h);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      callbacksRef.current.onContextLostChange(true);
    };
    const onContextRestored = () => {
      callbacksRef.current.onContextLostChange(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('cinemax-saltar', onJump);
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let usingVideoTexture = false;
    let lastBounceSample = 0;
    const bounceColorTarget = new THREE.Color(0x60a5fa);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      if (!stateRef.current.active) {
        // Sala fuera de vista: no se dibuja (ahorra la tarjeta de video)
        for (const k of Object.keys(keys)) keys[k] = false;
        clock.getDelta();
        if (isSoftwareGl) frameId = window.setTimeout(tick, 250);
        else frameId = requestAnimationFrame(tick);
        return;
      }
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const st = stateRef.current;
      if (jumpHeight > 0 || jumpVelocity > 0) {
        jumpVelocity -= 13.5 * delta;
        jumpHeight = Math.max(0, jumpHeight + jumpVelocity * delta);
        if (jumpHeight === 0) jumpVelocity = 0;
      }

      if (cameraSyncTriggerRef.current.dirty) {
        cameraSyncTriggerRef.current.dirty = false;
        if (cameraSyncTriggerRef.current.preset !== 'free-walk') {
          const pose = getPresetPose(
            cameraSyncTriggerRef.current.preset,
            cinema.seats,
            cameraSyncTriggerRef.current.seatId,
            L,
          );
          targetPos.copy(pose.pos);
          targetYaw = pose.yaw;
          targetPitch = pose.pitch;
        }
      }

      if (st.cameraPreset === 'free-walk' && st.entered) {
        const moveForward =
          (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) -
          (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
        const moveSide =
          (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) -
          (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);

        if (moveForward !== 0 || moveSide !== 0) {
          const speed = 5.4 * delta;
          _vec3Forward.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)).normalize();
          _vec3Right.set(Math.cos(camYaw), 0, -Math.sin(camYaw)).normalize();
          targetPos.addScaledVector(_vec3Forward, moveForward * speed);
          targetPos.addScaledVector(_vec3Right, moveSide * speed);

          targetPos.x = THREE.MathUtils.clamp(targetPos.x, -(L.hallHalfW - 1.2), L.hallHalfW - 1.2);
          targetPos.z = THREE.MathUtils.clamp(targetPos.z, SCREEN_Z + 5.6, L.backWallZ - 1.0);
          targetPos.y = aisleFloorHeightAt(targetPos.z, L) + 1.68;
        }
      }

      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetPos.x, 8, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetPos.y + jumpHeight, 8, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetPos.z, 8, delta);
      camYaw = THREE.MathUtils.damp(camYaw, targetYaw, 10, delta);
      camPitch = THREE.MathUtils.damp(camPitch, targetPitch, 10, delta);

      camera.rotation.y = camYaw;
      camera.rotation.x = camPitch;

      if (snackPropDirtyRef.current !== null) {
        rebuildHeldProp(snackPropDirtyRef.current);
        snackPropDirtyRef.current = null;
      }

      const showHeldSnack = st.entered && st.gameMode === 'play';
      heldSnackHolder.visible = showHeldSnack;
      if (showHeldSnack) {
        _vec3.set(0.34, -0.26, -0.58).applyEuler(camera.rotation);
        heldSnackHolder.position.copy(camera.position).add(_vec3);
        heldSnackHolder.position.y += Math.sin(elapsed * 2.4) * 0.008;
        heldSnackHolder.rotation.set(
          camera.rotation.x * 0.4,
          camera.rotation.y + 0.35,
          0,
        );
      }

      vrDecor?.update(elapsed, st.lightingMode === 'dark');
      // VideoTexture binding
      const hasVideoFrame =
        videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0;
      if (hasVideoFrame && !usingVideoTexture) {
        usingVideoTexture = true;
        cinema.screenMaterial.map = videoTexture;
        cinema.screenMaterial.needsUpdate = true;
      } else if (!hasVideoFrame && usingVideoTexture) {
        usingVideoTexture = false;
        cinema.screenMaterial.map = textures.standbyScreen;
        cinema.screenMaterial.needsUpdate = true;
      }
      {
        const m = st.mode3d;
        mode3dUniform.value = !usingVideoTexture ? 0 : m === 'sbs' ? 1 : m === 'ou' ? 2 : m === 'sbs-2d' ? 3 : 0;
      }

      // Only perform GPU->CPU video pixel sampling in 'high' quality mode (zero micro-stutter on PC!)
      if (
        st.qualityPreset === 'high' &&
        hasVideoFrame &&
        elapsed - lastBounceSample > 0.45
      ) {
        lastBounceSample = elapsed;
        if (sampleCtx) {
          try {
            sampleCtx.drawImage(videoEl, 0, 0, 4, 4);
            const px = sampleCtx.getImageData(0, 0, 4, 4).data;
            let r = 0;
            let g = 0;
            let b = 0;
            for (let i = 0; i < px.length; i += 4) {
              r += px[i];
              g += px[i + 1];
              b += px[i + 2];
            }
            const count = px.length / 4;
            bounceColorTarget.setRGB(
              Math.max(0.2, r / (count * 255)),
              Math.max(0.2, g / (count * 255)),
              Math.max(0.26, b / (count * 255)),
            );
          } catch {
            // Keep smooth default bounce tint
          }
        }
      }
      cinema.screenBounceLight.color.lerp(bounceColorTarget, 0.08);
      // A oscuras: la pantalla ilumina mucho menos la sala (como un cine real)
      cinema.screenBounceLight.intensity +=
        ((st.lightingMode === 'dark' ? 3 : 14) - cinema.screenBounceLight.intensity) *
        (1 - Math.exp(-3 * delta));
      // A oscuras: toda la sala se ve más oscura, pero la pantalla sigue igual de brillante
      {
        const dark = st.lightingMode === 'dark';
        renderer.toneMappingExposure +=
          ((dark ? 0.4 : 1) - renderer.toneMappingExposure) * (1 - Math.exp(-3 * delta));
        // la pantalla siempre con sus colores reales (más nítida y viva)
        if (cinema.screenMaterial.toneMapped) {
          cinema.screenMaterial.toneMapped = false;
          cinema.screenMaterial.needsUpdate = true;
        }
      }
      cinema.projectorBeamMat.color.lerp(bounceColorTarget, 0.08);
      cinema.projectorBeam.visible = st.qualityPreset !== 'fast';
      cinema.projectorBeamMat.opacity =
        st.lightingMode === 'dark' ? 0.08 : st.lightingMode === 'movie' ? 0.062 : 0.032;

      // Lámparas de pared y luces del piso: a oscuras casi se apagan
      const lampFactor =
        st.lightingMode === 'dark' ? 0.06 : st.lightingMode === 'movie' ? 1 : st.lightingMode === 'dim' ? 1.8 : 3;
      const lf = 1 - Math.exp(-4 * delta);
      lampCur += (lampFactor - lampCur) * lf;
      cinema.sconceEmissiveMat.color.copy(sconceBase).multiplyScalar(lampCur);
      cinema.aisleLedMat.color.copy(aisleBase).multiplyScalar(Math.max(0.12, lampCur));

      // Fast 2-light house illumination
      const targetDirInt =
        st.lightingMode === 'dark'
          ? 0
          : st.lightingMode === 'movie'
          ? 0.05
          : st.lightingMode === 'dim'
            ? 0.3
            : 1.2;
      const targetHemiInt =
        st.lightingMode === 'dark'
          ? 0
          : st.lightingMode === 'movie'
          ? 0.06
          : st.lightingMode === 'dim'
            ? 0.25
            : 0.8;

      cinema.houseDirLight.intensity = THREE.MathUtils.damp(
        cinema.houseDirLight.intensity,
        targetDirInt,
        5,
        delta,
      );
      cinema.hemiLight.intensity = THREE.MathUtils.damp(
        cinema.hemiLight.intensity,
        targetHemiInt,
        5,
        delta,
      );

      // Update instanced seat colors & pooled sprites
      cinema.updateSeatOverlays(
        st.activeOrders,
        st.activePhoneSeatId,
        st.selectedSeatId,
        hoveredSeatId,
        st.cameraPreset === 'free-walk',
        st.gameMode === 'play',
        elapsed,
        textures,
      );

      // Update burst particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += delta;
        if (p.life >= p.maxLife) {
          cinema.particleGroup.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          particles.splice(i, 1);
          continue;
        }
        p.velocity.y -= 5.8 * delta;
        p.mesh.position.addScaledVector(p.velocity, delta);
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 1 - p.life / p.maxLife;
      }

      // Modo online: avisar dónde estoy y dibujar a los demás
      if (online.active) {
        online.sendPose(
          salaKeyRef.current,
          camera.position.x,
          camera.position.y,
          camera.position.z,
          camera.rotation.y,
          stateRef.current.cameraPreset === 'vip-center',
        );
      }
      avatarLayer.update(salaKeyRef.current, delta);

      renderer.render(scene, camera);
      if (holeMesh.visible) cssRenderer.render(cssScene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      avatarLayer.dispose();
      rendererRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);

      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('cinemax-saltar', onJump);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored,
      );

      for (const p of particles) {
        (p.mesh.material as THREE.Material).dispose();
      }
      particleGeo.dispose();
      if (currentHeldProp) {
        currentHeldProp.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry.dispose();
            if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
            else m.material.dispose();
          }
        });
      }

      ytApiRef.current = null;
      window.removeEventListener('message', onYtMessage);
      ytTimers.forEach((t) => clearTimeout(t));
      ytHolder.innerHTML = '';
      holeGeo.dispose();
      holeMat.dispose();
      if (cssEl.parentNode === container) container.removeChild(cssEl);

      videoTexture.dispose();
      nowPlaying.dispose();
      vrDecor?.dispose();
      browserScreen.dispose();
      envRT.dispose();
      Object.values(textures.snackBadges).forEach((t) => t.dispose());
      textures.carpet.dispose();
      textures.acousticWall.dispose();
      textures.curtain.dispose();
      textures.standbyScreen.dispose();
      textures.exitSign.dispose();
      textures.projectorWindow.dispose();
      textures.phoneBadge.dispose();

      for (const item of cinema.disposables) {
        item.dispose();
      }

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full">
      <div
        ref={mountRef}
        className="w-full h-full"
      />
      <video
        ref={videoRef}
        crossOrigin="anonymous"
        playsInline
        className="hidden"
      />
    </div>
  );
}
