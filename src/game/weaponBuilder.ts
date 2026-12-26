import * as THREE from 'three';
import { ArsenalItem } from './arsenal';
import { CharacterSkinDef, CosmeticSkinDef, KnifeDef } from './cosmetics';
import { FpsTextures } from './textures';
import {
  extrudeSideProfile,
  flutedRevolverCylinderGeo,
  hollowBarrelGeometry,
  mergeStaticByMaterial,
} from './weaponParts';

export interface DualAltRig {
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Sprite;
  ejectPoint: THREE.Object3D;
  slideMesh: THREE.Object3D;
  slideRestZ: number;
  hammerMesh: THREE.Object3D | null;
  hammerRestRotX: number;
}

export interface WeaponRig {
  root: THREE.Group;
  weaponPivot: THREE.Group;
  handsGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Sprite;
  ejectPoint: THREE.Object3D;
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
  dualAltLeft: DualAltRig | null;
  saturnRingsGroup: THREE.Group | null;
  galaxyCoreGroup: THREE.Group | null;
  auraDotsGroup: THREE.Group | null;
  animatedNebulaTex: THREE.Texture | null;
  adsLocalPos: THREE.Vector3;
  hipLocalPos: THREE.Vector3;
  sightHeightY: number;
}

/** Creates a very subtle orbiting purple dotted particle aura for Legendary Karambit & USP-S Starlight */
function createSubtlePurpleDotAura(
  center: [number, number, number],
  rx: number,
  ry: number,
  rz: number,
  dotCount = 12,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(center[0], center[1], center[2]);
  const dotGeo = new THREE.SphereGeometry(0.0036, 6, 6);
  const lightDotMat = new THREE.MeshBasicMaterial({
    color: 0xd8b4fe,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const deepDotMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
  });

  for (let i = 0; i < dotCount; i++) {
    const mat = i % 2 === 0 ? lightDotMat : deepDotMat;
    const dot = new THREE.Mesh(dotGeo, mat);
    const phase = (i / dotCount) * Math.PI * 2;
    const tilt = ((i % 3) - 1) * 0.42;
    const speed = 0.52 + (i % 4) * 0.14;
    const radiusScale = 0.84 + (i % 3) * 0.16;
    dot.userData.orbit = {
      rx: rx * radiusScale,
      ry: ry * radiusScale,
      rz: rz * radiusScale,
      tilt,
      speed,
      phase,
      bobAmp: 0.006 + (i % 3) * 0.003,
    };
    const px = Math.cos(phase) * rx * radiusScale;
    const pz = Math.sin(phase) * rz * radiusScale;
    dot.position.set(px, Math.sin(phase * 1.5 + tilt) * ry * radiusScale, pz);
    group.add(dot);
  }
  return group;
}

/** Shared frame animation helper for preview & first-person viewmodels (zero GC allocations) */
export function updateWeaponRigEffects(rig: WeaponRig, time: number, dt: number): void {
  if (rig.saturnRingsGroup) {
    rig.saturnRingsGroup.rotation.y += dt * 1.35;
    rig.saturnRingsGroup.rotation.z = -0.22 + Math.sin(time * 1.65) * 0.05;
  }
  if (rig.galaxyCoreGroup) {
    rig.galaxyCoreGroup.rotation.z += dt * 1.85;
    rig.galaxyCoreGroup.rotation.x = Math.sin(time * 1.1) * 0.25;
  }
  if (rig.animatedNebulaTex) {
    rig.animatedNebulaTex.offset.x = (rig.animatedNebulaTex.offset.x + dt * 0.048) % 1;
    rig.animatedNebulaTex.offset.y = (rig.animatedNebulaTex.offset.y + dt * 0.026) % 1;
  }
  if (rig.auraDotsGroup) {
    const children = rig.auraDotsGroup.children;
    for (let i = 0; i < children.length; i++) {
      const dot = children[i];
      const o = dot.userData.orbit as
        | { rx: number; ry: number; rz: number; tilt: number; speed: number; phase: number; bobAmp: number }
        | undefined;
      if (!o) continue;
      const a = o.phase + time * o.speed;
      const cx = Math.cos(a) * o.rx;
      const cz = Math.sin(a) * o.rz;
      const cy = Math.sin(a + o.tilt) * o.ry + Math.sin(time * 1.8 + o.phase) * o.bobAmp;
      dot.position.set(cx, cy, cz);
    }
  }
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

/** Shared extruded trigger guard loop & animated pivoting trigger blade */
function addTriggerAssembly(
  parent: THREE.Object3D,
  matFrame: THREE.Material,
  matAccent: THREE.Material,
  x: number,
  yTop: number,
  zCenter: number,
  scale = 1,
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
  const guardGeo = extrudeSideProfile(guardPts, 0.013 * scale, {
    bevelThickness: 0.0016,
    bevelSize: 0.0014,
    bevelSegments: 1,
    holes: [holePts],
  });
  addPart(parent, guardGeo, matFrame, x, 0, zCenter);

  // Pivoting curved trigger
  const trigPivot = new THREE.Group();
  trigPivot.position.set(x, yTop - 0.004 * scale, zCenter - 0.004 * scale);
  const tPts: [number, number][] = [
    [-0.003 * scale, 0],
    [0.004 * scale, 0],
    [0.009 * scale, -0.022 * scale],
    [0.003 * scale, -0.024 * scale],
    [-0.002 * scale, -0.012 * scale],
  ];
  addPart(trigPivot, extrudeSideProfile(tPts, 0.006 * scale, { bevelThickness: 0.001, bevelSize: 0.0008, bevelSegments: 1 }), matAccent, 0, 0, 0);
  parent.add(trigPivot);
  markAnimated(trigPivot, animatedSet);
  return trigPivot;
}

/** Adds receiver cross-pins, screws, safety switch, and engraved line accents */
function addMechanicalDetails(
  parent: THREE.Object3D,
  bW: number,
  bH: number,
  bLen: number,
  matDark: THREE.Material,
  matSteel: THREE.Material,
  isPistol: boolean,
): void {
  const sideX = bW * 0.5 + 0.0012;
  // Cross-pins / screws along both sides
  const pinCount = isPistol ? 2 : 3;
  for (let i = 0; i < pinCount; i++) {
    const pz = -bLen * (0.2 + i * (isPistol ? 0.34 : 0.25));
    const py = isPistol ? -bH * 0.14 : -bH * 0.12;
    [-sideX, sideX].forEach((sx) => {
      addPart(parent, new THREE.CylinderGeometry(0.0032, 0.0032, 0.003, 6), matSteel, sx, py, pz, 0, 0, Math.PI / 2);
    });
  }
  // Safety / fire selector switch on left side (+X is right side facing shooter? Actually -X is left)
  addPart(parent, new THREE.BoxGeometry(0.006, 0.009, isPistol ? 0.022 : 0.028), matSteel, -sideX - 0.001, bH * 0.05, isPistol ? -0.045 : -0.068, 0.22);
  // Engraved slide/receiver recess trim line on both sides
  [-sideX + 0.0006, sideX - 0.0006].forEach((sx) => {
    addPart(parent, new THREE.BoxGeometry(0.0022, 0.0025, bLen * 0.58), matDark, sx, bH * 0.12, -bLen * 0.54);
  });
}

/** Adds ventilated perforated shroud ring segments (Tec-9, Negev, M249 heat shield) */
function addPerforatedShroud(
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
    addPart(parent, new THREE.CylinderGeometry(r, r, step * 0.42, 10, 1, true), mat, 0, yOffset, z, Math.PI / 2);
  }
  // Side longitudinal stiffening ribs connecting cooling rings
  [-r * 0.94, r * 0.94].forEach((rx) => {
    addPart(parent, new THREE.BoxGeometry(0.004, 0.005, len), mat, rx, yOffset, startZ - len * 0.5);
  });
}

/** Adds visible brass cartridges inside translucent mags (P90, SG 553, AUG) or belt (M249, Negev) */
function addBrassRounds(
  parent: THREE.Object3D,
  count: number,
  startPos: [number, number, number],
  step: [number, number, number],
  rot: [number, number, number],
  brassMat: THREE.Material,
  r = 0.0042,
  len = 0.028,
): void {
  for (let i = 0; i < count; i++) {
    addPart(
      parent,
      new THREE.CylinderGeometry(r * 0.72, r, len, 6),
      brassMat,
      startPos[0] + step[0] * i,
      startPos[1] + step[1] * i,
      startPos[2] + step[2] * i,
      rot[0],
      rot[1],
      rot[2],
    );
  }
}

/** Articulated gloved hand with palm + thumb + 4 curled fingers */
function addGlovedHand(
  parent: THREE.Object3D,
  sleeveMat: THREE.Material,
  gloveMat: THREE.Material,
  skinMat: THREE.Material,
  wristPos: [number, number, number],
  armStart: [number, number, number],
  isRight: boolean,
  curlScale = 1,
): void {
  // Forearm sleeve oriented smoothly from armStart toward wristPos
  const a = new THREE.Vector3(...armStart);
  const b = new THREE.Vector3(...wristPos);
  const dir = new THREE.Vector3().subVectors(b, a);
  const armLen = Math.max(0.14, dir.length());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, armLen, 8), sleeveMat);
  arm.position.copy(mid);
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(arm);

  // Palm & glove cuff
  const hand = new THREE.Group();
  hand.position.set(...wristPos);
  addPart(hand, new THREE.BoxGeometry(0.056, 0.046, 0.068), gloveMat, 0, 0, -0.01);
  addPart(hand, new THREE.CylinderGeometry(0.033, 0.035, 0.022, 8), gloveMat, 0, 0.002, 0.028, Math.PI / 2);

  // 4 curled articulated fingers gripping the weapon
  const fingerSide = isRight ? -1 : 1;
  for (let i = 0; i < 4; i++) {
    const fz = -0.034 + i * 0.013;
    const fLen = (i === 1 || i === 2 ? 0.038 : 0.031) * curlScale;
    const finger = addPart(
      hand,
      new THREE.CylinderGeometry(0.0068, 0.0074, fLen, 6),
      skinMat,
      fingerSide * 0.03,
      -0.002,
      fz,
      0,
      0,
      fingerSide * -0.92,
    );
    // Fingertip pad wrapping underneath
    addPart(finger, new THREE.CylinderGeometry(0.0062, 0.0066, fLen * 0.6, 5), skinMat, fingerSide * -0.006, -fLen * 0.45, 0, 0, 0, fingerSide * -0.6);
  }
  // Opposable thumb on top/inside
  addPart(
    hand,
    new THREE.CylinderGeometry(0.008, 0.009, 0.036, 6),
    skinMat,
    fingerSide * 0.018,
    0.024,
    -0.02,
    0.85,
    0,
    fingerSide * 0.35,
  );
  parent.add(hand);
}

/** Exports reusable beveled knife model (fuller groove + wrapped handle) */
export function buildKnifeModel(
  steelMat: THREE.Material,
  darkMat: THREE.Material,
  brassMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  // Beveled clip-point tactical blade
  const bladePts: [number, number][] = [
    [0.0, -0.016],
    [0.145, -0.014],
    [0.195, 0.002],
    [0.14, 0.018],
    [0.0, 0.02],
  ];
  addPart(g, extrudeSideProfile(bladePts, 0.006, { bevelThickness: 0.0022, bevelSize: 0.0018, bevelSegments: 1 }), steelMat, 0, 0.01, -0.08);
  // Fuller blood groove
  addPart(g, new THREE.BoxGeometry(0.0075, 0.0045, 0.095), darkMat, 0, 0.016, -0.135);
  // Guard cross-piece
  addPart(g, new THREE.BoxGeometry(0.028, 0.056, 0.012), brassMat, 0, 0.008, -0.075);
  // Wrapped ribbed handle
  addPart(g, new THREE.CylinderGeometry(0.014, 0.016, 0.115, 8), darkMat, 0, 0.008, -0.015, Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    addPart(g, new THREE.TorusGeometry(0.0155, 0.0024, 5, 8), brassMat, 0, 0.008, 0.025 - i * 0.017);
  }
  return g;
}

