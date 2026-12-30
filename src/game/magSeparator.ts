import * as THREE from 'three';
import type { FbxMaterialRole } from './gunFbxLoader';

export type MagazineSplitMode = 'extracted' | 'grip_hidden' | 'none';

export interface SeparatedMagazinePart {
  geometry: THREE.BufferGeometry;
  roles: FbxMaterialRole[];
  /** Center of the original magazine geometry in local weapon space */
  restCenter: [number, number, number];
  /** Initial X rotation in local weapon space (0 for extracted original geometry) */
  baseRotX: number;
  /** True for grip-interior pistol mags that stay hidden at rest and slide out only during reload */
  hiddenAtRest: boolean;
}

export interface SeparateMagazineOptions {
  /** Normalized [minZFrac, maxZFrac, maxYFrac] box region of the magazine */
  bakedMagCut?: [number, number, number];
  /** Fallback normalized Z fraction [0..1] for detachable magazine center */
  magZFrac?: number;
  /** Weapon magazine archetype hint */
  magKind?: 'pistol' | 'curved' | 'straight' | 'smg' | 'p90' | 'bizon' | 'sniper' | 'none' | 'revolver';
  /** Calibrated right-hand grip anchor in local weapon space (for grip-interior pistol mags) */
  rightHandAnchor?: [number, number, number];
  /** Bounding box of the full weapon BEFORE splitting */
  baseBox: THREE.Box3;
  /** True for shotguns / tube-fed weapons */
  isShotgun?: boolean;
  /** True for revolvers */
  isRevolver?: boolean;
}

export interface SeparateMagazineResult {
  bodyGeometry: THREE.BufferGeometry;
  magPart: SeparatedMagazinePart | null;
  mode: MagazineSplitMode;
}

interface RawTri {
  p: [number, number, number, number, number, number, number, number, number];
  n: [number, number, number, number, number, number, number, number, number] | null;
  uv: [number, number, number, number, number, number] | null;
  matIdx: number;
  cx: number;
  cy: number;
  cz: number;
}

class UnionFind {
  private parent: Int32Array;
  private rank: Uint8Array;

  constructor(n: number) {
    this.parent = new Int32Array(n);
    this.rank = new Uint8Array(n);
    for (let i = 0; i < n; i++) this.parent[i] = i;
  }

  find(x: number): number {
    let r = x;
    while (this.parent[r] !== r) r = this.parent[r];
    let curr = x;
    while (curr !== r) {
      const next = this.parent[curr];
      this.parent[curr] = r;
      curr = next;
    }
    return r;
  }

  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    if (this.rank[ra] < this.rank[rb]) this.parent[ra] = rb;
    else if (this.rank[ra] > this.rank[rb]) this.parent[rb] = ra;
    else {
      this.parent[rb] = ra;
      this.rank[ra]++;
    }
  }
}

function readTriangles(geo: THREE.BufferGeometry): RawTri[] {
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return [];
  const normAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const idxAttr = geo.index;

  const totalCount = idxAttr ? idxAttr.count : posAttr.count;
  const groups =
    geo.groups.length > 0
      ? geo.groups
      : [{ start: 0, count: totalCount, materialIndex: 0 }];

  const tris: RawTri[] = [];
  const getIndex = (k: number) => (idxAttr ? idxAttr.getX(k) : k);

  for (const gr of groups) {
    const matIdx = gr.materialIndex ?? 0;
    const end = Math.min(totalCount, gr.start + gr.count);
    for (let i = gr.start; i + 2 < end; i += 3) {
      const i0 = getIndex(i);
      const i1 = getIndex(i + 1);
      const i2 = getIndex(i + 2);

      const x0 = posAttr.getX(i0);
      const y0 = posAttr.getY(i0);
      const z0 = posAttr.getZ(i0);
      const x1 = posAttr.getX(i1);
      const y1 = posAttr.getY(i1);
      const z1 = posAttr.getZ(i1);
      const x2 = posAttr.getX(i2);
      const y2 = posAttr.getY(i2);
      const z2 = posAttr.getZ(i2);

      const n: RawTri['n'] = normAttr
        ? [
            normAttr.getX(i0),
            normAttr.getY(i0),
            normAttr.getZ(i0),
            normAttr.getX(i1),
            normAttr.getY(i1),
            normAttr.getZ(i1),
            normAttr.getX(i2),
            normAttr.getY(i2),
            normAttr.getZ(i2),
          ]
        : null;

      const uv: RawTri['uv'] = uvAttr
        ? [
            uvAttr.getX(i0),
            uvAttr.getY(i0),
            uvAttr.getX(i1),
            uvAttr.getY(i1),
            uvAttr.getX(i2),
            uvAttr.getY(i2),
          ]
        : null;

      tris.push({
        p: [x0, y0, z0, x1, y1, z1, x2, y2, z2],
        n,
        uv,
        matIdx,
        cx: (x0 + x1 + x2) / 3,
        cy: (y0 + y1 + y2) / 3,
        cz: (z0 + z1 + z2) / 3,
      });
    }
  }
  return tris;
}

