import { useEffect, useRef, useState } from 'react';
import { musicPlayer, type MusicState } from '../audio/musicPlayer';
import { IS_MOBILE } from '../mobile';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Film,
  Gamepad2,
  Lightbulb,
  Link2,
  Moon,
  Music2,
  Package,
  Pause,
  Play,
  Popcorn,
  Speaker,
  Sun,
  Ticket,
  Tv,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  CameraPreset,
  GameMode,
  GameStats,
  LightingMode,
  Mode3D,
  QualityPreset,
  SNACK_MENU,
  SnackType,
  StreamStatus,
  VideoSourceKind,
} from '../types/cinema';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { VideoControls } from './VideoControls';

interface CinemaHUDProps {
  /** Solo en la Sala VR: modo 3D de la pantalla */
  mode3d?: Mode3D;
  onMode3dChange?: (m: Mode3D) => void;
  entered: boolean;
  onEnterTheater: () => void;
  streamUrl: string;
  onChangeStreamUrl: (url: string) => void;
  onOpenVideoSource: () => void;
  streamStatus: StreamStatus;
  streamErrorMsg: string | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  volume: number;
  onVolumeChange: (val: number) => void;
  cinemaSound: boolean;
  onCinemaSoundChange: (on: boolean) => void;
  cameraPreset: CameraPreset;
  onCameraPresetChange: (preset: CameraPreset) => void;
  selectedSeatId: string;
  lightingMode: LightingMode;
  onLightingModeChange: (mode: LightingMode) => void;
  qualityPreset: QualityPreset;
  onQualityPresetChange: (q: QualityPreset) => void;
  gameMode: GameMode;
  onGameModeChange: (mode: GameMode) => void;
  selectedSnack: SnackType;
  onSelectSnack: (snack: SnackType) => void;
  stats: GameStats;
  hoverInfo: string | null;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  contextLost: boolean;
  videoKind: VideoSourceKind;
  videoTime: number;
  videoDuration: number;
  onSeek: (seconds: number) => void;
  roomName: string;
  allowChangeVideo: boolean;
  onSkipVideo?: () => void;
  onPlayGame?: () => void;
}

type DockTab = 'snacks' | 'video' | 'camera' | 'room';

const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'screen-focus', label: 'Enfocar Pantalla' },
  { id: 'vip-center', label: 'Mi Butaca' },
  { id: 'front-row', label: 'Primera Fila' },
  { id: 'balcony', label: 'Palco Alto' },
  { id: 'projector', label: 'Cabina' },
  { id: 'free-walk', label: 'Caminar (WASD · J salta)' },
];

const LIGHTING_OPTIONS: Array<{ id: LightingMode; label: string }> = [
  { id: 'dark', label: 'A oscuras' },
  { id: 'movie', label: 'Función' },
  { id: 'dim', label: 'Tenue' },
  { id: 'intermission', label: 'Encendida' },
];

const QUALITY_OPTIONS: Array<{ id: QualityPreset; label: string }> = [
  { id: 'fast', label: 'Rápida' },
  { id: 'balanced', label: 'Media' },
  { id: 'high', label: 'Alta' },
];

