// Teléfono del cine: se ve y se usa como un iPhone (marco de titanio, Dynamic Island, iOS)
import { useEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent, type ReactNode } from 'react';
import { browserStore } from '../browserStore';
import { WALLPAPERS, FRAMES } from './phone/phoneStore';
import { IS_MOBILE } from '../mobile';

// en el celular de verdad el teléfono del cine se abre como panel a la derecha (sin marco)
const M = IS_MOBILE;
import { usePhoneData, ClockApp, CalendarApp, NotesApp, SettingsApp, WeatherApp, PhotosApp, CameraApp, MessagesApp, DialerApp, YouTubeApp } from './phone/apps';
import { Smartphone } from 'lucide-react';
import type { VideoSource } from '../types/cinema';
import { PocoyiTube } from './PocoyiTube';
import { musicPlayer, type MusicState } from '../audio/musicPlayer';

type AppId = 'music' | 'youtube' | 'messages' | 'photos' | 'clock' | 'settings' | 'camera' | 'weather' | 'phone' | 'safari' | 'calendar' | 'notes';

// ---------- íconos de apps (dibujados a mano, estilo iOS) ----------
function AppIcon({ id, size = 60 }: { id: AppId; size?: number }) {
  const r = size * 0.225; // esquinas tipo "squircle" de iOS
  const box = (bg: string, children: ReactNode) => (
    <span
      className="relative grid shrink-0 place-items-center overflow-hidden"
      style={{ width: size, height: size, borderRadius: r, background: bg, boxShadow: '0 1px 2px rgba(0,0,0,.35), inset 0 0.5px 0 rgba(255,255,255,.35)' }}
    >
      <svg viewBox="0 0 60 60" width={size} height={size} style={{ position: 'absolute', inset: 0 }}>{children}</svg>
    </span>
  );
  const now = new Date();
  switch (id) {
    case 'music':
      return box('linear-gradient(180deg,#ff5c75,#fa233b)', <>
        <path d="M24 41.5V20.8c0-1 .7-1.8 1.7-2l13-2.6c1.2-.2 2.3.7 2.3 1.9v19.4" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="19.6" cy="41.8" rx="5.6" ry="4.6" fill="#fff" />
        <ellipse cx="36.6" cy="37.8" rx="5.6" ry="4.6" fill="#fff" />
      </>);
    case 'youtube':
      return box('#fff', <>
        <rect x="9" y="17" width="42" height="27" rx="8" fill="#ff0033" />
        <path d="M26 24.5v12l10-6z" fill="#fff" />
      </>);
    case 'messages':
      return box('linear-gradient(180deg,#67ff7f,#05d33c)', <>
        <path d="M30 13c-10.5 0-19 6.9-19 15.4 0 4.9 2.8 9.2 7.2 12-.4 2.6-1.8 5.1-4 6.6 4.4.3 8.1-1.3 10.4-3.6 1.7.4 3.5.6 5.4.6 10.5 0 19-6.9 19-15.5S40.5 13 30 13z" fill="#fff" />
      </>);
    case 'photos': {
      const petals = ['#f9b623', '#f6782b', '#ec3b55', '#b44ed6', '#5a6ee8', '#2fb6e8', '#3fcf6b', '#c4dc3a'];
      return box('#fff', <>
        {petals.map((c, i) => (
          <ellipse key={i} cx="30" cy="19.5" rx="6.6" ry="10.5" fill={c} opacity=".82" transform={`rotate(${i * 45} 30 30)`} style={{ mixBlendMode: 'multiply' }} />
        ))}
      </>);
    }
    case 'clock': {
      const h = now.getHours() % 12, m = now.getMinutes();
      const ha = (h + m / 60) * 30, ma = m * 6;
      return box('#111', <>
        <circle cx="30" cy="30" r="23" fill="#fff" />
        {Array.from({ length: 12 }, (_, i) => <rect key={i} x="29.4" y="9" width="1.2" height="3.4" fill="#222" transform={`rotate(${i * 30} 30 30)`} />)}
        <rect x="28.8" y="17" width="2.4" height="14" rx="1.2" fill="#111" transform={`rotate(${ha} 30 30)`} />
        <rect x="29.1" y="11.5" width="1.8" height="19.5" rx=".9" fill="#111" transform={`rotate(${ma} 30 30)`} />
        <rect x="29.6" y="10.5" width=".8" height="24" fill="#ff9500" transform={`rotate(${(now.getSeconds() * 6) % 360} 30 30)`} />
        <circle cx="30" cy="30" r="1.8" fill="#ff9500" />
      </>);
    }
    case 'settings':
      return box('linear-gradient(180deg,#cfd2d8,#8e939c)', <>
        <g transform="translate(30 30)">
          {Array.from({ length: 12 }, (_, i) => <rect key={i} x="-2.6" y="-20" width="5.2" height="8" rx="1.2" fill="#55595f" transform={`rotate(${i * 30})`} />)}
          <circle r="14.5" fill="#55595f" />
          <circle r="11" fill="#c6c9cf" />
          <circle r="5" fill="#55595f" />
          {Array.from({ length: 3 }, (_, i) => <rect key={i} x="-1.3" y="-11" width="2.6" height="7" fill="#55595f" transform={`rotate(${i * 120})`} />)}
        </g>
      </>);
    case 'camera':
      return box('linear-gradient(180deg,#e9eaec,#a9abb0)', <>
        <rect x="9" y="18" width="42" height="28" rx="6" fill="#2b2c2f" />
        <path d="M22 18l2.5-4h11l2.5 4z" fill="#2b2c2f" />
        <circle cx="30" cy="32" r="9.5" fill="#7a7c82" />
        <circle cx="30" cy="32" r="7" fill="#1a1b1e" />
        <circle cx="27.6" cy="29.6" r="2" fill="#6b8cff" opacity=".8" />
        <circle cx="44" cy="23" r="1.6" fill="#ffd60a" />
      </>);
    case 'weather':
      return box('linear-gradient(180deg,#2d8cf0,#5ab8ff)', <>
        <circle cx="24" cy="24" r="8" fill="#ffd60a" />
        <path d="M22 44h19a7 7 0 0 0 .6-14 9.5 9.5 0 0 0-18.2 2.6A5.8 5.8 0 0 0 22 44z" fill="#fff" />
      </>);
    case 'phone':
      return box('linear-gradient(180deg,#67ff7f,#05d33c)', <>
        <path d="M21.5 14.5c1.2-.9 2.9-.7 3.8.5l3.4 4.6c.8 1.1.7 2.7-.3 3.6l-2.2 2c1.4 3.4 4.6 6.7 8.1 8.2l2-2.2c.9-1 2.5-1.1 3.6-.3l4.6 3.4c1.2.9 1.4 2.6.5 3.8l-2.4 3c-1 1.3-2.7 1.9-4.3 1.5-9.5-2.3-17.6-10.4-19.9-19.9-.4-1.6.2-3.3 1.5-4.3z" fill="#fff" />
      </>);
    case 'safari':
      return box('#fff', <>
        <circle cx="30" cy="30" r="22" fill="url(#sf)" />
        <defs><linearGradient id="sf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#19d7ff" /><stop offset="1" stopColor="#1e64f0" /></linearGradient></defs>
        {Array.from({ length: 24 }, (_, i) => <rect key={i} x="29.6" y="9.5" width=".8" height={i % 2 ? 2 : 3.4} fill="#fff" transform={`rotate(${i * 15} 30 30)`} />)}
        <path d="M30 30l11-11-6.5 15.5z" fill="#ff3b30" />
        <path d="M30 30L19 41l6.5-15.5z" fill="#fff" />
      </>);
    case 'calendar':
      return box('#fff', <>
        <text x="30" y="19" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#ff3b30" fontFamily="-apple-system,Segoe UI,sans-serif">
          {new Intl.DateTimeFormat('es-MX', { weekday: 'long' }).format(now).replace(/^./, (c) => c.toUpperCase())}
        </text>
        <text x="30" y="47" textAnchor="middle" fontSize="27" fontWeight="300" fill="#111" fontFamily="-apple-system,Segoe UI,sans-serif">{now.getDate()}</text>
      </>);
    case 'notes':
      return box('#fff', <>
        <rect x="0" y="0" width="60" height="17" fill="#ffd52e" />
        {[26, 33, 40, 47].map((y) => <rect key={y} x="9" y={y} width="42" height=".8" fill="#d6d6d6" />)}
      </>);
  }
}

