import * as THREE from 'three';

/**
 * Extrudes a 2D side-profile polygon `(x = forward along -Z, y = up along +Y)`
 * centered across X with beveled edges so receivers, slides, frames, stocks,
 * trigger guards, and knife blades never look like plain primitive boxes.
 */
export function extrudeSideProfile(
  points: [number, number][],
  thicknessX: number,
  opts?: {
    bevelThickness?: number;
    bevelSize?: number;
    bevelSegments?: number;
    holes?: [number, number][][];
  },
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Map profile (forward, up) -> shape (X = -forward, Y = up); after rotateY(-Math.PI/2), shape X maps to -Z!
  points.forEach(([fwd, y], idx) => {
    const sx = fwd;
    if (idx === 0) shape.moveTo(sx, y);
    else shape.lineTo(sx, y);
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
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a real hollow barrel tube along the gun's -Z forward axis using LatheGeometry.
 * Shows an authentic recessed bore ring from front/oblique angles.
 */
export function hollowBarrelGeometry(
  outerR: number,
  innerR: number,
  length: number,
  radialSegments = 14,
): THREE.BufferGeometry {
  const half = length * 0.5;
  const lip = Math.min(innerR * 0.9, outerR * 0.72);
  const boreDepth = Math.min(length * 0.35, outerR * 3.2);
  const profile = [
    new THREE.Vector2(0.001, -half),
    new THREE.Vector2(outerR, -half),
    new THREE.Vector2(outerR, half - 0.003),
    new THREE.Vector2(outerR * 0.94, half),
    new THREE.Vector2(lip, half),
    new THREE.Vector2(lip * 0.85, half - boreDepth),
    new THREE.Vector2(0.001, half - boreDepth),
  ];
  const geo = new THREE.LatheGeometry(profile, radialSegments);
  // Rotate so Lathe +Y axis becomes gun -Z forward muzzle axis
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
    // Carve concave flutes halfway between each chamber bore
    const fluteWave = Math.cos(a * chambers + Math.PI);
    const r = outerR * (0.94 + Math.max(0, fluteWave) * -0.14 + Math.max(0, -fluteWave) * 0.06);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  // Add 8 real recessed chamber holes visually on the face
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
  geo.computeVertexNormals();
  return geo;
}

/**
 * Lightweight zero-allocation merge of static BufferGeometries sharing the exact same Material.
 * Preserves position, normal, and uv attributes and converts indexed geometries cleanly.
 * Significantly cuts draw calls so high-detail multi-part weapons stay smooth on mobile.
 */
export function mergeStaticByMaterial(root: THREE.Group, skipObjects: Set<THREE.Object3D>): void {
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
    const geoSrc = obj.geometry;
    if (!geoSrc.attributes.position) return;

    const geo = geoSrc.index ? geoSrc.toNonIndexed() : geoSrc.clone();
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
    geo.applyMatrix4(rel);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    // Ensure consistent UV attribute presence so merged buffers match
    if (!geo.attributes.uv) {
      const count = geo.attributes.position.count;
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    const list = buckets.get(obj.material) ?? [];
    list.push(geo);
    buckets.set(obj.material, list);
    toRemove.push(obj);
  });

  if (toRemove.length <= 2) return;

  for (const m of toRemove) {
    m.parent?.remove(m);
  }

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
    root.add(mesh);
  }
}

/**
 * Generates a lightweight studio reflection scene environment map (no external HDRI files).
 */
export function buildProceduralWeaponEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x526270);

  // Overhead warm softbox + cool sky fill panels + dark floor bounce for crisp metallic bevel reads
  const addPanel = (color: number, intensity: number, pos: [number, number, number], size: [number, number], rot: [number, number, number]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(size[0], size[1]),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.rotation.set(...rot);
    envScene.add(m);
  };

  addPanel(0xfff4dd, 2.2, [0, 5.5, 0], [10, 10], [Math.PI / 2, 0, 0]);
  addPanel(0x88ccff, 1.4, [-6, 2, -2], [8, 5], [0, Math.PI / 2, 0]);
  addPanel(0xffd7a3, 1.3, [6, 2, 2], [8, 5], [0, -Math.PI / 2, 0]);
  addPanel(0xffffff, 1.6, [0, 2, -6], [10, 3], [0, 0, 0]);
  addPanel(0x2a3038, 0.7, [0, -5, 0], [14, 14], [-Math.PI / 2, 0, 0]);

  const rt = pmrem.fromScene(envScene, 0.045);
  pmrem.dispose();
  return rt.texture;
}
