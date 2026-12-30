import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

export type FbxMaterialRole =
  | 'main'
  | 'mainDark'
  | 'mainLight'
  | 'metal'
  | 'darkMetal'
  | 'lightMetal'
  | 'black'
  | 'grey'
  | 'wood'
  | 'darkWood'
  | 'green'
  | 'glass';

export interface GunAttachmentSpec {
  file: string;
  /** Place attachment at 'muzzle' | 'top' | 'under' relative to base gun bounding box */
  mount: 'muzzle' | 'top' | 'under';
  /** Relative scale multiplier against base gun scale */
  scaleMult?: number;
  /** Fine offset in gun-local meters after mounting (x=right, y=up, z=back/+Z) */
  offset?: [number, number, number];
}

export interface WeaponFbxSpec {
  weaponId: string;
  file: string;
  /** Desired total weapon length in meters (stock rear -> muzzle tip, along Z) */
  targetLengthM: number;
  /** Vertical offset applied after aligning grip near origin */
  yOffset?: number;
  /** Forward/back offset applied after aligning grip near origin */
  zOffset?: number;
  /** Relative Y height ratio (0=bottom, 1=top) of barrel axis for muzzle anchor */
  barrelHeightRatio?: number;
  /** Relative Y height ratio (0=bottom, 1=top) of sight/optic center */
  sightHeightRatio?: number;
  /** Extra dual-wield offset (X) for dual berettas */
  dualWield?: boolean;
  /** Per-weapon calibrated first-person right-hand wrist/grip anchor (local weapon space) */
  rightHandAnchor: [number, number, number];
  /** Per-weapon calibrated first-person left-hand wrist/foregrip anchor (local weapon space) */
  leftHandAnchor: [number, number, number];
  /** Optional per-weapon right forearm start coordinate */
  rightArmStart?: [number, number, number];
  /** Optional per-weapon left forearm start coordinate */
  leftArmStart?: [number, number, number];
  /** Optional per-weapon ADS Z distance from camera */
  adsZ?: number;
  /** Optional fine muzzle offset [x, y, z] added after auto-detected muzzle point */
  muzzleOffset?: [number, number, number];
  /** Optional pack attachment(s) (Silencer, Scope, Grip) */
  attachments?: GunAttachmentSpec[];
  /** Human-readable mapping reason for documentation/table */
  label: string;
  /** Optional normalized [minZ, maxZ, maxY] box of baked hanging mag to remove from base mesh */
  bakedMagCut?: [number, number, number];
  /** Override normalized Z fraction [0..1] for detachable mag center */
  magZFrac?: number;
  /** Override magazine visual archetype for FBX moving mag mesh */
  fbxMagKind?: 'pistol' | 'curved' | 'straight' | 'smg' | 'p90' | 'bizon' | 'sniper' | 'none' | 'revolver';
}

/**
 * Exact weapon-to-FBX mapping for the Quaternius CC0 LowPoly Guns Pack
 * located in `/public/models/guns/`.
 * Knives, grenades, gear, Zeus x27, M249, and Negev stay on their procedural models.
 */