const APPS: { id: AppId; label: string }[] = [
  { id: 'music', label: 'PocoyiTUBE' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'photos', label: 'Fotos' },
  { id: 'camera', label: 'Cámara' },
  { id: 'calendar', label: 'Calendario' },
  { id: 'clock', label: 'Reloj' },
  { id: 'notes', label: 'Notas' },
  { id: 'settings', label: 'Ajustes' },
  { id: 'weather', label: 'Clima' },
];
const DOCK: AppId[] = ['phone', 'safari', 'messages', 'music'];

// ---------- barra de estado ----------
function StatusBar({ time, dark, onExit }: { time: string; dark?: boolean; onExit?: () => void }) {
  const c = dark ? '#000' : '#fff';
  return (
    <div className="absolute inset-x-0 top-0 z-[87] flex h-[54px] items-center justify-between px-[30px] pt-[6px] pointer-events-none" style={{ color: c }}>
      {onExit ? (
        <button type="button" onClick={onExit} title="Salir de la app (volver al inicio)" className="pointer-events-auto flex h-[26px] w-[78px] items-center justify-center gap-0.5 rounded-full bg-white/20 text-[13px] font-semibold backdrop-blur-xl hover:bg-white/30">
          ‹ Salir
        </button>
      ) : (
        <span className="w-[78px] text-center text-[15px] font-semibold tracking-tight">{time}</span>
      )}
      <span className="flex w-[78px] items-center justify-center gap-[5px]">
        <svg width="17" height="11" viewBox="0 0 17 11"><rect x="0" y="7" width="3" height="4" rx=".8" fill={c} /><rect x="4.6" y="5" width="3" height="6" rx=".8" fill={c} /><rect x="9.2" y="2.6" width="3" height="8.4" rx=".8" fill={c} /><rect x="13.8" y="0" width="3" height="11" rx=".8" fill={c} /></svg>
        <svg width="15" height="11" viewBox="0 0 15 11"><path d="M7.5 2.3c2.2 0 4.2.9 5.7 2.3l1.1-1.1A9.6 9.6 0 0 0 7.5.7 9.6 9.6 0 0 0 .7 3.5l1.1 1.1a8 8 0 0 1 5.7-2.3zm0 3.2c1.3 0 2.5.5 3.4 1.3L12 5.7a6.4 6.4 0 0 0-9 0l1.1 1.1a4.8 4.8 0 0 1 3.4-1.3zM7.5 11l2.3-2.3a3.3 3.3 0 0 0-4.6 0z" fill={c} /></svg>
        <svg width="26" height="12" viewBox="0 0 26 12"><rect x=".5" y=".5" width="22" height="11" rx="3.2" fill="none" stroke={c} strokeOpacity=".4" /><rect x="2" y="2" width="17" height="8" rx="2" fill={c} /><path d="M24 4v4c.8-.3 1.3-1.1 1.3-2S24.8 4.3 24 4z" fill={c} fillOpacity=".45" /></svg>
      </span>
    </div>
  );
}

