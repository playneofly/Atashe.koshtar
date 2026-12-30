import * as THREE from 'three';

export type SkinRarityTier = 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type SkinPatternKind =
  | 'camo'
  | 'stripe'
  | 'carbon'
  | 'flame'
  | 'wave'
  | 'cyber'
  | 'gold_foil'
  | 'damascus'
  | 'cosmic_saturn'
  | 'ember_dragon'
  | 'galaxy_nebula';

export type MythicParticleStyle = 'stardust' | 'embers' | 'plasma';

export interface GunSkinVisualSpec {
  id: string;
  tier: SkinRarityTier;
  pattern: SkinPatternKind;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  metalness: number;
  roughness: number;
  emissiveColor: number;
  emissiveIntensity: number;
  animated: boolean;
  scrollSpeedU: number;
  scrollSpeedV: number;
  pulseSpeed: number;
  particleStyle?: MythicParticleStyle;
  particleCount?: number;
}

export interface GunSkinHandle {
  skinId: string;
  tier: SkinRarityTier;
  animated: boolean;
  particleCount: number;
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

export const MAX_MYTHIC_PARTICLES = 24;

export const SKIN_TIER_DEFAULTS: Record<SkinRarityTier, Omit<GunSkinVisualSpec, 'id'>> = {
  uncommon: {
    tier: 'uncommon',
    pattern: 'camo',
    primaryColor: 0x4d5d4e,
    secondaryColor: 0x354037,
    accentColor: 0x6f7f67,
    metalness: 0.16,
    roughness: 0.68,
    emissiveColor: 0x000000,
    emissiveIntensity: 0,
    animated: false,
    scrollSpeedU: 0,
    scrollSpeedV: 0,
    pulseSpeed: 0,
  },
  rare: {
    tier: 'rare',
    pattern: 'carbon',
    primaryColor: 0x2f4358,
    secondaryColor: 0x1d2935,
    accentColor: 0x5aa9e6,
    metalness: 0.3,
    roughness: 0.56,
    emissiveColor: 0x000000,
    emissiveIntensity: 0,
    animated: false,
    scrollSpeedU: 0,
    scrollSpeedV: 0,
    pulseSpeed: 0,
  },
  epic: {
    tier: 'epic',
    pattern: 'cyber',
    primaryColor: 0x281e3f,
    secondaryColor: 0x6a2e8c,
    accentColor: 0xff4da6,
    metalness: 0.45,
    roughness: 0.44,
    emissiveColor: 0x5c1a75,
    emissiveIntensity: 0.18,
    animated: false,
    scrollSpeedU: 0,
    scrollSpeedV: 0,
    pulseSpeed: 0,
  },
  legendary: {
    tier: 'legendary',
    pattern: 'gold_foil',
    primaryColor: 0xd4a438,
    secondaryColor: 0x201d1b,
    accentColor: 0xffe484,
    metalness: 0.9,
    roughness: 0.24,
    emissiveColor: 0xffaa2b,
    emissiveIntensity: 0.55,
    animated: false,
    scrollSpeedU: 0,
    scrollSpeedV: 0,
    pulseSpeed: 0,
  },
  mythic: {
    tier: 'mythic',
    pattern: 'galaxy_nebula',
    primaryColor: 0x1e1344,
    secondaryColor: 0x5e2ca5,
    accentColor: 0x61f2ff,
    metalness: 0.88,
    roughness: 0.2,
    emissiveColor: 0x4cc9f0,
    emissiveIntensity: 0.85,
    animated: true,
    scrollSpeedU: 0.08,
    scrollSpeedV: 0.04,
    pulseSpeed: 2.2,
    particleStyle: 'stardust',
    particleCount: 18,
  },
};

/**
 * Preserved named skin visual definitions matching existing owned skin IDs.
 */
export const KNOWN_SKIN_VISUALS: Record<string, GunSkinVisualSpec> = {
  awp_saturn: {
    id: 'awp_saturn',
    tier: 'mythic',
    pattern: 'cosmic_saturn',
    primaryColor: 0x161a36,
    secondaryColor: 0xd9a760,
    accentColor: 0x72efdd,
    metalness: 0.9,
    roughness: 0.19,
    emissiveColor: 0xf4a261,
    emissiveIntensity: 0.82,
    animated: true,
    scrollSpeedU: 0.09,
    scrollSpeedV: 0.03,
    pulseSpeed: 1.9,
    particleStyle: 'stardust',
    particleCount: 20,
  },
  m4a1s_ember_dragon: {
    id: 'm4a1s_ember_dragon',
    tier: 'mythic',
    pattern: 'ember_dragon',
    primaryColor: 0x241311,
    secondaryColor: 0xd9381e,
    accentColor: 0xffb703,
    metalness: 0.86,
    roughness: 0.24,
    emissiveColor: 0xff5400,
    emissiveIntensity: 0.9,
    animated: true,
    scrollSpeedU: 0.12,
    scrollSpeedV: -0.05,
    pulseSpeed: 2.8,
    particleStyle: 'embers',
    particleCount: 22,
  },
  knife_karambit_galaxy: {
    id: 'knife_karambit_galaxy',
    tier: 'mythic',
    pattern: 'galaxy_nebula',
    primaryColor: 0x140d2d,
    secondaryColor: 0x7b2cbf,
    accentColor: 0x4cc9f0,
    metalness: 0.92,
    roughness: 0.16,
    emissiveColor: 0x9d4edd,
    emissiveIntensity: 0.92,
    animated: true,
    scrollSpeedU: 0.14,
    scrollSpeedV: 0.07,
    pulseSpeed: 2.5,
    particleStyle: 'plasma',
    particleCount: 16,
  },
};

export function resolveSkinVisualSpec(
  skinId: string,
  fallbackTier: SkinRarityTier = 'uncommon',
): GunSkinVisualSpec {
  const known = KNOWN_SKIN_VISUALS[skinId];
  if (known) return known;
  return {
    id: skinId,
    ...SKIN_TIER_DEFAULTS[fallbackTier],
  };
}

// ============================================================================
// Cached 128x128 Procedural Pattern Textures (mobile friendly)
// ============================================================================

const patternTexCache = new Map<string, THREE.CanvasTexture>();

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function getOrCreateSkinTexture(spec: GunSkinVisualSpec): THREE.CanvasTexture | null {
  const cacheKey = `${spec.pattern}_${spec.primaryColor}_${spec.secondaryColor}_${spec.accentColor}`;
  const existing = patternTexCache.get(cacheKey);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, hexToCss(spec.primaryColor));
  grad.addColorStop(1, hexToCss(spec.secondaryColor));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const accent = hexToCss(spec.accentColor);
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;

