import { ARSENAL_MAP, GrenadeKind } from './arsenal';
import { hasLineOfSight } from './rules';
import { BotDifficulty, SolidBox, TeamId, WaypointNode } from './types';

export type BotPersonality = 'rusher' | 'sniper' | 'support';

export type BotAiState =
  | 'patrol'
  | 'search'
  | 'engage'
  | 'take_cover'
  | 'flank'
  | 'retreat'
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

export type SoundEventKind =
  | 'gunshot'
  | 'footstep'
  | 'bomb_plant'
  | 'bomb_defuse';

export interface SoundReactionResult {
  heard: boolean;
  priority: number;
  state: 'search' | 'defuse' | 'plant';
  investigateX: number;
  investigateZ: number;
}

export type BombDecision =
  | 'none'
  | 'pickup_bomb'
  | 'move_to_plant'
  | 'plant'
  | 'move_to_defuse'
  | 'defuse'
  | 'guard_site';

export interface DifficultyConfig {
  id: BotDifficulty;
  reactionMinMs: number;
  reactionMaxMs: number;
  fovRad: number;
  hearMult: number;
  aimTurnSpeed: number;
  trackingErrorRad: number;
  hitChanceClose: number;
  hitChanceFar: number;
  headshotProb: number;
  burstMin: number;
  burstMax: number;
  burstPauseSec: number;
  moveSpeedMult: number;
  grenadeChance: number;
  useCoverProb: number;
  buyAwpAllowed: boolean;
}

export const BOT_DIFFICULTY_CONFIG: Record<BotDifficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    reactionMinMs: 470,
    reactionMaxMs: 600,
    fovRad: Math.PI * 0.52,
    hearMult: 0.7,
    aimTurnSpeed: 4.5,
    trackingErrorRad: 0.14,
    hitChanceClose: 0.28,
    hitChanceFar: 0.14,
    headshotProb: 0.05,
    burstMin: 2,
    burstMax: 3,
    burstPauseSec: 0.75,
    moveSpeedMult: 0.9,
    grenadeChance: 0.08,
    useCoverProb: 0.35,
    buyAwpAllowed: false,
  },
  medium: {
    id: 'medium',
    reactionMinMs: 340,
    reactionMaxMs: 460,
    fovRad: Math.PI * 0.62,
    hearMult: 1.0,
    aimTurnSpeed: 6.4,
    trackingErrorRad: 0.085,
    hitChanceClose: 0.42,
    hitChanceFar: 0.24,
    headshotProb: 0.11,
    burstMin: 2,
    burstMax: 4,
    burstPauseSec: 0.52,
    moveSpeedMult: 1.0,
    grenadeChance: 0.22,
    useCoverProb: 0.6,
    buyAwpAllowed: false,
  },
  hard: {
    id: 'hard',
    reactionMinMs: 240,
    reactionMaxMs: 340,
    fovRad: Math.PI * 0.72,
    hearMult: 1.25,
    aimTurnSpeed: 8.6,
    trackingErrorRad: 0.048,
    hitChanceClose: 0.58,
    hitChanceFar: 0.36,
    headshotProb: 0.2,
    burstMin: 3,
    burstMax: 5,
    burstPauseSec: 0.38,
    moveSpeedMult: 1.08,
    grenadeChance: 0.38,
    useCoverProb: 0.82,
    buyAwpAllowed: true,
  },
  pro: {
    id: 'pro',
    reactionMinMs: 200,
    reactionMaxMs: 260,
    fovRad: Math.PI * 0.8,
    hearMult: 1.45,
    aimTurnSpeed: 11.2,
    trackingErrorRad: 0.025,
    hitChanceClose: 0.72,
    hitChanceFar: 0.48,
    headshotProb: 0.31,
    burstMin: 3,
    burstMax: 5,
    burstPauseSec: 0.26,
    moveSpeedMult: 1.14,
    grenadeChance: 0.55,
    useCoverProb: 0.94,
    buyAwpAllowed: true,
  },
};

