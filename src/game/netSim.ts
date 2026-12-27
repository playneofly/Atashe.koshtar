import {
  ClientInputFrame,
  NetPlayerAuthState,
  OnlineAuthoritativeSnapshot,
} from './onlineTypes';
import { resolveHorizontalCollisions, sampleFloorHeight } from './rules';
import { ArenaMapData, FPS_CONSTANTS } from './types';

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
  snapped: boolean;
  remainingBuffer: PredictionEntry[];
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
 * Deterministic player physics step shared between:
 *  - Authoritative Host (simulating connected clients from their input stream)
 *  - Clients (client-side prediction & reconciliation against host snapshots)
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
 * Reconciles a client's prediction ring buffer against an authoritative snapshot from the host.
 * Drops acknowledged inputs, replays remaining unacknowledged inputs from the host state,
 * and flags hard snaps when divergence exceeds `snapThreshold`.
 */
export function reconcilePrediction(
  buffer: PredictionEntry[],
  auth: Pick<NetPlayerAuthState, 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'grounded' | 'crouching' | 'ackSeq'>,
  map: ArenaMapData,
  moveSpeedMult = 1.0,
  snapThreshold = 2.6,
): ReconciliationResult {
  const ackIdx = buffer.findIndex((e) => e.seq === auth.ackSeq);
  const remaining = buffer.filter((e) => e.seq > auth.ackSeq);

  let errorDist = 0;
  if (ackIdx >= 0) {
    const pred = buffer[ackIdx];
    errorDist = Math.hypot(pred.x - auth.x, pred.y - auth.y, pred.z - auth.z);
  } else if (buffer.length > 0 && auth.ackSeq > 0) {
    const latest = buffer[buffer.length - 1];
    errorDist = Math.hypot(latest.x - auth.x, latest.y - auth.y, latest.z - auth.z);
  }

  // Huge divergence (e.g., round respawn or teleport) -> hard snap & clear buffer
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

  return {
    state: cur,
    errorDist,
    snapped: false,
    remainingBuffer: replayed,
  };
}

/**
 * Compacts numeric precision on snapshots before sending over WebRTC or RTDB relay.
 */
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

/**
 * Checks whether a cached snapshot can be safely used to hydrate a newly elected host during migration.
 */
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
