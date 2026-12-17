import * as THREE from 'three';
import { CinemaTextureSet } from './proceduralTextures';
import { GuestOrder, SnackType } from '../types/cinema';

export interface SeatEntity {
  id: string;
  rowLabel: string;
  rowIndex: number;
  colIndex: number;
  instanceIndex: number;
  spectatorIndex: number; // -1 if unoccupied
  seatPosition: THREE.Vector3;
  povPosition: THREE.Vector3;
  occupied: boolean;
  baseColor: THREE.Color;
  yaw: number;
}

export interface CinemaSceneObjects {
  screenMesh: THREE.Mesh;
  screenMaterial: THREE.MeshBasicMaterial;
  screenBounceLight: THREE.PointLight;
  projectorBeam: THREE.Mesh;
  projectorBeamMat: THREE.MeshBasicMaterial;
  houseDirLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  sconceEmissiveMat: THREE.MeshBasicMaterial;
  aisleLedMat: THREE.MeshBasicMaterial;
  seats: SeatEntity[];
  hitProxies: THREE.Mesh[];
  // Instanced upholstery meshes for dynamic hover/selection color updates
  cushionInstanced: THREE.InstancedMesh;
  backrestInstanced: THREE.InstancedMesh;
  headrestInstanced: THREE.InstancedMesh;
  // Single shared phone glare prop + single light + pooled order sprites
  activePhoneMesh: THREE.Mesh;
  activePhoneLight: THREE.PointLight;
  orderSprites: THREE.Sprite[];
  particleGroup: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
  updateSeatOverlays: (
    orders: GuestOrder[],
    activePhoneSeatId: string | null,
    selectedSeatId: string,
    hoveredSeatId: string | null,
    isFreeWalk: boolean,
    isPlayMode: boolean,
    elapsed: number,
    textures: CinemaTextureSet,
  ) => void;
}

// ===== Medidas configurables de una sala =====
export interface HallLayout {
  hallHalfW: number;
  screenW: number;
  screenH: number;
  screenY: number;
  screenZ: number;
  screenCurve: number;
  frontWallZ: number;
  backWallZ: number;
  ceilingY: number;
  rowLabels: string[];
  rowStartZ: number;
  rowDepth: number;
  rowStepH: number;
  lastRowZ: number;
  landingH: number;
  seatX: number[];
  occupied: Set<string>;
  defaultSeatId: string;
  seatColorVip: number;
  seatColorNormal: number;
  vipRows: [number, number];
  /** 'vr' = Sala de Realidad Virtual (luces neón) */
  theme?: 'vr';
}

const ALL_ROW_LABELS = 'ABCDEFGHIJKLMN'.split('');

export function makeHallLayout(o: {
  hallHalfW: number;
  screenW: number;
  screenAspect?: number;
  screenZ: number;
  screenCurve: number;
  rows: number;
  seatsPerSide: number;
  occupancy: number;
  seed: number;
  defaultSeatId: string;
  freeSeats: string[];
  seatColorVip: number;
  seatColorNormal: number;
  vipRows: [number, number];
  /** metros extra de espacio atrás de la última fila */
  backExtra?: number;
  theme?: 'vr';
}): HallLayout {
  const screenH = (o.screenW * 9) / (o.screenAspect ?? 16);
  const screenY = 0.95 + screenH / 2;
  const rowLabels = ALL_ROW_LABELS.slice(0, o.rows);
  const rowStartZ = -3.6;
  const rowDepth = 2.45;
  const rowStepH = 0.55;
  const lastRowZ = rowStartZ + (rowLabels.length - 1) * rowDepth;
  const landingH = 0.35 + rowLabels.length * rowStepH;

  const seatX: number[] = [];
  for (let k = o.seatsPerSide - 1; k >= 0; k--) seatX.push(-(1.74 + k * 1.42));
  for (let k = 0; k < o.seatsPerSide; k++) seatX.push(1.74 + k * 1.42);

  const occupied = new Set<string>();
  for (let r = 0; r < rowLabels.length; r++) {
    for (let c = 0; c < seatX.length; c++) {
      const n =
        Math.sin((r + 1) * 12.9898 + (c + 1) * 78.233 + o.seed * 3.17) * 43758.5453;
      if (n - Math.floor(n) < o.occupancy) occupied.add(`${rowLabels[r]}${c + 1}`);
    }
  }
  for (const id of o.freeSeats) occupied.delete(id);

  return {
    hallHalfW: o.hallHalfW,
    screenW: o.screenW,
    screenH,
    screenY,
    screenZ: o.screenZ,
    screenCurve: o.screenCurve,
    frontWallZ: o.screenZ - 1.6,
    backWallZ: lastRowZ + rowDepth / 2 + 3.625 + (o.backExtra ?? 0),
    ceilingY: screenY + screenH / 2 + 2.2,
    rowLabels,
    rowStartZ,
    rowDepth,
    rowStepH,
    lastRowZ,
    landingH,
    seatX,
    occupied,
    defaultSeatId: o.defaultSeatId,
    seatColorVip: o.seatColorVip,
    seatColorNormal: o.seatColorNormal,
    vipRows: o.vipRows,
    theme: o.theme,
  };
}