  if (spec.pattern === 'camo') {
    ctx.globalAlpha = 0.45;
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.ellipse((i * 29) % size, (i * 41) % size, 22, 12, i * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spec.pattern === 'stripe' || spec.pattern === 'carbon') {
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = spec.pattern === 'carbon' ? 2 : 6;
    for (let i = -size; i < size * 2; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
  } else if (spec.pattern === 'flame' || spec.pattern === 'ember_dragon') {
    ctx.globalAlpha = 0.68;
    for (let x = 0; x < size; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, size);
      ctx.quadraticCurveTo(x + 9, size * 0.35, x + 18, size);
      ctx.fill();
    }
  } else if (spec.pattern === 'wave' || spec.pattern === 'damascus') {
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    for (let y = 8; y < size; y += 14) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const wy = y + Math.sin(x * 0.12 + y * 0.15) * 6;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
  } else if (spec.pattern === 'cyber' || spec.pattern === 'gold_foil') {
    ctx.globalAlpha = 0.62;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < size; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 12, size * 0.5);
      ctx.lineTo(i, size);
      ctx.stroke();
    }
  } else {
    // cosmic_saturn / galaxy_nebula
    ctx.globalAlpha = 0.65;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(size * 0.5, size * 0.5, 18 + i * 9, 8 + i * 4, 0.35, 0, Math.PI * 2);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < 22; i++) {
      ctx.fillRect((i * 37) % size, (i * 53) % size, 2, 2);
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  patternTexCache.set(cacheKey, tex);
  return tex;
}

// ============================================================================
// Lightweight Pooled Mythic Particle Emitter (bounded <= 24 particles)
// ============================================================================

