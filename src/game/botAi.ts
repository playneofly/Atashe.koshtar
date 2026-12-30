import { ARSENAL_MAP } from './arsenal';
import { hasLineOfSight } from './rules';
import { BotDifficulty, BotPersonality, GrenadeKind, SolidBox, TeamId, WaypointNode } from './types';

function safeFinite(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

export type BotAiState =
  | 'patrol'
  | 'engage'
  | 'take_cover'
  | 'flank'
  | 'search'
  | 'defuse'
  | 'plant'
  | 'pickup_bomb';

export type BotTeamRole =
  | 'entry'
  | 'support'
  | 'lurk'
  | 'anchor'
  | 'planter'
  | 'defuser';

export type TeamSiteId = 'A' | 'B';

export interface SiteCoords {
  id: TeamSiteId;
  x: number;
  y: number;
  z: number;
  radius?: number;
}

export interface TeamRoleAssignment {
  role: BotTeamRole;
  site: TeamSiteId;
  delaySec: number;
  holdRadius: number;
}

export interface TeamTacticPlan {
  team: TeamId;
  targetSite: TeamSiteId;
  phase: 'setup' | 'execute' | 'post_plant' | 'hold' | 'rotate' | 'retake';
  executeTimeSec: number;
  assignments: Record<string, TeamRoleAssignment>;
}

export type SoundEventKind =
  | 'gunshot'
  | 'footstep'
  | 'bomb_plant'
  | 'bomb_defuse'
  | 'teammate_death';

export interface SoundReactionResult {
  heard: boolean;
  priority: number;
  state: 'search' | 'defuse' | 'plant';
  investigateX: number;
  investigateZ: number;
}

export interface IntelMemory {
  x: number;
  y: number;
  z: number;
  ageSec: number;
  source: 'sight' | 'gunshot' | 'footstep' | 'teammate_death' | 'bomb_event';
  confidence: number;
}

export type BombDecision =
  | 'none'
  | 'pickup_bomb'
  | 'move_to_plant'
  | 'plant'
  | 'move_to_defuse'
  | 'defuse'
  | 'guard_site';

export type PeekKind = 'none' | 'jiggle' | 'shoulder' | 'swing';

export interface PeekDecision {
  kind: PeekKind;
  offsetX: number;
  offsetZ: number;
  exposeDurationSec: number;
  hideDurationSec: number;
  returnToCover: boolean;
}

export interface BurstPlan {
  shotsInBurst: number;
  pauseSec: number;
  shotDelaySec: number;
  strafeWhileFiring: boolean;
}

export type SurvivalDecision =
  | 'fight'
  | 'reload_cover'
  | 'retreat'
  | 'peek'
  | 'hold_angle';

export type GrenadeReason =
  | 'none'
  | 'execute_smoke'
  | 'execute_flash'
  | 'choke_he'
  | 'retreat_smoke'
  | 'defuse_smoke'
  | 'flush_cover';

export interface GrenadeDecision {
  shouldThrow: boolean;
  kind: GrenadeKind | null;
  targetX: number;
  targetY: number;
  targetZ: number;
  reason: GrenadeReason;
  cooldownSec: number;
}

export interface DifficultyConfig {
  id: BotDifficulty;
  reactionMinMs: number;
  reactionMaxMs: number;
  hitChanceClose: number;
  hitChanceFar: number;
  headshotChance: number;
  burstMin: number;
  burstMax: number;
  burstPauseSec: number;
  fovRad: number;
  hearMult: number;
  trackingErrorRad: number;
  grenadeChance: number;
  moveSpeedMult: number;
  buyAwpAllowed: boolean;
}

export interface DifficultyTuning {
  utilityAccuracy: number;
  retreatHpThreshold: number;
  peekAggression: number;
  reloadLowRatio: number;
  jiggleIntervalSec: number;
}

export const BOT_DIFFICULTY_CONFIG: Record<BotDifficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    reactionMinMs: 520,
    reactionMaxMs: 900,
    hitChanceClose: 0.42,
    hitChanceFar: 0.16,
    headshotChance: 0.08,
    burstMin: 2,
    burstMax: 4,
    burstPauseSec: 0.68,
    fovRad: (100 * Math.PI) / 180,
    hearMult: 0.62,
    trackingErrorRad: 0.095,
    grenadeChance: 0.14,
    moveSpeedMult: 0.88,
    buyAwpAllowed: false,
  },
  medium: {
    id: 'medium',
    reactionMinMs: 310,
    reactionMaxMs: 560,
    hitChanceClose: 0.58,
    hitChanceFar: 0.28,
    headshotChance: 0.16,
    burstMin: 3,
    burstMax: 5,
    burstPauseSec: 0.46,
    fovRad: (118 * Math.PI) / 180,
    hearMult: 0.86,
    trackingErrorRad: 0.056,
    grenadeChance: 0.32,
    moveSpeedMult: 0.96,
    buyAwpAllowed: true,
  },
  hard: {
    id: 'hard',
    reactionMinMs: 185,
    reactionMaxMs: 340,
    hitChanceClose: 0.74,
    hitChanceFar: 0.44,
    headshotChance: 0.26,
    burstMin: 3,
    burstMax: 6,
    burstPauseSec: 0.32,
    fovRad: (132 * Math.PI) / 180,
    hearMult: 1.05,
    trackingErrorRad: 0.032,
    grenadeChance: 0.52,
    moveSpeedMult: 1.02,
    buyAwpAllowed: true,
  },
  pro: {
    id: 'pro',
    reactionMinMs: 110,
    reactionMaxMs: 220,
    hitChanceClose: 0.86,
    hitChanceFar: 0.6,
    headshotChance: 0.38,
    burstMin: 4,
    burstMax: 7,
    burstPauseSec: 0.22,
    fovRad: (146 * Math.PI) / 180,
    hearMult: 1.24,
    trackingErrorRad: 0.017,
    grenadeChance: 0.68,
    moveSpeedMult: 1.07,
    buyAwpAllowed: true,
  },
};

export const BOT_DIFFICULTY_TUNING: Record<BotDifficulty, DifficultyTuning> = {
  easy: {
    utilityAccuracy: 0.45,
    retreatHpThreshold: 22,
    peekAggression: 0.25,
    reloadLowRatio: 0.12,
    jiggleIntervalSec: 1.9,
  },
  medium: {
    utilityAccuracy: 0.68,
    retreatHpThreshold: 30,
    peekAggression: 0.5,
    reloadLowRatio: 0.2,
    jiggleIntervalSec: 1.45,
  },
  hard: {
    utilityAccuracy: 0.84,
    retreatHpThreshold: 38,
    peekAggression: 0.74,
    reloadLowRatio: 0.26,
    jiggleIntervalSec: 1.15,
  },
  pro: {
    utilityAccuracy: 0.94,
    retreatHpThreshold: 42,
    peekAggression: 0.9,
    reloadLowRatio: 0.32,
    jiggleIntervalSec: 0.92,
  },
};

/**
 * Normalizes friendly tier aliases (`'normal'` -> `'medium'`) while keeping
 * strict compatibility with the repo's `BotDifficulty` union.
 */
export function resolveBotDifficulty(diff: BotDifficulty | 'normal'): BotDifficulty {
  if (diff === 'normal') return 'medium';
  if (diff === 'easy' || diff === 'medium' || diff === 'hard' || diff === 'pro') return diff;
  return 'medium';
}

export function sampleReactionDelaySec(diff: BotDifficulty | 'normal', rand = Math.random()): number {
  const cfg = BOT_DIFFICULTY_CONFIG[resolveBotDifficulty(diff)];
  const r = Math.max(0, Math.min(1, safeFinite(rand, 0.5)));
  const ms = cfg.reactionMinMs + (cfg.reactionMaxMs - cfg.reactionMinMs) * r;
  return ms / 1000;
}

/**
 * Samples a signed horizontal aim error in radians scaled by difficulty,
 * active recoil bloom, and target distance.
 */
export function sampleAimErrorRad(
  diff: BotDifficulty | 'normal',
  recoilBloom = 0,
  distMeters = 15,
  rand = Math.random(),
): number {
  const cfg = BOT_DIFFICULTY_CONFIG[resolveBotDifficulty(diff)];
  const d = safeFinite(distMeters, 15);
  const bloom = Math.max(0, safeFinite(recoilBloom, 0));
  const distFactor = 0.75 + Math.min(0.65, Math.max(0, d - 8) / 40);
  const spread = (cfg.trackingErrorRad + bloom) * distFactor;
  const clamped = Math.max(0, Math.min(1, safeFinite(rand, 0.5)));
  return (clamped - 0.5) * 2 * spread;
}

