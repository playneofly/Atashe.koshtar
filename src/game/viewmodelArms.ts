import * as THREE from 'three';
import { TeamId, WeaponSubType } from './types';

export type Vec3Tuple = [number, number, number];

export interface WeaponGripProfile {
  /** Local position inside weapon root where the right palm anchors */
  rightGripPos: Vec3Tuple;
  /** Local Euler rotation (radians) of the right hand/wrist */
  rightGripRot: Vec3Tuple;
  /** Local position inside weapon root where the left palm anchors */
  leftGripPos: Vec3Tuple;
  /** Local Euler rotation (radians) of the left hand/wrist */
  leftGripRot: Vec3Tuple;
  /** Extra curl on right index finger so it rests cleanly on the trigger */
  triggerFingerCurl: number;
  /** 0 = tight pistol wrap, 1 = wide foregrip clamp */
  supportFingerSpread: number;
  /** Whether the left hand holds a second weapon (Dual Berettas) */
  dualWield: boolean;
  /** Whether the left hand stays lowered/off-weapon during idle (knife/taser) */
  oneHanded: boolean;
  /** Mag-well offset relative to weapon root for reload hand travel */
  magWellPos: Vec3Tuple;
  /** Charging handle / slide offset for rack animation at end of reload */
  boltPos: Vec3Tuple;
}

export interface FingerJoint {
  pivot: THREE.Group;
  distal: THREE.Group;
}

export interface ArticulatedHandRig {
  root: THREE.Group;
  sleeve: THREE.Mesh;
  cuff: THREE.Mesh;
  wrist: THREE.Group;
  palm: THREE.Mesh;
  knucklePlate: THREE.Mesh;
  thumb: FingerJoint;
  fingers: [FingerJoint, FingerJoint, FingerJoint, FingerJoint]; // index, middle, ring, pinky
}

export interface ViewmodelArmsRig {
  root: THREE.Group;
  right: ArticulatedHandRig;
  left: ArticulatedHandRig;
  setTeamColors: (team: TeamId) => void;
  applyPose: (pose: ViewmodelArmPoseInput) => void;
  dispose: () => void;
}

export interface ViewmodelArmPoseInput {
  profile: WeaponGripProfile;
  /** 0 = idle, 0..1 active reload */
  reloadProgress: number;
  /** 0 = idle, 0..1 inspect spin/tilt */
  inspectProgress: number;
  /** 0 = fully equipped, 0..1 equip/switch transition (1 = just drawn) */
  switchProgress: number;
  /** Subtle firing recoil impulse (0..1) */
  recoilKick?: number;
  /** Walk sway offsets in meters */
  bobX?: number;
  bobY?: number;
}

export interface ComputedHandTransform {
  pos: Vec3Tuple;
  rot: Vec3Tuple;
  indexCurl: number;
  gripCurl: number;
  thumbCurl: number;
}

export interface ComputedArmsPose {
  right: ComputedHandTransform;
  left: ComputedHandTransform;
}

export interface TeamSleevePalette {
  sleeve: number;
  cuff: number;
  glove: number;
  knuckle: number;
  skin: number;
}

export const TEAM_SLEEVE_PALETTES: Record<TeamId, TeamSleevePalette> = {
  blue: {
    sleeve: 0x244c78,
    cuff: 0x4fc3f7,
    glove: 0x202630,
    knuckle: 0x354457,
    skin: 0xe8b589,
  },
  red: {
    sleeve: 0x6e2a24,
    cuff: 0xff8a50,
    glove: 0x2a2322,
    knuckle: 0x4a3530,
    skin: 0xd9a074,
  },
};

const DEFAULT_RIFLE_GRIP: WeaponGripProfile = {
  rightGripPos: [0.0, -0.055, 0.145],
  rightGripRot: [0.18, 0.0, 0.04],
  leftGripPos: [-0.012, -0.042, -0.14],
  leftGripRot: [0.22, -0.45, -0.35],
  triggerFingerCurl: 0.72,
  supportFingerSpread: 0.85,
  dualWield: false,
  oneHanded: false,
  magWellPos: [0.0, -0.14, 0.02],
  boltPos: [0.035, 0.045, 0.06],
};