// SALA 1 · MACRO XE (la principal, igual que antes)
export const MAIN_LAYOUT = makeHallLayout({
  hallHalfW: 45.0, // sala más ancha para la pantalla panorámica
  screenW: 84.0, // pantalla más grande (antes 72 m)
  screenAspect: 18,
  screenZ: -14.0,
  screenCurve: 0, // pantalla plana
  rows: 10, // más filas (antes 8)
  seatsPerSide: 12, // más asientos por fila (antes 10)
  backExtra: 7, // más espacio atrás
  occupancy: 0.32,
  seed: 0,
  defaultSeatId: 'E12',
  freeSeats: ['E12', 'E13'],
  seatColorVip: 0x8b1530,
  seatColorNormal: 0x5c1125,
  vipRows: [2, 5],
});

// SALA VR · REALIDAD VIRTUAL: pantallota enorme, butacas moradas y luces neón (se controla como la Sala 1)
export const VR_LAYOUT = makeHallLayout({
  hallHalfW: 56.0,
  screenW: 104.0,
  screenAspect: 18,
  screenZ: -16.0,
  screenCurve: 0,
  rows: 9,
  seatsPerSide: 11,
  backExtra: 5,
  occupancy: 0.18,
  seed: 7,
  defaultSeatId: 'E11',
  freeSeats: ['E11', 'E12'],
  seatColorVip: 0x6d28d9,
  seatColorNormal: 0x312e81,
  vipRows: [3, 6],
  theme: 'vr',
});

// Salas tradicionales (sala 2, sala 3...) con butacas azules
export function makeTraditionalLayout(salaNumber: number): HallLayout {
  return makeHallLayout({
    hallHalfW: 17.0,
    screenW: 29.0, // antes 26 m de ancho
    screenZ: -10.0,
    screenCurve: 0, // pantalla plana
    rows: 9,
    seatsPerSide: 6,
    occupancy: 0.22,
    seed: salaNumber,
    defaultSeatId: 'E6',
    freeSeats: ['E6', 'E7'],
    seatColorVip: 0x1e40af,
    seatColorNormal: 0x1e3a8a,
    vipRows: [-1, -1],
  });
}

// Medidas de la sala principal (se usan como valores por defecto)
export const HALL_HALF_W = MAIN_LAYOUT.hallHalfW;
export const SCREEN_W = MAIN_LAYOUT.screenW;
export const SCREEN_H = MAIN_LAYOUT.screenH;
export const SCREEN_Y = MAIN_LAYOUT.screenY;
export const SCREEN_Z = MAIN_LAYOUT.screenZ;
export const FRONT_WALL_Z = MAIN_LAYOUT.frontWallZ;
export const BACK_WALL_Z = MAIN_LAYOUT.backWallZ;
export const CEILING_Y = MAIN_LAYOUT.ceilingY;
export const ROW_LABELS = MAIN_LAYOUT.rowLabels;
export const ROW_START_Z = MAIN_LAYOUT.rowStartZ;
export const ROW_DEPTH = MAIN_LAYOUT.rowDepth;
export const ROW_STEP_H = MAIN_LAYOUT.rowStepH;
export const LAST_ROW_Z = MAIN_LAYOUT.lastRowZ;
export const LANDING_H = MAIN_LAYOUT.landingH;

const SPECTATOR_SHIRT_COLORS = [
  0x1d4ed8, 0x9333ea, 0x0f766e, 0xb91c1c, 0xc2410c, 0x4338ca, 0x15803d, 0x334155,
];
const SKIN_TONES = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const HAIR_COLORS = [0x1c1917, 0x3f2718, 0x713f12, 0x09090b, 0x57534e];

const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _hoverColor = new THREE.Color(0xf5b700);
const _selectedColor = new THREE.Color(0xb91c1c);

