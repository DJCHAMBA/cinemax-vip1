// Datos del iPhone (ajustes, notas, llamadas) guardados en Documentos\CineMax VIP\telefono.json
export type Note = { id: string; text: string; at: number };
export type Call = { num: string; at: number };
export type City = { name: string; lat: number; lon: number };
export type PhoneData = {
  wallpaper: number;
  frame: number;
  brightness: number;
  boldText: boolean;
  city: City;
  notes: Note[];
  calls: Call[];
  name: string;
};

type Listener = (d: PhoneData) => void;

export const WALLPAPERS = [
  'radial-gradient(120% 70% at 15% 10%,#ff6a3d 0%,transparent 55%),radial-gradient(110% 70% at 90% 35%,#b83cff 0%,transparent 60%),radial-gradient(120% 80% at 30% 95%,#1e4dff 0%,transparent 65%),#0b0820',
  'radial-gradient(100% 60% at 80% 0%,#3ee6c4 0%,transparent 60%),radial-gradient(120% 80% at 0% 100%,#0b6bff 0%,transparent 60%),#04122b',
  'radial-gradient(120% 70% at 50% 0%,#ffcf6b 0%,transparent 55%),radial-gradient(120% 90% at 50% 100%,#ff3d6e 0%,transparent 60%),#2a0716',
  'linear-gradient(180deg,#1b1b1f 0%,#000 100%)',
  'radial-gradient(90% 60% at 30% 20%,#6dd5ff 0%,transparent 60%),radial-gradient(90% 70% at 80% 80%,#ff9ad5 0%,transparent 60%),#3b2f6b',
  'radial-gradient(120% 70% at 50% 30%,#2bd66a 0%,transparent 55%),radial-gradient(100% 60% at 50% 100%,#0a5c3a 0%,transparent 60%),#021a10',
];
export const FRAMES: { name: string; bg: string; btn: string }[] = [
  { name: 'Titanio natural', bg: 'linear-gradient(135deg,#a8a49c 0%,#6f6c66 18%,#d4d0c8 40%,#77746e 62%,#b9b5ad 82%,#64615b 100%)', btn: 'linear-gradient(90deg,#5d5b57,#9a968f,#5d5b57)' },
  { name: 'Titanio negro', bg: 'linear-gradient(135deg,#4a4a4d 0%,#1e1e20 20%,#5c5c60 42%,#232326 64%,#444447 84%,#18181a 100%)', btn: 'linear-gradient(90deg,#1d1d1f,#4b4b4e,#1d1d1f)' },
  { name: 'Titanio blanco', bg: 'linear-gradient(135deg,#f2f1ee 0%,#c9c7c2 18%,#ffffff 40%,#cfcdc8 62%,#efede9 82%,#bebcb7 100%)', btn: 'linear-gradient(90deg,#bdbbb6,#f4f3f0,#bdbbb6)' },
  { name: 'Titanio desierto', bg: 'linear-gradient(135deg,#d8bfa3 0%,#9c8268 18%,#ecd7bf 40%,#a58b70 62%,#d4bb9f 82%,#8f765d 100%)', btn: 'linear-gradient(90deg,#8f765d,#d9c2a7,#8f765d)' },
];

const DEFAULTS: PhoneData = {
  wallpaper: 0,
  frame: 0,
  brightness: 1,
  boldText: false,
  city: { name: 'Mexicali', lat: 32.6245, lon: -115.4523 },
  notes: [],
  calls: [],
  name: 'iPhone',
};

class PhoneStore {
  data: PhoneData = DEFAULTS;
  private listeners = new Set<Listener>();
  private loaded = false;
  private timer = 0;
  subscribe(fn: Listener) {
    this.listeners.add(fn);
    fn(this.data);
    if (!this.loaded) this.load();
    return () => {
      this.listeners.delete(fn);
    };
  }
  private async load() {
    this.loaded = true;
    try {
      const d = await (await fetch('/api/telefono/estado')).json();
      this.data = { ...DEFAULTS, ...d, city: d.city?.name ? d.city : DEFAULTS.city };
      this.listeners.forEach((l) => l(this.data));
    } catch {
      /* primera vez */
    }
  }
  set(patch: Partial<PhoneData>) {
    this.data = { ...this.data, ...patch };
    this.listeners.forEach((l) => l(this.data));
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      fetch('/api/telefono/estado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.data) }).catch(() => {});
    }, 400);
  }
}

export const phoneStore = new PhoneStore();
