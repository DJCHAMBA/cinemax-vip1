import * as THREE from 'three';
import { SalaInfo, VR_SALA, salaName } from '../types/cinema';
import { buildExtras, type CctvFeed, type Zone } from './lobbyExtras';

/** Caja que el jugador no puede atravesar (en planta, X/Z). */
export interface LobbyCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface LobbyDoor {
  sala: number;
  x: number;
  halfWidth: number;
  label: string;
}

export interface LobbySceneObjects {
  halfWidth: number;
  backZ: number;
  frontZ: number;
  ceilingY: number;
  colliders: LobbyCollider[];
  doors: LobbyDoor[];
  doorHitMeshes: THREE.Mesh[];
  animated: Array<(t: number) => void>;
  disposables: Array<{ dispose: () => void }>;
  /** límites por donde se puede caminar (incluye la plaza de afuera y los cuartos) */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** cuartos (proyección, gerencia) para mostrar su nombre */
  zones: Zone[];
  /** cámaras de seguridad que se ven en la oficina */
  cctv: CctvFeed[];
  /** ventanillas de la cabina de proyección (clic = ver esa sala) */
  salaViews: THREE.Mesh[];
  /** dónde empiezas (afuera, frente a la entrada) */
  spawn: THREE.Vector3;
  update: (t: number, x: number, z: number) => void;
}

// ---------- Texturas dibujadas en canvas ----------

function canvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  track: <T extends { dispose: () => void }>(t: T) => T,
  repeat?: [number, number],
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  weight: number,
  size: number,
  family = 'Outfit, "Plus Jakarta Sans", sans-serif',
) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    s -= 2;
  } while (s > 10);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const POSTER_GRADIENTS: Array<[string, string]> = [
  ['#0B3B8C', '#020617'],
  ['#7F1D1D', '#0A0A0A'],
  ['#065F46', '#03130E'],
  ['#6D28D9', '#0B0218'],
  ['#B45309', '#120802'],
  ['#0E7490', '#02121A'],
];

