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
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a painterly checkered floor with subtle brush strokes and grout lines.
 */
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

      // Subtle painterly brush scuffs inside each tile
      ctx.fillStyle = isLight ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
      for (let i = 0; i < 6; i++) {
        const bx = x * tile + ((i * 23 + y * 17) % (tile - 28));
        const by = y * tile + ((i * 37 + x * 13) % (tile - 12));
        ctx.fillRect(bx, by, 26, 5);
      }

      ctx.strokeStyle = 'rgba(15,23,42,0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x * tile, y * tile, tile, tile);
    }
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Generates a painterly wall texture with horizontal panel seams, subtle grunge, and highlights.
 */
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

  // Soft vertical gradient for depth
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(255,255,255,0.10)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.00)');
  grad.addColorStop(1, 'rgba(15,23,42,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Painterly horizontal/diagonal dabs
  for (let i = 0; i < 70; i++) {
    const x = (i * 73) % 480;
    const y = (i * 41) % 490;
    const w = 36 + (i % 4) * 18;
    const h = 8 + (i % 3) * 4;
    ctx.fillStyle = i % 2 === 0 ? accentHex : 'rgba(15,23,42,0.07)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
  }

  if (panelLines) {
    ctx.strokeStyle = 'rgba(15,23,42,0.28)';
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
 * Generates layered underground soil & rock strata for cutaway reveal shots.
 */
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

  // Pebbles & strata streaks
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

/**
 * Generates a glowing diegetic 3D monitor/screen CanvasTexture.
 */
export function createScreenTexture(
  headline: string,
  subline: string,
  accentHex = '#38BDF8',
  bgHex = '#071324'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 256; y += 8) {
    ctx.fillRect(0, y, 512, 2);
  }

  // Border frame
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 236);

  // Status dot + bar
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
