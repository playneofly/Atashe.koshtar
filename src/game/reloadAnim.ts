import { ArsenalItem } from './arsenal';
import { CosmeticSkinDef } from './cosmetics';

export type ReloadArchetype =
  | 'pistol'
  | 'dual'
  | 'revolver'
  | 'smg'
  | 'rifle'
  | 'mg'
  | 'sniper'
  | 'shotgun';

export type MythicReloadTheme = 'none' | 'saturn' | 'ember_dragon' | 'galaxy';

export interface ReloadRigAnchors {
  magRestX: number;
  magRestY: number;
  magRestZ: number;
  magBaseRotX: number;
  leftRestX: number;
  leftRestY: number;
  leftRestZ: number;
  boltRestZ: number;
  pumpRestZ: number;
  handleX: number;
  handleY: number;
  handleZ: number;
  portX: number;
  portY: number;
  portZ: number;
  cylRestX: number;
  cylRestY: number;
  cylRestZ: number;
  isTopMag?: boolean;
}

export interface ReloadPoseOut {
  // Whole gun tilt/lift offsets
  gunX: number;
  gunY: number;
  gunZ: number;
  gunPitch: number;
  gunYaw: number;
  gunRoll: number;
  // Primary magazine transform (in weaponPivot space)
  magX: number;
  magY: number;
  magZ: number;
  magRotX: number;
  magRotY: number;
  magRotZ: number;
  magScale: number;
  magVisible: boolean;
  // Left-dual mag offset (Dual Berettas)
  dualLeftMagOffsetY: number;
  dualLeftMagRotZ: number;
  // Detached falling mag (relative to magRestPos)
  dropMagActive: boolean;
  dropMagOffsetX: number;
  dropMagOffsetY: number;
  dropMagOffsetZ: number;
  dropMagRotX: number;
  dropMagRotZ: number;
  // Left hand target (absolute wrist pos inside handsGroup, matching weaponPivot frame)
  handX: number;
  handY: number;
  handZ: number;
  handRotX: number;
  handRotY: number;
  handRotZ: number;
  handFollowsMag: boolean;
  // Bolt / slide / charging handle
  boltOffsetZ: number;
  boltRotZ: number;
  // Shotgun pump offset
  pumpOffsetZ: number;
  // Revolver cylinder swing-out & spin
  cylOffsetX: number;
  cylOffsetY: number;
  cylRotZ: number;
  cylSpinX: number;
  // Individual shotgun shell visual
  shellVisible: boolean;
  shellX: number;
  shellY: number;
  shellZ: number;
  shellRotX: number;
  // Mythic FX intensity (0..1)
  fxIntensity: number;
  saturnRingBoost: number;
  dragonJawOpen: number;
}

export interface ReloadTimings {
  magOutAt: number;
  magInAt: number;
  slapAt: number;
  rackAt: number;
}

export function classifyReloadArchetype(item: Pick<ArsenalItem, 'subType' | 'model'>): ReloadArchetype {
  if (item.model?.dualWield) return 'dual';
  if (item.model?.revolver) return 'revolver';
  if (item.subType === 'shotgun') return 'shotgun';
  if (item.subType === 'sniper') return 'sniper';
  if (item.subType === 'mg') return 'mg';
  if (item.subType === 'rifle') return 'rifle';
  if (item.subType === 'smg') return 'smg';
  return 'pistol';
}

export function classifyMythicReloadTheme(
  skin?: Pick<CosmeticSkinDef, 'id' | 'tier' | 'pattern' | 'emberDragon' | 'saturnRings'> | null,
): MythicReloadTheme {
  if (!skin) return 'none';
  if (skin.id === 'awp_saturn' || skin.saturnRings) return 'saturn';
  if (skin.id === 'm4a1s_ember_dragon' || skin.emberDragon) return 'ember_dragon';
  if (skin.tier === 'mythic' || skin.id.includes('galaxy') || (skin.pattern === 'galaxy' && skin.tier !== 'epic')) {
    return 'galaxy';
  }
  return 'none';
}

