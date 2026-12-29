import * as THREE from 'three';
import { CosmeticSkinDef } from './cosmetics';
import { CachedGunFbxData, FbxMaterialRole } from './gunFbxLoader';
import { FpsTextures } from './textures';
import { beveledBoxGeo, extrudeSideProfile } from './weaponParts';

export interface SculptedSkinHandles {
  saturnRingsGroup: THREE.Group | null;
  saturnPlanetsGroup: THREE.Group | null;
  saturnSunMesh: THREE.Mesh | null;
  saturnStarsGroup: THREE.Group | null;
  galaxyCoreGroup: THREE.Group | null;
  auraDotsGroup: THREE.Group | null;
  dragonGroup: THREE.Group | null;
  dragonJawMesh: THREE.Object3D | null;
  dragonEyesMesh: THREE.Mesh | null;
  dragonGlowMats: THREE.MeshStandardMaterial[];
  emberGroup: THREE.Group | null;
  animatedNebulaTex: THREE.Texture | null;
}

interface SkinTextureBundle {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
  isAnimated: boolean;
}

const defaultMaterialCache = new Map<FbxMaterialRole, THREE.Material>();
const skinBundleCache = new Map<string, SkinTextureBundle>();
const skinRoleMaterialCache = new Map<string, THREE.Material>();

function isMobileClient(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768 || (navigator.maxTouchPoints ?? 0) > 0;
}