export function normalizeAngle(a: number): number {
  if (!Number.isFinite(a)) return 0;
  let x = a % (Math.PI * 2);
  if (x > Math.PI) x -= Math.PI * 2;
  if (x < -Math.PI) x += Math.PI * 2;
  return x;
}

/**
 * Returns true if the target point lies within the bot's forward vision cone.
 * Yaw 0 faces -Z; positive yaw turns counter-clockwise.
 */
export function isInVisionCone(
  botX: number,
  botZ: number,
  botYaw: number,
  targetX: number,
  targetZ: number,
  fovRad: number,
): boolean {
  if (
    !Number.isFinite(botX) ||
    !Number.isFinite(botZ) ||
    !Number.isFinite(botYaw) ||
    !Number.isFinite(targetX) ||
    !Number.isFinite(targetZ) ||
    !Number.isFinite(fovRad)
  ) {
    return false;
  }
  const dx = targetX - botX;
  const dz = targetZ - botZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 2.6) return true; // close peripheral awareness
  const angleToTarget = Math.atan2(-dx, -dz);
  const diff = Math.abs(normalizeAngle(angleToTarget - botYaw));
  return diff <= fovRad * 0.5;
}

/**
 * Strict sensory-fairness gate (no wallhack): an enemy is only visually perceived
 * when within range, inside the bot's vision cone, not occluded by smoke, and
 * passing an unobstructed line-of-sight check against solid geometry.
 */
export function canPerceiveEnemy(params: {
  botX: number;
  botY: number;
  botZ: number;
  botYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  diff: BotDifficulty | 'normal';
  maxRange?: number;
  smokeBlocked?: boolean;
  solids: SolidBox[];
}): boolean {
  if (params.smokeBlocked) return false;
  const d = Math.hypot(params.targetX - params.botX, params.targetZ - params.botZ);
  if (!Number.isFinite(d)) return false;
  const maxR = params.maxRange ?? 38;
  if (d > maxR) return false;
  const cfg = BOT_DIFFICULTY_CONFIG[resolveBotDifficulty(params.diff)];
  if (!isInVisionCone(params.botX, params.botZ, params.botYaw, params.targetX, params.targetZ, cfg.fovRad)) {
    return false;
  }
  return hasLineOfSight(
    params.botX,
    params.botY + 1.4,
    params.botZ,
    params.targetX,
    params.targetY + 1.2,
    params.targetZ,
    Array.isArray(params.solids) ? params.solids : [],
  );
}

export function canHearSound(
  botX: number,
  botZ: number,
  soundX: number,
  soundZ: number,
  soundRadius: number,
  hearMult: number,
): boolean {
  if (
    !Number.isFinite(botX) ||
    !Number.isFinite(botZ) ||
    !Number.isFinite(soundX) ||
    !Number.isFinite(soundZ) ||
    !Number.isFinite(soundRadius) ||
    !Number.isFinite(hearMult)
  ) {
    return false;
  }
  return Math.hypot(soundX - botX, soundZ - botZ) <= soundRadius * hearMult;
}

const SOUND_BASE_RADIUS: Record<SoundEventKind, number> = {
  footstep: 13,
  gunshot: 34,
  bomb_plant: 44,
  bomb_defuse: 40,
  teammate_death: 48,
};

const SOUND_PRIORITY: Record<SoundEventKind, number> = {
  footstep: 1,
  gunshot: 2,
  teammate_death: 3,
  bomb_plant: 4,
  bomb_defuse: 5,
};

/**
 * Evaluates how a bot reacts to an audible gameplay event (gunshot, footstep,
 * teammate death, bomb plant, or bomb defuse), scaled by difficulty hearing multiplier.
 */
export function evaluateSoundReaction(
  botX: number,
  botZ: number,
  soundX: number,
  soundZ: number,
  kind: SoundEventKind,
  diff: BotDifficulty | 'normal',
  botTeam: TeamId,
  sourceTeam?: TeamId,
): SoundReactionResult {
  if (
    sourceTeam &&
    sourceTeam === botTeam &&
    kind !== 'bomb_plant' &&
    kind !== 'bomb_defuse' &&
    kind !== 'teammate_death'
  ) {
    return { heard: false, priority: 0, state: 'search', investigateX: soundX, investigateZ: soundZ };
  }
  const cfg = BOT_DIFFICULTY_CONFIG[resolveBotDifficulty(diff)];
  const baseRadius = SOUND_BASE_RADIUS[kind];
  const heard = canHearSound(botX, botZ, soundX, soundZ, baseRadius, cfg.hearMult);
  if (!heard) {
    return { heard: false, priority: 0, state: 'search', investigateX: soundX, investigateZ: soundZ };
  }

  let state: 'search' | 'defuse' | 'plant' = 'search';
  if (kind === 'bomb_plant' && botTeam === 'blue') state = 'defuse';
  else if (kind === 'bomb_defuse' && botTeam === 'red') state = 'search';

  return {
    heard: true,
    priority: SOUND_PRIORITY[kind],
    state,
    investigateX: soundX,
    investigateZ: soundZ,
  };
}

/**
 * Creates a decaying intel record when a teammate dies so nearby allies can
 * trade or rotate toward the last known danger zone without wallhacking live positions.
 */
export function createTeammateDeathIntel(
  deathX: number,
  deathY: number,
  deathZ: number,
  killerLastX?: number,
  killerLastY?: number,
  killerLastZ?: number,
): IntelMemory {
  const hasKillerApprox =
    killerLastX !== undefined &&
    killerLastZ !== undefined &&
    Number.isFinite(killerLastX) &&
    Number.isFinite(killerLastZ);
  return {
    x: hasKillerApprox ? killerLastX! : safeFinite(deathX),
    y: hasKillerApprox ? safeFinite(killerLastY ?? deathY) : safeFinite(deathY),
    z: hasKillerApprox ? killerLastZ! : safeFinite(deathZ),
    ageSec: 0,
    source: 'teammate_death',
    confidence: hasKillerApprox ? 0.78 : 0.6,
  };
}

/**
 * Advances an intel memory age and confidence in-place (zero allocation for mobile loops).
 * Returns false once intel expires.
 */
export function updateIntelMemory(mem: IntelMemory, dt: number, maxAgeSec = 6.5): boolean {
  mem.ageSec += Math.max(0, safeFinite(dt));
  if (mem.ageSec >= maxAgeSec) {
    mem.confidence = 0;
    return false;
  }
  const decay = 1 - mem.ageSec / maxAgeSec;
  if (mem.confidence > decay) mem.confidence = decay;
  return true;
}

export function nearestWaypointId(waypoints: WaypointNode[], x: number, y: number, z: number): number {
  if (!Array.isArray(waypoints) || waypoints.length === 0) return 0;
  const sx = safeFinite(x);
  const sy = safeFinite(y);
  const sz = safeFinite(z);
  let bestId = waypoints[0].id;
  let bestD = Infinity;
  for (let i = 0; i < waypoints.length; i++) {
    const wp = waypoints[i];
    if (!Number.isFinite(wp.x) || !Number.isFinite(wp.y) || !Number.isFinite(wp.z)) continue;
    const d = Math.hypot(wp.x - sx, (wp.y - sy) * 1.4, wp.z - sz);
    if (d < bestD) {
      bestD = d;
      bestId = wp.id;
    }
  }
  return bestId;
}

/**
 * Checks whether a straight horizontal segment from (ax, az) to (bx, bz)
 * stays clear of solid obstacles with capsule wall clearance.
 *
 * Signature matches `src/game/engine.ts` call sites:
 * `isSegmentClear(ax, az, bx, bz, y, radius, solids)`
 */
export function isSegmentClear(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  y: number,
  radius: number,
  solids: SolidBox[],
): boolean {
  if (!Array.isArray(solids) || solids.length === 0) return true;
  if (
    !Number.isFinite(ax) ||
    !Number.isFinite(az) ||
    !Number.isFinite(bx) ||
    !Number.isFinite(bz) ||
    !Number.isFinite(y)
  ) {
    return false;
  }
  const r = Math.max(0.25, safeFinite(radius, 0.5));
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return true;
  const steps = Math.max(2, Math.ceil(dist / Math.max(0.45, r * 0.85)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isPointBlockedBySolids(ax + dx * t, y, az + dz * t, r, solids).blocked) {
      return false;
    }
  }
  return true;
}

