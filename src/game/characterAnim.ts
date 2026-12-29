export type BotDeathVariant = 0 | 1 | 2;

export interface BotAnimInput {
  horizSpeed: number;
  strafeRatio: number; // -1 (left) .. +1 (right) relative to facing
  forwardRatio: number; // -1 (back) .. +1 (forward) relative to facing
  walkDist: number;
  time: number;
  crouching: boolean;
  airborne: boolean;
  aiming: boolean;
  aimPitch: number; // radians
  reloadProgress: number; // 0 = not reloading, 0..1 active reload
  hitReact: number; // 0..1 decaying flinch impulse
  dead: boolean;
  deathProgress: number; // 0..1 fall progression
  deathVariant: BotDeathVariant;
  dt?: number; // frame delta seconds for AnimationMixer playback
  shooting?: boolean; // triggers Run_Shoot / Gun_Shoot clips
}

export interface BotAnimPose {
  hipsY: number;
  hipsRotY: number;
  bodyRotX: number;
  bodyRotZ: number;
  spineRotX: number;
  spineRotY: number;
  spineRotZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  legLRotX: number;
  legLRotZ: number;
  kneeLRotX: number;
  ankleLRotX: number;
  legRRotX: number;
  legRRotZ: number;
  kneeRRotX: number;
  ankleRRotX: number;
  armRRotX: number;
  armRRotY: number;
  armRRotZ: number;
  elbowRRotX: number;
  armLRotX: number;
  armLRotY: number;
  armLRotZ: number;
  elbowLRotX: number;
  dropY: number;
}

/**
 * Exact distance (meters) covered per full left+right stride cycle so planted
 * boots match ground velocity and never visually slide across the floor.
 */
export const STRIDE_CYCLE_METERS = 1.62;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Computes full skeletal-style joint angles for realistic-cartoon articulated
 * human characters across idle, walk, run, strafe, crouch, jump, aim, reload,
 * hit reaction, and 3 distinct weighted death falls.
 */
