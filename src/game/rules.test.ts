import test from 'node:test';
import assert from 'node:assert/strict';
import { buildArenaMap, MAP_LIST } from './map';
import {
  calculateGentleAimAssistYawPitch,
  clampMoney,
  computeRoundReward,
  computeStereoPan,
  computeWeaponDamage,
  formatMoneyFa,
  formatTimeFa,
  getDefuseDuration,
  getRampHeightAt,
  getStreakBannerText,
  hasLineOfSight,
  pickSafestSpawn,
  rayHitTarget,
  resolveHorizontalCollisions,
  sampleFloorHeight,
  toFaDigits,
} from './rules';
import { FPS_CONSTANTS } from './types';

test('all 3 maps build cleanly with team spawns, bomb site, ramps, and connected waypoints', () => {
  assert.equal(MAP_LIST.length, 3);
  for (const m of MAP_LIST) {
    const map = buildArenaMap(m.id);
    assert.ok(map.blueSpawns.length >= 4, `${m.id} blue spawns`);
    assert.ok(map.redSpawns.length >= 4, `${m.id} red spawns`);
    assert.ok(map.ramps.length >= 2, `${m.id} ramps`);
    assert.ok(map.bombSite.radius > 0, `${m.id} bomb site`);
    assert.ok(map.waypoints.every((w) => w.neighbors.length > 0), `${m.id} waypoints`);
  }
});

test('harbor ramp interpolation and floor sampling allow smooth bridge ascent', () => {
  const map = buildArenaMap('harbor');
  const northRamp = map.ramps.find((r) => r.id === 'ramp-center-n')!;
  const hLow = getRampHeightAt(0, northRamp.minZ + 0.05, northRamp)!;
  const hMid = getRampHeightAt(0, (northRamp.minZ + northRamp.maxZ) / 2, northRamp)!;
  const hHigh = getRampHeightAt(0, northRamp.maxZ - 0.05, northRamp)!;
  assert.ok(hLow < hMid && hMid < hHigh);
  assert.ok(hHigh > 3.0);

  const bridgeTop = sampleFloorHeight(0, 3.25, 0, FPS_CONSTANTS.PLAYER_RADIUS, map);
  assert.equal(bridgeTop, 3.2);
});

test('horizontal collision pushes actor outside solid crates without blocking beneath bridge', () => {
  const map = buildArenaMap('harbor');
  const crate = map.solids.find((s) => s.id === 'crate-c1')!;
  const res = resolveHorizontalCollisions(crate.minX + 0.1, 0, 0, 0.5, 1.78, map.solids);
  assert.ok(res.x <= crate.minX - 0.49);

  const under = resolveHorizontalCollisions(0, 0, 0, 0.5, 1.78, map.solids);
  assert.equal(under.x, 0);
  assert.equal(under.z, 0);
});

test('headshot sphere registers critical damage and armor/helmet reduce damage properly', () => {
  const headHit = rayHitTarget(0, 1.52, 10, 0, 0, -1, 0, 0, 0, 40);
  assert.ok(headHit !== null);
  assert.equal(headHit.headshot, true);

  const bodyHit = rayHitTarget(0, 0.9, 10, 0, 0, -1, 0, 0, 0, 40);
  assert.ok(bodyHit !== null);
  assert.equal(bodyHit.headshot, false);

  const awpHead = computeWeaponDamage('awp', true, 30, 100, true);
  assert.ok(awpHead.hpDamage >= FPS_CONSTANTS.MAX_HP);

  const akNoArmor = computeWeaponDamage('ak47', false, 15, 0, false);
  const akWithArmor = computeWeaponDamage('ak47', false, 15, 100, true);
  assert.ok(akWithArmor.hpDamage < akNoArmor.hpDamage);
  assert.ok(akWithArmor.armorDamage > 0);

  const sgNear = computeWeaponDamage('nova', false, 4, 0, false);
  const sgFar = computeWeaponDamage('nova', false, 20, 0, false);
  assert.ok(sgNear.hpDamage > sgFar.hpDamage);
});

test('round economy rewards, money clamping, and defuse kit timing match CS rules', () => {
  assert.equal(computeRoundReward(true, 0), FPS_CONSTANTS.WIN_REWARD);
  assert.equal(computeRoundReward(false, 1), 1400);
  assert.equal(computeRoundReward(false, 2), 1900);
  assert.equal(computeRoundReward(false, 5), 3400);
  assert.equal(computeRoundReward(false, 10), 3400);

  assert.equal(clampMoney(-500), 0);
  assert.equal(clampMoney(99999), FPS_CONSTANTS.MAX_MONEY);
  assert.equal(getDefuseDuration(false), 6.0);
  assert.equal(getDefuseDuration(true), 3.0);
});

test('line-of-sight blocks through containers and safest spawn avoids threats', () => {
  const map = buildArenaMap('harbor');
  assert.equal(hasLineOfSight(-12.5, 1.2, -22, -12.5, 1.2, -12, map.solids), false);
  assert.equal(hasLineOfSight(-4, 1.4, 12, 4, 1.4, 12, map.solids), true);

  const chosen = pickSafestSpawn(map.spawns, [
    { x: 0, z: 16 },
    { x: 0, z: -16 },
  ]);
  const minDist = Math.min(
    Math.hypot(chosen.x, chosen.z - 16),
    Math.hypot(chosen.x, chosen.z + 16),
  );
  assert.ok(minDist > 12);
});

test('gentle aim assist pulls slightly inside cone and ignores targets outside cone', () => {
  const inside = calculateGentleAimAssistYawPitch(0, 0, 0.08, 0.02, 0.16, 4.0, 0.016);
  assert.equal(inside.assisted, true);
  assert.ok(inside.yaw > 0 && inside.yaw < 0.08);

  const outside = calculateGentleAimAssistYawPitch(0, 0, 0.5, 0.2, 0.16, 4.0, 0.016);
  assert.equal(outside.assisted, false);
  assert.equal(outside.yaw, 0);
});

test('persian formatting helpers work for timer, money, and digits', () => {
  assert.equal(formatTimeFa(300), '۰۵:۰۰');
  assert.equal(formatTimeFa(75), '۰۱:۱۵');
  assert.equal(toFaDigits(42), '۴۲');
  assert.equal(formatMoneyFa(2700), '$۲,۷۰۰');
});

test('stereo panning and kill streak banners return expected values', () => {
  // Looking straight north (yaw = 0 -> right vector is +X)
  assert.ok(computeStereoPan(0, 0, 0, 10, 0) > 0.9);
  assert.ok(computeStereoPan(0, 0, 0, -10, 0) < -0.9);
  assert.ok(Math.abs(computeStereoPan(0, 0, 0, 0, -10)) < 0.01);

  assert.equal(getStreakBannerText(1), null);
  assert.equal(getStreakBannerText(2), 'دابل کیل! (۲×)');
  assert.equal(getStreakBannerText(3), 'تریپل کیل! (۳×)');
  assert.ok(getStreakBannerText(4)?.includes('ACE'));
});
