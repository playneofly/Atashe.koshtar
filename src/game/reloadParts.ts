import * as THREE from 'three';
import { ArsenalItem } from './arsenal';
import { CosmeticSkinDef } from './cosmetics';
import { CachedGunFbxData } from './gunFbxLoader';
import { WeaponMaterialPalette } from './weaponMaterials';
import { beveledBoxGeo, extrudeSideProfile } from './weaponParts';

export interface FbxReloadPartsResult {
  magMesh: THREE.Object3D;
  magRestPos: THREE.Vector3;
  magBaseRotX: number;
  magMaterial: THREE.Material;
  dualLeftMagMesh: THREE.Object3D | null;
  dualLeftMagRestPos: THREE.Vector3 | null;
  boltMesh: THREE.Object3D | null;
  boltRestPos: THREE.Vector3;
  pumpMesh: THREE.Object3D | null;
  pumpRestPos: THREE.Vector3;
  cylinderMesh: THREE.Object3D | null;
  cylinderRestPos: THREE.Vector3;
  loadingPortPos: THREE.Vector3;
  chargingHandlePos: THREE.Vector3;
}

function addMesh(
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

/**
 * Creates a clean reusable 12-gauge shotgun shell (crimson hull + brass rimmed head)
 * for shell-by-shell shotgun reloads.
 */
export function buildShotgunShellMesh(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xc0392b,
    roughness: 0.42,
    metalness: 0.12,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.25,
    metalness: 0.92,
  });
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0086, 0.0086, 0.044, 10), hullMat);
  hull.rotation.x = Math.PI / 2;
  hull.position.z = -0.008;
  const brass = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.017, 10), brassMat);
  brass.rotation.x = Math.PI / 2;
  brass.position.z = 0.022;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0098, 0.0098, 0.003, 10), brassMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.z = 0.03;
  g.add(hull, brass, rim);
  g.userData.tempShell = true;
  return g;
}

function buildPistolMagGroup(
  mat: THREE.Material,
  baseMat: THREE.Material,
  brassMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  addMesh(g, beveledBoxGeo(0.02 * scale, 0.068 * scale, 0.028 * scale, 0.0018), mat, 0, 0, 0);
  // Baseplate bumper
  addMesh(g, beveledBoxGeo(0.024 * scale, 0.011 * scale, 0.033 * scale, 0.0018), baseMat, 0, -0.036 * scale, 0.002);
  // Top brass cartridge glimpse
  addMesh(g, new THREE.CylinderGeometry(0.004 * scale, 0.004 * scale, 0.021 * scale, 8), brassMat, 0, 0.035 * scale, -0.002, Math.PI / 2, 0, 0);
  return g;
}

function buildCurvedMagGroup(
  mat: THREE.Material,
  ribMat: THREE.Material,
  brassMat: THREE.Material,
  height: number,
  width: number,
  depth: number,
  curveBack = 0.028,
): THREE.Group {
  const g = new THREE.Group();
  const h = height;
  const pts: [number, number][] = [
    [-depth * 0.5, h * 0.5],
    [depth * 0.5, h * 0.5],
    [depth * 0.5 - curveBack * 0.45, 0],
    [depth * 0.5 - curveBack, -h * 0.5],
    [-depth * 0.5 - curveBack, -h * 0.5],
    [-depth * 0.5 - curveBack * 0.45, 0],
  ];
  const bodyGeo = extrudeSideProfile(pts, width, {
    bevelThickness: 0.002,
    bevelSize: 0.0015,
    bevelSegments: 1,
  });
  addMesh(g, bodyGeo, mat, 0, 0, 0);
  // Waffle reinforcement ribs
  for (let i = 0; i < 3; i++) {
    const f = -0.25 + i * 0.25;
    addMesh(g, beveledBoxGeo(width + 0.005, 0.005, depth * 0.9, 0.001), ribMat, 0, f * h, -curveBack * (0.5 - f) * 0.42);
  }
  // Floorplate
  addMesh(g, beveledBoxGeo(width + 0.004, 0.011, depth + 0.006, 0.0016), ribMat, 0, -h * 0.5 - 0.003, -curveBack);
  // Top cartridge peek
  addMesh(g, new THREE.CylinderGeometry(0.0042, 0.0042, depth * 0.78, 8), brassMat, 0, h * 0.5 + 0.002, 0, Math.PI / 2, 0, 0);
  return g;
}

