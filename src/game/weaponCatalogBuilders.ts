import * as THREE from 'three';
import { ArsenalItem } from './arsenal';
import { CosmeticSkinDef, KnifeDef } from './cosmetics';
import { WeaponMaterialPalette } from './weaponMaterials';
import {
  beveledBoxGeo,
  extrudeSideProfile,
  flutedRevolverCylinderGeo,
  hollowBarrelGeometry,
  picatinnyRailGeometry,
  steppedBarrelGeometry,
} from './weaponParts';

export interface CatalogWeaponResult {
  magMesh: THREE.Object3D;
  magRestY: number;
  boltMesh: THREE.Object3D | null;
  boltRestZ: number;
  pumpMesh: THREE.Object3D | null;
  pumpRestZ: number;
  hammerMesh: THREE.Object3D | null;
  hammerRestRotX: number;
  triggerMesh: THREE.Object3D | null;
  triggerRestRotX: number;
  cylinderMesh: THREE.Object3D | null;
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

function markAnim(obj: THREE.Object3D, set: Set<THREE.Object3D>): THREE.Object3D {
  obj.userData.animated = true;
  set.add(obj);
  return obj;
}

export function addBeveledTriggerAssembly(
  parent: THREE.Object3D,
  guardMat: THREE.Material,
  triggerMat: THREE.Material,
  x: number,
  yTop: number,
  zCenter: number,
  scale: number,
  animatedSet: Set<THREE.Object3D>,
): THREE.Object3D {
  const guardPts: [number, number][] = [
    [-0.022 * scale, yTop],
    [0.028 * scale, yTop],
    [0.032 * scale, yTop - 0.026 * scale],
    [0.018 * scale, yTop - 0.036 * scale],
    [-0.02 * scale, yTop - 0.036 * scale],
    [-0.026 * scale, yTop - 0.02 * scale],
  ];
  const holePts: [number, number][] = [
    [-0.015 * scale, yTop - 0.005 * scale],
    [0.02 * scale, yTop - 0.005 * scale],
    [0.023 * scale, yTop - 0.023 * scale],
    [0.014 * scale, yTop - 0.03 * scale],
    [-0.015 * scale, yTop - 0.03 * scale],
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
    x,
    0,
    zCenter,
  );

  const trigPivot = new THREE.Group();
  trigPivot.position.set(x, yTop - 0.004 * scale, zCenter - 0.003 * scale);
  const tPts: [number, number][] = [
    [-0.003 * scale, 0],
    [0.004 * scale, 0],
    [0.009 * scale, -0.022 * scale],
    [0.003 * scale, -0.024 * scale],
    [-0.002 * scale, -0.012 * scale],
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
  return markAnim(trigPivot, animatedSet);
}

function addRivets(
  parent: THREE.Object3D,
  mat: THREE.Material,
  halfW: number,
  coords: [number, number][],
  r = 0.003,
): void {
  const geo = new THREE.CylinderGeometry(r, r, 0.003, 6);
  for (const [pz, py] of coords) {
    addPart(parent, geo, mat, -halfW, py, pz, 0, 0, Math.PI / 2);
    addPart(parent, geo, mat, halfW, py, pz, 0, 0, Math.PI / 2);
  }
}

function addBrassCartridges(
  parent: THREE.Object3D,
  count: number,
  start: [number, number, number],
  step: [number, number, number],
  rot: [number, number, number],
  brassMat: THREE.Material,
  r = 0.0044,
  len = 0.03,
): void {
  const geo = new THREE.CylinderGeometry(r * 0.7, r, len, 6);
  for (let i = 0; i < count; i++) {
    addPart(
      parent,
      geo,
      brassMat,
      start[0] + step[0] * i,
      start[1] + step[1] * i,
      start[2] + step[2] * i,
      rot[0],
      rot[1],
      rot[2],
    );
  }
}

function addShroudRings(
  parent: THREE.Object3D,
  r: number,
  startZ: number,
  len: number,
  rings: number,
  mat: THREE.Material,
  yOffset: number,
): void {
  const step = len / rings;
  for (let i = 0; i < rings; i++) {
    const z = startZ - i * step - step * 0.5;
    addPart(parent, hollowBarrelGeometry(r, r * 0.78, step * 0.44, 12, false), mat, 0, yOffset, z);
  }
  [-r * 0.94, r * 0.94].forEach((rx) => {
    addPart(parent, beveledBoxGeo(0.0045, 0.006, len, 0.001), mat, rx, yOffset, startZ - len * 0.5);
  });
}

// ============================================================================
// STANDARD + SIGNATURE MULTI-PART REMAINING FIREARMS (27 guns)
// ============================================================================
export function buildCatalogWeaponDetail(
  item: ArsenalItem,
  weaponPivot: THREE.Group,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
  skin?: CosmeticSkinDef | null,
): CatalogWeaponResult {
  const ms = item.model;
  const id = item.id;
  const isPistol = item.subType === 'pistol';
  const bLen = ms.bodyLen;
  const bH = ms.bodyH;
  const bW = ms.bodyW;
  const barrelStartZ = -bLen;
  const isBullpup = ms.stock === 'bullpup';
  const hasSkin = Boolean(skin);

  let magMesh: THREE.Object3D = new THREE.Group();
  let magRestY = -0.09;
  let boltMesh: THREE.Object3D | null = null;
  let boltRestZ = -0.08;
  let pumpMesh: THREE.Object3D | null = null;
  let pumpRestZ = -0.28;
  let hammerMesh: THREE.Object3D | null = null;
  const hammerRestRotX = -0.35;
  let triggerMesh: THREE.Object3D | null = null;
  const triggerRestRotX = 0;
  let cylinderMesh: THREE.Object3D | null = null;
  let sightHeightY = bH * 0.5 + 0.03;

  // 1. Extruded Beveled Lower Receiver / Polymer Chassis
  const lowerPts: [number, number][] = isPistol
    ? id === 'tec9'
      ? [[-0.02, -bH * 0.42], [bLen * 0.96, -bH * 0.36], [bLen, bH * 0.06], [0, bH * 0.08]]
      : [[-0.032, -bH * 0.38], [bLen * 0.98, -bH * 0.34], [bLen, 0.005], [bLen * 0.25, 0.005], [-0.035, -0.004]]
    : id === 'p90'
      ? [[-0.17, -bH * 0.46], [bLen * 0.92, -bH * 0.38], [bLen, 0.02], [bLen * 0.84, bH * 0.44], [-0.14, bH * 0.42], [-0.2, 0.04]]
      : id === 'nova'
        ? [[-0.19, -bH * 0.48], [bLen, -bH * 0.34], [bLen, bH * 0.24], [0.06, bH * 0.36], [-0.21, 0.04]]
        : [[-0.02, -bH * 0.42], [bLen, -bH * 0.36], [bLen, bH * 0.16], [0, bH * 0.16]];

  const lowerHoles: [number, number][][] | undefined =
    id === 'p90'
      ? [[[-0.11, -bH * 0.22], [0.0, -bH * 0.18], [-0.02, bH * 0.16], [-0.11, bH * 0.12]]]
      : undefined;

  const lowerMat = isPistol
    ? id === 'r8_revolver' || id === 'tec9'
      ? mats.metalMat
      : mats.polymerMat
    : id === 'p90' || id === 'aug'
      ? mats.secMat
      : mats.metalMat;

  addPart(
    weaponPivot,
    extrudeSideProfile(lowerPts, bW * (isPistol ? 0.94 : 1.0), {
      bevelThickness: 0.0038,
      bevelSize: 0.003,
      bevelSegments: 2,
      holes: lowerHoles,
    }),
    lowerMat,
    0,
    0,
    0,
  );

  // Under-rail accessory slots on modern tactical pistols
  if (isPistol && (id === 'usps' || id === 'p250' || id === 'fiveseven' || id === 'p2000')) {
    addPart(weaponPivot, beveledBoxGeo(bW * 0.66, 0.0075, bLen * 0.36, 0.0012), mats.polymerMat, 0, -bH * 0.36, -bLen * 0.72);
    for (let i = 0; i < 3; i++) {
      addPart(weaponPivot, beveledBoxGeo(bW * 0.7, 0.004, 0.006, 0.0008), mats.darkMetalMat, 0, -bH * 0.4, -bLen * (0.58 + i * 0.12));
    }
  }

  // 2. Upper Receiver / Animated Reciprocating Slide
  if (isPistol && id !== 'r8_revolver' && id !== 'tec9') {
    const slideGroup = new THREE.Group();
    markAnim(slideGroup, animatedSet);
    const slideW = id === 'cz75' ? bW * 0.78 : bW * 0.96;
    const slidePts: [number, number][] =
      id === 'usps'
        ? [[-0.024, 0.004], [bLen, 0.004], [bLen, bH * 0.48], [-0.02, bH * 0.48]]
        : id === 'p2000'
          ? [[-0.022, 0.004], [bLen * 0.96, 0.004], [bLen, bH * 0.32], [bLen * 0.88, bH * 0.46], [-0.018, bH * 0.44]]
          : id === 'p250'
            ? [[-0.022, 0.004], [bLen * 0.98, 0.004], [bLen * 0.92, bH * 0.48], [-0.018, bH * 0.48]]
            : id === 'fiveseven'
              ? [[-0.025, 0.004], [bLen * 1.02, 0.004], [bLen, bH * 0.42], [-0.022, bH * 0.44]]
              : [[-0.024, 0.004], [bLen, 0.004], [bLen * 0.98, bH * 0.46], [-0.02, bH * 0.46]];

    addPart(
      slideGroup,
      extrudeSideProfile(slidePts, slideW, { bevelThickness: 0.0042, bevelSize: 0.003, bevelSegments: 2 }),
      id === 'fiveseven' ? mats.polymerMat : mats.metalMat,
      0,
      0,
      0,
    );
    // Flush slide serrations
    const serrCount = id === 'usps' ? 6 : 5;
    for (let i = 0; i < serrCount; i++) {
      addPart(slideGroup, beveledBoxGeo(slideW * 0.99, bH * 0.3, 0.0028, 0.0006), mats.darkMetalMat, 0, bH * 0.25, 0.01 - i * 0.008);
    }
    // Recessed ejection port & barrel hood glint
    addPart(slideGroup, beveledBoxGeo(0.006, bH * 0.2, bLen * 0.22, 0.0008), mats.darkMetalMat, slideW * 0.48, bH * 0.3, -bLen * 0.44);
    addPart(slideGroup, beveledBoxGeo(0.014, 0.006, bLen * 0.16, 0.0008), mats.chromeMat, slideW * 0.22, bH * 0.46, -bLen * 0.44);
    weaponPivot.add(slideGroup);
    boltMesh = slideGroup;
    boltRestZ = 0;
  } else if (id === 'tec9') {
    addPart(weaponPivot, hollowBarrelGeometry(bW * 0.46, bW * 0.3, bLen * 1.0, 14), mats.metalMat, 0, bH * 0.22, -bLen * 0.5);
    addPart(weaponPivot, beveledBoxGeo(0.005, 0.014, 0.06, 0.0008), mats.darkMetalMat, bW * 0.45, bH * 0.24, -bLen * 0.48);
    const knob = markAnim(
      addPart(weaponPivot, new THREE.CylinderGeometry(0.0075, 0.0085, 0.036, 8), mats.chromeMat, -bW * 0.58, bH * 0.22, -bLen * 0.36, 0, 0, Math.PI / 2),
      animatedSet,
    );
    boltMesh = knob;
    boltRestZ = -bLen * 0.36;
  } else if (!isPistol && id !== 'p90') {
    const upPts: [number, number][] =
      id === 'famas'
        ? [[-0.02, bH * 0.14], [bLen * 0.96, bH * 0.14], [bLen * 0.94, bH * 0.5], [bLen * 0.72, bH * 0.88], [0.04, bH * 0.88], [-0.02, bH * 0.5]]
        : id === 'mp9'
          ? [[-0.015, bH * 0.14], [bLen * 0.98, bH * 0.14], [bLen * 0.84, bH * 0.48], [0.01, bH * 0.5], [-0.015, bH * 0.38]]
          : [[-0.015, bH * 0.14], [bLen * 0.98, bH * 0.14], [bLen * 0.96, bH * 0.5], [0, bH * 0.52]];
    const upHoles: [number, number][][] | undefined =
      id === 'famas'
        ? [[[0.08, bH * 0.52], [bLen * 0.68, bH * 0.52], [bLen * 0.62, bH * 0.74], [0.14, bH * 0.74]]]
        : undefined;

    addPart(
      weaponPivot,
      extrudeSideProfile(upPts, bW * 0.94, { bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, holes: upHoles }),
      id === 'mp5sd' || id === 'g3sg1' ? mats.bluedSteelMat : mats.metalMat,
      0,
      0,
      0,
    );
    // Ejection port & dust cover plate
    addPart(weaponPivot, beveledBoxGeo(0.005, bH * 0.22, bLen * 0.18, 0.001), mats.darkMetalMat, bW * 0.47, bH * 0.3, -bLen * 0.38);
    // M4A4 Forward Assist + Brass Deflector
    if (id === 'm4a4') {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.01, 0.01, 0.032, 8), mats.darkMetalMat, bW * 0.55, bH * 0.3, -bLen * 0.14, 0.35, 0, Math.PI / 2);
      addPart(weaponPivot, beveledBoxGeo(0.014, 0.022, 0.02, 0.002), mats.metalMat, bW * 0.54, bH * 0.3, -bLen * 0.23);
    }
    // Continuous Picatinny Top Rail (single merged rail geometry!)
    if (!ms.woodColor && id !== 'famas' && id !== 'mac10' && id !== 'mp5sd' && id !== 'pp_bizon') {
      const railLen = id === 'scar20' ? bLen * 1.15 : bLen * 0.76;
      addPart(weaponPivot, picatinnyRailGeometry(railLen, bW * 0.44, 0.016, 0.009), mats.darkMetalMat, 0, bH * 0.52, -railLen * 0.5 - 0.02);
    }
    // MAC-10 top reciprocating cocking bolt knob
    if (id === 'mac10') {
      const ck = markAnim(
        addPart(weaponPivot, new THREE.CylinderGeometry(0.013, 0.013, 0.024, 10), mats.chromeMat, 0, bH * 0.56, -bLen * 0.44),
        animatedSet,
      );
      boltMesh = ck;
      boltRestZ = -bLen * 0.44;
    }
  } else if (id === 'p90') {
    // P90 top Picatinny rail beside reflex optic
    addPart(weaponPivot, picatinnyRailGeometry(0.14, 0.024, 0.015, 0.008), mats.darkMetalMat, 0, bH * 0.45, -bLen * 0.8);
  }