export function sampleReactionDelaySec(diff: BotDifficulty, rand = Math.random()): number {
  const cfg = BOT_DIFFICULTY_CONFIG[diff];
  const ms = cfg.reactionMinMs + (cfg.reactionMaxMs - cfg.reactionMinMs) * Math.max(0, Math.min(1, rand));
  return ms / 1000;
}

/**
 * Samples a signed horizontal aim error in radians scaled by difficulty,
 * active recoil bloom, and target distance.
 */
export function sampleAimErrorRad(
  diff: BotDifficulty,
  recoilBloom = 0,
  distMeters = 15,
  rand = Math.random(),
): number {
  const cfg = BOT_DIFFICULTY_CONFIG[diff];
  const distFactor = 0.75 + Math.min(0.65, Math.max(0, distMeters - 8) / 40);
  const spread = (cfg.trackingErrorRad + Math.max(0, recoilBloom)) * distFactor;
  const clamped = Math.max(0, Math.min(1, rand));
  return (clamped - 0.5) * 2 * spread;
}

export function normalizeAngle(a: number): number {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

/**
 * Checks whether a target position lies inside the bot's forward vision cone (-Z forward).
 * Targets extremely close (< 2.8m) are always sensed peripherally.
 */
export function isInVisionCone(
  botX: number,
  botZ: number,
  botYaw: number,
  targetX: number,
  targetZ: number,
  fovRad: number,
): boolean {
  const dx = targetX - botX;
  const dz = targetZ - botZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 2.8) return true;
  const angleToTarget = Math.atan2(-dx, -dz);
  const diff = Math.abs(normalizeAngle(angleToTarget - botYaw));
  return diff <= fovRad * 0.5;
}

export function canHearSound(
  botX: number,
  botZ: number,
  soundX: number,
  soundZ: number,
  soundRadius: number,
  hearMult: number,
): boolean {
  return Math.hypot(soundX - botX, soundZ - botZ) <= soundRadius * hearMult;
}

const SOUND_BASE_RADIUS: Record<SoundEventKind, number> = {
  footstep: 13,
  gunshot: 34,
  bomb_plant: 44,
  bomb_defuse: 40,
};

const SOUND_PRIORITY: Record<SoundEventKind, number> = {
  footstep: 1,
  gunshot: 2,
  bomb_plant: 4,
  bomb_defuse: 5,
};

/**
 * Evaluates how a bot reacts to an audible gameplay event (gunshot, footstep,
 * bomb plant, or bomb defuse), scaled by difficulty hearing multiplier.
 */
export function evaluateSoundReaction(
  botX: number,
  botZ: number,
  soundX: number,
  soundZ: number,
  kind: SoundEventKind,
  diff: BotDifficulty,
  botTeam: TeamId,
  sourceTeam?: TeamId,
): SoundReactionResult {
  if (sourceTeam && sourceTeam === botTeam && kind !== 'bomb_plant' && kind !== 'bomb_defuse') {
    return { heard: false, priority: 0, state: 'search', investigateX: soundX, investigateZ: soundZ };
  }
  const cfg = BOT_DIFFICULTY_CONFIG[diff];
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

export function nearestWaypointId(waypoints: WaypointNode[], x: number, y: number, z: number): number {
  if (waypoints.length === 0) return 0;
  let bestId = waypoints[0].id;
  let bestDist = Infinity;
  for (const wp of waypoints) {
    const d = Math.hypot(wp.x - x, (wp.y - y) * 1.4, wp.z - z);
    if (d < bestDist) {
      bestDist = d;
      bestId = wp.id;
    }
  }
  return bestId;
}

/**
 * Checks whether a horizontal bot cylinder can traverse straight from (x1, y1, z1)
 * to (x2, y2, z2) without intersecting blocking solids.
 */
export function isSegmentClear(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  solids: SolidBox[],
  radius = 0.48,
): boolean {
  const dist = Math.hypot(x2 - x1, z2 - z1);
  if (dist < 0.05) return true;
  const steps = Math.max(2, Math.ceil(dist / 0.65));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    const z = z1 + (z2 - z1) * t;
    if (isPointBlockedBySolids(x, y, z, radius, solids).blocked) {
      return false;
    }
  }
  return true;
}

