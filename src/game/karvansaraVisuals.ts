import * as THREE from 'three';
import { FpsTextures } from './textures';
import { ArenaMapData, RampDef, SolidBox } from './types';
import { mergeStaticByMaterial } from './weaponParts';

export interface KarvansaraBuildResult {
  group: THREE.Group;
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Scales box UVs in world meters so sandstone blocks, flagstones, and turquoise
 * Persian tiles never stretch across wide walls vs narrow piers.
 */
function makeWorldScaledBox(w: number, h: number, d: number, tileScale = 0.22): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i) + w * 0.5;
    const y = pos.getY(i) + h * 0.5;
    const z = pos.getZ(i) + d * 0.5;
    if (ny > 0.7) {
      uv.setXY(i, x * tileScale, z * tileScale);
    } else if (nx > 0.7) {
      uv.setXY(i, z * tileScale, y * tileScale);
    } else {
      uv.setXY(i, x * tileScale, y * tileScale);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Creates a pointed Persian ogee/lancet arch portal frame (2D Shape with archway cutout extruded cleanly).
 */
function makePointedArchGeometry(
  totalWidth: number,
  totalHeight: number,
  openingWidth: number,
  openingHeight: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const hw = totalWidth * 0.5;
  const ow = openingWidth * 0.5;
  const springY = openingHeight * 0.62;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, totalHeight);
  shape.lineTo(-hw, totalHeight);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-ow, 0);
  hole.lineTo(-ow, springY);
  hole.quadraticCurveTo(-ow * 0.72, openingHeight * 0.92, 0, openingHeight);
  hole.quadraticCurveTo(ow * 0.72, openingHeight * 0.92, ow, springY);
  hole.lineTo(ow, 0);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth * 0.5);

  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 0.2, uv.getY(i) * 0.2);
  }
  uv.needsUpdate = true;
  return geo;
}