function resolveSkinPatternMap(
  skin: CosmeticSkinDef | null | undefined,
  textures: FpsTextures | null,
): THREE.Texture | null {
  if (!skin || !textures) return textures?.gunMetalTex ?? null;
  if (skin.pattern === 'saturn') return textures.skinTextures.saturn;
  if (skin.pattern === 'galaxy' || skin.pattern === 'starlight') return textures.skinTextures.galaxy;
  if (skin.pattern === 'nebula' || skin.pattern === 'crimson') return textures.skinTextures.nebula;
  if (skin.pattern === 'emerald') return textures.skinTextures.emerald;
  if (skin.pattern === 'gold') return textures.skinTextures.gold;
  return textures.gunMetalTex;
}

export function buildWeaponRig(
  item: ArsenalItem,
  textures: FpsTextures | null,
  includeHands: boolean,
  skin?: CosmeticSkinDef | null,
  charSkin?: CharacterSkinDef | null,
): WeaponRig {
  const root = new THREE.Group();
  const weaponPivot = new THREE.Group();
  const handsGroup = new THREE.Group();
  root.add(weaponPivot);
  if (includeHands) root.add(handsGroup);

  const animatedSet = new Set<THREE.Object3D>();
  const ms = item.model;
  const isSaturnAwp = item.id === 'awp' && skin?.id === 'awp_saturn';
  const skinPatternMap = isSaturnAwp
    ? textures?.saturnConstellationTex ?? resolveSkinPatternMap(skin, textures)
    : resolveSkinPatternMap(skin, textures);
  let animatedNebulaTex: THREE.Texture | null = null;

  // Phase 2-4 PBR Materials (supporting procedural skin textures + MeshPhysicalMaterial clearcoat for Mythic/Legendary)
  const usePhysical = Boolean(skin && (skin.tier === 'mythic' || skin.tier === 'legendary'));
  const metalMat = usePhysical
    ? new THREE.MeshPhysicalMaterial({
        color: isSaturnAwp ? 0xffffff : skin ? skin.primaryColor : ms.metalColor,
        metalness: skin ? skin.metalness : ms.metalness,
        roughness: isSaturnAwp ? 0.16 : skin ? skin.roughness : ms.roughness,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        reflectivity: 1.0,
        map: skinPatternMap,
        roughnessMap: textures?.metalRoughTex ?? null,
        emissive: isSaturnAwp ? 0x3b0764 : skin?.emissiveColor ?? 0x000000,
        emissiveIntensity: isSaturnAwp ? 0.22 : skin?.emissiveIntensity ? skin.emissiveIntensity * 0.35 : 0,
      })
    : new THREE.MeshStandardMaterial({
        color: skin ? skin.primaryColor : ms.metalColor,
        metalness: skin ? skin.metalness : ms.metalness,
        roughness: skin ? skin.roughness : ms.roughness,
        map: skinPatternMap,
        roughnessMap: textures?.metalRoughTex ?? null,
        emissive: skin?.emissiveColor ?? 0x000000,
        emissiveIntensity: skin?.emissiveIntensity ? skin.emissiveIntensity * 0.35 : 0,
      });
  const secMat = usePhysical
    ? new THREE.MeshPhysicalMaterial({
        color: isSaturnAwp ? 0xffffff : skin ? skin.secondaryColor : ms.secondaryColor,
        metalness: 0.72,
        roughness: 0.24,
        clearcoat: 0.9,
        clearcoatRoughness: 0.14,
        map: isSaturnAwp ? textures?.saturnConstellationTex ?? skinPatternMap : skinPatternMap,
        emissive: isSaturnAwp ? 0x240b36 : 0x000000,
        emissiveIntensity: isSaturnAwp ? 0.18 : 0,
      })
    : new THREE.MeshStandardMaterial({
        color: skin ? skin.secondaryColor : ms.secondaryColor,
        metalness: ms.woodColor && !skin ? 0.08 : Math.min(0.68, (skin ? skin.metalness : ms.metalness) * 0.65),
        roughness: ms.woodColor && !skin ? 0.62 : Math.max(0.28, (skin ? skin.roughness : ms.roughness) + 0.14),
        map: ms.woodColor && !skin ? textures?.woodGrainTex ?? null : skin ? skinPatternMap : textures?.polymerTex ?? null,
        bumpMap: ms.woodColor || skin ? null : textures?.polymerBumpTex ?? null,
        bumpScale: ms.woodColor || skin ? 0 : 0.004,
      });
  const woodMat = new THREE.MeshStandardMaterial({
    color: skin ? skin.secondaryColor : ms.woodColor ?? 0x8b4d25,
    metalness: skin ? 0.45 : 0.04,
    roughness: skin ? 0.38 : 0.58,
    map: skin ? skinPatternMap : textures?.woodGrainTex ?? null,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    color: skin ? skin.secondaryColor : 0x1e2328,
    metalness: skin ? 0.35 : 0.08,
    roughness: skin ? 0.45 : 0.78,
    map: textures?.polymerTex ?? null,
    bumpMap: textures?.polymerBumpTex ?? null,
    bumpScale: 0.005,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    metalness: 0.78,
    roughness: 0.36,
    roughnessMap: textures?.metalRoughTex ?? null,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin ? skin.accentColor : ms.accentColor,
    metalness: 0.78,
    roughness: 0.22,
    emissive: skin?.emissiveColor ?? 0x000000,
    emissiveIntensity: skin?.emissiveIntensity ?? 0,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdcb44a,
    metalness: 0.92,
    roughness: 0.22,
    map: textures?.brassTex ?? null,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: skin && skin.tier === 'legendary' ? 0xffe082 : 0xdce2e8,
    metalness: 0.95,
    roughness: 0.14,
    roughnessMap: textures?.metalRoughTex ?? null,
  });
  const translucentMagMat = new THREE.MeshPhysicalMaterial({
    color: 0xb0d0dc,
    metalness: 0.05,
    roughness: 0.18,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const glassMat = new THREE.MeshBasicMaterial({
    color: skin?.accentColor ?? 0x4fc3f7,
    transparent: true,
    opacity: 0.56,
  });
  const redDotMat = new THREE.MeshBasicMaterial({ color: skin?.emissiveColor ?? 0xff3b30 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.92, metalness: 0.02 });

  const muzzlePoint = new THREE.Object3D();
  const ejectPoint = new THREE.Object3D();
  const flashMat = new THREE.SpriteMaterial({
    map: textures?.muzzleFlashTex ?? null,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    color: skin?.tracerColor ?? (item.subType === 'taser' ? 0x00e5ff : 0xffffff),
  });
  const muzzleFlash = new THREE.Sprite(flashMat);
  muzzleFlash.visible = false;
  muzzleFlash.renderOrder = 12;

  let magMesh: THREE.Object3D = new THREE.Group();
  let magRestY = -0.09;
  let boltMesh: THREE.Object3D | null = null;
  let boltRestZ = -0.08;
  let pumpMesh: THREE.Object3D | null = null;
  let pumpRestZ = -0.28;
  let hammerMesh: THREE.Object3D | null = null;
  let hammerRestRotX = -0.35;
  let triggerMesh: THREE.Object3D | null = null;
  let triggerRestRotX = 0;
  let cylinderMesh: THREE.Object3D | null = null;
  let dualAltLeft: DualAltRig | null = null;
  let sightHeightY = ms.bodyH * 0.5 + 0.03;

  // ==================== SPECIAL EQUIPMENT ====================
  if (ms.grenadeKind) {
    buildGrenadeMesh(weaponPivot, ms.grenadeKind, metalMat, secMat, accentMat, brassMat);
    muzzlePoint.position.set(0, 0.08, -0.2);
    ejectPoint.position.set(0.05, 0.05, -0.08);
    sightHeightY = 0.04;
  } else if (ms.gearKind) {
    buildGearMesh(weaponPivot, ms.gearKind, metalMat, secMat, accentMat, brassMat);
    muzzlePoint.position.set(0, 0, -0.2);
    sightHeightY = 0.04;
  } else if (ms.taser) {
    // Zeus x27: yellow-black beveled taser with twin prongs & cyan charge bar
    const framePts: [number, number][] = [
      [-0.03, -0.025],
      [0.14, -0.02],
      [0.155, 0.006],
      [0.15, 0.036],
      [-0.02, 0.038],
      [-0.035, 0.015],
    ];
    addPart(weaponPivot, extrudeSideProfile(framePts, 0.048, { bevelThickness: 0.005, bevelSize: 0.004 }), secMat, 0, 0, -0.06);
    addPart(weaponPivot, new THREE.BoxGeometry(0.05, 0.026, 0.14), polymerMat, 0, 0.016, -0.14);
    const gripPts: [number, number][] = [
      [-0.018, -0.02],
      [0.028, -0.02],
      [0.012, -0.11],
      [-0.036, -0.106],
    ];
    addPart(weaponPivot, extrudeSideProfile(gripPts, 0.038, { bevelThickness: 0.004, bevelSize: 0.003 }), polymerMat, 0, 0, -0.04);
    triggerMesh = addTriggerAssembly(weaponPivot, polymerMat, accentMat, 0, -0.018, -0.085, 0.85, animatedSet);
    addPart(weaponPivot, hollowBarrelGeometry(0.006, 0.003, 0.055, 8), chromeMat, -0.015, 0.01, -0.235);
    addPart(weaponPivot, hollowBarrelGeometry(0.006, 0.003, 0.055, 8), chromeMat, 0.015, 0.01, -0.235);
    addPart(weaponPivot, new THREE.BoxGeometry(0.022, 0.007, 0.044), new THREE.MeshBasicMaterial({ color: 0x00e5ff }), 0, 0.041, -0.1);
    muzzlePoint.position.set(0, 0.01, -0.27);
    muzzleFlash.scale.set(0.36, 0.36, 1);
    sightHeightY = 0.052;
  } else if (ms.dualWield) {
    // ==================== DUAL BERETTAS (open-top slide, wood grip, alternate fire!) ====================
    const buildBeretta = (ox: number) => {
      const g = new THREE.Group();
      g.position.set(ox, 0, 0);
      // Lower beveled frame
      const fPts: [number, number][] = [
        [-0.025, -0.018], [0.165, -0.012], [0.17, 0.006], [0.06, 0.01], [-0.025, 0.008],
      ];
      addPart(g, extrudeSideProfile(fPts, 0.036, { bevelThickness: 0.003, bevelSize: 0.002 }), metalMat, 0, 0, -0.04);
      // Open-top slide rails showing silver barrel!
      const sGroup = new THREE.Group();
      markAnimated(sGroup, animatedSet);
      addPart(sGroup, new THREE.BoxGeometry(0.038, 0.026, 0.13), metalMat, 0, 0.022, -0.03);
      addPart(sGroup, new THREE.BoxGeometry(0.008, 0.02, 0.11), metalMat, -0.015, 0.02, -0.13);
      addPart(sGroup, new THREE.BoxGeometry(0.008, 0.02, 0.11), metalMat, 0.015, 0.02, -0.13);
      // Rear serrations
      for (let i = 0; i < 4; i++) {
        addPart(sGroup, new THREE.BoxGeometry(0.041, 0.018, 0.003), darkMetalMat, 0, 0.022, 0.012 - i * 0.009);
      }
      g.add(sGroup);
      // Exposed chrome hollow barrel
      addPart(g, hollowBarrelGeometry(0.0105, 0.0065, 0.17, 12), chromeMat, 0, 0.02, -0.2);
      // Wood grip panels
      const gpPts: [number, number][] = [[-0.012, -0.014], [0.032, -0.014], [0.01, -0.105], [-0.038, -0.10]];
      addPart(g, extrudeSideProfile(gpPts, 0.034, { bevelThickness: 0.003, bevelSize: 0.002 }), woodMat, 0, 0, -0.01);
      addTriggerAssembly(g, metalMat, accentMat, 0, -0.014, -0.072, 0.9, animatedSet);
      // Exposed hammer
      const ham = new THREE.Group();
      ham.position.set(0, 0.018, 0.025);
      addPart(ham, new THREE.BoxGeometry(0.009, 0.024, 0.012), chromeMat, 0, 0.008, 0.004, -0.3);
      g.add(ham);
      markAnimated(ham, animatedSet);
      // Front/rear sights
      addPart(g, new THREE.BoxGeometry(0.006, 0.012, 0.012), accentMat, 0, 0.034, -0.21);
      weaponPivot.add(g);
      return { g, sGroup, ham };
    };
    const rightB = buildBeretta(0.115);
    const leftB = buildBeretta(-0.115);
    boltMesh = rightB.sGroup;
    boltRestZ = 0;
    hammerMesh = rightB.ham;
    hammerRestRotX = -0.35;

    const lMuzzle = new THREE.Object3D();
    lMuzzle.position.set(-0.115, 0.02, -0.295);
    const lFlash = new THREE.Sprite(flashMat.clone());
    lFlash.visible = false;
    lFlash.scale.set(0.28, 0.28, 1);
    lFlash.renderOrder = 12;
    lMuzzle.add(lFlash);
    weaponPivot.add(lMuzzle);

    const lEject = new THREE.Object3D();
    lEject.position.set(-0.145, 0.04, -0.08);
    weaponPivot.add(lEject);

    dualAltLeft = {
      muzzlePoint: lMuzzle,
      muzzleFlash: lFlash,
      ejectPoint: lEject,
      slideMesh: leftB.sGroup,
      slideRestZ: 0,
      hammerMesh: leftB.ham,
      hammerRestRotX: -0.35,
    };

    magMesh = markAnimated(
      addPart(weaponPivot, new THREE.BoxGeometry(0.022, 0.075, 0.034), chromeMat, 0.115, -0.068, -0.005, -0.28),
      animatedSet,
    );
    magRestY = -0.068;
    muzzlePoint.position.set(0.115, 0.02, -0.295);
    ejectPoint.position.set(0.145, 0.04, -0.08);
    muzzleFlash.scale.set(0.28, 0.28, 1);
    sightHeightY = 0.044;
  } else {
    // ==================== STANDARD & SIGNATURE MULTI-PART FIREARMS ====================
    const isPistol = item.subType === 'pistol';
    const bLen = ms.bodyLen;
    const bH = ms.bodyH;
    const bW = ms.bodyW;
    const barrelStartZ = -bLen;
    const isBullpup = ms.stock === 'bullpup';
    const id = item.id;

    // 1. Extruded Lower Receiver / Frame (unique contours!)
    const lowerPts: [number, number][] = isPistol
      ? id === 'tec9'
        ? [[-0.02, -bH * 0.42], [bLen * 0.96, -bH * 0.36], [bLen, bH * 0.08], [0, bH * 0.1]]
        : [[-0.03, -bH * 0.38], [bLen * 0.98, -bH * 0.34], [bLen, 0.004], [bLen * 0.3, 0.004], [-0.032, -0.006]]
      : id === 'awp'
        ? [[-0.22, -bH * 0.52], [bLen, -bH * 0.36], [bLen, bH * 0.14], [0, bH * 0.16], [-0.24, bH * 0.08]]
        : id === 'p90'
          ? [[-0.17, -bH * 0.46], [bLen * 0.92, -bH * 0.38], [bLen, 0.02], [bLen * 0.85, bH * 0.44], [-0.14, bH * 0.42], [-0.2, 0.04]]
          : id === 'nova'
            ? [[-0.18, -bH * 0.48], [bLen, -bH * 0.34], [bLen, bH * 0.24], [0.06, bH * 0.36], [-0.2, 0.04]]
            : [[-0.02, -bH * 0.44], [bLen, -bH * 0.38], [bLen, bH * 0.16], [0, bH * 0.16]];

    // Real thumbhole cutout for AWP & P90!
    const lowerHoles: [number, number][][] | undefined =
      id === 'awp'
        ? [[[-0.16, -bH * 0.34], [-0.07, -bH * 0.26], [-0.07, 0.02], [-0.16, 0.0]]]
        : id === 'p90'
          ? [[[-0.11, -bH * 0.22], [0.0, -bH * 0.18], [-0.02, bH * 0.16], [-0.11, bH * 0.12]]]
          : undefined;

    const lowerMat =
      id === 'awp'
        ? secMat
        : isPistol
          ? id === 'deagle' || id === 'r8_revolver'
            ? metalMat
            : polymerMat
          : id === 'scar20' || id === 'aug'
            ? metalMat
            : metalMat;

    addPart(
      weaponPivot,
      extrudeSideProfile(lowerPts, bW, { bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, holes: lowerHoles }),
      lowerMat,
      0,
      0,
      0,
    );

    // 2. Under-rail on modern tactical pistols (Glock-18, USP-S, P250, Five-SeveN)
    if (isPistol && (id === 'glock18' || id === 'usps' || id === 'p250' || id === 'fiveseven')) {
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.68, 0.008, bLen * 0.36), darkMetalMat, 0, -bH * 0.38, -bLen * 0.72);
      for (let i = 0; i < 3; i++) {
        addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.72, 0.004, 0.006), polymerMat, 0, -bH * 0.42, -bLen * (0.58 + i * 0.12));
      }
    }

    // 3. Upper Receiver / Animated Slide (unique shape per pistol/rifle!)
    const slideGroup = new THREE.Group();
    if (isPistol && id !== 'r8_revolver' && id !== 'tec9') {
      markAnimated(slideGroup, animatedSet);
      const slideW = id === 'cz75' ? bW * 0.8 : bW * 0.96; // CZ75 slide rides INSIDE the frame!
      const slidePts: [number, number][] =
        id === 'deagle'
          ? [[-0.025, 0.004], [bLen * 1.02, 0.006], [bLen * 1.02, bH * 0.5], [bLen * 0.4, bH * 0.56], [-0.02, bH * 0.48]]
          : id === 'p2000'
            ? [[-0.022, 0.004], [bLen * 0.96, 0.004], [bLen, bH * 0.34], [bLen * 0.88, bH * 0.46], [-0.018, bH * 0.44]]
            : id === 'p250'
              ? [[-0.022, 0.004], [bLen * 0.98, 0.004], [bLen * 0.92, bH * 0.48], [-0.018, bH * 0.48]]
              : id === 'fiveseven'
                ? [[-0.025, 0.004], [bLen * 1.04, 0.004], [bLen * 1.02, bH * 0.42], [-0.022, bH * 0.44]]
                : [[-0.024, 0.004], [bLen, 0.004], [bLen, bH * 0.48], [-0.02, bH * 0.48]];

      addPart(
        slideGroup,
        extrudeSideProfile(slidePts, slideW, { bevelThickness: 0.0045, bevelSize: 0.0032, bevelSegments: 2 }),
        id === 'fiveseven' ? polymerMat : metalMat,
        0,
        0,
        0,
      );
      // Rear serration grooves
      const serrCount = id === 'glock18' ? 6 : 5;
      for (let i = 0; i < serrCount; i++) {
        addPart(slideGroup, new THREE.BoxGeometry(slideW + 0.003, bH * 0.34, 0.0032), darkMetalMat, 0, bH * 0.26, 0.01 - i * 0.009);
      }
      // Deagle ribbed triangular barrel shroud top
      if (id === 'deagle') {
        for (let r = 0; r < 6; r++) {
          addPart(slideGroup, new THREE.BoxGeometry(bW * 0.72, 0.007, 0.008), chromeMat, 0, bH * 0.56, -bLen * (0.48 + r * 0.08));
        }
      }
      // Recessed ejection port on right side
      addPart(slideGroup, new THREE.BoxGeometry(0.006, bH * 0.24, bLen * 0.24), darkMetalMat, slideW * 0.49, bH * 0.3, -bLen * 0.44);
      weaponPivot.add(slideGroup);
      boltMesh = slideGroup;
      boltRestZ = 0;
    } else if (id === 'tec9') {
      // Iconic cylindrical tube receiver
      addPart(weaponPivot, new THREE.CylinderGeometry(bW * 0.48, bW * 0.48, bLen * 1.02, 12), metalMat, 0, bH * 0.22, -bLen * 0.5, Math.PI / 2);
      const knob = markAnimated(
        addPart(weaponPivot, new THREE.CylinderGeometry(0.008, 0.008, 0.036, 8), chromeMat, -bW * 0.62, bH * 0.22, -bLen * 0.36, 0, 0, Math.PI / 2),
        animatedSet,
      );
      boltMesh = knob;
      boltRestZ = -bLen * 0.36;
    } else if (!isPistol && id !== 'p90') {
      // Extruded bevelled upper receiver for rifles/SMGs/shotguns/MGs/snipers
      const upPts: [number, number][] =
        id === 'famas'
          ? [[-0.02, bH * 0.14], [bLen * 0.96, bH * 0.14], [bLen * 0.94, bH * 0.5], [bLen * 0.72, bH * 0.88], [0.04, bH * 0.88], [-0.02, bH * 0.5]]
          : [[-0.015, bH * 0.14], [bLen * 0.98, bH * 0.14], [bLen * 0.96, bH * 0.5], [0, bH * 0.52]];
      const upHoles: [number, number][][] | undefined =
        id === 'famas'
          ? [[[0.08, bH * 0.52], [bLen * 0.68, bH * 0.52], [bLen * 0.62, bH * 0.74], [0.14, bH * 0.74]]]
          : undefined;

      addPart(
        weaponPivot,
        extrudeSideProfile(upPts, bW * 0.94, { bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, holes: upHoles }),
        id === 'm4a4' || id === 'm4a1s' || id === 'scar20' ? metalMat : metalMat,
        0,
        0,
        0,
      );
      // Recessed ejection port plate + brass bolt carrier glint
      addPart(weaponPivot, new THREE.BoxGeometry(0.006, bH * 0.22, bLen * 0.18), darkMetalMat, bW * 0.48, bH * 0.3, -bLen * 0.38);
      addPart(weaponPivot, new THREE.BoxGeometry(0.004, bH * 0.14, bLen * 0.14), chromeMat, bW * 0.49, bH * 0.3, -bLen * 0.38);
      // M4A4 Forward Assist button
      if (id === 'm4a4') {
        addPart(weaponPivot, new THREE.CylinderGeometry(0.011, 0.011, 0.032, 8), darkMetalMat, bW * 0.56, bH * 0.3, -bLen * 0.14, 0.4, 0, Math.PI / 2);
      }
      // Top Picatinny Rail teeth (non-wood modern guns)
      if (!ms.woodColor && id !== 'famas' && id !== 'mac10') {
        const railLen = id === 'scar20' ? bLen * 1.15 : bLen * 0.76;
        addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.46, 0.01, railLen), darkMetalMat, 0, bH * 0.54, -railLen * 0.5 - 0.02);
        const teeth = Math.floor(railLen / 0.032);
        for (let t = 0; t < teeth; t++) {
          addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.48, 0.005, 0.01), polymerMat, 0, bH * 0.59, -0.04 - t * 0.032);
        }
      }
      // MAC-10 top cocking knob
      if (id === 'mac10') {
        const ck = markAnimated(
          addPart(weaponPivot, new THREE.CylinderGeometry(0.014, 0.014, 0.024, 10), chromeMat, 0, bH * 0.58, -bLen * 0.44),
          animatedSet,
        );
        boltMesh = ck;
        boltRestZ = -bLen * 0.44;
      }
    }

    // 4. Exposed Hammer on hammer-fired pistols (USP-S, P2000, P250, CZ75, Deagle, R8)
    if (isPistol && (id === 'usps' || id === 'p2000' || id === 'p250' || id === 'cz75' || id === 'deagle' || id === 'r8_revolver')) {
      const ham = new THREE.Group();
      ham.position.set(0, id === 'r8_revolver' ? bH * 0.26 : bH * 0.34, id === 'r8_revolver' ? -0.008 : 0.012);
      const hSize = id === 'deagle' || id === 'r8_revolver' ? 1.25 : 1.0;
      addPart(ham, new THREE.BoxGeometry(0.011, 0.022 * hSize, 0.014 * hSize), chromeMat, 0, 0.008 * hSize, 0.004, -0.35);
      weaponPivot.add(ham);
      hammerMesh = markAnimated(ham, animatedSet);
      hammerRestRotX = -0.35;
    }

    // 5. Stippled Textured Grip (with P2000 finger grooves, P250 grip panels, Sawed-Off tape!)
    if (id !== 'awp' && id !== 'p90' && id !== 'nova') {
      const gPts: [number, number][] = isPistol
        ? [[-0.012, -bH * 0.2], [0.032, -bH * 0.2], [0.01, -0.112], [-0.04, -0.106]]
        : [[-0.01, -bH * 0.28], [0.032, -bH * 0.28], [0.008, -0.125], [-0.038, -0.12]];
      const gripMat = id === 'sawed_off' || (ms.woodColor && isPistol) ? woodMat : polymerMat;
      addPart(
        weaponPivot,
        extrudeSideProfile(gPts, bW * 0.74, { bevelThickness: 0.0035, bevelSize: 0.0025 }),
        gripMat,
        0,
        0,
        isPistol ? -0.02 : -0.055,
      );
      // P2000 finger grooves + side decocker
      if (id === 'p2000') {
        for (let f = 0; f < 3; f++) {
          addPart(weaponPivot, new THREE.CylinderGeometry(0.018, 0.018, 0.012, 8), darkMetalMat, 0, -0.048 - f * 0.018, -0.052, 0, 0, Math.PI / 2);
        }
        addPart(weaponPivot, new THREE.BoxGeometry(0.008, 0.018, 0.014), chromeMat, -bW * 0.52, bH * 0.02, -0.018);
      }
      // P250 textured side grip panels
      if (id === 'p250') {
        [-bW * 0.39, bW * 0.39].forEach((gx) => {
          addPart(weaponPivot, new THREE.BoxGeometry(0.004, 0.068, 0.032), secMat, gx, -0.062, -0.024, -0.26);
        });
      }
      // Sawed-off grip tape wrap
      if (id === 'sawed_off') {
        addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.8, 0.024, 0.048), tapeMat, 0, -0.068, -0.06, -0.28);
      }
    }

    // 6. Trigger Guard + Animated Trigger
    triggerMesh = addTriggerAssembly(
      weaponPivot,
      isPistol ? polymerMat : darkMetalMat,
      accentMat,
      0,
      -bH * 0.34,
      isPistol ? -0.088 : -0.105,
      isPistol ? 0.95 : 1.05,
      animatedSet,
    );

    // 7. Handguard / Forend (AK wood grain, M4 ribbed, perforated Negev/M249/Tec-9!)
    if (!isPistol && id !== 'p90') {
      const hgLen = id === 'scar20' ? bLen * 0.54 : bLen * 0.44;
      const hgMat = ms.woodColor ? woodMat : secMat;
      if (id === 'negev' || id === 'm249') {
        addPerforatedShroud(weaponPivot, bW * 0.46, barrelStartZ + 0.04, hgLen, 7, id === 'negev' ? secMat : darkMetalMat, bH * 0.14);
        // M249 carry handle
        if (id === 'm249') {
          addPart(weaponPivot, new THREE.BoxGeometry(0.016, 0.042, 0.016), darkMetalMat, 0, bH * 0.62, barrelStartZ + 0.02);
          addPart(weaponPivot, new THREE.BoxGeometry(0.022, 0.018, 0.11), polymerMat, 0, bH * 0.78, barrelStartZ + 0.06);
        }
      } else if (id === 'ak47') {
        // Wood upper & lower handguard + gas tube above barrel
        addPart(weaponPivot, extrudeSideProfile([[0, -bH * 0.2], [hgLen, -bH * 0.14], [hgLen, bH * 0.28], [0, bH * 0.32]], bW * 0.96, { bevelThickness: 0.004, bevelSize: 0.003 }), woodMat, 0, 0, barrelStartZ + 0.03);
        addPart(weaponPivot, new THREE.CylinderGeometry(0.01, 0.01, ms.barrelLen * 0.56, 8), darkMetalMat, 0, bH * 0.36, barrelStartZ - ms.barrelLen * 0.26, Math.PI / 2);
      } else if (id === 'm4a4' || id === 'm4a1s') {
        // Ribbed round polymer handguard
        addPart(weaponPivot, new THREE.CylinderGeometry(bW * 0.46, bW * 0.48, hgLen, 10), secMat, 0, bH * 0.12, barrelStartZ - hgLen * 0.32, Math.PI / 2);
        for (let r = 0; r < 6; r++) {
          addPart(weaponPivot, new THREE.TorusGeometry(bW * 0.48, 0.0035, 5, 10), darkMetalMat, 0, bH * 0.12, barrelStartZ - 0.04 - r * (hgLen / 6.5));
        }
      } else if (id === 'mag7') {
        // Blocky short pump front
        addPart(weaponPivot, new THREE.BoxGeometry(bW * 1.12, bH * 0.78, hgLen), secMat, 0, bH * 0.04, barrelStartZ - hgLen * 0.25);
      } else {
        addPart(weaponPivot, extrudeSideProfile([[0, -bH * 0.22], [hgLen, -bH * 0.16], [hgLen, bH * 0.24], [0, bH * 0.28]], bW * 1.0, { bevelThickness: 0.004, bevelSize: 0.003 }), hgMat, 0, 0, barrelStartZ + 0.03);
      }
    }

    // 8. R8 Revolver: Solid Top-Strap Frame, Rear Shield, 8-Chamber Fluted Rotating Cylinder + Full Under-Barrel Lug!
    if (ms.revolver) {
      // Rear recoil shield connecting grip/frame up to top strap
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.88, bH * 0.66, 0.068), metalMat, 0, bH * 0.14, -0.042);
      // Forward frame yoke ahead of cylinder
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.86, bH * 0.64, 0.064), metalMat, 0, bH * 0.14, -bLen + 0.032);
      // Top strap bridge + full-length Picatinny rail running over cylinder & barrel
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.68, 0.018, bLen + ms.barrelLen * 0.86), metalMat, 0, bH * 0.44, -(bLen + ms.barrelLen * 0.86) * 0.5 - 0.012);
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.48, 0.009, bLen * 0.72), darkMetalMat, 0, bH * 0.54, -bLen * 0.5);
      // 8-chamber fluted cylinder centered cleanly in the frame window
      const cylGeo = flutedRevolverCylinderGeo(0.037, 0.088, 8);
      const cyl = addPart(weaponPivot, cylGeo, chromeMat, 0, bH * 0.14, -bLen * 0.48);
      addPart(cyl, new THREE.CylinderGeometry(0.009, 0.009, 0.096, 6), darkMetalMat, 0, 0, 0, Math.PI / 2);
      cylinderMesh = markAnimated(cyl, animatedSet);
      // Full barrel shroud & heavy under-barrel lug
      addPart(weaponPivot, new THREE.BoxGeometry(0.034, 0.048, ms.barrelLen * 0.96), metalMat, 0, bH * 0.08, barrelStartZ - ms.barrelLen * 0.48);
    }

    // 9. Barrel with REAL Hollow Muzzle (LatheGeometry!)
    addPart(
      weaponPivot,
      hollowBarrelGeometry(ms.barrelR, ms.barrelR * 0.62, ms.barrelLen, 14),
      chromeMat,
      0,
      bH * 0.18,
      barrelStartZ - ms.barrelLen * 0.5,
    );

    // Tec-9 perforated cylindrical barrel shroud
    if (id === 'tec9') {
      addPerforatedShroud(weaponPivot, ms.barrelR * 1.45, barrelStartZ + 0.01, ms.barrelLen * 0.9, 6, darkMetalMat, bH * 0.18);
    }

    // Shotgun mag tube + brass shell side saddle
    if (item.subType === 'shotgun') {
      addPart(weaponPivot, new THREE.CylinderGeometry(ms.barrelR * 0.82, ms.barrelR * 0.82, ms.barrelLen * 0.88, 10), metalMat, 0, -bH * 0.14, barrelStartZ - ms.barrelLen * 0.42, Math.PI / 2);
      [-0.08, -0.13, -0.18, -0.23].forEach((sz) => {
        addPart(weaponPivot, new THREE.CylinderGeometry(0.01, 0.01, 0.048, 8), brassMat, -bW * 0.56, 0.01, sz);
      });
    }

    // 10. Suppressor or Machined Muzzle Brake
    let muzzleZ = barrelStartZ - ms.barrelLen;
    if (ms.silencerLen && ms.silencerR) {
      const sGeo = hollowBarrelGeometry(ms.silencerR, ms.barrelR * 0.6, ms.silencerLen, 14);
      addPart(weaponPivot, sGeo, darkMetalMat, 0, bH * 0.18, muzzleZ - ms.silencerLen * 0.5 + 0.018);
      // Ribbed rings on MP5-SD integrated suppressor
      if (id === 'mp5sd') {
        for (let r = 0; r < 6; r++) {
          addPart(weaponPivot, new THREE.TorusGeometry(ms.silencerR * 1.03, 0.003, 5, 12), polymerMat, 0, bH * 0.18, muzzleZ - 0.02 - r * 0.032);
        }
      }
      muzzleZ -= ms.silencerLen - 0.018;
    } else if (!isPistol || id === 'mac10') {
      // Slotted muzzle brake / threaded collar
      addPart(weaponPivot, hollowBarrelGeometry(ms.barrelR * 1.48, ms.barrelR * 0.68, 0.052, 10), id === 'awp' ? darkMetalMat : accentMat, 0, bH * 0.18, muzzleZ - 0.02);
      muzzleZ -= 0.048;
    }

    // 11. Magazine (distinct silhouette + visible brass rounds on P90/SG553/AUG/M249/Negev!)
    if (ms.mag !== 'none') {
      const magZ = isBullpup ? 0.04 : -bLen * (id === 'tec9' ? 0.86 : 0.52);
      if (ms.mag === 'pistol') {
        magMesh = addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.52, 0.115, 0.042), secMat, 0, -0.075, -0.022, -0.28);
        magRestY = -0.075;
        // CZ75 spare front mag grip under rail
        if (id === 'cz75') {
          addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.48, 0.09, 0.036), secMat, 0, -0.068, -bLen * 0.72, 0.16);
        }
      } else if (ms.mag === 'curved') {
        const g = new THREE.Group();
        const cMat = id === 'sg553' || id === 'aug' ? translucentMagMat : ms.woodColor ? accentMat : secMat;
        const magPts: [number, number][] = [[-0.026, 0.055], [0.028, 0.055], [0.052, -0.06], [0.026, -0.145], [-0.02, -0.135], [0.002, -0.055]];
        addPart(g, extrudeSideProfile(magPts, bW * 0.52, { bevelThickness: 0.003, bevelSize: 0.002 }), cMat, 0, 0, 0);
        // Ribs on AK/Galil steel mags
        if (id === 'ak47' || id === 'galil') {
          for (let r = 0; r < 4; r++) {
            addPart(g, new THREE.BoxGeometry(bW * 0.56, 0.006, 0.048), darkMetalMat, 0, 0.02 - r * 0.034, -0.01 - r * 0.008, 0.25);
          }
        }
        // Visible brass cartridges inside translucent SG553/AUG mags!
        if (id === 'sg553' || id === 'aug') {
          addBrassRounds(g, 5, [0, 0.025, 0], [0, -0.026, -0.004], [Math.PI / 2, 0, 0], brassMat, 0.0045, 0.036);
        }
        g.position.set(0, -0.088, magZ);
        weaponPivot.add(g);
        magMesh = g;
        magRestY = -0.088;
      } else if (ms.mag === 'straight') {
        if (isSaturnAwp) {
          // Mythic AWP Saturn: sculpted obsidian armor mag + glowing purple-gold plasma core window
          const g = new THREE.Group();
          const magOuterPts: [number, number][] = [
            [-0.028, 0.086],
            [0.032, 0.086],
            [0.036, -0.078],
            [-0.024, -0.086],
          ];
          addPart(g, extrudeSideProfile(magOuterPts, bW * 0.54, { bevelThickness: 0.003, bevelSize: 0.002 }), darkMetalMat, 0, 0, 0);
          // Gold baseplate & side trim ribs
          addPart(g, new THREE.BoxGeometry(bW * 0.62, 0.016, 0.068), accentMat, 0, -0.085, 0.004, 0.06);
          const magGlowMat = new THREE.MeshStandardMaterial({
            color: 0xe879f9,
            emissive: 0xa855f7,
            emissiveIntensity: 1.15,
            roughness: 0.18,
            metalness: 0.25,
          });
          [-bW * 0.28, bW * 0.28].forEach((mx) => {
            addPart(g, new THREE.BoxGeometry(0.005, 0.115, 0.026), magGlowMat, mx, 0.0, 0.004, 0.05);
          });
          addPart(g, new THREE.BoxGeometry(bW * 0.58, 0.01, 0.062), accentMat, 0, 0.038, 0.004, 0.05);
          g.position.set(0, -0.105, magZ);
          weaponPivot.add(g);
          magMesh = g;
          magRestY = -0.105;
        } else {
          magMesh = addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.52, 0.175, 0.058), secMat, 0, -0.105, magZ, 0.05);
          magRestY = -0.105;
        }
      } else if (ms.mag === 'box' || ms.mag === 'drum') {
        // M249 & Negev belt-fed ammo box + visible linked brass ammo belt!
        const g = new THREE.Group();
        addPart(g, new THREE.BoxGeometry(0.112, 0.135, 0.12), secMat, 0, 0, 0);
        addPart(g, new THREE.BoxGeometry(0.118, 0.018, 0.124), darkMetalMat, 0, 0.064, 0);
        // Visible brass belt rising from box right side into receiver feed tray
        addBrassRounds(g, 6, [0.052, 0.072, 0.01], [0.004, 0.015, 0], [Math.PI / 2, 0, 0], brassMat, 0.006, 0.044);
        g.position.set(0, -0.108, -bLen * 0.46);
        weaponPivot.add(g);
        magMesh = g;
        magRestY = -0.108;
      } else if (ms.mag === 'helix') {
        // PP-Bizon 64-round cylindrical helical drum under barrel
        const g = new THREE.Group();
        addPart(g, new THREE.CylinderGeometry(0.03, 0.03, 0.28, 14), secMat, 0, 0, 0, Math.PI / 2);
        for (let i = 0; i < 6; i++) {
          addPart(g, new THREE.TorusGeometry(0.0305, 0.0025, 5, 14), darkMetalMat, 0, 0, -0.11 + i * 0.044);
        }
        g.position.set(0, -0.052, -bLen * 0.85);
        weaponPivot.add(g);
        magMesh = g;
        magRestY = -0.052;
      } else if (ms.mag === 'p90') {
        // P90 translucent 50-rd flat top mag WITH visible stacked brass rounds!
        const g = new THREE.Group();
        addPart(g, new THREE.BoxGeometry(0.06, 0.032, 0.28), translucentMagMat, 0, 0, 0);
        addBrassRounds(g, 10, [0, 0, -0.11], [0, 0, 0.024], [0, 0, Math.PI / 2], brassMat, 0.0048, 0.044);
        g.position.set(0, bH * 0.56, -bLen * 0.48);
        weaponPivot.add(g);
        magMesh = g;
        magRestY = bH * 0.56;
      }
      markAnimated(magMesh, animatedSet);
    }

    // 12. Stocks (unique extruded profiles!)
    if (ms.stock === 'wood' && id !== 'sawed_off') {
      const stPts: [number, number][] = [[-0.24, -0.092], [-0.01, -0.032], [-0.01, 0.034], [-0.24, 0.012]];
      addPart(weaponPivot, extrudeSideProfile(stPts, bW * 0.72, { bevelThickness: 0.004, bevelSize: 0.003 }), woodMat, 0, 0, 0);
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.75, 0.105, 0.02), darkMetalMat, 0, -0.04, 0.245);
    } else if (ms.stock === 'solid' && id !== 'awp' && id !== 'nova') {
      const stPts: [number, number][] = [[-0.23, -0.072], [-0.01, -0.025], [-0.01, 0.032], [-0.23, 0.02]];
      addPart(weaponPivot, extrudeSideProfile(stPts, bW * 0.72, { bevelThickness: 0.004, bevelSize: 0.003 }), polymerMat, 0, 0, 0);
      // G3SG1 adjustable cheek rest!
      if (id === 'g3sg1') {
        addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.68, 0.028, 0.1), secMat, 0, 0.04, 0.12);
      }
    } else if (ms.stock === 'skeleton') {
      const skPts: [number, number][] = [[-0.22, -0.068], [0, -0.02], [0, 0.032], [-0.22, 0.024]];
      const skHole: [number, number][][] = [[[-0.19, -0.042], [-0.03, -0.008], [-0.03, 0.012], [-0.19, 0.006]]];
      addPart(weaponPivot, extrudeSideProfile(skPts, 0.026, { bevelThickness: 0.003, bevelSize: 0.002, holes: skHole }), metalMat, 0, 0, 0);
      addPart(weaponPivot, new THREE.BoxGeometry(0.044, 0.095, 0.022), polymerMat, 0, -0.022, 0.225);
    } else if (ms.stock === 'folding' || ms.stock === 'wire') {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.006, 0.006, 0.19, 6), metalMat, -0.018, 0.01, 0.095, Math.PI / 2);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.006, 0.006, 0.19, 6), metalMat, 0.018, 0.01, 0.095, Math.PI / 2);
      addPart(weaponPivot, new THREE.BoxGeometry(0.052, 0.078, 0.02), polymerMat, 0, -0.01, 0.195);
    } else if (ms.stock === 'bullpup' && id !== 'p90') {
      const bpPts: [number, number][] = [[-0.19, -bH * 0.44], [0, -bH * 0.42], [0, bH * 0.26], [-0.19, bH * 0.18]];
      addPart(weaponPivot, extrudeSideProfile(bpPts, bW * 0.88, { bevelThickness: 0.004, bevelSize: 0.003 }), id === 'aug' ? metalMat : secMat, 0, 0, 0);
      addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.9, bH * 0.68, 0.022), polymerMat, 0, -bH * 0.1, 0.195);
    }

    // 13. Animated Pump / Bolt Handle
    if (ms.pumpAction) {
      pumpRestZ = barrelStartZ - 0.14;
      const pg = new THREE.Group();
      addPart(pg, new THREE.CylinderGeometry(bW * 0.44, bW * 0.44, 0.155, 10), ms.woodColor ? woodMat : polymerMat, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 6; i++) {
        addPart(pg, new THREE.TorusGeometry(bW * 0.45, 0.003, 5, 10), darkMetalMat, 0, 0, -0.06 + i * 0.024);
      }
      pg.position.set(0, -bH * 0.22, pumpRestZ);
      weaponPivot.add(pg);
      pumpMesh = markAnimated(pg, animatedSet);
    }
    if (ms.boltAction) {
      boltRestZ = -0.14;
      const bg = new THREE.Group();
      if (isSaturnAwp) {
        addPart(bg, new THREE.CylinderGeometry(0.01, 0.01, 0.095, 10), chromeMat, 0.0, 0, -0.02, Math.PI / 2);
        addPart(bg, new THREE.CylinderGeometry(0.007, 0.008, 0.065, 8), accentMat, 0.036, -0.004, 0.004, 0, 0, Math.PI / 2 + 0.25);
        const crystalKnobMat = new THREE.MeshPhysicalMaterial({
          color: 0xd946ef,
          emissive: 0xa855f7,
          emissiveIntensity: 0.95,
          metalness: 0.3,
          roughness: 0.12,
          clearcoat: 1,
        });
        addPart(bg, new THREE.OctahedronGeometry(0.017, 0), crystalKnobMat, 0.07, -0.01, 0.006);
        addPart(bg, new THREE.TorusGeometry(0.013, 0.0025, 6, 12), accentMat, 0.07, -0.01, 0.006, 0, Math.PI / 2);
      } else {
        addPart(bg, new THREE.CylinderGeometry(0.007, 0.007, 0.06, 6), chromeMat, 0.032, 0, 0, 0, 0, Math.PI / 2);
        addPart(bg, new THREE.SphereGeometry(0.015, 8, 6), darkMetalMat, 0.064, 0, 0);
      }
      bg.position.set(bW * 0.45, bH * 0.26, boltRestZ);
      weaponPivot.add(bg);
      boltMesh = markAnimated(bg, animatedSet);
    } else if (!isPistol && id !== 'mac10') {
      boltRestZ = -bLen * 0.36;
      boltMesh = markAnimated(
        addPart(weaponPivot, new THREE.BoxGeometry(0.032, 0.015, 0.02), chromeMat, bW * 0.56, bH * 0.26, boltRestZ),
        animatedSet,
      );
    }

    // 14. Optional Foregrip & Bipod
    if (ms.foregrip) {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.014, 0.017, 0.095, 8), polymerMat, 0, -bH * 0.72, -bLen * 0.8);
    }
    if (ms.bipod) {
      addPart(weaponPivot, new THREE.CylinderGeometry(0.007, 0.007, 0.19, 6), darkMetalMat, -0.026, -bH * 0.3, barrelStartZ - 0.14, 0.18, 0, 0.2);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.007, 0.007, 0.19, 6), darkMetalMat, 0.026, -bH * 0.3, barrelStartZ - 0.14, 0.18, 0, -0.2);
    }

    // 15. Shared Mechanical Pins, Screws, Safety Selector & Engraved Trim
    addMechanicalDetails(weaponPivot, bW, bH, bLen, darkMetalMat, chromeMat, isPistol);

    // 16. Optics & Iron Sights — EXACT sightHeightY for optical ADS alignment!
    const topY = bH * 0.54;
    if (ms.optic === 'scope') {
      sightHeightY = topY + 0.056;
      addPart(weaponPivot, new THREE.BoxGeometry(0.032, 0.032, 0.038), darkMetalMat, 0, topY + 0.014, -0.18);
      addPart(weaponPivot, new THREE.BoxGeometry(0.032, 0.032, 0.038), darkMetalMat, 0, topY + 0.014, -0.34);
      addPart(weaponPivot, hollowBarrelGeometry(0.025, 0.02, 0.32, 14), darkMetalMat, 0, sightHeightY, -0.28);
      addPart(weaponPivot, hollowBarrelGeometry(0.036, 0.029, 0.1, 14), darkMetalMat, 0, sightHeightY, -0.45);
      // Elevation/windage turrets
      addPart(weaponPivot, new THREE.CylinderGeometry(0.011, 0.011, 0.028, 8), accentMat, 0, sightHeightY + 0.026, -0.26);
      addPart(weaponPivot, new THREE.CylinderGeometry(0.01, 0.01, 0.026, 8), accentMat, 0.025, sightHeightY, -0.26, 0, 0, Math.PI / 2);
      addPart(weaponPivot, new THREE.CircleGeometry(0.022, 12), glassMat, 0, sightHeightY, -0.122);
    } else if (ms.optic === 'acog') {
      sightHeightY = topY + 0.048;
      addPart(weaponPivot, new THREE.BoxGeometry(0.044, 0.04, 0.14), darkMetalMat, 0, sightHeightY - 0.012, -0.19);
      addPart(weaponPivot, hollowBarrelGeometry(0.022, 0.017, 0.15, 12), darkMetalMat, 0, sightHeightY + 0.008, -0.19);
      addPart(weaponPivot, new THREE.CircleGeometry(0.016, 10), glassMat, 0, sightHeightY + 0.008, -0.118);
      addPart(weaponPivot, new THREE.SphereGeometry(0.0035, 6, 6), redDotMat, 0, sightHeightY + 0.008, -0.16);
    } else if (ms.optic === 'holo' || ms.optic === 'reflex') {
      sightHeightY = topY + 0.046;
      addPart(weaponPivot, new THREE.BoxGeometry(0.048, 0.014, 0.075), darkMetalMat, 0, topY + 0.012, -0.18);
      addPart(weaponPivot, new THREE.BoxGeometry(0.006, 0.044, 0.03), darkMetalMat, -0.023, sightHeightY - 0.002, -0.18);
      addPart(weaponPivot, new THREE.BoxGeometry(0.006, 0.044, 0.03), darkMetalMat, 0.023, sightHeightY - 0.002, -0.18);
      addPart(weaponPivot, new THREE.BoxGeometry(0.052, 0.006, 0.03), darkMetalMat, 0, sightHeightY + 0.02, -0.18);
      addPart(weaponPivot, new THREE.PlaneGeometry(0.04, 0.036), glassMat, 0, sightHeightY, -0.18);
      addPart(weaponPivot, new THREE.SphereGeometry(0.0028, 6, 6), redDotMat, 0, sightHeightY, -0.18);
    } else if (isPistol && id !== 'r8_revolver') {
      // Pistol iron sights seated FLUSH on top of the slide!
      const slideTopY = id === 'tec9' ? bH * 0.46 : bH * 0.48;
      const earH = id === 'usps' ? 0.011 : 0.008; // USP-S suppressor-height sights
      const baseY = slideTopY + 0.001;
      sightHeightY = slideTopY + earH * 0.65;
      const rearZ = -0.014;
      const frontZ = -bLen + 0.016;
      // Rear sight base bridge + notch ears + twin tritium white dots
      addPart(weaponPivot, new THREE.BoxGeometry(0.026, 0.004, 0.016), darkMetalMat, 0, baseY, rearZ);
      addPart(weaponPivot, new THREE.BoxGeometry(0.008, earH, 0.016), darkMetalMat, -0.009, baseY + earH * 0.5, rearZ);
      addPart(weaponPivot, new THREE.BoxGeometry(0.008, earH, 0.016), darkMetalMat, 0.009, baseY + earH * 0.5, rearZ);
      const dotMat = new THREE.MeshBasicMaterial({ color: 0xfffdf2 });
      addPart(weaponPivot, new THREE.BoxGeometry(0.0032, 0.0032, 0.002), dotMat, -0.009, baseY + earH * 0.55, rearZ + 0.0085);
      addPart(weaponPivot, new THREE.BoxGeometry(0.0032, 0.0032, 0.002), dotMat, 0.009, baseY + earH * 0.55, rearZ + 0.0085);
      // Front sight blade seated flush on slide front
      addPart(weaponPivot, new THREE.BoxGeometry(0.006, earH, 0.012), darkMetalMat, 0, baseY + earH * 0.45, frontZ);
      addPart(weaponPivot, new THREE.BoxGeometry(0.0034, 0.0034, 0.002), accentMat, 0, baseY + earH * 0.58, frontZ + 0.0065);
    } else if (id === 'r8_revolver') {
      // Revolver top-strap sight flush on top rail
      const railTopY = bH * 0.5 + 0.004;
      sightHeightY = railTopY + 0.009;
      addPart(weaponPivot, new THREE.BoxGeometry(0.02, 0.009, 0.022), darkMetalMat, 0, railTopY + 0.004, -0.04);
      addPart(weaponPivot, new THREE.BoxGeometry(0.005, 0.013, 0.014), accentMat, 0, railTopY + 0.006, -bLen - ms.barrelLen * 0.85);
    } else {
      sightHeightY = topY + 0.018;
      const frontZ = -bLen - Math.min(ms.barrelLen * 0.65, 0.22) + 0.02;
      // Rear sight notch (drum on MP5-SD)
      if (id === 'mp5sd') {
        addPart(weaponPivot, new THREE.CylinderGeometry(0.016, 0.016, 0.022, 10), darkMetalMat, 0, topY + 0.012, -0.06, 0.3);
      } else {
        addPart(weaponPivot, new THREE.BoxGeometry(0.032, 0.006, 0.018), darkMetalMat, 0, topY + 0.002, -0.055);
        addPart(weaponPivot, new THREE.BoxGeometry(0.009, 0.016, 0.016), darkMetalMat, -0.012, topY + 0.011, -0.055);
        addPart(weaponPivot, new THREE.BoxGeometry(0.009, 0.016, 0.016), darkMetalMat, 0.012, topY + 0.011, -0.055);
      }
      // Front sight tower (triangular A-frame on M4A4/M4A1-S, ring hood on AK-47/MP5-SD)
      if (id === 'm4a4' || id === 'm4a1s') {
        addPart(weaponPivot, extrudeSideProfile([[0, -0.01], [0.04, -0.01], [0.014, 0.052], [0.004, 0.052]], 0.014, { bevelThickness: 0.001, bevelSize: 0.001 }), darkMetalMat, 0, topY - 0.035, frontZ);
      } else if (id === 'ak47' || id === 'mp5sd') {
        addPart(weaponPivot, new THREE.TorusGeometry(0.014, 0.0026, 6, 12), darkMetalMat, 0, topY + 0.014, frontZ);
      }
      addPart(weaponPivot, new THREE.BoxGeometry(0.005, 0.02, 0.012), accentMat, 0, topY + 0.012, frontZ);
    }

    muzzlePoint.position.set(0, bH * 0.18, muzzleZ - 0.025);
    ejectPoint.position.set(bW * 0.65, bH * 0.28, -bLen * 0.34);
    const fSize = item.silenced ? 0.16 : item.subType === 'sniper' || item.subType === 'shotgun' ? 0.56 : isPistol ? 0.24 : 0.36;
    muzzleFlash.scale.set(fSize, fSize, 1);
  }

  muzzlePoint.add(muzzleFlash);
  weaponPivot.add(muzzlePoint);
  weaponPivot.add(ejectPoint);
  animatedSet.add(muzzlePoint);
  animatedSet.add(ejectPoint);

  // Mythic AWP "Saturn": Custom sculpted armor plates, animated nebula, engraved constellations,
  // glowing purple mini-galaxy energy core, crystal muzzle brake, & rotating Saturn rings around scope!
  let saturnRingsGroup: THREE.Group | null = null;
  let galaxyCoreGroup: THREE.Group | null = null;
  let auraDotsGroup: THREE.Group | null = null;

  if (isSaturnAwp) {
    const bLen = ms.bodyLen;
    const bH = ms.bodyH;
    const bW = ms.bodyW;
    const barrelStartZ = -bLen;
    const nebulaMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures?.saturnNebulaTex ?? null,
      emissiveMap: textures?.saturnNebulaTex ?? null,
      emissive: 0xa855f7,
      emissiveIntensity: 0.65,
      metalness: 0.55,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    animatedNebulaTex = textures?.saturnNebulaTex ?? null;

    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8b4fe,
      emissive: 0x9333ea,
      emissiveIntensity: 0.78,
      metalness: 0.35,
      roughness: 0.08,
      clearcoat: 1.0,
      reflectivity: 1.0,
    });

    // 1. Layered Sculpted Side Armor Plates + Cheek Riser + Forend Cosmic Wings
    const sideArmorPts: [number, number][] = [
      [-0.02, -bH * 0.38],
      [bLen * 0.72, -bH * 0.32],
      [bLen * 0.88, -bH * 0.04],
      [bLen * 0.68, bH * 0.32],
      [0.02, bH * 0.34],
      [-0.06, bH * 0.12],
    ];
    [-bW * 0.52, bW * 0.52].forEach((ax) => {
      addPart(
        weaponPivot,
        extrudeSideProfile(sideArmorPts, 0.014, { bevelThickness: 0.0028, bevelSize: 0.0022, bevelSegments: 2 }),
        secMat,
        ax,
        0,
        0,
      );
      // Animated nebula recessed shroud inlay along upper receiver flank
      addPart(weaponPivot, new THREE.BoxGeometry(0.007, 0.024, bLen * 0.54), nebulaMat, ax * 1.06, bH * 0.16, -bLen * 0.44);
      // Gold bevel rail rib dividing armor plates
      addPart(weaponPivot, new THREE.BoxGeometry(0.009, 0.006, bLen * 0.68), accentMat, ax * 1.08, bH * 0.04, -bLen * 0.4);
      // Angled forward cooling winglet armor plates around barrel shroud
      addPart(weaponPivot, new THREE.BoxGeometry(0.012, 0.042, 0.24), nebulaMat, ax * 0.92, bH * 0.16, -bLen - 0.14);
      addPart(weaponPivot, new THREE.BoxGeometry(0.015, 0.008, 0.26), accentMat, ax * 0.95, bH * 0.34, -bLen - 0.14);
    });

    // Sculpted adjustable cheek riser & gold buttstock spine
    addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.78, 0.032, 0.135), nebulaMat, 0, bH * 0.28, 0.13);
    addPart(weaponPivot, new THREE.BoxGeometry(bW * 0.84, 0.009, 0.142), accentMat, 0, bH * 0.43, 0.13);

    // 2. Engraved 3D Constellation Star Pins + Glowing Gold/Violet Bridges on Receiver Flanks
    const starNodes: [number, number][] = [
      [-0.48, 0.026], [-0.42, 0.012], [-0.36, 0.03], [-0.29, 0.016],
      [0.08, 0.012], [0.14, 0.028], [0.2, 0.01],
    ];
    [-bW * 0.62, bW * 0.62].forEach((sx) => {
      starNodes.forEach(([nz, ny], idx) => {
        addPart(weaponPivot, new THREE.OctahedronGeometry(0.0044, 0), accentMat, sx, ny, nz);
        if (idx > 0 && idx !== 4) {
          const [pz, py] = starNodes[idx - 1];
          const dz = nz - pz;
          const dy = ny - py;
          const len = Math.hypot(dz, dy);
          const angle = Math.atan2(dy, -dz);
          addPart(weaponPivot, new THREE.BoxGeometry(0.0022, 0.0022, len), crystalMat, sx, (ny + py) * 0.5, (nz + pz) * 0.5, angle, 0, 0);
        }
      });
    });

    // 3. Glowing Purple Energy Core Chamber with Spinning Mini-Galaxy Inside
    const coreChamber = new THREE.Group();
    coreChamber.position.set(0, bH * 0.02, -0.2);
    const coreDomMat = new THREE.MeshPhysicalMaterial({
      color: 0xe9d5ff,
      metalness: 0.05,
      roughness: 0.06,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      clearcoat: 1,
    });
    const corePlasmaMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
    const miniRingMat = new THREE.MeshBasicMaterial({ color: 0xffd54f });
    const miniStarMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    galaxyCoreGroup = new THREE.Group();
    markAnimated(galaxyCoreGroup, animatedSet);
    [-bW * 0.62, bW * 0.62].forEach((cx) => {
      const sign = cx < 0 ? -1 : 1;
      // Golden chamber bezel & dark recess
      addPart(coreChamber, new THREE.TorusGeometry(0.032, 0.0055, 8, 22), accentMat, cx, 0, 0, 0, Math.PI / 2, 0);
      addPart(coreChamber, new THREE.CylinderGeometry(0.03, 0.03, 0.008, 16), darkMetalMat, cx - sign * 0.004, 0, 0, 0, 0, Math.PI / 2);
      // Inner purple plasma nucleus
      addPart(coreChamber, new THREE.SphereGeometry(0.011, 10, 10), corePlasmaMat, cx + sign * 0.002, 0, 0);
      // Translucent crystal lens dome
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 8), coreDomMat);
      dome.position.set(cx + sign * 0.003, 0, 0);
      dome.scale.set(0.32, 1, 1);
      coreChamber.add(dome);
    });
    // Spinning mini-galaxy ring & orbiting micro stars inside the core chamber
    [-bW * 0.64, bW * 0.64].forEach((cx) => {
      const subGal = new THREE.Group();
      subGal.position.set(cx, 0, 0);
      subGal.rotation.y = Math.PI / 2;
      addPart(subGal, new THREE.TorusGeometry(0.021, 0.0018, 6, 18), miniRingMat, 0, 0, 0, 0.45, 0.25, 0);
      addPart(subGal, new THREE.TorusGeometry(0.015, 0.0014, 5, 14), corePlasmaMat, 0, 0, 0, -0.5, 0.35, 0);
      for (let s = 0; s < 5; s++) {
        const sa = (s / 5) * Math.PI * 2;
        addPart(subGal, new THREE.SphereGeometry(0.0022, 5, 5), miniStarMat, Math.cos(sa) * 0.019, Math.sin(sa) * 0.019, (s % 2 === 0 ? 1 : -1) * 0.003);
      }
      galaxyCoreGroup!.add(subGal);
    });
    coreChamber.add(galaxyCoreGroup);
    weaponPivot.add(coreChamber);
    markAnimated(coreChamber, animatedSet);

    // 4. Crystal Muzzle Brake around hollow bore tip (bore stays open!)
    const tipZ = barrelStartZ - ms.barrelLen - 0.025;
    addPart(weaponPivot, hollowBarrelGeometry(ms.barrelR * 1.68, ms.barrelR * 0.72, 0.03, 12), accentMat, 0, bH * 0.18, tipZ + 0.01);
    const prongAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    const bladePts: [number, number][] = [
      [0, 0.004], [0.068, 0.008], [0.092, 0.0], [0.056, -0.008], [0, -0.006],
    ];
    const bladeGeo = extrudeSideProfile(bladePts, 0.007, { bevelThickness: 0.0014, bevelSize: 0.0012 });
    for (const pa of prongAngles) {
      const prong = new THREE.Mesh(bladeGeo, crystalMat);
      prong.position.set(Math.cos(pa) * 0.027, bH * 0.18 + Math.sin(pa) * 0.027, tipZ - 0.015);
      prong.rotation.z = pa;
      weaponPivot.add(prong);
    }
    addPart(weaponPivot, new THREE.TorusGeometry(ms.barrelR * 1.15, 0.0035, 6, 14), crystalMat, 0, bH * 0.18, tipZ - 0.032);
  }

  if (skin?.saturnRings) {
    // Rotating Saturn Rings cleanly centered AROUND the telescopic scope tube (outside 0.036 scope radius, never blocking aim!)
    const scopeCenterY = ms.optic === 'scope' ? ms.bodyH * 0.54 + 0.056 : sightHeightY;
    saturnRingsGroup = new THREE.Group();
    saturnRingsGroup.position.set(0, scopeCenterY, -0.28);
    const ringMat = new THREE.MeshPhysicalMaterial({
      color: 0xffd54f,
      emissive: 0xff9f43,
      emissiveIntensity: 0.72,
      metalness: 0.92,
      roughness: 0.12,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const violetBandMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0034, 8, 32), ringMat);
    innerRing.rotation.set(Math.PI * 0.38, 0.2, 0);
    const midFlatRing = new THREE.Mesh(new THREE.RingGeometry(0.059, 0.071, 32), violetBandMat);
    midFlatRing.rotation.set(Math.PI * 0.38, 0.2, 0);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.0028, 8, 36), ringMat);
    outerRing.rotation.set(-Math.PI * 0.26, -0.35, 0.22);

    const moonletA = new THREE.Mesh(
      new THREE.SphereGeometry(0.0085, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xe879f9 }),
    );
    moonletA.position.set(0.052, 0.004, 0);
    const moonletB = new THREE.Mesh(
      new THREE.SphereGeometry(0.007, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd54f }),
    );
    moonletB.position.set(-0.078, 0.006, 0);
    saturnRingsGroup.add(innerRing, midFlatRing, outerRing, moonletA, moonletB);
    weaponPivot.add(saturnRingsGroup);
    markAnimated(saturnRingsGroup, animatedSet);
  }

  // Subtle purple dotted particle aura for Legendary USP-S Starlight (or any gun with purpleAura)
  if (skin?.purpleAura) {
    const auraRx = item.subType === 'pistol' ? 0.095 : 0.14;
    const auraRy = item.subType === 'pistol' ? 0.075 : 0.1;
    const auraRz = item.subType === 'pistol' ? 0.19 : 0.28;
    const centerZ = item.subType === 'pistol' ? -ms.bodyLen * 0.85 : -ms.bodyLen * 0.55;
    auraDotsGroup = createSubtlePurpleDotAura([0, ms.bodyH * 0.12, centerZ], auraRx, auraRy, auraRz, 11);
    weaponPivot.add(auraDotsGroup);
    markAnimated(auraDotsGroup, animatedSet);
  }

  // Phase 2 Performance: Merge all static geometries sharing the exact same material!
  mergeStaticByMaterial(weaponPivot, animatedSet);

  // Articulated first-person gloved arms + fingers + thumb (reflects equipped Character skin!)
  if (includeHands) {
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: charSkin ? charSkin.sleeveColor : 0x1e6091,
      roughness: 0.85,
      metalness: 0.05,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: charSkin ? charSkin.gloveColor : 0x26292e,
      roughness: 0.72,
      metalness: 0.12,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0be96, roughness: 0.72, metalness: 0.02 });

    if (ms.dualWield) {
      addGlovedHand(handsGroup, sleeveMat, gloveMat, skinMat, [0.115, -0.068, 0.02], [0.22, -0.18, 0.22], true, 0.95);
      addGlovedHand(handsGroup, sleeveMat, gloveMat, skinMat, [-0.115, -0.068, 0.02], [-0.22, -0.18, 0.22], false, 0.95);
    } else if (ms.grenadeKind) {
      addGlovedHand(handsGroup, sleeveMat, gloveMat, skinMat, [0.025, -0.045, -0.06], [0.14, -0.16, 0.16], true, 1.0);
    } else if (!ms.gearKind) {
      addGlovedHand(handsGroup, sleeveMat, gloveMat, skinMat, [0.015, -0.075, -0.015], [0.14, -0.18, 0.22], true, 0.95);
      const reachZ = item.subType === 'pistol' || ms.taser ? -0.06 : -Math.min(0.42, ms.bodyLen * 0.72);
      addGlovedHand(handsGroup, sleeveMat, gloveMat, skinMat, [-0.018, -0.058, reachZ], [-0.18, -0.16, reachZ + 0.26], false, 0.95);
    }
  }

  const hipLocalPos = new THREE.Vector3(
    ms.dualWield ? 0.0 : item.subType === 'pistol' ? 0.18 : 0.21,
    item.subType === 'pistol' ? -0.145 : -0.185,
    item.subType === 'pistol' ? -0.3 : -0.27,
  );
  const adsLocalPos = new THREE.Vector3(
    0.0,
    -sightHeightY,
    item.subType === 'pistol' ? -0.21 : -0.15,
  );

  return {
    root,
    weaponPivot,
    handsGroup,
    muzzlePoint,
    muzzleFlash,
    ejectPoint,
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
    dualAltLeft,
    saturnRingsGroup,
    galaxyCoreGroup,
    auraDotsGroup,
    animatedNebulaTex,
    adsLocalPos,
    hipLocalPos,
    sightHeightY,
  };
}