  // 3. Exposed Hammer on hammer-fired pistols
  if (isPistol && (id === 'usps' || id === 'p2000' || id === 'p250' || id === 'cz75' || id === 'r8_revolver')) {
    const ham = new THREE.Group();
    ham.position.set(0, id === 'r8_revolver' ? bH * 0.24 : bH * 0.34, id === 'r8_revolver' ? -0.008 : 0.012);
    const hSize = id === 'r8_revolver' ? 1.25 : 1.0;
    addPart(ham, beveledBoxGeo(0.009, 0.021 * hSize, 0.013 * hSize, 0.0014), mats.chromeMat, 0, 0.008 * hSize, 0.004, -0.35);
    weaponPivot.add(ham);
    hammerMesh = markAnim(ham, animatedSet);
  }

  // 4. Stippled Textured Grip + Stitched Leather Wrap Collars (with P2000 finger grooves, P250 inlays, Sawed-Off tape, R8/CZ walnut!)
  if (id !== 'p90' && id !== 'nova') {
    const gPts: [number, number][] = isPistol
      ? [[-0.012, -bH * 0.2], [0.028, -bH * 0.2], [0.008, -0.108], [-0.036, -0.102]]
      : [[-0.01, -bH * 0.28], [0.028, -bH * 0.28], [0.006, -0.122], [-0.036, -0.116]];
    const gripMat = id === 'sawed_off' || (ms.woodColor && isPistol) ? mats.woodMat : mats.polymerMat;
    addPart(
      weaponPivot,
      extrudeSideProfile(gPts, bW * 0.68, { bevelThickness: 0.0035, bevelSize: 0.0025, bevelSegments: 2 }),
      gripMat,
      0,
      0,
      isPistol ? -0.02 : -0.055,
    );
    // Procedural stitched leather grip wrap band on tactical rifles, SMGs, shotguns & pistols
    if (!ms.woodColor && id !== 'r8_revolver') {
      addPart(
        weaponPivot,
        beveledBoxGeo(bW * 0.72, isPistol ? 0.026 : 0.03, isPistol ? 0.036 : 0.038, 0.0022),
        mats.leatherMat,
        0,
        isPistol ? -0.064 : -0.072,
        isPistol ? -0.018 : -0.05,
        isPistol ? -0.24 : -0.22,
      );
    }
    if (id === 'p2000') {
      // Flush scalloped front-strap insert & HK ambidextrous paddle release
      for (let f = 0; f < 3; f++) {
        addPart(weaponPivot, beveledBoxGeo(bW * 0.64, 0.008, 0.01, 0.002), mats.polymerMat, 0, -0.044 - f * 0.016, -0.031 - f * 0.003);
      }
      addPart(weaponPivot, beveledBoxGeo(0.007, 0.014, 0.014, 0.001), mats.chromeMat, -bW * 0.49, bH * 0.02, -0.02);
    }
    if (id === 'p250') {
      [-bW * 0.36, bW * 0.36].forEach((gx) => {
        addPart(weaponPivot, beveledBoxGeo(0.004, 0.064, 0.03, 0.001), mats.secMat, gx, -0.06, -0.024, -0.26);
      });
    }
    if (id === 'sawed_off') {
      addPart(weaponPivot, beveledBoxGeo(bW * 0.71, 0.022, 0.038, 0.002), mats.leatherMat, 0, -0.072, -0.062, -0.26);
      addPart(weaponPivot, beveledBoxGeo(bW * 0.72, 0.01, 0.042, 0.002), mats.brassMat, 0, -0.118, -0.072, -0.26);
    }
  }

