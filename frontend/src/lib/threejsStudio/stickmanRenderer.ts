import * as THREE from 'three';

export type EyeMode = 'normal' | 'shock' | 'smug' | 'squint';
export type MouthMode = 'smile' | 'open' | 'grit' | 'smirk';
export type StickmanPose = 'idle' | 'dig' | 'walk' | 'panic' | 'point' | 'float';
export type HairStyle = 'tuft' | 'cap' | 'helmet' | 'none';

export interface StickmanDrawOptions {
  torsoColor: string;
  hairStyle?: HairStyle;
  badge?: string;
  eyeMode: EyeMode;
  mouthMode: MouthMode;
  pose: StickmanPose;
  phase: number;
  prop?: 'spoon' | 'flashlight' | 'cash' | 'wrench' | 'none';
}

const INK = '#0F172A';

function drawLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width = 16
) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawEyes(ctx: CanvasRenderingContext2D, cx: number, cy: number, mode: EyeMode) {
  const leftX = cx - 26;
  const rightX = cx + 26;

  if (mode === 'shock') {
    for (const ex of [leftX, rightX]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(ex, cy, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(ex, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (mode === 'squint') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const ex of [leftX, rightX]) {
      ctx.beginPath();
      ctx.moveTo(ex - 12, cy);
      ctx.lineTo(ex + 12, cy);
      ctx.stroke();
    }
    return;
  }

  // normal or smug
  ctx.fillStyle = INK;
  for (const ex of [leftX, rightX]) {
    ctx.beginPath();
    ctx.ellipse(ex, cy, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (mode === 'smug') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(leftX - 15, cy - 16);
    ctx.lineTo(leftX + 12, cy - 11);
    ctx.moveTo(rightX - 12, cy - 11);
    ctx.lineTo(rightX + 15, cy - 16);
    ctx.stroke();
  }
}

function drawMouth(ctx: CanvasRenderingContext2D, cx: number, cy: number, mode: MouthMode) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';

  if (mode === 'open') {
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 20, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (mode === 'grit') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(cx - 22, cy - 8, 44, 18, 6);
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (mode === 'smirk') {
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy + 4);
    ctx.quadraticCurveTo(cx + 4, cy + 12, cx + 22, cy - 6);
    ctx.stroke();
    return;
  }

  // smile
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 18, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
}

/**
 * Renders a 512x1024 transparent 2D ink-outlined stickman onto an offscreen canvas
 * for display on a 3D PlaneGeometry with alphaTest: 0.5 and castShadow: true.
 */
export function drawStickmanToCanvas(canvas: HTMLCanvasElement, opts: StickmanDrawOptions): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const swing = Math.sin(opts.phase * Math.PI * 2);
  const bob = opts.pose === 'float' ? Math.sin(opts.phase * Math.PI * 2) * 18 : Math.abs(swing) * 8;

  const cx = 256;
  const headY = 210 + bob;
  const neckY = 302 + bob;
  const hipY = 560 + bob;

  // Legs
  let leftFootX = cx - 55;
  let rightFootX = cx + 55;
  let leftFootY = 890;
  let rightFootY = 890;

  if (opts.pose === 'walk') {
    leftFootX = cx - 45 + swing * 58;
    rightFootX = cx + 45 - swing * 58;
    leftFootY = 890 - Math.max(0, swing) * 28;
    rightFootY = 890 - Math.max(0, -swing) * 28;
  } else if (opts.pose === 'float') {
    leftFootX = cx - 64 + swing * 24;
    rightFootX = cx + 68 - swing * 24;
    leftFootY = 840 + swing * 32;
    rightFootY = 820 - swing * 32;
  } else if (opts.pose === 'dig') {
    leftFootX = cx - 72;
    rightFootX = cx + 62;
  }

  drawLimb(ctx, cx - 22, hipY, leftFootX, leftFootY, 18);
  drawLimb(ctx, cx + 22, hipY, rightFootX, rightFootY, 18);

  // Shoes
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(leftFootX + 10, leftFootY, 28, 13, 0, 0, Math.PI * 2);
  ctx.ellipse(rightFootX + 10, rightFootY, 28, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Torso (bold colored shirt/jumpsuit/suit)
  ctx.fillStyle = opts.torsoColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(cx - 56, neckY, 112, hipY - neckY + 14, 34);
  ctx.fill();
  ctx.stroke();

  if (opts.badge) {
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(cx + 10, neckY + 34, 28, 22, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Arms
  const shoulderY = neckY + 40;
  let lHandX = cx - 102;
  let lHandY = shoulderY + 130;
  let rHandX = cx + 102;
  let rHandY = shoulderY + 130;

  if (opts.pose === 'panic') {
    lHandX = cx - 110;
    lHandY = headY - 40 + swing * 25;
    rHandX = cx + 110;
    rHandY = headY - 40 - swing * 25;
  } else if (opts.pose === 'point') {
    lHandX = cx - 88;
    lHandY = shoulderY + 135;
    rHandX = cx + 165;
    rHandY = shoulderY - 12 + swing * 10;
  } else if (opts.pose === 'dig') {
    const thrust = swing * 48;
    lHandX = cx + 90 + thrust;
    lHandY = shoulderY + 75 + thrust * 0.4;
    rHandX = cx + 130 + thrust;
    rHandY = shoulderY + 110 + thrust * 0.4;
  } else if (opts.pose === 'walk') {
    lHandX = cx - 85 - swing * 42;
    lHandY = shoulderY + 125;
    rHandX = cx + 85 + swing * 42;
    rHandY = shoulderY + 125;
  } else if (opts.pose === 'float') {
    lHandX = cx - 125;
    lHandY = shoulderY - 25 + swing * 30;
    rHandX = cx + 125;
    rHandY = shoulderY - 25 - swing * 30;
  }

  drawLimb(ctx, cx - 50, shoulderY, lHandX, lHandY, 16);
  drawLimb(ctx, cx + 50, shoulderY, rHandX, rHandY, 16);

  // Hands
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  for (const [hx, hy] of [
    [lHandX, lHandY],
    [rHandX, rHandY],
  ]) {
    ctx.beginPath();
    ctx.arc(hx, hy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Optional hand prop
  if (opts.prop === 'spoon') {
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(rHandX, rHandY);
    ctx.lineTo(rHandX + 52, rHandY + 42);
    ctx.stroke();
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.ellipse(rHandX + 60, rHandY + 48, 16, 10, 0.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (opts.prop === 'cash') {
    ctx.fillStyle = '#22C55E';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(rHandX - 10, rHandY - 34, 62, 34, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Head (crisp white sphere with thick black ink outline)
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(cx, headY, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair / Headgear
  if (opts.hairStyle === 'tuft') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx - 18, headY - 80);
    ctx.quadraticCurveTo(cx - 2, headY - 122, cx + 22, headY - 82);
    ctx.stroke();
  } else if (opts.hairStyle === 'cap') {
    ctx.fillStyle = '#1E3A8A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, headY - 12, 84, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 20, headY - 18);
    ctx.lineTo(cx + 114, headY - 14);
    ctx.stroke();
  } else if (opts.hairStyle === 'helmet') {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, headY, 104, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawEyes(ctx, cx, headY - 8, opts.eyeMode);
  drawMouth(ctx, cx, headY + 34, opts.mouthMode);
}

export function createStickmanTexture(opts: StickmanDrawOptions): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  drawStickmanToCanvas(canvas, opts);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return { canvas, texture };
}
