// Versión para celular (APK de Android con Capacitor).
// En el celular no hay "servidor" propio: lo que necesita la PC (YouTube Music, salas, TV, Internet Archive...)
// se pide a la PC del amigo/anfitrión cuando estás conectado en el modo online.
import { online } from './online';

export const IS_MOBILE: boolean =
  import.meta.env.VITE_MOBILE === '1' || !!(window as unknown as { Capacitor?: unknown }).Capacitor;

const REMOTE = /^\/(api\/|salas-media\/|archive-media\/|tv-proxy|tv-transcode)/;

/** En el celular, las direcciones /api/... van a la PC conectada */
export function remoteUrl(url: string): string {
  if (!IS_MOBILE || !online.base || !REMOTE.test(url)) return url;
  return online.base + url;
}

export function installMobile() {
  if (!IS_MOBILE) return;
  document.documentElement.classList.add('cmx-mobile');
  const realFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string') return realFetch(remoteUrl(input), init);
    return realFetch(input, init);
  };
  // botón "atrás" del celular = tecla Esc (cierra menús, el teléfono o te saca de la sala)
  try {
    history.pushState({ cmx: 1 }, '');
    window.addEventListener('popstate', () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape', bubbles: true }));
      history.pushState({ cmx: 1 }, '');
    });
  } catch {
    /* sin historial */
  }
  // pantalla siempre encendida mientras ves algo (si el celular lo permite)
  const wake = async () => {
    try {
      await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<unknown> } }).wakeLock?.request('screen');
    } catch {
      /* no disponible */
    }
  };
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wake());
  wake();
}