function buildStraightMagGroup(
  mat: THREE.Material,
  ribMat: THREE.Material,
  brassMat: THREE.Material,
  height: number,
  width: number,
  depth: number,
): THREE.Group {
  const g = new THREE.Group();
  addMesh(g, beveledBoxGeo(width, height, depth, 0.002), mat, 0, 0, 0);
  addMesh(g, beveledBoxGeo(width + 0.004, 0.006, depth + 0.004, 0.001), ribMat, 0, height * 0.16, 0);
  addMesh(g, beveledBoxGeo(width + 0.004, 0.006, depth + 0.004, 0.001), ribMat, 0, -height * 0.16, 0);
  addMesh(g, beveledBoxGeo(width + 0.006, 0.012, depth + 0.008, 0.0018), ribMat, 0, -height * 0.5 - 0.003, 0);
  addMesh(g, new THREE.CylinderGeometry(0.0044, 0.0044, depth * 0.78, 8), brassMat, 0, height * 0.5 + 0.002, 0, Math.PI / 2, 0, 0);
  return g;
}

function buildFlutedCylinderGroup(mat: THREE.Material, darkMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 16), mat);
  drum.rotation.x = Math.PI / 2;
  g.add(drum);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rx = Math.cos(a) * 0.0125;
    const ry = Math.sin(a) * 0.0125;
    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.0415, 8), darkMat);
    chamber.rotation.x = Math.PI / 2;
    chamber.position.set(rx, ry, 0);
    g.add(chamber);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0044, 0.0044, 0.003, 8), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(rx, ry, 0.0215);
    g.add(rim);
  }
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.052, 8), darkMat);
  spindle.rotation.x = Math.PI / 2;
  g.add(spindle);
  return g;
}

/**
 * Builds skin-matched, precisely aligned moving parts (mag, bolt/slide, pump, cylinder)
 * for EVERY Quaternius FBX firearm so zero guns fake reloads with only a tilt.
 */
