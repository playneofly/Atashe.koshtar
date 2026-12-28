import {
  ClientInputFrame,
  INTERP_DELAY_MS,
  LobbyPlayer,
  NetBotAuthState,
  NetPlayerAuthState,
  OnlineAuthoritativeSnapshot,
  OnlineDeltaSnapshot,
} from './onlineTypes';
import { resolveHorizontalCollisions, sampleFloorHeight } from './rules';
import { ArenaMapData, FPS_CONSTANTS, TeamId } from './types';

export interface SimPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  crouching: boolean;
}

export interface PredictionEntry {
  seq: number;
  input: ClientInputFrame;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
}

export interface ReconciliationResult {
  state: SimPhysicsState;
  errorDist: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  snapped: boolean;
  remainingBuffer: PredictionEntry[];
}

export interface PoseSample {
  ts: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

function finiteOr(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round2(v: number): number {
  return Math.round(finiteOr(v) * 100) / 100;
}

function shortestAngleDiff(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Deterministic spawn assignment shared by host and EVERY client so player IDs,
 * teams, map coordinates, and spawn slots match identically across all devices.
 */
export function assignDeterministicSpawns(
  players: Array<Pick<LobbyPlayer, 'uid' | 'team'>>,
  map: ArenaMapData,
): Map<string, { x: number; y: number; z: number; yaw: number; spawnIndex: number }> {
  const result = new Map<string, { x: number; y: number; z: number; yaw: number; spawnIndex: number }>();
  const bluePlayers = players
    .filter((p) => p.team === 'blue')
    .sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
  const redPlayers = players
    .filter((p) => p.team === 'red')
    .sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));

  bluePlayers.forEach((p, idx) => {
    const sp = map.blueSpawns[idx % map.blueSpawns.length];
    result.set(p.uid, { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, spawnIndex: idx });
  });
  redPlayers.forEach((p, idx) => {
    const sp = map.redSpawns[idx % map.redSpawns.length];
    result.set(p.uid, { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, spawnIndex: idx });
  });
  return result;
}

/**
 * Computes which spawn indices bots occupy on a team after human players take slots 0..N-1.
 */
export function getBotSpawnIndex(team: TeamId, humanCountOnTeam: number, botIndexOnTeam: number): number {
  return humanCountOnTeam + botIndexOnTeam;
}

/**
 * Sanitizes untrusted client input received by the authoritative host.
 */
export function clampInputFrame(raw: ClientInputFrame): ClientInputFrame {
  const moveX = clamp(finiteOr(raw.moveX), -1, 1);
  const moveY = clamp(finiteOr(raw.moveY), -1, 1);
  const mag = Math.hypot(moveX, moveY);
  const nx = mag > 1 ? moveX / mag : moveX;
  const ny = mag > 1 ? moveY / mag : moveY;
  const dt = clamp(finiteOr(raw.dt, 0.05), 0.004, 0.12);
  const slot = clamp(Math.round(finiteOr(raw.slot, 2)), 1, 5);
  return {
    seq: Math.max(0, Math.floor(finiteOr(raw.seq))),
    dt,
    moveX: nx,
    moveY: ny,
    yaw: finiteOr(raw.yaw),
    pitch: clamp(finiteOr(raw.pitch), -1.52, 1.52),
    jump: Boolean(raw.jump),
    crouch: Boolean(raw.crouch),
    sprint: Boolean(raw.sprint),
    defuse: Boolean(raw.defuse),
    slot,
    reloading: Boolean(raw.reloading),
    shooting: Boolean(raw.shooting),
    ts: finiteOr(raw.ts, Date.now()),
  };
}

/**
 * Deterministic player physics step shared between host simulation and client prediction.
 */
export function stepPlayerPhysics(
  state: SimPhysicsState,
  input: ClientInputFrame,
  dtRaw: number,
  map: ArenaMapData,
  moveSpeedMult = 1.0,
  scoped = false,
): SimPhysicsState {
  const dt = clamp(finiteOr(dtRaw, 0.016), 0.001, 0.08);
  const clean = clampInputFrame(input);

  let fIn = clean.moveY;
  let rIn = clean.moveX;
  const len = Math.hypot(fIn, rIn);
  if (len > 1) {
    fIn /= len;
    rIn /= len;
  }

  const fwdX = -Math.sin(clean.yaw);
  const fwdZ = -Math.cos(clean.yaw);
  const rightX = Math.cos(clean.yaw);
  const rightZ = -Math.sin(clean.yaw);
  const wishX = fwdX * fIn + rightX * rIn;
  const wishZ = fwdZ * fIn + rightZ * rIn;

  const crouching = clean.crouch;
  const sprinting = !crouching && !scoped && clean.sprint && fIn > 0.2;
  const baseSpeed = crouching
    ? FPS_CONSTANTS.CROUCH_SPEED
    : sprinting
      ? FPS_CONSTANTS.SPRINT_SPEED
      : FPS_CONSTANTS.WALK_SPEED;
  const targetSpeed = baseSpeed * moveSpeedMult * (scoped ? 0.58 : 1.0);
  const accel = state.grounded ? FPS_CONSTANTS.GROUND_ACCEL : FPS_CONSTANTS.AIR_ACCEL;

  let vx = state.vx;
  let vy = state.vy;
  let vz = state.vz;
  let grounded = state.grounded;

  if (len > 0.05) {
    const tx = wishX * targetSpeed;
    const tz = wishZ * targetSpeed;
    const dvx = tx - vx;
    const dvz = tz - vz;
    const dLen = Math.hypot(dvx, dvz);
    const step = accel * dt;
    if (dLen <= step) {
      vx = tx;
      vz = tz;
    } else {
      vx += (dvx / dLen) * step;
      vz += (dvz / dLen) * step;
    }
  } else if (grounded) {
    const damp = Math.exp(-FPS_CONSTANTS.GROUND_FRICTION * dt);
    vx *= damp;
    vz *= damp;
  }

  if (clean.jump && grounded) {
    vy = FPS_CONSTANTS.JUMP_VELOCITY;
    grounded = false;
  }

  const nextX = clamp(state.x + vx * dt, -map.halfSize + 0.65, map.halfSize - 0.65);
  const nextZ = clamp(state.z + vz * dt, -map.halfSize + 0.65, map.halfSize - 0.65);
  const pHeight = crouching ? FPS_CONSTANTS.CROUCH_HEIGHT : FPS_CONSTANTS.PLAYER_HEIGHT;
  const res = resolveHorizontalCollisions(nextX, state.y, nextZ, FPS_CONSTANTS.PLAYER_RADIUS, pHeight, map.solids);
  const x = res.x;
  const z = res.z;

  vy -= FPS_CONSTANTS.GRAVITY * dt;
  let y = state.y + vy * dt;
  const floorH = sampleFloorHeight(x, y, z, FPS_CONSTANTS.PLAYER_RADIUS, map);
  if (y <= floorH && vy <= 0) {
    y = floorH;
    vy = 0;
    grounded = true;
  } else if (grounded && y - floorH < 0.45 && vy <= 0) {
    y = floorH;
  } else if (y > floorH + 0.08) {
    grounded = false;
  }

  return { x, y, z, vx, vy, vz, grounded, crouching };
}

/**
 * Reconciles a client's local prediction ring buffer against an authoritative host pose.
 * Returns a visual smoothing offset (prevPx - reconciledPx) so small/medium corrections
 * blend smoothly over time with ZERO harsh snapping. Only hard-snaps on teleports/respawns.
 */
export function reconcilePrediction(
  buffer: PredictionEntry[],
  auth: Pick<NetPlayerAuthState, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'grounded' | 'crouching' | 'ackSeq'>,
  currentX: number,
  currentY: number,
  currentZ: number,
  map: ArenaMapData,
  moveSpeedMult = 1.0,
  snapThreshold = 4.5,
): ReconciliationResult {
  const ackIdx = buffer.findIndex((e) => e.seq === auth.ackSeq);
  const remaining = buffer.filter((e) => e.seq > auth.ackSeq);

  let errorDist = 0;
  if (ackIdx >= 0) {
    const pred = buffer[ackIdx];
    errorDist = Math.hypot(pred.x - auth.x, pred.y - auth.y, pred.z - auth.z);
  } else if (buffer.length === 0 || auth.ackSeq === 0) {
    errorDist = Math.hypot(currentX - auth.x, currentY - auth.y, currentZ - auth.z);
  } else {
    // Acked frame already evicted from buffer -> avoid snapping on stale ack
    return {
      state: {
        x: currentX,
        y: currentY,
        z: currentZ,
        vx: auth.vx,
        vy: auth.vy,
        vz: auth.vz,
        grounded: auth.grounded,
        crouching: auth.crouching,
      },
      errorDist: 0,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      snapped: false,
      remainingBuffer: remaining,
    };
  }

  if (errorDist >= snapThreshold) {
    return {
      state: {
        x: auth.x,
        y: auth.y,
        z: auth.z,
        vx: auth.vx,
        vy: auth.vy,
        vz: auth.vz,
        grounded: auth.grounded,
        crouching: auth.crouching,
      },
      errorDist,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      snapped: true,
      remainingBuffer: [],
    };
  }

  let cur: SimPhysicsState = {
    x: auth.x,
    y: auth.y,
    z: auth.z,
    vx: auth.vx,
    vy: auth.vy,
    vz: auth.vz,
    grounded: auth.grounded,
    crouching: auth.crouching,
  };

  const replayed: PredictionEntry[] = [];
  for (const entry of remaining) {
    cur = stepPlayerPhysics(cur, entry.input, entry.input.dt, map, moveSpeedMult, false);
    replayed.push({
      seq: entry.seq,
      input: entry.input,
      x: cur.x,
      y: cur.y,
      z: cur.z,
      vx: cur.vx,
      vy: cur.vy,
      vz: cur.vz,
      grounded: cur.grounded,
    });
  }

  // Smooth visual offset so camera slides smoothly instead of snapping
  const offsetX = currentX - cur.x;
  const offsetY = currentY - cur.y;
  const offsetZ = currentZ - cur.z;

  return {
    state: cur,
    errorDist,
    offsetX,
    offsetY,
    offsetZ,
    snapped: false,
    remainingBuffer: replayed,
  };
}

/**
 * 100ms-buffered pose interpolator for remote players and bots on clients.
 * Smoothly absorbs jitter and 200ms network latency without teleporting.
 */
export class PoseInterpBuffer {
  private samples: PoseSample[] = [];
  private readonly maxSamples = 24;

