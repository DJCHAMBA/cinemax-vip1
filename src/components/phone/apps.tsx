// Apps del iPhone de CineMax VIP (todas funcionan)
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { phoneStore, WALLPAPERS, FRAMES, type PhoneData, type Note } from './phoneStore';
import { musicPlayer } from '../../audio/musicPlayer';
import { online, useOnline, type ChatMsg } from '../../online';

// los mensajes se guardan aunque cierres la app de Mensajes
const chatLog: ChatMsg[] = [];
online.onChat((m) => {
  chatLog.push(m);
  if (chatLog.length > 200) chatLog.shift();
});
import type { VideoSource } from '../../types/cinema';

const BLUE = '#0a84ff';
const SUB = '#8e8e93';
const CARD = '#1c1c1e';
const SEP = 'rgba(84,84,88,.55)';

export function usePhoneData(): PhoneData {
  const [d, setD] = useState(phoneStore.data);
  useEffect(() => phoneStore.subscribe(setD), []);
  return d;
}

// ---------- piezas comunes ----------
export function AppShell({ title, children, right, left, bg = '#000', large = true, style }: { title: string; children: ReactNode; right?: ReactNode; left?: ReactNode; bg?: string; large?: boolean; style?: CSSProperties }) {
  return (
    <div className="absolute inset-0 flex flex-col text-white" style={{ background: bg, paddingTop: 54, ...style }}>
      <div className="flex h-[40px] shrink-0 items-center justify-between px-4">
        <div className="min-w-[60px] text-[16px]" style={{ color: BLUE }}>{left}</div>
        {!large && <div className="truncate text-[16px] font-semibold">{title}</div>}
        <div className="flex min-w-[60px] justify-end text-[16px]" style={{ color: BLUE }}>{right}</div>
      </div>
      <div className="ip-scroll min-h-0 flex-1 overflow-y-auto pb-8">
        {large && <h1 className="px-4 pb-2 text-[32px] font-bold tracking-[-0.6px]">{title}</h1>}
        {children}
      </div>
    </div>
  );
}

function Group({ children, header }: { children: ReactNode; header?: string }) {
  return (
    <div className="mx-4 mb-6">
      {header && <div className="mb-1.5 px-4 text-[12px] uppercase tracking-wide" style={{ color: SUB }}>{header}</div>}
      <div className="overflow-hidden rounded-[11px]" style={{ background: CARD }}>{children}</div>
    </div>
  );
}

function Row({ icon, label, value, onClick, last, children }: { icon?: ReactNode; label: string; value?: ReactNode; onClick?: () => void; last?: boolean; children?: ReactNode }) {
  return (
    <div onClick={onClick} className={`flex min-h-[44px] items-center gap-3 pl-3 ${onClick ? 'cursor-pointer active:bg-white/10' : ''}`}>
      {icon}
      <div className="flex min-h-[44px] flex-1 items-center justify-between gap-2 pr-3" style={{ borderBottom: last ? 'none' : `0.5px solid ${SEP}` }}>
        <span className="text-[16px]">{label}</span>
        <span className="flex items-center gap-1.5 text-[15px]" style={{ color: SUB }}>
          {value}
          {children}
          {onClick && <svg width="8" height="13" viewBox="0 0 8 13"><path d="M1.5 1.5 6.5 6.5l-5 5" fill="none" stroke="#5a5a5f" strokeWidth="2" strokeLinecap="round" /></svg>}
        </span>
      </div>
    </div>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onChange(!on); }} className="relative h-[31px] w-[51px] rounded-full transition-colors" style={{ background: on ? '#30d158' : '#39393d' }}>
      <span className="absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-all" style={{ left: on ? 22 : 2 }} />
    </button>
  );
}

function SettingIcon({ bg, children }: { bg: string; children: ReactNode }) {
  return <span className="grid h-[29px] w-[29px] shrink-0 place-items-center rounded-[7px]" style={{ background: bg }}><svg width="18" height="18" viewBox="0 0 24 24" fill="#fff">{children}</svg></span>;
}

function Seg({ items, value, onChange }: { items: string[]; value: number; onChange: (i: number) => void }) {
  return (
    <div className="mx-4 mb-4 flex rounded-[9px] p-[2px]" style={{ background: '#2c2c2e' }}>
      {items.map((it, i) => (
        <button key={it} type="button" onClick={() => onChange(i)} className="flex-1 rounded-[7px] py-[6px] text-[13px] font-semibold" style={{ background: value === i ? '#636366' : 'transparent' }}>{it}</button>
      ))}
    </div>
  );
}

