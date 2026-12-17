// Modo online (Radmin VPN): conexión con el anfitrión, personajes y video sincronizado.
import { useSyncExternalStore } from 'react';
import type { VideoSource } from './types/cinema';

export const ONLINE_PORT = 47810;

export interface PeerInfo {
  id: number;
  name: string;
  color: string;
}

export interface PeerPose {
  loc: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  sentado: boolean;
  t: number;
}

export interface VideoSyncMsg {
  type: 'video';
  sala: number | string;
  source?: VideoSource;
  playing?: boolean;
  time?: number;
  sentAt?: number;
  srvAt?: number;
  from?: number;
}

export type OnlineRole = 'off' | 'host' | 'guest';

export interface ChatMsg {
  type: 'chat';
  from: PeerInfo;
  text: string;
  at: number;
}

export interface OnlineSnapshot {
  role: OnlineRole;
  status: 'off' | 'connecting' | 'connected' | 'error';
  error: string | null;
  me: PeerInfo | null;
  peers: PeerInfo[];
  hostIps: string[];
  /** dónde está cada persona (para la lista) */
  locs: Record<number, string>;
}

type Listener = () => void;

class OnlineStore {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private videoListeners = new Set<(m: VideoSyncMsg) => void>();
  private lastPoseSent = 0;
  private lastLoc = '';
  private retry: number | null = null;
  private wantName = 'Jugador';
  private wantUrl = '';
  /** diferencia entre el reloj del anfitrión y el mío */
  private clockOffset = 0;
  /** http://IP:47810 del anfitrión cuando eres invitado */
  base = '';
  poses = new Map<number, PeerPose>();
  snap: OnlineSnapshot = {
    role: 'off',
    status: 'off',
    error: null,
    me: null,
    peers: [],
    hostIps: [],
    locs: {},
  };

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getSnapshot = () => this.snap;

  private set(partial: Partial<OnlineSnapshot>) {
    this.snap = { ...this.snap, ...partial };
    this.listeners.forEach((l) => l());
  }

  onVideo(cb: (m: VideoSyncMsg) => void) {
    this.videoListeners.add(cb);
    return () => {
      this.videoListeners.delete(cb);
    };
  }

  get active() {
    return this.snap.status === 'connected';
  }

  /** Los videos del anfitrión (/salas-media/..., /archive-media/...) vistos desde el invitado */
  mediaUrl(url: string): string {
    if (this.snap.role === 'guest' && this.base && url.startsWith('/')) return this.base + url;
    return url;
  }

  async host(name: string) {
    this.disconnect();
    this.set({ role: 'host', status: 'connecting', error: null });
    try {
      const r = await fetch('/api/online/host', { cache: 'no-store' });
      const d = (await r.json()) as { ips?: string[]; error?: string };
      if (!r.ok) throw new Error(d.error || 'No se pudo crear la sala online');
      this.set({ hostIps: d.ips || [] });
      this.base = '';
      this.open(`ws://127.0.0.1:${ONLINE_PORT}/sync`, name);
    } catch (e) {
      this.set({ role: 'off', status: 'error', error: String((e as Error).message || e) });
    }
  }