  // 5. Trigger Guard + Animated Trigger
  triggerMesh = addBeveledTriggerAssembly(
    weaponPivot,
    isPistol ? mats.polymerMat : mats.darkMetalMat,
    mats.chromeMat,
    0,
    -bH * 0.34,
    isPistol ? -0.088 : -0.105,
    isPistol ? 0.94 : 1.04,
    animatedSet,
  );

  // 6. Handguard / Forend (with Side Accessory Rails & Cooling Vents)
  if (!isPistol && id !== 'p90') {
    const hgLen = id === 'scar20' ? bLen * 0.54 : bLen * 0.44;
    const hgMat = ms.woodColor ? mats.woodMat : mats.secMat;
    if (id === 'negev' || id === 'm249') {
      addShroudRings(weaponPivot, bW * 0.46, barrelStartZ + 0.04, hgLen, 7, id === 'negev' ? mats.secMat : mats.darkMetalMat, bH * 0.14);
      [-bW * 0.52, bW * 0.52].forEach((sx) => {
        addPart(weaponPivot, beveledBoxGeo(0.007, 0.018, hgLen * 0.68, 0.0014), mats.darkMetalMat, sx, bH * 0.1, barrelStartZ - hgLen * 0.35);
      });
      if (id === 'm249') {
        addPart(weaponPivot, beveledBoxGeo(0.016, 0.042, 0.016, 0.0015), mats.darkMetalMat, 0, bH * 0.62, barrelStartZ + 0.02);
        addPart(weaponPivot, beveledBoxGeo(0.022, 0.018, 0.11, 0.002), mats.polymerMat, 0, bH * 0.78, barrelStartZ + 0.06);
      }
    } else if (id === 'm4a4') {
      // KAC Quad-Rail handguard + ribbed rail panels
      addPart(weaponPivot, hollowBarrelGeometry(bW * 0.44, bW * 0.25, hgLen, 14, false), mats.bluedSteelMat, 0, bH * 0.14, barrelStartZ - hgLen * 0.32);
      [-bW * 0.46, bW * 0.46].forEach((rx) => {
        addPart(weaponPivot, beveledBoxGeo(0.01, 0.024, hgLen * 0.85, 0.0018), mats.polymerMat, rx, bH * 0.14, barrelStartZ - hgLen * 0.32);
      });
      addPart(weaponPivot, picatinnyRailGeometry(hgLen * 0.85, 0.02, 0.016, 0.007), mats.darkMetalMat, 0, bH * 0.14 - bW * 0.44, barrelStartZ - hgLen * 0.32, Math.PI, 0, 0);
    } else if (id === 'mag7') {
      addPart(weaponPivot, beveledBoxGeo(bW * 1.1, bH * 0.76, hgLen, 0.003), mats.secMat, 0, bH * 0.04, barrelStartZ - hgLen * 0.25);
      for (let v = 0; v < 3; v++) {
        addPart(weaponPivot, beveledBoxGeo(bW * 1.14, 0.006, 0.024, 0.001), mats.darkMetalMat, 0, bH * 0.14, barrelStartZ - 0.04 - v * 0.04);
      }
    } else if (id === 'scar20') {
      addPart(
        weaponPivot,
        extrudeSideProfile([[0, -bH * 0.2], [hgLen, -bH * 0.12], [hgLen, bH * 0.32], [0, bH * 0.34]], bW * 0.98, { bevelThickness: 0.004, bevelSize: 0.003 }),
        mats.metalMat,
        0,
        0,
        barrelStartZ + 0.03,
      );
      [-bW * 0.52, bW * 0.52].forEach((sx) => {
        addPart(weaponPivot, beveledBoxGeo(0.008, 0.018, hgLen * 0.75, 0.0015), mats.darkMetalMat, sx, bH * 0.08, barrelStartZ - hgLen * 0.35);
      });
    } else {
      addPart(
        weaponPivot,
        extrudeSideProfile([[0, -bH * 0.22], [hgLen, -bH * 0.16], [hgLen, bH * 0.24], [0, bH * 0.28]], bW * 0.98, { bevelThickness: 0.004, bevelSize: 0.003 }),
        hgMat,
        0,
        0,
        barrelStartZ + 0.03,
      );
      // Cooling vents + side accessory rail strips for modern catalog rifles/SMGs
      for (let v = 0; v < 2; v++) {
        addPart(weaponPivot, beveledBoxGeo(bW * 1.03, 0.007, hgLen * 0.22, 0.001), mats.darkMetalMat, 0, bH * 0.06, barrelStartZ - hgLen * (0.28 + v * 0.34));
      }
      if (!ms.woodColor && id !== 'mac10' && id !== 'pp_bizon') {
        [-bW * 0.52, bW * 0.52].forEach((sx) => {
          addPart(weaponPivot, beveledBoxGeo(0.006, 0.014, hgLen * 0.65, 0.0012), mats.darkMetalMat, sx, bH * 0.02, barrelStartZ - hgLen * 0.36);
        });
      }
    }
  }

  // 7. R8 Revolver Top Strap, Shield, Fluted 8-Chamber Cylinder & Underlug
  if (ms.revolver) {
    addPart(weaponPivot, beveledBoxGeo(bW * 0.88, bH * 0.66, 0.068, 0.003), mats.metalMat, 0, bH * 0.14, -0.042);
    addPart(weaponPivot, beveledBoxGeo(bW * 0.86, bH * 0.64, 0.064, 0.003), mats.metalMat, 0, bH * 0.14, -bLen + 0.032);
    addPart(weaponPivot, beveledBoxGeo(bW * 0.68, 0.018, bLen + ms.barrelLen * 0.86, 0.0025), mats.metalMat, 0, bH * 0.44, -(bLen + ms.barrelLen * 0.86) * 0.5 - 0.012);
    addPart(weaponPivot, picatinnyRailGeometry(bLen * 0.72, bW * 0.46, 0.014, 0.007), mats.darkMetalMat, 0, bH * 0.53, -bLen * 0.5);

    const cylGeo = flutedRevolverCylinderGeo(0.037, 0.088, 8);
    const cyl = addPart(weaponPivot, cylGeo, mats.chromeMat, 0, bH * 0.14, -bLen * 0.48);
    addPart(cyl, new THREE.CylinderGeometry(0.009, 0.009, 0.096, 8), mats.darkMetalMat, 0, 0, 0, Math.PI / 2);
    // Visible brass cartridge primers inside the 8 cylinder chambers
    for (let c = 0; c < 8; c++) {
      const a = (c / 8) * Math.PI * 2;
      addPart(cyl, new THREE.CylinderGeometry(0.0052, 0.0052, 0.025, 6), mats.brassMat, Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0.033, Math.PI / 2);
    }
    cylinderMesh = markAnim(cyl, animatedSet);
    addPart(weaponPivot, beveledBoxGeo(0.034, 0.048, ms.barrelLen * 0.96, 0.003), mats.metalMat, 0, bH * 0.08, barrelStartZ - ms.barrelLen * 0.48);
  }

  // 8. Hollow Stepped Barrel + Shotguns + Suppressors / Machined Muzzle Brakes
  const barrelGeo =
    item.subType === 'sniper' || item.subType === 'rifle' || item.subType === 'mg'
      ? steppedBarrelGeometry(ms.barrelR * 1.24, ms.barrelR, ms.barrelR * 0.62, ms.barrelLen, 16)
      : hollowBarrelGeometry(ms.barrelR, ms.barrelR * 0.62, ms.barrelLen, 14);
  addPart(weaponPivot, barrelGeo, isPistol && id !== 'r8_revolver' ? mats.chromeMat : mats.bluedSteelMat, 0, bH * 0.18, barrelStartZ - ms.barrelLen * 0.5);

