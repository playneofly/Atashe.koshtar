import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_SKINS,
  claimMissionReward,
  COSMETIC_SKINS,
  DAILY_MISSIONS,
  EMBER_DRAGON_DRAW_POOL,
  EMBER_DRAGON_DRAW_PRICES,
  ensureDailyMissionsCurrent,
  equipCharacterForTeam,
  equipCosmeticSkin,
  formatCountdownFa,
  GALAXY_DRAW_POOL,
  GALAXY_DRAW_PRICES,
  getActiveDailyMissions,
  getCharacterSkinsForTeam,
  getDailyMissionsForDay,
  getDefaultCosmeticState,
  getEmberDragonDrawSpinPrice,
  getEmberDragonSlotOddsPct,
  getEquippedCharacterIdForTeam,
  getEquippedSkinForTarget,
  getGalaxyDrawSpinPrice,
  getGalaxySlotOddsPct,
  getMsUntilNextTehranMidnight,
  getRemainingEmberDragonPool,
  getRemainingGalaxyPool,
  getTehranDayKey,
  KNIVES,
  normalizePromoCode,
  performEmberDragonDrawSpin,
  performGalaxyDrawSpin,
  recordMissionProgress,
  sanitizeCosmeticState,
  setLobbyCharacterTeam,
  SKIN_MAP,
} from './cosmetics';

test('Galaxy Lucky Draw has 10 unique items, exact prices, tiers, and weights', () => {
  assert.equal(GALAXY_DRAW_POOL.length, 10);
  assert.deepEqual([...GALAXY_DRAW_PRICES], [500, 800, 1200, 1600, 2200, 3000, 4000, 5500, 7500, 10000]);

  const uniqueIds = new Set(GALAXY_DRAW_POOL.map((s) => s.skinId));
  assert.equal(uniqueIds.size, 10);

  const saturn = GALAXY_DRAW_POOL.find((s) => s.skinId === 'awp_saturn');
  assert.ok(saturn);
  assert.equal(saturn.tier, 'mythic');
  assert.equal(saturn.weight, 1);

  const starlight = GALAXY_DRAW_POOL.find((s) => s.skinId === 'usps_starlight');
  assert.ok(starlight);
  assert.equal(starlight.tier, 'legendary');
  assert.equal(starlight.weight, 3);
});

test('Galaxy Lucky Draw never awards duplicates and tracks exact spin costs', () => {
  let state = getDefaultCosmeticState();
  let coins = 50000;
  const wonSet = new Set<string>();

  for (let i = 0; i < 10; i++) {
    const expectedPrice = getGalaxyDrawSpinPrice(i);
    assert.equal(expectedPrice, GALAXY_DRAW_PRICES[i]);

    const remainingBefore = getRemainingGalaxyPool(state);
    assert.equal(remainingBefore.length, 10 - i);
    const totalOdds = remainingBefore.reduce((sum, s) => sum + getGalaxySlotOddsPct(s, remainingBefore), 0);
    assert.ok(Math.abs(totalOdds - 100) < 0.01);

    const res = performGalaxyDrawSpin(state, coins, 0.37);
    assert.equal(res.ok, true);
    assert.equal(res.cost, expectedPrice);
    assert.ok(res.wonSkin);
    assert.equal(wonSet.has(res.wonSkin.id), false);

    wonSet.add(res.wonSkin.id);
    coins = res.nextCoins;
    state = res.nextState;
    assert.equal(state.ownedSkinIds.includes(res.wonSkin.id), true);
  }

  assert.equal(wonSet.size, 10);
  assert.equal(getGalaxyDrawSpinPrice(10), null);
  const doneRes = performGalaxyDrawSpin(state, coins, 0.5);
  assert.equal(doneRes.ok, false);
});

test('Galaxy Lucky Draw blocks spin when coins are insufficient', () => {
  const state = getDefaultCosmeticState();
  const res = performGalaxyDrawSpin(state, 400, 0.5);
  assert.equal(res.ok, false);
  assert.equal(res.nextCoins, 400);
  assert.equal(res.nextState.luckyDrawWonIds.length, 0);
});

