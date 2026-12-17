import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  FolderOpen,
  Gamepad2,
  Landmark,
  Loader2,
  Monitor,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { loadChannels, SavedChannel, saveChannels } from '../channelsApi';
import {
  ArchiveFile,
  ArchiveItem,
  archiveThumb,
  getArchiveFiles,
  parseArchiveLink,
  searchArchive,
} from '../archiveApi';
import {
  DEFAULT_VIDEO_SOURCE,
  parseYouTubeId,
  VideoSource,
  VideoSourceKind,
} from '../types/cinema';

interface VideoSourceModalProps {
  current: VideoSource;
  onSelect: (source: VideoSource) => void;
  onClose: () => void;
}

type TabId = Exclude<VideoSourceKind, 'sala'>;

const TABS: { id: TabId; label: string; icon: typeof Tv }[] = [
  { id: 'youtube', label: 'YouTube', icon: Play },
  { id: 'archive', label: 'Internet Archive', icon: Landmark },
  { id: 'tv', label: 'Canal de TV', icon: Tv },
  { id: 'file', label: 'Video de mi PC', icon: Monitor },
  { id: 'captura', label: 'Ventana / Jugar', icon: Gamepad2 },
];

export function VideoSourceModal({
  current,
  onSelect,
  onClose,
}: VideoSourceModalProps) {
  const [tab, setTab] = useState<TabId>(current.kind === 'sala' ? 'youtube' : current.kind);
  const [ytDraft, setYtDraft] = useState(
    current.kind === 'youtube' ? `https://youtu.be/${current.url}` : '',
  );
  const [tvDraft] = useState(
    current.kind === 'tv' ? current.url : '',
  );
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => setError(null), [tab]);

  const submitYouTube = () => {
    const id = parseYouTubeId(ytDraft);
    if (!id) {
      setError('Ese enlace no parece de YouTube. Copia el link del video y pégalo aquí.');
      return;
    }
    onSelect({ kind: 'youtube', url: id, label: 'YouTube' });
  };

  const onFileChosen = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onSelect({ kind: 'file', url: URL.createObjectURL(file), label: file.name });
  };

  const inputClass =
    'mt-3 w-full rounded-lg border border-white/15 bg-[#040814] px-3 py-2 text-xs text-white outline-none focus:border-[#F5B700]';
  const primaryBtn =
    'rounded-lg bg-[#F5B700] px-4 py-2 text-xs font-bold text-[#060B19] hover:bg-[#ffca2c] cursor-pointer';

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`cmx-sheet w-full ${tab === 'archive' || tab === 'captura' ? 'max-w-3xl' : 'max-w-2xl'} rounded-2xl border border-white/15 bg-[#070E20] p-5 shadow-2xl`}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-white">
            ¿Qué quieres ver en la pantalla?
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 text-[11px] text-slate-400">
          Ahora en pantalla: <span className="text-slate-200">{current.label}</span>
          {' · '}Tecla <kbd className="rounded bg-white/10 px-1">V</kbd> abre este menú
        </p>

        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-white/5 p-1 sm:grid-cols-5">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  active ? 'bg-[#9E1B32] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'youtube' && (
          <div className="mt-4">
            <p className="text-xs text-slate-300">
              Pega el enlace de un video de YouTube (también sirven Shorts y directos).
            </p>
            <input
              autoFocus
              type="url"
              value={ytDraft}
              onChange={(e) => setYtDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitYouTube()}
              placeholder="https://www.youtube.com/watch?v=..."
              className={inputClass}
            />
            <p className="mt-2 text-[11px] text-slate-500">
              Algunos videos no dejan verse fuera de YouTube; si sale error, prueba otro.
            </p>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={submitYouTube} className={primaryBtn}>
                Poner en pantalla
              </button>
            </div>
          </div>
        )}

        {tab === 'archive' && <ArchiveSearch onSelect={onSelect} />}

        {tab === 'captura' && <GameTab onSelect={onSelect} />}

        {tab === 'tv' && (
          <TvTab
            current={current}
            initialUrl={tvDraft}
            onSelect={onSelect}
            onArchiveLink={(u) => {
              pendingArchiveLink = u;
              setTab('archive');
            }}
          />
        )}

        {tab === 'file' && (
          <div className="mt-4">
            <p className="text-xs text-slate-300">
              Elige un video guardado en tu computadora (MP4, WEBM, MKV, MOV...).
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,.mkv"
              className="hidden"
              onChange={onFileChosen}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/5 px-4 py-6 text-sm font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <FolderOpen className="h-5 w-5 text-[#F5B700]" />
              <span>Elegir video de mi PC</span>
            </button>
            <p className="mt-2 text-[11px] text-slate-500">
              El video se repite solo al terminar.
            </p>
          </div>
        )}

        {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
      </div>
    </div>
  );
}