/**
 * Standard A* shortest-path search over any map's waypoint graph (supports
 * flat arenas as well as multi-level maps like Karvansara, Night Port, and Night Harbor).
 * Optional `solids` adds a cost penalty for blocked direct segments so bots
 * prefer clean navigable corridors.
 */
export function findWaypointPath(
  waypoints: WaypointNode[],
  startId: number,
  goalId: number,
  solids?: SolidBox[],
): number[] {
  if (!Array.isArray(waypoints) || waypoints.length === 0) return [];
  const byId = new Map<number, WaypointNode>();
  for (const wp of waypoints) byId.set(wp.id, wp);
  if (!byId.has(startId) || !byId.has(goalId)) return [byId.has(goalId) ? goalId : waypoints[0].id];
  if (startId === goalId) return [startId];

  const goal = byId.get(goalId)!;
  const heuristic = (wp: WaypointNode) =>
    Math.hypot(wp.x - goal.x, (wp.y - goal.y) * 1.25, wp.z - goal.z);

  const open = new Set<number>([startId]);
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[startId, 0]]);
  const fScore = new Map<number, number>([[startId, heuristic(byId.get(startId)!)]]);

  let guard = 0;
  while (open.size > 0 && guard++ < 1024) {
    let current = -1;
    let lowestF = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        current = id;
      }
    }
    if (current === goalId) {
      const path: number[] = [current];
      let c: number | undefined = cameFrom.get(current);
      while (c !== undefined) {
        path.unshift(c);
        c = cameFrom.get(c);
      }
      return path;
    }

    open.delete(current);
    const curNode = byId.get(current);
    if (!curNode) break;
    const curG = gScore.get(current) ?? Infinity;

    for (const nId of curNode.neighbors) {
      const neighbor = byId.get(nId);
      if (!neighbor) continue;
      const dy = Math.abs(neighbor.y - curNode.y);
      let stepCost = Math.hypot(neighbor.x - curNode.x, dy * 1.4, neighbor.z - curNode.z);
      if (Array.isArray(solids) && solids.length > 0) {
        const midY = (curNode.y + neighbor.y) * 0.5;
        const clear = isSegmentClear(
          curNode.x,
          curNode.z,
          neighbor.x,
          neighbor.z,
          midY,
          0.42,
          solids,
        );
        if (!clear) stepCost += 18;
      }
      const tentativeG = curG + stepCost;
      if (tentativeG < (gScore.get(nId) ?? Infinity)) {
        cameFrom.set(nId, current);
        gScore.set(nId, tentativeG);
        fScore.set(nId, tentativeG + heuristic(neighbor));
        open.add(nId);
      }
    }
  }
  return [goalId];
}

/**
 * Smooths an A* waypoint path by skipping redundant intermediate nodes when
 * a clear straight line with full wall clearance exists.
 *
 * Signature matches `src/game/engine.ts` call sites:
 * `smoothWaypointPath(waypoints, pathIds, botY, solids, clearanceRadius)`
 */
export function smoothWaypointPath(
  waypoints: WaypointNode[],
  pathIds: number[],
  botY: number,
  solids: SolidBox[],
  clearanceRadius = 0.56,
): number[] {
  if (!Array.isArray(pathIds) || pathIds.length <= 2) return Array.isArray(pathIds) ? pathIds : [];
  if (!Array.isArray(solids) || solids.length === 0 || !Number.isFinite(botY)) return pathIds;
  const byId = new Map<number, WaypointNode>();
  for (const wp of waypoints) byId.set(wp.id, wp);

  const out: number[] = [pathIds[0]];
  let anchorIdx = 0;
  while (anchorIdx < pathIds.length - 1) {
    const anchor = byId.get(pathIds[anchorIdx]);
    if (!anchor) break;
    let furthest = anchorIdx + 1;
    for (let j = pathIds.length - 1; j > anchorIdx + 1; j--) {
      const cand = byId.get(pathIds[j]);
      if (!cand) continue;
      // Don't skip vertical floor changes (ramps/stairs/bridges)
      if (Math.abs(cand.y - anchor.y) > 0.65) continue;
      if (isSegmentClear(anchor.x, anchor.z, cand.x, cand.z, botY, clearanceRadius, solids)) {
        furthest = j;
        break;
      }
    }
    out.push(pathIds[furthest]);
    anchorIdx = furthest;
  }
  return out;
}

/**
 * Lightweight 2D A* navigation-grid fallback for escaping corners or routing
 * around arbitrary obstacles when waypoint links are blocked.
 * Always returns finite coordinates and falls back to the closest reached node
 * if the iteration budget is exhausted around complex geometry.
 *
 * Signature matches `src/game/engine.ts` call sites:
 * `findGridPathFallback(startX, startZ, goalX, goalZ, y, solids, halfSize, cellSize, clearance)`
 */
export function findGridPathFallback(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  y: number,
  solids: SolidBox[],
  halfSize: number,
  cellSize = 2.0,
  clearance = 0.58,
): { x: number; z: number }[] {
  if (
    !Number.isFinite(startX) ||
    !Number.isFinite(startZ) ||
    !Number.isFinite(goalX) ||
    !Number.isFinite(goalZ) ||
    !Number.isFinite(halfSize) ||
    halfSize <= 2
  ) {
    return [];
  }
  if (!Array.isArray(solids)) return [{ x: goalX, z: goalZ }];

  const safeCell = Math.max(0.8, safeFinite(cellSize, 2.0));
  const safeY = safeFinite(y, 0);
  const safeClearance = Math.max(0.3, Math.min(0.65, safeFinite(clearance, 0.5)));
  const limit = Math.max(3, halfSize - 1.2);
  const cols = Math.max(4, Math.floor((limit * 2) / safeCell));
  const toGrid = (v: number) => Math.max(0, Math.min(cols - 1, Math.round((v + limit) / safeCell)));
  const toWorld = (g: number) => -limit + g * safeCell;
  const key = (gx: number, gz: number) => `${gx},${gz}`;

  const sx = toGrid(startX);
  const sz = toGrid(startZ);
  const ex = toGrid(goalX);
  const ez = toGrid(goalZ);
  if (sx === ex && sz === ez) return [{ x: goalX, z: goalZ }];

  const startIdx = sx + sz * cols;
  const goalIdx = ex + ez * cols;
  const open: number[] = [startIdx];
  const openSet = new Set<number>(open);
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[startIdx, 0]]);
  const fScore = new Map<number, number>([[startIdx, Math.hypot(ex - sx, ez - sz)]]);
  const blockedCache = new Map<string, boolean>();
  const isBlockedCell = (gx: number, gz: number) => {
    if (gx === sx && gz === sz) return false;
    if (gx === ex && gz === ez) return false;
    const k = key(gx, gz);
    const cached = blockedCache.get(k);
    if (cached !== undefined) return cached;
    const b = isPointBlockedBySolids(toWorld(gx), safeY, toWorld(gz), safeClearance, solids).blocked;
    blockedCache.set(k, b);
    return b;
  };

  const dirs: [number, number, number][] = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414],
  ];

  let iter = 0;
  let bestReachedIdx = startIdx;
  let bestReachedH = Math.hypot(ex - sx, ez - sz);

  while (open.length > 0 && iter++ < 650) {
    let bestI = 0;
    let bestF = fScore.get(open[0]) ?? Infinity;
    for (let i = 1; i < open.length; i++) {
      const f = fScore.get(open[i]) ?? Infinity;
      if (f < bestF) { bestF = f; bestI = i; }
    }
    const cur = open.splice(bestI, 1)[0];
    openSet.delete(cur);
    if (cur === goalIdx) {
      bestReachedIdx = cur;
      break;
    }
    const cx = cur % cols;
    const cz = Math.floor(cur / cols);
    const ch = Math.hypot(ex - cx, ez - cz);
    if (ch < bestReachedH) {
      bestReachedH = ch;
      bestReachedIdx = cur;
    }
    const cg = gScore.get(cur) ?? Infinity;
    for (const [dx, dz, cost] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= cols) continue;
      if (isBlockedCell(nx, nz)) continue;
      // Avoid corner-cutting diagonals
      if (dx !== 0 && dz !== 0 && (isBlockedCell(cx + dx, cz) || isBlockedCell(cx, cz + dz))) continue;
      const nIdx = nx + nz * cols;
      const tentG = cg + cost;
      if (tentG < (gScore.get(nIdx) ?? Infinity)) {
        cameFrom.set(nIdx, cur);
        gScore.set(nIdx, tentG);
        fScore.set(nIdx, tentG + Math.hypot(ex - nx, ez - nz));
        if (!openSet.has(nIdx)) { open.push(nIdx); openSet.add(nIdx); }
      }
    }
  }

  if (bestReachedIdx === startIdx) return [];
  const pts: { x: number; z: number }[] = [];
  let c: number | undefined = bestReachedIdx;
  while (c !== undefined && c !== startIdx) {
    const cx = c % cols;
    const cz = Math.floor(c / cols);
    pts.unshift({ x: toWorld(cx), z: toWorld(cz) });
    c = cameFrom.get(c);
  }
  return pts;
}

