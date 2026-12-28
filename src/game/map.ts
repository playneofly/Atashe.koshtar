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
  { id: 'nightport', nameFa: 'بندر شبانه', descFa: 'بندر مهتابی بزرگ، عرشه کشتی، انبار کالا، تونل جانبی و پل جرثقیل مرکزی', accent: '#38BDF8' },
  { id: 'karvansara', nameFa: 'کاروانسرا', descFa: 'کاروانسرای کویری با حیاط طبقاتی، بازار ادویه، آب‌انبار ویران و تونل قنات', accent: '#E8A848' },
  { id: 'harbor', nameFa: 'اسکله آفتاب', descFa: 'محوطه ساحلی، پل مرکزی و کانتینرهای رنگی', accent: '#4FC3F7' },
  { id: 'desert', nameFa: 'بازار شن', descFa: 'کوچه‌های سنگی، طاق‌های آفتابی و خط اسنایپ', accent: '#F4A261' },
  { id: 'industrial', nameFa: 'انبار فولاد', descFa: 'سکوهای فلزی، سیلوی انبار و درگیری نزدیک', accent: '#90A4AE' },
];

export function buildArenaMap(mapId: MapId = 'harbor'): ArenaMapData {
  if (mapId === 'nightport') return buildNightPortMap();
  if (mapId === 'karvansara') return buildKarvansaraMap();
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

function groundSlab(id: string, minX: number, maxX: number, minZ: number, maxZ: number, minY = -0.8, maxY = 2.6): SolidBox {
  return {
    id,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    kind: 'ground',
    color: 0xd9b37c,
    blocksBullets: true,
    hiddenVisual: true,
  };
}

function solidSpan(
  id: string,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  kind: SolidBox['kind'],
  color: number,
  hiddenVisual = true,
): SolidBox {
  return {
    id,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    kind,
    color,
    blocksBullets: true,
    hiddenVisual,
  };
}

function buildKarvansaraMap(): ArenaMapData {
  const S = 36;
  const G = 2.6; // Main desert ground terrace elevation (Site B Reservoir & Qanat floor are sunken at y = 0.0)

  const solids: SolidBox[] = [
    // Outer desert fortress perimeter walls (rendered seamlessly with battlements in karvansaraVisuals)
    solidSpan('kv-wall-n', -(S + 1.6), S + 1.6, -0.8, 8.4, -S - 1.6, -S, 'wall', 0xc99c62),
    solidSpan('kv-wall-s', -(S + 1.6), S + 1.6, -0.8, 8.4, S, S + 1.6, 'wall', 0xc99c62),
    solidSpan('kv-wall-w', -S - 1.6, -S, -0.8, 8.4, -(S + 1.6), S + 1.6, 'wall', 0xc99c62),
    solidSpan('kv-wall-e', S, S + 1.6, -0.8, 8.4, -(S + 1.6), S + 1.6, 'wall', 0xc99c62),

    // Watertight ground terrace slabs at y = 2.6 around the sunken Site B Reservoir & Qanat Tunnel (y = 0.0)
    groundSlab('kv-gnd-east', -11.5, S, -S, S),
    groundSlab('kv-gnd-farwest', -S, -29.0, -S, S),
    groundSlab('kv-gnd-nw', -29.0, -11.5, -S, -19.0),
    groundSlab('kv-gnd-nw-l', -29.0, -24.5, -19.0, -12.0),
    groundSlab('kv-gnd-nw-r', -20.5, -11.5, -19.0, -12.0),
    groundSlab('kv-gnd-b-northcol', -15.5, -11.5, -12.0, -3.2),
    groundSlab('kv-gnd-b-pier', -15.5, -11.5, 0.8, 2.0),
    // Underground Qanat ceiling slabs (y = 2.25 .. 2.6 -> 2.25m clear headroom below, walkable at 2.6m above)
    groundSlab('kv-qanat-turn-ceil', -15.5, -11.5, 2.0, 6.0, 2.25, G),
    groundSlab('kv-qanat-ceil', -15.5, -11.5, 6.0, 19.0, 2.25, G),
    groundSlab('kv-gnd-sw-mid', -29.0, -15.5, 6.0, 19.0),
    groundSlab('kv-gnd-sw-ramp-l', -29.0, -15.5, 19.0, 26.5),
    groundSlab('kv-gnd-sw-base', -29.0, -11.5, 26.5, S),

    // Central Caravanserai Courtyard walls with 4 wide arched entrances (N/S/E/W)
    solidSpan('kv-cy-n-w', -11.5, -2.2, G, 6.0, -11.5, -9.8, 'building', 0xd6aa70),
    solidSpan('kv-cy-n-e', 2.2, 11.5, G, 6.0, -11.5, -9.8, 'building', 0xd6aa70),
    solidSpan('kv-cy-n-arch', -2.2, 2.2, 5.4, 6.0, -11.5, -9.8, 'building', 0x2e8b99),

    solidSpan('kv-cy-s-w', -11.5, -2.2, G, 6.0, 9.8, 11.5, 'building', 0xd6aa70),
    solidSpan('kv-cy-s-e', 2.2, 11.5, G, 6.0, 9.8, 11.5, 'building', 0xd6aa70),
    solidSpan('kv-cy-s-arch', -2.2, 2.2, 5.4, 6.0, 9.8, 11.5, 'building', 0x2e8b99),

    solidSpan('kv-cy-w-n', -11.5, -9.8, G, 6.0, -9.8, -2.2, 'building', 0xd6aa70),
    solidSpan('kv-cy-w-s', -11.5, -9.8, G, 6.0, 2.2, 9.8, 'building', 0xd6aa70),
    solidSpan('kv-cy-w-arch', -11.5, -9.8, 5.4, 6.0, -2.2, 2.2, 'building', 0x2e8b99),

    solidSpan('kv-cy-e-n', 9.8, 11.5, G, 6.0, -9.8, -2.2, 'building', 0xd6aa70),
    solidSpan('kv-cy-e-s', 9.8, 11.5, G, 6.0, 2.2, 9.8, 'building', 0xd6aa70),
    solidSpan('kv-cy-e-arch', 9.8, 11.5, 5.4, 6.0, -2.2, 2.2, 'building', 0x2e8b99),

    // Walkable Courtyard Roof Ring at y = 6.2 (with corner stair landings)
    solidSpan('kv-roof-n', -11.5, 11.5, 5.8, 6.2, -11.5, -6.8, 'bridge', 0xc99c62),
    solidSpan('kv-roof-s', -11.5, 11.5, 5.8, 6.2, 6.8, 11.5, 'bridge', 0xc99c62),
    solidSpan('kv-roof-w', -11.5, -6.8, 5.8, 6.2, -6.8, 6.8, 'bridge', 0xc99c62),
    solidSpan('kv-roof-e', 6.8, 11.5, 5.8, 6.2, -6.8, 6.8, 'bridge', 0xc99c62),
    solidSpan('kv-roof-land-nw', -14.2, -11.5, 5.8, 6.2, -9.8, -6.8, 'bridge', 0xc99c62),
    solidSpan('kv-roof-land-se', 11.5, 14.2, 5.8, 6.2, 6.8, 9.8, 'bridge', 0xc99c62),
    // Roof tactical parapet cover segments (waist-high)
    solidSpan('kv-roof-par-n', -5.2, 5.2, 6.2, 7.15, -7.25, -6.8, 'crate', 0xb6864c),
    solidSpan('kv-roof-par-s', -5.2, 5.2, 6.2, 7.15, 6.8, 7.25, 'crate', 0xb6864c),
    solidSpan('kv-roof-par-w', -7.25, -6.8, 6.2, 7.15, -4.5, 4.5, 'crate', 0xb6864c),
    solidSpan('kv-roof-par-e', 6.8, 7.25, 6.2, 7.15, -4.5, 4.5, 'crate', 0xb6864c),

    // Dry Fountain in Center Courtyard (low step + central dry spire breaking cross-mid spawn lines)
    solidSpan('kv-fountain-rim', -2.8, 2.8, G, G + 0.55, -2.8, 2.8, 'crate', 0x2e8b99),
    solidSpan('kv-fountain-spire', -1.2, 1.2, G + 0.55, 6.2, -1.2, 1.2, 'building', 0xdfba83),

    // North Fortress Gatehouse & Anti-Spawn-LOS Screen Walls (Defenders spawn at Z = -28..-32)
    solidSpan('kv-gate-n-l', -13.5, -6.8, G, 7.8, -26.5, -22.5, 'building', 0xc99c62),
    solidSpan('kv-gate-n-r', 6.8, 13.5, G, 7.8, -26.5, -22.5, 'building', 0xc99c62),
    solidSpan('kv-screen-n', -5.2, 5.2, G, 6.9, -18.6, -16.8, 'building', 0xd6aa70),

    // South Caravan Camp & Anti-Spawn-LOS Screen Wall (Attackers spawn at Z = +28..+32)
    solidSpan('kv-screen-s', -5.2, 5.2, G, 6.9, 16.8, 18.6, 'building', 0xd6aa70),
    solidSpan('kv-camp-w', -22.0, -17.5, G, G + 2.4, 24.5, 27.5, 'crate', 0xa66e38),
    solidSpan('kv-camp-e', 17.5, 22.0, G, G + 2.4, 24.5, 27.5, 'crate', 0xa66e38),
    solidSpan('kv-camp-tent-c', -1.8, 1.8, G, G + 2.2, 23.0, 25.0, 'crate', 0xb85a3a),

    // Site A (East): Spice Bazaar Stalls, Covered Bazaar Alley Walls & Upper Balcony
    solidSpan('kv-alley-w', 14.2, 15.6, G, 5.8, 5.0, 18.5, 'building', 0xd6aa70),
    solidSpan('kv-alley-e', 20.4, 21.8, G, 5.8, 7.0, 18.5, 'building', 0xd6aa70),
    solidSpan('kv-a-stall-nw', 16.5, 19.6, G, G + 2.6, -6.2, -3.4, 'crate', 0xc86432),
    solidSpan('kv-a-stall-se', 23.8, 26.6, G, G + 1.85, 1.8, 4.4, 'crate', 0x2e8b99),
    solidSpan('kv-a-north-cut', 16.0, 25.5, G, 5.8, -11.5, -9.8, 'building', 0xd6aa70),
    // Site A Balcony (walkable at y = 5.4) + parapet
    solidSpan('kv-a-balcony', 27.5, 33.5, 5.0, 5.4, -9.5, -2.5, 'bridge', 0xb6864c),
    solidSpan('kv-a-balc-par', 27.5, 28.1, 5.4, 6.35, -8.8, -3.2, 'crate', 0x2e8b99),

    // Open Dune Road (Far East lane + cover breaking sniper lines)
    solidSpan('kv-dune-rock1', 28.5, 32.5, G, G + 2.2, 12.5, 15.5, 'crate', 0xc2955e),
    solidSpan('kv-dune-rock2', 29.0, 32.2, G, G + 1.9, 1.5, 4.2, 'crate', 0xc2955e),
    solidSpan('kv-dune-wall-n', 27.2, 31.0, G, G + 2.4, -20.5, -18.5, 'wall', 0xc99c62),

    // Site B (West): Ruined Water Reservoir Pillars, Bridge Above & West Terrace Cover
    solidSpan('kv-b-bridge', -29.0, -15.5, 2.28, G, -8.2, -4.8, 'bridge', 0x9b7653),
    solidSpan('kv-b-br-par-n', -27.5, -17.0, G, G + 0.9, -8.2, -7.75, 'crate', 0x2e8b99),
    solidSpan('kv-b-br-par-s1', -27.5, -23.5, G, G + 0.9, -5.25, -4.8, 'crate', 0x2e8b99),
    solidSpan('kv-b-br-par-s2', -20.5, -17.0, G, G + 0.9, -5.25, -4.8, 'crate', 0x2e8b99),

    solidSpan('kv-b-pil-nw', -26.4, -25.1, 0, 4.5, -2.5, -1.2, 'wall', 0xc59a63),
    solidSpan('kv-b-pil-ne', -19.9, -18.6, 0, 4.5, -2.5, -1.2, 'wall', 0xc59a63),
    solidSpan('kv-b-pil-sw', -26.4, -25.1, 0, 4.5, 2.4, 3.7, 'wall', 0xc59a63),
    solidSpan('kv-b-pil-se', -19.9, -18.6, 0, 4.5, 2.4, 3.7, 'wall', 0xc59a63),

    // Outer West flank cover along Reservoir rim
    solidSpan('kv-w-cover1', -34.0, -30.5, G, G + 2.0, -13.5, -11.5, 'crate', 0xc2955e),
    solidSpan('kv-w-cover2', -34.0, -30.5, G, G + 2.0, 7.5, 9.5, 'crate', 0xc2955e),
    solidSpan('kv-nw-arch-blk', -27.5, -25.2, G, 6.2, -23.5, -21.5, 'building', 0xc99c62),
  ];

  const ramps: RampDef[] = [
    // Site B Sunken Reservoir Stairs (2.6 -> 0.0)
    { id: 'kv-ramp-b-n', minX: -24.5, maxX: -20.5, minZ: -19.0, maxZ: -12.0, axis: 'z', yLow: 0, yHigh: G, lowSide: 'max', hiddenVisual: true },
    { id: 'kv-ramp-b-e', minX: -15.5, maxX: -11.5, minZ: -3.2, maxZ: 0.8, axis: 'x', yLow: 0, yHigh: G, lowSide: 'min', hiddenVisual: true },
    // Underground Qanat Entry Ramp (2.6 -> 0.0)
    { id: 'kv-ramp-qanat', minX: -15.5, maxX: -11.5, minZ: 19.0, maxZ: 26.5, axis: 'z', yLow: 0, yHigh: G, lowSide: 'min', hiddenVisual: true },
    // Courtyard Walkable Roof Ring Stairs (2.6 -> 6.2)
    { id: 'kv-ramp-roof-nw', minX: -14.2, maxX: -11.5, minZ: -17.5, maxZ: -9.8, axis: 'z', yLow: G, yHigh: 6.2, lowSide: 'min', hiddenVisual: true },
    { id: 'kv-ramp-roof-se', minX: 11.5, maxX: 14.2, minZ: 9.8, maxZ: 17.5, axis: 'z', yLow: G, yHigh: 6.2, lowSide: 'max', hiddenVisual: true },
    // Site A Spice Bazaar Upper Balcony Stairs (2.6 -> 5.4)
    { id: 'kv-ramp-a-balc', minX: 28.5, maxX: 32.0, minZ: -16.5, maxZ: -9.5, axis: 'z', yLow: G, yHigh: 5.4, lowSide: 'min', hiddenVisual: true },
  ];

  // Round 1 Defenders = Blue -> North Fortress Gate (-Z)
  const blueSpawns: SpawnPoint[] = [
    { x: 0, y: G, z: -29.5, yaw: Math.PI },
    { x: -4.5, y: G, z: -30.5, yaw: Math.PI },
    { x: 4.5, y: G, z: -30.5, yaw: Math.PI },
    { x: -9.0, y: G, z: -29.5, yaw: Math.PI },
    { x: 9.0, y: G, z: -29.5, yaw: Math.PI },
  ];

  // Round 1 Attackers = Red -> South Caravan Camp (+Z)
  const redSpawns: SpawnPoint[] = [
    { x: 0, y: G, z: 29.5, yaw: 0 },
    { x: -4.5, y: G, z: 30.5, yaw: 0 },
    { x: 4.5, y: G, z: 30.5, yaw: 0 },
    { x: 9.0, y: G, z: 29.5, yaw: 0 },
    { x: -9.0, y: G, z: 29.5, yaw: 0 },
  ];

  // Connected multi-level waypoint graph:
  // 0: Courtyard N inner | 1: Courtyard S inner | 2: Courtyard W inner | 3: Courtyard E inner
  // 4: North Fortress Gate (Defender Spawn) | 5: South Caravan Camp (Attacker Spawn)
  // 6: North-West Cut (Defender B rotation) | 7: North-East Cut (Defender A rotation)
  // 8: Covered Bazaar Alley S | 9: Covered Bazaar Alley Entry -> Site A | 10: Site A (Spice Bazaar)
  // 11: Open Dune Road S | 12: Open Dune Road Mid | 13: Site A Balcony
  // 14: Qanat Ramp Top (SW Camp) | 15: Underground Qanat Mid (y=0) | 16: Qanat B Mouth (y=0)
  // 17: Site B (Ruined Water Reservoir, y=0) | 18: Site B Bridge Above (y=2.6)
  // 19: Roof Ring NW (y=6.2) | 20: Roof Ring SE (y=6.2)
  const waypoints: WaypointNode[] = [
    { id: 0, x: 0, y: G, z: -6.5, neighbors: [2, 3, 4, 6, 7] },
    { id: 1, x: 0, y: G, z: 6.5, neighbors: [2, 3, 5, 8, 14] },
    { id: 2, x: -6.5, y: G, z: 0, neighbors: [0, 1, 17, 18] },
    { id: 3, x: 6.5, y: G, z: 0, neighbors: [0, 1, 9, 10] },

    { id: 4, x: 0, y: G, z: -24.5, neighbors: [0, 6, 7] },
    { id: 5, x: 0, y: G, z: 24.5, neighbors: [1, 8, 11, 14] },

    // Shorter Defender North Routes
    { id: 6, x: -22.5, y: G, z: -21.0, neighbors: [0, 4, 17, 18, 19] },
    { id: 7, x: 22.5, y: G, z: -15.5, neighbors: [0, 4, 10, 13] },

    // Covered Bazaar Alley & Site A & Dune Road
    { id: 8, x: 17.8, y: G, z: 18.0, neighbors: [1, 5, 9, 11, 20] },
    { id: 9, x: 17.8, y: G, z: 3.8, neighbors: [3, 8, 10] },
    { id: 10, x: 23.0, y: G, z: -2.0, neighbors: [3, 7, 9, 12, 13] },
    { id: 11, x: 27.5, y: G, z: 20.0, neighbors: [5, 8, 12] },
    { id: 12, x: 29.8, y: G, z: 7.5, neighbors: [10, 11] },
    { id: 13, x: 30.2, y: 5.4, z: -6.0, neighbors: [7, 10] },

    // Underground Qanat Tunnel & Site B (Sunken y=0) & Bridge (y=2.6)
    { id: 14, x: -13.5, y: G, z: 26.8, neighbors: [1, 5, 15, 18] },
    { id: 15, x: -13.5, y: 0, z: 12.0, neighbors: [14, 16] },
    { id: 16, x: -13.8, y: 0, z: 3.8, neighbors: [15, 17] },
    { id: 17, x: -22.5, y: 0, z: -0.5, neighbors: [2, 6, 16] },
    { id: 18, x: -31.0, y: G, z: -6.5, neighbors: [2, 6, 14] },

    // Walkable Courtyard Roof Ring
    { id: 19, x: -9.2, y: 6.2, z: -9.2, neighbors: [6, 20] },
    { id: 20, x: 9.2, y: 6.2, z: 9.2, neighbors: [8, 19] },
  ];

  const calloutZones = [
    { nameFa: 'پشت‌بام کاروانسرا', minX: -14.5, maxX: 14.5, minZ: -12, maxZ: 12, minY: 5.0, priority: 3 },
    { nameFa: 'بالکن بازار', minX: 27, maxX: 35, minZ: -17, maxZ: -2, minY: 4.1, priority: 3 },
    { nameFa: 'پل آب‌انبار', minX: -30, maxX: -15, minZ: -9, maxZ: -4.2, minY: 2.0, priority: 3 },
    { nameFa: 'تونل قنات', minX: -16.5, maxX: -10.8, minZ: 1.0, maxZ: 27, maxY: 2.1, priority: 3 },
    { nameFa: 'آب‌انبار ویران (سایت B)', minX: -29.5, maxX: -15, minZ: -19, maxZ: 6.5, maxY: 2.3, priority: 2 },
    { nameFa: 'بازار ادویه (سایت A)', minX: 15, maxX: 34, minZ: -12, maxZ: 6.5, priority: 1 },
    { nameFa: 'دالان بازار', minX: 13.5, maxX: 22.5, minZ: 6.5, maxZ: 21, priority: 1 },
    { nameFa: 'جاده تپه‌شنی', minX: 24.5, maxX: 36, minZ: -20, maxZ: 24, priority: 1 },
    { nameFa: 'کاروانسرای مرکزی', minX: -11.5, maxX: 11.5, minZ: -11.5, maxZ: 11.5, priority: 1 },
    { nameFa: 'دروازه قلعه', minX: -26, maxX: 26, minZ: -36, maxZ: -21, priority: 1 },
    { nameFa: 'اردوگاه کاروان', minX: -26, maxX: 26, minZ: 21, maxZ: 36, priority: 1 },
    { nameFa: 'محوطه کاروانسرا', minX: -36, maxX: 36, minZ: -36, maxZ: 36, priority: 0 },
  ];

  return {
    id: 'karvansara',
    halfSize: S,
    nameFa: 'کاروانسرا',
    palette: {
      skyTop: 0x3b4d7a,
      skyMid: 0xd9844c,
      skyHorizon: 0xf7c36b,
      fogColor: 0xebb16b,
      waterOrOuterColor: 0xcf9b5e,
      floorTint: 0xe6be84,
      wallColor: 0xc99c62,
      buildingA: 0xd6aa70,
      buildingB: 0x2e8b99,
      sunColor: 0xffd082,
      hemiSky: 0xffd89c,
      hemiGround: 0x996b3d,
    },
    solids,
    ramps,
    spawns: [...blueSpawns, ...redSpawns],
    blueSpawns,
    redSpawns,
    bombSite: { id: 'A', labelFa: 'A', x: 23.0, y: G, z: -2.0, radius: 3.8 },
    bombSites: [
      { id: 'A', labelFa: 'A', x: 23.0, y: G, z: -2.0, radius: 3.8 },
      { id: 'B', labelFa: 'B', x: -22.5, y: 0, z: -0.5, radius: 3.8 },
    ],
    waypoints,
    propSpots: [
      { x: -16, y: G, z: 27, kind: 'bush', rot: 0.4, scale: 1.15 },
      { x: 16, y: G, z: 27, kind: 'bush', rot: 1.2, scale: 1.1 },
      { x: -32, y: G, z: -25, kind: 'bush', rot: 2.1, scale: 1.2 },
      { x: 32, y: G, z: -24, kind: 'bush', rot: 0.9, scale: 1.1 },
    ],
    calloutZones,
    reservoirBounds: { minX: -29.0, maxX: -15.5, minZ: -12.0, maxZ: 6.0 },
    qanatSegments: [
      { minX: -15.5, maxX: -11.5, minZ: 2.0, maxZ: 19.0 },
      { minX: -15.5, maxX: -11.5, minZ: 19.0, maxZ: 26.5 },
    ],
  };
}

function buildNightPortMap(): ArenaMapData {
  const S = 52; // 104x104 = 10,816m² (~2.09x Karvansara's 72x72 = 5,184m²)

  const noBulletBlock = (s: SolidBox): SolidBox => ({ ...s, blocksBullets: false });

  const solids: SolidBox[] = [
    // Watertight outer perimeter (East edge is open visually to the sea & moored ship, safely blocked from walking/falling)
    solidSpan('np-wall-n', -(S + 1.6), S + 1.6, -1.0, 7.6, -S - 1.6, -S, 'wall', 0x263242, false),
    solidSpan('np-wall-s', -(S + 1.6), S + 1.6, -1.0, 7.6, S, S + 1.6, 'wall', 0x263242, false),
    solidSpan('np-wall-w', -S - 1.6, -S, -1.0, 7.6, -(S + 1.6), S + 1.6, 'wall', 0x263242, false),
    noBulletBlock(solidSpan('np-wall-e', 51.2, 52.8, -1.0, 7.6, -(S + 1.6), S + 1.6, 'wall', 0x263242, true)),

    // North Customs Gatehouse & Anti-Spawn-LOS Screen (Defenders / Blue)
    solidSpan('np-gate-n-l', -16.0, -9.0, 0, 5.2, -37.0, -34.0, 'building', 0x334155, false),
    solidSpan('np-gate-n-r', 9.0, 16.0, 0, 5.2, -37.0, -34.0, 'building', 0x334155, false),
    solidSpan('np-screen-n', -6.5, 6.5, 0, 4.4, -33.0, -31.4, 'building', 0x3f5066, false),
    solidSpan('np-n-crate-w', -28.0, -25.2, 0, 1.55, -39.0, -36.8, 'crate', 0x9a5c28, false),
    solidSpan('np-n-crate-e', 19.5, 22.2, 0, 1.55, -42.5, -40.2, 'crate', 0x9a5c28, false),

    // South Truck Terminal Gate & Anti-Spawn-LOS Screen (Attackers / Red)
    solidSpan('np-gate-s-l', -16.0, -9.0, 0, 5.0, 34.0, 37.0, 'building', 0x334155, false),
    solidSpan('np-gate-s-r', 9.0, 16.0, 0, 5.0, 34.0, 37.0, 'building', 0x334155, false),
    solidSpan('np-screen-s', -6.5, 6.5, 0, 4.4, 31.4, 33.0, 'building', 0x3f5066, false),
    solidSpan('np-s-crate-w', -28.0, -25.2, 0, 1.55, 36.8, 39.0, 'crate', 0x9a5c28, false),
    solidSpan('np-s-crate-e', 19.5, 22.2, 0, 1.55, 40.2, 42.5, 'crate', 0x9a5c28, false),

    // Dock edge safety railings (N and S of the moored cargo ship) + tall invisible sea blockers so no one jumps into water
    solidSpan('np-dock-rail-n', 38.7, 39.5, 0, 1.35, -S, -18.5, 'wall', 0x475569, false),
    noBulletBlock(solidSpan('np-dock-blk-n', 39.0, 51.4, 0, 7.6, -S, -18.5, 'wall', 0x1e293b, true)),
    solidSpan('np-dock-rail-s', 38.7, 39.5, 0, 1.35, 18.5, S, 'wall', 0x475569, false),
    noBulletBlock(solidSpan('np-dock-blk-s', 39.0, 51.4, 0, 7.6, 18.5, S, 'wall', 0x1e293b, true)),

    // Bomb Site A (East): Moored Cargo Ship Playable Deck (y = 1.6) + Steel Bulwarks + Cover
    groundSlab('np-ship-deck', 39.0, 51.2, -18.5, 18.5, -1.0, 1.6),
    solidSpan('np-ship-rail-e', 50.7, 51.2, 1.6, 2.8, -18.5, 18.5, 'wall', 0x4b5563, false),
    solidSpan('np-ship-rail-n', 39.0, 51.2, 1.6, 2.8, -18.5, -18.0, 'wall', 0x4b5563, false),
    solidSpan('np-ship-rail-s', 39.0, 51.2, 1.6, 2.8, 18.0, 18.5, 'wall', 0x4b5563, false),
    // Quay-side bulwarks leaving two wide 5m gangway openings at Z in [-12, -7] and [7, 12]
    solidSpan('np-ship-rail-wn', 39.0, 39.5, 1.6, 2.8, -18.0, -12.0, 'wall', 0x4b5563, false),
    solidSpan('np-ship-rail-wm', 39.0, 39.5, 1.6, 2.8, -7.0, 7.0, 'wall', 0x4b5563, false),
    solidSpan('np-ship-rail-ws', 39.0, 39.5, 1.6, 2.8, 12.0, 18.0, 'wall', 0x4b5563, false),
    // Ship deck containers & tactical plant cover
    solidSpan('np-ship-cont-1', 46.5, 49.5, 1.6, 4.4, -12.5, -5.0, 'container', 0xc2410c, true),
    solidSpan('np-ship-cont-2', 46.5, 49.5, 1.6, 4.4, 5.0, 12.5, 'container', 0x0369a1, true),
    solidSpan('np-ship-crate-mid', 40.6, 42.4, 1.6, 3.05, -2.0, 2.0, 'crate', 0xb45309, false),
    solidSpan('np-dock-crate-mid', 26.0, 28.0, 0, 1.5, -2.2, 2.2, 'crate', 0xb45309, false),

    // Sniper Spot 1: Dock Crane Overlook (y = 3.4, ramp from North Dock Z = -35..-26.5)
    // Countered by Central Crane Catwalk Bridge (y = 3.8), north flank rush, and ship deck cover
    solidSpan('np-overlook-a', 28.0, 36.0, 3.0, 3.4, -26.5, -19.5, 'bridge', 0x475569, true),
    solidSpan('np-ov-pil-nw', 28.2, 29.0, 0, 3.0, -26.3, -25.5, 'wall', 0x334155, false),
    solidSpan('np-ov-pil-ne', 35.0, 35.8, 0, 3.0, -26.3, -25.5, 'wall', 0x334155, false),
    solidSpan('np-ov-pil-sw', 28.2, 29.0, 0, 3.0, -20.5, -19.7, 'wall', 0x334155, false),
    solidSpan('np-ov-pil-se', 35.0, 35.8, 0, 3.0, -20.5, -19.7, 'wall', 0x334155, false),
    solidSpan('np-ov-par-s', 28.0, 36.0, 3.4, 4.35, -20.0, -19.5, 'crate', 0xd97706, false),
    solidSpan('np-ov-par-w', 28.0, 28.5, 3.4, 4.35, -25.0, -20.0, 'crate', 0xd97706, false),
    solidSpan('np-ov-par-e', 35.5, 36.0, 3.4, 4.35, -25.0, -20.0, 'crate', 0xd97706, false),

    // East Route: Container Yard & Ramp-Accessible Container Stack Upper Deck (y = 2.8)
    solidSpan('np-cont-se-1', 14.5, 22.5, 0, 2.8, 13.5, 16.7, 'container', 0xb91c1c, true),
    solidSpan('np-cont-se-2', 25.5, 28.7, 0, 2.8, 14.5, 23.0, 'container', 0x1d4ed8, true),
    solidSpan('np-cont-se-3', 14.0, 17.2, 0, 2.8, 24.0, 31.5, 'container', 0xd97706, true),
    solidSpan('np-cont-upper', 20.5, 28.5, 0, 2.8, 25.0, 29.5, 'container', 0x0f766e, true),
    solidSpan('np-cont-up-par', 20.5, 28.5, 2.8, 3.75, 25.0, 25.45, 'crate', 0xf59e0b, false),
    solidSpan('np-cont-ne-1', 15.0, 23.0, 0, 2.8, -18.5, -15.3, 'container', 0x0f766e, true),
    solidSpan('np-cont-ne-2', 15.5, 18.7, 0, 2.8, -29.0, -21.5, 'container', 0xb91c1c, true),

    // Center Route: Central Road under Gantry Crane + Sniper Spot 2 (Crane Catwalk Bridge, y = 3.8)
    // Countered by Side Tunnel flanks, Dock Crane Overlook, and Container Upper Deck
    solidSpan('np-mid-bar-n', -6.0, -2.5, 0, 1.4, -16.0, -14.8, 'crate', 0x64748b, false),
    solidSpan('np-mid-bar-ne', 3.2, 6.2, 0, 1.4, -18.5, -17.3, 'crate', 0x64748b, false),
    solidSpan('np-mid-bar-s', 2.5, 6.0, 0, 1.4, 14.8, 16.0, 'crate', 0x64748b, false),
    solidSpan('np-mid-bar-sw', -6.2, -3.2, 0, 1.4, 17.3, 18.5, 'crate', 0x64748b, false),
    solidSpan('np-crane-bridge', -11.5, 11.5, 3.4, 3.8, -3.2, 3.2, 'bridge', 0x334155, true),
    solidSpan('np-br-pil-nw', -11.4, -10.2, 0, 3.4, -3.2, -2.0, 'wall', 0x1e293b, false),
    solidSpan('np-br-pil-ne', 10.2, 11.4, 0, 3.4, -3.2, -2.0, 'wall', 0x1e293b, false),
    solidSpan('np-br-pil-sw', -11.4, -10.2, 0, 3.4, 2.0, 3.2, 'wall', 0x1e293b, false),
    solidSpan('np-br-pil-se', 10.2, 11.4, 0, 3.4, 2.0, 3.2, 'wall', 0x1e293b, false),
    solidSpan('np-br-par-nw', -9.8, -2.8, 3.8, 4.75, -3.2, -2.7, 'crate', 0xea580c, false),
    solidSpan('np-br-par-ne', 2.8, 9.8, 3.8, 4.75, -3.2, -2.7, 'crate', 0xea580c, false),
    solidSpan('np-br-par-sw', -9.8, -2.8, 3.8, 4.75, 2.7, 3.2, 'crate', 0xea580c, false),
    solidSpan('np-br-par-se', 2.8, 9.8, 3.8, 4.75, 2.7, 3.2, 'crate', 0xea580c, false),

    // West Route: Covered Side Tunnel (X in [-21.5, -14.5], 3.3m headroom, connectors to Mid & Warehouse)
    solidSpan('np-tunnel-ceil', -22.5, -13.5, 3.3, 3.85, -24.0, 24.0, 'bridge', 0x2c3a4f, false),
    solidSpan('np-tun-e-1', -14.5, -13.5, 0, 3.3, -22.0, -5.0, 'wall', 0x334155, false),
    solidSpan('np-tun-e-2', -14.5, -13.5, 0, 3.3, 5.0, 22.0, 'wall', 0x334155, false),
    solidSpan('np-tun-w-1', -22.5, -21.5, 0, 3.3, -22.0, -14.5, 'wall', 0x334155, false),
    solidSpan('np-tun-w-2', -22.5, -21.5, 0, 3.3, -9.5, -4.5, 'wall', 0x334155, false),
    solidSpan('np-tun-w-3', -22.5, -21.5, 0, 3.3, 4.5, 9.5, 'wall', 0x334155, false),
    solidSpan('np-tun-w-4', -22.5, -21.5, 0, 3.3, 14.5, 22.0, 'wall', 0x334155, false),
    solidSpan('np-tun-crate-n', -18.8, -17.2, 0, 1.4, -12.0, -10.5, 'crate', 0x9a5c28, false),
    solidSpan('np-tun-crate-s', -18.8, -17.2, 0, 1.4, 10.5, 12.0, 'crate', 0x9a5c28, false),

    // Bomb Site B (West): Cargo Warehouse with Steel Storage Shelves & Interior Catwalk (y = 3.4)
    solidSpan('np-wh-w', -50.0, -49.0, 0, 6.2, -18.5, 18.5, 'building', 0x2c3b4d, false),
    solidSpan('np-wh-n-w', -50.0, -41.5, 0, 6.2, -18.5, -17.5, 'building', 0x2c3b4d, false),
    solidSpan('np-wh-n-e', -34.5, -26.5, 0, 6.2, -18.5, -17.5, 'building', 0x2c3b4d, false),
    solidSpan('np-wh-s-w', -50.0, -41.5, 0, 6.2, 17.5, 18.5, 'building', 0x2c3b4d, false),
    solidSpan('np-wh-s-e', -34.5, -26.5, 0, 6.2, 17.5, 18.5, 'building', 0x2c3b4d, false),
    solidSpan('np-wh-e-1', -27.5, -26.5, 0, 6.2, -18.5, -14.5, 'building', 0x2c3b4d, false),
    solidSpan('np-wh-e-2', -27.5, -26.5, 0, 6.2, -9.5, -4.5, 'building', 0x2c3b4d, false),
    solidSpan('np-wh-e-3', -27.5, -26.5, 0, 6.2, 4.5, 9.5, 'building', 0x2c3b4d, false),
    solidSpan('np-wh-e-4', -27.5, -26.5, 0, 6.2, 14.5, 18.5, 'building', 0x2c3b4d, false),
    // Interior storage shelf rows (with generous aisles >= 4m)
    solidSpan('np-shelf-nw', -43.5, -41.5, 0, 3.0, -13.0, -5.5, 'crate', 0x475569, true),
    solidSpan('np-shelf-sw', -43.5, -41.5, 0, 3.0, 5.5, 13.0, 'crate', 0x475569, true),
    solidSpan('np-shelf-ne', -34.0, -32.0, 0, 2.8, -12.5, -6.5, 'crate', 0x475569, true),
    solidSpan('np-shelf-se', -34.0, -32.0, 0, 2.8, 6.5, 12.5, 'crate', 0x475569, true),
    solidSpan('np-wh-crate-c', -40.2, -38.6, 0, 1.35, -1.2, 1.2, 'crate', 0xb45309, false),
    // Interior Warehouse Catwalk (y = 3.4)
    solidSpan('np-catwalk-b', -49.0, -45.0, 3.0, 3.4, -10.0, 10.0, 'bridge', 0x475569, true),
    solidSpan('np-cw-par-e', -45.45, -45.0, 3.4, 4.35, -8.2, 8.2, 'crate', 0x38bdf8, false),
  ];

  const ramps: RampDef[] = [
    // Ship deck gangway ramps (y = 0 -> 1.6)
    { id: 'np-ramp-ship-n', minX: 33.6, maxX: 39.1, minZ: -12.0, maxZ: -7.0, axis: 'x', yLow: 0, yHigh: 1.6, lowSide: 'min' },
    { id: 'np-ramp-ship-s', minX: 33.6, maxX: 39.1, minZ: 7.0, maxZ: 12.0, axis: 'x', yLow: 0, yHigh: 1.6, lowSide: 'min' },
    // Central Crane Catwalk Bridge ramps (y = 0 -> 3.8)
    { id: 'np-ramp-crane-n', minX: -2.2, maxX: 2.2, minZ: -12.0, maxZ: -3.2, axis: 'z', yLow: 0, yHigh: 3.8, lowSide: 'min' },
    { id: 'np-ramp-crane-s', minX: -2.2, maxX: 2.2, minZ: 3.2, maxZ: 12.0, axis: 'z', yLow: 0, yHigh: 3.8, lowSide: 'max' },
    // Dock Crane Overlook ramp (y = 0 -> 3.4)
    { id: 'np-ramp-overlook-a', minX: 29.8, maxX: 34.2, minZ: -35.0, maxZ: -26.5, axis: 'z', yLow: 0, yHigh: 3.4, lowSide: 'min' },
    // Container Stack Upper Deck ramp (y = 0 -> 2.8)
    { id: 'np-ramp-cont', minX: 28.5, maxX: 35.5, minZ: 25.2, maxZ: 29.2, axis: 'x', yLow: 0, yHigh: 2.8, lowSide: 'max' },
    // Warehouse interior Catwalk ramps (y = 0 -> 3.4)
    { id: 'np-ramp-wh-n', minX: -48.8, maxX: -45.2, minZ: -17.5, maxZ: -10.0, axis: 'z', yLow: 0, yHigh: 3.4, lowSide: 'min' },
    { id: 'np-ramp-wh-s', minX: -48.8, maxX: -45.2, minZ: 10.0, maxZ: 17.5, axis: 'z', yLow: 0, yHigh: 3.4, lowSide: 'max' },
  ];

  // Round 1 Defenders = Blue -> North Customs Gate (-Z)
  const blueSpawns: SpawnPoint[] = [
    { x: 0, y: 0, z: -45.5, yaw: Math.PI },
    { x: -6, y: 0, z: -46.0, yaw: Math.PI },
    { x: 6, y: 0, z: -46.0, yaw: Math.PI },
    { x: -12, y: 0, z: -44.5, yaw: Math.PI },
    { x: 12, y: 0, z: -44.5, yaw: Math.PI },
  ];

  // Round 1 Attackers = Red -> South Truck Terminal (+Z)
  const redSpawns: SpawnPoint[] = [
    { x: 0, y: 0, z: 45.5, yaw: 0 },
    { x: -6, y: 0, z: 46.0, yaw: 0 },
    { x: 6, y: 0, z: 46.0, yaw: 0 },
    { x: 12, y: 0, z: 44.5, yaw: 0 },
    { x: -12, y: 0, z: 44.5, yaw: 0 },
  ];

  // Fully bidirectional multi-level waypoint graph covering all 3 routes, connectors, sites & upper decks
  const waypoints: WaypointNode[] = [
    { id: 0, x: 0, y: 0, z: -41.5, neighbors: [1, 2, 26] },
    { id: 1, x: -8.0, y: 0, z: -29.0, neighbors: [0, 2, 3, 19] },
    { id: 2, x: 8.0, y: 0, z: -29.0, neighbors: [0, 1, 3, 11] },
    { id: 3, x: 0, y: 0, z: -20.5, neighbors: [1, 2, 4, 11, 19] },
    { id: 4, x: 0, y: 0, z: -13.0, neighbors: [3, 5] },
    { id: 5, x: 0, y: 3.8, z: 0, neighbors: [4, 6] },
    { id: 6, x: 0, y: 0, z: 13.0, neighbors: [5, 7] },
    { id: 7, x: 0, y: 0, z: 20.5, neighbors: [6, 8, 9, 16, 21] },
    { id: 8, x: -8.0, y: 0, z: 29.0, neighbors: [7, 9, 10, 21] },
    { id: 9, x: 8.0, y: 0, z: 29.0, neighbors: [7, 8, 10, 16] },
    { id: 10, x: 0, y: 0, z: 41.5, neighbors: [8, 9, 18] },

    // East Container Yard, Dock Crane Overlook & Site A Ship Deck
    { id: 11, x: 23.0, y: 0, z: -24.0, neighbors: [2, 3, 13, 26] },
    { id: 12, x: 32.0, y: 3.4, z: -23.0, neighbors: [26] },
    { id: 13, x: 31.5, y: 0, z: -9.5, neighbors: [11, 15, 27] },
    { id: 14, x: 44.6, y: 1.6, z: 0.0, neighbors: [27, 28] },
    { id: 15, x: 31.5, y: 0, z: 9.5, neighbors: [13, 16, 28] },
    { id: 16, x: 21.5, y: 0, z: 20.5, neighbors: [7, 9, 15, 18] },
    { id: 17, x: 24.5, y: 2.8, z: 27.2, neighbors: [18] },
    { id: 18, x: 36.5, y: 0, z: 27.2, neighbors: [10, 16, 17] },

    // West Covered Side Tunnel & Warehouse Site B
    { id: 19, x: -18.0, y: 0, z: -26.0, neighbors: [1, 3, 20, 22] },
    { id: 20, x: -18.0, y: 0, z: 0.0, neighbors: [19, 21, 23] },
    { id: 21, x: -18.0, y: 0, z: 26.0, neighbors: [7, 8, 20, 24] },
    { id: 22, x: -38.0, y: 0, z: -24.0, neighbors: [19, 29] },
    { id: 23, x: -36.5, y: 0, z: 0.0, neighbors: [20, 29, 30] },
    { id: 24, x: -38.0, y: 0, z: 24.0, neighbors: [21, 30] },
    { id: 25, x: -47.0, y: 3.4, z: 0.0, neighbors: [29, 30] },

    // Ramp approaches for smooth multi-level bot navigation
    { id: 26, x: 32.0, y: 0, z: -37.0, neighbors: [0, 11, 12] },
    { id: 27, x: 41.5, y: 1.6, z: -9.5, neighbors: [13, 14] },
    { id: 28, x: 41.5, y: 1.6, z: 9.5, neighbors: [14, 15] },
    { id: 29, x: -38.0, y: 0, z: -15.5, neighbors: [22, 23, 25] },
    { id: 30, x: -38.0, y: 0, z: 15.5, neighbors: [23, 24, 25] },
  ];

  const calloutZones = [
    { nameFa: 'دیدگاه جرثقیل', minX: 27.5, maxX: 36.5, minZ: -35.5, maxZ: -19.0, minY: 2.2, priority: 4 },
    { nameFa: 'پل جرثقیل', minX: -12.0, maxX: 12.0, minZ: -3.8, maxZ: 3.8, minY: 2.6, priority: 4 },
    { nameFa: 'روی کانتینرها', minX: 20.0, maxX: 29.0, minZ: 24.5, maxZ: 30.0, minY: 2.0, priority: 4 },
    { nameFa: 'راهروی مرتفع انبار', minX: -49.5, maxX: -44.5, minZ: -18.0, maxZ: 18.0, minY: 2.2, priority: 4 },
    { nameFa: 'عرشه کشتی (سایت A)', minX: 38.5, maxX: 52.0, minZ: -19.0, maxZ: 19.0, minY: 0.9, priority: 3 },
    { nameFa: 'انبار کالا (سایت B)', minX: -50.5, maxX: -26.5, minZ: -18.5, maxZ: 18.5, priority: 2 },
    { nameFa: 'تونل جانبی', minX: -22.5, maxX: -13.5, minZ: -24.5, maxZ: 24.5, maxY: 3.4, priority: 3 },
    { nameFa: 'محوطه کانتینرها', minX: 13.5, maxX: 39.0, minZ: -34.0, maxZ: 34.0, priority: 1 },
    { nameFa: 'اسکله شرقی', minX: 27.5, maxX: 40.0, minZ: -19.0, maxZ: 19.0, priority: 2 },
    { nameFa: 'جاده مرکزی زیر جرثقیل', minX: -13.5, maxX: 13.5, minZ: -32.0, maxZ: 32.0, priority: 1 },
    { nameFa: 'گمرک شمال (مدافعان)', minX: -36.0, maxX: 36.0, minZ: -52.0, maxZ: -32.0, priority: 1 },
    { nameFa: 'پایانه بار جنوب (مهاجمان)', minX: -36.0, maxX: 36.0, minZ: 32.0, maxZ: 52.0, priority: 1 },
    { nameFa: 'بندر شبانه', minX: -52.0, maxX: 52.0, minZ: -52.0, maxZ: 52.0, priority: 0 },
  ];

  return {
    id: 'nightport',
    halfSize: S,
    nameFa: 'بندر شبانه',
    palette: {
      skyTop: 0x091326,
      skyMid: 0x132642,
      skyHorizon: 0x244266,
      fogColor: 0x152740,
      waterOrOuterColor: 0x0b1f36,
      floorTint: 0x3b4859,
      wallColor: 0x2c3a4c,
      buildingA: 0x334155,
      buildingB: 0x0f766e,
      sunColor: 0xdbeafe,
      hemiSky: 0x8bb8f0,
      hemiGround: 0x2b3a4e,
    },
    solids,
    ramps,
    spawns: [...blueSpawns, ...redSpawns],
    blueSpawns,
    redSpawns,
    bombSite: { id: 'A', labelFa: 'A', x: 44.6, y: 1.6, z: 0.0, radius: 4.2 },
    bombSites: [
      { id: 'A', labelFa: 'A', x: 44.6, y: 1.6, z: 0.0, radius: 4.2 },
      { id: 'B', labelFa: 'B', x: -36.5, y: 0.0, z: 0.0, radius: 4.2 },
    ],
    waypoints,
    propSpots: [
      { x: 35.0, y: 0, z: -15.5, kind: 'barrel', rot: 0.3, scale: 1.05 },
      { x: 35.0, y: 0, z: 15.5, kind: 'barrel', rot: 1.1, scale: 1.05 },
      { x: -30.5, y: 0, z: -22.5, kind: 'cone', rot: 0, scale: 1.0 },
      { x: -30.5, y: 0, z: 22.5, kind: 'cone', rot: 0, scale: 1.0 },
      { x: 10.5, y: 0, z: -24.0, kind: 'cone', rot: 0, scale: 1.0 },
      { x: -10.5, y: 0, z: 24.0, kind: 'cone', rot: 0, scale: 1.0 },
      { x: 37.8, y: 0, z: -28.0, kind: 'bollard', rot: 0, scale: 1.1 },
      { x: 37.8, y: 0, z: -22.0, kind: 'bollard', rot: 0, scale: 1.1 },
      { x: 37.8, y: 0, z: 22.0, kind: 'bollard', rot: 0, scale: 1.1 },
      { x: 37.8, y: 0, z: 28.0, kind: 'bollard', rot: 0, scale: 1.1 },
      { x: 37.8, y: 0, z: 36.0, kind: 'bollard', rot: 0, scale: 1.1 },
      { x: 37.8, y: 0, z: -36.0, kind: 'bollard', rot: 0, scale: 1.1 },
    ],
    calloutZones,
  };
}

export function getMapCalloutFa(map: ArenaMapData, x: number, y: number, z: number): string {
  if (map.calloutZones && map.calloutZones.length > 0) {
    let bestName = '';
    let bestPrio = -999;
    for (const cz of map.calloutZones) {
      if (x < cz.minX || x > cz.maxX || z < cz.minZ || z > cz.maxZ) continue;
      if (cz.minY !== undefined && y < cz.minY) continue;
      if (cz.maxY !== undefined && y > cz.maxY) continue;
      const p = cz.priority ?? 0;
      if (p > bestPrio) {
        bestPrio = p;
        bestName = cz.nameFa;
      }
    }
    if (bestName) return bestName;
  }
  const nearA = Math.hypot(x - map.bombSites[0].x, z - map.bombSites[0].z) < 9.5;
  if (nearA) return 'سایت A';
  const nearB = Math.hypot(x - map.bombSites[1].x, z - map.bombSites[1].z) < 9.5;
  if (nearB) return 'سایت B';
  if (z < -16) return 'محوطه شمال';
  if (z > 16) return 'محوطه جنوب';
  if (Math.abs(x) < 12 && Math.abs(z) < 12) return 'میانه نقشه';
  return map.nameFa;
}