export function buildKarvansaraVisuals(
  map: ArenaMapData,
  textures: FpsTextures,
  isSoftwareGl: boolean,
): KarvansaraBuildResult {
  const root = new THREE.Group();
  const staticGroup = new THREE.Group();
  root.add(staticGroup);

  const ownedMaterials: THREE.Material[] = [];
  const ownedGeos: THREE.BufferGeometry[] = [];
  const registerMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };
  const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };

  // Shared PBR desert materials (few material buckets -> ~8 merged draw calls)
  const sandstoneMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6be84,
      map: textures.kvSandstoneTex,
      normalMap: textures.kvSandstoneNormalTex,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.88,
      metalness: 0.04,
    }),
  );

  const darkStoneMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xb6864f,
      map: textures.kvSandstoneTex,
      normalMap: textures.kvSandstoneNormalTex,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const floorMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2cf94,
      map: textures.kvFloorStoneTex,
      roughness: 0.9,
      metalness: 0.03,
    }),
  );

  const wetStoneMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f7458,
      map: textures.kvFloorStoneTex,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );

  const tileMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.kvPersianTileTex,
      roughness: 0.28,
      metalness: 0.1,
    }),
  );

  const woodMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9b38c,
      map: textures.kvCarvedDoorTex,
      roughness: 0.68,
      metalness: 0.05,
    }),
  );

  const awningMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.kvAwningTex,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );

  const terracottaMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xc26538,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );

  const goldMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xdba842,
      roughness: 0.32,
      metalness: 0.76,
    }),
  );

  const spiceTurmericMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6a11e,
      roughness: 0.95,
    }),
  );

  const spiceSumacMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b2226,
      roughness: 0.95,
    }),
  );

  const addBox = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    tileScale = 0.22,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(makeWorldScaledBox(w, h, d, tileScale), mat);
    m.position.set(cx, cy, cz);
    if (rotX || rotY || rotZ) m.rotation.set(rotX, rotY, rotZ);
    staticGroup.add(m);
    return m;
  };

  const addSolidBox = (b: SolidBox, mat: THREE.Material, tileScale = 0.22) => {
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    const d = b.maxZ - b.minZ;
    addBox((b.minX + b.maxX) * 0.5, (b.minY + b.maxY) * 0.5, (b.minZ + b.maxZ) * 0.5, w, h, d, mat, tileScale);
  };

  // 1. Render Terrain Terrace Slabs, Courtyard Roof Ring, Bridge & Pillars accurately from collision data
  for (const b of map.solids) {
    if (b.kind === 'ground') {
      // Terrace ground slabs have stone floor top + sandstone retaining sides down to y = 0
      addSolidBox(b, b.id.includes('qanat') ? darkStoneMat : floorMat, 0.14);
      continue;
    }
    if (b.id.startsWith('kv-cy-')) {
      if (b.id.endsWith('-arch')) {
        // Rendered via sculpted ExtrudeGeometry pointed Persian arch below
        continue;
      }
      addSolidBox(b, sandstoneMat, 0.22);
    } else if (b.id.startsWith('kv-roof-par-') || b.id === 'kv-a-balc-par' || b.id.startsWith('kv-b-br-par-')) {
      addSolidBox(b, tileMat, 0.35);
    } else if (b.id.startsWith('kv-roof-') || b.id === 'kv-a-balcony') {
      addSolidBox(b, floorMat, 0.18);
    } else if (b.id === 'kv-fountain-rim') {
      // Skip boxy collider visual -> render crisp octagonal basin below
      continue;
    } else if (b.id === 'kv-fountain-spire') {
      // Octagonal sandstone spire & finial added below
      continue;
    } else if (b.id === 'kv-b-bridge') {
      addSolidBox(b, darkStoneMat, 0.22);
    } else if (b.id.startsWith('kv-b-pil-')) {
      addSolidBox(b, darkStoneMat, 0.28);
      // Pillar base plinth & carved capital
      const px = (b.minX + b.maxX) * 0.5;
      const pz = (b.minZ + b.maxZ) * 0.5;
      addBox(px, 0.22, pz, 1.75, 0.44, 1.75, darkStoneMat, 0.3);
      addBox(px, 4.35, pz, 1.75, 0.38, 1.75, tileMat, 0.35);
    } else if (b.id.startsWith('kv-wall-')) {
      addSolidBox(b, sandstoneMat, 0.16);
    } else if (b.id.startsWith('kv-a-stall-')) {
      addSolidBox(b, woodMat, 0.35);
    } else {
      addSolidBox(b, b.kind === 'crate' ? darkStoneMat : sandstoneMat, 0.22);
    }
  }

  // Sunken Site B Reservoir wet stone basin floor
  if (map.reservoirBounds) {
    const rb = map.reservoirBounds;
    addBox((rb.minX + rb.maxX) * 0.5, -0.1, (rb.minZ + rb.maxZ) * 0.5, rb.maxX - rb.minX, 0.2, rb.maxZ - rb.minZ, wetStoneMat, 0.2);
  }
  // Qanat tunnel sunken floor
  addBox(-13.5, -0.1, 14.25, 4.0, 0.2, 24.5, wetStoneMat, 0.22);

  // 2. Stepped Stone Staircases matching every collision ramp
  const buildSteppedStairs = (r: RampDef, stepCount: number) => {
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const rise = r.yHigh - r.yLow;
    const cx = (r.minX + r.maxX) * 0.5;
    const cz = (r.minZ + r.maxZ) * 0.5;

    for (let i = 0; i < stepCount; i++) {
      const t = (i + 0.5) / stepCount;
      const stepH = rise / stepCount;
      const stepTop = r.yLow + (i + 1) * stepH;
      const stepBodyH = Math.max(0.24, stepH + 0.18);
      if (r.axis === 'z') {
        const zSpan = d / stepCount;
        const z = r.lowSide === 'min' ? r.minZ + t * d : r.maxZ - t * d;
        addBox(cx, stepTop - stepBodyH * 0.5, z, w, stepBodyH, zSpan + 0.04, i % 2 === 0 ? floorMat : darkStoneMat, 0.28);
      } else {
        const xSpan = w / stepCount;
        const x = r.lowSide === 'min' ? r.minX + t * w : r.maxX - t * w;
        addBox(x, stepTop - stepBodyH * 0.5, cz, xSpan + 0.04, stepBodyH, d, i % 2 === 0 ? floorMat : darkStoneMat, 0.28);
      }
    }
    // Sandstone stair stringers / side curbs seated cleanly inside the step edges
    if (r.axis === 'z') {
      const len = Math.hypot(d, rise);
      const ang = Math.atan2(rise, d);
      const rx = r.lowSide === 'min' ? -ang : ang;
      addBox(r.minX + 0.14, (r.yLow + r.yHigh) * 0.5 + 0.18, cz, 0.26, 0.48, len, darkStoneMat, 0.25, rx, 0, 0);
      addBox(r.maxX - 0.14, (r.yLow + r.yHigh) * 0.5 + 0.18, cz, 0.26, 0.48, len, darkStoneMat, 0.25, rx, 0, 0);
    } else {
      const len = Math.hypot(w, rise);
      const ang = Math.atan2(rise, w);
      const rz = r.lowSide === 'min' ? ang : -ang;
      addBox(cx, (r.yLow + r.yHigh) * 0.5 + 0.18, r.minZ + 0.14, len, 0.48, 0.26, darkStoneMat, 0.25, 0, 0, rz);
      addBox(cx, (r.yLow + r.yHigh) * 0.5 + 0.18, r.maxZ - 0.14, len, 0.48, 0.26, darkStoneMat, 0.25, 0, 0, rz);
    }
  };

  for (const r of map.ramps) {
    buildSteppedStairs(r, r.id.includes('roof') ? 14 : 11);
  }

  // 3. Central Courtyard Architectural Craft: 4 Pointed Persian Arches + Octagonal Dry Fountain
  const archDirs: [number, number, number][] = [
    [0, -10.65, 0],
    [0, 10.65, Math.PI],
    [-10.65, 0, Math.PI / 2],
    [10.65, 0, -Math.PI / 2],
  ];
  for (const [ax, az, rotY] of archDirs) {
    const frame = new THREE.Mesh(makePointedArchGeometry(5.6, 3.6, 4.3, 3.05, 1.85), sandstoneMat);
    frame.position.set(ax, 2.6, az);
    frame.rotation.y = rotY;
    staticGroup.add(frame);

    // Turquoise glazed tile spandrel trim above each courtyard arch
    const trim = new THREE.Mesh(makePointedArchGeometry(5.85, 3.85, 4.5, 3.2, 0.18), tileMat);
    trim.position.set(ax + Math.sin(rotY) * 0.96, 2.6, az + Math.cos(rotY) * 0.96);
    trim.rotation.y = rotY;
    staticGroup.add(trim);
  }

  // Carved Wooden Doors mounted in alcoves beside Courtyard North & South flanks & North Gatehouse
  const doorSpots: [number, number, number, number][] = [
    [-6.6, 2.6, -11.6, 0],
    [6.6, 2.6, -11.6, 0],
    [-6.6, 2.6, 11.6, Math.PI],
    [6.6, 2.6, 11.6, Math.PI],
    [-10.2, 2.6, -22.4, 0],
    [10.2, 2.6, -22.4, 0],
  ];
  for (const [dx, dy, dz, rotY] of doorSpots) {
    const door = new THREE.Mesh(makeWorldScaledBox(2.1, 3.1, 0.24, 0.45), woodMat);
    door.position.set(dx, dy + 1.55, dz);
    door.rotation.y = rotY;
    staticGroup.add(door);
    const frame = new THREE.Mesh(makePointedArchGeometry(2.7, 3.45, 2.05, 3.0, 0.34), tileMat);
    frame.position.set(dx, dy, dz);
    frame.rotation.y = rotY;
    staticGroup.add(frame);
  }

  // Dry Octagonal Courtyard Fountain (حوض خشک) at (0, 2.6, 0)
  const rimOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.45, 0.56, 8), tileMat);
  rimOuter.position.set(0, 2.6 + 0.28, 0);
  staticGroup.add(rimOuter);
  const dryBasinBed = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.65, 0.14, 8), wetStoneMat);
  dryBasinBed.position.set(0, 2.6 + 0.18, 0);
  staticGroup.add(dryBasinBed);
  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 1.8, 8), sandstoneMat);
  spireBase.position.set(0, 2.6 + 0.9, 0);
  staticGroup.add(spireBase);
  const spireMid = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.9, 1.5, 8), tileMat);
  spireMid.position.set(0, 2.6 + 2.55, 0);
  staticGroup.add(spireMid);
  const domePts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.75, 0.1),
    new THREE.Vector2(0.85, 0.45),
    new THREE.Vector2(0.42, 0.95),
    new THREE.Vector2(0.04, 1.25),
  ];
  const domeMesh = new THREE.Mesh(new THREE.LatheGeometry(domePts, 10), goldMat);
  domeMesh.position.set(0, 2.6 + 3.3, 0);
  staticGroup.add(domeMesh);

  // 4. Wind Towers (بادگیر) at North Fortress Gatehouse & NE Corner
  const buildWindTower = (wx: number, wz: number, height: number) => {
    const baseY = 2.6;
    addBox(wx, baseY + height * 0.38, wz, 3.8, height * 0.76, 3.8, sandstoneMat, 0.2);
    // Turquoise glazed collar
    addBox(wx, baseY + height * 0.77, wz, 4.05, 0.55, 4.05, tileMat, 0.32);
    // Vertical air-scoop vents + corner columns
    const ventBaseY = baseY + height * 0.79;
    const ventH = height * 0.24;
    for (const sx of [-1.55, 1.55]) {
      for (const sz of [-1.55, 1.55]) {
        addBox(wx + sx, ventBaseY + ventH * 0.5, wz + sz, 0.65, ventH, 0.65, sandstoneMat, 0.26);
      }
    }
    // Slatted wind louvers
    for (const off of [-0.6, 0, 0.6]) {
      addBox(wx + off, ventBaseY + ventH * 0.5, wz, 0.18, ventH * 0.9, 3.1, darkStoneMat, 0.3);
      addBox(wx, ventBaseY + ventH * 0.5, wz + off, 3.1, ventH * 0.9, 0.18, darkStoneMat, 0.3);
    }
    // Timber cross-beams (چوب‌بست) protruding from wind tower
    addBox(wx, baseY + height * 0.68, wz, 4.9, 0.14, 0.14, woodMat, 0.4);
    addBox(wx, baseY + height * 0.68, wz, 0.14, 0.14, 4.9, woodMat, 0.4);
    // Roof cornice & golden finial
    addBox(wx, ventBaseY + ventH + 0.25, wz, 4.2, 0.5, 4.2, tileMat, 0.32);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.2, 6), goldMat);
    fin.position.set(wx, ventBaseY + ventH + 1.05, wz);
    staticGroup.add(fin);
  };
  buildWindTower(-10.2, -24.5, 9.5);
  buildWindTower(10.2, -24.5, 9.5);
  buildWindTower(26.5, -24.5, 11.0);

  // 5. Site A (East): Spice Bazaar Stalls, Striped Awnings, Covered Alley Pergola & Spice Amphorae
  // Covered Bazaar Alley timber pergola + cloth awnings overhead (y = 5.7)
  for (let z = 7.5; z <= 17.5; z += 2.5) {
    addBox(18.0, 5.85, z, 6.2, 0.22, 0.24, woodMat, 0.35);
  }
  const alleyCloth = new THREE.Mesh(makeWorldScaledBox(5.6, 0.08, 10.6, 0.22), awningMat);
  alleyCloth.position.set(18.0, 5.95, 12.5);
  staticGroup.add(alleyCloth);

  // Site A Bazaar Stalls & Slanted Awnings
  const addBazaarAwning = (x: number, y: number, z: number, w: number, d: number, tiltX: number, tiltZ: number) => {
    const canopy = new THREE.Mesh(makeWorldScaledBox(w, 0.09, d, 0.3), awningMat);
    canopy.position.set(x, y, z);
    canopy.rotation.set(tiltX, 0, tiltZ);
    staticGroup.add(canopy);
    // Support poles
    for (const px of [-w * 0.44, w * 0.44]) {
      for (const pz of [-d * 0.44, d * 0.44]) {
        addBox(x + px, y - 1.15, z + pz, 0.14, 2.3, 0.14, woodMat, 0.4);
      }
    }
  };
  addBazaarAwning(18.05, 5.35, -4.8, 3.6, 3.3, 0.18, 0);
  addBazaarAwning(25.2, 4.75, 3.1, 3.3, 3.1, -0.2, 0.08);
  addBazaarAwning(21.0, 5.35, -8.5, 4.8, 2.6, 0.22, 0);

  // Spice mounds & clay amphorae (visual ornaments tucked tightly against stalls)
  const amphoraPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.24, 0.06),
    new THREE.Vector2(0.36, 0.45),
    new THREE.Vector2(0.16, 0.84),
    new THREE.Vector2(0.22, 1.02),
  ];
  const amphoraGeo = new THREE.LatheGeometry(amphoraPts, 10);
  const amphoraSpots: [number, number, number][] = [
    [16.8, 2.6, -2.7], [17.5, 2.6, -2.7], [24.2, 2.6, 1.2], [25.1, 2.6, 1.2],
    [-2.4, 2.6, 22.4], [2.4, 2.6, 22.4], [-21.5, 0, -11.2], [-23.5, 0, -11.2],
  ];
  for (const [ax, ay, az] of amphoraSpots) {
    const jar = new THREE.Mesh(amphoraGeo, terracottaMat);
    jar.position.set(ax, ay, az);
    staticGroup.add(jar);
  }
  const moundGeo = new THREE.ConeGeometry(0.45, 0.36, 9);
  [
    [18.2, 5.2, -4.8, spiceTurmericMat],
    [19.0, 5.2, -4.8, spiceSumacMat],
    [24.8, 4.45, 2.8, spiceTurmericMat],
    [25.6, 4.45, 3.2, spiceSumacMat],
  ].forEach(([sx, sy, sz, mat]) => {
    const cone = new THREE.Mesh(moundGeo, mat as THREE.Material);
    cone.position.set(sx as number, sy as number, sz as number);
    staticGroup.add(cone);
  });

  // Caravan Camp Shade Canopies at South Attacker Spawn (+Z)
  addBazaarAwning(0, 5.05, 24.0, 4.2, 2.8, 0.16, 0);
  addBazaarAwning(-19.8, 5.2, 26.0, 5.0, 3.4, -0.15, 0);
  addBazaarAwning(19.8, 5.2, 26.0, 5.0, 3.4, -0.15, 0);

  // 6. Site B Bridge Arch Ribs & Underground Qanat Vault Ribs
  // Arch ribs beneath Site B bridge (-29 .. -15.5, Z: -8.2 .. -4.8)
  for (const bx of [-27.0, -22.25, -17.5]) {
    addBox(bx, 1.15, -6.5, 0.6, 2.3, 3.3, darkStoneMat, 0.28);
  }
  // Qanat underground arch ribs along Z: +3 .. +18 + entrance arch portal at Z=+19
  for (let qz = 4.0; qz <= 17.5; qz += 3.4) {
    addBox(-15.32, 1.15, qz, 0.32, 2.3, 0.45, darkStoneMat, 0.35);
    addBox(-11.68, 1.15, qz, 0.32, 2.3, 0.45, darkStoneMat, 0.35);
  }
  const qanatPortal = new THREE.Mesh(makePointedArchGeometry(4.4, 2.95, 3.6, 2.45, 0.6), tileMat);
  qanatPortal.position.set(-13.5, 0.0, 19.15);
  staticGroup.add(qanatPortal);
  const qanatTopFrame = new THREE.Mesh(makePointedArchGeometry(4.4, 1.0, 3.8, 0.72, 0.45), sandstoneMat);
  qanatTopFrame.position.set(-13.5, 2.6, 26.55);
  staticGroup.add(qanatTopFrame);

  // 7. Horizon Golden Sunset Sand Dunes beyond ±36 walls
  const duneSpots: [number, number, number, number][] = [
    [-58, -56, 30, 12], [62, -54, 34, 15], [-64, 50, 28, 11], [62, 56, 32, 14],
    [0, -68, 38, 13], [0, 68, 38, 12], [-72, 0, 32, 14], [72, 0, 34, 16],
  ];
  for (const [dx, dz, rad, h] of duneSpots) {
    const dune = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), sandstoneMat);
    dune.position.set(dx, h * 0.42 - 1.2, dz);
    dune.scale.set(1.25, 1, 0.9);
    staticGroup.add(dune);
  }

  // Merge all static architectural parts by material into minimal draw calls!
  mergeStaticByMaterial(staticGroup, new Set());

  // Enable shadow flags cleanly on merged meshes
  staticGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.receiveShadow = true;
      obj.castShadow = !isSoftwareGl;
    }
  });

  // ==================== INSTANCED DETAILS (60 FPS) ====================
  const dummy = new THREE.Object3D();

  // A. Instanced Desert Palm Trees (تخلستان)
  const palmSpots: [number, number, number, number][] = [
    [-25.0, 2.6, 30.5, 1.05],
    [25.5, 2.6, 30.0, 1.15],
    [-16.2, 2.6, 29.0, 0.92],
    [16.0, 2.6, 28.5, 0.95],
    [-28.0, 2.6, -29.5, 1.1],
    [28.5, 2.6, -29.0, 1.05],
    [33.8, 2.6, 19.5, 1.12],
    [-33.5, 2.6, 16.5, 1.0],
    [-33.2, 2.6, -18.5, 1.08],
    [33.5, 2.6, -16.5, 0.98],
  ];
  const trunkMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x7b532f, roughness: 0.92 }));
  const frondMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x3b7a37, roughness: 0.68, side: THREE.DoubleSide }));
  const segPerPalm = 6;
  const frondsPerPalm = 7;

  const trunkSegGeo = registerGeo(new THREE.CylinderGeometry(0.24, 0.34, 1.05, 7));
  const trunkInst = new THREE.InstancedMesh(trunkSegGeo, trunkMat, palmSpots.length * segPerPalm);
  trunkInst.castShadow = !isSoftwareGl;
  trunkInst.receiveShadow = true;

  const frondGeo = registerGeo(new THREE.ConeGeometry(0.55, 2.75, 4));
  frondGeo.scale(1.0, 1.0, 0.16);
  frondGeo.translate(0, 1.25, 0);
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmSpots.length * frondsPerPalm);
  frondInst.castShadow = !isSoftwareGl;

  let ti = 0;
  let fi = 0;
  palmSpots.forEach(([px, py, pz, sc], pIdx) => {
    const leanX = Math.sin(pIdx * 1.9) * 0.65;
    const leanZ = Math.cos(pIdx * 1.3) * 0.55;
    let topX = px;
    let topY = py;
    let topZ = pz;
    for (let s = 0; s < segPerPalm; s++) {
      const t = (s + 0.5) / segPerPalm;
      const sx = px + leanX * t * t;
      const sy = py + (s + 0.5) * 0.95 * sc;
      const sz = pz + leanZ * t * t;
      dummy.position.set(sx, sy, sz);
      dummy.rotation.set(leanZ * 0.14 * t, pIdx * 0.5, -leanX * 0.14 * t);
      const taper = (1 - t * 0.35) * sc;
      dummy.scale.set(taper, sc, taper);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(ti++, dummy.matrix);
      topX = sx;
      topY = py + segPerPalm * 0.95 * sc;
      topZ = sz;
    }
    for (let f = 0; f < frondsPerPalm; f++) {
      const a = (f / frondsPerPalm) * Math.PI * 2 + pIdx * 0.4;
      dummy.position.set(topX, topY, topZ);
      dummy.rotation.set(0, a, 0);
      dummy.rotateX(1.08 + (f % 2) * 0.16);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      frondInst.setMatrixAt(fi++, dummy.matrix);
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  frondInst.instanceMatrix.needsUpdate = true;
  frondInst.computeBoundingSphere();
  root.add(trunkInst, frondInst);

  // B. Instanced Battlement Merlons along North Fortress Walls & Courtyard Outer Roof
  const merlonPositions: [number, number, number][] = [];
  for (let mx = -32; mx <= 32; mx += 4) {
    merlonPositions.push([mx, 8.75, -36.8]);
    merlonPositions.push([mx, 8.75, 36.8]);
  }
  for (let mz = -32; mz <= 32; mz += 4) {
    merlonPositions.push([-36.8, 8.75, mz]);
    merlonPositions.push([36.8, 8.75, mz]);
  }
  const merlonGeo = registerGeo(new THREE.BoxGeometry(1.5, 0.95, 1.3));
  const merlonInst = new THREE.InstancedMesh(merlonGeo, sandstoneMat, merlonPositions.length);
  merlonPositions.forEach(([x, y, z], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    merlonInst.setMatrixAt(idx, dummy.matrix);
  });
  merlonInst.instanceMatrix.needsUpdate = true;
  merlonInst.computeBoundingSphere();
  root.add(merlonInst);

  // C. Instanced Warm Brass Lanterns (Qanat tunnel, Bazaar alley, Courtyard arches, Site B Reservoir)
  const lanternSpots: [number, number, number][] = [
    [-13.5, 2.0, 17.5],
    [-13.5, 2.0, 11.5],
    [-13.5, 2.0, 5.5],
    [-15.2, 2.0, 3.8],
    [15.8, 5.1, 15.0],
    [20.2, 5.1, 11.0],
    [15.8, 5.1, 7.5],
    [-2.5, 5.2, -9.7],
    [2.5, 5.2, -9.7],
    [-2.5, 5.2, 9.7],
    [2.5, 5.2, 9.7],
    [-25.8, 3.2, -1.85],
    [-19.2, 3.2, 3.05],
  ];
  const lanternCoreGeo = registerGeo(new THREE.OctahedronGeometry(0.18, 0));
  const lanternGlowMat = registerMat(new THREE.MeshBasicMaterial({ color: 0xffd57e }));
  const lanternInst = new THREE.InstancedMesh(lanternCoreGeo, lanternGlowMat, lanternSpots.length);
  lanternSpots.forEach(([lx, ly, lz], idx) => {
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(0, idx * 0.6, 0);
    dummy.scale.set(1, 1.35, 1);
    dummy.updateMatrix();
    lanternInst.setMatrixAt(idx, dummy.matrix);
  });
  lanternInst.instanceMatrix.needsUpdate = true;
  lanternInst.computeBoundingSphere();
  root.add(lanternInst);

  // ==================== GOLDEN SUNSET BLOWING SAND PARTICLES ====================
  const sandCount = isSoftwareGl ? 110 : 280;
  const sandPos = new Float32Array(sandCount * 3);
  const sandSpeeds = new Float32Array(sandCount);
  const sandPhases = new Float32Array(sandCount);
  for (let i = 0; i < sandCount; i++) {
    sandPos[i * 3] = (Math.random() - 0.5) * 70;
    sandPos[i * 3 + 1] = 2.8 + Math.random() * 5.8;
    sandPos[i * 3 + 2] = (Math.random() - 0.5) * 70;
    sandSpeeds[i] = 1.8 + Math.random() * 2.8;
    sandPhases[i] = Math.random() * Math.PI * 2;
  }
  const sandGeo = registerGeo(new THREE.BufferGeometry());
  const sandAttr = new THREE.BufferAttribute(sandPos, 3);
  sandGeo.setAttribute('position', sandAttr);
  const sandMat = registerMat(
    new THREE.PointsMaterial({
      color: 0xffdc96,
      size: 0.24,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  const sandPoints = new THREE.Points(sandGeo, sandMat);
  sandPoints.frustumCulled = false;
  root.add(sandPoints);

  let sandClock = 0;
  const update = (dt: number) => {
    sandClock += dt;
    const arr = sandAttr.array as Float32Array;
    for (let i = 0; i < sandCount; i++) {
      const idx = i * 3;
      const spd = sandSpeeds[i];
      arr[idx] += spd * dt;
      arr[idx + 2] += spd * 0.32 * dt;
      arr[idx + 1] += Math.sin(sandClock * 1.4 + sandPhases[i]) * 0.18 * dt;
      if (arr[idx] > 35) arr[idx] = -35;
      if (arr[idx + 2] > 35) arr[idx + 2] = -35;
      if (arr[idx + 1] < 2.6 || arr[idx + 1] > 9.5) {
        arr[idx + 1] = 3.0 + ((i * 0.37) % 5.2);
      }
    }
    sandAttr.needsUpdate = true;
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
      }
    });
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMaterials) m.dispose();
  };

  return { group: root, update, dispose };
}