/** Builds one of the 4 playable Knife models (Tactical, Karambit, Butterfly, M9 Bayonet) with skin & hands */
export function buildKnifeRig(
  knife: KnifeDef,
  textures: FpsTextures | null,
  includeHands: boolean,
  skin?: CosmeticSkinDef | null,
  charSkin?: CharacterSkinDef | null,
): WeaponRig {
  const root = new THREE.Group();
  const weaponPivot = new THREE.Group();
  const handsGroup = new THREE.Group();
  root.add(weaponPivot);
  if (includeHands) root.add(handsGroup);

  const animatedSet = new Set<THREE.Object3D>();
  const skinMap = resolveSkinPatternMap(skin, textures);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: skin ? skin.primaryColor : knife.defaultMetal,
    metalness: skin ? skin.metalness : 0.92,
    roughness: skin ? skin.roughness : 0.18,
    map: skinMap,
    roughnessMap: textures?.metalRoughTex ?? null,
    emissive: skin?.emissiveColor ?? 0x000000,
    emissiveIntensity: skin?.emissiveIntensity ? skin.emissiveIntensity * 0.45 : 0,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: skin ? skin.secondaryColor : knife.defaultHandle,
    metalness: 0.3,
    roughness: 0.6,
    map: textures?.polymerTex ?? null,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin ? skin.accentColor : knife.defaultAccent,
    metalness: 0.85,
    roughness: 0.22,
    emissive: skin?.emissiveColor ?? 0x000000,
    emissiveIntensity: skin?.emissiveIntensity ?? 0,
  });

  if (knife.style === 'karambit') {
    // Seamless CS-style Karambit: curved hawk-bill talon blade + bolster + arched ergonomic grip + pommel finger ring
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
    addPart(
      weaponPivot,
      extrudeSideProfile(clawPts, 0.008, { bevelThickness: 0.0024, bevelSize: 0.0018, bevelSegments: 2 }),
      bladeMat,
      0,
      0.004,
      -0.042,
    );
    // Curved fuller spine accent flush along upper arch of the blade
    addPart(weaponPivot, new THREE.BoxGeometry(0.0095, 0.0045, 0.056), accentMat, 0, 0.021, -0.078, -0.14, 0, 0);
    addPart(weaponPivot, new THREE.BoxGeometry(0.0085, 0.004, 0.054), accentMat, 0, 0.004, -0.126, 0.44, 0, 0);
    // Ergonomic curved grip scales with subtle finger-groove contour (z = +0.076 to -0.048, zero gap!)
    const karGripPts: [number, number][] = [
      [-0.076, -0.017],
      [-0.042, -0.011],
      [-0.012, -0.016],
      [0.018, -0.011],
      [0.048, -0.015],
      [0.048, 0.019],
      [0.005, 0.022],
      [-0.04, 0.017],
      [-0.076, 0.008],
    ];
    addPart(
      weaponPivot,
      extrudeSideProfile(karGripPts, 0.023, { bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2 }),
      handleMat,
      0,
      0.002,
      0.0,
    );
    // Bolster collar seamlessly bridging grip & blade
    addPart(weaponPivot, new THREE.BoxGeometry(0.026, 0.042, 0.022), accentMat, 0, 0.004, -0.044);
    // Pommel tang + prominent beveled finger ring connected cleanly to grip back
    addPart(weaponPivot, new THREE.BoxGeometry(0.018, 0.024, 0.022), bladeMat, 0, -0.004, 0.072);
    addPart(weaponPivot, new THREE.TorusGeometry(0.024, 0.0074, 12, 24), accentMat, 0, -0.007, 0.092, 0, Math.PI / 2);
    addPart(weaponPivot, new THREE.TorusGeometry(0.024, 0.0042, 10, 24), bladeMat, 0, -0.007, 0.092, 0, Math.PI / 2);
  } else if (knife.style === 'butterfly') {
    // Spear-point beveled blade + dual split balisong handles
    const spearPts: [number, number][] = [
      [0.0, -0.014],
      [0.14, -0.013],
      [0.188, 0.0],
      [0.14, 0.013],
      [0.0, 0.014],
    ];
    addPart(
      weaponPivot,
      extrudeSideProfile(spearPts, 0.006, { bevelThickness: 0.002, bevelSize: 0.0016, bevelSegments: 1 }),
      bladeMat,
      0,
      0.012,
      -0.065,
    );
    // Split safe & bite handles with pivot screws
    addPart(weaponPivot, new THREE.BoxGeometry(0.012, 0.024, 0.13), handleMat, -0.011, 0.004, 0.0);
    addPart(weaponPivot, new THREE.BoxGeometry(0.012, 0.024, 0.13), handleMat, 0.011, 0.004, 0.0);
    addPart(weaponPivot, new THREE.CylinderGeometry(0.005, 0.005, 0.032, 8), accentMat, 0, 0.012, -0.062, 0, 0, Math.PI / 2);
    addPart(weaponPivot, new THREE.BoxGeometry(0.028, 0.01, 0.018), accentMat, 0, 0.004, 0.068);
  } else if (knife.style === 'bayonet') {
    // Heavy M9 serrated bayonet with sawback & barrel ring guard
    const m9Pts: [number, number][] = [
      [0.0, -0.018],
      [0.17, -0.016],
      [0.225, 0.004],
      [0.17, 0.022],
      [0.0, 0.022],
    ];
    addPart(
      weaponPivot,
      extrudeSideProfile(m9Pts, 0.008, { bevelThickness: 0.0024, bevelSize: 0.002, bevelSegments: 1 }),
      bladeMat,
      0,
      0.01,
      -0.075,
    );
    // Saw teeth along spine
    for (let i = 0; i < 6; i++) {
      addPart(weaponPivot, new THREE.BoxGeometry(0.006, 0.008, 0.012), accentMat, 0, 0.032, -0.11 - i * 0.018);
    }
    // Cross-guard with muzzle ring
    addPart(weaponPivot, new THREE.BoxGeometry(0.026, 0.068, 0.014), accentMat, 0, 0.012, -0.072);
    addPart(weaponPivot, new THREE.TorusGeometry(0.014, 0.004, 6, 12), accentMat, 0, 0.044, -0.072);
    addPart(weaponPivot, new THREE.CylinderGeometry(0.017, 0.018, 0.125, 8), handleMat, 0, 0.006, -0.005, Math.PI / 2);
  } else {
    // Tactical Knife
    const kMesh = buildKnifeModel(bladeMat, handleMat, accentMat);
    weaponPivot.add(kMesh);
  }

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.02, -0.24);
  const ejectPoint = new THREE.Object3D();
  const muzzleFlash = new THREE.Sprite(new THREE.SpriteMaterial({ visible: false }));
  muzzleFlash.visible = false;
  weaponPivot.add(muzzlePoint, ejectPoint);
  animatedSet.add(muzzlePoint);
  animatedSet.add(ejectPoint);

  let auraDotsGroup: THREE.Group | null = null;
  if (skin?.purpleAura) {
    auraDotsGroup = createSubtlePurpleDotAura([0, 0.01, -0.06], 0.082, 0.068, 0.145, 11);
    weaponPivot.add(auraDotsGroup);
    markAnimated(auraDotsGroup, animatedSet);
  }

  mergeStaticByMaterial(weaponPivot, animatedSet);

  if (includeHands) {
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: charSkin ? charSkin.sleeveColor : 0x1e6091,
      roughness: 0.85,
      metalness: 0.05,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: charSkin ? charSkin.gloveColor : 0x26292e,
      roughness: 0.72,
      metalness: 0.12,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0be96, roughness: 0.72, metalness: 0.02 });
    addGlovedHand(handsGroup, sleeveMat, gloveMat, skinMat, [0.012, -0.015, 0.0], [0.16, -0.15, 0.22], true, 1.0);
  }

  return {
    root,
    weaponPivot,
    handsGroup,
    muzzlePoint,
    muzzleFlash,
    ejectPoint,
    magMesh: new THREE.Group(),
    magRestY: 0,
    boltMesh: null,
    boltRestZ: 0,
    pumpMesh: null,
    pumpRestZ: 0,
    hammerMesh: null,
    hammerRestRotX: 0,
    triggerMesh: null,
    triggerRestRotX: 0,
    cylinderMesh: null,
    dualAltLeft: null,
    saturnRingsGroup: null,
    galaxyCoreGroup: null,
    auraDotsGroup,
    animatedNebulaTex: null,
    adsLocalPos: new THREE.Vector3(0.08, -0.12, -0.24),
    hipLocalPos: new THREE.Vector3(0.18, -0.14, -0.29),
    sightHeightY: 0.05,
  };
}

