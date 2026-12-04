import * as THREE from 'three';

export type EyeMode = 'normal' | 'shock' | 'smug' | 'squint';
export type MouthMode = 'smile' | 'open' | 'grit' | 'smirk';
export type StickmanPose = 'idle' | 'dig' | 'walk' | 'panic' | 'point' | 'float' | 'sit';
export type HairStyle = 'tuft' | 'cap' | 'helmet' | 'pilot' | 'none';
export type StickmanProp = 'spoon' | 'flashlight' | 'cash' | 'wrench' | 'passport' | 'suitcase' | 'none';

export interface StickmanDrawOptions {
  torsoColor: string;
  hairStyle?: HairStyle;
  badge?: string;
  eyeMode: EyeMode;
  mouthMode: MouthMode;
  pose: StickmanPose;
  phase: number;
  prop?: StickmanProp;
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

function drawEyes(ctx: CanvasRenderingContext2D, cx: number, cy: number, mode: EyeMode, phase: number) {
  const leftX = cx - 27;
  const rightX = cx + 27;
  const isBlinking = mode === 'normal' && phase > 0.92;

  if (mode === 'squint' || isBlinking) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const ex of [leftX, rightX]) {
      ctx.beginPath();
      ctx.moveTo(ex - 13, cy);
      ctx.lineTo(ex + 13, cy);
      ctx.stroke();
    }
    if (mode === 'squint') {
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(leftX - 16, cy - 18);
      ctx.lineTo(leftX + 12, cy - 8);
      ctx.moveTo(rightX - 12, cy - 8);
      ctx.lineTo(rightX + 16, cy - 18);
      ctx.stroke();
    }
    return;
  }

  if (mode === 'shock') {
    for (const ex of [leftX, rightX]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(ex, cy, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(ex, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Specular catchlight
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2, cy - 3, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Raised shock brows
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(leftX, cy - 22, 16, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightX, cy - 22, 16, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    return;
  }

  // normal or smug
  ctx.fillStyle = INK;
  for (const ex of [leftX, rightX]) {
    ctx.beginPath();
    ctx.ellipse(ex, cy, 7.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 2, cy - 4, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
  }

  if (mode === 'smug') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(leftX - 15, cy - 17);
    ctx.lineTo(leftX + 12, cy - 11);
    ctx.moveTo(rightX - 12, cy - 11);
    ctx.lineTo(rightX + 15, cy - 19);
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
    ctx.ellipse(cx, cy + 4, 21, 25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tongue accent
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, 12, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (mode === 'grit') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(cx - 24, cy - 9, 48, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy + 1);
    ctx.lineTo(cx + 22, cy + 1);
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

  ctx.beginPath();
  ctx.arc(cx, cy - 4, 18, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
}

/**
 * Renders a 512x1024 transparent 2D cel-shaded ink-outlined stickman onto an offscreen canvas.
 */
export function drawStickmanToCanvas(canvas: HTMLCanvasElement, opts: StickmanDrawOptions): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const swing = Math.sin(opts.phase * Math.PI * 2);
  const bob =
    opts.pose === 'float'
      ? Math.sin(opts.phase * Math.PI * 2) * 18
      : opts.pose === 'sit'
      ? 24
      : Math.abs(swing) * 8;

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
    leftFootX = cx - 74;
    rightFootX = cx + 64;
  } else if (opts.pose === 'sit') {
    leftFootX = cx - 44;
    rightFootX = cx + 44;
    leftFootY = 760;
    rightFootY = 760;
  }

  drawLimb(ctx, cx - 22, hipY, leftFootX, leftFootY, 18);
  drawLimb(ctx, cx + 22, hipY, rightFootX, rightFootY, 18);

  // Shoes
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(leftFootX + 10, leftFootY, 28, 13, 0, 0, Math.PI * 2);
  ctx.ellipse(rightFootX + 10, rightFootY, 28, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Torso (rounded cel-shaded pill)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - 58, neckY, 116, hipY - neckY + 14, 36);
  ctx.fillStyle = opts.torsoColor;
  ctx.fill();
  ctx.clip();

  // Cel-shaded shadow band on right/bottom edge
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fillRect(cx + 12, neckY, 60, hipY - neckY + 20);
  // Subtle highlight on top-left
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx - 26, neckY + 48, 14, 40, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(cx - 58, neckY, 116, hipY - neckY + 14, 36);
  ctx.stroke();

  // Collar + Badge
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(cx, neckY + 8, 30, 12, 0, 0, Math.PI);
  ctx.fill();
  ctx.stroke();

  if (opts.badge) {
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(cx + 10, neckY + 38, 34, 24, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Arms
  const shoulderY = neckY + 42;
  let lHandX = cx - 102;
  let lHandY = shoulderY + 130;
  let rHandX = cx + 102;
  let rHandY = shoulderY + 130;

  if (opts.pose === 'panic') {
    lHandX = cx - 112;
    lHandY = headY - 38 + swing * 25;
    rHandX = cx + 112;
    rHandY = headY - 38 - swing * 25;
  } else if (opts.pose === 'point') {
    lHandX = cx - 88;
    lHandY = shoulderY + 135;
    rHandX = cx + 168;
    rHandY = shoulderY - 14 + swing * 10;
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
  } else if (opts.pose === 'sit') {
    lHandX = cx - 78;
    lHandY = shoulderY + 105;
    rHandX = cx + 78;
    rHandY = shoulderY + 105;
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

  // Hand Props
  if (opts.prop === 'spoon') {
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(rHandX, rHandY);
    ctx.lineTo(rHandX + 54, rHandY + 42);
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(rHandX + 62, rHandY + 48, 17, 11, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (opts.prop === 'cash') {
    ctx.fillStyle = '#22C55E';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(rHandX - 10, rHandY - 36, 68, 38, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(rHandX + 18, rHandY - 36, 12, 38);
  } else if (opts.prop === 'passport') {
    ctx.fillStyle = '#1D4ED8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(rHandX - 8, rHandY - 40, 46, 56, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(rHandX + 15, rHandY - 12, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (opts.prop === 'flashlight') {
    ctx.fillStyle = 'rgba(254, 240, 138, 0.42)';
    ctx.beginPath();
    ctx.moveTo(rHandX + 24, rHandY - 8);
    ctx.lineTo(rHandX + 165, rHandY - 58);
    ctx.lineTo(rHandX + 165, rHandY + 48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(rHandX - 12, rHandY - 14, 44, 20, 5);
    ctx.fill();
    ctx.stroke();
  }

  // Head (crisp white sphere with cel-shaded crescent + thick ink outline)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, headY, 85, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.arc(cx + 22, headY + 18, 82, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx - 10, headY - 10, 80, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(cx, headY, 85, 0, Math.PI * 2);
  ctx.stroke();

  // Sweat drop when panicking or digging hard
  if (opts.pose === 'panic' || opts.pose === 'dig') {
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 76, headY - 48);
    ctx.quadraticCurveTo(cx + 96, headY - 22, cx + 76, headY - 10);
    ctx.quadraticCurveTo(cx + 56, headY - 22, cx + 76, headY - 48);
    ctx.fill();
    ctx.stroke();
  }

  // Hair / Headgear
  if (opts.hairStyle === 'tuft') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx - 18, headY - 82);
    ctx.quadraticCurveTo(cx - 2, headY - 125, cx + 24, headY - 84);
    ctx.stroke();
  } else if (opts.hairStyle === 'cap') {
    ctx.fillStyle = '#1E3A8A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, headY - 12, 85, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 20, headY - 18);
    ctx.lineTo(cx + 116, headY - 14);
    ctx.stroke();
  } else if (opts.hairStyle === 'helmet') {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, headY, 106, 0, Math.PI * 2);
    ctx.stroke();
  } else if (opts.hairStyle === 'pilot') {
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, headY - 14, 86, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  }

  drawEyes(ctx, cx, headY - 8, opts.eyeMode, opts.phase);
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