export function buildCinemaAuditorium(
  scene: THREE.Scene,
  textures: CinemaTextureSet,
  L: HallLayout = MAIN_LAYOUT,
): CinemaSceneObjects {
  // Medidas de ESTA sala (tapan a las de la sala principal)
  const HALL_HALF_W = L.hallHalfW;
  const SCREEN_W = L.screenW;
  const SCREEN_H = L.screenH;
  const SCREEN_Y = L.screenY;
  const SCREEN_Z = L.screenZ;
  const FRONT_WALL_Z = L.frontWallZ;
  const BACK_WALL_Z = L.backWallZ;
  const CEILING_Y = L.ceilingY;
  const ROW_LABELS = L.rowLabels;
  const ROW_START_Z = L.rowStartZ;
  const ROW_DEPTH = L.rowDepth;
  const ROW_STEP_H = L.rowStepH;
  const LAST_ROW_Z = L.lastRowZ;
  const LANDING_H = L.landingH;
  const SEAT_X_COORDS = L.seatX;
  const OCCUPIED_SEAT_IDS = L.occupied;
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Fast, rich materials (MeshLambertMaterial on static matte surfaces = huge FPS gain!)
  const carpetMat = track(
    new THREE.MeshLambertMaterial({
      map: textures.carpet,
    }),
  );

  const wallMat = track(
    new THREE.MeshLambertMaterial({
      map: textures.acousticWall,
    }),
  );

  const ceilingMat = track(
    new THREE.MeshLambertMaterial({
      color: 0x060a14,
    }),
  );

  const stageMat = track(
    new THREE.MeshLambertMaterial({
      color: 0x0a0d16,
    }),
  );

  const velvetFrameMat = track(
    new THREE.MeshLambertMaterial({
      color: 0x050508,
    }),
  );

  const curtainMat = track(
    new THREE.MeshLambertMaterial({
      map: textures.curtain,
    }),
  );

  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4a024,
      roughness: 0.28,
      metalness: 0.85,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.2,
      metalness: 0.9,
    }),
  );

  // Luces tenues para que la sala se vea oscura
  const aisleLedMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x1e3a8a,
    }),
  );

  const sconceEmissiveMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x6b4e12,
    }),
  );

  const HALL_W = HALL_HALF_W * 2;
  const HALL_D = BACK_WALL_Z - FRONT_WALL_Z;
  const HALL_MID_Z = (BACK_WALL_Z + FRONT_WALL_Z) / 2;
  const WALL_H = CEILING_Y + 0.4;

  // 1. Piso y escalones de la sala
  const mainFloor = new THREE.Mesh(
    track(new THREE.BoxGeometry(HALL_W + 0.6, 0.4, HALL_D)),
    carpetMat,
  );
  mainFloor.position.set(0, -0.2, HALL_MID_Z);
  scene.add(mainFloor);

  const ledStripGeo = track(new THREE.BoxGeometry(1.5, 0.04, 0.06));
  const stepNosingGeo = track(new THREE.BoxGeometry(1.6, 0.04, 0.08));
  const rowBlockW = HALL_W - 0.6;

  for (let r = 0; r < ROW_LABELS.length; r++) {
    const rowY = 0.35 + r * ROW_STEP_H;
    const rowZ = ROW_START_Z + r * ROW_DEPTH;

    const block = new THREE.Mesh(
      track(new THREE.BoxGeometry(rowBlockW, rowY, ROW_DEPTH)),
      carpetMat,
    );
    block.position.set(0, rowY / 2, rowZ);
    scene.add(block);

    for (const ax of [0, -(HALL_HALF_W - 3.2), HALL_HALF_W - 3.2]) {
      const led = new THREE.Mesh(ledStripGeo, aisleLedMat);
      led.position.set(ax, rowY + 0.02, rowZ - 1.2);
      scene.add(led);

      const nosing = new THREE.Mesh(stepNosingGeo, brassMat);
      nosing.position.set(ax, rowY + 0.01, rowZ - 1.15);
      scene.add(nosing);
    }
  }

  const landingStartZ = LAST_ROW_Z + ROW_DEPTH / 2;
  const landingDepth = BACK_WALL_Z - landingStartZ;
  const backLanding = new THREE.Mesh(
    track(new THREE.BoxGeometry(rowBlockW, LANDING_H, landingDepth)),
    carpetMat,
  );
  backLanding.position.set(0, LANDING_H / 2, landingStartZ + landingDepth / 2);
  scene.add(backLanding);

  // 2. Paredes y techo alto
  const sideWallGeo = track(new THREE.BoxGeometry(0.6, WALL_H, HALL_D + 0.5));
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-(HALL_HALF_W + 0.4), WALL_H / 2 - 0.2, HALL_MID_Z);
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(HALL_HALF_W + 0.4, WALL_H / 2 - 0.2, HALL_MID_Z);
  scene.add(rightWall);

  const endWallGeo = track(new THREE.BoxGeometry(HALL_W + 1.4, WALL_H, 0.6));
  const backWall = new THREE.Mesh(endWallGeo, wallMat);
  backWall.position.set(0, WALL_H / 2 - 0.2, BACK_WALL_Z);
  scene.add(backWall);

  const frontWall = new THREE.Mesh(endWallGeo, velvetFrameMat);
  frontWall.position.set(0, WALL_H / 2 - 0.2, FRONT_WALL_Z);
  scene.add(frontWall);

  const ceiling = new THREE.Mesh(
    track(new THREE.BoxGeometry(HALL_W + 1.4, 0.5, HALL_D + 0.5)),
    ceilingMat,
  );
  ceiling.position.set(0, CEILING_Y, HALL_MID_Z);
  scene.add(ceiling);

  const ceilingBeamGeo = track(new THREE.BoxGeometry(HALL_W, 0.45, 0.6));
  for (let z = FRONT_WALL_Z + 3; z <= BACK_WALL_Z - 2; z += 5) {
    const beam = new THREE.Mesh(ceilingBeamGeo, wallMat);
    beam.position.set(0, CEILING_Y - 0.4, z);
    scene.add(beam);
  }

  // Lámparas de pared (tenues)
  const sconceBackGeo = track(new THREE.BoxGeometry(0.14, 1.0, 0.36));
  const sconceShadeGeo = track(new THREE.CylinderGeometry(0.16, 0.1, 0.72, 10));
  const sconceCapGeo = track(new THREE.BoxGeometry(0.18, 0.08, 0.4));

  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const sconceGroup = new THREE.Group();
      const backplate = new THREE.Mesh(sconceBackGeo, brassMat);
      const shade = new THREE.Mesh(sconceShadeGeo, sconceEmissiveMat);
      shade.position.set(-side * 0.16, 0, 0);
      const topCap = new THREE.Mesh(sconceCapGeo, brassMat);
      topCap.position.set(-side * 0.14, 0.4, 0);
      sconceGroup.add(backplate, shade, topCap);
      sconceGroup.position.set(side * (HALL_HALF_W + 0.02), 5.2 + i * 0.5, -6 + i * 4.4);
      scene.add(sconceGroup);
    }
  }

  // Letreros de salida
  const exitMat = track(new THREE.MeshBasicMaterial({ map: textures.exitSign }));
  const exitGeo = track(new THREE.PlaneGeometry(1.2, 0.6));
  for (const side of [-1, 1]) {
    const exitSign = new THREE.Mesh(exitGeo, exitMat);
    exitSign.position.set(side * (HALL_HALF_W + 0.04), 3.0, -9.0);
    exitSign.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(exitSign);
  }

  // 3. PANTALLOTA CURVA GIGANTE
  const screenW = SCREEN_W;
  const screenH = SCREEN_H;
  const screenGeo = track(new THREE.PlaneGeometry(screenW, screenH, 48, 2));
  const posAttr = screenGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const curveZ = Math.pow(x / (screenW / 2), 2) * L.screenCurve;
    posAttr.setZ(i, curveZ);
  }
  screenGeo.computeVertexNormals();

  const screenMaterial = track(
    new THREE.MeshBasicMaterial({
      map: textures.standbyScreen,
      fog: false, // la pantalla siempre se ve nítida aunque estés hasta atrás
    }),
  );

  const screenMesh = new THREE.Mesh(screenGeo, screenMaterial);
  screenMesh.position.set(0, SCREEN_Y, SCREEN_Z);
  scene.add(screenMesh);

  // Marco negro y escenario
  const topMask = new THREE.Mesh(
    track(new THREE.BoxGeometry(HALL_W, 1.4, 0.55)),
    velvetFrameMat,
  );
  topMask.position.set(0, SCREEN_Y + SCREEN_H / 2 + 0.7, SCREEN_Z + 0.3);
  scene.add(topMask);

  const bottomMask = new THREE.Mesh(
    track(new THREE.BoxGeometry(HALL_W, 0.6, 0.55)),
    velvetFrameMat,
  );
  bottomMask.position.set(0, 0.44, SCREEN_Z + 0.3);
  scene.add(bottomMask);

  const stageDepth = 2.8;
  const stage = new THREE.Mesh(
    track(new THREE.BoxGeometry(rowBlockW, 0.45, stageDepth)),
    stageMat,
  );
  stage.position.set(0, 0.22, SCREEN_Z + 2.6 + stageDepth / 2);
  scene.add(stage);

  const stageTrim = new THREE.Mesh(
    track(new THREE.BoxGeometry(rowBlockW - 1.8, 0.06, 0.08)),
    brassMat,
  );
  stageTrim.position.set(0, 0.46, SCREEN_Z + 2.6 + stageDepth);
  scene.add(stageTrim);

  // Cortinas a los lados de la pantalla
  const curtainH = SCREEN_H + 1.8;
  const curtainGeo = track(new THREE.CylinderGeometry(1.1, 1.2, curtainH, 12));
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const curtain = new THREE.Mesh(curtainGeo, curtainMat);
      curtain.position.set(
        side * (SCREEN_W / 2 + 0.6 + k * 0.55),
        curtainH / 2,
        SCREEN_Z + 2.9 + k * 0.35,
      );
      curtain.scale.set(0.6, 1, 0.55);
      scene.add(curtain);
    }
  }

  // Luz que refleja la pantalla sobre la sala
  const screenBounceLight = new THREE.PointLight(0x93c5fd, 14, 60, 1.25);
  screenBounceLight.position.set(0, SCREEN_Y - 1, SCREEN_Z + 4);
  scene.add(screenBounceLight);

  // 4. Cabina de proyección y haz de luz
  const boothY = Math.min(LANDING_H + 9.5, CEILING_Y - 1.8);
  const boothZ = BACK_WALL_Z - 0.45;
  const boothGroup = new THREE.Group();
  const boothBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(5.2, 2.2, 0.35)),
    velvetFrameMat,
  );
  const boothWin = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.2, 1.5)),
    track(new THREE.MeshBasicMaterial({ map: textures.projectorWindow })),
  );
  boothWin.position.set(0, 0, -0.19);
  boothWin.rotation.y = Math.PI;

  const lensBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.28, 0.34, 0.75, 14)),
    chromeMat,
  );
  lensBarrel.rotation.x = Math.PI / 2;
  lensBarrel.position.set(0, -0.05, -0.42);
  boothGroup.add(boothBox, boothWin, lensBarrel);
  boothGroup.position.set(0, boothY, boothZ);
  scene.add(boothGroup);

  const beamStart = new THREE.Vector3(0, boothY - 0.05, boothZ - 0.5);
  const beamEnd = new THREE.Vector3(0, SCREEN_Y, SCREEN_Z);
  const beamLength = beamStart.distanceTo(beamEnd);
  const projBeamGeo = track(
    new THREE.ConeGeometry(SCREEN_W * 0.36, beamLength, 18, 1, true),
  );
  projBeamGeo.translate(0, -beamLength / 2, 0);
  projBeamGeo.rotateX(Math.PI / 2);

  const projectorBeamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const projectorBeam = new THREE.Mesh(projBeamGeo, projectorBeamMat);
  projectorBeam.position.copy(beamStart);
  projectorBeam.lookAt(beamEnd);
  scene.add(projectorBeam);

  // 5. Minimal Fast Lighting Rig (1 DirectionalLight + 1 HemisphereLight — ZERO shadow passes!)
  const houseDirLight = new THREE.DirectionalLight(0xffedd5, 0.08);
  houseDirLight.position.set(2, CEILING_Y - 4, 6);
  scene.add(houseDirLight);

  const hemiLight = new THREE.HemisphereLight(0x3b82f6, 0x0f172a, 0.1);
  scene.add(hemiLight);

  // 6. INSTANCED VIP RECLINER SEATS (48 seats in just 7 draw calls!)
  const totalSeats = ROW_LABELS.length * SEAT_X_COORDS.length;

  const armLeatherMat = track(
    new THREE.MeshLambertMaterial({ color: 0x111827 }),
  );
  const upholsteryMat = track(
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
  );

  const baseInstanced = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(0.68, 0.22, 0.62)),
    armLeatherMat,
    totalSeats,
  );
  const cushionInstanced = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(0.76, 0.16, 0.68)),
    upholsteryMat,
    totalSeats,
  );
  const backrestInstanced = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(0.74, 0.88, 0.16)),
    upholsteryMat,
    totalSeats,
  );
  const headrestInstanced = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(0.54, 0.24, 0.19)),
    upholsteryMat,
    totalSeats,
  );
  const armsInstanced = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(0.13, 0.24, 0.64)),
    armLeatherMat,
    totalSeats * 2,
  );
  const cupholdersInstanced = new THREE.InstancedMesh(
    track(new THREE.CylinderGeometry(0.052, 0.044, 0.06, 10, 1, true)),
    chromeMat,
    totalSeats,
  );

  // Raycast hit proxies on Layer 1
  const proxyGeo = track(new THREE.BoxGeometry(1.05, 1.55, 1.05));
  const proxyMat = track(new THREE.MeshBasicMaterial({ visible: false }));

  const seats: SeatEntity[] = [];
  const hitProxies: THREE.Mesh[] = [];
  const occupiedSeats: SeatEntity[] = [];

  let seatIdx = 0;
  for (let r = 0; r < ROW_LABELS.length; r++) {
    const rowLabel = ROW_LABELS[r];
    const rowY = 0.35 + r * ROW_STEP_H;
    const rowZ = ROW_START_Z + r * ROW_DEPTH;
    const isVipRow = r >= L.vipRows[0] && r <= L.vipRows[1];
    const baseHex = isVipRow ? L.seatColorVip : L.seatColorNormal;

    for (let c = 0; c < SEAT_X_COORDS.length; c++) {
      const seatId = `${rowLabel}${c + 1}`;
      const seatX = SEAT_X_COORDS[c];
      const occupied = OCCUPIED_SEAT_IDS.has(seatId);
      const yaw = Math.atan2(-seatX, rowZ - SCREEN_Z) * 0.35;
      const baseColor = new THREE.Color(baseHex);

      // Helper to compose seat-local offset into world matrix
      const placePart = (
        inst: THREE.InstancedMesh,
        idx: number,
        lx: number,
        ly: number,
        lz: number,
        rx = 0,
      ) => {
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);
        const wx = seatX + lx * cos + lz * sin;
        const wz = rowZ - lx * sin + lz * cos;
        _dummy.position.set(wx, rowY + ly, wz);
        _dummy.rotation.set(rx, yaw, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        inst.setMatrixAt(idx, _dummy.matrix);
      };

      placePart(baseInstanced, seatIdx, 0, 0.11, 0);
      placePart(cushionInstanced, seatIdx, 0, 0.28, -0.04);
      placePart(backrestInstanced, seatIdx, 0, 0.72, 0.28, 0.16);
      placePart(headrestInstanced, seatIdx, 0, 1.15, 0.31, 0.12);
      placePart(armsInstanced, seatIdx * 2, -0.44, 0.43, -0.02);
      placePart(armsInstanced, seatIdx * 2 + 1, 0.44, 0.43, -0.02);
      placePart(cupholdersInstanced, seatIdx, 0.44, 0.56, -0.24);

      cushionInstanced.setColorAt(seatIdx, baseColor);
      backrestInstanced.setColorAt(seatIdx, baseColor);
      headrestInstanced.setColorAt(seatIdx, baseColor);

      const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
      hitProxy.position.set(seatX, rowY + 0.8, rowZ);
      hitProxy.rotation.y = yaw;
      hitProxy.layers.set(1);
      hitProxy.userData.seatId = seatId;
      scene.add(hitProxy);
      hitProxies.push(hitProxy);

      const entity: SeatEntity = {
        id: seatId,
        rowLabel,
        rowIndex: r,
        colIndex: c,
        instanceIndex: seatIdx,
        spectatorIndex: occupied ? occupiedSeats.length : -1,
        seatPosition: new THREE.Vector3(seatX, rowY, rowZ),
        povPosition: new THREE.Vector3(seatX, rowY + 1.18, rowZ - 0.05),
        occupied,
        baseColor,
        yaw,
      };
      seats.push(entity);
      if (occupied) occupiedSeats.push(entity);
      seatIdx++;
    }
  }

  for (const inst of [
    baseInstanced,
    cushionInstanced,
    backrestInstanced,
    headrestInstanced,
    armsInstanced,
    cupholdersInstanced,
  ]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  }

  // 7. INSTANCED SPECTATORS (all 22 guests in 5 draw calls!)
  const specCount = occupiedSeats.length;
  const whiteLambert = track(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const bucketMat = track(new THREE.MeshLambertMaterial({ color: 0xf5b700 }));

  const specTorsoInst = new THREE.InstancedMesh(
    track(new THREE.CylinderGeometry(0.2, 0.24, 0.56, 10)),
    whiteLambert,
    specCount,
  );
  const specHeadInst = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(0.17, 10, 8)),
    whiteLambert,
    specCount,
  );
  const specHairInst = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    whiteLambert,
    specCount,
  );
  const specArmInst = new THREE.InstancedMesh(
    track(new THREE.CapsuleGeometry(0.065, 0.3, 4, 6)),
    whiteLambert,
    specCount * 2,
  );
  const specBucketInst = new THREE.InstancedMesh(
    track(new THREE.CylinderGeometry(0.11, 0.08, 0.22, 10)),
    bucketMat,
    specCount,
  );

  for (let i = 0; i < specCount; i++) {
    const s = occupiedSeats[i];
    const cos = Math.cos(s.yaw);
    const sin = Math.sin(s.yaw);
    const placeSpec = (
      inst: THREE.InstancedMesh,
      idx: number,
      lx: number,
      ly: number,
      lz: number,
      rx = 0,
    ) => {
      const wx = s.seatPosition.x + lx * cos + lz * sin;
      const wz = s.seatPosition.z - lx * sin + lz * cos;
      _dummy.position.set(wx, s.seatPosition.y + 0.36 + ly, wz);
      _dummy.rotation.set(rx, s.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      inst.setMatrixAt(idx, _dummy.matrix);
    };

    placeSpec(specTorsoInst, i, 0, 0.28, 0.1, 0.08);
    placeSpec(specHeadInst, i, 0, 0.68, 0.08);
    placeSpec(specHairInst, i, 0, 0.7, 0.08, -0.15);
    placeSpec(specArmInst, i * 2, -0.26, 0.24, -0.01, Math.PI / 2.6);
    placeSpec(specArmInst, i * 2 + 1, 0.26, 0.24, -0.01, Math.PI / 2.6);
    placeSpec(specBucketInst, i, 0.06, 0.16, -0.14);

    const shirtColor = new THREE.Color(
      SPECTATOR_SHIRT_COLORS[i % SPECTATOR_SHIRT_COLORS.length],
    );
    const skinColor = new THREE.Color(SKIN_TONES[i % SKIN_TONES.length]);
    const hairColor = new THREE.Color(HAIR_COLORS[i % HAIR_COLORS.length]);

    specTorsoInst.setColorAt(i, shirtColor);
    specArmInst.setColorAt(i * 2, shirtColor);
    specArmInst.setColorAt(i * 2 + 1, shirtColor);
    specHeadInst.setColorAt(i, skinColor);
    specHairInst.setColorAt(i, hairColor);
  }

  for (const inst of [
    specTorsoInst,
    specHeadInst,
    specHairInst,
    specArmInst,
    specBucketInst,
  ]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  }

  // 8. Single Reusable Phone Mesh + Single Phone PointLight + 3 Pooled Order Sprites
  const activePhoneMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.1, 0.16, 0.016)),
    track(new THREE.MeshBasicMaterial({ color: 0xe0f2fe })),
  );
  activePhoneMesh.visible = false;
  scene.add(activePhoneMesh);

  const activePhoneLight = new THREE.PointLight(0x7dd3fc, 0, 3.2, 2);
  scene.add(activePhoneLight);

  const orderSprites: THREE.Sprite[] = [];
  for (let i = 0; i < 4; i++) {
    const spriteMat = track(
      new THREE.SpriteMaterial({
        map: textures.snackBadges.popcorn,
        transparent: true,
        depthTest: false,
      }),
    );
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(0.85, 0.85, 0.85);
    sprite.visible = false;
    sprite.renderOrder = 20;
    scene.add(sprite);
    orderSprites.push(sprite);
  }

  const particleGroup = new THREE.Group();
  scene.add(particleGroup);

  let lastHovered = '';
  let lastSelected = '';

  const updateSeatOverlays = (
    orders: GuestOrder[],
    activePhoneSeatId: string | null,
    selectedSeatId: string,
    hoveredSeatId: string | null,
    isFreeWalk: boolean,
    isPlayMode: boolean,
    elapsed: number,
    texSet: CinemaTextureSet,
  ) => {
    // Only update seat instanceColor buffer when hover/selection changes
    const hoverKey = hoveredSeatId ?? '';
    const selKey = isFreeWalk ? '' : selectedSeatId;
    if (hoverKey !== lastHovered || selKey !== lastSelected) {
      lastHovered = hoverKey;
      lastSelected = selKey;
      for (let i = 0; i < seats.length; i++) {
        const s = seats[i];
        if (s.id === hoverKey && !s.occupied) {
          _tmpColor.copy(_hoverColor);
        } else if (s.id === selKey) {
          _tmpColor.copy(_selectedColor);
        } else {
          _tmpColor.copy(s.baseColor);
        }
        cushionInstanced.setColorAt(s.instanceIndex, _tmpColor);
        backrestInstanced.setColorAt(s.instanceIndex, _tmpColor);
        headrestInstanced.setColorAt(s.instanceIndex, _tmpColor);
      }
      if (cushionInstanced.instanceColor) cushionInstanced.instanceColor.needsUpdate = true;
      if (backrestInstanced.instanceColor) backrestInstanced.instanceColor.needsUpdate = true;
      if (headrestInstanced.instanceColor) headrestInstanced.instanceColor.needsUpdate = true;
    }

    // Position single phone glare prop + light
    const phoneSeat =
      isPlayMode && activePhoneSeatId
        ? seats.find((s) => s.id === activePhoneSeatId)
        : undefined;

    if (phoneSeat) {
      activePhoneMesh.visible = true;
      activePhoneMesh.position.set(
        phoneSeat.seatPosition.x - 0.08,
        phoneSeat.seatPosition.y + 0.82,
        phoneSeat.seatPosition.z - 0.22,
      );
      activePhoneMesh.rotation.set(-0.3, phoneSeat.yaw, 0);
      activePhoneLight.position.set(
        phoneSeat.seatPosition.x,
        phoneSeat.seatPosition.y + 0.95,
        phoneSeat.seatPosition.z - 0.35,
      );
      activePhoneLight.intensity = 2.2 + Math.sin(elapsed * 8) * 0.4;
    } else {
      activePhoneMesh.visible = false;
      activePhoneLight.intensity = 0;
    }

    // Position pooled order / phone alert sprites
    let spriteCursor = 0;
    if (phoneSeat && spriteCursor < orderSprites.length) {
      const sp = orderSprites[spriteCursor++];
      sp.visible = true;
      if (sp.material.map !== texSet.phoneBadge) {
        sp.material.map = texSet.phoneBadge;
        sp.material.needsUpdate = true;
      }
      sp.position.set(
        phoneSeat.seatPosition.x,
        phoneSeat.seatPosition.y + 1.72 + Math.sin(elapsed * 5.2) * 0.07,
        phoneSeat.seatPosition.z,
      );
    }

    if (isPlayMode) {
      for (let i = 0; i < orders.length && spriteCursor < orderSprites.length; i++) {
        const order = orders[i];
        const seat = seats.find((s) => s.id === order.seatId);
        if (!seat) continue;
        const sp = orderSprites[spriteCursor++];
        sp.visible = true;
        const badgeTex = texSet.snackBadges[order.snack];
        if (sp.material.map !== badgeTex) {
          sp.material.map = badgeTex;
          sp.material.needsUpdate = true;
        }
        sp.position.set(
          seat.seatPosition.x,
          seat.seatPosition.y + 1.7 + Math.sin(elapsed * 3.8 + i) * 0.06,
          seat.seatPosition.z,
        );
      }
    }

    for (let i = spriteCursor; i < orderSprites.length; i++) {
      orderSprites[i].visible = false;
    }
  };

  return {
    screenMesh,
    screenMaterial,
    screenBounceLight,
    projectorBeam,
    projectorBeamMat,
    houseDirLight,
    hemiLight,
    sconceEmissiveMat,
    aisleLedMat,
    seats,
    hitProxies,
    cushionInstanced,
    backrestInstanced,
    headrestInstanced,
    activePhoneMesh,
    activePhoneLight,
    orderSprites,
    particleGroup,
    disposables,
    updateSeatOverlays,
  };
}

