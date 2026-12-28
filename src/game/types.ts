import { ArsenalItem, GrenadeKind, WeaponCategory, WeaponSubType } from './arsenal';

export type GameMode = 'title' | 'playing' | 'paused' | 'match_end';
export type RoundPhase = 'buy' | 'live' | 'round_end';
export type MapId = 'harbor' | 'desert' | 'industrial' | 'karvansara' | 'nightport';
export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'pro';
export type QualityLevel = 'low' | 'medium' | 'high';
export type TeamId = 'blue' | 'red';
export type ActiveSlot = 1 | 2 | 3 | 4 | 5;

export interface TouchLayoutSettings {
  buttonScale: number; // 0.75 .. 1.35
  fireOffsetX: number; // px shift from right edge
  fireOffsetY: number; // px shift from bottom edge
  stickOffsetX: number; // px shift from left edge
  stickOffsetY: number; // px shift from bottom edge
}

export interface GameSettings {
  sensitivity: number; // 0.25 .. 3.0
  scopeSensitivity: number; // 0.15 .. 2.5 (used for ADS & Scope)
  aimAssist: boolean;
  quality: QualityLevel;
  showTouchControls: 'auto' | 'on' | 'off';
  showTouchDebug: boolean;
  muted: boolean;
  mapId: MapId;
  difficulty: BotDifficulty;
  favoriteLoadoutId: string;
  touchLayout: TouchLayoutSettings;
}

export interface ProfileStats {
  matchesPlayed: number;
  matchesWon: number;
  roundsWon: number;
  kills: number;
  deaths: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  moneyEarned: number;
  coins: number;
  killsByWeapon: Record<string, number>;
}

export interface SolidBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  kind: 'wall' | 'building' | 'container' | 'crate' | 'bridge' | 'ground';
  color?: number;
  blocksBullets: boolean;
  hiddenVisual?: boolean;
}

export interface RampDef {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  yLow: number;
  yHigh: number;
  lowSide: 'min' | 'max';
  hiddenVisual?: boolean;
}

