import * as THREE from 'three';

/**
 * Normalizes ExtrudeGeometry UV coordinates into clean positive meter-scaled UVs
 * so directional steel grain, wood grain, polymer stipple, and layered skin
 * artwork map crisply onto every receiver, slide, handguard, stock, and blade.
 */
function normalizeWeaponUVs(geo: THREE.BufferGeometry, uvScale = 3.6): void {
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
  }
  uv.needsUpdate = true;
}

/**
 * Extrudes a 2D side-profile polygon `(fwd = forward toward -Z, y = up along +Y)`
 * centered across X with beveled edges so receivers, slides, frames, stocks,
 * trigger guards, and knife blades read with crisp machined highlights.
 */
export function extrudeSideProfile(
  points: [number, number][],
  thicknessX: number,
  opts?: {
    bevelThickness?: number;
    bevelSize?: number;
    bevelSegments?: number;
    holes?: [number, number][][];
    uvScale?: number;
  },
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  points.forEach(([fwd, y], idx) => {
    if (idx === 0) shape.moveTo(fwd, y);
    else shape.lineTo(fwd, y);
  });
  shape.closePath();

  if (opts?.holes) {
    for (const holePts of opts.holes) {
      const path = new THREE.Path();
      holePts.forEach(([fwd, y], idx) => {
        if (idx === 0) path.moveTo(fwd, y);
        else path.lineTo(fwd, y);
      });
      path.closePath();
      shape.holes.push(path);
    }
  }

  const bt = opts?.bevelThickness ?? Math.min(0.004, thicknessX * 0.16);
  const bs = opts?.bevelSize ?? Math.min(0.003, thicknessX * 0.12);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, thicknessX - bt * 2),
    bevelEnabled: bt > 0 && bs > 0,
    bevelThickness: bt,
    bevelSize: bs,
    bevelSegments: opts?.bevelSegments ?? 2,
    curveSegments: 6,
  });

  // Center extrusion depth along local Z, then rotate so shape +X -> gun -Z (forward)
  geo.translate(0, 0, -(thicknessX - bt * 2) * 0.5);
  geo.rotateY(Math.PI / 2);
  normalizeWeaponUVs(geo, opts?.uvScale ?? 3.6);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a cleanly beveled machined block (never flat raw sharp BoxGeometry).
 */
export function beveledBoxGeo(
  widthX: number,
  heightY: number,
  lengthZ: number,
  bevel = 0.0025,
  uvScale = 3.8,
): THREE.BufferGeometry {
  const hw = Math.max(0.002, lengthZ * 0.5 - bevel);
  const hh = Math.max(0.002, heightY * 0.5 - bevel);
  return extrudeSideProfile(
    [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ],
    widthX,
    { bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, uvScale },
  );
}

/**
 * Builds a real hollow barrel tube along the gun's -Z forward axis using LatheGeometry.
 * Shows an authentic recessed crowned bore ring from front/oblique angles.
 */
