import * as THREE from 'three';

export type EyeMode = 'normal' | 'shock' | 'smug' | 'squint';
export type MouthMode = 'smile' | 'open' | 'grit' | 'smirk';
export type StickmanPose = 'idle' | 'dig' | 'walk' | 'panic' | 'point' | 'float' | 'sit';
export type HairStyle = 'tuft' | 'cap' | 'helmet' | 'pilot' | 'none';
export type StickmanProp = 'spoon' | 'flashlight' | 'cash' | 'wrench' | 'passport' | 'suitcase' | 'none';
export type OutfitType = 'prisoner' | 'astronaut' | 'guard' | 'pilot' | 'traveler' | 'dress';

export interface StickmanDrawOptions {
  torsoColor: string;
  outfit?: OutfitType;
  hairStyle?: HairStyle;
  badge?: string;
  eyeMode: EyeMode;
  mouthMode: MouthMode;
  pose: StickmanPose;
  phase: number;
  prop?: StickmanProp;
}

const INK = '#0F172A';

function drawJointedLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  mx: number,
  my: number,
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
  ctx.lineTo(mx, my);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawCartoonHand(ctx: CanvasRenderingContext2D, hx: number, hy: number, isRight: boolean) {
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(hx, hy, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Thumb + finger crease for expressive cartoon hands
  const thumbX = isRight ? hx - 14 : hx + 14;
  ctx.beginPath();
  ctx.ellipse(thumbX, hy - 12, 8, 11, isRight ? -0.4 : 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx - 6, hy + 4);
  ctx.lineTo(hx - 4, hy + 14);
  ctx.moveTo(hx + 5, hy + 4);
  ctx.lineTo(hx + 7, hy + 14);
  ctx.stroke();
}

function drawEyes(ctx: CanvasRenderingContext2D, cx: number, cy: number, mode: EyeMode, phase: number) {
  const leftX = cx - 27;
  const rightX = cx + 27;
  const isBlinking = mode === 'normal' && phase > 0.92;
  const lookShift = Math.sin(phase * Math.PI * 2) * 2.5;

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
      ctx.arc(ex + lookShift * 0.5, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2, cy - 3, 2, 0, Math.PI * 2);
      ctx.fill();
    }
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

  ctx.fillStyle = INK;
  for (const ex of [leftX, rightX]) {
    ctx.beginPath();
    ctx.ellipse(ex + lookShift, cy, 7.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex + lookShift - 2, cy - 4, 2.5, 0, Math.PI * 2);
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

function drawMouth(ctx: CanvasRenderingContext2D, cx: number, cy: number, mode: MouthMode, phase: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  const talkPulse = Math.abs(Math.sin(phase * Math.PI * 6));

  if (mode === 'open') {
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 20, 18 + talkPulse * 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Upper teeth + tongue
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - 12, cy - 11, 24, 7);
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 15, 11, 7, 0, 0, Math.PI * 2);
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
    ctx.moveTo(cx - 8, cy - 9);
    ctx.lineTo(cx - 8, cy + 11);
    ctx.moveTo(cx + 8, cy - 9);
    ctx.lineTo(cx + 8, cy + 11);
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

function drawOutfitDetails(
  ctx: CanvasRenderingContext2D,
  cx: number,
  neckY: number,
  hipY: number,
  outfit: OutfitType
) {
  if (outfit === 'prisoner') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, neckY + 18);
    ctx.lineTo(cx, hipY - 12);
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.fillRect(cx - 54, hipY - 26, 108, 16);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(cx - 12, hipY - 28, 24, 20);

    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.fillRect(cx + 12, neckY + 46, 36, 20);
    ctx.strokeRect(cx + 12, neckY + 46, 36, 20);
    ctx.fillStyle = INK;
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('4072', cx + 30, neckY + 60);
  } else if (outfit === 'astronaut') {
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(cx - 56, neckY + 95, 112, 12);
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(cx - 32, neckY + 34, 64, 48, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(cx - 14, neckY + 58, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.arc(cx + 14, neckY + 58, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (outfit === 'guard' || outfit === 'pilot') {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(cx - 8, neckY + 14);
    ctx.lineTo(cx + 8, neckY + 14);
    ctx.lineTo(cx + 5, neckY + 110);
    ctx.lineTo(cx, neckY + 125);
    ctx.lineTo(cx - 5, neckY + 110);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(cx - 54, hipY - 26, 108, 16);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx - 10, hipY - 28, 20, 20);
  } else if (outfit === 'dress') {
    // Red A-line dress hem flare
    ctx.fillStyle = '#DC2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx - 48, hipY - 30);
    ctx.lineTo(cx + 48, hipY - 30);
    ctx.lineTo(cx + 76, hipY + 95);
    ctx.lineTo(cx - 76, hipY + 95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 28, neckY + 12);
    ctx.lineTo(cx - 28, hipY - 8);
    ctx.moveTo(cx + 28, neckY + 12);
    ctx.lineTo(cx + 28, hipY - 8);
    ctx.stroke();
  }
}

export function drawStickmanToCanvas(canvas: HTMLCanvasElement, opts: StickmanDrawOptions): void {
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scaleFactor = canvas.width / 512;
  ctx.scale(scaleFactor, scaleFactor);

  const swing = Math.sin(opts.phase * Math.PI * 2);
  const breath = Math.sin(opts.phase * Math.PI * 4) * 2.5;
  const bob =
    opts.pose === 'float'
      ? Math.sin(opts.phase * Math.PI * 2) * 18
      : opts.pose === 'sit'
      ? 24
      : Math.abs(swing) * 8;

  const cx = 256;
  const headY = 210 + bob + breath * 0.4;
  const neckY = 302 + bob;
  const hipY = 560 + bob;

  let lKneeX = cx - 44;
  let lKneeY = 735;
  let rKneeX = cx + 44;
  let rKneeY = 735;
  let leftFootX = cx - 55;
  let rightFootX = cx + 55;
  let leftFootY = 890;
  let rightFootY = 890;

  if (opts.pose === 'walk') {
    lKneeX = cx - 35 + swing * 48;
    rKneeX = cx + 35 - swing * 48;
    leftFootX = cx - 42 + swing * 62;
    rightFootX = cx + 42 - swing * 62;
    leftFootY = 890 - Math.max(0, swing) * 32;
    rightFootY = 890 - Math.max(0, -swing) * 32;
  } else if (opts.pose === 'float') {
    lKneeX = cx - 58 + swing * 18;
    rKneeX = cx + 58 - swing * 18;
    leftFootX = cx - 64 + swing * 24;
    rightFootX = cx + 68 - swing * 24;
    leftFootY = 840 + swing * 32;
    rightFootY = 820 - swing * 32;
  } else if (opts.pose === 'dig') {
    lKneeX = cx - 68;
    lKneeY = 720;
    rKneeX = cx + 58;
    rKneeY = 720;
    leftFootX = cx - 74;
    rightFootX = cx + 64;
  } else if (opts.pose === 'sit') {
    lKneeX = cx - 60;
    lKneeY = 635;
    rKneeX = cx + 60;
    rKneeY = 635;
    leftFootX = cx - 48;
    rightFootX = cx + 48;
    leftFootY = 760;
    rightFootY = 760;
  }

  drawJointedLimb(ctx, cx - 24, hipY, lKneeX, lKneeY, leftFootX, leftFootY, 18);
  drawJointedLimb(ctx, cx + 24, hipY, rKneeX, rKneeY, rightFootX, rightFootY, 18);

  // Detailed Shoes with sole highlight
  for (const fx of [leftFootX, rightFootX]) {
    const fy = fx === leftFootX ? leftFootY : rightFootY;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(fx + 10, fy, 30, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(fx - 14, fy + 6, 48, 5);
  }

  // Cel-shaded Torso
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - 58 - breath * 0.5, neckY, 116 + breath, hipY - neckY + 14, 36);
  ctx.fillStyle = opts.torsoColor;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fillRect(cx + 12, neckY, 60, hipY - neckY + 20);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx - 26, neckY + 48, 14, 40, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(cx - 58 - breath * 0.5, neckY, 116 + breath, hipY - neckY + 14, 36);
  ctx.stroke();

  const inferredOutfit: OutfitType =
    opts.outfit ||
    (opts.hairStyle === 'helmet'
      ? 'astronaut'
      : opts.hairStyle === 'cap'
      ? 'guard'
      : opts.hairStyle === 'pilot'
      ? 'pilot'
      : opts.torsoColor === '#F97316'
      ? 'prisoner'
      : 'traveler');
  drawOutfitDetails(ctx, cx, neckY, hipY, inferredOutfit);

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

  const shoulderY = neckY + 42;
  let lElbowX = cx - 88;
  let lElbowY = shoulderY + 68;
  let rElbowX = cx + 88;
  let rElbowY = shoulderY + 68;
  let lHandX = cx - 102;
  let lHandY = shoulderY + 130;
  let rHandX = cx + 102;
  let rHandY = shoulderY + 130;

  if (opts.pose === 'panic') {
    lElbowX = cx - 108;
    lElbowY = shoulderY - 25;
    rElbowX = cx + 108;
    rElbowY = shoulderY - 25;
    lHandX = cx - 112;
    lHandY = headY - 38 + swing * 25;
    rHandX = cx + 112;
    rHandY = headY - 38 - swing * 25;
  } else if (opts.pose === 'point') {
    rElbowX = cx + 108;
    rElbowY = shoulderY + 2;
    rHandX = cx + 168;
    rHandY = shoulderY - 14 + swing * 10;
  } else if (opts.pose === 'dig') {
    const thrust = swing * 48;
    lElbowX = cx + 32;
    lElbowY = shoulderY + 84;
    rElbowX = cx + 62;
    rElbowY = shoulderY + 100;
    lHandX = cx + 90 + thrust;
    lHandY = shoulderY + 75 + thrust * 0.4;
    rHandX = cx + 130 + thrust;
    rHandY = shoulderY + 110 + thrust * 0.4;
  } else if (opts.pose === 'walk') {
    lElbowX = cx - 72 - swing * 22;
    rElbowX = cx + 72 + swing * 22;
    lHandX = cx - 85 - swing * 42;
    rHandX = cx + 85 + swing * 42;
  } else if (opts.pose === 'float') {
    lElbowX = cx - 95;
    lElbowY = shoulderY - 10;
    rElbowX = cx + 95;
    rElbowY = shoulderY - 10;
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

  drawJointedLimb(ctx, cx - 50, shoulderY, lElbowX, lElbowY, lHandX, lHandY, 16);
  drawJointedLimb(ctx, cx + 50, shoulderY, rElbowX, rElbowY, rHandX, rHandY, 16);

  drawCartoonHand(ctx, lHandX, lHandY, false);
  drawCartoonHand(ctx, rHandX, rHandY, true);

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

  // Head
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

  // Comic exclamation mark + sweat drop on panic/dig
  if (opts.pose === 'panic') {
    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.font = '900 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeText('!', cx + 102, headY - 68);
    ctx.fillText('!', cx + 102, headY - 68);
  }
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

  if (opts.hairStyle === 'tuft') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx - 18, headY - 82);
    ctx.quadraticCurveTo(cx - 2, headY - 125 + swing * 4, cx + 24, headY - 84);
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
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, headY, 92, Math.PI * 1.15, Math.PI * 1.55);
    ctx.stroke();
  } else if (opts.hairStyle === 'pilot') {
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, headY - 14, 86, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(cx, headY - 56, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  drawEyes(ctx, cx, headY - 8, opts.eyeMode, opts.phase);
  drawMouth(ctx, cx, headY + 34, opts.mouthMode, opts.phase);
  ctx.restore();
}

export function createStickmanTexture(opts: StickmanDrawOptions): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 2048;
  drawStickmanToCanvas(canvas, opts);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { canvas, texture };
}
