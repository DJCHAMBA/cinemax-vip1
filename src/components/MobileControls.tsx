// Controles táctiles para el celular: palanca para caminar y botón de saltar.
// Funcionan "apretando" las teclas W A S D y J por dentro, así sirven en el lobby y en las salas.
import { useEffect, useRef, useState } from 'react';

const press = (code: string, down: boolean) =>
  window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true }));

export function MobileControls() {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const held = useRef<Set<string>>(new Set());
  const pointer = useRef<number | null>(null);

  const setKeys = (want: Set<string>) => {
    for (const k of held.current) if (!want.has(k)) press(k, false);
    for (const k of want) if (!held.current.has(k)) press(k, true);
    held.current = want;
  };
  useEffect(() => () => setKeys(new Set()), []);

  const move = (cx: number, cy: number) => {
    const r = base.current!.getBoundingClientRect();
    const R = r.width / 2;
    let dx = cx - (r.left + R);
    let dy = cy - (r.top + R);
    const len = Math.hypot(dx, dy);
    if (len > R) {
      dx = (dx / len) * R;
      dy = (dy / len) * R;
    }
    setKnob({ x: dx, y: dy });
    const want = new Set<string>();
    const dead = R * 0.28;
    if (dy < -dead) want.add('KeyW');
    if (dy > dead) want.add('KeyS');
    if (dx < -dead) want.add('KeyA');
    if (dx > dead) want.add('KeyD');
    // palanca hasta el borde = correr
    if (Math.hypot(dx, dy) > R * 0.9) want.add('ShiftLeft');
    setKeys(want);
  };
  const end = () => {
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    setKeys(new Set());
  };

  return (
    <>
      <div
        ref={base}
        className="pointer-events-auto fixed bottom-6 left-6 z-[45] h-32 w-32 touch-none select-none rounded-full border border-white/25 bg-black/35 backdrop-blur-sm"
        onPointerDown={(e) => {
          pointer.current = e.pointerId;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          move(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => pointer.current === e.pointerId && move(e.clientX, e.clientY)}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 rounded-full border border-white/40 bg-white/30 shadow-lg"
          style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
        />
        <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] text-white/60">Caminar · al borde = correr</span>
      </div>
      <button
        type="button"
        className="pointer-events-auto fixed bottom-10 right-24 z-[45] grid h-16 w-16 touch-none select-none place-items-center rounded-full border border-white/25 bg-black/40 text-xs font-bold text-white backdrop-blur-sm active:bg-white/30"
        onPointerDown={() => press('KeyJ', true)}
        onPointerUp={() => press('KeyJ', false)}
        onPointerCancel={() => press('KeyJ', false)}
      >
        Saltar
      </button>
    </>
  );
}
