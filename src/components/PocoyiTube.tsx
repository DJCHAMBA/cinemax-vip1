// PocoyiTUBE Music — diseño "Mornye" (estilo Apple Music con vidrio líquido) dentro del teléfono.
// La música suena con el sonido de cine (ver audio/musicPlayer.ts).
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as RMouseEvent, type ReactNode } from 'react';
import { musicPlayer, type MusicItem, type MusicState } from '../audio/musicPlayer';

// ---------- colores del diseño ----------
const C = {
  bg: '#000000',
  surface: '#0D0D0F',
  card: '#1C1C1E',
  outline: '#2C2C2E',
  text: '#FFFFFF',
  sub: '#8E8E93',
  red: '#FF453A',
  aqua: '#7ED6E8',
};
const FONT = '-apple-system, "SF Pro Display", "SF Pro Text", "Segoe UI Variable Display", "Segoe UI", Roboto, sans-serif';
const glass: CSSProperties = {
  background: 'rgba(30,30,34,0.36)',
  backdropFilter: 'blur(26px) saturate(180%)',
  WebkitBackdropFilter: 'blur(26px) saturate(180%)',
  border: '0.5px solid rgba(255,255,255,0.14)',
  boxShadow: '0 10px 30px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.10)',
};

// ---------- íconos (estilo SF Symbols) ----------
type IconName =
  | 'home' | 'library' | 'search' | 'play' | 'pause' | 'next' | 'prev' | 'star' | 'starFill' | 'more' | 'shuffle' | 'repeat' | 'repeat1'
  | 'lyrics' | 'queue' | 'back' | 'down' | 'right' | 'close' | 'volLow' | 'volHigh' | 'clock' | 'trash' | 'tv' | 'cine' | 'note' | 'person'
  | 'playNext' | 'addQueue' | 'disc' | 'explicit';
function I({ n, s = 22, c = 'currentColor', style }: { n: IconName; s?: number; c?: string; style?: CSSProperties }) {
  const p = { fill: 'none', stroke: c, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const f = { fill: c };
  let d: ReactNode;
  switch (n) {
    case 'home': d = <><path {...p} d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></>; break;
    case 'library': d = <><rect {...p} x="4" y="7" width="16" height="13" rx="2.5"/><path {...p} d="M6.5 4h11"/><path {...f} d="M10 11.2v5.6l4.6-2.8z"/></>; break;
    case 'search': d = <><circle {...p} cx="10.5" cy="10.5" r="6"/><path {...p} d="m15 15 5 5"/></>; break;
    case 'play': d = <path {...f} d="M7 4.6v14.8c0 .8.9 1.3 1.6.9l12-7.4a1 1 0 0 0 0-1.8l-12-7.4C7.9 3.3 7 3.8 7 4.6z"/>; break;
    case 'pause': d = <><rect {...f} x="6" y="4" width="4.2" height="16" rx="1.2"/><rect {...f} x="13.8" y="4" width="4.2" height="16" rx="1.2"/></>; break;
    case 'next': d = <><path {...f} d="M2.5 6.2v11.6c0 .7.8 1.1 1.4.7l8.4-5.8a.9.9 0 0 0 0-1.4L3.9 5.5c-.6-.4-1.4 0-1.4.7z"/><path {...f} d="M12 6.2v11.6c0 .7.8 1.1 1.4.7l8.4-5.8a.9.9 0 0 0 0-1.4l-8.4-5.8c-.6-.4-1.4 0-1.4.7z"/></>; break;
    case 'prev': d = <g transform="matrix(-1 0 0 1 24 0)"><path {...f} d="M2.5 6.2v11.6c0 .7.8 1.1 1.4.7l8.4-5.8a.9.9 0 0 0 0-1.4L3.9 5.5c-.6-.4-1.4 0-1.4.7z"/><path {...f} d="M12 6.2v11.6c0 .7.8 1.1 1.4.7l8.4-5.8a.9.9 0 0 0 0-1.4l-8.4-5.8c-.6-.4-1.4 0-1.4.7z"/></g>; break;
    case 'star': d = <path {...p} d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>; break;
    case 'starFill': d = <path {...f} stroke={c} strokeWidth={2} strokeLinejoin="round" d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>; break;
    case 'more': d = <><circle {...f} cx="5.5" cy="12" r="1.8"/><circle {...f} cx="12" cy="12" r="1.8"/><circle {...f} cx="18.5" cy="12" r="1.8"/></>; break;
    case 'shuffle': d = <><path {...p} d="M3 7h3.5c2 0 3.2 1 4.3 2.7l2.4 4.6c1 1.7 2.3 2.7 4.3 2.7H21"/><path {...p} d="M3 17h3.5c1.4 0 2.4-.5 3.2-1.4M13.4 8.4c.8-.9 1.9-1.4 3.2-1.4H21"/><path {...p} d="m18.5 4.5 2.5 2.5-2.5 2.5M18.5 14.5l2.5 2.5-2.5 2.5"/></>; break;
    case 'repeat': d = <><path {...p} d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20"/><path {...p} d="m17 3 3 3-3 3"/><path {...p} d="M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4"/><path {...p} d="m7 21-3-3 3-3"/></>; break;
    case 'repeat1': d = <><path {...p} d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20"/><path {...p} d="m17 3 3 3-3 3"/><path {...p} d="M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4"/><path {...p} d="m7 21-3-3 3-3"/><path {...p} strokeWidth={1.8} d="M11.2 10.6 12.6 9.6v5"/></>; break;
    case 'lyrics': d = <><path {...p} d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z"/><path {...f} d="M8.3 7.5h2.6v2.3c0 1.4-.6 2.3-1.9 2.7l-.4-.8c.6-.3.9-.7.9-1.3H8.3zm4.8 0h2.6v2.3c0 1.4-.6 2.3-1.9 2.7l-.4-.8c.6-.3.9-.7.9-1.3h-1.2z"/></>; break;
    case 'queue': d = <><path {...p} d="M4 6h12M4 11h12M4 16h7"/><circle {...f} cx="17.5" cy="17" r="2.5"/><path {...p} d="M20 17V9l2-.8"/></>; break;
    case 'back': d = <path {...p} strokeWidth={2.4} d="M15 4.5 7.5 12l7.5 7.5"/>; break;
    case 'down': d = <path {...p} strokeWidth={2.4} d="m5 9 7 6 7-6"/>; break;
    case 'right': d = <path {...p} strokeWidth={2.4} d="m9 5 7 7-7 7"/>; break;
    case 'close': d = <path {...p} strokeWidth={2.4} d="M6 6l12 12M18 6 6 18"/>; break;
    case 'volLow': d = <><path {...f} d="M3 9.5v5h3.5L11 19V5L6.5 9.5z"/><path {...p} d="M14.5 9.5a3.5 3.5 0 0 1 0 5"/></>; break;
    case 'volHigh': d = <><path {...f} d="M3 9.5v5h3.5L11 19V5L6.5 9.5z"/><path {...p} d="M14.5 9.5a3.5 3.5 0 0 1 0 5M17 7a7 7 0 0 1 0 10"/></>; break;
    case 'clock': d = <><circle {...p} cx="12" cy="12" r="8.5"/><path {...p} d="M12 7.5V12l3 2"/></>; break;
    case 'trash': d = <><path {...p} d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13h9l1-13"/></>; break;
    case 'tv': d = <><rect {...p} x="3" y="5" width="18" height="12" rx="2"/><path {...p} d="M8 21h8M12 17v4"/></>; break;
    case 'cine': d = <><rect {...p} x="3" y="4" width="7" height="16" rx="2"/><circle {...p} cx="6.5" cy="14.5" r="2.3"/><circle {...f} cx="6.5" cy="8" r="1.2"/><rect {...p} x="14" y="4" width="7" height="16" rx="2"/><circle {...p} cx="17.5" cy="14.5" r="2.3"/><circle {...f} cx="17.5" cy="8" r="1.2"/></>; break;
    case 'note': d = <><path {...p} d="M9 17.5V6l10-2v11.5"/><circle {...f} cx="6.5" cy="17.5" r="2.7"/><circle {...f} cx="16.5" cy="15.5" r="2.7"/></>; break;
    case 'person': d = <><circle {...p} cx="12" cy="8.5" r="3.8"/><path {...p} d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"/></>; break;
    case 'playNext': d = <><path {...p} d="M4 6h10M4 11h10M4 16h6"/><path {...f} d="M14 13v7l6-3.5z"/></>; break;
    case 'addQueue': d = <><path {...p} d="M4 6h10M4 11h10M4 16h6M17 13v7M13.5 16.5h7"/></>; break;
    case 'disc': d = <><circle {...p} cx="12" cy="12" r="8.5"/><circle {...p} cx="12" cy="12" r="2.2"/></>; break;
    case 'explicit': d = <><rect {...f} x="3" y="3" width="18" height="18" rx="3"/><path fill="none" stroke="#000" strokeWidth={2.4} strokeLinecap="round" d="M15 7.5H9.5v9H15M9.5 12H14"/></>; break;
  }
  return <svg width={s} height={s} viewBox="0 0 24 24" style={{ flexShrink: 0, display: 'block', ...style }}>{d}</svg>;
}

// ---------- utilidades ----------
const fmt = (t: number) => {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};
async function api<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d && d.error) || 'Sin conexión');
  return d as T;
}
const isTrack = (i: MusicItem) => i.kind === 'song' || i.kind === 'video';
const kindLabel: Record<string, string> = { song: 'Canción', video: 'Video', album: 'Álbum', single: 'Sencillo', ep: 'EP', playlist: 'Lista', artist: 'Artista', profile: 'Perfil' };