export function getReloadTimings(archetype: ReloadArchetype, mythic: MythicReloadTheme): ReloadTimings {
  if (mythic === 'saturn') {
    return { magOutAt: 0.14, magInAt: 0.78, slapAt: 0.84, rackAt: 0.9 };
  }
  if (mythic === 'ember_dragon') {
    return { magOutAt: 0.12, magInAt: 0.7, slapAt: 0.78, rackAt: 0.86 };
  }
  if (mythic === 'galaxy') {
    return { magOutAt: 0.15, magInAt: 0.74, slapAt: 0.82, rackAt: 0.88 };
  }
  switch (archetype) {
    case 'sniper':
      return { magOutAt: 0.18, magInAt: 0.56, slapAt: 0.64, rackAt: 0.74 };
    case 'revolver':
      return { magOutAt: 0.16, magInAt: 0.68, slapAt: 0.74, rackAt: 0.84 };
    case 'dual':
      return { magOutAt: 0.18, magInAt: 0.62, slapAt: 0.7, rackAt: 0.82 };
    case 'shotgun':
      // Per-shell timing is handled dynamically via computeShotgunShellProgress
      return { magOutAt: 0.08, magInAt: 0.75, slapAt: 0.82, rackAt: 0.84 };
    case 'mg':
      return { magOutAt: 0.22, magInAt: 0.6, slapAt: 0.69, rackAt: 0.8 };
    case 'pistol':
      return { magOutAt: 0.16, magInAt: 0.58, slapAt: 0.68, rackAt: 0.8 };
    case 'smg':
    case 'rifle':
    default:
      return { magOutAt: 0.18, magInAt: 0.58, slapAt: 0.68, rackAt: 0.8 };
  }
}