// ---------- Dynamic Island (muestra la canción que suena) ----------
function DynamicIsland({ music, expanded, onClick }: { music: MusicState; expanded: boolean; onClick: () => void }) {
  const t = music.current;
  const active = !!t && expanded;
  return (
    <button
      type="button"
      onClick={onClick}
      title={t ? 'Abrir PocoyiTUBE' : ''}
      className="absolute left-1/2 top-[11px] z-[80] flex -translate-x-1/2 items-center justify-between overflow-hidden bg-black transition-all duration-500"
      style={{ width: active ? 196 : 122, height: 36, borderRadius: 20, padding: active ? '0 6px' : 0, transitionTimingFunction: 'cubic-bezier(.3,1.3,.5,1)' }}
    >
      {active && (
        <>
          {t.thumbnail ? <img src={t.thumbnail} alt="" className="h-[24px] w-[24px] rounded-[6px] object-cover" /> : <AppIcon id="music" size={24} />}
          <span className="flex h-[14px] items-end gap-[2px] pr-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="w-[3px] rounded-full bg-[#ff4f6a]" style={{ height: music.playing ? undefined : 4, animation: music.playing ? `ip-eq .8s ${i * 0.15}s ease-in-out infinite alternate` : 'none' }} />
            ))}
          </span>
        </>
      )}
    </button>
  );
}