export const WEAPON_FBX_MAP: Record<string, WeaponFbxSpec> = {
  // ---- Pistols (10/10) — anchors calibrated from each FBX's real 12-bin Z/Y grip profile ----
  glock18: {
    weaponId: 'glock18',
    file: 'Pistol_5.fbx',
    targetLengthM: 0.28,
    yOffset: -0.015,
    zOffset: -0.01,
    barrelHeightRatio: 0.72,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.008, -0.052, -0.005],
    leftHandAnchor: [-0.015, -0.056, -0.026],
    adsZ: -0.22,
    label: 'Pistol_5.fbx',
  },
  usps: {
    weaponId: 'usps',
    file: 'Pistol_4.fbx',
    targetLengthM: 0.29,
    yOffset: -0.018,
    zOffset: -0.01,
    barrelHeightRatio: 0.74,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.008, -0.056, 0.008],
    leftHandAnchor: [-0.015, -0.06, -0.014],
    adsZ: -0.23,
    attachments: [{ file: 'Silencer_1.fbx', mount: 'muzzle', scaleMult: 0.72, offset: [0, -0.008, 0.01] }],
    label: 'Pistol_4.fbx + Silencer_1.fbx',
  },
  p2000: {
    weaponId: 'p2000',
    file: 'Pistol_1.fbx',
    targetLengthM: 0.27,
    yOffset: -0.015,
    zOffset: -0.01,
    barrelHeightRatio: 0.73,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.008, -0.046, 0.007],
    leftHandAnchor: [-0.015, -0.05, -0.015],
    adsZ: -0.22,
    label: 'Pistol_1.fbx',
  },
  p250: {
    weaponId: 'p250',
    file: 'Pistol_2.fbx',
    targetLengthM: 0.275,
    yOffset: -0.015,
    zOffset: -0.01,
    barrelHeightRatio: 0.73,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.008, -0.046, 0.008],
    leftHandAnchor: [-0.015, -0.05, -0.014],
    adsZ: -0.22,
    label: 'Pistol_2.fbx',
  },
  dual_berettas: {
    weaponId: 'dual_berettas',
    file: 'Pistol_3.fbx',
    targetLengthM: 0.285,
    yOffset: -0.016,
    zOffset: -0.01,
    barrelHeightRatio: 0.73,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.123, -0.052, 0.006],
    leftHandAnchor: [-0.123, -0.052, 0.006],
    adsZ: -0.24,
    dualWield: true,
    label: 'Pistol_3.fbx (x2)',
  },
  fiveseven: {
    weaponId: 'fiveseven',
    file: 'Pistol_4.fbx',
    targetLengthM: 0.29,
    yOffset: -0.018,
    zOffset: -0.01,
    barrelHeightRatio: 0.74,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.008, -0.056, 0.008],
    leftHandAnchor: [-0.015, -0.06, -0.014],
    adsZ: -0.22,
    label: 'Pistol_4.fbx',
  },
  tec9: {
    weaponId: 'tec9',
    file: 'SubmachineGun_4.fbx',
    targetLengthM: 0.34,
    yOffset: -0.018,
    zOffset: -0.015,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.95,
    rightHandAnchor: [0.009, -0.044, -0.025],
    leftHandAnchor: [-0.016, -0.062, -0.118],
    adsZ: -0.21,
    bakedMagCut: [0.37, 0.56, 0.54],
    magZFrac: 0.46,
    fbxMagKind: 'smg',
    label: 'SubmachineGun_4.fbx',
  },
  cz75: {
    weaponId: 'cz75',
    file: 'Pistol_2.fbx',
    targetLengthM: 0.285,
    yOffset: -0.016,
    zOffset: -0.01,
    barrelHeightRatio: 0.73,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.008, -0.048, 0.008],
    leftHandAnchor: [-0.014, -0.056, -0.055],
    adsZ: -0.22,
    attachments: [{ file: 'Grip.fbx', mount: 'under', scaleMult: 0.85, offset: [0, 0.008, -0.05] }],
    fbxMagKind: 'pistol',
    label: 'Pistol_2.fbx + Grip.fbx',
  },
  deagle: {
    weaponId: 'deagle',
    file: 'Pistol_6.fbx',
    targetLengthM: 0.36,
    yOffset: -0.014,
    zOffset: -0.012,
    barrelHeightRatio: 0.73,
    sightHeightRatio: 0.97,
    rightHandAnchor: [0.008, -0.044, 0.006],
    leftHandAnchor: [-0.015, -0.048, -0.018],
    adsZ: -0.24,
    fbxMagKind: 'pistol',
    label: 'Pistol_6.fbx',
  },
  r8_revolver: {
    weaponId: 'r8_revolver',
    file: 'Revolver_3.fbx',
    targetLengthM: 0.34,
    yOffset: -0.012,
    zOffset: -0.01,
    barrelHeightRatio: 0.74,
    sightHeightRatio: 0.97,
    rightHandAnchor: [0.008, -0.042, -0.004],
    leftHandAnchor: [-0.015, -0.046, -0.026],
    adsZ: -0.24,
    fbxMagKind: 'revolver',
    label: 'Revolver_3.fbx',
  },

  // ---- SMGs (7/7) ----
  mac10: {
    weaponId: 'mac10',
    file: 'SubmachineGun_1.fbx',
    targetLengthM: 0.39,
    yOffset: -0.012,
    zOffset: -0.02,
    barrelHeightRatio: 0.74,
    sightHeightRatio: 0.97,
    rightHandAnchor: [0.01, -0.046, -0.02],
    leftHandAnchor: [-0.015, -0.056, -0.125],
    adsZ: -0.2,
    bakedMagCut: [0.36, 0.56, 0.52],
    magZFrac: 0.46,
    fbxMagKind: 'smg',
    label: 'SubmachineGun_1.fbx',
  },
  mp9: {
    weaponId: 'mp9',
    file: 'AssaultRifle2_4.fbx',
    targetLengthM: 0.48,
    yOffset: -0.01,
    zOffset: -0.04,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.01, -0.046, -0.018],
    leftHandAnchor: [-0.016, -0.052, -0.175],
    adsZ: -0.18,
    bakedMagCut: [0.22, 0.42, 0.5],
    magZFrac: 0.33,
    fbxMagKind: 'smg',
    label: 'AssaultRifle2_4.fbx',
  },
  mp7: {
    weaponId: 'mp7',
    file: 'SubmachineGun_3.fbx',
    targetLengthM: 0.56,
    yOffset: -0.01,
    zOffset: -0.04,
    barrelHeightRatio: 0.72,
    sightHeightRatio: 0.97,
    rightHandAnchor: [0.01, -0.052, -0.028],
    leftHandAnchor: [-0.016, -0.06, -0.155],
    adsZ: -0.17,
    bakedMagCut: [0.27, 0.44, 0.48],
    magZFrac: 0.36,
    fbxMagKind: 'smg',
    label: 'SubmachineGun_3.fbx',
  },
  mp5sd: {
    weaponId: 'mp5sd',
    file: 'SubmachineGun_5.fbx',
    targetLengthM: 0.64,
    yOffset: -0.012,
    zOffset: -0.05,
    barrelHeightRatio: 0.72,
    sightHeightRatio: 0.97,
    rightHandAnchor: [0.01, -0.048, -0.032],
    leftHandAnchor: [-0.016, 0.008, -0.24],
    adsZ: -0.17,
    attachments: [{ file: 'Silencer_2.fbx', mount: 'muzzle', scaleMult: 0.85, offset: [0, -0.004, 0.02] }],
    bakedMagCut: [0.36, 0.55, 0.56],
    magZFrac: 0.45,
    fbxMagKind: 'curved',
    label: 'SubmachineGun_5.fbx + Silencer_2.fbx',
  },
  ump45: {
    weaponId: 'ump45',
    file: 'SubmachineGun_2.fbx',
    targetLengthM: 0.58,
    yOffset: -0.012,
    zOffset: -0.05,
    barrelHeightRatio: 0.72,
    sightHeightRatio: 0.97,
    rightHandAnchor: [0.01, -0.048, -0.028],
    leftHandAnchor: [-0.016, -0.052, -0.168],
    adsZ: -0.17,
    bakedMagCut: [0.26, 0.43, 0.5],
    magZFrac: 0.34,
    fbxMagKind: 'smg',
    label: 'SubmachineGun_2.fbx',
  },
  p90: {
    weaponId: 'p90',
    file: 'Bullpup_3.fbx',
    targetLengthM: 0.58,
    yOffset: -0.012,
    zOffset: -0.03,
    barrelHeightRatio: 0.71,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.01, -0.048, 0.012],
    leftHandAnchor: [-0.016, -0.012, -0.165],
    adsZ: -0.18,
    magZFrac: 0.45,
    fbxMagKind: 'p90',
    label: 'Bullpup_3.fbx',
  },
  pp_bizon: {
    weaponId: 'pp_bizon',
    file: 'AssaultRifle_1.fbx',
    targetLengthM: 0.56,
    yOffset: -0.008,
    zOffset: 0.12,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.01, -0.048, -0.02],
    leftHandAnchor: [-0.016, 0.016, -0.195],
    adsZ: -0.18,
    magZFrac: 0.36,
    fbxMagKind: 'bizon',
    label: 'AssaultRifle_1.fbx',
  },

  // ---- Shotguns (4/4) ----
  nova: {
    weaponId: 'nova',
    file: 'Shotgun_3.fbx',
    targetLengthM: 0.92,
    yOffset: 0.01,
    zOffset: -0.06,
    barrelHeightRatio: 0.76,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.011, -0.036, -0.048],
    leftHandAnchor: [-0.016, -0.018, -0.34],
    leftArmStart: [-0.23, -0.21, 0.08],
    adsZ: -0.16,
    label: 'Shotgun_3.fbx',
  },
  xm1014: {
    weaponId: 'xm1014',
    file: 'Shotgun_1.fbx',
    targetLengthM: 0.88,
    yOffset: 0.01,
    zOffset: -0.06,
    barrelHeightRatio: 0.76,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.011, -0.036, -0.044],
    leftHandAnchor: [-0.016, -0.018, -0.32],
    leftArmStart: [-0.23, -0.21, 0.08],
    adsZ: -0.16,
    label: 'Shotgun_1.fbx',
  },
  mag7: {
    weaponId: 'mag7',
    file: 'Shotgun_ShortStock.fbx',
    targetLengthM: 0.68,
    yOffset: 0.01,
    zOffset: -0.05,
    barrelHeightRatio: 0.76,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.011, -0.038, -0.025],
    leftHandAnchor: [-0.016, -0.012, -0.28],
    adsZ: -0.17,
    label: 'Shotgun_ShortStock.fbx',
  },
  sawed_off: {
    weaponId: 'sawed_off',
    file: 'Shotgun_SawedOff.fbx',
    targetLengthM: 0.56,
    yOffset: 0.008,
    zOffset: -0.04,
    barrelHeightRatio: 0.74,
    sightHeightRatio: 0.95,
    rightHandAnchor: [0.013, -0.04, -0.018],
    leftHandAnchor: [-0.018, -0.008, -0.24],
    adsZ: -0.18,
    label: 'Shotgun_SawedOff.fbx',
  },

  // ---- Rifles (7/7) ----
  galil: {
    weaponId: 'galil',
    file: 'AssaultRifle_5.fbx',
    targetLengthM: 0.86,
    yOffset: -0.005,
    zOffset: -0.05,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.94,
    rightHandAnchor: [0.011, -0.046, -0.028],
    leftHandAnchor: [-0.016, 0.014, -0.32],
    leftArmStart: [-0.22, -0.21, 0.1],
    adsZ: -0.16,
    bakedMagCut: [0.38, 0.56, 0.58],
    magZFrac: 0.47,
    fbxMagKind: 'curved',
    label: 'AssaultRifle_5.fbx',
  },
  famas: {
    weaponId: 'famas',
    file: 'Bullpup_2.fbx',
    targetLengthM: 0.74,
    yOffset: -0.008,
    zOffset: -0.04,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.013, -0.052, -0.02],
    leftHandAnchor: [-0.017, 0.018, -0.235],
    adsZ: -0.17,
    bakedMagCut: [0.64, 0.83, 0.46],
    magZFrac: 0.73,
    fbxMagKind: 'straight',
    label: 'Bullpup_2.fbx',
  },
  ak47: {
    weaponId: 'ak47',
    file: 'AssaultRifle_2.fbx',
    targetLengthM: 0.89,
    yOffset: -0.006,
    zOffset: -0.05,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.94,
    rightHandAnchor: [0.011, -0.046, -0.032],
    leftHandAnchor: [-0.016, 0.014, -0.33],
    leftArmStart: [-0.22, -0.21, 0.1],
    adsZ: -0.16,
    bakedMagCut: [0.38, 0.56, 0.58],
    magZFrac: 0.47,
    fbxMagKind: 'curved',
    label: 'AssaultRifle_2.fbx',
  },
  m4a4: {
    weaponId: 'm4a4',
    file: 'AssaultRifle2_1.fbx',
    targetLengthM: 0.86,
    yOffset: -0.008,
    zOffset: -0.05,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.012, -0.048, -0.026],
    leftHandAnchor: [-0.016, 0.02, -0.315],
    leftArmStart: [-0.22, -0.21, 0.1],
    adsZ: -0.16,
    bakedMagCut: [0.4, 0.58, 0.58],
    magZFrac: 0.49,
    fbxMagKind: 'straight',
    label: 'AssaultRifle2_1.fbx',
  },
  m4a1s: {
    weaponId: 'm4a1s',
    file: 'AssaultRifle2_2.fbx',
    targetLengthM: 0.82,
    yOffset: -0.008,
    zOffset: -0.05,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.96,
    rightHandAnchor: [0.011, -0.048, -0.024],
    leftHandAnchor: [-0.016, 0.02, -0.3],
    leftArmStart: [-0.22, -0.21, 0.1],
    adsZ: -0.16,
    attachments: [{ file: 'Silencer_long.fbx', mount: 'muzzle', scaleMult: 0.78, offset: [0, 0.002, 0.015] }],
    bakedMagCut: [0.39, 0.56, 0.58],
    magZFrac: 0.48,
    fbxMagKind: 'straight',
    label: 'AssaultRifle2_2.fbx + Silencer_long.fbx',
  },
  sg553: {
    weaponId: 'sg553',
    file: 'AssaultRifle2_3.fbx',
    targetLengthM: 0.8,
    yOffset: -0.008,
    zOffset: 0.12,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.98,
    rightHandAnchor: [0.014, -0.052, -0.02],
    leftHandAnchor: [-0.018, 0.024, -0.275],
    adsZ: -0.17,
    attachments: [{ file: 'Scope_1.fbx', mount: 'top', scaleMult: 0.68, offset: [0, -0.008, 0.05] }],
    magZFrac: 0.48,
    fbxMagKind: 'curved',
    label: 'AssaultRifle2_3.fbx + Scope_1.fbx',
  },
  aug: {
    weaponId: 'aug',
    file: 'Bullpup_1.fbx',
    targetLengthM: 0.79,
    yOffset: -0.008,
    zOffset: -0.08,
    barrelHeightRatio: 0.68,
    sightHeightRatio: 0.98,
    rightHandAnchor: [0.011, -0.044, -0.012],
    leftHandAnchor: [-0.015, 0.006, -0.23],
    adsZ: -0.17,
    attachments: [{ file: 'Scope_2.fbx', mount: 'top', scaleMult: 0.65, offset: [0, -0.008, 0.02] }],
    magZFrac: 0.68,
    fbxMagKind: 'straight',
    label: 'Bullpup_1.fbx + Scope_2.fbx',
  },

  // ---- Snipers (4/4) ----
  ssg08: {
    weaponId: 'ssg08',
    file: 'SniperRifle_2.fbx',
    targetLengthM: 1.04,
    yOffset: 0.008,
    zOffset: -0.05,
    barrelHeightRatio: 0.56,
    sightHeightRatio: 0.94,
    rightHandAnchor: [0.014, -0.038, 0.01],
    leftHandAnchor: [-0.019, -0.002, -0.34],
    leftArmStart: [-0.23, -0.21, 0.09],
    adsZ: -0.18,
    magZFrac: 0.56,
    fbxMagKind: 'sniper',
    label: 'SniperRifle_2.fbx',
  },
  awp: {
    weaponId: 'awp',
    file: 'SniperRifle_1.fbx',
    targetLengthM: 1.12,
    yOffset: 0.008,
    zOffset: -0.05,
    barrelHeightRatio: 0.56,
    sightHeightRatio: 0.94,
    rightHandAnchor: [0.015, -0.04, 0.018],
    leftHandAnchor: [-0.019, -0.006, -0.35],
    leftArmStart: [-0.24, -0.21, 0.09],
    adsZ: -0.18,
    magZFrac: 0.56,
    fbxMagKind: 'sniper',
    label: 'SniperRifle_1.fbx',
  },
  g3sg1: {
    weaponId: 'g3sg1',
    file: 'SniperRifle_6.fbx',
    targetLengthM: 1.04,
    yOffset: 0.008,
    zOffset: -0.05,
    barrelHeightRatio: 0.56,
    sightHeightRatio: 0.94,
    rightHandAnchor: [0.015, -0.04, 0.012],
    leftHandAnchor: [-0.019, -0.004, -0.34],
    leftArmStart: [-0.23, -0.21, 0.09],
    adsZ: -0.18,
    magZFrac: 0.56,
    fbxMagKind: 'sniper',
    label: 'SniperRifle_6.fbx',
  },
  scar20: {
    weaponId: 'scar20',
    file: 'SniperRifle_5.fbx',
    targetLengthM: 1.02,
    yOffset: 0.012,
    zOffset: -0.12,
    barrelHeightRatio: 0.62,
    sightHeightRatio: 0.94,
    rightHandAnchor: [0.016, -0.042, 0.005],
    leftHandAnchor: [-0.022, 0.014, -0.31],
    rightArmStart: [0.19, -0.23, 0.22],
    leftArmStart: [-0.24, -0.21, 0.09],
    adsZ: -0.19,
    bakedMagCut: [0.31, 0.44, 0.52],
    magZFrac: 0.37,
    fbxMagKind: 'sniper',
    label: 'SniperRifle_5.fbx',
  },
};

