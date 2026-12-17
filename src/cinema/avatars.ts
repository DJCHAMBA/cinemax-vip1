import * as THREE from 'three';
import { online } from '../online';

/**
 * Personajes de las otras personas conectadas (modo online).
 * Se llama update() en cada cuadro con el lugar donde está esta escena ("1", "2", "lobby"...).
 */
export function createAvatarLayer(scene: THREE.Scene) {
  const avatars = new Map<
    number,
    { group: THREE.Group; body: THREE.Mesh; label: THREE.Sprite; tex: THREE.CanvasTexture; name: string }
  >();
  const headGeo = new THREE.SphereGeometry(0.19, 20, 14);
  const bodyGeo = new THREE.CapsuleGeometry(0.24, 0.75, 6, 14);
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0b48c, roughness: 0.7 });
  const eyeGeo = new THREE.SphereGeometry(0.03, 8, 6);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });

  const makeLabel = (name: string, color: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(4,8,20,0.75)';
    ctx.beginPath();
    ctx.roundRect(4, 8, 248, 48, 20);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.font = '700 30px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 16), 128, 33);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }),
    );
    sprite.scale.set(0.9, 0.225, 1);
    sprite.renderOrder = 10;
    return { sprite, tex };
  };

  const create = (id: number) => {
    const info = online.peerById(id);
    const name = info?.name ?? 'Invitado';
    const color = info?.color ?? '#38BDF8';
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      bodyGeo,
      new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.55 }),
    );
    body.position.y = 0.85;
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.5;
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.07, 1.53, -0.17);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.07;
    const { sprite, tex } = makeLabel(name, color);
    sprite.position.y = 1.95;
    group.add(body, head, eyeL, eyeR, sprite);
    scene.add(group);
    const a = { group, body, label: sprite, tex, name };
    avatars.set(id, a);
    return a;
  };

  const remove = (id: number) => {
    const a = avatars.get(id);
    if (!a) return;
    scene.remove(a.group);
    (a.body.material as THREE.Material).dispose();
    a.tex.dispose();
    (a.label.material as THREE.Material).dispose();
    avatars.delete(id);
  };

  const target = new THREE.Vector3();

  return {
    update(loc: string, dt: number) {
      const now = performance.now();
      const seen = new Set<number>();
      if (online.active) {
        for (const [id, p] of online.poses) {
          if (p.loc !== loc || now - p.t > 15000) continue;
          seen.add(id);
          const a = avatars.get(id) ?? create(id);
          // el nombre pudo llegar después
          const info = online.peerById(id);
          if (info && info.name !== a.name) {
            remove(id);
            continue;
          }
          // los ojos de la persona están a 1.55 m de sus pies (sentado: más abajo)
          target.set(p.x, p.y - (p.sentado ? 1.5 : 1.6), p.z);
          const first = a.group.userData.placed !== true;
          if (first) {
            a.group.position.copy(target);
            a.group.userData.placed = true;
          } else {
            a.group.position.lerp(target, Math.min(1, dt * 10));
          }
          a.body.scale.y = p.sentado ? 0.7 : 1;
          a.body.position.y = p.sentado ? 0.72 : 0.85;
          let dy = p.yaw - a.group.rotation.y;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          a.group.rotation.y += dy * Math.min(1, dt * 10);
        }
      }
      for (const id of [...avatars.keys()]) if (!seen.has(id)) remove(id);
    },
    dispose() {
      for (const id of [...avatars.keys()]) remove(id);
      headGeo.dispose();
      bodyGeo.dispose();
      skinMat.dispose();
      eyeGeo.dispose();
      eyeMat.dispose();
    },
  };
}
