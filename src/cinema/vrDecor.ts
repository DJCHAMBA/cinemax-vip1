// Sala VR · Realidad Virtual: luces neón que se mueven, rejilla brillante y letrero
import * as THREE from 'three';
import type { HallLayout } from './cinemaGeometry';

export function createVrDecor(scene: THREE.Scene, L: HallLayout) {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(t: T) => {
    disposables.push(t);
    return t;
  };
  const group = new THREE.Group();
  scene.add(group);

  const hw = L.hallHalfW;
  const front = L.frontWallZ;
  const back = L.backWallZ;
  const depth = back - front;
  const midZ = (front + back) / 2;
  const top = L.ceilingY;

  const cyan = track(new THREE.MeshBasicMaterial({ color: 0x22d3ee, toneMapped: false }));
  const magenta = track(new THREE.MeshBasicMaterial({ color: 0xd946ef, toneMapped: false }));
  const violet = track(new THREE.MeshBasicMaterial({ color: 0x8b5cf6, toneMapped: false }));

  // tiras neón a lo largo de las paredes (abajo, a media altura y arriba)
  const strip = (mat: THREE.Material, x: number, y: number, len: number) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.12, len)), mat);
    m.position.set(x, y, midZ);
    group.add(m);
    return m;
  };
  for (const side of [-1, 1]) {
    const x = side * (hw - 0.15);
    strip(cyan, x, 0.35, depth);
    strip(magenta, x, top * 0.45, depth);
    strip(violet, x, top - 1.2, depth);
  }
  // marco neón alrededor de la pantalla
  const frameT = 0.25;
  const sw = L.screenW + 1.2;
  const sh = L.screenH + 1.2;
  const fz = L.screenZ + 0.4;
  for (const [w, h, x, y] of [
    [sw, frameT, 0, L.screenY + sh / 2],
    [sw, frameT, 0, L.screenY - sh / 2],
    [frameT, sh, -sw / 2, L.screenY],
    [frameT, sh, sw / 2, L.screenY],
  ] as Array<[number, number, number, number]>) {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, 0.15)), cyan);
    m.position.set(x, y, fz);
    group.add(m);
  }

  // arcos de luz en el techo (como túnel de realidad virtual)
  const rings: THREE.Mesh[] = [];
  const ringMat = track(new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.7, toneMapped: false }));
  for (let z = front + 8; z < back - 2; z += 9) {
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(hw - 0.6, 0.08, 6, 80, Math.PI)), ringMat);
    ring.position.set(0, 0, z);
    ring.scale.y = Math.min(1, (top - 1) / (hw - 0.6));
    ring.position.y = top - (hw - 0.6) * ring.scale.y - 0.4;
    group.add(ring);
    rings.push(ring);
  }

  // rejilla brillante en el piso del frente (escenario)
  const gridTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#05010f';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(34,211,238,.85)';
    g.lineWidth = 3;
    g.strokeRect(0, 0, 256, 256);
    const t = track(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(L.screenW / 3, 3);
    return t;
  })();
  const stage = new THREE.Mesh(track(new THREE.PlaneGeometry(L.screenW, 9)), track(new THREE.MeshBasicMaterial({ map: gridTex, toneMapped: false })));
  stage.rotation.x = -Math.PI / 2;
  stage.position.set(0, 0.03, L.screenZ + 5);
  group.add(stage);

  // letrero "REALIDAD VIRTUAL" en la pared de atrás
  const signTex = (() => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, 2048, 256);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#d946ef';
    g.shadowBlur = 40;
    g.fillStyle = '#f5d0fe';
    g.font = '900 170px Outfit, "Segoe UI", sans-serif';
    g.fillText('REALIDAD VIRTUAL · 3D', 1024, 130);
    const t = track(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const sign = new THREE.Mesh(track(new THREE.PlaneGeometry(28, 3.5)), track(new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false })));
  sign.position.set(0, Math.min(top - 3, L.landingH + 9), back - 0.4);
  sign.rotation.y = Math.PI;
  group.add(sign);

  // luces de colores que iluminan la sala
  const l1 = new THREE.PointLight(0x22d3ee, 40, hw * 1.4, 1.2);
  const l2 = new THREE.PointLight(0xd946ef, 40, hw * 1.4, 1.2);
  l1.position.set(-hw * 0.6, top * 0.6, midZ);
  l2.position.set(hw * 0.6, top * 0.6, midZ);
  group.add(l1, l2);

  const baseCyan = new THREE.Color(0x22d3ee);
  const baseMag = new THREE.Color(0xd946ef);
  return {
    update(t: number, dark: boolean) {
      // los colores "respiran" y bajan cuando la sala está oscura
      const k = dark ? 0.35 : 1;
      const pulse = 0.75 + Math.sin(t * 1.6) * 0.25;
      cyan.color.copy(baseCyan).multiplyScalar(k * (0.8 + Math.sin(t * 2.1) * 0.2));
      magenta.color.copy(baseMag).multiplyScalar(k * pulse);
      ringMat.opacity = (0.35 + Math.sin(t * 1.2) * 0.15) * k + 0.1;
      ringMat.color.setHSL(0.75 + Math.sin(t * 0.4) * 0.08, 0.9, 0.6);
      l1.intensity = 40 * k * pulse;
      l2.intensity = 40 * k * (1.5 - pulse);
    },
    dispose() {
      scene.remove(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}