export interface NormalizedFbxPart {
  geometry: THREE.BufferGeometry;
  roles: FbxMaterialRole[];
  isAttachment: boolean;
  mount: 'base' | 'muzzle' | 'top' | 'under';
}

export interface CachedGunFbxData {
  weaponId: string;
  spec: WeaponFbxSpec;
  parts: NormalizedFbxPart[];
  bounds: THREE.Box3;
  size: THREE.Vector3;
  muzzlePos: [number, number, number];
  ejectPos: [number, number, number];
  sightHeightY: number;
  scopeCenter: [number, number, number];
  magAnchor: [number, number, number];
  leftHandAnchor: [number, number, number];
  rightHandAnchor: [number, number, number];
}

const fbxLoader = new FBXLoader();
const rawFbxCache = new Map<string, THREE.Group | null>();
const rawFbxInflight = new Map<string, Promise<THREE.Group | null>>();
const normalizedWeaponCache = new Map<string, CachedGunFbxData | null>();
const weaponInflight = new Map<string, Promise<CachedGunFbxData | null>>();
const weaponListeners = new Map<string, Set<() => void>>();
const globalListeners = new Set<(weaponId: string) => void>();

function normalizeMatRole(rawName: string): FbxMaterialRole {
  const n = rawName.toLowerCase();
  if (n.includes('glass')) return 'glass';
  if (n.includes('darkwood')) return 'darkWood';
  if (n.includes('wood')) return 'wood';
  if (n.includes('green')) return 'green';
  if (n.includes('lightmetal')) return 'lightMetal';
  if (n.includes('darkmetal')) return 'darkMetal';
  if (n.includes('metal')) return 'metal';
  if (n.includes('maindark')) return 'mainDark';
  if (n.includes('mainlight')) return 'mainLight';
  if (n.includes('main')) return 'main';
  if (n.includes('grey') || n.includes('gray')) return 'grey';
  return 'black';
}

