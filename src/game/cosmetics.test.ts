import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_SKINS,
  claimMissionReward,
  COSMETIC_SKINS,
  DAILY_MISSIONS,
  equipCosmeticSkin,
  GALAXY_DRAW_POOL,
  GALAXY_DRAW_PRICES,
  getDefaultCosmeticState,
  getEquippedSkinForTarget,
  getGalaxyDrawSpinPrice,
  getGalaxySlotOddsPct,
  getRemainingGalaxyPool,
  KNIVES,
  performGalaxyDrawSpin,
  recordMissionProgress,
  redeemPromoCode,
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
  assert.equal(KNIVES.length, 4);
  assert.equal(CHARACTER_SKINS.length, 4);
  assert.ok(COSMETIC_SKINS.length >= 16);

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
