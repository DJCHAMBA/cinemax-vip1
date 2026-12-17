// Canales en vivo guardados.
// En la app de PC se guardan en Documentos\CineMax VIP\canales.json;
// en el navegador, en la memoria del navegador.

export interface SavedChannel {
  nombre: string;
  url: string;
}

const LS_KEY = 'cinemax-canales';

function readLocal(): SavedChannel[] {
  try {
    const d = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
    return Array.isArray(d) ? d : [];
  } catch {
    return [];
  }
}

export async function loadChannels(): Promise<SavedChannel[]> {
  try {
    const r = await fetch('/api/canales', { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    const d = (await r.json()) as { canales: SavedChannel[] };
    return d.canales;
  } catch {
    return readLocal();
  }
}

export async function saveChannels(list: SavedChannel[]): Promise<SavedChannel[]> {
  try {
    const r = await fetch('/api/canales', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(list),
    });
    if (!r.ok) throw new Error(String(r.status));
    const d = (await r.json()) as { canales: SavedChannel[] };
    return d.canales;
  } catch {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(list));
    } catch {
      /* sin espacio: se queda solo en esta sesión */
    }
    return list;
  }
}
