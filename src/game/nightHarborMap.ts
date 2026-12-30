import * as THREE from 'three';
import { SolidBox, TeamId, WaypointNode } from './types';

export const NIGHT_HARBOR_MAP_ID = 'night_harbor' as const;
export const NIGHT_HARBOR_HALF_SIZE = 44; // 88m x 88m 5v5 arena
export const NIGHT_HARBOR_DECK_HEIGHT = 2.4;

export const NIGHT_HARBOR_ASSETS = {
  models: {
    container: '/models/harbor/shipping_container.glb',
    barrier: '/models/harbor/concrete_barrier.glb',
    crate: '/models/harbor/supply_crate.glb',
  },
  textures: {
    asphalt: '/models/harbor/asphalt.jpg',
    concreteWall: '/models/harbor/concrete_wall.jpg',
    crateMetal: '/models/harbor/crate_metal.jpg',
    metalCorrugated: '/models/harbor/metal_corrugated.jpg',
  },
} as const;

export interface PropTransform {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  colorHex?: number;
}

export interface BombSiteDef {
  id: 'A' | 'B';
  nameFa: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface SpawnPointDef {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface RampDef {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  lowY: number;
  highY: number;
  /** Direction along which height increases from lowY to highY */
  axis: 'x' | 'z';
  dir: 1 | -1;
}

export interface LampDef {
  id: string;
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
}

export interface MinimapFootprint {
  id: string;
  kind: 'wall' | 'container' | 'barrier' | 'crate' | 'deck' | 'ramp';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface NightHarborMinimapData {
  halfSize: number;
  sites: BombSiteDef[];
  redSpawnCenter: { x: number; z: number; radius: number };
  blueSpawnCenter: { x: number; z: number; radius: number };
  footprints: MinimapFootprint[];
  lamps: { x: number; z: number }[];
  worldToMinimap: (x: number, z: number) => { u: number; v: number };
}

export interface NightHarborMapData {
  id: typeof NIGHT_HARBOR_MAP_ID;
  name: string;
  nameFa: string;
  halfSize: number;
  deckHeight: number;
  sites: BombSiteDef[];
  spawns: Record<TeamId, SpawnPointDef[]>;
  ramps: RampDef[];
  lamps: LampDef[];
  solids: SolidBox[];
  waypoints: WaypointNode[];
  containers: PropTransform[];
  barriers: PropTransform[];
  crates: PropTransform[];
  minimap: NightHarborMinimapData;
}

export interface NightHarborSceneOptions {
  /** Base URL prefix for `/models/harbor/...` assets (default: '') */
  assetBaseUrl?: string;
  /** Disable texture network loads in headless/test environments */
  loadTextures?: boolean;
  /** Attempt async GLB replacement after procedural instanced setup */
  loadGlb?: boolean;
  /** Enable shadows on the moonlight directional light (default: false for mobile) */
  enableShadows?: boolean;
}

export interface NightHarborSceneResult {
  root: THREE.Group;
  containerInstanced: THREE.InstancedMesh;
  barrierInstanced: THREE.InstancedMesh;
  crateInstanced: THREE.InstancedMesh;
  lamps: THREE.PointLight[];
  moonLight: THREE.DirectionalLight;
  dispose: () => void;
  glbLoaded: Promise<{ containers: boolean; barriers: boolean; crates: boolean }>;
}

const DECK_MIN_X = -9;
const DECK_MAX_X = 9;
const DECK_MIN_Z = -8;
const DECK_MAX_Z = 8;

const RAMPS: RampDef[] = [
  {
    id: 'nh_ramp_north',
    minX: -3.2,
    maxX: 3.2,
    minZ: -15.5,
    maxZ: DECK_MIN_Z,
    lowY: 0,
    highY: NIGHT_HARBOR_DECK_HEIGHT,
    axis: 'z',
    dir: 1,
  },
  {
    id: 'nh_ramp_south',
    minX: -3.2,
    maxX: 3.2,
    minZ: DECK_MAX_Z,
    maxZ: 15.5,
    lowY: 0,
    highY: NIGHT_HARBOR_DECK_HEIGHT,
    axis: 'z',
    dir: -1,
  },
  {
    id: 'nh_ramp_west',
    minX: -16.5,
    maxX: DECK_MIN_X,
    minZ: -2.8,
    maxZ: 2.8,
    lowY: 0,
    highY: NIGHT_HARBOR_DECK_HEIGHT,
    axis: 'x',
    dir: 1,
  },
  {
    id: 'nh_ramp_east',
    minX: DECK_MAX_X,
    maxX: 16.5,
    minZ: -2.8,
    maxZ: 2.8,
    lowY: 0,
    highY: NIGHT_HARBOR_DECK_HEIGHT,
    axis: 'x',
    dir: -1,
  },
];

const SITES: BombSiteDef[] = [
  { id: 'A', nameFa: 'سایت A (محوطه کانتینر)', x: -26, y: 0, z: 2, radius: 5.0 },
  { id: 'B', nameFa: 'سایت B (اسکله شرقی)', x: 26, y: 0, z: -2, radius: 5.0 },
];

const SPAWNS: Record<TeamId, SpawnPointDef[]> = {
  red: [
    { x: -6, y: 0, z: -34, yaw: Math.PI },
    { x: -3, y: 0, z: -35, yaw: Math.PI },
    { x: 0, y: 0, z: -34, yaw: Math.PI },
    { x: 3, y: 0, z: -35, yaw: Math.PI },
    { x: 6, y: 0, z: -34, yaw: Math.PI },
  ],
  blue: [
    { x: -6, y: 0, z: 34, yaw: 0 },
    { x: -3, y: 0, z: 35, yaw: 0 },
    { x: 0, y: 0, z: 34, yaw: 0 },
    { x: 3, y: 0, z: 35, yaw: 0 },
    { x: 6, y: 0, z: 34, yaw: 0 },
  ],
};

// Bounded to 4 warm lights for smooth mobile WebGL performance
const LAMPS: LampDef[] = [
  { id: 'lamp_site_a', x: -26, y: 6.5, z: -4, color: 0xffbe73, intensity: 1.9, distance: 26 },
  { id: 'lamp_site_b', x: 26, y: 6.5, z: 4, color: 0xffbe73, intensity: 1.9, distance: 26 },
  { id: 'lamp_mid_north', x: 0, y: 8.2, z: -12, color: 0xffd093, intensity: 1.65, distance: 24 },
  { id: 'lamp_mid_south', x: 0, y: 8.2, z: 12, color: 0xffd093, intensity: 1.65, distance: 24 },
];

// Base dimensions matching procedural fallbacks (and typical harbor props)
const BASE_CONTAINER = { w: 2.5, h: 2.6, d: 6.0 };
const BASE_BARRIER = { w: 2.6, h: 1.1, d: 0.75 };
const BASE_CRATE = { w: 1.4, h: 1.4, d: 1.4 };

const CONTAINERS: PropTransform[] = [
  // A Lane (West) & Site A cover
  { x: -33, y: 0, z: -14, rotY: 0, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x355c7d },
  { x: -22, y: 0, z: -16, rotY: Math.PI / 2, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x8c3b32 },
  { x: -33, y: 0, z: 6, rotY: 0, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x3c6e5c },
  { x: -21, y: 0, z: 11, rotY: Math.PI / 2, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x4b5563 },
  { x: -32, y: 0, z: 20, rotY: Math.PI / 2, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x8c5a2b },
  { x: -16, y: 0, z: -26, rotY: 0, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x2f4f6b },
  // B Lane (East) & Site B cover
  { x: 33, y: 0, z: 14, rotY: 0, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x8c3b32 },
  { x: 22, y: 0, z: 16, rotY: Math.PI / 2, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x355c7d },
  { x: 33, y: 0, z: -6, rotY: 0, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x4b5563 },
  { x: 21, y: 0, z: -11, rotY: Math.PI / 2, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x3c6e5c },
  { x: 32, y: 0, z: -20, rotY: Math.PI / 2, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x8c5a2b },
  { x: 16, y: 0, z: 26, rotY: 0, scaleX: 1, scaleY: 1, scaleZ: 1, colorHex: 0x2f4f6b },
  // Stacked container cover flanking Mid deck
  { x: -14, y: 0, z: -10, rotY: 0, scaleX: 0.9, scaleY: 1, scaleZ: 0.85, colorHex: 0x3b4d63 },
  { x: 14, y: 0, z: 10, rotY: 0, scaleX: 0.9, scaleY: 1, scaleZ: 0.85, colorHex: 0x6b3a34 },
  // Spawn exit shields
  { x: -9, y: 0, z: -28, rotY: Math.PI / 2, scaleX: 0.9, scaleY: 1, scaleZ: 0.9, colorHex: 0x4a5568 },
  { x: 9, y: 0, z: 28, rotY: Math.PI / 2, scaleX: 0.9, scaleY: 1, scaleZ: 0.9, colorHex: 0x4a5568 },
];

const BARRIERS: PropTransform[] = [
  // Mid elevated deck parapet cover (leaves ramp openings clear)
  { x: -6, y: NIGHT_HARBOR_DECK_HEIGHT, z: -7.1, rotY: 0, scaleX: 1.05, scaleY: 1, scaleZ: 1 },
  { x: 6, y: NIGHT_HARBOR_DECK_HEIGHT, z: -7.1, rotY: 0, scaleX: 1.05, scaleY: 1, scaleZ: 1 },
  { x: -6, y: NIGHT_HARBOR_DECK_HEIGHT, z: 7.1, rotY: 0, scaleX: 1.05, scaleY: 1, scaleZ: 1 },
  { x: 6, y: NIGHT_HARBOR_DECK_HEIGHT, z: 7.1, rotY: 0, scaleX: 1.05, scaleY: 1, scaleZ: 1 },
  // Center deck tactical cross-cover
  { x: 0, y: NIGHT_HARBOR_DECK_HEIGHT, z: 0, rotY: Math.PI / 4, scaleX: 1.2, scaleY: 1.1, scaleZ: 1.1 },
  // A / B lane chokes
  { x: -26, y: 0, z: -6, rotY: 0, scaleX: 1.1, scaleY: 1, scaleZ: 1 },
  { x: -22, y: 0, z: 2, rotY: Math.PI / 2, scaleX: 1.05, scaleY: 1, scaleZ: 1 },
  { x: 26, y: 0, z: 6, rotY: 0, scaleX: 1.1, scaleY: 1, scaleZ: 1 },
  { x: 22, y: 0, z: -2, rotY: Math.PI / 2, scaleX: 1.05, scaleY: 1, scaleZ: 1 },
  // Spawn lane peek cover
  { x: -4.5, y: 0, z: -21, rotY: 0.2, scaleX: 1, scaleY: 1, scaleZ: 1 },
  { x: 4.5, y: 0, z: -21, rotY: -0.2, scaleX: 1, scaleY: 1, scaleZ: 1 },
  { x: -4.5, y: 0, z: 21, rotY: -0.2, scaleX: 1, scaleY: 1, scaleZ: 1 },
  { x: 4.5, y: 0, z: 21, rotY: 0.2, scaleX: 1, scaleY: 1, scaleZ: 1 },
];

const CRATES: PropTransform[] = [
  // Site A plant-box cluster
  { x: -26, y: 0, z: 2, rotY: 0.1, scaleX: 1.1, scaleY: 1.0, scaleZ: 1.1 },
  { x: -27.5, y: 0, z: 3.1, rotY: -0.2, scaleX: 0.9, scaleY: 0.85, scaleZ: 0.9 },
  // Site B plant-box cluster
  { x: 26, y: 0, z: -2, rotY: -0.1, scaleX: 1.1, scaleY: 1.0, scaleZ: 1.1 },
  { x: 27.5, y: 0, z: -3.1, rotY: 0.25, scaleX: 0.9, scaleY: 0.85, scaleZ: 0.9 },
  // Mid deck corner crates
  { x: -5.8, y: NIGHT_HARBOR_DECK_HEIGHT, z: -4.2, rotY: 0.05, scaleX: 1, scaleY: 1, scaleZ: 1 },
  { x: 5.8, y: NIGHT_HARBOR_DECK_HEIGHT, z: 4.2, rotY: -0.05, scaleX: 1, scaleY: 1, scaleZ: 1 },
  // Connector & flank crates
  { x: -16, y: 0, z: 18, rotY: 0.3, scaleX: 1.0, scaleY: 1.0, scaleZ: 1.0 },
  { x: 16, y: 0, z: -18, rotY: -0.3, scaleX: 1.0, scaleY: 1.0, scaleZ: 1.0 },
  { x: -29, y: 0, z: -21, rotY: 0, scaleX: 1.0, scaleY: 1.1, scaleZ: 1.0 },
  { x: 29, y: 0, z: 21, rotY: 0, scaleX: 1.0, scaleY: 1.1, scaleZ: 1.0 },
];

function orientedHalfExtents(w: number, d: number, rotY: number): { hx: number; hz: number } {
  const c = Math.abs(Math.cos(rotY));
  const s = Math.abs(Math.sin(rotY));
  return {
    hx: (w * c + d * s) * 0.5,
    hz: (w * s + d * c) * 0.5,
  };
}

function buildSolids(): { solids: SolidBox[]; footprints: MinimapFootprint[] } {
  const H = NIGHT_HARBOR_HALF_SIZE;
  const solids: SolidBox[] = [];
  const footprints: MinimapFootprint[] = [];

  // Ground plane slab (explicitly marked 'ground' so bots never treat it as a wall)
  solids.push({
    id: 'nh_ground',
    kind: 'ground',
    minX: -H,
    maxX: H,
    minY: -1,
    maxY: 0,
    minZ: -H,
    maxZ: H,
    blocksBullets: true,
    walkableTop: true,
  });

  // Perimeter quay concrete walls
  const wallH = 6.5;
  const wallT = 1.6;
  const wallDefs: Array<[string, number, number, number, number]> = [
    ['nh_wall_north', -H - wallT, H + wallT, -H - wallT, -H],
    ['nh_wall_south', -H - wallT, H + wallT, H, H + wallT],
    ['nh_wall_west', -H - wallT, -H, -H, H],
    ['nh_wall_east', H, H + wallT, -H, H],
  ];
  for (const [id, minX, maxX, minZ, maxZ] of wallDefs) {
    solids.push({
      id,
      kind: 'wall',
      minX,
      maxX,
      minY: 0,
      maxY: wallH,
      minZ,
      maxZ,
      blocksBullets: true,
      walkableTop: false,
    });
    footprints.push({ id, kind: 'wall', minX, maxX, minZ, maxZ });
  }

  // Central elevated Pillowfort deck (walkable top at y = 2.4m)
  solids.push({
    id: 'nh_mid_deck',
    kind: 'bridge',
    minX: DECK_MIN_X,
    maxX: DECK_MAX_X,
    minY: 0,
    maxY: NIGHT_HARBOR_DECK_HEIGHT,
    minZ: DECK_MIN_Z,
    maxZ: DECK_MAX_Z,
    blocksBullets: true,
    walkableTop: true,
  });
  footprints.push({
    id: 'nh_mid_deck',
    kind: 'deck',
    minX: DECK_MIN_X,
    maxX: DECK_MAX_X,
    minZ: DECK_MIN_Z,
    maxZ: DECK_MAX_Z,
  });

  // 4 walkable ramps marked kind: 'ramp' (ignored as walls by botAi.isPointBlockedBySolids)
  for (const r of RAMPS) {
    solids.push({
      id: r.id,
      kind: 'ramp',
      minX: r.minX,
      maxX: r.maxX,
      minY: r.lowY,
      maxY: r.highY,
      minZ: r.minZ,
      maxZ: r.maxZ,
      blocksBullets: false,
      walkableTop: true,
    });
    footprints.push({
      id: r.id,
      kind: 'ramp',
      minX: r.minX,
      maxX: r.maxX,
      minZ: r.minZ,
      maxZ: r.maxZ,
    });
  }

  // Containers
  CONTAINERS.forEach((p, idx) => {
    const { hx, hz } = orientedHalfExtents(BASE_CONTAINER.w * p.scaleX, BASE_CONTAINER.d * p.scaleZ, p.rotY);
    const id = `nh_container_${idx}`;
    const box: SolidBox = {
      id,
      kind: 'container',
      minX: p.x - hx,
      maxX: p.x + hx,
      minY: p.y,
      maxY: p.y + BASE_CONTAINER.h * p.scaleY,
      minZ: p.z - hz,
      maxZ: p.z + hz,
      blocksBullets: true,
      walkableTop: true,
    };
    solids.push(box);
    footprints.push({ id, kind: 'container', minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ });
  });

  // Concrete barriers
  BARRIERS.forEach((p, idx) => {
    const { hx, hz } = orientedHalfExtents(BASE_BARRIER.w * p.scaleX, BASE_BARRIER.d * p.scaleZ, p.rotY);
    const id = `nh_barrier_${idx}`;
    const box: SolidBox = {
      id,
      kind: 'cover',
      minX: p.x - hx,
      maxX: p.x + hx,
      minY: p.y,
      maxY: p.y + BASE_BARRIER.h * p.scaleY,
      minZ: p.z - hz,
      maxZ: p.z + hz,
      blocksBullets: true,
      walkableTop: false,
    };
    solids.push(box);
    footprints.push({ id, kind: 'barrier', minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ });
  });

  // Supply crates
  CRATES.forEach((p, idx) => {
    const { hx, hz } = orientedHalfExtents(BASE_CRATE.w * p.scaleX, BASE_CRATE.d * p.scaleZ, p.rotY);
    const id = `nh_crate_${idx}`;
    const box: SolidBox = {
      id,
      kind: 'crate',
      minX: p.x - hx,
      maxX: p.x + hx,
      minY: p.y,
      maxY: p.y + BASE_CRATE.h * p.scaleY,
      minZ: p.z - hz,
      maxZ: p.z + hz,
      blocksBullets: true,
      walkableTop: true,
    };
    solids.push(box);
    footprints.push({ id, kind: 'crate', minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ });
  });

  return { solids, footprints };
}

/**
 * Samples the exact walkable ground height at (x, z) including the central
 * elevated deck and all 4 sloped ramps.
 */
export function sampleNightHarborFloorHeight(x: number, z: number): number {
  if (x >= DECK_MIN_X && x <= DECK_MAX_X && z >= DECK_MIN_Z && z <= DECK_MAX_Z) {
    return NIGHT_HARBOR_DECK_HEIGHT;
  }
  for (const r of RAMPS) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      const span = r.axis === 'z' ? r.maxZ - r.minZ : r.maxX - r.minX;
      const pos = r.axis === 'z' ? z - r.minZ : x - r.minX;
      const rawT = span > 0 ? pos / span : 0;
      const t = r.dir === 1 ? rawT : 1 - rawT;
      return r.lowY + Math.max(0, Math.min(1, t)) * (r.highY - r.lowY);
    }
  }
  return 0;
}

function buildWaypoints(): WaypointNode[] {
  const nodes: Array<{ id: number; x: number; y: number; z: number; neighbors: number[] }> = [
    // Spawns
    { id: 0, x: 0, y: 0, z: -34, neighbors: [1, 2, 3] }, // Red spawn center
    { id: 1, x: -12, y: 0, z: -31, neighbors: [0, 4, 2] }, // Red west exit
    { id: 2, x: 0, y: 0, z: -23, neighbors: [0, 1, 3, 12] }, // Red mid approach
    { id: 3, x: 12, y: 0, z: -31, neighbors: [0, 2, 8] }, // Red east exit

    // A Lane (West) & Site A
    { id: 4, x: -26, y: 0, z: -26, neighbors: [1, 5, 12] }, // A long north
    { id: 5, x: -27, y: 0, z: -12, neighbors: [4, 6, 14] }, // A main choke
    { id: 6, x: -26, y: 0, z: 2, neighbors: [5, 7, 14, 22] }, // Bomb Site A
    { id: 7, x: -26, y: 0, z: 16, neighbors: [6, 20, 21] }, // A south connector

    // B Lane (East) & Site B
    { id: 8, x: 26, y: 0, z: -26, neighbors: [3, 9, 12] }, // B long north
    { id: 9, x: 27, y: 0, z: -12, neighbors: [8, 10, 15] }, // B main choke
    { id: 10, x: 26, y: 0, z: -2, neighbors: [9, 11, 15, 23] }, // Bomb Site B
    { id: 11, x: 26, y: 0, z: 16, neighbors: [10, 20, 24] }, // B south connector

    // Mid approaches & ramps
    { id: 12, x: 0, y: 0, z: -17, neighbors: [2, 4, 8, 13] }, // North ramp foot
    { id: 13, x: 0, y: NIGHT_HARBOR_DECK_HEIGHT * 0.5, z: -11.5, neighbors: [12, 16] }, // North ramp mid
    { id: 14, x: -18, y: 0, z: 0, neighbors: [5, 6, 17, 22] }, // West ramp foot
    { id: 15, x: 18, y: 0, z: 0, neighbors: [9, 10, 18, 23] }, // East ramp foot

    // Central Pillowfort Deck
    { id: 16, x: 0, y: NIGHT_HARBOR_DECK_HEIGHT, z: -4.8, neighbors: [13, 17, 18, 19] }, // Deck north
    { id: 17, x: -5.5, y: NIGHT_HARBOR_DECK_HEIGHT, z: 0, neighbors: [14, 16, 19] }, // Deck west
    { id: 18, x: 5.5, y: NIGHT_HARBOR_DECK_HEIGHT, z: 0, neighbors: [15, 16, 19] }, // Deck east
    { id: 19, x: 0, y: NIGHT_HARBOR_DECK_HEIGHT, z: 4.8, neighbors: [16, 17, 18, 25] }, // Deck south

    // Blue Spawn & south connectors
    { id: 20, x: 0, y: 0, z: 23, neighbors: [7, 11, 21, 24, 25] }, // Blue mid approach
    { id: 21, x: -12, y: 0, z: 31, neighbors: [7, 20, 26] }, // Blue west exit
    { id: 22, x: -20, y: 0, z: 7, neighbors: [6, 14, 7] }, // Site A flank cover
    { id: 23, x: 20, y: 0, z: -7, neighbors: [10, 15, 9] }, // Site B flank cover
    { id: 24, x: 12, y: 0, z: 31, neighbors: [11, 20, 26] }, // Blue east exit
    { id: 25, x: 0, y: 0, z: 17, neighbors: [19, 20] }, // South ramp foot
    { id: 26, x: 0, y: 0, z: 34, neighbors: [21, 24, 20] }, // Blue spawn center
  ];

  // Ensure every link is strictly bidirectional
  const byId = new Map<number, WaypointNode>();
  for (const n of nodes) byId.set(n.id, { ...n, neighbors: [...n.neighbors] });
  for (const n of byId.values()) {
    for (const targetId of n.neighbors) {
      const target = byId.get(targetId);
      if (target && !target.neighbors.includes(n.id)) {
        target.neighbors.push(n.id);
      }
    }
  }
  return Array.from(byId.values());
}

/**
 * Pure data builder for Night Harbor (safe to run in Node tests without WebGL).
 */
export function buildNightHarborMapData(): NightHarborMapData {
  const { solids, footprints } = buildSolids();
  const waypoints = buildWaypoints();
  const H = NIGHT_HARBOR_HALF_SIZE;

  const minimap: NightHarborMinimapData = {
    halfSize: H,
    sites: SITES,
    redSpawnCenter: { x: 0, z: -34, radius: 8.5 },
    blueSpawnCenter: { x: 0, z: 34, radius: 8.5 },
    footprints,
    lamps: LAMPS.map((l) => ({ x: l.x, z: l.z })),
    worldToMinimap: (x: number, z: number) => ({
      u: Math.max(0, Math.min(1, (x + H) / (H * 2))),
      v: Math.max(0, Math.min(1, (z + H) / (H * 2))),
    }),
  };

  return {
    id: NIGHT_HARBOR_MAP_ID,
    name: 'Night Harbor',
    nameFa: 'بندر شبانه',
    halfSize: H,
    deckHeight: NIGHT_HARBOR_DECK_HEIGHT,
    sites: SITES,
    spawns: SPAWNS,
    ramps: RAMPS,
    lamps: LAMPS,
    solids,
    waypoints,
    containers: CONTAINERS,
    barriers: BARRIERS,
    crates: CRATES,
    minimap,
  };
}

function makeTiledTexture(
  loader: THREE.TextureLoader,
  url: string,
  repeatX: number,
  repeatY: number,
): THREE.Texture {
  const tex = loader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function populateInstanced(
  mesh: THREE.InstancedMesh,
  transforms: PropTransform[],
  baseHeightOffset: number,
  applyColor: boolean,
): void {
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < transforms.length; i++) {
    const p = transforms[i];
    dummy.position.set(p.x, p.y + baseHeightOffset * p.scaleY, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.scaleX, p.scaleY, p.scaleZ);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (applyColor && p.colorHex !== undefined) {
      color.setHex(p.colorHex);
      mesh.setColorAt(i, color);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

async function tryLoadFirstGlbMesh(url: string): Promise<{ geometry: THREE.BufferGeometry; material: THREE.Material } | null> {
  try {
    const mod = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new mod.GLTFLoader();
    const gltf = await loader.loadAsync(url);
    let found: { geometry: THREE.BufferGeometry; material: THREE.Material } | null = null;
    gltf.scene.traverse((obj: THREE.Object3D) => {
      if (found) return;
      if (obj instanceof THREE.Mesh && obj.geometry) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (mat) found = { geometry: obj.geometry, material: mat };
      }
    });
    return found;
  } catch {
    return null;
  }
}

/**
 * Builds the Three.js scene graph for Night Harbor using instanced meshes,
 * tiled harbor textures, night lighting, and async GLB enhancement with
 * safe procedural fallback.
 */
export function buildNightHarborScene(options: NightHarborSceneOptions = {}): NightHarborSceneResult {
  const base = (options.assetBaseUrl ?? '').replace(/\/$/, '');
  const loadTextures = options.loadTextures !== false;
  const loadGlb = options.loadGlb !== false;
  const root = new THREE.Group();
  root.name = 'map_night_harbor';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  let asphaltTex: THREE.Texture | null = null;
  let concreteTex: THREE.Texture | null = null;
  let crateTex: THREE.Texture | null = null;
  let metalTex: THREE.Texture | null = null;

  if (loadTextures && typeof document !== 'undefined') {
    const texLoader = new THREE.TextureLoader();
    asphaltTex = makeTiledTexture(texLoader, `${base}${NIGHT_HARBOR_ASSETS.textures.asphalt}`, 14, 14);
    concreteTex = makeTiledTexture(texLoader, `${base}${NIGHT_HARBOR_ASSETS.textures.concreteWall}`, 8, 2);
    crateTex = makeTiledTexture(texLoader, `${base}${NIGHT_HARBOR_ASSETS.textures.crateMetal}`, 1, 1);
    metalTex = makeTiledTexture(texLoader, `${base}${NIGHT_HARBOR_ASSETS.textures.metalCorrugated}`, 2, 1);
    disposableTex.push(asphaltTex, concreteTex, crateTex, metalTex);
  }

  // Ground asphalt slab (88m x 88m)
  const H = NIGHT_HARBOR_HALF_SIZE;
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4452,
      map: asphaltTex,
      roughness: 0.9,
      metalness: 0.08,
    }),
  );
  const ground = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(H * 2, H * 2)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = 'nh_ground';
  root.add(ground);