  public clear(): void {
    this.samples.length = 0;
  }

  public push(sample: PoseSample): void {
    const last = this.samples[this.samples.length - 1];
    if (last && sample.ts <= last.ts) {
      // Ignore out-of-order samples
      return;
    }
    this.samples.push(sample);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  public resetTo(sample: PoseSample): void {
    this.samples = [sample];
  }

  public sampleAt(renderTs: number): PoseSample | null {
    const len = this.samples.length;
    if (len === 0) return null;
    if (len === 1) return this.samples[0];

    const first = this.samples[0];
    const last = this.samples[len - 1];

    if (renderTs <= first.ts) return first;
    if (renderTs >= last.ts) {
      // Gentle bounded extrapolation (max 60ms) to bridge brief packet jitter
      const prev = this.samples[len - 2];
      const span = Math.max(16, last.ts - prev.ts);
      const extra = Math.min(60, renderTs - last.ts);
      const ratio = extra / span;
      return {
        ts: last.ts + extra,
        x: last.x + (last.x - prev.x) * ratio,
        y: last.y + (last.y - prev.y) * ratio,
        z: last.z + (last.z - prev.z) * ratio,
        yaw: last.yaw + shortestAngleDiff(prev.yaw, last.yaw) * ratio,
        pitch: last.pitch + (last.pitch - prev.pitch) * ratio,
      };
    }

    for (let i = len - 2; i >= 0; i--) {
      const a = this.samples[i];
      const b = this.samples[i + 1];
      if (renderTs >= a.ts && renderTs <= b.ts) {
        const span = Math.max(1, b.ts - a.ts);
        const t = clamp((renderTs - a.ts) / span, 0, 1);
        return {
          ts: renderTs,
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          z: a.z + (b.z - a.z) * t,
          yaw: a.yaw + shortestAngleDiff(a.yaw, b.yaw) * t,
          pitch: a.pitch + (b.pitch - a.pitch) * t,
        };
      }
    }
    return last;
  }

  public getDefaultRenderTs(nowMs: number, delayMs = INTERP_DELAY_MS): number {
    return nowMs - delayMs;
  }
}

export function compactSnapshot(snap: OnlineAuthoritativeSnapshot): OnlineAuthoritativeSnapshot {
  return {
    ...snap,
    phaseTimer: round2(snap.phaseTimer),
    bombTimer: round2(snap.bombTimer),
    bombX: round2(snap.bombX),
    bombY: round2(snap.bombY),
    bombZ: round2(snap.bombZ),
    plantProgress: round2(snap.plantProgress),
    defuseProgress: round2(snap.defuseProgress),
    players: snap.players.map((p) => ({
      ...p,
      x: round2(p.x),
      y: round2(p.y),
      z: round2(p.z),
      vx: round2(p.vx),
      vy: round2(p.vy),
      vz: round2(p.vz),
      yaw: round2(p.yaw),
      pitch: round2(p.pitch),
      hp: Math.round(p.hp),
      armor: Math.round(p.armor),
      money: Math.round(p.money),
    })),
    bots: snap.bots.map((b) => ({
      ...b,
      x: round2(b.x),
      y: round2(b.y),
      z: round2(b.z),
      yaw: round2(b.yaw),
      pitch: round2(b.pitch),
      hp: Math.round(b.hp),
      armor: Math.round(b.armor),
      money: Math.round(b.money),
    })),
  };
}

function diffObject<T extends object>(
  prev: T,
  next: T,
  floatTolerance = 0.015,
): Partial<T> | null {
  const out: Partial<T> = {};
  let changed = false;
  const keys = Object.keys(next) as (keyof T)[];
  for (const k of keys) {
    const pv = prev[k];
    const nv = next[k];
    if (typeof pv === 'number' && typeof nv === 'number') {
      if (Math.abs(pv - nv) > floatTolerance) {
        out[k] = nv;
        changed = true;
      }
    } else if (pv !== nv) {
      out[k] = nv;
      changed = true;
    }
  }
  return changed ? out : null;
}

function sameRoundEndSummary(
  a: OnlineAuthoritativeSnapshot['roundEndSummary'],
  b: OnlineAuthoritativeSnapshot['roundEndSummary'],
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.winner === b.winner &&
    a.reasonKind === b.reasonKind &&
    a.blueRounds === b.blueRounds &&
    a.redRounds === b.redRounds &&
    a.blueBonus === b.blueBonus &&
    a.redBonus === b.redBonus &&
    a.mvpNameFa === b.mvpNameFa &&
    a.mvpTeam === b.mvpTeam &&
    a.mvpKills === b.mvpKills &&
    a.mvpDamage === b.mvpDamage
  );
}

/**
 * Builds a compact delta snapshot comparing `next` against `prev`.
 * When `forceFull` is true or `prev` is null, sends a full keyframe.
 */
export function buildDeltaSnapshot(
  prev: OnlineAuthoritativeSnapshot | null,
  rawNext: OnlineAuthoritativeSnapshot,
  forceFull = false,
): OnlineDeltaSnapshot {
  const next = compactSnapshot(rawNext);
  if (forceFull || !prev) {
    return {
      seq: next.seq,
      baseSeq: 0,
      full: true,
      hostUid: next.hostUid,
      ts: next.ts,
      roundNumber: next.roundNumber,
      phase: next.phase,
      phaseTimer: next.phaseTimer,
      blueRounds: next.blueRounds,
      redRounds: next.redRounds,
      blueLossStreak: next.blueLossStreak,
      redLossStreak: next.redLossStreak,
      bomberTeam: next.bomberTeam,
      bombPlanted: next.bombPlanted,
      plantedSiteId: next.plantedSiteId,
      bombTimer: next.bombTimer,
      bombDropped: next.bombDropped,
      bombX: next.bombX,
      bombY: next.bombY,
      bombZ: next.bombZ,
      bombCarrierId: next.bombCarrierId,
      plantProgress: next.plantProgress,
      defuseProgress: next.defuseProgress,
      bannerText: next.bannerText,
      bannerWin: next.bannerWin,
      roundEndSummary: next.roundEndSummary ?? null,
      players: next.players,
      bots: next.bots,
    };
  }

  const delta: OnlineDeltaSnapshot = {
    seq: next.seq,
    baseSeq: prev.seq,
    full: false,
    hostUid: next.hostUid,
    ts: next.ts,
  };

  if (prev.roundNumber !== next.roundNumber) delta.roundNumber = next.roundNumber;
  if (prev.phase !== next.phase) delta.phase = next.phase;
  if (Math.abs(prev.phaseTimer - next.phaseTimer) > 0.08) delta.phaseTimer = next.phaseTimer;
  if (prev.blueRounds !== next.blueRounds) delta.blueRounds = next.blueRounds;
  if (prev.redRounds !== next.redRounds) delta.redRounds = next.redRounds;
  if (prev.blueLossStreak !== next.blueLossStreak) delta.blueLossStreak = next.blueLossStreak;
  if (prev.redLossStreak !== next.redLossStreak) delta.redLossStreak = next.redLossStreak;
  if (prev.bomberTeam !== next.bomberTeam) delta.bomberTeam = next.bomberTeam;
  if (prev.bombPlanted !== next.bombPlanted) delta.bombPlanted = next.bombPlanted;
  if (prev.plantedSiteId !== next.plantedSiteId) delta.plantedSiteId = next.plantedSiteId;
  if (Math.abs(prev.bombTimer - next.bombTimer) > 0.08) delta.bombTimer = next.bombTimer;
  if (prev.bombDropped !== next.bombDropped) delta.bombDropped = next.bombDropped;
  if (Math.abs(prev.bombX - next.bombX) > 0.02) delta.bombX = next.bombX;
  if (Math.abs(prev.bombY - next.bombY) > 0.02) delta.bombY = next.bombY;
  if (Math.abs(prev.bombZ - next.bombZ) > 0.02) delta.bombZ = next.bombZ;
  if (prev.bombCarrierId !== next.bombCarrierId) delta.bombCarrierId = next.bombCarrierId;
  if (Math.abs(prev.plantProgress - next.plantProgress) > 0.02) delta.plantProgress = next.plantProgress;
  if (Math.abs(prev.defuseProgress - next.defuseProgress) > 0.02) delta.defuseProgress = next.defuseProgress;
  if (prev.bannerText !== next.bannerText) delta.bannerText = next.bannerText;
  if (prev.bannerWin !== next.bannerWin) delta.bannerWin = next.bannerWin;
  if (!sameRoundEndSummary(prev.roundEndSummary ?? null, next.roundEndSummary ?? null)) {
    delta.roundEndSummary = next.roundEndSummary ?? null;
  }

  const prevPlayersMap = new Map(prev.players.map((p) => [p.uid, p]));
  const nextPlayerUids = new Set(next.players.map((p) => p.uid));
  const changedPlayers: (Partial<NetPlayerAuthState> & { uid: string })[] = [];
  for (const np of next.players) {
    const pp = prevPlayersMap.get(np.uid);
    if (!pp) {
      changedPlayers.push(np);
    } else {
      const diff = diffObject(pp, np, 0.015);
      if (diff) changedPlayers.push({ uid: np.uid, ...diff });
    }
  }
  const removedPlayerUids: string[] = [];
  for (const pp of prev.players) {
    if (!nextPlayerUids.has(pp.uid)) removedPlayerUids.push(pp.uid);
  }
  if (changedPlayers.length > 0) delta.players = changedPlayers;
  if (removedPlayerUids.length > 0) delta.removedPlayerUids = removedPlayerUids;

  const prevBotsMap = new Map(prev.bots.map((b) => [b.id, b]));
  const changedBots: (Partial<NetBotAuthState> & { id: string })[] = [];
  for (const nb of next.bots) {
    const pb = prevBotsMap.get(nb.id);
    if (!pb) {
      changedBots.push(nb);
    } else {
      const diff = diffObject(pb, nb, 0.02);
      if (diff) changedBots.push({ id: nb.id, ...diff });
    }
  }
  if (changedBots.length > 0) delta.bots = changedBots;

  return delta;
}

/**
 * Applies a received compact delta snapshot onto the client's last reconstructed snapshot.
 * Drops out-of-order packets and returns `{ snapshot: null, needsKeyframe: true }` if a base is missing.
 */
export function applyDeltaSnapshot(
  base: OnlineAuthoritativeSnapshot | null,
  delta: OnlineDeltaSnapshot,
): { snapshot: OnlineAuthoritativeSnapshot | null; dropped: boolean; needsKeyframe: boolean } {
  if (base && delta.seq <= base.seq && delta.hostUid === base.hostUid) {
    return { snapshot: null, dropped: true, needsKeyframe: false };
  }
  if (!delta.full && (!base || delta.hostUid !== base.hostUid)) {
    return { snapshot: null, dropped: true, needsKeyframe: true };
  }
  if (delta.full) {
    const snap: OnlineAuthoritativeSnapshot = {
      seq: delta.seq,
      hostUid: delta.hostUid,
      roundNumber: delta.roundNumber ?? 1,
      phase: delta.phase ?? 'buy',
      phaseTimer: delta.phaseTimer ?? FPS_CONSTANTS.BUY_PHASE_TIME,
      blueRounds: delta.blueRounds ?? 0,
      redRounds: delta.redRounds ?? 0,
      blueLossStreak: delta.blueLossStreak ?? 0,
      redLossStreak: delta.redLossStreak ?? 0,
      bomberTeam: delta.bomberTeam ?? 'red',
      bombPlanted: delta.bombPlanted ?? false,
      plantedSiteId: delta.plantedSiteId ?? null,
      bombTimer: delta.bombTimer ?? 0,
      bombDropped: delta.bombDropped ?? false,
      bombX: delta.bombX ?? 0,
      bombY: delta.bombY ?? 0,
      bombZ: delta.bombZ ?? 0,
      bombCarrierId: delta.bombCarrierId ?? null,
      plantProgress: delta.plantProgress ?? 0,
      defuseProgress: delta.defuseProgress ?? 0,
      bannerText: delta.bannerText ?? null,
      bannerWin: delta.bannerWin ?? null,
      roundEndSummary: delta.roundEndSummary ?? null,
      players: (delta.players ?? []) as NetPlayerAuthState[],
      bots: (delta.bots ?? []) as NetBotAuthState[],
      ts: delta.ts,
    };
    return { snapshot: snap, dropped: false, needsKeyframe: false };
  }

  const prev = base!;
  const playersMap = new Map(prev.players.map((p) => [p.uid, { ...p }]));
  if (delta.removedPlayerUids) {
    for (const uid of delta.removedPlayerUids) playersMap.delete(uid);
  }
  if (delta.players) {
    for (const patch of delta.players) {
      const existing = playersMap.get(patch.uid);
      if (existing) {
        playersMap.set(patch.uid, { ...existing, ...patch });
      } else if ('name' in patch && 'team' in patch && 'x' in patch) {
        playersMap.set(patch.uid, patch as NetPlayerAuthState);
      }
    }
  }

  const botsMap = new Map(prev.bots.map((b) => [b.id, { ...b }]));
  if (delta.bots) {
    for (const patch of delta.bots) {
      const existing = botsMap.get(patch.id);
      if (existing) {
        botsMap.set(patch.id, { ...existing, ...patch });
      } else if ('nameFa' in patch && 'team' in patch && 'x' in patch) {
        botsMap.set(patch.id, patch as NetBotAuthState);
      }
    }
  }

  const next: OnlineAuthoritativeSnapshot = {
    seq: delta.seq,
    hostUid: delta.hostUid,
    roundNumber: delta.roundNumber ?? prev.roundNumber,
    phase: delta.phase ?? prev.phase,
    phaseTimer: delta.phaseTimer ?? prev.phaseTimer,
    blueRounds: delta.blueRounds ?? prev.blueRounds,
    redRounds: delta.redRounds ?? prev.redRounds,
    blueLossStreak: delta.blueLossStreak ?? prev.blueLossStreak,
    redLossStreak: delta.redLossStreak ?? prev.redLossStreak,
    bomberTeam: delta.bomberTeam ?? prev.bomberTeam,
    bombPlanted: delta.bombPlanted ?? prev.bombPlanted,
    plantedSiteId: delta.plantedSiteId !== undefined ? delta.plantedSiteId : prev.plantedSiteId,
    bombTimer: delta.bombTimer ?? prev.bombTimer,
    bombDropped: delta.bombDropped ?? prev.bombDropped,
    bombX: delta.bombX ?? prev.bombX,
    bombY: delta.bombY ?? prev.bombY,
    bombZ: delta.bombZ ?? prev.bombZ,
    bombCarrierId: delta.bombCarrierId !== undefined ? delta.bombCarrierId : prev.bombCarrierId,
    plantProgress: delta.plantProgress ?? prev.plantProgress,
    defuseProgress: delta.defuseProgress ?? prev.defuseProgress,
    bannerText: delta.bannerText !== undefined ? delta.bannerText : prev.bannerText,
    bannerWin: delta.bannerWin !== undefined ? delta.bannerWin : prev.bannerWin,
    roundEndSummary: delta.roundEndSummary !== undefined ? delta.roundEndSummary : (prev.roundEndSummary ?? null),
    players: Array.from(playersMap.values()),
    bots: Array.from(botsMap.values()),
    ts: delta.ts,
  };
  return { snapshot: next, dropped: false, needsKeyframe: false };
}

export function canMigrateFromSnapshot(
  snap: OnlineAuthoritativeSnapshot | null,
  newHostUid: string,
): OnlineAuthoritativeSnapshot | null {
  if (!snap) return null;
  if (!Array.isArray(snap.players) || snap.players.length === 0) return null;
  return {
    ...snap,
    hostUid: newHostUid,
    seq: snap.seq + 1,
    ts: Date.now(),
  };
}
