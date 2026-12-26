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
  gunMetalTex: THREE.CanvasTexture;
  woodGrainTex: THREE.CanvasTexture;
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

  // Sunlit harbor concrete pavers (warm sandstone + subtle grid & cartoon wear marks)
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

  // Corrugated shipping container texture (multiplied by material.color)
  const [coC, coCtx] = makeCanvas(256, 128);
  coCtx.fillStyle = '#FFFFFF';
  coCtx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 16) {
    coCtx.fillStyle = '#E0E0E0';
    coCtx.fillRect(x, 8, 7, 112);
    coCtx.fillStyle = '#B8B8B8';
    coCtx.fillRect(x + 7, 8, 2, 112);
  }
  // Top & bottom frames
  coCtx.fillStyle = '#DCDCDC';
  coCtx.fillRect(0, 0, 256, 10);
  coCtx.fillRect(0, 118, 256, 10);
  coCtx.strokeStyle = '#1A1820';
  coCtx.lineWidth = 5;
  coCtx.strokeRect(2.5, 2.5, 251, 123);
  // Subtle stencil badge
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
  // Horizontal planks
  crCtx.strokeStyle = '#1A1820';
  crCtx.lineWidth = 3;
  [44, 64, 84].forEach((y) => {
    crCtx.beginPath();
    crCtx.moveTo(16, y);
    crCtx.lineTo(112, y);
    crCtx.stroke();
  });
  // Diagonal brace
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

  // Warm stucco concrete building facade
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
  stCtx.stroke();
  // Rivets/panel lines
  stCtx.beginPath();
  stCtx.moveTo(64, 0);
  stCtx.lineTo(64, 92);
  stCtx.stroke();
  const stuccoTex = finalizeColor(stC, 2, 1, maxAniso);

  // Ramp hazard chevron surface (guides player eye upward!)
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

  // Perimeter seawall concrete blocks with blue/yellow harbor stripe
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
  const star = (outer: number, inner: number, pts: number, fill: string, stroke?: string) => {
    mCtx.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / pts;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) mCtx.moveTo(px, py);
      else mCtx.lineTo(px, py);
    }
    mCtx.closePath();
    mCtx.fillStyle = fill;
    mCtx.fill();
    if (stroke) {
      mCtx.strokeStyle = stroke;
      mCtx.lineWidth = 4;
      mCtx.stroke();
    }
  };
  star(58, 22, 9, '#FF7043', '#1A1820');
  star(42, 16, 9, '#FFD54F');
  star(22, 9, 6, '#FFFFFF');
  const muzzleFlashTex = new THREE.CanvasTexture(mC);
  muzzleFlashTex.colorSpace = THREE.SRGBColorSpace;

  // Brushed gunmetal steel micro-grain texture
  const [gmC, gmCtx] = makeCanvas(128, 128);
  gmCtx.fillStyle = '#D8DDE2';
  gmCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    const shade = 200 + Math.floor(Math.random() * 40);
    gmCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    gmCtx.fillRect(0, y, 128, 1);
  }
  const gunMetalTex = finalizeColor(gmC, 2, 1, maxAniso);

  // Warm oiled walnut wood grain texture for AK-47, Sawed-Off, R8, Berettas
  const [wgC, wgCtx] = makeCanvas(128, 128);
  wgCtx.fillStyle = '#A86234';
  wgCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 3) {
    const d = Math.sin(y * 0.22) * 18;
    wgCtx.fillStyle = y % 6 === 0 ? 'rgba(65, 30, 12, 0.28)' : 'rgba(218, 152, 92, 0.22)';
    wgCtx.fillRect(0, y + (d > 0 ? 1 : 0), 128, 2);
  }
  const woodGrainTex = finalizeColor(wgC, 2, 1, maxAniso);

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
    gunMetalTex,
    woodGrainTex,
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
      gunMetalTex.dispose();
      woodGrainTex.dispose();
    },
  };
}