function hash2d(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function hexToCss(hex: number, alpha = 1): string {
  const c = new THREE.Color(hex);
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Clean original-style Quaternius materials calibrated for PBR lighting.
 * The raw FBX hex values (#050608, #111111, #1a120e) are too dark in Three.js r160+
 * linear space, so lifting them produces crisp gunmetal, polymer, walnut, and olive finishes.
 */
export function getDefaultFbxMaterial(role: FbxMaterialRole, textures: FpsTextures | null): THREE.Material {
  const cached = defaultMaterialCache.get(role);
  if (cached) return cached;

  let mat: THREE.Material;
  switch (role) {
    case 'glass':
      mat = new THREE.MeshPhysicalMaterial({
        color: 0x67d8ff,
        metalness: 0.15,
        roughness: 0.06,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.62,
        envMapIntensity: 1.6,
      });
      break;
    case 'wood':
      mat = new THREE.MeshStandardMaterial({
        color: 0x9b5a2e,
        metalness: 0.04,
        roughness: 0.56,
        map: textures?.woodGrainTex ?? null,
        normalMap: textures?.woodNormalTex ?? null,
        normalScale: new THREE.Vector2(0.35, 0.35),
        envMapIntensity: 0.9,
      });
      break;
    case 'darkWood':
      mat = new THREE.MeshStandardMaterial({
        color: 0x663a1e,
        metalness: 0.04,
        roughness: 0.62,
        map: textures?.woodGrainTex ?? null,
        normalMap: textures?.woodNormalTex ?? null,
        normalScale: new THREE.Vector2(0.35, 0.35),
        envMapIntensity: 0.85,
      });
      break;
    case 'green':
      mat = new THREE.MeshStandardMaterial({
        color: 0x4b6344,
        metalness: 0.14,
        roughness: 0.58,
        envMapIntensity: 0.95,
      });
      break;
    case 'lightMetal':
      mat = new THREE.MeshStandardMaterial({
        color: 0xc2cbd4,
        metalness: 0.86,
        roughness: 0.24,
        envMapIntensity: 1.35,
      });
      break;
    case 'metal':
      mat = new THREE.MeshStandardMaterial({
        color: 0x6d7782,
        metalness: 0.82,
        roughness: 0.3,
        envMapIntensity: 1.25,
      });
      break;
    case 'darkMetal':
      mat = new THREE.MeshStandardMaterial({
        color: 0x3b424b,
        metalness: 0.78,
        roughness: 0.36,
        envMapIntensity: 1.15,
      });
      break;
    case 'mainLight':
      mat = new THREE.MeshStandardMaterial({
        color: 0x5c6670,
        metalness: 0.62,
        roughness: 0.38,
        envMapIntensity: 1.1,
      });
      break;
    case 'main':
      mat = new THREE.MeshStandardMaterial({
        color: 0x3f4750,
        metalness: 0.55,
        roughness: 0.44,
        envMapIntensity: 1.05,
      });
      break;
    case 'mainDark':
      mat = new THREE.MeshStandardMaterial({
        color: 0x2a3038,
        metalness: 0.42,
        roughness: 0.54,
        envMapIntensity: 0.95,
      });
      break;
    case 'grey':
      mat = new THREE.MeshStandardMaterial({
        color: 0x525a63,
        metalness: 0.36,
        roughness: 0.56,
        envMapIntensity: 0.95,
      });
      break;
    case 'black':
    default:
      mat = new THREE.MeshStandardMaterial({
        color: 0x252a30,
        metalness: 0.28,
        roughness: 0.62,
        envMapIntensity: 0.9,
      });
      break;
  }

  mat.userData.sharedSkin = true;
  defaultMaterialCache.set(role, mat);
  return mat;
}

/**
 * Generates crisp 512x512 layered custom canvas textures for each special skin.
 * Cached once globally and shared across all models, bots, thumbnails, and previews.
 */
function getOrCreateSkinTextureBundle(skin: CosmeticSkinDef): SkinTextureBundle | null {
  if (typeof document === 'undefined') return null;
  const key = `${skin.id}`;
  const hit = skinBundleCache.get(key);
  if (hit) return hit;

  const size = skin.tier === 'mythic' || skin.tier === 'legendary' || skin.tier === 'epic' ? 512 : 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');
  if (!ctx) return null;

  const needsEmissive =
    skin.tier === 'mythic' ||
    skin.tier === 'legendary' ||
    skin.pattern === 'lava' ||
    skin.pattern === 'magma' ||
    skin.pattern === 'dragon' ||
    skin.pattern === 'phoenix' ||
    skin.pattern === 'nebula' ||
    skin.pattern === 'galaxy' ||
    skin.pattern === 'starlight' ||
    skin.pattern === 'saturn';

  const emissiveCanvas = needsEmissive ? document.createElement('canvas') : null;
  let eCtx: CanvasRenderingContext2D | null = null;
  if (emissiveCanvas) {
    emissiveCanvas.width = size;
    emissiveCanvas.height = size;
    eCtx = emissiveCanvas.getContext('2d');
    if (eCtx) {
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, size, size);
    }
  }

  const roughCanvas = skin.tier !== 'uncommon' ? document.createElement('canvas') : null;
  let rCtx: CanvasRenderingContext2D | null = null;
  if (roughCanvas) {
    roughCanvas.width = size;
    roughCanvas.height = size;
    rCtx = roughCanvas.getContext('2d');
    if (rCtx) {
      rCtx.fillStyle = skin.tier === 'mythic' ? '#363636' : '#585858';
      rCtx.fillRect(0, 0, size, size);
    }
  }

  const p = skin.pattern;
  const prim = hexToCss(skin.primaryColor);
  const sec = hexToCss(skin.secondaryColor);
  const acc = hexToCss(skin.accentColor);
  const seed = skin.id.split('').reduce((s, ch) => s + ch.charCodeAt(0), 0);

  const paintStars = (target: CanvasRenderingContext2D, count: number, brightColor: string, altColor: string) => {
    for (let i = 0; i < count; i++) {
      const sx = hash2d(i, 1, seed) * size;
      const sy = hash2d(i, 2, seed) * size;
      const sr = hash2d(i, 3, seed) * (size * 0.0065) + 0.7;
      target.fillStyle = i % 3 === 0 ? altColor : brightColor;
      target.globalAlpha = 0.45 + hash2d(i, 4, seed) * 0.55;
      target.beginPath();
      target.arc(sx, sy, sr, 0, Math.PI * 2);
      target.fill();
      if (i % 14 === 0) {
        target.strokeStyle = brightColor;
        target.lineWidth = 1;
        target.beginPath();
        target.moveTo(sx - sr * 4, sy);
        target.lineTo(sx + sr * 4, sy);
        target.moveTo(sx, sy - sr * 4);
        target.lineTo(sx, sy + sr * 4);
        target.stroke();
      }
    }
    target.globalAlpha = 1;
  };

  if (p === 'saturn') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#120726');
    g.addColorStop(0.32, '#3d1066');
    g.addColorStop(0.6, '#6b1048');
    g.addColorStop(0.85, '#1d0c3a');
    g.addColorStop(1, '#090314');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Rich swirling cosmic nebula clouds
    for (let i = 0; i < 18; i++) {
      const cx = hash2d(i, 10, seed) * size;
      const cy = hash2d(i, 11, seed) * size;
      const rad = size * (0.14 + hash2d(i, 12, seed) * 0.2);
      const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      const col = i % 3 === 0 ? 'rgba(232,121,249,0.42)' : i % 3 === 1 ? 'rgba(139,92,246,0.38)' : 'rgba(251,191,36,0.28)';
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, size, size);
      if (eCtx) {
        eCtx.fillStyle = rg;
        eCtx.fillRect(0, 0, size, size);
      }
    }

    // Golden Saturn orbital arcs & filigree pinstripes
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = size * 0.012;
    ctx.beginPath();
    ctx.ellipse(size * 0.52, size * 0.48, size * 0.42, size * 0.14, -0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(192,132,252,0.85)';
    ctx.lineWidth = size * 0.008;
    ctx.beginPath();
    ctx.ellipse(size * 0.52, size * 0.48, size * 0.46, size * 0.17, -0.26, 0, Math.PI * 2);
    ctx.stroke();
    if (eCtx) {
      eCtx.strokeStyle = '#ffd54f';
      eCtx.lineWidth = size * 0.014;
      eCtx.beginPath();
      eCtx.ellipse(size * 0.52, size * 0.48, size * 0.42, size * 0.14, -0.26, 0, Math.PI * 2);
      eCtx.stroke();
    }
    paintStars(ctx, 130, '#ffffff', '#fde68a');
    if (eCtx) paintStars(eCtx, 95, '#e879f9', '#ffd54f');
    if (rCtx) {
      rCtx.strokeStyle = '#141414';
      rCtx.lineWidth = size * 0.02;
      rCtx.beginPath();
      rCtx.ellipse(size * 0.52, size * 0.48, size * 0.42, size * 0.14, -0.26, 0, Math.PI * 2);
      rCtx.stroke();
    }
  } else if (p === 'dragon') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#140605');
    g.addColorStop(0.45, '#3b0e08');
    g.addColorStop(0.75, '#7c1a0a');
    g.addColorStop(1, '#120504');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Sculpted layered dragon scale pattern with molten orange edges
    const cols = 10;
    const rows = 12;
    const sw = size / cols;
    const sh = size / rows;
    for (let r = -1; r <= rows; r++) {
      for (let c = -1; c <= cols; c++) {
        const ox = c * sw + (r % 2 === 0 ? 0 : sw * 0.5);
        const oy = r * sh;
        const sg = ctx.createRadialGradient(ox + sw * 0.5, oy + sh * 0.35, 2, ox + sw * 0.5, oy + sh * 0.5, sw * 0.65);
        sg.addColorStop(0, '#3a140f');
        sg.addColorStop(0.72, '#160705');
        sg.addColorStop(1, '#0c0302');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(ox + sw * 0.5, oy + sh * 0.5, sw * 0.56, 0, Math.PI * 2);
        ctx.fill();

        const hot = hash2d(c, r, seed) > 0.48;
        ctx.strokeStyle = hot ? '#ff6d00' : '#9c4221';
        ctx.lineWidth = hot ? 2.6 : 1.4;
        ctx.beginPath();
        ctx.arc(ox + sw * 0.5, oy + sh * 0.5, sw * 0.54, 0.25, Math.PI - 0.25);
        ctx.stroke();

        if (eCtx && hot) {
          eCtx.strokeStyle = hash2d(c, r, seed + 7) > 0.6 ? '#ffca28' : '#ff4500';
          eCtx.lineWidth = 3.0;
          eCtx.beginPath();
          eCtx.arc(ox + sw * 0.5, oy + sh * 0.5, sw * 0.54, 0.2, Math.PI - 0.2);
          eCtx.stroke();
        }
        if (rCtx) {
          rCtx.strokeStyle = '#1f1f1f';
          rCtx.lineWidth = 2;
          rCtx.beginPath();
          rCtx.arc(ox + sw * 0.5, oy + sh * 0.5, sw * 0.54, 0, Math.PI * 2);
          rCtx.stroke();
        }
      }
    }

    // Dramatic sweeping molten fire cracks across the body
    for (let k = 0; k < 6; k++) {
      let cx = 0;
      let cy = hash2d(k, 3, seed) * size;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      eCtx?.beginPath();
      eCtx?.moveTo(cx, cy);
      for (let s = 1; s <= 12; s++) {
        cx = (s / 12) * size;
        cy += (hash2d(k * 13 + s, 5, seed) - 0.5) * size * 0.14;
        ctx.lineTo(cx, cy);
        eCtx?.lineTo(cx, cy);
      }
      ctx.strokeStyle = '#ff9100';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = '#fff176';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (eCtx) {
        eCtx.strokeStyle = '#ff5722';
        eCtx.lineWidth = 9;
        eCtx.stroke();
        eCtx.strokeStyle = '#ffeb3b';
        eCtx.lineWidth = 3;
        eCtx.stroke();
      }
    }
  } else if (p === 'phoenix') {
    const g = ctx.createLinearGradient(0, 0, size, size * 0.6);
    g.addColorStop(0, '#2a0806');
    g.addColorStop(0.35, '#8b1e0b');
    g.addColorStop(0.68, '#d9480f');
    g.addColorStop(1, '#1a0705');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Sweeping gilded phoenix feather plumes
    for (let i = 0; i < 16; i++) {
      const yBase = (i / 15) * size;
      ctx.strokeStyle = i % 2 === 0 ? '#ffd54f' : '#ff7043';
      ctx.lineWidth = size * (0.012 + (i % 3) * 0.005);
      ctx.beginPath();
      ctx.moveTo(-20, yBase);
      ctx.bezierCurveTo(size * 0.3, yBase - 42, size * 0.65, yBase + 46, size + 20, yBase - 28);
      ctx.stroke();
      if (eCtx && i % 2 === 0) {
        eCtx.strokeStyle = '#ff9f43';
        eCtx.lineWidth = size * 0.011;
        eCtx.beginPath();
        eCtx.moveTo(-20, yBase);
        eCtx.bezierCurveTo(size * 0.3, yBase - 42, size * 0.65, yBase + 46, size + 20, yBase - 28);
        eCtx.stroke();
      }
    }
    paintStars(ctx, 50, '#fff3cd', '#ff7043');
  } else if (p === 'lava' || p === 'magma') {
    ctx.fillStyle = '#181010';
    ctx.fillRect(0, 0, size, size);

    // Dark volcanic basalt plates + incandescent molten rivers
    for (let i = 0; i < 24; i++) {
      const x = hash2d(i, 4, seed) * size;
      const y = hash2d(i, 5, seed) * size;
      const r = size * (0.08 + hash2d(i, 6, seed) * 0.14);
      const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
      rg.addColorStop(0, 'rgba(255,61,0,0.42)');
      rg.addColorStop(0.55, 'rgba(130,22,12,0.28)');
      rg.addColorStop(1, 'rgba(12,8,8,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, size, size);
      if (eCtx) {
        eCtx.fillStyle = rg;
        eCtx.fillRect(0, 0, size, size);
      }
    }
    for (let k = 0; k < 14; k++) {
      let cx = hash2d(k, 21, seed) * size * 0.2;
      let cy = hash2d(k, 22, seed) * size;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      eCtx?.beginPath();
      eCtx?.moveTo(cx, cy);
      for (let s = 1; s <= 10; s++) {
        cx += size * 0.11;
        cy += (hash2d(k * 7 + s, 23, seed) - 0.5) * size * 0.2;
        ctx.lineTo(cx, cy);
        eCtx?.lineTo(cx, cy);
      }
      ctx.strokeStyle = '#ff3d00';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      if (eCtx) {
        eCtx.strokeStyle = '#ff5722';
        eCtx.lineWidth = 8;
        eCtx.stroke();
        eCtx.strokeStyle = '#fff176';
        eCtx.lineWidth = 2.4;
        eCtx.stroke();
      }
    }
  } else if (p === 'nebula' || p === 'galaxy') {
    const isMeteor = p === 'galaxy';
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, isMeteor ? '#09122c' : '#190a2e');
    g.addColorStop(0.5, isMeteor ? '#1e2761' : '#581c87');
    g.addColorStop(1, isMeteor ? '#0b1838' : '#1e1038');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 16; i++) {
      const cx = hash2d(i, 30, seed) * size;
      const cy = hash2d(i, 31, seed) * size;
      const r = size * (0.14 + hash2d(i, 32, seed) * 0.22);
      const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      const col = isMeteor
        ? i % 2 === 0
          ? 'rgba(56,189,248,0.44)'
          : 'rgba(129,140,248,0.34)'
        : i % 2 === 0
          ? 'rgba(192,132,252,0.48)'
          : 'rgba(232,121,249,0.34)';
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, size, size);
      if (eCtx) {
        eCtx.fillStyle = rg;
        eCtx.fillRect(0, 0, size, size);
      }
    }

    if (isMeteor) {
      // Bright diagonal meteor shower streaks
      for (let m = 0; m < 8; m++) {
        const sx = hash2d(m, 40, seed) * size;
        const sy = hash2d(m, 41, seed) * size;
        const mg = ctx.createLinearGradient(sx, sy, sx + 110, sy + 42);
        mg.addColorStop(0, 'rgba(255,255,255,0)');
        mg.addColorStop(0.75, '#38bdf8');
        mg.addColorStop(1, '#ffffff');
        ctx.strokeStyle = mg;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 110, sy + 42);
        ctx.stroke();
        if (eCtx) {
          eCtx.strokeStyle = mg;
          eCtx.lineWidth = 4.5;
          eCtx.beginPath();
          eCtx.moveTo(sx, sy);
          eCtx.lineTo(sx + 110, sy + 42);
          eCtx.stroke();
        }
      }
    }
    paintStars(ctx, 110, '#ffffff', isMeteor ? '#7dd3fc' : '#f0abfc');
    if (eCtx) paintStars(eCtx, 65, isMeteor ? '#38bdf8' : '#d946ef', '#ffffff');
  } else if (p === 'starlight') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#0f172a');
    g.addColorStop(0.5, prim);
    g.addColorStop(1, '#090b16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Brushed gold sunburst geometric chevrons & starlight trails
    ctx.strokeStyle = acc;
    for (let i = 0; i < 8; i++) {
      const y = (i / 7) * size;
      ctx.lineWidth = i % 2 === 0 ? 5 : 2;
      ctx.globalAlpha = i % 2 === 0 ? 0.92 : 0.45;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size * 0.45, y + (i % 2 === 0 ? -38 : 38));
      ctx.lineTo(size, y);
      ctx.stroke();
      if (eCtx && i % 2 === 0) {
        eCtx.strokeStyle = acc;
        eCtx.lineWidth = 3.5;
        eCtx.beginPath();
        eCtx.moveTo(0, y);
        eCtx.lineTo(size * 0.45, y - 38);
        eCtx.lineTo(size, y);
        eCtx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    paintStars(ctx, 90, '#fff9c4', acc);
    if (eCtx) paintStars(eCtx, 70, '#ffd54f', '#ffffff');
  } else if (p === 'crimson') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#1f0b0e');
    g.addColorStop(0.45, '#8e1d24');
    g.addColorStop(0.75, '#c62828');
    g.addColorStop(1, '#26080b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Sharp crimson racing/flame chevrons + dark carbon bands
    for (let i = -2; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(20,16,20,0.68)' : 'rgba(255,107,107,0.52)';
      ctx.beginPath();
      ctx.moveTo(i * 95, 0);
      ctx.lineTo(i * 95 + 48, 0);
      ctx.lineTo(i * 95 - 70, size);
      ctx.lineTo(i * 95 - 118, size);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#ffd1d1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.36);
    ctx.lineTo(size, size * 0.36);
    ctx.stroke();
  } else if (p === 'emerald') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#0a2a20');
    g.addColorStop(0.5, prim);
    g.addColorStop(1, '#0c231c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = acc;
    for (let i = 0; i < 7; i++) {
      ctx.globalAlpha = 0.25 + (i % 3) * 0.22;
      ctx.lineWidth = 4 + (i % 2) * 5;
      ctx.beginPath();
      ctx.moveTo(-20, i * (size / 5.5));
      ctx.lineTo(size + 20, i * (size / 5.5) - 70);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (p === 'ember') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#1e100c');
    g.addColorStop(0.55, prim);
    g.addColorStop(1, '#260f08');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 16; i++) {
      const y = hash2d(i, 70, seed) * size;
      ctx.strokeStyle = acc;
      ctx.globalAlpha = 0.28 + hash2d(i, 71, seed) * 0.5;
      ctx.lineWidth = 2 + hash2d(i, 72, seed) * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + (hash2d(i, 73, seed) - 0.5) * 36);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else {
    // 'solid' (e.g. AWP Cobalt)
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, sec);
    g.addColorStop(0.5, prim);
    g.addColorStop(1, sec);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = acc;
    ctx.fillRect(0, size * 0.4, size, size * 0.04);
    ctx.fillRect(0, size * 0.56, size, size * 0.015);
  }

  // Subtle brushed metal wear scratches across all tiers
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (let s = 0; s < 40; s++) {
    const sx = hash2d(s, 81, seed) * size;
    const sy = hash2d(s, 82, seed) * size;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 18 + hash2d(s, 83, seed) * 34, sy + (hash2d(s, 84, seed) - 0.5) * 6);
    ctx.stroke();
  }
  ctx.restore();

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.userData.sharedSkin = true;

  let emissiveMap: THREE.CanvasTexture | null = null;
  if (emissiveCanvas) {
    emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    emissiveMap.anisotropy = 2;
    emissiveMap.userData.sharedSkin = true;
  }

  let roughnessMap: THREE.CanvasTexture | null = null;
  if (roughCanvas) {
    roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.userData.sharedSkin = true;
  }

  const isAnimated =
    skin.tier === 'mythic' ||
    p === 'nebula' ||
    p === 'galaxy' ||
    p === 'lava' ||
    p === 'magma' ||
    p === 'saturn' ||
    p === 'dragon';

  const bundle: SkinTextureBundle = { map, emissiveMap, roughnessMap, isAnimated };
  skinBundleCache.set(key, bundle);
  return bundle;
}

