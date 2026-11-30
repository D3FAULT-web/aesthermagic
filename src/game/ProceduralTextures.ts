import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

// Smooth deterministic pseudo-noise helper for natural stone/marble veins without harsh pixel speckles
function smoothWave(x: number, y: number, seed: number): number {
  return (
    Math.sin(x * 0.035 + Math.cos(y * 0.028 + seed) * 2.2) * 0.5 +
    Math.sin((x + y) * 0.018 - seed * 1.3) * 0.35 +
    Math.cos(y * 0.055 + Math.sin(x * 0.04) * 1.5) * 0.15
  );
}

/**
 * Polished 2.5D Magic Chess: Go Go Marble & Jade Tile PBR Set
 * Smooth gradient center, delicate curved mineral veins, crisp beveled border with subtle gold corner accents.
 */
export function createStoneMarbleTilePBR(
  centerHex: string,
  edgeHex: string,
  veinRgba: string,
  cornerGoldAlpha: number,
  maxAnisotropy: number
): PBRTextureSet {
  const size = 256;
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);

  // Smooth radial luxury sheen on tile face
  const rad = aCtx.createRadialGradient(size * 0.5, size * 0.45, 16, size * 0.5, size * 0.5, size * 0.72);
  rad.addColorStop(0, centerHex);
  rad.addColorStop(1, edgeHex);
  aCtx.fillStyle = rad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#8e8e8e';
  bCtx.fillRect(0, 0, size, size);

  // Polished center, slightly satin outer edge
  const rGrad = rCtx.createRadialGradient(size * 0.5, size * 0.5, 20, size * 0.5, size * 0.5, size * 0.72);
  rGrad.addColorStop(0, '#5a5a5a');
  rGrad.addColorStop(1, '#848484');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, size, size);

  // Soft curved natural marble veins (smooth bezier ribbons, zero harsh pixel blocks)
  for (let k = 0; k < 5; k++) {
    aCtx.strokeStyle = veinRgba;
    aCtx.lineWidth = 1.4 + (k % 2) * 1.1;
    aCtx.lineCap = 'round';
    bCtx.strokeStyle = 'rgba(110,110,110,0.35)';
    bCtx.lineWidth = aCtx.lineWidth;

    const y0 = 32 + k * 42;
    aCtx.beginPath();
    bCtx.beginPath();
    aCtx.moveTo(0, y0);
    bCtx.moveTo(0, y0);
    aCtx.bezierCurveTo(
      size * 0.33,
      y0 + Math.sin(k * 2.1) * 48,
      size * 0.66,
      y0 + Math.cos(k * 1.7) * 48,
      size,
      y0 + (k % 2 === 0 ? 18 : -18)
    );
    bCtx.bezierCurveTo(
      size * 0.33,
      y0 + Math.sin(k * 2.1) * 48,
      size * 0.66,
      y0 + Math.cos(k * 1.7) * 48,
      size,
      y0 + (k % 2 === 0 ? 18 : -18)
    );
    aCtx.stroke();
    bCtx.stroke();
  }

  // Crisp beveled recessed border
  aCtx.strokeStyle = 'rgba(4, 8, 16, 0.55)';
  aCtx.lineWidth = 8;
  aCtx.strokeRect(4, 4, size - 8, size - 8);

  aCtx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  aCtx.lineWidth = 2;
  aCtx.strokeRect(10, 10, size - 20, size - 20);

  // Subtle inset metallic rune frame
  if (cornerGoldAlpha > 0) {
    aCtx.strokeStyle = `rgba(251, 191, 36, ${cornerGoldAlpha})`;
    aCtx.lineWidth = 2;
    const m = 16;
    const len = 22;
    const corners: [number, number, number, number][] = [
      [m, m, 1, 1],
      [size - m, m, -1, 1],
      [m, size - m, 1, -1],
      [size - m, size - m, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      aCtx.beginPath();
      aCtx.moveTo(cx + dx * len, cy);
      aCtx.lineTo(cx, cy);
      aCtx.lineTo(cx, cy + dy * len);
      aCtx.stroke();
    }
  }

  bCtx.strokeStyle = 'rgba(30, 30, 30, 0.85)';
  bCtx.lineWidth = 9;
  bCtx.strokeRect(4, 4, size - 8, size - 8);

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Smooth carved temple stone slab PBR for the 2.5D Arena dais & Commander plinths.
 */
export function createCarvedStoneSlabPBR(
  baseHex: string,
  maxAnisotropy: number,
  repeatX: number = 4,
  repeatY: number = 3
): PBRTextureSet {
  const size = 512;
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#929292';
  rCtx.fillRect(0, 0, size, size);

  const rows = 4;
  const cols = 4;
  const bw = size / cols;
  const bh = size / rows;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + off;
      const by = r * bh;
      const grad = aCtx.createLinearGradient(bx, by, bx + bw, by + bh);
      const tone = ((r * 3 + c * 5) % 4) * 0.015;
      grad.addColorStop(0, `rgba(255,255,255,${(0.03 + tone).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(0,0,0,0.08)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(bx + 3, by + 3, bw - 6, bh - 6);

      // Soft inner bevel highlight
      aCtx.strokeStyle = 'rgba(255,255,255,0.05)';
      aCtx.lineWidth = 1.5;
      aCtx.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);
    }
  }

  // Clean recessed ashlar joints
  aCtx.strokeStyle = 'rgba(6, 10, 18, 0.72)';
  aCtx.lineWidth = 4;
  bCtx.strokeStyle = 'rgba(24, 24, 24, 0.9)';
  bCtx.lineWidth = 5;
  for (let r = 0; r <= rows; r++) {
    const y = r * bh;
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(size, y);
    aCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
    const off = (r % 2) * (bw * 0.5);
    for (let c = 0; c <= cols; c++) {
      const x = (c * bw + off) % size;
      aCtx.beginPath();
      aCtx.moveTo(x, y);
      aCtx.lineTo(x, y + bh);
      aCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x, y + bh);
      bCtx.stroke();
    }
  }

  const configure = (tex: THREE.CanvasTexture, srgb: boolean) => {
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  return {
    map: configure(new THREE.CanvasTexture(albedoC), true),
    bumpMap: configure(new THREE.CanvasTexture(bumpC), false),
    roughnessMap: configure(new THREE.CanvasTexture(roughC), false),
  };
}

/**
 * Silky ultra-smooth creature shading detail maps (zero harsh pixel speckles).
 * Provides subtle velvet/fur gradient or clean dragon/beast scales or brushed gold patina.
 */
export function createNeutralDetailMap(
  kind: 'organic' | 'scale' | 'metal',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  if (kind === 'organic') {
    // Smooth subtle directional velvet/fur sheen without gritty streaks
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#f5f5f5');
    g.addColorStop(0.45, '#eaeaea');
    g.addColorStop(1, '#dedede');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    ctx.lineCap = 'round';
    for (let i = 0; i < 240; i++) {
      const x = (i * 37) % size;
      const y = (i * 53) % size;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(180,180,180,0.07)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 2, y + 12, x, y + 24);
      ctx.stroke();
    }
  } else if (kind === 'scale') {
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, 0, size, size);
    const stepX = 28;
    const stepY = 24;
    for (let row = 0; row < size / stepY + 2; row++) {
      const offset = (row % 2) * (stepX * 0.5);
      for (let col = -1; col < size / stepX + 2; col++) {
        const cx = col * stepX + offset;
        const cy = row * stepY;
        const grad = ctx.createRadialGradient(cx, cy - 3, 2, cx, cy, stepX * 0.58);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.7, '#e2e2e2');
        grad.addColorStop(1, '#bababa');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, stepX * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Smooth anisotropic brushed armor sheen
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#f7f7f7');
    g.addColorStop(0.5, '#e8e8e8');
    g.addColorStop(1, '#f4f4f4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 180; i++) {
      const y = (i / 180) * size;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(200,200,200,0.06)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(kind === 'scale' ? 2 : 1, kind === 'scale' ? 2 : 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createStoneBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Smooth soft stone undulation instead of noisy pixel grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = smoothWave(x, y, 1.7);
      const v = Math.max(92, Math.min(168, Math.round(128 + n * 24)));
      const idx = (y * size + x) * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Shimmering sanctuary lagoon / ancient water caustics texture surrounding the 2.5D Arena.
 */
export function createWaterCausticsTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size);

  const bg = ctx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, size * 0.65);
  bg.addColorStop(0, '#0f364a');
  bg.addColorStop(0.55, '#0b2538');
  bg.addColorStop(1, '#071422');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Soft luminous underwater caustic ribbons
  for (let i = 0; i < 38; i++) {
    const cx = ((i * 79) % size);
    const cy = ((i * 113) % size);
    const r = 36 + (i % 5) * 18;
    const g = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r);
    g.addColorStop(0, 'rgba(56, 189, 248, 0.0)');
    g.addColorStop(0.65, 'rgba(56, 189, 248, 0.085)');
    g.addColorStop(0.85, 'rgba(125, 211, 252, 0.14)');
    g.addColorStop(1, 'rgba(15, 54, 74, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createMossyFlagstoneMap(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size);

  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#132433');
  g.addColorStop(0.5, '#172c3c');
  g.addColorStop(1, '#0e1b29');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createOrganicFurBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Subtle silky flow for smooth shading without speckled noise
  for (let i = 0; i < 240; i++) {
    const x = (i * 29) % size;
    const y = (i * 47) % size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(152,152,152,0.35)' : 'rgba(104,104,104,0.35)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 20);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createScaleBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, size, size);

  const stepX = 28;
  const stepY = 24;
  for (let row = 0; row < size / stepY + 2; row++) {
    const offset = (row % 2) * (stepX * 0.5);
    for (let col = -1; col < size / stepX + 2; col++) {
      const cx = col * stepX + offset;
      const cy = row * stepY;
      const grad = ctx.createRadialGradient(cx, cy - 3, 2, cx, cy, stepX * 0.56);
      grad.addColorStop(0, '#c8c8c8');
      grad.addColorStop(0.75, '#868686');
      grad.addColorStop(1, '#4c4c4c');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, stepX * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
