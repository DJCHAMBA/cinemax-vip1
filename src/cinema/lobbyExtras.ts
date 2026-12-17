// Partes nuevas del complejo: entrada exterior tipo Cinépolis, sala de proyección y oficina de gerencia (admin)
import * as THREE from 'three';
import type { LobbyCollider } from './lobbyGeometry';
import { salaName } from '../types/cinema';

type Track = <T extends { dispose: () => void }>(t: T) => T;

export interface ExtrasCtx {
  scene: THREE.Scene;
  track: Track;
  colliders: LobbyCollider[];
  animated: Array<(t: number) => void>;
  halfWidth: number;
  backZ: number;
  frontZ: number;
  ceilingY: number;
  salas: Array<{ numero: number; titulo: string; macro: boolean }>;
}

export interface CctvFeed {
  camera: THREE.PerspectiveCamera;
  target: THREE.WebGLRenderTarget;
  screen: THREE.Mesh;
}

export interface Zone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label: string;
}

const FONT = 'Outfit, "Plus Jakarta Sans", "Segoe UI", sans-serif';

function tex(track: Track, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = track(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

export function buildExtras(o: ExtrasCtx) {
  const { scene, track, colliders, animated, halfWidth: HW, backZ, frontZ, ceilingY } = o;
  const lam = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) => track(new THREE.MeshLambertMaterial({ color, ...extra }));
  const std = (color: number, roughness: number, metalness: number) => track(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  const basic = (p: THREE.MeshBasicMaterialParameters) => track(new THREE.MeshBasicMaterial(p));
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, solid = false) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    scene.add(m);
    if (solid) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    return m;
  };
  const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rotY = 0, rotX = 0) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), mat);
    m.position.set(x, y, z);
    m.rotation.set(rotX, rotY, 0);
    scene.add(m);
    return m;
  };
  const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 16) => {
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(rt, rb, h, seg)), mat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  const zones: Zone[] = [];
  const salaViews: THREE.Mesh[] = [];

  const darkMetal = std(0x1c1f26, 0.5, 0.6);
  const chrome = std(0xd7dde6, 0.18, 0.95);
  const glass = track(new THREE.MeshStandardMaterial({ color: 0x9fc4ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));

  // =====================================================================
  //  ENTRADA EXTERIOR (estilo complejo comercial: fachada azul, marquesina, tótem y plaza)
  // =====================================================================
  const plazaW = HW * 2 + 30;
  const plazaD = 34;
  const plazaZ = frontZ + plazaD / 2;
  const plazaTex = tex(track, 512, 512, (c, w, h) => {
    c.fillStyle = '#3a3d44';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},255,${Math.random() * 0.04})`;
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    c.strokeStyle = 'rgba(0,0,0,.35)';
    c.lineWidth = 3;
    for (let k = 0; k <= 4; k++) {
      c.beginPath();
      c.moveTo((k * w) / 4, 0);
      c.lineTo((k * w) / 4, h);
      c.moveTo(0, (k * h) / 4);
      c.lineTo(w, (k * h) / 4);
      c.stroke();
    }
  }, [plazaW / 6, plazaD / 6]);
  box(plazaW, 0.2, plazaD, lam(0xffffff, { map: plazaTex }), 0, -0.1, plazaZ);
  // calle
  const streetZ = frontZ + plazaD + 6;
  const roadTex = tex(track, 256, 256, (c, w, h) => {
    c.fillStyle = '#16171b';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#e8c547';
    c.fillRect(0, h / 2 - 4, w / 2, 8);
  }, [plazaW / 8, 1]);
  box(plazaW + 40, 0.18, 12, lam(0xffffff, { map: roadTex }), 0, -0.12, streetZ);
  box(plazaW + 40, 0.25, 0.4, lam(0x9ca3af), 0, 0.02, frontZ + plazaD - 0.1); // banqueta
  // cielo de noche con estrellas
  const skyTex = tex(track, 1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#02030a');
    g.addColorStop(0.6, '#0a1430');
    g.addColorStop(1, '#2a1f3d');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`;
      c.fillRect(Math.random() * w, Math.random() * h * 0.6, Math.random() * 2, Math.random() * 2);
    }
  });
  const sky = new THREE.Mesh(track(new THREE.SphereGeometry(140, 32, 16)), basic({ map: skyTex, side: THREE.BackSide, fog: false }));
  sky.position.set(0, -10, frontZ);
  scene.add(sky);
  // edificios de enfrente (siluetas con ventanas)
  const bldTex = tex(track, 256, 256, (c, w, h) => {
    c.fillStyle = '#0b0d14';
    c.fillRect(0, 0, w, h);
    for (let y = 10; y < h; y += 22) for (let x = 8; x < w; x += 18) {
      c.fillStyle = Math.random() > 0.7 ? 'rgba(255,214,120,.8)' : 'rgba(80,100,140,.25)';
      c.fillRect(x, y, 9, 12);
    }
  }, [3, 1]);
  for (let i = -3; i <= 3; i++) {
    const h = 14 + ((i * 7 + 21) % 5) * 5;
    box(16, h, 10, lam(0xffffff, { map: bldTex }), i * 18, h / 2, streetZ + 16);
  }

  // ----- fachada sobre el vidrio -----
  const facadeTop = 14;
  const blue = lam(0x0c2d78);
  box(HW * 2 + 1.2, facadeTop - ceilingY, 0.9, blue, 0, ceilingY + (facadeTop - ceilingY) / 2, frontZ + 0.35);
  // franjas de luz horizontales
  const stripe = basic({ color: 0x4aa3ff });
  for (const y of [ceilingY + 0.35, facadeTop - 0.35]) box(HW * 2 + 1.2, 0.08, 0.1, stripe, 0, y, frontZ + 0.84);
  // costados del edificio por fuera
  const sideMat = lam(0x0a1a44);
  box(0.6, facadeTop, 0.9, sideMat, -HW - 0.6, facadeTop / 2, frontZ + 0.35, true);
  box(0.6, facadeTop, 0.9, sideMat, HW + 0.6, facadeTop / 2, frontZ + 0.35, true);

  // letrero gigante
  const signTex = tex(track, 2048, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = 'rgba(160,210,255,.9)';
    c.shadowBlur = 40;
    c.fillStyle = '#ffffff';
    c.font = `900 300px ${FONT}`;
    c.fillText('CINÉMAX', w * 0.43, h * 0.52);
    c.shadowColor = '#F5B700';
    c.fillStyle = '#F5B700';
    c.font = `900 220px ${FONT}`;
    c.fillText('VIP', w * 0.85, h * 0.56);
  });
  plane(22, 5.5, basic({ map: signTex, transparent: true }), 0, (ceilingY + facadeTop) / 2 + 0.3, frontZ + 0.82);

  // marquesina (techito de la entrada) con focos
  const canopyDepth = 6;
  const canopyMat = lam(0x0b1430);
  box(26, 0.45, canopyDepth, canopyMat, 0, 5.4, frontZ + canopyDepth / 2 + 0.6);
  box(26, 0.12, 0.12, stripe, 0, 5.2, frontZ + canopyDepth + 0.6);
  const bulbMat = basic({ color: 0xfff4d6 });
  const bulbGeo = track(new THREE.CircleGeometry(0.16, 16));
  for (let x = -12; x <= 12; x += 2) for (let z = 1.5; z <= canopyDepth; z += 2.2) {
    const b = new THREE.Mesh(bulbGeo, bulbMat);
    b.rotation.x = Math.PI / 2;
    b.position.set(x, 5.16, frontZ + z);
    scene.add(b);
  }
  // columnas de la marquesina
  for (const x of [-12.5, 12.5]) {
    cyl(0.25, 0.25, 5.2, chrome, x, 2.6, frontZ + canopyDepth + 0.3);
    colliders.push({ minX: x - 0.35, maxX: x + 0.35, minZ: frontZ + canopyDepth, maxZ: frontZ + canopyDepth + 0.6 });
  }
  const canopyLight = new THREE.PointLight(0xffe6b8, 30, 22, 1.5);
  canopyLight.position.set(0, 4.6, frontZ + 3.5);
  scene.add(canopyLight);
  // tapete rojo hacia la puerta
  box(4.4, 0.03, 10, lam(0x8f1027), 0, 0.016, frontZ + 5.2);

  // puertas corredizas automáticas (se abren al acercarte)
  const doorW = 2;
  const doorL = box(doorW, 3, 0.08, glass, -doorW / 2, 1.5, frontZ + 0.05);
  const doorR = box(doorW, 3, 0.08, glass, doorW / 2, 1.5, frontZ + 0.05);
  box(doorW * 2 + 0.4, 0.3, 0.3, darkMetal, 0, 3.15, frontZ + 0.05);
  const handleMat = chrome;
  const hL = box(0.05, 1, 0.12, handleMat, -0.2, 1.1, frontZ + 0.05);
  const hR = box(0.05, 1, 0.12, handleMat, 0.2, 1.1, frontZ + 0.05);
  const doorsAt = { open: 0 };

  // pantallas LED de la fachada (pósters que van cambiando)
  const ledCanvas = document.createElement('canvas');
  ledCanvas.width = 512;
  ledCanvas.height = 768;
  const ledCtx = ledCanvas.getContext('2d')!;
  const ledTex = track(new THREE.CanvasTexture(ledCanvas));
  ledTex.colorSpace = THREE.SRGBColorSpace;
  const grads: Array<[string, string]> = [['#b91c1c', '#120404'], ['#1d4ed8', '#020617'], ['#7c3aed', '#0b0218'], ['#047857', '#021410'], ['#b45309', '#120802']];
  let ledIdx = -1;
  const drawLed = (i: number) => {
    const s = o.salas[i % o.salas.length];
    const [a, b] = grads[i % grads.length];
    const g = ledCtx.createLinearGradient(0, 0, 0, 768);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ledCtx.fillStyle = g;
    ledCtx.fillRect(0, 0, 512, 768);
    ledCtx.textAlign = 'center';
    ledCtx.fillStyle = '#F5B700';
    ledCtx.font = `800 40px ${FONT}`;
    ledCtx.fillText(i % 3 === 2 ? 'PRÓXIMAMENTE' : 'HOY EN CARTELERA', 256, 80);
    ledCtx.fillStyle = '#fff';
    ledCtx.font = `900 64px ${FONT}`;
    const words = (s?.titulo || 'Función especial').toUpperCase().split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ledCtx.measureText(t).width > 440 && line) {
        lines.push(line);
        line = w;
      } else line = t;
    }
    if (line) lines.push(line);
    lines.slice(0, 4).forEach((l, k) => ledCtx.fillText(l, 256, 360 + k * 72 - (Math.min(lines.length, 4) - 1) * 36));
    ledCtx.fillStyle = 'rgba(255,255,255,.75)';
    ledCtx.font = `600 34px ${FONT}`;
    ledCtx.fillText(`SALA ${salaName(s?.numero ?? 1)}${s?.macro ? ' · MACRO XE' : ''}`, 256, 690);
    ledTex.needsUpdate = true;
  };
  for (const x of [-HW + 5, HW - 5]) {
    box(4.6, 6.6, 0.4, darkMetal, x, 3.6, frontZ + 0.95);
    plane(4.2, 6.2, basic({ map: ledTex, toneMapped: false }), x, 3.6, frontZ + 1.16);
  }
  // cajas de luz con pósters junto a la puerta
  for (const x of [-5.5, -8.5, 5.5, 8.5]) {
    box(2, 3, 0.2, darkMetal, x, 1.9, frontZ + 0.25);
    const pi = Math.abs(x) === 5.5 ? (x < 0 ? 0 : 1) : x < 0 ? 2 : 3;
    const pt = tex(track, 256, 384, (c, w, h) => {
      const [a, b] = grads[(pi + 1) % grads.length];
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = `900 30px ${FONT}`;
      const s = o.salas[pi % o.salas.length];
      c.fillText((s?.titulo || 'ESTRENO').toUpperCase().slice(0, 16), w / 2, h * 0.55);
      c.fillStyle = '#F5B700';
      c.font = `700 20px ${FONT}`;
      c.fillText(`SALA ${salaName(s?.numero ?? 1)}`, w / 2, 40);
    });
    plane(1.8, 2.8, basic({ map: pt, toneMapped: false }), x, 1.9, frontZ + 0.36);
  }

  // tótem del cine junto a la calle
  const totemX = -HW + 2;
  const totemZ = frontZ + plazaD - 4;
  box(2.4, 12, 1.2, blue, totemX, 6, totemZ, true);
  const totemTex = tex(track, 256, 1024, (c, w, h) => {
    c.fillStyle = '#0c2d78';
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate(-Math.PI / 2);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fff';
    c.shadowColor = '#9cc9ff';
    c.shadowBlur = 20;
    c.font = `900 150px ${FONT}`;
    c.fillText('CINÉMAX', -90, 0);
    c.fillStyle = '#F5B700';
    c.font = `900 120px ${FONT}`;
    c.fillText('VIP', 330, 0);
    c.restore();
  });
  const totemMat = basic({ map: totemTex, toneMapped: false });
  plane(2.2, 11.6, totemMat, totemX, 6, totemZ + 0.61);
  plane(2.2, 11.6, totemMat, totemX, 6, totemZ - 0.61, Math.PI);

  // postes de luz y palmeras
  const lampMat = darkMetal;
  const lampHead = basic({ color: 0xfff1cf });
  for (const x of [-HW - 6, -HW + 8, HW - 8, HW + 6]) {
    const z = frontZ + plazaD - 1.2;
    cyl(0.1, 0.14, 7, lampMat, x, 3.5, z, 10);
    box(1.4, 0.16, 0.4, lampMat, x + 0.5, 7, z);
    box(1.1, 0.06, 0.3, lampHead, x + 0.6, 6.9, z);
    colliders.push({ minX: x - 0.25, maxX: x + 0.25, minZ: z - 0.25, maxZ: z + 0.25 });
  }
  const streetLight = new THREE.PointLight(0xffe3b0, 26, 30, 1.4);
  streetLight.position.set(0, 7, frontZ + plazaD - 2);
  scene.add(streetLight);
  const trunk = lam(0x6b4f35);
  const leaf = lam(0x1f6b34, { side: THREE.DoubleSide });
  for (const [x, z] of [[-HW - 9, frontZ + 10], [HW + 9, frontZ + 10], [-16, frontZ + 20], [16, frontZ + 20]] as Array<[number, number]>) {
    cyl(0.18, 0.3, 8, trunk, x, 4, z, 8);
    for (let k = 0; k < 7; k++) {
      const f = new THREE.Mesh(track(new THREE.ConeGeometry(0.45, 3.4, 4, 1, true)), leaf);
      f.position.set(x, 8, z);
      f.rotation.set(Math.PI / 2.4, (k / 7) * Math.PI * 2, 0, 'YXZ');
      f.translateY(1.4);
      scene.add(f);
    }
    // jardinera
    box(2.2, 0.6, 2.2, lam(0x30343c), x, 0.3, z, true);
  }
  // bancas
  for (const x of [-10, 10]) {
    box(3, 0.12, 0.7, lam(0x7a5a3a), x, 0.5, frontZ + 14, true);
    box(3, 0.6, 0.12, lam(0x7a5a3a), x, 0.85, frontZ + 14.32);
  }

  // no se puede rodear el edificio por los lados
  colliders.push({ minX: HW + 0.3, maxX: HW + 40, minZ: backZ - 40, maxZ: frontZ + 0.8 });
  colliders.push({ minX: -HW - 40, maxX: -HW - 0.3, minZ: backZ - 40, maxZ: frontZ + 0.8 });

  // =====================================================================
  //  SALA DE PROYECCIÓN (atrás a la izquierda)
  // =====================================================================
  const roomD = 11;
  const roomW = 12;
  const rz0 = backZ - roomD; // fondo
  const rzc = backZ - roomD / 2;
  const pX0 = -HW;
  const pX1 = -HW + roomW;
  const pxc = (pX0 + pX1) / 2;
  const roomFloor = lam(0x2a2d33);
  const roomWall = lam(0x1a1c22);
  box(roomW, 0.2, roomD, roomFloor, pxc, -0.1, rzc);
  box(roomW, 0.3, roomD, lam(0x0d0e12), pxc, ceilingY + 0.15, rzc);
  box(0.4, ceilingY, roomD, roomWall, pX0 - 0.2, ceilingY / 2, rzc, true);
  box(roomW + 0.4, ceilingY, 0.4, roomWall, pxc, ceilingY / 2, rz0 - 0.2, true);
  box(0.4, ceilingY, roomD, roomWall, pX1 + 0.2, ceilingY / 2, rzc, true);
  // ventanillas hacia las salas (una por sala). Clic = ver esa sala desde la cabina
  const views = o.salas.slice(0, 6);
  const nW = Math.max(1, views.length);
  const span = roomD - 1.6;
  const winW = Math.min(2.4, span / nW - 0.25);
  const winH = 1.35;
  const winY = 1.95;
  const winZ = (i: number) => rz0 + 0.8 + (span / nW) * (i + 0.5);
  const viewGrads: Array<[string, string]> = [['#9fd2ff', '#2b5fa8'], ['#fca5a5', '#7f1d1d'], ['#a7f3d0', '#065f46'], ['#c4b5fd', '#4c1d95'], ['#fcd34d', '#92400e'], ['#a5f3fc', '#155e75']];
  views.forEach((sv, i) => {
    const wz = winZ(i);
    const vt = tex(track, 512, 288, (c, w, h) => {
      c.fillStyle = '#020204';
      c.fillRect(0, 0, w, h);
      // la pantalla de la sala, al fondo
      const [a, b] = viewGrads[i % viewGrads.length];
      const sg = c.createLinearGradient(0, h * 0.1, 0, h * 0.5);
      sg.addColorStop(0, a);
      sg.addColorStop(1, b);
      c.fillStyle = sg;
      c.fillRect(w * 0.14, h * 0.1, w * 0.72, h * 0.38);
      c.fillStyle = 'rgba(255,255,255,.95)';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 26px ${FONT}`;
      c.fillText(sv.titulo.toUpperCase().slice(0, 26), w / 2, h * 0.29);
      // reflejo y butacas
      c.fillStyle = 'rgba(150,200,255,.1)';
      c.fillRect(0, h * 0.48, w, h * 0.08);
      for (let r = 0; r < 6; r++) {
        c.fillStyle = `rgba(16,20,34,${0.95 - r * 0.05})`;
        for (let x = 0; x < w; x += 16) {
          c.beginPath();
          c.arc(x + (r % 2) * 8, h * 0.6 + r * 22, 7.5, Math.PI, 0);
          c.fill();
        }
      }
      // letrero de la ventanilla
      c.fillStyle = 'rgba(0,0,0,.65)';
      c.fillRect(0, h - 40, w, 40);
      c.fillStyle = sv.macro ? '#F5B700' : '#93c5fd';
      c.font = `800 24px ${FONT}`;
      c.fillText(`SALA ${salaName(sv.numero)}${sv.macro ? ' · MACRO XE' : ''}  ·  clic para ver`, w / 2, h - 20);
    });
    box(0.08, winH + 0.2, winW + 0.2, darkMetal, pX1 - 0.03, winY, wz);
    const view = plane(winW, winH, basic({ map: vt, toneMapped: false }), pX1 - 0.08, winY, wz, -Math.PI / 2);
    view.userData.sala = sv.numero;
    view.userData.preset = 'projector';
    view.userData.label = `Ver la Sala ${salaName(sv.numero)} desde la cabina de proyección · Clic`;
    salaViews.push(view);
    plane(winW, winH, glass, pX1 - 0.11, winY, wz, -Math.PI / 2);
  });

  // proyectores digitales con haz de luz (apuntan a las primeras ventanillas)
  const projBody = std(0x2b2f36, 0.45, 0.5);
  const beamMat = track(new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  views.slice(0, 4).forEach((sv, i) => {
    // proyector colgado del techo, sale por una ventanilla chica arriba de la ventanilla grande
    const wz = winZ(i);
    const py = 3.75;
    const px = pX1 - 1.7;
    box(0.08, ceilingY - py - 0.45, 0.08, chrome, px - 0.4, (ceilingY + py + 0.45) / 2, wz);
    box(1.9, 0.75, 0.95, projBody, px, py, wz);
    box(0.55, 0.28, 0.75, lam(0x111318), px - 1.05, py + 0.2, wz); // ventilación de la lámpara
    for (let k = 0; k < 5; k++) box(0.04, 0.22, 0.65, basic({ color: 0xff7a1a }), px - 1.25 + k * 0.1, py + 0.2, wz);
    const lens = cyl(0.18, 0.22, 0.45, chrome, px + 1.15, py, wz, 20);
    lens.rotation.z = Math.PI / 2;
    const glowLens = new THREE.Mesh(track(new THREE.CircleGeometry(0.15, 20)), basic({ color: 0xeaf4ff }));
    glowLens.position.set(px + 1.38, py, wz);
    glowLens.rotation.y = Math.PI / 2;
    scene.add(glowLens);
    // ventanilla del proyector (puerto)
    box(0.06, 0.6, 0.8, darkMetal, pX1 - 0.03, py, wz);
    plane(0.6, 0.42, basic({ color: 0xcfe6ff, toneMapped: false }), pX1 - 0.07, py, wz, -Math.PI / 2);
    const beamLen = pX1 - 0.1 - (px + 1.38);
    const beam = new THREE.Mesh(track(new THREE.ConeGeometry(0.3, beamLen, 20, 1, true)), beamMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(px + 1.38 + beamLen / 2, py, wz);
    scene.add(beam);
    const lt = tex(track, 256, 64, (c, w, h) => {
      c.fillStyle = '#0b0c10';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#7dd3fc';
      c.font = `700 28px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(`PROYECTOR SALA ${salaName(sv.numero)}`, w / 2, h / 2);
    });
    const lp = plane(1.3, 0.32, basic({ map: lt }), px - 0.96, py, wz, -Math.PI / 2);
    lp.position.x = px - 0.96;
  });
  animated.push((t) => {
    beamMat.opacity = 0.07 + Math.sin(t * 23) * 0.008 + Math.sin(t * 3.1) * 0.01;
  });
  // plato de película de 35 mm (clásico) girando
  const platter = new THREE.Group();
  const reelMat = std(0x9aa3ad, 0.35, 0.8);
  const filmMat = lam(0x2a1a12);
  for (let k = 0; k < 3; k++) {
    const disc = new THREE.Mesh(track(new THREE.CylinderGeometry(1.1, 1.1, 0.04, 40)), reelMat);
    disc.position.y = 0.9 + k * 0.55;
    const film = new THREE.Mesh(track(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 40)), filmMat);
    film.position.y = 0.97 + k * 0.55;
    platter.add(disc, film);
  }
  const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 10)), chrome);
  mast.position.y = 1.2;
  platter.add(mast);
  platter.position.set(pX0 + 2.6, 0, rz0 + 2.8);
  scene.add(platter);
  colliders.push({ minX: pX0 + 1.4, maxX: pX0 + 3.8, minZ: rz0 + 1.6, maxZ: rz0 + 4 });
  animated.push((t) => {
    platter.rotation.y = t * 0.6;
  });
  // racks de servidores con lucecitas
  const rackMat = lam(0x0d0f14);
  const leds: THREE.Mesh[] = [];
  const ledGeo = track(new THREE.PlaneGeometry(0.05, 0.05));
  const ledOn = basic({ color: 0x22ff88 });
  const ledBlue = basic({ color: 0x3b82f6 });
  for (let r = 0; r < 2; r++) {
    const rx = pX0 + 0.7;
    const rz = rzc - 0.6 + r * 1.3;
    box(1.0, 2.4, 1.1, rackMat, rx, 1.2, rz, true);
    for (let y = 0; y < 14; y++) for (let k = 0; k < 5; k++) {
      const l = new THREE.Mesh(ledGeo, (y + k) % 3 ? ledOn : ledBlue);
      l.position.set(rx + 0.51, 0.3 + y * 0.15, rz - 0.4 + k * 0.08);
      l.rotation.y = Math.PI / 2;
      scene.add(l);
      leds.push(l);
    }
  }
  animated.push((t) => {
    const f = Math.floor(t * 6);
    leds.forEach((l, i) => (l.visible = ((i * 7 + f) % 11) > 2));
  });
  // consola con monitores (hora y estado de cada sala)
  const consoleCanvas = document.createElement('canvas');
  consoleCanvas.width = 1024;
  consoleCanvas.height = 384;
  const cctx = consoleCanvas.getContext('2d')!;
  const consoleTex = track(new THREE.CanvasTexture(consoleCanvas));
  consoleTex.colorSpace = THREE.SRGBColorSpace;
  let lastSec = -1;
  const drawConsole = () => {
    const now = new Date();
    cctx.fillStyle = '#05070d';
    cctx.fillRect(0, 0, 1024, 384);
    cctx.fillStyle = '#22d3ee';
    cctx.font = `700 34px ${FONT}`;
    cctx.fillText('CONTROL DE PROYECCIÓN', 30, 50);
    cctx.fillStyle = '#e2e8f0';
    cctx.font = `600 30px ${FONT}`;
    cctx.textAlign = 'right';
    cctx.fillText(now.toLocaleTimeString('es-MX'), 994, 50);
    cctx.textAlign = 'left';
    o.salas.slice(0, 5).forEach((s, i) => {
      const y = 110 + i * 54;
      cctx.fillStyle = i % 2 ? '#0b1220' : '#0f172a';
      cctx.fillRect(24, y - 34, 976, 48);
      cctx.fillStyle = '#F5B700';
      cctx.font = `800 26px ${FONT}`;
      cctx.fillText(`SALA ${salaName(s.numero)}`, 40, y);
      cctx.fillStyle = '#cbd5e1';
      cctx.font = `500 24px ${FONT}`;
      cctx.fillText(s.titulo.slice(0, 34), 190, y);
      cctx.fillStyle = '#22c55e';
      cctx.fillText('● EN PROYECCIÓN', 760, y);
    });
    consoleTex.needsUpdate = true;
  };
  drawConsole();
  animated.push(() => {
    const s = new Date().getSeconds();
    if (s !== lastSec) {
      lastSec = s;
      drawConsole();
    }
  });
  const deskMat = lam(0x23262d);
  box(4.2, 0.9, 1.0, deskMat, pxc, 0.45, rz0 + 1.0, true);
  box(3.8, 1.4, 0.08, darkMetal, pxc, 1.75, rz0 + 0.62);
  plane(3.6, 1.3, basic({ map: consoleTex, toneMapped: false }), pxc, 1.75, rz0 + 0.67);
  const boothLight = new THREE.PointLight(0x9fc0ff, 34, 16, 1.4);
  boothLight.position.set(pxc, ceilingY - 1, rzc);
  scene.add(boothLight);
  const redLight = new THREE.PointLight(0xff3b30, 4, 8, 2);
  redLight.position.set(pX0 + 1, ceilingY - 1.2, rz0 + 1);
  scene.add(redLight);
  // lámparas del techo
  for (const lz of [rzc - 2.5, rzc + 2.5]) plane(2.6, 0.4, basic({ color: 0xcfe0ff }), pxc, ceilingY - 0.02, lz, 0, Math.PI / 2);
  zones.push({ minX: pX0, maxX: pX1, minZ: rz0, maxZ: backZ, label: 'Sala de proyección · Proyectores 4K de la Sala 1' });

  // =====================================================================
  //  OFICINA DE GERENCIA / ADMIN (atrás a la derecha)
  // =====================================================================
  const aX1 = HW;
  const aX0 = HW - roomW;
  const axc = (aX0 + aX1) / 2;
  const carpetTex = tex(track, 256, 256, (c, w, h) => {
    c.fillStyle = '#1e2433';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      c.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`;
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }, [4, 4]);
  box(roomW, 0.2, roomD, lam(0xffffff, { map: carpetTex }), axc, -0.1, rzc);
  box(roomW, 0.3, roomD, lam(0x15171c), axc, ceilingY + 0.15, rzc);
  const officeWall = lam(0x2b2f3a);
  box(0.4, ceilingY, roomD, officeWall, aX1 + 0.2, ceilingY / 2, rzc, true);
  box(roomW + 0.4, ceilingY, 0.4, officeWall, axc, ceilingY / 2, rz0 - 0.2, true);
  box(0.4, ceilingY, roomD, officeWall, aX0 - 0.2, ceilingY / 2, rzc, true);
  // escritorio en L
  const wood = lam(0x5a3b24);
  box(4.4, 0.08, 1.4, wood, axc, 0.95, rz0 + 3.2);
  box(4.4, 0.9, 0.08, wood, axc, 0.5, rz0 + 2.55);
  box(0.08, 0.9, 1.3, wood, axc - 2.15, 0.5, rz0 + 3.2);
  box(0.08, 0.9, 1.3, wood, axc + 2.15, 0.5, rz0 + 3.2);
  colliders.push({ minX: axc - 2.3, maxX: axc + 2.3, minZ: rz0 + 2.4, maxZ: rz0 + 3.95 });
  // silla
  const chairMat = lam(0x111111);
  box(0.8, 0.12, 0.8, chairMat, axc, 0.62, rz0 + 4.4);
  box(0.8, 1.0, 0.12, chairMat, axc, 1.15, rz0 + 4.8);
  cyl(0.05, 0.05, 0.55, chrome, axc, 0.3, rz0 + 4.4, 8);
  // monitores del escritorio (panel de gerencia)
  const adminCanvas = document.createElement('canvas');
  adminCanvas.width = 768;
  adminCanvas.height = 448;
  const actx = adminCanvas.getContext('2d')!;
  const adminTex = track(new THREE.CanvasTexture(adminCanvas));
  adminTex.colorSpace = THREE.SRGBColorSpace;
  let sold = 120 + Math.floor(Math.random() * 80);
  let lastTick = 0;
  const drawAdmin = () => {
    actx.fillStyle = '#0b1020';
    actx.fillRect(0, 0, 768, 448);
    actx.fillStyle = '#F5B700';
    actx.font = `800 30px ${FONT}`;
    actx.fillText('CINÉMAX VIP · GERENCIA', 24, 46);
    const cards: Array<[string, string, string]> = [
      ['Boletos hoy', String(sold), '#22c55e'],
      ['Ingresos', `$${(sold * 85).toLocaleString('es-MX')}`, '#38bdf8'],
      ['Combos', String(Math.round(sold * 0.62)), '#f472b6'],
    ];
    cards.forEach(([k, v, c], i) => {
      const x = 24 + i * 244;
      actx.fillStyle = '#121a33';
      actx.fillRect(x, 70, 228, 110);
      actx.fillStyle = '#94a3b8';
      actx.font = `600 20px ${FONT}`;
      actx.fillText(k, x + 14, 102);
      actx.fillStyle = c;
      actx.font = `800 40px ${FONT}`;
      actx.fillText(v, x + 14, 158);
    });
    // gráfica de barras por hora
    actx.fillStyle = '#94a3b8';
    actx.font = `600 18px ${FONT}`;
    actx.fillText('Ventas por hora', 24, 220);
    for (let i = 0; i < 12; i++) {
      const hgt = 30 + ((i * 37 + sold) % 140);
      actx.fillStyle = i === 11 ? '#F5B700' : '#3b82f6';
      actx.fillRect(30 + i * 60, 420 - hgt, 40, hgt);
    }
    adminTex.needsUpdate = true;
  };
  drawAdmin();
  animated.push((t) => {
    if (t - lastTick > 6) {
      lastTick = t;
      sold += Math.floor(Math.random() * 3);
      drawAdmin();
    }
  });
  for (const dx of [-0.9, 0.9]) {
    box(1.7, 1.0, 0.06, darkMetal, axc + dx, 1.65, rz0 + 2.75);
    plane(1.6, 0.92, basic({ map: adminTex, toneMapped: false }), axc + dx, 1.65, rz0 + 2.79);
    cyl(0.04, 0.04, 0.5, darkMetal, axc + dx, 1.2, rz0 + 2.75, 8);
  }
  // pared de cámaras de seguridad (en vivo)
  const cctv: CctvFeed[] = [];
  const camSpots: Array<[THREE.Vector3, THREE.Vector3, string]> = [
    [new THREE.Vector3(0, 6.5, frontZ - 1), new THREE.Vector3(0, 0.5, backZ + 4), 'CAM 1 · LOBBY'],
    [new THREE.Vector3(HW - 1, 6.5, frontZ - 1), new THREE.Vector3(HW - 6, 0.8, 2), 'CAM 2 · DULCERÍA'],
    [new THREE.Vector3(-HW + 1, 6.5, frontZ - 1), new THREE.Vector3(-HW + 4, 0.8, 14), 'CAM 3 · TAQUILLA'],
    [new THREE.Vector3(0, 5, frontZ + 20), new THREE.Vector3(0, 2, frontZ), 'CAM 4 · ENTRADA'],
  ];
  const tvMat = darkMetal;
  camSpots.forEach(([from, to, name], i) => {
    const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 80);
    cam.position.copy(from);
    cam.lookAt(to);
    const target = track(new THREE.WebGLRenderTarget(320, 180));
    target.texture.colorSpace = THREE.SRGBColorSpace;
    const col = i % 2;
    const row = Math.floor(i / 2);
    const sx = aX1 - 0.32;
    const sz = rzc - 1.2 + col * 2.5;
    const sy = 2.2 + (1 - row) * 1.35;
    box(0.12, 1.25, 2.3, tvMat, sx + 0.05, sy, sz);
    const scr = plane(2.2, 1.18, basic({ map: target.texture, toneMapped: false }), sx - 0.02, sy, sz, -Math.PI / 2);
    // etiqueta de la cámara
    const lt = tex(track, 256, 40, (c, w, h) => {
      c.fillStyle = 'rgba(0,0,0,.6)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ff4d4d';
      c.beginPath();
      c.arc(16, h / 2, 7, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff';
      c.font = `700 22px ${FONT}`;
      c.textBaseline = 'middle';
      c.fillText(name, 32, h / 2 + 1);
    });
    plane(1.0, 0.16, basic({ map: lt, transparent: true }), sx - 0.03, sy + 0.45, sz - 0.55, -Math.PI / 2);
    cctv.push({ camera: cam, target, screen: scr });
  });
  // caja fuerte, archiveros, sofá, planta
  box(0.9, 1.1, 0.9, std(0x3a3f47, 0.4, 0.7), aX0 + 0.8, 0.55, rz0 + 0.8, true);
  cyl(0.12, 0.12, 0.05, chrome, aX0 + 0.8, 0.7, rz0 + 1.27, 16).rotation.x = Math.PI / 2;
  for (let k = 0; k < 3; k++) box(0.7, 1.4, 0.6, lam(0x4b5563), aX0 + 2.2 + k * 0.75, 0.7, rz0 + 0.45, true);
  box(3, 0.5, 1, lam(0x7f1d1d), axc, 0.25, backZ - 1.6, true);
  box(3, 0.6, 0.25, lam(0x7f1d1d), axc, 0.7, backZ - 1.2);
  cyl(0.3, 0.25, 0.6, lam(0x1f2937), aX0 + 0.8, 0.3, backZ - 1.2, 12);
  const plant = new THREE.Mesh(track(new THREE.SphereGeometry(0.55, 12, 10)), lam(0x166534));
  plant.position.set(aX0 + 0.8, 1.1, backZ - 1.2);
  scene.add(plant);
  colliders.push({ minX: aX0 + 0.4, maxX: aX0 + 1.2, minZ: backZ - 1.6, maxZ: backZ - 0.8 });
  // cuadro con el logo
  const logoTex = tex(track, 512, 256, (c, w, h) => {
    c.fillStyle = '#0c2d78';
    c.fillRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fff';
    c.font = `900 80px ${FONT}`;
    c.fillText('CINÉMAX', w / 2, h * 0.42);
    c.fillStyle = '#F5B700';
    c.font = `900 56px ${FONT}`;
    c.fillText('VIP', w / 2, h * 0.75);
  });
  box(3.2, 1.7, 0.08, lam(0xc9a227), axc, 4.0, rz0 + 0.04);
  plane(3.0, 1.5, basic({ map: logoTex }), axc, 4.0, rz0 + 0.09);
  const officeLight = new THREE.PointLight(0xfff0d8, 40, 16, 1.3);
  officeLight.position.set(axc, ceilingY - 1, rzc);
  scene.add(officeLight);
  for (const lx of [axc - 2.5, axc + 2.5]) for (const lz of [rzc - 2.5, rzc + 2.5]) plane(1.2, 1.2, basic({ color: 0xfff6e0 }), lx, ceilingY - 0.02, lz, 0, Math.PI / 2);
  const deskLamp = new THREE.PointLight(0xffd9a0, 10, 6, 1.5);
  deskLamp.position.set(axc, 2.4, rz0 + 3.4);
  scene.add(deskLamp);
  zones.push({ minX: aX0, maxX: aX1, minZ: rz0, maxZ: backZ, label: 'Oficina de gerencia (Admin) · Cámaras de seguridad en vivo' });

  // ----- puertas a los cuartos (en la pared de las salas) -----
  const doorSign = (text: string, sub: string, color: string) =>
    tex(track, 512, 128, (c, w, h) => {
      c.fillStyle = '#05070d';
      c.fillRect(0, 0, w, h);
      c.fillStyle = color;
      c.textAlign = 'center';
      c.font = `800 46px ${FONT}`;
      c.fillText(text, w / 2, 60);
      c.fillStyle = '#94a3b8';
      c.font = `600 24px ${FONT}`;
      c.fillText(sub, w / 2, 102);
    });
  const entries: Array<[number, THREE.Texture]> = [
    [-HW + 2.6, doorSign('PROYECCIÓN', 'SOLO PERSONAL AUTORIZADO', '#ff5a4f')],
    [HW - 2.6, doorSign('GERENCIA', 'ADMINISTRACIÓN', '#F5B700')],
  ];
  for (const [x, t] of entries) {
    box(0.16, 3.0, 0.5, chrome, x - 1.0, 1.5, backZ - 0.2);
    box(0.16, 3.0, 0.5, chrome, x + 1.0, 1.5, backZ - 0.2);
    box(2.16, 0.16, 0.5, chrome, x, 3.0, backZ - 0.2);
    plane(2.4, 0.6, basic({ map: t, toneMapped: false }), x, 3.5, backZ + 0.06);
  }

  return {
    zones,
    cctv,
    salaViews,
    roomDoors: entries.map(([x]) => x),
    bounds: { minX: -HW - 14, maxX: HW + 14, minZ: rz0, maxZ: frontZ + plazaD - 0.6 },
    spawn: new THREE.Vector3(0, 0, frontZ + 16),
    update(t: number, playerX: number, playerZ: number) {
      // puertas automáticas de la entrada
      const near = Math.abs(playerX) < 4 && Math.abs(playerZ - frontZ) < 4.5 ? 1 : 0;
      doorsAt.open += (near - doorsAt.open) * 0.12;
      const off = doorsAt.open * (doorW - 0.1);
      doorL.position.x = -doorW / 2 - off;
      doorR.position.x = doorW / 2 + off;
      hL.position.x = -0.2 - off;
      hR.position.x = 0.2 + off;
      // pantallas LED: cambian cada 5 segundos
      const idx = Math.floor(t / 5);
      if (idx !== ledIdx) {
        ledIdx = idx;
        drawLed(idx);
      }
    },
  };
}