function createMythicParticles(
  root: THREE.Object3D,
  spec: GunSkinVisualSpec,
): { points: THREE.Points; update: (dt: number, elapsedSec: number) => void; dispose: () => void } {
  const count = Math.max(4, Math.min(MAX_MYTHIC_PARTICLES, spec.particleCount ?? 16));
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 0.14;
    positions[i * 3 + 1] = (((i * 41) % 100) / 100 - 0.5) * 0.14;
    positions[i * 3 + 2] = (((i * 29) % 100) / 100 - 0.5) * 0.44;
    phases[i] = (i / count) * Math.PI * 2;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: spec.accentColor,
    size: spec.particleStyle === 'embers' ? 0.018 : 0.015,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  const points = new THREE.Points(geom, mat);
  points.name = `mythic-particles-${spec.id}`;
  points.userData = { isSkinParticle: true, isDetailPass: true };
  root.add(points);

  const riseRate = spec.particleStyle === 'embers' ? 0.16 : 0.06;

  const update = (dt: number, elapsedSec: number): void => {
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      let y = posAttr.getY(i) + riseRate * dt;
      if (y > 0.14) y = -0.09;
      const swayX = Math.sin(elapsedSec * 1.8 + phases[i]) * 0.0008;
      posAttr.setXY(i, posAttr.getX(i) + swayX, y);
    }
    posAttr.needsUpdate = true;
    mat.opacity = 0.65 + Math.sin(elapsedSec * spec.pulseSpeed) * 0.25;
  };

  const dispose = (): void => {
    root.remove(points);
    geom.dispose();
    mat.dispose();
  };

  return { points, update, dispose };
}

/**
 * Applies a rarity-tiered gun skin non-destructively to a weapon root.
 * Preserves shapes, `isMagazine` separation, reload pivots, and `isDetailPass`
 * micro-details. Returns a handle with `update(dt, elapsedSec)` for mythic skins.
 */
export function applyGunSkinTier(
  root: THREE.Object3D,
  skinId: string,
  fallbackTier: SkinRarityTier = 'uncommon',
  envMap?: THREE.Texture | null,
): GunSkinHandle {
  // Clean up any previous mythic particle layer from this root
  const oldParticles = root.children.filter((c) => c.userData?.isSkinParticle);
  for (const op of oldParticles) {
    root.remove(op);
    if (op instanceof THREE.Points) {
      op.geometry.dispose();
      (op.material as THREE.Material).dispose();
    }
  }

  const spec = resolveSkinVisualSpec(skinId, fallbackTier);
  const baseTex = getOrCreateSkinTexture(spec);
  // Clone texture wrapper only when animated so UV scroll doesn't mutate shared static skins
  const skinTex = baseTex && spec.animated ? baseTex.clone() : baseTex;
  if (skinTex && spec.animated) skinTex.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    color: spec.primaryColor,
    map: skinTex ?? undefined,
    metalness: spec.metalness,
    roughness: spec.roughness,
    emissive: new THREE.Color(spec.emissiveColor),
    emissiveIntensity: spec.emissiveIntensity,
    envMap: envMap ?? undefined,
    envMapIntensity: spec.tier === 'legendary' || spec.tier === 'mythic' ? 1.25 : 0.7,
  });
  mat.name = `gun-skin-${spec.id}`;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.isDetailPass || obj.userData?.isSkinParticle) return;
    obj.material = mat;
    obj.userData = {
      ...obj.userData,
      hasCustomSkin: true,
      skinId: spec.id,
      skinTier: spec.tier,
    };
  });

  const particles = spec.animated ? createMythicParticles(root, spec) : null;

  const update = (dt: number, elapsedSec: number): void => {
    if (!spec.animated) return;
    if (skinTex) {
      skinTex.offset.x = (skinTex.offset.x + spec.scrollSpeedU * dt) % 1;
      skinTex.offset.y = (skinTex.offset.y + spec.scrollSpeedV * dt) % 1;
    }
    const pulse = 0.78 + Math.sin(elapsedSec * spec.pulseSpeed) * 0.22;
    mat.emissiveIntensity = spec.emissiveIntensity * pulse;
    if (particles) particles.update(dt, elapsedSec);
  };

  const dispose = (): void => {
    if (particles) particles.dispose();
    if (skinTex && spec.animated) skinTex.dispose();
    mat.dispose();
  };

  return {
    skinId: spec.id,
    tier: spec.tier,
    animated: spec.animated,
    particleCount: particles ? Math.min(MAX_MYTHIC_PARTICLES, spec.particleCount ?? 16) : 0,
    update,
    dispose,
  };
}

/**
 * Disposes all cached static skin pattern textures.
 */
export function disposeGunSkinTextureCache(): void {
  for (const tex of patternTexCache.values()) {
    tex.dispose();
  }
  patternTexCache.clear();
}
