export const DEFAULT_STREAM_URL =
  'https://streamer1.nexgen.bz/TELEMUNDO/tracks-v1a1/mono.ts.m3u8';

export type SnackType = 'popcorn' | 'soda' | 'nachos' | 'hotdog';

export type CameraPreset =
  | 'screen-focus'
  | 'vip-center'
  | 'front-row'
  | 'balcony'
  | 'projector'
  | 'free-walk';

export type LightingMode = 'dark' | 'movie' | 'dim' | 'intermission';

export type GameMode = 'play' | 'cinema';

export type QualityPreset = 'fast' | 'balanced' | 'high';

export type StreamStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'error';

export interface SnackItem {
  id: SnackType;
  label: string;
  shortLabel: string;
  cost: number;
  reward: number;
  accentColor: string;
}

export const SNACK_MENU: SnackItem[] = [
  {
    id: 'popcorn',
    label: 'Palomitas Mantequilla',
    shortLabel: 'Palomitas',
    cost: 0,
    reward: 120,
    accentColor: '#F5B700',
  },
  {
    id: 'soda',
    label: 'Refresco Grande',
    shortLabel: 'Refresco',
    cost: 0,
    reward: 100,
    accentColor: '#3B82F6',
  },
  {
    id: 'nachos',
    label: 'Nachos con Queso',
    shortLabel: 'Nachos',
    cost: 0,
    reward: 150,
    accentColor: '#F97316',
  },
  {
    id: 'hotdog',
    label: 'Hot Dog Jumbo',
    shortLabel: 'Hot Dog',
    cost: 0,
    reward: 140,
    accentColor: '#EF4444',
  },
];

export interface GuestOrder {
  seatId: string;
  snack: SnackType;
  timeLeft: number;
  maxTime: number;
}

export interface SeatInfo {
  id: string;
  rowLabel: string;
  rowIndex: number;
  colIndex: number;
  occupied: boolean;
  hasPhoneGlare: boolean;
}

export interface GameStats {
  score: number;
  combo: number;
  servedCount: number;
  glareFixedCount: number;
  activeOrders: GuestOrder[];
  activePhoneSeatId: string | null;
  lastFeedback: string | null;
}

export type VideoSourceKind = 'tv' | 'youtube' | 'file' | 'sala' | 'archive' | 'captura';

export interface VideoSource {
  kind: VideoSourceKind;
  /** m3u8/mp4 link, YouTube video id, or blob: URL of a local file */
  url: string;
  label: string;
}

export const DEFAULT_VIDEO_SOURCE: VideoSource = {
  kind: 'tv',
  url: DEFAULT_STREAM_URL,
  label: 'Telemundo (en vivo)',
};

/** Extracts the 11-char video id from any common YouTube link. */
export function parseYouTubeId(input: string): string | null {
  const text = input.trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  const patterns = [
    /[?&]v=([\w-]{11})/,
    /youtu\.be\/([\w-]{11})/,
    /youtube\.com\/(?:embed|shorts|live|v)\/([\w-]{11})/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1];
  }
  return null;
}

/** Una sala del complejo (de la carpeta "sala N" en la PC) */
export interface SalaVideo {
  nombre: string;
  url: string;
  tipo: 'intro' | 'trailer' | 'pelicula';
}

export interface SalaInfo {
  numero: number;
  titulo: string | null;
  poster: string | null;
  videos: SalaVideo[];
}

/** Dónde está el jugador: en el lobby o dentro de una sala (1 = Macro XE) */
export type CinemaLocation = 'lobby' | number;

/** Número interno de la Sala de Realidad Virtual (se controla como la Sala 1) */
export const VR_SALA = 100;
/** Nombre corto de una sala: "1", "2"... o "VR" */
export const salaName = (n: number) => (n === VR_SALA ? 'VR' : String(n));
/** Modo 3D de la pantalla: normal, 3D lado a lado / arriba-abajo con lentes rojo-azul, o solo un ojo */
export type Mode3D = '2d' | 'sbs' | 'ou' | 'sbs-2d';