const DEFAULT_SMG_GRIP: WeaponGripProfile = {
  rightGripPos: [0.0, -0.05, 0.12],
  rightGripRot: [0.16, 0.0, 0.04],
  leftGripPos: [-0.01, -0.04, -0.095],
  leftGripRot: [0.2, -0.42, -0.32],
  triggerFingerCurl: 0.74,
  supportFingerSpread: 0.65,
  dualWield: false,
  oneHanded: false,
  magWellPos: [0.0, -0.13, 0.01],
  boltPos: [-0.03, 0.045, -0.02],
};

const DEFAULT_SNIPER_GRIP: WeaponGripProfile = {
  rightGripPos: [0.0, -0.055, 0.18],
  rightGripRot: [0.15, 0.0, 0.03],
  leftGripPos: [-0.014, -0.042, -0.18],
  leftGripRot: [0.22, -0.48, -0.34],
  triggerFingerCurl: 0.68,
  supportFingerSpread: 0.9,
  dualWield: false,
  oneHanded: false,
  magWellPos: [0.0, -0.13, 0.04],
  boltPos: [0.045, 0.055, 0.11],
};

const DEFAULT_SHOTGUN_GRIP: WeaponGripProfile = {
  rightGripPos: [0.0, -0.055, 0.165],
  rightGripRot: [0.2, 0.0, 0.04],
  leftGripPos: [-0.008, -0.05, -0.165],
  leftGripRot: [0.18, -0.25, -0.28],
  triggerFingerCurl: 0.72,
  supportFingerSpread: 0.95,
  dualWield: false,
  oneHanded: false,
  magWellPos: [0.0, -0.11, -0.02],
  boltPos: [-0.01, -0.04, -0.13],
};

const DEFAULT_MG_GRIP: WeaponGripProfile = {
  rightGripPos: [0.0, -0.065, 0.18],
  rightGripRot: [0.18, 0.0, 0.05],
  leftGripPos: [-0.018, -0.055, -0.16],
  leftGripRot: [0.24, -0.5, -0.38],
  triggerFingerCurl: 0.76,
  supportFingerSpread: 1.0,
  dualWield: false,
  oneHanded: false,
  magWellPos: [0.0, -0.16, 0.01],
  boltPos: [0.048, 0.05, 0.05],
};

const DEFAULT_PISTOL_GRIP: WeaponGripProfile = {
  rightGripPos: [0.0, -0.048, 0.065],
  rightGripRot: [0.12, 0.0, 0.02],
  leftGripPos: [-0.022, -0.056, 0.055],
  leftGripRot: [0.16, -0.36, -0.2],
  triggerFingerCurl: 0.7,
  supportFingerSpread: 0.28,
  dualWield: false,
  oneHanded: false,
  magWellPos: [0.0, -0.145, 0.065],
  boltPos: [0.0, 0.042, 0.03],
};

const DEFAULT_KNIFE_GRIP: WeaponGripProfile = {
  rightGripPos: [0.0, -0.038, 0.03],
  rightGripRot: [0.35, -0.2, 0.28],
  leftGripPos: [-0.26, -0.24, 0.08],
  leftGripRot: [0.4, 0.25, -0.25],
  triggerFingerCurl: 1.15,
  supportFingerSpread: 0.2,
  dualWield: false,
  oneHanded: true,
  magWellPos: [0.0, -0.04, 0.03],
  boltPos: [0.0, 0.0, 0.0],
};

const DEFAULT_DUAL_GRIP: WeaponGripProfile = {
  rightGripPos: [0.095, -0.048, 0.065],
  rightGripRot: [0.12, 0.0, 0.03],
  leftGripPos: [-0.095, -0.048, 0.065],
  leftGripRot: [0.12, 0.0, -0.03],
  triggerFingerCurl: 0.72,
  supportFingerSpread: 0.28,
  dualWield: true,
  oneHanded: false,
  magWellPos: [0.0, -0.15, 0.065],
  boltPos: [0.0, 0.042, 0.03],
};

