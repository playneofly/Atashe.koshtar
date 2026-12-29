import * as THREE from 'three';
import { FpsTextures } from './textures';
import { ArenaMapData, QualityLevel, RampDef, SolidBox } from './types';
import { mergeStaticByMaterial } from './weaponParts';

export interface ClassicMapBuildResult {
  group: THREE.Group;
  update: (dt: number) => void;
  dispose: () => void;
}

function makeWorldScaledBox(w: number, h: number, d: number, tileScale = 0.24): THREE.BoxGeometry {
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

function makeContainerBox(w: number, h: number, d: number): THREE.BoxGeometry {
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
      uv.setXY(i, x * 0.25, z * 0.25);
    } else if (nx > 0.7) {
      uv.setXY(i, z * 0.16, y / Math.max(0.5, h));
    } else {
      uv.setXY(i, x * 0.16, y / Math.max(0.5, h));
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function makeRampGeometry(w: number, d: number, tileScale = 0.26): THREE.BoxGeometry {
  return makeWorldScaledBox(w, 0.24, d, tileScale);
}

/**
 * Desaturates and balances bright legacy map tint colors into natural architectural tones
 * so PBR materials never look like saturated plastic toys under ACESFilmicToneMapping.
 */
function toneDownColor(hex: number, saturationMul = 0.62, lightnessMul = 0.86): number {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * saturationMul), Math.min(0.88, hsl.l * lightnessMul));
  return c.getHex();
}

