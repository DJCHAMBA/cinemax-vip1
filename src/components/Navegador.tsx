// Navegador de CineMax VIP (estilo Safari). Lo que ves aquí sale en la pantalla del cine.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { browserStore } from '../browserStore';
import { musicPlayer } from '../audio/musicPlayer';

type NavState = { url: string; title: string; loading: boolean; canGoBack: boolean; canGoForward: boolean; blocked: number; adblock: boolean; muted: boolean; width: number; height: number; drm?: boolean };

const FAVS: [string, string, string][] = [
  ['YouTube', 'https://www.youtube.com/', '#ff0033'],
  ['Google', 'https://www.google.com/', '#4285f4'],
  ['Pluto TV', 'https://pluto.tv/latam/live-tv', '#2b2b2b'],
  ['Twitch', 'https://www.twitch.tv/', '#9146ff'],
  ['Facebook', 'https://www.facebook.com/', '#1877f2'],
  ['TikTok', 'https://www.tiktok.com/', '#111'],
  ['Kick', 'https://kick.com/', '#53fc18'],
  ['Wikipedia', 'https://es.wikipedia.org/', '#666'],
];

function Ico({ d, s = 18, fill }: { d: ReactNode; s?: number; fill?: boolean }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      {d}
    </svg>
  );
}

async function post(path: string, body?: unknown) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  return r.json().catch(() => ({}));
}

