import * as THREE from 'three';
import { ArsenalItem } from './arsenal';
import { CosmeticSkinDef } from './cosmetics';
import { FpsTextures } from './textures';
import { WeaponMaterialPalette } from './weaponMaterials';
import {
  beveledBoxGeo,
  extrudeSideProfile,
  hollowBarrelGeometry,
  picatinnyRailGeometry,
  steppedBarrelGeometry,
} from './weaponParts';

export interface HeroBuildResult {
  magMesh: THREE.Object3D;
  magRestY: number;
  boltMesh: THREE.Object3D | null;
  boltRestZ: number;
  hammerMesh: THREE.Object3D | null;
  hammerRestRotX: number;
  triggerMesh: THREE.Object3D | null;
  triggerRestRotX: number;
  muzzlePos: [number, number, number];
  ejectPos: [number, number, number];
  sightHeightY: number;
  handAnchors: {
    rightWrist: [number, number, number];
    rightArmStart: [number, number, number];
    rightPose: 'rifle_right' | 'pistol_right';
    leftWrist: [number, number, number];
    leftArmStart: [number, number, number];
    leftPose: 'rifle_left' | 'pistol_left';
  };
  /** Optional AWP Saturn dynamic parts populated only when awp_saturn is built */
  galaxyCoreGroup?: THREE.Group | null;
  saturnRingGroup?: THREE.Group | null;
  saturnPlanetsGroup?: THREE.Group | null;
  saturnSunMesh?: THREE.Mesh | null;
  saturnStarsGroup?: THREE.Group | null;
  animatedNebulaTex?: THREE.Texture | null;
  /** Optional M4A1-S Ember Dragon / Deagle Phoenix dynamic parts */
  dragonGroup?: THREE.Group | null;
  dragonJawMesh?: THREE.Object3D | null;
  dragonEyesMesh?: THREE.Mesh | null;
  dragonGlowMats?: THREE.MeshStandardMaterial[];
  emberGroup?: THREE.Group | null;
}

export const SATURN_KILL_FX_CONFIG = {
  durationSec: 1.45,
  ringColor: 0xffd54f,
  nebulaColor: 0xa855f7,
  coreColor: 0xe879f9,
  starColor: 0xffffff,
  ringStartRadius: 0.16,
  ringEndRadius: 2.35,
  starBurstCount: 28,
  miniPlanetCount: 4,
} as const;

/**
 * Computes the mythic AWP Saturn mid-air floating inspect pose and expands
 * its miniature Saturn rings and orbiting planets around the weapon.
 */
