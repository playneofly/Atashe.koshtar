import assert from 'node:assert/strict';
import test from 'node:test';
import { BotAnimInput, computeBotAnimPose, STRIDE_CYCLE_METERS } from './characterAnim';

function baseInput(overrides: Partial<BotAnimInput> = {}): BotAnimInput {
  return {
    horizSpeed: 0,
    strafeRatio: 0,
    forwardRatio: 1,
    walkDist: 0,
    time: 0,
    crouching: false,
    airborne: false,
    aiming: false,
    aimPitch: 0,
    reloadProgress: 0,
    hitReact: 0,
    dead: false,
    deathProgress: 0,
    deathVariant: 0,
    ...overrides,
  };
}

test('foot-locked stride is symmetric, cyclic, and bends knees backward', () => {
  const q1 = computeBotAnimPose(baseInput({ horizSpeed: 5.0, walkDist: STRIDE_CYCLE_METERS * 0.25 }));
  const q3 = computeBotAnimPose(baseInput({ horizSpeed: 5.0, walkDist: STRIDE_CYCLE_METERS * 0.75 }));
  assert.ok(q1.legLRotX > 0.25 && q1.legRRotX < -0.25, 'quarter cycle extends opposite legs');
  assert.ok(Math.abs(q1.legLRotX + q3.legLRotX) < 0.001, 'stride wraps symmetrically');

  const passL = computeBotAnimPose(baseInput({ horizSpeed: 5.0, walkDist: 0 }));
  assert.ok(passL.kneeLRotX < -0.35, 'swinging knee bends backward (negative X)');
  assert.ok(passL.kneeRRotX <= 0.001, 'planted knee never hyperextends forward');

  const strafeR = computeBotAnimPose(baseInput({ horizSpeed: 4.5, strafeRatio: 1, forwardRatio: 0, walkDist: STRIDE_CYCLE_METERS * 0.25 }));
  assert.ok(Math.abs(strafeR.legLRotZ) > 0.1, 'lateral strafe swings hips sideways');
});

test('crouch drops hips below -0.22m and folds both knees', () => {
  const pose = computeBotAnimPose(baseInput({ crouching: true }));
  assert.ok(pose.hipsY < -0.22, `expected crouched hipsY < -0.22, got ${pose.hipsY}`);
  assert.ok(pose.kneeLRotX < -0.9 && pose.kneeRRotX < -0.8, 'both knees fold backward when crouching');
});

test('airborne jump tucks legs differently from idle', () => {
  const idle = computeBotAnimPose(baseInput());
  const jump = computeBotAnimPose(baseInput({ airborne: true }));
  assert.ok(jump.kneeLRotX < -0.7 && jump.kneeRRotX < -0.5, 'jump bends knees backward');
  assert.ok(jump.hipsY > idle.hipsY, 'jump elevates pelvis');
});

test('aiming aligns gun horizontally forward (-Z) and tracks aim pitch', () => {
  const level = computeBotAnimPose(baseInput({ aiming: true, aimPitch: 0 }));
  const totalGunX = level.armRRotX + level.elbowRRotX;
  assert.ok(
    Math.abs(totalGunX - Math.PI / 2) < 0.05,
    `expected armR+elbowR ≈ PI/2 (1.57) to level gun, got ${totalGunX.toFixed(3)}`,
  );
  assert.ok(level.elbowRRotX > 0.5 && level.elbowLRotX > 0.5, 'elbows bend forward (+X)');
  assert.ok(level.armLRotY < -0.2, 'left arm swings inward across chest (-Y)');

  const up = computeBotAnimPose(baseInput({ aiming: true, aimPitch: 0.4 }));
  const down = computeBotAnimPose(baseInput({ aiming: true, aimPitch: -0.4 }));
  assert.ok(up.armRRotX > level.armRRotX && down.armRRotX < level.armRRotX, 'aimPitch tilts weapon up/down');
});

test('reload animates left hand across pouch, mag insert, and bolt rack', () => {
  const pouch = computeBotAnimPose(baseInput({ aiming: true, reloadProgress: 0.35 }));
  const insert = computeBotAnimPose(baseInput({ aiming: true, reloadProgress: 0.65 }));
  const rack = computeBotAnimPose(baseInput({ aiming: true, reloadProgress: 0.9 }));
  assert.ok(pouch.armLRotX < insert.armLRotX, 'hand moves up from pouch to magazine well');
  assert.ok(rack.elbowLRotX > 0.9, 'elbow stays bent forward during bolt rack');
});

test('hit reaction flinches spine and head', () => {
  const calm = computeBotAnimPose(baseInput({ aiming: true }));
  const hit = computeBotAnimPose(baseInput({ aiming: true, hitReact: 1.0 }));
  assert.ok(hit.spineRotX < calm.spineRotX - 0.15, 'spine snaps back on hit');
  assert.ok(hit.headRotX > calm.headRotX + 0.2, 'head flinches on hit');
});

test('all three death fall variants produce distinct grounded collapses', () => {
  const v0 = computeBotAnimPose(baseInput({ dead: true, deathProgress: 1, deathVariant: 0 }));
  const v1 = computeBotAnimPose(baseInput({ dead: true, deathProgress: 1, deathVariant: 1 }));
  const v2 = computeBotAnimPose(baseInput({ dead: true, deathProgress: 1, deathVariant: 2 }));

  assert.ok(v0.bodyRotX < -1.2, 'variant 0 falls forward');
  assert.ok(v1.bodyRotX > 1.2, 'variant 1 falls backward');
  assert.ok(v2.bodyRotZ > 1.2, 'variant 2 collapses sideways');
});
