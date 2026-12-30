import * as THREE from 'three';
import { ArsenalItem } from './arsenal';
import { CharacterSkinDef, CosmeticSkinDef, KNIVES, KnifeDef } from './cosmetics';
import { FpsTextures } from './textures';
import {
  addBeveledTriggerAssembly,
  buildCatalogWeaponDetail,
  buildDetailedGearMesh,
  buildDetailedGrenadeMesh,
  buildDetailedKnifeModel,
  CatalogWeaponResult,
} from './weaponCatalogBuilders';
import { buildHeroWeaponById, HERO_WEAPON_IDS, HeroBuildResult } from './weaponHeroBuilders';
import {
  addArticulatedGlovedHand,
  ArticulatedHandRig,
  createWeaponMaterialPalette,
  resolveSkinPatternMap,
  resolveSkinRoughMap,
} from './weaponMaterials';
import { getCachedGunFbx, hasWeaponFbxMapping, loadGunFbx } from './gunFbxLoader';
import { attachSculptedSkinToFbx, getFbxMaterialsForSkin } from './gunSkinEffects';
import { buildFbxMovingReloadParts } from './reloadParts';
import {
  beveledBoxGeo,
  extrudeSideProfile,
  hollowBarrelGeometry,
  mergeStaticByMaterial,
  wrapStaticWithLOD,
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
  adsLocalPos: THREE.Vector3;
  hipLocalPos: THREE.Vector3;
  sightHeightY: number;
  // Reload animation handles (populated for all 34 firearms)
  leftHandRig: ArticulatedHandRig | null;
  rightHandRig: ArticulatedHandRig | null;
  magRestPos: THREE.Vector3;
  magBaseRotX: number;
  magMaterial: THREE.Material | null;
  dualLeftMagMesh: THREE.Object3D | null;
  dualLeftMagRestPos: THREE.Vector3 | null;
  boltRestPos: THREE.Vector3;
  pumpRestPos: THREE.Vector3;
  cylinderRestPos: THREE.Vector3;
  loadingPortPos: THREE.Vector3;
  chargingHandlePos: THREE.Vector3;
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
  if (rig.emberGroup) {
    const children = rig.emberGroup.children;
    for (let i = 0; i < children.length; i++) {
      const em = children[i];
      const e = em.userData.ember as
        | { phase: number; radius: number; speed: number; zOffset: number; bob: number }
        | undefined;
      if (!e) continue;
      const a = e.phase + time * e.speed;
      const rise = ((time * 0.55 + e.phase) % 1) * e.bob;
      em.position.set(
        Math.cos(a) * e.radius,
        Math.sin(a * 1.4) * (e.radius * 0.55) + rise,
        e.zOffset + Math.sin(time * 0.9 + e.phase) * 0.025,
      );
      em.rotation.y += dt * 2.4;
      em.rotation.x += dt * 1.7;
    }
  }
  if (rig.saturnPlanetsGroup) {
    rig.saturnPlanetsGroup.rotation.y += dt * 0.55;
  }
  if (rig.dragonGlowMats.length > 0) {
    const pulse = 1.45 + Math.sin(time * 3.8) * 0.45;
    for (let i = 0; i < rig.dragonGlowMats.length; i++) {
      rig.dragonGlowMats[i].emissiveIntensity = pulse + i * 0.4;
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

/** Exports reusable beveled knife model (fuller groove + wrapped handle) */
export function buildKnifeModel(
  steelMat: THREE.Material,
  darkMat: THREE.Material,
  brassMat: THREE.Material,
): THREE.Group {
  return buildDetailedKnifeModel(KNIVES[0], steelMat, darkMat, brassMat, darkMat);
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
  const mats = createWeaponMaterialPalette(item, textures, skin);
  const {
    metalMat,
    bluedSteelMat,
    secMat,
    polymerMat,
    woodMat,
    darkMetalMat,
    accentMat,
    brassMat,
    chromeMat,
    tritiumWhiteMat,
    tritiumFrontMat,
  } = mats;
  let animatedNebulaTex: THREE.Texture | null = null;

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
  let heroResult: HeroBuildResult | null = null;
  let catalogResult: CatalogWeaponResult | null = null;
  let saturnRingsGroup: THREE.Group | null = null;
  let saturnPlanetsGroup: THREE.Group | null = null;
  let saturnSunMesh: THREE.Mesh | null = null;
  let saturnStarsGroup: THREE.Group | null = null;
  let galaxyCoreGroup: THREE.Group | null = null;
  let auraDotsGroup: THREE.Group | null = null;
  let dragonGroup: THREE.Group | null = null;
  let dragonJawMesh: THREE.Object3D | null = null;
  let dragonEyesMesh: THREE.Mesh | null = null;
  let dragonGlowMats: THREE.MeshStandardMaterial[] = [];
  let emberGroup: THREE.Group | null = null;
  let leftHandRig: ArticulatedHandRig | null = null;
  let rightHandRig: ArticulatedHandRig | null = null;
  const magRestPos = new THREE.Vector3(0, -0.09, -0.1);
  let magBaseRotX = 0;
  let magMaterial: THREE.Material | null = null;
  let dualLeftMagMesh: THREE.Object3D | null = null;
  let dualLeftMagRestPos: THREE.Vector3 | null = null;
  const boltRestPos = new THREE.Vector3(0, 0.02, -0.08);
  const pumpRestPos = new THREE.Vector3(0, -0.02, -0.28);
  const cylinderRestPos = new THREE.Vector3(0, 0.01, -0.09);
  const loadingPortPos = new THREE.Vector3(0, -0.02, -0.14);
  const chargingHandlePos = new THREE.Vector3(0.02, 0.02, -0.1);

  let usedFbx = false;
  const fbxData = !ms.grenadeKind && !ms.gearKind && !ms.taser ? getCachedGunFbx(item.id) : null;
  if (!fbxData && !ms.grenadeKind && !ms.gearKind && !ms.taser && hasWeaponFbxMapping(item.id)) {
    // Non-blocking lazy fetch; callers listening to onAnyGunFbxLoaded will hot-swap automatically
    void loadGunFbx(item.id);
  }

  // ==================== FBX GUN PACK + BESPOKE SCULPTED SPECIAL SKINS ====================
  if (fbxData) {
    usedFbx = true;
    const isDual = Boolean(fbxData.spec.dualWield);

    const mountFbxGun = (ox: number) => {
      const gunHolder = new THREE.Group();
      gunHolder.position.set(ox, 0, 0);
      for (const part of fbxData.parts) {
        const partMats = getFbxMaterialsForSkin(part.roles, skin, textures);
        const mesh = new THREE.Mesh(part.geometry, partMats);
        gunHolder.add(mesh);
      }
      weaponPivot.add(gunHolder);
      return gunHolder;
    };

    if (isDual) {
      const rightGun = mountFbxGun(0.115);
      const leftGun = mountFbxGun(-0.115);
      const lMuzzle = new THREE.Object3D();
      lMuzzle.position.set(-0.115, fbxData.muzzlePos[1], fbxData.muzzlePos[2]);
      const lFlash = new THREE.Sprite(flashMat.clone());
      lFlash.visible = false;
      lFlash.scale.set(0.28, 0.28, 1);
      lFlash.renderOrder = 12;
      lMuzzle.add(lFlash);
      weaponPivot.add(lMuzzle);

      const lEject = new THREE.Object3D();
      lEject.position.set(-0.145, fbxData.ejectPos[1], fbxData.ejectPos[2]);
      weaponPivot.add(lEject);

      // Subtle kick target for alternating fire animation
      dualAltLeft = {
        muzzlePoint: lMuzzle,
        muzzleFlash: lFlash,
        ejectPoint: lEject,
        slideMesh: leftGun,
        slideRestZ: 0,
        hammerMesh: null,
        hammerRestRotX: 0,
      };
      boltMesh = rightGun;
      boltRestZ = 0;
    } else {
      mountFbxGun(0);
    }

    muzzlePoint.position.set(...fbxData.muzzlePos);
    ejectPoint.position.set(...fbxData.ejectPos);
    sightHeightY = fbxData.sightHeightY;
    const fSize = item.silenced
      ? 0.16
      : item.subType === 'sniper' || item.subType === 'shotgun'
        ? 0.56
        : item.subType === 'pistol'
          ? 0.24
          : 0.36;
    muzzleFlash.scale.set(fSize, fSize, 1);

    // Attach bespoke sculpted Epic / Legendary / Mythic 3D additions onto FBX bounds
    const sculpted = attachSculptedSkinToFbx(weaponPivot, fbxData, skin, animatedSet);
    saturnRingsGroup = sculpted.saturnRingsGroup;
    saturnPlanetsGroup = sculpted.saturnPlanetsGroup;
    saturnSunMesh = sculpted.saturnSunMesh;
    saturnStarsGroup = sculpted.saturnStarsGroup;
    galaxyCoreGroup = sculpted.galaxyCoreGroup;
    auraDotsGroup = sculpted.auraDotsGroup;
    dragonGroup = sculpted.dragonGroup;
    dragonJawMesh = sculpted.dragonJawMesh;
    dragonEyesMesh = sculpted.dragonEyesMesh;
    dragonGlowMats = sculpted.dragonGlowMats;
    emberGroup = sculpted.emberGroup;
    animatedNebulaTex = sculpted.animatedNebulaTex;

    // Build skin-matched detachable magazine, slide/bolt handle, pump, and cylinder parts
    const reloadParts = buildFbxMovingReloadParts(item, weaponPivot, fbxData, skin, mats, animatedSet);
    magMesh = reloadParts.magMesh;
    magRestPos.copy(reloadParts.magRestPos);
    magRestY = reloadParts.magRestPos.y;
    magBaseRotX = reloadParts.magBaseRotX;
    magMaterial = reloadParts.magMaterial;
    dualLeftMagMesh = reloadParts.dualLeftMagMesh;
    dualLeftMagRestPos = reloadParts.dualLeftMagRestPos;
    if (reloadParts.boltMesh) {
      boltMesh = reloadParts.boltMesh;
      boltRestPos.copy(reloadParts.boltRestPos);
      boltRestZ = reloadParts.boltRestPos.z;
    }
    if (reloadParts.pumpMesh) {
      pumpMesh = reloadParts.pumpMesh;
      pumpRestPos.copy(reloadParts.pumpRestPos);
      pumpRestZ = reloadParts.pumpRestPos.z;
    }
    if (reloadParts.cylinderMesh) {
      cylinderMesh = reloadParts.cylinderMesh;
      cylinderRestPos.copy(reloadParts.cylinderRestPos);
    }
    loadingPortPos.copy(reloadParts.loadingPortPos);
    chargingHandlePos.copy(reloadParts.chargingHandlePos);
  }

  // ==================== HERO 5 & SPECIAL EQUIPMENT (procedural fallback) ====================
  if (!usedFbx && HERO_WEAPON_IDS.has(item.id)) {
    heroResult = buildHeroWeaponById(item, weaponPivot, mats, animatedSet, textures, skin);
    if (heroResult) {
      magMesh = heroResult.magMesh;
      magRestY = heroResult.magRestY;
      magRestPos.copy(heroResult.magMesh.position);
      magBaseRotX = heroResult.magMesh.rotation.x;
      magMaterial = darkMetalMat;
      boltMesh = heroResult.boltMesh;
      boltRestZ = heroResult.boltRestZ;
      if (boltMesh) boltRestPos.copy(boltMesh.position);
      hammerMesh = heroResult.hammerMesh;
      hammerRestRotX = heroResult.hammerRestRotX;
      triggerMesh = heroResult.triggerMesh;
      triggerRestRotX = heroResult.triggerRestRotX;
      sightHeightY = heroResult.sightHeightY;
      muzzlePoint.position.set(...heroResult.muzzlePos);
      ejectPoint.position.set(...heroResult.ejectPos);
      chargingHandlePos.set(0.028, ms.bodyH * 0.35, boltRestZ);
      loadingPortPos.set(0, -ms.bodyH * 0.35, magRestPos.z);
      galaxyCoreGroup = heroResult.galaxyCoreGroup ?? null;
      saturnRingsGroup = heroResult.saturnRingGroup ?? saturnRingsGroup;
      saturnPlanetsGroup = heroResult.saturnPlanetsGroup ?? null;
      saturnSunMesh = heroResult.saturnSunMesh ?? null;
      saturnStarsGroup = heroResult.saturnStarsGroup ?? null;
      animatedNebulaTex = heroResult.animatedNebulaTex ?? null;
      dragonGroup = heroResult.dragonGroup ?? null;
      dragonJawMesh = heroResult.dragonJawMesh ?? null;
      dragonEyesMesh = heroResult.dragonEyesMesh ?? null;
      dragonGlowMats = heroResult.dragonGlowMats ?? [];
      emberGroup = heroResult.emberGroup ?? null;
      const fSize = item.silenced
        ? 0.16
        : item.subType === 'sniper'
          ? 0.56
          : item.subType === 'pistol'
            ? 0.24
            : 0.36;
      muzzleFlash.scale.set(fSize, fSize, 1);
    }
  }

  if (usedFbx || heroResult) {
    // FBX or Hero weapon meshes populated above
  } else if (ms.grenadeKind) {
    buildDetailedGrenadeMesh(weaponPivot, ms.grenadeKind, metalMat, secMat, accentMat, brassMat, darkMetalMat);
    muzzlePoint.position.set(0, 0.08, -0.2);
    ejectPoint.position.set(0.05, 0.05, -0.08);
    sightHeightY = 0.04;
  } else if (ms.gearKind) {
    buildDetailedGearMesh(weaponPivot, ms.gearKind, metalMat, secMat, accentMat, brassMat);
    muzzlePoint.position.set(0, 0, -0.2);
    sightHeightY = 0.04;
  } else if (ms.taser) {
    // Zeus x27: beveled tactical stun frame + twin brass/chrome probes + neon charge capacitor
    const framePts: [number, number][] = [
      [-0.03, -0.024],
      [0.145, -0.018],
      [0.158, 0.008],
      [0.152, 0.036],
      [-0.02, 0.038],
      [-0.035, 0.015],
    ];
    addPart(weaponPivot, extrudeSideProfile(framePts, 0.046, { bevelThickness: 0.0045, bevelSize: 0.0035, bevelSegments: 2 }), secMat, 0, 0, -0.06);
    addPart(weaponPivot, beveledBoxGeo(0.049, 0.024, 0.14, 0.003), polymerMat, 0, 0.016, -0.14);
    const gripPts: [number, number][] = [
      [-0.018, -0.02],
      [0.026, -0.02],
      [0.01, -0.106],
      [-0.034, -0.102],
    ];
    addPart(weaponPivot, extrudeSideProfile(gripPts, 0.036, { bevelThickness: 0.0035, bevelSize: 0.0028, bevelSegments: 2 }), polymerMat, 0, 0, -0.04);
    // Insulated cartridge cap & twin stepped electrodes
    addPart(weaponPivot, beveledBoxGeo(0.044, 0.032, 0.022, 0.0025), bluedSteelMat, 0, 0.01, -0.21);
    addPart(weaponPivot, hollowBarrelGeometry(0.006, 0.0028, 0.056, 10), chromeMat, -0.014, 0.011, -0.238);
    addPart(weaponPivot, hollowBarrelGeometry(0.006, 0.0028, 0.056, 10), chromeMat, 0.014, 0.011, -0.238);
    triggerMesh = addBeveledTriggerAssembly(weaponPivot, polymerMat, accentMat, 0, -0.018, -0.085, 0.85, animatedSet);
    addPart(weaponPivot, beveledBoxGeo(0.02, 0.007, 0.046, 0.0012), new THREE.MeshBasicMaterial({ color: 0x00e5ff }), 0, 0.04, -0.1);
    addPart(weaponPivot, beveledBoxGeo(0.005, 0.009, 0.012, 0.001), tritiumFrontMat, 0, 0.042, -0.198);
    muzzlePoint.position.set(0, 0.01, -0.27);
    muzzleFlash.scale.set(0.36, 0.36, 1);
    sightHeightY = 0.052;
  } else if (ms.dualWield) {
    // ==================== DUAL BERETTAS 92FS (open-top slide, walnut medallions, alternate fire) ====================
    const buildBeretta = (ox: number) => {
      const g = new THREE.Group();
      g.position.set(ox, 0, 0);
      const fPts: [number, number][] = [
        [-0.025, -0.018],
        [0.165, -0.012],
        [0.17, 0.006],
        [0.06, 0.01],
        [-0.025, 0.008],
      ];
      addPart(g, extrudeSideProfile(fPts, 0.036, { bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2 }), bluedSteelMat, 0, 0, -0.04);
      // Reciprocating open-top Beretta slide rails + flush serrations
      const sGroup = new THREE.Group();
      markAnimated(sGroup, animatedSet);
      addPart(sGroup, beveledBoxGeo(0.037, 0.024, 0.128, 0.0024), metalMat, 0, 0.022, -0.03);
      addPart(sGroup, beveledBoxGeo(0.0075, 0.019, 0.11, 0.0015), metalMat, -0.0145, 0.02, -0.13);
      addPart(sGroup, beveledBoxGeo(0.0075, 0.019, 0.11, 0.0015), metalMat, 0.0145, 0.02, -0.13);
      for (let i = 0; i < 5; i++) {
        addPart(sGroup, beveledBoxGeo(0.0365, 0.016, 0.0028, 0.0005), darkMetalMat, 0, 0.022, 0.012 - i * 0.0085);
      }
      g.add(sGroup);
      // Exposed crowned hollow chrome barrel
      addPart(g, hollowBarrelGeometry(0.0102, 0.0062, 0.172, 14), chromeMat, 0, 0.02, -0.2);
      // Sculpted walnut grip panels + brass grip screws
      const gpPts: [number, number][] = [
        [-0.012, -0.014],
        [0.03, -0.014],
        [0.008, -0.104],
        [-0.036, -0.098],
      ];
      addPart(g, extrudeSideProfile(gpPts, 0.032, { bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2 }), woodMat, 0, 0, -0.01);
      [-0.017, 0.017].forEach((sx) => {
        addPart(g, new THREE.CylinderGeometry(0.0032, 0.0032, 0.003, 6), brassMat, sx, -0.038, -0.012, 0, 0, Math.PI / 2);
        addPart(g, new THREE.CylinderGeometry(0.0032, 0.0032, 0.003, 6), brassMat, sx, -0.078, -0.02, 0, 0, Math.PI / 2);
      });
      addBeveledTriggerAssembly(g, bluedSteelMat, chromeMat, 0, -0.014, -0.072, 0.88, animatedSet);
      // Exposed skeletonized hammer
      const ham = new THREE.Group();
      ham.position.set(0, 0.018, 0.025);
      addPart(ham, beveledBoxGeo(0.0085, 0.022, 0.011, 0.0014), chromeMat, 0, 0.008, 0.004, -0.3);
      g.add(ham);
      markAnimated(ham, animatedSet);
      // Rear & front 3-dot sights
      addPart(g, beveledBoxGeo(0.022, 0.008, 0.012, 0.001), darkMetalMat, 0, 0.035, 0.012);
      addPart(g, new THREE.BoxGeometry(0.0028, 0.0028, 0.002), tritiumWhiteMat, -0.007, 0.036, 0.019);
      addPart(g, new THREE.BoxGeometry(0.0028, 0.0028, 0.002), tritiumWhiteMat, 0.007, 0.036, 0.019);
      addPart(g, beveledBoxGeo(0.005, 0.01, 0.012, 0.001), darkMetalMat, 0, 0.034, -0.21);
      addPart(g, new THREE.BoxGeometry(0.0028, 0.0028, 0.002), tritiumFrontMat, 0, 0.036, -0.203);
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

    const magGrp = new THREE.Group();
    addPart(magGrp, beveledBoxGeo(0.022, 0.072, 0.032, 0.0018), chromeMat, 0, 0, 0, -0.28);
    addPart(magGrp, beveledBoxGeo(0.026, 0.012, 0.036, 0.0018), polymerMat, 0, -0.036, 0.01, -0.28);
    magGrp.position.set(0.115, -0.068, -0.005);
    weaponPivot.add(magGrp);
    magMesh = markAnimated(magGrp, animatedSet);
    magRestY = -0.068;
    magRestPos.copy(magGrp.position);
    magMaterial = chromeMat;

    const lMagGrp = new THREE.Group();
    addPart(lMagGrp, beveledBoxGeo(0.022, 0.072, 0.032, 0.0018), chromeMat, 0, 0, 0, -0.28);
    addPart(lMagGrp, beveledBoxGeo(0.026, 0.012, 0.036, 0.0018), polymerMat, 0, -0.036, 0.01, -0.28);
    lMagGrp.position.set(-0.115, -0.068, -0.005);
    weaponPivot.add(lMagGrp);
    dualLeftMagMesh = markAnimated(lMagGrp, animatedSet);
    dualLeftMagRestPos = lMagGrp.position.clone();

    muzzlePoint.position.set(0.115, 0.02, -0.295);
    ejectPoint.position.set(0.145, 0.04, -0.08);
    muzzleFlash.scale.set(0.28, 0.28, 1);
    sightHeightY = 0.044;
  } else {
    // ==================== REMAINING 27 STANDARD & SIGNATURE MULTI-PART FIREARMS ====================
    catalogResult = buildCatalogWeaponDetail(item, weaponPivot, mats, animatedSet, skin);
    magMesh = catalogResult.magMesh;
    magRestY = catalogResult.magRestY;
    magRestPos.copy(catalogResult.magMesh.position);
    magBaseRotX = catalogResult.magMesh.rotation.x;
    magMaterial = darkMetalMat;
    boltMesh = catalogResult.boltMesh;
    boltRestZ = catalogResult.boltRestZ;
    if (boltMesh) boltRestPos.copy(boltMesh.position);
    pumpMesh = catalogResult.pumpMesh;
    pumpRestZ = catalogResult.pumpRestZ;
    if (pumpMesh) pumpRestPos.copy(pumpMesh.position);
    hammerMesh = catalogResult.hammerMesh;
    hammerRestRotX = catalogResult.hammerRestRotX;
    triggerMesh = catalogResult.triggerMesh;
    triggerRestRotX = catalogResult.triggerRestRotX;
    cylinderMesh = catalogResult.cylinderMesh;
    if (cylinderMesh) cylinderRestPos.copy(cylinderMesh.position);
    chargingHandlePos.set(0.03, ms.bodyH * 0.3, boltRestZ);
    loadingPortPos.set(0, -ms.bodyH * 0.35, -0.14);
    sightHeightY = catalogResult.sightHeightY;
    muzzlePoint.position.set(...catalogResult.muzzlePos);
    ejectPoint.position.set(...catalogResult.ejectPos);
    const fSize = item.silenced
      ? 0.16
      : item.subType === 'sniper' || item.subType === 'shotgun'
        ? 0.56
        : item.subType === 'pistol'
          ? 0.24
          : 0.36;
    muzzleFlash.scale.set(fSize, fSize, 1);
  }

  muzzlePoint.add(muzzleFlash);
  weaponPivot.add(muzzlePoint);
  weaponPivot.add(ejectPoint);
  animatedSet.add(muzzlePoint);
  animatedSet.add(ejectPoint);

  if (!usedFbx && skin?.saturnRings && !saturnRingsGroup) {
    // Rotating Saturn Rings cleanly centered AROUND the telescopic scope tube (outside 0.036 scope radius, never blocking aim!)
    const scopeCenterY = heroResult ? sightHeightY : ms.optic === 'scope' ? ms.bodyH * 0.54 + 0.056 : sightHeightY;
    const scopeCenterZ = heroResult ? -0.185 : -0.28;
    saturnRingsGroup = new THREE.Group();
    saturnRingsGroup.position.set(0, scopeCenterY, scopeCenterZ);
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
  if (!usedFbx && skin?.purpleAura) {
    const auraRx = item.subType === 'pistol' ? 0.095 : 0.14;
    const auraRy = item.subType === 'pistol' ? 0.075 : 0.1;
    const auraRz = item.subType === 'pistol' ? 0.19 : 0.28;
    const centerZ = item.subType === 'pistol' ? -ms.bodyLen * 0.85 : -ms.bodyLen * 0.55;
    auraDotsGroup = createSubtlePurpleDotAura([0, ms.bodyH * 0.12, centerZ], auraRx, auraRy, auraRz, 11);
    weaponPivot.add(auraDotsGroup);
    markAnimated(auraDotsGroup, animatedSet);
  }

  // Performance: Merge all static geometries by material and wrap in THREE.LOD!
  const staticGroup = new THREE.Group();
  mergeStaticByMaterial(weaponPivot, animatedSet, staticGroup);
  if (staticGroup.children.length > 0) {
    const lod = wrapStaticWithLOD(staticGroup, darkMetalMat, secMat);
    weaponPivot.add(lod);
  }

  // Articulated first-person gloved arms + cuffed palm + knuckle armor + 3-phalanx fingers
  if (includeHands) {
    if (usedFbx && fbxData) {
      if (fbxData.spec.dualWield) {
        rightHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, fbxData.rightHandAnchor, fbxData.spec.rightArmStart ?? [0.22, -0.22, 0.21], 'pistol_right', [0, 0, 0], 0.95);
        leftHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, fbxData.leftHandAnchor, fbxData.spec.leftArmStart ?? [-0.22, -0.22, 0.21], 'pistol_left', [0, 0, 0], 0.95);
      } else if (item.subType === 'pistol') {
        rightHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, fbxData.rightHandAnchor, fbxData.spec.rightArmStart ?? [0.15, -0.215, 0.21], 'pistol_right', [0, 0, 0], 0.95);
        leftHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, fbxData.leftHandAnchor, fbxData.spec.leftArmStart ?? [-0.15, -0.225, 0.19], 'pistol_left', [0, 0, 0], 0.95);
      } else {
        rightHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, fbxData.rightHandAnchor, fbxData.spec.rightArmStart ?? [0.17, -0.225, 0.22], 'rifle_right', [0, 0, 0], 0.96);
        leftHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, fbxData.leftHandAnchor, fbxData.spec.leftArmStart ?? [-0.21, -0.21, 0.12], 'rifle_left', [0, 0, 0], 0.96);
      }
    } else if (heroResult) {
      const ha = heroResult.handAnchors;
      rightHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, ha.rightWrist, ha.rightArmStart, ha.rightPose);
      leftHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, ha.leftWrist, ha.leftArmStart, ha.leftPose);
    } else if (catalogResult) {
      const ha = catalogResult.handAnchors;
      rightHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, ha.rightWrist, ha.rightArmStart, ha.rightPose, [0, 0, 0], 0.96);
      leftHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, ha.leftWrist, ha.leftArmStart, ha.leftPose, [0, 0, 0], 0.96);
    } else if (ms.dualWield) {
      rightHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, [0.115, -0.072, -0.008], [0.22, -0.22, 0.21], 'pistol_right', [0, 0, 0], 0.95);
      leftHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, [-0.115, -0.072, -0.008], [-0.22, -0.22, 0.21], 'pistol_left', [0, 0, 0], 0.95);
    } else if (ms.grenadeKind) {
      rightHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, [0.025, -0.045, -0.06], [0.145, -0.2, 0.18], 'grenade_right', [0, 0, 0], 1.0);
    } else if (ms.taser) {
      rightHandRig = addArticulatedGlovedHand(handsGroup, textures, charSkin, [0.008, -0.068, -0.024], [0.15, -0.215, 0.21], 'pistol_right', [0, 0, 0], 0.95);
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
    usedFbx && fbxData?.spec.adsZ !== undefined
      ? fbxData.spec.adsZ
      : usedFbx
        ? item.subType === 'pistol'
          ? -0.22
          : item.subType === 'sniper'
            ? -0.18
            : -0.16
        : item.subType === 'pistol'
          ? -0.21
          : -0.15,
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
    animatedNebulaTex,
    adsLocalPos,
    hipLocalPos,
    sightHeightY,
    leftHandRig,
    rightHandRig,
    magRestPos,
    magBaseRotX,
    magMaterial,
    dualLeftMagMesh,
    dualLeftMagRestPos,
    boltRestPos,
    pumpRestPos,
    cylinderRestPos,
    loadingPortPos,
    chargingHandlePos,
  };
}

