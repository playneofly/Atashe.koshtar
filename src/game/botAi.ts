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
 * Standard A* shortest-path search over the arena waypoint graph.
 * Returns ordered list of waypoint IDs from startId to goalId (inclusive).
 */
export function findWaypointPath(waypoints: WaypointNode[], startId: number, goalId: number): number[] {
  if (waypoints.length === 0) return [];
  const byId = new Map<number, WaypointNode>();
  for (const wp of waypoints) byId.set(wp.id, wp);
  if (!byId.has(startId) || !byId.has(goalId)) return [];
  if (startId === goalId) return [startId];

  const goal = byId.get(goalId)!;
  const heuristic = (wp: WaypointNode) => Math.hypot(wp.x - goal.x, wp.y - goal.y, wp.z - goal.z);

  const open = new Set<number>([startId]);
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[startId, 0]]);
  const fScore = new Map<number, number>([[startId, heuristic(byId.get(startId)!)]]);

  let guard = 0;
  while (open.size > 0 && guard++ < 512) {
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
      const stepCost = Math.hypot(neighbor.x - curNode.x, (neighbor.y - curNode.y) * 1.2, neighbor.z - curNode.z);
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
    if (s.kind === 'wall' || s.kind === 'bridge' || s.maxY - s.minY < 1.0) continue;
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
  isDefuser: boolean = team === 'blue',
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

  // Defusers buy defuse kit on higher difficulties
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