export function buildFbxMovingReloadParts(
  item: ArsenalItem,
  weaponPivot: THREE.Group,
  fbxData: CachedGunFbxData,
  skin: CosmeticSkinDef | null | undefined,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
): FbxReloadPartsResult {
  const { bounds, size, spec } = fbxData;
  const isShotgun = item.subType === 'shotgun';
  const isSniper = item.subType === 'sniper';
  const isPistol = item.subType === 'pistol';
  const isDual = Boolean(spec.dualWield);
  const isRevolver = spec.fbxMagKind === 'revolver' || Boolean(item.model.revolver);

  // Match the moving parts' material closely to the weapon's active skin
  const magMat: THREE.Material =
    skin && skin.tier !== 'default'
      ? mats.metalMat.clone()
      : mats.darkMetalMat;
  const accentRibMat: THREE.Material =
    skin && (skin.tier === 'mythic' || skin.tier === 'legendary')
      ? mats.accentMat
      : mats.polymerMat;

  const mark = <T extends THREE.Object3D>(obj: T): T => {
    obj.userData.animated = true;
    animatedSet.add(obj);
    return obj;
  };

  let magMesh: THREE.Object3D = new THREE.Group();
  const magRestPos = new THREE.Vector3(fbxData.magAnchor[0], fbxData.magAnchor[1], fbxData.magAnchor[2]);
  let magBaseRotX = 0;
  let dualLeftMagMesh: THREE.Object3D | null = null;
  let dualLeftMagRestPos: THREE.Vector3 | null = null;
  let boltMesh: THREE.Object3D | null = null;
  const boltRestPos = new THREE.Vector3();
  let pumpMesh: THREE.Object3D | null = null;
  const pumpRestPos = new THREE.Vector3();
  let cylinderMesh: THREE.Object3D | null = null;
  const cylinderRestPos = new THREE.Vector3();

  // Compute receiver & barrel coordinates relative to normalized FBX bounding box
  const halfW = Math.max(0.012, size.x * 0.5);
  const recZ = bounds.min.z + size.z * (isPistol ? 0.56 : 0.58);
  const barrelY = bounds.min.y + size.y * (spec.barrelHeightRatio ?? 0.7);
  const magZ = fbxData.magAnchor[2];

  // Magwell collar plate when baked triangles were removed — prevents hollow gap when mag drops!
  if (spec.bakedMagCut) {
    const [minZF, maxZF, maxYF] = spec.bakedMagCut;
    const cutY = bounds.min.y + size.y * maxYF;
    const cutW = Math.min(size.x * 0.92, 0.036);
    const cutD = Math.max(0.032, (maxZF - minZF) * size.z * 0.72);
    const collar = new THREE.Mesh(beveledBoxGeo(cutW, 0.012, cutD, 0.0018), mats.polymerMat);
    collar.position.set(0, cutY + 0.004, magZ);
    weaponPivot.add(collar);
  }

  // ==================== MAGAZINE / CYLINDER ====================
  if (isRevolver) {
    cylinderMesh = mark(buildFlutedCylinderGroup(mats.metalMat, mats.darkMetalMat, mats.brassMat));
    cylinderRestPos.set(0, barrelY - 0.022, recZ - 0.025);
    cylinderMesh.position.copy(cylinderRestPos);
    weaponPivot.add(cylinderMesh);
    magRestPos.copy(cylinderRestPos);
  } else if (isShotgun) {
    // Tube-fed shotguns load shells one-by-one into loading port + rack pump
    magMesh = mark(new THREE.Group());
    magRestPos.set(0, bounds.min.y + size.y * 0.42, recZ - 0.05);
    magMesh.position.copy(magRestPos);
    weaponPivot.add(magMesh);
  } else if (isDual) {
    magBaseRotX = -0.22;
    const rMag = buildPistolMagGroup(magMat, mats.polymerMat, mats.brassMat, 0.95);
    magRestPos.set(0.115, fbxData.rightHandAnchor[1] - 0.022, fbxData.rightHandAnchor[2] + 0.012);
    rMag.position.copy(magRestPos);
    rMag.rotation.x = magBaseRotX;
    weaponPivot.add(rMag);
    magMesh = mark(rMag);

    const lMag = buildPistolMagGroup(magMat, mats.polymerMat, mats.brassMat, 0.95);
    dualLeftMagRestPos = new THREE.Vector3(-0.115, fbxData.leftHandAnchor[1] - 0.022, fbxData.leftHandAnchor[2] + 0.012);
    lMag.position.copy(dualLeftMagRestPos);
    lMag.rotation.x = magBaseRotX;
    weaponPivot.add(lMag);
    dualLeftMagMesh = mark(lMag);
  } else if (spec.fbxMagKind === 'p90') {
    const p90Mag = new THREE.Group();
    const len = size.z * 0.44;
    addMesh(p90Mag, beveledBoxGeo(0.036, 0.022, len, 0.0025), magMat, 0, 0, 0);
    addMesh(p90Mag, beveledBoxGeo(0.038, 0.006, len * 0.85, 0.001), accentRibMat, 0, 0.012, 0);
    magRestPos.set(0, bounds.max.y - 0.024, bounds.min.z + size.z * 0.36);
    p90Mag.position.copy(magRestPos);
    weaponPivot.add(p90Mag);
    magMesh = mark(p90Mag);
  } else if (spec.fbxMagKind === 'bizon') {
    const drum = new THREE.Group();
    const dLen = size.z * 0.34;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, dLen, 14), magMat);
    cyl.rotation.x = Math.PI / 2;
    drum.add(cyl);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 14), accentRibMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = -dLen * 0.48;
    drum.add(cap);
    magRestPos.set(0, bounds.min.y + size.y * 0.42, bounds.min.z + size.z * 0.34);
    drum.position.copy(magRestPos);
    weaponPivot.add(drum);
    magMesh = mark(drum);
  } else if (spec.fbxMagKind === 'curved') {
    const h = Math.max(0.088, size.y * (item.subType === 'smg' ? 0.56 : 0.62));
    const d = item.subType === 'smg' ? 0.028 : 0.044;
    const w = Math.min(0.026, Math.max(0.02, halfW * 1.15));
    const cutY = spec.bakedMagCut ? bounds.min.y + size.y * spec.bakedMagCut[2] : bounds.min.y + size.y * 0.55;
    magMesh = mark(buildCurvedMagGroup(magMat, accentRibMat, mats.brassMat, h, w, d, item.subType === 'smg' ? 0.018 : 0.028));
    magRestPos.set(0, cutY - h * 0.5 + 0.008, magZ);
    magMesh.position.copy(magRestPos);
    weaponPivot.add(magMesh);
  } else if (spec.fbxMagKind === 'straight') {
    const h = Math.max(0.082, size.y * 0.58);
    const w = Math.min(0.026, Math.max(0.021, halfW * 1.1));
    const d = 0.044;
    const cutY = spec.bakedMagCut ? bounds.min.y + size.y * spec.bakedMagCut[2] : bounds.min.y + size.y * 0.55;
    magBaseRotX = 0.1;
    magMesh = mark(buildStraightMagGroup(magMat, accentRibMat, mats.brassMat, h, w, d));
    magRestPos.set(0, cutY - h * 0.5 + 0.008, magZ);
    magMesh.position.copy(magRestPos);
    magMesh.rotation.x = magBaseRotX;
    weaponPivot.add(magMesh);
  } else if (spec.fbxMagKind === 'sniper') {
    const h = Math.max(0.068, size.y * 0.44);
    const w = Math.min(0.03, Math.max(0.024, halfW * 0.9));
    const d = 0.062;
    const cutY = spec.bakedMagCut ? bounds.min.y + size.y * spec.bakedMagCut[2] : bounds.min.y + size.y * 0.46;
    magMesh = mark(buildStraightMagGroup(magMat, accentRibMat, mats.brassMat, h, w, d));
    magRestPos.set(0, cutY - h * 0.5 + 0.01, magZ);
    magMesh.position.copy(magRestPos);
    weaponPivot.add(magMesh);
  } else if (spec.fbxMagKind === 'smg') {
    const h = Math.max(0.09, size.y * 0.56);
    const w = 0.022;
    const d = 0.03;
    const cutY = spec.bakedMagCut ? bounds.min.y + size.y * spec.bakedMagCut[2] : bounds.min.y + size.y * 0.5;
    magMesh = mark(buildStraightMagGroup(magMat, accentRibMat, mats.brassMat, h, w, d));
    magRestPos.set(0, cutY - h * 0.5 + 0.008, magZ);
    magMesh.position.copy(magRestPos);
    weaponPivot.add(magMesh);
  } else {
    // Standard Pistol (flush grip-seated magazine)
    magBaseRotX = -0.22;
    const scale = item.id === 'deagle' ? 1.18 : 0.96;
    magMesh = mark(buildPistolMagGroup(magMat, mats.polymerMat, mats.brassMat, scale));
    magRestPos.set(0, fbxData.rightHandAnchor[1] - 0.026, fbxData.rightHandAnchor[2] + 0.014);
    magMesh.position.copy(magRestPos);
    magMesh.rotation.x = magBaseRotX;
    weaponPivot.add(magMesh);
  }

  // ==================== BOLT / SLIDE / CHARGING HANDLE ====================
  const chargingHandlePos = new THREE.Vector3();
  if (isDual) {
    // Dual Berettas already handle gun kick in weaponBuilder; add crisp slide rails on right gun
    const sGrp = new THREE.Group();
    const sW = 0.03;
    addMesh(sGrp, beveledBoxGeo(sW, 0.016, 0.088, 0.002), magMat, 0.115, barrelY + 0.012, recZ - 0.012);
    weaponPivot.add(sGrp);
    boltMesh = mark(sGrp);
    boltRestPos.set(0, 0, 0);
    chargingHandlePos.set(0.115, barrelY + 0.018, recZ + 0.015);
  } else if (isSniper) {
    // Sculpted bolt-action handle + oversized tactical knob on the right side of the receiver
    const boltGrp = new THREE.Group();
    // Bolt body bar along receiver slot
    addMesh(boltGrp, new THREE.CylinderGeometry(0.0065, 0.0065, 0.095, 10), mats.chromeMat, 0, 0, 0, Math.PI / 2, 0, 0);
    // Angled stem extending out right
    addMesh(boltGrp, new THREE.CylinderGeometry(0.0042, 0.0048, 0.044, 8), mats.darkMetalMat, 0.02, -0.006, 0.032, 0, 0, -1.25);
    // Knurled teardrop bolt knob
    addMesh(boltGrp, new THREE.SphereGeometry(0.0098, 10, 8), accentRibMat, 0.042, -0.014, 0.032);
    boltRestPos.set(halfW * 0.45, barrelY + 0.006, recZ + 0.015);
    boltGrp.position.copy(boltRestPos);
    weaponPivot.add(boltGrp);
    boltMesh = mark(boltGrp);
    chargingHandlePos.copy(boltRestPos).add(new THREE.Vector3(0.042, -0.008, 0.032));
  } else if (isPistol && !isRevolver) {
    // Clean matching upper slide cap / serration sleeve wrapping the top rear of the pistol slide
    const sGrp = new THREE.Group();
    const sLen = size.z * 0.46;
    const sW = Math.min(0.034, Math.max(0.024, size.x * 0.94));
    addMesh(sGrp, beveledBoxGeo(sW, 0.018, sLen, 0.0022), magMat, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      addMesh(sGrp, beveledBoxGeo(sW + 0.003, 0.014, 0.0035, 0.0005), mats.darkMetalMat, 0, 0, sLen * 0.25 + i * 0.009);
    }
    boltRestPos.set(0, barrelY + 0.006, bounds.min.z + size.z * 0.56);
    sGrp.position.copy(boltRestPos);
    weaponPivot.add(sGrp);
    boltMesh = mark(sGrp);
    chargingHandlePos.copy(boltRestPos).add(new THREE.Vector3(-sW * 0.65, 0.004, sLen * 0.22));
  } else if (!isShotgun && !isRevolver) {
    // Rifle / SMG charging handle knob
    const chGrp = new THREE.Group();
    const isLeftSide = item.id === 'mp5sd' || item.id === 'p90' || item.id === 'aug';
    const side = isLeftSide ? -1 : 1;
    addMesh(chGrp, beveledBoxGeo(0.022, 0.01, 0.022, 0.002), magMat, side * 0.012, 0, 0);
    addMesh(chGrp, beveledBoxGeo(0.012, 0.014, 0.028, 0.002), accentRibMat, side * 0.026, 0, 0.004);
    boltRestPos.set(
      side * Math.max(0.014, halfW * 0.85),
      barrelY + 0.008,
      item.id === 'mp5sd' ? bounds.min.z + size.z * 0.3 : recZ - 0.04,
    );
    chGrp.position.copy(boltRestPos);
    weaponPivot.add(chGrp);
    boltMesh = mark(chGrp);
    chargingHandlePos.copy(boltRestPos).add(new THREE.Vector3(side * 0.024, 0, 0));
  }

  // ==================== SHOTGUN PUMP FOREND ====================
  if (isShotgun) {
    const pGrp = new THREE.Group();
    const pLen = Math.min(0.16, size.z * 0.24);
    const pW = Math.min(0.044, Math.max(0.036, size.x * 1.12));
    addMesh(pGrp, beveledBoxGeo(pW, 0.034, pLen, 0.006), item.id === 'sawed_off' ? mats.woodMat : mats.polymerMat, 0, 0, 0);
    // Crisp grip serration ribs
    for (let i = -3; i <= 3; i++) {
      addMesh(pGrp, beveledBoxGeo(pW + 0.003, 0.032, 0.0045, 0.001), mats.darkMetalMat, 0, 0, i * 0.018);
    }
    pumpRestPos.set(0, barrelY - 0.026, fbxData.leftHandAnchor[2] + 0.01);
    pGrp.position.copy(pumpRestPos);
    weaponPivot.add(pGrp);
    pumpMesh = mark(pGrp);
  }

  const loadingPortPos = new THREE.Vector3(
    0,
    bounds.min.y + size.y * 0.42,
    recZ - (isShotgun ? 0.05 : 0),
  );

  return {
    magMesh,
    magRestPos,
    magBaseRotX,
    magMaterial: magMat,
    dualLeftMagMesh,
    dualLeftMagRestPos,
    boltMesh,
    boltRestPos,
    pumpMesh,
    pumpRestPos,
    cylinderMesh,
    cylinderRestPos,
    loadingPortPos,
    chargingHandlePos,
  };
}