// ---------- Pestaña Internet Archive ----------

// Se guarda la última búsqueda para que siga ahí al volver a abrir el menú
let lastQuery = '';
let lastResults: ArchiveItem[] = [];
let pendingArchiveLink: string | null = null;

const SUGERENCIAS = ['Chaplin', 'Cantinflas', 'Película mexicana', 'Terror clásico', 'Caricaturas', 'Western'];

function formatLength(sec: number | null): string {
  if (!sec || !Number.isFinite(sec)) return '';
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

function ArchiveSearch({ onSelect }: { onSelect: (s: VideoSource) => void }) {
  const [query, setQuery] = useState(lastQuery);
  const [results, setResults] = useState<ArchiveItem[]>(lastResults);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ title: string; files: ArchiveFile[] } | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  // Si se pegó un link de archive.org en otra pestaña, abrirlo de una vez
  useEffect(() => {
    if (pendingArchiveLink) {
      const link = pendingArchiveLink;
      pendingArchiveLink = null;
      void doSearch(link);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doSearch = async (q: string) => {
    const text = q.trim();
    if (!text) return;
    // ¿Pegaron un link de archive.org? Se abre directo ese video
    const link = parseArchiveLink(text);
    if (link) {
      setQuery(text);
      setPicked(null);
      await choose({ id: link.id, title: link.id, year: null, downloads: 0 }, link.file);
      return;
    }
    setQuery(text);
    setLoading(true);
    setError(null);
    setPicked(null);
    try {
      const items = await searchArchive(text);
      lastQuery = text;
      lastResults = items;
      setResults(items);
      if (items.length === 0) {
        setError('No se encontró nada. Prueba con otras palabras (en inglés suele haber más).');
      }
    } catch {
      setError('No se pudo conectar con Internet Archive. Revisa tu internet.');
    } finally {
      setLoading(false);
    }
  };

  const play = (title: string, f: ArchiveFile, many: boolean) => {
    onSelect({ kind: 'archive', url: f.url, label: many ? `${title} · ${f.label}` : title });
  };

  async function choose(item: ArchiveItem, wantedFile?: string) {
    setLoadingId(item.id);
    setLoading(true);
    setError(null);
    try {
      const d = await getArchiveFiles(item.id);
      const exact = wantedFile ? d.files.find((f) => f.name === wantedFile) : undefined;
      if (exact) {
        play(d.title, exact, d.files.length > 1);
      } else if (d.files.length === 0) {
        setError(`"${item.title}" no tiene un video que se pueda reproducir. Elige otro.`);
      } else if (d.files.length === 1) {
        play(d.title, d.files[0], false);
      } else {
        setPicked({ title: d.title, files: d.files });
      }
    } catch {
      setError('No se pudo abrir ese video. Revisa que el link sea correcto o prueba otro.');
    } finally {
      setLoadingId(null);
      setLoading(false);
    }
  }

  return (
    <div className="mt-4">
      <p className="text-xs text-slate-300">
        Busca películas, caricaturas y videos libres del Internet Archive (archive.org), o
        pega aquí el link de un video de archive.org.
      </p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void doSearch(query);
        }}
      >
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Busca (Chaplin, Popeye...) o pega un link de archive.org"
          className="flex-1 rounded-lg border border-white/15 bg-[#040814] px-3 py-2 text-xs text-white outline-none focus:border-[#F5B700]"
        />
        <button
          type="submit"
          className="flex items-center gap-1.5 rounded-lg bg-[#F5B700] px-4 py-2 text-xs font-bold text-[#060B19] hover:bg-[#ffca2c] cursor-pointer"
        >
          <Search className="h-3.5 w-3.5" />
          {parseArchiveLink(query) ? 'Abrir link' : 'Buscar'}
        </button>
      </form>

      {!results.length && !loading && !error && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {SUGERENCIAS.map((sug) => (
            <button
              key={sug}
              type="button"
              onClick={() => void doSearch(sug)}
              className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {sug}
            </button>
          ))}
        </div>
      )}

      {error && <p className="mt-3 text-xs text-amber-300">{error}</p>}

      {loading && (
        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />{' '}
          {parseArchiveLink(query) ? 'Abriendo video...' : 'Buscando...'}
        </div>
      )}

      {!loading && picked && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Volver a los resultados
          </button>
          <h3 className="mt-2 text-sm font-bold text-white">{picked.title}</h3>
          <p className="text-[11px] text-slate-400">
            Tiene {picked.files.length} videos. Elige cuál ver:
          </p>
          <ul className="mt-2 max-h-[45vh] space-y-1 overflow-y-auto pr-1">
            {picked.files.map((f) => (
              <li key={f.name}>
                <button
                  type="button"
                  onClick={() => play(picked.title, f, true)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  <span className="truncate">{f.label}</span>
                  <span className="shrink-0 text-[11px] text-slate-500">{formatLength(f.length)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!loading && !picked && results.length > 0 && (
        <div className="mt-3 grid max-h-[52vh] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
          {results.map((it) => (
            <button
              key={it.id}
              type="button"
              disabled={loadingId !== null}
              onClick={() => void choose(it)}
              className="group relative overflow-hidden rounded-xl border border-white/10 bg-white/5 text-left transition-colors hover:border-[#F5B700]/60 cursor-pointer disabled:cursor-wait"
            >
              <div className="aspect-video w-full bg-black">
                <img
                  src={archiveThumb(it.id)}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover opacity-90 group-hover:opacity-100"
                />
              </div>
              <div className="p-2">
                <div className="line-clamp-2 text-[11px] font-semibold leading-snug text-white">
                  {it.title}
                </div>
                {it.year && <div className="mt-0.5 text-[10px] text-slate-400">{it.year}</div>}
              </div>
              {loadingId === it.id && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                  <Loader2 className="h-5 w-5 animate-spin text-[#F5B700]" />
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Pestaña Canal de TV (con canales guardados) ----------

function TvTab({
  current,
  initialUrl,
  onSelect,
  onArchiveLink,
}: {
  current: VideoSource;
  initialUrl: string;
  onSelect: (s: VideoSource) => void;
  onArchiveLink: (url: string) => void;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [nombre, setNombre] = useState('');
  const [canales, setCanales] = useState<SavedChannel[]>([]);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    loadChannels().then(setCanales).catch(() => {});
  }, []);

  const validUrl = (u: string) => {
    if (parseArchiveLink(u)) {
      onArchiveLink(u);
      return false;
    }
    if (!/^https?:\/\//i.test(u)) {
      setMsg({ text: 'Pega un enlace que empiece con http:// o https:// (por ejemplo un .m3u8).', ok: false });
      return false;
    }
    return true;
  };

  const play = () => {
    const u = url.trim();
    if (!validUrl(u)) return;
    const saved = canales.find((c) => c.url === u);
    onSelect({ kind: 'tv', url: u, label: saved?.nombre || nombre.trim() || 'Canal de TV' });
  };

  const save = async () => {
    const u = url.trim();
    if (!validUrl(u)) return;
    const name = nombre.trim() || `Canal ${canales.length + 1}`;
    const exists = canales.some((c) => c.url === u);
    const next = exists
      ? canales.map((c) => (c.url === u ? { ...c, nombre: name } : c))
      : [...canales, { nombre: name, url: u }];
    setCanales(await saveChannels(next));
    setNombre('');
    setMsg({ text: exists ? `"${name}" actualizado.` : `"${name}" guardado en tus canales.`, ok: true });
  };

  const remove = async (c: SavedChannel) => {
    setCanales(await saveChannels(canales.filter((x) => x.url !== c.url)));
    setMsg({ text: `"${c.nombre}" se borró de tus canales.`, ok: true });
  };

  const input =
    'w-full rounded-lg border border-white/15 bg-[#040814] px-3 py-2 text-xs text-white outline-none focus:border-[#F5B700]';
  const ghost =
    'flex items-center gap-1.5 rounded-lg border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 cursor-pointer';

  return (
    <div className="mt-4">
      <p className="text-xs text-slate-300">
        Pega el enlace de un canal en vivo (.m3u8) o de un video (.mp4).
      </p>
      <input
        autoFocus
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && play()}
        placeholder="https://.../canal.m3u8"
        className={`${input} mt-3`}
      />
      <input
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && void save()}
        placeholder="Nombre del canal (para guardarlo), ej: Canal 5"
        className={`${input} mt-2`}
      />
      <div className="mt-3 flex flex-wrap justify-between gap-2">
        <button type="button" onClick={() => onSelect(DEFAULT_VIDEO_SOURCE)} className={ghost}>
          Volver a Telemundo
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={() => void save()} className={ghost}>
            <Star className="h-3.5 w-3.5 text-[#F5B700]" />
            Guardar canal
          </button>
          <button
            type="button"
            onClick={play}
            className="rounded-lg bg-[#F5B700] px-4 py-2 text-xs font-bold text-[#060B19] hover:bg-[#ffca2c] cursor-pointer"
          >
            Poner en pantalla
          </button>
        </div>
      </div>

      {msg && (
        <p className={`mt-2 text-[11px] ${msg.ok ? 'text-emerald-300' : 'text-amber-300'}`}>{msg.text}</p>
      )}

      <div className="mt-4 border-t border-white/10 pt-3">
        <h3 className="text-xs font-bold text-white">Mis canales ({canales.length})</h3>
        {canales.length === 0 ? (
          <p className="mt-1 text-[11px] text-slate-500">
            Aún no tienes canales guardados. Pega un enlace, ponle nombre y dale "Guardar canal".
          </p>
        ) : (
          <ul className="mt-2 max-h-[34vh] space-y-1 overflow-y-auto pr-1">
            {canales.map((c) => {
              const playing = current.kind === 'tv' && current.url === c.url;
              return (
                <li
                  key={c.url}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 ${
                    playing ? 'bg-[#9E1B32]/40 ring-1 ring-[#9E1B32]' : 'bg-white/5'
                  }`}
                >
                  <Tv className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => onSelect({ kind: 'tv', url: c.url, label: c.nombre })}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                    title="Ver este canal"
                  >
                    <div className="truncate text-xs font-semibold text-white">
                      {c.nombre}
                      {playing && <span className="ml-2 text-[10px] text-[#F5B700]">● EN PANTALLA</span>}
                    </div>
                    <div className="truncate text-[10px] text-slate-500">{c.url}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUrl(c.url);
                      setNombre(c.nombre);
                    }}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                    title="Editar (cambia el nombre o el enlace y dale Guardar)"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(c)}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
                    title="Borrar canal"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------- Pestaña Juego / Ventana (Roblox en la pantalla) ----------

interface Ventana {
  id: string;
  name: string;
  tipo: 'ventana' | 'pantalla';
  thumb: string | null;
  roblox: boolean;
}

function GameTab({ onSelect }: { onSelect: (s: VideoSource) => void }) {
  const [ventanas, setVentanas] = useState<Ventana[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch('/api/ventanas', { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as { ventanas: Ventana[] };
      setVentanas(d.ventanas);
    } catch {
      setError('Esto solo funciona en la app instalada en tu PC.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const hasRoblox = ventanas?.some((v) => v.roblox);

  return (
    <div className="mt-4">
      <p className="text-xs text-slate-300">
        Abre <b>Roblox</b> (o cualquier juego) y elige su ventana: se verá en la pantallota. Luego
        dale <b>"Jugar"</b> en la barra de abajo para controlarlo.
      </p>
      <div className="mt-2 flex items-center justify-between">
        {ventanas && !hasRoblox ? (
          <p className="text-[11px] text-amber-300">
            No veo Roblox abierto. Ábrelo (sin minimizar) y dale Actualizar.
          </p>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => void load()}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-amber-300">{error}</p>}
      {ventanas && (
        <div className="mt-3 grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
          {ventanas.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelect({ kind: 'captura', url: v.id, label: v.name })}
              className={`overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                v.roblox
                  ? 'border-[#F5B700]/70 bg-[#F5B700]/10 hover:border-[#F5B700]'
                  : 'border-white/10 bg-white/5 hover:border-white/30'
              }`}
            >
              <div className="aspect-video w-full bg-black">
                {v.thumb && <img src={v.thumb} alt="" className="h-full w-full object-contain" />}
              </div>
              <div className="flex items-center gap-1.5 p-2">
                {v.tipo === 'pantalla' ? (
                  <Monitor className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                ) : (
                  <Gamepad2 className={`h-3.5 w-3.5 shrink-0 ${v.roblox ? 'text-[#F5B700]' : 'text-slate-400'}`} />
                )}
                <span className="truncate text-[11px] font-semibold text-white">{v.name}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
