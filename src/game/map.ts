import { ArenaMapData, FPS_CONSTANTS, MapId, RampDef, SolidBox, SpawnPoint, WaypointNode } from './types';

function box(
  id: string,
  cx: number,
  cz: number,
  w: number,
  d: number,
  minY: number,
  h: number,
  kind: SolidBox['kind'],
  color?: number,
  blocksBullets = true,
): SolidBox {
  return {
    id,
    minX: cx - w * 0.5,
    maxX: cx + w * 0.5,
    minY,
    maxY: minY + h,
    minZ: cz - d * 0.5,
    maxZ: cz + d * 0.5,
    kind,
    color,
    blocksBullets,
  };
}

export const MAP_LIST: { id: MapId; nameFa: string; descFa: string; accent: string }[] = [
  { id: 'harbor', nameFa: 'اسکله آفتاب', descFa: 'محوطه ساحلی، پل مرکزی و کانتینرهای رنگی', accent: '#4FC3F7' },
  { id: 'desert', nameFa: 'بازار شن', descFa: 'کوچه‌های سنگی، طاق‌های آفتابی و خط اسنایپ', accent: '#F4A261' },
  { id: 'industrial', nameFa: 'انبار فولاد', descFa: 'سکوهای فلزی، سیلوی انبار و درگیری نزدیک', accent: '#90A4AE' },
];

export function buildArenaMap(mapId: MapId = 'harbor'): ArenaMapData {
  if (mapId === 'desert') return buildDesertMap();
  if (mapId === 'industrial') return buildIndustrialMap();
  return buildHarborMap();
}