function buildGrenadeMesh(
  parent: THREE.Object3D,
  kind: NonNullable<ArsenalItem['grenadeKind']>,
  metalMat: THREE.Material,
  secMat: THREE.Material,
  accentMat: THREE.Material,
  brassMat: THREE.Material,
): void {
  if (kind === 'he') {
    // Segmented frag sphere + color band
    addPart(parent, new THREE.SphereGeometry(0.056, 12, 10), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.TorusGeometry(0.054, 0.008, 6, 14), accentMat, 0, 0.01, -0.1, Math.PI / 2);
  } else if (kind === 'molotov') {
    // Glass bottle + cloth rag fuse
    addPart(parent, new THREE.CylinderGeometry(0.036, 0.044, 0.14, 12), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.016, 0.036, 0.055, 12), metalMat, 0, 0.092, -0.1);
    addPart(parent, new THREE.BoxGeometry(0.024, 0.068, 0.014), accentMat, 0.006, 0.132, -0.1, 0.25, 0, 0.2);
    return;
  } else if (kind === 'flash') {
    // Narrow ported steel cylinder with sky-blue band
    addPart(parent, new THREE.CylinderGeometry(0.034, 0.034, 0.15, 12), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.037, 0.037, 0.028, 12), accentMat, 0, 0.024, -0.1);
  } else if (kind === 'smoke') {
    // Wide smoke canister with green identification band
    addPart(parent, new THREE.CylinderGeometry(0.042, 0.042, 0.145, 12), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12), accentMat, 0, -0.01, -0.1);
  } else if (kind === 'incendiary') {
    // Ribbed tactical canister with orange band
    addPart(parent, new THREE.CylinderGeometry(0.038, 0.038, 0.155, 12), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.041, 0.041, 0.03, 12), accentMat, 0, 0.01, -0.1);
  } else {
    // Decoy slim cylinder
    addPart(parent, new THREE.CylinderGeometry(0.026, 0.026, 0.145, 10), metalMat, 0, 0, -0.1);
    addPart(parent, new THREE.CylinderGeometry(0.029, 0.029, 0.022, 10), accentMat, 0, 0.02, -0.1);
  }
  // Fuse neck + spoon lever + safety pin + brass pull ring
  addPart(parent, new THREE.CylinderGeometry(0.018, 0.022, 0.028, 10), secMat, 0, 0.078, -0.1);
  addPart(parent, new THREE.BoxGeometry(0.012, 0.085, 0.014), secMat, 0.038, 0.042, -0.1, 0, 0, -0.18);
  addPart(parent, new THREE.TorusGeometry(0.018, 0.0036, 6, 12), brassMat, -0.026, 0.084, -0.1);
  addPart(parent, new THREE.CylinderGeometry(0.003, 0.003, 0.04, 6), brassMat, -0.006, 0.084, -0.1, 0, 0, Math.PI / 2);
}