export function updateSaturnInspectPose(
  result: HeroBuildResult,
  inspectProgress01: number,
  elapsedSec: number,
): { floatY: number; rotY: number; rotX: number; rotZ: number } {
  const p = Math.max(0, Math.min(1, inspectProgress01));
  // Smooth bell curve: rises smoothly into mid-air, hovers & orbits, returns to rest
  const envelope = Math.sin(p * Math.PI);
  const floatY = envelope * 0.11 + Math.sin(elapsedSec * 3.1) * 0.012 * envelope;
  const rotY = envelope * (Math.PI * 0.22 + Math.sin(p * Math.PI * 2) * 0.55);
  const rotX = envelope * (0.14 + Math.cos(elapsedSec * 2.1) * 0.07);
  const rotZ = envelope * (-0.18 + Math.sin(elapsedSec * 2.6) * 0.08);

  if (result.galaxyCoreGroup) {
    result.galaxyCoreGroup.rotation.x = elapsedSec * (1.2 + envelope * 3.2);
  }
  if (result.saturnRingGroup) {
    const scale = 1 + envelope * 0.55;
    result.saturnRingGroup.scale.setScalar(scale);
    result.saturnRingGroup.rotation.y = elapsedSec * (0.65 + envelope * 1.85);
    result.saturnRingGroup.rotation.z = 0.28 + Math.sin(elapsedSec * 1.4) * 0.12 * envelope;
  }
  if (result.saturnPlanetsGroup) {
    const orbitScale = 0.45 + envelope * 0.95;
    result.saturnPlanetsGroup.scale.setScalar(orbitScale);
    result.saturnPlanetsGroup.rotation.y = elapsedSec * (0.9 + envelope * 2.1);
    result.saturnPlanetsGroup.rotation.x = 0.18 + Math.sin(elapsedSec * 1.8) * 0.14;
  }

  return { floatY, rotY, rotX, rotZ };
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

function markAnimated(obj: THREE.Object3D, set: Set<THREE.Object3D>): THREE.Object3D {
  obj.userData.animated = true;
  set.add(obj);
  return obj;
}

function addTrigger(
  parent: THREE.Object3D,
  guardMat: THREE.Material,
  triggerMat: THREE.Material,
  yTop: number,
  zCenter: number,
  scale: number,
  animatedSet: Set<THREE.Object3D>,
): THREE.Object3D {
  const guardPts: [number, number][] = [
    [-0.022 * scale, yTop],
    [0.028 * scale, yTop],
    [0.031 * scale, yTop - 0.025 * scale],
    [0.017 * scale, yTop - 0.035 * scale],
    [-0.019 * scale, yTop - 0.035 * scale],
    [-0.025 * scale, yTop - 0.018 * scale],
  ];
  const holePts: [number, number][] = [
    [-0.015 * scale, yTop - 0.005 * scale],
    [0.02 * scale, yTop - 0.005 * scale],
    [0.022 * scale, yTop - 0.022 * scale],
    [0.013 * scale, yTop - 0.029 * scale],
    [-0.014 * scale, yTop - 0.029 * scale],
  ];
  addPart(
    parent,
    extrudeSideProfile(guardPts, 0.013 * scale, {
      bevelThickness: 0.0016,
      bevelSize: 0.0013,
      bevelSegments: 1,
      holes: [holePts],
    }),
    guardMat,
    0,
    0,
    zCenter,
  );

  const trigPivot = new THREE.Group();
  trigPivot.position.set(0, yTop - 0.004 * scale, zCenter - 0.003 * scale);
  const tPts: [number, number][] = [
    [-0.003 * scale, 0],
    [0.004 * scale, 0],
    [0.009 * scale, -0.022 * scale],
    [0.003 * scale, -0.024 * scale],
    [-0.002 * scale, -0.011 * scale],
  ];
  addPart(
    trigPivot,
    extrudeSideProfile(tPts, 0.0055 * scale, { bevelThickness: 0.001, bevelSize: 0.0008, bevelSegments: 1 }),
    triggerMat,
    0,
    0,
    0,
  );
  parent.add(trigPivot);
  markAnimated(trigPivot, animatedSet);
  return trigPivot;
}

function addRivetsAndPins(
  parent: THREE.Object3D,
  mat: THREE.Material,
  halfW: number,
  coords: [number, number][],
  r = 0.003,
): void {
  const geo = new THREE.CylinderGeometry(r, r, 0.0032, 6);
  for (const [pz, py] of coords) {
    addPart(parent, geo, mat, -halfW, py, pz, 0, 0, Math.PI / 2);
    addPart(parent, geo, mat, halfW, py, pz, 0, 0, Math.PI / 2);
  }
}

// ============================================================================
// 1. AK-47 (AKM Stamped Receiver, Laminated Wood Stock & Handguard, Slanted Brake)
// ============================================================================
export function buildAK47Hero(
  parent: THREE.Object3D,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
): HeroBuildResult {
  const bW = 0.044;
  // Stamped steel lower receiver (z = +0.01 rear to z = -0.31 front trunnion)
  const lowerPts: [number, number][] = [
    [-0.01, -0.024],
    [0.31, -0.022],
    [0.315, 0.026],
    [-0.015, 0.024],
  ];
  addPart(parent, extrudeSideProfile(lowerPts, bW, { bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);

  // Ribbed stamped dust cover seated cleanly atop receiver
  const coverPts: [number, number][] = [
    [-0.014, 0.022],
    [0.295, 0.022],
    [0.285, 0.052],
    [0.01, 0.048],
    [-0.014, 0.032],
  ];
  addPart(parent, extrudeSideProfile(coverPts, bW * 0.92, { bevelThickness: 0.004, bevelSize: 0.0035, bevelSegments: 2 }), mats.bluedSteelMat, 0, 0, 0);
  // Transverse stiffening ribs & rear dust-cover release button
  for (let i = 0; i < 4; i++) {
    addPart(parent, beveledBoxGeo(bW * 0.95, 0.005, 0.011, 0.0012), mats.darkMetalMat, 0, 0.049, -0.06 - i * 0.046);
  }
  addPart(parent, beveledBoxGeo(0.014, 0.012, 0.016, 0.0015), mats.chromeMat, 0, 0.028, 0.014);

  // Right-side fire selector plate + safety notches & bolt carrier cutout
  addPart(parent, beveledBoxGeo(0.005, 0.018, 0.095, 0.001), mats.darkMetalMat, bW * 0.53, 0.012, -0.075, -0.1);
  addPart(parent, beveledBoxGeo(0.004, 0.02, 0.115, 0.001), mats.darkMetalMat, bW * 0.49, 0.024, -0.185);
  addRivetsAndPins(parent, mats.chromeMat, bW * 0.52, [[-0.035, 0.005], [-0.11, -0.008], [-0.265, 0.006], [-0.29, -0.006]]);

  // Animated chrome AK charging handle / bolt carrier
  const boltRestZ = -0.19;
  const boltGroup = new THREE.Group();
  boltGroup.position.set(bW * 0.51, 0.025, boltRestZ);
  addPart(boltGroup, beveledBoxGeo(0.008, 0.017, 0.085, 0.0015), mats.chromeMat, -0.002, 0, 0);
  addPart(boltGroup, new THREE.CylinderGeometry(0.0055, 0.007, 0.024, 8), mats.chromeMat, 0.014, 0, 0.02, 0, 0, Math.PI / 2);
  parent.add(boltGroup);
  const boltMesh = markAnimated(boltGroup, animatedSet);

  // Angled laminated AK walnut buttstock + stitched leather cheek wrap + steel buttplate + sling swivel
  const stockPts: [number, number][] = [
    [-0.255, -0.084],
    [-0.01, -0.024],
    [-0.01, 0.024],
    [-0.255, -0.008],
  ];
  addPart(parent, extrudeSideProfile(stockPts, 0.034, { bevelThickness: 0.0045, bevelSize: 0.0035, bevelSegments: 2 }), mats.woodMat, 0, 0, 0);
  addPart(parent, beveledBoxGeo(0.038, 0.056, 0.048, 0.003), mats.leatherMat, 0, -0.026, 0.145, -0.18);
  addPart(parent, beveledBoxGeo(0.036, 0.084, 0.016, 0.002), mats.darkMetalMat, 0, -0.046, 0.256);
  addPart(parent, new THREE.TorusGeometry(0.009, 0.0024, 6, 12), mats.darkMetalMat, -0.02, -0.06, 0.21, 0, Math.PI / 2);

  // Checkered Bakelite/Polymer AK pistol grip with stitched leather collar
  const gripPts: [number, number][] = [
    [-0.014, -0.02],
    [0.024, -0.02],
    [0.002, -0.118],
    [-0.038, -0.112],
  ];
  addPart(parent, extrudeSideProfile(gripPts, 0.03, { bevelThickness: 0.0035, bevelSize: 0.0025 }), mats.polymerMat, 0, 0, -0.042);
  addPart(parent, beveledBoxGeo(0.032, 0.026, 0.038, 0.0022), mats.leatherMat, 0, -0.068, -0.036, -0.22);

  // Trigger guard + paddle mag release + animated trigger
  const triggerMesh = addTrigger(parent, mats.darkMetalMat, mats.chromeMat, -0.022, -0.095, 1.0, animatedSet);
  addPart(parent, beveledBoxGeo(0.01, 0.02, 0.016, 0.0012), mats.darkMetalMat, 0, -0.032, -0.138, 0.25);

  // Curved 30-round AK steel/Bakelite ribbed magazine (animated) + visible brass top round
  const magGroup = new THREE.Group();
  const magPts: [number, number][] = [
    [-0.026, 0.055],
    [0.028, 0.055],
    [0.056, -0.062],
    [0.036, -0.154],
    [-0.016, -0.142],
    [0.003, -0.055],
  ];
  addPart(magGroup, extrudeSideProfile(magPts, 0.026, { bevelThickness: 0.0028, bevelSize: 0.002 }), mats.secMat, 0, 0, 0);
  for (let r = 0; r < 4; r++) {
    addPart(magGroup, beveledBoxGeo(0.0285, 0.0045, 0.044, 0.001), mats.darkMetalMat, 0, 0.018 - r * 0.036, -0.004 - r * 0.01, 0.26);
  }
  addPart(magGroup, new THREE.CylinderGeometry(0.004, 0.005, 0.04, 8), mats.brassMat, 0, 0.054, -0.002, Math.PI / 2);
  addPart(magGroup, beveledBoxGeo(0.03, 0.009, 0.054, 0.0015), mats.darkMetalMat, 0, -0.15, -0.012, 0.22);
  const magRestY = -0.068;
  magGroup.position.set(0, magRestY, -0.185);
  parent.add(magGroup);
  const magMesh = markAnimated(magGroup, animatedSet);

  // Laminated Wood Upper & Lower Handguards + Ferrules + Gas Block + Cleaning Rod
  const hgPts: [number, number][] = [
    [0.312, -0.021],
    [0.505, -0.015],
    [0.505, 0.036],
    [0.312, 0.042],
  ];
  addPart(parent, extrudeSideProfile(hgPts, 0.046, { bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2 }), mats.woodMat, 0, 0, 0);
  // Twin handguard cooling vents on both sides
  for (let v = 0; v < 2; v++) {
    addPart(parent, beveledBoxGeo(0.048, 0.007, 0.034, 0.001), mats.darkMetalMat, 0, 0.015, -0.365 - v * 0.055);
  }
  // Steel handguard retainer caps
  addPart(parent, beveledBoxGeo(0.047, 0.058, 0.014, 0.002), mats.darkMetalMat, 0, 0.011, -0.316);
  addPart(parent, beveledBoxGeo(0.044, 0.052, 0.014, 0.002), mats.darkMetalMat, 0, 0.011, -0.505);

  // Upper gas tube + 45-degree gas block
  addPart(parent, new THREE.CylinderGeometry(0.01, 0.01, 0.23, 10), mats.bluedSteelMat, 0, 0.034, -0.43, Math.PI / 2);
  addPart(
    parent,
    extrudeSideProfile(
      [
        [0.535, 0.008],
        [0.57, 0.008],
        [0.552, 0.042],
        [0.528, 0.042],
      ],
      0.022,
      { bevelThickness: 0.002, bevelSize: 0.0015 },
    ),
    mats.darkMetalMat,
    0,
    0,
    0,
  );

  // Stepped barrel + under-barrel steel cleaning rod + slanted AKM compensator (hollow bore!)
  addPart(parent, steppedBarrelGeometry(0.015, 0.0115, 0.0075, 0.43, 16), mats.bluedSteelMat, 0, 0.012, -0.525);
  addPart(parent, new THREE.CylinderGeometry(0.0032, 0.0032, 0.34, 6), mats.chromeMat, 0, -0.005, -0.52, Math.PI / 2);
  // Slanted compensator muzzle collar
  addPart(parent, hollowBarrelGeometry(0.0145, 0.0082, 0.044, 14), mats.darkMetalMat, 0, 0.012, -0.755, 0.0, 0.0, 0.0);
  addPart(
    parent,
    extrudeSideProfile(
      [
        [0.75, 0.002],
        [0.784, 0.002],
        [0.77, 0.022],
        [0.75, 0.022],
      ],
      0.026,
      { bevelThickness: 0.0015, bevelSize: 0.0012 },
    ),
    mats.darkMetalMat,
    0,
    0,
    0,
  );

  // EXACT ADS IRON SIGHTS: Tangent rear U-notch + Hooded AK front sight tower
  const sightHeightY = 0.074;
  const rearZ = -0.305;
  addPart(parent, beveledBoxGeo(0.024, 0.014, 0.046, 0.0015), mats.darkMetalMat, 0, 0.055, rearZ);
  addPart(parent, beveledBoxGeo(0.0065, 0.016, 0.014, 0.001), mats.darkMetalMat, -0.0085, 0.068, rearZ + 0.014);
  addPart(parent, beveledBoxGeo(0.0065, 0.016, 0.014, 0.001), mats.darkMetalMat, 0.0085, 0.068, rearZ + 0.014);
  // Front sight base, protective side ears/hood ring, and precision front post centered at y = sightHeightY
  const frontZ = -0.705;
  addPart(
    parent,
    extrudeSideProfile(
      [
        [-0.018, 0.012],
        [0.018, 0.012],
        [0.01, 0.064],
        [-0.008, 0.064],
      ],
      0.018,
      { bevelThickness: 0.002, bevelSize: 0.0015 },
    ),
    mats.darkMetalMat,
    0,
    0,
    frontZ,
  );
  addPart(parent, new THREE.TorusGeometry(0.0145, 0.0022, 8, 16, Math.PI * 1.45), mats.darkMetalMat, 0, 0.069, frontZ, 0, 0, -Math.PI * 0.225);
  addPart(parent, beveledBoxGeo(0.0032, 0.015, 0.004, 0.0005), mats.tritiumFrontMat, 0, sightHeightY - 0.004, frontZ);

  return {
    magMesh,
    magRestY,
    boltMesh,
    boltRestZ,
    hammerMesh: null,
    hammerRestRotX: 0,
    triggerMesh,
    triggerRestRotX: 0,
    muzzlePos: [0, 0.012, -0.79],
    ejectPos: [0.04, 0.03, -0.18],
    sightHeightY,
    handAnchors: {
      rightWrist: [0.011, -0.066, -0.044],
      rightArmStart: [0.165, -0.22, 0.22],
      rightPose: 'rifle_right',
      leftWrist: [-0.016, -0.046, -0.395],
      leftArmStart: [-0.14, -0.245, -0.02],
      leftPose: 'rifle_left',
    },
  };
}

// ============================================================================
// 2. M4A1-S (Forged AR Receiver, KAC Quad Rail, Crane Stock, QD Suppressor, Reflex)
// ============================================================================
export function buildM4A1SHero(
  parent: THREE.Object3D,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
  hasSkin = false,
  skin?: CosmeticSkinDef | null,
): HeroBuildResult {
  const isEmberDragon = Boolean(skin?.emberDragon || skin?.id === 'm4a1s_ember_dragon');
  const bW = 0.045;
  // Forged AR-15 Lower Receiver + flared magwell
  const lowerPts: [number, number][] = [
    [-0.02, -0.026],
    [0.06, -0.026],
    [0.085, -0.032],
    [0.245, -0.036],
    [0.25, 0.014],
    [-0.02, 0.014],
  ];
  addPart(parent, extrudeSideProfile(lowerPts, bW, { bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);
  // Magwell reinforcement fence & bolt catch paddle (-X) + fire selector (-X)
  addPart(parent, beveledBoxGeo(bW * 1.06, 0.042, 0.072, 0.002), mats.metalMat, 0, -0.014, -0.195);
  addPart(parent, beveledBoxGeo(0.005, 0.022, 0.014, 0.001), mats.darkMetalMat, -bW * 0.56, 0.008, -0.155);
  addPart(parent, beveledBoxGeo(0.005, 0.008, 0.024, 0.001), hasSkin ? mats.accentMat : mats.darkMetalMat, -bW * 0.56, -0.004, -0.048, -0.35);

  // Forged Flat-Top Upper Receiver + Brass Deflector + Dust Cover + Charging Handle T-Latch
  const upperPts: [number, number][] = [
    [-0.022, 0.014],
    [0.252, 0.014],
    [0.252, 0.052],
    [-0.018, 0.052],
  ];
  addPart(parent, extrudeSideProfile(upperPts, bW * 0.94, { bevelThickness: 0.0035, bevelSize: 0.003, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);
  // Brass deflector & ejection port cutout (+X)
  addPart(parent, beveledBoxGeo(0.012, 0.022, 0.02, 0.002), mats.metalMat, bW * 0.56, 0.03, -0.075);
  addPart(parent, beveledBoxGeo(0.004, 0.018, 0.086, 0.001), mats.darkMetalMat, bW * 0.48, 0.032, -0.145);
  // Animated reciprocating bolt carrier glint inside port
  const boltRestZ = -0.145;
  const boltMesh = markAnimated(
    addPart(parent, beveledBoxGeo(0.005, 0.014, 0.068, 0.001), mats.chromeMat, bW * 0.495, 0.032, boltRestZ),
    animatedSet,
  );
  // Rear T-charging handle latch
  addPart(parent, beveledBoxGeo(0.036, 0.009, 0.018, 0.0015), mats.darkMetalMat, 0, 0.048, 0.025);
  addRivetsAndPins(parent, mats.chromeMat, bW * 0.52, [[-0.048, -0.012], [-0.11, -0.012], [-0.155, 0.005]]);

  // Continuous Full-Length Top Picatinny Rail over Upper + Quad-Rail Handguard
  addPart(parent, picatinnyRailGeometry(0.46, 0.022, 0.015, 0.0085), mats.darkMetalMat, 0, 0.052, -0.235);

  // Buffer Tube + Castle Nut + SOPMOD Crane Buttstock
  addPart(parent, new THREE.CylinderGeometry(0.016, 0.016, 0.22, 12), mats.darkMetalMat, 0, 0.026, 0.13, Math.PI / 2);
  addPart(parent, new THREE.CylinderGeometry(0.02, 0.02, 0.016, 10), mats.bluedSteelMat, 0, 0.026, 0.028, Math.PI / 2);
  const stockPts: [number, number][] = [
    [-0.25, -0.064],
    [-0.06, -0.01],
    [-0.06, 0.046],
    [-0.25, 0.042],
  ];
  addPart(parent, extrudeSideProfile(stockPts, 0.038, { bevelThickness: 0.005, bevelSize: 0.004 }), mats.polymerMat, 0, 0, 0);
  // Twin battery cheek tubes on crane stock + textured rubber buttpad
  [-0.021, 0.021].forEach((sx) => {
    addPart(parent, new THREE.CylinderGeometry(0.012, 0.012, 0.17, 10), mats.secMat, sx, 0.012, 0.165, Math.PI / 2);
  });
  addPart(parent, beveledBoxGeo(0.044, 0.108, 0.018, 0.003), mats.rubberMat, 0, -0.012, 0.255);

  // Ergonomic A2 Pistol Grip + Trigger Guard + Animated Trigger
  const gripPts: [number, number][] = [
    [-0.014, -0.024],
    [0.024, -0.024],
    [0.0, -0.118],
    [-0.04, -0.112],
  ];
  addPart(parent, extrudeSideProfile(gripPts, 0.031, { bevelThickness: 0.004, bevelSize: 0.003 }), mats.polymerMat, 0, 0, -0.045);
  const triggerMesh = addTrigger(parent, mats.darkMetalMat, mats.chromeMat, -0.024, -0.098, 0.98, animatedSet);

  // Straight 20-rd STANAG Aluminum Magazine (animated)
  const magGroup = new THREE.Group();
  addPart(magGroup, beveledBoxGeo(0.024, 0.135, 0.06, 0.002), mats.secMat, 0, 0, 0, 0.04);
  for (let r = 0; r < 2; r++) {
    addPart(magGroup, beveledBoxGeo(0.027, 0.088, 0.01, 0.001), mats.darkMetalMat, 0, -0.008, -0.014 + r * 0.026, 0.04);
  }
  addPart(magGroup, beveledBoxGeo(0.028, 0.012, 0.065, 0.0015), mats.darkMetalMat, 0, -0.068, -0.002, 0.04);
  const magRestY = -0.072;
  magGroup.position.set(0, magRestY, -0.195);
  parent.add(magGroup);
  const magMesh = markAnimated(magGroup, animatedSet);

  // KAC-Style Quad-Rail Handguard + Polymer Rail Covers + Delta Ring
  addPart(parent, new THREE.CylinderGeometry(0.027, 0.029, 0.022, 12), mats.darkMetalMat, 0, 0.026, -0.262, Math.PI / 2);
  addPart(parent, new THREE.CylinderGeometry(0.024, 0.024, 0.21, 12), mats.bluedSteelMat, 0, 0.026, -0.375, Math.PI / 2);
  // Side & Bottom quad rails with ribbed tactical covers
  [-0.026, 0.026].forEach((rx) => {
    addPart(parent, beveledBoxGeo(0.009, 0.022, 0.185, 0.002), mats.polymerMat, rx, 0.026, -0.375);
    for (let k = 0; k < 5; k++) {
      addPart(parent, beveledBoxGeo(0.011, 0.024, 0.009, 0.001), mats.darkMetalMat, rx, 0.026, -0.305 - k * 0.034);
    }
  });
  addPart(parent, picatinnyRailGeometry(0.19, 0.018, 0.015, 0.007), mats.darkMetalMat, 0, 0.0, -0.375, Math.PI, 0, 0);

  // Exposed barrel + triangular A2 low-profile gas block + KAC QDSS Cylindrical Suppressor (hollow!)
  addPart(parent, steppedBarrelGeometry(0.015, 0.012, 0.0075, 0.17, 14), mats.bluedSteelMat, 0, 0.026, -0.55);
  addPart(
    parent,
    extrudeSideProfile(
      [
        [0.485, 0.016],
        [0.525, 0.016],
        [0.505, 0.048],
        [0.492, 0.048],
      ],
      0.015,
      { bevelThickness: 0.0015, bevelSize: 0.0012 },
    ),
    mats.darkMetalMat,
    0,
    0,
    0,
  );
  // QD Suppressor locking collar (matte blued steel unless skin is equipped) & hollow cylindrical suppressor
  addPart(parent, new THREE.CylinderGeometry(0.023, 0.023, 0.024, 14), hasSkin ? mats.accentMat : mats.bluedSteelMat, 0, 0.026, -0.618, Math.PI / 2);
  addPart(parent, hollowBarrelGeometry(0.0215, 0.009, 0.24, 18), mats.darkMetalMat, 0, 0.026, -0.73, 0, 0, 0);
  addPart(parent, new THREE.TorusGeometry(0.022, 0.002, 6, 16), mats.bluedSteelMat, 0, 0.026, -0.645);

  // Mounted Open Reflex Holographic Sight centered cleanly at y = sightHeightY
  const opticZ = -0.14;
  const sightHeightY = 0.088;
  addPart(parent, beveledBoxGeo(0.042, 0.012, 0.068, 0.0015), mats.darkMetalMat, 0, 0.064, opticZ);
  addPart(parent, beveledBoxGeo(0.0055, 0.04, 0.036, 0.0012), mats.darkMetalMat, -0.02, sightHeightY, opticZ);
  addPart(parent, beveledBoxGeo(0.0055, 0.04, 0.036, 0.0012), mats.darkMetalMat, 0.02, sightHeightY, opticZ);
  addPart(parent, beveledBoxGeo(0.045, 0.0055, 0.036, 0.0012), mats.darkMetalMat, 0, sightHeightY + 0.019, opticZ);
  addPart(parent, new THREE.PlaneGeometry(0.034, 0.032), mats.glassMat, 0, sightHeightY, opticZ);
  addPart(parent, new THREE.SphereGeometry(0.0022, 8, 8), mats.redDotMat, 0, sightHeightY, opticZ);

  let dragonGroup: THREE.Group | null = null;
  let dragonJawMesh: THREE.Object3D | null = null;
  let dragonEyesMesh: THREE.Mesh | null = null;
  let dragonGlowMats: THREE.MeshStandardMaterial[] = [];
  let emberGroup: THREE.Group | null = null;

  if (isEmberDragon) {
    const scaleMat = new THREE.MeshPhysicalMaterial({
      color: 0x2a0906,
      metalness: 0.78,
      roughness: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
      emissive: 0x450d06,
      emissiveIntensity: 0.35,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xd4a359,
      metalness: 0.82,
      roughness: 0.26,
      emissive: 0x5c2c04,
      emissiveIntensity: 0.22,
    });
    const lavaGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffb74d,
      emissive: 0xff3d00,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.22,
    });
    const eyeGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfff176,
      emissive: 0xff6d00,
      emissiveIntensity: 2.2,
      roughness: 0.1,
      metalness: 0.1,
    });
    dragonGlowMats = [lavaGlowMat, eyeGlowMat];

    // Glowing molten core magazine inlay
    addPart(magGroup, beveledBoxGeo(0.0265, 0.095, 0.028, 0.002), lavaGlowMat, 0, -0.002, 0.002, 0.04);
    addPart(magGroup, new THREE.OctahedronGeometry(0.015, 0), eyeGlowMat, 0, -0.016, 0.002);

    // Animated lava crack strips along receiver & suppressor collar
    [-bW * 0.52, bW * 0.52].forEach((sx) => {
      addPart(parent, beveledBoxGeo(0.0038, 0.006, 0.16, 0.001), lavaGlowMat, sx, 0.026, -0.14, 0.08);
      addPart(parent, beveledBoxGeo(0.0038, 0.005, 0.11, 0.001), lavaGlowMat, sx, 0.002, -0.2, -0.12);
    });
    addPart(parent, new THREE.TorusGeometry(0.0235, 0.0028, 8, 18), lavaGlowMat, 0, 0.026, -0.618);
    addPart(parent, new THREE.TorusGeometry(0.0225, 0.0022, 6, 18), lavaGlowMat, 0, 0.026, -0.78);

    // Folded dragon wings sweeping along both sides of the buttstock
    const wingPts: [number, number][] = [
      [0, 0],
      [-0.08, 0.046],
      [-0.17, 0.036],
      [-0.19, 0.006],
      [-0.12, -0.014],
      [-0.04, -0.008],
    ];
    const wingGeo = extrudeSideProfile(wingPts, 0.006, { bevelThickness: 0.0016, bevelSize: 0.0012 });
    [-0.026, 0.026].forEach((wx) => {
      const wing = new THREE.Mesh(wingGeo, scaleMat);
      wing.position.set(wx, 0.028, 0.075);
      wing.rotation.y = wx < 0 ? 0.16 : -0.16;
      wing.rotation.z = wx < 0 ? 0.14 : -0.14;
      parent.add(wing);
      // Glowing wing vein highlight
      addPart(parent, beveledBoxGeo(0.004, 0.0045, 0.115, 0.0008), lavaGlowMat, wx + (wx < 0 ? -0.006 : 0.006), 0.045, 0.155, 0.12, wx < 0 ? -0.14 : 0.14);
    });

    // Articulated Coiled 3D Dragon Group (uncoils & orbits around gun during ~4s inspect!)
    dragonGroup = new THREE.Group();
    dragonGroup.position.set(0, 0.026, -0.45);
    const bodySegments = 10;
    for (let i = 0; i < bodySegments; i++) {
      const t = i / (bodySegments - 1);
      const ang = t * Math.PI * 2.4 + 0.5;
      const rad = 0.036 + Math.sin(t * Math.PI) * 0.008;
      const sz = 0.24 - t * 0.44;
      const segSize = 0.018 + (1 - t * 0.35) * 0.009;
      const sx = Math.cos(ang) * rad;
      const sy = Math.sin(ang) * rad;
      const seg = addPart(dragonGroup, beveledBoxGeo(segSize, segSize * 0.85, 0.056, 0.004), i % 3 === 1 ? lavaGlowMat : scaleMat, sx, sy, sz, 0, -ang * 0.15, ang * 0.3);
      seg.rotation.z = ang;
      // Dorsal spine crest spike
      addPart(dragonGroup, new THREE.ConeGeometry(0.0055, 0.022, 5), hornMat, sx * 1.38, sy * 1.38 + 0.006, sz, -0.35, 0, ang);
    }

    // Dragon Head poised at the muzzle end of the suppressor
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.022, -0.255);
    const snoutPts: [number, number][] = [
      [-0.03, -0.012],
      [0.032, -0.01],
      [0.095, -0.002],
      [0.088, 0.016],
      [0.026, 0.026],
      [-0.034, 0.02],
    ];
    addPart(headPivot, extrudeSideProfile(snoutPts, 0.044, { bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2 }), scaleMat, 0, 0.008, 0);
    // Glowing nostril magma slit
    addPart(headPivot, beveledBoxGeo(0.047, 0.005, 0.024, 0.001), lavaGlowMat, 0, 0.01, -0.072);
    // Swept dual horns curving back over the suppressor
    [-0.018, 0.018].forEach((hx) => {
      addPart(headPivot, new THREE.ConeGeometry(0.0065, 0.068, 6), hornMat, hx, 0.038, 0.042, 0.92, 0, hx < 0 ? 0.25 : -0.25);
    });
    // Glowing Eyes (both sides merged visually via shared dragonEyesMesh handle)
    const eyesGeo = new THREE.BoxGeometry(0.051, 0.007, 0.014);
    dragonEyesMesh = new THREE.Mesh(eyesGeo, eyeGlowMat);
    dragonEyesMesh.position.set(0, 0.021, -0.026);
    headPivot.add(dragonEyesMesh);

    // Articulated Hinged Lower Jaw (opens when firing / roaring / spitting molten orb!)
    dragonJawMesh = new THREE.Group();
    dragonJawMesh.position.set(0, -0.006, 0.012);
    addPart(dragonJawMesh, beveledBoxGeo(0.036, 0.012, 0.088, 0.0025), scaleMat, 0, -0.005, -0.048);
    addPart(dragonJawMesh, beveledBoxGeo(0.024, 0.005, 0.065, 0.001), lavaGlowMat, 0, 0.002, -0.046);
    // Twin glowing fangs
    [-0.012, 0.012].forEach((fx) => {
      addPart(dragonJawMesh!, new THREE.ConeGeometry(0.003, 0.014, 4), hornMat, fx, 0.006, -0.078);
    });
    headPivot.add(dragonJawMesh);
    dragonGroup.add(headPivot);

    parent.add(dragonGroup);
    markAnimated(dragonGroup, animatedSet);

    // Pooled orbiting ember sparks around barrel & receiver
    emberGroup = new THREE.Group();
    emberGroup.position.set(0, 0.03, -0.35);
    const emberGeo = new THREE.OctahedronGeometry(0.0052, 0);
    const emberHotMat = new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.9, depthWrite: false });
    const emberRedMat = new THREE.MeshBasicMaterial({ color: 0xff5722, transparent: true, opacity: 0.82, depthWrite: false });
    for (let e = 0; e < 14; e++) {
      const m = new THREE.Mesh(emberGeo, e % 2 === 0 ? emberHotMat : emberRedMat);
      const phase = (e / 14) * Math.PI * 2;
      m.userData.ember = {
        phase,
        radius: 0.06 + (e % 3) * 0.022,
        speed: 0.95 + (e % 4) * 0.28,
        zOffset: -0.32 + (e / 13) * 0.56,
        bob: 0.035 + (e % 3) * 0.016,
      };
      m.position.set(Math.cos(phase) * 0.075, Math.sin(phase) * 0.04, -0.32 + (e / 13) * 0.56);
      emberGroup.add(m);
    }
    parent.add(emberGroup);
    markAnimated(emberGroup, animatedSet);
  }

  return {
    magMesh,
    magRestY,
    boltMesh,
    boltRestZ,
    hammerMesh: null,
    hammerRestRotX: 0,
    triggerMesh,
    triggerRestRotX: 0,
    muzzlePos: [0, 0.026, -0.86],
    ejectPos: [0.042, 0.034, -0.14],
    sightHeightY,
    handAnchors: {
      rightWrist: [0.011, -0.066, -0.046],
      rightArmStart: [0.165, -0.22, 0.22],
      rightPose: 'rifle_right',
      leftWrist: [-0.016, -0.044, -0.375],
      leftArmStart: [-0.145, -0.245, -0.01],
      leftPose: 'rifle_left',
    },
    dragonGroup,
    dragonJawMesh,
    dragonEyesMesh,
    dragonGlowMats,
    emberGroup,
  };
}

