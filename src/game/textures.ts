import * as THREE from 'three';

export interface FpsTextures {
  toonGradient: THREE.DataTexture;
  floorTex: THREE.CanvasTexture;
  containerTex: THREE.CanvasTexture;
  crateTex: THREE.CanvasTexture;
  stuccoTex: THREE.CanvasTexture;
  rampTex: THREE.CanvasTexture;
  wallTex: THREE.CanvasTexture;
  bridgeTex: THREE.CanvasTexture;
  envConcreteNormalTex: THREE.CanvasTexture;
  envCorrugatedNormalTex: THREE.CanvasTexture;
  envStuccoNormalTex: THREE.CanvasTexture;
  envSandFloorTex: THREE.CanvasTexture;
  envIndustrialFloorTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  muzzleFlashTex: THREE.CanvasTexture;
  cartoonBurstTex: THREE.CanvasTexture;
  gunMetalTex: THREE.CanvasTexture;
  gunMetalNormalTex: THREE.CanvasTexture;
  metalRoughTex: THREE.CanvasTexture;
  polymerTex: THREE.CanvasTexture;
  polymerBumpTex: THREE.CanvasTexture;
  woodGrainTex: THREE.CanvasTexture;
  woodNormalTex: THREE.CanvasTexture;
  brassTex: THREE.CanvasTexture;
  chromeTex: THREE.CanvasTexture;
  gripTapeTex: THREE.CanvasTexture;
  gloveFabricTex: THREE.CanvasTexture;
  gloveNormalTex: THREE.CanvasTexture;
  saturnNebulaTex: THREE.CanvasTexture;
  saturnConstellationTex: THREE.CanvasTexture;
  kvSandstoneTex: THREE.CanvasTexture;
  kvSandstoneNormalTex: THREE.CanvasTexture;
  kvFloorStoneTex: THREE.CanvasTexture;
  kvPersianTileTex: THREE.CanvasTexture;
  kvCarvedDoorTex: THREE.CanvasTexture;
  kvAwningTex: THREE.CanvasTexture;
  skinTextures: Record<
    'solid' | 'saturn' | 'starlight' | 'galaxy' | 'nebula' | 'emerald' | 'crimson' | 'gold' | 'dragon' | 'phoenix' | 'magma' | 'lava' | 'ember',
    THREE.CanvasTexture
  >;
  skinRoughTextures: Record<
    'solid' | 'saturn' | 'starlight' | 'galaxy' | 'nebula' | 'emerald' | 'crimson' | 'gold' | 'dragon' | 'phoenix' | 'magma' | 'lava' | 'ember',
    THREE.CanvasTexture
  >;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeColor(canvas: HTMLCanvasElement, rx = 1, ry = 1, aniso = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

function finalizeLinear(canvas: HTMLCanvasElement, rx = 1, ry = 1, aniso = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

function pseudoNoise(i: number, j: number): number {
  const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

/** Converts a grayscale height canvas into a crisp tangent-space NormalMap */
function heightCanvasToNormal(heightCanvas: HTMLCanvasElement, strength = 2.2, rx = 1, ry = 1, aniso = 4): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [outC, outCtx] = makeCanvas(w, h);
  const img = outCtx.createImageData(w, h);
  const dst = img.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((dx * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((dy * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(img, 0, 0);
  return finalizeLinear(outC, rx, ry, aniso);
}

/** Paints subtle edge-wear scuffs & brushed scratches onto any layered skin canvas */
function overlayWearAndEngravings(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, accentStroke: string): void {
  ctx.save();
  // Tactical recessed armor seams
  ctx.strokeStyle = 'rgba(10, 14, 20, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.24);
  ctx.lineTo(w * 0.36, h * 0.24);
  ctx.lineTo(w * 0.48, h * 0.36);
  ctx.lineTo(w, h * 0.36);
  ctx.moveTo(0, h * 0.78);
  ctx.lineTo(w * 0.58, h * 0.78);
  ctx.lineTo(w * 0.7, h * 0.66);
  ctx.lineTo(w, h * 0.66);
  ctx.stroke();

  // Accent bevel pinstripe beside seam
  ctx.strokeStyle = accentStroke;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.24 + 3);
  ctx.lineTo(w * 0.35, h * 0.24 + 3);
  ctx.lineTo(w * 0.47, h * 0.36 + 3);
  ctx.lineTo(w, h * 0.36 + 3);
  ctx.stroke();

  // Metallic edge-wear flecks & micro-scratches
  for (let i = 0; i < 34; i++) {
    const sx = pseudoNoise(i + seed, 17) * w;
    const sy = pseudoNoise(i + seed, 29) * h;
    const len = 8 + pseudoNoise(i + seed, 43) * 28;
    ctx.strokeStyle = `rgba(232, 240, 248, ${0.14 + pseudoNoise(i + seed, 51) * 0.22})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + len, sy + (pseudoNoise(i + seed, 61) - 0.5) * 4);
    ctx.stroke();
  }
  ctx.restore();
}

export function createFpsTextures(maxAniso: number): FpsTextures {
  // 3-step bright cel-shading ramp
  const grad = new Uint8Array([
    120, 120, 120, 255,
    202, 202, 202, 255,
    255, 255, 255, 255,
  ]);
  const toonGradient = new THREE.DataTexture(grad, 3, 1, THREE.RGBAFormat);
  toonGradient.minFilter = THREE.NearestFilter;
  toonGradient.magFilter = THREE.NearestFilter;
  toonGradient.generateMipmaps = false;
  toonGradient.needsUpdate = true;

  // 1. Weathered Harbor / Concrete Pavers + Normal Map (world-scaled UVs)
  const [fC, fCtx] = makeCanvas(256, 256);
  const [fH, fHCtx] = makeCanvas(256, 256);
  fCtx.fillStyle = '#CFC5B4';
  fCtx.fillRect(0, 0, 256, 256);
  fHCtx.fillStyle = '#888888';
  fHCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const n = pseudoNoise(x * 0.13 + 3, y * 0.17 + 5);
      const baseR = Math.round(196 + n * 24);
      const baseG = Math.round(188 + n * 22);
      const baseB = Math.round(172 + n * 20);
      fCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      fCtx.fillRect(x + 2, y + 2, 60, 60);
      const hv = Math.round(142 + n * 34);
      fHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      fHCtx.fillRect(x + 2, y + 2, 60, 60);
      // Subtle mortar joint
      fCtx.strokeStyle = 'rgba(58, 52, 44, 0.34)';
      fCtx.lineWidth = 2;
      fCtx.strokeRect(x + 1, y + 1, 62, 62);
      fHCtx.strokeStyle = '#383838';
      fHCtx.lineWidth = 2.5;
      fHCtx.strokeRect(x + 1, y + 1, 62, 62);
    }
  }
  // Fine stone aggregate, salt/sand dust, and hairline weathering
  for (let i = 0; i < 650; i++) {
    const px = pseudoNoise(i, 19) * 256;
    const py = pseudoNoise(i, 23) * 256;
    const light = i % 3 === 0;
    fCtx.fillStyle = light ? 'rgba(244,238,226,0.16)' : 'rgba(72,66,58,0.14)';
    fCtx.fillRect(px, py, 2 + (i % 3), 2);
    const hv = light ? 176 : 96;
    fHCtx.fillStyle = `rgba(${hv},${hv},${hv},0.35)`;
    fHCtx.fillRect(px, py, 2, 2);
  }
  const fPatch = fCtx.createRadialGradient(84, 168, 6, 84, 168, 56);
  fPatch.addColorStop(0, 'rgba(92, 84, 70, 0.16)');
  fPatch.addColorStop(1, 'rgba(92, 84, 70, 0)');
  fCtx.fillStyle = fPatch;
  fCtx.fillRect(0, 0, 256, 256);
  const floorTex = finalizeColor(fC, 1, 1, maxAniso);
  const envConcreteNormalTex = heightCanvasToNormal(fH, 2.0, 1, 1, maxAniso);

  // 1b. Desert Limestone & Windblown Sand Pavers (world-scaled UVs)
  const [sfC, sfCtx] = makeCanvas(256, 256);
  sfCtx.fillStyle = '#D7B98A';
  sfCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + off;
      const n = pseudoNoise(col + row * 9, row + 11);
      const r = Math.round(206 + n * 24);
      const g = Math.round(176 + n * 22);
      const b = Math.round(126 + n * 18);
      sfCtx.fillStyle = `rgb(${r},${g},${b})`;
      sfCtx.fillRect(x + 2, y + 2, 60, 60);
      sfCtx.strokeStyle = 'rgba(116, 84, 46, 0.28)';
      sfCtx.lineWidth = 2;
      sfCtx.strokeRect(x + 1.5, y + 1.5, 61, 61);
    }
  }
  for (let i = 0; i < 420; i++) {
    sfCtx.fillStyle = i % 2 === 0 ? 'rgba(248, 226, 184, 0.2)' : 'rgba(128, 92, 52, 0.14)';
    sfCtx.fillRect(pseudoNoise(i, 31) * 256, pseudoNoise(i, 37) * 256, 3, 2);
  }
  sfCtx.fillStyle = 'rgba(242, 214, 162, 0.2)';
  for (let s = 0; s < 10; s++) {
    sfCtx.fillRect(0, pseudoNoise(s, 41) * 250, 256, 6);
  }
  const envSandFloorTex = finalizeColor(sfC, 1, 1, maxAniso);

  // 1c. Heavy Poured Industrial Warehouse Concrete Slab (world-scaled UVs)
  const [ifC, ifCtx] = makeCanvas(256, 256);
  ifCtx.fillStyle = '#8F98A2';
  ifCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 128) {
    for (let x = 0; x < 256; x += 128) {
      const n = pseudoNoise(x + 1, y + 2);
      const base = Math.round(134 + n * 16);
      ifCtx.fillStyle = `rgb(${base},${base + 5},${base + 11})`;
      ifCtx.fillRect(x + 2, y + 2, 124, 124);
      ifCtx.strokeStyle = 'rgba(32, 38, 46, 0.42)';
      ifCtx.lineWidth = 2.5;
      ifCtx.strokeRect(x + 1, y + 1, 126, 126);
    }
  }
  for (let i = 0; i < 700; i++) {
    ifCtx.fillStyle = i % 3 === 0 ? 'rgba(218,226,234,0.12)' : 'rgba(38,44,52,0.15)';
    ifCtx.fillRect(pseudoNoise(i, 47) * 256, pseudoNoise(i, 53) * 256, 2.5, 2);
  }
  const oilSpot = ifCtx.createRadialGradient(174, 86, 4, 174, 86, 42);
  oilSpot.addColorStop(0, 'rgba(30, 34, 40, 0.28)');
  oilSpot.addColorStop(1, 'rgba(30, 34, 40, 0)');
  ifCtx.fillStyle = oilSpot;
  ifCtx.fillRect(0, 0, 256, 256);
  const envIndustrialFloorTex = finalizeColor(ifC, 1, 1, maxAniso);

  // 2. Realistic Corrugated Steel Shipping Container + Normal Map
  const [coC, coCtx] = makeCanvas(256, 128);
  const [coH, coHCtx] = makeCanvas(256, 128);
  coCtx.fillStyle = '#E8ECEF';
  coCtx.fillRect(0, 0, 256, 128);
  coHCtx.fillStyle = '#808080';
  coHCtx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 12) {
    // Raised rib + sloped shadow
    coCtx.fillStyle = '#F2F5F7';
    coCtx.fillRect(x + 1, 10, 5, 108);
    coCtx.fillStyle = '#CBD3DA';
    coCtx.fillRect(x + 6, 10, 4, 108);
    coCtx.fillStyle = '#B2BCC6';
    coCtx.fillRect(x + 10, 10, 2, 108);
    coHCtx.fillStyle = '#D8D8D8';
    coHCtx.fillRect(x + 1, 10, 5, 108);
    coHCtx.fillStyle = '#505050';
    coHCtx.fillRect(x + 7, 10, 4, 108);
  }
  // Top & bottom structural container rails + corner posts
  coCtx.fillStyle = '#D5DCE2';
  coCtx.fillRect(0, 0, 256, 11);
  coCtx.fillRect(0, 117, 256, 11);
  coCtx.fillRect(0, 0, 10, 128);
  coCtx.fillRect(246, 0, 10, 128);
  coHCtx.fillStyle = '#F0F0F0';
  coHCtx.fillRect(0, 0, 256, 10);
  coHCtx.fillRect(0, 118, 256, 10);
  coCtx.fillRect(0, 0, 9, 128);
  coCtx.fillRect(247, 0, 9, 128);
  // Subtle edge wear & cargo data stencil (no thick cartoon outline)
  for (let i = 0; i < 65; i++) {
    const wx = pseudoNoise(i, 61) * 244;
    const wy = pseudoNoise(i, 67) * 120;
    coCtx.fillStyle = i % 3 === 0 ? 'rgba(92, 62, 42, 0.22)' : 'rgba(255, 255, 255, 0.2)';
    coCtx.fillRect(wx, wy, 4 + (i % 6), 2);
  }
  coCtx.fillStyle = 'rgba(24, 30, 38, 0.38)';
  coCtx.fillRect(22, 24, 38, 9);
  coCtx.fillRect(22, 36, 24, 5);
  coCtx.fillRect(198, 24, 34, 6);
  const containerTex = finalizeColor(coC, 1, 1, maxAniso);
  const envCorrugatedNormalTex = heightCanvasToNormal(coH, 2.3, 1, 1, maxAniso);

  // 3. Weathered Timber Plank Cargo Crate (no cartoon ink borders)
  const [crC, crCtx] = makeCanvas(128, 128);
  crCtx.fillStyle = '#C79B68';
  crCtx.fillRect(0, 0, 128, 128);
  // Inner recessed planks
  for (let py = 14; py < 114; py += 20) {
    const shade = pseudoNoise(py, 71);
    const r = Math.round(168 + shade * 24);
    const g = Math.round(122 + shade * 20);
    const b = Math.round(76 + shade * 16);
    crCtx.fillStyle = `rgb(${r},${g},${b})`;
    crCtx.fillRect(14, py, 100, 18);
    crCtx.fillStyle = 'rgba(56, 34, 14, 0.42)';
    crCtx.fillRect(14, py + 18, 100, 2);
    // Subtle wood grain lines
    crCtx.fillStyle = 'rgba(78, 46, 18, 0.18)';
    crCtx.fillRect(18, py + 6, 92, 1.5);
    crCtx.fillRect(24, py + 12, 84, 1);
  }
  // Structural outer frame & diagonal brace
  crCtx.fillStyle = '#D5AC7A';
  crCtx.fillRect(0, 0, 128, 14);
  crCtx.fillRect(0, 114, 128, 14);
  crCtx.fillRect(0, 14, 14, 100);
  crCtx.fillRect(114, 14, 14, 100);
  crCtx.strokeStyle = 'rgba(68, 42, 18, 0.42)';
  crCtx.lineWidth = 2;
  crCtx.strokeRect(14, 14, 100, 100);
  crCtx.strokeStyle = '#DFB989';
  crCtx.lineWidth = 10;
  crCtx.beginPath();
  crCtx.moveTo(16, 16);
  crCtx.lineTo(112, 112);
  crCtx.stroke();
  crCtx.strokeStyle = 'rgba(58, 36, 16, 0.42)';
  crCtx.lineWidth = 1.5;
  crCtx.beginPath();
  crCtx.moveTo(21, 14);
  crCtx.lineTo(114, 107);
  crCtx.moveTo(14, 21);
  crCtx.lineTo(107, 114);
  crCtx.stroke();
  // Darkened iron nail heads at corners
  crCtx.fillStyle = 'rgba(34, 32, 30, 0.65)';
  for (const [nx, ny] of [[7, 7], [121, 7], [7, 121], [121, 121], [64, 7], [64, 121]]) {
    crCtx.beginPath();
    crCtx.arc(nx, ny, 2.2, 0, Math.PI * 2);
    crCtx.fill();
  }
  const crateTex = finalizeColor(crC, 1, 1, maxAniso);

  // 4. Weathered Architectural Stucco / Rendered Plaster + Normal Map
  const [stC, stCtx] = makeCanvas(256, 256);
  const [stH, stHCtx] = makeCanvas(128, 128);
  const stGrad = stCtx.createLinearGradient(0, 0, 0, 256);
  stGrad.addColorStop(0, '#F4F1EA');
  stGrad.addColorStop(0.74, '#ECE7DC');
  stGrad.addColorStop(1, '#D6CEC0');
  stCtx.fillStyle = stGrad;
  stCtx.fillRect(0, 0, 256, 256);
  stHCtx.fillStyle = '#808080';
  stHCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    const px = pseudoNoise(i, 79) * 256;
    const py = pseudoNoise(i, 83) * 256;
    stCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(92,82,68,0.11)';
    stCtx.fillRect(px, py, 3, 2);
    const hv = i % 2 === 0 ? 152 : 104;
    stHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    stHCtx.fillRect((px * 0.5) | 0, (py * 0.5) | 0, 2, 2);
  }
  // Architectural reveal seam & subtle plinth band
  stCtx.fillStyle = 'rgba(78, 70, 58, 0.2)';
  stCtx.fillRect(0, 198, 256, 2);
  stCtx.fillRect(128, 0, 1.5, 198);
  const stuccoTex = finalizeColor(stC, 1, 1, maxAniso);
  const envStuccoNormalTex = heightCanvasToNormal(stH, 1.5, 2, 2, maxAniso);

  // 5. Industrial Non-Slip Concrete / Treadplate Ramp Surface
  const [rC, rCtx] = makeCanvas(128, 128);
  rCtx.fillStyle = '#4E5863';
  rCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    rCtx.fillStyle = 'rgba(28, 34, 42, 0.34)';
    rCtx.fillRect(14, y, 100, 3);
    rCtx.fillStyle = 'rgba(205, 214, 224, 0.14)';
    rCtx.fillRect(14, y + 3, 100, 1.5);
  }
  // Subtle weathered yellow industrial edge curb stripes
  rCtx.fillStyle = '#C99B2C';
  rCtx.fillRect(0, 0, 10, 128);
  rCtx.fillRect(118, 0, 10, 128);
  rCtx.fillStyle = 'rgba(30, 34, 40, 0.45)';
  for (let y = -16; y < 144; y += 24) {
    rCtx.fillRect(0, y, 10, 10);
    rCtx.fillRect(118, y, 10, 10);
  }
  const rampTex = finalizeColor(rC, 1, 1, maxAniso);

  // 6. Weathered Ashlar Masonry / Seawall Concrete Blocks
  const [wC, wCtx] = makeCanvas(256, 128);
  wCtx.fillStyle = '#D8D2C6';
  wCtx.fillRect(0, 0, 256, 128);
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + off;
      const n = pseudoNoise(col + row * 5, row + 17);
      const v = Math.round(202 + n * 24);
      wCtx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
      wCtx.fillRect(x + 1.5, y + 1.5, 61, 29);
      wCtx.strokeStyle = 'rgba(54, 50, 44, 0.34)';
      wCtx.lineWidth = 1.8;
      wCtx.strokeRect(x + 1, y + 1, 62, 30);
    }
  }
  // Base weathering near ground line
  const wBase = wCtx.createLinearGradient(0, 88, 0, 128);
  wBase.addColorStop(0, 'rgba(48, 44, 38, 0)');
  wBase.addColorStop(1, 'rgba(48, 44, 38, 0.24)');
  wCtx.fillStyle = wBase;
  wCtx.fillRect(0, 88, 256, 40);
  const wallTex = finalizeColor(wC, 1, 1, maxAniso);

  // 7. Industrial Brushed Steel Grating & Structural Deck
  const [bC, bCtx] = makeCanvas(128, 128);
  bCtx.fillStyle = '#4B5662';
  bCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    bCtx.fillStyle = 'rgba(22, 28, 34, 0.36)';
    bCtx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 16) {
    bCtx.fillStyle = 'rgba(200, 214, 228, 0.14)';
    bCtx.fillRect(x, 0, 2, 128);
  }
  bCtx.strokeStyle = 'rgba(24, 30, 36, 0.45)';
  bCtx.lineWidth = 2;
  bCtx.strokeRect(1, 1, 126, 126);
  const bridgeTex = finalizeColor(bC, 1, 1, maxAniso);

  // Soft contact shadow disc
  const [shC, shCtx] = makeCanvas(64, 64);
  const g = shCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(26,24,32,0.55)');
  g.addColorStop(0.65, 'rgba(26,24,32,0.22)');
  g.addColorStop(1, 'rgba(26,24,32,0)');
  shCtx.fillStyle = g;
  shCtx.fillRect(0, 0, 64, 64);
  const contactShadowTex = new THREE.CanvasTexture(shC);

  // Starburst cartoon muzzle flash
  const [mC, mCtx] = makeCanvas(128, 128);
  mCtx.translate(64, 64);
  const star = (ctx2: CanvasRenderingContext2D, outer: number, inner: number, pts: number, fill: string, stroke?: string, lineW = 4) => {
    ctx2.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / pts;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx2.moveTo(px, py);
      else ctx2.lineTo(px, py);
    }
    ctx2.closePath();
    ctx2.fillStyle = fill;
    ctx2.fill();
    if (stroke) {
      ctx2.strokeStyle = stroke;
      ctx2.lineWidth = lineW;
      ctx2.stroke();
    }
  };
  star(mCtx, 58, 22, 9, '#FF7043', '#1A1820');
  star(mCtx, 42, 16, 9, '#FFD54F');
  star(mCtx, 22, 9, 6, '#FFFFFF');
  const muzzleFlashTex = new THREE.CanvasTexture(mC);
  muzzleFlashTex.colorSpace = THREE.SRGBColorSpace;

  // Cartoon kill impact starburst ring
  const [cbC, cbCtx] = makeCanvas(160, 160);
  cbCtx.translate(80, 80);
  star(cbCtx, 72, 34, 10, '#FFD54F', '#1A1820', 5);
  star(cbCtx, 50, 22, 10, '#FF6B35');
  cbCtx.beginPath();
  cbCtx.arc(0, 0, 18, 0, Math.PI * 2);
  cbCtx.fillStyle = '#FFFFFF';
  cbCtx.fill();
  cbCtx.lineWidth = 3;
  cbCtx.strokeStyle = '#1A1820';
  cbCtx.stroke();
  const cartoonBurstTex = new THREE.CanvasTexture(cbC);
  cartoonBurstTex.colorSpace = THREE.SRGBColorSpace;

  // ==================== REALISTIC PBR WEAPON SURFACES ====================
  // 1. Brushed Blued Gunmetal Steel (albedo + height->normal + roughness)
  const [gmC, gmCtx] = makeCanvas(256, 256);
  const [gmH, gmHCtx] = makeCanvas(256, 256);
  const gmGrad = gmCtx.createLinearGradient(0, 0, 0, 256);
  gmGrad.addColorStop(0, '#D4DCE6');
  gmGrad.addColorStop(0.5, '#C0CBD8');
  gmGrad.addColorStop(1, '#CED8E3');
  gmCtx.fillStyle = gmGrad;
  gmCtx.fillRect(0, 0, 256, 256);
  gmHCtx.fillStyle = '#808080';
  gmHCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 1.5) {
    const n = pseudoNoise(y, 3);
    const shade = 186 + Math.floor(n * 42);
    gmCtx.fillStyle = `rgb(${shade},${shade + 5},${shade + 13})`;
    gmCtx.fillRect(0, y, 256, 1.5);
    const hv = 114 + Math.floor(n * 28);
    gmHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    gmHCtx.fillRect(0, y, 256, 1.5);
  }
  // Directional steel scratches & edge wear highlights
  for (let k = 0; k < 44; k++) {
    const sx = pseudoNoise(k, 11) * 256;
    const sy = pseudoNoise(k, 19) * 256;
    const len = 14 + pseudoNoise(k, 23) * 44;
    const dy = (pseudoNoise(k, 7) - 0.5) * 5;
    gmCtx.strokeStyle = `rgba(246, 250, 255, ${0.18 + pseudoNoise(k, 31) * 0.25})`;
    gmCtx.lineWidth = 1;
    gmCtx.beginPath();
    gmCtx.moveTo(sx, sy);
    gmCtx.lineTo(sx + len, sy + dy);
    gmCtx.stroke();

    gmHCtx.strokeStyle = 'rgba(42, 42, 42, 0.45)';
    gmHCtx.lineWidth = 1.2;
    gmHCtx.beginPath();
    gmHCtx.moveTo(sx, sy);
    gmHCtx.lineTo(sx + len, sy + dy);
    gmHCtx.stroke();
  }
  // Machined seam & proof stamp groove
  gmCtx.strokeStyle = 'rgba(18, 24, 32, 0.28)';
  gmCtx.lineWidth = 2;
  gmCtx.beginPath();
  gmCtx.moveTo(0, 128);
  gmCtx.lineTo(256, 128);
  gmCtx.stroke();
  gmHCtx.strokeStyle = '#303030';
  gmHCtx.lineWidth = 2.5;
  gmHCtx.beginPath();
  gmHCtx.moveTo(0, 128);
  gmHCtx.lineTo(256, 128);
  gmHCtx.stroke();

  const gunMetalTex = finalizeColor(gmC, 2, 2, maxAniso);
  const gunMetalNormalTex = heightCanvasToNormal(gmH, 2.0, 2, 2, maxAniso);

  // Metal roughness map (linear: brighter = rougher worn pockets, darker = polished slide bevels)
  const [mrC, mrCtx] = makeCanvas(256, 256);
  mrCtx.fillStyle = '#525252';
  mrCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 54 + Math.floor(pseudoNoise(y, 41) * 76);
    mrCtx.fillStyle = `rgb(${v},${v},${v})`;
    mrCtx.fillRect(0, y, 256, 2);
  }
  for (let k = 0; k < 28; k++) {
    const x = pseudoNoise(k, 53) * 256;
    const y = pseudoNoise(k, 59) * 256;
    mrCtx.fillStyle = k % 3 === 0 ? 'rgba(34,34,34,0.45)' : 'rgba(170,170,170,0.32)';
    mrCtx.fillRect(x, y, 12 + pseudoNoise(k, 61) * 28, 3);
  }
  const metalRoughTex = finalizeLinear(mrC, 2, 2, maxAniso);

  // 2. Matte Stippled Polymer (diamond-checkered frame/grip micro-relief)
  const [pmC, pmCtx] = makeCanvas(256, 256);
  pmCtx.fillStyle = '#C4CBD4';
  pmCtx.fillRect(0, 0, 256, 256);
  const [pbC, pbCtx] = makeCanvas(256, 256);
  pbCtx.fillStyle = '#545454';
  pbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    for (let x = 0; x < 256; x += 6) {
      const off = (y / 6) % 2 === 0 ? 0 : 3;
      const shade = 166 + Math.floor(pseudoNoise(x, y) * 34);
      pmCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      pmCtx.fillRect(x + off, y, 3.2, 3.2);
      pbCtx.fillStyle = '#DCDCDC';
      pbCtx.fillRect(x + off, y, 3.2, 3.2);
    }
  }
  // Subtle injection-mold seam
  pmCtx.fillStyle = 'rgba(20,24,28,0.16)';
  pmCtx.fillRect(0, 126, 256, 3);
  const polymerTex = finalizeColor(pmC, 3, 3, maxAniso);
  const polymerBumpTex = finalizeLinear(pbC, 3, 3, maxAniso);

  // 3. Rich Oiled Walnut / Laminated Wood Grain + Normal Map
  const [wgC, wgCtx] = makeCanvas(256, 256);
  const [wgH, wgHCtx] = makeCanvas(256, 256);
  wgCtx.fillStyle = '#A65B2B';
  wgCtx.fillRect(0, 0, 256, 256);
  wgHCtx.fillStyle = '#808080';
  wgHCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.14) * 14 + Math.cos(y * 0.05) * 8;
    const tone = pseudoNoise(y, 73);
    const py = (y + Math.round(wave * 0.2) + 256) % 256;
    wgCtx.fillStyle =
      tone > 0.6
        ? 'rgba(58, 24, 8, 0.38)'
        : tone < 0.24
          ? 'rgba(226, 152, 84, 0.32)'
          : 'rgba(136, 72, 32, 0.22)';
    wgCtx.fillRect(0, py, 256, 2);
    const hv = tone > 0.6 ? 98 : tone < 0.24 ? 146 : 128;
    wgHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    wgHCtx.fillRect(0, py, 256, 2);
  }
  wgCtx.strokeStyle = 'rgba(50, 20, 6, 0.42)';
  wgCtx.lineWidth = 2.2;
  wgCtx.beginPath();
  wgCtx.ellipse(158, 128, 34, 14, 0.15, 0, Math.PI * 2);
  wgCtx.stroke();
  wgCtx.beginPath();
  wgCtx.ellipse(158, 128, 17, 7, 0.15, 0, Math.PI * 2);
  wgCtx.stroke();
  // Varnish scuff lines
  for (let k = 0; k < 14; k++) {
    wgCtx.strokeStyle = 'rgba(255, 224, 178, 0.16)';
    wgCtx.lineWidth = 1;
    wgCtx.beginPath();
    wgCtx.moveTo(pseudoNoise(k, 81) * 256, pseudoNoise(k, 83) * 256);
    wgCtx.lineTo(pseudoNoise(k, 81) * 256 + 26, pseudoNoise(k, 83) * 256 + 2);
    wgCtx.stroke();
  }
  const woodGrainTex = finalizeColor(wgC, 2, 1, maxAniso);
  const woodNormalTex = heightCanvasToNormal(wgH, 1.8, 2, 1, maxAniso);

  // 4. Warm Brushed Brass & Satin Chrome
  const [brC, brCtx] = makeCanvas(128, 128);
  brCtx.fillStyle = '#E5BE58';
  brCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    const v = Math.floor(pseudoNoise(y, 89) * 34);
    brCtx.fillStyle = `rgb(${216 + v * 0.8}, ${174 + v * 0.7}, ${74 + v * 0.5})`;
    brCtx.fillRect(0, y, 128, 1.5);
  }
  const brassTex = finalizeColor(brC, 2, 1, maxAniso);

  const [chC, chCtx] = makeCanvas(128, 128);
  chCtx.fillStyle = '#E4E9EF';
  chCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    const v = 212 + Math.floor(pseudoNoise(y, 93) * 34);
    chCtx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    chCtx.fillRect(0, y, 128, 1.5);
  }
  const chromeTex = finalizeColor(chC, 2, 1, maxAniso);

  // 5. Rubberized Grip Tape / Cheek Pad & Tactical Glove Fabric
  const [gtC, gtCtx] = makeCanvas(128, 128);
  gtCtx.fillStyle = '#24292E';
  gtCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const s = 26 + Math.floor(pseudoNoise(x, y) * 28);
      gtCtx.fillStyle = `rgb(${s},${s + 2},${s + 4})`;
      gtCtx.fillRect(x, y, 2, 2);
    }
  }
  const gripTapeTex = finalizeColor(gtC, 3, 3, maxAniso);

  const [glC, glCtx] = makeCanvas(128, 128);
  const [glH, glHCtx] = makeCanvas(128, 128);
  glCtx.fillStyle = '#CDD4DC';
  glCtx.fillRect(0, 0, 128, 128);
  glHCtx.fillStyle = '#707070';
  glHCtx.fillRect(0, 0, 128, 128);
  // Tactical ripstop / Kevlar cross-weave
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const check = ((x + y) / 4) % 2 === 0;
      const base = check ? 204 : 178;
      glCtx.fillStyle = `rgb(${base},${base + 2},${base + 6})`;
      glCtx.fillRect(x, y, 4, 4);
      const hv = check ? 148 : 104;
      glHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      glHCtx.fillRect(x, y, 4, 4);
    }
  }
  const gloveFabricTex = finalizeColor(glC, 4, 4, maxAniso);
  const gloveNormalTex = heightCanvasToNormal(glH, 1.8, 4, 4, maxAniso);

  // ==================== LAYERED COSMETIC SKIN TEXTURES ====================
  // Helper to construct paired (albedo + roughness) layered maps per pattern!
  const makeSkinPair = (
    draw: (ctx: CanvasRenderingContext2D, rCtx: CanvasRenderingContext2D) => void,
    seed: number,
    accentStroke: string,
  ): [THREE.CanvasTexture, THREE.CanvasTexture] => {
    const [c, ctx] = makeCanvas(256, 256);
    const [rc, rCtx] = makeCanvas(256, 256);
    rCtx.fillStyle = '#484848';
    rCtx.fillRect(0, 0, 256, 256);
    draw(ctx, rCtx);
    overlayWearAndEngravings(ctx, 256, 256, seed, accentStroke);
    return [finalizeColor(c, 1, 1, maxAniso), finalizeLinear(rc, 1, 1, maxAniso)];
  };

  // Solid / Anodized tactical (Cobalt Steel, etc.)
  const [solidTex, solidRoughTex] = makeSkinPair((ctx, rCtx) => {
    const grad2 = ctx.createLinearGradient(0, 0, 256, 256);
    grad2.addColorStop(0, '#C8D6E5');
    grad2.addColorStop(0.5, '#EDF2F7');
    grad2.addColorStop(1, '#A3B6C8');
    ctx.fillStyle = grad2;
    ctx.fillRect(0, 0, 256, 256);
    // Carbon tech inlays
    ctx.fillStyle = 'rgba(18, 24, 34, 0.34)';
    ctx.fillRect(0, 0, 256, 44);
    ctx.fillRect(0, 212, 256, 44);
    rCtx.fillStyle = '#8A8A8A';
    rCtx.fillRect(0, 0, 256, 44);
    rCtx.fillRect(0, 212, 256, 44);
  }, 11, 'rgba(255, 255, 255, 0.48)');

  // 1. Mythic Saturn (Crimson nebula + golden orbital arcs + stars)
  const [saturnTex, saturnRoughTex] = makeSkinPair((ctx, rCtx) => {
    const satGrad = ctx.createLinearGradient(0, 0, 256, 256);
    satGrad.addColorStop(0, '#5B0B21');
    satGrad.addColorStop(0.5, '#9F1D3A');
    satGrad.addColorStop(1, '#1B0D24');
    ctx.fillStyle = satGrad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255, 213, 79, 0.78)';
    ctx.lineWidth = 4;
    rCtx.strokeStyle = '#181818';
    rCtx.lineWidth = 6;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(128, 128, 52 + i * 26, 22 + i * 10, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      rCtx.beginPath();
      rCtx.ellipse(128, 128, 52 + i * 26, 22 + i * 10, -0.35, 0, Math.PI * 2);
      rCtx.stroke();
    }
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#FFD54F' : '#FFFFFF';
      ctx.fillRect(pseudoNoise(i, 91) * 250, pseudoNoise(i, 97) * 250, 2.5, 2.5);
    }
  }, 23, 'rgba(255, 213, 79, 0.65)');

  // 2. Starlight (Midnight navy + sculpted gold filigree arcs + starburst compass)
  const [starlightTex, starlightRoughTex] = makeSkinPair((ctx, rCtx) => {
    const grad2 = ctx.createLinearGradient(0, 0, 256, 256);
    grad2.addColorStop(0, '#101628');
    grad2.addColorStop(0.55, '#1D2948');
    grad2.addColorStop(1, '#0A0D18');
    ctx.fillStyle = grad2;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255, 215, 100, 0.85)';
    ctx.lineWidth = 2.6;
    rCtx.strokeStyle = '#1A1A1A';
    rCtx.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      const y = 38 + i * 44;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(72, y - 24, 184, y + 24, 256, y);
      ctx.stroke();
      rCtx.beginPath();
      rCtx.moveTo(0, y);
      rCtx.bezierCurveTo(72, y - 24, 184, y + 24, 256, y);
      rCtx.stroke();
    }
    for (let i = 0; i < 54; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#FFE082' : '#FFFFFF';
      const sz = i % 6 === 0 ? 3.5 : 2;
      ctx.fillRect(pseudoNoise(i, 151) * 252, pseudoNoise(i, 157) * 252, sz, sz);
    }
  }, 37, 'rgba(255, 215, 90, 0.72)');

  // 3. Legendary Galaxy (Deep cosmic blue-violet + golden constellations)
  const [galaxyTex, galaxyRoughTex] = makeSkinPair((ctx, rCtx) => {
    const galGrad = ctx.createLinearGradient(0, 0, 256, 256);
    galGrad.addColorStop(0, '#121830');
    galGrad.addColorStop(0.5, '#3A1C70');
    galGrad.addColorStop(1, '#181622');
    ctx.fillStyle = galGrad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255, 213, 79, 0.62)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(pseudoNoise(i, 101) * 256, pseudoNoise(i, 103) * 256);
      ctx.lineTo(pseudoNoise(i + 1, 107) * 256, pseudoNoise(i + 1, 109) * 256);
      ctx.stroke();
    }
    for (let i = 0; i < 68; i++) {
      ctx.fillStyle = i % 4 === 0 ? '#FFD54F' : i % 2 === 0 ? '#74B9FF' : '#FFFFFF';
      const sz = i % 5 === 0 ? 3.5 : 2;
      ctx.fillRect(pseudoNoise(i, 113) * 252, pseudoNoise(i, 127) * 252, sz, sz);
    }
    rCtx.fillStyle = '#282828';
    rCtx.fillRect(20, 40, 216, 176);
  }, 47, 'rgba(116, 185, 255, 0.6)');

  // 4. Epic Nebula (Violet energy waves + dark carbon base)
  const [nebulaTex, nebulaRoughTex] = makeSkinPair((ctx, rCtx) => {
    ctx.fillStyle = '#201036';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(192, 132, 252, 0.42)' : 'rgba(56, 189, 248, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 256; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.04 + y * 0.05) * 10);
      }
      ctx.lineTo(256, y + 6);
      ctx.lineTo(0, y + 6);
      ctx.closePath();
      ctx.fill();
    }
    rCtx.fillStyle = '#323232';
    rCtx.fillRect(0, 60, 256, 136);
  }, 59, 'rgba(192, 132, 252, 0.65)');

  // 5. Uncommon Emerald (Anodized diagonal emerald alloy + satin carbon stripes + hex traces)
  const [emeraldTex, emeraldRoughTex] = makeSkinPair((ctx, rCtx) => {
    const eGrad = ctx.createLinearGradient(0, 0, 256, 256);
    eGrad.addColorStop(0, '#0D3B28');
    eGrad.addColorStop(0.5, '#1EAE60');
    eGrad.addColorStop(1, '#092B1D');
    ctx.fillStyle = eGrad;
    ctx.fillRect(0, 0, 256, 256);
    // Crisp diagonal brushed alloy bands
    ctx.fillStyle = 'rgba(85, 239, 196, 0.24)';
    rCtx.fillStyle = '#242424';
    for (let i = -128; i < 384; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 20, 0);
      ctx.lineTo(i + 132, 256);
      ctx.lineTo(i + 112, 256);
      ctx.closePath();
      ctx.fill();
      rCtx.beginPath();
      rCtx.moveTo(i, 0);
      rCtx.lineTo(i + 20, 0);
      rCtx.lineTo(i + 132, 256);
      rCtx.lineTo(i + 112, 256);
      rCtx.closePath();
      rCtx.fill();
    }
    // Fine metallic trace lines
    ctx.strokeStyle = 'rgba(180, 255, 220, 0.52)';
    ctx.lineWidth = 1.6;
    for (let y = 32; y < 256; y += 56) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(96, y);
      ctx.lineTo(124, y + 18);
      ctx.lineTo(256, y + 18);
      ctx.stroke();
    }
  }, 71, 'rgba(120, 255, 200, 0.55)');

  // 6. Crimson Flame (Carbon-black undercoat + crimson racing stripes & ember flecks)
  const [crimsonTex, crimsonRoughTex] = makeSkinPair((ctx, rCtx) => {
    const grad2 = ctx.createLinearGradient(0, 0, 256, 256);
    grad2.addColorStop(0, '#4B0D14');
    grad2.addColorStop(0.5, '#A31621');
    grad2.addColorStop(1, '#26080C');
    ctx.fillStyle = grad2;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(255, 118, 117, 0.35)';
    for (let i = -128; i < 384; i += 36) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 18, 0);
      ctx.lineTo(i + 130, 256);
      ctx.lineTo(i + 112, 256);
      ctx.closePath();
      ctx.fill();
    }
    rCtx.fillStyle = '#303030';
    rCtx.fillRect(0, 48, 256, 160);
  }, 83, 'rgba(255, 107, 107, 0.65)');

  // 7. Gold Filigree (Brushed gold base + bright mirror scroll lines)
  const [goldFiligreeTex, goldRoughTex] = makeSkinPair((ctx, rCtx) => {
    const gGrad = ctx.createLinearGradient(0, 0, 256, 256);
    gGrad.addColorStop(0, '#C79B2C');
    gGrad.addColorStop(0.5, '#F6D365');
    gGrad.addColorStop(1, '#B3871F');
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255, 251, 214, 0.72)';
    ctx.lineWidth = 3;
    rCtx.strokeStyle = '#181818';
    rCtx.lineWidth = 4;
    for (let i = -64; i < 320; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 256);
      ctx.stroke();
      rCtx.beginPath();
      rCtx.moveTo(i, 0);
      rCtx.lineTo(i + 128, 256);
      rCtx.stroke();
    }
  }, 97, 'rgba(255, 250, 220, 0.8)');

  // Seamless Animated Cosmic Nebula Texture (Mythic AWP Saturn)
  const [snC, snCtx] = makeCanvas(256, 256);
  snCtx.fillStyle = '#140624';
  snCtx.fillRect(0, 0, 256, 256);
  const puffs = [
    { x: 64, y: 64, r: 86, c0: 'rgba(192, 38, 211, 0.52)', c1: 'rgba(126, 34, 206, 0.0)' },
    { x: 192, y: 128, r: 94, c0: 'rgba(168, 85, 247, 0.48)', c1: 'rgba(88, 28, 135, 0.0)' },
    { x: 128, y: 204, r: 76, c0: 'rgba(244, 63, 94, 0.36)', c1: 'rgba(136, 19, 55, 0.0)' },
    { x: 36, y: 188, r: 64, c0: 'rgba(56, 189, 248, 0.28)', c1: 'rgba(14, 116, 144, 0.0)' },
  ];
  for (const p of puffs) {
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        const rg = snCtx.createRadialGradient(p.x + ox, p.y + oy, 4, p.x + ox, p.y + oy, p.r);
        rg.addColorStop(0, p.c0);
        rg.addColorStop(1, p.c1);
        snCtx.fillStyle = rg;
        snCtx.fillRect(0, 0, 256, 256);
      }
    }
  }
  for (let band = 0; band < 4; band++) {
    snCtx.strokeStyle = band % 2 === 0 ? 'rgba(232, 121, 249, 0.38)' : 'rgba(253, 224, 71, 0.24)';
    snCtx.lineWidth = 3 + (band % 2) * 2;
    snCtx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const a = (x / 256) * Math.PI * 2;
      const y = (((band * 64 + Math.sin(a * 2 + band) * 24 + Math.cos(a + band * 1.7) * 14) % 256) + 256) % 256;
      if (x === 0) snCtx.moveTo(x, y);
      else snCtx.lineTo(x, y);
    }
    snCtx.stroke();
  }
  for (let i = 0; i < 85; i++) {
    const sx = pseudoNoise(i, 131) * 254;
    const sy = pseudoNoise(i, 137) * 254;
    snCtx.fillStyle = i % 5 === 0 ? '#FFD54F' : i % 3 === 0 ? '#E879F9' : '#FFFFFF';
    const sz = i % 7 === 0 ? 3 : 1.8;
    snCtx.fillRect(sx, sy, sz, sz);
  }
  const saturnNebulaTex = finalizeColor(snC, 1.5, 1.5, maxAniso);

  // Engraved Constellation Armor Texture (Mythic AWP Saturn)
  const [scC, scCtx] = makeCanvas(256, 256);
  const scGrad = scCtx.createLinearGradient(0, 0, 256, 256);
  scGrad.addColorStop(0, '#2A0818');
  scGrad.addColorStop(0.5, '#4A0F28');
  scGrad.addColorStop(1, '#160922');
  scCtx.fillStyle = scGrad;
  scCtx.fillRect(0, 0, 256, 256);
  scCtx.strokeStyle = 'rgba(255, 213, 79, 0.34)';
  scCtx.lineWidth = 2;
  scCtx.beginPath();
  scCtx.moveTo(0, 48);
  scCtx.lineTo(96, 48);
  scCtx.lineTo(128, 80);
  scCtx.lineTo(256, 80);
  scCtx.moveTo(0, 196);
  scCtx.lineTo(148, 196);
  scCtx.lineTo(180, 168);
  scCtx.lineTo(256, 168);
  scCtx.stroke();
  const constellations: [number, number][][] = [
    [[24, 92], [58, 72], [92, 108], [134, 88], [166, 122], [218, 96]],
    [[36, 168], [76, 146], [116, 174], [142, 142], [192, 152]],
    [[148, 28], [184, 52], [224, 34], [240, 62]],
  ];
  for (const chain of constellations) {
    scCtx.strokeStyle = 'rgba(255, 224, 130, 0.86)';
    scCtx.lineWidth = 1.8;
    scCtx.beginPath();
    chain.forEach(([px, py], idx) => {
      if (idx === 0) scCtx.moveTo(px, py);
      else scCtx.lineTo(px, py);
    });
    scCtx.stroke();
    for (const [px, py] of chain) {
      scCtx.fillStyle = '#FFE082';
      scCtx.beginPath();
      scCtx.arc(px, py, 3.2, 0, Math.PI * 2);
      scCtx.fill();
      scCtx.strokeStyle = 'rgba(192, 132, 252, 0.8)';
      scCtx.lineWidth = 1.2;
      scCtx.beginPath();
      scCtx.arc(px, py, 6, 0, Math.PI * 2);
      scCtx.stroke();
    }
  }
  const saturnConstellationTex = finalizeColor(scC, 1, 1, maxAniso);

  // 8. Dragon Scale + Molten Lava Cracks (Mythic M4A1-S Ember Dragon)
  const [dragonTex, dragonRoughTex] = makeSkinPair((ctx, rCtx) => {
    const dGrad = ctx.createLinearGradient(0, 0, 256, 256);
    dGrad.addColorStop(0, '#1C0503');
    dGrad.addColorStop(0.5, '#3F0E07');
    dGrad.addColorStop(1, '#120302');
    ctx.fillStyle = dGrad;
    ctx.fillRect(0, 0, 256, 256);
    // Overlapping obsidian dragon scales
    for (let row = 0; row < 10; row++) {
      const y = row * 26;
      const ox = (row % 2) * 14;
      for (let col = -1; col < 10; col++) {
        const x = col * 28 + ox;
        ctx.fillStyle = row % 2 === 0 ? '#280A06' : '#330D08';
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI, false);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 110, 40, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        rCtx.fillStyle = '#383838';
        rCtx.beginPath();
        rCtx.arc(x, y, 12, 0, Math.PI, false);
        rCtx.fill();
      }
    }
    // Glowing molten magma veins
    ctx.strokeStyle = '#FF5722';
    ctx.lineWidth = 3.5;
    rCtx.strokeStyle = '#141414';
    rCtx.lineWidth = 4;
    const cracks: [number, number][][] = [
      [[0, 40], [56, 62], [110, 48], [176, 86], [256, 70]],
      [[0, 148], [68, 126], [134, 162], [198, 138], [256, 174]],
      [[38, 0], [56, 62], [44, 120], [68, 198], [92, 256]],
      [[182, 0], [176, 86], [198, 138], [186, 212], [204, 256]],
    ];
    for (const path of cracks) {
      ctx.beginPath();
      rCtx.beginPath();
      path.forEach(([px, py], i) => {
        if (i === 0) {
          ctx.moveTo(px, py);
          rCtx.moveTo(px, py);
        } else {
          ctx.lineTo(px, py);
          rCtx.lineTo(px, py);
        }
      });
      ctx.stroke();
      rCtx.stroke();
      ctx.strokeStyle = '#FFD54F';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = '#FF5722';
      ctx.lineWidth = 3.5;
    }
  }, 103, 'rgba(255, 165, 70, 0.72)');

  // 9. Phoenix Gold-Red Feathers (Legendary Deagle Phoenix)
  const [phoenixTex, phoenixRoughTex] = makeSkinPair((ctx, rCtx) => {
    const pGrad = ctx.createLinearGradient(0, 0, 256, 256);
    pGrad.addColorStop(0, '#4E0E06');
    pGrad.addColorStop(0.5, '#9A220B');
    pGrad.addColorStop(1, '#2D0904');
    ctx.fillStyle = pGrad;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = -32; i < 288; i += 24) {
      ctx.strokeStyle = i % 48 === 0 ? '#FFD54F' : '#FF7043';
      ctx.lineWidth = i % 48 === 0 ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.quadraticCurveTo(i + 48, 128, i - 16, 256);
      ctx.stroke();
      rCtx.strokeStyle = '#202020';
      rCtx.lineWidth = 3;
      rCtx.beginPath();
      rCtx.moveTo(i, 0);
      rCtx.quadraticCurveTo(i + 48, 128, i - 16, 256);
      rCtx.stroke();
    }
  }, 113, 'rgba(255, 213, 79, 0.85)');

  // 10. Magma Obsidian Blade (Legendary Katana Magma)
  const [magmaTex, magmaRoughTex] = makeSkinPair((ctx, rCtx) => {
    ctx.fillStyle = '#141111';
    ctx.fillRect(0, 0, 256, 256);
    const veins: [number, number][][] = [
      [[0, 200], [64, 178], [120, 194], [190, 148], [256, 160]],
      [[0, 96], [84, 118], [148, 72], [218, 96], [256, 68]],
      [[90, 0], [84, 118], [120, 194], [134, 256]],
    ];
    for (const v of veins) {
      ctx.strokeStyle = '#FF3D00';
      ctx.lineWidth = 6;
      ctx.beginPath();
      v.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
      ctx.strokeStyle = '#FFB74D';
      ctx.lineWidth = 2;
      ctx.stroke();
      rCtx.strokeStyle = '#101010';
      rCtx.lineWidth = 5;
      rCtx.beginPath();
      v.forEach(([px, py], i) => (i === 0 ? rCtx.moveTo(px, py) : rCtx.lineTo(px, py)));
      rCtx.stroke();
    }
  }, 127, 'rgba(255, 112, 67, 0.8)');

  // 11. Flowing Volcanic Lava (Epic AK-47 Lava & Fire Smoke)
  const [lavaTex, lavaRoughTex] = makeSkinPair((ctx, rCtx) => {
    ctx.fillStyle = '#250805';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      const lGrad = ctx.createLinearGradient(0, y, 256, y + 32);
      lGrad.addColorStop(0, '#BF360C');
      lGrad.addColorStop(0.5, '#FF6D00');
      lGrad.addColorStop(1, '#3E0D08');
      ctx.fillStyle = lGrad;
      ctx.beginPath();
      ctx.moveTo(0, y + 8);
      for (let x = 0; x <= 256; x += 32) {
        ctx.lineTo(x, y + 10 + Math.sin(x * 0.05 + y) * 9);
      }
      ctx.lineTo(256, y + 26);
      ctx.lineTo(0, y + 26);
      ctx.closePath();
      ctx.fill();
      rCtx.fillStyle = '#282828';
      rCtx.fillRect(0, y + 8, 256, 14);
    }
  }, 137, 'rgba(255, 159, 67, 0.68)');

  // 12. Charcoal Ember (Uncommon MP7, Glock-18, Charm, Spray)
  const [emberTex, emberRoughTex] = makeSkinPair((ctx, rCtx) => {
    const emGrad = ctx.createLinearGradient(0, 0, 256, 256);
    emGrad.addColorStop(0, '#2B1109');
    emGrad.addColorStop(0.5, '#5E1E0F');
    emGrad.addColorStop(1, '#1A0B07');
    ctx.fillStyle = emGrad;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 48; i++) {
      const ex = pseudoNoise(i, 401) * 256;
      const ey = pseudoNoise(i, 409) * 256;
      const r = 1.5 + pseudoNoise(i, 419) * 3.5;
      ctx.fillStyle = i % 3 === 0 ? '#FFD54F' : '#FF7043';
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, Math.PI * 2);
      ctx.fill();
      rCtx.fillStyle = '#242424';
      rCtx.beginPath();
      rCtx.arc(ex, ey, r, 0, Math.PI * 2);
      rCtx.fill();
    }
  }, 149, 'rgba(255, 159, 67, 0.5)');

  const skinTextures = {
    solid: solidTex,
    saturn: saturnTex,
    starlight: starlightTex,
    galaxy: galaxyTex,
    nebula: nebulaTex,
    emerald: emeraldTex,
    crimson: crimsonTex,
    gold: goldFiligreeTex,
    dragon: dragonTex,
    phoenix: phoenixTex,
    magma: magmaTex,
    lava: lavaTex,
    ember: emberTex,
  };
  const skinRoughTextures = {
    solid: solidRoughTex,
    saturn: saturnRoughTex,
    starlight: starlightRoughTex,
    galaxy: galaxyRoughTex,
    nebula: nebulaRoughTex,
    emerald: emeraldRoughTex,
    crimson: crimsonRoughTex,
    gold: goldRoughTex,
    dragon: dragonRoughTex,
    phoenix: phoenixRoughTex,
    magma: magmaRoughTex,
    lava: lavaRoughTex,
    ember: emberRoughTex,
  };

  // ==================== KARVANSARA DESERT ARCHITECTURE TEXTURES ====================
  // 1. Desert Sandstone Ashlar Masonry + Normal Map
  const [ksC, ksCtx] = makeCanvas(256, 256);
  const [ksH, ksHCtx] = makeCanvas(256, 256);
  ksCtx.fillStyle = '#CFA268';
  ksCtx.fillRect(0, 0, 256, 256);
  ksHCtx.fillStyle = '#909090';
  ksHCtx.fillRect(0, 0, 256, 256);
  const rowH = 32;
  for (let row = 0; row < 8; row++) {
    const y = row * rowH;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const n = pseudoNoise(col + row * 7, row);
      const r = Math.round(202 + n * 28);
      const g = Math.round(154 + n * 26);
      const b = Math.round(98 + n * 22);
      ksCtx.fillStyle = `rgb(${r},${g},${b})`;
      ksCtx.fillRect(x + 2, y + 2, 60, rowH - 4);
      const hv = Math.round(145 + n * 48);
      ksHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      ksHCtx.fillRect(x + 2, y + 2, 60, rowH - 4);
    }
    ksCtx.fillStyle = 'rgba(92, 58, 28, 0.36)';
    ksCtx.fillRect(0, y, 256, 2);
    ksHCtx.fillStyle = '#383838';
    ksHCtx.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 420; i++) {
    const px = pseudoNoise(i, 211) * 256;
    const py = pseudoNoise(i, 223) * 256;
    ksCtx.fillStyle = i % 3 === 0 ? 'rgba(255,232,190,0.18)' : 'rgba(110,72,38,0.14)';
    ksCtx.fillRect(px, py, 3, 2);
  }
  const kvSandstoneTex = finalizeColor(ksC, 3, 2, maxAniso);
  const kvSandstoneNormalTex = heightCanvasToNormal(ksH, 2.1, 3, 2, maxAniso);

  // 2. Desert Flagstone & Wind-Swept Sand Floor
  const [kfC, kfCtx] = makeCanvas(256, 256);
  kfCtx.fillStyle = '#DFB87E';
  kfCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const n = pseudoNoise(x * 0.1, y * 0.1);
      kfCtx.fillStyle = n > 0.5 ? '#E5C38D' : '#D5AB71';
      kfCtx.fillRect(x + 2, y + 2, 60, 60);
      kfCtx.strokeStyle = 'rgba(110, 74, 38, 0.25)';
      kfCtx.lineWidth = 2;
      kfCtx.strokeRect(x + 2, y + 2, 60, 60);
    }
  }
  // Subtle diagonal sand drift streaks
  kfCtx.fillStyle = 'rgba(250, 225, 178, 0.22)';
  for (let i = 0; i < 14; i++) {
    const sy = pseudoNoise(i, 301) * 256;
    kfCtx.fillRect(0, sy, 256, 5);
  }
  const kvFloorStoneTex = finalizeColor(kfC, 14, 14, maxAniso);

  // 3. Glazed Persian Turquoise & Cobalt Mosaic Tilework
  const [ktC, ktCtx] = makeCanvas(256, 256);
  ktCtx.fillStyle = '#0F4C5C';
  ktCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const cx = x + 32;
      const cy = y + 32;
      ktCtx.fillStyle = '#1E88A8';
      ktCtx.fillRect(x + 3, y + 3, 58, 58);
      // 8-point Persian geometric star
      ktCtx.save();
      ktCtx.translate(cx, cy);
      ktCtx.fillStyle = '#F6C25B';
      ktCtx.fillRect(-16, -16, 32, 32);
      ktCtx.rotate(Math.PI / 4);
      ktCtx.fillStyle = '#38D9D2';
      ktCtx.fillRect(-16, -16, 32, 32);
      ktCtx.restore();
      ktCtx.fillStyle = '#1B3A6B';
      ktCtx.beginPath();
      ktCtx.arc(cx, cy, 7, 0, Math.PI * 2);
      ktCtx.fill();
      ktCtx.strokeStyle = '#FFF3D1';
      ktCtx.lineWidth = 2;
      ktCtx.strokeRect(x + 3, y + 3, 58, 58);
    }
  }
  const kvPersianTileTex = finalizeColor(ktC, 2, 1, maxAniso);

  // 4. Carved Cedar Wooden Caravanserai Door with Brass Studs
  const [kdC, kdCtx] = makeCanvas(128, 256);
  kdCtx.fillStyle = '#5B3318';
  kdCtx.fillRect(0, 0, 128, 256);
  for (let x = 0; x < 128; x += 16) {
    kdCtx.fillStyle = x % 32 === 0 ? '#693C1E' : '#512B12';
    kdCtx.fillRect(x, 0, 14, 256);
    kdCtx.fillStyle = '#2B1508';
    kdCtx.fillRect(x + 14, 0, 2, 256);
  }
  // Carved recessed rectangular panels + brass crossbands & studs
  kdCtx.strokeStyle = '#331A0A';
  kdCtx.lineWidth = 4;
  kdCtx.strokeRect(14, 18, 100, 96);
  kdCtx.strokeRect(14, 134, 100, 102);
  kdCtx.fillStyle = '#C9983A';
  kdCtx.fillRect(6, 54, 116, 10);
  kdCtx.fillRect(6, 186, 116, 10);
  for (let bx = 16; bx < 120; bx += 22) {
    kdCtx.beginPath();
    kdCtx.arc(bx, 59, 3, 0, Math.PI * 2);
    kdCtx.arc(bx, 191, 3, 0, Math.PI * 2);
    kdCtx.fill();
  }
  const kvCarvedDoorTex = finalizeColor(kdC, 1, 1, maxAniso);

  // 5. Bazaar Striped Awning Cloth (Crimson, Saffron & Cream)
  const [kaC, kaCtx] = makeCanvas(128, 128);
  const awningColors = ['#C0392B', '#FFF0D6', '#E69F28', '#FFF0D6'];
  for (let x = 0; x < 128; x += 16) {
    kaCtx.fillStyle = awningColors[(x / 16) % awningColors.length];
    kaCtx.fillRect(x, 0, 16, 128);
  }
  kaCtx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < 128; y += 8) {
    kaCtx.fillRect(0, y, 128, 2);
  }
  const kvAwningTex = finalizeColor(kaC, 2, 1, maxAniso);

  return {
    toonGradient,
    floorTex,
    containerTex,
    crateTex,
    stuccoTex,
    rampTex,
    wallTex,
    bridgeTex,
    envConcreteNormalTex,
    envCorrugatedNormalTex,
    envStuccoNormalTex,
    envSandFloorTex,
    envIndustrialFloorTex,
    contactShadowTex,
    muzzleFlashTex,
    cartoonBurstTex,
    gunMetalTex,
    gunMetalNormalTex,
    metalRoughTex,
    polymerTex,
    polymerBumpTex,
    woodGrainTex,
    woodNormalTex,
    brassTex,
    chromeTex,
    gripTapeTex,
    gloveFabricTex,
    gloveNormalTex,
    saturnNebulaTex,
    saturnConstellationTex,
    kvSandstoneTex,
    kvSandstoneNormalTex,
    kvFloorStoneTex,
    kvPersianTileTex,
    kvCarvedDoorTex,
    kvAwningTex,
    skinTextures,
    skinRoughTextures,
    dispose: () => {
      toonGradient.dispose();
      floorTex.dispose();
      containerTex.dispose();
      crateTex.dispose();
      stuccoTex.dispose();
      rampTex.dispose();
      wallTex.dispose();
      bridgeTex.dispose();
      envConcreteNormalTex.dispose();
      envCorrugatedNormalTex.dispose();
      envStuccoNormalTex.dispose();
      envSandFloorTex.dispose();
      envIndustrialFloorTex.dispose();
      contactShadowTex.dispose();
      muzzleFlashTex.dispose();
      cartoonBurstTex.dispose();
      gunMetalTex.dispose();
      gunMetalNormalTex.dispose();
      metalRoughTex.dispose();
      polymerTex.dispose();
      polymerBumpTex.dispose();
      woodGrainTex.dispose();
      woodNormalTex.dispose();
      brassTex.dispose();
      chromeTex.dispose();
      gripTapeTex.dispose();
      gloveFabricTex.dispose();
      gloveNormalTex.dispose();
      saturnNebulaTex.dispose();
      saturnConstellationTex.dispose();
      kvSandstoneTex.dispose();
      kvSandstoneNormalTex.dispose();
      kvFloorStoneTex.dispose();
      kvPersianTileTex.dispose();
      kvCarvedDoorTex.dispose();
      kvAwningTex.dispose();
      Object.values(skinTextures).forEach((t) => t.dispose());
      Object.values(skinRoughTextures).forEach((t) => t.dispose());
    },
  };
}
