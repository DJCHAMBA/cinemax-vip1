import { useEffect, useState } from 'react';
import { FolderOpen, Gamepad2, RotateCcw, RotateCw, SkipForward } from 'lucide-react';
import { VideoSourceKind } from '../types/cinema';

interface VideoControlsProps {
  kind: VideoSourceKind;
  label: string;
  current: number;
  duration: number;
  onSeek: (seconds: number) => void;
  onOpenVideoSource?: () => void;
  onSkip?: () => void;
  onPlayGame?: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec % 60);
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor(sec / 3600);
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Barra para adelantar/regresar videos de YouTube o de la PC. */
export function VideoControls({
  kind,
  label,
  current,
  duration,
  onSeek,
  onOpenVideoSource,
  onSkip,
  onPlayGame,
}: VideoControlsProps) {
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState(current);

  useEffect(() => {
    if (!dragging) setDraft(current);
  }, [current, dragging]);

  const canSeek = kind !== 'tv' && kind !== 'captura' && duration > 0;
  const commit = () => {
    if (!dragging) return;
    setDragging(false);
    onSeek(draft);
  };
  const jump = (delta: number) =>
    onSeek(Math.max(0, Math.min(duration - 0.5, current + delta)));

  const btn =
    'flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-default';

  return (
    <div className="flex flex-1 items-center gap-2 min-w-[320px]">
      {canSeek ? (
        <>
          <button type="button" onClick={() => jump(-10)} className={btn} title="Regresar 10 segundos">
            <RotateCcw className="h-3.5 w-3.5" />
            <span>10s</span>
          </button>
          <span className="w-12 text-right text-[11px] tabular-nums text-slate-300">
            {formatTime(dragging ? draft : current)}
          </span>
          <input
            type="range"
            min={0}
            max={duration}
            step={0.1}
            value={Math.min(dragging ? draft : current, duration)}
            onChange={(e) => {
              setDragging(true);
              setDraft(parseFloat(e.target.value));
            }}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
            aria-label="Adelantar o regresar el video"
            className="cinema-slider flex-1 min-w-[120px]"
          />
          <span className="w-12 text-[11px] tabular-nums text-slate-400">
            {formatTime(duration)}
          </span>
          <button type="button" onClick={() => jump(10)} className={btn} title="Adelantar 10 segundos">
            <span>10s</span>
            <RotateCw className="h-3.5 w-3.5" />
          </button>
        </>
      ) : (
        <span className="flex-1 truncate text-xs text-slate-400">
          {kind === 'captura'
            ? `🎮 En pantalla: ${label}`
            : kind === 'tv'
            ? `${label} · canal en vivo (no se puede adelantar)`
            : kind === 'sala' && duration <= 0
              ? label
              : 'Cargando video...'}
        </span>
      )}
      {kind === 'captura' && onPlayGame && (
        <button
          type="button"
          onClick={onPlayGame}
          className="flex items-center gap-1.5 rounded-lg bg-[#F5B700] px-3 py-1.5 text-xs font-bold text-[#060B19] hover:bg-[#ffca2c] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Gamepad2 className="h-3.5 w-3.5" />
          Jugar
        </button>
      )}
      {onSkip && (
        <button type="button" onClick={onSkip} className={btn} title="Pasar al siguiente video">
          <SkipForward className="h-3.5 w-3.5 text-[#F5B700]" />
          <span>Siguiente</span>
        </button>
      )}
      {onOpenVideoSource && (
        <button type="button" onClick={onOpenVideoSource} className={btn}>
          <FolderOpen className="h-3.5 w-3.5 text-[#F5B700]" />
          <span>Cambiar video (V)</span>
        </button>
      )}
    </div>
  );
}
