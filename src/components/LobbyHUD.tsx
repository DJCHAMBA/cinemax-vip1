import { useState } from 'react';
import { Clapperboard, DoorOpen, EyeOff, FolderOpen, Maximize, Minimize, RefreshCw, X } from 'lucide-react';
import { SalaInfo, VR_SALA } from '../types/cinema';
import { IS_MOBILE } from '../mobile';

interface LobbyHUDProps {
  salas: SalaInfo[];
  salasAvailable: boolean;
  hoverInfo: string | null;
  onEnterSala: (sala: number) => void;
  onRefresh: () => void;
  onHideUi: () => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
}

function openFolder(sala?: number) {
  fetch(`/api/abrir-carpeta${sala ? `?sala=${sala}` : ''}`).catch(() => {});
}

/** Controles en pantalla mientras estás en el lobby. */
export function LobbyHUD({
  salas,
  salasAvailable,
  hoverInfo,
  onEnterSala,
  onRefresh,
  onHideUi,
  fullscreen,
  onToggleFullscreen,
}: LobbyHUDProps) {
  const [open, setOpen] = useState(!IS_MOBILE);

  const card =
    'pointer-events-auto rounded-2xl border border-white/10 bg-[#070E20]/90 shadow-2xl backdrop-blur';
  const btn =
    'flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap cursor-pointer';

  return (
    <div className={`pointer-events-none absolute inset-0 z-20 flex flex-col justify-between ${IS_MOBILE ? 'p-2' : 'p-4'}`}>
      <div className="flex items-start justify-between gap-3">
        {IS_MOBILE ? (
          <div className={`${card} max-w-[46vw] px-3 py-2`}>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#F5B700]">
              <Clapperboard className="h-3.5 w-3.5" />
              <span>Lobby · CinéMax VIP</span>
            </div>
            <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
              Camina con la palanca · mira arrastrando el dedo · toca una puerta para entrar
            </p>
            <button type="button" onClick={onHideUi} className={`${btn} mt-1.5`}>
              <EyeOff className="h-3.5 w-3.5" />
              Ocultar botones
            </button>
          </div>
        ) : (
        <div className={`${card} px-4 py-3`}>
          <div className="flex items-center gap-2 text-sm font-bold text-[#F5B700]">
            <Clapperboard className="h-4 w-4" />
            <span>Lobby · CinéMax VIP</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Camina con <b className="text-slate-200">WASD</b> (Shift para correr) · Salta con <b className="text-slate-200">J</b> · Mira con{' '}
            <b className="text-slate-200">clic derecho</b> · Entra a una sala con{' '}
            <b className="text-slate-200">clic</b> en su puerta o caminando hacia ella
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Las salas en las que ya entraste siguen con su función: acércate a la puerta y la oirás.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={onHideUi} className={btn}>
              <EyeOff className="h-3.5 w-3.5" />
              Ocultar botones (O)
            </button>
            <button type="button" onClick={onToggleFullscreen} className={btn}>
              {fullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
              {fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa (F11)'}
            </button>
          </div>
        </div>
        )}

        {open ? (
          <div className={`${card} cmx-sheet ${IS_MOBILE ? 'w-72 p-3' : 'w-80 p-4'}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Cartelera</h2>
              <div className="flex items-center gap-1">
                <button type="button" onClick={onRefresh} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer" title="Actualizar salas">
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer" aria-label="Ocultar">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <ul className="mt-3 max-h-[50vh] space-y-1.5 overflow-y-auto pr-1">
              <li className="flex items-center justify-between gap-2 rounded-lg bg-[#F5B700]/10 px-3 py-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#F5B700]">SALA 1 · MACRO XE</div>
                  <div className="truncate text-[11px] text-slate-300">Pantalla gigante · TV, YouTube o tu video</div>
                </div>
                <button type="button" onClick={() => onEnterSala(1)} className={btn}>
                  <DoorOpen className="h-3.5 w-3.5" />
                  Entrar
                </button>
              </li>
              <li className="flex items-center justify-between gap-2 rounded-lg bg-fuchsia-500/10 px-3 py-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-fuchsia-300">SALA VR · REALIDAD VIRTUAL</div>
                  <div className="truncate text-[11px] text-slate-300">Pantallota enorme y 3D · TV, YouTube o tu video</div>
                </div>
                <button type="button" onClick={() => onEnterSala(VR_SALA)} className={btn}>
                  <DoorOpen className="h-3.5 w-3.5" />
                  Entrar
                </button>
              </li>
              {salas.map((s) => (
                <li key={s.numero} className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-sky-300">SALA {s.numero}</div>
                    <div className="truncate text-[11px] text-slate-300">
                      {s.titulo ?? (s.videos.length ? 'Función especial' : 'Sin película todavía')}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" onClick={() => openFolder(s.numero)} className={`${IS_MOBILE ? 'hidden' : ''} rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer`} title={`Abrir carpeta "sala ${s.numero}"`}>
                      <FolderOpen className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => onEnterSala(s.numero)} className={btn}>
                      <DoorOpen className="h-3.5 w-3.5" />
                      Entrar
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {IS_MOBILE ? (
              <p className="mt-3 text-[11px] text-sky-300">
                {salasAvailable ? 'Estas son las salas de tu PC.' : 'Conéctate a tu PC con el botón Online para ver sus salas con tus películas.'}
              </p>
            ) : salasAvailable ? (
              <button type="button" onClick={() => openFolder()} className={`${btn} mt-3 w-full justify-center`}>
                <FolderOpen className="h-3.5 w-3.5 text-[#F5B700]" />
                Abrir carpeta de salas
              </button>
            ) : (
              <p className="mt-3 text-[11px] text-amber-300">
                Las salas 2, 3, 4... solo funcionan en la app instalada en tu PC.
              </p>
            )}
            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
              En cada carpeta "sala N" pon tu película. Si pones <b>intro.mp4</b> sale primero.
              Para más salas crea "sala 5", "sala 6"...
            </p>
          </div>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className={`${card} ${btn} px-3 py-2`}>
            <Clapperboard className="h-3.5 w-3.5 text-[#F5B700]" />
            Cartelera
          </button>
        )}
      </div>

      {hoverInfo && (
        <div className="mx-auto mb-6 rounded-xl border border-white/15 bg-[#070E20]/90 px-4 py-2 text-sm font-medium text-white shadow-xl">
          {hoverInfo}
        </div>
      )}
    </div>
  );
}
