// Lo que se ve en el navegador también sale en la pantalla del cine
import * as THREE from 'three';
import { browserStore } from '../browserStore';

export function createBrowserScreen(scene: THREE.Scene, o: { w: number; h: number; y: number; z: number }, isActive: () => boolean) {
  // la página es 16:9; se centra dentro de la pantalla
  const aspect = 16 / 9;
  let w = o.w;
  let h = o.w / aspect;
  if (h > o.h) {
    h = o.h;
    w = h * aspect;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 1280, 720);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  // fondo negro que tapa toda la pantalla + la página encima
  const backMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), backMat);
  back.position.set(0, o.y, o.z + 0.08);
  back.renderOrder = 6;
  const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  const page = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  page.position.set(0, o.y, o.z + 0.1);
  page.renderOrder = 7;
  back.visible = page.visible = false;
  scene.add(back, page);

  let want = 0;
  const unsub = browserStore.subscribe((s) => {
    want = s.running && s.onScreen ? 1 : 0;
  });
  // cada cuadro nuevo de la página se copia a la pantalla
  const unFrame = browserStore.onFrame((bmp) => {
    if (!want || !page.visible) return;
    ctx.drawImage(bmp, 0, 0, 1280, 720);
    texture.needsUpdate = true;
  });

  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const target = want && isActive() ? 1 : 0;
    const op = mat.opacity + (target - mat.opacity) * 0.1;
    mat.opacity = backMat.opacity = Math.abs(op - target) < 0.01 ? target : op;
    const vis = mat.opacity > 0.001;
    if (vis && !page.visible && browserStore.frame) {
      ctx.drawImage(browserStore.frame, 0, 0, 1280, 720);
      texture.needsUpdate = true;
    }
    back.visible = page.visible = vis;
  };
  raf = requestAnimationFrame(tick);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      unsub();
      unFrame();
      scene.remove(back, page);
      back.geometry.dispose();
      page.geometry.dispose();
      backMat.dispose();
      mat.dispose();
      texture.dispose();
    },
  };
}