  if (id === 'tec9') {
    addShroudRings(weaponPivot, ms.barrelR * 1.48, barrelStartZ + 0.01, ms.barrelLen * 0.9, 6, mats.darkMetalMat, bH * 0.18);
  }
  if (item.subType === 'shotgun') {
    addPart(weaponPivot, new THREE.CylinderGeometry(ms.barrelR * 0.82, ms.barrelR * 0.82, ms.barrelLen * 0.88, 10), mats.metalMat, 0, -bH * 0.14, barrelStartZ - ms.barrelLen * 0.42, Math.PI / 2);
    // Side-saddle shotgun shell carrier with brass rims
    [-0.08, -0.13, -0.18, -0.23].forEach((sz) => {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.01, 0.01, 0.022, 8), mats.brassMat, -bW * 0.56, 0.022, sz);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.0098, 0.0098, 0.03, 8), mats.accentMat, -bW * 0.56, 0.0, sz);
    });
  }

  let muzzleZ = barrelStartZ - ms.barrelLen;
  if (ms.silencerLen && ms.silencerR) {
    const sGeo = hollowBarrelGeometry(ms.silencerR, ms.barrelR * 0.6, ms.silencerLen, 16);
    addPart(weaponPivot, sGeo, mats.darkMetalMat, 0, bH * 0.18, muzzleZ - ms.silencerLen * 0.5 + 0.018);
    if (id === 'mp5sd') {
      for (let r = 0; r < 6; r++) {
        addPart(weaponPivot, new THREE.TorusGeometry(ms.silencerR * 1.03, 0.003, 6, 14), mats.rubberMat, 0, bH * 0.18, muzzleZ - 0.02 - r * 0.032);
      }
    } else if (id === 'usps') {
      // Subtle steel thread collar & tactical ring on USP-S suppressor
      addPart(weaponPivot, new THREE.CylinderGeometry(ms.silencerR * 1.04, ms.silencerR * 1.04, 0.014, 14), mats.bluedSteelMat, 0, bH * 0.18, muzzleZ - 0.004, Math.PI / 2);
    }
    muzzleZ -= ms.silencerLen - 0.018;
  } else if (!isPistol || id === 'mac10') {
    addPart(weaponPivot, hollowBarrelGeometry(ms.barrelR * 1.48, ms.barrelR * 0.66, 0.052, 12), hasSkin ? mats.accentMat : mats.darkMetalMat, 0, bH * 0.18, muzzleZ - 0.02);
    // Machined flash-hider cooling ring bands
    for (let mr = 0; mr < 2; mr++) {
      addPart(weaponPivot, new THREE.TorusGeometry(ms.barrelR * 1.5, 0.0018, 6, 12), mats.bluedSteelMat, 0, bH * 0.18, muzzleZ - 0.008 - mr * 0.022);
    }
    muzzleZ -= 0.048;
  }

  // 9. Distinct Magazines with Bevels & Visible Brass Cartridges
  if (ms.mag !== 'none') {
    const magZ = isBullpup ? 0.04 : -bLen * (id === 'tec9' ? 0.86 : 0.52);
    if (ms.mag === 'pistol') {
      const mGroup = new THREE.Group();
      addPart(mGroup, beveledBoxGeo(bW * 0.52, 0.105, 0.04, 0.0018), mats.secMat, 0, 0, 0, -0.28);
      addPart(mGroup, new THREE.CylinderGeometry(0.0036, 0.0044, 0.026, 6), mats.brassMat, 0, 0.052, -0.004, Math.PI / 2);
      addPart(mGroup, beveledBoxGeo(bW * 0.64, 0.014, 0.046, 0.002), mats.polymerMat, 0, -0.052, 0.014, -0.28);
      mGroup.position.set(0, -0.072, -0.02);
      weaponPivot.add(mGroup);
      magMesh = mGroup;
      magRestY = -0.072;
      if (id === 'cz75') {
        addPart(weaponPivot, beveledBoxGeo(bW * 0.48, 0.088, 0.036, 0.0018), mats.secMat, 0, -0.068, -bLen * 0.72, 0.16);
      }
    } else if (ms.mag === 'curved') {
      const g = new THREE.Group();
      const cMat = id === 'sg553' || id === 'aug' ? mats.translucentMagMat : mats.secMat;
      const magPts: [number, number][] = [[-0.026, 0.055], [0.028, 0.055], [0.052, -0.06], [0.026, -0.145], [-0.02, -0.135], [0.002, -0.055]];
      addPart(g, extrudeSideProfile(magPts, bW * 0.5, { bevelThickness: 0.003, bevelSize: 0.002 }), cMat, 0, 0, 0);
      if (id === 'galil') {
        for (let r = 0; r < 4; r++) {
          addPart(g, beveledBoxGeo(bW * 0.54, 0.005, 0.046, 0.001), mats.darkMetalMat, 0, 0.02 - r * 0.034, -0.01 - r * 0.008, 0.25);
        }
      }
      if (id === 'sg553' || id === 'aug') {
        addBrassCartridges(g, 5, [0, 0.025, 0], [0, -0.026, -0.004], [Math.PI / 2, 0, 0], mats.brassMat, 0.0045, 0.036);
      } else {
        addPart(g, new THREE.CylinderGeometry(0.004, 0.0048, 0.036, 6), mats.brassMat, 0, 0.054, -0.002, Math.PI / 2);
      }
      g.position.set(0, -0.088, magZ);
      weaponPivot.add(g);
      magMesh = g;
      magRestY = -0.088;
    } else if (ms.mag === 'straight') {
      const g = new THREE.Group();
      addPart(g, beveledBoxGeo(bW * 0.5, 0.168, 0.056, 0.0022), mats.secMat, 0, 0, 0, 0.05);
      addPart(g, new THREE.CylinderGeometry(0.0038, 0.0046, 0.034, 6), mats.brassMat, 0, 0.082, 0.0, Math.PI / 2);
      addPart(g, beveledBoxGeo(bW * 0.56, 0.014, 0.062, 0.002), mats.darkMetalMat, 0, -0.084, 0.004, 0.05);
      g.position.set(0, -0.102, magZ);
      weaponPivot.add(g);
      magMesh = g;
      magRestY = -0.102;
    } else if (ms.mag === 'box' || ms.mag === 'drum') {
      const g = new THREE.Group();
      if (ms.mag === 'drum') {
        addPart(g, new THREE.CylinderGeometry(0.062, 0.062, 0.11, 14), mats.secMat, 0, 0, 0, Math.PI / 2);
      } else {
        addPart(g, beveledBoxGeo(0.11, 0.132, 0.118, 0.004), mats.secMat, 0, 0, 0);
      }
      addPart(g, beveledBoxGeo(0.116, 0.018, 0.122, 0.0025), mats.darkMetalMat, 0, 0.064, 0);
      addBrassCartridges(g, 6, [0.052, 0.072, 0.01], [0.004, 0.015, 0], [Math.PI / 2, 0, 0], mats.brassMat, 0.006, 0.044);
      g.position.set(0, -0.108, -bLen * 0.46);
      weaponPivot.add(g);
      magMesh = g;
      magRestY = -0.108;
    } else if (ms.mag === 'helix') {
      const g = new THREE.Group();
      addPart(g, new THREE.CylinderGeometry(0.03, 0.03, 0.28, 14), mats.secMat, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 6; i++) {
        addPart(g, new THREE.TorusGeometry(0.0305, 0.0025, 6, 14), mats.darkMetalMat, 0, 0, -0.11 + i * 0.044);
      }
      g.position.set(0, -0.052, -bLen * 0.85);
      weaponPivot.add(g);
      magMesh = g;
      magRestY = -0.052;
    } else if (ms.mag === 'p90') {
      const g = new THREE.Group();
      addPart(g, beveledBoxGeo(0.058, 0.03, 0.275, 0.003), mats.translucentMagMat, 0, 0, 0);
      addBrassCartridges(g, 10, [0, 0, -0.11], [0, 0, 0.024], [0, 0, Math.PI / 2], mats.brassMat, 0.0048, 0.044);
      g.position.set(0, bH * 0.54, -bLen * 0.48);
      weaponPivot.add(g);
      magMesh = g;
      magRestY = bH * 0.54;
    }
    markAnim(magMesh, animatedSet);
  }

  // 10. Distinct Beveled Stocks (with leather cheek wraps & sling swivels)
  if (ms.stock === 'wood' && id !== 'sawed_off') {
    const stPts: [number, number][] = [[-0.24, -0.09], [-0.01, -0.03], [-0.01, 0.032], [-0.24, 0.012]];
    addPart(weaponPivot, extrudeSideProfile(stPts, bW * 0.7, { bevelThickness: 0.004, bevelSize: 0.003 }), mats.woodMat, 0, 0, 0);
    addPart(weaponPivot, beveledBoxGeo(bW * 0.74, 0.048, 0.05, 0.0028), mats.leatherMat, 0, -0.016, 0.14, -0.16);
    addPart(weaponPivot, beveledBoxGeo(bW * 0.74, 0.1, 0.018, 0.002), mats.darkMetalMat, 0, -0.038, 0.244);
    addPart(weaponPivot, new THREE.TorusGeometry(0.008, 0.002, 6, 12), mats.darkMetalMat, -bW * 0.4, -0.055, 0.195, 0, Math.PI / 2);
  } else if (ms.stock === 'solid' && id !== 'nova') {
    const stPts: [number, number][] =
      id === 'scar20'
        ? [[-0.24, -0.075], [-0.01, -0.02], [-0.01, 0.038], [-0.24, 0.032]]
        : [[-0.23, -0.07], [-0.01, -0.024], [-0.01, 0.032], [-0.23, 0.02]];
    addPart(
      weaponPivot,
      extrudeSideProfile(stPts, bW * 0.72, { bevelThickness: 0.0045, bevelSize: 0.0035 }),
      id === 'scar20' ? mats.metalMat : mats.polymerMat,
      0,
      0,
      0,
    );
    addPart(weaponPivot, beveledBoxGeo(bW * 0.76, 0.092, 0.018, 0.0025), mats.rubberMat, 0, -0.02, 0.238);
    addPart(weaponPivot, new THREE.TorusGeometry(0.008, 0.002, 6, 12), mats.darkMetalMat, -bW * 0.4, -0.04, 0.19, 0, Math.PI / 2);
    if (id === 'g3sg1' || id === 'scar20' || id === 'ssg08') {
      addPart(weaponPivot, beveledBoxGeo(bW * 0.68, 0.026, 0.1, 0.003), mats.leatherMat, 0, 0.04, 0.12);
    }
  } else if (ms.stock === 'skeleton') {
    const skPts: [number, number][] = [[-0.22, -0.068], [0, -0.02], [0, 0.032], [-0.22, 0.024]];
    const skHole: [number, number][][] = [[[-0.19, -0.042], [-0.03, -0.008], [-0.03, 0.012], [-0.19, 0.006]]];
    addPart(weaponPivot, extrudeSideProfile(skPts, 0.026, { bevelThickness: 0.003, bevelSize: 0.002, holes: skHole }), mats.metalMat, 0, 0, 0);
    addPart(weaponPivot, beveledBoxGeo(0.044, 0.095, 0.02, 0.0025), mats.rubberMat, 0, -0.022, 0.224);
    addPart(weaponPivot, new THREE.TorusGeometry(0.0075, 0.002, 6, 12), mats.darkMetalMat, -0.016, -0.036, 0.18, 0, Math.PI / 2);
  } else if (ms.stock === 'folding' || ms.stock === 'wire') {
    if (id === 'mp9') {
      // Compact diagonal B&T side-folding skeleton triangle brace
      const mp9SkPts: [number, number][] = [[-0.14, -0.048], [0, -0.026], [0, 0.024], [-0.14, 0.018]];
      const mp9SkHole: [number, number][][] = [[[-0.12, -0.03], [-0.02, -0.014], [-0.02, 0.008], [-0.12, 0.004]]];
      addPart(weaponPivot, extrudeSideProfile(mp9SkPts, 0.016, { bevelThickness: 0.002, bevelSize: 0.0015, holes: mp9SkHole }), mats.polymerMat, -0.008, 0, 0.005);
      addPart(weaponPivot, beveledBoxGeo(0.032, 0.072, 0.018, 0.0025), mats.rubberMat, -0.006, -0.014, 0.148);
    } else {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.006, 0.006, 0.19, 8), mats.bluedSteelMat, -0.018, 0.01, 0.095, Math.PI / 2);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.006, 0.006, 0.19, 8), mats.bluedSteelMat, 0.018, 0.01, 0.095, Math.PI / 2);
      addPart(weaponPivot, beveledBoxGeo(0.052, 0.078, 0.02, 0.0025), mats.rubberMat, 0, -0.01, 0.195);
    }
  } else if (ms.stock === 'bullpup' && id !== 'p90') {
    const bpPts: [number, number][] = [[-0.19, -bH * 0.44], [0, -bH * 0.42], [0, bH * 0.26], [-0.19, bH * 0.18]];
    addPart(weaponPivot, extrudeSideProfile(bpPts, bW * 0.88, { bevelThickness: 0.004, bevelSize: 0.003 }), id === 'aug' ? mats.secMat : mats.polymerMat, 0, 0, 0);
    addPart(weaponPivot, beveledBoxGeo(bW * 0.9, bH * 0.68, 0.02, 0.003), mats.rubberMat, 0, -bH * 0.1, 0.195);
  }

  // 11. Pump Action Forend / Bolt Handle / Foregrip / Bipod
  if (ms.pumpAction) {
    pumpRestZ = barrelStartZ - 0.14;
    const pg = new THREE.Group();
    addPart(pg, new THREE.CylinderGeometry(bW * 0.42, bW * 0.42, 0.155, 12), ms.woodColor ? mats.woodMat : mats.polymerMat, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      addPart(pg, new THREE.TorusGeometry(bW * 0.43, 0.0028, 6, 12), mats.darkMetalMat, 0, 0, -0.06 + i * 0.024);
    }
    pg.position.set(0, -bH * 0.22, pumpRestZ);
    weaponPivot.add(pg);
    pumpMesh = markAnim(pg, animatedSet);
  }
  if (ms.boltAction) {
    boltRestZ = -0.14;
    const bg = new THREE.Group();
    addPart(bg, new THREE.CylinderGeometry(0.009, 0.009, 0.08, 10), mats.chromeMat, 0, 0, -0.015, Math.PI / 2);
    addPart(bg, new THREE.CylinderGeometry(0.006, 0.007, 0.05, 8), mats.chromeMat, 0.026, -0.004, 0.006, 0, 0, Math.PI / 2 + 0.25);
    addPart(bg, new THREE.SphereGeometry(0.014, 10, 8), mats.darkMetalMat, 0.054, -0.01, 0.008);
    bg.position.set(bW * 0.42, bH * 0.28, boltRestZ);
    weaponPivot.add(bg);
    boltMesh = markAnim(bg, animatedSet);
  } else if (!isPistol && id !== 'mac10') {
    boltRestZ = -bLen * 0.36;
    boltMesh = markAnim(
      addPart(weaponPivot, beveledBoxGeo(0.028, 0.014, 0.018, 0.0015), mats.chromeMat, bW * 0.54, bH * 0.26, boltRestZ),
      animatedSet,
    );
  }

  if (ms.foregrip) {
    addPart(weaponPivot, hollowBarrelGeometry(0.015, 0.006, 0.088, 10, false), mats.polymerMat, 0, -bH * 0.66, -bLen * 0.78, Math.PI / 2 + (id === 'mp9' ? -0.22 : 0), 0, 0);
  }
  if (ms.bipod) {
    [-0.026, 0.026].forEach((bx) => {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.0065, 0.0065, 0.19, 8), mats.darkMetalMat, bx, -bH * 0.32, barrelStartZ - 0.11, Math.PI / 2 - 0.08, bx * -1.4);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.009, 0.009, 0.02, 8), mats.rubberMat, bx * 1.15, -bH * 0.38, barrelStartZ - 0.205, Math.PI / 2);
    });
  }

  // 12. Mechanical Pins & Safety Selector
  addRivets(
    weaponPivot,
    mats.chromeMat,
    bW * 0.5,
    isPistol
      ? [[-0.03, -bH * 0.14], [-bLen * 0.56, -bH * 0.12]]
      : [[-0.04, -bH * 0.1], [-bLen * 0.34, -bH * 0.1], [-bLen * 0.66, -bH * 0.08]],
  );
  addPart(weaponPivot, beveledBoxGeo(0.005, 0.008, isPistol ? 0.02 : 0.024, 0.001), mats.darkMetalMat, -bW * 0.52, bH * 0.06, isPistol ? -0.044 : -0.068, 0.22);

  // 13. Optics & Iron Sights — EXACT sightHeightY centered along -Z!
  const topY = bH * 0.54;
  if (ms.optic === 'scope') {
    sightHeightY = topY + 0.056;
    addPart(weaponPivot, beveledBoxGeo(0.032, 0.03, 0.032, 0.002), mats.darkMetalMat, 0, topY + 0.014, -0.18);
    addPart(weaponPivot, beveledBoxGeo(0.032, 0.03, 0.032, 0.002), mats.darkMetalMat, 0, topY + 0.014, -0.34);
    addPart(weaponPivot, hollowBarrelGeometry(0.024, 0.018, 0.3, 16), mats.darkMetalMat, 0, sightHeightY, -0.27);
    addPart(weaponPivot, hollowBarrelGeometry(0.033, 0.026, 0.1, 16), mats.bluedSteelMat, 0, sightHeightY, -0.44);
    addPart(weaponPivot, new THREE.CylinderGeometry(0.011, 0.011, 0.026, 10), hasSkin ? mats.accentMat : mats.darkMetalMat, 0, sightHeightY + 0.024, -0.26);
    addPart(weaponPivot, new THREE.CylinderGeometry(0.01, 0.01, 0.024, 10), hasSkin ? mats.accentMat : mats.darkMetalMat, 0.024, sightHeightY, -0.26, 0, 0, Math.PI / 2);
    addPart(weaponPivot, new THREE.CircleGeometry(0.021, 14), mats.glassMat, 0, sightHeightY, -0.122);
    addPart(weaponPivot, new THREE.CircleGeometry(0.025, 14), mats.glassMat, 0, sightHeightY, -0.488, 0, Math.PI);
  } else if (ms.optic === 'acog') {
    sightHeightY = topY + 0.048;
    addPart(weaponPivot, beveledBoxGeo(0.042, 0.034, 0.12, 0.002), mats.darkMetalMat, 0, sightHeightY - 0.014, -0.19);
    addPart(weaponPivot, hollowBarrelGeometry(0.022, 0.017, 0.145, 14), mats.darkMetalMat, 0, sightHeightY, -0.19);
    addPart(weaponPivot, new THREE.CircleGeometry(0.016, 12), mats.glassMat, 0, sightHeightY, -0.118);
    addPart(weaponPivot, new THREE.SphereGeometry(0.0032, 8, 8), mats.redDotMat, 0, sightHeightY, -0.17);
  } else if (ms.optic === 'holo' || ms.optic === 'reflex') {
    sightHeightY = topY + 0.044;
    addPart(weaponPivot, beveledBoxGeo(0.046, 0.013, 0.072, 0.0018), mats.darkMetalMat, 0, topY + 0.01, -0.18);
    addPart(weaponPivot, beveledBoxGeo(0.006, 0.042, 0.034, 0.0012), mats.darkMetalMat, -0.021, sightHeightY - 0.001, -0.18);
    addPart(weaponPivot, beveledBoxGeo(0.006, 0.042, 0.034, 0.0012), mats.darkMetalMat, 0.021, sightHeightY - 0.001, -0.18);
    addPart(weaponPivot, beveledBoxGeo(0.048, 0.006, 0.034, 0.0012), mats.darkMetalMat, 0, sightHeightY + 0.019, -0.18);
    addPart(weaponPivot, new THREE.PlaneGeometry(0.036, 0.032), mats.glassMat, 0, sightHeightY, -0.18);
    addPart(weaponPivot, new THREE.SphereGeometry(0.0024, 8, 8), mats.redDotMat, 0, sightHeightY, -0.18);
  } else if (isPistol && id !== 'r8_revolver') {
    const slideTopY = id === 'tec9' ? bH * 0.44 : bH * 0.46;
    const earH = id === 'usps' ? 0.011 : 0.008;
    const baseY = slideTopY + 0.001;
    sightHeightY = slideTopY + earH * 0.65;
    const rearZ = -0.014;
    const frontZ = -bLen + 0.016;
    addPart(weaponPivot, beveledBoxGeo(0.028, 0.004, 0.014, 0.0008), mats.darkMetalMat, 0, baseY, rearZ);
    addPart(weaponPivot, beveledBoxGeo(0.0056, earH, 0.014, 0.0008), mats.darkMetalMat, -0.0102, baseY + earH * 0.5, rearZ);
    addPart(weaponPivot, beveledBoxGeo(0.0056, earH, 0.014, 0.0008), mats.darkMetalMat, 0.0102, baseY + earH * 0.5, rearZ);
    addPart(weaponPivot, new THREE.BoxGeometry(0.0026, 0.0028, 0.002), mats.tritiumWhiteMat, -0.0102, baseY + earH * 0.58, rearZ + 0.0075);
    addPart(weaponPivot, new THREE.BoxGeometry(0.0026, 0.0028, 0.002), mats.tritiumWhiteMat, 0.0102, baseY + earH * 0.58, rearZ + 0.0075);
    addPart(weaponPivot, beveledBoxGeo(0.005, earH, 0.012, 0.0008), mats.darkMetalMat, 0, baseY + earH * 0.45, frontZ);
    addPart(weaponPivot, new THREE.BoxGeometry(0.003, 0.003, 0.002), mats.tritiumFrontMat, 0, baseY + earH * 0.58, frontZ + 0.0065);
  } else if (id === 'r8_revolver') {
    const railTopY = bH * 0.5 + 0.006;
    sightHeightY = railTopY + 0.008;
    addPart(weaponPivot, beveledBoxGeo(0.018, 0.008, 0.02, 0.001), mats.darkMetalMat, 0, railTopY + 0.004, -0.04);
    addPart(weaponPivot, beveledBoxGeo(0.0045, 0.012, 0.014, 0.0008), mats.tritiumFrontMat, 0, railTopY + 0.005, -bLen - ms.barrelLen * 0.85);
  } else {
    sightHeightY = topY + 0.018;
    const frontZ = -bLen - Math.min(ms.barrelLen * 0.65, 0.22) + 0.02;
    if (id === 'mp5sd') {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.015, 0.015, 0.02, 10), mats.darkMetalMat, 0, topY + 0.01, -0.06, 0.3);
    } else {
      addPart(weaponPivot, beveledBoxGeo(0.028, 0.006, 0.016, 0.001), mats.darkMetalMat, 0, topY + 0.002, -0.055);
      addPart(weaponPivot, beveledBoxGeo(0.008, 0.015, 0.015, 0.001), mats.darkMetalMat, -0.011, topY + 0.01, -0.055);
      addPart(weaponPivot, beveledBoxGeo(0.008, 0.015, 0.015, 0.001), mats.darkMetalMat, 0.011, topY + 0.01, -0.055);
    }
    if (id === 'mp5sd' || id === 'pp_bizon' || id === 'galil') {
      addPart(weaponPivot, new THREE.TorusGeometry(0.014, 0.0024, 6, 14), mats.darkMetalMat, 0, topY + 0.013, frontZ);
    }
    addPart(weaponPivot, beveledBoxGeo(0.004, 0.016, 0.01, 0.0008), mats.tritiumFrontMat, 0, topY + 0.011, frontZ);
  }

  const leftReachZ = isPistol ? -0.032 : -Math.min(0.4, bLen * 0.72);
  return {
    magMesh,
    magRestY,
    boltMesh,
    boltRestZ,
    pumpMesh,
    pumpRestZ,
    hammerMesh,
    hammerRestRotX,
    triggerMesh,
    triggerRestRotX,
    cylinderMesh,
    muzzlePos: [0, bH * 0.18, muzzleZ - 0.025],
    ejectPos: [bW * 0.65, bH * 0.28, -bLen * 0.34],
    sightHeightY,
    handAnchors: isPistol
      ? {
          rightWrist: [0.007, -0.07, -0.018],
          rightArmStart: [0.15, -0.215, 0.21],
          rightPose: 'pistol_right',
          leftWrist: [-0.012, -0.072, leftReachZ],
          leftArmStart: [-0.145, -0.225, 0.19],
          leftPose: 'pistol_left',
        }
      : {
          rightWrist: [0.011, -0.066, -0.044],
          rightArmStart: [0.165, -0.22, 0.22],
          rightPose: 'rifle_right',
          leftWrist: [-0.015, -0.046, leftReachZ],
          leftArmStart: [-0.145, -0.245, -0.01],
          leftPose: 'rifle_left',
        },
  };
}