export function Phone({ onChoose, playing, onTogglePlay, cinemaSound = true }: { onChoose: (source: VideoSource) => void; onStop?: () => void; progress?: { current: number; duration: number }; playing: boolean; onTogglePlay: () => void; onSeek?: (time: number) => void; cinemaSound?: boolean }) {
  const [open, setOpen] = useState(false);
  const [locked, setLocked] = useState(!M);
  const [unlocking, setUnlocking] = useState(false);
  const [app, setApp] = useState<AppId | null>(null);
  const [closing, setClosing] = useState(false);
  const [toast] = useState('');
  const [hidden, setHidden] = useState(false); // para tomar fotos sin que salga el teléfono
  const [flash, setFlash] = useState(false);
  const [lastPhoto, setLastPhoto] = useState<string | null>(null);
  const [music, setMusic] = useState<MusicState>(musicPlayer.state);
  const [now, setNow] = useState(() => new Date());
  const data = usePhoneData();
  const track = music.current;
  const screenRef = useRef<HTMLDivElement>(null);
  useEffect(() => musicPlayer.subscribe(setMusic), []);

  // al poner música (o el navegador) se pausa la película de la sala, como en un cine real
  const playingRef = useRef(playing);
  playingRef.current = playing;
  useEffect(() => {
    const onMusic = () => {
      if (playingRef.current) onTogglePlay();
    };
    window.addEventListener('cinemax-musica-play', onMusic);
    return () => window.removeEventListener('cinemax-musica-play', onMusic);
  }, [onTogglePlay]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const phoneTime = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', hour12: false }).format(now);
  const bigDate = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);

  const goHome = () => {
    if (!app) return;
    setClosing(true);
    window.setTimeout(() => {
      setApp(null);
      setClosing(false);
    }, 260);
  };
  const unlock = () => {
    setUnlocking(true);
    window.setTimeout(() => {
      setLocked(false);
      setUnlocking(false);
    }, 320);
  };
  const openPhone = (v: boolean) => {
    setOpen(v);
    if (v) {
      setLocked(!M);
      setApp(null);
    }
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA'].includes(target.tagName) || target.dataset.navView)) return;
      if (event.code === 'KeyP') {
        event.preventDefault();
        setOpen((value) => {
          if (!value) {
            setLocked(!M);
            setApp(null);
          }
          return !value;
        });
      }
      if (event.code === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const launch = (id: AppId) => {
    if (id === 'safari') {
      setOpen(false);
      browserStore.openBrowser();
      return;
    }
    setApp(id);
  };

  // Cámara: esconde el teléfono un instante y toma la foto de lo que se ve en el visor
  const shoot = async () => {
    const visor = screenRef.current?.querySelector('[data-visor]') as HTMLElement | null;
    const r = visor?.getBoundingClientRect();
    setHidden(true);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(res, 60))));
    try {
      const resp = await fetch('/api/telefono/foto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(r ? { x: r.left, y: r.top, w: r.width, h: r.height } : {}),
      });
      const d = await resp.json();
      if (d.name) setLastPhoto(d.name);
    } catch {
      /* sin cámara */
    }
    setHidden(false);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 220);
    // sonido del obturador
    try {
      const c = new AudioContext();
      const b = c.createBuffer(1, c.sampleRate * 0.08, c.sampleRate);
      const ch = b.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 3);
      const s = c.createBufferSource();
      s.buffer = b;
      const g = c.createGain();
      g.gain.value = 0.35;
      s.connect(g).connect(c.destination);
      s.start();
    } catch {}
  };
  useEffect(() => {
    if (app === 'camera' && !lastPhoto) fetch('/api/telefono/fotos').then((r) => r.json()).then((d) => d.fotos?.[0] && setLastPhoto(d.fotos[0].name)).catch(() => {});
  }, [app, lastPhoto]);

  const frame = FRAMES[data.frame] || FRAMES[0];
  const camera = app === 'camera' && !closing;
  const keyGuard = (e: RKeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') e.nativeEvent.stopPropagation();
  };

  const appView = (() => {
    switch (app) {
      case 'music':
        return (
          <div className="absolute inset-x-0 bottom-0 top-[50px]">
            <PocoyiTube cinemaSound={cinemaSound} onExit={goHome} onShowOnScreen={(item) => onChoose({ kind: 'youtube', url: item.id, label: item.title })} />
          </div>
        );
      case 'clock': return <ClockApp />;
      case 'calendar': return <CalendarApp />;
      case 'notes': return <NotesApp />;
      case 'settings': return <SettingsApp />;
      case 'weather': return <WeatherApp />;
      case 'photos': return <PhotosApp />;
      case 'camera': return <CameraApp onShoot={shoot} lastPhoto={lastPhoto} onOpenPhotos={() => setApp('photos')} />;
      case 'messages': return <MessagesApp />;
      case 'phone': return <DialerApp />;
      case 'youtube': return <YouTubeApp onChoose={onChoose} />;
      default: return null;
    }
  })();

  return (
    <>
      <style>{`
        @keyframes ip-eq{from{height:3px}to{height:14px}}
        @keyframes ip-open{from{transform:scale(.25);opacity:0;border-radius:60px}to{transform:scale(1);opacity:1}}
        @keyframes ip-close{to{transform:scale(.25);opacity:0;border-radius:60px}}
        @keyframes ip-in{from{transform:translateY(30px) scale(.96);opacity:0}}
        @keyframes ip-side{from{transform:translateX(100%)}}
        @keyframes ip-home{from{transform:scale(1.08);opacity:.4}}
        @keyframes ip-hint{0%,100%{transform:translateY(0);opacity:.6}50%{transform:translateY(-6px);opacity:1}}
        .ip-scroll::-webkit-scrollbar{display:none}.ip-scroll{scrollbar-width:none}
      `}</style>
      <button onClick={() => openPhone(true)} title="Abrir teléfono (P)" className={`fixed ${M ? 'right-2 top-14 h-10 w-10' : 'bottom-5 right-5 h-12 w-12'} z-30 grid place-items-center rounded-full border border-white/20 bg-black/65 text-white shadow-xl backdrop-blur-xl transition hover:scale-105`}>
        <Smartphone size={21} />
        {!M && <span className="absolute -bottom-5 text-[10px] text-white/60">P · Teléfono</span>}
      </button>

      {open && (
        <div
          className={`fixed inset-0 z-[60] flex transition-[background,backdrop-filter] duration-300 ${M ? 'items-stretch justify-end' : 'items-center justify-center p-4'}`}
          style={{ background: camera ? 'transparent' : 'rgba(0,0,0,.55)', backdropFilter: camera ? 'none' : 'blur(4px)', visibility: hidden ? 'hidden' : 'visible' }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          {/* cuerpo del iPhone 16 Pro: marco de titanio con botones laterales */}
          <div className="relative" style={M ? { height: '100dvh', width: 'min(400px, 100vw)', animation: 'ip-side .3s cubic-bezier(.2,.9,.3,1)' } : { height: 'min(800px, 94vh)', aspectRatio: '71.5 / 149.6', animation: 'ip-in .35s cubic-bezier(.2,.9,.3,1)' }}>
            {!M && [
              { side: 'left', top: '17%', h: '4%', t: 'Botón de acción: abre la Cámara', f: () => { setLocked(false); setApp('camera'); } },
              { side: 'left', top: '24.5%', h: '7.5%', t: 'Subir volumen', f: () => musicPlayer.setVolume(musicPlayer.state.volume + 0.1) },
              { side: 'left', top: '33.5%', h: '7.5%', t: 'Bajar volumen', f: () => musicPlayer.setVolume(musicPlayer.state.volume - 0.1) },
              { side: 'right', top: '26%', h: '11%', t: 'Botón lateral: bloquear', f: () => { setApp(null); setLocked(true); } },
              { side: 'right', top: '58%', h: '5.5%', t: 'Control de Cámara', f: () => { setLocked(false); if (app === 'camera') shoot(); else setApp('camera'); } },
            ].map((b, i) => (
              <button
                key={i}
                type="button"
                title={b.t}
                onClick={b.f}
                className="absolute w-[5px] transition active:scale-x-50"
                style={{ [b.side]: -4, top: b.top, height: b.h, borderRadius: b.side === 'left' ? '3px 0 0 3px' : '0 3px 3px 0', background: frame.btn }}
              />
            ))}
            <section className={`relative h-full w-full ${M ? 'p-0' : 'p-[3px]'}`} style={{ borderRadius: M ? 0 : '15.5% / 7.4%', boxShadow: camera ? '0 0 0 1px rgba(0,0,0,.6)' : '0 40px 120px rgba(0,0,0,.85), 0 0 0 1px rgba(0,0,0,.6)' }}>
              {/* aro de titanio (hueco por dentro para que la Cámara deje ver el cine) */}
              <span
                className={`pointer-events-none absolute inset-0 ${M ? 'hidden' : ''}`}
                style={{ borderRadius: '15.5% / 7.4%', padding: 3, background: frame.bg, WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }}
              />
              {/* bisel negro */}
              <div className={`relative h-full w-full ${M ? 'p-0' : 'p-[9px]'}`} style={{ borderRadius: M ? 0 : '14.6% / 7%', background: camera ? 'transparent' : '#000', boxShadow: camera ? 'inset 0 0 0 9px #000' : undefined }}>
                {/* pantalla */}
                <div
                  ref={screenRef}
                  className="relative h-full w-full overflow-hidden text-white"
                  style={{ borderRadius: M ? 0 : '12.4% / 5.9%', fontFamily: '-apple-system,"SF Pro Display","SF Pro Text","Segoe UI Variable Display","Segoe UI",Roboto,sans-serif', fontWeight: data.boldText ? 600 : undefined }}
                  onKeyDown={keyGuard}
                >
                  {/* fondo de pantalla */}
                  {!camera && <div className="absolute inset-0" style={{ background: WALLPAPERS[data.wallpaper] || WALLPAPERS[0] }} />}
                  {!camera && <div className="absolute inset-0 bg-black/15" />}

                  <StatusBar time={phoneTime} onExit={app && !locked && app !== 'music' ? goHome : undefined} />
                  {!M && <DynamicIsland music={music} expanded={app !== 'music' && !locked} onClick={() => { if (track) { setLocked(false); setApp('music'); } }} />}

                  {/* pantalla de bloqueo */}
                  {locked ? (
                    <div
                      className="absolute inset-0 z-[60] flex cursor-pointer flex-col items-center px-5 pt-[70px] transition-all duration-300"
                      style={{ transform: unlocking ? 'translateY(-100%)' : 'none', opacity: unlocking ? 0 : 1, background: WALLPAPERS[data.wallpaper] || WALLPAPERS[0] }}
                      onClick={unlock}
                      onWheel={(e) => e.deltaY > 0 && unlock()}
                    >
                      <div className="text-[18px] font-semibold text-white/90">{bigDate.replace(/^./, (c) => c.toUpperCase())}</div>
                      <div className="text-[96px] font-semibold leading-[1] tracking-tight" style={{ fontFamily: '"SF Pro Rounded","Segoe UI Variable Display",-apple-system,sans-serif' }}>{phoneTime}</div>
                      {track && (
                        <div onClick={(e) => e.stopPropagation()} className="mt-8 w-full cursor-default rounded-[24px] bg-black/35 p-3.5 backdrop-blur-2xl">
                          <div className="flex items-center gap-3">
                            {track.thumbnail ? <img src={track.thumbnail} alt="" className="h-[52px] w-[52px] rounded-[9px] object-cover" /> : <AppIcon id="music" size={52} />}
                            <div className="min-w-0 flex-1"><div className="truncate text-[15px] font-semibold">{track.title}</div><div className="truncate text-[13px] text-white/70">{track.channel}</div></div>
                          </div>
                          <div className="mt-2.5 h-[5px] rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, ((music.position || 0) / (music.duration || track.duration || 1)) * 100)}%` }} /></div>
                          <div className="mt-2 flex justify-center gap-12">
                            <button type="button" onClick={() => musicPlayer.prev()} className="text-[22px]">⏮</button>
                            <button type="button" onClick={() => musicPlayer.toggle()} className="text-[26px]">{music.playing ? '⏸' : '▶︎'}</button>
                            <button type="button" onClick={() => musicPlayer.next()} className="text-[22px]">⏭</button>
                          </div>
                        </div>
                      )}
                      <div className="flex-1" />
                      <div className="mb-6 flex w-full justify-between px-6">
                        <span className="grid h-[50px] w-[50px] place-items-center rounded-full bg-black/35 text-[20px] backdrop-blur-xl">🔦</span>
                        <span onClick={(e) => { e.stopPropagation(); setLocked(false); setApp('camera'); }} className="grid h-[50px] w-[50px] place-items-center rounded-full bg-black/35 text-[20px] backdrop-blur-xl">📷</span>
                      </div>
                      <div className="mb-[26px] text-[13px] font-medium text-white/80" style={{ animation: 'ip-hint 1.8s ease-in-out infinite' }}>Toca o desliza hacia arriba para abrir</div>
                    </div>
                  ) : (
                    /* pantalla de inicio */
                    <div className={`absolute inset-0 flex flex-col ${M ? 'overflow-y-auto px-4 pb-6 pt-[56px]' : 'px-[22px] pb-[18px] pt-[62px]'}`} style={{ animation: app ? undefined : 'ip-home .35s ease', visibility: app && !closing ? 'hidden' : 'visible' }}>
                      {/* widgets */}
                      <div className={`grid grid-cols-2 gap-[18px] ${M ? 'hidden' : ''}`}>
                        <button type="button" onClick={() => launch('calendar')} className="flex aspect-square flex-col justify-between rounded-[22px] bg-white/15 p-3.5 text-left backdrop-blur-2xl" style={{ boxShadow: 'inset 0 .5px 0 rgba(255,255,255,.3)' }}>
                          <span className="text-[11px] font-semibold uppercase text-[#ff6b5e]">{bigDate.split(',')[0]}</span>
                          <span>
                            <span className="block text-[44px] font-light leading-none tracking-tight">{now.getDate()}</span>
                            <span className="mt-1 block text-[11px] text-white/75">{bigDate.split(',').slice(1).join(',').trim()}</span>
                          </span>
                          <span className="text-[10px] text-white/65">Sin eventos hoy</span>
                        </button>
                        <button type="button" onClick={() => setApp('music')} className="relative flex aspect-square flex-col justify-between overflow-hidden rounded-[22px] p-3.5 text-left" style={{ background: track ? '#222' : 'linear-gradient(160deg,#ff5c75,#c0122b)' }}>
                          {track?.thumbnail && <img src={track.thumbnail} alt="" className="absolute inset-0 h-full w-full scale-150 object-cover blur-xl brightness-50" />}
                          <span className="relative flex items-start justify-between">
                            {track?.thumbnail ? <img src={track.thumbnail} alt="" className="h-[52px] w-[52px] rounded-[10px] object-cover shadow-lg" /> : <AppIcon id="music" size={40} />}
                            {track && (
                              <span role="button" onClick={(e) => { e.stopPropagation(); musicPlayer.toggle(); }} className="grid h-8 w-8 place-items-center rounded-full bg-white/20">
                                <svg width="14" height="14" viewBox="0 0 24 24">{music.playing ? <><rect x="5" y="4" width="5" height="16" rx="1.4" fill="#fff" /><rect x="14" y="4" width="5" height="16" rx="1.4" fill="#fff" /></> : <path d="M7 4.6v14.8c0 .8.9 1.3 1.6.9l12-7.4a1 1 0 0 0 0-1.8l-12-7.4C7.9 3.3 7 3.8 7 4.6z" fill="#fff" />}</svg>
                              </span>
                            )}
                          </span>
                          <span className="relative min-w-0">
                            <span className="block text-[10px] font-semibold uppercase text-white/70">{track ? (music.playing ? 'Sonando' : 'En pausa') : 'PocoyiTUBE'}</span>
                            <span className="block truncate text-[13px] font-semibold leading-tight">{track?.title || 'Pon tu música'}</span>
                            <span className="block truncate text-[11px] text-white/70">{track?.channel || 'Toca para abrir'}</span>
                          </span>
                        </button>
                      </div>

                      {/* apps */}
                      <div className={`grid gap-x-[14px] gap-y-[16px] ${M ? 'grid-cols-5' : 'mt-[22px] grid-cols-4'}`}>
                        {APPS.filter((a) => !M || (a.id !== 'camera' && a.id !== 'photos')).map((a) => (
                          <button key={a.id} type="button" onClick={() => launch(a.id)} className="flex flex-col items-center gap-[5px] transition active:scale-90">
                            <AppIcon id={a.id} size={58} />
                            <span className="text-[11px] font-medium tracking-tight" style={{ textShadow: '0 1px 2px rgba(0,0,0,.4)' }}>{a.label}</span>
                          </button>
                        ))}
                      </div>

                      <div className="flex-1" />

                      {/* buscar (iOS 18): abre Safari */}
                      <button type="button" onClick={() => launch('safari')} className={`mx-auto mb-[14px] ${M ? 'hidden' : 'flex'} items-center gap-1.5 rounded-full bg-white/20 px-3 py-[5px] text-[12px] font-medium text-white/90 backdrop-blur-xl`}>
                        <svg width="11" height="11" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="#fff" strokeWidth="3" /><path d="m15.5 15.5 5 5" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></svg>
                        Buscar
                      </button>

                      {/* dock */}
                      <div className="flex justify-between rounded-[32px] bg-white/20 px-[14px] py-[14px] backdrop-blur-2xl" style={{ boxShadow: 'inset 0 .5px 0 rgba(255,255,255,.35)' }}>
                        {DOCK.filter((id) => !M || id !== 'safari').map((id) => (
                          <button key={id} type="button" onClick={() => launch(id)} title={id === 'safari' ? 'Safari: navegador que sale en la pantalla del cine' : undefined} className="transition active:scale-90">
                            <AppIcon id={id} size={58} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* app abierta */}
                  {app && !locked && (
                    <div className="absolute inset-0 z-[50] overflow-hidden" style={{ background: app === 'camera' ? 'transparent' : '#000', animation: closing ? 'ip-close .26s ease-in forwards' : 'ip-open .34s cubic-bezier(.2,.9,.3,1)', transformOrigin: '50% 50%' }}>
                      {appView}
                    </div>
                  )}

                  {/* brillo */}
                  {data.brightness < 1 && <div className="pointer-events-none absolute inset-0 z-[95] bg-black" style={{ opacity: 1 - data.brightness }} />}
                  {flash && <div className="pointer-events-none absolute inset-0 z-[96] bg-white" style={{ animation: 'ip-close .22s ease-out forwards' }} />}
                  {toast && <div className="absolute left-1/2 top-[64px] z-[90] -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-4 py-2 text-[12px] backdrop-blur-xl">{toast}</div>}

                  {/* barra de inicio: en una app regresa al inicio; en el inicio guarda el teléfono */}
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => (app ? goHome() : setOpen(false))}
                      title={app ? 'Salir de la app (volver al inicio)' : 'Guardar el teléfono'}
                      className="group absolute bottom-0 left-1/2 z-[85] flex h-[22px] w-[160px] -translate-x-1/2 items-center justify-center"
                    >
                      <span className="h-[5px] w-[134px] rounded-full transition group-hover:w-[146px]" style={{ background: app === 'camera' ? '#fff' : 'rgba(255,255,255,.9)' }} />
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
