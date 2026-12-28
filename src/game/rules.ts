import { ArsenalItem, getItem } from './arsenal';
import { ArenaMapData, FPS_CONSTANTS, RampDef, SolidBox, SpawnPoint } from './types';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toFaDigits(value: number | string): string {
  const s = String(value);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch >= '0' && ch <= '9') {
      out += PERSIAN_DIGITS[ch.charCodeAt(0) - 48];
    } else {
      out += ch;
    }
  }
  return out;
}

export function formatTimeFa(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${toFaDigits(String(m).padStart(2, '0'))}:${toFaDigits(String(s).padStart(2, '0'))}`;
}

export function formatMoneyFa(money: number): string {
  return `$${toFaDigits(Math.round(money).toLocaleString('en-US'))}`;
}

export function getRampHeightAt(x: number, z: number, ramp: RampDef): number | null {
  if (x < ramp.minX || x > ramp.maxX || z < ramp.minZ || z > ramp.maxZ) return null;
  if (ramp.axis === 'z') {
    const t = (z - ramp.minZ) / Math.max(0.001, ramp.maxZ - ramp.minZ);
    return ramp.lowSide === 'min'
      ? ramp.yLow + t * (ramp.yHigh - ramp.yLow)
      : ramp.yHigh - t * (ramp.yHigh - ramp.yLow);
  }
  const t = (x - ramp.minX) / Math.max(0.001, ramp.maxX - ramp.minX);
  return ramp.lowSide === 'min'
    ? ramp.yLow + t * (ramp.yHigh - ramp.yLow)
    : ramp.yHigh - t * (ramp.yHigh - ramp.yLow);
}

export function sampleFloorHeight(
  x: number,
  feetY: number,
  z: number,
  radius: number,
  map: ArenaMapData,
): number {
  let best = 0;
  const stepAllowance = 0.72;

  for (let i = 0; i < map.ramps.length; i++) {
    const h = getRampHeightAt(x, z, map.ramps[i]);
    if (h !== null && h <= feetY + stepAllowance && h > best) {
      best = h;
    }
  }

  for (let i = 0; i < map.solids.length; i++) {
    const b = map.solids[i];
    if (
      x + radius * 0.75 > b.minX &&
      x - radius * 0.75 < b.maxX &&
      z + radius * 0.75 > b.minZ &&
      z - radius * 0.75 < b.maxZ
    ) {
      if (b.maxY <= feetY + stepAllowance && b.maxY > best) {
        best = b.maxY;
      }
    }
  }
  return best;
}

export function resolveHorizontalCollisions(
  x: number,
  feetY: number,
  z: number,
  radius: number,
  height: number,
  solids: SolidBox[],
): { x: number; z: number } {
  let rx = x;
  let rz = z;
  const headY = feetY + height;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      if (feetY >= b.maxY - 0.55 || headY <= b.minY + 0.08) continue;

      const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const dL = Math.abs(rx - b.minX);
          const dR = Math.abs(b.maxX - rx);
          const dN = Math.abs(rz - b.minZ);
          const dS = Math.abs(b.maxZ - rz);
          const minD = Math.min(dL, dR, dN, dS);
          if (minD === dL) rx = b.minX - radius;
          else if (minD === dR) rx = b.maxX + radius;
          else if (minD === dN) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }
  }
  return { x: rx, z: rz };
}

export function rayIntersectAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  box: SolidBox,
  maxDist: number,
): number | null {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < box.minX || ox > box.maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ox) * inv;
    let t2 = (box.maxX - ox) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < box.minY || oy > box.maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (box.minY - oy) * inv;
    let t2 = (box.maxY - oy) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < box.minZ || oz > box.maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - oz) * inv;
    let t2 = (box.maxZ - oz) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

export function rayIntersectSphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  maxDist: number,
): number | null {
  const fx = ox - cx;
  const fy = oy - cy;
  const fz = oz - cz;
  const b = fx * dx + fy * dy + fz * dz;
  const c = fx * fx + fy * fy + fz * fz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t >= 0 && t <= maxDist) return t;
  return null;
}

export function rayHitTarget(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  tx: number,
  ty: number,
  tz: number,
  maxDist: number,
): { dist: number; headshot: boolean } | null {
  const headHit = rayIntersectSphere(
    ox, oy, oz, dx, dy, dz,
    tx, ty + FPS_CONSTANTS.BOT_HEAD_CENTER_Y, tz,
    FPS_CONSTANTS.BOT_HEAD_RADIUS,
    maxDist,
  );
  if (headHit !== null) {
    return { dist: headHit, headshot: true };
  }

  const bodyBox: SolidBox = {
    id: 'target-body',
    minX: tx - FPS_CONSTANTS.BOT_RADIUS * 0.95,
    maxX: tx + FPS_CONSTANTS.BOT_RADIUS * 0.95,
    minY: ty,
    maxY: ty + 1.38,
    minZ: tz - FPS_CONSTANTS.BOT_RADIUS * 0.95,
    maxZ: tz + FPS_CONSTANTS.BOT_RADIUS * 0.95,
    kind: 'crate',
    blocksBullets: true,
  };
  const bodyHit = rayIntersectAABB(ox, oy, oz, dx, dy, dz, bodyBox, maxDist);
  if (bodyHit !== null) {
    return { dist: bodyHit, headshot: false };
  }
  return null;
}

export function rayHitWorldDistance(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  solids: SolidBox[],
): number {
  let best = maxDist;
  for (let i = 0; i < solids.length; i++) {
    const b = solids[i];
    if (!b.blocksBullets) continue;
    const hit = rayIntersectAABB(ox, oy, oz, dx, dy, dz, b, best);
    if (hit !== null && hit < best) best = hit;
  }
  if (dy < -0.0001 && oy > 0) {
    const tg = -oy / dy;
    if (tg >= 0 && tg < best) best = tg;
  }
  return best;
}

export interface WorldRayHit {
  dist: number;
  nx: number;
  ny: number;
  nz: number;
}

/**
 * Raycasts against bullet-blocking AABBs and ground plane, returning both hit distance
 * and the exact outward surface normal so impact marks sit flat without z-fighting.
 */
export function rayHitWorldWithNormal(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  solids: SolidBox[],
): WorldRayHit {
  let best = maxDist;
  let nx = 0;
  let ny = 1;
  let nz = 0;

  for (let i = 0; i < solids.length; i++) {
    const b = solids[i];
    if (!b.blocksBullets) continue;
    let tmin = -Infinity;
    let tmax = best;
    let hitNx = 0;
    let hitNy = 0;
    let hitNz = 0;

    // X slab
    if (Math.abs(dx) < 1e-8) {
      if (ox < b.minX || ox > b.maxX) continue;
    } else {
      const inv = 1 / dx;
      let t1 = (b.minX - ox) * inv;
      let t2 = (b.maxX - ox) * inv;
      let sNx = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sNx = 1; }
      if (t1 > tmin) { tmin = t1; hitNx = sNx; hitNy = 0; hitNz = 0; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    // Y slab
    if (Math.abs(dy) < 1e-8) {
      if (oy < b.minY || oy > b.maxY) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (b.minY - oy) * inv;
      let t2 = (b.maxY - oy) * inv;
      let sNy = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sNy = 1; }
      if (t1 > tmin) { tmin = t1; hitNx = 0; hitNy = sNy; hitNz = 0; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    // Z slab
    if (Math.abs(dz) < 1e-8) {
      if (oz < b.minZ || oz > b.maxZ) continue;
    } else {
      const inv = 1 / dz;
      let t1 = (b.minZ - oz) * inv;
      let t2 = (b.maxZ - oz) * inv;
      let sNz = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sNz = 1; }
      if (t1 > tmin) { tmin = t1; hitNx = 0; hitNy = 0; hitNz = sNz; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    const hitT = tmin >= 0 ? tmin : tmax;
    if (hitT >= 0 && hitT < best) {
      best = hitT;
      nx = hitNx;
      ny = hitNy;
      nz = hitNz;
    }
  }

  if (dy < -0.0001 && oy > 0) {
    const tg = -oy / dy;
    if (tg >= 0 && tg < best) {
      best = tg;
      nx = 0;
      ny = 1;
      nz = 0;
    }
  }

  return { dist: best, nx, ny, nz };
}

export function hasLineOfSight(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  solids: SolidBox[],
): boolean {
  const vx = bx - ax;
  const vy = by - ay;
  const vz = bz - az;
  const dist = Math.hypot(vx, vy, vz);
  if (dist < 0.05) return true;
  const worldHit = rayHitWorldDistance(ax, ay, az, vx / dist, vy / dist, vz / dist, dist, solids);
  return worldHit >= dist - 0.15;
}

export function computeWeaponDamage(
  weaponId: string,
  headshot: boolean,
  distance: number,
  targetArmor = 0,
  targetHelmet = false,
): { hpDamage: number; armorDamage: number } {
  const spec: ArsenalItem = getItem(weaponId);
  let base = headshot ? spec.headDamage : spec.bodyDamage;

  // Distance falloff tailored by weapon subtype
  if (spec.subType === 'shotgun') {
    const factor = distance <= 8 ? 1 : Math.max(0.28, 1 - (distance - 8) / 16);
    base *= factor;
  } else if (spec.subType === 'smg' || spec.subType === 'pistol') {
    const start = spec.subType === 'smg' ? 14 : 18;
    const factor = distance <= start ? 1 : Math.max(0.48, 1 - (distance - start) / 38);
    base *= factor;
  } else if (spec.subType === 'rifle' || spec.subType === 'mg') {
    const factor = distance <= 32 ? 1 : Math.max(0.75, 1 - (distance - 32) / 90);
    base *= factor;
  }

  const protectedByArmor = targetArmor > 0 && (!headshot || targetHelmet);
  if (!protectedByArmor) {
    return { hpDamage: Math.max(1, Math.round(base)), armorDamage: 0 };
  }

  const hpDamage = Math.max(1, Math.round(base * Math.max(0.35, spec.armorPen)));
  const armorDamage = Math.min(targetArmor, Math.max(1, Math.round(base * (1 - spec.armorPen) * 0.65)));
  return { hpDamage, armorDamage };
}

export function computeRoundReward(won: boolean, lossStreak: number): number {
  if (won) return FPS_CONSTANTS.WIN_REWARD;
  return Math.min(
    FPS_CONSTANTS.LOSS_MAX_REWARD,
    FPS_CONSTANTS.LOSS_BASE_REWARD + Math.max(0, lossStreak - 1) * FPS_CONSTANTS.LOSS_STEP_REWARD,
  );
}

export function getDefuseDuration(hasDefuseKit: boolean): number {
  return hasDefuseKit ? FPS_CONSTANTS.DEFUSE_TIME_KIT : FPS_CONSTANTS.DEFUSE_TIME_BASE;
}

export function clampMoney(amount: number): number {
  return Math.max(0, Math.min(FPS_CONSTANTS.MAX_MONEY, Math.round(amount)));
}

export function pickSafestSpawn(spawns: SpawnPoint[], threatPositions: { x: number; z: number }[]): SpawnPoint {
  if (threatPositions.length === 0) return spawns[0];
  let best = spawns[0];
  let bestMinDist = -1;
  for (let i = 0; i < spawns.length; i++) {
    const sp = spawns[i];
    let minD = Infinity;
    for (let j = 0; j < threatPositions.length; j++) {
      const d = Math.hypot(sp.x - threatPositions[j].x, sp.z - threatPositions[j].z);
      if (d < minD) minD = d;
    }
    if (minD > bestMinDist) {
      bestMinDist = minD;
      best = sp;
    }
  }
  return best;
}

export function calculateGentleAimAssistYawPitch(
  yaw: number,
  pitch: number,
  targetYaw: number,
  targetPitch: number,
  maxConeRad: number,
  strength: number,
  dt: number,
): { yaw: number; pitch: number; assisted: boolean } {
  let dYaw = targetYaw - yaw;
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;
  const dPitch = targetPitch - pitch;
  const ang = Math.hypot(dYaw, dPitch);
  if (ang > maxConeRad || ang < 0.002) {
    return { yaw, pitch, assisted: false };
  }
  const factor = Math.min(1, strength * (1 - ang / maxConeRad) * dt);
  return {
    yaw: yaw + dYaw * factor,
    pitch: pitch + dPitch * factor,
    assisted: true,
  };
}

export function computeStereoPan(
  listenerX: number,
  listenerZ: number,
  listenerYaw: number,
  sourceX: number,
  sourceZ: number,
): number {
  const dx = sourceX - listenerX;
  const dz = sourceZ - listenerZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return 0;
  const rightX = Math.cos(listenerYaw);
  const rightZ = -Math.sin(listenerYaw);
  const dot = (dx * rightX + dz * rightZ) / dist;
  return Math.max(-1, Math.min(1, dot));
}

export function getStreakBannerText(streak: number): string | null {
  if (streak < 2) return null;
  if (streak === 2) return 'دابل کیل! (۲×)';
  if (streak === 3) return 'تریپل کیل! (۳×)';
  return `آس! (ACE - ${toFaDigits(streak)}×)`;
}

/**
 * Teams swap between Bombers and Defusers every 2 rounds:
 * Rounds 1-2: Red Bombers / Blue Defusers
 * Rounds 3-4: Blue Bombers / Red Defusers
 * Rounds 5-6: Red Bombers / Blue Defusers
 * ...
 * Sudden-death Round 11: swaps again so tie-breaker is fresh!
 */
export function getBomberTeamForRound(roundNumber: number): 'blue' | 'red' {
  const safeRound = Math.max(1, Math.floor(roundNumber));
  return Math.floor((safeRound - 1) / 2) % 2 === 0 ? 'red' : 'blue';
}

export function isRoleSwapRound(roundNumber: number): boolean {
  return roundNumber > 1 && (roundNumber - 1) % 2 === 0;
}

export function isSuddenDeathRound(blueRounds: number, redRounds: number, roundNumber: number): boolean {
  return (blueRounds === 5 && redRounds === 5) || roundNumber > FPS_CONSTANTS.MAX_REGULAR_ROUNDS;
}

export interface MatchOutcomeEvaluation {
  over: boolean;
  winner: 'blue' | 'red' | null;
  suddenDeathNext: boolean;
}

/**
 * Max 10 regular rounds. First team to 6 round wins takes the match.
 * If tied 5-5 after 10 rounds, play 1 sudden-death round (Round 11 -> 6-5).
 */
export function evaluateMatchOutcome(
  blueRounds: number,
  redRounds: number,
  completedRounds: number,
): MatchOutcomeEvaluation {
  if (blueRounds >= FPS_CONSTANTS.ROUNDS_TO_WIN) {
    return { over: true, winner: 'blue', suddenDeathNext: false };
  }
  if (redRounds >= FPS_CONSTANTS.ROUNDS_TO_WIN) {
    return { over: true, winner: 'red', suddenDeathNext: false };
  }
  if (completedRounds >= FPS_CONSTANTS.MAX_REGULAR_ROUNDS) {
    if (blueRounds === 5 && redRounds === 5) {
      return { over: false, winner: null, suddenDeathNext: true };
    }
    const winner = blueRounds > redRounds ? 'blue' : 'red';
    return { over: true, winner, suddenDeathNext: false };
  }
  return { over: false, winner: null, suddenDeathNext: false };
}

export function computeMatchWinCoins(won: boolean): number {
  return won ? FPS_CONSTANTS.MATCH_WIN_COINS : 0;
}

export function getBombBeepInterval(bombTimerRemaining: number, totalDuration: number = FPS_CONSTANTS.BOMB_TIMER): number {
  const ratio = Math.max(0, Math.min(1, bombTimerRemaining / Math.max(1, totalDuration)));
  // Accelerates from 0.95s down to 0.13s near detonation
  return 0.13 + 0.82 * Math.pow(ratio, 1.35);
}

export function formatCoinsFa(coins: number): string {
  return `${toFaDigits(Math.max(0, Math.floor(coins)).toLocaleString('en-US'))} پوکه`;
}

export interface RoundMvpCandidate {
  id: string;
  nameFa: string;
  team: 'blue' | 'red';
  kills: number;
  damage: number;
  planted: boolean;
  defused: boolean;
}

/**
 * Brief dramatic slow-motion time scale for the start of the 5s round-end phase.
 * Holds at ~0.35x for the first 0.7s, then smoothly ramps back to 1.0x by 1.25s.
 */
export function computeRoundEndTimeScale(elapsedSec: number): number {
  if (elapsedSec <= 0) return 0.35;
  if (elapsedSec < 0.7) return 0.35;
  if (elapsedSec >= 1.25) return 1.0;
  const t = (elapsedSec - 0.7) / 0.55;
  return 0.35 + 0.65 * (t * t * (3 - 2 * t));
}

/**
 * Smooth dark transition fade (0 -> 1) over the final 0.65s of the 5s round-end phase.
 */
export function computeRoundEndFade(remainingSec: number, windowSec = 0.65): number {
  if (remainingSec >= windowSec) return 0;
  if (remainingSec <= 0) return 1;
  return 1 - remainingSec / windowSec;
}

/**
 * Picks the winning team's MVP based on defuse/plant impact, kills, and damage dealt.
 */
export function selectRoundMvp(
  candidates: RoundMvpCandidate[],
  winner: 'blue' | 'red',
  fallbackNameFa?: string,
): { nameFa: string; team: 'blue' | 'red'; kills: number; damage: number; reasonFa: string } {
  const pool = candidates.filter((c) => c.team === winner);
  const search = pool.length > 0 ? pool : candidates;
  if (search.length === 0) {
    return {
      nameFa: fallbackNameFa ?? (winner === 'blue' ? 'تیم آبی' : 'تیم قرمز'),
      team: winner,
      kills: 0,
      damage: 0,
      reasonFa: 'عملکرد تیمی',
    };
  }
  let best = search[0];
  let bestScore = -1;
  for (const c of search) {
    const score = (c.defused ? 420 : 0) + (c.planted ? 300 : 0) + c.kills * 160 + c.damage * 0.6;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  let reasonFa = 'بیشترین تأثیر';
  if (best.defused) reasonFa = 'خنثی‌سازی بمب';
  else if (best.planted && best.kills === 0) reasonFa = 'کارگذاری بمب';
  else if (best.kills >= 3) reasonFa = `${toFaDigits(best.kills)} حذف درخشان`;
  else if (best.kills > 0) reasonFa = `${toFaDigits(best.kills)} حذف`;
  else if (best.damage > 0) reasonFa = `${toFaDigits(Math.round(best.damage))} آسیب`;

  return {
    nameFa: best.nameFa,
    team: best.team,
    kills: best.kills,
    damage: Math.round(best.damage),
    reasonFa,
  };
}

/**
 * Returns the full magazine & reserve ammo for a carried weapon at the start of a round.
 */
export function computeRefilledStock(
  itemId: string,
  spec: { magSize: number; maxReserve: number },
): { mag: number; reserve: number } {
  if (itemId.startsWith('knife_')) return { mag: 1, reserve: 0 };
  if (itemId === 'zeus_x27') return { mag: 1, reserve: 0 };
  return {
    mag: Math.max(0, spec.magSize),
    reserve: Math.max(0, spec.maxReserve),
  };
}

