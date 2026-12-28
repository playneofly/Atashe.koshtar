import test from 'node:test';
import assert from 'node:assert/strict';
import { buildArenaMap, getMapCalloutFa, MAP_LIST } from './map';
import {
  calculateGentleAimAssistYawPitch,
  clampMoney,
  computeMatchWinCoins,
  computeRoundReward,
  computeStereoPan,
  computeWeaponDamage,
  evaluateMatchOutcome,
  formatCoinsFa,
  formatMoneyFa,
  formatTimeFa,
  getBombBeepInterval,
  getBomberTeamForRound,
  getDefuseDuration,
  getRampHeightAt,
  getStreakBannerText,
  hasLineOfSight,
  isRoleSwapRound,
  isSuddenDeathRound,
  pickSafestSpawn,
  rayHitTarget,
  rayHitWorldWithNormal,
  resolveHorizontalCollisions,
  sampleFloorHeight,
  toFaDigits,
} from './rules';
import { planBotBuy } from './botAi';
import { BLUE_BOT_ROSTER, FPS_CONSTANTS, RED_BOT_ROSTER } from './types';

test('all 4 maps build cleanly with 5v5 unobstructed team spawns, two bomb sites A & B, ramps, and connected waypoints', () => {
  assert.equal(MAP_LIST.length, 4);
  assert.equal(BLUE_BOT_ROSTER.length, 4, 'player + 4 blue bots = 5');
  assert.equal(RED_BOT_ROSTER.length, 5, '5 red bots = 5');
  for (const m of MAP_LIST) {
    const map = buildArenaMap(m.id);
    assert.ok(map.blueSpawns.length >= 5, `${m.id} blue spawns`);
    assert.ok(map.redSpawns.length >= 5, `${m.id} red spawns`);
    for (const sp of [...map.blueSpawns, ...map.redSpawns]) {
      const pushed = resolveHorizontalCollisions(sp.x, sp.y, sp.z, FPS_CONSTANTS.PLAYER_RADIUS, FPS_CONSTANTS.PLAYER_HEIGHT, map.solids);
      assert.equal(pushed.x, sp.x, `${m.id} spawn (${sp.x},${sp.z}) clear on X`);
      assert.equal(pushed.z, sp.z, `${m.id} spawn (${sp.x},${sp.z}) clear on Z`);
    }
    assert.ok(map.ramps.length >= 2, `${m.id} ramps`);
    assert.equal(map.bombSites.length, 2, `${m.id} has 2 bomb sites`);
    assert.equal(map.bombSites[0].id, 'A');
    assert.equal(map.bombSites[1].id, 'B');
    const siteDist = Math.hypot(map.bombSites[0].x - map.bombSites[1].x, map.bombSites[0].z - map.bombSites[1].z);
    assert.ok(siteDist > 15, `${m.id} bomb sites are well separated`);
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

test('Phase 1 match rules: 6 wins, 2-round role swap, 5-5 sudden death, bomb beep acceleration, and 2000 coins', () => {
  // Swaps every 2 rounds
  assert.equal(getBomberTeamForRound(1), 'red');
  assert.equal(getBomberTeamForRound(2), 'red');
  assert.equal(getBomberTeamForRound(3), 'blue');
  assert.equal(getBomberTeamForRound(4), 'blue');
  assert.equal(getBomberTeamForRound(5), 'red');
  assert.equal(getBomberTeamForRound(11), 'blue');

  assert.equal(isRoleSwapRound(1), false);
  assert.equal(isRoleSwapRound(2), false);
  assert.equal(isRoleSwapRound(3), true);
  assert.equal(isRoleSwapRound(4), false);
  assert.equal(isRoleSwapRound(5), true);
  assert.equal(isRoleSwapRound(11), true);

  // First to 6 wins
  assert.deepEqual(evaluateMatchOutcome(6, 2, 8), { over: true, winner: 'blue', suddenDeathNext: false });
  assert.deepEqual(evaluateMatchOutcome(4, 6, 10), { over: true, winner: 'red', suddenDeathNext: false });
  // 5-5 after 10 rounds triggers sudden death (round 11)
  assert.deepEqual(evaluateMatchOutcome(5, 5, 10), { over: false, winner: null, suddenDeathNext: true });
  assert.equal(isSuddenDeathRound(5, 5, 11), true);
  assert.deepEqual(evaluateMatchOutcome(6, 5, 11), { over: true, winner: 'blue', suddenDeathNext: false });

  // Bomb beep accelerates as timer shrinks
  const earlyBeep = getBombBeepInterval(36, 38);
  const lateBeep = getBombBeepInterval(2, 38);
  assert.ok(earlyBeep > 0.7 && lateBeep < 0.25 && lateBeep < earlyBeep);

  // 2000 coins on match win
  assert.equal(computeMatchWinCoins(true), 2000);
  assert.equal(computeMatchWinCoins(false), 0);
  assert.ok(formatCoinsFa(2000).includes('۲,۰۰۰'));
});

test('money and surviving weapons carry over across side swaps', () => {
  let playerMoney = 800;
  let botMoney = 800;
  for (let r = 1; r <= 10; r++) {
    const reward = computeRoundReward(true, 1);
    playerMoney = clampMoney(playerMoney + reward - 2000);
    botMoney = clampMoney(botMoney + reward);
    assert.ok(playerMoney > 0);
    assert.ok(botMoney > 0);
  }
  // On role swap round 3, a surviving bot with an AK-47 keeps its AK-47 and armor
  const plan = planBotBuy('red', 1200, 3, 'rusher', 'medium', 'ak47', 100, true, true);
  assert.equal(plan.weaponId, 'ak47');
  assert.equal(plan.buyArmor, false);
  assert.equal(plan.buyHelmet, false);
});

test('Karvansara desert map enforces tactical balance, verticality, underground Qanat, roof ring, and Persian callouts', () => {
  const kv = buildArenaMap('karvansara');
  assert.equal(kv.nameFa, 'کاروانسرا');

  // 1. ZERO spawn-to-spawn sightlines across all 25 spawn combinations
  for (const bs of kv.blueSpawns) {
    for (const rs of kv.redSpawns) {
      const los = hasLineOfSight(
        bs.x,
        bs.y + FPS_CONSTANTS.EYE_HEIGHT,
        bs.z,
        rs.x,
        rs.y + FPS_CONSTANTS.EYE_HEIGHT,
        rs.z,
        kv.solids,
      );
      assert.equal(los, false, `no spawn-to-spawn LOS between (${bs.x},${bs.z}) and (${rs.x},${rs.z})`);
    }
  }

  // 2. Site A (East) is on main terrace y=2.6; Site B (West Reservoir) is sunken y=0.0 lower than ground
  const siteA = kv.bombSites[0];
  const siteB = kv.bombSites[1];
  assert.ok(siteA.x > 15 && siteA.y === 2.6, 'Site A sits on east ground terrace');
  assert.ok(siteB.x < -15 && siteB.y === 0, 'Site B sits sunken lower than ground terrace');

  // 3. Bridge above Site B allows walking ON top (y=2.6) and standing/moving UNDERNEATH (y=0.0)
  const underBridgeFloor = sampleFloorHeight(-22.5, 0.0, -6.5, FPS_CONSTANTS.PLAYER_RADIUS, kv);
  assert.equal(underBridgeFloor, 0);
  const underBridgePush = resolveHorizontalCollisions(-22.5, 0.0, -6.5, FPS_CONSTANTS.PLAYER_RADIUS, FPS_CONSTANTS.PLAYER_HEIGHT, kv.solids);
  assert.equal(underBridgePush.x, -22.5);
  assert.equal(underBridgePush.z, -6.5);
  const onBridgeFloor = sampleFloorHeight(-22.5, 2.65, -6.5, FPS_CONSTANTS.PLAYER_RADIUS, kv);
  assert.equal(onBridgeFloor, 2.6);

  // 4. Underground Qanat Tunnel passes beneath courtyard ground slab with unobstructed headroom
  const qanatFloor = sampleFloorHeight(-13.5, 0.0, 12.0, FPS_CONSTANTS.PLAYER_RADIUS, kv);
  assert.equal(qanatFloor, 0);
  const qanatPush = resolveHorizontalCollisions(-13.5, 0.0, 12.0, FPS_CONSTANTS.PLAYER_RADIUS, FPS_CONSTANTS.PLAYER_HEIGHT, kv.solids);
  assert.equal(qanatPush.x, -13.5);
  assert.equal(qanatPush.z, 12.0);
  const aboveQanatFloor = sampleFloorHeight(-13.5, 2.65, 12.0, FPS_CONSTANTS.PLAYER_RADIUS, kv);
  assert.equal(aboveQanatFloor, 2.6);

  // 5. Central Courtyard Walkable Roof Ring sits at y=6.2
  assert.equal(sampleFloorHeight(0, 6.25, -9.2, FPS_CONSTANTS.PLAYER_RADIUS, kv), 6.2);

  // 6. Defender rotation between Site A & Site B (north gate route) is shorter than Attacker rotation (south camp / qanat)
  const pathDist = (ids: number[]): number => {
    let total = 0;
    for (let i = 0; i < ids.length - 1; i++) {
      const a = kv.waypoints.find((w) => w.id === ids[i])!;
      const b = kv.waypoints.find((w) => w.id === ids[i + 1])!;
      total += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    }
    return total;
  };
  const defRotLen = pathDist([17, 6, 4, 7, 10]); // Site B -> NW -> Defender Gate -> NE -> Site A
  const atkRotLen = pathDist([17, 16, 15, 14, 5, 8, 9, 10]); // Site B -> Qanat -> South Camp -> Bazaar Alley -> Site A
  assert.ok(defRotLen < atkRotLen, `Defender rotation (${defRotLen.toFixed(1)}m) must be shorter than Attacker rotation (${atkRotLen.toFixed(1)}m)`);

  // 7. Persian callouts resolve accurately across tiers
  assert.equal(getMapCalloutFa(kv, 0, 2.6, 29), 'اردوگاه کاروان');
  assert.equal(getMapCalloutFa(kv, 0, 2.6, -29), 'دروازه قلعه');
  assert.equal(getMapCalloutFa(kv, 0, 2.6, 4), 'کاروانسرای مرکزی');
  assert.equal(getMapCalloutFa(kv, 0, 6.2, -9.2), 'پشت‌بام کاروانسرا');
  assert.equal(getMapCalloutFa(kv, 23, 2.6, -2), 'بازار ادویه (سایت A)');
  assert.equal(getMapCalloutFa(kv, 30, 5.4, -6), 'بالکن بازار');
  assert.equal(getMapCalloutFa(kv, -22.5, 0, -0.5), 'آب‌انبار ویران (سایت B)');
  assert.equal(getMapCalloutFa(kv, -22.5, 2.6, -6.5), 'پل آب‌انبار');
  assert.equal(getMapCalloutFa(kv, -13.5, 0, 12), 'تونل قنات');
});

test('rayHitWorldWithNormal returns exact outward normals for ground and wall hits', () => {
  const wall = {
    id: 'test-wall',
    kind: 'wall' as const,
    minX: -2,
    maxX: 2,
    minY: 0,
    maxY: 4,
    minZ: -6,
    maxZ: -4,
    blocksBullets: true,
    walkableTop: false,
  };
  const wallHit = rayHitWorldWithNormal(0, 1.5, 0, 0, 0, -1, 40, [wall]);
  assert.ok(Math.abs(wallHit.dist - 4) < 0.01, `expected dist 4, got ${wallHit.dist}`);
  assert.equal(wallHit.nx, 0);
  assert.equal(wallHit.ny, 0);
  assert.equal(wallHit.nz, 1);

  const groundHit = rayHitWorldWithNormal(0, 2, 0, 0, -1, 0, 40, []);
  assert.ok(Math.abs(groundHit.dist - 2) < 0.01);
  assert.equal(groundHit.nx, 0);
  assert.equal(groundHit.ny, 1);
  assert.equal(groundHit.nz, 0);
});