// ============================================================================
// 2B. M4A4 (Forged Receiver, Forward Assist, KAC Quad-Rail, A2 FSP, 30-rd Mag)
// ============================================================================
export function buildM4A4Hero(
  parent: THREE.Object3D,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
  skin?: CosmeticSkinDef | null,
): HeroBuildResult {
  const bW = 0.046;
  const hasSkin = Boolean(skin);
  const isCrimson = skin?.id === 'm4a4_crimson';

  // Forged AR-15 Lower Receiver + flared magwell fence
  const lowerPts: [number, number][] = [
    [-0.022, -0.026],
    [0.062, -0.026],
    [0.088, -0.033],
    [0.248, -0.036],
    [0.252, 0.015],
    [-0.022, 0.015],
  ];
  addPart(parent, extrudeSideProfile(lowerPts, bW, { bevelThickness: 0.0032, bevelSize: 0.0026, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);
  addPart(parent, beveledBoxGeo(bW * 1.08, 0.044, 0.074, 0.0022), mats.metalMat, 0, -0.014, -0.195);
  // Bolt catch paddle + ambidextrous safety selector
  addPart(parent, beveledBoxGeo(0.0055, 0.022, 0.014, 0.001), mats.darkMetalMat, -bW * 0.57, 0.009, -0.155);
  addPart(parent, beveledBoxGeo(0.0055, 0.009, 0.026, 0.001), hasSkin ? mats.accentMat : mats.darkMetalMat, -bW * 0.57, -0.004, -0.048, -0.32);

  // Forged Flat-Top Upper Receiver + Brass Deflector + Forward Assist + Dust Cover
  const upperPts: [number, number][] = [
    [-0.022, 0.015],
    [0.254, 0.015],
    [0.254, 0.054],
    [-0.018, 0.054],
  ];
  addPart(parent, extrudeSideProfile(upperPts, bW * 0.94, { bevelThickness: 0.0036, bevelSize: 0.003, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);
  // Angled brass deflector & cylindrical forward assist plunger (+X)
  addPart(parent, beveledBoxGeo(0.013, 0.024, 0.021, 0.0022), mats.metalMat, bW * 0.57, 0.032, -0.078);
  addPart(parent, new THREE.CylinderGeometry(0.01, 0.011, 0.034, 10), mats.darkMetalMat, bW * 0.56, 0.032, -0.042, 0.32, 0, Math.PI / 2);
  addPart(parent, new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 10), mats.chromeMat, bW * 0.72, 0.032, -0.04, 0.32, 0, Math.PI / 2);
  // Ejection port recess + animated chrome bolt carrier glint
  addPart(parent, beveledBoxGeo(0.0045, 0.019, 0.088, 0.001), mats.darkMetalMat, bW * 0.48, 0.034, -0.148);
  const boltRestZ = -0.148;
  const boltMesh = markAnimated(
    addPart(parent, beveledBoxGeo(0.0055, 0.015, 0.07, 0.001), mats.chromeMat, bW * 0.495, 0.034, boltRestZ),
    animatedSet,
  );
  // Rear T-charging handle latch
  addPart(parent, beveledBoxGeo(0.038, 0.01, 0.019, 0.0015), mats.darkMetalMat, 0, 0.05, 0.026);
  addRivetsAndPins(parent, mats.chromeMat, bW * 0.53, [[-0.048, -0.012], [-0.112, -0.012], [-0.156, 0.006], [-0.23, 0.005]]);

  // Continuous Full-Length Top Picatinny Rail
  addPart(parent, picatinnyRailGeometry(0.47, 0.022, 0.015, 0.0085), mats.darkMetalMat, 0, 0.054, -0.238);

  // Buffer Tube + Castle Nut + SOPMOD Waffle Carbine Stock
  addPart(parent, new THREE.CylinderGeometry(0.016, 0.016, 0.225, 12), mats.darkMetalMat, 0, 0.026, 0.132, Math.PI / 2);
  addPart(parent, new THREE.CylinderGeometry(0.021, 0.021, 0.017, 10), mats.bluedSteelMat, 0, 0.026, 0.028, Math.PI / 2);
  const stockPts: [number, number][] = [
    [-0.252, -0.068],
    [-0.055, -0.01],
    [-0.055, 0.048],
    [-0.252, 0.044],
  ];
  const stockHole: [number, number][][] = [
    [
      [-0.22, -0.038],
      [-0.095, -0.004],
      [-0.095, 0.018],
      [-0.22, 0.012],
    ],
  ];
  addPart(parent, extrudeSideProfile(stockPts, 0.038, { bevelThickness: 0.0045, bevelSize: 0.0038, holes: stockHole }), mats.polymerMat, 0, 0, 0);
  addPart(parent, beveledBoxGeo(0.044, 0.114, 0.019, 0.003), mats.rubberMat, 0, -0.012, 0.258);
  addPart(parent, new THREE.TorusGeometry(0.009, 0.0022, 6, 12), mats.darkMetalMat, -0.022, -0.032, 0.22, 0, Math.PI / 2);

  // Ergonomic A2 Grip + stitched leather tactical wrap + Trigger Guard + Animated Trigger
  const gripPts: [number, number][] = [
    [-0.014, -0.024],
    [0.024, -0.024],
    [0.002, -0.118],
    [-0.04, -0.112],
  ];
  addPart(parent, extrudeSideProfile(gripPts, 0.031, { bevelThickness: 0.004, bevelSize: 0.003 }), mats.polymerMat, 0, 0, -0.046);
  addPart(parent, beveledBoxGeo(0.0335, 0.032, 0.038, 0.0024), mats.leatherMat, 0, -0.072, -0.042, -0.22);
  const triggerMesh = addTrigger(parent, mats.darkMetalMat, mats.chromeMat, -0.024, -0.098, 0.98, animatedSet);

  // Curved 30-rd STANAG Magazine (animated) + visible brass 5.56mm rounds
  const magGroup = new THREE.Group();
  const magPts: [number, number][] = [
    [-0.028, 0.06],
    [0.03, 0.06],
    [0.044, -0.055],
    [0.028, -0.135],
    [-0.022, -0.128],
    [-0.004, -0.052],
  ];
  addPart(magGroup, extrudeSideProfile(magPts, 0.024, { bevelThickness: 0.0026, bevelSize: 0.002 }), mats.secMat, 0, 0, 0);
  for (let r = 0; r < 3; r++) {
    addPart(magGroup, beveledBoxGeo(0.0265, 0.005, 0.046, 0.001), mats.darkMetalMat, 0, 0.015 - r * 0.038, -0.006 - r * 0.006, 0.14);
  }
  addPart(magGroup, new THREE.CylinderGeometry(0.0038, 0.0048, 0.04, 8), mats.brassMat, 0, 0.058, 0.0, Math.PI / 2);
  addPart(magGroup, beveledBoxGeo(0.028, 0.011, 0.056, 0.0015), mats.darkMetalMat, 0, -0.132, -0.004, 0.14);
  const magRestY = -0.072;
  magGroup.position.set(0, magRestY, -0.195);
  parent.add(magGroup);
  const magMesh = markAnimated(magGroup, animatedSet);

  // KAC M4 RAS Quad-Rail Handguard + Delta Ring + Ribbed Panels + Stubby Vertical Grip
  addPart(parent, new THREE.CylinderGeometry(0.028, 0.03, 0.024, 14), mats.darkMetalMat, 0, 0.026, -0.262, Math.PI / 2);
  addPart(parent, hollowBarrelGeometry(0.025, 0.016, 0.215, 16, false), mats.bluedSteelMat, 0, 0.026, -0.378);
  [-0.027, 0.027].forEach((rx) => {
    addPart(parent, beveledBoxGeo(0.01, 0.024, 0.188, 0.002), mats.polymerMat, rx, 0.026, -0.378);
    for (let k = 0; k < 5; k++) {
      addPart(parent, beveledBoxGeo(0.012, 0.026, 0.009, 0.001), isCrimson ? mats.accentMat : mats.darkMetalMat, rx, 0.026, -0.306 - k * 0.034);
    }
  });
  addPart(parent, picatinnyRailGeometry(0.19, 0.019, 0.015, 0.0075), mats.darkMetalMat, 0, -0.001, -0.378, Math.PI, 0, 0);
  // Tactical vertical foregrip mounted to bottom rail
  addPart(parent, hollowBarrelGeometry(0.014, 0.006, 0.078, 10, false), mats.polymerMat, 0, -0.044, -0.39, Math.PI / 2);
  addPart(parent, beveledBoxGeo(0.03, 0.014, 0.032, 0.0018), mats.darkMetalMat, 0, -0.008, -0.39);

  // Exposed Stepped Barrel + Iconic A2 Triangular Front Sight Tower + Hollow A2 Birdcage Flash Hider
  addPart(parent, steppedBarrelGeometry(0.015, 0.0115, 0.0075, 0.22, 16), mats.bluedSteelMat, 0, 0.026, -0.585);
  // A2 Front Sight Post (FSP) triangle
  addPart(
    parent,
    extrudeSideProfile(
      [
        [0.495, 0.012],
        [0.542, 0.012],
        [0.525, 0.088],
        [0.51, 0.088],
      ],
      0.016,
      { bevelThickness: 0.0018, bevelSize: 0.0014 },
    ),
    mats.darkMetalMat,
    0,
    0,
    0,
  );
  // Hollow A2 birdcage flash hider with machined rings
  addPart(parent, hollowBarrelGeometry(0.014, 0.0078, 0.056, 14), hasSkin ? mats.accentMat : mats.darkMetalMat, 0, 0.026, -0.718);
  for (let s = 0; s < 3; s++) {
    addPart(parent, new THREE.TorusGeometry(0.0142, 0.0016, 6, 14), mats.bluedSteelMat, 0, 0.026, -0.702 - s * 0.014);
  }

  // Flip-up Rear BUIS + Crisp Low-Profile Reflex Optic centered cleanly at y = sightHeightY
  const opticZ = -0.145;
  const sightHeightY = 0.09;
  addPart(parent, beveledBoxGeo(0.028, 0.016, 0.022, 0.0016), mats.darkMetalMat, 0, 0.068, -0.042);
  addPart(parent, beveledBoxGeo(0.042, 0.012, 0.066, 0.0015), mats.darkMetalMat, 0, 0.066, opticZ);
  addPart(parent, beveledBoxGeo(0.0055, 0.04, 0.036, 0.0012), mats.darkMetalMat, -0.02, sightHeightY, opticZ);
  addPart(parent, beveledBoxGeo(0.0055, 0.04, 0.036, 0.0012), mats.darkMetalMat, 0.02, sightHeightY, opticZ);
  addPart(parent, beveledBoxGeo(0.045, 0.0055, 0.036, 0.0012), mats.darkMetalMat, 0, sightHeightY + 0.019, opticZ);
  addPart(parent, new THREE.PlaneGeometry(0.034, 0.032), mats.glassMat, 0, sightHeightY, opticZ);
  addPart(parent, new THREE.SphereGeometry(0.0022, 8, 8), mats.redDotMat, 0, sightHeightY, opticZ);

  return {
    magMesh,
    magRestY,
    boltMesh,
    boltRestZ,
    hammerMesh: null,
    hammerRestRotX: 0,
    triggerMesh,
    triggerRestRotX: 0,
    muzzlePos: [0, 0.026, -0.755],
    ejectPos: [0.042, 0.036, -0.145],
    sightHeightY,
    handAnchors: {
      rightWrist: [0.011, -0.066, -0.046],
      rightArmStart: [0.165, -0.22, 0.22],
      rightPose: 'rifle_right',
      leftWrist: [-0.016, -0.056, -0.39],
      leftArmStart: [-0.145, -0.245, -0.01],
      leftPose: 'rifle_left',
    },
  };
}

// ============================================================================
// 3. AWP (Arctic Warfare Thumbhole Chassis, Fluted Barrel, Baffled Brake, Scope)
//    + ULTRA Mythic `awp_saturn` Overhaul (Orbital Rings, Planets, Filigree)
// ============================================================================
export function buildAWPHero(
  parent: THREE.Object3D,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
  textures: FpsTextures | null,
  skin?: CosmeticSkinDef | null,
): HeroBuildResult {
  const isSaturnAwp = skin?.id === 'awp_saturn';
  const bW = 0.056;
  const chassisMat = mats.secMat;

  // One-piece Accuracy International Arctic Warfare thumbhole polymer chassis + buttstock + cheekpiece
  const chassisPts: [number, number][] = [
    [-0.26, -0.066],
    [0.54, -0.038],
    [0.54, 0.018],
    [0.02, 0.018],
    [-0.08, 0.026],
    [-0.26, 0.018],
  ];
  const thumbHole: [number, number][][] = [
    [
      [-0.17, -0.042],
      [-0.075, -0.03],
      [-0.075, 0.004],
      [-0.17, 0.002],
    ],
  ];
  addPart(
    parent,
    extrudeSideProfile(chassisPts, bW, { bevelThickness: 0.0055, bevelSize: 0.0045, bevelSegments: 2, holes: thumbHole }),
    chassisMat,
    0,
    0,
    0,
  );
  // Adjustable cheek riser & rubber buttpad with twin black spacer plates
  addPart(parent, beveledBoxGeo(bW * 0.78, 0.024, 0.13, 0.003), mats.rubberMat, 0, 0.029, 0.155);
  addPart(parent, beveledBoxGeo(bW * 0.85, 0.086, 0.014, 0.002), mats.polymerMat, 0, -0.024, 0.258);
  addPart(parent, beveledBoxGeo(bW * 0.88, 0.088, 0.02, 0.003), mats.rubberMat, 0, -0.024, 0.275);

  // Machined flat-bottom steel action receiver + ejection cut
  const actionPts: [number, number][] = [
    [-0.02, 0.015],
    [0.29, 0.015],
    [0.29, 0.056],
    [-0.015, 0.056],
  ];
  addPart(parent, extrudeSideProfile(actionPts, bW * 0.82, { bevelThickness: 0.0045, bevelSize: 0.004, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);
  addPart(parent, beveledBoxGeo(0.005, 0.02, 0.095, 0.001), mats.darkMetalMat, bW * 0.42, 0.038, -0.145);
  addPart(parent, picatinnyRailGeometry(0.24, 0.022, 0.015, 0.008), mats.darkMetalMat, 0, 0.056, -0.145);
  addRivetsAndPins(parent, mats.chromeMat, bW * 0.52, [[-0.04, 0.002], [-0.14, -0.006], [-0.28, -0.004], [-0.42, -0.008]]);

  // Animated Oversized Stainless Bolt + Swept Bolt Handle & Tactical Knob
  const boltRestZ = -0.145;
  const boltGroup = new THREE.Group();
  boltGroup.position.set(bW * 0.4, 0.036, boltRestZ);
  if (isSaturnAwp) {
    addPart(boltGroup, new THREE.CylinderGeometry(0.011, 0.011, 0.098, 12), mats.chromeMat, -0.018, 0, -0.018, Math.PI / 2);
    addPart(boltGroup, new THREE.CylinderGeometry(0.0065, 0.008, 0.058, 8), mats.accentMat, 0.014, -0.004, 0.004, 0, 0, Math.PI / 2 + 0.25);
    const crystalKnobMat = new THREE.MeshPhysicalMaterial({
      color: 0xd946ef,
      emissive: 0xa855f7,
      emissiveIntensity: 0.95,
      metalness: 0.35,
      roughness: 0.12,
      clearcoat: 1,
    });
    addPart(boltGroup, new THREE.OctahedronGeometry(0.017, 0), crystalKnobMat, 0.046, -0.01, 0.006);
    addPart(boltGroup, new THREE.TorusGeometry(0.013, 0.0024, 6, 12), mats.accentMat, 0.046, -0.01, 0.006, 0, Math.PI / 2);
  } else {
    addPart(boltGroup, new THREE.CylinderGeometry(0.01, 0.01, 0.092, 12), mats.chromeMat, -0.016, 0, -0.015, Math.PI / 2);
    addPart(boltGroup, new THREE.CylinderGeometry(0.006, 0.007, 0.052, 8), mats.chromeMat, 0.014, -0.004, 0.006, 0, 0, Math.PI / 2 + 0.28);
    addPart(boltGroup, new THREE.SphereGeometry(0.0145, 12, 10), mats.darkMetalMat, 0.042, -0.01, 0.008);
  }
  parent.add(boltGroup);
  const boltMesh = markAnimated(boltGroup, animatedSet);

  // Trigger assembly
  const triggerMesh = addTrigger(parent, mats.darkMetalMat, mats.chromeMat, -0.022, -0.095, 0.95, animatedSet);

  // Detachable 5-round .338 Lapua box magazine (animated)
  const magGroup = new THREE.Group();
  const magRestY = -0.078;
  if (isSaturnAwp) {
    const magOuterPts: [number, number][] = [
      [-0.028, 0.068],
      [0.032, 0.068],
      [0.036, -0.068],
      [-0.024, -0.074],
    ];
    addPart(magGroup, extrudeSideProfile(magOuterPts, 0.03, { bevelThickness: 0.003, bevelSize: 0.002 }), mats.darkMetalMat, 0, 0, 0);
    addPart(magGroup, beveledBoxGeo(0.034, 0.014, 0.068, 0.002), mats.accentMat, 0, -0.072, 0.004, 0.06);
    const magGlowMat = new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      emissive: 0xa855f7,
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.25,
    });
    [-0.016, 0.016].forEach((mx) => {
      addPart(magGroup, new THREE.BoxGeometry(0.005, 0.096, 0.024), magGlowMat, mx, 0, 0.004, 0.05);
    });
  } else {
    addPart(magGroup, beveledBoxGeo(0.03, 0.118, 0.072, 0.0025), mats.darkMetalMat, 0, 0, 0, 0.05);
    addPart(magGroup, beveledBoxGeo(0.034, 0.014, 0.078, 0.002), mats.polymerMat, 0, -0.058, 0.002, 0.05);
  }
  magGroup.position.set(0, magRestY, -0.19);
  parent.add(magGroup);
  const magMesh = markAnimated(magGroup, animatedSet);

  // Heavy Free-Float Stepped Barrel + Folded Harris Bipod + Two-Chamber Baffled Muzzle Brake (hollow!)
  addPart(parent, steppedBarrelGeometry(0.019, 0.0145, 0.0085, 0.62, 16), mats.bluedSteelMat, 0, 0.032, -0.6);
  // Folded front bipod mount & twin legs tucked beneath chassis tip
  addPart(parent, beveledBoxGeo(0.032, 0.016, 0.038, 0.002), mats.darkMetalMat, 0, -0.044, -0.5);
  [-0.024, 0.024].forEach((bx) => {
    addPart(parent, new THREE.CylinderGeometry(0.006, 0.006, 0.21, 8), mats.darkMetalMat, bx, -0.042, -0.61, Math.PI / 2 - 0.06, bx * -1.4);
    addPart(parent, new THREE.CylinderGeometry(0.009, 0.009, 0.022, 8), mats.rubberMat, bx * 1.15, -0.052, -0.715, Math.PI / 2);
  });

  // Two-Chamber AI Rectangular Muzzle Brake (or Saturn Crystal Brake)
  const brakeZ = -0.925;
  addPart(parent, hollowBarrelGeometry(0.021, 0.0095, 0.068, 12), mats.darkMetalMat, 0, 0.032, brakeZ);
  addPart(parent, beveledBoxGeo(0.038, 0.032, 0.064, 0.0025), mats.darkMetalMat, 0, 0.032, brakeZ);
  [-0.014, 0.014].forEach((bzOff) => {
    addPart(parent, beveledBoxGeo(0.041, 0.016, 0.013, 0.001), mats.bluedSteelMat, 0, 0.032, brakeZ + bzOff);
  });

  // Precision Telescopic Scope (dual rings, flared objective bell, turrets, tinted optical lens)
  const sightHeightY = 0.11;
  const scopeZ = -0.185;
  addPart(parent, beveledBoxGeo(0.034, 0.032, 0.028, 0.002), mats.darkMetalMat, 0, 0.078, -0.105);
  addPart(parent, beveledBoxGeo(0.034, 0.032, 0.028, 0.002), mats.darkMetalMat, 0, 0.078, -0.265);
  addPart(parent, hollowBarrelGeometry(0.022, 0.017, 0.28, 16), mats.darkMetalMat, 0, sightHeightY, scopeZ);
  addPart(parent, hollowBarrelGeometry(0.031, 0.025, 0.11, 16), mats.bluedSteelMat, 0, sightHeightY, -0.355);
  addPart(parent, hollowBarrelGeometry(0.026, 0.02, 0.07, 16), mats.bluedSteelMat, 0, sightHeightY, -0.045);
  // Knurled elevation & windage turret dials
  addPart(parent, new THREE.CylinderGeometry(0.011, 0.011, 0.026, 10), mats.accentMat, 0, sightHeightY + 0.025, scopeZ);
  addPart(parent, new THREE.CylinderGeometry(0.01, 0.01, 0.024, 10), mats.accentMat, 0.025, sightHeightY, scopeZ, 0, 0, Math.PI / 2);
  addPart(parent, new THREE.CircleGeometry(0.02, 16), mats.glassMat, 0, sightHeightY, -0.012);
  addPart(parent, new THREE.CircleGeometry(0.024, 16), mats.glassMat, 0, sightHeightY, -0.406, 0, Math.PI);

  // Preserve & SUPERCHARGE Mythic AWP Saturn showcase parts
  let galaxyCoreGroup: THREE.Group | null = null;
  let saturnRingGroup: THREE.Group | null = null;
  let saturnPlanetsGroup: THREE.Group | null = null;
  let animatedNebulaTex: THREE.Texture | null = null;

  if (isSaturnAwp) {
    const nebulaMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures?.saturnNebulaTex ?? null,
      emissiveMap: textures?.saturnNebulaTex ?? null,
      emissive: 0xa855f7,
      emissiveIntensity: 0.72,
      metalness: 0.58,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    animatedNebulaTex = textures?.saturnNebulaTex ?? null;

    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8b4fe,
      emissive: 0x9333ea,
      emissiveIntensity: 0.85,
      metalness: 0.35,
      roughness: 0.08,
      clearcoat: 1.0,
      reflectivity: 1.0,
    });

    const goldRingMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      metalness: 0.92,
      roughness: 0.18,
    });

    const cosmicGlowCyan = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const corePlasmaMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
    const miniRingMat = new THREE.MeshBasicMaterial({ color: 0xffd54f });
    const miniStarMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // Layered cosmic armor plates + filigree trim + nebula core strips
    const sideArmorPts: [number, number][] = [
      [-0.02, -0.042],
      [0.39, -0.036],
      [0.48, -0.005],
      [0.36, 0.032],
      [0.02, 0.034],
      [-0.06, 0.012],
    ];
    [-bW * 0.54, bW * 0.54].forEach((ax) => {
      addPart(parent, extrudeSideProfile(sideArmorPts, 0.012, { bevelThickness: 0.0024, bevelSize: 0.002 }), chassisMat, ax, 0, 0);
      addPart(parent, beveledBoxGeo(0.006, 0.024, 0.34, 0.001), nebulaMat, ax * 1.07, 0.016, -0.24);
      addPart(parent, beveledBoxGeo(0.0085, 0.006, 0.4, 0.001), goldRingMat, ax * 1.1, 0.004, -0.22);
      // Secondary filigree chevron crest along forend
      addPart(parent, beveledBoxGeo(0.0065, 0.014, 0.085, 0.0012), mats.accentMat, ax * 1.09, -0.018, -0.42, 0.16);
    });

    // Glowing starfield barrel collar ribs along heavy fluted barrel
    for (let br = 0; br < 4; br++) {
      addPart(parent, new THREE.TorusGeometry(0.0175, 0.0026, 8, 18), br % 2 === 0 ? goldRingMat : crystalMat, 0, 0.032, -0.56 - br * 0.085);
    }

    // Glowing celestial rings on telescopic scope objective & ocular bells
    addPart(parent, new THREE.TorusGeometry(0.0325, 0.0028, 8, 22), goldRingMat, 0, sightHeightY, -0.405);
    addPart(parent, new THREE.TorusGeometry(0.032, 0.0018, 6, 22), corePlasmaMat, 0, sightHeightY, -0.355);
    addPart(parent, new THREE.TorusGeometry(0.0272, 0.0024, 8, 20), goldRingMat, 0, sightHeightY, -0.018);

    // Glowing spinning mini-galaxy core chamber
    const coreChamber = new THREE.Group();
    coreChamber.position.set(0, 0.006, -0.18);
    const coreDomMat = new THREE.MeshPhysicalMaterial({
      color: 0xe9d5ff,
      metalness: 0.05,
      roughness: 0.06,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      clearcoat: 1,
    });

    galaxyCoreGroup = new THREE.Group();
    markAnimated(galaxyCoreGroup, animatedSet);
    [-bW * 0.64, bW * 0.64].forEach((cx) => {
      const sign = cx < 0 ? -1 : 1;
      addPart(coreChamber, new THREE.TorusGeometry(0.032, 0.0052, 8, 22), goldRingMat, cx, 0, 0, 0, Math.PI / 2);
      addPart(coreChamber, new THREE.CylinderGeometry(0.028, 0.028, 0.007, 14), mats.darkMetalMat, cx - sign * 0.004, 0, 0, 0, 0, Math.PI / 2);
      addPart(coreChamber, new THREE.SphereGeometry(0.011, 10, 10), corePlasmaMat, cx + sign * 0.002, 0, 0);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), coreDomMat);
      dome.position.set(cx + sign * 0.003, 0, 0);
      dome.scale.set(0.32, 1, 1);
      coreChamber.add(dome);

      const subGal = new THREE.Group();
      subGal.position.set(cx, 0, 0);
      subGal.rotation.y = Math.PI / 2;
      addPart(subGal, new THREE.TorusGeometry(0.021, 0.002, 6, 18), miniRingMat, 0, 0, 0, 0.45, 0.25, 0);
      addPart(subGal, new THREE.TorusGeometry(0.0145, 0.0015, 5, 14), corePlasmaMat, 0, 0, 0, -0.5, 0.35, 0);
      for (let s = 0; s < 6; s++) {
        const sa = (s / 6) * Math.PI * 2;
        addPart(subGal, new THREE.SphereGeometry(0.0022, 5, 5), miniStarMat, Math.cos(sa) * 0.019, Math.sin(sa) * 0.019, (s % 2 === 0 ? 1 : -1) * 0.003);
      }
      galaxyCoreGroup!.add(subGal);
    });
    coreChamber.add(galaxyCoreGroup);
    parent.add(coreChamber);
    markAnimated(coreChamber, animatedSet);

    // Multi-layered tilted Saturn orbital halo around mid-chassis (expands on inspect!)
    saturnRingGroup = new THREE.Group();
    saturnRingGroup.position.set(0, 0.032, -0.26);
    saturnRingGroup.rotation.set(0.24, 0, 0.28);
    addPart(saturnRingGroup, new THREE.TorusGeometry(0.115, 0.0042, 8, 36), goldRingMat, 0, 0, 0, Math.PI / 2);
    addPart(saturnRingGroup, new THREE.TorusGeometry(0.132, 0.0024, 6, 36), corePlasmaMat, 0, 0, 0, Math.PI / 2);
    addPart(saturnRingGroup, new THREE.TorusGeometry(0.148, 0.0016, 6, 36), cosmicGlowCyan, 0, 0, 0, Math.PI / 2);
    for (let st = 0; st < 8; st++) {
      const a = (st / 8) * Math.PI * 2;
      addPart(saturnRingGroup, new THREE.OctahedronGeometry(0.0055, 0), st % 2 === 0 ? miniStarMat : miniRingMat, Math.cos(a) * 0.132, 0, Math.sin(a) * 0.132);
    }
    parent.add(saturnRingGroup);
    markAnimated(saturnRingGroup, animatedSet);

    // Miniature orbiting planets solar-system group + glowing sun + star halo (deploys wide on inspect!)
    saturnPlanetsGroup = new THREE.Group();
    saturnPlanetsGroup.position.set(0, 0.04, -0.22);

    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xffe082,
      transparent: true,
      opacity: 0.96,
    });
    const saturnSunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), sunMat);
    saturnSunMesh.position.set(0, 0.055, 0);
    saturnSunMesh.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.034, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffa726, transparent: true, opacity: 0.3, depthWrite: false }),
      ),
    );
    saturnPlanetsGroup.add(saturnSunMesh);

    const saturnStarsGroup = new THREE.Group();
    const starGeo = new THREE.OctahedronGeometry(0.0042, 0);
    for (let s = 0; s < 16; s++) {
      const a = (s / 16) * Math.PI * 2;
      const sr = 0.2 + (s % 3) * 0.032;
      const st = new THREE.Mesh(starGeo, s % 2 === 0 ? miniStarMat : cosmicGlowCyan);
      st.position.set(Math.cos(a) * sr, Math.sin(a * 2.2) * 0.065 + 0.03, Math.sin(a) * sr);
      saturnStarsGroup.add(st);
    }
    saturnPlanetsGroup.add(saturnStarsGroup);

    const planetSpecs: { r: number; orbitR: number; ang: number; y: number; color: number; emissive: number; hasRing?: boolean }[] = [
      { r: 0.015, orbitR: 0.165, ang: 0.4, y: 0.025, color: 0xfde047, emissive: 0xd97706, hasRing: true },
      { r: 0.009, orbitR: 0.138, ang: 2.1, y: -0.022, color: 0x67e8f9, emissive: 0x0891b2 },
      { r: 0.011, orbitR: 0.182, ang: 3.7, y: 0.038, color: 0xd8b4fe, emissive: 0x9333ea },
      { r: 0.0075, orbitR: 0.128, ang: 5.2, y: -0.012, color: 0xfb7185, emissive: 0xe11d48 },
    ];
    for (const pl of planetSpecs) {
      const pNode = new THREE.Group();
      pNode.position.set(Math.cos(pl.ang) * pl.orbitR, pl.y, Math.sin(pl.ang) * pl.orbitR);
      const pMat = new THREE.MeshStandardMaterial({
        color: pl.color,
        emissive: pl.emissive,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.35,
      });
      addPart(pNode, new THREE.SphereGeometry(pl.r, 12, 10), pMat, 0, 0, 0);
      if (pl.hasRing) {
        addPart(pNode, new THREE.TorusGeometry(pl.r * 1.65, 0.002, 6, 18), goldRingMat, 0, 0, 0, Math.PI * 0.42, 0.2, 0);
      }
      saturnPlanetsGroup.add(pNode);
    }
    saturnPlanetsGroup.scale.setScalar(0.45);
    parent.add(saturnPlanetsGroup);
    markAnimated(saturnPlanetsGroup, animatedSet);

    // Crystal brake prongs + dual glowing muzzle halo rings
    const prongAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    const bladeGeo = extrudeSideProfile(
      [
        [0, 0.004],
        [0.072, 0.009],
        [0.098, 0],
        [0.06, -0.009],
        [0, -0.006],
      ],
      0.0072,
      { bevelThickness: 0.0014, bevelSize: 0.0012 },
    );
    for (const pa of prongAngles) {
      const prong = new THREE.Mesh(bladeGeo, crystalMat);
      prong.position.set(Math.cos(pa) * 0.028, 0.032 + Math.sin(pa) * 0.028, brakeZ - 0.015);
      prong.rotation.z = pa;
      parent.add(prong);
    }
    addPart(parent, new THREE.TorusGeometry(0.025, 0.0026, 8, 20), goldRingMat, 0, 0.032, brakeZ - 0.04);
    addPart(parent, new THREE.TorusGeometry(0.019, 0.002, 6, 18), corePlasmaMat, 0, 0.032, brakeZ - 0.068);

    return {
      magMesh,
      magRestY,
      boltMesh,
      boltRestZ,
      hammerMesh: null,
      hammerRestRotX: 0,
      triggerMesh,
      triggerRestRotX: 0,
      muzzlePos: [0, 0.032, -0.97],
      ejectPos: [0.044, 0.042, -0.14],
      sightHeightY,
      handAnchors: {
        rightWrist: [0.01, -0.06, -0.032],
        rightArmStart: [0.165, -0.22, 0.22],
        rightPose: 'rifle_right',
        leftWrist: [-0.015, -0.056, -0.39],
        leftArmStart: [-0.145, -0.245, -0.01],
        leftPose: 'rifle_left',
      },
      galaxyCoreGroup,
      saturnRingGroup,
      saturnPlanetsGroup,
      saturnSunMesh,
      saturnStarsGroup,
      animatedNebulaTex,
    };
  }

  return {
    magMesh,
    magRestY,
    boltMesh,
    boltRestZ,
    hammerMesh: null,
    hammerRestRotX: 0,
    triggerMesh,
    triggerRestRotX: 0,
    muzzlePos: [0, 0.032, -0.97],
    ejectPos: [0.044, 0.042, -0.14],
    sightHeightY,
    handAnchors: {
      rightWrist: [0.01, -0.06, -0.032],
      rightArmStart: [0.165, -0.22, 0.22],
      rightPose: 'rifle_right',
      leftWrist: [-0.015, -0.056, -0.39],
      leftArmStart: [-0.145, -0.245, -0.01],
      leftPose: 'rifle_left',
    },
    galaxyCoreGroup,
    saturnRingGroup,
    saturnPlanetsGroup,
    animatedNebulaTex,
  };
}