export function computeBotAnimPose(input: BotAnimInput): BotAnimPose {
  const pose: BotAnimPose = {
    hipsY: 0,
    hipsRotY: 0,
    bodyRotX: 0,
    bodyRotZ: 0,
    spineRotX: 0,
    spineRotY: 0,
    spineRotZ: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    legLRotX: 0,
    legLRotZ: 0,
    kneeLRotX: 0,
    ankleLRotX: 0,
    legRRotX: 0,
    legRRotZ: 0,
    kneeRRotX: 0,
    ankleRRotX: 0,
    armRRotX: 0.34,
    armRRotY: 0.06,
    armRRotZ: 0.04,
    elbowRRotX: 1.23,
    armLRotX: 0.56,
    armLRotY: -0.44,
    armLRotZ: -0.06,
    elbowLRotX: 1.0,
    dropY: 0,
  };

  // ==================== DEATH FALL VARIANTS ====================
  if (input.dead) {
    const t = clamp(input.deathProgress, 0, 1);
    const ease = t < 0.72
      ? 1 - Math.pow(1 - t / 0.72, 3)
      : 1 - Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.06;

    if (input.deathVariant === 0) {
      // Forward crumple
      pose.bodyRotX = -ease * (Math.PI * 0.5);
      pose.dropY = -Math.sin(Math.abs(pose.bodyRotX)) * 0.14;
      pose.kneeLRotX = -ease * 0.58;
      pose.kneeRRotX = -ease * 0.42;
      pose.armRRotX = ease * 0.75;
      pose.elbowRRotX = 0.65;
      pose.armLRotX = ease * 0.55;
      pose.elbowLRotX = 0.55;
      pose.headRotX = -ease * 0.22;
    } else if (input.deathVariant === 1) {
      // Backward stagger fall
      pose.bodyRotX = ease * (Math.PI * 0.5);
      pose.dropY = -Math.sin(pose.bodyRotX) * 0.12;
      pose.legLRotX = 0.22 * ease;
      pose.kneeLRotX = -ease * 0.42;
      pose.legRRotX = -ease * 0.14;
      pose.armRRotZ = ease * 0.58;
      pose.elbowRRotX = 0.45;
      pose.armLRotZ = -ease * 0.52;
      pose.elbowLRotX = 0.4;
      pose.headRotX = ease * 0.32;
    } else {
      // Side twist collapse
      pose.bodyRotZ = ease * (Math.PI * 0.48);
      pose.bodyRotX = ease * 0.16;
      pose.dropY = -ease * 0.16;
      pose.legLRotZ = -ease * 0.16;
      pose.kneeLRotX = -ease * 0.48;
      pose.armRRotZ = ease * 0.62;
      pose.elbowRRotX = 0.5;
      pose.armLRotX = ease * 0.6;
      pose.elbowLRotX = 0.45;
    }
    return pose;
  }

  // ==================== IDLE BREATHING ====================
  const breath = Math.sin(input.time * 2.15);
  pose.hipsY = breath * 0.008;
  pose.spineRotX = 0.04 + breath * 0.012;
  pose.headRotX = -breath * 0.015;

  // ==================== LOCOMOTION (FOOT-LOCKED STRIDE) ====================
  const speedNorm = clamp(input.horizSpeed / 6.2, 0, 1.35);
  const runBlend = clamp((input.horizSpeed - 4.4) / 2.2, 0, 1);

  if (input.airborne) {
    // Airborne tucked jump pose
    pose.hipsY += 0.04;
    pose.spineRotX += 0.12;
    pose.legLRotX = 0.52;
    pose.kneeLRotX = -0.92;
    pose.ankleLRotX = 0.32;
    pose.legRRotX = -0.22;
    pose.kneeRRotX = -0.68;
    pose.ankleRRotX = 0.25;
  } else if (speedNorm > 0.06) {
    const phase = (input.walkDist / STRIDE_CYCLE_METERS) * Math.PI * 2;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const moveDirSign = input.forwardRatio < -0.2 ? -1 : 1;
    const fwdAmt = clamp(Math.abs(input.forwardRatio), 0, 1);
    const strafeAmt = clamp(input.strafeRatio, -1, 1);

    // Calibrated hip angle matched to STRIDE_CYCLE_METERS (~0.8m leg length)
    // so the boot planted at phase=0/PI stays anchored on the ground!
    const amp = (0.42 + runBlend * 0.22) * clamp(speedNorm, 0.25, 1.15);
    const legSwing = s * amp * moveDirSign * Math.max(0.35, fwdAmt);

    // Knee bends backward (negative X in our rig convention) during swing lift!
    const liftL = Math.max(0, c);
    const liftR = Math.max(0, -c);

    pose.legLRotX = legSwing;
    pose.kneeLRotX = -liftL * (0.48 + runBlend * 0.44) * Math.min(1, speedNorm);
    pose.ankleLRotX = -pose.legLRotX * 0.55 + liftL * 0.22;

    pose.legRRotX = -legSwing;
    pose.kneeRRotX = -liftR * (0.48 + runBlend * 0.44) * Math.min(1, speedNorm);
    pose.ankleRRotX = -pose.legRRotX * 0.55 + liftR * 0.22;

    // Lateral strafe hip roll & side step
    const sideStep = strafeAmt * s * 0.28 * Math.min(1, speedNorm);
    pose.legLRotZ = sideStep;
    pose.legRRotZ = -sideStep;

    // Realistic hip bob peaks twice per cycle (passing stance)
    const bobAmp = (0.022 + runBlend * 0.022) * Math.min(1, speedNorm);
    pose.hipsY += Math.abs(c) * bobAmp - bobAmp * 0.45;
    pose.hipsRotY = -s * 0.09 * Math.min(1, speedNorm);
    pose.spineRotY = s * 0.1 * Math.min(1, speedNorm);
    pose.spineRotX += (0.06 + runBlend * 0.1) * Math.min(1, speedNorm);
    pose.spineRotZ = -strafeAmt * 0.06 * Math.min(1, speedNorm);
  }

  // ==================== CROUCH ====================
  if (input.crouching) {
    pose.hipsY -= 0.27;
    pose.spineRotX += 0.22;
    pose.legLRotX += 0.58;
    pose.kneeLRotX -= 1.12;
    pose.ankleLRotX += 0.52;
    pose.legRRotX += 0.48;
    pose.kneeRRotX -= 0.96;
    pose.ankleRRotX += 0.46;
  }

  // ==================== AIMING & ARMS (-Z forward, +X elbow bends forward) ====================
  const aimPitch = clamp(input.aimPitch, -0.85, 0.85);
  if (input.aiming) {
    // armR + elbowR = +PI/2 cancels gunGroup.rotation.x (-PI/2) -> barrel points dead straight (-Z)!
    pose.armRRotX = 0.42 + aimPitch * 0.85;
    pose.armRRotY = 0.08;
    pose.armRRotZ = 0.04;
    pose.elbowRRotX = 1.15;

    // Left arm swings inward (-Y yaw) to support rifle forend naturally
    pose.armLRotX = 0.62 + aimPitch * 0.72;
    pose.armLRotY = -0.52;
    pose.armLRotZ = -0.08;
    pose.elbowLRotX = 0.95;
    pose.headRotX = aimPitch * 0.55;
    pose.headRotZ = -0.06;
  } else {
    // Lowered tactical patrol carry with subtle walk sway
    const sway = speedNorm > 0.06 ? Math.sin((input.walkDist / STRIDE_CYCLE_METERS) * Math.PI * 2) * 0.1 * Math.min(1, speedNorm) : 0;
    pose.armRRotX = 0.16 - sway * 0.35;
    pose.armRRotY = 0.08;
    pose.armRRotZ = 0.04;
    pose.elbowRRotX = 1.08;

    pose.armLRotX = 0.34 + sway * 0.45;
    pose.armLRotY = -0.46;
    pose.armLRotZ = -0.06;
    pose.elbowLRotX = 0.96;
  }

  // ==================== RELOAD ANIMATION ====================
  if (input.reloadProgress > 0) {
    const p = clamp(input.reloadProgress, 0, 1);
    const magPhase = Math.sin(p * Math.PI);
    pose.spineRotZ += 0.08 * magPhase;
    pose.armRRotX -= 0.18 * magPhase;
    pose.armRRotZ += 0.14 * magPhase;
    if (p < 0.48) {
      // Left hand drops to chest mag pouch
      const d = p / 0.48;
      pose.armLRotX = 0.34 - d * 0.42;
      pose.armLRotY = -0.46 - d * 0.25;
      pose.elbowLRotX = 0.96 + d * 0.62;
    } else if (p < 0.82) {
      // Left hand inserts mag upward into weapon
      const u = (p - 0.48) / 0.34;
      pose.armLRotX = -0.08 + u * 0.72;
      pose.armLRotY = -0.71 + u * 0.22;
      pose.elbowLRotX = 1.58 - u * 0.62;
    } else {
      // Left hand racks bolt/charging handle
      const r = (p - 0.82) / 0.18;
      pose.armLRotX = 0.64 + Math.sin(r * Math.PI) * 0.12;
      pose.elbowLRotX = 0.96 + Math.sin(r * Math.PI) * 0.28;
    }
    pose.headRotX -= 0.14 * magPhase;
  }

  // ==================== HIT REACTION FLINCH ====================
  if (input.hitReact > 0.01) {
    const h = clamp(input.hitReact, 0, 1);
    pose.spineRotX -= h * 0.26;
    pose.spineRotZ += h * 0.1;
    pose.headRotX += h * 0.32;
    pose.armRRotX += h * 0.12;
  }

  return pose;
}
