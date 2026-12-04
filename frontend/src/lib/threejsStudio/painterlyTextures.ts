import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createCheckerFloorTexture(
  lightHex = '#D6D9DF',
  darkHex = '#9CA3AF',
  repeatX = 4,
  repeatY = 4
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const tile = 128;

  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const isLight = (x + y) % 2 === 0;
      ctx.fillStyle = isLight ? lightHex : darkHex;
      ctx.fillRect(x * tile, y * tile, tile, tile);

      ctx.fillStyle = isLight ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.14)';
      for (let i = 0; i < 6; i++) {
        const bx = x * tile + ((i * 23 + y * 17) % (tile - 28));
        const by = y * tile + ((i * 37 + x * 13) % (tile - 12));
        ctx.fillRect(bx, by, 26, 5);
      }

      ctx.strokeStyle = 'rgba(15,23,42,0.4)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x * tile, y * tile, tile, tile);
    }
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createPaintedWallTexture(
  baseHex: string,
  accentHex = 'rgba(255,255,255,0.08)',
  panelLines = true,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(255,255,255,0.12)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.00)');
  grad.addColorStop(1, 'rgba(15,23,42,0.26)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 80; i++) {
    const x = (i * 73) % 480;
    const y = (i * 41) % 490;
    const w = 36 + (i % 4) * 18;
    const h = 8 + (i % 3) * 4;
    ctx.fillStyle = i % 2 === 0 ? accentHex : 'rgba(15,23,42,0.08)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
  }

  if (panelLines) {
    ctx.strokeStyle = 'rgba(15,23,42,0.3)';
    ctx.lineWidth = 4;
    for (let y = 128; y < 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    for (let x = 128; x < 512; x += 256) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Painterly stone/brick wall with mortar lines, cracks, and subtle moss/grime.
 */
export function createBrickWallTexture(baseHex = '#64748B', repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 4;
  const bh = 512 / rows;
  const bw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + offset;
      const y = r * bh;
      const shade = ((r * 7 + c * 13) % 5) * 6 - 12;
      ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade / 200})` : `rgba(15,23,42,${Math.abs(shade) / 140})`;
      ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y, bw, bh);
    }
  }

  // Subtle cracks
  ctx.strokeStyle = 'rgba(15,23,42,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(140, 80);
  ctx.lineTo(165, 130);
  ctx.lineTo(148, 175);
  ctx.moveTo(390, 290);
  ctx.lineTo(412, 340);
  ctx.stroke();

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Quilted ISS spacecraft wall padding with diamond stitching and yellow/black caution stripe.
 */
export function createQuiltedWallTexture(repeatX = 3, repeatY = 1): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 3;
  for (let i = -512; i < 1024; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 512, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 512);
    ctx.lineTo(i + 512, 0);
    ctx.stroke();
  }

  // Bottom caution stripe
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 448, 512, 64);
  ctx.fillStyle = '#FACC15';
  for (let x = -64; x < 576; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.lineTo(x + 32, 512);
    ctx.lineTo(x + 64, 448);
    ctx.lineTo(x + 32, 448);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Bank vault safe-deposit box grid texture.
 */
export function createSafeDepositTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 16; y < 496; y += 60) {
    for (let x = 16; x < 496; x += 120) {
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(x, y, 108, 48);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y, 108, 48);
      // Brass keyhole
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(x + 88, y + 24, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTexture(canvas, 1, 1);
}

/**
 * Stylized painterly Earth map texture for Geo Globe 3D.
 */
export function createEarthMapTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0369A1');
  grad.addColorStop(0.5, '#0284C7');
  grad.addColorStop(1, '#0369A1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Stylized continents
  ctx.fillStyle = '#22C55E';
  const blobs = [
    [95, 80, 42, 28],
    [130, 145, 24, 42],
    [255, 72, 52, 24],
    [265, 130, 32, 46],
    [355, 85, 65, 34],
    [405, 170, 32, 22],
  ];
  for (const [bx, by, rx, ry] of blobs) {
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Polar ice caps + subtle cloud streaks
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillRect(0, 238, 512, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.roundRect((i * 47) % 450, 30 + ((i * 29) % 180), 48, 8, 4);
    ctx.fill();
  }

  return finalizeTexture(canvas, 1, 1);
}

/**
 * Crinkled gold Kapton foil texture for Primal Space lunar lander.
 */
export function createGoldFoilTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(254,240,138,0.35)' : 'rgba(161,98,7,0.35)';
    ctx.beginPath();
    ctx.moveTo((i * 37) % 256, (i * 53) % 256);
    ctx.lineTo(((i * 37) % 256) + 22, ((i * 53) % 256) + 12);
    ctx.lineTo(((i * 37) % 256) + 8, ((i * 53) % 256) + 26);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(canvas, 2, 2);
}

export function createSoilStrataTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const bands = [
    { y: 0, h: 90, color: '#78350F' },
    { y: 90, h: 130, color: '#5C3A21' },
    { y: 220, h: 140, color: '#475569' },
    { y: 360, h: 152, color: '#334155' },
  ];

  for (const band of bands) {
    ctx.fillStyle = band.color;
    ctx.fillRect(0, band.y, 512, band.h);
  }

  // Tree roots + pebbles
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(120, 0);
  ctx.quadraticCurveTo(150, 55, 195, 82);
  ctx.moveTo(360, 0);
  ctx.quadraticCurveTo(330, 48, 295, 74);
  ctx.stroke();

  for (let i = 0; i < 95; i++) {
    const x = (i * 59) % 496;
    const y = (i * 31) % 496;
    const r = 4 + (i % 5) * 3;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.24)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.6, r, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, 2, 1);
}

export function createScreenTexture(
  headline: string,
  subline: string,
  accentHex = '#38BDF8',
  bgHex = '#071324'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 256; y += 8) {
    ctx.fillRect(0, y, 512, 2);
  }

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(38, 42, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(headline, 256, 128);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 24px monospace';
  ctx.fillText(subline, 256, 178);

  return finalizeTexture(canvas, 1, 1);
}
