import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CameraPreset, QualityPreset, SalaInfo } from '../types/cinema';
import { buildLobby } from '../cinema/lobbyGeometry';
import { createAvatarLayer } from '../cinema/avatars';
import { online } from '../online';

interface LobbyViewportProps {
  salas: SalaInfo[];
  qualityPreset: QualityPreset;
  onEnterSala: (sala: number, preset?: CameraPreset) => void;
  onHoverInfoChange: (info: string | null) => void;
  /** Qué tan fuerte se oye cada sala desde donde estás parado (0..1) */
  onAmbientChange?: (levels: Record<number, number>) => void;
}

const EYE_H = 1.7;
// dónde estabas en el lobby antes de entrar a una sala
let lastLobbyPose: { x: number; z: number; yaw: number } | null = null;
const RADIUS = 0.35;

/** Lobby 3D del complejo: taquilla, dulcería, cartelera y puertas de las salas. */
export function LobbyViewport({
  salas,
  qualityPreset,
  onEnterSala,
  onHoverInfoChange,
  onAmbientChange,
}: LobbyViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const salasRef = useRef(salas);
  const qualityRef = useRef(qualityPreset);
  const callbacksRef = useRef({ onEnterSala, onHoverInfoChange, onAmbientChange });
  callbacksRef.current = { onEnterSala, onHoverInfoChange, onAmbientChange };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: qualityRef.current !== 'fast',
      powerPreference: 'high-performance',
    });
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(
      qualityRef.current === 'fast' ? 1 : qualityRef.current === 'balanced' ? Math.min(dpr, 1.25) : Math.min(dpr, 2),
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070d);
    scene.fog = new THREE.Fog(0x05070d, 30, 90);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.35;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(70, width / height, 0.1, 160);
    camera.rotation.order = 'YXZ';

    const lobby = buildLobby(scene, salasRef.current);
    const avatarLayer = createAvatarLayer(scene);

    // Empiezas afuera, en la plaza, mirando hacia la entrada del cine
    const pos = new THREE.Vector3(lastLobbyPose?.x ?? lobby.spawn.x, EYE_H, lastLobbyPose?.z ?? lobby.spawn.z);
    let yaw = lastLobbyPose?.yaw ?? 0;
    let hoverPreset: CameraPreset | undefined;
    let hoverLabel: string | undefined;
    let pitch = 0.04;
    let targetYaw = yaw;
    let targetPitch = pitch;
    camera.position.copy(pos);

    const keys: Record<string, boolean> = {};
    let jumpHeight = 0;
    let jumpVelocity = 0;
    const onJump = () => { if (jumpHeight === 0) jumpVelocity = 5.2; };
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let clickCandidate = false;
    let clickX = 0;
    let clickY = 0;
    let hoveredSala: number | null = null;
    let lastHover = 0;
    let entering = false;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const doorAt = (cx: number, cy: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((cx - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((cy - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      // dentro de la cabina de proyección también se puede dar clic a las ventanillas
      const inBooth = pos.z < lobby.backZ - 0.3;
      const targets = inBooth ? lobby.salaViews : lobby.doorHitMeshes;
      const hit = raycaster.intersectObjects(targets, false)[0];
      hoverPreset = hit ? (hit.object.userData.preset as CameraPreset | undefined) : undefined;
      hoverLabel = hit ? (hit.object.userData.label as string | undefined) : undefined;
      return hit ? (hit.object.userData.sala as number) : null;
    };

    const enter = (sala: number, preset?: CameraPreset) => {
      if (entering) return;
      entering = true;
      // al regresar al lobby, apareces donde te quedaste
      const atDoor = pos.z < lobby.backZ + 1.6 && pos.z > lobby.backZ - 0.3;
      lastLobbyPose = { x: pos.x, z: atDoor ? lobby.backZ + 2.4 : pos.z, yaw: atDoor ? Math.PI : yaw };
      callbacksRef.current.onHoverInfoChange(null);
      callbacksRef.current.onEnterSala(sala, preset);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      keys[e.code] = true;
      if (e.code === 'KeyE' && hoveredSala !== null) enter(hoveredSala, hoverPreset);
      if (e.code === 'KeyJ' && jumpHeight === 0) jumpVelocity = 5.2;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2 || e.pointerType === 'touch') {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        renderer.domElement.style.cursor = 'grabbing';
      }
      if (e.button === 0) {
        clickCandidate = true;
        clickX = e.clientX;
        clickY = e.clientY;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (dragging) {
        targetYaw += (e.clientX - lastX) * 0.0032;
        targetPitch = THREE.MathUtils.clamp(targetPitch + (e.clientY - lastY) * 0.0026, -1.1, 1.1);
        lastX = e.clientX;
        lastY = e.clientY;
      }
      const now = performance.now();
      if (now - lastHover < 80) return;
      lastHover = now;
      const sala = doorAt(e.clientX, e.clientY);
      if (sala !== hoveredSala) {
        hoveredSala = sala;
        const door = lobby.doors.find((d) => d.sala === sala);
        callbacksRef.current.onHoverInfoChange(hoverLabel ?? (door ? `${door.label} · Clic para entrar` : lastZone));
        renderer.domElement.style.cursor = sala !== null ? 'pointer' : dragging ? 'grabbing' : 'default';
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (dragging && (e.button === 2 || e.pointerType === 'touch')) {
        dragging = false;
        renderer.domElement.style.cursor = hoveredSala !== null ? 'pointer' : 'default';
      }
      if (e.button !== 0 || !clickCandidate) return;
      clickCandidate = false;
      if (Math.abs(e.clientX - clickX) + Math.abs(e.clientY - clickY) > 8) return;
      const sala = doorAt(e.clientX, e.clientY);
      if (sala !== null) enter(sala, hoverPreset);
    };
    const onContextMenu = (e: Event) => e.preventDefault();
    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('cinemax-saltar', onJump);
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    const blocked = (x: number, z: number) => {
      const b = lobby.bounds;
      if (x < b.minX + RADIUS || x > b.maxX - RADIUS || z < b.minZ + RADIUS || z > b.maxZ - RADIUS) return true;
      for (const c of lobby.colliders) {
        if (
          x > c.minX - RADIUS &&
          x < c.maxX + RADIUS &&
          z > c.minZ - RADIUS &&
          z < c.maxZ + RADIUS
        ) {
          return true;
        }
      }
      return false;
    };

    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const clock = new THREE.Clock();
    let frame = 0;

    // Sonido de las salas que se escapa por las puertas
    let lastAmbient = 0;
    let sentLevels: Record<number, number> = {};
    const updateAmbient = (now: number) => {
      if (now - lastAmbient < 120) return;
      lastAmbient = now;
      const levels: Record<number, number> = {};
      let changed = false;
      for (const d of lobby.doors) {
        const dist = Math.hypot(pos.x - d.x, pos.z - lobby.backZ);
        const near = THREE.MathUtils.clamp(1 - dist / 24, 0, 1);
        const lvl = Math.round(near * near * 0.7 * 100) / 100;
        levels[d.sala] = lvl;
        if (Math.abs((sentLevels[d.sala] ?? -1) - lvl) >= 0.02) changed = true;
      }
      if (changed) {
        sentLevels = levels;
        callbacksRef.current.onAmbientChange?.(levels);
      }
    };
    let disposed = false;
    let lastZone: string | null = null;
    let cctvFrame = 0;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.elapsedTime;
      if (jumpHeight > 0 || jumpVelocity > 0) {
        jumpVelocity -= 13.5 * dt;
        jumpHeight = Math.max(0, jumpHeight + jumpVelocity * dt);
        if (jumpHeight === 0) jumpVelocity = 0;
      }

      const mf =
        (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
      const ms =
        (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
      if (mf || ms) {
        const speed = (keys['ShiftLeft'] || keys['ShiftRight'] ? 9 : 5) * dt;
        forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        right.set(Math.cos(yaw), 0, -Math.sin(yaw));
        const dx = (forward.x * mf + right.x * ms) * speed;
        const dz = (forward.z * mf + right.z * ms) * speed;
        // movimiento por ejes para "resbalar" contra paredes y muebles
        if (!blocked(pos.x + dx, pos.z)) pos.x += dx;
        const nz = pos.z + dz;
        // llegar caminando a una puerta = entrar a esa sala
        const door = nz < lobby.backZ + 0.9 && pos.z >= lobby.backZ + 0.5 ? lobby.doors.find((d) => Math.abs(pos.x - d.x) < d.halfWidth) : undefined;
        if (door) enter(door.sala);
        else if (!blocked(pos.x, nz)) pos.z = nz;
      }

      yaw = THREE.MathUtils.damp(yaw, targetYaw, 12, dt);
      pitch = THREE.MathUtils.damp(pitch, targetPitch, 12, dt);
      camera.position.set(pos.x, EYE_H + jumpHeight + Math.sin(t * 8) * (mf || ms ? 0.02 : 0), pos.z);
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      for (const fn of lobby.animated) fn(t);
      lobby.update(t, pos.x, pos.z);
      // nombre del cuarto donde estás (proyección / gerencia)
      const zone = lobby.zones.find((zn) => pos.x > zn.minX && pos.x < zn.maxX && pos.z > zn.minZ && pos.z < zn.maxZ);
      const zoneLabel = zone ? zone.label : null;
      if (zoneLabel !== lastZone && hoveredSala === null) {
        lastZone = zoneLabel;
        callbacksRef.current.onHoverInfoChange(zoneLabel);
      }
      // cámaras de seguridad de la oficina (se actualizan unas 15 veces por segundo, solo si estás cerca)
      cctvFrame++;
      if (zone && lobby.cctv.length && cctvFrame % 4 === 0) {
        for (const f of lobby.cctv) f.screen.visible = false;
        for (const f of lobby.cctv) {
          renderer.setRenderTarget(f.target);
          renderer.render(scene, f.camera);
        }
        renderer.setRenderTarget(null);
        for (const f of lobby.cctv) f.screen.visible = true;
      }
      if (online.active) online.sendPose('lobby', pos.x, EYE_H, pos.z, yaw, false);
      avatarLayer.update('lobby', dt);
      updateAmbient(performance.now());
      renderer.render(scene, camera);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      avatarLayer.dispose();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('cinemax-saltar', onJump);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      callbacksRef.current.onHoverInfoChange(null);
      for (const d of lobby.disposables) d.dispose();
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m && !Array.isArray(m)) (m as THREE.Material).dispose();
      });
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0" />;
}