export function Navegador() {
  const [bs, setBs] = useState(browserStore.state);
  useEffect(() => browserStore.subscribe(setBs), []);
  const [st, setSt] = useState<NavState | null>(null);
  const [addr, setAddr] = useState('');
  const [editing, setEditing] = useState(false);
  const [showFavs, setShowFavs] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // dibuja cada cuadro nuevo de la página (sin retraso, decodificado fuera del hilo principal)
  useEffect(() => {
    if (!bs.running) return;
    return browserStore.onFrame((bmp) => {
      const c = canvasRef.current;
      if (!c) return;
      if (c.width !== bmp.width || c.height !== bmp.height) {
        c.width = bmp.width;
        c.height = bmp.height;
      }
      c.getContext('2d')?.drawImage(bmp, 0, 0);
    });
  }, [bs.running, bs.minimized]);

  // abrir con la tecla N
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (['INPUT', 'TEXTAREA'].includes(t.tagName) || t.dataset.navView)) return;
      if (e.code === 'KeyN' && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (browserStore.state.open && !browserStore.state.minimized) browserStore.set({ minimized: true });
        else browserStore.openBrowser();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  // estado del navegador (dirección, título, cargando…)
  useEffect(() => {
    if (!bs.running) return;
    let alive = true;
    const poll = () =>
      fetch('/api/navegador/estado')
        .then((r) => r.json())
        .then((d: NavState) => {
          if (!alive) return;
          setSt(d);
          if (!editing) setAddr(d.url);
        })
        .catch(() => {});
    poll();
    const t = window.setInterval(poll, 700);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [bs.running, editing]);

  // al abrir, se pausa la película de la sala para que se escuche la página
  useEffect(() => {
    if (bs.running && bs.onScreen) {
      window.dispatchEvent(new CustomEvent('cinemax-musica-play'));
      musicPlayer.pause();
    }
  }, [bs.running, bs.onScreen]);

  const W = st?.width || 1280;
  const H = st?.height || 720;
  const toPage = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const mods = (e: { shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }) =>
    [e.shiftKey && 'shift', e.ctrlKey && 'control', e.altKey && 'alt', e.metaKey && 'meta'].filter(Boolean) as string[];
  const send = useCallback((ev: Record<string, unknown>) => browserStore.send(ev), []);
  const lastMove = useRef(0);

  const go = (u: string) => {
    setEditing(false);
    setShowFavs(false);
    post('/api/navegador/ir', { url: u });
    view.current?.focus();
  };

  if (!bs.open)
    return (
      <button
        type="button"
        onClick={() => browserStore.openBrowser()}
        title="Navegador (N): lo que veas sale en la pantalla del cine"
        className="fixed bottom-5 right-[84px] z-30 grid h-12 w-12 place-items-center rounded-full border border-white/20 bg-black/65 text-white shadow-xl backdrop-blur-xl transition hover:scale-105"
      >
        <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-b from-sky-400 to-blue-600"><Ico s={16} d={<><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5 13 13l-4.5 2.5L11 11z" /></>} /></span>
        <span className="absolute -bottom-5 whitespace-nowrap text-[10px] text-white/60">N · Navegador</span>
      </button>
    );
  const host = (() => {
    try {
      return new URL(st?.url || '').hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  })();

  const btn: CSSProperties = { height: 30, minWidth: 30, borderRadius: 8, display: 'grid', placeItems: 'center', color: '#e5e5ea', padding: '0 6px' };

  return (
    <>
      {/* minimizado: un botón para volver */}
      {bs.minimized && (
        <button
          type="button"
          onClick={() => browserStore.set({ minimized: false })}
          className="fixed bottom-24 right-5 z-30 flex items-center gap-2 rounded-full border border-white/20 bg-black/70 px-3 py-2 text-xs text-white shadow-xl backdrop-blur-xl hover:bg-black/85"
          title="Volver al navegador (N)"
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-b from-sky-400 to-blue-600"><Ico s={14} d={<><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5 13 13l-4.5 2.5L11 11z" /></>} /></span>
          <span className="max-w-[160px] truncate">{st?.title || 'Navegador'}</span>
        </button>
      )}

      <div
        className="fixed inset-0 z-[55] flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,.6)', display: bs.minimized ? 'none' : 'flex' }}
        onMouseDown={(e) => e.target === e.currentTarget && browserStore.set({ minimized: true })}
      >
        <div className="flex w-[min(1220px,96vw)] flex-col overflow-hidden rounded-[14px] border border-white/15 bg-[#1c1c1e] shadow-[0_30px_100px_rgba(0,0,0,.8)]" style={{ fontFamily: '-apple-system,"SF Pro Text","Segoe UI",sans-serif' }}>
          {/* barra superior estilo Safari */}
          <div className="flex items-center gap-2 border-b border-black/60 bg-[#2c2c2e] px-3 py-2">
            <div className="mr-1 flex gap-[7px]">
              <button type="button" title="Cerrar navegador" onClick={() => browserStore.close()} className="h-3 w-3 rounded-full bg-[#ff5f57]" />
              <button type="button" title="Minimizar (sigue en la pantalla)" onClick={() => browserStore.set({ minimized: true })} className="h-3 w-3 rounded-full bg-[#febc2e]" />
              <span className="h-3 w-3 rounded-full bg-[#28c840]" />
            </div>
            <button type="button" style={{ ...btn, opacity: st?.canGoBack ? 1 : 0.35 }} onClick={() => post('/api/navegador/atras')} title="Atrás"><Ico d={<path d="M15 5l-7 7 7 7" />} /></button>
            <button type="button" style={{ ...btn, opacity: st?.canGoForward ? 1 : 0.35 }} onClick={() => post('/api/navegador/adelante')} title="Adelante"><Ico d={<path d="M9 5l7 7-7 7" />} /></button>

            <form
              className="relative mx-2 flex flex-1 items-center"
              onSubmit={(e) => {
                e.preventDefault();
                go(addr);
              }}
            >
              <div className="flex h-[32px] w-full items-center gap-2 rounded-[9px] bg-[#1c1c1e] px-3 text-[13px] text-white">
                {st?.url.startsWith('https') && !editing ? <span className="text-white/50"><Ico s={12} d={<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>} /></span> : <span className="text-white/50"><Ico s={13} d={<><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>} /></span>}
                <input
                  value={editing ? addr : host || addr}
                  onFocus={(e) => {
                    setEditing(true);
                    setShowFavs(true);
                    setAddr(st?.url || '');
                    setTimeout(() => e.target.select(), 0);
                  }}
                  onBlur={() => setTimeout(() => { setEditing(false); setShowFavs(false); }, 150)}
                  onChange={(e) => setAddr(e.target.value)}
                  onKeyDown={(e) => e.nativeEvent.stopPropagation()}
                  placeholder="Busca o escribe una dirección"
                  className={`min-w-0 flex-1 bg-transparent outline-none ${editing ? 'text-left' : 'text-center'}`}
                />
                {st?.loading ? (
                  <button type="button" onClick={() => post('/api/navegador/detener')} className="text-white/60" title="Detener"><Ico s={13} d={<path d="M6 6l12 12M18 6 6 18" />} /></button>
                ) : (
                  <button type="button" onClick={() => post('/api/navegador/recargar')} className="text-white/60" title="Recargar"><Ico s={14} d={<><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>} /></button>
                )}
              </div>
              {st?.loading && <div className="absolute -bottom-[5px] left-2 right-2 h-[2px] overflow-hidden rounded"><div className="h-full w-1/3 animate-[navload_1s_ease-in-out_infinite] bg-sky-400" /></div>}
              {showFavs && (
                <div className="absolute left-0 right-0 top-[40px] z-10 grid grid-cols-4 gap-3 rounded-xl border border-white/10 bg-[#2c2c2e]/95 p-4 shadow-2xl backdrop-blur-xl">
                  <div className="col-span-4 text-[13px] font-semibold text-white">Favoritos</div>
                  {FAVS.map(([n, u, c]) => (
                    <button key={u} type="button" onMouseDown={(e) => { e.preventDefault(); go(u); }} className="flex flex-col items-center gap-1.5 rounded-lg p-2 hover:bg-white/10">
                      <span className="grid h-12 w-12 place-items-center rounded-xl text-lg font-bold text-white" style={{ background: c }}>{n[0]}</span>
                      <span className="text-[11px] text-white/80">{n}</span>
                    </button>
                  ))}
                </div>
              )}
            </form>

            {/* bloqueador de anuncios */}
            <button
              type="button"
              onClick={() => post('/api/navegador/bloqueador', { on: !st?.adblock })}
              title={st?.adblock ? `Bloqueador de anuncios activado: ${st.blocked} bloqueados. Clic para apagarlo.` : 'Bloqueador de anuncios apagado. Clic para activarlo.'}
              className={`flex h-[30px] items-center gap-1.5 rounded-lg px-2 text-[12px] font-semibold ${st?.adblock ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-white/50'}`}
            >
              <Ico s={15} d={<><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />{st?.adblock && <path d="m8.5 12 2.5 2.5 4.5-5" />}</>} />
              <span>{st?.adblock ? `${st?.blocked ?? 0}` : 'Apagado'}</span>
            </button>
            <button type="button" style={btn} onClick={() => post('/api/navegador/silencio', { on: !st?.muted })} title={st?.muted ? 'Activar sonido' : 'Silenciar página'}>
              {st?.muted ? <Ico d={<><path d="M4 9v6h4l5 4V5L8 9z" /><path d="m17 9 5 6m0-6-5 6" /></>} /> : <Ico d={<><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>} />}
            </button>
            <button
              type="button"
              onClick={() => browserStore.set({ onScreen: !bs.onScreen })}
              title="Mostrar u ocultar en la pantalla del cine"
              className={`flex h-[30px] items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold ${bs.onScreen ? 'bg-amber-400 text-black' : 'bg-white/5 text-white/60'}`}
            >
              <Ico s={15} d={<><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M12 17v4" /></>} />
              {bs.onScreen ? 'En la pantalla' : 'Solo aquí'}
            </button>
          </div>

          {/* aviso para Netflix, Paramount+, Disney+, etc. */}
          {st?.drm && (
            <div className="flex flex-wrap items-center gap-3 border-b border-amber-400/30 bg-amber-500/15 px-4 py-2.5 text-[13px] text-amber-100">
              <span className="text-[18px]">🔒</span>
              <span className="min-w-0 flex-1">
                <b>{host}</b> tiene protección anticopia (DRM): sus películas solo se reproducen en <b>Chrome o Edge</b>, no en este navegador.
                Ábrelo en Chrome y luego, en el cine, presiona <b>V → "Ventana / Jugar"</b> y elige la ventana de Chrome para verlo en la pantallota.
              </span>
              <button
                type="button"
                onClick={() => { post('/api/navegador/externo', { url: st.url }); browserStore.set({ minimized: true }); }}
                className="rounded-lg bg-amber-400 px-3 py-1.5 text-[12px] font-bold text-black hover:bg-amber-300"
              >
                Abrir en Chrome / Edge
              </button>
            </div>
          )}

          {/* página */}
          <div
            ref={view}
            tabIndex={0}
            data-nav-view="1"
            className="relative bg-black outline-none"
            style={{ aspectRatio: `${W} / ${H}`, width: `min(100%, calc((94vh - 110px) * ${W / H}))`, margin: '0 auto' }}
            onMouseMove={(e) => {
              const now = performance.now();
              if (now - lastMove.current < 25) return;
              lastMove.current = now;
              send({ type: 'move', ...toPage(e) });
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              view.current?.focus();
              send({ type: 'down', ...toPage(e), button: e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left', clicks: e.detail || 1, mods: mods(e) });
            }}
            onMouseUp={(e) => send({ type: 'up', ...toPage(e), button: e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left', clicks: e.detail || 1, mods: mods(e) })}
            onContextMenu={(e) => e.preventDefault()}
            onWheel={(e) => send({ type: 'wheel', ...toPage(e), dx: e.deltaX, dy: e.deltaY })}
            onKeyDown={(e) => {
              e.preventDefault();
              e.nativeEvent.stopPropagation();
              if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
              send({ type: 'key', key: e.key, mods: mods(e) });
            }}
          >
            <canvas ref={canvasRef} width={W} height={H} className="pointer-events-none block h-full w-full select-none" />
          </div>
          <div className="flex items-center justify-between bg-[#2c2c2e] px-3 py-1.5 text-[11px] text-white/50">
            <span className="truncate">{st?.title || 'Cargando…'}</span>
            <span className="shrink-0 pl-3">N = abrir/ocultar · Clic fuera = minimizar (sigue sonando y en la pantalla)</span>
          </div>
        </div>
      </div>
      <style>{`@keyframes navload{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>
    </>
  );
}