/**
 * Standard A* shortest-path search over any map's waypoint graph (supports
 * flat arenas as well as multi-level maps like Karvansara and Night Port).
 * Optional `solids` adds a cost penalty for blocked direct segments so bots
 * prefer clean navigable corridors.
 */
export function findWaypointPath(
  waypoints: WaypointNode[],
  startId: number,
  goalId: number,
  solids?: SolidBox[],
): number[] {
  if (waypoints.length === 0) return [];
  const byId = new Map<number, WaypointNode>();
  for (const wp of waypoints) byId.set(wp.id, wp);
  if (!byId.has(startId) || !byId.has(goalId)) return [];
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
      let c = current;
      while (cameFrom.has(c)) {
        c = cameFrom.get(c)!;
        path.unshift(c);
      }
      return path;
    }
    open.delete(current);
    const curNode = byId.get(current)!;
    const curG = gScore.get(current) ?? Infinity;

    for (const nId of curNode.neighbors) {
      const neighbor = byId.get(nId);
      if (!neighbor) continue;
      const dy = Math.abs(neighbor.y - curNode.y);
      let stepCost = Math.hypot(neighbor.x - curNode.x, dy * 1.4, neighbor.z - curNode.z);
      if (solids && solids.length > 0) {
        const clear = isSegmentClear(
          curNode.x,
          curNode.y,
          curNode.z,
          neighbor.x,
          neighbor.y,
          neighbor.z,
          solids,
          0.42,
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
 * Greedy string-pulling path smoother: removes redundant intermediate waypoints
 * whenever a clear straight segment connects non-adjacent nodes on the same level.
 */
export function smoothWaypointPath(
  waypoints: WaypointNode[],
  pathIds: number[],
  solids: SolidBox[],
  radius = 0.48,
): number[] {
  if (pathIds.length <= 2) return [...pathIds];
  const byId = new Map<number, WaypointNode>();
  for (const wp of waypoints) byId.set(wp.id, wp);

  const result: number[] = [pathIds[0]];
  let anchorIdx = 0;

  while (anchorIdx < pathIds.length - 1) {
    const anchor = byId.get(pathIds[anchorIdx]);
    if (!anchor) {
      anchorIdx += 1;
      continue;
    }
    let furthest = anchorIdx + 1;
    for (let i = pathIds.length - 1; i > anchorIdx + 1; i--) {
      const target = byId.get(pathIds[i]);
      if (!target) continue;
      // Do not skip across major elevation changes (ramps/stairs/ledges)
      if (Math.abs(target.y - anchor.y) > 0.85) continue;
      if (isSegmentClear(anchor.x, anchor.y, anchor.z, target.x, target.y, target.z, solids, radius)) {
        furthest = i;
        break;
      }
    }
    result.push(pathIds[furthest]);
    anchorIdx = furthest;
  }
  return result;
}

/**
 * 2D A* navigation-grid fallback for escaping tight corners or navigating around
 * dynamic obstacles off the primary waypoint graph. Respects vertical floor
 * height so ground slabs and overhead ceilings do not block bots.
 */
export function findGridPathFallback(
  startX: number,
  startY: number,
  startZ: number,
  goalX: number,
  goalY: number,
  goalZ: number,
  solids: SolidBox[],
  halfSize: number,
  cellSize = 2.0,
): { x: number; z: number }[] {
  const limit = Math.max(4, halfSize - 1.2);
  const toCell = (v: number) => Math.round(v / cellSize);
  const toWorld = (c: number) => c * cellSize;

  const sCx = toCell(Math.max(-limit, Math.min(limit, startX)));
  const sCz = toCell(Math.max(-limit, Math.min(limit, startZ)));
  const gCx = toCell(Math.max(-limit, Math.min(limit, goalX)));
  const gCz = toCell(Math.max(-limit, Math.min(limit, goalZ)));

  if (sCx === gCx && sCz === gCz) return [{ x: goalX, z: goalZ }];

  const key = (cx: number, cz: number) => `${cx},${cz}`;
  const blockedCache = new Map<string, boolean>();
  const sampleY = (startY + goalY) * 0.5;
  const isBlocked = (cx: number, cz: number) => {
    const wx = toWorld(cx);
    const wz = toWorld(cz);
    if (Math.abs(wx) > limit || Math.abs(wz) > limit) return true;
    const k = key(cx, cz);
    const cached = blockedCache.get(k);
    if (cached !== undefined) return cached;
    const b = isPointBlockedBySolids(wx, sampleY, wz, 0.45, solids).blocked;
    blockedCache.set(k, b);
    return b;
  };

  const open = new Map<string, { cx: number; cz: number; f: number }>();
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>();

  const sKey = key(sCx, sCz);
  const gKey = key(gCx, gCz);
  const h = (cx: number, cz: number) => Math.hypot(cx - gCx, cz - gCz);

  gScore.set(sKey, 0);
  open.set(sKey, { cx: sCx, cz: sCz, f: h(sCx, sCz) });

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ];

  let guard = 0;
  let bestKey = sKey;
  let bestH = h(sCx, sCz);

  while (open.size > 0 && guard++ < 700) {
    let curKey = '';
    let curNode: { cx: number; cz: number; f: number } | null = null;
    for (const [k, n] of open) {
      if (!curNode || n.f < curNode.f) {
        curKey = k;
        curNode = n;
      }
    }
    if (!curNode) break;
    if (curKey === gKey) {
      bestKey = curKey;
      break;
    }

    open.delete(curKey);
    const curH = h(curNode.cx, curNode.cz);
    if (curH < bestH) {
      bestH = curH;
      bestKey = curKey;
    }
    const curG = gScore.get(curKey) ?? Infinity;

    for (const [dx, dz, cost] of dirs) {
      const nx = curNode.cx + dx;
      const nz = curNode.cz + dz;
      const nKey = key(nx, nz);
      if (nKey !== gKey && isBlocked(nx, nz)) continue;
      // Prevent corner cutting on diagonal steps
      if (dx !== 0 && dz !== 0 && (isBlocked(curNode.cx + dx, curNode.cz) || isBlocked(curNode.cx, curNode.cz + dz))) {
        continue;
      }
      const tentativeG = curG + cost;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, curKey);
        gScore.set(nKey, tentativeG);
        open.set(nKey, { cx: nx, cz: nz, f: tentativeG + h(nx, nz) });
      }
    }
  }

  const out: { x: number; z: number }[] = [];
  let trace: string | undefined = bestKey;
  while (trace && trace !== sKey) {
    const [cxStr, czStr] = trace.split(',');
    out.unshift({ x: toWorld(Number(cxStr)), z: toWorld(Number(czStr)) });
    trace = cameFrom.get(trace);
  }
  if (bestKey === gKey && out.length > 0) {
    out[out.length - 1] = { x: goalX, z: goalZ };
  }
  return out;
}

