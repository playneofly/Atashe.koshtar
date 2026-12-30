import * as THREE from 'three';

export type GunMaterialKind =
  | 'blued_steel'
  | 'anodized_aluminum'
  | 'chrome_steel'
  | 'brass_accent'
  | 'polymer_matte'
  | 'polymer_grip'
  | 'wood_walnut'
  | 'wood_birch'
  | 'gun_metal_dark';

export type GunPartRole =
  | 'receiver'
  | 'barrel'
  | 'slide'
  | 'bolt'
  | 'grip'
  | 'stock'
  | 'handguard'
  | 'magazine'
  | 'optic'
  | 'rail'
  | 'hardware';

export interface GunPbrPreset {
  kind: GunMaterialKind;
  color: number;
  metalness: number;
  roughness: number;
  bumpScale: number;
  envMapIntensity: number;
  edgeWearStrength: number;
}

/**
 * Mobile-friendly PBR material presets tuned for crisp visual separation
 * between metals, matte tactical polymers, and wood furniture.
 */
export const GUN_PBR_PRESETS: Record<GunMaterialKind, GunPbrPreset> = {
  blued_steel: {
    kind: 'blued_steel',
    color: 0x3b4450,
    metalness: 0.88,
    roughness: 0.34,
    bumpScale: 0.008,
    envMapIntensity: 1.05,
    edgeWearStrength: 0.22,
  },
  anodized_aluminum: {
    kind: 'anodized_aluminum',
    color: 0x2d333c,
    metalness: 0.78,
    roughness: 0.42,
    bumpScale: 0.006,
    envMapIntensity: 0.9,
    edgeWearStrength: 0.16,
  },
  chrome_steel: {
    kind: 'chrome_steel',
    color: 0xbac2cc,
    metalness: 0.96,
    roughness: 0.22,
    bumpScale: 0.004,
    envMapIntensity: 1.25,
    edgeWearStrength: 0.1,
  },
  brass_accent: {
    kind: 'brass_accent',
    color: 0xc29a48,
    metalness: 0.92,
    roughness: 0.3,
    bumpScale: 0.005,
    envMapIntensity: 1.1,
    edgeWearStrength: 0.14,
  },
  polymer_matte: {
    kind: 'polymer_matte',
    color: 0x26292e,
    metalness: 0.04,
    roughness: 0.78,
    bumpScale: 0.014,
    envMapIntensity: 0.35,
    edgeWearStrength: 0.08,
  },
  polymer_grip: {
    kind: 'polymer_grip',
    color: 0x1e2024,
    metalness: 0.02,
    roughness: 0.86,
    bumpScale: 0.022,
    envMapIntensity: 0.28,
    edgeWearStrength: 0.06,
  },
  wood_walnut: {
    kind: 'wood_walnut',
    color: 0x6f4324,
    metalness: 0.0,
    roughness: 0.7,
    bumpScale: 0.016,
    envMapIntensity: 0.32,
    edgeWearStrength: 0.1,
  },
  wood_birch: {
    kind: 'wood_birch',
    color: 0x9b6d3f,
    metalness: 0.0,
    roughness: 0.66,
    bumpScale: 0.014,
    envMapIntensity: 0.34,
    edgeWearStrength: 0.08,
  },
  gun_metal_dark: {
    kind: 'gun_metal_dark',
    color: 0x1f242b,
    metalness: 0.82,
    roughness: 0.46,
    bumpScale: 0.006,
    envMapIntensity: 0.8,
    edgeWearStrength: 0.2,
  },
};

export const WOOD_STYLE_WEAPONS = new Set<string>([
  'ak47',
  'galil',
  'sawedoff',
  'nova',
  'ssg08',
  'revolver',
]);

/**
 * Classifies a mesh/material name into a weapon part role and assigns
 * a distinct material kind without altering geometry or hierarchy.
 */