/**
 * Returns a cached PBR material array matching an FBX part's material role list,
 * applying clean original materials for default skins or richly textured PBR materials
 * for Uncommon / Epic / Legendary / Mythic skins.
 */
export function getFbxMaterialsForSkin(
  roles: FbxMaterialRole[],
  skin: CosmeticSkinDef | null | undefined,
  textures: FpsTextures | null,
): THREE.Material[] {
  if (!skin) {
    return roles.map((role) => getDefaultFbxMaterial(role, textures));
  }

  const bundle = getOrCreateSkinTextureBundle(skin);
  const isPremium = skin.tier === 'mythic' || skin.tier === 'legendary';
  const isEpic = skin.tier === 'epic';

  return roles.map((role) => {
    const cacheKey = `${skin.id}|${role}`;
    const hit = skinRoleMaterialCache.get(cacheKey);
    if (hit) return hit;

    let mat: THREE.Material;
    if (role === 'glass') {
      mat = new THREE.MeshPhysicalMaterial({
        color: skin.accentColor,
        emissive: skin.emissiveColor ?? skin.accentColor,
        emissiveIntensity: isPremium ? 0.8 : 0.35,
        metalness: 0.1,
        roughness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.65,
      });
    } else if (role === 'lightMetal' || role === 'mainLight') {
      // Gleaming metallic accents
      mat = new THREE.MeshPhysicalMaterial({
        color: isPremium || skin.pattern === 'starlight' || skin.pattern === 'phoenix' ? skin.accentColor : new THREE.Color(skin.accentColor).lerp(new THREE.Color(0xffffff), 0.2),
        metalness: 0.94,
        roughness: isPremium ? 0.14 : 0.2,
        clearcoat: 0.85,
        envMapIntensity: 1.5,
        emissive: isPremium ? skin.emissiveColor ?? skin.accentColor : isEpic ? skin.emissiveColor ?? 0x000000 : 0x000000,
        emissiveIntensity: isPremium ? 0.45 : isEpic ? 0.22 : 0,
      });
    } else if (role === 'black' || role === 'mainDark') {
      // Contrasting dark chassis / grip / rails so silhouettes remain sharp
      const darkCol = new THREE.Color(skin.secondaryColor).lerp(new THREE.Color(0x0d1016), 0.42);
      mat = new THREE.MeshStandardMaterial({
        color: darkCol,
        metalness: isPremium ? 0.65 : 0.38,
        roughness: isPremium ? 0.3 : 0.48,
        map: isPremium || isEpic ? bundle?.map ?? null : null,
        emissive: isPremium && bundle?.emissiveMap ? 0xffffff : 0x000000,
        emissiveMap: isPremium ? bundle?.emissiveMap ?? null : null,
        emissiveIntensity: isPremium ? 0.32 : 0,
        envMapIntensity: 1.15,
      });
    } else if (role === 'darkMetal' || role === 'grey') {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(skin.secondaryColor).lerp(new THREE.Color(0x282e38), 0.3),
        metalness: 0.82,
        roughness: isPremium ? 0.22 : 0.3,
        map: bundle?.map ?? null,
        emissive: bundle?.emissiveMap ? 0xffffff : 0x000000,
        emissiveMap: bundle?.emissiveMap ?? null,
        emissiveIntensity: skin.tier === 'mythic' ? 0.48 : skin.tier === 'legendary' ? 0.28 : isEpic ? 0.22 : 0,
        envMapIntensity: 1.28,
      });
    } else {
      // Primary painted body panels ('main', 'metal', 'green', 'wood', 'darkWood')
      if (isPremium || isEpic) {
        mat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          metalness: Math.max(0.45, Math.min(0.92, skin.metalness * 0.82)),
          roughness: skin.tier === 'mythic' ? 0.14 : skin.tier === 'legendary' ? 0.16 : 0.24,
          clearcoat: skin.tier === 'mythic' ? 1.0 : skin.tier === 'legendary' ? 0.92 : 0.65,
          clearcoatRoughness: skin.tier === 'mythic' ? 0.06 : 0.12,
          envMapIntensity: 1.45,
          map: bundle?.map ?? null,
          roughnessMap: bundle?.roughnessMap ?? null,
          emissive: bundle?.emissiveMap ? 0xffffff : skin.emissiveColor ?? 0x000000,
          emissiveMap: bundle?.emissiveMap ?? null,
          emissiveIntensity: skin.tier === 'mythic' ? 0.72 : skin.tier === 'legendary' ? 0.42 : 0.26,
        });
      } else {
        mat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          metalness: Math.min(0.75, skin.metalness),
          roughness: Math.max(0.28, skin.roughness),
          envMapIntensity: 1.15,
          map: bundle?.map ?? null,
        });
      }
    }

    mat.userData.sharedSkin = true;
    skinRoleMaterialCache.set(cacheKey, mat);
    return mat;
  });
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function createOrbitAuraDots(
  center: [number, number, number],
  rx: number,
  ry: number,
  rz: number,
  colorA: number,
  colorB: number,
  count: number,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(center[0], center[1], center[2]);
  const dotGeo = new THREE.SphereGeometry(0.004, 6, 6);
  const matA = new THREE.MeshBasicMaterial({ color: colorA, transparent: true, opacity: 0.78, depthWrite: false });
  const matB = new THREE.MeshBasicMaterial({ color: colorB, transparent: true, opacity: 0.68, depthWrite: false });
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(dotGeo, i % 2 === 0 ? matA : matB);
    const phase = (i / count) * Math.PI * 2;
    const scale = 0.84 + (i % 3) * 0.16;
    m.userData.orbit = {
      rx: rx * scale,
      ry: ry * scale,
      rz: rz * scale,
      tilt: ((i % 3) - 1) * 0.42,
      speed: 0.56 + (i % 4) * 0.14,
      phase,
      bobAmp: 0.006 + (i % 3) * 0.003,
    };
    m.position.set(Math.cos(phase) * rx * scale, Math.sin(phase) * ry * scale, Math.sin(phase) * rz * scale);
    group.add(m);
  }
  return group;
}