/**
 * Splits a team across distinct left / center / right arena lanes so teammates
 * do not bunch up in a single corridor.
 */
export function assignTeamLaneWaypoint(
  waypoints: WaypointNode[],
  team: TeamId,
  slotIndex: number,
  teamSize: number,
): number {
  if (!Array.isArray(waypoints) || waypoints.length === 0) return 0;
  const targetZ = team === 'blue' ? -10 : 10;
  const safeSize = Math.max(1, teamSize);
  const ratio = safeSize <= 1 ? 0.5 : Math.max(0, Math.min(1, slotIndex / (safeSize - 1)));
  const desiredX = (ratio - 0.5) * 28;
  let bestId = waypoints[0].id;
  let bestScore = Infinity;
  for (let i = 0; i < waypoints.length; i++) {
    const wp = waypoints[i];
    if (!Number.isFinite(wp.x) || !Number.isFinite(wp.z)) continue;
    const score = Math.hypot(wp.x - desiredX, wp.z - targetZ);
    if (score < bestScore) {
      bestScore = score;
      bestId = wp.id;
    }
  }
  return bestId;
}

/**
 * Assigns coordinated team roles for bomb-site push/defend play.
 */
export function assignTeamRoles(
  team: TeamId,
  botIds: string[],
  personalities: Record<string, BotPersonality>,
  bombCarrierId?: string | null,
  defuseKitBotIds?: Set<string>,
): Record<string, BotTeamRole> {
  const roles: Record<string, BotTeamRole> = {};
  if (botIds.length === 0) return roles;

  if (team === 'red') {
    const planterId = bombCarrierId && botIds.includes(bombCarrierId)
      ? bombCarrierId
      : botIds.find((id) => personalities[id] === 'support') ?? botIds[0];
    roles[planterId] = 'planter';

    let entryAssigned = false;
    let lurkAssigned = false;
    for (const id of botIds) {
      if (roles[id]) continue;
      if (!entryAssigned && personalities[id] === 'rusher') {
        roles[id] = 'entry';
        entryAssigned = true;
      } else if (!lurkAssigned && personalities[id] === 'sniper') {
        roles[id] = 'lurk';
        lurkAssigned = true;
      } else if (!entryAssigned) {
        roles[id] = 'entry';
        entryAssigned = true;
      } else {
        roles[id] = 'support';
      }
    }
  } else {
    const defuserId = botIds.find((id) => defuseKitBotIds?.has(id))
      ?? botIds.find((id) => personalities[id] === 'support')
      ?? botIds[0];
    roles[defuserId] = 'defuser';

    let anchorAssigned = false;
    let entryAssigned = false;
    for (const id of botIds) {
      if (roles[id]) continue;
      if (!anchorAssigned && personalities[id] === 'sniper') {
        roles[id] = 'anchor';
        anchorAssigned = true;
      } else if (!entryAssigned && personalities[id] === 'rusher') {
        roles[id] = 'entry';
        entryAssigned = true;
      } else if (!anchorAssigned) {
        roles[id] = 'anchor';
        anchorAssigned = true;
      } else {
        roles[id] = 'support';
      }
    }
  }
  return roles;
}

/**
 * Plans a coordinated Attacker (Red) execute onto a single chosen bomb site
 * with staggered entry / support / planter / lurk timing.
 */
export function planTeamSiteExecute(params: {
  botIds: string[];
  personalities: Record<string, BotPersonality>;
  bombCarrierId?: string | null;
  targetSite: TeamSiteId;
  roundElapsedSec?: number;
  executeTimeSec?: number;
}): TeamTacticPlan {
  const roles = assignTeamRoles('red', params.botIds, params.personalities, params.bombCarrierId);
  const executeTimeSec = params.executeTimeSec ?? 12;
  const elapsed = params.roundElapsedSec ?? 0;
  const assignments: Record<string, TeamRoleAssignment> = {};
  const altSite: TeamSiteId = params.targetSite === 'A' ? 'B' : 'A';

  for (const id of params.botIds) {
    const role = roles[id] ?? 'support';
    let delaySec = 0.6;
    let holdRadius = 6.5;
    let site: TeamSiteId = params.targetSite;

    if (role === 'entry') {
      delaySec = 0;
      holdRadius = 4.0;
    } else if (role === 'support') {
      delaySec = 0.6;
      holdRadius = 7.0;
    } else if (role === 'planter') {
      delaySec = 1.2;
      holdRadius = 2.8;
    } else if (role === 'lurk') {
      delaySec = 1.8;
      holdRadius = 11.0;
      site = elapsed >= executeTimeSec + 4 ? params.targetSite : altSite;
    }

    assignments[id] = { role, site, delaySec, holdRadius };
  }

  return {
    team: 'red',
    targetSite: params.targetSite,
    phase: elapsed >= executeTimeSec ? 'execute' : 'setup',
    executeTimeSec,
    assignments,
  };
}

/**
 * Splits Defenders (Blue) across both bomb sites (A & B) with balanced anchors
 * and a defuser ready to rotate cleanly on confirmed intel or bomb plant.
 */
export function planDefenderSiteSplit(params: {
  botIds: string[];
  personalities: Record<string, BotPersonality>;
  defuseKitBotIds?: Set<string>;
  preferredPrimarySite?: TeamSiteId;
}): TeamTacticPlan {
  const roles = assignTeamRoles('blue', params.botIds, params.personalities, null, params.defuseKitBotIds);
  const primary: TeamSiteId = params.preferredPrimarySite ?? 'A';
  const secondary: TeamSiteId = primary === 'A' ? 'B' : 'A';
  const assignments: Record<string, TeamRoleAssignment> = {};

  let aCount = 0;
  let bCount = 0;
  for (const id of params.botIds) {
    const role = roles[id] ?? 'support';
    const site: TeamSiteId = aCount <= bCount ? primary : secondary;
    if (site === primary) aCount += 1;
    else bCount += 1;

    assignments[id] = {
      role,
      site,
      delaySec: 0,
      holdRadius: role === 'anchor' ? 7.5 : role === 'defuser' ? 5.5 : 8.5,
    };
  }

  return {
    team: 'blue',
    targetSite: primary,
    phase: 'hold',
    executeTimeSec: 0,
    assignments,
  };
}

/**
 * Decides when defenders should rotate to a bomb site: rotates only when the
 * bomb is planted or fresh, credible intel confirms enemy presence at that site.
 */
export function evaluateDefenderRotation(params: {
  currentSite: TeamSiteId;
  bombPlanted: boolean;
  plantedSite?: TeamSiteId;
  confirmedIntelSite?: TeamSiteId | null;
  intelAgeSec?: number;
  confirmedEnemiesAtSite?: number;
}): { shouldRotate: boolean; targetSite: TeamSiteId; urgency: number } {
  if (params.bombPlanted && params.plantedSite) {
    return {
      shouldRotate: params.currentSite !== params.plantedSite,
      targetSite: params.plantedSite,
      urgency: 1.0,
    };
  }

  const age = params.intelAgeSec ?? Infinity;
  const count = params.confirmedEnemiesAtSite ?? 0;
  if (params.confirmedIntelSite && age <= 6.0 && count >= 1) {
    const urgency = Math.min(0.95, 0.45 + count * 0.18 + Math.max(0, 1 - age / 6.0) * 0.25);
    return {
      shouldRotate: params.currentSite !== params.confirmedIntelSite && urgency >= 0.55,
      targetSite: params.confirmedIntelSite,
      urgency,
    };
  }

  return { shouldRotate: false, targetSite: params.currentSite, urgency: 0 };
}