function buildGearMesh(
  parent: THREE.Object3D,
  kind: NonNullable<ArsenalItem['gearKind']>,
  metalMat: THREE.Material,
  secMat: THREE.Material,
  accentMat: THREE.Material,
  brassMat: THREE.Material,
): void {
  if (kind === 'kevlar') {
    addPart(parent, new THREE.BoxGeometry(0.24, 0.3, 0.1), metalMat, 0, 0, 0);
    addPart(parent, new THREE.BoxGeometry(0.18, 0.2, 0.125), secMat, 0, 0.01, 0);
    addPart(parent, new THREE.BoxGeometry(0.08, 0.06, 0.132), accentMat, 0, 0.06, 0);
    addPart(parent, new THREE.BoxGeometry(0.045, 0.08, 0.08), metalMat, -0.085, 0.17, 0);
    addPart(parent, new THREE.BoxGeometry(0.045, 0.08, 0.08), metalMat, 0.085, 0.17, 0);
  } else if (kind === 'helmet') {
    addPart(parent, new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), metalMat, 0, 0.02, 0);
    addPart(parent, new THREE.BoxGeometry(0.24, 0.03, 0.14), secMat, 0, 0.02, -0.06);
    addPart(parent, new THREE.BoxGeometry(0.14, 0.05, 0.03), accentMat, 0, 0.05, -0.125);
  } else {
    // Defuse kit pouch + wire cutters + brass buckle + LCD
    addPart(parent, new THREE.BoxGeometry(0.22, 0.12, 0.14), metalMat, 0, 0, 0);
    addPart(parent, new THREE.BoxGeometry(0.16, 0.03, 0.09), secMat, 0, 0.072, 0);
    addPart(parent, new THREE.BoxGeometry(0.09, 0.045, 0.015), accentMat, 0, 0.01, -0.076);
    addPart(parent, new THREE.BoxGeometry(0.028, 0.024, 0.012), brassMat, -0.07, 0.01, -0.075);
  }
}