function buildHarborMap(): ArenaMapData {
  const S = FPS_CONSTANTS.MAP_HALF_SIZE; // 34
  const solids: SolidBox[] = [
    box('wall-n', 0, -S - 0.8, S * 2 + 3.2, 1.6, 0, 4.2, 'wall', 0xd8c39b),
    box('wall-s', 0, S + 0.8, S * 2 + 3.2, 1.6, 0, 4.2, 'wall', 0xd8c39b),
    box('wall-w', -S - 0.8, 0, 1.6, S * 2 + 3.2, 0, 4.2, 'wall', 0xd8c39b),
    box('wall-e', S + 0.8, 0, 1.6, S * 2 + 3.2, 0, 4.2, 'wall', 0xd8c39b),

    box('center-bridge', 0, 0, 11.5, 6.2, 2.7, 0.5, 'bridge', 0x2e8b99),
    box('bridge-pil-nw', -5.1, -2.5, 0.9, 0.9, 0, 2.7, 'wall', 0x3b4252),
    box('bridge-pil-ne', 5.1, -2.5, 0.9, 0.9, 0, 2.7, 'wall', 0x3b4252),
    box('bridge-pil-sw', -5.1, 2.5, 0.9, 0.9, 0, 2.7, 'wall', 0x3b4252),
    box('bridge-pil-se', 5.1, 2.5, 0.9, 0.9, 0, 2.7, 'wall', 0x3b4252),
    box('bridge-cov-n', 0, -2.75, 5.2, 0.55, 3.2, 1.0, 'crate', 0xffd13b),
    box('bridge-cov-s', 0, 2.75, 5.2, 0.55, 3.2, 1.0, 'crate', 0xffd13b),

    box('bldg-w-roof', -21, 0, 9.5, 13.5, 3.1, 0.5, 'building', 0xf6b93b),
    box('bldg-w-back', -25.4, 0, 0.8, 13.5, 0, 3.1, 'building', 0xfff1c1),
    box('bldg-w-n', -21, -6.4, 9.5, 0.8, 0, 3.1, 'building', 0xfff1c1),
    box('bldg-w-s', -21, 6.4, 9.5, 0.8, 0, 3.1, 'building', 0xfff1c1),
    box('bldg-w-fn', -16.6, -4.6, 0.8, 3.2, 0, 3.1, 'building', 0xffcb47),
    box('bldg-w-fs', -16.6, 4.6, 0.8, 3.2, 0, 3.1, 'building', 0xffcb47),
    box('bldg-w-parapet', -16.6, 0, 0.55, 6.4, 3.6, 0.95, 'building', 0xff7043),

    box('bldg-e-roof', 21, 0, 9.5, 13.5, 3.1, 0.5, 'building', 0x2ec4b6),
    box('bldg-e-back', 25.4, 0, 0.8, 13.5, 0, 3.1, 'building', 0xd6f6f2),
    box('bldg-e-n', 21, -6.4, 9.5, 0.8, 0, 3.1, 'building', 0xd6f6f2),
    box('bldg-e-s', 21, 6.4, 9.5, 0.8, 0, 3.1, 'building', 0xd6f6f2),
    box('bldg-e-fn', 16.6, -4.6, 0.8, 3.2, 0, 3.1, 'building', 0x3ad1c3),
    box('bldg-e-fs', 16.6, 4.6, 0.8, 3.2, 0, 3.1, 'building', 0x3ad1c3),
    box('bldg-e-parapet', 16.6, 0, 0.55, 6.4, 3.6, 0.95, 'building', 0xffd13b),

    box('cont-nw-1', -12.5, -17.5, 8.2, 3.2, 0, 2.8, 'container', 0xe55039),
    box('cont-ne-1', 12.5, -17.5, 8.2, 3.2, 0, 2.8, 'container', 0x0984e3),
    box('cont-sw-1', -12.5, 17.5, 8.2, 3.2, 0, 2.8, 'container', 0x0984e3),
    box('cont-se-1', 12.5, 17.5, 8.2, 3.2, 0, 2.8, 'container', 0xe55039),

    box('cont-n-mid', 0, -24.5, 7.6, 3.0, 0, 2.8, 'container', 0xf39c12),
    box('cont-s-mid', 0, 24.5, 7.6, 3.0, 0, 2.8, 'container', 0x2ecc71),
    box('cont-n-stack', 0, -24.5, 7.4, 2.8, 2.8, 2.6, 'container', 0xff5252),

    box('cont-nw-2', -24, -22, 3.2, 7.4, 0, 2.8, 'container', 0x2ec4b6),
    box('cont-se-2', 24, 22, 3.2, 7.4, 0, 2.8, 'container', 0x2ec4b6),
    box('cont-ne-2', 24, -22, 7.2, 3.2, 0, 2.8, 'container', 0xff7043),
    box('cont-sw-2', -24, 22, 7.2, 3.2, 0, 2.8, 'container', 0xff7043),

    box('crate-c1', -9.2, 0, 1.8, 1.8, 0, 1.45, 'crate', 0xf28b30),
    box('crate-c2', 9.2, 0, 1.8, 1.8, 0, 1.45, 'crate', 0xf28b30),
    box('crate-nw', -8.0, -10.5, 1.9, 1.9, 0, 1.45, 'crate', 0xf28b30),
    box('crate-ne', 8.0, -10.5, 1.9, 1.9, 0, 1.45, 'crate', 0xf28b30),
    box('crate-sw', -8.0, 10.5, 1.9, 1.9, 0, 1.45, 'crate', 0xf28b30),
    box('crate-se', 8.0, 10.5, 1.9, 1.9, 0, 1.45, 'crate', 0xf28b30),
    box('crate-s-mid2', 5.2, 21.0, 1.8, 1.8, 0, 1.35, 'crate', 0xf28b30),
    box('crate-n-mid2', -5.2, -21.0, 1.8, 1.8, 0, 1.35, 'crate', 0xf28b30),
  ];

  const ramps: RampDef[] = [
    { id: 'ramp-center-n', minX: -2.2, maxX: 2.2, minZ: -9.8, maxZ: -3.0, axis: 'z', yLow: 0, yHigh: 3.2, lowSide: 'min' },
    { id: 'ramp-center-s', minX: -2.2, maxX: 2.2, minZ: 3.0, maxZ: 9.8, axis: 'z', yLow: 0, yHigh: 3.2, lowSide: 'max' },
    { id: 'ramp-bldg-w', minX: -22.6, maxX: -18.8, minZ: 6.7, maxZ: 14.5, axis: 'z', yLow: 0, yHigh: 3.6, lowSide: 'max' },
    { id: 'ramp-bldg-e', minX: 18.8, maxX: 22.6, minZ: -14.5, maxZ: -6.7, axis: 'z', yLow: 0, yHigh: 3.6, lowSide: 'min' },
  ];

  const blueSpawns: SpawnPoint[] = [
    { x: 0, y: 0, z: 19.5, yaw: 0 },
    { x: -6, y: 0, z: 27.5, yaw: 0 },
    { x: 6, y: 0, z: 27.5, yaw: 0 },
    { x: -12.5, y: 0, z: 27.5, yaw: 0 },
    { x: 12.5, y: 0, z: 27.5, yaw: 0 },
  ];
  const redSpawns: SpawnPoint[] = [
    { x: 0, y: 0, z: -19.5, yaw: Math.PI },
    { x: -6, y: 0, z: -27.5, yaw: Math.PI },
    { x: 6, y: 0, z: -27.5, yaw: Math.PI },
    { x: 12.5, y: 0, z: -27.5, yaw: Math.PI },
    { x: -12.5, y: 0, z: -27.5, yaw: Math.PI },
  ];

  const waypoints: WaypointNode[] = [
    { id: 0, x: 0, y: 3.2, z: 0, neighbors: [1, 2] },
    { id: 1, x: 0, y: 0, z: -11.5, neighbors: [0, 3, 4, 9] },
    { id: 2, x: 0, y: 0, z: 11.5, neighbors: [0, 5, 6, 10] },
    { id: 3, x: -12, y: 0, z: -11.5, neighbors: [1, 7, 11, 13] },
    { id: 4, x: 12, y: 0, z: -11.5, neighbors: [1, 8, 12, 14] },
    { id: 5, x: -12, y: 0, z: 11.5, neighbors: [2, 7, 11, 15] },
    { id: 6, x: 12, y: 0, z: 11.5, neighbors: [2, 8, 12, 16] },
    { id: 7, x: -12, y: 0, z: 0, neighbors: [3, 5, 11] },
    { id: 8, x: 12, y: 0, z: 0, neighbors: [4, 6, 12] },
    { id: 9, x: 0, y: 0, z: -20.5, neighbors: [1, 13, 14] },
    { id: 10, x: 0, y: 0, z: 20.5, neighbors: [2, 15, 16] },
    { id: 11, x: -20.8, y: 0, z: 0, neighbors: [7, 3, 5] },
    { id: 12, x: 20.8, y: 0, z: 0, neighbors: [8, 4, 6] },
    { id: 13, x: -18, y: 0, z: -26, neighbors: [3, 9] },
    { id: 14, x: 18, y: 0, z: -26, neighbors: [4, 9] },
    { id: 15, x: -18, y: 0, z: 26, neighbors: [5, 10] },
    { id: 16, x: 18, y: 0, z: 26, neighbors: [6, 10] },
  ];

  return {
    id: 'harbor',
    halfSize: S,
    nameFa: 'اسکله آفتاب',
    palette: {
      skyTop: 0x1e96fc,
      skyMid: 0x72d6ff,
      skyHorizon: 0xfff1c1,
      fogColor: 0xade8ff,
      waterOrOuterColor: 0x2ec4e6,
      floorTint: 0xffffff,
      wallColor: 0xd8c39b,
      buildingA: 0xf6b93b,
      buildingB: 0x2ec4b6,
      sunColor: 0xfff4d4,
      hemiSky: 0xc2f0ff,
      hemiGround: 0xe0ba73,
    },
    solids,
    ramps,
    spawns: [...blueSpawns, ...redSpawns],
    blueSpawns,
    redSpawns,
    bombSite: { id: 'A', labelFa: 'A', x: -13.2, y: 0, z: 0, radius: 3.2 },
    bombSites: [
      { id: 'A', labelFa: 'A', x: -13.2, y: 0, z: 0, radius: 3.2 },
      { id: 'B', labelFa: 'B', x: 13.2, y: 0, z: 0, radius: 3.2 },
    ],
    waypoints,
    propSpots: [
      { x: -16.9, y: 0, z: -17.5, kind: 'barrel', rot: 0, scale: 1.0 },
      { x: 16.9, y: 0, z: 17.5, kind: 'barrel', rot: 0.5, scale: 1.05 },
      { x: -4.2, y: 0, z: -24.8, kind: 'barrel', rot: 0.8, scale: 1.0 },
      { x: 4.3, y: 0, z: 24.4, kind: 'barrel', rot: 1.6, scale: 0.98 },
      { x: -3.0, y: 0, z: -9.6, kind: 'cone', rot: 0, scale: 1.0 },
      { x: 3.0, y: 0, z: -9.6, kind: 'cone', rot: 0, scale: 1.0 },
      { x: -3.0, y: 0, z: 9.6, kind: 'cone', rot: 0, scale: 1.0 },
      { x: 3.0, y: 0, z: 9.6, kind: 'cone', rot: 0, scale: 1.0 },
      { x: -32, y: 0, z: -32, kind: 'bollard', rot: 0, scale: 1.0 },
      { x: -12, y: 0, z: -32, kind: 'bollard', rot: 0, scale: 1.0 },
      { x: 12, y: 0, z: -32, kind: 'bollard', rot: 0, scale: 1.0 },
      { x: 32, y: 0, z: -32, kind: 'bollard', rot: 0, scale: 1.0 },
      { x: -32, y: 0, z: 32, kind: 'bollard', rot: 0, scale: 1.0 },
      { x: 32, y: 0, z: 32, kind: 'bollard', rot: 0, scale: 1.0 },
      { x: -31.8, y: 0, z: -28.0, kind: 'bush', rot: 0.4, scale: 1.15 },
      { x: 31.8, y: 0, z: 28.0, kind: 'bush', rot: 2.1, scale: 1.12 },
    ],
  };
}