export function classifyGunPart(
  meshName: string,
  weaponId?: string,
  isMagazine = false,
): { role: GunPartRole; kind: GunMaterialKind } {
  const n = meshName.toLowerCase();
  const useWood = weaponId ? WOOD_STYLE_WEAPONS.has(weaponId.toLowerCase()) : false;

  if (isMagazine || n.includes('mag') || n.includes('clip') || n.includes('drum')) {
    return { role: 'magazine', kind: n.includes('ak') || weaponId === 'ak47' ? 'blued_steel' : 'polymer_matte' };
  }
  if (n.includes('bolt') || n.includes('charging') || n.includes('hammer') || n.includes('muzzle') || n.includes('chrome')) {
    return { role: 'bolt', kind: 'chrome_steel' };
  }
  if (n.includes('barrel') || n.includes('suppressor') || n.includes('silencer')) {
    return { role: 'barrel', kind: 'blued_steel' };
  }
  if (n.includes('slide')) {
    return { role: 'slide', kind: weaponId === 'deagle' ? 'chrome_steel' : 'blued_steel' };
  }
  if (n.includes('stock') || n.includes('butt')) {
    return { role: 'stock', kind: useWood ? 'wood_walnut' : 'polymer_matte' };
  }
  if (n.includes('handguard') || n.includes('forend') || n.includes('foregrip')) {
    return { role: 'handguard', kind: useWood ? 'wood_walnut' : 'anodized_aluminum' };
  }
  if (n.includes('grip') || n.includes('handle')) {
    return { role: 'grip', kind: useWood && weaponId === 'revolver' ? 'wood_birch' : 'polymer_grip' };
  }
  if (n.includes('optic') || n.includes('scope') || n.includes('sight')) {
    return { role: 'optic', kind: 'anodized_aluminum' };
  }
  if (n.includes('rail') || n.includes('mount')) {
    return { role: 'rail', kind: 'anodized_aluminum' };
  }
  if (n.includes('brass') || n.includes('shell') || n.includes('pin') || n.includes('screw') || n.includes('accent')) {
    return { role: 'hardware', kind: n.includes('brass') || n.includes('shell') ? 'brass_accent' : 'gun_metal_dark' };
  }
  if (n.includes('trigger') || n.includes('safety') || n.includes('switch') || n.includes('latch')) {
    return { role: 'hardware', kind: 'gun_metal_dark' };
  }
  if (n.includes('wood') || n.includes('walnut')) {
    return { role: 'stock', kind: 'wood_walnut' };
  }
  if (n.includes('birch')) {
    return { role: 'stock', kind: 'wood_birch' };
  }
  return { role: 'receiver', kind: 'blued_steel' };
}

// ============================================================================
// Lightweight Procedural Textures & Shared Material Cache (128x128 for mobile)
// ============================================================================

const textureCache = new Map<string, THREE.CanvasTexture>();
const materialCache = new Map<GunMaterialKind, THREE.MeshStandardMaterial>();
const envMapCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

