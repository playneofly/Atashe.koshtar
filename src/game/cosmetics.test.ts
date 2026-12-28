import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_SKINS,
  claimMissionReward,
  COSMETIC_SKINS,
  DAILY_MISSIONS,
  EMBER_DRAGON_DRAW_POOL,
  EMBER_DRAGON_DRAW_PRICES,
  equipCosmeticSkin,
  GALAXY_DRAW_POOL,
  GALAXY_DRAW_PRICES,
  getDefaultCosmeticState,
  getEmberDragonDrawSpinPrice,
  getEmberDragonSlotOddsPct,
  getEquippedSkinForTarget,
  getGalaxyDrawSpinPrice,
  getGalaxySlotOddsPct,
  getRemainingEmberDragonPool,
  getRemainingGalaxyPool,
  KNIVES,
  performEmberDragonDrawSpin,
  performGalaxyDrawSpin,
  recordMissionProgress,
  redeemPromoCode,
  sanitizeCosmeticState,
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

  // Daily mission progress + claim
  const headMission = DAILY_MISSIONS.find((m) => m.metric === 'headshots')!;
  state = recordMissionProgress(state, 'headshots', headMission.target);
  const claim = claimMissionReward(state, headMission.id, 100);
  assert.equal(claim.ok, true);
  assert.equal(claim.reward, headMission.rewardCoins);
  assert.equal(claim.nextCoins, 100 + headMission.rewardCoins);

  // Cannot double claim
  const doubleClaim = claimMissionReward(claim.nextState, headMission.id, claim.nextCoins);
  assert.equal(doubleClaim.ok, false);
});

test('Redeem code coinadtioko grants 40000 reusable coins and rejects invalid codes', () => {
  const empty = redeemPromoCode('   ', 1200);
  assert.equal(empty.ok, false);
  assert.equal(empty.nextCoins, 1200);

  const wrong = redeemPromoCode('wrongcode', 1200);
  assert.equal(wrong.ok, false);
  assert.equal(wrong.reward, 0);
  assert.equal(wrong.nextCoins, 1200);

  const first = redeemPromoCode('  coinadtioko ', 1200);
  assert.equal(first.ok, true);
  assert.equal(first.reward, 40000);
  assert.equal(first.nextCoins, 41200);

  // Reusable code works repeatedly
  const second = redeemPromoCode('COINADTIOKO', first.nextCoins);
  assert.equal(second.ok, true);
  assert.equal(second.reward, 40000);
  assert.equal(second.nextCoins, 81200);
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