/**
 * Per-weapon grip points tuned in weapon-local space (+Y up, -Z forward).
 * Keeps hands anchored against the grip/foregrip so guns never float or clip.
 */
export const WEAPON_GRIP_PROFILES: Record<string, WeaponGripProfile> = {
  // Rifles
  ak47: { ...DEFAULT_RIFLE_GRIP, leftGripPos: [-0.012, -0.046, -0.165], magWellPos: [0.0, -0.155, -0.01] },
  m4a4: { ...DEFAULT_RIFLE_GRIP, leftGripPos: [-0.012, -0.042, -0.155] },
  m4a1s: { ...DEFAULT_RIFLE_GRIP, leftGripPos: [-0.012, -0.042, -0.165], magWellPos: [0.0, -0.145, 0.015] },
  famas: { ...DEFAULT_RIFLE_GRIP, rightGripPos: [0.0, -0.052, 0.09], leftGripPos: [-0.01, -0.042, -0.12], magWellPos: [0.0, -0.14, 0.16] },
  galil: { ...DEFAULT_RIFLE_GRIP, leftGripPos: [-0.012, -0.045, -0.145] },
  aug: { ...DEFAULT_RIFLE_GRIP, rightGripPos: [0.0, -0.052, 0.08], leftGripPos: [-0.01, -0.048, -0.125], magWellPos: [0.0, -0.145, 0.17] },
  sg553: { ...DEFAULT_RIFLE_GRIP, leftGripPos: [-0.012, -0.046, -0.14] },

  // Snipers
  awp: { ...DEFAULT_SNIPER_GRIP, leftGripPos: [-0.015, -0.044, -0.195] },
  ssg08: { ...DEFAULT_SNIPER_GRIP, rightGripPos: [0.0, -0.052, 0.165], leftGripPos: [-0.012, -0.04, -0.175] },

  // SMGs
  p90: { ...DEFAULT_SMG_GRIP, rightGripPos: [0.0, -0.048, 0.075], leftGripPos: [-0.008, -0.042, -0.075], magWellPos: [0.0, 0.055, 0.06] },
  mp9: { ...DEFAULT_SMG_GRIP, leftGripPos: [-0.01, -0.048, -0.08] },
  mp5sd: { ...DEFAULT_SMG_GRIP, leftGripPos: [-0.012, -0.042, -0.115] },
  mac10: { ...DEFAULT_SMG_GRIP, rightGripPos: [0.0, -0.048, 0.07], leftGripPos: [-0.014, -0.052, -0.045] },
  ump45: { ...DEFAULT_SMG_GRIP, leftGripPos: [-0.012, -0.044, -0.11] },

  // Heavy
  m249: { ...DEFAULT_MG_GRIP },
  negev: { ...DEFAULT_MG_GRIP, leftGripPos: [-0.02, -0.058, -0.175] },

  // Shotguns
  nova: { ...DEFAULT_SHOTGUN_GRIP },
  xm1014: { ...DEFAULT_SHOTGUN_GRIP, leftGripPos: [-0.01, -0.048, -0.155] },
  sawedoff: { ...DEFAULT_SHOTGUN_GRIP, rightGripPos: [0.0, -0.05, 0.11], leftGripPos: [-0.01, -0.048, -0.11] },

  // Pistols
  usps: { ...DEFAULT_PISTOL_GRIP },
  glock18: { ...DEFAULT_PISTOL_GRIP },
  deagle: { ...DEFAULT_PISTOL_GRIP, rightGripPos: [0.0, -0.052, 0.072], leftGripPos: [-0.024, -0.06, 0.06] },
  p250: { ...DEFAULT_PISTOL_GRIP },
  fiveseven: { ...DEFAULT_PISTOL_GRIP },
  tec9: { ...DEFAULT_PISTOL_GRIP, leftGripPos: [-0.016, -0.058, -0.02], magWellPos: [0.0, -0.15, -0.02] },
  cz75: { ...DEFAULT_PISTOL_GRIP, leftGripPos: [-0.016, -0.058, -0.015] },
  revolver: { ...DEFAULT_PISTOL_GRIP, rightGripPos: [0.0, -0.054, 0.075], boltPos: [0.0, 0.03, 0.01] },
  dualberettas: { ...DEFAULT_DUAL_GRIP },
  dual_berettas: { ...DEFAULT_DUAL_GRIP },

  // Melee & utility
  knife: { ...DEFAULT_KNIFE_GRIP },
  karambit: { ...DEFAULT_KNIFE_GRIP, rightGripRot: [0.42, -0.35, 0.45] },
  bayonet: { ...DEFAULT_KNIFE_GRIP, rightGripRot: [0.3, -0.18, 0.24] },
  taser: { ...DEFAULT_PISTOL_GRIP, oneHanded: true, leftGripPos: [-0.25, -0.25, 0.08] },
};

