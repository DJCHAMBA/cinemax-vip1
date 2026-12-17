import { useState } from 'react';
import { Copy, Globe, LogOut, Users, X } from 'lucide-react';
import { online, ONLINE_PORT, useOnline } from '../online';
import { IS_MOBILE } from '../mobile';

const saved = (k: string, d: string) => {
  try {
    return localStorage.getItem(k) || d;
  } catch {
    return d;
  }
};
const save = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* sin espacio */
  }
};

function locText(loc: string | undefined): string {
  if (!loc) return 'entrando...';
  if (loc === 'lobby') return 'en el lobby';
  return loc === '1' ? 'en la Sala 1' : `en la Sala ${loc}`;
}

/** Botón y panel del modo online (Radmin VPN). */
export function OnlinePanel({ myLoc, alignLeft = false }: { myLoc: string; alignLeft?: boolean }) {
  const snap = useOnline();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(() => saved('cmx-online-nombre', IS_MOBILE ? 'Celular' : 'Jugador'));
  const [ip, setIp] = useState(() => saved('cmx-online-ip', ''));
  const join = () => {
    save('cmx-online-nombre', name);
    save('cmx-online-ip', ip);
    online.join(ip, name);
  };
  const [copied, setCopied] = useState(false);

  const connected = snap.status === 'connected';
  const radminIp = snap.hostIps.find((x) => x.startsWith('26.')) ?? snap.hostIps[0];
  const btn =
    'flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer';

  return (
    <div className={`pointer-events-auto absolute top-4 z-30 flex flex-col gap-2 ${alignLeft ? 'left-0 items-start !z-[50]' : 'right-4 items-end'}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`${btn} border shadow-xl ${
          connected
            ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
            : 'border-white/15 bg-[#070E20]/90 text-slate-100 hover:border-[#F5B700]/60'
        }`}
      >
        <Globe className="h-3.5 w-3.5" />
        {connected ? `Online · ${snap.peers.length + 1}` : 'Online'}
      </button>

      {open && (
        <div className="cmx-sheet max-h-[80dvh] w-80 rounded-2xl border border-white/15 bg-[#070E20]/95 p-4 text-left shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <Users className="h-4 w-4 text-[#F5B700]" /> Ver con un compa
            </h2>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {!connected && snap.status !== 'connecting' && (
            <>
              {IS_MOBILE ? (
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  En tu PC abre CineMax VIP y dale <b className="text-slate-200">"Crear sala online"</b>. Conecta el celular
                  al <b className="text-slate-200">mismo WiFi</b> y escribe aquí la IP que dice la PC (la que empieza con
                  192.168...). Así el celular usa las salas, la música y la TV de tu PC.
                </p>
              ) : (
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  Los dos deben estar en la misma red de <b className="text-slate-200">Radmin VPN</b> (o el celular en el
                  mismo WiFi). Uno crea la sala y el otro se une con su IP.
                </p>
              )}
              <label className="mt-3 block text-[11px] text-slate-400">Tu nombre</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#040814] px-3 py-2 text-xs text-white outline-none focus:border-[#F5B700]"
              />
              {!IS_MOBILE && (
                <button
                  type="button"
                  onClick={() => void online.host(name)}
                  className={`${btn} mt-3 w-full bg-[#F5B700] text-[#060B19] hover:bg-[#ffca2c]`}
                >
                  Crear sala online (yo invito)
                </button>
              )}
              <div className="mt-3 flex gap-2">
                <input
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && join()}
                  placeholder={IS_MOBILE ? 'IP de tu PC (192.168.x.x)' : 'IP de tu compa (26.x.x.x)'}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#040814] px-3 py-2 text-xs text-white outline-none focus:border-[#F5B700]"
                />
                <button
                  type="button"
                  onClick={join}
                  className={`${btn} border border-white/15 bg-white/5 text-slate-100 hover:bg-white/10`}
                >
                  Unirme
                </button>
              </div>
            </>
          )}

          {snap.status === 'connecting' && (
            <p className="mt-3 text-xs text-slate-300">{snap.error ?? 'Conectando...'}</p>
          )}
          {snap.status === 'error' && snap.error && (
            <p className="mt-3 text-[11px] leading-relaxed text-amber-300">{snap.error}</p>
          )}

          {connected && (
            <>
              {snap.role === 'host' && radminIp && (
                <div className="mt-3 rounded-xl bg-[#F5B700]/10 p-3">
                  <p className="text-[11px] text-slate-300">Pásale esta IP a tu compa:</p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-bold text-[#F5B700]">{radminIp}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(radminIp).catch(() => {});
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1500);
                      }}
                      className="flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] text-white hover:bg-white/20 cursor-pointer"
                    >
                      <Copy className="h-3 w-3" /> {copied ? 'Copiada' : 'Copiar'}
                    </button>
                  </div>
                  {!radminIp.startsWith('26.') && (
                    <p className="mt-1 text-[10px] text-amber-300">
                      No veo tu IP de Radmin VPN (26.x.x.x). ¿Está abierto Radmin y conectado a una red?
                    </p>
                  )}
                  {snap.hostIps.filter((x) => !x.startsWith('26.')).length > 0 && (
                    <p className="mt-1 text-[10px] text-slate-400">
                      Celular en el mismo WiFi:{' '}
                      <b className="font-mono text-sky-300">{snap.hostIps.filter((x) => !x.startsWith('26.')).join(' · ')}</b>
                    </p>
                  )}
                  <p className="mt-1 text-[10px] text-slate-500">Puerto {ONLINE_PORT}</p>
                </div>
              )}
              <h3 className="mt-3 text-xs font-bold text-white">En el cine</h3>
              <ul className="mt-1 space-y-1">
                <li className="flex items-center gap-2 text-xs text-slate-200">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: snap.me?.color }} />
                  {snap.me?.name} (tú) <span className="text-slate-500">{locText(myLoc)}</span>
                </li>
                {snap.peers.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 text-xs text-slate-200">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
                    {p.name} <span className="text-slate-500">{locText(snap.locs[p.id])}</span>
                  </li>
                ))}
                {snap.peers.length === 0 && (
                  <li className="text-[11px] text-slate-500">Esperando a que tu compa se una...</li>
                )}
              </ul>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                Si uno pausa, adelanta o cambia el video de una sala, al otro también le cambia.
              </p>
              <button
                type="button"
                onClick={() => online.disconnect()}
                className={`${btn} mt-3 w-full border border-white/10 text-slate-300 hover:bg-white/5`}
              >
                <LogOut className="h-3.5 w-3.5" /> Salir del modo online
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