function buildDesertMap(): ArenaMapData {
  const S = FPS_CONSTANTS.MAP_HALF_SIZE;
  const solids: SolidBox[] = [
    box('dw-n', 0, -S - 0.8, S * 2 + 3.2, 1.6, 0, 5.2, 'wall', 0xd6ad72),
    box('dw-s', 0, S + 0.8, S * 2 + 3.2, 1.6, 0, 5.2, 'wall', 0xd6ad72),
    box('dw-w', -S - 0.8, 0, 1.6, S * 2 + 3.2, 0, 5.2, 'wall', 0xd6ad72),
    box('dw-e', S + 0.8, 0, 1.6, S * 2 + 3.2, 0, 5.2, 'wall', 0xd6ad72),

    // Long sniper mid doors (classic sandstone feel)
    box('mid-door-w', -6.8, 0, 7.6, 2.2, 0, 4.4, 'building', 0xe6be8a),
    box('mid-door-e', 6.8, 0, 7.6, 2.2, 0, 4.4, 'building', 0xe6be8a),
    box('mid-arch-top', 0, 0, 6.2, 2.2, 3.2, 1.3, 'building', 0xd4a373),

    // West sandstone bazaar court
    box('bz-w-plat', -21.5, -5, 9.0, 16.0, 2.6, 0.5, 'building', 0xe9c46a),
    box('bz-w-wall', -26, -5, 0.9, 16.0, 0, 4.2, 'building', 0xf4a261),
    box('bz-w-cov', -17.2, -2, 0.7, 5.2, 0, 1.5, 'wall', 0xd4a373),

    // East sniper balcony
    box('bz-e-plat', 21.5, 5, 9.0, 16.0, 2.6, 0.5, 'building', 0xe9c46a),
    box('bz-e-wall', 26, 5, 0.9, 16.0, 0, 4.2, 'building', 0xc98a5b),
    box('bz-e-cov', 17.2, 2, 0.7, 5.2, 0, 1.5, 'wall', 0xd4a373),

    // Market cover walls & crates
    box('d-box-1', -11, -15, 6.8, 2.4, 0, 2.4, 'wall', 0xe0b57c),
    box('d-box-2', 11, -15, 6.8, 2.4, 0, 2.4, 'wall', 0xe0b57c),
    box('d-box-3', -11, 15, 6.8, 2.4, 0, 2.4, 'wall', 0xe0b57c),
    box('d-box-4', 11, 15, 6.8, 2.4, 0, 2.4, 'wall', 0xe0b57c),

    box('dc-1', -3.5, 9.5, 2.0, 2.0, 0, 1.5, 'crate', 0xe69a49),
    box('dc-2', 3.5, -9.5, 2.0, 2.0, 0, 1.5, 'crate', 0xe69a49),
    box('dc-3', 0, 19, 4.8, 2.0, 0, 1.4, 'crate', 0xe69a49),
    box('dc-4', 0, -19, 4.8, 2.0, 0, 1.4, 'crate', 0xe69a49),
    box('dc-5', -13.5, 6, 2.0, 2.0, 0, 1.4, 'crate', 0xe69a49),
    box('dc-6', 13.5, -6, 2.0, 2.0, 0, 1.4, 'crate', 0xe69a49),
  ];

  const ramps: RampDef[] = [
    { id: 'dr-w', minX: -23.2, maxX: -19.2, minZ: 3.0, maxZ: 10.2, axis: 'z', yLow: 0, yHigh: 3.1, lowSide: 'max' },
    { id: 'dr-e', minX: 19.2, maxX: 23.2, minZ: -10.2, maxZ: -3.0, axis: 'z', yLow: 0, yHigh: 3.1, lowSide: 'min' },
  ];

  const blueSpawns: SpawnPoint[] = [
    { x: 0, y: 0, z: 26, yaw: 0 },
    { x: -6, y: 0, z: 27, yaw: 0 },
    { x: 6, y: 0, z: 27, yaw: 0 },
    { x: -13, y: 0, z: 24, yaw: 0 },
    { x: 13, y: 0, z: 24, yaw: 0 },
  ];
  const redSpawns: SpawnPoint[] = [
    { x: 0, y: 0, z: -26, yaw: Math.PI },
    { x: -6, y: 0, z: -27, yaw: Math.PI },
    { x: 6, y: 0, z: -27, yaw: Math.PI },
    { x: 13, y: 0, z: -24, yaw: Math.PI },
    { x: -13, y: 0, z: -24, yaw: Math.PI },
  ];

  const waypoints: WaypointNode[] = [
    { id: 0, x: 0, y: 0, z: 0, neighbors: [1, 2] },
    { id: 1, x: 0, y: 0, z: -12, neighbors: [0, 3, 4] },
    { id: 2, x: 0, y: 0, z: 12, neighbors: [0, 5, 6] },
    { id: 3, x: -13, y: 0, z: -9, neighbors: [1, 5, 7] },
    { id: 4, x: 13, y: 0, z: -9, neighbors: [1, 6, 8] },
    { id: 5, x: -13, y: 0, z: 9, neighbors: [2, 3, 7] },
    { id: 6, x: 13, y: 0, z: 9, neighbors: [2, 4, 8] },
    { id: 7, x: -20.5, y: 0, z: 14, neighbors: [3, 5] },
    { id: 8, x: 20.5, y: 0, z: -14, neighbors: [4, 6] },
  ];

  return {
    id: 'desert',
    halfSize: S,
    nameFa: 'بازار شن',
    palette: {
      skyTop: 0x3fa0f0,
      skyMid: 0xaad8ff,
      skyHorizon: 0xffe8b6,
      fogColor: 0xf4deb8,
      waterOrOuterColor: 0xd9b37c,
      floorTint: 0xffe6bd,
      wallColor: 0xd6ad72,
      buildingA: 0xf4a261,
      buildingB: 0xe9c46a,
      sunColor: 0xffe8b8,
      hemiSky: 0xdaf0ff,
      hemiGround: 0xd9a05b,
    },
    solids,
    ramps,
    spawns: [...blueSpawns, ...redSpawns],
    blueSpawns,
    redSpawns,
    bombSite: { id: 'A', labelFa: 'A', x: -13.5, y: 0, z: -3.5, radius: 3.2 },
    bombSites: [
      { id: 'A', labelFa: 'A', x: -13.5, y: 0, z: -3.5, radius: 3.2 },
      { id: 'B', labelFa: 'B', x: 13.5, y: 0, z: 3.5, radius: 3.2 },
    ],
    waypoints,
    propSpots: [
      { x: -15.5, y: 0, z: -15, kind: 'barrel', rot: 0.4, scale: 1.0 },
      { x: 15.5, y: 0, z: 15, kind: 'barrel', rot: 1.0, scale: 1.0 },
      { x: -24, y: 0, z: 12, kind: 'cone', rot: 0, scale: 1.0 },
      { x: 24, y: 0, z: -12, kind: 'cone', rot: 0, scale: 1.0 },
      { x: -31, y: 0, z: -20, kind: 'bush', rot: 0.3, scale: 1.0 },
      { x: 31, y: 0, z: 20, kind: 'bush', rot: 1.4, scale: 1.0 },
    ],
  };
}