// ============================================================================
// 4. DESERT EAGLE (Triangular Fixed Barrel + Underlug, Reciprocating Rear Slide, Rubber Grip)
// ============================================================================
export function buildDesertEagleHero(
  parent: THREE.Object3D,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
  skin?: CosmeticSkinDef | null,
): HeroBuildResult {
  const isPhoenix = skin?.id === 'deagle_phoenix';
  const bW = 0.042;
  // Extended beavertail frame + dust cover under fixed barrel
  const framePts: [number, number][] = [
    [-0.046, 0.006],
    [0.08, 0.004],
    [0.245, 0.004],
    [0.252, -0.014],
    [0.075, -0.018],
    [-0.028, -0.014],
  ];
  addPart(parent, extrudeSideProfile(framePts, bW * 0.9, { bevelThickness: 0.0035, bevelSize: 0.003, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);

  // Iconic fixed triangular barrel shroud + top Weaver rib + hollow .50 cal bore!
  const shroudPts: [number, number][] = [
    [0.105, 0.005],
    [0.268, 0.005],
    [0.268, 0.038],
    [0.256, 0.044],
    [0.105, 0.044],
  ];
  addPart(parent, extrudeSideProfile(shroudPts, bW * 0.86, { bevelThickness: 0.0055, bevelSize: 0.0045, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);
  // Chamfered Weaver rib grooves along barrel top
  for (let r = 0; r < 6; r++) {
    addPart(parent, beveledBoxGeo(bW * 0.56, 0.005, 0.008, 0.001), mats.darkMetalMat, 0, 0.045, -0.12 - r * 0.022);
  }
  // Hollow .50AE crowned barrel inside shroud face
  addPart(parent, hollowBarrelGeometry(0.0125, 0.0082, 0.145, 16), mats.bluedSteelMat, 0, 0.024, -0.205);

  // Animated reciprocating REAR slide + serrations + thumb safety levers
  const slideGroup = new THREE.Group();
  const slidePts: [number, number][] = [
    [-0.028, 0.005],
    [0.106, 0.005],
    [0.104, 0.042],
    [-0.024, 0.042],
  ];
  addPart(slideGroup, extrudeSideProfile(slidePts, bW * 0.94, { bevelThickness: 0.0045, bevelSize: 0.0035, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);
  for (let s = 0; s < 5; s++) {
    addPart(slideGroup, beveledBoxGeo(bW * 0.98, 0.025, 0.0035, 0.0008), mats.darkMetalMat, 0, 0.023, 0.012 - s * 0.009, 0.18);
  }
  [-bW * 0.51, bW * 0.51].forEach((sx) => {
    addPart(slideGroup, beveledBoxGeo(0.005, 0.009, 0.022, 0.001), mats.darkMetalMat, sx, 0.03, 0.004, 0.2);
  });
  // Rear combat sight on slide + white twin tritium dots
  const sightHeightY = 0.052;
  addPart(slideGroup, beveledBoxGeo(0.026, 0.01, 0.016, 0.0012), mats.darkMetalMat, 0, 0.046, -0.012);
  addPart(slideGroup, new THREE.BoxGeometry(0.0032, 0.0032, 0.002), mats.tritiumWhiteMat, -0.008, 0.048, -0.0035);
  addPart(slideGroup, new THREE.BoxGeometry(0.0032, 0.0032, 0.002), mats.tritiumWhiteMat, 0.008, 0.048, -0.0035);
  parent.add(slideGroup);
  const boltMesh = markAnimated(slideGroup, animatedSet);

  // Exposed Skeletonized Hammer (animated)
  const ham = new THREE.Group();
  ham.position.set(0, 0.02, 0.024);
  addPart(ham, beveledBoxGeo(0.009, 0.022, 0.012, 0.0015), mats.chromeMat, 0, 0.009, 0.005, -0.35);
  parent.add(ham);
  const hammerMesh = markAnimated(ham, animatedSet);

  // Wraparound rubberized grip panels + stitched leather backstrap inlay + cross-pins
  const gripPts: [number, number][] = [
    [-0.026, -0.01],
    [0.026, -0.01],
    [0.008, -0.114],
    [-0.044, -0.108],
  ];
  addPart(parent, extrudeSideProfile(gripPts, 0.035, { bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2 }), mats.rubberMat, 0, 0, -0.012);
  addPart(parent, beveledBoxGeo(0.038, 0.046, 0.012, 0.0025), mats.leatherMat, 0, -0.062, 0.018, -0.2);
  addRivetsAndPins(parent, mats.chromeMat, bW * 0.48, [[-0.01, -0.045], [-0.072, -0.008], [-0.12, -0.006]]);

  // Trigger guard + trigger
  const triggerMesh = addTrigger(parent, mats.metalMat, mats.chromeMat, -0.016, -0.088, 0.96, animatedSet);

  // 7-round magazine with finger-rest basepad (animated)
  const magGroup = new THREE.Group();
  const magRestY = -0.072;
  addPart(magGroup, beveledBoxGeo(0.023, 0.1, 0.042, 0.002), mats.chromeMat, 0, 0, 0, -0.22);
  addPart(magGroup, beveledBoxGeo(0.032, 0.014, 0.05, 0.002), mats.polymerMat, 0, -0.048, 0.01, -0.22);
  magGroup.position.set(0, magRestY, -0.022);
  parent.add(magGroup);
  const magMesh = markAnimated(magGroup, animatedSet);

  // Front ramp sight blade aligned dead-center at y = sightHeightY
  addPart(parent, beveledBoxGeo(0.006, 0.011, 0.016, 0.001), mats.darkMetalMat, 0, 0.048, -0.25);
  addPart(parent, new THREE.BoxGeometry(0.0034, 0.0034, 0.002), mats.tritiumFrontMat, 0, sightHeightY - 0.003, -0.2415);

  let emberGroup: THREE.Group | null = null;
  if (isPhoenix) {
    const goldWingMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xff6d00,
      emissiveIntensity: 0.78,
      metalness: 0.94,
      roughness: 0.18,
    });
    const featherMat = new THREE.MeshStandardMaterial({
      color: 0xff7043,
      emissive: 0xd84315,
      emissiveIntensity: 0.6,
      metalness: 0.75,
      roughness: 0.25,
    });
    // Swept phoenix wing-shaped slide details on rear slide
    [-bW * 0.56, bW * 0.56].forEach((wx) => {
      const sign = wx < 0 ? -1 : 1;
      addPart(slideGroup, beveledBoxGeo(0.006, 0.012, 0.072, 0.0015), goldWingMat, wx, 0.036, -0.022, 0.28, sign * 0.18);
      addPart(slideGroup, beveledBoxGeo(0.005, 0.009, 0.056, 0.0012), featherMat, wx * 1.06, 0.024, -0.014, 0.22, sign * 0.22);
      // Feathered barrel engravings
      addPart(parent, beveledBoxGeo(0.004, 0.005, 0.125, 0.001), goldWingMat, wx * 0.92, 0.028, -0.185, 0.06);
      addPart(parent, beveledBoxGeo(0.004, 0.004, 0.095, 0.001), featherMat, wx * 0.92, 0.018, -0.195, -0.08);
    });
    // Subtle floating phoenix embers
    emberGroup = new THREE.Group();
    emberGroup.position.set(0, 0.028, -0.15);
    const eGeo = new THREE.OctahedronGeometry(0.004, 0);
    const eMat = new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.85, depthWrite: false });
    for (let i = 0; i < 8; i++) {
      const p = (i / 8) * Math.PI * 2;
      const m = new THREE.Mesh(eGeo, eMat);
      m.userData.ember = { phase: p, radius: 0.052, speed: 1.05 + (i % 3) * 0.2, zOffset: -0.08 + (i / 7) * 0.18, bob: 0.024 };
      m.position.set(Math.cos(p) * 0.052, Math.sin(p) * 0.03, -0.08 + (i / 7) * 0.18);
      emberGroup.add(m);
    }
    parent.add(emberGroup);
    markAnimated(emberGroup, animatedSet);
  }

  return {
    magMesh,
    magRestY,
    boltMesh,
    boltRestZ: 0,
    hammerMesh,
    hammerRestRotX: -0.35,
    triggerMesh,
    triggerRestRotX: 0,
    muzzlePos: [0, 0.024, -0.285],
    ejectPos: [0.034, 0.038, -0.09],
    sightHeightY,
    handAnchors: {
      rightWrist: [0.008, -0.074, -0.018],
      rightArmStart: [0.155, -0.22, 0.22],
      rightPose: 'pistol_right',
      leftWrist: [-0.013, -0.076, -0.034],
      leftArmStart: [-0.15, -0.23, 0.2],
      leftPose: 'pistol_left',
    },
    emberGroup,
  };
}

// ============================================================================
// 4B. USP-S (HK Tactical Frame, Reciprocating Slide, Suppressor, Starlight 3D Kit)
// ============================================================================
export function buildUSPSHero(
  parent: THREE.Object3D,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
  skin?: CosmeticSkinDef | null,
): HeroBuildResult {
  const bW = 0.036;
  const isStarlight = skin?.id === 'usps_starlight';
  const hasSkin = Boolean(skin);

  // Iconic squared HK USP glass-fiber polymer frame + accessory rail + paddle mag release
  const framePts: [number, number][] = [
    [-0.03, 0.005],
    [0.2, 0.005],
    [0.2, -0.015],
    [0.105, -0.015],
    [0.088, -0.012],
    [-0.026, -0.012],
  ];
  addPart(parent, extrudeSideProfile(framePts, bW * 0.94, { bevelThickness: 0.0032, bevelSize: 0.0026, bevelSegments: 2 }), mats.polymerMat, 0, 0, 0);
  // Molded HK proprietary under-rail + cross slots
  addPart(parent, beveledBoxGeo(bW * 0.72, 0.0075, 0.068, 0.0012), mats.polymerMat, 0, -0.017, -0.156);
  for (let i = 0; i < 3; i++) {
    addPart(parent, beveledBoxGeo(bW * 0.76, 0.004, 0.006, 0.0008), mats.darkMetalMat, 0, -0.021, -0.132 - i * 0.022);
  }
  addRivetsAndPins(parent, mats.chromeMat, bW * 0.5, [[-0.024, -0.005], [-0.095, -0.005]]);
  // Ambidextrous HK paddle magazine release at trigger guard base + takedown lever
  addPart(parent, beveledBoxGeo(bW * 0.65, 0.009, 0.014, 0.001), mats.darkMetalMat, 0, -0.038, -0.048, -0.2);
  addPart(parent, beveledBoxGeo(0.005, 0.009, 0.024, 0.001), hasSkin ? mats.accentMat : mats.darkMetalMat, -bW * 0.51, 0.002, -0.096, 0.14);

  // Textured HK grip with scalloped panels & stitched leather wrap band
  const gripPts: [number, number][] = [
    [-0.02, -0.01],
    [0.024, -0.01],
    [0.006, -0.11],
    [-0.04, -0.104],
  ];
  addPart(parent, extrudeSideProfile(gripPts, bW * 0.84, { bevelThickness: 0.0036, bevelSize: 0.0026, bevelSegments: 2 }), mats.polymerMat, 0, 0, -0.012);
  addPart(parent, beveledBoxGeo(bW * 0.87, 0.03, 0.036, 0.0022), mats.leatherMat, 0, -0.064, -0.012, -0.24);

  // Trigger guard + animated curved trigger
  const triggerMesh = addTrigger(parent, mats.polymerMat, mats.chromeMat, -0.012, -0.074, 0.94, animatedSet);

  // 12-round tactical magazine with extended polymer floorplate (animated)
  const magGroup = new THREE.Group();
  const magRestY = -0.072;
  addPart(magGroup, beveledBoxGeo(bW * 0.66, 0.102, 0.038, 0.0018), mats.secMat, 0, 0, 0, -0.3);
  addPart(magGroup, beveledBoxGeo(bW * 0.88, 0.015, 0.046, 0.002), isStarlight ? mats.accentMat : mats.polymerMat, 0, -0.05, 0.015, -0.3);
  magGroup.position.set(0, magRestY, -0.018);
  parent.add(magGroup);
  const magMesh = markAnimated(magGroup, animatedSet);

  // Animated reciprocating squared-off HK USP steel slide + serrations + suppressor-height tritium sights
  const slideGroup = new THREE.Group();
  const slidePts: [number, number][] = [
    [-0.024, 0.005],
    [0.204, 0.005],
    [0.202, 0.038],
    [-0.02, 0.038],
  ];
  addPart(slideGroup, extrudeSideProfile(slidePts, bW * 0.98, { bevelThickness: 0.0044, bevelSize: 0.0032, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);
  // 6 crisp rear slide serrations
  for (let s = 0; s < 6; s++) {
    addPart(slideGroup, beveledBoxGeo(bW * 1.0, 0.022, 0.0026, 0.0005), mats.darkMetalMat, 0, 0.021, 0.012 - s * 0.008);
  }
  // Recessed ejection port + polished stainless barrel hood
  addPart(slideGroup, beveledBoxGeo(0.006, 0.015, 0.046, 0.0008), mats.darkMetalMat, bW * 0.49, 0.026, -0.095);
  addPart(slideGroup, beveledBoxGeo(0.016, 0.007, 0.036, 0.0008), mats.chromeMat, bW * 0.24, 0.036, -0.095);

  // Suppressor-height tritium 3-dot sights aligned at sightHeightY
  const sightHeightY = 0.047;
  addPart(slideGroup, beveledBoxGeo(0.024, 0.005, 0.013, 0.0008), mats.darkMetalMat, 0, 0.04, -0.012);
  addPart(slideGroup, beveledBoxGeo(0.006, 0.012, 0.013, 0.0008), mats.darkMetalMat, -0.0085, 0.046, -0.012);
  addPart(slideGroup, beveledBoxGeo(0.006, 0.012, 0.013, 0.0008), mats.darkMetalMat, 0.0085, 0.046, -0.012);
  addPart(slideGroup, new THREE.BoxGeometry(0.0026, 0.0028, 0.002), mats.tritiumWhiteMat, -0.0085, 0.048, -0.005);
  addPart(slideGroup, new THREE.BoxGeometry(0.0026, 0.0028, 0.002), mats.tritiumWhiteMat, 0.0085, 0.048, -0.005);
  addPart(slideGroup, beveledBoxGeo(0.0048, 0.012, 0.012, 0.0008), mats.darkMetalMat, 0, 0.045, -0.188);
  addPart(slideGroup, new THREE.BoxGeometry(0.003, 0.003, 0.002), mats.tritiumFrontMat, 0, sightHeightY - 0.001, -0.181);

  // Exposed skeletonized hammer (animated)
  const ham = new THREE.Group();
  ham.position.set(0, 0.02, 0.022);
  addPart(ham, beveledBoxGeo(0.0085, 0.021, 0.012, 0.0014), mats.chromeMat, 0, 0.008, 0.004, -0.35);
  parent.add(ham);
  const hammerMesh = markAnimated(ham, animatedSet);

  // Hollow threaded steel barrel + cylindrical tactical suppressor
  addPart(parent, hollowBarrelGeometry(0.009, 0.0058, 0.068, 14), mats.chromeMat, 0, 0.022, -0.195);
  const supZ = -0.305;
  addPart(parent, hollowBarrelGeometry(0.0175, 0.0078, 0.19, 18), mats.darkMetalMat, 0, 0.022, supZ);
  addPart(parent, new THREE.CylinderGeometry(0.019, 0.019, 0.018, 14), hasSkin ? mats.accentMat : mats.bluedSteelMat, 0, 0.022, -0.214, Math.PI / 2);

  // LEGENDARY 3D ATTACHMENTS FOR `usps_starlight`
  if (isStarlight) {
    const starGlowMat = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.25,
      metalness: 0.3,
      roughness: 0.12,
    });
    const filigreePts: [number, number][] = [
      [-0.01, -0.005],
      [0.14, -0.004],
      [0.16, 0.008],
      [0.02, 0.012],
    ];
    [-bW * 0.53, bW * 0.53].forEach((fx) => {
      const sign = fx < 0 ? -1 : 1;
      // Sculpted slide wing filigree plates
      addPart(slideGroup, extrudeSideProfile(filigreePts, 0.004, { bevelThickness: 0.001, bevelSize: 0.0008 }), mats.accentMat, fx, 0.019, -0.018);
      // Glowing recessed starlight energy strips along slide & under-rail
      addPart(slideGroup, new THREE.BoxGeometry(0.0024, 0.004, 0.11), starGlowMat, fx + sign * 0.0018, 0.028, -0.1);
      addPart(parent, new THREE.BoxGeometry(0.0022, 0.0032, 0.052), starGlowMat, sign * bW * 0.42, -0.017, -0.155);
      // Floating mini star-crystal emitter medallion on slide sides
      addPart(slideGroup, new THREE.OctahedronGeometry(0.007, 0), starGlowMat, fx + sign * 0.003, 0.022, -0.152);
      addPart(slideGroup, new THREE.TorusGeometry(0.009, 0.0014, 6, 14), mats.accentMat, fx + sign * 0.002, 0.022, -0.152, 0, Math.PI / 2);
    });
    // Celestial golden/starlight suppressor retention collar bands + front ring
    [-0.255, -0.315, -0.375].forEach((bz) => {
      addPart(parent, new THREE.TorusGeometry(0.0188, 0.0022, 8, 18), mats.accentMat, 0, 0.022, bz);
    });
    addPart(parent, new THREE.TorusGeometry(0.0178, 0.0016, 6, 18), starGlowMat, 0, 0.022, -0.398);
    // Starlight core inlay inside extended magazine basepad
    addPart(magGroup, new THREE.BoxGeometry(bW * 0.92, 0.0045, 0.024), starGlowMat, 0, -0.05, 0.015, -0.3);
  }

  parent.add(slideGroup);
  const boltMesh = markAnimated(slideGroup, animatedSet);

  return {
    magMesh,
    magRestY,
    boltMesh,
    boltRestZ: 0,
    hammerMesh,
    hammerRestRotX: -0.35,
    triggerMesh,
    triggerRestRotX: 0,
    muzzlePos: [0, 0.022, -0.415],
    ejectPos: [0.03, 0.036, -0.095],
    sightHeightY,
    handAnchors: {
      rightWrist: [0.007, -0.07, -0.018],
      rightArmStart: [0.15, -0.215, 0.21],
      rightPose: 'pistol_right',
      leftWrist: [-0.012, -0.072, -0.032],
      leftArmStart: [-0.145, -0.225, 0.19],
      leftPose: 'pistol_left',
    },
  };
}

// ============================================================================
// 5. GLOCK-18 (Austrian Flat-Top Tenifer Slide, Selector Switch, Polymer Rail Frame)
// ============================================================================
export function buildGlock18Hero(
  parent: THREE.Object3D,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
): HeroBuildResult {
  const bW = 0.034;
  // Gen-4 Stippled Polymer Frame with integrated underbarrel Picatinny rail + trigger undercut
  const framePts: [number, number][] = [
    [-0.022, 0.004],
    [0.195, 0.004],
    [0.192, -0.016],
    [0.11, -0.016],
    [0.092, -0.012],
    [-0.018, -0.012],
  ];
  addPart(parent, extrudeSideProfile(framePts, bW * 0.94, { bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 2 }), mats.polymerMat, 0, 0, 0);
  // Under-rail accessory slot + slide takedown lever + pins
  addPart(parent, beveledBoxGeo(bW * 0.72, 0.007, 0.062, 0.0012), mats.polymerMat, 0, -0.017, -0.155);
  addRivetsAndPins(parent, mats.darkMetalMat, bW * 0.49, [[-0.02, -0.005], [-0.055, -0.006], [-0.115, -0.005]]);

  // Ergonomic 22-deg slim Polymer Grip + subtle front finger grooves + flared magwell
  const gripPts: [number, number][] = [
    [-0.016, -0.01],
    [0.022, -0.01],
    [0.004, -0.106],
    [-0.04, -0.1],
  ];
  addPart(parent, extrudeSideProfile(gripPts, bW * 0.84, { bevelThickness: 0.0035, bevelSize: 0.0025, bevelSegments: 2 }), mats.polymerMat, 0, 0, -0.012);
  for (let fg = 0; fg < 2; fg++) {
    addPart(parent, beveledBoxGeo(bW * 0.82, 0.007, 0.01, 0.0015), mats.rubberMat, 0, -0.046 - fg * 0.022, -0.04);
  }

  // Trigger guard + Glock trigger with center safety blade (animated)
  const triggerMesh = addTrigger(parent, mats.polymerMat, mats.darkMetalMat, -0.012, -0.072, 0.9, animatedSet);

  // Extended 20-rd polymer magazine with +2 floorplate (animated)
  const magGroup = new THREE.Group();
  const magRestY = -0.07;
  addPart(magGroup, beveledBoxGeo(bW * 0.68, 0.095, 0.036, 0.0015), mats.polymerMat, 0, 0, 0, -0.34);
  addPart(magGroup, beveledBoxGeo(bW * 0.9, 0.016, 0.044, 0.002), mats.darkMetalMat, 0, -0.046, 0.016, -0.34);
  magGroup.position.set(0, magRestY, -0.018);
  parent.add(magGroup);
  const magMesh = markAnimated(magGroup, animatedSet);

  // Chamfered Flat-Top Blued Tenifer Steel Slide (animated) + Ejection Cut + G18 Auto Selector!
  const slideGroup = new THREE.Group();
  const slidePts: [number, number][] = [
    [-0.02, 0.005],
    [0.2, 0.005],
    [0.198, 0.034],
    [-0.018, 0.034],
  ];
  addPart(slideGroup, extrudeSideProfile(slidePts, bW, { bevelThickness: 0.0042, bevelSize: 0.0032, bevelSegments: 2 }), mats.metalMat, 0, 0, 0);
  // Crisp flush vertical rear slide serrations
  for (let s = 0; s < 7; s++) {
    addPart(slideGroup, beveledBoxGeo(bW * 0.99, 0.018, 0.0024, 0.0005), mats.darkMetalMat, 0, 0.019, 0.01 - s * 0.0075);
  }
  // Top-right ejection port & silver locking barrel hood
  addPart(slideGroup, beveledBoxGeo(0.012, 0.007, 0.044, 0.001), mats.chromeMat, bW * 0.34, 0.031, -0.092);
  // Signature Glock-18 Fire-Selector Switch on rear-left (-X) of slide!
  addPart(slideGroup, new THREE.CylinderGeometry(0.0052, 0.0052, 0.005, 8), mats.accentMat, -bW * 0.52, 0.021, 0.006, 0, 0, Math.PI / 2);
  addPart(slideGroup, beveledBoxGeo(0.0045, 0.005, 0.014, 0.001), mats.darkMetalMat, -bW * 0.55, 0.019, 0.001, 0.38);

  // Signature Glock White U-Outline Rear Sight (centered open notch at x = 0)
  const sightHeightY = 0.04;
  addPart(slideGroup, beveledBoxGeo(0.022, 0.006, 0.012, 0.001), mats.darkMetalMat, 0, 0.036, -0.01);
  addPart(slideGroup, beveledBoxGeo(0.007, 0.008, 0.012, 0.0008), mats.darkMetalMat, -0.0075, 0.04, -0.01);
  addPart(slideGroup, beveledBoxGeo(0.007, 0.008, 0.012, 0.0008), mats.darkMetalMat, 0.0075, 0.04, -0.01);
  addPart(slideGroup, new THREE.BoxGeometry(0.014, 0.0022, 0.002), mats.tritiumWhiteMat, 0, 0.0375, -0.0035);
  // Front high-vis dot post on slide
  addPart(slideGroup, beveledBoxGeo(0.0046, 0.0085, 0.011, 0.0008), mats.darkMetalMat, 0, 0.039, -0.184);
  addPart(slideGroup, new THREE.BoxGeometry(0.003, 0.003, 0.002), mats.tritiumFrontMat, 0, sightHeightY - 0.001, -0.178);

  parent.add(slideGroup);
  const boltMesh = markAnimated(slideGroup, animatedSet);

  // Hollow crowned 9mm barrel inside muzzle face
  addPart(parent, hollowBarrelGeometry(0.0085, 0.0056, 0.055, 14), mats.bluedSteelMat, 0, 0.019, -0.176);

  return {
    magMesh,
    magRestY,
    boltMesh,
    boltRestZ: 0,
    hammerMesh: null,
    hammerRestRotX: 0,
    triggerMesh,
    triggerRestRotX: 0,
    muzzlePos: [0, 0.019, -0.215],
    ejectPos: [0.028, 0.036, -0.09],
    sightHeightY,
    handAnchors: {
      rightWrist: [0.007, -0.068, -0.016],
      rightArmStart: [0.15, -0.215, 0.21],
      rightPose: 'pistol_right',
      leftWrist: [-0.011, -0.07, -0.032],
      leftArmStart: [-0.145, -0.225, 0.19],
      leftPose: 'pistol_left',
    },
  };
}

export const HERO_WEAPON_IDS = new Set([
  'ak47',
  'm4a1s',
  'm4a4',
  'awp',
  'deagle',
  'usps',
  'glock18',
]);

export function buildHeroWeaponById(
  item: ArsenalItem,
  parent: THREE.Object3D,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
  textures: FpsTextures | null,
  skin?: CosmeticSkinDef | null,
): HeroBuildResult | null {
  switch (item.id) {
    case 'ak47':
      return buildAK47Hero(parent, mats, animatedSet);
    case 'm4a1s':
      return buildM4A1SHero(parent, mats, animatedSet, Boolean(skin), skin);
    case 'm4a4':
      return buildM4A4Hero(parent, mats, animatedSet, skin);
    case 'awp':
      return buildAWPHero(parent, mats, animatedSet, textures, skin);
    case 'deagle':
      return buildDesertEagleHero(parent, mats, animatedSet, skin);
    case 'usps':
      return buildUSPSHero(parent, mats, animatedSet, skin);
    case 'glock18':
      return buildGlock18Hero(parent, mats, animatedSet);
    default:
      return null;
  }
}
