import * as THREE from 'three';
import { SnackType } from '../types/cinema';

export interface CinemaTextureSet {
  carpet: THREE.CanvasTexture;
  acousticWall: THREE.CanvasTexture;
  curtain: THREE.CanvasTexture;
  standbyScreen: THREE.CanvasTexture;
  exitSign: THREE.CanvasTexture;
  projectorWindow: THREE.CanvasTexture;
  snackBadges: Record<SnackType, THREE.CanvasTexture>;
  phoneBadge: THREE.CanvasTexture;
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(anisotropy, 4);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function createCarpetCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#09142B';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(22, 48, 96, 0.35)' : 'rgba(4, 8, 20, 0.45)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(245, 183, 0, 0.18)';
  ctx.lineWidth = 1.5;
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y + 6);
      ctx.lineTo(x + step - 6, y + step / 2);
      ctx.lineTo(x + step / 2, y + step - 6);
      ctx.lineTo(x + 6, y + step / 2);
      ctx.closePath();
      ctx.stroke();
    }
  }
  return canvas;
}

function createAcousticWallCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0D1324';
  ctx.fillRect(0, 0, 256, 256);

  const slatWidth = 16;
  for (let x = 0; x < 256; x += slatWidth) {
    const grad = ctx.createLinearGradient(x, 0, x + slatWidth, 0);
    grad.addColorStop(0, '#070B16');
    grad.addColorStop(0.25, '#151E36');
    grad.addColorStop(0.75, '#12192E');
    grad.addColorStop(1, '#070B16');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, slatWidth, 256);
  }
  return canvas;
}

function createCurtainCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5B0B1B';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 32) {
    const grad = ctx.createLinearGradient(x, 0, x + 32, 0);
    grad.addColorStop(0, '#2B040C');
    grad.addColorStop(0.35, '#8A1228');
    grad.addColorStop(0.5, '#A11832');
    grad.addColorStop(0.75, '#660B1D');
    grad.addColorStop(1, '#2B040C');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 32, 256);
  }
  return canvas;
}

export function drawStandbyCanvas(
  canvas: HTMLCanvasElement,
  title: string,
  subtitle: string,
  header = 'CINÉMAX VIP · SALA 1 IMAX',
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  const bg = ctx.createRadialGradient(
    w * 0.5,
    h * 0.45,
    30,
    w * 0.5,
    h * 0.5,
    w * 0.7,
  );
  bg.addColorStop(0, '#102A63');
  bg.addColorStop(0.55, '#07122D');
  bg.addColorStop(1, '#030611');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(245, 183, 0, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  ctx.fillStyle = '#F5B700';
  ctx.font = '700 32px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(header, w / 2, h * 0.38);

  ctx.fillStyle = '#F8F7F4';
  ctx.font = '600 40px Outfit, sans-serif';
  ctx.fillText(title, w / 2, h * 0.52);

  ctx.fillStyle = '#9FB3D9';
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, w / 2, h * 0.62);
}

function createExitSignCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#062614';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 56);

  ctx.fillStyle = '#34D399';
  ctx.font = '700 24px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SALIDA', 64, 34);
  return canvas;
}

function createProjectorWindowCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#050A14';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0D1E42';
  ctx.fillRect(12, 12, 232, 104);

  const lens = ctx.createRadialGradient(128, 64, 4, 128, 64, 38);
  lens.addColorStop(0, 'rgba(255, 248, 225, 0.95)');
  lens.addColorStop(0.25, 'rgba(130, 190, 255, 0.55)');
  lens.addColorStop(1, 'rgba(13, 30, 66, 0)');
  ctx.fillStyle = lens;
  ctx.beginPath();
  ctx.arc(128, 64, 38, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

function createBadgeCanvas(
  bgColor: string,
  borderColor: string,
  symbol: string,
  subText: string,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 128);

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(10, 10, 108, 108, 22);
  ctx.fill();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(10, 10, 108, 108, 22);
  ctx.stroke();

  ctx.font = '48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 64, 54);

  ctx.fillStyle = '#F8F7F4';
  ctx.font = '700 14px Outfit, sans-serif';
  ctx.fillText(subText, 64, 98);

  return canvas;
}

export function createCinemaTextures(
  anisotropy: number,
  standby?: { header: string; title: string; subtitle: string },
): CinemaTextureSet {
  const standbyCanvas = document.createElement('canvas');
  standbyCanvas.width = 960;
  standbyCanvas.height = 540;
  if (standby) {
    drawStandbyCanvas(standbyCanvas, standby.title, standby.subtitle, standby.header);
  } else {
    drawStandbyCanvas(
      standbyCanvas,
      'SINTONIZANDO TELEMUNDO EN VIVO',
      'Presiona "Entrar a la Sala" para iniciar la función',
    );
  }

  return {
    carpet: configureColorTexture(createCarpetCanvas(), anisotropy, 6, 8),
    acousticWall: configureColorTexture(
      createAcousticWallCanvas(),
      anisotropy,
      8,
      2,
    ),
    curtain: configureColorTexture(createCurtainCanvas(), anisotropy, 3, 1),
    standbyScreen: configureColorTexture(standbyCanvas, anisotropy),
    exitSign: configureColorTexture(createExitSignCanvas(), anisotropy),
    projectorWindow: configureColorTexture(
      createProjectorWindowCanvas(),
      anisotropy,
    ),
    snackBadges: {
      popcorn: configureColorTexture(
        createBadgeCanvas('rgba(15, 23, 42, 0.94)', '#F5B700', '🍿', 'PALOMITAS'),
        anisotropy,
      ),
      soda: configureColorTexture(
        createBadgeCanvas('rgba(15, 23, 42, 0.94)', '#3B82F6', '🥤', 'REFRESCO'),
        anisotropy,
      ),
      nachos: configureColorTexture(
        createBadgeCanvas('rgba(15, 23, 42, 0.94)', '#F97316', '🧀', 'NACHOS'),
        anisotropy,
      ),
      hotdog: configureColorTexture(
        createBadgeCanvas('rgba(15, 23, 42, 0.94)', '#EF4444', '🌭', 'HOT DOG'),
        anisotropy,
      ),
    },
    phoneBadge: configureColorTexture(
      createBadgeCanvas('rgba(30, 10, 20, 0.96)', '#EF4444', '📱', 'APAGAR CEL'),
      anisotropy,
    ),
  };
}