function buildIndustrialMap(): ArenaMapData {
  const S = FPS_CONSTANTS.MAP_HALF_SIZE;
  const solids: SolidBox[] = [
    box('iw-n', 0, -S - 0.8, S * 2 + 3.2, 1.6, 0, 5.0, 'wall', 0x708090),
    box('iw-s', 0, S + 0.8, S * 2 + 3.2, 1.6, 0, 5.0, 'wall', 0x708090),
    box('iw-w', -S - 0.8, 0, 1.6, S * 2 + 3.2, 0, 5.0, 'wall', 0x708090),
    box('iw-e', S + 0.8, 0, 1.6, S * 2 + 3.2, 0, 5.0, 'wall', 0x708090),

    // Cross catwalk platform at Y = 3.0
    box('catwalk-x', 0, 0, 32, 4.6, 2.6, 0.45, 'bridge', 0x455a64),
    box('cw-p1', -12, -1.8, 0.8, 0.8, 0, 2.6, 'wall', 0x263238),
    box('cw-p2', -12, 1.8, 0.8, 0.8, 0, 2.6, 'wall', 0x263238),
    box('cw-p3', 12, -1.8, 0.8, 0.8, 0, 2.6, 'wall', 0x263238),
    box('cw-p4', 12, 1.8, 0.8, 0.8, 0, 2.6, 'wall', 0x263238),

    // Heavy containers forming tight CQB lanes
    box('ic-1', -10, -14, 9.5, 3.2, 0, 3.0, 'container', 0x2c3e50),
    box('ic-2', 10, -14, 9.5, 3.2, 0, 3.0, 'container', 0xc0392b),
    box('ic-3', -10, 14, 9.5, 3.2, 0, 3.0, 'container', 0x1e8449),
    box('ic-4', 10, 14, 9.5, 3.2, 0, 3.0, 'container', 0x2c3e50),

    box('ic-5', -22, -14, 3.2, 9.2, 0, 3.0, 'container', 0xd68910),
    box('ic-6', 22, 14, 3.2, 9.2, 0, 3.0, 'container', 0x2471a3),

    box('ikr-1', 0, -9, 2.4, 2.4, 0, 1.5, 'crate', 0xe67e22),
    box('ikr-2', 0, 9, 2.4, 2.4, 0, 1.5, 'crate', 0xe67e22),
    box('ikr-3', -18, 0, 2.0, 2.0, 0, 1.5, 'crate', 0xe67e22),
    box('ikr-4', 18, 0, 2.0, 2.0, 0, 1.5, 'crate', 0xe67e22),
  ];

  const ramps: RampDef[] = [
    { id: 'ir-w', minX: -22.5, maxX: -16.0, minZ: -2.0, maxZ: 2.0, axis: 'x', yLow: 0, yHigh: 3.05, lowSide: 'min' },
    { id: 'ir-e', minX: 16.0, maxX: 22.5, minZ: -2.0, maxZ: 2.0, axis: 'x', yLow: 0, yHigh: 3.05, lowSide: 'max' },
  ];

  const blueSpawns: SpawnPoint[] = [
    { x: 0, y: 0, z: 25, yaw: 0 },
    { x: -8, y: 0, z: 26, yaw: 0 },
    { x: 8, y: 0, z: 26, yaw: 0 },
    { x: -16, y: 0, z: 24, yaw: 0 },
    { x: 16, y: 0, z: 24, yaw: 0 },
  ];
  const redSpawns: SpawnPoint[] = [
    { x: 0, y: 0, z: -25, yaw: Math.PI },
    { x: -8, y: 0, z: -26, yaw: Math.PI },
    { x: 8, y: 0, z: -26, yaw: Math.PI },
    { x: 16, y: 0, z: -24, yaw: Math.PI },
    { x: -16, y: 0, z: -24, yaw: Math.PI },
  ];

  const waypoints: WaypointNode[] = [
    { id: 0, x: 0, y: 0, z: 0, neighbors: [1, 2, 3, 4] },
    { id: 1, x: 0, y: 0, z: -18, neighbors: [0, 5, 6] },
    { id: 2, x: 0, y: 0, z: 18, neighbors: [0, 7, 8] },
    { id: 3, x: -16, y: 0, z: 0, neighbors: [0, 5, 7] },
    { id: 4, x: 16, y: 0, z: 0, neighbors: [0, 6, 8] },
    { id: 5, x: -15, y: 0, z: -20, neighbors: [1, 3] },
    { id: 6, x: 15, y: 0, z: -20, neighbors: [1, 4] },
    { id: 7, x: -15, y: 0, z: 20, neighbors: [2, 3] },
    { id: 8, x: 15, y: 0, z: 20, neighbors: [2, 4] },
  ];

  return {
    id: 'industrial',
    halfSize: S,
    nameFa: 'انبار فولاد',
    palette: {
      skyTop: 0x37474f,
      skyMid: 0x78909c,
      skyHorizon: 0xcfd8dc,
      fogColor: 0xb0bec5,
      waterOrOuterColor: 0x455a64,
      floorTint: 0xcfd8dc,
      wallColor: 0x607d8b,
      buildingA: 0x455a64,
      buildingB: 0x78909c,
      sunColor: 0xf5f5f5,
      hemiSky: 0xd9e8f5,
      hemiGround: 0x6b7780,
    },
    solids,
    ramps,
    spawns: [...blueSpawns, ...redSpawns],
    blueSpawns,
    redSpawns,
    bombSite: { id: 'A', labelFa: 'A', x: -12.5, y: 0, z: -7.5, radius: 3.2 },
    bombSites: [
      { id: 'A', labelFa: 'A', x: -12.5, y: 0, z: -7.5, radius: 3.2 },
      { id: 'B', labelFa: 'B', x: 12.5, y: 0, z: 7.5, radius: 3.2 },
    ],
    waypoints,
    propSpots: [
      { x: -14.8, y: 0, z: -14, kind: 'barrel', rot: 0.2, scale: 1.0 },
      { x: 14.8, y: 0, z: 14, kind: 'barrel', rot: 1.3, scale: 1.0 },
      { x: -14.8, y: 0, z: 14, kind: 'cone', rot: 0, scale: 1.0 },
      { x: 14.8, y: 0, z: -14, kind: 'cone', rot: 0, scale: 1.0 },
      { x: -28, y: 0, z: 0, kind: 'bollard', rot: 0, scale: 1.0 },
      { x: 28, y: 0, z: 0, kind: 'bollard', rot: 0, scale: 1.0 },
    ],
  };
}