test('Knives, characters, skin equipping, and daily missions behave accurately', () => {
  assert.equal(KNIVES.length, 5);
  assert.equal(CHARACTER_SKINS.length, 5);
  assert.ok(COSMETIC_SKINS.length >= 26);
  assert.equal(KNIVES.find((k) => k.id === 'knife_katana')?.style, 'katana');
  assert.ok(CHARACTER_SKINS.find((c) => c.id === 'char_ronin')?.drawOnly);

  let state = getDefaultCosmeticState();
  assert.equal(state.equippedKnifeId, 'knife_tactical');
  assert.equal(state.equippedCharacterId, 'char_classic');

  // Cannot equip unowned skin
  state = equipCosmeticSkin(state, 'awp', 'awp_saturn');
  assert.equal(getEquippedSkinForTarget('awp', state), null);

  // Unlock & equip Saturn AWP
  state = { ...state, ownedSkinIds: [...state.ownedSkinIds, 'awp_saturn'] };
  state = equipCosmeticSkin(state, 'awp', 'awp_saturn');
  assert.equal(getEquippedSkinForTarget('awp', state)?.id, 'awp_saturn');
  assert.equal(SKIN_MAP.awp_saturn.saturnRings, true);
  assert.equal(SKIN_MAP.usps_starlight.purpleAura, true);
  assert.equal(SKIN_MAP.knife_karambit_galaxy.purpleAura, true);

  // Daily mission progress + claim (using active Tehran day's mission set)
  const activeMissions = getActiveDailyMissions(state);
  const headMission = activeMissions.find((m) => m.metric === 'headshots')!;
  assert.ok(headMission);
  state = recordMissionProgress(state, 'headshots', headMission.target);
  const claim = claimMissionReward(state, headMission.id, 100);
  assert.equal(claim.ok, true);
  assert.equal(claim.reward, headMission.rewardCoins);
  assert.equal(claim.nextCoins, 100 + headMission.rewardCoins);

  // Cannot double claim
  const doubleClaim = claimMissionReward(claim.nextState, headMission.id, claim.nextCoins);
  assert.equal(doubleClaim.ok, false);
});

test('normalizePromoCode trims, uppercases, and validates allowed promo code characters', () => {
  assert.equal(normalizePromoCode('   '), null);
  assert.equal(normalizePromoCode('a'), null);
  assert.equal(normalizePromoCode('bad code!'), null);
  assert.equal(normalizePromoCode('  eid_1405-vip '), 'EID_1405-VIP');
});

test('Ember Dragon Lucky Draw has 10 unique items, exact weights (sum 100), exact prices, AK-47 Lava, and NO AWP', () => {
  assert.equal(EMBER_DRAGON_DRAW_POOL.length, 10);
  assert.deepEqual([...EMBER_DRAGON_DRAW_PRICES], [500, 800, 1200, 1600, 2200, 3000, 4000, 5500, 7500, 10000]);

  const ids = EMBER_DRAGON_DRAW_POOL.map((s) => s.skinId);
  assert.equal(new Set(ids).size, 10);
  assert.equal(ids.some((id) => id.includes('awp') || SKIN_MAP[id]?.targetId === 'awp'), false);

  const totalWeight = EMBER_DRAGON_DRAW_POOL.reduce((acc, s) => acc + s.weight, 0);
  assert.ok(Math.abs(totalWeight - 100) < 0.001);

  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'm4a1s_ember_dragon')?.weight, 1);
  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'deagle_phoenix')?.weight, 3);
  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'knife_katana_magma')?.weight, 3);
  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'ak47_lava')?.weight, 9);
  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'skin_char_ronin')?.weight, 9);
  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'smoke_fire')?.weight, 9);
  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'mp7_ember')?.weight, 16.5);
  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'glock18_ember')?.weight, 16.5);
  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'charm_dragon')?.weight, 16.5);
  assert.equal(EMBER_DRAGON_DRAW_POOL.find((s) => s.skinId === 'spray_flame')?.weight, 16.5);

  assert.equal(SKIN_MAP.m4a1s_ember_dragon.emberDragon, true);
  assert.equal(SKIN_MAP.m4a1s_ember_dragon.dragonEyes, true);
  assert.equal(SKIN_MAP.m4a1s_ember_dragon.killEffect, 'ember_dragon');
  assert.equal(SKIN_MAP.deagle_phoenix.killEffect, 'phoenix');
  assert.equal(SKIN_MAP.knife_katana_magma.killEffect, 'magma');
  assert.equal(SKIN_MAP.ak47_lava.targetId, 'ak47');
});