function useMusic(): MusicState {
  const [s, setS] = useState(musicPlayer.state);
  useEffect(() => musicPlayer.subscribe(setS), []);
  return s;
}

type Section = { title: string; subtitle?: string; isList?: boolean; items: MusicItem[] };
type BrowseData = { header: { title: string; subtitle: string; artist: string; description: string; thumbnail: string; isArtist: boolean }; sections: Section[]; tracks: MusicItem[] };
type Page = { type: 'browse'; item: MusicItem } | { type: 'list'; title: string; items: MusicItem[] };
type Tab = 'home' | 'library' | 'search';

// ---------- piezas pequeñas ----------
function Cover({ src, size, radius = 12, round = false, style }: { src?: string; size: number | string; radius?: number; round?: boolean; style?: CSSProperties }) {
  const [bad, setBad] = useState(false);
  return (
    <div style={{ width: size, height: size, borderRadius: round ? '50%' : radius, background: `linear-gradient(135deg,#2c2c30,#151517)`, overflow: 'hidden', flexShrink: 0, display: 'grid', placeItems: 'center', ...style }}>
      {src && !bad ? <img src={src} alt="" draggable={false} onError={() => setBad(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <I n={round ? 'person' : 'note'} s={typeof size === 'number' ? Math.max(14, size * 0.36) : 40} c="#5a5a60" />}
    </div>
  );
}

function Spinner({ s = 22 }: { s?: number }) {
  return <div style={{ width: s, height: s, borderRadius: '50%', border: '2.5px solid rgba(255,255,255,.15)', borderTopColor: '#fff', animation: 'pyt-spin .8s linear infinite' }} />;
}

function Tap({ onClick, children, style, title, disabled }: { onClick?: (e: RMouseEvent) => void; children: ReactNode; style?: CSSProperties; title?: string; disabled?: boolean }) {
  return (
    <button type="button" title={title} disabled={disabled} onClick={onClick} className="pyt-tap" style={{ background: 'none', border: 0, padding: 0, margin: 0, color: 'inherit', font: 'inherit', cursor: disabled ? 'default' : 'pointer', textAlign: 'left', opacity: disabled ? 0.35 : 1, ...style }}>
      {children}
    </button>
  );
}

function Explicit() {
  return <I n="explicit" s={13} c={C.sub} style={{ display: 'inline-block', marginRight: 4, verticalAlign: '-2px' }} />;
}

function SectionTitle({ title, onMore }: { title: string; onMore?: () => void }) {
  return (
    <Tap onClick={onMore} disabled={!onMore} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 20px', margin: '26px 0 12px', opacity: 1 }}>
      <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.4 }}>{title}</span>
      {onMore && <I n="right" s={16} c={C.sub} />}
    </Tap>
  );
}

// ---------- menú de acciones de una canción ----------
type MenuCtx = { item: MusicItem } | null;

function ActionSheet({ ctx, onClose, open, onScreen }: { ctx: MenuCtx; onClose: () => void; open: (p: Page) => void; onScreen: (i: MusicItem) => void }) {
  const s = useMusic();
  if (!ctx) return null;
  const it = ctx.item;
  const fav = s.favorites.some((f) => f.id === it.id);
  const rows: [IconName, string, () => void][] = [];
  if (isTrack(it)) {
    rows.push(['playNext', 'Reproducir a continuación', () => musicPlayer.playNext(it)]);
    rows.push(['addQueue', 'Añadir a la cola', () => musicPlayer.enqueue(it)]);
  }
  rows.push([fav ? 'starFill' : 'star', fav ? 'Quitar de favoritos' : 'Añadir a favoritos', () => musicPlayer.toggleFavorite(it)]);
  if (it.artistId) rows.push(['person', 'Ir al artista', () => open({ type: 'browse', item: { ...it, id: it.artistId!, browseId: it.artistId, kind: 'artist', title: it.channel } })]);
  if (it.albumId) rows.push(['disc', 'Ir al álbum', () => open({ type: 'browse', item: { ...it, id: it.albumId!, browseId: it.albumId, kind: 'album', title: it.album || 'Álbum' } })]);
  if (isTrack(it)) rows.push(['tv', 'Ver video en la pantalla del cine', () => onScreen(it)]);
  return (
    <div onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ position: 'absolute', inset: 0, zIndex: 80, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'flex-end', animation: 'pyt-fade .18s ease' }}>
      <div style={{ ...glass, background: 'rgba(36,36,40,0.82)', width: '100%', margin: 8, borderRadius: 32, padding: '14px 8px 8px', animation: 'pyt-up .24s cubic-bezier(.2,.9,.3,1)' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '0 12px 12px', borderBottom: `0.5px solid ${C.outline}` }}>
          <Cover src={it.thumbnail} size={46} radius={8} round={it.kind === 'artist'} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
            <div style={{ fontSize: 13, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.channel || kindLabel[it.kind]}</div>
          </div>
        </div>
        {rows.map(([icon, label, fn]) => (
          <Tap key={label} onClick={() => { fn(); onClose(); }} style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', padding: '13px 14px', fontSize: 15, borderRadius: 14 }}>
            <span>{label}</span>
            <I n={icon} s={20} c={icon === 'starFill' ? C.red : '#fff'} />
          </Tap>
        ))}
        <Tap onClick={onClose} style={{ display: 'block', width: '100%', textAlign: 'center', padding: '12px', marginTop: 4, fontSize: 15, fontWeight: 600, color: C.red, background: 'rgba(255,255,255,.06)', borderRadius: 24 }}>Cancelar</Tap>
      </div>
    </div>
  );
}

