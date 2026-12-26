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
  contactShadowTex: THREE.CanvasTexture;
  muzzleFlashTex: THREE.CanvasTexture;
  cartoonBurstTex: THREE.CanvasTexture;
  gunMetalTex: THREE.CanvasTexture;
  metalRoughTex: THREE.CanvasTexture;
  polymerTex: THREE.CanvasTexture;
  polymerBumpTex: THREE.CanvasTexture;
  woodGrainTex: THREE.CanvasTexture;
  brassTex: THREE.CanvasTexture;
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

  // Sunlit harbor concrete pavers
  const [fC, fCtx] = makeCanvas(256, 256);
  fCtx.fillStyle = '#E8D5B0';
  fCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      fCtx.fillStyle = ((x + y) / 64) % 2 === 0 ? '#EBDAB7' : '#DFC9A0';
      fCtx.fillRect(x + 2, y + 2, 60, 60);
      fCtx.strokeStyle = 'rgba(26, 24, 32, 0.24)';
      fCtx.lineWidth = 3;
      fCtx.strokeRect(x + 1.5, y + 1.5, 61, 61);
    }
  }
  fCtx.fillStyle = 'rgba(255,255,255,0.22)';
  fCtx.fillRect(24, 24, 20, 8);
  fCtx.fillRect(156, 148, 28, 10);
  const floorTex = finalizeColor(fC, 12, 12, maxAniso);

  // Corrugated shipping container texture
  const [coC, coCtx] = makeCanvas(256, 128);
  coCtx.fillStyle = '#FFFFFF';
  coCtx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 16) {
    coCtx.fillStyle = '#E0E0E0';
    coCtx.fillRect(x, 8, 7, 112);
    coCtx.fillStyle = '#B8B8B8';
    coCtx.fillRect(x + 7, 8, 2, 112);
  }
  coCtx.fillStyle = '#DCDCDC';
  coCtx.fillRect(0, 0, 256, 10);
  coCtx.fillRect(0, 118, 256, 10);
  coCtx.strokeStyle = '#1A1820';
  coCtx.lineWidth = 5;
  coCtx.strokeRect(2.5, 2.5, 251, 123);
  coCtx.fillStyle = 'rgba(26,24,32,0.28)';
  coCtx.fillRect(20, 22, 42, 12);
  coCtx.fillRect(20, 38, 28, 6);
  const containerTex = finalizeColor(coC, 1, 1, maxAniso);

  // Wooden cartoon cargo crate
  const [crC, crCtx] = makeCanvas(128, 128);
  crCtx.fillStyle = '#F2993D';
  crCtx.fillRect(0, 0, 128, 128);
  crCtx.fillStyle = '#DC7B24';
  crCtx.fillRect(14, 14, 100, 100);
  crCtx.strokeStyle = '#1A1820';
  crCtx.lineWidth = 6;
  crCtx.strokeRect(3, 3, 122, 122);
  crCtx.strokeRect(16, 16, 96, 96);
  crCtx.strokeStyle = '#1A1820';
  crCtx.lineWidth = 3;
  [44, 64, 84].forEach((y) => {
    crCtx.beginPath();
    crCtx.moveTo(16, y);
    crCtx.lineTo(112, y);
    crCtx.stroke();
  });
  crCtx.strokeStyle = '#FAB95B';
  crCtx.lineWidth = 10;
  crCtx.beginPath();
  crCtx.moveTo(20, 20);
  crCtx.lineTo(108, 108);
  crCtx.stroke();
  crCtx.strokeStyle = '#1A1820';
  crCtx.lineWidth = 3;
  crCtx.beginPath();
  crCtx.moveTo(24, 16);
  crCtx.lineTo(112, 104);
  crCtx.moveTo(16, 24);
  crCtx.lineTo(104, 112);
  crCtx.stroke();
  const crateTex = finalizeColor(crC, 1, 1, maxAniso);

  // Stucco concrete facade
  const [stC, stCtx] = makeCanvas(128, 128);
  stCtx.fillStyle = '#FFFFFF';
  stCtx.fillRect(0, 0, 128, 128);
  stCtx.fillStyle = '#EBEBEB';
  stCtx.fillRect(0, 92, 128, 36);
  stCtx.strokeStyle = 'rgba(26,24,32,0.22)';
  stCtx.lineWidth = 3;
  stCtx.strokeRect(2, 2, 124, 124);
  stCtx.beginPath();
  stCtx.moveTo(0, 92);
  stCtx.lineTo(128, 92);
  stCtx.moveTo(64, 0);
  stCtx.lineTo(64, 92);
  stCtx.stroke();
  const stuccoTex = finalizeColor(stC, 2, 1, maxAniso);

  // Ramp hazard chevron surface
  const [rC, rCtx] = makeCanvas(128, 128);
  rCtx.fillStyle = '#3B4A59';
  rCtx.fillRect(0, 0, 128, 128);
  rCtx.fillStyle = '#FFD13B';
  for (let y = -16; y < 144; y += 36) {
    rCtx.fillRect(0, y, 16, 22);
    rCtx.fillRect(112, y, 16, 22);
    rCtx.fillStyle = '#5B7083';
    rCtx.beginPath();
    rCtx.moveTo(32, y + 18);
    rCtx.lineTo(64, y);
    rCtx.lineTo(96, y + 18);
    rCtx.lineTo(96, y + 28);
    rCtx.lineTo(64, y + 10);
    rCtx.lineTo(32, y + 28);
    rCtx.closePath();
    rCtx.fill();
    rCtx.fillStyle = '#FFD13B';
  }
  const rampTex = finalizeColor(rC, 1, 2, maxAniso);

  // Seawall concrete blocks
  const [wC, wCtx] = makeCanvas(256, 128);
  wCtx.fillStyle = '#E6D5B8';
  wCtx.fillRect(0, 0, 256, 128);
  wCtx.fillStyle = '#2EC4B6';
  wCtx.fillRect(0, 88, 256, 18);
  wCtx.fillStyle = '#FFD13B';
  wCtx.fillRect(0, 106, 256, 10);
  wCtx.strokeStyle = '#1A1820';
  wCtx.lineWidth = 4;
  wCtx.strokeRect(2, 2, 124, 124);
  wCtx.strokeRect(130, 2, 124, 124);
  const wallTex = finalizeColor(wC, 6, 1, maxAniso);

  // Steel diamond-plate bridge deck
  const [bC, bCtx] = makeCanvas(128, 128);
  bCtx.fillStyle = '#4B6584';
  bCtx.fillRect(0, 0, 128, 128);
  bCtx.strokeStyle = '#1A1820';
  bCtx.lineWidth = 3;
  bCtx.strokeRect(2, 2, 124, 124);
  bCtx.fillStyle = '#778CA3';
  for (let y = 16; y < 128; y += 32) {
    for (let x = 16; x < 128; x += 32) {
      bCtx.fillRect(x - 5, y - 2, 10, 4);
    }
  }
  const bridgeTex = finalizeColor(bC, 2, 1, maxAniso);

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

  // Phase 5: Cartoon kill impact starburst ring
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

  // Phase 2 PBR: Brushed blued gunmetal steel with subtle edge wear & micro-scratches
  const [gmC, gmCtx] = makeCanvas(256, 256);
  gmCtx.fillStyle = '#D4DAE0';
  gmCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = 198 + Math.floor(pseudoNoise(y, 3) * 38);
    gmCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    gmCtx.fillRect(0, y, 256, 1.5);
  }
  // Fine edge wear streaks
  for (let k = 0; k < 28; k++) {
    const sx = pseudoNoise(k, 11) * 256;
    const sy = pseudoNoise(k, 19) * 256;
    const len = 14 + pseudoNoise(k, 23) * 36;
    gmCtx.strokeStyle = `rgba(248, 252, 255, ${0.18 + pseudoNoise(k, 31) * 0.22})`;
    gmCtx.lineWidth = 1;
    gmCtx.beginPath();
    gmCtx.moveTo(sx, sy);
    gmCtx.lineTo(sx + len, sy + (pseudoNoise(k, 7) - 0.5) * 4);
    gmCtx.stroke();
  }
  // Engraved panel seam lines
  gmCtx.strokeStyle = 'rgba(20, 26, 34, 0.22)';
  gmCtx.lineWidth = 2;
  gmCtx.beginPath();
  gmCtx.moveTo(0, 128);
  gmCtx.lineTo(256, 128);
  gmCtx.stroke();
  const gunMetalTex = finalizeColor(gmC, 2, 1, maxAniso);

  // Linear roughness variation map for metals (brighter = rougher worn pockets, darker = polished edges)
  const [mrC, mrCtx] = makeCanvas(128, 128);
  mrCtx.fillStyle = '#5C5C5C';
  mrCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    const v = 64 + Math.floor(pseudoNoise(y, 41) * 90);
    mrCtx.fillStyle = `rgb(${v},${v},${v})`;
    mrCtx.fillRect(0, y, 128, 2);
  }
  for (let k = 0; k < 18; k++) {
    const x = pseudoNoise(k, 53) * 128;
    const y = pseudoNoise(k, 59) * 128;
    mrCtx.fillStyle = 'rgba(200,200,200,0.35)';
    mrCtx.fillRect(x, y, 10 + pseudoNoise(k, 61) * 16, 4);
  }
  const metalRoughTex = finalizeLinear(mrC, 2, 1, maxAniso);

  // Matte stippled polymer texture (tactile diamond checkering for grips & frames!)
  const [pmC, pmCtx] = makeCanvas(128, 128);
  pmCtx.fillStyle = '#C8CED4';
  pmCtx.fillRect(0, 0, 128, 128);
  const [pbC, pbCtx] = makeCanvas(128, 128);
  pbCtx.fillStyle = '#606060';
  pbCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    for (let x = 0; x < 128; x += 6) {
      const off = (y / 6) % 2 === 0 ? 0 : 3;
      const shade = 175 + Math.floor(pseudoNoise(x, y) * 35);
      pmCtx.fillStyle = `rgb(${shade},${shade + 1},${shade + 3})`;
      pmCtx.fillRect(x + off, y, 3, 3);
      pbCtx.fillStyle = '#DCDCDC';
      pbCtx.fillRect(x + off, y, 3, 3);
    }
  }
  const polymerTex = finalizeColor(pmC, 3, 3, maxAniso);
  const polymerBumpTex = finalizeLinear(pbC, 3, 3, maxAniso);

  // Rich oiled walnut wood grain texture for AK-47, Sawed-Off, R8, Berettas
  const [wgC, wgCtx] = makeCanvas(256, 256);
  wgCtx.fillStyle = '#9C582B';
  wgCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.14) * 14 + Math.cos(y * 0.05) * 8;
    const tone = pseudoNoise(y, 73);
    wgCtx.fillStyle = tone > 0.55 ? 'rgba(62, 28, 10, 0.34)' : tone < 0.25 ? 'rgba(218, 146, 82, 0.28)' : 'rgba(130, 70, 32, 0.2)';
    wgCtx.fillRect(0, (y + Math.round(wave * 0.2) + 256) % 256, 256, 2);
  }
  // Subtle wood knot ring
  wgCtx.strokeStyle = 'rgba(54, 24, 8, 0.36)';
  wgCtx.lineWidth = 2;
  wgCtx.beginPath();
  wgCtx.ellipse(160, 128, 28, 12, 0.15, 0, Math.PI * 2);
  wgCtx.stroke();
  wgCtx.beginPath();
  wgCtx.ellipse(160, 128, 14, 6, 0.15, 0, Math.PI * 2);
  wgCtx.stroke();
  const woodGrainTex = finalizeColor(wgC, 2, 1, maxAniso);

  // Warm brushed brass texture for shells, M249/Negev belts, accents
  const [brC, brCtx] = makeCanvas(128, 128);
  brCtx.fillStyle = '#E0B954';
  brCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    const v = Math.floor(pseudoNoise(y, 89) * 32);
    brCtx.fillStyle = `rgb(${215 + v * 0.8}, ${172 + v * 0.7}, ${74 + v * 0.5})`;
    brCtx.fillRect(0, y, 128, 1.5);
  }
  const brassTex = finalizeColor(brC, 2, 1, maxAniso);

  return {
    toonGradient,
    floorTex,
    containerTex,
    crateTex,
    stuccoTex,
    rampTex,
    wallTex,
    bridgeTex,
    contactShadowTex,
    muzzleFlashTex,
    cartoonBurstTex,
    gunMetalTex,
    metalRoughTex,
    polymerTex,
    polymerBumpTex,
    woodGrainTex,
    brassTex,
    dispose: () => {
      toonGradient.dispose();
      floorTex.dispose();
      containerTex.dispose();
      crateTex.dispose();
      stuccoTex.dispose();
      rampTex.dispose();
      wallTex.dispose();
      bridgeTex.dispose();
      contactShadowTex.dispose();
      muzzleFlashTex.dispose();
      cartoonBurstTex.dispose();
      gunMetalTex.dispose();
      metalRoughTex.dispose();
      polymerTex.dispose();
      polymerBumpTex.dispose();
      woodGrainTex.dispose();
      brassTex.dispose();
    },
  };
}