function drawPoster(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sala: number,
  titulo: string,
) {
  const [a, b] = POSTER_GRADIENTS[sala % POSTER_GRADIENTS.length];
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // rayos de luz
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.32);
    ctx.lineTo(i * (w / 5) - 20, 0);
    ctx.lineTo(i * (w / 5) + 20, 0);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F5B700';
  ctx.font = '700 26px Outfit, sans-serif';
  ctx.fillText(`SALA ${salaName(sala)}`, w / 2, 48);
  ctx.fillStyle = '#F8F7F4';
  ctx.font = '800 40px Outfit, sans-serif';
  const lines = wrapLines(ctx, titulo.toUpperCase(), w - 40).slice(0, 4);
  lines.forEach((ln, i) => {
    fitText(ctx, ln, w - 40, 800, 40);
    ctx.fillText(ln, w / 2, h * 0.6 + i * 46 - (lines.length - 1) * 23);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PRÓXIMA FUNCIÓN · HOY', w / 2, h - 36);
}

// ---------- Construcción del lobby ----------

export function buildLobby(scene: THREE.Scene, salas: SalaInfo[]): LobbySceneObjects {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const colliders: LobbyCollider[] = [];
  const animated: Array<(t: number) => void> = [];

  const box = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    solid = false,
  ) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    scene.add(m);
    if (solid) {
      colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    }
    return m;
  };
  const plane = (
    w: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rotY = 0,
  ) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    scene.add(m);
    return m;
  };
  const basic = (opts: THREE.MeshBasicMaterialParameters) =>
    track(new THREE.MeshBasicMaterial(opts));

  // Puertas: Sala 1 (Macro XE) + las salas de las carpetas
  const allSalas: Array<{ numero: number; titulo: string; poster: string | null; macro: boolean; vr?: boolean }> = [
    { numero: 1, titulo: 'Macro XE · Pantalla gigante', poster: null, macro: true },
    { numero: VR_SALA, titulo: 'Realidad Virtual · 3D', poster: null, macro: false, vr: true },
    ...salas.map((s) => ({
      numero: s.numero,
      titulo: s.titulo ?? (s.videos.length ? 'Función especial' : 'Sin película'),
      poster: s.poster,
      macro: false,
    })),
  ];
  const DOOR_SPACING = 5.2;
  const doorCount = allSalas.length;
  const halfWidth = Math.max(22, (doorCount * DOOR_SPACING) / 2 + 5);
  const backZ = -12;
  const frontZ = 26;
  const ceilingY = 7.6;
  const depth = frontZ - backZ;
  const midZ = (frontZ + backZ) / 2;

  // ---------- Materiales ----------
  const floorTex = canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#14161c';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 2; x++) {
          const shade = (x + y) % 2 === 0 ? '#1b1e26' : '#171920';
          ctx.fillStyle = shade;
          ctx.fillRect(x * 256 + 2, y * 256 + 2, 252, 252);
          // vetas de mármol
          ctx.strokeStyle = 'rgba(255,255,255,0.05)';
          ctx.lineWidth = 2;
          for (let k = 0; k < 4; k++) {
            ctx.beginPath();
            ctx.moveTo(x * 256 + Math.random() * 256, y * 256);
            ctx.bezierCurveTo(
              x * 256 + Math.random() * 256, y * 256 + 90,
              x * 256 + Math.random() * 256, y * 256 + 170,
              x * 256 + Math.random() * 256, y * 256 + 256,
            );
            ctx.stroke();
          }
        }
      }
    },
    track,
    [halfWidth / 2, depth / 4],
  );
  const floorMat = track(
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.22, metalness: 0.25 }),
  );
  const runnerMat = track(new THREE.MeshLambertMaterial({ color: 0x0b1f4d }));
  const wallMat = track(new THREE.MeshLambertMaterial({ color: 0x10131c }));
  const woodTex = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#3a2416';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        ctx.strokeStyle = `rgba(${90 + Math.random() * 40},${55 + Math.random() * 25},30,0.35)`;
        ctx.lineWidth = 1 + Math.random() * 2;
        const y = Math.random() * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 2);
        ctx.stroke();
      }
    },
    track,
    [4, 1],
  );
  const woodMat = track(new THREE.MeshLambertMaterial({ map: woodTex }));
  const ceilingMat = track(new THREE.MeshLambertMaterial({ color: 0x07080d }));
  const darkMat = track(new THREE.MeshLambertMaterial({ color: 0x0a0b10 }));
  const counterMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0b2a6b, roughness: 0.35, metalness: 0.3 }),
  );
  const counterTopMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.15, metalness: 0.1 }),
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd4a024, roughness: 0.3, metalness: 0.85 }),
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.9 }),
  );
  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9fc4ff,
      transparent: true,
      opacity: 0.16,
      roughness: 0.05,
      metalness: 0.1,
      depthWrite: false,
    }),
  );
  const yellowLight = basic({ color: 0xffd24a });
  const blueLight = basic({ color: 0x3b82f6 });
  const whiteLight = basic({ color: 0xf8fafc });
  const sofaMat = track(new THREE.MeshLambertMaterial({ color: 0x1e3a8a }));
  const plantMat = track(new THREE.MeshLambertMaterial({ color: 0x166534 }));
  const potMat = track(new THREE.MeshLambertMaterial({ color: 0x1f2937 }));

  // ---------- Piso, paredes y techo ----------
  box(halfWidth * 2, 0.2, depth, floorMat, 0, -0.1, midZ);
  // tapete azul de la entrada hasta las salas
  box(4.2, 0.02, depth - 2, runnerMat, 0, 0.011, midZ + 1);
  box(halfWidth * 2 - 6, 0.02, 3.4, runnerMat, 0, 0.012, backZ + 2.2);

  box(0.4, ceilingY, depth, wallMat, -halfWidth - 0.2, ceilingY / 2, midZ, true);
  box(0.4, ceilingY, depth, wallMat, halfWidth + 0.2, ceilingY / 2, midZ, true);
  // pared de las salas, con dos pasillos: sala de proyección (izq.) y gerencia (der.)
  const roomDoorXs = [-halfWidth + 2.6, halfWidth - 2.6];
  const wallSegs: Array<[number, number]> = [
    [-halfWidth - 0.4, roomDoorXs[0] - 1.0],
    [roomDoorXs[0] + 1.0, roomDoorXs[1] - 1.0],
    [roomDoorXs[1] + 1.0, halfWidth + 0.4],
  ];
  for (const [a, b] of wallSegs) box(b - a, ceilingY, 0.4, wallMat, (a + b) / 2, ceilingY / 2, backZ - 0.2, true);
  for (const x of roomDoorXs) box(2.0, ceilingY - 3.1, 0.4, wallMat, x, 3.1 + (ceilingY - 3.1) / 2, backZ - 0.2);
  box(halfWidth * 2, 0.3, depth, ceilingMat, 0, ceilingY + 0.15, midZ);

  // paneles de madera en la pared de las salas
  for (const [a, b] of wallSegs) {
    const a2 = Math.max(a, -halfWidth);
    const b2 = Math.min(b, halfWidth);
    box(b2 - a2, 2.2, 0.08, woodMat, (a2 + b2) / 2, 1.1, backZ + 0.02);
  }

  // Techo: paneles de luz y franja LED
  const panelGeo = track(new THREE.PlaneGeometry(3.2, 0.5));
  for (let x = -halfWidth + 5; x <= halfWidth - 5; x += 7) {
    for (let z = backZ + 4; z <= frontZ - 3; z += 6) {
      const p = new THREE.Mesh(panelGeo, whiteLight);
      p.position.set(x, ceilingY - 0.01, z);
      p.rotation.x = Math.PI / 2;
      scene.add(p);
    }
  }
  box(halfWidth * 2 - 1, 0.06, 0.12, blueLight, 0, ceilingY - 0.1, backZ + 0.3);
  box(0.12, 0.06, depth - 1, blueLight, -halfWidth + 0.15, ceilingY - 0.1, midZ);
  box(0.12, 0.06, depth - 1, blueLight, halfWidth - 0.15, ceilingY - 0.1, midZ);

  // Entrada de vidrio
  // (con hueco al centro para las puertas automáticas)
  const gw = halfWidth - 2.1;
  plane(gw, ceilingY, glassMat, -2.1 - gw / 2, ceilingY / 2, frontZ, Math.PI);
  plane(gw, ceilingY, glassMat, 2.1 + gw / 2, ceilingY / 2, frontZ, Math.PI);
  plane(4.2, ceilingY - 3.3, glassMat, 0, 3.3 + (ceilingY - 3.3) / 2, frontZ, Math.PI);
  colliders.push({ minX: -halfWidth, maxX: -2.1, minZ: frontZ - 0.2, maxZ: frontZ + 0.3 });
  colliders.push({ minX: 2.1, maxX: halfWidth, minZ: frontZ - 0.2, maxZ: frontZ + 0.3 });
  for (let x = -halfWidth; x <= halfWidth + 0.01; x += 4) {
    if (Math.abs(x) < 2.3) continue;
    box(0.12, ceilingY, 0.12, chromeMat, x, ceilingY / 2, frontZ);
  }
  for (const x of [-2.15, 2.15]) box(0.16, ceilingY, 0.16, chromeMat, x, ceilingY / 2, frontZ);

  // Columnas con aro de luz
  for (const cx of [-halfWidth / 2, halfWidth / 2]) {
    for (const cz of [2, 14]) {
      const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.55, ceilingY, 20)), darkMat);
      col.position.set(cx, ceilingY / 2, cz);
      scene.add(col);
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.58, 0.04, 8, 32)), yellowLight);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(cx, 3.2, cz);
      scene.add(ring);
      colliders.push({ minX: cx - 0.7, maxX: cx + 0.7, minZ: cz - 0.7, maxZ: cz + 0.7 });
    }
  }

  // ---------- Letrero principal ----------
  const brandTex = canvasTexture(
    1024,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#04091a';
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = '#F5B700';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#F5B700';
      ctx.font = '900 120px Outfit, sans-serif';
      ctx.fillText('CINÉMAX VIP', w / 2, h * 0.45);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#93C5FD';
      ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('COMPLEJO DE SALAS · MACRO XE · TRADICIONAL', w / 2, h * 0.82);
    },
    track,
  );
  plane(12, 3, basic({ map: brandTex }), 0, ceilingY - 1.9, frontZ - 0.25, Math.PI);

  // ---------- Pantalla "Cartelera de hoy" sobre las puertas ----------
  const listTex = canvasTexture(
    1024,
    384,
    (ctx, w, h) => {
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#F5B700';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#F5B700';
      ctx.font = '800 44px Outfit, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('CARTELERA DE HOY', 36, 64);
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      const rows = allSalas.slice(0, 8);
      rows.forEach((s, i) => {
        const col = i < 4 ? 0 : 1;
        const row = i % 4;
        const x = 36 + col * (w / 2);
        const y = 130 + row * 62;
        ctx.fillStyle = '#93C5FD';
        ctx.fillText(`SALA ${s.numero}`, x, y);
        ctx.fillStyle = '#F8F7F4';
        let t = s.titulo;
        fitText(ctx, t, w / 2 - 210, 600, 28, '"Plus Jakarta Sans", sans-serif');
        while (ctx.measureText(t).width > w / 2 - 210 && t.length > 4) t = `${t.slice(0, -2)}…`;
        ctx.fillText(t, x + 150, y);
        ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      });
    },
    track,
  );
  plane(7, 2.625, basic({ map: listTex }), 0, ceilingY - 1.4, backZ + 0.06);

  // ---------- Puertas de las salas ----------
  const doors: LobbyDoor[] = [];
  const doorHitMeshes: THREE.Mesh[] = [];
  const doorGeo = track(new THREE.PlaneGeometry(2.4, 3.1));
  const doorMat = basic({ color: 0x030409 });
  allSalas.forEach((s, i) => {
    const x = -((doorCount - 1) * DOOR_SPACING) / 2 + i * DOOR_SPACING;
    const w = s.macro ? 3.2 : 2.4;
    // marco
    const frameMat = s.macro || s.vr ? goldMat : chromeMat;
    box(0.18, 3.4, 0.25, frameMat, x - w / 2 - 0.09, 1.7, backZ + 0.12);
    box(0.18, 3.4, 0.25, frameMat, x + w / 2 + 0.09, 1.7, backZ + 0.12);
    box(w + 0.36, 0.18, 0.25, frameMat, x, 3.4, backZ + 0.12);
    // hueco oscuro (también sirve para el clic)
    const hole = new THREE.Mesh(doorGeo, doorMat);
    hole.scale.x = w / 2.4;
    hole.position.set(x, 1.55, backZ + 0.1);
    hole.userData.sala = s.numero;
    scene.add(hole);
    doorHitMeshes.push(hole);
    // cortina de luz en el piso
    const glow = plane(w, 0.9, basic({ color: s.macro ? 0xf5b700 : s.vr ? 0xd946ef : 0x3b82f6, transparent: true, opacity: 0.18 }), x, 0.02, backZ + 0.6);
    glow.rotation.x = -Math.PI / 2;
    animated.push((t) => {
      (glow.material as THREE.MeshBasicMaterial).opacity = 0.14 + Math.sin(t * 2 + i) * 0.05;
    });

    // letrero encima de la puerta
    const signTex = canvasTexture(
      512,
      160,
      (ctx, cw, ch) => {
        ctx.fillStyle = s.macro ? '#1a1203' : s.vr ? '#14031f' : '#020617';
        ctx.fillRect(0, 0, cw, ch);
        ctx.textAlign = 'center';
        ctx.fillStyle = s.macro ? '#F5B700' : s.vr ? '#E879F9' : '#60A5FA';
        ctx.font = '900 64px Outfit, sans-serif';
        ctx.fillText(`SALA ${salaName(s.numero)}`, cw / 2, 72);
        ctx.fillStyle = '#F8F7F4';
        fitText(ctx, s.titulo, cw - 30, 600, 30, '"Plus Jakarta Sans", sans-serif');
        ctx.fillText(s.titulo, cw / 2, 128);
      },
      track,
    );
    plane(2.9, 0.9, basic({ map: signTex }), x, 4.15, backZ + 0.08);

    doors.push({ sala: s.numero, x, halfWidth: w / 2, label: `Sala ${salaName(s.numero)} · ${s.titulo}` });
  });

  // ---------- Cartelera (pósters iluminados) en la pared izquierda ----------
  const loader = new THREE.TextureLoader();
  const posterSalas = allSalas.slice(0, 9);
  posterSalas.forEach((s, i) => {
    const z = backZ + 3.5 + i * 2.9;
    if (z > frontZ - 12) return;
    const x = -halfWidth + 0.08;
    box(0.12, 2.9, 2.0, goldMat, x, 2.35, z);
    const fallback = canvasTexture(
      320,
      480,
      (ctx, w, h) =>
        drawPoster(ctx, w, h, s.numero, s.macro ? 'Macro XE · Lo mejor en pantalla gigante' : s.titulo),
      track,
    );
    const mat = basic({ map: fallback });
    plane(1.8, 2.7, mat, x + 0.08, 2.35, z, Math.PI / 2);
    if (s.poster) {
      loader.load(s.poster, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        track(tex);
        mat.map = tex;
        mat.needsUpdate = true;
      });
    }
  });

  // ---------- Taquilla y kioscos (izquierda, cerca de la entrada) ----------
  const taqX = -halfWidth + 1.6;
  box(2.2, 1.15, 9, counterMat, taqX + 1.2, 0.575, 18, true);
  box(2.4, 0.08, 9.2, counterTopMat, taqX + 1.2, 1.19, 18);
  box(0.2, 3.2, 9, darkMat, taqX - 0.4, 2.6, 18);
  for (let k = 0; k < 3; k++) {
    const z = 15.5 + k * 2.5;
    box(0.05, 1.6, 1.8, glassMat, taqX + 2.3, 2.0, z);
    const t = canvasTexture(
      256,
      96,
      (ctx, w, h) => {
        ctx.fillStyle = '#0B3B8C';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#F5B700';
        ctx.textAlign = 'center';
        ctx.font = '800 40px Outfit, sans-serif';
        ctx.fillText(`CAJA ${k + 1}`, w / 2, 62);
      },
      track,
    );
    plane(1.4, 0.52, basic({ map: t }), taqX + 2.32, 3.2, z, Math.PI / 2);
  }
  const taqTex = canvasTexture(
    768,
    160,
    (ctx, w, h) => {
      ctx.fillStyle = '#F5B700';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#071233';
      ctx.textAlign = 'center';
      ctx.font = '900 96px Outfit, sans-serif';
      ctx.fillText('TAQUILLA', w / 2, 112);
    },
    track,
  );
  plane(6, 1.25, basic({ map: taqTex }), taqX + 0.1, 4.6, 18, Math.PI / 2);

  // Kioscos de autoservicio
  for (let k = 0; k < 3; k++) {
    const kx = -halfWidth + 8;
    const kz = 7 + k * 2;
    box(0.7, 1.4, 0.5, darkMat, kx, 0.7, kz, true);
    const scr = canvasTexture(
      200,
      280,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#1D4ED8');
        g.addColorStop(1, '#0B1120');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.font = '700 26px Outfit, sans-serif';
        ctx.fillText('COMPRA', w / 2, 110);
        ctx.fillText('TUS BOLETOS', w / 2, 142);
        ctx.fillStyle = '#F5B700';
        ctx.fillRect(40, 190, w - 80, 46);
        ctx.fillStyle = '#071233';
        ctx.fillText('TOCA AQUÍ', w / 2, 222);
      },
      track,
    );
    plane(0.55, 0.78, basic({ map: scr }), kx + 0.36, 1.55, kz, Math.PI / 2);
    box(0.06, 0.9, 0.62, darkMat, kx + 0.32, 1.55, kz);
  }

  // ---------- Dulcería (derecha) ----------
  const dulX = halfWidth - 5.5;
  const dulZ0 = -2;
  const dulLen = 15;
  box(1.4, 1.1, dulLen, counterMat, dulX, 0.55, dulZ0 + dulLen / 2, true);
  box(1.6, 0.08, dulLen + 0.2, counterTopMat, dulX, 1.14, dulZ0 + dulLen / 2);
  box(0.05, 0.7, dulLen, glassMat, dulX - 0.6, 1.5, dulZ0 + dulLen / 2);
  // franja de luz al frente del mostrador
  box(0.04, 0.08, dulLen, yellowLight, dulX - 0.72, 0.95, dulZ0 + dulLen / 2);
  // mueble de atrás
  box(1.0, 2.2, dulLen, darkMat, halfWidth - 0.6, 1.1, dulZ0 + dulLen / 2, true);

  // Máquinas de palomitas
  for (const pz of [dulZ0 + 2, dulZ0 + 4.2]) {
    box(1.0, 0.5, 1.2, track(new THREE.MeshLambertMaterial({ color: 0xb91c1c })), halfWidth - 0.7, 2.45, pz);
    const glassBox = box(0.95, 1.0, 1.1, glassMat, halfWidth - 0.7, 3.2, pz);
    glassBox.renderOrder = 2;
    const corn = box(0.85, 0.45, 1.0, basic({ color: 0xfde68a }), halfWidth - 0.7, 2.95, pz);
    animated.push((t) => {
      corn.scale.y = 1 + Math.sin(t * 3 + pz) * 0.04;
    });
    box(1.05, 0.15, 1.25, track(new THREE.MeshLambertMaterial({ color: 0xb91c1c })), halfWidth - 0.7, 3.78, pz);
  }
  // Máquina de refrescos
  box(0.8, 1.2, 2.4, track(new THREE.MeshLambertMaterial({ color: 0x111827 })), halfWidth - 0.7, 2.8, dulZ0 + 8);
  const sodaTex = canvasTexture(
    256,
    128,
    (ctx, w, h) => {
      const colors = ['#DC2626', '#2563EB', '#16A34A', '#F97316', '#9333EA', '#0EA5E9'];
      colors.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect((i * w) / 6 + 4, 10, w / 6 - 8, h - 20);
      });
    },
    track,
  );
  plane(2.2, 0.9, basic({ map: sodaTex }), halfWidth - 1.11, 3.0, dulZ0 + 8, -Math.PI / 2);
  // Hot dogs / nachos (vitrina caliente)
  box(0.9, 0.6, 2.0, track(new THREE.MeshLambertMaterial({ color: 0x78350f })), halfWidth - 0.7, 2.5, dulZ0 + 11.5);
  box(0.85, 0.5, 1.9, basic({ color: 0xf59e0b, transparent: true, opacity: 0.55 }), halfWidth - 0.7, 3.05, dulZ0 + 11.5);

  // Menú iluminado (combos)
  const menus = [
    { t: 'COMBO PAREJA', l: ['2 Palomitas grandes', '2 Refrescos grandes', '1 Nachos'], p: '$289' },
    { t: 'COMBO VIP', l: ['Palomitas jumbo', 'Refresco jumbo', 'Hot dog'], p: '$219' },
    { t: 'DULCERÍA', l: ['Palomitas caramelo', 'Chocolates · Gomitas', 'Agua · ICEE'], p: 'desde $45' },
    { t: 'CINE CAFÉ', l: ['Frappé de moka', 'Té chai', 'Baguette'], p: 'desde $65' },
  ];
  menus.forEach((m, i) => {
    const tex = canvasTexture(
      512,
      384,
      (ctx, w, h) => {
        ctx.fillStyle = '#0B1736';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#F5B700';
        ctx.fillRect(0, 0, w, 86);
        ctx.fillStyle = '#071233';
        ctx.textAlign = 'center';
        ctx.font = '900 54px Outfit, sans-serif';
        ctx.fillText(m.t, w / 2, 62);
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
        m.l.forEach((ln, k) => ctx.fillText(ln, w / 2, 150 + k * 52));
        ctx.fillStyle = '#F5B700';
        ctx.font = '900 56px Outfit, sans-serif';
        ctx.fillText(m.p, w / 2, h - 34);
      },
      track,
    );
    plane(3.2, 2.4, basic({ map: tex }), halfWidth - 0.05, 5.0, dulZ0 + 1.9 + i * 3.7, -Math.PI / 2);
  });
  const dulSign = canvasTexture(
    768,
    160,
    (ctx, w, h) => {
      ctx.fillStyle = '#B91C1C';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#FDE68A';
      ctx.textAlign = 'center';
      ctx.font = '900 100px Outfit, sans-serif';
      ctx.fillText('DULCERÍA', w / 2, 116);
    },
    track,
  );
  const ds = plane(6, 1.25, basic({ map: dulSign }), dulX, 6.6, dulZ0 + dulLen / 2, -Math.PI / 2);
  ds.position.x = dulX - 0.3;

  // ---------- Zona de espera: sofás, mesitas y plantas ----------
  const sofa = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.45, 0.9)), sofaMat);
    seat.position.y = 0.32;
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.7, 0.22)), sofaMat);
    back.position.set(0, 0.75, 0.36);
    const armL = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.6, 0.9)), sofaMat);
    armL.position.set(-1.2, 0.45, 0);
    const armR = armL.clone();
    armR.position.x = 1.2;
    g.add(seat, back, armL, armR);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
    colliders.push({ minX: x - 1.4, maxX: x + 1.4, minZ: z - 1.4, maxZ: z + 1.4 });
  };
  const rug = new THREE.Mesh(
    track(new THREE.CircleGeometry(3.6, 48)),
    track(new THREE.MeshLambertMaterial({ color: 0x3b0d16 })),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-7, 0.015, 8);
  scene.add(rug);
  sofa(-7, 5.6, 0);
  sofa(-7, 10.4, Math.PI);
  const table = new THREE.Mesh(track(new THREE.CylinderGeometry(0.7, 0.7, 0.45, 24)), goldMat);
  table.position.set(-7, 0.23, 8);
  scene.add(table);

  // Mesitas del café
  for (const [tx, tz] of [
    [6, 18],
    [8.5, 20.5],
    [6, 22.5],
  ] as Array<[number, number]>) {
    const top = new THREE.Mesh(track(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 20)), counterTopMat);
    top.position.set(tx, 1.0, tz);
    const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8)), chromeMat);
    leg.position.set(tx, 0.5, tz);
    scene.add(top, leg);
    colliders.push({ minX: tx - 0.6, maxX: tx + 0.6, minZ: tz - 0.6, maxZ: tz + 0.6 });
  }

  // Plantas
  for (const [px, pz] of [
    [-halfWidth + 1.2, backZ + 1.2],
    [halfWidth - 1.2, 22],
    [halfWidth - 1.2, backZ + 1.2],
  ] as Array<[number, number]>) {
    const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.35, 0.28, 0.6, 14)), potMat);
    pot.position.set(px, 0.3, pz);
    const leaves = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.6, 1)), plantMat);
    leaves.position.set(px, 1.05, pz);
    leaves.scale.set(1, 1.3, 1);
    scene.add(pot, leaves);
    colliders.push({ minX: px - 0.45, maxX: px + 0.45, minZ: pz - 0.45, maxZ: pz + 0.45 });
  }

  // Postes con cinta para la fila de la taquilla
  for (let k = 0; k < 4; k++) {
    const pz = 13 + k * 3;
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 10)), chromeMat);
    post.position.set(-halfWidth + 6.5, 0.5, pz);
    scene.add(post);
    if (k < 3) {
      box(0.04, 0.08, 3, track(new THREE.MeshLambertMaterial({ color: 0x1d4ed8 })), -halfWidth + 6.5, 0.92, pz + 1.5);
    }
  }

  // ---------- Luces ----------
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9));
  const key = new THREE.DirectionalLight(0xfff1d6, 0.7);
  key.position.set(4, 12, 10);
  scene.add(key);
  const dulLight = new THREE.PointLight(0xffd27a, 18, 20, 1.4);
  dulLight.position.set(dulX - 2, 5.5, dulZ0 + dulLen / 2);
  scene.add(dulLight);
  const taqLight = new THREE.PointLight(0x93c5fd, 12, 18, 1.4);
  taqLight.position.set(taqX + 4, 5.5, 18);
  scene.add(taqLight);
  const doorLight = new THREE.PointLight(0x60a5fa, 14, 24, 1.3);
  doorLight.position.set(0, 5.5, backZ + 4);
  scene.add(doorLight);

  // ---------- Entrada exterior, sala de proyección y gerencia ----------
  const extras = buildExtras({
    scene,
    track,
    colliders,
    animated,
    halfWidth,
    backZ,
    frontZ,
    ceilingY,
    salas: allSalas.map((s) => ({ numero: s.numero, titulo: s.titulo, macro: s.macro })),
  });

  return {
    halfWidth,
    backZ,
    frontZ,
    ceilingY,
    colliders,
    doors,
    doorHitMeshes,
    animated,
    disposables,
    bounds: extras.bounds,
    zones: extras.zones,
    cctv: extras.cctv,
    salaViews: extras.salaViews,
    spawn: extras.spawn,
    update: extras.update,
  };
}