/**
 * Generates clean triplanar/box-projected UVs in [0, 1] scaled along the gun's
 * side silhouette so canvas-painted skins wrap crisply across FBX models that
 * were exported without UV coordinates.
 */
function ensureBoxProjectedUvs(geo: THREE.BufferGeometry, bounds: THREE.Box3, forceGenerate: boolean): void {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!pos) return;
  if (!forceGenerate && geo.attributes.uv && geo.attributes.uv.count === pos.count) {
    return;
  }

  let norm = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!norm || norm.count !== pos.count) {
    geo.computeVertexNormals();
    norm = geo.attributes.normal as THREE.BufferAttribute;
  }

  const sizeX = Math.max(0.01, bounds.max.x - bounds.min.x);
  const sizeY = Math.max(0.01, bounds.max.y - bounds.min.y);
  const sizeZ = Math.max(0.01, bounds.max.z - bounds.min.z);

  const uvArray = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    // After rotation.y = +PI/2, gun length runs along Z, height along Y, width along X.
    if (nx >= ny && nx >= nz) {
      // Primary side panels (left/right broadside): crisp full-length artwork projection
      u = (bounds.max.z - z) / sizeZ;
      v = (y - bounds.min.y) / sizeY;
    } else if (ny >= nz) {
      // Top/bottom surfaces (rail, receiver top, dust cover)
      u = (bounds.max.z - z) / sizeZ;
      v = (x - bounds.min.x) / sizeX;
    } else {
      // Front/rear faces
      u = (x - bounds.min.x) / sizeX;
      v = (y - bounds.min.y) / sizeY;
    }
    uvArray[i * 2] = u;
    uvArray[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
}