/**
 * Resolves the grip profile for any weapon ID with safe category fallbacks.
 */
export function getWeaponGripProfile(
  weaponId: string,
  subType?: WeaponSubType,
  dualWield = false,
): WeaponGripProfile {
  if (dualWield) return { ...DEFAULT_DUAL_GRIP };
  const exact = WEAPON_GRIP_PROFILES[weaponId];
  if (exact) return exact;
  switch (subType) {
    case 'sniper':
      return DEFAULT_SNIPER_GRIP;
    case 'smg':
      return DEFAULT_SMG_GRIP;
    case 'shotgun':
      return DEFAULT_SHOTGUN_GRIP;
    case 'mg':
      return DEFAULT_MG_GRIP;
    case 'pistol':
      return DEFAULT_PISTOL_GRIP;
    case 'melee':
    case 'taser':
      return DEFAULT_KNIFE_GRIP;
    default:
      return DEFAULT_RIFLE_GRIP;
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerp3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Keeps hand anchors bounded near the weapon frame so extreme animation offsets
 * never detach/float hands off the weapon or clip straight through the camera.
 */
export function clampHandToGripBounds(pos: Vec3Tuple): Vec3Tuple {
  return [
    clamp(pos[0], -0.34, 0.34),
    clamp(pos[1], -0.32, 0.14),
    clamp(pos[2], -0.34, 0.3),
  ];
}

/**
 * Pure animation solver computing left & right hand transforms across
 * idle, reload (pouch → mag insert → bolt rack), inspect, and equip/switch.
 */
export function computeViewmodelArmPose(input: ViewmodelArmPoseInput): ComputedArmsPose {
  const { profile } = input;
  const rP = clamp(input.reloadProgress, 0, 1);
  const iP = clamp(input.inspectProgress, 0, 1);
  const sP = clamp(input.switchProgress, 0, 1);
  const kick = clamp(input.recoilKick ?? 0, 0, 1);
  const bobX = input.bobX ?? 0;
  const bobY = input.bobY ?? 0;

  let rPos: Vec3Tuple = [profile.rightGripPos[0] + bobX * 0.4, profile.rightGripPos[1] + bobY * 0.4, profile.rightGripPos[2] + kick * 0.032];
  let rRot: Vec3Tuple = [profile.rightGripRot[0] + kick * 0.09, profile.rightGripRot[1], profile.rightGripRot[2]];
  let lPos: Vec3Tuple = [profile.leftGripPos[0] + bobX * 0.4, profile.leftGripPos[1] + bobY * 0.4, profile.leftGripPos[2] + kick * 0.028];
  let lRot: Vec3Tuple = [profile.leftGripRot[0] + kick * 0.08, profile.leftGripRot[1], profile.leftGripRot[2]];

  let rIndexCurl = profile.triggerFingerCurl + kick * 0.25;
  let rGripCurl = 1.05;
  let rThumbCurl = 0.72;
  let lIndexCurl = 0.85;
  let lGripCurl = 0.92 + (1 - profile.supportFingerSpread) * 0.15;
  let lThumbCurl = 0.68;

  // Equip / switch drop-and-raise transition
  if (sP > 0.001) {
    const drop = Math.sin(sP * Math.PI * 0.5);
    rPos = [rPos[0] + drop * 0.04, rPos[1] - drop * 0.16, rPos[2] + drop * 0.06];
    lPos = [lPos[0] - drop * 0.04, lPos[1] - drop * 0.18, lPos[2] + drop * 0.06];
    rRot = [rRot[0] - drop * 0.45, rRot[1], rRot[2] + drop * 0.2];
    lRot = [lRot[0] - drop * 0.45, lRot[1], lRot[2] - drop * 0.2];
  }

  // Reload animation (left hand: pull mag -> pouch -> insert mag -> rack bolt)
  if (rP > 0.001 && !profile.oneHanded) {
    const tilt = Math.sin(rP * Math.PI);
    rRot = [rRot[0] - tilt * 0.16, rRot[1] + tilt * 0.12, rRot[2] + tilt * 0.22];
    if (profile.dualWield) {
      // Both hands dip briefly to reload dual pistols synchronously
      const dip = Math.sin(rP * Math.PI);
      rPos = [rPos[0], rPos[1] - dip * 0.14, rPos[2] + dip * 0.05];
      lPos = [lPos[0], lPos[1] - dip * 0.14, lPos[2] + dip * 0.05];
      lIndexCurl = 0.55;
      rIndexCurl = 0.55;
    } else {
      const pouchPos: Vec3Tuple = [-0.18, -0.28, 0.12];
      if (rP < 0.25) {
        const t = rP / 0.25;
        lPos = lerp3(lPos, profile.magWellPos, t);
        lRot = lerp3(lRot, [0.35, -0.2, -0.1], t);
      } else if (rP < 0.5) {
        const t = (rP - 0.25) / 0.25;
        lPos = lerp3(profile.magWellPos, pouchPos, t);
        lGripCurl = 0.55;
      } else if (rP < 0.78) {
        const t = (rP - 0.5) / 0.28;
        lPos = lerp3(pouchPos, profile.magWellPos, t);
        lGripCurl = 1.1;
      } else if (rP < 0.92) {
        const t = (rP - 0.78) / 0.14;
        lPos = lerp3(profile.magWellPos, profile.boltPos, t);
        lIndexCurl = 1.05;
        lGripCurl = 0.75;
      } else {
        const t = (rP - 0.92) / 0.08;
        lPos = lerp3(profile.boltPos, profile.leftGripPos, t);
      }
    }
  }

  // Inspect animation (subtle roll/tilt presentation keeping hands attached)
  if (iP > 0.001) {
    const wave = Math.sin(iP * Math.PI);
    const sway = Math.sin(iP * Math.PI * 2);
    rRot = [rRot[0] + wave * 0.24, rRot[1] + sway * 0.26, rRot[2] - wave * 0.22];
    if (!profile.oneHanded && !profile.dualWield) {
      lPos = [lPos[0] + wave * 0.025, lPos[1] + wave * 0.03, lPos[2] - wave * 0.015];
      lRot = [lRot[0] + wave * 0.18, lRot[1] + sway * 0.2, lRot[2] + wave * 0.15];
    }
    rIndexCurl = lerp(rIndexCurl, 0.35, wave);
  }

  return {
    right: {
      pos: clampHandToGripBounds(rPos),
      rot: rRot,
      indexCurl: clamp(rIndexCurl, 0, 1.4),
      gripCurl: clamp(rGripCurl, 0, 1.4),
      thumbCurl: clamp(rThumbCurl, 0, 1.3),
    },
    left: {
      pos: clampHandToGripBounds(lPos),
      rot: lRot,
      indexCurl: clamp(lIndexCurl, 0, 1.4),
      gripCurl: clamp(lGripCurl, 0, 1.4),
      thumbCurl: clamp(lThumbCurl, 0, 1.3),
    },
  };
}

function buildFinger(
  gloveMat: THREE.Material,
  skinMat: THREE.Material,
  length1: number,
  length2: number,
  width: number,
  disposables: { geometries: THREE.BufferGeometry[] },
  fingerlessTip = false,
): FingerJoint {
  const pivot = new THREE.Group();
  const seg1Geo = new THREE.BoxGeometry(width, width * 0.92, length1);
  const seg2Geo = new THREE.BoxGeometry(width * 0.9, width * 0.85, length2);
  disposables.geometries.push(seg1Geo, seg2Geo);

  const seg1 = new THREE.Mesh(seg1Geo, gloveMat);
  seg1.position.set(0, 0, -length1 * 0.5);
  pivot.add(seg1);

  const distal = new THREE.Group();
  distal.position.set(0, 0, -length1);
  const seg2 = new THREE.Mesh(seg2Geo, fingerlessTip ? skinMat : gloveMat);
  seg2.position.set(0, 0, -length2 * 0.5);
  distal.add(seg2);
  pivot.add(distal);

  return { pivot, distal };
}

function buildArticulatedHand(
  side: -1 | 1,
  sleeveMat: THREE.Material,
  cuffMat: THREE.Material,
  gloveMat: THREE.Material,
  knuckleMat: THREE.Material,
  skinMat: THREE.Material,
  disposables: { geometries: THREE.BufferGeometry[] },
): ArticulatedHandRig {
  const root = new THREE.Group();

  // Low-poly tapered forearm sleeve extending back toward the camera shoulder
  const sleeveGeo = new THREE.BoxGeometry(0.088, 0.082, 0.34);
  const cuffGeo = new THREE.BoxGeometry(0.094, 0.088, 0.048);
  const palmGeo = new THREE.BoxGeometry(0.078, 0.036, 0.086);
  const knuckleGeo = new THREE.BoxGeometry(0.08, 0.02, 0.028);
  disposables.geometries.push(sleeveGeo, cuffGeo, palmGeo, knuckleGeo);

  const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
  sleeve.position.set(side * 0.025, -0.015, 0.215);
  sleeve.rotation.set(-0.08, side * 0.09, 0);
  root.add(sleeve);

  const cuff = new THREE.Mesh(cuffGeo, cuffMat);
  cuff.position.set(side * 0.008, -0.004, 0.056);
  root.add(cuff);

  const wrist = new THREE.Group();
  root.add(wrist);

  const palm = new THREE.Mesh(palmGeo, gloveMat);
  palm.position.set(0, 0, -0.006);
  wrist.add(palm);

  const knucklePlate = new THREE.Mesh(knuckleGeo, knuckleMat);
  knucklePlate.position.set(0, 0.018, -0.038);
  wrist.add(knucklePlate);

  // Thumb on inner edge of palm
  const thumb = buildFinger(gloveMat, skinMat, 0.032, 0.024, 0.019, disposables, true);
  thumb.pivot.position.set(-side * 0.038, -0.002, -0.018);
  thumb.pivot.rotation.y = side * 0.68;
  wrist.add(thumb.pivot);

  // 4 fingers (index, middle, ring, pinky)
  const specs: [number, number, number, number][] = [
    [-side * 0.027, 0.036, 0.028, 0.017], // index (trigger)
    [-side * 0.009, 0.04, 0.03, 0.017],   // middle
    [side * 0.009, 0.037, 0.028, 0.016],  // ring
    [side * 0.027, 0.03, 0.024, 0.015],   // pinky
  ];

  const fingers = specs.map(([fx, l1, l2, w]) => {
    const f = buildFinger(gloveMat, skinMat, l1, l2, w, disposables, true);
    f.pivot.position.set(fx, 0.002, -0.048);
    wrist.add(f.pivot);
    return f;
  }) as [FingerJoint, FingerJoint, FingerJoint, FingerJoint];

  return { root, sleeve, cuff, wrist, palm, knucklePlate, thumb, fingers };
}

function applyFingerCurl(hand: ArticulatedHandRig, indexCurl: number, gripCurl: number, thumbCurl: number): void {
  const [index, middle, ring, pinky] = hand.fingers;
  index.pivot.rotation.x = indexCurl * 0.55;
  index.distal.rotation.x = indexCurl * 0.72;

  for (const f of [middle, ring, pinky]) {
    f.pivot.rotation.x = gripCurl * 0.62;
    f.distal.rotation.x = gripCurl * 0.78;
  }
  hand.thumb.pivot.rotation.x = thumbCurl * 0.45;
  hand.thumb.distal.rotation.x = thumbCurl * 0.65;
}

/**
 * Creates a pair of low-poly gloved viewmodel hands with articulated fingers
 * and team-colored tactical sleeves. Attach `rig.root` directly to the weapon
 * container so hands move rigidly with weapon sway, recoil, reload, and inspect.
 */
export function createViewmodelArmsRig(initialTeam: TeamId = 'blue'): ViewmodelArmsRig {
  const root = new THREE.Group();
  root.name = 'viewmodel-arms-root';

  const palette = TEAM_SLEEVE_PALETTES[initialTeam];
  const sleeveMat = new THREE.MeshStandardMaterial({ color: palette.sleeve, roughness: 0.78, metalness: 0.05 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: palette.cuff, roughness: 0.55, metalness: 0.15 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: palette.glove, roughness: 0.7, metalness: 0.1 });
  const knuckleMat = new THREE.MeshStandardMaterial({ color: palette.knuckle, roughness: 0.42, metalness: 0.35 });
  const skinMat = new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.68, metalness: 0.0 });

  const disposables: { geometries: THREE.BufferGeometry[] } = { geometries: [] };

  const right = buildArticulatedHand(1, sleeveMat, cuffMat, gloveMat, knuckleMat, skinMat, disposables);
  right.root.name = 'viewmodel-hand-right';
  const left = buildArticulatedHand(-1, sleeveMat, cuffMat, gloveMat, knuckleMat, skinMat, disposables);
  left.root.name = 'viewmodel-hand-left';

  root.add(right.root, left.root);

  const setTeamColors = (team: TeamId): void => {
    const p = TEAM_SLEEVE_PALETTES[team];
    sleeveMat.color.setHex(p.sleeve);
    cuffMat.color.setHex(p.cuff);
    gloveMat.color.setHex(p.glove);
    knuckleMat.color.setHex(p.knuckle);
    skinMat.color.setHex(p.skin);
  };

  const applyPose = (input: ViewmodelArmPoseInput): void => {
    const pose = computeViewmodelArmPose(input);
    right.root.position.set(pose.right.pos[0], pose.right.pos[1], pose.right.pos[2]);
    right.root.rotation.set(pose.right.rot[0], pose.right.rot[1], pose.right.rot[2]);
    applyFingerCurl(right, pose.right.indexCurl, pose.right.gripCurl, pose.right.thumbCurl);

    left.root.position.set(pose.left.pos[0], pose.left.pos[1], pose.left.pos[2]);
    left.root.rotation.set(pose.left.rot[0], pose.left.rot[1], pose.left.rot[2]);
    left.root.visible = !input.profile.oneHanded;
    applyFingerCurl(left, pose.left.indexCurl, pose.left.gripCurl, pose.left.thumbCurl);
  };

  const dispose = (): void => {
    for (const g of disposables.geometries) g.dispose();
    sleeveMat.dispose();
    cuffMat.dispose();
    gloveMat.dispose();
    knuckleMat.dispose();
    skinMat.dispose();
  };

  return { root, right, left, setTeamColors, applyPose, dispose };
}
