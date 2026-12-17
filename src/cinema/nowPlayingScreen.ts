// Muestra en la pantalla de la sala la canción que suena en el teléfono (PocoyiTUBE Music)
import * as THREE from 'three';
import { musicPlayer, type MusicState } from '../audio/musicPlayer';
import { remoteUrl } from '../mobile';

const FONT = '"Segoe UI Variable Display", "Segoe UI", -apple-system, Roboto, sans-serif';

function fmt(t: number) {
  if (!Number.isFinite(t) || t < 0) t = 0;
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// recorta el texto con "…" si no cabe
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

export function createNowPlayingScreen(
  scene: THREE.Scene,
  o: { w: number; h: number; y: number; z: number },
  isActive: () => boolean,
) {
  const CW = 2048;
  const CH = Math.round((CW * o.h) / o.w);
  const canvas = document.createElement('canvas');
  canvas.width = CW;
  canvas.height = CH;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  const geo = new THREE.PlaneGeometry(o.w, o.h);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(0, o.y, o.z + 0.06);
  mesh.renderOrder = 5;
  mesh.visible = false;
  scene.add(mesh);

  let cover: HTMLImageElement | null = null;
  let coverId = '';
  let state: MusicState = musicPlayer.state;

  const loadCover = (s: MusicState) => {
    const t = s.current;
    if (!t || t.id === coverId) return;
    coverId = t.id;
    cover = null;
    if (!t.thumbnail) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    // pasa por el servidor de la app para que la imagen se pueda usar en la pantalla 3D
    img.src = t.thumbnail.startsWith('http') ? remoteUrl(`/api/ytm/img?u=${encodeURIComponent(t.thumbnail)}`) : t.thumbnail;
    img.onload = () => {
      if (coverId === t.id) {
        cover = img;
        draw();
      }
    };
  };

  function draw() {
    const t = state.current;
    if (!t) return;
    const s = CH / 1000; // escala
    ctx.clearRect(0, 0, CW, CH);

    // fondo: la portada muy borrosa (colores de la canción)
    ctx.fillStyle = '#0b0b0e';
    ctx.fillRect(0, 0, CW, CH);
    if (cover) {
      ctx.save();
      ctx.filter = 'blur(70px) saturate(170%) brightness(55%)';
      ctx.drawImage(cover, -CW * 0.1, -CH * 0.6, CW * 1.2, CW * 1.2);
      ctx.restore();
    }
    const g = ctx.createLinearGradient(0, 0, 0, CH);
    g.addColorStop(0, 'rgba(0,0,0,0.15)');
    g.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CW, CH);

    // portada
    const size = Math.round(CH * 0.62);
    const cx = Math.round(CW * 0.12);
    const cy = Math.round((CH - size) / 2);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 60 * s;
    ctx.shadowOffsetY = 20 * s;
    roundRect(ctx, cx, cy, size, size, 28 * s);
    ctx.fillStyle = '#222';
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(ctx, cx, cy, size, size, 28 * s);
    ctx.clip();
    if (cover) ctx.drawImage(cover, cx, cy, size, size);
    else {
      ctx.fillStyle = '#2c2c30';
      ctx.fillRect(cx, cy, size, size);
      ctx.fillStyle = '#5a5a60';
      ctx.font = `${Math.round(size * 0.4)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♫', cx + size / 2, cy + size / 2);
    }
    ctx.restore();

    // textos
    const tx = cx + size + Math.round(CW * 0.05);
    const maxW = CW - tx - CW * 0.08;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#FF453A';
    ctx.font = `700 ${Math.round(38 * s)}px ${FONT}`;
    ctx.fillText(state.playing || state.loading ? 'SONANDO AHORA' : 'EN PAUSA', tx, cy + 70 * s);

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(104 * s)}px ${FONT}`;
    ctx.fillText(fit(ctx, t.title, maxW), tx, cy + 200 * s);

    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `500 ${Math.round(64 * s)}px ${FONT}`;
    ctx.fillText(fit(ctx, t.channel || '', maxW), tx, cy + 290 * s);

    if (t.album) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = `400 ${Math.round(44 * s)}px ${FONT}`;
      ctx.fillText(fit(ctx, t.album, maxW), tx, cy + 360 * s);
    }

    // barra de progreso
    const dur = state.duration || t.duration || 0;
    const pct = dur > 0 ? Math.min(1, state.position / dur) : 0;
    const by = cy + size - 70 * s;
    const bh = 14 * s;
    roundRect(ctx, tx, by, maxW, bh, bh / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fill();
    if (pct > 0) {
      roundRect(ctx, tx, by, Math.max(bh, maxW * pct), bh, bh / 2);
      ctx.fillStyle = '#7ED6E8';
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = `500 ${Math.round(36 * s)}px ${FONT}`;
    ctx.fillText(fmt(state.position), tx, by + 70 * s);
    ctx.textAlign = 'right';
    ctx.fillText(`-${fmt(Math.max(0, dur - state.position))}`, tx + maxW, by + 70 * s);

    // marca
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = `700 ${Math.round(34 * s)}px ${FONT}`;
    ctx.fillText('PocoyiTUBE Music', CW - CW * 0.03, CH - 40 * s);

    texture.needsUpdate = true;
  }

  // se ve cuando hay una canción sonando (o cargando) en la sala donde estás
  let target = 0;
  let lastDraw = 0;
  const unsub = musicPlayer.subscribe((s) => {
    const changed = s.current?.id !== state.current?.id || s.playing !== state.playing || s.loading !== state.loading;
    state = s;
    loadCover(s);
    target = s.current && (s.playing || s.loading) ? 1 : 0;
    const now = performance.now();
    if (target && (changed || now - lastDraw > 400)) {
      lastDraw = now;
      draw();
    }
  });

  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const want = target && isActive() ? 1 : 0;
    const op = material.opacity + (want - material.opacity) * 0.08;
    material.opacity = Math.abs(op - want) < 0.01 ? want : op;
    mesh.visible = material.opacity > 0.001;
  };
  tick();

  return {
    dispose() {
      cancelAnimationFrame(raf);
      unsub();
      scene.remove(mesh);
      geo.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