function createEmberSparks(
  center: [number, number, number],
  spanZ: number,
  radiusBase: number,
  count: number,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(center[0], center[1], center[2]);
  const geo = new THREE.OctahedronGeometry(0.0052, 0);
  const hot = new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.92, depthWrite: false });
  const red = new THREE.MeshBasicMaterial({ color: 0xff5722, transparent: true, opacity: 0.84, depthWrite: false });
  for (let i = 0; i < count; i++) {
    const phase = (i / count) * Math.PI * 2;
    const m = new THREE.Mesh(geo, i % 2 === 0 ? hot : red);
    m.userData.ember = {
      phase,
      radius: radiusBase + (i % 3) * 0.018,
      speed: 0.95 + (i % 4) * 0.25,
      zOffset: -spanZ * 0.5 + (i / Math.max(1, count - 1)) * spanZ,
      bob: 0.032 + (i % 3) * 0.016,
    };
    m.position.set(Math.cos(phase) * radiusBase, Math.sin(phase) * radiusBase * 0.5, -spanZ * 0.5 + (i / Math.max(1, count - 1)) * spanZ);
    group.add(m);
  }
  return group;
}

/**
 * Attaches bespoke sculpted 3D decorations, glowing trims, orbiting planets,
 * articulated dragon heads, wings, and mobile-capped particle clouds directly
 * fitted onto the normalized FBX bounding box.
 */