  join(ip: string, name: string) {
    this.disconnect();
    const clean = ip.trim().replace(/^https?:\/\//, '').replace(/[:/].*$/, '');
    if (!/^[\w.-]+$/.test(clean)) {
      this.set({ status: 'error', error: 'Escribe la IP de tu compa, por ejemplo 26.12.34.56' });
      return;
    }
    this.base = `http://${clean}:${ONLINE_PORT}`;
    this.set({ role: 'guest', status: 'connecting', error: null, hostIps: [] });
    this.open(`ws://${clean}:${ONLINE_PORT}/sync`, name);
  }

  private open(url: string, name: string) {
    this.wantUrl = url;
    this.wantName = name.trim().slice(0, 24) || 'Jugador';
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.set({ status: 'error', error: 'Dirección no válida' });
      return;
    }
    this.ws = ws;
    const timeout = window.setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN) {
        ws.close();
        this.set({
          status: 'error',
          error:
            'No se pudo conectar. Revisa que los dos estén en la misma red de Radmin VPN, que tu compa ya haya creado la sala y que Windows le haya dado permiso a CineMax VIP.',
        });
      }
    }, 8000);
    ws.onopen = () => {
      window.clearTimeout(timeout);
      ws.send(JSON.stringify({ type: 'hello', name: this.wantName }));
    };
    ws.onmessage = (ev) => {
      let m: Record<string, unknown>;
      try {
        m = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      this.handle(m);
    };
    ws.onclose = () => {
      window.clearTimeout(timeout);
      if (this.ws !== ws) return;
      this.ws = null;
      this.poses.clear();
      if (this.snap.status === 'connected') {
        // se cayó la conexión: reintentar
        this.set({ status: 'connecting', peers: [], error: 'Se perdió la conexión, reintentando...' });
        this.retry = window.setTimeout(() => this.open(this.wantUrl, this.wantName), 3000);
      } else if (this.snap.status === 'connecting' && !this.snap.error) {
        this.set({ status: 'error', error: 'No se pudo conectar con la sala online.' });
      }
    };
  }

  private handle(m: Record<string, unknown>) {
    switch (m.type) {
      case 'welcome': {
        if (typeof m.srvNow === 'number') this.clockOffset = m.srvNow - Date.now();
        const you = m.you as PeerInfo;
        const peers = (m.peers as PeerInfo[]) || [];
        this.set({ status: 'connected', error: null, me: you, peers });
        this.lastPoseSent = 0;
        const video = (m.video as Record<string, VideoSyncMsg>) || {};
        Object.values(video).forEach((v) => this.videoListeners.forEach((l) => l(v)));
        break;
      }
      case 'join': {
        const p = m.peer as PeerInfo;
        this.set({ peers: [...this.snap.peers.filter((x) => x.id !== p.id), p] });
        this.lastPoseSent = 0; // que el nuevo nos vea de inmediato
        break;
      }
      case 'leave': {
        const id = m.id as number;
        this.poses.delete(id);
        const locs = { ...this.snap.locs };
        delete locs[id];
        this.set({ peers: this.snap.peers.filter((x) => x.id !== id), locs });
        break;
      }
      case 'pose': {
        const id = m.id as number;
        const loc = String(m.loc);
        this.poses.set(id, {
          loc,
          x: Number(m.x),
          y: Number(m.y),
          z: Number(m.z),
          yaw: Number(m.yaw),
          sentado: !!m.sentado,
          t: performance.now(),
        });
        if (this.snap.locs[id] !== loc) this.set({ locs: { ...this.snap.locs, [id]: loc } });
        break;
      }
      case 'video':
        this.videoListeners.forEach((l) => l(m as unknown as VideoSyncMsg));
        break;
      case 'chat':
        this.chatListeners.forEach((l) => l(m as unknown as ChatMsg));
        break;
    }
  }

  chatListeners = new Set<(m: ChatMsg) => void>();
  onChat(fn: (m: ChatMsg) => void) {
    this.chatListeners.add(fn);
    return () => {
      this.chatListeners.delete(fn);
    };
  }
  sendChat(text: string) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(JSON.stringify({ type: 'chat', text }));
    return true;
  }

  /** Manda dónde estás parado (unas 8 veces por segundo). */
  sendPose(loc: string, x: number, y: number, z: number, yaw: number, sentado: boolean) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.active) return;
    const now = performance.now();
    if (now - this.lastPoseSent < 120 && loc === this.lastLoc) return;
    this.lastPoseSent = now;
    this.lastLoc = loc;
    this.ws.send(
      JSON.stringify({
        type: 'pose',
        loc,
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        z: Math.round(z * 100) / 100,
        yaw: Math.round(yaw * 1000) / 1000,
        sentado,
      }),
    );
  }

  sendVideo(msg: Omit<VideoSyncMsg, 'type' | 'sentAt' | 'from'>) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.active) return;
    this.ws.send(JSON.stringify({ ...msg, type: 'video', sentAt: Date.now() }));
  }

  /** Segundos que pasaron desde que el anfitrión recibió ese mensaje */
  secondsSince(srvAt?: number): number {
    if (!srvAt) return 0;
    return Math.max(0, (Date.now() + this.clockOffset - srvAt) / 1000);
  }

  peerById(id: number) {
    return this.snap.peers.find((p) => p.id === id);
  }

  disconnect() {
    if (this.retry) window.clearTimeout(this.retry);
    this.retry = null;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.poses.clear();
    if (this.snap.role === 'host') fetch('/api/online/stop').catch(() => {});
    this.base = '';
    this.set({ role: 'off', status: 'off', error: null, me: null, peers: [], locs: {}, hostIps: [] });
  }
}

export const online = new OnlineStore();

export function useOnline(): OnlineSnapshot {
  return useSyncExternalStore(online.subscribe, online.getSnapshot);
}