export interface MapCalloutZone {
  nameFa: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
  priority?: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface WaypointNode {
  id: number;
  x: number;
  y: number;
  z: number;
  neighbors: number[];
}

export interface BombSiteDef {
  id: 'A' | 'B';
  labelFa: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface ArenaMapPalette {
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  fogColor: number;
  waterOrOuterColor: number;
  floorTint: number;
  wallColor: number;
  buildingA: number;
  buildingB: number;
  sunColor: number;
  hemiSky: number;
  hemiGround: number;
}

export interface ArenaMapData {
  id: MapId;
  halfSize: number;
  nameFa: string;
  palette: ArenaMapPalette;
  solids: SolidBox[];
  ramps: RampDef[];
  spawns: SpawnPoint[];
  blueSpawns: SpawnPoint[];
  redSpawns: SpawnPoint[];
  bombSite: BombSiteDef;
  bombSites: [BombSiteDef, BombSiteDef];
  waypoints: WaypointNode[];
  propSpots: { x: number; y: number; z: number; kind: 'barrel' | 'cone' | 'bollard' | 'bush'; rot: number; scale: number }[];
  calloutZones?: MapCalloutZone[];
  reservoirBounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  qanatSegments?: { minX: number; maxX: number; minZ: number; maxZ: number }[];
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weaponNameFa: string;
  weaponSubType: WeaponSubType;
  headshot: boolean;
  isPlayerKiller: boolean;
  isPlayerVictim: boolean;
  timestamp: number;
}

export interface LastKillBanner {
  victim: string;
  weaponNameFa: string;
  weaponSubType: WeaponSubType;
  headshot: boolean;
  streak: number;
  seq: number;
}

export interface StreakBanner {
  textFa: string;
  count: number;
  seq: number;
}

export interface ScoreboardEntry {
  id: string;
  nameFa: string;
  team: TeamId;
  isPlayer: boolean;
  alive: boolean;
  kills: number;
  deaths: number;
  headshots: number;
  money: number;
  score: number;
  colorHex: string;
}

export interface MinimapBlip {
  x: number;
  z: number;
  yaw: number;
  isPlayer: boolean;
  team: TeamId;
  alive: boolean;
  color: string;
  spotted: boolean;
  isDecoy?: boolean;
  isCarrier?: boolean;
}

export interface HitMarkerState {
  active: boolean;
  headshot: boolean;
  kill: boolean;
  seq: number;
}

export interface WeaponSlotSnapshot {
  slot: ActiveSlot;
  itemId: string;
  nameFa: string;
  shortFa: string;
  mag: number;
  reserve: number;
}

export type RoundEndReasonKind = 'bomb_exploded' | 'bomb_defused' | 'elimination' | 'time_out';

export interface RoundEndSummary {
  winner: TeamId;
  playerWon: boolean;
  reasonFa: string;
  reasonKind: RoundEndReasonKind;
  blueRounds: number;
  redRounds: number;
  blueBonus: number;
  redBonus: number;
  mvpNameFa: string;
  mvpTeam: TeamId;
  mvpKills: number;
  mvpDamage: number;
  mvpReasonFa: string;
  moneyEarned: number;
}

export interface HudSnapshot {
  mode: GameMode;
  mapId: MapId;
  mapNameFa: string;
  calloutFa: string;
  roundPhase: RoundPhase;
  roundNumber: number;
  roundsToWin: number;
  blueRounds: number;
  redRounds: number;
  phaseTimer: number;
  roundBannerText: string | null;
  roundBannerWin: boolean | null;
  roundEndSummary: RoundEndSummary | null;
  roundEndFlash: number;
  roundEndFlashWin: boolean;
  roundEndFade: number;
  money: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  hp: number;
  maxHp: number;
  alive: boolean;
  crouching: boolean;
  sliding: boolean;
  sprinting: boolean;
  pointerLocked: boolean;
  activeSlot: ActiveSlot;
  activeWeaponId: string;
  activeWeaponNameFa: string;
  activeWeaponHasScope: boolean;
  activeWeaponScopeLevels: 0 | 1 | 2;
  scopeZoomLevel: 0 | 1 | 2;
  mag: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  inspecting: boolean;
  scoped: boolean;
  adsBlend: number;
  crosshairSpread: number;
  hitMarker: HitMarkerState;
  damageFlash: number;
  flashBlind: number; // 0..1 white flashbang screen
  inSmoke: boolean;
  bomberTeam: TeamId;
  playerRole: 'bomber' | 'defuser';
  isSuddenDeath: boolean;
  playerHasBomb: boolean;
  bombCarrierId: string | null;
  bombCarrierNameFa: string | null;
  bombDropped: boolean;
  bombPos: { x: number; z: number } | null;
  bombPlanted: boolean;
  plantedSiteId: 'A' | 'B' | null;
  bombTimer: number;
  nearBombPlantSite: 'A' | 'B' | null;
  plantProgress: number; // 0..1
  nearBombDefuse: boolean;
  defuseProgress: number; // 0..1
  matchRewardCoins: number;
  coinsBalance: number;
  kills: number;
  deaths: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  blueAlive: number;
  redAlive: number;
  killFeed: KillFeedEntry[];
  scoreboard: ScoreboardEntry[];
  minimapBlips: MinimapBlip[];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  primaryId: string | null;
  pistolId: string;
  knifeId: string;
  knifeNameFa: string;
  hasTaser: boolean;
  equippedSkinNameFa: string | null;
  equippedCharacterId: string;
  grenades: { id: string; kind: GrenadeKind; nameFa: string; shortFa: string }[];
  activeGrenadeIdx: number;
  ownedSlots: WeaponSlotSnapshot[];
  damageNumberText: string | null;
  damageNumberHeadshot: boolean;
  damageNumberSeq: number;
  lastKill: LastKillBanner | null;
  streakBanner: StreakBanner | null;
  spectating: boolean;
  spectatedNameFa: string | null;
  spectatedTeam: TeamId | null;
  spectatedHp: number;
  spectatedMaxHp: number;
  spectatedWeaponNameFa: string | null;
  spectatedHasBomb: boolean;
  spectatedDefusing: boolean;
  fpsModeQuality: QualityLevel;
}

export interface BuyFeedback {
  ok: boolean;
  reasonFa?: string;
}

export type BuyCategoryFilter = WeaponCategory;
export type { ArsenalItem };

export const FPS_CONSTANTS = {
  ROUNDS_TO_WIN: 6,
  MAX_REGULAR_ROUNDS: 10,
  MATCH_WIN_COINS: 2000,
  BUY_PHASE_TIME: 14,
  LIVE_ROUND_TIME: 95,
  ROUND_END_TIME: 5.0,
  START_MONEY: 800,
  MAX_MONEY: 16000,
  WIN_REWARD: 3250,
  LOSS_BASE_REWARD: 1400,
  LOSS_STEP_REWARD: 500,
  LOSS_MAX_REWARD: 3400,
  BOMB_PLANT_TIME: 3.0,
  DEFUSE_TIME_BASE: 6.0,
  DEFUSE_TIME_KIT: 3.0,
  BOMB_TIMER: 38,
  MAX_GRENADES: 4,
  MAX_HP: 100,
  PLAYER_RADIUS: 0.46,
  PLAYER_HEIGHT: 1.78,
  CROUCH_HEIGHT: 1.18,
  EYE_HEIGHT: 1.56,
  CROUCH_EYE_HEIGHT: 0.98,
  SLIDE_EYE_HEIGHT: 0.84,
  WALK_SPEED: 7.1,
  SPRINT_SPEED: 9.8,
  CROUCH_SPEED: 3.9,
  SLIDE_SPEED: 13.0,
  SLIDE_DURATION: 0.56,
  SLIDE_COOLDOWN: 0.5,
  GROUND_ACCEL: 50,
  GROUND_FRICTION: 11.2,
  AIR_ACCEL: 14,
  GRAVITY: 26,
  JUMP_VELOCITY: 9.6,
  COYOTE_TIME: 0.12,
  JUMP_BUFFER: 0.13,
  DEFAULT_FOV: 75,
  SPRINT_FOV: 81,
  SLIDE_FOV: 85,
  MAP_HALF_SIZE: 34,
  BOT_RADIUS: 0.48,
  BOT_HEIGHT: 1.82,
  BOT_HEAD_CENTER_Y: 1.52,
  BOT_HEAD_RADIUS: 0.34,
} as const;

export const BLUE_BOT_ROSTER = [
  { nameFa: 'آرش', bodyColor: 0x2980b9, trimColor: 0x74b9ff, hex: '#2980b9' },
  { nameFa: 'رهام', bodyColor: 0x16a085, trimColor: 0x55efc4, hex: '#16a085' },
  { nameFa: 'فرهاد', bodyColor: 0x0984e3, trimColor: 0xffeaa7, hex: '#0984e3' },
  { nameFa: 'پویا', bodyColor: 0x00a8cc, trimColor: 0x81ecec, hex: '#00a8cc' },
];

export const RED_BOT_ROSTER = [
  { nameFa: 'کاوه', bodyColor: 0xe55039, trimColor: 0xf6b93b, hex: '#e55039' },
  { nameFa: 'سهراب', bodyColor: 0xc0392b, trimColor: 0xff9f43, hex: '#c0392b' },
  { nameFa: 'سیاوش', bodyColor: 0x8e44ad, trimColor: 0xff6b81, hex: '#8e44ad' },
  { nameFa: 'بهرام', bodyColor: 0xd35400, trimColor: 0xfdcb6e, hex: '#d35400' },
  { nameFa: 'فریدون', bodyColor: 0xb33939, trimColor: 0xf8a5c2, hex: '#b33939' },
];

export const DIFFICULTY_META: { id: BotDifficulty; labelFa: string; descFa: string }[] = [
  { id: 'easy', labelFa: 'آسان', descFa: 'واکنش آرام‌تر و دقت کمتر بات‌ها' },
  { id: 'medium', labelFa: 'متوسط', descFa: 'نبرد متعادل و تاکتیکی' },
  { id: 'hard', labelFa: 'سخت', descFa: 'هدف‌گیری تیز و خرید حرفه‌ای' },
  { id: 'pro', labelFa: 'حرفه‌ای', descFa: 'واکنش فوق‌سریع، تاکتیک تیمی و نارنجک هوشمند' },
];