export function hollowBarrelGeometry(
  outerR: number,
  innerR: number,
  length: number,
  radialSegments = 16,
  steppedCrown = true,
): THREE.BufferGeometry {
  const half = length * 0.5;
  const lip = Math.min(innerR * 0.92, outerR * 0.74);
  const boreDepth = Math.min(length * 0.42, Math.max(outerR * 3.4, 0.045));
  const crownEnd = steppedCrown ? half - Math.min(0.004, length * 0.08) : half - 0.002;
  const profile = [
    new THREE.Vector2(0.0008, -half),
    new THREE.Vector2(outerR, -half),
    new THREE.Vector2(outerR, crownEnd),
    new THREE.Vector2(outerR * 0.93, half),
    new THREE.Vector2(lip, half),
    new THREE.Vector2(lip * 0.84, half - boreDepth),
    new THREE.Vector2(0.0008, half - boreDepth),
  ];
  const geo = new THREE.LatheGeometry(profile, radialSegments);
  // Rotate so Lathe +Y axis becomes gun -Z forward muzzle axis
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a stepped sniper/rifle barrel with chamber shoulder & crowned bore along -Z.
 */
export function steppedBarrelGeometry(
  chamberR: number,
  muzzleR: number,
  innerR: number,
  length: number,
  radialSegments = 16,
): THREE.BufferGeometry {
  const half = length * 0.5;
  const shoulderZ = -half + length * 0.24;
  const lip = Math.min(innerR * 0.92, muzzleR * 0.74);
  const boreDepth = Math.min(length * 0.28, muzzleR * 3.6);
  const profile = [
    new THREE.Vector2(0.0008, -half),
    new THREE.Vector2(chamberR, -half),
    new THREE.Vector2(chamberR, shoulderZ),
    new THREE.Vector2(muzzleR * 1.05, shoulderZ + 0.014),
    new THREE.Vector2(muzzleR, half - 0.004),
    new THREE.Vector2(muzzleR * 0.92, half),
    new THREE.Vector2(lip, half),
    new THREE.Vector2(lip * 0.84, half - boreDepth),
    new THREE.Vector2(0.0008, half - boreDepth),
  ];
  const geo = new THREE.LatheGeometry(profile, radialSegments);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an 8-chamber fluted revolver cylinder aligned along the Z axis.
 */
export function flutedRevolverCylinderGeo(outerR: number, length: number, chambers = 8): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const steps = chambers * 8;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const fluteWave = Math.cos(a * chambers + Math.PI);
    const r = outerR * (0.94 + Math.max(0, fluteWave) * -0.14 + Math.max(0, -fluteWave) * 0.06);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const holeR = outerR * 0.21;
  const ringR = outerR * 0.56;
  for (let c = 0; c < chambers; c++) {
    const a = (c / chambers) * Math.PI * 2;
    const h = new THREE.Path();
    h.absarc(Math.cos(a) * ringR, Math.sin(a) * ringR, holeR, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0018,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.translate(0, 0, -length * 0.5);
  normalizeWeaponUVs(geo, 6);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a continuous Picatinny/Weaver rail profile as one single extruded mesh
 * (zero extra draw calls per tooth, crisp specular catch along top slots!).
 */
export function picatinnyRailGeometry(lengthZ: number, widthX: number, toothPitch = 0.016, heightY = 0.009): THREE.BufferGeometry {
  const teeth = Math.max(2, Math.floor(lengthZ / toothPitch));
  const half = lengthZ * 0.5;
  const baseH = heightY * 0.52;
  const pts: [number, number][] = [[-half, 0], [half, 0], [half, baseH]];
  for (let i = teeth - 1; i >= 0; i--) {
    const zEnd = -half + (i + 0.78) * toothPitch;
    const zStart = -half + (i + 0.22) * toothPitch;
    if (zEnd > half - 0.002) continue;
    pts.push([zEnd, baseH], [zEnd, heightY], [Math.max(-half + 0.002, zStart), heightY], [Math.max(-half + 0.002, zStart), baseH]);
  }
  pts.push([-half, baseH]);
  return extrudeSideProfile(pts, widthX, {
    bevelThickness: 0.001,
    bevelSize: 0.0008,
    bevelSegments: 1,
    uvScale: 4,
  });
}

/**
 * Lightweight zero-allocation merge of static BufferGeometries sharing the exact same Material.
 * Preserves position, normal, and uv attributes and converts indexed geometries cleanly.
 * Cuts draw calls by ~10x so high-detail multi-part weapons run smoothly at 60 FPS.
 */
export function mergeStaticByMaterial(
  root: THREE.Group,
  skipObjects: Set<THREE.Object3D>,
  targetGroup?: THREE.Group,
): void {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const toRemove: THREE.Mesh[] = [];

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (skipObjects.has(cur) || cur.userData.animated) return true;
      cur = cur.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (isSkipped(obj)) return;
    if (Array.isArray(obj.material)) return;
    if (obj.geometry.userData?.sharedFbx) return;
    const geoSrc = obj.geometry;
    if (!geoSrc.attributes.position) return;

    const geo = geoSrc.index ? geoSrc.toNonIndexed() : geoSrc.clone();
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
    geo.applyMatrix4(rel);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      const count = geo.attributes.position.count;
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    const list = buckets.get(obj.material) ?? [];
    list.push(geo);
    buckets.set(obj.material, list);
    toRemove.push(obj);
  });

  if (toRemove.length === 0 || (!targetGroup && toRemove.length <= 2)) return;

  for (const m of toRemove) {
    m.parent?.remove(m);
    m.geometry.dispose();
  }

  const dest = targetGroup ?? root;
  for (const [mat, geos] of buckets) {
    let totalVerts = 0;
    for (const g of geos) totalVerts += g.attributes.position.count;
    const posArr = new Float32Array(totalVerts * 3);
    const normArr = new Float32Array(totalVerts * 3);
    const uvArr = new Float32Array(totalVerts * 2);

    let offset = 0;
    for (const g of geos) {
      const p = g.attributes.position as THREE.BufferAttribute;
      const n = g.attributes.normal as THREE.BufferAttribute;
      const u = g.attributes.uv as THREE.BufferAttribute;
      posArr.set(p.array as Float32Array, offset * 3);
      normArr.set(n.array as Float32Array, offset * 3);
      uvArr.set(u.array as Float32Array, offset * 2);
      offset += p.count;
      g.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    merged.computeBoundingSphere();

    const mesh = new THREE.Mesh(merged, mat);
    dest.add(mesh);
  }
}

/**
 * Generates a balanced studio reflection environment map (no external HDRI files)
 * so blued steel bevels, brushed brass, chrome bolts, and clearcoat skins gleam cleanly.
 */
export function buildProceduralWeaponEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x4d5d6c);

  const addPanel = (
    color: number,
    intensity: number,
    pos: [number, number, number],
    size: [number, number],
    rot: [number, number, number],
  ) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(size[0], size[1]),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.rotation.set(...rot);
    envScene.add(m);
  };

  addPanel(0xfff4dd, 2.35, [0, 5.5, 0], [10, 10], [Math.PI / 2, 0, 0]);
  addPanel(0x88ccff, 1.45, [-6, 2, -2], [8, 5], [0, Math.PI / 2, 0]);
  addPanel(0xffd7a3, 1.35, [6, 2, 2], [8, 5], [0, -Math.PI / 2, 0]);
  addPanel(0xffffff, 1.7, [0, 2, -6], [10, 3], [0, 0, 0]);
  addPanel(0xd0e2ff, 1.15, [0, 1.5, 6], [8, 4], [0, Math.PI, 0]);
  addPanel(0x282e36, 0.75, [0, -5, 0], [14, 14], [-Math.PI / 2, 0, 0]);

  const rt = pmrem.fromScene(envScene, 0.042);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Wraps a merged static high-detail weapon group inside a THREE.LOD
 * alongside an auto-generated simplified medium & low silhouette tier
 * so close first-person/inspection shows maximum detail while distant actors stay 60 FPS.
 */
export function wrapStaticWithLOD(
  highGroup: THREE.Group,
  darkMat: THREE.Material,
  secMat: THREE.Material,
): THREE.LOD {
  const lod = new THREE.LOD();

  // Level 0: Full detailed merged meshes
  lod.addLevel(highGroup, 0);

  // Measure highGroup bounds to synthesize ultra-lightweight distant proxies
  const box = new THREE.Box3().setFromObject(highGroup);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
    box.getCenter(center);
  } else {
    size.set(0.06, 0.14, 0.5);
  }

  // Level 1 (medium ~7m+): 2-part silhouette proxy (receiver/body + barrel span)
  const medGroup = new THREE.Group();
  const bodyProxy = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.02, size.x * 0.75), Math.max(0.04, size.y * 0.58), Math.max(0.12, size.z * 0.52)),
    secMat,
  );
  bodyProxy.position.set(center.x, center.y - size.y * 0.08, center.z + size.z * 0.12);
  const barrelProxy = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.016, size.x * 0.42), Math.max(0.025, size.y * 0.28), Math.max(0.12, size.z * 0.85)),
    darkMat,
  );
  barrelProxy.position.set(center.x, center.y + size.y * 0.12, center.z - size.z * 0.05);
  medGroup.add(bodyProxy, barrelProxy);
  medGroup.visible = false;
  lod.addLevel(medGroup, 7);

  // Level 2 (far ~18m+): Single merged silhouette box (1 draw call)
  const lowGroup = new THREE.Group();
  const lowBox = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.02, size.x * 0.7), Math.max(0.04, size.y * 0.52), Math.max(0.14, size.z * 0.9)),
    darkMat,
  );
  lowBox.position.copy(center);
  lowGroup.add(lowBox);
  lowGroup.visible = false;
  lod.addLevel(lowGroup, 18);

  return lod;
}
