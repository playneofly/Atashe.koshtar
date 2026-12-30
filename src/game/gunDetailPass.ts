import * as THREE from 'three';
import { WeaponSubType } from './types';

export interface GunDetailPassOptions {
  weaponId?: string;
  subType?: WeaponSubType;
  /** Skip Picatinny rail teeth (e.g. for guns with integrated scopes or classic pistols) */
  skipRail?: boolean;
  /** Skip iron sights (e.g. for sniper rifles with scopes) */
  skipIronSights?: boolean;
  /** Force re-running detail pass if already applied */
  force?: boolean;
}

export interface GunDetailPassResult {
  group: THREE.Group;
  drawCalls: number;
  partCount: number;
  skipped: boolean;
}

// ============================================================================
// Shared Low-Cost Materials (reused across every gun on mobile)
// ============================================================================

let sharedMetalDetailMat: THREE.MeshStandardMaterial | null = null;
let sharedMatteDetailMat: THREE.MeshStandardMaterial | null = null;

function getMetalDetailMaterial(): THREE.MeshStandardMaterial {
  if (!sharedMetalDetailMat) {
    sharedMetalDetailMat = new THREE.MeshStandardMaterial({
      color: 0x262c34,
      metalness: 0.85,
      roughness: 0.38,
    });
    sharedMetalDetailMat.name = 'gun-detail-metal-shared';
  }
  return sharedMetalDetailMat;
}

function getMatteDetailMaterial(): THREE.MeshStandardMaterial {
  if (!sharedMatteDetailMat) {
    sharedMatteDetailMat = new THREE.MeshStandardMaterial({
      color: 0x16191e,
      metalness: 0.06,
      roughness: 0.88,
    });
    sharedMatteDetailMat.name = 'gun-detail-matte-shared';
  }
  return sharedMatteDetailMat;
}

// ============================================================================
// Self-Contained BufferGeometry Merger (safe in browser & Node tests)
// ============================================================================

/**
 * Merges multiple transformed BufferGeometries (indexed or non-indexed) into a
 * single non-indexed BufferGeometry with position and normal attributes so all
 * gun micro-details render in 1-2 draw calls on mobile WebGL.
 */
export function mergeSimpleGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geoms.length === 0) return null;

  let totalVerts = 0;
  const prepared: THREE.BufferGeometry[] = [];

  for (const g of geoms) {
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIdx.getAttribute('normal')) {
      nonIdx.computeVertexNormals();
    }
    const pos = nonIdx.getAttribute('position');
    if (pos && pos.count > 0) {
      totalVerts += pos.count;
      prepared.push(nonIdx);
    } else {
      nonIdx.dispose();
    }
  }

  if (totalVerts === 0) {
    for (const p of prepared) p.dispose();
    return null;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const p of prepared) {
    const pos = p.getAttribute('position');
    const nrm = p.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      const dst = (offset + i) * 3;
      positions[dst] = pos.getX(i);
      positions[dst + 1] = pos.getY(i);
      positions[dst + 2] = pos.getZ(i);
      normals[dst] = nrm.getX(i);
      normals[dst + 1] = nrm.getY(i);
      normals[dst + 2] = nrm.getZ(i);
    }
    offset += pos.count;
    p.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingSphere();
  return merged;
}

function addBoxPart(
  list: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0 || ry !== 0 || rz !== 0) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  }
  g.translate(x, y, z);
  list.push(g);
}

function addCylPart(
  list: THREE.BufferGeometry[],
  radiusTop: number,
  radiusBottom: number,
  height: number,
  segments: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const g = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
  if (rx !== 0 || ry !== 0 || rz !== 0) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  }
  g.translate(x, y, z);
  list.push(g);
}

/**
 * Computes weapon body bounding box excluding magazine meshes and any existing
 * detail pass group so micro-details never shift or depend on detached mags.
 */
function computeBodyBounds(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.isMagazine || obj.userData?.part === 'magazine' || obj.userData?.isDetailPass) return;
    if (!obj.geometry) return;
    obj.geometry.computeBoundingBox();
    if (!obj.geometry.boundingBox) return;
    tmp.copy(obj.geometry.boundingBox);
    tmp.applyMatrix4(obj.matrixWorld);
    tmp.applyMatrix4(invRoot);
    box.union(tmp);
  });

  if (box.isEmpty()) {
    box.set(new THREE.Vector3(-0.04, -0.08, -0.25), new THREE.Vector3(0.04, 0.06, 0.2));
  }
  return box;
}