export function buildClassicMapVisuals(
  map: ArenaMapData,
  textures: FpsTextures,
  isSoftwareGl: boolean,
  _qualityLevel: QualityLevel,
): ClassicMapBuildResult {
  const root = new THREE.Group();
  const staticGroup = new THREE.Group();
  root.add(staticGroup);

  const ownedMaterials: THREE.Material[] = [];
  const ownedGeos: THREE.BufferGeometry[] = [];
  const shadowCasterMats = new Set<THREE.Material>();
  const skipMerge = new Set<THREE.Object3D>();
  const matCache = new Map<string, THREE.MeshStandardMaterial>();

  const registerMat = <T extends THREE.Material>(m: T, castsShadow = true): T => {
    ownedMaterials.push(m);
    if (castsShadow) shadowCasterMats.add(m);
    return m;
  };
  const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };

  const getCachedMat = (
    key: string,
    factory: () => THREE.MeshStandardMaterial,
    castsShadow = true,
  ): THREE.MeshStandardMaterial => {
    const existing = matCache.get(key);
    if (existing) return existing;
    const created = registerMat(factory(), castsShadow);
    matCache.set(key, created);
    return created;
  };

  const addStaticBox = (
    w: number,
    h: number,
    d: number,
    cx: number,
    cy: number,
    cz: number,
    mat: THREE.Material,
    tileScale = 0.24,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
    isContainer = false,
  ): THREE.Mesh => {
    const geo = registerGeo(
      isContainer ? makeContainerBox(w, h, d) : makeWorldScaledBox(w, h, d, tileScale),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, cy, cz);
    if (rotX || rotY || rotZ) mesh.rotation.set(rotX, rotY, rotZ);
    staticGroup.add(mesh);
    return mesh;
  };

  const S = map.halfSize;
  const isHarbor = map.id === 'harbor';
  const isDesert = map.id === 'desert';
  const isIndustrial = map.id === 'industrial';

  // ==================== 1. REALISTIC ARENA GROUND SLAB ====================
  const groundTex = isDesert
    ? textures.envSandFloorTex
    : isIndustrial
      ? textures.envIndustrialFloorTex
      : textures.floorTex;
  const groundMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: isDesert ? 0xead4ae : isIndustrial ? 0xb4bdc7 : 0xdad0be,
      map: groundTex,
      normalMap: textures.envConcreteNormalTex,
      normalScale: new THREE.Vector2(isDesert ? 0.55 : 0.72, isDesert ? 0.55 : 0.72),
      roughness: isIndustrial ? 0.78 : 0.9,
      metalness: isIndustrial ? 0.08 : 0.02,
    }),
    false,
  );
  const floorMesh = new THREE.Mesh(
    registerGeo(makeWorldScaledBox(S * 2 + 2.4, 1.6, S * 2 + 2.4, 0.22)),
    groundMat,
  );
  floorMesh.position.set(0, -0.8, 0);
  floorMesh.receiveShadow = true;
  skipMerge.add(floorMesh);
  root.add(floorMesh);

  // Shared architectural accent materials per map
  const darkSteelMat = getCachedMat('dark-steel', () => new THREE.MeshStandardMaterial({
    color: 0x2c3642,
    roughness: 0.44,
    metalness: 0.65,
  }));
  const galvanizedSteelMat = getCachedMat('galv-steel', () => new THREE.MeshStandardMaterial({
    color: 0x768390,
    map: textures.bridgeTex,
    roughness: 0.46,
    metalness: 0.58,
  }));
  const safetyYellowSteelMat = getCachedMat('safety-yellow', () => new THREE.MeshStandardMaterial({
    color: 0xc99626,
    roughness: 0.48,
    metalness: 0.36,
  }));
  const concreteTrimMat = getCachedMat('concrete-trim', () => new THREE.MeshStandardMaterial({
    color: isDesert ? 0xc29e6e : isIndustrial ? 0x5c6672 : 0xb8af9f,
    map: textures.wallTex,
    normalMap: textures.envConcreteNormalTex,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.88,
    metalness: 0.04,
  }));
  const darkWoodMat = getCachedMat('dark-wood', () => new THREE.MeshStandardMaterial({
    color: 0x5d3b22,
    map: textures.woodGrainTex,
    normalMap: textures.woodNormalTex,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.82,
    metalness: 0.03,
  }));
  const shutterMat = getCachedMat('shutter-mat', () => new THREE.MeshStandardMaterial({
    color: 0x2f4350,
    roughness: 0.72,
    metalness: 0.16,
  }));

  // ==================== 2. SOLIDS WITH REALISTIC PBR MATERIALS ====================
  const wallBoxBounds: SolidBox[] = [];
  const containerBoxes: SolidBox[] = [];
  const buildingBoxes: SolidBox[] = [];

  for (const b of map.solids) {
    if (b.hiddenVisual) continue;
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    const d = b.maxZ - b.minZ;
    const cx = (b.minX + b.maxX) * 0.5;
    const cy = (b.minY + b.maxY) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;

    if (b.kind === 'container') {
      containerBoxes.push(b);
      const tinted = toneDownColor(b.color ?? 0x9e3b2e, 0.66, 0.82);
      const mat = getCachedMat(`cont-${tinted}`, () => new THREE.MeshStandardMaterial({
        color: tinted,
        map: textures.containerTex,
        normalMap: textures.envCorrugatedNormalTex,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.54,
        metalness: 0.42,
      }));
      addStaticBox(w, h, d, cx, cy, cz, mat, 0.2, 0, 0, 0, true);
      // Top/bottom container corner frame accent beams
      addStaticBox(w + 0.04, 0.12, d + 0.04, cx, b.maxY - 0.06, cz, darkSteelMat, 0.25);
    } else if (b.kind === 'crate') {
      const tinted = b.id.includes('bridge-cov')
        ? 0x727d87
        : toneDownColor(b.color ?? 0xc89a64, 0.55, 0.88);
      const isSteelBarrier = b.id.includes('bridge-cov');
      const mat = getCachedMat(`crate-${tinted}-${isSteelBarrier}`, () =>
        isSteelBarrier
          ? new THREE.MeshStandardMaterial({
              color: 0x5c6773,
              map: textures.bridgeTex,
              roughness: 0.5,
              metalness: 0.52,
            })
          : new THREE.MeshStandardMaterial({
              color: tinted,
              map: textures.crateTex,
              normalMap: textures.woodNormalTex,
              normalScale: new THREE.Vector2(0.6, 0.6),
              roughness: 0.78,
              metalness: 0.05,
            }),
      );
      addStaticBox(w, h, d, cx, cy, cz, mat, isSteelBarrier ? 0.4 : 1 / Math.max(1.2, Math.min(w, d)));
    } else if (b.kind === 'bridge') {
      const mat = getCachedMat('bridge-deck', () => new THREE.MeshStandardMaterial({
        color: isHarbor ? 0x455a69 : 0x3b4854,
        map: textures.bridgeTex,
        normalMap: textures.envConcreteNormalTex,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.48,
        metalness: 0.56,
      }));
      addStaticBox(w, h, d, cx, cy, cz, mat, 0.38);
      // Underside structural I-beam girders along bridge span
      addStaticBox(w * 0.96, 0.22, 0.24, cx, b.minY - 0.11, cz - d * 0.38, darkSteelMat, 0.25);
      addStaticBox(w * 0.96, 0.22, 0.24, cx, b.minY - 0.11, cz + d * 0.38, darkSteelMat, 0.25);
    } else if (b.kind === 'building') {
      buildingBoxes.push(b);
      if (isDesert) {
        const tinted = toneDownColor(b.color ?? map.palette.buildingA, 0.52, 0.88);
        const mat = getCachedMat(`desert-bldg-${tinted}`, () => new THREE.MeshStandardMaterial({
          color: tinted,
          map: textures.kvSandstoneTex,
          normalMap: textures.kvSandstoneNormalTex,
          normalScale: new THREE.Vector2(0.8, 0.8),
          roughness: 0.9,
          metalness: 0.02,
        }));
        // Replace flat top box of mid arch with sculpted desert archway lintel above clearance
        if (b.id === 'mid-arch-top') {
          addStaticBox(w, h * 0.65, d, cx, b.maxY - h * 0.325, cz, mat, 0.24);
          // Stepped sandstone corbel stones flanking the arch opening (at y >= 3.2, zero path occlusion)
          addStaticBox(0.95, 0.48, d + 0.18, b.minX + 0.48, b.minY + 0.24, cz, concreteTrimMat, 0.24);
          addStaticBox(0.95, 0.48, d + 0.18, b.maxX - 0.48, b.minY + 0.24, cz, concreteTrimMat, 0.24);
          addStaticBox(w + 0.24, 0.22, d + 0.26, cx, b.maxY + 0.06, cz, concreteTrimMat, 0.24);
        } else {
          addStaticBox(w, h, d, cx, cy, cz, mat, 0.22);
        }
      } else {
        const tinted = toneDownColor(b.color ?? map.palette.buildingA, 0.56, 0.88);
        const mat = getCachedMat(`stucco-${tinted}`, () => new THREE.MeshStandardMaterial({
          color: tinted,
          map: textures.stuccoTex,
          normalMap: textures.envStuccoNormalTex,
          normalScale: new THREE.Vector2(0.65, 0.65),
          roughness: 0.85,
          metalness: 0.04,
        }));
        addStaticBox(w, h, d, cx, cy, cz, mat, 0.24);
      }
    } else {
      wallBoxBounds.push(b);
      const tinted = toneDownColor(b.color ?? map.palette.wallColor, 0.52, 0.86);
      const mat = getCachedMat(`wall-${tinted}`, () => {
        if (isDesert) {
          return new THREE.MeshStandardMaterial({
            color: tinted,
            map: textures.kvSandstoneTex,
            normalMap: textures.kvSandstoneNormalTex,
            normalScale: new THREE.Vector2(0.85, 0.85),
            roughness: 0.9,
            metalness: 0.02,
          });
        }
        if (isIndustrial) {
          return new THREE.MeshStandardMaterial({
            color: tinted,
            map: textures.containerTex,
            normalMap: textures.envCorrugatedNormalTex,
            normalScale: new THREE.Vector2(0.7, 0.7),
            roughness: 0.58,
            metalness: 0.45,
          });
        }
        return new THREE.MeshStandardMaterial({
          color: tinted,
          map: textures.wallTex,
          normalMap: textures.envConcreteNormalTex,
          normalScale: new THREE.Vector2(0.7, 0.7),
          roughness: 0.86,
          metalness: 0.05,
        });
      });
      addStaticBox(w, h, d, cx, cy, cz, mat, 0.24);
      // Coping stone cap on tall outer walls
      if (h >= 2.2) {
        addStaticBox(w + 0.14, 0.18, d + 0.14, cx, b.maxY - 0.04, cz, concreteTrimMat, 0.24);
      }
    }
  }

  // ==================== 3. REALISTIC RAMPS & HANDRAILS ====================
  const rampMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: isDesert ? 0xc8a472 : 0xaab4be,
      map: isDesert ? textures.kvSandstoneTex : textures.rampTex,
      normalMap: isDesert ? textures.kvSandstoneNormalTex : textures.envConcreteNormalTex,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: isDesert ? 0.88 : 0.72,
      metalness: isDesert ? 0.04 : 0.24,
    }),
  );

  for (const r of map.ramps) {
    if (r.hiddenVisual) continue;
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const rise = r.yHigh - r.yLow;
    const cx = (r.minX + r.maxX) * 0.5;
    const cy = (r.yLow + r.yHigh) * 0.5 - 0.08;
    const cz = (r.minZ + r.maxZ) * 0.5;

    if (r.axis === 'z') {
      const len = Math.hypot(d, rise);
      const angle = Math.atan2(rise, d);
      const rotX = r.lowSide === 'min' ? -angle : angle;
      const deckGeo = registerGeo(makeRampGeometry(w, len, 0.28));
      const deck = new THREE.Mesh(deckGeo, rampMat);
      deck.position.set(cx, cy, cz);
      deck.rotation.x = rotX;
      staticGroup.add(deck);

      // Side structural steel/stone stringer curbs
      const curbMat = isDesert ? concreteTrimMat : darkSteelMat;
      addStaticBox(0.14, 0.34, len, r.minX + 0.07, cy + 0.06, cz, curbMat, 0.25, rotX, 0, 0);
      addStaticBox(0.14, 0.34, len, r.maxX - 0.07, cy + 0.06, cz, curbMat, 0.25, rotX, 0, 0);
    } else {
      const len = Math.hypot(w, rise);
      const angle = Math.atan2(rise, w);
      const rotZ = r.lowSide === 'min' ? angle : -angle;
      const deckGeo = registerGeo(makeRampGeometry(len, d, 0.28));
      const deck = new THREE.Mesh(deckGeo, rampMat);
      deck.position.set(cx, cy, cz);
      deck.rotation.z = rotZ;
      staticGroup.add(deck);

      const curbMat = isDesert ? concreteTrimMat : darkSteelMat;
      addStaticBox(len, 0.34, 0.14, cx, cy + 0.06, r.minZ + 0.07, curbMat, 0.25, 0, 0, rotZ);
      addStaticBox(len, 0.34, 0.14, cx, cy + 0.06, r.maxZ - 0.07, curbMat, 0.25, 0, 0, rotZ);
    }
  }

  // ==================== 4. MAP-SPECIFIC ARCHITECTURAL DETAILS & HORIZON ====================
  // Track animated elements if any (e.g. sunlit harbor sea shimmer)
  let harborShimmerMesh: THREE.Mesh | null = null;
  let harborShimmerMat: THREE.MeshStandardMaterial | null = null;

  if (isHarbor) {
    // Architectural details on Harbor West & East buildings: cornices, base plinths, shutters, rooftop vents
    for (const b of buildingBoxes) {
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      if (b.id.endsWith('-roof')) {
        addStaticBox(w + 0.28, 0.22, d + 0.28, cx, b.maxY + 0.02, cz, concreteTrimMat, 0.25);
        // Rooftop HVAC & exhaust duct boxes
        addStaticBox(1.5, 0.8, 1.3, cx - 1.2, b.maxY + 0.4, cz - 2.6, galvanizedSteelMat, 0.35);
        addStaticBox(1.1, 0.55, 1.8, cx + 1.4, b.maxY + 0.28, cz + 2.8, darkSteelMat, 0.35);
      } else if (b.id.endsWith('-back') || b.id.endsWith('-n') || b.id.endsWith('-s')) {
        addStaticBox(w + 0.1, 0.48, d + 0.1, cx, 0.24, cz, concreteTrimMat, 0.25);
      }
    }
    // Louvered coastal window shutters on harbor warehouses
    for (const sx of [-16.16, 16.16]) {
      for (const sz of [-4.6, 4.6]) {
        addStaticBox(0.08, 1.35, 1.3, sx, 1.85, sz, shutterMat, 0.3);
        addStaticBox(0.14, 0.12, 1.5, sx, 2.55, sz, concreteTrimMat, 0.3);
      }
    }
    // Coastal safety railings on center bridge ends
    for (const rx of [-5.5, 5.5]) {
      addStaticBox(0.1, 0.9, 5.8, rx, 3.65, 0, darkSteelMat, 0.3);
    }

    // Sunlit ocean surrounding the concrete harbor apron + wooden mooring pilings + distant cargo vessels
    const harborSeaMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x185c75,
        roughness: 0.24,
        metalness: 0.55,
      }),
      false,
    );
    const seaRing = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(360, 360)), harborSeaMat);
    seaRing.rotation.x = -Math.PI / 2;
    seaRing.position.set(0, -0.78, 0);
    skipMerge.add(seaRing);
    root.add(seaRing);

    harborShimmerMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x5fb8d4,
        roughness: 0.16,
        metalness: 0.72,
        transparent: true,
        opacity: 0.32,
      }),
      false,
    );
    harborShimmerMesh = new THREE.Mesh(registerGeo(new THREE.PlaneGeometry(240, 240)), harborShimmerMat);
    harborShimmerMesh.rotation.x = -Math.PI / 2;
    harborShimmerMesh.position.set(0, -0.75, 0);
    skipMerge.add(harborShimmerMesh);
    root.add(harborShimmerMesh);

    // Mooring timber pilings outside the seawall perimeter
    const pilingGeo = registerGeo(new THREE.CylinderGeometry(0.24, 0.28, 2.8, 8));
    const pilingSpots: [number, number][] = [];
    for (let p = -32; p <= 32; p += 16) {
      pilingSpots.push([p, -S - 2.6], [p, S + 2.6], [-S - 2.6, p], [S + 2.6, p]);
    }
    const pilingInst = new THREE.InstancedMesh(pilingGeo, darkWoodMat, pilingSpots.length);
    const dummy = new THREE.Object3D();
    pilingSpots.forEach(([px, pz], i) => {
      dummy.position.set(px, 0.35, pz);
      dummy.rotation.set(0, i * 0.5, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pilingInst.setMatrixAt(i, dummy.matrix);
    });
    pilingInst.instanceMatrix.needsUpdate = true;
    pilingInst.computeBoundingSphere();
    root.add(pilingInst);

    // Distant coastal breakwater headlands & maritime cranes outside arena
    const headlandMat = getCachedMat('coastal-rock', () => new THREE.MeshStandardMaterial({
      color: 0x8e836e,
      map: textures.wallTex,
      normalMap: textures.envConcreteNormalTex,
      roughness: 0.94,
    }), false);
    [[-68, -62, 24, 9], [72, -56, 28, 12], [-70, 58, 22, 8], [66, 68, 26, 10]].forEach(([hx, hz, hw, hh]) => {
      const rock = new THREE.Mesh(registerGeo(new THREE.DodecahedronGeometry(hw * 0.55, 1)), headlandMat);
      rock.position.set(hx, hh * 0.25 - 2.0, hz);
      rock.scale.set(1.4, hh / (hw * 0.8), 1.1);
      skipMerge.add(rock);
      root.add(rock);
    });
    // Distant dockside port crane silhouettes
    const farCraneMat = getCachedMat('far-crane', () => new THREE.MeshStandardMaterial({
      color: 0xb04828,
      roughness: 0.6,
      metalness: 0.35,
    }), false);
    [[-56, 28], [58, -26]].forEach(([cx, cz]) => {
      addStaticBox(1.4, 20, 1.4, cx, 9.5, cz, farCraneMat, 0.2);
      addStaticBox(22, 1.4, 1.4, cx + (cx < 0 ? 4 : -4), 18.5, cz, farCraneMat, 0.2);
    });
  } else if (isDesert) {
    // Market awnings over west court & east sniper balcony (above head clearance >= 3.2m)
    const awningMat = registerMat(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.kvAwningTex,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }));
    const addAwning = (x: number, y: number, z: number, w: number, d: number, tiltZ: number) => {
      const g = registerGeo(new THREE.PlaneGeometry(w, d));
      const m = new THREE.Mesh(g, awningMat);
      m.position.set(x, y, z);
      m.rotation.set(-Math.PI / 2, 0, 0);
      m.rotateY(tiltZ);
      staticGroup.add(m);
      // Timber pergola cross-beams
      addStaticBox(w, 0.14, 0.14, x, y - 0.08, z - d * 0.42, darkWoodMat, 0.25);
      addStaticBox(w, 0.14, 0.14, x, y - 0.08, z + d * 0.42, darkWoodMat, 0.25);
    };
    addAwning(-21.2, 3.85, -5.0, 5.2, 8.2, 0.12);
    addAwning(21.2, 3.85, 5.0, 5.2, 8.2, -0.12);

    // Timber vigas (roof beams) & pilasters along perimeter sandstone walls
    const pilasterGeo = registerGeo(makeWorldScaledBox(1.1, 5.3, 1.9, 0.22));
    const pilasterPositions: [number, number][] = [];
    for (let p = -24; p <= 24; p += 12) {
      pilasterPositions.push([p, -S - 0.6], [p, S + 0.6], [-S - 0.6, p], [S + 0.6, p]);
    }
    const pilasterInst = new THREE.InstancedMesh(pilasterGeo, concreteTrimMat, pilasterPositions.length);
    const dummy = new THREE.Object3D();
    pilasterPositions.forEach(([px, pz], i) => {
      dummy.position.set(px, 2.65, pz);
      dummy.rotation.set(0, Math.abs(px) > S ? Math.PI / 2 : 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pilasterInst.setMatrixAt(i, dummy.matrix);
    });
    pilasterInst.instanceMatrix.needsUpdate = true;
    pilasterInst.computeBoundingSphere();
    root.add(pilasterInst);

    // Terracotta bazaar jars tucked safely against wall corners & crates (InstancedMesh)
    const potPoints = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.24, 0),
      new THREE.Vector2(0.36, 0.32),
      new THREE.Vector2(0.32, 0.62),
      new THREE.Vector2(0.18, 0.78),
      new THREE.Vector2(0.23, 0.9),
      new THREE.Vector2(0.19, 0.9),
      new THREE.Vector2(0.15, 0.76),
    ];
    const potGeo = registerGeo(new THREE.LatheGeometry(potPoints, 12));
    const potMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xb66039, roughness: 0.84, metalness: 0.04 }));
    const potSpots: [number, number, number][] = [
      [-10.2, 0, -13.2], [10.2, 0, -13.2], [-10.2, 0, 13.2], [10.2, 0, 13.2],
      [-25.1, 0, -12.0], [25.1, 0, 12.0], [-4.8, 0, 0.9], [4.8, 0, -0.9],
    ];
    const potInst = new THREE.InstancedMesh(potGeo, potMat, potSpots.length);
    potSpots.forEach(([px, py, pz], i) => {
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.setScalar(0.88 + (i % 3) * 0.12);
      dummy.updateMatrix();
      potInst.setMatrixAt(i, dummy.matrix);
    });
    potInst.instanceMatrix.needsUpdate = true;
    potInst.computeBoundingSphere();
    root.add(potInst);

    // Distant rolling sand dunes & desert mesas outside arena (natural sculpted terrain)
    const duneMat = registerMat(new THREE.MeshStandardMaterial({
      color: 0xd6b07a,
      map: textures.envSandFloorTex,
      roughness: 0.96,
      metalness: 0.0,
    }), false);
    const duneSpecs: [number, number, number, number, number][] = [
      [-68, -64, 42, 11, 0.4], [64, -58, 46, 13, -0.3],
      [-62, 62, 44, 10, -0.5], [70, 56, 48, 12, 0.6],
      [0, -78, 56, 9, 0.1], [0, 78, 56, 9, -0.1],
    ];
    for (const [dx, dz, dr, dh, rot] of duneSpecs) {
      const dune = new THREE.Mesh(registerGeo(new THREE.SphereGeometry(dr, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), duneMat);
      dune.position.set(dx, -1.5, dz);
      dune.rotation.y = rot;
      dune.scale.set(1.3, dh / dr, 0.85);
      skipMerge.add(dune);
      root.add(dune);
    }
  } else if (isIndustrial) {
    // Structural steel I-beam columns spaced around perimeter warehouse walls
    const colGeo = registerGeo(new THREE.BoxGeometry(0.45, 5.2, 0.45));
    const colPositions: [number, number][] = [];
    for (let p = -27; p <= 27; p += 9) {
      colPositions.push([p, -S + 0.1], [p, S - 0.1], [-S + 0.1, p], [S - 0.1, p]);
    }
    const colInst = new THREE.InstancedMesh(colGeo, darkSteelMat, colPositions.length);
    const dummy = new THREE.Object3D();
    colPositions.forEach(([px, pz], i) => {
      dummy.position.set(px, 2.6, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      colInst.setMatrixAt(i, dummy.matrix);
    });
    colInst.instanceMatrix.needsUpdate = true;
    colInst.computeBoundingSphere();
    root.add(colInst);

    // Safety yellow steel handrails along catwalk-x edges (leaving ramp entrances at |x| >= 16 open)
    for (const sz of [-2.22, 2.22]) {
      addStaticBox(29.0, 0.08, 0.08, 0, 3.92, sz, safetyYellowSteelMat, 0.25);
      addStaticBox(29.0, 0.06, 0.06, 0, 3.48, sz, safetyYellowSteelMat, 0.25);
      for (let rx = -14; rx <= 14; rx += 3.5) {
        addStaticBox(0.08, 0.9, 0.08, rx, 3.5, sz, darkSteelMat, 0.25);
      }
    }

    // Overhead industrial roof girders & ventilation ducts spanning high above play space
    for (const gz of [-18, 0, 18]) {
      addStaticBox(S * 2, 0.55, 0.55, 0, 7.6, gz, darkSteelMat, 0.25);
    }
    addStaticBox(1.1, 0.9, S * 1.9, -18, 8.2, 0, galvanizedSteelMat, 0.3);
    addStaticBox(1.1, 0.9, S * 1.9, 18, 8.2, 0, galvanizedSteelMat, 0.3);

    // Distant refinery silos & storage tanks outside perimeter
    const tankMat = getCachedMat('refinery-tank', () => new THREE.MeshStandardMaterial({
      color: 0x627280,
      roughness: 0.48,
      metalness: 0.55,
    }), false);
    [[-58, -48, 8.5, 16], [62, -46, 9.5, 18], [-60, 50, 7.5, 14], [58, 52, 8.5, 15]].forEach(([tx, tz, tr, th]) => {
      const tank = new THREE.Mesh(registerGeo(new THREE.CylinderGeometry(tr, tr, th, 16)), tankMat);
      tank.position.set(tx, th * 0.5 - 1.0, tz);
      skipMerge.add(tank);
      root.add(tank);
    });
  }

  // Merge all static architectural geometry by material to minimize draw calls
  mergeStaticByMaterial(staticGroup, skipMerge, root);
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj !== floorMesh) {
      obj.receiveShadow = true;
      if (shadowCasterMats.has(obj.material as THREE.Material)) {
        obj.castShadow = !isSoftwareGl;
      }
    }
  });

  let animTime = 0;
  const update = (dt: number) => {
    if (harborShimmerMesh && harborShimmerMat) {
      animTime += dt;
      harborShimmerMesh.position.x = Math.sin(animTime * 0.42) * 1.8;
      harborShimmerMat.opacity = 0.24 + Math.sin(animTime * 1.1) * 0.06;
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry?.dispose();
      }
    });
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMaterials) m.dispose();
  };

  return { group: root, update, dispose };
}