// ---------- filas y tarjetas ----------
function TrackRow({ item, index, onPlay, onMenu, showCover = true, active }: { item: MusicItem; index?: number; onPlay: () => void; onMenu: () => void; showCover?: boolean; active?: boolean }) {
  return (
    <div className="pyt-row" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 20px', cursor: 'pointer' }} onClick={onPlay} onMouseEnter={() => isTrack(item) && musicPlayer.prepare(item.id)}>
      {showCover ? (
        <div style={{ position: 'relative' }}>
          <Cover src={item.thumbnail} size={48} radius={item.kind === 'artist' ? 24 : 8} round={item.kind === 'artist'} />
          {active && <div style={{ position: 'absolute', inset: 0, borderRadius: 8, background: 'rgba(0,0,0,.5)', display: 'grid', placeItems: 'center' }}><Bars /></div>}
        </div>
      ) : (
        <div style={{ width: 22, textAlign: 'center', color: active ? C.red : C.sub, fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>{active ? <Bars /> : index}</div>
      )}
      <div style={{ minWidth: 0, flex: 1, borderBottom: `0.5px solid ${C.outline}`, padding: '8px 0', alignSelf: 'stretch', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: active ? C.red : '#fff' }}>{item.title}</div>
        <div style={{ fontSize: 13, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1 }}>
          {item.explicit && <Explicit />}
          {isTrack(item) ? [item.kind === 'video' ? 'Video' : null, item.channel].filter(Boolean).join(' · ') : [kindLabel[item.kind], item.channel].filter(Boolean).join(' · ')}
        </div>
      </div>
      <Tap onClick={(e) => { e.stopPropagation(); onMenu(); }} style={{ padding: 6, color: '#fff' }} title="Más opciones"><I n="more" s={20} /></Tap>
    </div>
  );
}

function Bars() {
  return (
    <div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', height: 14 }}>
      {[0, 1, 2].map((i) => <span key={i} style={{ width: 3, background: C.red, borderRadius: 1, height: 14, animation: `pyt-bar .9s ${i * 0.18}s ease-in-out infinite alternate` }} />)}
    </div>
  );
}

function Card({ item, onOpen, size = 150 }: { item: MusicItem; onOpen: () => void; size?: number }) {
  const round = item.kind === 'artist' || item.kind === 'profile';
  const wide = item.kind === 'video';
  const w = wide ? size * 1.5 : size;
  return (
    <Tap onClick={onOpen} style={{ width: w, flexShrink: 0, scrollSnapAlign: 'start' }}>
      <Cover src={item.thumbnail} size={w} radius={16} round={round} style={wide ? { height: size } : undefined} />
      <div style={{ marginTop: 7, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: round ? 'center' : 'left' }}>{item.explicit && <Explicit />}{item.title}</div>
      <div style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: round ? 'center' : 'left', marginTop: 1 }}>{round ? kindLabel[item.kind] : item.channel || kindLabel[item.kind]}</div>
    </Tap>
  );
}