/**
 * Computes a lightweight cover-edge peek pattern (`jiggle`, `shoulder`, or `swing`)
 * perpendicular to the threat line-of-sight so bots bait shots or gather info cleanly.
 */
export function computeCoverPeek(params: {
  coverX: number;
  coverZ: number;
  threatX: number;
  threatZ: number;
  elapsedSec: number;
  diff: BotDifficulty | 'normal';
  personality: BotPersonality;
  lowHp?: boolean;
  side?: 1 | -1;
}): PeekDecision {
  const d = resolveBotDifficulty(params.diff);
  const tuning = BOT_DIFFICULTY_TUNING[d];
  const side = params.side ?? 1;

  const tx = params.threatX - params.coverX;
  const tz = params.threatZ - params.coverZ;
  const tLen = Math.hypot(tx, tz) || 1;
  const perpX = (-tz / tLen) * side;
  const perpZ = (tx / tLen) * side;

  let kind: PeekKind = 'jiggle';
  if (params.lowHp) {
    kind = 'jiggle';
  } else if (params.personality === 'rusher' && tuning.peekAggression >= 0.5) {
    kind = 'swing';
  } else if (params.personality === 'sniper') {
    kind = 'shoulder';
  }

  const period = tuning.jiggleIntervalSec;
  const cycle = (Math.max(0, safeFinite(params.elapsedSec)) % period) / period;
  const peekWidth = kind === 'swing' ? 1.55 : kind === 'shoulder' ? 0.9 : 1.1;
  const exposeFrac = kind === 'swing' ? 0.55 : kind === 'shoulder' ? 0.28 : 0.34;
  const exposed = cycle < exposeFrac;

  const amount = exposed ? peekWidth : 0;
  return {
    kind,
    offsetX: perpX * amount,
    offsetZ: perpZ * amount,
    exposeDurationSec: period * exposeFrac,
    hideDurationSec: period * (1 - exposeFrac),
    returnToCover: !exposed,
  };
}

/**
 * Controlled burst-fire plan scaled by weapon category, target distance, and difficulty.
 */
export function computeBurstPlan(
  weaponId: string,
  distMeters: number,
  diff: BotDifficulty | 'normal',
): BurstPlan {
  const cfg = BOT_DIFFICULTY_CONFIG[resolveBotDifficulty(diff)];
  const item = ARSENAL_MAP[weaponId];
  const sub = item?.subType ?? 'rifle';
  const baseShotDelay = 1 / Math.max(0.7, item?.fireRate ?? 6);
  const d = safeFinite(distMeters, 15);

  if (sub === 'sniper' || sub === 'shotgun') {
    return {
      shotsInBurst: 1,
      pauseSec: Math.max(0.55, cfg.burstPauseSec * 1.4),
      shotDelaySec: Math.max(0.65, baseShotDelay),
      strafeWhileFiring: sub === 'shotgun',
    };
  }

  if (sub === 'pistol') {
    return {
      shotsInBurst: d > 18 ? 2 : 3,
      pauseSec: cfg.burstPauseSec * 0.95,
      shotDelaySec: Math.max(0.18, baseShotDelay * 1.45),
      strafeWhileFiring: true,
    };
  }

  if (sub === 'smg' && d < 14) {
    return {
      shotsInBurst: cfg.burstMax + 2,
      pauseSec: Math.max(0.2, cfg.burstPauseSec * 0.72),
      shotDelaySec: Math.max(0.1, baseShotDelay * 1.15),
      strafeWhileFiring: true,
    };
  }

  const longRange = d > 22;
  return {
    shotsInBurst: longRange ? Math.max(2, cfg.burstMin) : cfg.burstMax,
    pauseSec: longRange ? cfg.burstPauseSec * 1.35 : cfg.burstPauseSec,
    shotDelaySec: longRange ? Math.max(0.24, baseShotDelay * 1.75) : Math.max(0.14, baseShotDelay * 1.25),
    strafeWhileFiring: !longRange || sub === 'smg',
  };
}

/**
 * Evaluates individual combat survival priority: low-HP retreat, reload behind
 * cover, peeking from cover, holding an angle, or direct engagement.
 */
export function evaluateSurvivalAction(params: {
  hp: number;
  ammoInMag: number;
  magSize: number;
  hasVisibleThreat: boolean;
  hasCoverNearby: boolean;
  holdingSiteAngle?: boolean;
  diff: BotDifficulty | 'normal';
}): SurvivalDecision {
  const tuning = BOT_DIFFICULTY_TUNING[resolveBotDifficulty(params.diff)];
  const magRatio = params.magSize > 0 ? params.ammoInMag / params.magSize : 1;

  if (params.hp <= tuning.retreatHpThreshold && params.hasVisibleThreat) {
    return 'retreat';
  }
  if (params.ammoInMag <= 0 || (magRatio <= tuning.reloadLowRatio && params.hasCoverNearby)) {
    return 'reload_cover';
  }
  if (params.hasVisibleThreat && params.hasCoverNearby && params.hp <= 60) {
    return 'peek';
  }
  if (!params.hasVisibleThreat && params.holdingSiteAngle) {
    return 'hold_angle';
  }
  return 'fight';
}

/**
 * Picks a safe retreat position away from the threat toward nearby cover or a
 * healthy living teammate (bounded single-pass search).
 */
export function pickRetreatSpot(params: {
  botX: number;
  botY: number;
  botZ: number;
  threatX: number;
  threatZ: number;
  solids: SolidBox[];
  halfSize: number;
  teammates?: { x: number; z: number; hp: number }[];
}): { x: number; z: number } | null {
  const cover = pickCoverSpot(
    params.botX,
    params.botY,
    params.botZ,
    params.threatX,
    params.threatZ,
    params.solids,
    params.halfSize,
  );
  if (cover) return cover;

  if (params.teammates && params.teammates.length > 0) {
    let bestAlly: { x: number; z: number } | null = null;
    let bestScore = Infinity;
    const botThreatDist = Math.hypot(params.botX - params.threatX, params.botZ - params.threatZ);
    for (let i = 0; i < params.teammates.length; i++) {
      const ally = params.teammates[i];
      if (ally.hp < 40) continue;
      if (!Number.isFinite(ally.x) || !Number.isFinite(ally.z)) continue;
      const allyThreatDist = Math.hypot(ally.x - params.threatX, ally.z - params.threatZ);
      if (allyThreatDist + 1 < botThreatDist) continue;
      const d = Math.hypot(ally.x - params.botX, ally.z - params.botZ);
      if (d < 2 || d > 28) continue;
      if (d < bestScore) {
        bestScore = d;
        bestAlly = { x: ally.x, z: ally.z };
      }
    }
    if (bestAlly) return bestAlly;
  }

  const dx = params.botX - params.threatX;
  const dz = params.botZ - params.threatZ;
  const len = Math.hypot(dx, dz) || 1;
  const limit = Math.max(2, safeFinite(params.halfSize, 24) - 1.6);
  return {
    x: Math.max(-limit, Math.min(limit, safeFinite(params.botX) + (dx / len) * 6.5)),
    z: Math.max(-limit, Math.min(limit, safeFinite(params.botZ) + (dz / len) * 6.5)),
  };
}

/**
 * Decides whether and which tactical grenade (smoke/flash/HE) to throw on site
 * executes, choke holds, cover flushes, low-HP retreats, or bomb defuses.
 */