export function CinemaHUD({
  entered,
  onEnterTheater,
  streamUrl,
  onChangeStreamUrl,
  onOpenVideoSource,
  streamStatus,
  streamErrorMsg,
  isPlaying,
  onTogglePlay,
  isMuted,
  onToggleMute,
  volume,
  onVolumeChange,
  cameraPreset,
  onCameraPresetChange,
  selectedSeatId,
  lightingMode,
  onLightingModeChange,
  cinemaSound,
  onCinemaSoundChange,
  qualityPreset,
  onQualityPresetChange,
  gameMode,
  onGameModeChange,
  selectedSnack,
  onSelectSnack,
  stats,
  hoverInfo,
  dockCollapsed,
  onToggleDock,
  contextLost,
  videoKind,
  videoTime,
  videoDuration,
  onSeek,
  roomName,
  allowChangeVideo,
  onSkipVideo,
  onPlayGame,
  mode3d,
  onMode3dChange,
}: CinemaHUDProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('video');
  const [showUrlModal, setShowUrlModal] = useState(false);
  const [draftUrl, setDraftUrl] = useState(streamUrl);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // música del teléfono: cuando suena, estos controles manejan la canción
  const [music, setMusic] = useState<MusicState>(musicPlayer.state);
  useEffect(() => musicPlayer.subscribe(setMusic), []);
  const musicOn = !!music.current;
  const musicVolBeforeMute = useRef(1);
  const playBtn = musicOn ? () => musicPlayer.toggle() : onTogglePlay;
  const playingNow = musicOn ? music.playing || music.loading : isPlaying;
  const muteBtn = musicOn
    ? () => {
        if (music.volume > 0) {
          musicVolBeforeMute.current = music.volume;
          musicPlayer.setVolume(0);
        } else musicPlayer.setVolume(musicVolBeforeMute.current || 1);
      }
    : onToggleMute;
  const mutedNow = musicOn ? music.volume === 0 : isMuted;
  const volNow = musicOn ? music.volume : isMuted ? 0 : volume;
  const setVol = musicOn ? (v: number) => musicPlayer.setVolume(v) : onVolumeChange;

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const streamLabel =
    streamStatus === 'playing'
      ? 'En vivo'
      : streamStatus === 'loading'
        ? 'Sintonizando'
        : streamStatus === 'paused'
          ? 'Pausado'
          : streamStatus === 'error'
            ? 'Reconectando'
            : 'Listo';

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowInstallModal(true);
  };

  const handleCopyUrl = (urlToCopy = window.location.href) => {
    navigator.clipboard
      ?.writeText(urlToCopy)
      .then(() => {
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 2200);
      })
      .catch(() => {});
  };

  return (
    <div className={`pointer-events-none fixed inset-0 z-10 flex flex-col justify-between ${IS_MOBILE ? 'p-2' : 'p-4 sm:p-5'}`}>
      {contextLost && (
        <div className="pointer-events-auto mx-auto rounded-lg border border-amber-400/40 bg-[#0A1329]/95 px-4 py-2 text-sm text-amber-200">
          Restaurando vista 3D de la sala...
        </div>
      )}

      {/* Offline Indicator */}
      {!isOnline && (
        <div className="pointer-events-auto fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-[#070E20]/95 px-3 py-1.5 text-xs font-medium text-amber-200 shadow-lg">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Sin conexión · Modo local activo</span>
        </div>
      )}

      {/* Top Minimal Bar */}
      <header className="flex items-start justify-between gap-4">
        <div className={`pointer-events-auto rounded-xl border border-white/10 bg-[#070E20]/90 shadow-lg ${IS_MOBILE ? (entered ? 'hidden' : 'px-3 py-1.5') : 'px-4 py-2.5'}`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={`font-display font-bold tracking-tight text-[#F8F7F4] whitespace-nowrap shrink-0 ${IS_MOBILE ? 'text-sm' : 'text-lg'}`}>
              CinéMax VIP
            </span>
            <span className="text-xs text-slate-400 whitespace-nowrap" aria-hidden="true">
              ·
            </span>
            <span className="text-xs font-medium text-[#F5B700] whitespace-nowrap">
              {roomName}
            </span>
            <span className="text-xs text-slate-400 whitespace-nowrap" aria-hidden="true">
              ·
            </span>
            {!IS_MOBILE && (
              <span className="text-xs text-slate-300 whitespace-nowrap">
                {streamLabel}
              </span>
            )}
            {entered && !IS_MOBILE && (
              <>
                <span className="text-xs text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs text-slate-300 whitespace-nowrap">
                  Butaca{' '}
                  <strong className="font-mono-tabular text-[#F8F7F4]">
                    {cameraPreset === 'free-walk' ? 'Pasillo' : selectedSeatId}
                  </strong>
                </span>
              </>
            )}
            {entered && gameMode === 'play' && (
              <>
                <span className="text-xs text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs text-slate-300 whitespace-nowrap">
                  Puntos{' '}
                  <strong className="font-mono-tabular text-[#F5B700]">
                    {stats.score}
                  </strong>
                </span>
                <span className="text-xs text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs text-slate-300 whitespace-nowrap">
                  Racha{' '}
                  <strong className="font-mono-tabular text-sky-300">
                    ×{stats.combo}
                  </strong>
                </span>
              </>
            )}
          </div>
          {streamStatus === 'error' && streamErrorMsg && (
            <p className="mt-1 text-xs text-amber-300">{streamErrorMsg}</p>
          )}
        </div>

        {/* Top-Right Compact Actions + Direct ZIP & Install PC */}
        <div className={`pointer-events-auto flex items-center gap-2 shrink-0 ${IS_MOBILE ? 'ml-auto mr-24' : ''}`}>


          {entered && isMuted && (
            <button
              type="button"
              onClick={onToggleMute}
              className="flex items-center gap-2 rounded-lg bg-[#F5B700] px-3.5 py-2 text-xs font-semibold text-[#060B19] transition-transform duration-150 hover:bg-[#ffca2c] active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Volume2 className="h-4 w-4" />
              <span>Activar Audio</span>
            </button>
          )}

        </div>
      </header>

      {/* Bienvenida en el celular: horizontal y compacta */}
      {!entered && IS_MOBILE && (
        <div className="cmx-sheet pointer-events-auto mx-auto my-auto flex w-full max-w-[min(720px,96vw)] items-stretch gap-4 rounded-2xl border border-white/15 bg-[#070E20]/95 p-4 shadow-2xl">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#F5B700]">
              <Ticket className="h-3.5 w-3.5" />
              <span>Boleto de acceso</span>
            </div>
            <h1 className="font-display mt-1 text-2xl font-bold leading-tight tracking-tight text-[#F8F7F4]">Bienvenido a CinéMax VIP</h1>
            <p className="mt-1 text-xs leading-snug text-slate-300">
              Entra al complejo y elige tu sala. Para ver lo de tu PC (salas, música, TV), conéctate en <b>Online</b>.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] leading-snug text-slate-300">
              <div><b className="text-white">Mirar:</b> arrastra el dedo</div>
              <div><b className="text-white">Caminar:</b> palanca de la izquierda</div>
              <div><b className="text-white">Entrar a una sala:</b> toca la puerta</div>
              <div><b className="text-white">Cambiar video:</b> botón "Cambiar video"</div>
              <div><b className="text-white">Butaca:</b> toca un asiento libre</div>
              <div><b className="text-white">Regresar:</b> botón atrás del celular</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onEnterTheater}
            className="flex w-36 shrink-0 flex-col items-center justify-center gap-2 rounded-xl bg-[#F5B700] px-3 text-sm font-bold text-[#060B19] active:scale-[0.97]"
          >
            <Play className="h-7 w-7 fill-current" />
            <span>Entrar al Cine</span>
          </button>
        </div>
      )}

      {/* Taquilla Entry Ticket Screen */}
      {!entered && !IS_MOBILE && (
        <div className="pointer-events-auto mx-auto my-auto w-full max-w-md rounded-2xl border border-white/15 bg-[#070E20]/95 p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-[#F5B700]">
            <Ticket className="h-4 w-4" />
            <span>Boleto de Acceso · CinéMax VIP</span>
          </div>

          <h1
            className="font-display mt-3 text-3xl font-bold tracking-tight text-[#F8F7F4]"
            style={{ textWrap: 'balance' }}
          >
            Bienvenido a CinéMax VIP
          </h1>

          <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
            Entra al complejo, pasa por la dulcería y elige tu sala: la Sala 1
            Macro XE con pantalla gigante o las salas con tus propias películas.
          </p>

          <div className="mt-5 border-t border-white/10 pt-4 text-xs text-slate-300 space-y-1.5">
            <div>
              <strong className="text-[#F8F7F4]">Mirar alrededor:</strong>{' '}
              Mantén el clic derecho y mueve el mouse
            </div>
            <div>
              <strong className="text-[#F8F7F4]">Cambiar video:</strong>{' '}
              Tecla V (YouTube, canal de TV o video de tu PC)
            </div>
            <div>
              <strong className="text-[#F8F7F4]">Caminar por la sala:</strong>{' '}
              Teclas WASD o flechas
            </div>
            <div>
              <strong className="text-[#F8F7F4]">Cambiar de butaca:</strong>{' '}
              Clic izquierdo en un asiento libre
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onEnterTheater}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F5B700] px-5 py-3.5 text-sm font-bold text-[#060B19] transition-transform duration-150 hover:bg-[#ffca2c] active:scale-[0.98] cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Entrar al Cine</span>
            </button>

          </div>
        </div>
      )}

      {/* Bottom Area */}
      {entered && (
        <div className="flex flex-col items-center gap-2">
          {(hoverInfo || stats.lastFeedback) && (
            <div className="rounded-lg border border-white/10 bg-[#070E20]/92 px-3.5 py-1.5 text-xs text-slate-200">
              {hoverInfo ?? stats.lastFeedback}
            </div>
          )}

          {gameMode === 'play' &&
            (stats.activeOrders.length > 0 || stats.activePhoneSeatId) &&
            !dockCollapsed && (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-lg border border-white/10 bg-[#070E20]/90 px-3.5 py-1.5 text-xs text-slate-200">
                {stats.activePhoneSeatId && (
                  <span className="text-sky-300 font-medium">
                    Celular encendido en butaca{' '}
                    <strong className="font-mono-tabular">
                      {stats.activePhoneSeatId}
                    </strong>{' '}
                    (clic para apagar)
                  </span>
                )}
                {stats.activeOrders.map((order) => {
                  const item = SNACK_MENU.find((m) => m.id === order.snack);
                  return (
                    <span key={order.seatId} className="whitespace-nowrap">
                      Butaca{' '}
                      <strong className="font-mono-tabular text-[#F5B700]">
                        {order.seatId}
                      </strong>{' '}
                      pide {item?.shortLabel} (
                      <span className="font-mono-tabular">
                        {Math.ceil(order.timeLeft)}s
                      </span>
                      )
                    </span>
                  );
                })}
              </div>
            )}

          {/* Collapsible Bottom Control Dock */}
          <div className="pointer-events-auto relative flex flex-col items-center">
            <button
              type="button"
              onClick={onToggleDock}
              aria-label={dockCollapsed ? 'Mostrar controles' : 'Ocultar controles'}
              className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/10 bg-[#070E20]/92 px-3.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:text-white cursor-pointer"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>{IS_MOBILE ? 'Controles' : 'Mostrar controles (H)'}</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>{IS_MOBILE ? 'Ocultar' : 'Ocultar controles (H)'}</span>
                </>
              )}
            </button>

            <div
              className={`${IS_MOBILE ? 'cmx-sheet w-[98vw] max-h-[62dvh]' : 'w-[min(980px,95vw)]'} rounded-2xl border border-white/12 bg-[#070E20]/94 p-2.5 shadow-2xl transition-transform duration-200 ease-out ${
                dockCollapsed
                  ? 'translate-y-[120%] pointer-events-none opacity-0 h-0 p-0 overflow-hidden border-0'
                  : 'translate-y-0 opacity-100'
              }`}
            >
              {musicOn && (
                <div className="mb-2 flex items-center gap-2.5 rounded-xl border border-rose-400/25 bg-gradient-to-r from-rose-600/20 to-transparent px-2.5 py-1.5">
                  {music.current?.thumbnail ? (
                    <img src={music.current.thumbnail} alt="" className="h-8 w-8 rounded-md object-cover" />
                  ) : (
                    <Music2 className="h-5 w-5 text-rose-300" />
                  )}
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-xs font-semibold text-white">
                      <span className="mr-1.5 text-[10px] font-bold tracking-wide text-rose-300">{music.playing || music.loading ? 'SONANDO' : 'EN PAUSA'}</span>
                      {music.current?.title}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">{music.current?.channel} · el volumen y la pausa de aquí controlan la música</div>
                  </div>
                  <button type="button" onClick={() => musicPlayer.next()} className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer">Siguiente</button>
                  <button type="button" onClick={() => musicPlayer.stop()} className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer">Quitar música</button>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={playBtn}
                    aria-label={playingNow ? 'Pausar' : 'Reproducir'}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B3B8C] text-white transition-colors hover:bg-[#144eb3] cursor-pointer"
                  >
                    {playingNow ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4 fill-current" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={muteBtn}
                    aria-label={mutedNow ? 'Activar sonido' : 'Silenciar'}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 transition-colors hover:bg-white/10 cursor-pointer"
                  >
                    {mutedNow ? (
                      <VolumeX className="h-4 w-4 text-amber-300" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.02}
                    value={volNow}
                    onChange={(e) => setVol(parseFloat(e.target.value))}
                    aria-label={musicOn ? 'Volumen de la música (hasta 200 %)' : 'Volumen de sala (hasta 200 %)'}
                    title={musicOn ? 'Volumen de la música: puedes subirlo hasta 200 %' : 'Volumen: puedes subirlo hasta 200 %'}
                    className="cinema-slider w-28 hidden sm:block"
                  />
                  <span
                    className={`hidden w-10 text-[11px] tabular-nums sm:block ${
                      volNow > 1 ? 'font-bold text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {`${Math.round(volNow * 100)}%`}
                  </span>

                  {/* Sala VR: modo 3D */}
                  {mode3d && onMode3dChange && (
                    <label
                      className={`flex h-9 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold ${
                        mode3d !== '2d' ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-200' : 'border-white/10 bg-white/5 text-slate-200'
                      }`}
                      title="Para videos 3D: 'lado a lado' (SBS) o 'arriba-abajo' (OU). Usa lentes rojo-azul. No funciona con YouTube."
                    >
                      <span>3D</span>
                      <select
                        value={mode3d}
                        onChange={(e) => onMode3dChange(e.target.value as Mode3D)}
                        className="cursor-pointer rounded bg-transparent text-xs outline-none [&>option]:bg-[#070E20]"
                      >
                        <option value="2d">Apagado (2D)</option>
                        <option value="sbs">3D lado a lado · lentes rojo-azul</option>
                        <option value="ou">3D arriba-abajo · lentes rojo-azul</option>
                        <option value="sbs-2d">Video 3D sin lentes (un solo ojo)</option>
                      </select>
                    </label>
                  )}

                  {/* Oscurecer la sala con un clic */}
                  <button
                    type="button"
                    onClick={() => onLightingModeChange(lightingMode === 'dark' ? 'movie' : 'dark')}
                    title={lightingMode === 'dark' ? 'Prender un poco las luces' : 'Oscurecer la sala'}
                    className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      lightingMode === 'dark'
                        ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                        : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {lightingMode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    <span className="hidden md:inline">{lightingMode === 'dark' ? 'Prender luces' : 'Oscurecer'}</span>
                  </button>

                  {/* Sonido de cine */}
                  <button
                    type="button"
                    onClick={() => onCinemaSoundChange(!cinemaSound)}
                    title="Sonido de cine: bajos fuertes y eco de sala grande"
                    className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      cinemaSound
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Speaker className="h-4 w-4" />
                    <span className="hidden md:inline">{cinemaSound ? 'Sonido cine' : 'Sonido normal'}</span>
                  </button>
                </div>

                {/* Center Tabs */}
                <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('video')}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'video'
                        ? 'bg-[#F5B700] text-[#060B19]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span>Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('camera')}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'camera'
                        ? 'bg-[#F5B700] text-[#060B19]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Tv className="h-3.5 w-3.5" />
                    <span>Vistas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('room')}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'room'
                        ? 'bg-[#F5B700] text-[#060B19]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>Sala y Rendimiento</span>
                  </button>
                </div>

                {/* Active Tab Controls */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeTab === 'snacks' &&
                    SNACK_MENU.map((item) => {
                      const active = selectedSnack === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectSnack(item.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'border-[#F5B700] bg-[#F5B700]/18 text-[#F5B700]'
                              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {item.shortLabel}
                        </button>
                      );
                    })}

                  {activeTab === 'video' && (
                    <VideoControls
                      kind={videoKind}
                      label={streamUrl}
                      current={videoTime}
                      duration={videoDuration}
                      onSeek={onSeek}
                      onOpenVideoSource={allowChangeVideo ? onOpenVideoSource : undefined}
                      onSkip={onSkipVideo}
                      onPlayGame={onPlayGame}
                    />
                  )}

                  {activeTab === 'camera' &&
                    CAMERA_PRESETS.map((preset) => {
                      const active = cameraPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onCameraPresetChange(preset.id)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}

                  {activeTab === 'room' && (
                    <>
                      {LIGHTING_OPTIONS.map((opt) => {
                        const active = lightingMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onLightingModeChange(opt.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              active
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            Luz: {opt.label}
                          </button>
                        );
                      })}
                      {QUALITY_OPTIONS.map((q) => {
                        const active = qualityPreset === q.id;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => onQualityPresetChange(q.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              active
                                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {q.label}
                          </button>
                        );
                      })}
                      {allowChangeVideo && <button
                        type="button"
                        onClick={onOpenVideoSource}
                        className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>Video (V)</span>
                      </button>}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom M3U8 Stream Modal */}
      {showUrlModal && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="cmx-sheet w-full max-w-md rounded-2xl border border-white/15 bg-[#070E20] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">
                Cambiar Señal en Pantalla
              </h2>
              <button
                type="button"
                onClick={() => setShowUrlModal(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Ingresa un enlace HLS (.m3u8) compatible para proyectarlo en la
              pantalla gigante.
            </p>
            <input
              type="url"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="https://..."
              className="mt-3 w-full rounded-lg border border-white/15 bg-[#040814] px-3 py-2 text-xs text-white outline-none focus:border-[#F5B700]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUrlModal(false)}
                className="rounded-lg border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const trimmed = draftUrl.trim();
                  if (trimmed) onChangeStreamUrl(trimmed);
                  setShowUrlModal(false);
                }}
                className="rounded-lg bg-[#F5B700] px-4 py-2 text-xs font-bold text-[#060B19] hover:bg-[#ffca2c] cursor-pointer"
              >
                Proyectar Señal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PC Installer Modal (Fallback when browser defers native prompt / iframe) */}
      {showInstallModal && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
          <div className="cmx-sheet w-full max-w-md rounded-2xl border border-white/15 bg-[#070E20] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">
                Instalar CinéMax VIP en tu PC
              </h2>
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                1. Toca el botón <strong>Compartir</strong> en Safari.
                <br />
                2. Selecciona <strong>Añadir a pantalla de inicio</strong> para
                instalar la app.
              </p>
            ) : (
              <div className="mt-3 space-y-3 text-xs leading-relaxed text-slate-300">
                <p>
                  Descarga el paquete completo{' '}
                  <strong className="text-[#F8F7F4]">
                    CineMax-VIP-PC.zip
                  </strong>{' '}
                  (incluye lanzador directo para Windows/Mac sin instalar nada,
                  constructor de instalador{' '}
                  <strong className="text-[#F8F7F4]">.EXE</strong> con Electron
                  y todo el código fuente).
                </p>

                <a
                  href="/CineMax-VIP-PC.zip"
                  download="CineMax-VIP-PC.zip"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F5B700] px-4 py-3 text-xs font-bold text-[#060B19] hover:bg-[#ffca2c] cursor-pointer"
                >
                  <Package className="h-4 w-4" />
                  <span>Descargar CineMax-VIP-PC.zip</span>
                </a>

                <div className="rounded-xl border border-white/10 bg-[#040814] p-3.5 space-y-1.5">
                  <div>
                    <strong className="text-[#F5B700]">Si la vista previa bloquea descargas:</strong>{' '}
                    copia el enlace directo del ZIP y ábrelo en una pestaña nueva
                    de Chrome o Edge.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyUrl(`${window.location.origin}/CineMax-VIP-PC.zip`)
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" />
                      <span>Enlace del ZIP copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-[#F5B700]" />
                      <span>Copiar enlace directo del .ZIP</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="rounded-lg bg-[#F5B700] px-4 py-2 text-xs font-bold text-[#060B19] hover:bg-[#ffca2c] cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