test('Ember Dragon Lucky Draw never awards duplicates, tracks odds/prices, and rejects insufficient coins', () => {
  let state = getDefaultCosmeticState();
  const poorRes = performEmberDragonDrawSpin(state, 200, 0.2);
  assert.equal(poorRes.ok, false);
  assert.equal(poorRes.nextCoins, 200);
  assert.equal(poorRes.nextState.luckyDraw2WonIds.length, 0);

  let coins = 50000;
  const wonSet = new Set<string>();
  for (let i = 0; i < 10; i++) {
    const expectedPrice = getEmberDragonDrawSpinPrice(i);
    assert.equal(expectedPrice, EMBER_DRAGON_DRAW_PRICES[i]);

    const remainingBefore = getRemainingEmberDragonPool(state);
    assert.equal(remainingBefore.length, 10 - i);
    const totalOdds = remainingBefore.reduce((sum, s) => sum + getEmberDragonSlotOddsPct(s, remainingBefore), 0);
    assert.ok(Math.abs(totalOdds - 100) < 0.01);

    const res = performEmberDragonDrawSpin(state, coins, 0.42);
    assert.equal(res.ok, true);
    assert.equal(res.cost, expectedPrice);
    assert.ok(res.wonSkin);
    assert.equal(wonSet.has(res.wonSkin.id), false);

    wonSet.add(res.wonSkin.id);
    coins = res.nextCoins;
    state = res.nextState;
    assert.equal(state.ownedSkinIds.includes(res.wonSkin.id), true);
  }

  assert.equal(wonSet.size, 10);
  assert.equal(getEmberDragonDrawSpinPrice(10), null);
  assert.equal(performEmberDragonDrawSpin(state, coins, 0.5).ok, false);

  // Sanitization strips unknown IDs and keeps valid unique luckyDraw2WonIds
  const sanitized = sanitizeCosmeticState({
    luckyDraw2WonIds: ['m4a1s_ember_dragon', 'm4a1s_ember_dragon', 'awp_saturn', 'nonexistent'],
  });
  assert.deepEqual(sanitized.luckyDraw2WonIds, ['m4a1s_ember_dragon']);
});

test('Daily missions rotate automatically at 00:00 Asia/Tehran with distinct consecutive-day sets', () => {
  // 2026-06-15 20:29:50 UTC == 2026-06-15 23:59:50 Asia/Tehran (+03:30)
  const beforeMidnight = Date.UTC(2026, 5, 15, 20, 29, 50);
  // 2026-06-15 20:30:05 UTC == 2026-06-16 00:00:05 Asia/Tehran (+03:30)
  const afterMidnight = Date.UTC(2026, 5, 15, 20, 30, 5);

  const day1Key = getTehranDayKey(beforeMidnight);
  const day2Key = getTehranDayKey(afterMidnight);
  assert.equal(day1Key, '2026-06-15');
  assert.equal(day2Key, '2026-06-16');

  const day1Missions = getDailyMissionsForDay(day1Key);
  const day2Missions = getDailyMissionsForDay(day2Key);
  assert.equal(day1Missions.length, 6);
  assert.equal(day2Missions.length, 6);
  assert.notDeepEqual(
    day1Missions.map((m) => m.id),
    day2Missions.map((m) => m.id),
  );

  // Countdown right before Tehran midnight is ~10 seconds
  const msLeft = getMsUntilNextTehranMidnight(beforeMidnight);
  assert.ok(msLeft >= 9000 && msLeft <= 11000);
  assert.equal(formatCountdownFa((5 * 3600 + 23 * 60 + 10) * 1000), '۰۵:۲۳:۱۰');

  // Same Tehran day preserves progress (refresh/reopen never rerolls)
  let state = getDefaultCosmeticState(beforeMidnight);
  state = recordMissionProgress(state, 'kills', 4, beforeMidnight);
  const sameDayReload = sanitizeCosmeticState(state, beforeMidnight + 5000);
  assert.equal(sameDayReload.missionDayKey, day1Key);
  assert.equal(sameDayReload.missions[day1Missions[0].id].progress, 4);
  assert.equal(ensureDailyMissionsCurrent(sameDayReload, beforeMidnight + 5000).changed, false);

  // Crossing Tehran 00:00 resets progress and switches to new day's set
  const rollover = ensureDailyMissionsCurrent(sameDayReload, afterMidnight);
  assert.equal(rollover.changed, true);
  assert.equal(rollover.state.missionDayKey, day2Key);
  assert.equal(rollover.state.missions[day2Missions[0].id].progress, 0);
  assert.equal(rollover.state.missions[day2Missions[0].id].claimed, false);

  // Also test sanitizeCosmeticState directly across midnight
  const sanitizedAfter = sanitizeCosmeticState(sameDayReload, afterMidnight);
  assert.equal(sanitizedAfter.missionDayKey, day2Key);
  assert.equal(sanitizedAfter.missions[day2Missions[0].id].progress, 0);
});