export function decideTacticalGrenade(params: {
  grenades: GrenadeKind[];
  cooldownSec: number;
  diff: BotDifficulty | 'normal';
  situation: 'execute' | 'choke_hold' | 'retreat' | 'defuse' | 'flush_cover' | 'idle';
  targetX: number;
  targetY: number;
  targetZ: number;
  botX: number;
  botZ: number;
  rand?: number;
}): GrenadeDecision {
  const none: GrenadeDecision = {
    shouldThrow: false,
    kind: null,
    targetX: params.targetX,
    targetY: params.targetY,
    targetZ: params.targetZ,
    reason: 'none',
    cooldownSec: 0,
  };
  if (params.cooldownSec > 0 || !Array.isArray(params.grenades) || params.grenades.length === 0 || params.situation === 'idle') {
    return none;
  }

  const d = resolveBotDifficulty(params.diff);
  const cfg = BOT_DIFFICULTY_CONFIG[d];
  const tuning = BOT_DIFFICULTY_TUNING[d];
  const dist = Math.hypot(params.targetX - params.botX, params.targetZ - params.botZ);
  if (!Number.isFinite(dist) || dist < 4.5 || dist > 28) return none;

  const r = Math.max(0, Math.min(1, safeFinite(params.rand ?? Math.random(), 0.5)));
  if (r > Math.min(0.95, cfg.grenadeChance + 0.25)) return none;

  const has = (k: GrenadeKind) => params.grenades.includes(k);
  let kind: GrenadeKind | null = null;
  let reason: GrenadeReason = 'none';

  if (params.situation === 'defuse' && has('smoke')) {
    kind = 'smoke';
    reason = 'defuse_smoke';
  } else if (params.situation === 'retreat' && has('smoke')) {
    kind = 'smoke';
    reason = 'retreat_smoke';
  } else if (params.situation === 'execute') {
    if (has('smoke')) {
      kind = 'smoke';
      reason = 'execute_smoke';
    } else if (has('flash')) {
      kind = 'flash';
      reason = 'execute_flash';
    }
  } else if (params.situation === 'choke_hold' && has('he')) {
    kind = 'he';
    reason = 'choke_he';
  } else if (params.situation === 'flush_cover') {
    if (has('he')) {
      kind = 'he';
      reason = 'flush_cover';
    } else if (has('flash')) {
      kind = 'flash';
      reason = 'flush_cover';
    }
  }

  if (!kind) return none;

  const scatter = (1 - tuning.utilityAccuracy) * 2.8;
  const offsetX = (r - 0.5) * 2 * scatter;
  const offsetZ = ((r * 7.31) % 1 - 0.5) * 2 * scatter;

  return {
    shouldThrow: true,
    kind,
    targetX: params.targetX + offsetX,
    targetY: params.targetY,
    targetZ: params.targetZ + offsetZ,
    reason,
    cooldownSec: 6.5,
  };
}

/**
 * Reliable bomb-objective decision helper for Red (pickup, plant, guard)
 * and Blue (move to planted bomb, defuse, guard).
 */
export function decideBombAction(params: {
  team: TeamId;
  bombPlanted: boolean;
  hasBomb: boolean;
  bombDropped: boolean;
  distToSite: number;
  distToDroppedBomb?: number;
  hasLineOfSightThreat: boolean;
  hp: number;
  roundTimeLeftSec?: number;
  plantRadius?: number;
  defuseRadius?: number;
}): BombDecision {
  const plantR = params.plantRadius ?? 3.6;
  const defuseR = params.defuseRadius ?? 3.8;

  if (params.team === 'blue') {
    if (!params.bombPlanted) return 'guard_site';
    if (params.hasLineOfSightThreat && params.hp > 25) return 'none';
    if (params.distToSite <= defuseR) return 'defuse';
    return 'move_to_defuse';
  }

  // Red team
  if (params.bombPlanted) {
    return params.distToSite <= 14 ? 'guard_site' : 'none';
  }
  if (params.hasBomb) {
    if (params.hasLineOfSightThreat && params.hp > 35) return 'none';
    if (params.distToSite <= plantR) return 'plant';
    return 'move_to_plant';
  }
  if (params.bombDropped && (params.distToDroppedBomb ?? Infinity) < 35 && !params.hasLineOfSightThreat) {
    return 'pickup_bomb';
  }
  if ((params.roundTimeLeftSec ?? 99) < 62 && !params.hasLineOfSightThreat) {
    return 'guard_site';
  }
  return 'none';
}

/**
 * Finds the safest cover position right behind a nearby crate/container
 * such that line-of-sight to the threat is blocked by the solid box.
 */
export function pickCoverSpot(
  botX: number,
  botY: number,
  botZ: number,
  threatX: number,
  threatZ: number,
  solids: SolidBox[],
  halfSize: number,
): { x: number; z: number } | null {
  if (
    !Array.isArray(solids) ||
    solids.length === 0 ||
    !Number.isFinite(botX) ||
    !Number.isFinite(botY) ||
    !Number.isFinite(botZ) ||
    !Number.isFinite(threatX) ||
    !Number.isFinite(threatZ)
  ) {
    return null;
  }
  let bestSpot: { x: number; z: number } | null = null;
  let bestScore = Infinity;
  const limit = Math.max(2, safeFinite(halfSize, 24) - 1.6);

  for (const s of solids) {
    if (!s || s.kind === 'wall' || s.kind === 'bridge' || s.kind === 'ground' || s.kind === 'ramp' || s.kind === 'stairs') continue;
    if (!Number.isFinite(s.minX) || !Number.isFinite(s.maxX) || !Number.isFinite(s.minY) || !Number.isFinite(s.maxY) || !Number.isFinite(s.minZ) || !Number.isFinite(s.maxZ)) continue;
    if (s.maxY - s.minY < 1.0) continue;
    const cx = (s.minX + s.maxX) * 0.5;
    const cz = (s.minZ + s.maxZ) * 0.5;
    const distFromBot = Math.hypot(cx - botX, cz - botZ);
    if (distFromBot > 14 || distFromBot < 0.8) continue;

    // Direction away from threat
    const dx = cx - threatX;
    const dz = cz - threatZ;
    const dLen = Math.hypot(dx, dz) || 1;
    const halfW = (s.maxX - s.minX) * 0.5;
    const halfD = (s.maxZ - s.minZ) * 0.5;
    const pad = Math.max(halfW, halfD) + 1.15;

    const candX = Math.max(-limit, Math.min(limit, cx + (dx / dLen) * pad));
    const candZ = Math.max(-limit, Math.min(limit, cz + (dz / dLen) * pad));
    const blocked = !hasLineOfSight(candX, botY + 1.3, candZ, threatX, botY + 1.25, threatZ, solids);
    if (!blocked) continue;

    const moveDist = Math.hypot(candX - botX, candZ - botZ);
    if (moveDist < bestScore) {
      bestScore = moveDist;
      bestSpot = { x: candX, z: candZ };
    }
  }
  return bestSpot;
}

/**
 * Picks a tactical angle-holding spot near cover with a clear sightline toward
 * a watched area (bomb site, chokepoint, or last-known enemy position).
 */
export function pickAngleHoldSpot(
  botX: number,
  botY: number,
  botZ: number,
  watchX: number,
  watchZ: number,
  solids: SolidBox[],
  halfSize: number,
): { x: number; z: number; aimYaw: number } | null {
  if (
    !Array.isArray(solids) ||
    solids.length === 0 ||
    !Number.isFinite(botX) ||
    !Number.isFinite(botY) ||
    !Number.isFinite(botZ) ||
    !Number.isFinite(watchX) ||
    !Number.isFinite(watchZ)
  ) {
    return null;
  }
  let best: { x: number; z: number; aimYaw: number } | null = null;
  let bestScore = Infinity;
  const limit = Math.max(2, safeFinite(halfSize, 24) - 1.6);

  for (const s of solids) {
    if (!s || s.kind === 'wall' || s.kind === 'bridge' || s.kind === 'ground' || s.kind === 'ramp' || s.kind === 'stairs') continue;
    if (!Number.isFinite(s.minX) || !Number.isFinite(s.maxX) || !Number.isFinite(s.minY) || !Number.isFinite(s.maxY) || !Number.isFinite(s.minZ) || !Number.isFinite(s.maxZ)) continue;
    if (s.maxY - s.minY < 1.0) continue;
    const cx = (s.minX + s.maxX) * 0.5;
    const cz = (s.minZ + s.maxZ) * 0.5;
    const distFromBot = Math.hypot(cx - botX, cz - botZ);
    if (distFromBot > 18 || distFromBot < 0.8) continue;

    const wx = watchX - cx;
    const wz = watchZ - cz;
    const wLen = Math.hypot(wx, wz) || 1;
    const perpX = -wz / wLen;
    const perpZ = wx / wLen;
    const halfW = (s.maxX - s.minX) * 0.5;
    const halfD = (s.maxZ - s.minZ) * 0.5;
    const cornerOffset = Math.max(halfW, halfD) + 0.95;

    for (const side of [-1, 1]) {
      const sx = Math.max(-limit, Math.min(limit, cx + perpX * side * cornerOffset));
      const sz = Math.max(-limit, Math.min(limit, cz + perpZ * side * cornerOffset));
      if (isPointBlockedBySolids(sx, botY, sz, 0.45, solids).blocked) continue;
      if (!hasLineOfSight(sx, botY + 1.3, sz, watchX, botY + 1.25, watchZ, solids)) continue;
      const moveDist = Math.hypot(sx - botX, sz - botZ);
      const watchDist = Math.hypot(sx - watchX, sz - watchZ);
      const idealWatchDist = Math.abs(watchDist - 12);
      const score = moveDist * 0.85 + idealWatchDist * 0.45;
      if (score < bestScore) {
        bestScore = score;
        best = { x: sx, z: sz, aimYaw: Math.atan2(-(watchX - sx), -(watchZ - sz)) };
      }
    }
  }
  return best;
}