  // Perimeter quay walls
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x626b78,
      map: concreteTex,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );
  const wallH = 6.5;
  const wallT = 1.6;
  const wallSpecs: Array<[number, number, number, number, number]> = [
    [H * 2 + wallT * 2, wallH, wallT, 0, -H - wallT * 0.5],
    [H * 2 + wallT * 2, wallH, wallT, 0, H + wallT * 0.5],
    [wallT, wallH, H * 2, -H - wallT * 0.5, 0],
    [wallT, wallH, H * 2, H + wallT * 0.5, 0],
  ];
  wallSpecs.forEach(([w, h, d, x, z], idx) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), wallMat);
    mesh.position.set(x, h * 0.5, z);
    mesh.name = `nh_wall_${idx}`;
    root.add(mesh);
  });

  // Central elevated Pillowfort deck
  const deckGeo = trackGeo(
    new THREE.BoxGeometry(DECK_MAX_X - DECK_MIN_X, NIGHT_HARBOR_DECK_HEIGHT, DECK_MAX_Z - DECK_MIN_Z),
  );
  const deckMesh = new THREE.Mesh(deckGeo, wallMat);
  deckMesh.position.set(
    (DECK_MIN_X + DECK_MAX_X) * 0.5,
    NIGHT_HARBOR_DECK_HEIGHT * 0.5,
    (DECK_MIN_Z + DECK_MAX_Z) * 0.5,
  );
  deckMesh.name = 'nh_mid_deck';
  root.add(deckMesh);

  // 4 sloped walkable ramps leading up to the central deck
  for (const r of RAMPS) {
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const run = r.axis === 'z' ? d : w;
    const rise = r.highY - r.lowY;
    const slopeLen = Math.hypot(run, rise);
    const angle = Math.atan2(rise, run);
    const thick = 0.35;
    const rampGeo = trackGeo(
      new THREE.BoxGeometry(r.axis === 'x' ? slopeLen : w, thick, r.axis === 'z' ? slopeLen : d),
    );
    const rampMesh = new THREE.Mesh(rampGeo, wallMat);
    rampMesh.position.set((r.minX + r.maxX) * 0.5, rise * 0.5 - thick * 0.35, (r.minZ + r.maxZ) * 0.5);
    if (r.axis === 'z') {
      rampMesh.rotation.x = r.dir === 1 ? -angle : angle;
    } else {
      rampMesh.rotation.z = r.dir === 1 ? angle : -angle;
    }
    rampMesh.name = r.id;
    root.add(rampMesh);
  }

  // Painted bomb-site floor rings (A & B)
  for (const site of SITES) {
    const ringGeo = trackGeo(new THREE.RingGeometry(site.radius - 0.35, site.radius, 32));
    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: site.id === 'A' ? 0xf59e0b : 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(site.x, 0.03, site.z);
    ring.name = `nh_site_ring_${site.id}`;
    root.add(ring);
  }

  // Instanced procedural fallback meshes for containers, barriers, and crates
  const containerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: metalTex,
      roughness: 0.65,
      metalness: 0.45,
    }),
  );
  const barrierMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b929e,
      map: concreteTex,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const crateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      map: crateTex,
      roughness: 0.58,
      metalness: 0.38,
    }),
  );

  const containerInstanced = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(BASE_CONTAINER.w, BASE_CONTAINER.h, BASE_CONTAINER.d)),
    containerMat,
    CONTAINERS.length,
  );
  containerInstanced.name = 'nh_containers_instanced';
  populateInstanced(containerInstanced, CONTAINERS, BASE_CONTAINER.h * 0.5, true);
  root.add(containerInstanced);

  const barrierInstanced = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(BASE_BARRIER.w, BASE_BARRIER.h, BASE_BARRIER.d)),
    barrierMat,
    BARRIERS.length,
  );
  barrierInstanced.name = 'nh_barriers_instanced';
  populateInstanced(barrierInstanced, BARRIERS, BASE_BARRIER.h * 0.5, false);
  root.add(barrierInstanced);

  const crateInstanced = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(BASE_CRATE.w, BASE_CRATE.h, BASE_CRATE.d)),
    crateMat,
    CRATES.length,
  );
  crateInstanced.name = 'nh_crates_instanced';
  populateInstanced(crateInstanced, CRATES, BASE_CRATE.h * 0.5, false);
  root.add(crateInstanced);

  // Night lighting: cool moonlight + 4 bounded warm harbor lamps
  const hemi = new THREE.HemisphereLight(0x6b8ec4, 0x1c2533, 0.72);
  root.add(hemi);

  const moonLight = new THREE.DirectionalLight(0x9ec0f5, 0.95);
  moonLight.position.set(-28, 42, -22);
  moonLight.castShadow = Boolean(options.enableShadows);
  root.add(moonLight);

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 1, 6));
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.6, metalness: 0.7 }));
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.24, 8, 6));
  const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd28a }));

  const lamps: THREE.PointLight[] = [];
  for (const l of LAMPS) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.scale.set(1, l.y, 1);
    pole.position.set(l.x, l.y * 0.5, l.z);
    root.add(pole);

    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(l.x, l.y, l.z);
    root.add(bulb);

    const light = new THREE.PointLight(l.color, l.intensity, l.distance, 1.6);
    light.position.set(l.x, l.y - 0.35, l.z);
    root.add(light);
    lamps.push(light);
  }

  // Optional async GLB enhancement (keeps procedural fallback silently on any failure)
  const glbLoaded = (async () => {
    if (!loadGlb || typeof window === 'undefined') {
      return { containers: false, barriers: false, crates: false };
    }
    const [cAsset, bAsset, crAsset] = await Promise.all([
      tryLoadFirstGlbMesh(`${base}${NIGHT_HARBOR_ASSETS.models.container}`),
      tryLoadFirstGlbMesh(`${base}${NIGHT_HARBOR_ASSETS.models.barrier}`),
      tryLoadFirstGlbMesh(`${base}${NIGHT_HARBOR_ASSETS.models.crate}`),
    ]);
    if (cAsset) {
      containerInstanced.geometry = cAsset.geometry;
      containerInstanced.material = cAsset.material;
    }
    if (bAsset) {
      barrierInstanced.geometry = bAsset.geometry;
      barrierInstanced.material = bAsset.material;
    }
    if (crAsset) {
      crateInstanced.geometry = crAsset.geometry;
      crateInstanced.material = crAsset.material;
    }
    return {
      containers: Boolean(cAsset),
      barriers: Boolean(bAsset),
      crates: Boolean(crAsset),
    };
  })();

  const dispose = () => {
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
    for (const t of disposableTex) t.dispose();
  };

  return {
    root,
    containerInstanced,
    barrierInstanced,
    crateInstanced,
    lamps,
    moonLight,
    dispose,
    glbLoaded,
  };
}