function Shelf({ section, onItem, onMenu, onMore, current }: { section: Section; onItem: (i: MusicItem, list: MusicItem[]) => void; onMenu: (i: MusicItem) => void; onMore?: () => void; current?: string }) {
  const listy = section.isList || section.items.every(isTrack) && section.items.length > 4 && !section.items.some((i) => i.kind === 'video');
  return (
    <div>
      <SectionTitle title={section.title} onMore={onMore} />
      {listy ? (
        // filas de 4 en columnas que se deslizan (como "Selección rápida")
        <div className="pyt-hscroll" style={{ display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', gap: 0 }}>
          {Array.from({ length: Math.ceil(section.items.length / 4) }, (_, col) => (
            <div key={col} style={{ width: 'calc(100% - 28px)', flexShrink: 0, scrollSnapAlign: 'start' }}>
              {section.items.slice(col * 4, col * 4 + 4).map((it) => (
                <TrackRow key={it.id} item={it} active={current === it.id} onPlay={() => onItem(it, section.items)} onMenu={() => onMenu(it)} />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="pyt-hscroll" style={{ display: 'flex', gap: 12, overflowX: 'auto', padding: '0 20px', scrollPaddingLeft: 20, scrollSnapType: 'x mandatory' }}>
          {section.items.map((it) => <Card key={it.kind + it.id} item={it} onOpen={() => onItem(it, section.items)} />)}
        </div>
      )}
    </div>
  );
}

function BigTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: '8px 20px 0' }}>
      <h1 style={{ margin: 0, fontSize: 32, fontWeight: 700, letterSpacing: -0.8 }}>{children}</h1>
      {right}
    </div>
  );
}

function ErrorBox({ text, retry }: { text: string; retry?: () => void }) {
  return (
    <div style={{ padding: '50px 30px', textAlign: 'center', color: C.sub, fontSize: 14 }}>
      <I n="note" s={40} c="#3a3a3e" style={{ margin: '0 auto 12px' }} />
      <div>{text}</div>
      {retry && <Tap onClick={retry} style={{ marginTop: 14, color: C.red, fontWeight: 600, fontSize: 15 }}>Reintentar</Tap>}
    </div>
  );
}

// ---------- pestañas ----------
function HomeTab({ onItem, onMenu, openList }: { onItem: (i: MusicItem, list: MusicItem[]) => void; onMenu: (i: MusicItem) => void; openList: (title: string, items: MusicItem[]) => void }) {
  const [sections, setSections] = useState<Section[] | null>(null);
  const [err, setErr] = useState('');
  const s = useMusic();
  const load = useCallback(() => {
    setErr('');
    api<{ sections: Section[] }>('/api/ytm/home')
      .then((d) => (d.sections?.length ? setSections(d.sections) : setErr('No se pudo cargar el inicio.')))
      .catch(() => setErr('Sin conexión a YouTube Music.'));
  }, []);
  useEffect(load, [load]);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const recents = s.recents.slice(0, 12);
  return (
    <div>
      <BigTitle>Inicio</BigTitle>
      <div style={{ padding: '2px 20px 0', color: C.sub, fontSize: 15 }}>{greet}</div>
      {recents.length > 0 && <Shelf section={{ title: 'Escuchado recientemente', items: recents }} onItem={onItem} onMenu={onMenu} current={s.current?.id} onMore={() => openList('Escuchado recientemente', s.recents)} />}
      {!sections && !err && <div style={{ display: 'grid', placeItems: 'center', padding: 60 }}><Spinner /></div>}
      {err && !sections && <ErrorBox text={err} retry={load} />}
      {sections?.map((sec, i) => <Shelf key={i + sec.title} section={sec} onItem={onItem} onMenu={onMenu} current={s.current?.id} />)}
      <div style={{ height: 30 }} />
    </div>
  );
}

const CATS: [string, string][] = [['canciones', 'Canciones'], ['videos', 'Videos'], ['albumes', 'Álbumes'], ['listas', 'Listas de reproducción'], ['artistas', 'Artistas']];

function SearchTab({ onItem, onMenu }: { onItem: (i: MusicItem, list: MusicItem[]) => void; onMenu: (i: MusicItem) => void }) {
  const s = useMusic();
  const [q, setQ] = useState('');
  const [sent, setSent] = useState('');
  const [cat, setCat] = useState('canciones');
  const [items, setItems] = useState<MusicItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!sent) return;
    let alive = true;
    setLoading(true);
    setErr('');
    api<{ items: MusicItem[] }>(`/api/ytm/search?q=${encodeURIComponent(sent)}&tipo=${cat}`)
      .then((d) => alive && setItems(d.items || []))
      .catch(() => alive && setErr('No se pudo buscar. Revisa tu internet.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [sent, cat]);
  const go = (text: string) => {
    const t = text.trim();
    if (!t) return;
    setQ(t);
    setSent(t);
    musicPlayer.addSearch(t);
  };
  return (
    <div>
      <BigTitle>Buscar</BigTitle>
      <form onSubmit={(e) => { e.preventDefault(); go(q); }} style={{ padding: '12px 20px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: C.card, borderRadius: 12, padding: '0 10px', height: 38 }}>
          <I n="search" s={17} c={C.sub} />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Canciones, artistas, listas…" style={{ flex: 1, background: 'none', border: 0, outline: 'none', color: '#fff', fontSize: 16, fontFamily: FONT }} />
          {q && <Tap onClick={() => { setQ(''); setSent(''); setItems(null); inputRef.current?.focus(); }} style={{ width: 18, height: 18, borderRadius: 9, background: '#5a5a60', display: 'grid', placeItems: 'center' }}><I n="close" s={10} c="#1c1c1e" /></Tap>}
        </div>
      </form>
      {sent ? (
        <>
          <div className="pyt-hscroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '14px 20px 6px' }}>
            {CATS.map(([k, label]) => (
              <Tap key={k} onClick={() => setCat(k)} style={{ flexShrink: 0, padding: '7px 14px', borderRadius: 999, fontSize: 14, fontWeight: 600, background: cat === k ? C.red : C.card, color: '#fff' }}>{label}</Tap>
            ))}
          </div>
          {loading && <div style={{ display: 'grid', placeItems: 'center', padding: 50 }}><Spinner /></div>}
          {!loading && err && <ErrorBox text={err} retry={() => setSent(sent + ' ')} />}
          {!loading && !err && items && !items.length && <ErrorBox text={`Sin resultados para “${sent}”`} />}
          {!loading && !err && items?.map((it) => <TrackRow key={it.kind + it.id} item={it} active={s.current?.id === it.id} onPlay={() => onItem(it, items)} onMenu={() => onMenu(it)} />)}
        </>
      ) : (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 20px', margin: '24px 0 6px' }}>
            <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.4 }}>Recientes</span>
            {s.searches.length > 0 && <Tap onClick={() => musicPlayer.clearSearches()} style={{ color: C.red, fontSize: 15 }}>Borrar</Tap>}
          </div>
          {!s.searches.length && <div style={{ padding: '8px 20px', color: C.sub, fontSize: 14 }}>Busca música: canciones, artistas, álbumes y listas de YouTube Music.</div>}
          {s.searches.map((t) => (
            <div key={t} className="pyt-row" onClick={() => go(t)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 20px', cursor: 'pointer' }}>
              <I n="clock" s={18} c={C.sub} />
              <div style={{ flex: 1, borderBottom: `0.5px solid ${C.outline}`, padding: '13px 0', fontSize: 16 }}>{t}</div>
              <Tap onClick={(e) => { e.stopPropagation(); musicPlayer.removeSearch(t); }} style={{ padding: 4 }}><I n="close" s={14} c={C.sub} /></Tap>
            </div>
          ))}
        </div>
      )}
      <div style={{ height: 30 }} />
    </div>
  );
}

function LibraryTab({ onItem, openList }: { onItem: (i: MusicItem, list: MusicItem[]) => void; openList: (title: string, items: MusicItem[]) => void }) {
  const s = useMusic();
  const favTracks = s.favorites.filter(isTrack);
  const favOther = s.favorites.filter((i) => !isTrack(i));
  const rows: [IconName, string, MusicItem[]][] = [
    ['starFill', 'Favoritos', favTracks],
    ['clock', 'Añadidos recientemente', s.recents],
  ];
  return (
    <div>
      <BigTitle>Biblioteca</BigTitle>
      <div style={{ marginTop: 10 }}>
        {rows.map(([icon, label, list]) => (
          <div key={label} className="pyt-row" onClick={() => openList(label, list)} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '0 20px', cursor: 'pointer' }}>
            <I n={icon} s={22} c={C.red} />
            <div style={{ flex: 1, borderBottom: `0.5px solid ${C.outline}`, padding: '14px 0', fontSize: 19, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{label}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.sub, fontSize: 15 }}>{list.length}<I n="right" s={14} c="#48484a" /></span>
            </div>
          </div>
        ))}
      </div>
      {favOther.length > 0 && (
        <>
          <SectionTitle title="Álbumes, listas y artistas" />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, padding: '0 20px' }}>
            {favOther.map((it) => <Card key={it.id} item={it} size={152} onOpen={() => onItem(it, favOther)} />)}
          </div>
        </>
      )}
      <SectionTitle title="Añadidos recientemente" />
      {s.recents.length ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, padding: '0 20px' }}>
          {s.recents.slice(0, 8).map((it) => (
            <Tap key={it.id} onClick={() => onItem(it, s.recents)} style={{ minWidth: 0 }}>
              <Cover src={it.thumbnail} size="100%" radius={12} style={{ aspectRatio: '1', height: 'auto' }} />
              <div style={{ marginTop: 7, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
              <div style={{ fontSize: 12, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.channel}</div>
            </Tap>
          ))}
        </div>
      ) : (
        <div style={{ padding: '0 20px', color: C.sub, fontSize: 14 }}>Aquí no hay rolas todavía. Pon música y aparecerá aquí.</div>
      )}
      <div style={{ height: 30 }} />
    </div>
  );
}

// ---------- página de álbum / lista / artista ----------
function DetailPage({ page, onBack, onItem, onMenu, openList }: { page: Page; onBack: () => void; onItem: (i: MusicItem, list: MusicItem[]) => void; onMenu: (i: MusicItem) => void; openList: (title: string, items: MusicItem[]) => void }) {
  const s = useMusic();
  const [data, setData] = useState<BrowseData | null>(null);
  const [err, setErr] = useState('');
  const item = page.type === 'browse' ? page.item : null;
  const load = useCallback(() => {
    if (!item) return;
    setErr('');
    const id = item.browseId || item.id;
    api<BrowseData>(`/api/ytm/browse?id=${encodeURIComponent(id)}${item.browseParams ? `&params=${encodeURIComponent(item.browseParams)}` : ''}`)
      .then(setData)
      .catch(() => setErr('No se pudo abrir. Revisa tu internet.'));
  }, [item]);
  useEffect(load, [load]);

  const scroller = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(0);

  const tracks = page.type === 'list' ? page.items : data?.tracks || [];
  const isArtist = item ? item.kind === 'artist' || item.kind === 'profile' || (item.browseId || item.id).startsWith('UC') : false;
  const title = page.type === 'list' ? page.title : data?.header.title || item?.title || '';
  const fav = item ? s.favorites.some((f) => f.id === item.id) : false;
  const playable = tracks.filter(isTrack);
  const artistTracks = data?.sections.find((x) => x.items.some(isTrack))?.items.filter(isTrack) || [];

  const navBar = (
    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 10px', background: scrolled > 160 ? 'rgba(18,18,20,.72)' : 'transparent', backdropFilter: scrolled > 160 ? 'blur(20px)' : undefined, borderBottom: scrolled > 160 ? `0.5px solid ${C.outline}` : '0.5px solid transparent', transition: 'background .2s' }}>
      <Tap onClick={onBack} style={{ ...glass, width: 36, height: 36, borderRadius: 18, display: 'grid', placeItems: 'center', color: C.red }}><I n="back" s={18} /></Tap>
      <div style={{ fontSize: 16, fontWeight: 600, opacity: scrolled > 160 ? 1 : 0, transition: 'opacity .2s', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '60%' }}>{title}</div>
      {item ? <Tap onClick={() => musicPlayer.toggleFavorite({ ...item, thumbnail: data?.header.thumbnail || item.thumbnail })} style={{ ...glass, width: 36, height: 36, borderRadius: 18, display: 'grid', placeItems: 'center' }}><I n={fav ? 'starFill' : 'star'} s={18} c={fav ? C.red : '#fff'} /></Tap> : <div style={{ width: 36 }} />}
    </div>
  );

  const playButtons = (list: MusicItem[]) => (
    <div style={{ display: 'flex', gap: 12, padding: '18px 20px 8px' }}>
      <Tap disabled={!list.length} onClick={() => onItem(list[0], list)} style={{ flex: 1, height: 46, borderRadius: 14, background: C.card, color: C.red, fontWeight: 600, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><I n="play" s={17} c={C.red} />Reproducir</Tap>
      <Tap disabled={!list.length} onClick={() => musicPlayer.playList(list, 0, true)} style={{ flex: 1, height: 46, borderRadius: 14, background: C.card, color: C.red, fontWeight: 600, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><I n="shuffle" s={18} c={C.red} />Aleatorio</Tap>
    </div>
  );

  let body: ReactNode;
  if (page.type === 'browse' && !data) {
    body = err ? <div style={{ paddingTop: 60 }}><ErrorBox text={err} retry={load} /></div> : <div style={{ display: 'grid', placeItems: 'center', paddingTop: 140 }}><Spinner /></div>;
  } else if (isArtist && data) {
    body = (
      <>
        <div style={{ position: 'relative', height: 300 }}>
          <Cover src={data.header.thumbnail || item?.thumbnail} size="100%" radius={0} style={{ height: 300 }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(0,0,0,0) 40%,rgba(0,0,0,.85) 88%,#000)' }} />
          <div style={{ position: 'absolute', left: 20, right: 20, bottom: 14, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: -0.8, lineHeight: 1.05 }}>{data.header.title}</div>
            <Tap disabled={!artistTracks.length} onClick={() => onItem(artistTracks[0], artistTracks)} style={{ width: 50, height: 50, borderRadius: 25, background: C.red, display: 'grid', placeItems: 'center', flexShrink: 0, boxShadow: '0 6px 18px rgba(255,69,58,.4)' }}><I n="play" s={22} c="#fff" style={{ marginLeft: 3 }} /></Tap>
          </div>
        </div>
        {data.header.subtitle && <div style={{ padding: '6px 20px 0', color: C.sub, fontSize: 13 }}>{data.header.subtitle}</div>}
        {data.sections.map((sec, i) => <Shelf key={i} section={sec} onItem={onItem} onMenu={onMenu} current={s.current?.id} onMore={sec.items.length > 4 ? () => openList(sec.title, sec.items) : undefined} />)}
        {data.header.description && (
          <>
            <SectionTitle title={`Acerca de ${data.header.title}`} />
            <div style={{ margin: '0 20px', padding: 16, background: C.card, borderRadius: 16, fontSize: 14, color: '#d1d1d6', lineHeight: 1.45 }}>{data.header.description}</div>
          </>
        )}
      </>
    );
  } else {
    const cover = page.type === 'list' ? tracks[0]?.thumbnail : data?.header.thumbnail || item?.thumbnail;
    const isAlbum = item ? item.kind === 'album' || item.kind === 'single' || item.kind === 'ep' || (item.browseId || '').startsWith('MPRE') : false;
    body = (
      <>
        <div style={{ position: 'relative', paddingTop: 58, textAlign: 'center', overflow: 'hidden' }}>
          {cover && <img src={cover} alt="" style={{ position: 'absolute', inset: -40, width: 'calc(100% + 80px)', height: 'calc(100% + 80px)', objectFit: 'cover', filter: 'blur(50px) saturate(1.6) brightness(.55)', opacity: 0.8 }} />}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(0,0,0,0),#000)' }} />
          <div style={{ position: 'relative' }}>
            <Cover src={cover} size={232} radius={12} style={{ margin: '0 auto', boxShadow: '0 18px 40px rgba(0,0,0,.6)' }} />
            <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.4, padding: '16px 24px 0' }}>{title}</div>
            {page.type === 'browse' && data?.header.artist && <div style={{ fontSize: 20, color: C.red, marginTop: 2, padding: '0 24px' }}>{data.header.artist}</div>}
            {page.type === 'browse' && data?.header.subtitle && <div style={{ fontSize: 13, color: C.sub, marginTop: 4, padding: '0 24px' }}>{data.header.subtitle}</div>}
            {page.type === 'list' && <div style={{ fontSize: 13, color: C.sub, marginTop: 4 }}>{tracks.length} {tracks.length === 1 ? 'canción' : 'canciones'}</div>}
          </div>
        </div>
        {playButtons(playable)}
        {page.type === 'list' && !tracks.length && <ErrorBox text="Aún no hay nada aquí." />}
        {page.type === 'browse' && data && !tracks.length && <ErrorBox text="Esta lista está vacía o no se pudo leer." />}
        {tracks.map((t, i) => (
          <TrackRow key={t.id + i} item={t} index={i + 1} showCover={!isAlbum} active={s.current?.id === t.id} onPlay={() => onItem(t, tracks)} onMenu={() => onMenu(t)} />
        ))}
        {playable.length > 0 && (
          <div style={{ padding: '14px 20px', color: C.sub, fontSize: 13 }}>
            {playable.length} {playable.length === 1 ? 'canción' : 'canciones'} · {Math.round(playable.reduce((a, t) => a + (t.duration || 0), 0) / 60)} minutos
          </div>
        )}
      </>
    );
  }

  return (
    <div style={{ position: 'absolute', inset: 0, background: C.bg, zIndex: 5, animation: 'pyt-push .28s cubic-bezier(.2,.9,.3,1)' }}>
      {navBar}
      <div ref={scroller} onScroll={(e) => setScrolled((e.target as HTMLDivElement).scrollTop)} className="pyt-scroll" style={{ position: 'absolute', inset: 0, overflowY: 'auto', paddingBottom: 170 }}>
        {body}
      </div>
    </div>
  );
}

// ---------- letra sincronizada ----------
type LyricLine = { t: number; text: string };
function parseLrc(raw: string): { synced: boolean; lines: LyricLine[] } {
  const out: LyricLine[] = [];
  let synced = false;
  for (const line of raw.split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    if (tags.length) {
      synced = true;
      for (const m of tags) out.push({ t: Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3].padEnd(3, '0')) / 1000 : 0), text });
    } else if (text) out.push({ t: -1, text });
  }
  if (synced) out.sort((a, b) => a.t - b.t);
  return { synced, lines: out };
}
const lyricCache = new Map<string, { synced: boolean; lines: LyricLine[] } | null>();

function Lyrics({ track, position }: { track: MusicItem; position: number }) {
  const [data, setData] = useState<{ synced: boolean; lines: LyricLine[] } | null | undefined>(lyricCache.get(track.id));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (lyricCache.has(track.id)) {
      setData(lyricCache.get(track.id));
      return;
    }
    setData(undefined);
    let alive = true;
    const title = track.title.replace(/\s*[([].*?(video|oficial|official|lyric|letra|audio|visualizer).*?[)\]]/gi, '').trim();
    fetch(`/api/musica/letra?track=${encodeURIComponent(title)}&artist=${encodeURIComponent(track.channel || '')}`)
      .then((r) => r.json())
      .then((d) => {
        const v = d && typeof d.lyrics === 'string' && d.lyrics.trim() ? parseLrc(d.lyrics) : null;
        lyricCache.set(track.id, v);
        if (alive) setData(v);
      })
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [track.id, track.title, track.channel]);
  const activeIdx = useMemo(() => {
    if (!data?.synced) return -1;
    let k = -1;
    for (let i = 0; i < data.lines.length; i++) if (data.lines[i].t <= position + 0.25) k = i;
    return k;
  }, [data, position]);
  useEffect(() => {
    const el = box.current?.querySelector(`[data-l="${activeIdx}"]`) as HTMLElement | null;
    if (el && box.current) box.current.scrollTo({ top: el.offsetTop - box.current.clientHeight * 0.3, behavior: 'smooth' });
  }, [activeIdx]);
  if (data === undefined) return <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}><Spinner /></div>;
  if (!data || !data.lines.length) return <div style={{ display: 'grid', placeItems: 'center', height: '100%', color: 'rgba(255,255,255,.6)', fontSize: 16, textAlign: 'center', padding: 20 }}>No hay letra disponible para esta canción.</div>;
  return (
    <div ref={box} className="pyt-scroll" style={{ height: '100%', overflowY: 'auto', padding: '10px 6px 120px', position: 'relative', maskImage: 'linear-gradient(180deg,transparent,#000 8%,#000 80%,transparent)', WebkitMaskImage: 'linear-gradient(180deg,transparent,#000 8%,#000 80%,transparent)' }}>
      {data.lines.map((l, i) => (
        <div
          key={i}
          data-l={i}
          onClick={() => data.synced && l.t >= 0 && musicPlayer.seek(l.t)}
          style={{
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: -0.5,
            lineHeight: 1.2,
            margin: '0 0 18px',
            cursor: data.synced ? 'pointer' : 'default',
            color: !data.synced ? 'rgba(255,255,255,.85)' : i === activeIdx ? '#fff' : 'rgba(255,255,255,.32)',
            filter: data.synced && i !== activeIdx && Math.abs(i - activeIdx) > 1 ? 'blur(1px)' : 'none',
            transition: 'color .3s, filter .3s, transform .3s',
            transform: i === activeIdx ? 'scale(1.02)' : 'scale(1)',
            transformOrigin: 'left center',
          }}
        >
          {l.text || '♪'}
        </div>
      ))}
    </div>
  );
}