// ======================= RELOJ =======================
export function ClockApp() {
  const [tab, setTab] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 50);
    return () => window.clearInterval(t);
  }, []);
  // cronómetro
  const [swStart, setSwStart] = useState<number | null>(null);
  const [swAcc, setSwAcc] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const sw = swAcc + (swStart ? now - swStart : 0);
  // temporizador
  const [tmTotal, setTmTotal] = useState(300);
  const [tmEnd, setTmEnd] = useState<number | null>(null);
  const [tmLeftPaused, setTmLeftPaused] = useState<number | null>(null);
  const tmLeft = tmEnd ? Math.max(0, tmEnd - now) / 1000 : tmLeftPaused ?? tmTotal;
  const rang = useRef(false);
  useEffect(() => {
    if (tmEnd && now >= tmEnd && !rang.current) {
      rang.current = true;
      beep(5);
      setTmEnd(null);
      setTmLeftPaused(null);
    }
  }, [now, tmEnd]);

  const fmtSw = (ms: number) => {
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000), c = Math.floor((ms % 1000) / 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(c).padStart(2, '0')}`;
  };
  const cities: [string, string][] = [['Tijuana', 'America/Tijuana'], ['Ciudad de México', 'America/Mexico_City'], ['Nueva York', 'America/New_York'], ['Madrid', 'Europe/Madrid'], ['Tokio', 'Asia/Tokyo']];
  const titles = ['Reloj mundial', 'Cronómetro', 'Temporizador'];

  return (
    <div className="absolute inset-0 flex flex-col bg-black text-white" style={{ paddingTop: 54 }}>
      <div className="ip-scroll min-h-0 flex-1 overflow-y-auto">
        <h1 className="px-4 pb-3 pt-8 text-[32px] font-bold tracking-[-0.6px]">{titles[tab]}</h1>
        {tab === 0 && cities.map(([n, tz], i) => {
          const d = new Date(now);
          const time = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(d);
          const day = new Intl.DateTimeFormat('es-MX', { weekday: 'long', timeZone: tz }).format(d);
          return (
            <div key={n} className="mx-4 flex items-end justify-between py-3" style={{ borderBottom: i < cities.length - 1 ? `0.5px solid ${SEP}` : 'none' }}>
              <div><div className="text-[13px]" style={{ color: SUB }}>{day}</div><div className="text-[22px]">{n}</div></div>
              <div className="text-[48px] font-light tracking-tight">{time}</div>
            </div>
          );
        })}
        {tab === 1 && (
          <div className="px-4">
            <div className="py-10 text-center text-[68px] font-thin tabular-nums tracking-tight">{fmtSw(sw)}</div>
            <div className="flex justify-between">
              <button type="button" onClick={() => (swStart ? setLaps([sw, ...laps]) : (setSwAcc(0), setLaps([])))} className="grid h-[78px] w-[78px] place-items-center rounded-full text-[16px]" style={{ background: '#333', boxShadow: '0 0 0 2px #000, 0 0 0 4px #333' }}>{swStart ? 'Vuelta' : 'Reiniciar'}</button>
              <button type="button" onClick={() => { if (swStart) { setSwAcc(sw); setSwStart(null); } else setSwStart(Date.now()); }} className="grid h-[78px] w-[78px] place-items-center rounded-full text-[16px]" style={{ background: swStart ? '#3a1210' : '#0f3a1a', color: swStart ? '#ff453a' : '#30d158', boxShadow: `0 0 0 2px #000, 0 0 0 4px ${swStart ? '#3a1210' : '#0f3a1a'}` }}>{swStart ? 'Detener' : 'Iniciar'}</button>
            </div>
            <div className="mt-6">
              {laps.map((l, i) => (
                <div key={i} className="flex justify-between py-2.5 text-[16px] tabular-nums" style={{ borderTop: `0.5px solid ${SEP}` }}><span>Vuelta {laps.length - i}</span><span>{fmtSw(l - (laps[i + 1] || 0))}</span></div>
              ))}
            </div>
          </div>
        )}
        {tab === 2 && (
          <div className="px-4">
            {!tmEnd && tmLeftPaused === null ? (
              <div className="flex justify-center gap-4 py-8">
                {[['h', 3600, 23], ['min', 60, 59], ['s', 1, 59]].map(([u, mul, max]) => {
                  const v = Math.floor((tmTotal / (mul as number)) % ((max as number) + 1));
                  return (
                    <div key={u as string} className="flex flex-col items-center gap-2">
                      <button type="button" onClick={() => setTmTotal(Math.max(0, tmTotal + (mul as number)))} className="text-[20px] text-white/60">▲</button>
                      <div className="text-[44px] font-light tabular-nums">{String(v).padStart(2, '0')}<span className="ml-1 text-[15px]">{u}</span></div>
                      <button type="button" onClick={() => setTmTotal(Math.max(0, tmTotal - (mul as number)))} className="text-[20px] text-white/60">▼</button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-[64px] font-thin tabular-nums">
                {`${Math.floor(tmLeft / 3600) ? Math.floor(tmLeft / 3600) + ':' : ''}${String(Math.floor((tmLeft % 3600) / 60)).padStart(2, '0')}:${String(Math.ceil(tmLeft % 60) % 60).padStart(2, '0')}`}
              </div>
            )}
            <div className="flex justify-between">
              <button type="button" onClick={() => { setTmEnd(null); setTmLeftPaused(null); }} className="grid h-[78px] w-[78px] place-items-center rounded-full text-[16px]" style={{ background: '#333', boxShadow: '0 0 0 2px #000, 0 0 0 4px #333' }}>Cancelar</button>
              <button
                type="button"
                onClick={() => {
                  rang.current = false;
                  if (tmEnd) { setTmLeftPaused(Math.max(0, tmEnd - Date.now()) / 1000); setTmEnd(null); }
                  else if (tmLeft > 0) { setTmEnd(Date.now() + tmLeft * 1000); setTmLeftPaused(null); }
                }}
                className="grid h-[78px] w-[78px] place-items-center rounded-full text-[16px]"
                style={{ background: tmEnd ? '#3a2a07' : '#0f3a1a', color: tmEnd ? '#ff9f0a' : '#30d158', boxShadow: `0 0 0 2px #000, 0 0 0 4px ${tmEnd ? '#3a2a07' : '#0f3a1a'}` }}
              >{tmEnd ? 'Pausa' : tmLeftPaused !== null ? 'Reanudar' : 'Iniciar'}</button>
            </div>
          </div>
        )}
      </div>
      <TabBar items={['Mundial', 'Cronómetro', 'Temporizador']} icons={['🌐', '⏱', '⏲']} value={tab} onChange={setTab} color="#ff9f0a" />
    </div>
  );
}

function TabBar({ items, icons, value, onChange, color = BLUE }: { items: string[]; icons: string[]; value: number; onChange: (i: number) => void; color?: string }) {
  return (
    <div className="flex shrink-0 justify-around border-t pb-6 pt-1.5" style={{ borderColor: SEP, background: 'rgba(22,22,24,.92)' }}>
      {items.map((it, i) => (
        <button key={it} type="button" onClick={() => onChange(i)} className="flex w-20 flex-col items-center gap-0.5 text-[10px] font-medium" style={{ color: value === i ? color : SUB }}>
          <span className="text-[20px] leading-none" style={{ filter: value === i ? 'none' : 'grayscale(1) brightness(.8)' }}>{icons[i]}</span>
          {it}
        </button>
      ))}
    </div>
  );
}

// sonidos simples (alarma, teclado)
let actx: AudioContext | null = null;
function ctx() {
  if (!actx) actx = new AudioContext();
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
export function beep(times = 1) {
  const c = ctx();
  for (let i = 0; i < times; i++) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = 880;
    o.type = 'sine';
    const t = c.currentTime + i * 0.45;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.02);
    g.gain.linearRampToValueAtTime(0, t + 0.3);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.32);
  }
}
function dtmf(key: string) {
  const rows: Record<string, number> = { '1': 697, '2': 697, '3': 697, '4': 770, '5': 770, '6': 770, '7': 852, '8': 852, '9': 852, '*': 941, '0': 941, '#': 941 };
  const cols: Record<string, number> = { '1': 1209, '4': 1209, '7': 1209, '*': 1209, '2': 1336, '5': 1336, '8': 1336, '0': 1336, '3': 1477, '6': 1477, '9': 1477, '#': 1477 };
  const c = ctx();
  const g = c.createGain();
  g.gain.value = 0.12;
  g.connect(c.destination);
  for (const f of [rows[key], cols[key]]) {
    const o = c.createOscillator();
    o.frequency.value = f;
    o.connect(g);
    o.start();
    o.stop(c.currentTime + 0.15);
  }
}