/**
 * Applies a non-destructive micro-detail pass (receiver bevels, screws/pins,
 * iron sights, Picatinny rail teeth, ejection port recess, grip stipple panels,
 * and muzzle crown/brake ring) merged into at most 2 draw calls per weapon.
 *
 * Preserves weapon silhouettes, magazine meshes (`isMagazine`), grip points,
 * and animation pivots verbatim.
 */
export function applyGunDetailPass(
  root: THREE.Object3D,
  options: GunDetailPassOptions = {},
): GunDetailPassResult {
  const existing = root.children.find((c) => c.userData?.isDetailPass) as THREE.Group | undefined;
  if (existing) {
    if (!options.force) {
      return {
        group: existing,
        drawCalls: existing.children.length,
        partCount: existing.userData?.detailPartCount ?? 0,
        skipped: true,
      };
    }
    root.remove(existing);
    existing.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
  }

  const group = new THREE.Group();
  group.name = 'gun-micro-details';
  group.userData = { isDetailPass: true };

  const sub = options.subType ?? 'rifle';
  if (sub === 'melee') {
    group.userData.detailPartCount = 0;
    root.add(group);
    return { group, drawCalls: 0, partCount: 0, skipped: true };
  }

  const bounds = computeBodyBounds(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);

  const isPistol = sub === 'pistol' || sub === 'taser';
  const isSniper = sub === 'sniper';
  const metalGeoms: THREE.BufferGeometry[] = [];
  const matteGeoms: THREE.BufferGeometry[] = [];

  const bodyHalfW = Math.max(0.016, Math.min(0.055, size.x * 0.42));
  const topY = bounds.max.y - Math.min(0.008, size.y * 0.04);
  const receiverY = center.y + size.y * 0.14;
  const receiverLen = Math.max(0.14, size.z * (isPistol ? 0.65 : 0.44));
  const receiverZ = center.z + size.z * (isPistol ? 0.04 : 0.05);

  // 1) Subtle bevel / chamfered strips along top receiver edges
  const bevelLen = receiverLen * 0.88;
  for (const side of [-1, 1]) {
    addBoxPart(
      metalGeoms,
      0.006,
      0.005,
      bevelLen,
      center.x + side * (bodyHalfW * 0.88),
      topY - 0.004,
      receiverZ,
      0,
      0,
      side * 0.72,
    );
  }

  // 2) Receiver rivets / pins & grip screws (low-poly 6-sided cylinders)
  const pinXs = [center.x - bodyHalfW * 0.96, center.x + bodyHalfW * 0.96];
  const pinZs = isPistol
    ? [receiverZ - receiverLen * 0.25, receiverZ + receiverLen * 0.22]
    : [receiverZ - receiverLen * 0.34, receiverZ, receiverZ + receiverLen * 0.32];
  for (const px of pinXs) {
    for (const pz of pinZs) {
      addCylPart(metalGeoms, 0.004, 0.004, 0.004, 6, px, receiverY - 0.012, pz, 0, 0, Math.PI / 2);
    }
  }
  // Grip screws slightly lower near rear half
  for (const px of pinXs) {
    addCylPart(
      metalGeoms,
      0.0045,
      0.0045,
      0.004,
      6,
      px,
      bounds.min.y + size.y * 0.28,
      bounds.max.z - size.z * 0.24,
      0,
      0,
      Math.PI / 2,
    );
  }

  // 3) Picatinny rail teeth along top receiver (skipped for pistols / opt-out)
  if (!isPistol && !options.skipRail) {
    const toothCount = Math.max(5, Math.min(11, Math.round(receiverLen / 0.036)));
    const railStart = receiverZ - receiverLen * 0.4;
    const railStep = (receiverLen * 0.8) / Math.max(1, toothCount - 1);
    for (let i = 0; i < toothCount; i++) {
      addBoxPart(metalGeoms, bodyHalfW * 0.92, 0.005, 0.012, center.x, topY + 0.0025, railStart + i * railStep);
    }
  }

  // 4) Iron sights (front post/blade + rear notch)
  if (!options.skipIronSights && !isSniper) {
    const sightZFront = bounds.min.z + Math.min(0.05, size.z * 0.12);
    const sightZRear = receiverZ + receiverLen * 0.36;
    // Front blade + subtle side ears
    addBoxPart(metalGeoms, 0.0045, 0.014, 0.008, center.x, topY + 0.007, sightZFront);
    // Rear notch (two small pillars)
    for (const side of [-1, 1]) {
      addBoxPart(metalGeoms, 0.006, 0.011, 0.009, center.x + side * 0.01, topY + 0.0055, sightZRear);
    }
  }

  // 5) Right-side ejection port recess & dust cover strip
  const portLen = Math.max(0.045, receiverLen * 0.26);
  addBoxPart(
    matteGeoms,
    0.005,
    0.016,
    portLen,
    center.x + bodyHalfW * 0.97,
    receiverY + 0.004,
    receiverZ - receiverLen * 0.06,
  );
  addBoxPart(
    metalGeoms,
    0.004,
    0.004,
    portLen * 1.05,
    center.x + bodyHalfW * 1.0,
    receiverY - 0.006,
    receiverZ - receiverLen * 0.06,
  );

  // 6) Grip stippling overlay panel (both sides of rear grip area)
  const gripPanelZ = bounds.max.z - size.z * (isPistol ? 0.28 : 0.24);
  const gripPanelY = bounds.min.y + size.y * 0.26;
  const gripPanelH = Math.max(0.036, Math.min(0.068, size.y * 0.34));
  for (const side of [-1, 1]) {
    addBoxPart(
      matteGeoms,
      0.004,
      gripPanelH,
      0.024,
      center.x + side * (bodyHalfW * 0.72),
      gripPanelY,
      gripPanelZ,
    );
  }

  // 7) Muzzle crown / flash-hider ring right at barrel tip (-Z)
  const muzzleZ = bounds.min.z + 0.01;
  const muzzleR = isPistol ? 0.01 : isSniper ? 0.016 : 0.013;
  addCylPart(metalGeoms, muzzleR, muzzleR * 1.08, 0.024, 8, center.x, receiverY + 0.004, muzzleZ, Math.PI / 2, 0, 0);
  addCylPart(matteGeoms, muzzleR * 0.62, muzzleR * 0.62, 0.006, 8, center.x, receiverY + 0.004, bounds.min.z, Math.PI / 2, 0, 0);

  const partCount = metalGeoms.length + matteGeoms.length;
  let drawCalls = 0;

  const mergedMetal = mergeSimpleGeometries(metalGeoms);
  for (const g of metalGeoms) g.dispose();
  if (mergedMetal) {
    const metalMesh = new THREE.Mesh(mergedMetal, getMetalDetailMaterial());
    metalMesh.name = 'gun-detail-metal';
    metalMesh.userData = { isDetailPass: true, pbrRole: 'hardware', pbrKind: 'gun_metal_dark' };
    metalMesh.castShadow = false;
    metalMesh.receiveShadow = false;
    group.add(metalMesh);
    drawCalls += 1;
  }

  const mergedMatte = mergeSimpleGeometries(matteGeoms);
  for (const g of matteGeoms) g.dispose();
  if (mergedMatte) {
    const matteMesh = new THREE.Mesh(mergedMatte, getMatteDetailMaterial());
    matteMesh.name = 'gun-detail-matte';
    matteMesh.userData = { isDetailPass: true, pbrRole: 'grip', pbrKind: 'polymer_grip' };
    matteMesh.castShadow = false;
    matteMesh.receiveShadow = false;
    group.add(matteMesh);
    drawCalls += 1;
  }

  group.userData.detailPartCount = partCount;
  root.add(group);
  return { group, drawCalls, partCount, skipped: false };
}

/**
 * Disposes the shared detail pass materials.
 */
export function disposeGunDetailPassMaterials(): void {
  if (sharedMetalDetailMat) {
    sharedMetalDetailMat.dispose();
    sharedMetalDetailMat = null;
  }
  if (sharedMatteDetailMat) {
    sharedMatteDetailMat.dispose();
    sharedMatteDetailMat = null;
  }
}
