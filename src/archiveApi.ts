// Cliente del buscador de Internet Archive.
// En la app de PC usa el servidor local (/api/archive/...); en el navegador va directo a archive.org.

export interface ArchiveItem {
  id: string;
  title: string;
  year: number | string | null;
  downloads: number;
}

export interface ArchiveFile {
  name: string;
  label: string;
  length: number | null;
  url: string;
}

export function archiveThumb(id: string): string {
  return `https://archive.org/services/img/${encodeURIComponent(id)}`;
}

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

export async function searchArchive(q: string): Promise<ArchiveItem[]> {
  try {
    const d = await getJson<{ items: ArchiveItem[] }>(
      `/api/archive/search?q=${encodeURIComponent(q)}`,
    );
    return d.items;
  } catch {
    // Sin servidor local (versión navegador): directo a archive.org
    const url =
      'https://archive.org/services/search/v1/scrape?' +
      new URLSearchParams({
        q: `(${q}) AND mediatype:movies`,
        fields: 'identifier,title,year,downloads',
        sorts: 'downloads desc',
        count: '100',
      }).toString();
    const d = await getJson<{
      items: Array<{ identifier: string; title?: string | string[]; year?: number; downloads?: number }>;
    }>(url);
    return (d.items || []).slice(0, 60).map((it) => ({
      id: it.identifier,
      title: (Array.isArray(it.title) ? it.title[0] : it.title) || it.identifier,
      year: it.year ?? null,
      downloads: it.downloads ?? 0,
    }));
  }
}

export async function getArchiveFiles(
  id: string,
): Promise<{ title: string; files: ArchiveFile[] }> {
  try {
    return await getJson<{ title: string; files: ArchiveFile[] }>(
      `/api/archive/files?id=${encodeURIComponent(id)}`,
    );
  } catch {
    const d = await getJson<{
      metadata?: { title?: string | string[] };
      files?: Array<{ name: string; format?: string; length?: string; title?: string }>;
    }>(`https://archive.org/metadata/${encodeURIComponent(id)}`);
    const t = d.metadata?.title;
    const files = (d.files || [])
      .filter((f) => /\.(mp4|m4v|webm|ogv)$/i.test(f.name) && !/\.thumbs\//i.test(f.name))
      .map((f) => {
        const path = f.name.split('/').map(encodeURIComponent).join('/');
        return {
          name: f.name,
          label: f.title || f.name.replace(/\.[^.]+$/, '').replace(/_+/g, ' '),
          length: f.length ? Number(f.length) : null,
          url: `https://archive.org/download/${encodeURIComponent(id)}/${path}`,
        };
      });
    return { title: (Array.isArray(t) ? t[0] : t) || id, files };
  }
}

/**
 * Saca el identificador de un link de archive.org, por ejemplo:
 *  https://archive.org/details/mi-video            -> { id: 'mi-video' }
 *  https://archive.org/details/mi-video/parte2.mp4 -> { id: 'mi-video', file: 'parte2.mp4' }
 *  https://archive.org/download/mi-video/a.mp4     -> { id: 'mi-video', file: 'a.mp4' }
 */
export function parseArchiveLink(text: string): { id: string; file?: string } | null {
  const m = text
    .trim()
    .match(/^(?:https?:\/\/)?(?:www\.)?archive\.org\/(?:details|download|embed)\/([A-Za-z0-9._-]+)(?:\/([^?#]+))?/i);
  if (!m) return null;
  let file: string | undefined;
  if (m[2]) {
    try {
      file = decodeURIComponent(m[2]);
    } catch {
      file = m[2];
    }
  }
  return { id: m[1], file };
}