function buildGeometryFromTriangles(tris: RawTri[], offset?: THREE.Vector3): THREE.BufferGeometry {
  const byMat = new Map<number, RawTri[]>();
  for (const t of tris) {
    let arr = byMat.get(t.matIdx);
    if (!arr) {
      arr = [];
      byMat.set(t.matIdx, arr);
    }
    arr.push(t);
  }

  const matOrder = Array.from(byMat.keys()).sort((a, b) => a - b);
  const vertCount = tris.length * 3;
  const positions = new Float32Array(vertCount * 3);
  const hasNorm = tris.length > 0 && tris[0].n !== null;
  const hasUv = tris.length > 0 && tris[0].uv !== null;
  const normals = hasNorm ? new Float32Array(vertCount * 3) : null;
  const uvs = hasUv ? new Float32Array(vertCount * 2) : null;

  const ox = offset ? offset.x : 0;
  const oy = offset ? offset.y : 0;
  const oz = offset ? offset.z : 0;

  const geo = new THREE.BufferGeometry();
  let vCursor = 0;

  for (const matIdx of matOrder) {
    const groupTris = byMat.get(matIdx)!;
    const gStart = vCursor;
    for (const t of groupTris) {
      for (let k = 0; k < 3; k++) {
        const pBase = vCursor * 3;
        positions[pBase] = t.p[k * 3] - ox;
        positions[pBase + 1] = t.p[k * 3 + 1] - oy;
        positions[pBase + 2] = t.p[k * 3 + 2] - oz;
        if (normals && t.n) {
          normals[pBase] = t.n[k * 3];
          normals[pBase + 1] = t.n[k * 3 + 1];
          normals[pBase + 2] = t.n[k * 3 + 2];
        }
        if (uvs && t.uv) {
          const uBase = vCursor * 2;
          uvs[uBase] = t.uv[k * 2];
          uvs[uBase + 1] = t.uv[k * 2 + 1];
        }
        vCursor++;
      }
    }
    geo.addGroup(gStart, vCursor - gStart, matIdx);
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (normals) {
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  } else {
    geo.computeVertexNormals();
  }
  if (uvs) {
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function buildGripInteriorMag(
  baseBox: THREE.Box3,
  rightHandAnchor?: [number, number, number],
): SeparatedMagazinePart {
  const size = baseBox.getSize(new THREE.Vector3());
  const w = Math.min(0.017, Math.max(0.012, size.x * 0.48));
  const h = Math.min(0.072, Math.max(0.052, size.y * 0.56));
  const d = Math.min(0.025, Math.max(0.018, size.z * 0.095));
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.userData.sharedFbx = true;

  const anchorX = 0;
  const anchorY = rightHandAnchor
    ? rightHandAnchor[1] - 0.008
    : baseBox.min.y + size.y * 0.34;
  const anchorZ = rightHandAnchor
    ? rightHandAnchor[2] + 0.012
    : baseBox.min.z + size.z * 0.78;

  return {
    geometry: geo,
    roles: ['darkMetal'],
    restCenter: [anchorX, anchorY, anchorZ],
    baseRotX: -0.22,
    hiddenAtRest: true,
  };
}

/**
 * Separates the ORIGINAL magazine geometry directly from a weapon's BufferGeometry
 * (by connected triangle islands, with a non-destructive region-split fallback if
 * the magazine is fused into the receiver mesh).
 *
 * Guarantees:
 * - Zero triangles are ever deleted or replaced with fake procedural boxes.
 * - UVs, normals, and per-triangle materialIndex groups are preserved verbatim.
 * - When the separated mag mesh is placed at `restCenter`, `body + mag` is
 *   triangle-for-triangle identical to the original model.
 * - Grip-fed pistols keep 100% of the original model intact and return an internal
 *   magazine part marked `hiddenAtRest: true` that slides out only during reload.
 */
export function separateOriginalMagazine(
  sourceGeo: THREE.BufferGeometry,
  roles: FbxMaterialRole[],
  options: SeparateMagazineOptions,
): SeparateMagazineResult {
  const { baseBox, magKind, bakedMagCut, magZFrac, isShotgun, isRevolver, rightHandAnchor } = options;

  // Shotguns (tube-fed shell reload) and revolvers keep 100% of original geometry intact
  if (isShotgun || isRevolver || magKind === 'none' || magKind === 'revolver') {
    return { bodyGeometry: sourceGeo, magPart: null, mode: 'none' };
  }

  // Grip-fed pistols: keep 100% of the original FBX intact; hide interior mag at rest
  if (magKind === 'pistol') {
    return {
      bodyGeometry: sourceGeo,
      magPart: buildGripInteriorMag(baseBox, rightHandAnchor),
      mode: 'grip_hidden',
    };
  }

  const tris = readTriangles(sourceGeo);
  if (tris.length < 16) {
    return { bodyGeometry: sourceGeo, magPart: null, mode: 'none' };
  }

  const size = baseBox.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.01);
  const quant = maxDim * 0.002;
  const invQuant = 1 / quant;

  // Compute target magazine region in local weapon space
  let minZCut: number;
  let maxZCut: number;
  let minYCut: number;
  let maxYCut: number;

  if (magKind === 'p90') {
    minZCut = baseBox.min.z + size.z * 0.16;
    maxZCut = baseBox.min.z + size.z * 0.72;
    minYCut = baseBox.min.y + size.y * 0.65;
    maxYCut = baseBox.max.y + 0.002;
  } else if (magKind === 'bizon') {
    minZCut = baseBox.min.z + size.z * 0.14;
    maxZCut = baseBox.min.z + size.z * 0.56;
    minYCut = baseBox.min.y - 0.002;
    maxYCut = baseBox.min.y + size.y * 0.52;
  } else if (bakedMagCut) {
    const [z0, z1, yMax] = bakedMagCut;
    minZCut = baseBox.min.z + size.z * z0;
    maxZCut = baseBox.min.z + size.z * z1;
    minYCut = baseBox.min.y - 0.002;
    maxYCut = baseBox.min.y + size.y * yMax;
  } else {
    const zc = magZFrac ?? 0.5;
    const halfSpan = magKind === 'sniper' ? 0.09 : 0.1;
    minZCut = baseBox.min.z + size.z * Math.max(0.05, zc - halfSpan);
    maxZCut = baseBox.min.z + size.z * Math.min(0.95, zc + halfSpan);
    minYCut = baseBox.min.y - 0.002;
    maxYCut = baseBox.min.y + size.y * 0.56;
  }

  const inRegionPoint = (y: number, z: number) =>
    y >= minYCut && y <= maxYCut && z >= minZCut && z <= maxZCut;

  const isTriStrictlyInside = (t: RawTri) =>
    inRegionPoint(t.p[1], t.p[2]) &&
    inRegionPoint(t.p[4], t.p[5]) &&
    inRegionPoint(t.p[7], t.p[8]);

  // Build connected triangle islands by welding quantized vertex positions (handles flat-shaded split normals)
  const uf = new UnionFind(tris.length);
  const vertToTri = new Map<string, number>();

  for (let i = 0; i < tris.length; i++) {
    const p = tris[i].p;
    for (let k = 0; k < 3; k++) {
      const qx = Math.round(p[k * 3] * invQuant);
      const qy = Math.round(p[k * 3 + 1] * invQuant);
      const qz = Math.round(p[k * 3 + 2] * invQuant);
      const key = `${qx},${qy},${qz}`;
      const prev = vertToTri.get(key);
      if (prev === undefined) vertToTri.set(key, i);
      else uf.union(prev, i);
    }
  }

  const islands = new Map<number, number[]>();
  for (let i = 0; i < tris.length; i++) {
    const root = uf.find(i);
    let list = islands.get(root);
    if (!list) {
      list = [];
      islands.set(root, list);
    }
    list.push(i);
  }

  // Select whole triangle islands that clearly belong to the magazine region
  const magTriFlags = new Uint8Array(tris.length);
  let islandMagCount = 0;

  for (const [, indices] of islands) {
    // Skip huge body islands (receiver/frame)
    if (indices.length > tris.length * 0.45) continue;

    let insideHits = 0;
    let cySum = 0;
    let czSum = 0;
    for (const idx of indices) {
      const t = tris[idx];
      cySum += t.cy;
      czSum += t.cz;
      if (inRegionPoint(t.cy, t.cz)) insideHits++;
    }

    const avgY = cySum / indices.length;
    const avgZ = czSum / indices.length;
    const ratio = insideHits / indices.length;

    if (ratio >= 0.72 && inRegionPoint(avgY, avgZ) && indices.length >= 4) {
      for (const idx of indices) {
        magTriFlags[idx] = 1;
      }
      islandMagCount += indices.length;
    }
  }

  // Fallback for fused single-island meshes: split triangles strictly inside the region WITHOUT deleting any
  let finalMagCount = islandMagCount;
  if (finalMagCount < 6) {
    magTriFlags.fill(0);
    finalMagCount = 0;
    for (let i = 0; i < tris.length; i++) {
      if (isTriStrictlyInside(tris[i])) {
        magTriFlags[i] = 1;
        finalMagCount++;
      }
    }
  }

  // If no valid magazine geometry was found in the region, keep the original model 100% untouched
  if (finalMagCount < 6 || finalMagCount > tris.length * 0.55) {
    return {
      bodyGeometry: sourceGeo,
      magPart: buildGripInteriorMag(baseBox, rightHandAnchor),
      mode: 'grip_hidden',
    };
  }

  const bodyTris: RawTri[] = [];
  const magTris: RawTri[] = [];
  for (let i = 0; i < tris.length; i++) {
    if (magTriFlags[i]) magTris.push(tris[i]);
    else bodyTris.push(tris[i]);
  }

  const magBounds = new THREE.Box3();
  const tmpV = new THREE.Vector3();
  for (const t of magTris) {
    for (let k = 0; k < 3; k++) {
      tmpV.set(t.p[k * 3], t.p[k * 3 + 1], t.p[k * 3 + 2]);
      magBounds.expandByPoint(tmpV);
    }
  }
  const magCenter = magBounds.getCenter(new THREE.Vector3());

  const bodyGeometry = buildGeometryFromTriangles(bodyTris);
  bodyGeometry.userData.sharedFbx = true;

  const magGeometry = buildGeometryFromTriangles(magTris, magCenter);
  magGeometry.userData.sharedFbx = true;

  return {
    bodyGeometry,
    magPart: {
      geometry: magGeometry,
      roles: [...roles],
      restCenter: [magCenter.x, magCenter.y, magCenter.z],
      baseRotX: 0,
      hiddenAtRest: false,
    },
    mode: 'extracted',
  };
}
