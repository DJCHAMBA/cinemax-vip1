// Estado compartido del navegador + conexión rápida con el motor (cuadros de video y clics)
type BrowserState = { open: boolean; minimized: boolean; onScreen: boolean; running: boolean };
type Listener = (s: BrowserState) => void;
type FrameListener = (frame: ImageBitmap) => void;

class BrowserStore {
  state: BrowserState = { open: false, minimized: false, onScreen: true, running: false };
  private listeners = new Set<Listener>();
  private frameListeners = new Set<FrameListener>();
  private ws: WebSocket | null = null;
  private retry = 0;
  /** último cuadro de la página (lo usan la ventana y la pantalla del cine) */
  frame: ImageBitmap | null = null;
  private decoding = false;
  private queued: Blob | null = null;

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }
  onFrame(fn: FrameListener) {
    this.frameListeners.add(fn);
    if (this.frame) fn(this.frame);
    return () => {
      this.frameListeners.delete(fn);
    };
  }
  set(patch: Partial<BrowserState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l(this.state));
    if (this.state.running) this.connect();
    else this.disconnect();
  }
  openBrowser() {
    this.set({ open: true, minimized: false, running: true });
  }
  close() {
    this.set({ open: false, minimized: false, running: false });
    fetch('/api/navegador/cerrar', { method: 'POST' }).catch(() => {});
  }

  /** manda un clic / tecla / rueda al navegador */
  send(ev: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(ev));
    else fetch('/api/navegador/input', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ev) }).catch(() => {});
  }

  private connect() {
    if (this.ws) return;
    const ws = new WebSocket(`ws://${location.host}/api/navegador/ws`);
    ws.binaryType = 'blob';
    this.ws = ws;
    ws.onmessage = (e) => {
      if (typeof e.data === 'string') return;
      this.queued = e.data as Blob;
      this.decode();
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.state.running) this.retry = window.setTimeout(() => this.connect(), 800);
    };
  }
  private disconnect() {
    window.clearTimeout(this.retry);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
  // decodifica fuera del hilo principal; si llegan cuadros más rápido, se queda con el más nuevo
  private async decode() {
    if (this.decoding || !this.queued) return;
    this.decoding = true;
    const blob = this.queued;
    this.queued = null;
    try {
      const bmp = await createImageBitmap(blob);
      const old = this.frame;
      this.frame = bmp;
      this.frameListeners.forEach((l) => l(bmp));
      old?.close();
    } catch {
      /* cuadro dañado */
    }
    this.decoding = false;
    if (this.queued) this.decode();
  }
}

export const browserStore = new BrowserStore();