// ======================= CALENDARIO =======================
export function CalendarApp() {
  const today = new Date();
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const days = useMemo(() => {
    const first = (month.getDay() + 6) % 7; // lunes primero
    const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)];
  }, [month]);
  const name = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' }).format(month);
  const isToday = (d: number) => d === today.getDate() && month.getMonth() === today.getMonth() && month.getFullYear() === today.getFullYear();
  const holidays: Record<string, string> = { '1-1': 'Año Nuevo', '2-14': 'San Valentín', '9-16': 'Día de la Independencia', '11-2': 'Día de Muertos', '12-12': 'Día de la Virgen de Guadalupe', '12-24': 'Nochebuena', '12-25': 'Navidad', '12-31': 'Fin de año' };
  const list = Object.entries(holidays).filter(([k]) => Number(k.split('-')[0]) === month.getMonth() + 1);
  return (
    <AppShell title={name.replace(/^./, (c) => c.toUpperCase())} left={<button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹ Antes</button>} right={<button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>Después ›</button>}>
      <div className="grid grid-cols-7 px-3 text-center text-[11px]" style={{ color: SUB }}>{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <div key={i} className="py-1">{d}</div>)}</div>
      <div className="grid grid-cols-7 px-3 text-center">
        {days.map((d, i) => (
          <div key={i} className="flex h-[46px] items-center justify-center" style={{ borderTop: d ? `0.5px solid ${SEP}` : 'none' }}>
            {d && <span className="grid h-[32px] w-[32px] place-items-center rounded-full text-[18px]" style={{ background: isToday(d) ? '#ff453a' : 'transparent', fontWeight: isToday(d) ? 600 : 400, color: !isToday(d) && (i % 7) > 4 ? SUB : '#fff' }}>{d}</span>}
          </div>
        ))}
      </div>
      <div className="mt-4 px-4">
        <div className="mb-2 text-[13px] font-semibold uppercase" style={{ color: SUB }}>Días festivos</div>
        {list.length ? list.map(([k, v]) => (
          <div key={k} className="mb-2 flex items-center gap-3 rounded-[10px] p-3" style={{ background: CARD }}>
            <span className="h-8 w-1 rounded bg-[#ff453a]" />
            <div><div className="text-[15px]">{v}</div><div className="text-[12px]" style={{ color: SUB }}>{k.split('-')[1]} de {new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(month)} · Todo el día</div></div>
          </div>
        )) : <div className="text-[14px]" style={{ color: SUB }}>Sin eventos este mes</div>}
      </div>
    </AppShell>
  );
}

// ======================= NOTAS =======================
export function NotesApp() {
  const d = usePhoneData();
  const [editing, setEditing] = useState<string | null>(null);
  const note = d.notes.find((n) => n.id === editing);
  const save = (n: Note) => phoneStore.set({ notes: [n, ...d.notes.filter((x) => x.id !== n.id)] });
  const fmt = (t: number) => new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short' }).format(t);
  if (note) {
    return (
      <AppShell title="" large={false} left={<button type="button" onClick={() => { if (!note.text.trim()) phoneStore.set({ notes: d.notes.filter((x) => x.id !== note.id) }); setEditing(null); }}>‹ Notas</button>} right={<button type="button" onClick={() => { phoneStore.set({ notes: d.notes.filter((x) => x.id !== note.id) }); setEditing(null); }} style={{ color: '#ff453a' }}>Borrar</button>} style={{ background: '#000' }}>
        <div className="px-4 pb-2 text-center text-[12px]" style={{ color: SUB }}>{fmt(note.at)}</div>
        <textarea
          autoFocus
          value={note.text}
          onChange={(e) => save({ ...note, text: e.target.value, at: Date.now() })}
          placeholder="Escribe tu nota…"
          className="h-[calc(100%-30px)] min-h-[400px] w-full resize-none bg-transparent px-4 text-[17px] leading-relaxed outline-none"
          style={{ caretColor: '#ffd60a' }}
        />
      </AppShell>
    );
  }
  return (
    <AppShell title="Notas">
      <Group>
        {d.notes.length === 0 && <div className="p-4 text-center text-[15px]" style={{ color: SUB }}>Sin notas. Toca ✎ para crear una.</div>}
        {d.notes.map((n, i) => (
          <div key={n.id} onClick={() => setEditing(n.id)} className="cursor-pointer px-4 py-2.5 active:bg-white/10" style={{ borderBottom: i < d.notes.length - 1 ? `0.5px solid ${SEP}` : 'none' }}>
            <div className="truncate text-[16px] font-semibold">{n.text.split('\n')[0] || 'Nota nueva'}</div>
            <div className="truncate text-[14px]" style={{ color: SUB }}>{fmt(n.at)} &nbsp;{n.text.split('\n').slice(1).join(' ') || 'Sin texto adicional'}</div>
          </div>
        ))}
      </Group>
      <div className="flex items-center justify-between px-6 text-[13px]" style={{ color: SUB }}>
        <span />
        <span>{d.notes.length} {d.notes.length === 1 ? 'nota' : 'notas'}</span>
        <button type="button" title="Nueva nota" onClick={() => { const n = { id: String(Date.now()), text: '', at: Date.now() }; save(n); setEditing(n.id); }} className="text-[24px]" style={{ color: '#ffd60a' }}>✎</button>
      </div>
    </AppShell>
  );
}