function createCanvas(size = 128): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function hash2d(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Generates a small tiled procedural bump/roughness texture with subtle
 * directional grain or stipple + edge-wear highlights.
 */
function getProceduralMap(kind: GunMaterialKind): THREE.CanvasTexture | null {
  const cacheKey = kind.startsWith('wood_')
    ? 'wood'
    : kind.startsWith('polymer_')
      ? 'polymer'
      : 'metal';
  const existing = textureCache.get(cacheKey);
  if (existing) return existing;

  const size = 128;
  const canvas = createCanvas(size);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 128;
      if (cacheKey === 'metal') {
        // Horizontal brushed steel grain + subtle edge wear border
        const brush = (hash2d(0, y, 3) - 0.5) * 28 + (hash2d(x, y, 7) - 0.5) * 14;
        const edgeDist = Math.min(x, y, size - 1 - x, size - 1 - y) / (size * 0.14);
        const edgeWear = edgeDist < 1 ? (1 - edgeDist) * 34 : 0;
        v = 122 + brush + edgeWear;
      } else if (cacheKey === 'polymer') {
        // Fine stippled grip micro-texture
        const n = hash2d(Math.floor(x / 2), Math.floor(y / 2), 19);
        v = 104 + n * 48;
      } else {
        // Warm horizontal wood grain waves
        const wave = Math.sin((y + Math.sin(x * 0.08) * 5.5) * 0.34);
        const streak = (hash2d(Math.floor(x / 4), y, 31) - 0.5) * 22;
        v = 126 + wave * 34 + streak;
      }

      const clamped = Math.max(0, Math.min(255, Math.round(v)));
      const idx = (y * size + x) * 4;
      data[idx] = clamped;
      data[idx + 1] = clamped;
      data[idx + 2] = clamped;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(cacheKey === 'wood' ? 2 : 3, cacheKey === 'wood' ? 2 : 3);
  tex.needsUpdate = true;
  textureCache.set(cacheKey, tex);
  return tex;
}

/**
 * Returns a cached shared MeshStandardMaterial for a given preset.
 * Safe to call in Node/headless environments (textures gracefully omitted).
 */
export function getSharedGunMaterial(kind: GunMaterialKind): THREE.MeshStandardMaterial {
  const existing = materialCache.get(kind);
  if (existing) return existing;

  const preset = GUN_PBR_PRESETS[kind];
  const procMap = getProceduralMap(kind);
  const mat = new THREE.MeshStandardMaterial({
    color: preset.color,
    metalness: preset.metalness,
    roughness: preset.roughness,
    bumpMap: procMap ?? undefined,
    bumpScale: procMap ? preset.bumpScale : 0,
    roughnessMap: procMap ?? undefined,
    envMapIntensity: preset.envMapIntensity,
  });
  mat.name = `gun-pbr-${kind}`;
  materialCache.set(kind, mat);
  return mat;
}

/**
 * Builds and caches a lightweight procedural studio PMREM environment map
 * for crisp metallic gun reflections with minimal mobile GPU overhead.
 */
export function getSharedGunEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const cached = envMapCache.get(renderer);
  if (cached) return cached;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1f252e);

  const overhead = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: 0xe6edf5, side: THREE.DoubleSide }),
  );
  overhead.position.set(0, 6, 0);
  overhead.rotation.x = Math.PI / 2;
  envScene.add(overhead);

  const keyLight = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 5),
    new THREE.MeshBasicMaterial({ color: 0xfff1dc, side: THREE.DoubleSide }),
  );
  keyLight.position.set(6, 2.5, 4);
  keyLight.lookAt(0, 0, 0);
  envScene.add(keyLight);

  const rimLight = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 4),
    new THREE.MeshBasicMaterial({ color: 0x8cc2ff, side: THREE.DoubleSide }),
  );
  rimLight.position.set(-6, 2, -4);
  rimLight.lookAt(0, 0, 0);
  envScene.add(rimLight);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });

  envMapCache.set(renderer, rt.texture);
  return rt.texture;
}

export interface ApplyGunPbrOptions {
  weaponId?: string;
  /** Optional custom envMap (e.g. from getSharedGunEnvMap(renderer)) */
  envMap?: THREE.Texture | null;
  /** If true, skips meshes that already use custom skin/mythic materials */
  skipCustomSkins?: boolean;
}

/**
 * Non-destructively upgrades meshes inside a weapon root to crisp shared PBR
 * materials. Never alters geometry, transforms, hierarchy, or magazine separation.
 */
export function applyGunPbrMaterials(
  root: THREE.Object3D,
  options: ApplyGunPbrOptions = {},
): number {
  let updatedCount = 0;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (options.skipCustomSkins && obj.userData?.hasCustomSkin) return;

    const isMag = Boolean(obj.userData?.isMagazine || obj.userData?.part === 'magazine');
    const { role, kind } = classifyGunPart(obj.name || '', options.weaponId, isMag);
    const mat = getSharedGunMaterial(kind);

    if (options.envMap && mat.envMap !== options.envMap) {
      mat.envMap = options.envMap;
      mat.needsUpdate = true;
    }

    obj.material = mat;
    obj.userData = {
      ...obj.userData,
      pbrRole: role,
      pbrKind: kind,
    };
    updatedCount += 1;
  });
  return updatedCount;
}

/**
 * Disposes all cached shared gun PBR textures and materials.
 */
export function disposeGunPbrCache(): void {
  for (const mat of materialCache.values()) {
    mat.dispose();
  }
  materialCache.clear();
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}
