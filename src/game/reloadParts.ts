import * as THREE from 'three';
import { ArsenalItem } from './arsenal';
import { CosmeticSkinDef } from './cosmetics';
import { CachedGunFbxData } from './gunFbxLoader';
import { getFbxMaterialsForSkin } from './gunSkinEffects';
import { WeaponMaterialPalette } from './weaponMaterials';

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

/**
 * Wraps a grip-interior magazine mesh in a parent Group whose child `visible` getter
 * stays `false` whenever the parent is at rest, and becomes `true` automatically
 * as soon as reload slides or rotates it out of the grip bottom.
 */
function attachHiddenAtRestChild(
  container: THREE.Group,
  childMesh: THREE.Mesh,
  restPos: THREE.Vector3,
  baseRotX: number,
): void {
  container.add(childMesh);
  Object.defineProperty(childMesh, 'visible', {
    configurable: true,
    enumerable: true,
    get() {
      return (
        Math.abs(container.position.x - restPos.x) > 0.0015 ||
        Math.abs(container.position.y - restPos.y) > 0.0015 ||
        Math.abs(container.position.z - restPos.z) > 0.0015 ||
        Math.abs(container.rotation.x - baseRotX) > 0.015 ||
        Math.abs(container.rotation.y) > 0.015 ||
        Math.abs(container.rotation.z) > 0.015
      );
    },
    set() {
      // Visibility is strictly governed by displacement from rest pose.
    },
  });
}

/**
 * Mounts the separated ORIGINAL magazine geometry (zero fake procedural magazines,
 * zero magwell collar plates, zero extra overlaid slide/bolt/pump/cylinder meshes)
 * so every Quaternius FBX firearm looks 100% identical to the original model at rest.
 */
export function buildFbxMovingReloadParts(
  item: ArsenalItem,
  weaponPivot: THREE.Group,
  fbxData: CachedGunFbxData,
  skin: CosmeticSkinDef | null | undefined,
  mats: WeaponMaterialPalette,
  animatedSet: Set<THREE.Object3D>,
): FbxReloadPartsResult {
  const { bounds, size, spec, magPart } = fbxData;
  const isShotgun = item.subType === 'shotgun';
  const isPistol = item.subType === 'pistol';
  const isDual = Boolean(spec.dualWield);

  const mark = <T extends THREE.Object3D>(obj: T): T => {
    obj.userData.animated = true;
    animatedSet.add(obj);
    return obj;
  };

  let magMesh: THREE.Object3D = new THREE.Group();
  const magRestPos = new THREE.Vector3(
    fbxData.magAnchor[0],
    fbxData.magAnchor[1],
    fbxData.magAnchor[2],
  );
  let magBaseRotX = 0;
  let magMaterial: THREE.Material = mats.darkMetalMat;
  let dualLeftMagMesh: THREE.Object3D | null = null;
  let dualLeftMagRestPos: THREE.Vector3 | null = null;

  const boltRestPos = new THREE.Vector3();
  const pumpRestPos = new THREE.Vector3();
  const cylinderRestPos = new THREE.Vector3();

  if (magPart) {
    // Reuse the exact cached PBR material array for the active skin
    const partMats = getFbxMaterialsForSkin(magPart.roles, skin, null);
    magMaterial = partMats[0] ?? mats.darkMetalMat;
    magBaseRotX = magPart.baseRotX;

    if (isDual) {
      const rx = magPart.restCenter[0] + 0.115;
      const ry = magPart.restCenter[1];
      const rz = magPart.restCenter[2];
      magRestPos.set(rx, ry, rz);

      const rMesh = new THREE.Mesh(magPart.geometry, partMats);
      if (magPart.hiddenAtRest) {
        const rGroup = new THREE.Group();
        rGroup.position.copy(magRestPos);
        rGroup.rotation.x = magBaseRotX;
        attachHiddenAtRestChild(rGroup, rMesh, magRestPos, magBaseRotX);
        weaponPivot.add(rGroup);
        magMesh = mark(rGroup);
      } else {
        rMesh.position.copy(magRestPos);
        rMesh.rotation.x = magBaseRotX;
        weaponPivot.add(rMesh);
        magMesh = mark(rMesh);
      }

      const lx = magPart.restCenter[0] - 0.115;
      dualLeftMagRestPos = new THREE.Vector3(lx, ry, rz);
      const lMesh = new THREE.Mesh(magPart.geometry, partMats);
      if (magPart.hiddenAtRest) {
        const lGroup = new THREE.Group();
        lGroup.position.copy(dualLeftMagRestPos);
        lGroup.rotation.x = magBaseRotX;
        attachHiddenAtRestChild(lGroup, lMesh, dualLeftMagRestPos, magBaseRotX);
        weaponPivot.add(lGroup);
        dualLeftMagMesh = mark(lGroup);
      } else {
        lMesh.position.copy(dualLeftMagRestPos);
        lMesh.rotation.x = magBaseRotX;
        weaponPivot.add(lMesh);
        dualLeftMagMesh = mark(lMesh);
      }
    } else {
      magRestPos.set(magPart.restCenter[0], magPart.restCenter[1], magPart.restCenter[2]);
      const mesh = new THREE.Mesh(magPart.geometry, partMats);
      if (magPart.hiddenAtRest) {
        const holder = new THREE.Group();
        holder.position.copy(magRestPos);
        holder.rotation.x = magBaseRotX;
        attachHiddenAtRestChild(holder, mesh, magRestPos, magBaseRotX);
        weaponPivot.add(holder);
        magMesh = mark(holder);
      } else {
        mesh.position.copy(magRestPos);
        mesh.rotation.x = magBaseRotX;
        weaponPivot.add(mesh);
        magMesh = mark(mesh);
      }
    }
  } else {
    // Shotguns / revolvers: keep an empty invisible pivot at the anchor (no fake parts added!)
    magMesh = mark(new THREE.Group());
    magMesh.position.copy(magRestPos);
    weaponPivot.add(magMesh);
  }

  const halfW = Math.max(0.012, size.x * 0.5);
  const recZ = bounds.min.z + size.z * (isPistol ? 0.56 : 0.58);
  const barrelY = bounds.min.y + size.y * (spec.barrelHeightRatio ?? 0.7);
  const isLeftSideHandle = item.id === 'mp5sd' || item.id === 'p90' || item.id === 'aug';
  const side = isLeftSideHandle ? -1 : 1;

  const chargingHandlePos = new THREE.Vector3(
    isDual ? 0.115 : side * Math.max(0.014, halfW * 0.85),
    barrelY + 0.008,
    item.id === 'mp5sd' ? bounds.min.z + size.z * 0.3 : recZ - 0.04,
  );
  const loadingPortPos = new THREE.Vector3(
    0,
    bounds.min.y + size.y * 0.42,
    recZ - (isShotgun ? 0.05 : 0),
  );

  return {
    magMesh,
    magRestPos,
    magBaseRotX,
    magMaterial,
    dualLeftMagMesh,
    dualLeftMagRestPos,
    boltMesh: null,
    boltRestPos,
    pumpMesh: null,
    pumpRestPos,
    cylinderMesh: null,
    cylinderRestPos,
    loadingPortPos,
    chargingHandlePos,
  };
}