/** Smooth cubic ease-in-out [0..1] */
export function easeInOut(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Smooth ease-out [0..1] */
export function easeOut(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return 1 - (1 - x) * (1 - x);
}

/** Segment normalized progress [a..b] clamped to [0..1] */
function seg(p: number, a: number, b: number): number {
  if (b <= a) return p >= b ? 1 : 0;
  return Math.max(0, Math.min(1, (p - a) / (b - a)));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Creates a clean reusable ReloadPoseOut container (call once and reuse every frame to avoid GC).
 */
export function createReloadPoseOut(): ReloadPoseOut {
  return {
    gunX: 0,
    gunY: 0,
    gunZ: 0,
    gunPitch: 0,
    gunYaw: 0,
    gunRoll: 0,
    magX: 0,
    magY: 0,
    magZ: 0,
    magRotX: 0,
    magRotY: 0,
    magRotZ: 0,
    magScale: 1,
    magVisible: true,
    dualLeftMagOffsetY: 0,
    dualLeftMagRotZ: 0,
    dropMagActive: false,
    dropMagOffsetX: 0,
    dropMagOffsetY: 0,
    dropMagOffsetZ: 0,
    dropMagRotX: 0,
    dropMagRotZ: 0,
    handX: 0,
    handY: 0,
    handZ: 0,
    handRotX: 0,
    handRotY: 0,
    handRotZ: 0,
    handFollowsMag: false,
    boltOffsetZ: 0,
    boltRotZ: 0,
    pumpOffsetZ: 0,
    cylOffsetX: 0,
    cylOffsetY: 0,
    cylRotZ: 0,
    cylSpinX: 0,
    shellVisible: false,
    shellX: 0,
    shellY: 0,
    shellZ: 0,
    shellRotX: 0,
    fxIntensity: 0,
    saturnRingBoost: 0,
    dragonJawOpen: 0,
  };
}

/**
 * Computes shell-by-shell timeline info for shotguns.
 * Reserves the last ~20% of the reload duration for the final pump rack.
 */
export function getShotgunShellSchedule(shellsToLoad: number): {
  shellPhaseEnd: number;
  pumpStart: number;
  shellInsertAt: (shellIdx: number) => number;
} {
  const n = Math.max(1, shellsToLoad);
  const shellPhaseEnd = 0.78;
  const pumpStart = 0.78;
  const perShell = shellPhaseEnd / n;
  return {
    shellPhaseEnd,
    pumpStart,
    shellInsertAt: (shellIdx: number) => (shellIdx + 0.65) * perShell,
  };
}

/**
 * Computes the complete zero-GC first-person reload pose at normalized progress `p` [0..1].
 * Guarantees:
 * - Left hand attaches directly to the magazine base/body during pull-out, insert, and slap.
 * - No NaN outputs, smooth return to exact rest pose at p = 0 and p = 1.
 */
export function computeReloadPose(
  archetype: ReloadArchetype,
  mythic: MythicReloadTheme,
  progress01: number,
  a: ReloadRigAnchors,
  shellsToLoad: number,
  out: ReloadPoseOut,
): ReloadPoseOut {
  const p = progress01 < 0 ? 0 : progress01 > 1 ? 1 : progress01;

  // Reset defaults to exact rest state
  out.gunX = 0;
  out.gunY = 0;
  out.gunZ = 0;
  out.gunPitch = 0;
  out.gunYaw = 0;
  out.gunRoll = 0;
  out.magX = a.magRestX;
  out.magY = a.magRestY;
  out.magZ = a.magRestZ;
  out.magRotX = a.magBaseRotX;
  out.magRotY = 0;
  out.magRotZ = 0;
  out.magScale = 1;
  out.magVisible = true;
  out.dualLeftMagOffsetY = 0;
  out.dualLeftMagRotZ = 0;
  out.dropMagActive = false;
  out.dropMagOffsetX = 0;
  out.dropMagOffsetY = 0;
  out.dropMagOffsetZ = 0;
  out.dropMagRotX = 0;
  out.dropMagRotZ = 0;
  out.handX = a.leftRestX;
  out.handY = a.leftRestY;
  out.handZ = a.leftRestZ;
  out.handRotX = 0;
  out.handRotY = 0;
  out.handRotZ = 0;
  out.handFollowsMag = false;
  out.boltOffsetZ = 0;
  out.boltRotZ = 0;
  out.pumpOffsetZ = 0;
  out.cylOffsetX = 0;
  out.cylOffsetY = 0;
  out.cylRotZ = 0;
  out.cylSpinX = 0;
  out.shellVisible = false;
  out.shellX = a.portX;
  out.shellY = a.portY;
  out.shellZ = a.portZ;
  out.shellRotX = 0;
  out.fxIntensity = 0;
  out.saturnRingBoost = 0;
  out.dragonJawOpen = 0;

  // ==================== MYTHIC: AWP SATURN (orbiting rings + stardust mag!) ====================
  if (mythic === 'saturn') {
    const env = Math.sin(p * Math.PI);
    out.gunY = env * 0.065;
    out.gunPitch = env * 0.2;
    out.gunYaw = Math.sin(p * Math.PI * 2) * 0.16;
    out.gunRoll = env * -0.22;
    out.saturnRingBoost = env;
    out.fxIntensity = p >= 0.1 && p <= 0.88 ? Math.sin(seg(p, 0.1, 0.88) * Math.PI) : 0;

    if (p < 0.2) {
      const t = easeInOut(seg(p, 0, 0.2));
      out.magY = a.magRestY - t * 0.055;
      out.magRotY = t * Math.PI * 0.5;
      out.magScale = 1 - t * 0.35;
      out.handX = lerp(a.leftRestX, a.magRestX - 0.01, t);
      out.handY = lerp(a.leftRestY, out.magY - 0.025, t);
      out.handZ = lerp(a.leftRestZ, a.magRestZ, t);
      out.handFollowsMag = true;
    } else if (p < 0.78) {
      // Old mag dissolved into stardust; orbiting stardust reforms the new mag!
      out.magVisible = p > 0.62;
      const formT = easeOut(seg(p, 0.62, 0.78));
      out.magScale = p > 0.62 ? 0.25 + formT * 0.75 : 0.01;
      out.magY = a.magRestY - (1 - formT) * 0.06;
      out.magRotY = (1 - formT) * Math.PI * 1.4;
      // Left hand hovers gracefully beneath the forming magwell
      out.handX = a.magRestX - 0.025;
      out.handY = a.magRestY - 0.09 + Math.sin(p * Math.PI * 3) * 0.012;
      out.handZ = a.magRestZ;
      out.handRotZ = -0.35;
      out.handFollowsMag = true;
    } else {
      // Mag locks upward + quick mythic bolt snap
      const lockT = easeOut(seg(p, 0.78, 0.88));
      out.magY = lerp(a.magRestY - 0.01, a.magRestY, lockT);
      if (p >= 0.86 && p <= 0.98) {
        const bp = seg(p, 0.86, 0.98);
        out.boltOffsetZ = Math.sin(bp * Math.PI) * 0.06;
        out.boltRotZ = Math.sin(bp * Math.PI) * 0.52;
      }
      const retT = easeInOut(seg(p, 0.84, 1.0));
      out.handX = lerp(a.magRestX - 0.01, a.leftRestX, retT);
      out.handY = lerp(a.magRestY - 0.04, a.leftRestY, retT);
      out.handZ = lerp(a.magRestZ, a.leftRestZ, retT);
    }
    return out;
  }

  // ==================== MYTHIC: M4A1-S EMBER DRAGON (burning eject + flame reignite!) ====================
  if (mythic === 'ember_dragon') {
    const env = Math.sin(p * Math.PI);
    out.gunY = env * 0.032;
    out.gunRoll = -0.32 * env;
    out.gunPitch = 0.14 * env;
    out.fxIntensity = p >= 0.08 && p <= 0.82 ? Math.sin(seg(p, 0.08, 0.82) * Math.PI) : 0;
    out.dragonJawOpen = p >= 0.24 && p <= 0.72 ? 0.68 * Math.sin(seg(p, 0.24, 0.72) * Math.PI) : 0;

    if (p < 0.3) {
      const ejectT = easeInOut(seg(p, 0.04, 0.3));
      out.magVisible = p < 0.26;
      out.magY = a.magRestY - ejectT * 0.085;
      out.magScale = Math.max(0.2, 1 - ejectT * 0.65);
      out.magRotX = a.magBaseRotX - ejectT * 0.45;
      out.handX = lerp(a.leftRestX, a.magRestX - 0.01, easeInOut(seg(p, 0, 0.16)));
      out.handY = lerp(a.leftRestY, out.magY - 0.03, easeInOut(seg(p, 0, 0.16)));
      out.handZ = lerp(a.leftRestZ, a.magRestZ, easeInOut(seg(p, 0, 0.16)));
      out.handFollowsMag = true;
    } else if (p < 0.68) {
      out.magVisible = false;
      // Left hand channels flames beneath the open jaw -> magwell
      out.handX = a.magRestX - 0.02;
      out.handY = a.magRestY - 0.095 + Math.sin(seg(p, 0.3, 0.68) * Math.PI) * 0.03;
      out.handZ = lerp(a.magRestZ - 0.05, a.magRestZ, seg(p, 0.3, 0.68));
      out.handRotZ = -0.3;
    } else if (p < 0.84) {
      const ignT = easeOut(seg(p, 0.68, 0.78));
      out.magVisible = true;
      out.magScale = 0.25 + ignT * 0.75;
      out.magY = lerp(a.magRestY - 0.045, a.magRestY, ignT);
      // Slap baseplate
      const slapT = seg(p, 0.76, 0.84);
      out.handX = a.magRestX - 0.008;
      out.handY = out.magY - 0.048 + Math.sin(slapT * Math.PI) * 0.024;
      out.handZ = a.magRestZ;
      out.handFollowsMag = true;
    } else {
      // Quick rack charging handle + return
      const rackT = seg(p, 0.84, 0.94);
      out.boltOffsetZ = Math.sin(rackT * Math.PI) * 0.058;
      const retT = easeInOut(seg(p, 0.88, 1.0));
      out.handX = lerp(a.handleX - 0.015, a.leftRestX, retT);
      out.handY = lerp(a.handleY, a.leftRestY, retT);
      out.handZ = lerp(a.handleZ + out.boltOffsetZ, a.leftRestZ, retT);
    }
    return out;
  }

  // ==================== MYTHIC: GALAXY (dissolves into stars & reassembles!) ====================
  if (mythic === 'galaxy') {
    const env = Math.sin(p * Math.PI);
    out.gunY = env * 0.05;
    out.gunRoll = -0.28 * env;
    out.gunPitch = 0.16 * env;
    out.fxIntensity = p >= 0.1 && p <= 0.85 ? Math.sin(seg(p, 0.1, 0.85) * Math.PI) : 0;
    if (p < 0.28) {
      const t = easeInOut(seg(p, 0, 0.28));
      out.magY = a.magRestY - t * 0.07;
      out.magScale = Math.max(0.1, 1 - t * 0.85);
      out.magRotY = t * Math.PI;
      out.handX = lerp(a.leftRestX, a.magRestX - 0.01, t);
      out.handY = lerp(a.leftRestY, out.magY - 0.03, t);
      out.handZ = lerp(a.leftRestZ, a.magRestZ, t);
      out.handFollowsMag = true;
    } else if (p < 0.6) {
      out.magVisible = false;
      out.handX = a.magRestX - 0.02;
      out.handY = a.magRestY - 0.085;
      out.handZ = a.magRestZ;
      out.handRotZ = -0.4;
    } else if (p < 0.84) {
      const t = easeOut(seg(p, 0.6, 0.78));
      out.magVisible = true;
      out.magScale = 0.2 + t * 0.8;
      out.magY = lerp(a.magRestY - 0.055, a.magRestY, t);
      out.magRotY = (1 - t) * Math.PI * 1.2;
      out.handX = a.magRestX - 0.01;
      out.handY = out.magY - 0.04;
      out.handZ = a.magRestZ;
      out.handFollowsMag = true;
    } else {
      const rt = seg(p, 0.84, 0.94);
      out.boltOffsetZ = Math.sin(rt * Math.PI) * 0.05;
      const retT = easeInOut(seg(p, 0.9, 1.0));
      out.handX = lerp(a.magRestX, a.leftRestX, retT);
      out.handY = lerp(a.magRestY - 0.03, a.leftRestY, retT);
      out.handZ = lerp(a.magRestZ, a.leftRestZ, retT);
    }
    return out;
  }

  // ==================== SHOTGUN: SHELL-BY-SHELL THEN PUMP ====================
  if (archetype === 'shotgun') {
    const sched = getShotgunShellSchedule(shellsToLoad);
    const n = Math.max(1, shellsToLoad);
    // Tilt shotgun sideways so player clearly sees the bottom loading port
    const tiltEnv = p < 0.12 ? easeInOut(seg(p, 0, 0.12)) : p > 0.88 ? 1 - easeInOut(seg(p, 0.88, 1.0)) : 1;
    out.gunRoll = -0.48 * tiltEnv;
    out.gunPitch = 0.16 * tiltEnv;
    out.gunY = -0.025 * tiltEnv;

    if (p < sched.shellPhaseEnd) {
      const local = (p / sched.shellPhaseEnd) * n;
      const shellPhase = local - Math.floor(local); // 0..1 per shell
      out.shellVisible = shellPhase >= 0.08 && shellPhase <= 0.82;
      if (shellPhase < 0.55) {
        // Bring shell up from bottom-left pouch toward loading port
        const t = easeOut(seg(shellPhase, 0.08, 0.55));
        out.shellX = lerp(a.portX - 0.075, a.portX, t);
        out.shellY = lerp(a.portY - 0.115, a.portY - 0.012, t);
        out.shellZ = lerp(a.portZ + 0.08, a.portZ + 0.018, t);
        out.shellRotX = lerp(-0.45, -0.1, t);
      } else {
        // Push shell straight forward into the tubular magazine
        const t = easeInOut(seg(shellPhase, 0.55, 0.82));
        out.shellX = a.portX;
        out.shellY = lerp(a.portY - 0.012, a.portY + 0.004, t);
        out.shellZ = lerp(a.portZ + 0.018, a.portZ - 0.032, t);
        out.shellRotX = 0;
      }
      // Left hand grips the shell and pushes it into the port
      out.handX = out.shellX - 0.018;
      out.handY = out.shellY - 0.022;
      out.handZ = out.shellZ + 0.02;
      out.handRotZ = -0.35;
      out.handFollowsMag = true;
    } else {
      // Final pump rack: left hand snaps forward to forend, pulls back, pushes forward, then rests cleanly!
      const pt = seg(p, sched.pumpStart, 0.96);
      const pumpPull = Math.sin(pt * Math.PI);
      out.pumpOffsetZ = pumpPull * 0.082;
      const toPump = easeInOut(seg(p, sched.pumpStart, sched.pumpStart + 0.06));
      const pumpX = a.leftRestX;
      const pumpY = a.leftRestY;
      const pumpZ = a.pumpRestZ + out.pumpOffsetZ;
      if (p < 0.92) {
        out.handX = lerp(a.portX - 0.02, pumpX, toPump);
        out.handY = lerp(a.portY - 0.02, pumpY, toPump);
        out.handZ = lerp(a.portZ + 0.02, pumpZ, toPump);
      } else {
        const retT = easeInOut(seg(p, 0.92, 1.0));
        out.handX = lerp(pumpX, a.leftRestX, retT);
        out.handY = lerp(pumpY, a.leftRestY, retT);
        out.handZ = lerp(pumpZ, a.leftRestZ, retT);
      }
    }
    return out;
  }

  // ==================== REVOLVER: SWING OUT, DUMP/SPIN, SPEEDLOAD, SNAP SHUT ====================
  if (archetype === 'revolver') {
    if (p < 0.2) {
      // Tilt gun sideways & pop fluted cylinder out to the left
      const t = easeOut(seg(p, 0, 0.2));
      out.gunRoll = -0.45 * t;
      out.gunPitch = 0.24 * t;
      out.cylOffsetX = -0.042 * t;
      out.cylOffsetY = -0.008 * t;
      out.cylRotZ = 0.42 * t;
      out.handX = lerp(a.leftRestX, a.cylRestX - 0.04, t);
      out.handY = lerp(a.leftRestY, a.cylRestY - 0.02, t);
      out.handZ = lerp(a.leftRestZ, a.cylRestZ, t);
      out.handFollowsMag = true;
    } else if (p < 0.72) {
      // Hold tilted open, spin cylinder, drop spent brass & push speedloader in
      out.gunRoll = -0.45;
      out.gunPitch = 0.24 + (p < 0.42 ? Math.sin(seg(p, 0.2, 0.42) * Math.PI) * 0.22 : 0);
      out.cylOffsetX = -0.042;
      out.cylOffsetY = -0.008;
      out.cylRotZ = 0.42;
      out.cylSpinX = seg(p, 0.22, 0.56) * Math.PI * 4;
      const loadT = seg(p, 0.44, 0.7);
      out.shellVisible = loadT > 0.05 && loadT < 0.92;
      out.shellX = a.cylRestX - 0.042;
      out.shellY = a.cylRestY - 0.008;
      out.shellZ = lerp(a.cylRestZ + 0.095, a.cylRestZ + 0.015, easeOut(loadT));
      out.handX = out.shellX - 0.018;
      out.handY = out.shellY - 0.025;
      out.handZ = out.shellZ + 0.035;
      out.handFollowsMag = true;
    } else {
      // Flick cylinder shut with authority & spin settle
      const closeT = easeInOut(seg(p, 0.72, 0.86));
      out.gunRoll = lerp(-0.45, 0, easeInOut(seg(p, 0.76, 1.0)));
      out.gunPitch = lerp(0.24, 0, easeInOut(seg(p, 0.76, 1.0)));
      out.cylOffsetX = -0.042 * (1 - closeT);
      out.cylOffsetY = -0.008 * (1 - closeT);
      out.cylRotZ = 0.42 * (1 - closeT);
      out.cylSpinX = (1 - closeT) * Math.PI;
      const retT = easeInOut(seg(p, 0.8, 1.0));
      out.handX = lerp(a.cylRestX - 0.035, a.leftRestX, retT);
      out.handY = lerp(a.cylRestY - 0.02, a.leftRestY, retT);
      out.handZ = lerp(a.cylRestZ + 0.02, a.leftRestZ, retT);
    }
    return out;
  }

  // ==================== DUAL BERETTAS: DROP BOTH MAGS, INSERT, RACK ====================
  if (archetype === 'dual') {
    const dip = Math.sin(p * Math.PI);
    out.gunY = -dip * 0.08;
    out.gunPitch = -dip * 0.34;
    if (p < 0.32) {
      const t = easeInOut(seg(p, 0.06, 0.32));
      out.magY = a.magRestY - t * 0.2;
      out.dualLeftMagOffsetY = -t * 0.2;
      out.magRotZ = -t * 0.25;
      out.dualLeftMagRotZ = t * 0.25;
      out.magVisible = p < 0.28;
    } else if (p < 0.68) {
      const t = easeOut(seg(p, 0.36, 0.66));
      out.magVisible = true;
      out.magY = lerp(a.magRestY - 0.19, a.magRestY, t);
      out.dualLeftMagOffsetY = lerp(-0.19, 0, t);
    } else {
      const rackT = seg(p, 0.72, 0.9);
      out.boltOffsetZ = Math.sin(rackT * Math.PI) * 0.046;
    }
    return out;
  }

  // ==================== STANDARD MAG-FED: PISTOL / SMG / RIFLE / MG / SNIPER ====================
  const tiltRoll = archetype === 'pistol' ? -0.36 : archetype === 'sniper' ? -0.28 : -0.34;
  const tiltPitch = archetype === 'pistol' ? 0.18 : 0.12;
  const tiltEnv = p < 0.14 ? easeInOut(seg(p, 0, 0.14)) : p > 0.88 ? 1 - easeInOut(seg(p, 0.88, 1.0)) : 1;
  out.gunRoll = tiltRoll * tiltEnv;
  out.gunPitch = tiltPitch * tiltEnv;
  out.gunY = -0.024 * tiltEnv;

  const dropSign = a.isTopMag ? 1 : -1;
  const pullDist = archetype === 'pistol' ? 0.135 : archetype === 'sniper' ? 0.15 : 0.165;

  if (p < 0.16) {
    // Beat 1: Left hand reaches cleanly to grip the magazine
    const t = easeInOut(seg(p, 0, 0.16));
    out.handX = lerp(a.leftRestX, a.magRestX - 0.012, t);
    out.handY = lerp(a.leftRestY, a.magRestY + dropSign * 0.018, t);
    out.handZ = lerp(a.leftRestZ, a.magRestZ + 0.008, t);
    out.handRotZ = lerp(0, -0.22, t);
    out.handFollowsMag = true;
  } else if (p < 0.34) {
    // Beat 2: Left hand pulls the empty magazine cleanly out of the magwell
    const t = easeInOut(seg(p, 0.16, 0.34));
    out.magY = a.magRestY + dropSign * t * pullDist;
    out.magZ = a.magRestZ + (archetype === 'pistol' ? t * 0.045 : 0);
    out.magRotX = a.magBaseRotX + (archetype === 'rifle' ? -t * 0.25 : 0);
    // Hand stays rigidly attached to the pulled mag!
    out.handX = a.magRestX - 0.012;
    out.handY = out.magY + dropSign * 0.018;
    out.handZ = out.magZ + 0.008;
    out.handRotZ = -0.22;
    out.handFollowsMag = true;
  } else if (p < 0.44) {
    // Beat 3: Old mag drops away with gravity while left hand grabs fresh mag
    const dtDrop = seg(p, 0.34, 0.62);
    out.magVisible = false;
    out.dropMagActive = true;
    out.dropMagOffsetX = -dtDrop * 0.05;
    out.dropMagOffsetY = dropSign * pullDist - dtDrop * dtDrop * 0.38;
    out.dropMagOffsetZ = dtDrop * 0.04;
    out.dropMagRotX = -dtDrop * 1.1;
    out.dropMagRotZ = dtDrop * 0.6;

    const grabT = easeInOut(seg(p, 0.34, 0.44));
    out.handX = lerp(a.magRestX - 0.012, a.magRestX - 0.045, grabT);
    out.handY = lerp(a.magRestY + dropSign * pullDist, a.magRestY + dropSign * (pullDist + 0.09), grabT);
    out.handZ = lerp(a.magRestZ + 0.008, a.magRestZ + 0.045, grabT);
  } else if (p < 0.62) {
    // Beat 4: Left hand brings fresh mag up and inserts it straight into the magwell!
    const dtDrop = seg(p, 0.34, 0.62);
    out.dropMagActive = dtDrop < 0.98;
    out.dropMagOffsetX = -dtDrop * 0.05;
    out.dropMagOffsetY = dropSign * pullDist - dtDrop * dtDrop * 0.38;
    out.dropMagOffsetZ = dtDrop * 0.04;
    out.dropMagRotX = -dtDrop * 1.1;
    out.dropMagRotZ = dtDrop * 0.6;

    const t = easeOut(seg(p, 0.44, 0.62));
    out.magVisible = true;
    out.magX = lerp(a.magRestX - 0.035, a.magRestX, t);
    out.magY = lerp(a.magRestY + dropSign * (pullDist + 0.055), a.magRestY, t);
    out.magZ = lerp(a.magRestZ + (archetype === 'pistol' ? 0.055 : 0.01), a.magRestZ, t);
    out.magRotX = a.magBaseRotX + (1 - t) * (archetype === 'rifle' ? -0.2 : 0.08);
    // Hand stays rigidly attached to fresh mag!
    out.handX = out.magX - 0.012;
    out.handY = out.magY + dropSign * 0.018;
    out.handZ = out.magZ + 0.008;
    out.handRotZ = -0.22;
    out.handFollowsMag = true;
  } else if (p < 0.72) {
    // Beat 5: Firm palm slap on the magazine baseplate to seat the catch!
    const st = seg(p, 0.62, 0.72);
    const slapBump = Math.sin(st * Math.PI);
    out.magY = a.magRestY - dropSign * slapBump * 0.008;
    out.gunY += slapBump * 0.014;
    out.handX = a.magRestX - 0.008;
    out.handY = a.magRestY + dropSign * (0.046 - slapBump * 0.028);
    out.handZ = a.magRestZ + 0.008;
    out.handRotZ = -0.1;
    out.handFollowsMag = true;
  } else if (p < 0.92) {
    // Beat 6: Left hand moves to charging handle / slide / sniper bolt and cycles it!
    const reachT = easeInOut(seg(p, 0.72, 0.78));
    if (archetype === 'sniper') {
      // Sniper 4-step bolt cycle: lift handle -> pull back -> push forward -> lock down!
      const bp = seg(p, 0.76, 0.92);
      if (bp < 0.25) {
        out.boltRotZ = easeOut(bp / 0.25) * 0.65;
      } else if (bp < 0.55) {
        out.boltRotZ = 0.65;
        out.boltOffsetZ = easeInOut((bp - 0.25) / 0.3) * 0.072;
      } else if (bp < 0.82) {
        out.boltRotZ = 0.65;
        out.boltOffsetZ = (1 - easeInOut((bp - 0.55) / 0.27)) * 0.072;
      } else {
        out.boltRotZ = (1 - easeInOut((bp - 0.82) / 0.18)) * 0.65;
      }
      out.gunRoll = tiltRoll + Math.sin(bp * Math.PI) * 0.18;
    } else {
      // Pistol slide / SMG or Rifle charging handle pull-back & snap release
      const rp = seg(p, 0.76, 0.9);
      const back = rp < 0.55 ? easeInOut(rp / 0.55) : 1 - easeOut((rp - 0.55) / 0.45);
      out.boltOffsetZ = back * (archetype === 'pistol' ? 0.048 : 0.062);
    }
    out.handX = lerp(a.magRestX - 0.008, a.handleX - 0.012, reachT);
    out.handY = lerp(a.magRestY + dropSign * 0.04, a.handleY - 0.004, reachT);
    out.handZ = lerp(a.magRestZ + 0.008, a.handleZ + out.boltOffsetZ, reachT);
    out.handRotZ = lerp(-0.1, 0.12, reachT);
  } else {
    // Beat 7: Return smoothly back to rest grip
    const retT = easeInOut(seg(p, 0.92, 1.0));
    out.handX = lerp(a.handleX - 0.012, a.leftRestX, retT);
    out.handY = lerp(a.handleY - 0.004, a.leftRestY, retT);
    out.handZ = lerp(a.handleZ, a.leftRestZ, retT);
    out.handRotZ = lerp(0.12, 0, retT);
  }

  return out;
}