function loadRawFbx(file: string): Promise<THREE.Group | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  if (rawFbxCache.has(file)) {
    return Promise.resolve(rawFbxCache.get(file) ?? null);
  }
  const existing = rawFbxInflight.get(file);
  if (existing) return existing;

  const url = `/models/guns/${file}`;
  const promise = new Promise<THREE.Group | null>((resolve) => {
    fbxLoader.load(
      url,
      (group) => {
        rawFbxCache.set(file, group);
        rawFbxInflight.delete(file);
        resolve(group);
      },
      undefined,
      (err) => {
        console.warn(`[gunFbxLoader] Failed to load ${url}:`, err);
        rawFbxCache.set(file, null);
        rawFbxInflight.delete(file);
        resolve(null);
      },
    );
  });

  rawFbxInflight.set(file, promise);
  return promise;
}

function extractPrimaryMeshFromGroup(group: THREE.Group): {
  geometry: THREE.BufferGeometry;
  roles: FbxMaterialRole[];
} | null {
  group.updateMatrixWorld(true);
  let chosen: THREE.Mesh | null = null;
  group.traverse((obj) => {
    if (!chosen && obj instanceof THREE.Mesh && obj.geometry?.attributes?.position) {
      chosen = obj;
    }
  });
  if (!chosen) return null;
  const mesh = chosen as THREE.Mesh;
  const geo = mesh.geometry.clone();
  // Apply mesh's own world transform inside the FBX scene (usually identity or unit scale)
  geo.applyMatrix4(mesh.matrixWorld);
  // Rotate +PI/2 around Y so Quaternius +X barrel points toward our game's -Z forward axis
  geo.rotateY(Math.PI / 2);
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  geo.computeBoundingBox();

  const rawMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const roles: FbxMaterialRole[] = rawMats.map((m) => normalizeMatRole(m?.name ?? ''));
  if (roles.length === 0) roles.push('metal');

  return { geometry: geo, roles };
}