// ======================= AJUSTES =======================
export function SettingsApp() {
  const d = usePhoneData();
  const [page, setPage] = useState<'main' | 'wall' | 'frame' | 'about'>('main');
  const [music, setMusic] = useState(musicPlayer.state);
  useEffect(() => musicPlayer.subscribe(setMusic), []);
  const [nav, setNav] = useState<{ adblock: boolean; blocked: number } | null>(null);
  useEffect(() => {
    fetch('/api/navegador/estado').then((r) => r.json()).then(setNav).catch(() => {});
  }, []);
  if (page === 'wall') {
    return (
      <AppShell title="Fondo de pantalla" large={false} left={<button type="button" onClick={() => setPage('main')}>‹ Ajustes</button>}>
        <div className="grid grid-cols-3 gap-3 p-4">
          {WALLPAPERS.map((w, i) => (
            <button key={i} type="button" onClick={() => phoneStore.set({ wallpaper: i })} className="aspect-[9/19] rounded-[14px]" style={{ background: w, outline: d.wallpaper === i ? `3px solid ${BLUE}` : 'none', outlineOffset: 2 }} />
          ))}
        </div>
      </AppShell>
    );
  }
  if (page === 'frame') {
    return (
      <AppShell title="Color del iPhone" large={false} left={<button type="button" onClick={() => setPage('main')}>‹ Ajustes</button>}>
        <Group>
          {FRAMES.map((f, i) => (
            <Row key={f.name} label={f.name} last={i === FRAMES.length - 1} onClick={() => phoneStore.set({ frame: i })} icon={<span className="h-[29px] w-[29px] rounded-full" style={{ background: f.bg }} />} value={d.frame === i ? <span style={{ color: BLUE }}>✓</span> : null} />
          ))}
        </Group>
      </AppShell>
    );
  }
  if (page === 'about') {
    return (
      <AppShell title="Información" large={false} left={<button type="button" onClick={() => setPage('main')}>‹ Ajustes</button>}>
        <Group>
          <Row label="Nombre" value={d.name} />
          <Row label="Versión de iOS" value="18.2" />
          <Row label="Nombre del modelo" value="iPhone 16 Pro" />
          <Row label="Capacidad" value="256 GB" />
          <Row label="App" value="CineMax VIP" last />
        </Group>
      </AppShell>
    );
  }
  return (
    <AppShell title="Ajustes" bg="#000">
      <Group>
        <Row label="Modo avión" icon={<SettingIcon bg="#ff9f0a"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" /></SettingIcon>}><Toggle on={false} onChange={() => {}} /></Row>
        <Row label="Wi-Fi" value="CineMax VIP" icon={<SettingIcon bg={BLUE}><path d="M12 6c3 0 5.7 1.2 7.8 3.1l1.5-1.5A13 13 0 0 0 12 4a13 13 0 0 0-9.3 3.6l1.5 1.5A11 11 0 0 1 12 6zm0 4.2c1.8 0 3.4.7 4.6 1.8l1.5-1.5a8.7 8.7 0 0 0-12.2 0l1.5 1.5a6.5 6.5 0 0 1 4.6-1.8zM12 20l3.1-3.1a4.4 4.4 0 0 0-6.2 0z" /></SettingIcon>} last />
      </Group>
      <Group>
        <Row label="Sonido de cine en música" icon={<SettingIcon bg="#ff2d55"><path d="M9 18V6l10-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm10-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z" /></SettingIcon>}><Toggle on={music.cinemaSound} onChange={(v) => musicPlayer.setCinemaSound(v)} /></Row>
        <div className="flex items-center gap-3 px-3 py-2.5" style={{ borderBottom: `0.5px solid ${SEP}` }}>
          <span className="text-[13px]" style={{ color: SUB }}>🔈</span>
          <input type="range" min={0} max={2} step={0.02} value={music.volume} onChange={(e) => musicPlayer.setVolume(Number(e.target.value))} className="flex-1 accent-white" />
          <span className="w-10 text-right text-[12px]" style={{ color: SUB }}>{Math.round(music.volume * 100)}%</span>
        </div>
        <Row label="Bloquear anuncios" icon={<SettingIcon bg="#30d158"><path d="M12 2 4 5v6c0 5.5 3.4 9.7 8 11 4.6-1.3 8-5.5 8-11V5z" /></SettingIcon>} value={nav?.adblock ? `${nav.blocked}` : ''} last>
          <Toggle on={!!nav?.adblock} onChange={(v) => fetch('/api/navegador/bloqueador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: v }) }).then((r) => r.json()).then(setNav).catch(() => {})} />
        </Row>
      </Group>
      <Group>
        <Row label="Fondo de pantalla" onClick={() => setPage('wall')} icon={<SettingIcon bg="#32ade6"><circle cx="12" cy="12" r="5" /></SettingIcon>} />
        <Row label="Color del iPhone" value={FRAMES[d.frame]?.name} onClick={() => setPage('frame')} icon={<SettingIcon bg="#8e8e93"><rect x="7" y="2" width="10" height="20" rx="3" /></SettingIcon>} />
        <div className="flex items-center gap-3 px-3 py-2.5" style={{ borderBottom: `0.5px solid ${SEP}` }}>
          <SettingIcon bg="#0a84ff"><circle cx="12" cy="12" r="4" /></SettingIcon>
          <span className="text-[13px]" style={{ color: SUB }}>☀︎</span>
          <input type="range" min={0.35} max={1} step={0.01} value={d.brightness} onChange={(e) => phoneStore.set({ brightness: Number(e.target.value) })} className="flex-1 accent-white" />
          <span className="text-[17px]" style={{ color: SUB }}>☀︎</span>
        </div>
        <Row label="Texto en negritas" icon={<SettingIcon bg="#5e5ce6"><text x="5" y="18" fontSize="15" fontWeight="900" fill="#fff">B</text></SettingIcon>} last><Toggle on={d.boldText} onChange={(v) => phoneStore.set({ boldText: v })} /></Row>
      </Group>
      <Group>
        <Row label="Información" onClick={() => setPage('about')} icon={<SettingIcon bg="#8e8e93"><circle cx="12" cy="12" r="9" fill="none" stroke="#fff" strokeWidth="2" /><rect x="11" y="10" width="2" height="7" /><circle cx="12" cy="7.5" r="1.2" /></SettingIcon>} last />
      </Group>
    </AppShell>
  );
}

// ======================= CLIMA =======================
const WMO: Record<number, [string, string]> = {
  0: ['Despejado', '☀️'], 1: ['Mayormente despejado', '🌤'], 2: ['Parcialmente nublado', '⛅️'], 3: ['Nublado', '☁️'], 45: ['Niebla', '🌫'], 48: ['Niebla', '🌫'],
  51: ['Llovizna', '🌦'], 53: ['Llovizna', '🌦'], 55: ['Llovizna', '🌦'], 61: ['Lluvia ligera', '🌧'], 63: ['Lluvia', '🌧'], 65: ['Lluvia fuerte', '🌧'],
  71: ['Nieve', '🌨'], 73: ['Nieve', '🌨'], 75: ['Nieve fuerte', '❄️'], 80: ['Chubascos', '🌦'], 81: ['Chubascos', '🌧'], 82: ['Chubascos fuertes', '⛈'], 95: ['Tormenta', '⛈'], 96: ['Tormenta', '⛈'], 99: ['Tormenta', '⛈'],
};
type Wx = { current: { temperature_2m: number; weather_code: number; apparent_temperature: number; relative_humidity_2m: number; wind_speed_10m: number; is_day: number }; hourly: { time: string[]; temperature_2m: number[]; weather_code: number[] }; daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] } };

export function WeatherApp() {
  const d = usePhoneData();
  const [wx, setWx] = useState<Wx | null>(null);
  const [err, setErr] = useState('');
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }[]>([]);
  useEffect(() => {
    setWx(null);
    setErr('');
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${d.city.lat}&longitude=${d.city.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7`)
      .then((r) => r.json())
      .then((j) => (j.current ? setWx(j) : setErr('No se pudo cargar el clima')))
      .catch(() => setErr('Sin conexión a internet'));
  }, [d.city.lat, d.city.lon]);
  useEffect(() => {
    if (q.trim().length < 2) return setFound([]);
    const t = window.setTimeout(() => {
      fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=es`).then((r) => r.json()).then((j) => setFound(j.results || [])).catch(() => {});
    }, 300);
    return () => window.clearTimeout(t);
  }, [q]);
  const code = wx?.current.weather_code ?? 0;
  const day = wx?.current.is_day ?? 1;
  const bg = code >= 61 ? 'linear-gradient(180deg,#3d4a5c,#1d2430)' : day ? 'linear-gradient(180deg,#2f7fd6,#6db6f2)' : 'linear-gradient(180deg,#0b1430,#26365e)';

  if (search) {
    return (
      <AppShell title="Clima" large right={<button type="button" onClick={() => setSearch(false)}>Listo</button>}>
        <div className="mx-4 mb-3 flex items-center gap-2 rounded-[10px] px-3 py-2" style={{ background: CARD }}>
          <span style={{ color: SUB }}>⌕</span>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca una ciudad" className="flex-1 bg-transparent text-[16px] outline-none" />
        </div>
        <Group>
          {found.map((c, i) => (
            <Row key={i} label={`${c.name}`} value={[c.admin1, c.country].filter(Boolean).join(', ')} last={i === found.length - 1} onClick={() => { phoneStore.set({ city: { name: c.name, lat: c.latitude, lon: c.longitude } }); setSearch(false); setQ(''); }} />
          ))}
          {!found.length && <div className="p-4 text-[14px]" style={{ color: SUB }}>Escribe el nombre de tu ciudad</div>}
        </Group>
      </AppShell>
    );
  }
  const nowIdx = wx ? Math.max(0, wx.hourly.time.findIndex((t) => new Date(t).getTime() > Date.now()) - 1) : 0;
  return (
    <div className="ip-scroll absolute inset-0 overflow-y-auto text-white" style={{ background: bg, paddingTop: 54 }}>
      <div className="flex justify-end px-4"><button type="button" onClick={() => setSearch(true)} className="text-[22px]" title="Buscar ciudad">☰</button></div>
      {err && <div className="p-10 text-center">{err}</div>}
      {!wx && !err && <div className="p-10 text-center text-white/70">Cargando…</div>}
      {wx && (
        <>
          <div className="pt-2 text-center">
            <div className="text-[30px]">{d.city.name}</div>
            <div className="text-[90px] font-thin leading-none">{Math.round(wx.current.temperature_2m)}°</div>
            <div className="text-[18px] text-white/85">{WMO[code]?.[0]}</div>
            <div className="text-[17px]">Máx.: {Math.round(wx.daily.temperature_2m_max[0])}°  Mín.: {Math.round(wx.daily.temperature_2m_min[0])}°</div>
          </div>
          <div className="mx-4 mt-6 rounded-[16px] bg-black/15 p-3 backdrop-blur">
            <div className="mb-2 border-b border-white/20 pb-2 text-[12px] uppercase text-white/70">Pronóstico por hora</div>
            <div className="ip-scroll flex gap-5 overflow-x-auto">
              {wx.hourly.time.slice(nowIdx, nowIdx + 24).map((t, i) => (
                <div key={t} className="flex shrink-0 flex-col items-center gap-2 text-[15px]">
                  <span className="text-[13px]">{i === 0 ? 'Ahora' : new Date(t).getHours()}</span>
                  <span className="text-[22px]">{WMO[wx.hourly.weather_code[nowIdx + i]]?.[1]}</span>
                  <span>{Math.round(wx.hourly.temperature_2m[nowIdx + i])}°</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mx-4 mt-3 rounded-[16px] bg-black/15 p-3 backdrop-blur">
            <div className="mb-1 border-b border-white/20 pb-2 text-[12px] uppercase text-white/70">Pronóstico de 7 días</div>
            {wx.daily.time.map((t, i) => (
              <div key={t} className="flex items-center justify-between py-2 text-[17px]" style={{ borderTop: i ? '0.5px solid rgba(255,255,255,.2)' : 'none' }}>
                <span className="w-16">{i === 0 ? 'Hoy' : new Intl.DateTimeFormat('es-MX', { weekday: 'short' }).format(new Date(t + 'T12:00'))}</span>
                <span className="text-[20px]">{WMO[wx.daily.weather_code[i]]?.[1]}</span>
                <span className="w-24 text-right"><span className="text-white/60">{Math.round(wx.daily.temperature_2m_min[i])}°</span>  {Math.round(wx.daily.temperature_2m_max[i])}°</span>
              </div>
            ))}
          </div>
          <div className="mx-4 my-3 grid grid-cols-2 gap-3 pb-10">
            {[['Sensación', `${Math.round(wx.current.apparent_temperature)}°`], ['Humedad', `${wx.current.relative_humidity_2m}%`], ['Viento', `${Math.round(wx.current.wind_speed_10m)} km/h`], ['Ciudad', d.city.name]].map(([k, v]) => (
              <div key={k} className="rounded-[16px] bg-black/15 p-3 backdrop-blur"><div className="text-[12px] uppercase text-white/70">{k}</div><div className="mt-1 text-[26px]">{v}</div></div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ======================= FOTOS =======================
export function PhotosApp() {
  const [fotos, setFotos] = useState<{ name: string; t: number }[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = () => fetch('/api/telefono/fotos').then((r) => r.json()).then((d) => setFotos(d.fotos || [])).catch(() => setFotos([]));
  useEffect(() => {
    load();
  }, []);
  if (open) {
    return (
      <div className="absolute inset-0 flex flex-col bg-black text-white" style={{ paddingTop: 54 }}>
        <div className="flex h-[44px] items-center justify-between px-4 text-[16px]" style={{ color: BLUE }}>
          <button type="button" onClick={() => setOpen(null)}>‹ Fotos</button>
          <button type="button" style={{ color: '#ff453a' }} onClick={() => fetch(`/api/telefono/fotos/${open}`, { method: 'DELETE' }).then(() => { setOpen(null); load(); })}>Eliminar</button>
        </div>
        <div className="grid flex-1 place-items-center"><img src={`/api/telefono/fotos/${open}`} alt="" className="max-h-full max-w-full" /></div>
      </div>
    );
  }
  return (
    <AppShell title="Fotos">
      <div className="px-4 pb-2 text-[13px]" style={{ color: SUB }}>{fotos ? `${fotos.length} fotos · tomadas con la Cámara del cine` : 'Cargando…'}</div>
      {fotos && !fotos.length && <div className="px-6 py-16 text-center text-[15px]" style={{ color: SUB }}>Todavía no hay fotos. Abre la Cámara y toma una foto del cine.</div>}
      <div className="grid grid-cols-3 gap-[2px]">
        {fotos?.map((f) => (
          <button key={f.name} type="button" onClick={() => setOpen(f.name)} className="aspect-square overflow-hidden bg-[#111]">
            <img src={`/api/telefono/fotos/${f.name}`} alt="" loading="lazy" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
    </AppShell>
  );
}

// ======================= CÁMARA =======================
// el visor es transparente: se ve el cine a través del teléfono
export function CameraApp({ onShoot, lastPhoto, onOpenPhotos }: { onShoot: () => void; lastPhoto: string | null; onOpenPhotos: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col text-white" style={{ background: 'transparent' }}>
      <div className="flex h-[96px] shrink-0 items-end justify-center bg-black pb-2 text-[12px] font-semibold text-[#ffd60a]">⚡︎ AUTO</div>
      <div data-visor="1" className="relative flex-1" style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' }}>
        <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.18) 1px,transparent 1px)', backgroundSize: '33.33% 33.33%', backgroundPosition: '-1px -1px' }} />
      </div>
      <div className="flex shrink-0 flex-col items-center bg-black pb-8 pt-3">
        <div className="mb-3 flex gap-5 text-[13px] font-semibold"><span className="text-white/50">VIDEO</span><span className="text-[#ffd60a]">FOTO</span><span className="text-white/50">RETRATO</span></div>
        <div className="flex w-full items-center justify-between px-8">
          <button type="button" onClick={onOpenPhotos} className="h-[46px] w-[46px] overflow-hidden rounded-[8px] bg-[#222]">{lastPhoto && <img src={`/api/telefono/fotos/${lastPhoto}`} alt="" className="h-full w-full object-cover" />}</button>
          <button type="button" onClick={onShoot} title="Tomar foto" className="grid h-[74px] w-[74px] place-items-center rounded-full border-[4px] border-white transition active:scale-90"><span className="h-[60px] w-[60px] rounded-full bg-white" /></button>
          <span className="grid h-[46px] w-[46px] place-items-center rounded-full bg-white/15 text-[20px]">⟲</span>
        </div>
      </div>
    </div>
  );
}

// ======================= MENSAJES =======================
export function MessagesApp() {
  const snap = useOnline();
  const [msgs, setMsgs] = useState<ChatMsg[]>(chatLog);
  const [text, setText] = useState('');
  const [chat, setChat] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => online.onChat(() => setMsgs([...chatLog])), []);
  useEffect(() => {
    box.current?.scrollTo({ top: 1e6 });
  }, [msgs, chat]);
  const connected = snap?.status === 'connected';
  const me = snap?.me?.id;
  const friends = snap?.peers?.map((p) => p.name).join(', ') || '';
  if (!chat) {
    return (
      <AppShell title="Mensajes">
        <div className="mx-4 mb-3 flex items-center gap-2 rounded-[10px] px-3 py-[7px] text-[16px]" style={{ background: CARD, color: SUB }}>⌕ Buscar</div>
        <div onClick={() => setChat(true)} className="flex cursor-pointer items-center gap-3 px-4 py-2 active:bg-white/10">
          <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#a1a1a6] to-[#6e6e73] text-[18px] font-semibold">{(friends[0] || 'C').toUpperCase()}</span>
          <div className="min-w-0 flex-1" style={{ borderBottom: `0.5px solid ${SEP}`, paddingBottom: 10 }}>
            <div className="flex justify-between"><span className="text-[16px] font-semibold">{connected ? friends || 'Sala online' : 'Sala online'}</span><span className="text-[13px]" style={{ color: SUB }}>{msgs.length ? new Intl.DateTimeFormat('es-MX', { timeStyle: 'short' }).format(msgs[msgs.length - 1].at) : ''}</span></div>
            <div className="truncate text-[14px]" style={{ color: SUB }}>{msgs.length ? msgs[msgs.length - 1].text : connected ? 'Escríbele a tu compa que está en el cine' : 'Entra al modo online para chatear con tu compa'}</div>
          </div>
        </div>
      </AppShell>
    );
  }
  const send = () => {
    const t = text.trim();
    if (!t) return;
    if (online.sendChat(t)) setText('');
  };
  return (
    <div className="absolute inset-0 flex flex-col bg-black text-white" style={{ paddingTop: 54 }}>
      <div className="flex shrink-0 flex-col items-center border-b pb-2" style={{ borderColor: SEP, background: 'rgba(22,22,24,.9)' }}>
        <button type="button" onClick={() => setChat(false)} className="absolute left-3 mt-2 text-[17px]" style={{ color: BLUE }}>‹</button>
        <span className="grid h-[40px] w-[40px] place-items-center rounded-full bg-gradient-to-b from-[#a1a1a6] to-[#6e6e73] font-semibold">{(friends[0] || 'C').toUpperCase()}</span>
        <span className="mt-1 text-[12px]">{connected ? friends || 'Sala online' : 'Sin conexión'}</span>
      </div>
      <div ref={box} className="ip-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-3">
        {!connected && <div className="mx-auto mt-6 max-w-[240px] text-center text-[13px]" style={{ color: SUB }}>Para mandar mensajes, conéctate con tu compa en el modo online del cine (Radmin VPN).</div>}
        {msgs.map((m, i) => {
          const mine = m.from?.id === me;
          return (
            <div key={i} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              {!mine && (i === 0 || msgs[i - 1].from?.id !== m.from?.id) && <span className="ml-2 text-[11px]" style={{ color: SUB }}>{m.from?.name}</span>}
              <span className="max-w-[75%] whitespace-pre-wrap break-words rounded-[18px] px-3 py-[7px] text-[16px]" style={{ background: mine ? BLUE : '#262628' }}>{m.text}</span>
            </div>
          );
        })}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex shrink-0 items-center gap-2 px-3 pb-7 pt-2">
        <input value={text} onChange={(e) => setText(e.target.value)} disabled={!connected} placeholder={connected ? 'iMessage' : 'Sin conexión'} className="h-[36px] flex-1 rounded-full border bg-transparent px-4 text-[16px] outline-none" style={{ borderColor: '#3a3a3c' }} />
        <button type="submit" disabled={!connected || !text.trim()} className="grid h-[30px] w-[30px] place-items-center rounded-full text-[16px] font-bold disabled:opacity-30" style={{ background: BLUE }}>↑</button>
      </form>
    </div>
  );
}

// ======================= TELÉFONO =======================
export function DialerApp() {
  const d = usePhoneData();
  const [num, setNum] = useState('');
  const [tab, setTab] = useState(1);
  const [call, setCall] = useState<{ num: string; start: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!call) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    // tono de llamada
    const c = ctx();
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(c.destination);
    const o1 = c.createOscillator();
    const o2 = c.createOscillator();
    o1.frequency.value = 440;
    o2.frequency.value = 480;
    o1.connect(g);
    o2.connect(g);
    o1.start();
    o2.start();
    for (let i = 0; i < 8; i++) {
      g.gain.setValueAtTime(0.08, c.currentTime + i * 6);
      g.gain.setValueAtTime(0, c.currentTime + i * 6 + 2);
    }
    return () => {
      window.clearInterval(t);
      o1.stop();
      o2.stop();
    };
  }, [call]);
  const keys: [string, string][] = [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', '']];
  const dial = (n: string) => {
    if (!n) return;
    phoneStore.set({ calls: [{ num: n, at: Date.now() }, ...d.calls].slice(0, 40) });
    setCall({ num: n, start: Date.now() });
  };
  if (call) {
    const secs = Math.floor((now - call.start) / 1000);
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-between bg-gradient-to-b from-[#3a3a3c] to-[#1c1c1e] pb-16 text-white" style={{ paddingTop: 110 }}>
        <div className="text-center">
          <div className="text-[34px]">{call.num}</div>
          <div className="mt-1 text-[17px] text-white/70">{secs < 30 ? 'llamando…' : 'Sin respuesta'}</div>
        </div>
        <div className="grid grid-cols-3 gap-x-7 gap-y-5 text-[12px]">
          {['silenciar', 'teclado', 'altavoz', 'agregar', 'FaceTime', 'contactos'].map((b) => (
            <div key={b} className="flex flex-col items-center gap-1.5"><span className="h-[70px] w-[70px] rounded-full bg-white/15" /><span>{b}</span></div>
          ))}
        </div>
        <button type="button" onClick={() => setCall(null)} className="grid h-[72px] w-[72px] place-items-center rounded-full bg-[#ff3b30] text-[28px]" title="Colgar">
          <svg width="34" height="34" viewBox="0 0 24 24"><path d="M12 9c-3 0-6 .8-8.4 2.4-.7.4-.9 1.3-.5 2l1.4 2.2c.4.6 1.2.8 1.8.5l2.5-1.2c.5-.3.8-.8.8-1.4V12c1.6-.5 3.2-.5 4.8 0v1.5c0 .6.3 1.1.8 1.4l2.5 1.2c.6.3 1.4.1 1.8-.5l1.4-2.2c.4-.7.2-1.6-.5-2C18 9.8 15 9 12 9z" fill="#fff" /></svg>
        </button>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 flex flex-col bg-black text-white" style={{ paddingTop: 54 }}>
      <div className="ip-scroll min-h-0 flex-1 overflow-y-auto">
        {tab === 0 ? (
          <>
            <h1 className="px-4 pb-2 pt-8 text-[32px] font-bold">Recientes</h1>
            {d.calls.length === 0 && <div className="p-8 text-center" style={{ color: SUB }}>Sin llamadas recientes</div>}
            {d.calls.map((c, i) => (
              <div key={i} onClick={() => dial(c.num)} className="mx-4 flex cursor-pointer justify-between py-2.5" style={{ borderBottom: `0.5px solid ${SEP}` }}>
                <span className="text-[17px]">{c.num}</span>
                <span className="text-[14px]" style={{ color: SUB }}>{new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short' }).format(c.at)}</span>
              </div>
            ))}
          </>
        ) : (
          <div className="flex flex-col items-center pt-10">
            <div className="h-[48px] text-[36px] tracking-wide">{num}</div>
            <div className="mt-6 grid grid-cols-3 gap-x-6 gap-y-4">
              {keys.map(([k, l]) => (
                <button key={k} type="button" onClick={() => { dtmf(k); setNum((n) => (n + k).slice(0, 15)); }} className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-[#333] active:bg-[#666]">
                  <span className="text-[32px] leading-none">{k}</span>
                  {l && <span className="text-[9px] font-bold tracking-[2px]">{l}</span>}
                </button>
              ))}
              <span />
              <button type="button" onClick={() => dial(num)} className="grid h-[76px] w-[76px] place-items-center rounded-full bg-[#30d158]" title="Llamar">
                <svg width="32" height="32" viewBox="0 0 24 24"><path d="M6.6 3.3c.6-.4 1.4-.3 1.9.3l1.7 2.3c.4.6.3 1.3-.2 1.8L9 8.7c.7 1.7 2.3 3.4 4.1 4.1l1-1c.5-.5 1.2-.6 1.8-.2l2.3 1.7c.6.4.7 1.3.3 1.9l-1.2 1.5c-.5.7-1.4 1-2.2.8C10.3 16.3 6.7 12.7 5.5 8c-.2-.8.1-1.7.8-2.2z" fill="#fff" /></svg>
              </button>
              {num ? <button type="button" onClick={() => setNum(num.slice(0, -1))} className="text-[22px] text-white/70">⌫</button> : <span />}
            </div>
          </div>
        )}
      </div>
      <TabBar items={['Recientes', 'Teclado']} icons={['🕘', '⌗']} value={tab} onChange={setTab} />
    </div>
  );
}

// ======================= YOUTUBE =======================
type YtItem = { id: string; title: string; channel: string; duration: string; views: string; ago: string; thumbnail: string };
export function YouTubeApp({ onChoose }: { onChoose: (s: VideoSource) => void }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<YtItem[] | null>(null);
  const [toast, setToast] = useState('');
  const search = (text: string) => {
    setItems(null);
    fetch(`/api/telefono/youtube?q=${encodeURIComponent(text)}`).then((r) => r.json()).then((d) => setItems(d.items || [])).catch(() => setItems([]));
  };
  useEffect(() => {
    search('');
  }, []);
  return (
    <div className="absolute inset-0 flex flex-col bg-[#0f0f0f] text-white" style={{ paddingTop: 54 }}>
      <form onSubmit={(e) => { e.preventDefault(); search(q); }} className="flex shrink-0 items-center gap-2 px-3 pb-2">
        <svg width="30" height="21" viewBox="0 0 30 21"><rect width="30" height="21" rx="6" fill="#ff0033" /><path d="M12 6v9l8-4.5z" fill="#fff" /></svg>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en YouTube" className="h-[34px] flex-1 rounded-full bg-[#272727] px-4 text-[15px] outline-none" />
      </form>
      <div className="ip-scroll min-h-0 flex-1 overflow-y-auto pb-8">
        {!items && <div className="p-10 text-center text-white/60">Cargando…</div>}
        {items && !items.length && <div className="p-10 text-center text-white/60">Sin resultados</div>}
        {items?.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => {
              musicPlayer.pause();
              onChoose({ kind: 'youtube', url: v.id, label: v.title } as VideoSource);
              setToast('Puesto en la pantalla de la sala');
              window.setTimeout(() => setToast(''), 2000);
            }}
            className="mb-3 block w-full text-left"
          >
            <div className="relative aspect-video w-full bg-[#222]">
              <img src={v.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" />
              <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1 text-[11px] font-semibold">{v.duration}</span>
            </div>
            <div className="px-3 pt-2">
              <div className="line-clamp-2 text-[14px] font-medium leading-snug">{v.title}</div>
              <div className="mt-0.5 text-[12px] text-white/60">{[v.channel, v.views, v.ago].filter(Boolean).join(' · ')}</div>
            </div>
          </button>
        ))}
      </div>
      {toast && <div className="absolute bottom-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-4 py-2 text-[13px] font-medium text-black">{toast}</div>}
    </div>
  );
}