// ============================================================================
// UPGRADED ALL 4 KNIVES (Legendary 3D Attachments + Sculpted Base Craft)
// ============================================================================
export function buildDetailedKnifeModel(
  knife: KnifeDef,
  bladeMat: THREE.Material,
  handleMat: THREE.Material,
  accentMat: THREE.Material,
  darkSteelMat: THREE.Material,
  skin?: CosmeticSkinDef | null,
): THREE.Group {
  const g = new THREE.Group();
  const isGalaxyKarambit = skin?.id === 'knife_karambit_galaxy';
  const isGoldBayonet = skin?.id === 'knife_bayonet_gold';

  if (knife.style === 'karambit') {
    const clawPts: [number, number][] = [
      [-0.008, -0.016],
      [0.048, -0.015],
      [0.098, -0.022],
      [0.142, -0.042],
      [0.182, -0.076],
      [0.164, -0.042],
      [0.128, -0.008],
      [0.084, 0.014],
      [0.036, 0.023],
      [-0.008, 0.019],
    ];
    addPart(g, extrudeSideProfile(clawPts, 0.008, { bevelThickness: 0.0024, bevelSize: 0.0018, bevelSegments: 2 }), bladeMat, 0, 0.004, -0.042);
    // Recessed curved fuller groove cleanly seated along the talon blade face
    addPart(g, beveledBoxGeo(0.0088, 0.0038, 0.054, 0.0007), darkSteelMat, 0, 0.012, -0.082, 0.14);
    addPart(g, beveledBoxGeo(0.0082, 0.0036, 0.05, 0.0007), darkSteelMat, 0, -0.004, -0.128, 0.44);
    // Spine jimping notches near bolster
    for (let j = 0; j < 4; j++) {
      addPart(g, beveledBoxGeo(0.009, 0.0032, 0.0036, 0.0005), darkSteelMat, 0, 0.025, -0.046 - j * 0.0075);
    }
    // Contoured finger-grooved handle + Torx screws
    const karGripPts: [number, number][] = [
      [-0.076, -0.017], [-0.042, -0.011], [-0.012, -0.016], [0.018, -0.011],
      [0.048, -0.015], [0.048, 0.019], [0.005, 0.022], [-0.04, 0.017], [-0.076, 0.008],
    ];
    addPart(g, extrudeSideProfile(karGripPts, 0.023, { bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2 }), handleMat, 0, 0.002, 0);
    addRivets(g, accentMat, 0.0125, [[-0.026, 0.003], [0.014, 0.003], [0.05, 0.001]], 0.0028);
    // Bolster collar & chamfered dual-ring pommel finger ring
    addPart(g, beveledBoxGeo(0.025, 0.04, 0.02, 0.0025), accentMat, 0, 0.004, -0.044);
    addPart(g, beveledBoxGeo(0.018, 0.024, 0.02, 0.002), bladeMat, 0, -0.004, 0.072);
    addPart(g, new THREE.TorusGeometry(0.024, 0.0074, 12, 24), accentMat, 0, -0.007, 0.092, 0, Math.PI / 2);
    addPart(g, new THREE.TorusGeometry(0.024, 0.0042, 10, 24), bladeMat, 0, -0.007, 0.092, 0, Math.PI / 2);

    // Legendary 3D attachments for `knife_karambit_galaxy`
    if (isGalaxyKarambit) {
      const galGlowMat = new THREE.MeshStandardMaterial({
        color: 0xe9d5ff,
        emissive: 0xa855f7,
        emissiveIntensity: 1.2,
        roughness: 0.14,
        metalness: 0.3,
      });
      // Floating mini galaxy orbital ring + star crystal core inside finger ring
      addPart(g, new THREE.TorusGeometry(0.015, 0.0018, 6, 18), galGlowMat, 0, -0.007, 0.092, 0.45, Math.PI / 2, 0.25);
      addPart(g, new THREE.OctahedronGeometry(0.0072, 0), galGlowMat, 0, -0.007, 0.092);
      // Glowing spine inlays along talon curve
      addPart(g, beveledBoxGeo(0.0092, 0.0028, 0.058, 0.0006), galGlowMat, 0, 0.02, -0.088, 0.16);
      addPart(g, beveledBoxGeo(0.0086, 0.0026, 0.048, 0.0006), galGlowMat, 0, 0.003, -0.136, 0.42);
      // Bolster starlight crest
      addPart(g, new THREE.OctahedronGeometry(0.006, 0), galGlowMat, 0.014, 0.004, -0.044);
      addPart(g, new THREE.OctahedronGeometry(0.006, 0), galGlowMat, -0.014, 0.004, -0.044);
    }
  } else if (knife.style === 'butterfly') {
    const spearPts: [number, number][] = [
      [0.0, -0.014], [0.142, -0.013], [0.192, 0.0], [0.142, 0.013], [0.0, 0.014],
    ];
    addPart(g, extrudeSideProfile(spearPts, 0.006, { bevelThickness: 0.0022, bevelSize: 0.0018, bevelSegments: 2 }), bladeMat, 0, 0.012, -0.065);
    addPart(g, beveledBoxGeo(0.0072, 0.0045, 0.095, 0.0008), darkSteelMat, 0, 0.012, -0.125);
    // Split safe & bite ventilated handles with skeleton holes & Torx pivots
    const baliHoles: [number, number][][] = [];
    for (let h = 0; h < 3; h++) {
      const hz = -0.036 + h * 0.034;
      baliHoles.push([[hz - 0.008, -0.006], [hz + 0.008, -0.006], [hz + 0.008, 0.006], [hz - 0.008, 0.006]]);
    }
    const handleGeo = extrudeSideProfile(
      [[-0.065, -0.013], [0.065, -0.012], [0.065, 0.012], [-0.065, 0.013]],
      0.011,
      { bevelThickness: 0.002, bevelSize: 0.0015, holes: baliHoles },
    );
    addPart(g, handleGeo, handleMat, -0.01, 0.005, 0);
    addPart(g, handleGeo, handleMat, 0.01, 0.005, 0);
    // Pivot bolts & rear T-latch
    addPart(g, new THREE.CylinderGeometry(0.0055, 0.0055, 0.032, 10), accentMat, 0, 0.014, -0.056, 0, 0, Math.PI / 2);
    addPart(g, new THREE.CylinderGeometry(0.0055, 0.0055, 0.032, 10), accentMat, 0, -0.003, -0.056, 0, 0, Math.PI / 2);
    addPart(g, beveledBoxGeo(0.028, 0.009, 0.018, 0.0018), accentMat, 0, 0.004, 0.068);
  } else if (knife.style === 'bayonet') {
    // M9 Bowie blade with wire cutter cutout + 8 sawback teeth + muzzle ring guard
    const m9Pts: [number, number][] = [
      [0.0, -0.018], [0.17, -0.016], [0.228, 0.004], [0.17, 0.022], [0.0, 0.022],
    ];
    addPart(
      g,
      extrudeSideProfile(m9Pts, 0.008, {
        bevelThickness: 0.0024,
        bevelSize: 0.002,
        bevelSegments: 2,
        holes: [[[0.08, 0.0], [0.11, 0.0], [0.11, 0.009], [0.08, 0.009]]],
      }),
      bladeMat,
      0,
      0.01,
      -0.075,
    );
    for (let i = 0; i < 8; i++) {
      addPart(g, beveledBoxGeo(0.0055, 0.007, 0.0085, 0.0008), accentMat, 0, 0.032, -0.105 - i * 0.014);
    }
    addPart(g, beveledBoxGeo(0.026, 0.068, 0.014, 0.002), accentMat, 0, 0.012, -0.072);
    addPart(g, new THREE.TorusGeometry(0.014, 0.004, 8, 16), accentMat, 0, 0.044, -0.072);
    addPart(g, new THREE.CylinderGeometry(0.016, 0.018, 0.125, 12), handleMat, 0, 0.006, -0.005, Math.PI / 2);
    for (let r = 0; r < 6; r++) {
      addPart(g, new THREE.TorusGeometry(0.0175, 0.0022, 6, 12), darkSteelMat, 0, 0.006, 0.04 - r * 0.018);
    }
    addPart(g, new THREE.CylinderGeometry(0.018, 0.016, 0.016, 12), accentMat, 0, 0.006, 0.06, Math.PI / 2);

    // Legendary 3D attachments for `knife_bayonet_gold`
    if (isGoldBayonet) {
      const goldTrimMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xb45309,
        emissiveIntensity: 0.42,
        metalness: 0.96,
        roughness: 0.16,
      });
      // Sculpted imperial guard wings & pommel crown cap
      addPart(g, beveledBoxGeo(0.034, 0.014, 0.02, 0.0025), goldTrimMat, 0, 0.044, -0.072);
      addPart(g, beveledBoxGeo(0.034, 0.014, 0.02, 0.0025), goldTrimMat, 0, -0.022, -0.072);
      addPart(g, new THREE.OctahedronGeometry(0.012, 0), goldTrimMat, 0, 0.006, 0.072);
      // Recessed gilded spine filigree strips along both blade sides
      [-0.0055, 0.0055].forEach((bx) => {
        addPart(g, beveledBoxGeo(0.0022, 0.005, 0.115, 0.0005), goldTrimMat, bx, 0.02, -0.145);
      });
    }
  } else if (knife.style === 'katana') {
    const isMagmaKatana = skin?.id === 'knife_katana_magma';
    // Curved single-edged katana blade (shinogi-zukuri profile with kissaki tip)
    const katPts: [number, number][] = [
      [0.0, -0.011],
      [0.14, -0.008],
      [0.27, 0.004],
      [0.36, 0.02],
      [0.405, 0.036],
      [0.35, 0.034],
      [0.26, 0.02],
      [0.13, 0.01],
      [0.0, 0.012],
    ];
    addPart(
      g,
      extrudeSideProfile(katPts, 0.006, { bevelThickness: 0.0018, bevelSize: 0.0014, bevelSegments: 2 }),
      isMagmaKatana ? darkSteelMat : bladeMat,
      0,
      0.006,
      -0.068,
    );
    // Habaki brass blade collar
    addPart(g, beveledBoxGeo(0.012, 0.028, 0.022, 0.002), accentMat, 0, 0.006, -0.072);
    // Circular sculpted Tsuba handguard
    addPart(g, new THREE.CylinderGeometry(0.036, 0.036, 0.0065, 20), isMagmaKatana ? accentMat : darkSteelMat, 0, 0.006, -0.056, Math.PI / 2);
    addPart(g, new THREE.TorusGeometry(0.035, 0.0025, 6, 20), accentMat, 0, 0.006, -0.056);
    // Long wrapped Tsuka handle with diamond ito-wrap bands
    addPart(g, beveledBoxGeo(0.02, 0.028, 0.165, 0.004), handleMat, 0, 0.004, 0.028);
    for (let w = 0; w < 7; w++) {
      addPart(
        g,
        beveledBoxGeo(0.0225, 0.016, 0.009, 0.0012),
        isMagmaKatana ? darkSteelMat : accentMat,
        0,
        0.004,
        -0.036 + w * 0.021,
        0.45,
      );
    }
    // Kashira pommel cap
    addPart(g, beveledBoxGeo(0.023, 0.031, 0.016, 0.003), accentMat, 0, 0.004, 0.114);

    if (isMagmaKatana) {
      const lavaGlowMat = new THREE.MeshStandardMaterial({
        color: 0xffb74d,
        emissive: 0xff3d00,
        emissiveIntensity: 1.55,
        roughness: 0.2,
        metalness: 0.25,
      });
      // Glowing lava crack hamon along the curved blade edge
      const cracks: [number, number, number, number][] = [
        [0.002, -0.145, 0.003, 0.095],
        [0.008, -0.235, 0.016, 0.095],
        [0.02, -0.325, 0.029, 0.095],
        [0.033, -0.405, 0.039, 0.07],
      ];
      for (const [cy, cz, tilt, len] of cracks) {
        addPart(g, beveledBoxGeo(0.0085, 0.0032, len, 0.0006), lavaGlowMat, 0, cy, cz, tilt);
        addPart(g, beveledBoxGeo(0.0092, 0.002, len * 0.45, 0.0005), lavaGlowMat, 0, cy + 0.008, cz + 0.006, tilt + 0.18);
      }
      // Faint flame edge aura along spine
      const flameMat = new THREE.MeshBasicMaterial({
        color: 0xff6d00,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      addPart(g, beveledBoxGeo(0.004, 0.018, 0.28, 0.001), flameMat, 0, 0.024, -0.26, 0.085);
    }
  } else {
    // Tactical Clip-Point Combat Knife with fuller groove, jimping, crossguard & G10 grip
    const bladePts: [number, number][] = [
      [0.0, -0.016], [0.145, -0.014], [0.198, 0.002], [0.14, 0.018], [0.0, 0.02],
    ];
    addPart(g, extrudeSideProfile(bladePts, 0.0065, { bevelThickness: 0.0022, bevelSize: 0.0018, bevelSegments: 2 }), bladeMat, 0, 0.01, -0.08);
    addPart(g, beveledBoxGeo(0.0078, 0.0045, 0.098, 0.0008), darkSteelMat, 0, 0.016, -0.135);
    addPart(g, beveledBoxGeo(0.028, 0.056, 0.013, 0.002), accentMat, 0, 0.008, -0.075);
    addPart(g, beveledBoxGeo(0.022, 0.032, 0.115, 0.004), handleMat, 0, 0.008, -0.015);
    addRivets(g, accentMat, 0.012, [[0.025, 0.008], [-0.01, 0.008], [-0.045, 0.008]], 0.0028);
    addPart(g, new THREE.TorusGeometry(0.006, 0.002, 6, 12), darkSteelMat, 0, 0.008, 0.046, 0, Math.PI / 2);
  }

  return g;
}

export function buildDetailedGrenadeMesh(
  parent: THREE.Object3D,
  kind: NonNullable<ArsenalItem['grenadeKind']>,
  metalMat: THREE.Material,
  secMat: THREE.Material,
  accentMat: THREE.Material,
  brassMat: THREE.Material,
  darkMat: THREE.Material,
): void {
  if (kind === 'he') {
    // M67 / Mk2 segmented fragmentation ovoid + frag grid bands
    const profile = [
      new THREE.Vector2(0.001, -0.058),
      new THREE.Vector2(0.038, -0.048),
      new THREE.Vector2(0.056, -0.015),
      new THREE.Vector2(0.056, 0.018),
      new THREE.Vector2(0.038, 0.052),
      new THREE.Vector2(0.018, 0.064),
      new THREE.Vector2(0.001, 0.064),
    ];
    addPart(parent, new THREE.LatheGeometry(profile, 16), metalMat, 0, 0, -0.1);
    for (let r = -1; r <= 1; r++) {
      addPart(parent, new THREE.TorusGeometry(0.055 - Math.abs(r) * 0.008, 0.0032, 6, 16), darkMat, 0, r * 0.024, -0.1, Math.PI / 2);
    }
    addPart(parent, new THREE.TorusGeometry(0.056, 0.0055, 6, 16), accentMat, 0, 0.012, -0.1, Math.PI / 2);
  } else if (kind === 'molotov') {
    // Lathe glass bottle + translucent amber fuel liquid core + twisted cloth rag wick
    const bottleProfile = [
      new THREE.Vector2(0.001, -0.072),
      new THREE.Vector2(0.042, -0.072),
      new THREE.Vector2(0.044, -0.06),
      new THREE.Vector2(0.042, 0.032),
      new THREE.Vector2(0.018, 0.074),
      new THREE.Vector2(0.015, 0.115),
      new THREE.Vector2(0.019, 0.12),
      new THREE.Vector2(0.012, 0.12),
    ];
    const glassBottleMat = new THREE.MeshPhysicalMaterial({
      color: 0x84a874,
      metalness: 0.05,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    });
    const fuelMat = new THREE.MeshStandardMaterial({
      color: 0xff7b29,
      emissive: 0xd9480f,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.08,
    });
    addPart(parent, new THREE.CylinderGeometry(0.036, 0.036, 0.075, 14), fuelMat, 0, -0.03, -0.1);
    addPart(parent, new THREE.LatheGeometry(bottleProfile, 16), glassBottleMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.045, 0.045, 0.034, 14, 1, true), accentMat, 0, -0.01, -0.1);
    addPart(parent, beveledBoxGeo(0.022, 0.068, 0.016, 0.003), accentMat, 0.005, 0.135, -0.1, 0.22, 0, 0.18);
    return;
  } else if (kind === 'flash') {
    // M84 hexagonal-ported steel stun cylinder with gas vents & blue band
    const flashProfile = [
      new THREE.Vector2(0.001, -0.075),
      new THREE.Vector2(0.035, -0.075),
      new THREE.Vector2(0.035, -0.058),
      new THREE.Vector2(0.032, -0.052),
      new THREE.Vector2(0.032, 0.052),
      new THREE.Vector2(0.035, 0.058),
      new THREE.Vector2(0.035, 0.075),
      new THREE.Vector2(0.001, 0.075),
    ];
    addPart(parent, new THREE.LatheGeometry(flashProfile, 12), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.0355, 0.0355, 0.024, 12), accentMat, 0, 0.022, -0.1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPart(parent, new THREE.CylinderGeometry(0.004, 0.004, 0.006, 6), darkMat, Math.cos(a) * 0.033, 0.064, -0.1 + Math.sin(a) * 0.033, 0, 0, Math.PI / 2);
    }
  } else if (kind === 'smoke') {
    const smokeProfile = [
      new THREE.Vector2(0.001, -0.072),
      new THREE.Vector2(0.043, -0.072),
      new THREE.Vector2(0.043, 0.056),
      new THREE.Vector2(0.032, 0.07),
      new THREE.Vector2(0.001, 0.07),
    ];
    addPart(parent, new THREE.LatheGeometry(smokeProfile, 16), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.0445, 0.0445, 0.028, 16), accentMat, 0, -0.008, -0.1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      addPart(parent, new THREE.CylinderGeometry(0.005, 0.005, 0.006, 8), darkMat, Math.cos(a) * 0.024, 0.068, -0.1 + Math.sin(a) * 0.024);
    }
  } else if (kind === 'incendiary') {
    addPart(parent, new THREE.CylinderGeometry(0.038, 0.038, 0.15, 14), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.04, 0.04, 0.028, 14), accentMat, 0, 0.012, -0.1);
    [-0.042, 0.048].forEach((ry) => {
      addPart(parent, new THREE.TorusGeometry(0.039, 0.0032, 6, 14), darkMat, 0, ry, -0.1, Math.PI / 2);
    });
  } else {
    addPart(parent, new THREE.CylinderGeometry(0.026, 0.026, 0.145, 12), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.0285, 0.0285, 0.022, 12), accentMat, 0, 0.02, -0.1);
  }

  // Fuse head + beveled contoured safety spoon + split pin + brass pull ring
  addPart(parent, new THREE.CylinderGeometry(0.018, 0.022, 0.028, 12), secMat, 0, 0.078, -0.1);
  const spoonPts: [number, number][] = [[-0.008, 0.088], [0.022, 0.084], [0.042, 0.048], [0.04, -0.008], [0.031, -0.008], [0.033, 0.046], [0.016, 0.076], [-0.008, 0.078]];
  addPart(parent, extrudeSideProfile(spoonPts, 0.014, { bevelThickness: 0.0014, bevelSize: 0.001 }), secMat, 0.014, 0, -0.1, 0, Math.PI / 2);
  addPart(parent, new THREE.TorusGeometry(0.018, 0.0034, 8, 16), brassMat, -0.026, 0.084, -0.1);
  addPart(parent, new THREE.CylinderGeometry(0.0028, 0.0028, 0.04, 6), brassMat, -0.006, 0.084, -0.1, 0, 0, Math.PI / 2);
}