test('Attacker and Defender character skins equip independently, respect teams, and sync lobby showcase', () => {
  const blueList = getCharacterSkinsForTeam('blue').map((c) => c.id);
  const redList = getCharacterSkinsForTeam('red').map((c) => c.id);
  assert.ok(blueList.includes('char_ronin'));
  assert.ok(!blueList.includes('char_cosmic'));
  assert.ok(redList.includes('char_cosmic'));
  assert.ok(!redList.includes('char_ronin'));
  assert.ok(blueList.includes('char_classic') && redList.includes('char_classic'));

  let state = getDefaultCosmeticState();
  assert.equal(state.equippedCharacterIdBlue, 'char_classic');
  assert.equal(state.equippedCharacterIdRed, 'char_classic');
  assert.equal(state.lobbyCharacterTeam, 'blue');

  state = {
    ...state,
    ownedCharacterIds: ['char_classic', 'char_ronin', 'char_cosmic', 'char_shadow'],
  };

  // Equip defender and attacker independently
  state = equipCharacterForTeam(state, 'char_ronin', 'blue');
  state = equipCharacterForTeam(state, 'char_cosmic', 'red');
  assert.equal(getEquippedCharacterIdForTeam(state, 'blue'), 'char_ronin');
  assert.equal(getEquippedCharacterIdForTeam(state, 'red'), 'char_cosmic');
  assert.equal(state.equippedCharacterId, 'char_ronin');

  // Cannot equip cross-team exclusives
  const unchangedBlue = equipCharacterForTeam(state, 'char_cosmic', 'blue');
  assert.equal(getEquippedCharacterIdForTeam(unchangedBlue, 'blue'), 'char_ronin');
  const unchangedRed = equipCharacterForTeam(state, 'char_ronin', 'red');
  assert.equal(getEquippedCharacterIdForTeam(unchangedRed, 'red'), 'char_cosmic');

  // Switch lobby showcase to Attacker (red) and verify mirrored equippedCharacterId
  state = setLobbyCharacterTeam(state, 'red');
  assert.equal(state.lobbyCharacterTeam, 'red');
  assert.equal(state.equippedCharacterId, 'char_cosmic');
  assert.equal(getEquippedCharacterIdForTeam(state, 'blue'), 'char_ronin');

  // Legacy migration from older saves that only stored equippedCharacterId
  const migratedRed = sanitizeCosmeticState({
    ownedCharacterIds: ['char_classic', 'char_cosmic'],
    equippedCharacterId: 'char_cosmic',
  });
  assert.equal(migratedRed.equippedCharacterIdRed, 'char_cosmic');
  assert.equal(migratedRed.equippedCharacterIdBlue, 'char_classic');
  assert.equal(migratedRed.lobbyCharacterTeam, 'red');
});