/**
 * Splits a team across distinct left / center / right arena lanes so teammates
 * do not bunch up in a single corridor.
 */
export function assignTeamLaneWaypoint(
  waypoints: WaypointNode[],
  team: TeamId,
  slotIndex: number,
  totalSlots: number,
): number {
  if (waypoints.length === 0) return 0;
  const sortedByX = [...waypoints].sort((a, b) => a.x - b.x);
  const minX = sortedByX[0].x;
  const maxX = sortedByX[sortedByX.length - 1].x;
  const laneFrac = totalSlots <= 1 ? 0.5 : slotIndex / (totalSlots - 1);
  const desiredX = minX + (maxX - minX) * (0.12 + laneFrac * 0.76);
  const desiredZ = team === 'blue' ? -4 : 4;

  let bestId = waypoints[0].id;
  let bestScore = Infinity;
  for (const wp of waypoints) {
    const score = Math.abs(wp.x - desiredX) * 1.3 + Math.abs(wp.z - desiredZ) * 0.65;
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
  let bestSpot: { x: number; z: number } | null = null;
  let bestScore = Infinity;
  const limit = halfSize - 1.6;

  for (const s of solids) {
    if (s.kind === 'wall' || s.kind === 'bridge' || s.kind === 'ground' || s.maxY - s.minY < 1.0) continue;
    const cx = (s.minX + s.maxX) * 0.5;
    const cz = (s.minZ + s.maxZ) * 0.5;
    const distFromBot = Math.hypot(cx - botX, cz - botZ);
    if (distFromBot > 16 || distFromBot < 0.8) continue;

    // Push spot directly away from threat behind the box footprint
    const tx = cx - threatX;
    const tz = cz - threatZ;
    const tLen = Math.hypot(tx, tz) || 1;
    const ux = tx / tLen;
    const uz = tz / tLen;
    const halfW = (s.maxX - s.minX) * 0.5;
    const halfD = (s.maxZ - s.minZ) * 0.5;
    const offset = Math.max(halfW, halfD) + 1.05;
    const sx = Math.max(-limit, Math.min(limit, cx + ux * offset));
    const sz = Math.max(-limit, Math.min(limit, cz + uz * offset));

    if (hasLineOfSight(sx, botY + 1.25, sz, threatX, botY + 1.25, threatZ, solids)) continue;
    const distMove = Math.hypot(sx - botX, sz - botZ);
    const threatDist = Math.hypot(sx - threatX, sz - threatZ);
    const score = distMove - Math.min(threatDist, 18) * 0.25;
    if (score < bestScore) {
      bestScore = score;
      bestSpot = { x: sx, z: sz };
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
  let best: { x: number; z: number; aimYaw: number } | null = null;
  let bestScore = Infinity;
  const limit = halfSize - 1.6;

  for (const s of solids) {
    if (s.kind === 'wall' || s.kind === 'bridge' || s.kind === 'ground' || s.maxY - s.minY < 1.0) continue;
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
  if (waypoints.length === 0) return 0;
  const tx = threatX - botX;
  const tz = threatZ - botZ;
  const tLen = Math.hypot(tx, tz) || 1;
  // Perpendicular vector
  const px = -tz / tLen;
  const pz = tx / tLen;

  let bestId = waypoints[0].id;
  let bestScore = -Infinity;
  for (const wp of waypoints) {
    const wx = wp.x - botX;
    const wz = wp.z - botZ;
    const dBot = Math.hypot(wx, wz);
    const dThreat = Math.hypot(wp.x - threatX, wp.z - threatZ);
    if (dBot < 3 || dThreat < 5 || dThreat > 28) continue;
    const lateral = Math.abs((wx * px + wz * pz) / (dBot || 1));
    const score = lateral * 12 - Math.abs(dThreat - 14) * 0.45 - dBot * 0.15;
    if (score > bestScore) {
      bestScore = score;
      bestId = wp.id;
    }
  }
  return bestId;
}

// ============================================================================
// Obstacle Avoidance, Wall Sliding & Stuck Recovery Helpers
// ============================================================================

export interface ObstacleAvoidanceResult {
  steerX: number;
  steerZ: number;
  blockedForward: boolean;
  hitNormalX: number;
  hitNormalZ: number;
}

export interface BotStuckState {
  lastX: number;
  lastZ: number;
  stuckTimer: number;
  recoveryTimer: number;
  recoveryDir: number;
  recoveryAngle: number;
}

export const STUCK_REPATH_THRESHOLD_SEC = 1.0;

export function createBotStuckState(x: number, z: number): BotStuckState {
  return {
    lastX: x,
    lastZ: z,
    stuckTimer: 0,
    recoveryTimer: 0,
    recoveryDir: 1,
    recoveryAngle: 0,
  };
}

/**
 * Checks whether a horizontal bot cylinder at (x, y, z) overlaps any blocking solid.
 * Skips floor slabs and overhead ceilings so multi-level maps work seamlessly.
 */
export function isPointBlockedBySolids(
  x: number,
  y: number,
  z: number,
  radius: number,
  solids: SolidBox[],
): { blocked: boolean; normalX: number; normalZ: number } {
  const footY = y + 0.55;
  const headY = y + 1.65;
  let normalX = 0;
  let normalZ = 0;
  let blocked = false;

  for (const s of solids) {
    if (s.maxY <= footY || s.minY >= headY) continue;
    if (
      x + radius <= s.minX ||
      x - radius >= s.maxX ||
      z + radius <= s.minZ ||
      z - radius >= s.maxZ
    ) {
      continue;
    }
    blocked = true;
    const penLeft = Math.abs((x + radius) - s.minX);
    const penRight = Math.abs(s.maxX - (x - radius));
    const penFront = Math.abs((z + radius) - s.minZ);
    const penBack = Math.abs(s.maxZ - (z - radius));
    const minPen = Math.min(penLeft, penRight, penFront, penBack);
    if (minPen === penLeft) normalX -= 1;
    else if (minPen === penRight) normalX += 1;
    else if (minPen === penFront) normalZ -= 1;
    else normalZ += 1;
  }

  const nLen = Math.hypot(normalX, normalZ);
  if (nLen > 0.001) {
    normalX /= nLen;
    normalZ /= nLen;
  }
  return { blocked, normalX, normalZ };
}

/**
 * Casts forward/angled obstacle feelers to steer bots cleanly around walls
 * and crates instead of walking straight into them.
 */
export function computeObstacleAvoidanceSteer(
  botX: number,
  botY: number,
  botZ: number,
  desiredDirX: number,
  desiredDirZ: number,
  solids: SolidBox[],
  radius = 0.48,
  probeDist = 1.65,
): ObstacleAvoidanceResult {
  const dLen = Math.hypot(desiredDirX, desiredDirZ);
  if (dLen < 0.0001) {
    return { steerX: 0, steerZ: 0, blockedForward: false, hitNormalX: 0, hitNormalZ: 0 };
  }
  const fx = desiredDirX / dLen;
  const fz = desiredDirZ / dLen;

  const probe = (angleOffset: number, dist: number) => {
    const c = Math.cos(angleOffset);
    const s = Math.sin(angleOffset);
    const dx = fx * c - fz * s;
    const dz = fx * s + fz * c;
    const hit = isPointBlockedBySolids(botX + dx * dist, botY, botZ + dz * dist, radius, solids);
    return { dx, dz, ...hit };
  };

  const center = probe(0, probeDist * 0.72);
  if (!center.blocked) {
    return { steerX: fx, steerZ: fz, blockedForward: false, hitNormalX: 0, hitNormalZ: 0 };
  }

  // Try angled feelers (±28°, ±58°, ±92°) and pick the first open escape direction
  const candidateAngles = [0.49, -0.49, 1.01, -1.01, 1.6, -1.6];
  for (const ang of candidateAngles) {
    const p = probe(ang, probeDist);
    if (!p.blocked) {
      return {
        steerX: p.dx,
        steerZ: p.dz,
        blockedForward: true,
        hitNormalX: center.normalX,
        hitNormalZ: center.normalZ,
      };
    }
  }

  // Fully boxed in — slide along the outward wall normal tangent
  if (Math.hypot(center.normalX, center.normalZ) > 0.01) {
    const tx = -center.normalZ;
    const tz = center.normalX;
    const sign = tx * fx + tz * fz >= 0 ? 1 : -1;
    return {
      steerX: tx * sign * 0.75 + center.normalX * 0.45,
      steerZ: tz * sign * 0.75 + center.normalZ * 0.45,
      blockedForward: true,
      hitNormalX: center.normalX,
      hitNormalZ: center.normalZ,
    };
  }

  return { steerX: -fx, steerZ: -fz, blockedForward: true, hitNormalX: 0, hitNormalZ: 0 };
}

/**
 * Slides a desired velocity vector along blocking walls so bots never stick
 * head-first against geometry edges.
 */
export function slideVelocityAlongWalls(
  botX: number,
  botY: number,
  botZ: number,
  vx: number,
  vz: number,
  dt: number,
  solids: SolidBox[],
  radius = 0.48,
): { vx: number; vz: number; hitWall: boolean } {
  const nextX = botX + vx * dt;
  const nextZ = botZ + vz * dt;
  const full = isPointBlockedBySolids(nextX, botY, nextZ, radius, solids);
  if (!full.blocked) {
    return { vx, vz, hitWall: false };
  }

  const xOnly = isPointBlockedBySolids(nextX, botY, botZ, radius, solids);
  const zOnly = isPointBlockedBySolids(botX, botY, nextZ, radius, solids);
  if (!xOnly.blocked && zOnly.blocked) {
    return { vx, vz: 0, hitWall: true };
  }
  if (xOnly.blocked && !zOnly.blocked) {
    return { vx: 0, vz, hitWall: true };
  }
  // Remove normal component to slide tangentially
  const dot = vx * full.normalX + vz * full.normalZ;
  if (dot < 0) {
    return {
      vx: vx - full.normalX * dot,
      vz: vz - full.normalZ * dot,
      hitWall: true,
    };
  }
  return { vx: 0, vz: 0, hitWall: true };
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
  if (state.recoveryTimer > 0) {
    state.recoveryTimer = Math.max(0, state.recoveryTimer - dt);
    state.lastX = botX;
    state.lastZ = botZ;
    return {
      isStuck: true,
      recoveryYawOffset: state.recoveryAngle,
      shouldRepath: state.recoveryTimer <= 0,
    };
  }

  const moved = Math.hypot(botX - state.lastX, botZ - state.lastZ);
  if (desiredSpeed > 0.35 && moved < Math.max(0.02, desiredSpeed * dt * 0.25)) {
    state.stuckTimer += dt;
  } else {
    state.stuckTimer = Math.max(0, state.stuckTimer - dt * 1.5);
  }
  state.lastX = botX;
  state.lastZ = botZ;

  if (state.stuckTimer >= STUCK_REPATH_THRESHOLD_SEC) {
    state.stuckTimer = 0;
    state.recoveryDir = -state.recoveryDir;
    state.recoveryAngle = state.recoveryDir * (1.2 + rand * 0.65);
    state.recoveryTimer = 0.65;
    return { isStuck: true, recoveryYawOffset: state.recoveryAngle, shouldRepath: true };
  }

  return { isStuck: false, recoveryYawOffset: 0, shouldRepath: false };
}

/**
 * Picks a nearby waypoint that leads away from the wall direction that blocked the bot.
 */
export function pickRecoveryWaypoint(
  waypoints: WaypointNode[],
  botX: number,
  botZ: number,
  blockedDirX: number,
  blockedDirZ: number,
): number {
  if (waypoints.length === 0) return 0;
  const bLen = Math.hypot(blockedDirX, blockedDirZ) || 1;
  const bx = blockedDirX / bLen;
  const bz = blockedDirZ / bLen;

  let bestId = waypoints[0].id;
  let bestScore = -Infinity;
  for (const wp of waypoints) {
    const wx = wp.x - botX;
    const wz = wp.z - botZ;
    const d = Math.hypot(wx, wz);
    if (d < 2.2 || d > 22) continue;
    const awayDot = -((wx / d) * bx + (wz / d) * bz);
    const score = awayDot * 10 - d * 0.28;
    if (score > bestScore) {
      bestScore = score;
      bestId = wp.id;
    }
  }
  return bestId;
}

/**
 * Flips combat strafe direction if strafing toward preferredSign would hit a wall.
 */
export function pickCombatStrafeDir(
  botX: number,
  botY: number,
  botZ: number,
  threatX: number,
  threatZ: number,
  preferredSign: number,
  solids: SolidBox[],
  radius = 0.5,
): number {
  const tx = threatX - botX;
  const tz = threatZ - botZ;
  const tLen = Math.hypot(tx, tz) || 1;
  const px = (-tz / tLen) * (preferredSign >= 0 ? 1 : -1);
  const pz = (tx / tLen) * (preferredSign >= 0 ? 1 : -1);

  const sideBlocked = isPointBlockedBySolids(botX + px * 1.15, botY, botZ + pz * 1.15, radius, solids).blocked;
  if (!sideBlocked) return preferredSign >= 0 ? 1 : -1;

  const oppBlocked = isPointBlockedBySolids(botX - px * 1.15, botY, botZ - pz * 1.15, radius, solids).blocked;
  if (!oppBlocked) return preferredSign >= 0 ? -1 : 1;

  return 0;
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
  difficulty: BotDifficulty,
  currentWeaponId: string,
  armor: number,
  hasHelmet: boolean,
  isDefuser = team === 'blue',
): BotBuyPlan {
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
    plan.weaponId = defaultPistol;
    return plan;
  }

  let budget = money;
  const cfg = BOT_DIFFICULTY_CONFIG[difficulty];

  // Armor first (survivability wins rounds)
  if (armor < 45 && budget >= 1000 && !hasHelmet) {
    plan.buyArmor = true;
    plan.buyHelmet = true;
    budget -= 1000;
    plan.cost += 1000;
  } else if (armor < 30 && budget >= 650) {
    plan.buyArmor = true;
    budget -= 650;
    plan.cost += 650;
  }

  // Weapon priority based on personality + team
  const lists: Record<BotPersonality, string[]> =
    team === 'blue'
      ? {
          sniper: cfg.buyAwpAllowed ? ['awp', 'ssg08', 'm4a1s', 'famas', 'p250'] : ['ssg08', 'm4a1s', 'famas', 'p250'],
          rusher: ['m4a4', 'p90', 'mp9', 'famas', 'fiveseven'],
          support: ['m4a1s', 'm249', 'aug', 'famas', 'mp5sd', 'p250'],
        }
      : {
          sniper: cfg.buyAwpAllowed ? ['awp', 'ssg08', 'ak47', 'galil', 'deagle'] : ['ssg08', 'ak47', 'galil', 'deagle'],
          rusher: ['ak47', 'p90', 'mac10', 'galil', 'tec9'],
          support: ['ak47', 'sg553', 'negev', 'galil', 'ump45', 'deagle'],
        };

  const currentPrice = ARSENAL_MAP[currentWeaponId]?.price ?? 0;
  const currentIsPrimary = (ARSENAL_MAP[currentWeaponId]?.slot ?? 2) === 1;

  for (const id of lists[personality]) {
    const item = ARSENAL_MAP[id];
    if (!item) continue;
    // Don't downgrade an already strong primary rifle/sniper
    if (currentIsPrimary && currentPrice >= item.price) break;
    if (budget >= item.price) {
      plan.weaponId = id;
      budget -= item.price;
      plan.cost += item.price;
      break;
    }
  }

  // Defuse kit on defending side on higher difficulties
  if (isDefuser && budget >= 400 && difficulty !== 'easy') {
    plan.buyDefuseKit = true;
    budget -= 400;
    plan.cost += 400;
  }

  // Tactical grenades tailored to personality
  const nadeList: GrenadeKind[] =
    personality === 'support'
      ? ['smoke', 'flash', 'he']
      : personality === 'rusher'
        ? ['flash', 'he']
        : ['smoke', 'he'];

  const nadeCost: Record<GrenadeKind, number> = {
    he: 300,
    flash: 200,
    smoke: 300,
    molotov: 400,
    incendiary: 600,
    decoy: 50,
  };

  for (const kind of nadeList) {
    if (plan.grenades.length >= 2) break;
    if (difficulty === 'easy' && plan.grenades.length >= 1) break;
    if (budget >= nadeCost[kind]) {
      plan.grenades.push(kind);
      budget -= nadeCost[kind];
      plan.cost += nadeCost[kind];
    }
  }

  return plan;
}