/**
 * Picks a lateral flanking waypoint perpendicular to the threat line-of-sight.
 */
export function pickFlankWaypoint(
  waypoints: WaypointNode[],
  botX: number,
  botZ: number,
  threatX: number,
  threatZ: number,
): number {
  if (!Array.isArray(waypoints) || waypoints.length === 0) return 0;
  const tx = safeFinite(threatX) - safeFinite(botX);
  const tz = safeFinite(threatZ) - safeFinite(botZ);
  const len = Math.hypot(tx, tz) || 1;
  const perpX = -tz / len;
  const perpZ = tx / len;
  const desiredX = (safeFinite(botX) + safeFinite(threatX)) * 0.5 + perpX * 14;
  const desiredZ = (safeFinite(botZ) + safeFinite(threatZ)) * 0.5 + perpZ * 14;

  let bestId = waypoints[0].id;
  let bestScore = Infinity;
  for (const wp of waypoints) {
    if (!Number.isFinite(wp.x) || !Number.isFinite(wp.z)) continue;
    const score = Math.hypot(wp.x - desiredX, wp.z - desiredZ);
    if (score < bestScore) {
      bestScore = score;
      bestId = wp.id;
    }
  }
  return bestId;
}

export function pickCombatStrafeDir(
  currentDir: 1 | -1,
  timeSinceFlip: number,
  rand = Math.random(),
): { dir: 1 | -1; flipped: boolean } {
  const safeDir: 1 | -1 = currentDir === -1 ? -1 : 1;
  const t = safeFinite(timeSinceFlip, 0);
  const r = safeFinite(rand, 0.5);
  if (t < 0.75) return { dir: safeDir, flipped: false };
  if (r < 0.045 || t > 2.2) {
    return { dir: safeDir === 1 ? -1 : 1, flipped: true };
  }
  return { dir: safeDir, flipped: false };
}

export interface BotStuckState {
  lastX: number;
  lastZ: number;
  stuckTimer: number;
  recoveryTimer: number;
  recoveryDir: 1 | -1;
  recoveryAngle: number;
}

export const STUCK_REPATH_THRESHOLD_SEC = 1.0;

export function createBotStuckState(x: number, z: number): BotStuckState {
  return {
    lastX: safeFinite(x),
    lastZ: safeFinite(z),
    stuckTimer: 0,
    recoveryTimer: 0,
    recoveryDir: 1,
    recoveryAngle: 0,
  };
}

/**
 * Checks whether a horizontal bot cylinder at (x, y, z) overlaps any blocking solid.
 * Skips floor slabs, ramps, stairs, overhead ceilings, walkable bridge/deck tops
 * the bot is standing on, and tiny step-ups so multi-level maps never block bots.
 */
export function isPointBlockedBySolids(
  x: number,
  y: number,
  z: number,
  radius: number,
  solids: SolidBox[],
): { blocked: boolean; normalX: number; normalZ: number } {
  if (
    !Array.isArray(solids) ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(z) ||
    !Number.isFinite(radius) ||
    radius <= 0
  ) {
    return { blocked: false, normalX: 0, normalZ: 0 };
  }
  const footY = y + 0.45;
  const headY = y + 1.7;
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!s) continue;
    if (s.kind === 'ground' || s.kind === 'ramp' || s.kind === 'stairs') continue;
    if (
      !Number.isFinite(s.minX) ||
      !Number.isFinite(s.maxX) ||
      !Number.isFinite(s.minY) ||
      !Number.isFinite(s.maxY) ||
      !Number.isFinite(s.minZ) ||
      !Number.isFinite(s.maxZ)
    ) {
      continue;
    }
    // Never let a walkable elevated deck/bridge slab block a bot walking on or stepping onto its lip
    if (s.kind === 'bridge' && s.walkableTop && y >= s.maxY - 0.55) continue;
    if (s.maxY <= footY || s.minY >= headY) continue;
    const closestX = Math.max(s.minX, Math.min(s.maxX, x));
    const closestZ = Math.max(s.minZ, Math.min(s.maxZ, z));
    const dx = x - closestX;
    const dz = z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        return { blocked: true, normalX: dx / dist, normalZ: dz / dist };
      }
      const left = Math.abs(x - s.minX);
      const right = Math.abs(s.maxX - x);
      const front = Math.abs(z - s.minZ);
      const back = Math.abs(s.maxZ - z);
      const m = Math.min(left, right, front, back);
      if (m === left) return { blocked: true, normalX: -1, normalZ: 0 };
      if (m === right) return { blocked: true, normalX: 1, normalZ: 0 };
      if (m === front) return { blocked: true, normalX: 0, normalZ: -1 };
      return { blocked: true, normalX: 0, normalZ: 1 };
    }
  }
  return { blocked: false, normalX: 0, normalZ: 0 };
}

/**
 * Casts near + far forward and angled feelers to steer bots cleanly around walls,
 * crates, and doorways without getting stuck or oscillating.
 * Always returns finite unit vectors.
 */
export function computeObstacleAvoidanceSteer(
  botX: number,
  botY: number,
  botZ: number,
  desiredDirX: number,
  desiredDirZ: number,
  solids: SolidBox[],
  radius = 0.45,
): { steerX: number; steerZ: number; obstacleDetected: boolean } {
  if (
    !Number.isFinite(botX) ||
    !Number.isFinite(botY) ||
    !Number.isFinite(botZ) ||
    !Number.isFinite(desiredDirX) ||
    !Number.isFinite(desiredDirZ)
  ) {
    return { steerX: 0, steerZ: 0, obstacleDetected: false };
  }
  const dLen = Math.hypot(desiredDirX, desiredDirZ);
  if (dLen < 0.001) {
    return { steerX: 0, steerZ: 0, obstacleDetected: false };
  }
  const fx = desiredDirX / dLen;
  const fz = desiredDirZ / dLen;
  const r = Math.max(0.28, safeFinite(radius, 0.45));
  const feelerRadius = Math.max(0.26, r * 0.72);
  const nearDist = r + 0.34;
  const farDist = r + 0.92;

  const isDirBlocked = (dirX: number, dirZ: number) => {
    const nearHit = isPointBlockedBySolids(
      botX + dirX * nearDist,
      botY,
      botZ + dirZ * nearDist,
      feelerRadius,
      solids,
    );
    if (nearHit.blocked) return nearHit;
    return isPointBlockedBySolids(
      botX + dirX * farDist,
      botY,
      botZ + dirZ * farDist,
      feelerRadius,
      solids,
    );
  };

  const centerHit = isDirBlocked(fx, fz);
  if (!centerHit.blocked) {
    return { steerX: fx, steerZ: fz, obstacleDetected: false };
  }

  const angles = [0.55, -0.55, 1.05, -1.05, 1.5, -1.5];
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i];
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rx = fx * ca - fz * sa;
    const rz = fx * sa + fz * ca;
    if (!isDirBlocked(rx, rz).blocked) {
      return { steerX: rx, steerZ: rz, obstacleDetected: true };
    }
  }

  const nx = safeFinite(centerHit.normalX, 0);
  const nz = safeFinite(centerHit.normalZ, 0);
  const dot = fx * nx + fz * nz;
  let sx = fx - nx * dot;
  let sz = fz - nz * dot;
  const sLen = Math.hypot(sx, sz);
  if (sLen < 0.001) {
    sx = -fz;
    sz = fx;
  } else {
    sx /= sLen;
    sz /= sLen;
  }
  return { steerX: sx, steerZ: sz, obstacleDetected: true };
}