export function attachSculptedSkinToFbx(
  weaponPivot: THREE.Group,
  fbx: CachedGunFbxData,
  skin: CosmeticSkinDef | null | undefined,
  animatedSet: Set<THREE.Object3D>,
): SculptedSkinHandles {
  const empty: SculptedSkinHandles = {
    saturnRingsGroup: null,
    saturnPlanetsGroup: null,
    saturnSunMesh: null,
    saturnStarsGroup: null,
    galaxyCoreGroup: null,
    auraDotsGroup: null,
    dragonGroup: null,
    dragonJawMesh: null,
    dragonEyesMesh: null,
    dragonGlowMats: [],
    emberGroup: null,
    animatedNebulaTex: null,
  };
  if (!skin) return empty;

  const mobile = isMobileClient();
  const bundle = skinBundleCache.get(skin.id);
  const animatedTex = bundle?.isAnimated ? bundle.map : null;
  const b = fbx.bounds;
  const sz = fbx.size;
  const midZ = (b.min.z + b.max.z) * 0.5;
  const midY = (b.min.y + b.max.y) * 0.5;
  const halfW = Math.max(0.018, sz.x * 0.52);

  let saturnRingsGroup: THREE.Group | null = null;
  let saturnPlanetsGroup: THREE.Group | null = null;
  let saturnSunMesh: THREE.Mesh | null = null;
  let saturnStarsGroup: THREE.Group | null = null;
  let galaxyCoreGroup: THREE.Group | null = null;
  let auraDotsGroup: THREE.Group | null = null;
  let dragonGroup: THREE.Group | null = null;
  let dragonJawMesh: THREE.Object3D | null = null;
  let dragonEyesMesh: THREE.Mesh | null = null;
  const dragonGlowMats: THREE.MeshStandardMaterial[] = [];
  let emberGroup: THREE.Group | null = null;

  // ---------- 1. MYTHIC: AWP SATURN ----------
  if (skin.id === 'awp_saturn') {
    const [scX, scY, scZ] = fbx.scopeCenter;
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      metalness: 0.94,
      roughness: 0.14,
    });
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xe879f9,
      emissive: 0x9333ea,
      emissiveIntensity: 1.05,
      metalness: 0.35,
      roughness: 0.08,
      clearcoat: 1.0,
    });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

    // Sculpted cosmic filigree side fins flanking receiver/chassis
    const finPts: [number, number][] = [
      [0, 0],
      [-0.14, 0.036],
      [-0.26, 0.018],
      [-0.16, -0.022],
      [-0.02, -0.018],
    ];
    const finGeo = extrudeSideProfile(finPts, 0.005, { bevelThickness: 0.0014, bevelSize: 0.001 });
    [-halfW, halfW].forEach((fx) => {
      const f = addPart(weaponPivot, finGeo, crystalMat, fx, midY + 0.006, scZ + 0.06);
      f.rotation.y = fx < 0 ? 0.12 : -0.12;
      addPart(weaponPivot, beveledBoxGeo(0.004, 0.008, sz.z * 0.42, 0.001), goldMat, fx * 1.02, midY - 0.006, midZ + 0.02);
    });

    // Glowing muzzle collar ring
    addPart(weaponPivot, new THREE.TorusGeometry(0.022, 0.0032, 8, 20), goldMat, 0, fbx.muzzlePos[1], b.min.z + 0.04);
    addPart(weaponPivot, new THREE.TorusGeometry(0.029, 0.0022, 8, 20), crystalMat, 0, fbx.muzzlePos[1], b.min.z + 0.09);

    // Floating prism galaxy core nestled cleanly above forward chassis
    galaxyCoreGroup = new THREE.Group();
    galaxyCoreGroup.position.set(0, fbx.muzzlePos[1] + 0.012, scZ - 0.14);
    addPart(galaxyCoreGroup, new THREE.OctahedronGeometry(0.018, 0), crystalMat, 0, 0, 0);
    addPart(galaxyCoreGroup, new THREE.TorusGeometry(0.028, 0.0024, 6, 18), cyanGlow, 0, 0, 0, Math.PI * 0.35, 0.3, 0);
    weaponPivot.add(galaxyCoreGroup);
    galaxyCoreGroup.userData.animated = true;
    animatedSet.add(galaxyCoreGroup);

    // Tilted concentric Saturn rings orbiting the scope!
    saturnRingsGroup = new THREE.Group();
    saturnRingsGroup.position.set(scX, scY, scZ);
    const violetBandMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.004, 8, 32), goldMat);
    innerRing.rotation.set(Math.PI * 0.38, 0.2, 0);
    const flatRing = new THREE.Mesh(new THREE.RingGeometry(0.064, 0.082, 32), violetBandMat);
    flatRing.rotation.set(Math.PI * 0.38, 0.2, 0);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.0032, 8, 36), goldMat);
    outerRing.rotation.set(-Math.PI * 0.26, -0.35, 0.22);
    saturnRingsGroup.add(innerRing, flatRing, outerRing);
    weaponPivot.add(saturnRingsGroup);
    saturnRingsGroup.userData.animated = true;
    animatedSet.add(saturnRingsGroup);

    // Orbiting mini planets & glowing moons around the rifle!
    saturnPlanetsGroup = new THREE.Group();
    saturnPlanetsGroup.position.set(0, scY + 0.01, scZ - 0.06);
    const pConfigs = [
      { r: 0.014, d: 0.125, a: 0, col: 0xd946ef, ring: true },
      { r: 0.01, d: 0.155, a: 2.1, col: 0x38bdf8, ring: false },
      { r: 0.011, d: 0.11, a: 4.2, col: 0xfbbf24, ring: false },
    ];
    for (const pc of pConfigs) {
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(pc.r, 10, 10),
        new THREE.MeshStandardMaterial({ color: pc.col, emissive: pc.col, emissiveIntensity: 0.55, roughness: 0.3 }),
      );
      planet.position.set(Math.cos(pc.a) * pc.d, Math.sin(pc.a * 1.4) * 0.032, Math.sin(pc.a) * pc.d);
      if (pc.ring) {
        const pr = new THREE.Mesh(new THREE.TorusGeometry(pc.r * 1.7, 0.0018, 6, 16), goldMat);
        pr.rotation.x = Math.PI * 0.4;
        planet.add(pr);
      }
      saturnPlanetsGroup.add(planet);
    }
    weaponPivot.add(saturnPlanetsGroup);
    saturnPlanetsGroup.userData.animated = true;
    animatedSet.add(saturnPlanetsGroup);

    // Glowing mini sun (scales up dramatically during inspect!)
    saturnSunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.016, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff176 }),
    );
    saturnSunMesh.position.set(0, scY + 0.095, scZ - 0.05);
    saturnSunMesh.scale.setScalar(0.35);
    weaponPivot.add(saturnSunMesh);
    saturnSunMesh.userData.animated = true;
    animatedSet.add(saturnSunMesh);

    // Twinkling starlight aura ring
    saturnStarsGroup = createOrbitAuraDots([0, scY, scZ - 0.1], 0.16, 0.09, 0.32, 0xffffff, 0xe879f9, mobile ? 8 : 16);
    weaponPivot.add(saturnStarsGroup);
    saturnStarsGroup.userData.animated = true;
    animatedSet.add(saturnStarsGroup);
    auraDotsGroup = saturnStarsGroup;
  }

  // ---------- 2. MYTHIC: M4A1-S EMBER DRAGON ----------
  else if (skin.id === 'm4a1s_ember_dragon') {
    const scaleMat = new THREE.MeshPhysicalMaterial({
      color: 0x260906,
      metalness: 0.78,
      roughness: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      emissive: 0x4a0c06,
      emissiveIntensity: 0.45,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xd4a359,
      metalness: 0.85,
      roughness: 0.24,
      emissive: 0x6b3204,
      emissiveIntensity: 0.3,
    });
    const lavaGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffb74d,
      emissive: 0xff3d00,
      emissiveIntensity: 1.65,
      roughness: 0.16,
      metalness: 0.22,
    });
    const eyeGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfff176,
      emissive: 0xff6d00,
      emissiveIntensity: 2.3,
      roughness: 0.1,
      metalness: 0.1,
    });
    dragonGlowMats.push(lavaGlowMat, eyeGlowMat);

    // Glowing molten magma veins along receiver & silencer rings
    [-halfW, halfW].forEach((sx) => {
      addPart(weaponPivot, beveledBoxGeo(0.004, 0.0065, sz.z * 0.24, 0.001), lavaGlowMat, sx, fbx.muzzlePos[1] - 0.008, midZ + 0.06, 0.06);
      addPart(weaponPivot, beveledBoxGeo(0.004, 0.0055, sz.z * 0.16, 0.001), lavaGlowMat, sx, midY - 0.012, midZ, -0.1);
    });
    addPart(weaponPivot, new THREE.OctahedronGeometry(0.017, 0), eyeGlowMat, 0, fbx.magAnchor[1] - 0.015, fbx.magAnchor[2]);
    addPart(weaponPivot, new THREE.TorusGeometry(0.025, 0.003, 8, 18), lavaGlowMat, 0, fbx.muzzlePos[1], b.min.z + 0.06);
    addPart(weaponPivot, new THREE.TorusGeometry(0.025, 0.003, 8, 18), lavaGlowMat, 0, fbx.muzzlePos[1], b.min.z + 0.19);

    // Swept folded dragon wings flanking buttstock
    const wingPts: [number, number][] = [
      [0, 0],
      [-0.085, 0.05],
      [-0.18, 0.038],
      [-0.2, 0.008],
      [-0.12, -0.016],
      [-0.04, -0.008],
    ];
    const wingGeo = extrudeSideProfile(wingPts, 0.0065, { bevelThickness: 0.0016, bevelSize: 0.0012 });
    [-halfW * 1.15, halfW * 1.15].forEach((wx) => {
      const w = addPart(weaponPivot, wingGeo, scaleMat, wx, fbx.muzzlePos[1] + 0.004, b.max.z - 0.16);
      w.rotation.y = wx < 0 ? 0.16 : -0.16;
      w.rotation.z = wx < 0 ? 0.14 : -0.14;
      addPart(weaponPivot, beveledBoxGeo(0.004, 0.005, 0.125, 0.001), lavaGlowMat, wx + (wx < 0 ? -0.005 : 0.005), fbx.muzzlePos[1] + 0.02, b.max.z - 0.08, 0.12, wx < 0 ? -0.14 : 0.14);
    });

    // Articulated coiled 3D dragon body + dorsal spikes + jaw head anchored at suppressor/muzzle
    dragonGroup = new THREE.Group();
    const dragonRestZ = b.min.z + 0.28;
    dragonGroup.position.set(0, fbx.muzzlePos[1], dragonRestZ);
    dragonGroup.userData.restPos = [0, fbx.muzzlePos[1], dragonRestZ];
    const bodySegs = mobile ? 7 : 10;
    for (let i = 0; i < bodySegs; i++) {
      const t = i / (bodySegs - 1);
      const ang = t * Math.PI * 2.4 + 0.5;
      const rad = 0.036 + Math.sin(t * Math.PI) * 0.009;
      const segZ = 0.22 - t * 0.42;
      const segS = 0.018 + (1 - t * 0.35) * 0.009;
      const sx = Math.cos(ang) * rad;
      const sy = Math.sin(ang) * rad;
      const seg = addPart(dragonGroup, beveledBoxGeo(segS, segS * 0.85, 0.056, 0.004), i % 3 === 1 ? lavaGlowMat : scaleMat, sx, sy, segZ, 0, -ang * 0.15, ang * 0.3);
      seg.rotation.z = ang;
      addPart(dragonGroup, new THREE.ConeGeometry(0.0055, 0.024, 5), hornMat, sx * 1.4, sy * 1.4 + 0.006, segZ, -0.35, 0, ang);
    }

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.018, -0.22);
    const snoutPts: [number, number][] = [
      [-0.032, -0.012],
      [0.032, -0.01],
      [0.098, -0.002],
      [0.09, 0.018],
      [0.028, 0.028],
      [-0.036, 0.02],
    ];
    addPart(headPivot, extrudeSideProfile(snoutPts, 0.048, { bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2 }), scaleMat, 0, 0.008, 0);
    addPart(headPivot, beveledBoxGeo(0.05, 0.0055, 0.024, 0.001), lavaGlowMat, 0, 0.011, -0.072);
    [-0.019, 0.019].forEach((hx) => {
      addPart(headPivot, new THREE.ConeGeometry(0.007, 0.074, 6), hornMat, hx, 0.04, 0.042, 0.92, 0, hx < 0 ? 0.25 : -0.25);
    });
    dragonEyesMesh = new THREE.Mesh(new THREE.BoxGeometry(0.053, 0.0075, 0.014), eyeGlowMat);
    dragonEyesMesh.position.set(0, 0.022, -0.026);
    headPivot.add(dragonEyesMesh);

    dragonJawMesh = new THREE.Group();
    dragonJawMesh.position.set(0, -0.006, 0.012);
    addPart(dragonJawMesh, beveledBoxGeo(0.038, 0.012, 0.092, 0.0025), scaleMat, 0, -0.005, -0.05);
    addPart(dragonJawMesh, beveledBoxGeo(0.026, 0.0055, 0.068, 0.001), lavaGlowMat, 0, 0.002, -0.048);
    [-0.012, 0.012].forEach((fx) => {
      addPart(dragonJawMesh!, new THREE.ConeGeometry(0.0032, 0.016, 4), hornMat, fx, 0.006, -0.08);
    });
    headPivot.add(dragonJawMesh);
    dragonGroup.add(headPivot);

    weaponPivot.add(dragonGroup);
    dragonGroup.userData.animated = true;
    animatedSet.add(dragonGroup);

    emberGroup = createEmberSparks([0, fbx.muzzlePos[1], midZ - 0.06], sz.z * 0.72, 0.062, mobile ? 8 : 16);
    weaponPivot.add(emberGroup);
    emberGroup.userData.animated = true;
    animatedSet.add(emberGroup);
  }

  // ---------- 3. LEGENDARY: USP-S STARLIGHT ----------
  else if (skin.id === 'usps_starlight') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xffb300,
      emissiveIntensity: 0.75,
      metalness: 0.96,
      roughness: 0.14,
    });
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff59d,
      emissive: 0xc084fc,
      emissiveIntensity: 1.15,
      metalness: 0.2,
      roughness: 0.05,
      clearcoat: 1.0,
    });
    // Celestial side winglet rails + glowing star gem + suppressor gold rings
    [-halfW * 1.05, halfW * 1.05].forEach((sx) => {
      addPart(weaponPivot, beveledBoxGeo(0.004, 0.012, 0.11, 0.0012), goldMat, sx, fbx.muzzlePos[1], midZ + 0.04);
    });
    addPart(weaponPivot, new THREE.OctahedronGeometry(0.011, 0), gemMat, 0, b.max.y + 0.008, midZ + 0.05);
    addPart(weaponPivot, new THREE.TorusGeometry(0.017, 0.0022, 8, 18), goldMat, 0, fbx.muzzlePos[1], b.min.z + 0.025);
    addPart(weaponPivot, new THREE.TorusGeometry(0.018, 0.002, 8, 18), gemMat, 0, fbx.muzzlePos[1], b.min.z + 0.075);

    auraDotsGroup = createOrbitAuraDots([0, midY + 0.01, midZ], 0.11, 0.075, 0.2, 0xd8b4fe, 0xffd54f, mobile ? 7 : 12);
    weaponPivot.add(auraDotsGroup);
    auraDotsGroup.userData.animated = true;
    animatedSet.add(auraDotsGroup);
  }

  // ---------- 4. LEGENDARY: DEAGLE PHOENIX ----------
  else if (skin.id === 'deagle_phoenix') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xff6d00,
      emissiveIntensity: 0.72,
      metalness: 0.94,
      roughness: 0.15,
    });
    const flameMat = new THREE.MeshPhysicalMaterial({
      color: 0xff5722,
      emissive: 0xff3d00,
      emissiveIntensity: 1.25,
      metalness: 0.55,
      roughness: 0.16,
      clearcoat: 0.9,
    });
    dragonGlowMats.push(flameMat);

    // Swept golden phoenix wing fins flanking the heavy Desert Eagle slide
    const pWing: [number, number][] = [
      [0, 0],
      [-0.06, 0.028],
      [-0.13, 0.022],
      [-0.09, -0.006],
      [-0.02, -0.008],
    ];
    const wingGeo = extrudeSideProfile(pWing, 0.0045, { bevelThickness: 0.0012, bevelSize: 0.001 });
    [-halfW * 1.05, halfW * 1.05].forEach((wx) => {
      const w = addPart(weaponPivot, wingGeo, goldMat, wx, fbx.muzzlePos[1] + 0.006, midZ + 0.02);
      w.rotation.y = wx < 0 ? 0.14 : -0.14;
      addPart(weaponPivot, beveledBoxGeo(0.004, 0.006, 0.09, 0.001), flameMat, wx, fbx.muzzlePos[1] - 0.01, midZ - 0.03);
    });
    addPart(weaponPivot, new THREE.OctahedronGeometry(0.011, 0), flameMat, 0, b.max.y + 0.009, midZ - 0.02);
    addPart(weaponPivot, new THREE.TorusGeometry(0.02, 0.0024, 8, 18), goldMat, 0, fbx.muzzlePos[1], b.min.z + 0.028);

    emberGroup = createEmberSparks([0, fbx.muzzlePos[1], midZ - 0.03], sz.z * 0.85, 0.056, mobile ? 8 : 14);
    weaponPivot.add(emberGroup);
    emberGroup.userData.animated = true;
    animatedSet.add(emberGroup);
  }

  // ---------- 5. OTHER LEGENDARY / MYTHIC GENERIC FALLBACK ----------
  else if (skin.tier === 'mythic' || skin.tier === 'legendary') {
    const glowMat = new THREE.MeshStandardMaterial({
      color: skin.accentColor,
      emissive: skin.emissiveColor ?? skin.accentColor,
      emissiveIntensity: skin.tier === 'mythic' ? 1.25 : 0.72,
      metalness: 0.9,
      roughness: 0.16,
    });
    addPart(weaponPivot, new THREE.TorusGeometry(0.026, 0.0028, 8, 20), glowMat, 0, fbx.muzzlePos[1], b.min.z + 0.045);
    if (skin.purpleAura) {
      auraDotsGroup = createOrbitAuraDots([0, midY, midZ], 0.12, 0.08, sz.z * 0.36, 0xd8b4fe, skin.accentColor, mobile ? 7 : 11);
      weaponPivot.add(auraDotsGroup);
      auraDotsGroup.userData.animated = true;
      animatedSet.add(auraDotsGroup);
    }
    if (skin.emberParticles) {
      emberGroup = createEmberSparks([0, fbx.muzzlePos[1], midZ], sz.z * 0.68, 0.058, mobile ? 7 : 12);
      weaponPivot.add(emberGroup);
      emberGroup.userData.animated = true;
      animatedSet.add(emberGroup);
    }
  }

  // ---------- 6. EPIC: Subtle metallic trim accent rails & muzzle glint ----------
  else if (skin.tier === 'epic') {
    const trimMat = new THREE.MeshStandardMaterial({
      color: skin.accentColor,
      emissive: skin.emissiveColor ?? 0x000000,
      emissiveIntensity: skin.emissiveColor ? 0.45 : 0,
      metalness: 0.92,
      roughness: 0.18,
    });
    [-halfW * 1.01, halfW * 1.01].forEach((tx) => {
      addPart(weaponPivot, beveledBoxGeo(0.003, 0.0045, sz.z * 0.28, 0.0008), trimMat, tx, fbx.muzzlePos[1] - 0.004, midZ);
    });
    if (skin.pattern === 'lava' || skin.pattern === 'nebula' || skin.pattern === 'galaxy' || skin.pattern === 'starlight') {
      addPart(weaponPivot, new THREE.TorusGeometry(0.017, 0.0018, 6, 16), trimMat, 0, fbx.muzzlePos[1], b.min.z + 0.035);
    }
  }

  return {
    saturnRingsGroup,
    saturnPlanetsGroup,
    saturnSunMesh,
    saturnStarsGroup,
    galaxyCoreGroup,
    auraDotsGroup,
    dragonGroup,
    dragonJawMesh,
    dragonEyesMesh,
    dragonGlowMats,
    emberGroup,
    animatedNebulaTex: animatedTex,
  };
}

/**
 * Helper to avoid disposing globally cached FBX geometries or shared skin materials/textures.
 */
export function isSharedFbxResource(res: { userData?: Record<string, unknown> } | null | undefined): boolean {
  if (!res?.userData) return false;
  return Boolean(res.userData.sharedFbx || res.userData.sharedSkin || res.userData.sharedGltf);
}