export function buildPlayerSnackProp(snack: SnackType): THREE.Group {
  const group = new THREE.Group();

  if (snack === 'popcorn') {
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.22, 10),
      new THREE.MeshLambertMaterial({ color: 0xb91c1c }),
    );
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.088, 0.08, 10),
      new THREE.MeshLambertMaterial({ color: 0xf5b700 }),
    );
    stripe.position.y = 0.01;
    const puffMat = new THREE.MeshLambertMaterial({ color: 0xfef08a });
    group.add(bucket, stripe);
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), puffMat);
      const ang = (i / 5) * Math.PI * 2;
      puff.position.set(Math.cos(ang) * 0.045, 0.12, Math.sin(ang) * 0.045);
      group.add(puff);
    }
  } else if (snack === 'soda') {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.055, 0.24, 12),
      new THREE.MeshLambertMaterial({ color: 0x1d4ed8 }),
    );
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc }),
    );
    lid.position.y = 0.125;
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6),
      new THREE.MeshLambertMaterial({ color: 0xef4444 }),
    );
    straw.position.set(0.02, 0.18, 0);
    straw.rotation.z = -0.2;
    group.add(cup, lid, straw);
  } else if (snack === 'nachos') {
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.05, 0.16),
      new THREE.MeshLambertMaterial({ color: 0x1e293b }),
    );
    const cheese = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 6),
      new THREE.MeshLambertMaterial({ color: 0xf59e0b }),
    );
    cheese.scale.set(1.3, 0.5, 1.1);
    cheese.position.set(0, 0.03, 0);
    const chipMat = new THREE.MeshLambertMaterial({ color: 0xfbbf24 });
    group.add(tray, cheese);
    for (let i = 0; i < 4; i++) {
      const chip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.06, 3), chipMat);
      chip.position.set(-0.06 + i * 0.04, 0.04, (i % 2 === 0 ? 1 : -1) * 0.03);
      chip.rotation.z = (i - 1.5) * 0.35;
      group.add(chip);
    }
  } else {
    const bun = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.045, 0.18, 4, 8),
      new THREE.MeshLambertMaterial({ color: 0xd97706 }),
    );
    bun.rotation.z = Math.PI / 2;
    const sausage = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.026, 0.21, 4, 8),
      new THREE.MeshLambertMaterial({ color: 0x991b1b }),
    );
    sausage.rotation.z = Math.PI / 2;
    sausage.position.y = 0.025;
    const mustard = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.012, 0.014),
      new THREE.MeshLambertMaterial({ color: 0xfacc15 }),
    );
    mustard.position.y = 0.052;
    group.add(bun, sausage, mustard);
  }

  return group;
}