function notifyLoaded(weaponId: string): void {
  const cbs = weaponListeners.get(weaponId);
  if (cbs) {
    weaponListeners.delete(weaponId);
    cbs.forEach((cb) => {
      try {
        cb();
      } catch {
        // ignore listener errors
      }
    });
  }
  globalListeners.forEach((cb) => {
    try {
      cb(weaponId);
    } catch {
      // ignore listener errors
    }
  });
}

export function hasWeaponFbxMapping(weaponId: string): boolean {
  return Boolean(WEAPON_FBX_MAP[weaponId]);
}

export function getCachedGunFbx(weaponId: string): CachedGunFbxData | null {
  return normalizedWeaponCache.get(weaponId) ?? null;
}

export function isGunFbxReady(weaponId: string): boolean {
  return normalizedWeaponCache.has(weaponId) && normalizedWeaponCache.get(weaponId) !== null;
}

export function onGunFbxLoaded(weaponId: string, cb: () => void): () => void {
  if (isGunFbxReady(weaponId)) {
    return () => {};
  }
  let set = weaponListeners.get(weaponId);
  if (!set) {
    set = new Set();
    weaponListeners.set(weaponId, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
  };
}

export function onAnyGunFbxLoaded(cb: (weaponId: string) => void): () => void {
  globalListeners.add(cb);
  return () => {
    globalListeners.delete(cb);
  };
}

/**
 * Lazily loads, normalizes, caches, and generates clean UVs for a mapped weapon's FBX
 * model (and any optional attachments). Safe to call repeatedly — deduplicated.
 */
export function loadGunFbx(weaponId: string): Promise<CachedGunFbxData | null> {
  const spec = WEAPON_FBX_MAP[weaponId];
  if (!spec || typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  if (normalizedWeaponCache.has(weaponId)) {
    return Promise.resolve(normalizedWeaponCache.get(weaponId) ?? null);
  }
  const existing = weaponInflight.get(weaponId);
  if (existing) return existing;

  const p = (async () => {
    const baseGroup = await loadRawFbx(spec.file);
    if (!baseGroup) {
      normalizedWeaponCache.set(weaponId, null);
      return null;
    }

    const baseExtracted = extractPrimaryMeshFromGroup(baseGroup);
    if (!baseExtracted || !baseExtracted.geometry.boundingBox) {
      normalizedWeaponCache.set(weaponId, null);
      return null;
    }

    const baseRawBox = baseExtracted.geometry.boundingBox;
    const baseRawLenZ = Math.max(0.001, baseRawBox.max.z - baseRawBox.min.z);
    const scale = spec.targetLengthM / baseRawLenZ;

    baseExtracted.geometry.scale(scale, scale, scale);
    const yOff = spec.yOffset ?? 0;
    const zOff = spec.zOffset ?? 0;
    baseExtracted.geometry.translate(0, yOff, zOff);
    baseExtracted.geometry.computeBoundingBox();

    const baseBox = baseExtracted.geometry.boundingBox!.clone();
    const baseSize = baseBox.getSize(new THREE.Vector3());

    // Strip baked protruding magazine triangles so our animated replacement mag never duplicates!
    if (spec.bakedMagCut && !baseExtracted.geometry.index) {
      const [minZF, maxZF, maxYF] = spec.bakedMagCut;
      const minZCut = baseBox.min.z + baseSize.z * minZF;
      const maxZCut = baseBox.min.z + baseSize.z * maxZF;
      const maxYCut = baseBox.min.y + baseSize.y * maxYF;
      const posAttr = baseExtracted.geometry.attributes.position as THREE.BufferAttribute;
      const normAttr = baseExtracted.geometry.attributes.normal as THREE.BufferAttribute | undefined;
      const origGroups = baseExtracted.geometry.groups.length > 0
        ? baseExtracted.geometry.groups
        : [{ start: 0, count: posAttr.count, materialIndex: 0 }];

      const keptPos: number[] = [];
      const keptNorm: number[] = [];
      const newGroups: { start: number; count: number; materialIndex?: number }[] = [];
      let strippedCount = 0;

      for (const gr of origGroups) {
        const gStart = keptPos.length / 3;
        for (let i = gr.start; i < gr.start + gr.count; i += 3) {
          const y0 = posAttr.getY(i);
          const y1 = posAttr.getY(i + 1);
          const y2 = posAttr.getY(i + 2);
          const z0 = posAttr.getZ(i);
          const z1 = posAttr.getZ(i + 1);
          const z2 = posAttr.getZ(i + 2);
          const insideMag =
            y0 < maxYCut && y1 < maxYCut && y2 < maxYCut &&
            z0 > minZCut && z0 < maxZCut &&
            z1 > minZCut && z1 < maxZCut &&
            z2 > minZCut && z2 < maxZCut;
          if (insideMag) {
            strippedCount++;
            continue;
          }
          for (let k = 0; k < 3; k++) {
            const idx = i + k;
            keptPos.push(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
            if (normAttr) keptNorm.push(normAttr.getX(idx), normAttr.getY(idx), normAttr.getZ(idx));
          }
        }
        const gCount = keptPos.length / 3 - gStart;
        if (gCount > 0) {
          newGroups.push({ start: gStart, count: gCount, materialIndex: gr.materialIndex });
        }
      }

      if (strippedCount > 0 && keptPos.length > 36) {
        baseExtracted.geometry.setAttribute('position', new THREE.Float32BufferAttribute(keptPos, 3));
        if (normAttr) {
          baseExtracted.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(keptNorm, 3));
        }
        baseExtracted.geometry.clearGroups();
        for (const ng of newGroups) {
          baseExtracted.geometry.addGroup(ng.start, ng.count, ng.materialIndex);
        }
        baseExtracted.geometry.computeBoundingBox();
      }
    }

    // Always generate clean unified side/box UVs over the base weapon so skins read uniformly!
    ensureBoxProjectedUvs(baseExtracted.geometry, baseBox, true);
    baseExtracted.geometry.computeBoundingSphere();
    baseExtracted.geometry.userData.sharedFbx = true;

    const parts: NormalizedFbxPart[] = [
      {
        geometry: baseExtracted.geometry,
        roles: baseExtracted.roles,
        isAttachment: false,
        mount: 'base',
      },
    ];

    const combinedBox = baseBox.clone();

    if (spec.attachments && spec.attachments.length > 0) {
      for (const att of spec.attachments) {
        const attGroup = await loadRawFbx(att.file);
        if (!attGroup) continue;
        const ext = extractPrimaryMeshFromGroup(attGroup);
        if (!ext || !ext.geometry.boundingBox) continue;
        const attScale = scale * (att.scaleMult ?? 1);
        ext.geometry.scale(attScale, attScale, attScale);
        ext.geometry.computeBoundingBox();
        const attBox = ext.geometry.boundingBox!;
        const attCenter = attBox.getCenter(new THREE.Vector3());
        const [ox, oy, oz] = att.offset ?? [0, 0, 0];

        if (att.mount === 'muzzle') {
          const muzzleY = baseBox.min.y + baseSize.y * (spec.barrelHeightRatio ?? 0.7);
          const dx = -attCenter.x + ox;
          const dy = muzzleY - attCenter.y + oy;
          // Place rear of silencer flush with front tip (min.z is forward muzzle end)
          const dz = baseBox.min.z - attBox.max.z + oz;
          ext.geometry.translate(dx, dy, dz);
        } else if (att.mount === 'top') {
          const receiverCenterZ = baseBox.min.z + baseSize.z * 0.56;
          const dx = -attCenter.x + ox;
          const dy = baseBox.max.y - attBox.min.y + oy;
          const dz = receiverCenterZ - attCenter.z + oz;
          ext.geometry.translate(dx, dy, dz);
        } else {
          // under-barrel grip
          const gripZ = baseBox.min.z + baseSize.z * 0.34;
          const dx = -attCenter.x + ox;
          const dy = baseBox.min.y + baseSize.y * 0.42 - attBox.max.y + oy;
          const dz = gripZ - attCenter.z + oz;
          ext.geometry.translate(dx, dy, dz);
        }

        ext.geometry.computeBoundingBox();
        if (ext.geometry.boundingBox) {
          combinedBox.union(ext.geometry.boundingBox);
        }
        ensureBoxProjectedUvs(ext.geometry, combinedBox, true);
        ext.geometry.computeBoundingSphere();
        ext.geometry.userData.sharedFbx = true;

        parts.push({
          geometry: ext.geometry,
          roles: ext.roles,
          isAttachment: true,
          mount: att.mount,
        });
      }
    }

    const totalSize = combinedBox.getSize(new THREE.Vector3());
    const barrelY = baseBox.min.y + baseSize.y * (spec.barrelHeightRatio ?? 0.7);
    const sightHeightY = combinedBox.min.y + totalSize.y * (spec.sightHeightRatio ?? 0.96);
    const isPistol = spec.targetLengthM < 0.42;

    const muzzleZ = combinedBox.min.z - 0.015;
    const ejectZ = baseBox.min.z + baseSize.z * (isPistol ? 0.55 : 0.62);
    const scopeZ = baseBox.min.z + baseSize.z * 0.58;
    const scopeY = Math.max(sightHeightY - 0.025, baseBox.max.y - 0.01);
    const magZ = baseBox.min.z + baseSize.z * (spec.magZFrac ?? (isPistol ? 0.8 : 0.56));
    const magY = baseBox.min.y + baseSize.y * (isPistol ? 0.22 : 0.28);

    const [mxOff, myOff, mzOff] = spec.muzzleOffset ?? [0, 0, 0];
    const data: CachedGunFbxData = {
      weaponId,
      spec,
      parts,
      bounds: combinedBox,
      size: totalSize,
      muzzlePos: [(spec.dualWield ? 0.115 : 0) + mxOff, barrelY + myOff, muzzleZ + mzOff],
      ejectPos: [isPistol ? 0.03 : 0.042, barrelY + 0.02, ejectZ],
      sightHeightY,
      scopeCenter: [0, scopeY, scopeZ],
      magAnchor: [0, magY, magZ],
      rightHandAnchor: [...spec.rightHandAnchor],
      leftHandAnchor: [...spec.leftHandAnchor],
    };

    normalizedWeaponCache.set(weaponId, data);
    weaponInflight.delete(weaponId);
    notifyLoaded(weaponId);
    return data;
  })();

  weaponInflight.set(weaponId, p);
  return p;
}

/**
 * Prefetches a small batch of weapon FBX models cleanly in the background
 * (non-blocking, used for equipped loadout / featured draw items).
 */
export function prefetchGunFbxList(weaponIds: string[]): void {
  if (typeof window === 'undefined') return;
  for (const id of weaponIds) {
    if (WEAPON_FBX_MAP[id] && !normalizedWeaponCache.has(id) && !weaponInflight.has(id)) {
      void loadGunFbx(id);
    }
  }
}