// ---------- barra deslizable ----------
function Slider({ value, max, onChange, onCommit, height = 6, color = '#fff', track = 'rgba(255,255,255,.25)' }: { value: number; max: number; onChange?: (v: number) => void; onCommit: (v: number) => void; height?: number; color?: string; track?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const v = drag ?? value;
  const pct = max > 0 ? Math.max(0, Math.min(1, v / max)) : 0;
  const at = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * max;
  };
  return (
    <div
      ref={ref}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        const nv = at(e.clientX);
        setDrag(nv);
        onChange?.(nv);
      }}
      onPointerMove={(e) => {
        if (drag === null) return;
        const nv = at(e.clientX);
        setDrag(nv);
        onChange?.(nv);
      }}
      onPointerUp={(e) => {
        if (drag === null) return;
        onCommit(at(e.clientX));
        setDrag(null);
      }}
      style={{ padding: '10px 0', cursor: 'pointer', touchAction: 'none' }}
    >
      <div style={{ height: drag !== null ? height + 4 : height, borderRadius: 99, background: track, overflow: 'hidden', transition: 'height .15s' }}>
        <div style={{ width: `${pct * 100}%`, height: '100%', background: color, borderRadius: 99 }} />
      </div>
    </div>
  );
}

// ---------- reproductor completo ----------
function FullPlayer({ onClose, onMenu, openPage, onScreen }: { onClose: () => void; onMenu: (i: MusicItem) => void; openPage: (p: Page) => void; onScreen: (i: MusicItem) => void }) {
  const s = useMusic();
  const [panel, setPanel] = useState<'none' | 'lyrics' | 'queue'>('none');
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const t = s.current;
  if (!t) return null;
  const fav = s.favorites.some((f) => f.id === t.id);
  const dur = s.duration || t.duration || 0;
  const pos = seekPreview ?? s.position;
  const upcoming = musicPlayer.upcoming();
  const small = panel !== 'none';
  const pageFor = (): Page | null => (t.artistId ? { type: 'browse', item: { ...t, id: t.artistId, browseId: t.artistId, kind: 'artist', title: t.channel } } : null);

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 60, overflow: 'hidden', background: '#111', animation: 'pyt-up .32s cubic-bezier(.2,.9,.3,1)' }}>
      {/* fondo con los colores de la portada */}
      <img src={t.thumbnail} alt="" style={{ position: 'absolute', inset: '-30%', width: '160%', height: '160%', objectFit: 'cover', filter: 'blur(60px) saturate(1.8) brightness(.6)', transform: 'scale(1.1)', animation: 'pyt-drift 24s ease-in-out infinite alternate' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(0,0,0,.1),rgba(0,0,0,.45))' }} />

      <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', padding: '4px 24px 14px' }}>
        <Tap onClick={onClose} title="Cerrar" style={{ alignSelf: 'center', padding: '6px 30px 10px' }}><div style={{ width: 38, height: 5, borderRadius: 3, background: 'rgba(255,255,255,.45)' }} /></Tap>

        {small ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
            <Cover src={t.thumbnail} size={62} radius={8} style={{ boxShadow: '0 6px 16px rgba(0,0,0,.4)' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</div>
              <div style={{ fontSize: 15, color: 'rgba(255,255,255,.65)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.channel}</div>
            </div>
            <Tap onClick={() => musicPlayer.toggleFavorite(t)} style={{ width: 32, height: 32, borderRadius: 16, background: 'rgba(255,255,255,.12)', display: 'grid', placeItems: 'center' }}><I n={fav ? 'starFill' : 'star'} s={16} /></Tap>
            <Tap onClick={() => onMenu(t)} style={{ width: 32, height: 32, borderRadius: 16, background: 'rgba(255,255,255,.12)', display: 'grid', placeItems: 'center' }}><I n="more" s={16} /></Tap>
          </div>
        ) : (
          <div style={{ flex: 1, display: 'grid', placeItems: 'center', minHeight: 0, containerType: 'size' }}>
            <div style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}>
              <Cover src={t.thumbnail} size="100%" radius={12} style={{ boxShadow: '0 24px 50px rgba(0,0,0,.55)', transform: s.playing ? 'scale(1)' : 'scale(.82)', transition: 'transform .5s cubic-bezier(.3,1.4,.5,1)' }} />
            </div>
          </div>
        )}

        {panel === 'lyrics' && <div style={{ flex: 1, minHeight: 0 }}><Lyrics track={t} position={s.position} /></div>}
        {panel === 'queue' && (
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', gap: 10, margin: '4px 0 12px' }}>
              <Tap onClick={() => musicPlayer.toggleShuffle()} style={{ flex: 1, height: 36, borderRadius: 12, display: 'grid', placeItems: 'center', background: s.shuffle ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.12)', color: s.shuffle ? '#000' : '#fff' }} title={s.shuffle ? 'Aleatorio activado' : 'Aleatorio'}><I n="shuffle" s={19} /></Tap>
              <Tap onClick={() => musicPlayer.cycleRepeat()} style={{ flex: 1, height: 36, borderRadius: 12, display: 'grid', placeItems: 'center', background: s.repeat !== 'off' ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.12)', color: s.repeat !== 'off' ? '#000' : '#fff' }} title={s.repeat === 'off' ? 'Sin repetir' : s.repeat === 'all' ? 'Repetir todo' : 'Repetir una'}><I n={s.repeat === 'one' ? 'repeat1' : 'repeat'} s={19} /></Tap>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>A continuación</div>
            <div className="pyt-scroll" style={{ flex: 1, overflowY: 'auto', margin: '0 -8px', maskImage: 'linear-gradient(180deg,#000 85%,transparent)', WebkitMaskImage: 'linear-gradient(180deg,#000 85%,transparent)' }}>
              {!upcoming.length && <div style={{ color: 'rgba(255,255,255,.6)', fontSize: 14, padding: 8 }}>Buscando canciones parecidas…</div>}
              {upcoming.map(({ item, queueIndex }) => (
                <div key={queueIndex + item.id} className="pyt-row" onClick={() => musicPlayer.playAt(queueIndex)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px', borderRadius: 10, cursor: 'pointer' }}>
                  <Cover src={item.thumbnail} size={42} radius={6} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</div>
                    <div style={{ fontSize: 13, color: 'rgba(255,255,255,.6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.channel}</div>
                  </div>
                  <Tap onClick={(e) => { e.stopPropagation(); musicPlayer.removeFromQueue(queueIndex); }} style={{ padding: 6 }} title="Quitar"><I n="close" s={13} c="rgba(255,255,255,.6)" /></Tap>
                </div>
              ))}
            </div>
          </div>
        )}

        {!small && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 18 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 21, fontWeight: 700, letterSpacing: -0.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.explicit && <I n="explicit" s={15} c="rgba(255,255,255,.7)" style={{ display: 'inline-block', marginRight: 6, verticalAlign: '-1px' }} />}{t.title}</div>
              <Tap onClick={() => { const p = pageFor(); if (p) { openPage(p); onClose(); } }} style={{ display: 'block', maxWidth: '100%', fontSize: 19, color: 'rgba(255,255,255,.65)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.channel}</Tap>
            </div>
            <Tap onClick={() => musicPlayer.toggleFavorite(t)} title={fav ? 'Quitar de favoritos' : 'Añadir a favoritos'} style={{ width: 32, height: 32, borderRadius: 16, background: 'rgba(255,255,255,.14)', display: 'grid', placeItems: 'center' }}><I n={fav ? 'starFill' : 'star'} s={17} /></Tap>
            <Tap onClick={() => onMenu(t)} style={{ width: 32, height: 32, borderRadius: 16, background: 'rgba(255,255,255,.14)', display: 'grid', placeItems: 'center' }}><I n="more" s={17} /></Tap>
          </div>
        )}

        {/* progreso */}
        <div style={{ marginTop: small ? 10 : 16 }}>
          <Slider value={pos} max={dur || 1} color={C.aqua} track="rgba(255,255,255,.22)" onChange={setSeekPreview} onCommit={(v) => { musicPlayer.seek(v); setSeekPreview(null); }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'rgba(255,255,255,.55)', fontVariantNumeric: 'tabular-nums', marginTop: -2 }}>
            <span>{fmt(pos)}</span>
            {s.loading ? <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Spinner s={11} />Cargando…</span> : s.cinemaSound ? <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 0.6, padding: '1px 6px', borderRadius: 5, background: 'rgba(255,255,255,.14)', color: 'rgba(255,255,255,.75)' }}>SONIDO DE CINE</span> : <span />}
            <span>-{fmt(Math.max(0, dur - pos))}</span>
          </div>
          {s.error && <div style={{ fontSize: 12, color: '#ffb4ae', textAlign: 'center', marginTop: 4 }}>{s.error}</div>}
        </div>

        {/* controles */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-evenly', margin: small ? '4px 0 6px' : '8px 0 12px' }}>
          <Tap onClick={() => musicPlayer.prev()} title="Anterior" style={{ padding: 8 }}><I n="prev" s={38} /></Tap>
          <Tap onClick={() => musicPlayer.toggle()} title={s.playing ? 'Pausa' : 'Reproducir'} style={{ padding: 8 }}><I n={s.playing ? 'pause' : 'play'} s={52} /></Tap>
          <Tap onClick={() => musicPlayer.next()} title="Siguiente" style={{ padding: 8 }}><I n="next" s={38} /></Tap>
        </div>

        {/* volumen (hasta 200 %) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <I n="volLow" s={16} c="rgba(255,255,255,.6)" />
          <div style={{ flex: 1 }}><Slider value={s.volume} max={2} onChange={(v) => musicPlayer.setVolume(v)} onCommit={(v) => musicPlayer.setVolume(v)} color={s.volume > 1 ? C.red : '#fff'} /></div>
          <I n="volHigh" s={18} c="rgba(255,255,255,.6)" />
          <span style={{ width: 38, textAlign: 'right', fontSize: 11, color: 'rgba(255,255,255,.6)', fontVariantNumeric: 'tabular-nums' }}>{Math.round(s.volume * 100)}%</span>
        </div>

        {/* fila de abajo */}
        <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', marginTop: 10 }}>
          <Tap onClick={() => setPanel(panel === 'lyrics' ? 'none' : 'lyrics')} title="Letra" style={{ width: 40, height: 34, borderRadius: 10, display: 'grid', placeItems: 'center', background: panel === 'lyrics' ? 'rgba(255,255,255,.9)' : 'transparent', color: panel === 'lyrics' ? '#000' : 'rgba(255,255,255,.75)' }}><I n="lyrics" s={22} /></Tap>
          <Tap onClick={() => musicPlayer.setCinemaSound(!s.cinemaSound)} title={s.cinemaSound ? 'Sonido de cine: activado' : 'Sonido de cine: apagado'} style={{ width: 40, height: 34, borderRadius: 10, display: 'grid', placeItems: 'center', background: s.cinemaSound ? 'rgba(255,255,255,.9)' : 'transparent', color: s.cinemaSound ? '#000' : 'rgba(255,255,255,.75)' }}><I n="cine" s={22} /></Tap>
          <Tap onClick={() => onScreen(t)} title="Ver video en la pantalla del cine" style={{ width: 40, height: 34, borderRadius: 10, display: 'grid', placeItems: 'center', color: 'rgba(255,255,255,.75)' }}><I n="tv" s={22} /></Tap>
          <Tap onClick={() => setPanel(panel === 'queue' ? 'none' : 'queue')} title="A continuación" style={{ width: 40, height: 34, borderRadius: 10, display: 'grid', placeItems: 'center', background: panel === 'queue' ? 'rgba(255,255,255,.9)' : 'transparent', color: panel === 'queue' ? '#000' : 'rgba(255,255,255,.75)' }}><I n="queue" s={22} /></Tap>
        </div>
      </div>
    </div>
  );
}

// ---------- barra de abajo con mini reproductor ----------
function BottomBar({ tab, setTab, openPlayer }: { tab: Tab; setTab: (t: Tab) => void; openPlayer: () => void }) {
  const s = useMusic();
  const t = s.current;
  const pct = t && (s.duration || t.duration) ? Math.min(1, s.position / (s.duration || t.duration)) : 0;
  const tabs: [Tab, IconName, string][] = [['home', 'home', 'Inicio'], ['library', 'library', 'Biblioteca']];
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 40, padding: '30px 12px 10px', background: 'linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.75) 45%)', pointerEvents: 'none' }}>
      {t && (
        <div onClick={openPlayer} style={{ ...glass, pointerEvents: 'auto', borderRadius: 32, height: 56, display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 0 8px', marginBottom: 8, cursor: 'pointer', position: 'relative', overflow: 'hidden', animation: 'pyt-up .3s ease' }}>
          <Cover src={t.thumbnail} size={40} radius={9} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.channel}</div>
          </div>
          {s.loading ? <div style={{ padding: 8 }}><Spinner s={18} /></div> : <Tap onClick={(e) => { e.stopPropagation(); musicPlayer.toggle(); }} style={{ padding: 8 }}><I n={s.playing ? 'pause' : 'play'} s={24} /></Tap>}
          <Tap onClick={(e) => { e.stopPropagation(); musicPlayer.next(); }} style={{ padding: 8 }}><I n="next" s={24} /></Tap>
          <div style={{ position: 'absolute', left: 22, right: 22, bottom: 3, height: 2, borderRadius: 2, background: 'rgba(255,255,255,.12)' }}><div style={{ width: `${pct * 100}%`, height: '100%', background: C.aqua, borderRadius: 2 }} /></div>
        </div>
      )}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <div style={{ ...glass, pointerEvents: 'auto', flex: 1, height: 58, borderRadius: 32, display: 'flex', padding: 4, gap: 2 }}>
          {tabs.map(([k, icon, label]) => (
            <Tap key={k} onClick={() => setTab(k)} style={{ flex: 1, borderRadius: 28, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, color: tab === k ? C.red : '#fff', background: tab === k ? 'rgba(255,255,255,.10)' : 'transparent', transition: 'background .2s' }}>
              <I n={icon} s={22} />
              <span style={{ fontSize: 10, fontWeight: 600 }}>{label}</span>
            </Tap>
          ))}
        </div>
        <Tap onClick={() => setTab('search')} title="Buscar" style={{ ...glass, pointerEvents: 'auto', width: 58, height: 58, borderRadius: 29, display: 'grid', placeItems: 'center', color: tab === 'search' ? C.red : '#fff' }}><I n="search" s={23} /></Tap>
      </div>
    </div>
  );
}

// ---------- app ----------
export function PocoyiTube({ onShowOnScreen, cinemaSound, onExit }: { onShowOnScreen: (item: MusicItem) => void; cinemaSound: boolean; onExit?: () => void }) {
  const [tab, setTab] = useState<Tab>('home');
  const [stack, setStack] = useState<Page[]>([]);
  const [player, setPlayer] = useState(false);
  const [menu, setMenu] = useState<MenuCtx>(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    musicPlayer.loadSaved();
  }, []);
  useEffect(() => {
    musicPlayer.setCinemaSound(cinemaSound);
  }, [cinemaSound]);

  const openPage = useCallback((p: Page) => setStack((st) => [...st, p]), []);
  const openList = useCallback((title: string, items: MusicItem[]) => openPage({ type: 'list', title, items }), [openPage]);
  const onItem = useCallback(
    (it: MusicItem, list: MusicItem[]) => {
      if (isTrack(it)) {
        const tracks = list.filter(isTrack);
        if (tracks.length > 1) musicPlayer.playList(tracks, tracks.findIndex((x) => x.id === it.id));
        else musicPlayer.playOne(it);
      } else openPage({ type: 'browse', item: it });
    },
    [openPage],
  );
  const onScreen = useCallback(
    (it: MusicItem) => {
      musicPlayer.pause();
      onShowOnScreen(it);
      setToast('Video puesto en la pantalla de la Sala 1');
      window.setTimeout(() => setToast(''), 2600);
    },
    [onShowOnScreen],
  );
  const changeTab = (t: Tab) => {
    setStack([]);
    setTab(t);
  };
  const top = stack[stack.length - 1];

  return (
    <div style={{ position: 'absolute', inset: 0, background: C.bg, color: C.text, fontFamily: FONT, overflow: 'hidden', WebkitFontSmoothing: 'antialiased' }}>
      <style>{`
        @keyframes pyt-spin{to{transform:rotate(360deg)}}
        @keyframes pyt-fade{from{opacity:0}}
        @keyframes pyt-up{from{transform:translateY(40px);opacity:0}}
        @keyframes pyt-push{from{transform:translateX(30%);opacity:.4}}
        @keyframes pyt-bar{from{height:3px}to{height:14px}}
        @keyframes pyt-drift{from{transform:scale(1.1) rotate(0deg)}to{transform:scale(1.3) rotate(8deg)}}
        .pyt-scroll::-webkit-scrollbar,.pyt-hscroll::-webkit-scrollbar{display:none}
        .pyt-scroll,.pyt-hscroll{scrollbar-width:none}
        .pyt-row:hover{background:rgba(255,255,255,.05)}
        .pyt-tap{transition:transform .12s, opacity .12s}
        .pyt-tap:active{transform:scale(.93)}
        .pyt-tap:focus{outline:none}
      `}</style>

      <div key={tab} className="pyt-scroll" style={{ position: 'absolute', inset: 0, overflowY: 'auto', paddingTop: 4, paddingBottom: 170 }}>
        {onExit && (
          <Tap onClick={onExit} title="Salir de la app (la música sigue sonando)" style={{ ...glass, position: 'absolute', top: 12, right: 16, zIndex: 3, height: 32, padding: '0 12px 0 9px', borderRadius: 16, display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 600 }}>
            <I n="close" s={12} />Salir
          </Tap>
        )}
        {tab === 'home' && <HomeTab onItem={onItem} onMenu={(i) => setMenu({ item: i })} openList={openList} />}
        {tab === 'search' && <SearchTab onItem={onItem} onMenu={(i) => setMenu({ item: i })} />}
        {tab === 'library' && <LibraryTab onItem={onItem} openList={openList} />}
      </div>

      {top && <DetailPage key={stack.length} page={top} onBack={() => setStack((st) => st.slice(0, -1))} onItem={onItem} onMenu={(i) => setMenu({ item: i })} openList={openList} />}

      <BottomBar tab={tab} setTab={changeTab} openPlayer={() => setPlayer(true)} />

      {player && <FullPlayer onClose={() => setPlayer(false)} onMenu={(i) => setMenu({ item: i })} openPage={openPage} onScreen={onScreen} />}

      <ActionSheet ctx={menu} onClose={() => setMenu(null)} open={(p) => { setPlayer(false); openPage(p); }} onScreen={onScreen} />

      {toast && <div style={{ ...glass, position: 'absolute', left: 20, right: 20, top: 10, zIndex: 90, borderRadius: 18, padding: '11px 14px', fontSize: 14, textAlign: 'center', animation: 'pyt-fade .2s' }}>{toast}</div>}
    </div>
  );
}