/**
 * Slides a desired velocity smoothly along wall normals when a bot brushes
 * against a wall instead of dead-stopping. Always returns finite values.
 */
export function slideVelocityAlongWalls(
  botX: number,
  botY: number,
  botZ: number,
  vx: number,
  vz: number,
  solids: SolidBox[],
  radius = 0.45,
): { vx: number; vz: number } {
  if (
    !Number.isFinite(botX) ||
    !Number.isFinite(botY) ||
    !Number.isFinite(botZ) ||
    !Number.isFinite(vx) ||
    !Number.isFinite(vz)
  ) {
    return { vx: 0, vz: 0 };
  }
  const speed = Math.hypot(vx, vz);
  if (speed < 0.01) return { vx, vz };
  const probe = Math.max(0.32, Math.min(0.45, safeFinite(radius, 0.45)));
  const hit = isPointBlockedBySolids(
    botX + (vx / speed) * probe,
    botY,
    botZ + (vz / speed) * probe,
    Math.max(0.26, safeFinite(radius, 0.45) * 0.85),
    solids,
  );
  if (!hit.blocked) return { vx, vz };
  const dot = vx * hit.normalX + vz * hit.normalZ;
  if (dot >= 0) return { vx, vz };
  return {
    vx: safeFinite(vx - hit.normalX * dot),
    vz: safeFinite(vz - hit.normalZ * dot),
  };
}

/**
 * Picks a recovery waypoint roughly perpendicular to a blocked heading so stuck
 * bots escape corners cleanly.
 */
export function pickRecoveryWaypoint(
  waypoints: WaypointNode[],
  botX: number,
  botZ: number,
  blockedDirX: number,
  blockedDirZ: number,
): number {
  if (!Array.isArray(waypoints) || waypoints.length === 0) return 0;
  const bx = safeFinite(botX);
  const bz = safeFinite(botZ);
  const bdx = safeFinite(blockedDirX, 0);
  const bdz = safeFinite(blockedDirZ, -1);
  const bLen = Math.hypot(bdx, bdz) || 1;
  const fx = bdx / bLen;
  const fz = bdz / bLen;
  let bestId = waypoints[0].id;
  let bestScore = -Infinity;
  for (let i = 0; i < waypoints.length; i++) {
    const wp = waypoints[i];
    if (!Number.isFinite(wp.x) || !Number.isFinite(wp.z)) continue;
    const dx = wp.x - bx;
    const dz = wp.z - bz;
    const d = Math.hypot(dx, dz);
    if (d < 2.2 || d > 22) continue;
    const alignment = (dx * fx + dz * fz) / d;
    // Prefer lateral or backward waypoints to break free of wall traps
    const score = (1 - alignment) * 10 - Math.abs(d - 8) * 0.4;
    if (score > bestScore) {
      bestScore = score;
      bestId = wp.id;
    }
  }
  return bestId;
}

/**
 * Tracks displacement over time and triggers a turn/re-path recovery after
 * 1.0s of negligible progress so bots never stay wedged against walls.
 */
export function updateBotStuckState(
  state: BotStuckState,
  botX: number,
  botZ: number,
  desiredSpeed: number,
  dt: number,
  rand = Math.random(),
): { isStuck: boolean; recoveryYawOffset: number; shouldRepath: boolean } {
  const safeDt = Math.max(0, Math.min(0.25, safeFinite(dt, 0)));
  const safeX = safeFinite(botX, state.lastX);
  const safeZ = safeFinite(botZ, state.lastZ);
  const safeSpeed = Math.max(0, safeFinite(desiredSpeed, 0));

  if (state.recoveryTimer > 0) {
    state.recoveryTimer = Math.max(0, state.recoveryTimer - safeDt);
    state.lastX = safeX;
    state.lastZ = safeZ;
    return {
      isStuck: true,
      recoveryYawOffset: state.recoveryAngle,
      shouldRepath: false,
    };
  }

  const moved = Math.hypot(safeX - state.lastX, safeZ - state.lastZ);
  const expected = Math.max(0.015, safeSpeed * safeDt * 0.3);
  if (safeSpeed > 0.6 && moved < expected) {
    state.stuckTimer += safeDt;
  } else {
    state.stuckTimer = Math.max(0, state.stuckTimer - safeDt * 1.25);
  }
  state.lastX = safeX;
  state.lastZ = safeZ;

  if (state.stuckTimer >= STUCK_REPATH_THRESHOLD_SEC) {
    state.stuckTimer = 0;
    state.recoveryDir = state.recoveryDir === 1 ? -1 : 1;
    const r = Math.max(0, Math.min(1, safeFinite(rand, 0.5)));
    state.recoveryAngle = state.recoveryDir * (1.2 + r * 0.65);
    state.recoveryTimer = 0.65;
    return { isStuck: true, recoveryYawOffset: state.recoveryAngle, shouldRepath: true };
  }

  return { isStuck: false, recoveryYawOffset: 0, shouldRepath: false };
}

export interface BotBuyPlan {
  weaponId: string;
  buyArmor: boolean;
  buyHelmet: boolean;
  buyDefuseKit: boolean;
  grenades: GrenadeKind[];
  cost: number;
}

export function planBotBuy(
  team: TeamId,
  money: number,
  roundNumber: number,
  personality: BotPersonality,
  difficulty: BotDifficulty | 'normal',
  currentWeaponId: string,
  armor: number,
  hasHelmet: boolean,
  isDefuser = team === 'blue',
): BotBuyPlan {
  const diff = resolveBotDifficulty(difficulty);
  const defaultPistol = team === 'blue' ? 'usps' : 'glock18';
  const plan: BotBuyPlan = {
    weaponId: currentWeaponId || defaultPistol,
    buyArmor: false,
    buyHelmet: false,
    buyDefuseKit: false,
    grenades: [],
    cost: 0,
  };

  if (roundNumber === 1) {
    return plan;
  }

  let budget = Math.max(0, safeFinite(money, 0));
  const cfg = BOT_DIFFICULTY_CONFIG[diff];

  // Armor first (survivability wins rounds)
  if (armor < 45 && budget >= 1000 && !hasHelmet) {
    plan.buyArmor = true;
    plan.buyHelmet = true;
    budget -= 1000;
    plan.cost += 1000;
  } else if (armor < 45 && budget >= 650) {
    plan.buyArmor = true;
    budget -= 650;
    plan.cost += 650;
  }

  const curItem = ARSENAL_MAP[currentWeaponId];
  const hasPrimary = curItem && curItem.slot === 'primary';

  if (!hasPrimary) {
    if (personality === 'sniper' && cfg.buyAwpAllowed && budget >= 4750) {
      plan.weaponId = 'awp';
      budget -= 4750;
      plan.cost += 4750;
    } else if (team === 'blue' && budget >= 3100) {
      plan.weaponId = 'm4a4';
      budget -= 3100;
      plan.cost += 3100;
    } else if (team === 'red' && budget >= 2700) {
      plan.weaponId = 'ak47';
      budget -= 2700;
      plan.cost += 2700;
    } else if (budget >= 2050) {
      plan.weaponId = team === 'blue' ? 'famas' : 'galil';
      budget -= 2050;
      plan.cost += 2050;
    } else if (budget >= 1500) {
      plan.weaponId = team === 'blue' ? 'mp9' : 'mac10';
      budget -= 1250;
      plan.cost += 1250;
    }
  }

  // Defuse kit on defending side on higher difficulties
  if (isDefuser && budget >= 400 && diff !== 'easy') {
    plan.buyDefuseKit = true;
    budget -= 400;
    plan.cost += 400;
  }

  // Utility grenades
  const nadeList: GrenadeKind[] =
    personality === 'rusher'
      ? ['flash', 'he']
      : personality === 'sniper'
        ? ['smoke', 'flash']
        : ['smoke', 'he'];
  const nadeCost: Record<GrenadeKind, number> = {
    he: 300,
    flash: 200,
    smoke: 300,
  };

  for (const kind of nadeList) {
    if (plan.grenades.length >= 2) break;
    if (diff === 'easy' && plan.grenades.length >= 1) break;
    if (budget >= nadeCost[kind]) {
      plan.grenades.push(kind);
      budget -= nadeCost[kind];
      plan.cost += nadeCost[kind];
    }
  }

  return plan;
}