export function buildDetailedGearMesh(
  parent: THREE.Object3D,
  kind: NonNullable<ArsenalItem['gearKind']>,
  metalMat: THREE.Material,
  secMat: THREE.Material,
  accentMat: THREE.Material,
  brassMat: THREE.Material,
): void {
  if (kind === 'kevlar') {
    addPart(parent, beveledBoxGeo(0.24, 0.29, 0.095, 0.008), metalMat, 0, 0, 0);
    addPart(parent, beveledBoxGeo(0.18, 0.19, 0.12, 0.006), secMat, 0, 0.01, 0);
    addPart(parent, beveledBoxGeo(0.08, 0.055, 0.128, 0.004), accentMat, 0, 0.06, 0);
    addPart(parent, beveledBoxGeo(0.044, 0.08, 0.076, 0.004), metalMat, -0.085, 0.168, 0);
    addPart(parent, beveledBoxGeo(0.044, 0.08, 0.076, 0.004), metalMat, 0.085, 0.168, 0);
  } else if (kind === 'helmet') {
    addPart(parent, new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), metalMat, 0, 0.02, 0);
    addPart(parent, beveledBoxGeo(0.24, 0.028, 0.13, 0.004), secMat, 0, 0.02, -0.06);
    addPart(parent, beveledBoxGeo(0.08, 0.05, 0.026, 0.003), accentMat, 0, 0.055, -0.126);
  } else {
    addPart(parent, beveledBoxGeo(0.22, 0.12, 0.14, 0.006), metalMat, 0, 0, 0);
    addPart(parent, beveledBoxGeo(0.16, 0.03, 0.09, 0.004), secMat, 0, 0.072, 0);
    addPart(parent, beveledBoxGeo(0.09, 0.045, 0.015, 0.002), accentMat, 0, 0.01, -0.076);
    addPart(parent, beveledBoxGeo(0.028, 0.024, 0.012, 0.002), brassMat, -0.07, 0.01, -0.075);
  }
}