/** Builds one of the 4 playable Knife models (Tactical, Karambit, Butterfly, M9 Bayonet) with PBR finishes, LOD & hands */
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
  const skinRoughMap = resolveSkinRoughMap(skin, textures);
  const usePhysical = Boolean(skin && (skin.tier === 'mythic' || skin.tier === 'legendary'));
  const bladeTint = skin
    ? skin.pattern === 'solid' || skin.pattern === 'gold'
      ? skin.primaryColor
      : new THREE.Color(skin.primaryColor).lerp(new THREE.Color(0xffffff), 0.28).getHex()
    : knife.defaultMetal;

  const bladeMat = usePhysical
    ? new THREE.MeshPhysicalMaterial({
        color: bladeTint,
        metalness: skin ? skin.metalness : 0.94,
        roughness: skin ? skin.roughness : 0.16,
        clearcoat: 0.95,
        clearcoatRoughness: 0.08,
        reflectivity: 1.0,
        map: skinMap,
        roughnessMap: skinRoughMap,
        normalMap: textures?.gunMetalNormalTex ?? null,
        normalScale: new THREE.Vector2(0.35, 0.35),
        emissive: skin?.emissiveColor ?? 0x000000,
        emissiveIntensity: skin?.emissiveIntensity ? skin.emissiveIntensity * 0.45 : 0,
      })
    : new THREE.MeshStandardMaterial({
        color: bladeTint,
        metalness: skin ? skin.metalness : 0.92,
        roughness: skin ? skin.roughness : 0.18,
        map: skinMap,
        roughnessMap: skinRoughMap,
        normalMap: textures?.gunMetalNormalTex ?? null,
        normalScale: new THREE.Vector2(0.38, 0.38),
        emissive: skin?.emissiveColor ?? 0x000000,
        emissiveIntensity: skin?.emissiveIntensity ? skin.emissiveIntensity * 0.45 : 0,
      });

  const handleCol = new THREE.Color(skin ? skin.secondaryColor : knife.defaultHandle);
  const handleLum = 0.2126 * handleCol.r + 0.7152 * handleCol.g + 0.0722 * handleCol.b;
  if (skin && handleLum > 0.35) {
    handleCol.lerp(new THREE.Color(0x161822), 0.78);
  }
  const handleMat = new THREE.MeshStandardMaterial({
    color: handleCol.getHex(),
    metalness: 0.22,
    roughness: 0.64,
    map: textures?.polymerTex ?? null,
    bumpMap: textures?.polymerBumpTex ?? null,
    bumpScale: 0.005,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin ? (handleLum > 0.35 ? skin.secondaryColor : skin.accentColor) : knife.defaultAccent,
    metalness: 0.88,
    roughness: 0.2,
    emissive: skin?.emissiveColor ?? 0x000000,
    emissiveIntensity: skin?.emissiveIntensity ?? 0,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x191f27,
    metalness: 0.86,
    roughness: 0.3,
    map: textures?.gunMetalTex ?? null,
    roughnessMap: textures?.metalRoughTex ?? null,
    normalMap: textures?.gunMetalNormalTex ?? null,
    normalScale: new THREE.Vector2(0.32, 0.32),
  });

  const knifeMesh = buildDetailedKnifeModel(knife, bladeMat, handleMat, accentMat, darkSteelMat, skin);
  weaponPivot.add(knifeMesh);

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

  let emberGroup: THREE.Group | null = null;
  if (skin?.emberParticles) {
    emberGroup = new THREE.Group();
    emberGroup.position.set(0, 0.018, -0.22);
    const eGeo = new THREE.OctahedronGeometry(0.0046, 0);
    const eMatHot = new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.9, depthWrite: false });
    const eMatRed = new THREE.MeshBasicMaterial({ color: 0xff5722, transparent: true, opacity: 0.82, depthWrite: false });
    for (let i = 0; i < 10; i++) {
      const p = (i / 10) * Math.PI * 2;
      const m = new THREE.Mesh(eGeo, i % 2 === 0 ? eMatHot : eMatRed);
      m.userData.ember = {
        phase: p,
        radius: 0.032 + (i % 3) * 0.014,
        speed: 1.1 + (i % 3) * 0.25,
        zOffset: -0.18 + (i / 9) * 0.34,
        bob: 0.03,
      };
      m.position.set(Math.cos(p) * 0.038, Math.sin(p) * 0.02, -0.18 + (i / 9) * 0.34);
      emberGroup.add(m);
    }
    weaponPivot.add(emberGroup);
    markAnimated(emberGroup, animatedSet);
  }

  const staticGroup = new THREE.Group();
  mergeStaticByMaterial(weaponPivot, animatedSet, staticGroup);
  if (staticGroup.children.length > 0) {
    weaponPivot.add(wrapStaticWithLOD(staticGroup, darkSteelMat, handleMat));
  }

  if (includeHands) {
    addArticulatedGlovedHand(handsGroup, textures, charSkin, [0.012, -0.02, -0.006], [0.16, -0.19, 0.22], 'knife_right', [0, 0, 0], 1.0);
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
    saturnPlanetsGroup: null,
    saturnSunMesh: null,
    saturnStarsGroup: null,
    galaxyCoreGroup: null,
    auraDotsGroup,
    dragonGroup: null,
    dragonJawMesh: null,
    dragonEyesMesh: null,
    dragonGlowMats: [],
    emberGroup,
    animatedNebulaTex: null,
    adsLocalPos: new THREE.Vector3(0.08, -0.12, -0.24),
    hipLocalPos: new THREE.Vector3(0.18, -0.14, -0.29),
    sightHeightY: 0.05,
    leftHandRig: null,
    rightHandRig: null,
    magRestPos: new THREE.Vector3(),
    magBaseRotX: 0,
    magMaterial: null,
    dualLeftMagMesh: null,
    dualLeftMagRestPos: null,
    boltRestPos: new THREE.Vector3(),
    pumpRestPos: new THREE.Vector3(),
    cylinderRestPos: new THREE.Vector3(),
    loadingPortPos: new THREE.Vector3(),
    chargingHandlePos: new THREE.Vector3(),
  };
}
