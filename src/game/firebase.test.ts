import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCloudPayload, parseCloudPayload } from './cloudSave';
import { getDefaultCosmeticState, sanitizeCosmeticState } from './cosmetics';
import { detectInAppBrowser, firebaseConfig, mapFirebaseAuthErrorFa } from './firebase';
import { getEmptyProfile } from './settings';

test('firebaseConfig uses the user-provided atashekoshtar project with no analytics measurementId', () => {
  assert.equal(firebaseConfig.projectId, 'atashekoshtar');
  assert.equal(firebaseConfig.authDomain, 'atashekoshtar.firebaseapp.com');
  assert.equal('measurementId' in firebaseConfig, false);
});

test('detectInAppBrowser identifies Telegram, Instagram, WebView, and normal Chrome correctly', () => {
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (Linux; Android 13) Telegram/10.5.0'),
    { isInApp: true, appNameFa: 'تلگرام' },
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Instagram 302.0'),
    { isInApp: true, appNameFa: 'اینستاگرام' },
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (Linux; Android 12; wv) AppleWebKit/537.36 Chrome/110.0'),
    { isInApp: true, appNameFa: 'مرورگر داخلی برنامه' },
  );
  assert.deepEqual(
    detectInAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36'),
    { isInApp: false, appNameFa: null },
  );
});

test('mapFirebaseAuthErrorFa returns clear Persian error messages for popup, cancel, network, and domain errors', () => {
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/popup-blocked' }), /مسدود/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/popup-closed-by-user' }), /بسته/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/cancelled-popup-request' }), /لغو/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/network-request-failed' }), /اینترنت/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/unauthorized-domain' }), /مجاز نیست/);
});

test('buildCloudPayload and parseCloudPayload round-trip coins, skins, loadout, stats, and dailyMissions', () => {
  const localProfile = {
    ...getEmptyProfile(),
    coins: 42500,
    kills: 18,
    deaths: 7,
    headshots: 6,
    matchesPlayed: 3,
    matchesWon: 2,
    killsByWeapon: { awp: 10, ak47: 8 },
  };
  const localCosmetics = sanitizeCosmeticState({
    ...getDefaultCosmeticState(),
    ownedKnifeIds: ['knife_tactical', 'knife_karambit'],
    ownedSkinIds: ['awp_saturn'],
    equippedKnifeId: 'knife_karambit',
    equippedSkins: { awp: 'awp_saturn' },
    luckyDrawWonIds: ['awp_saturn'],
  });

  const payload = buildCloudPayload({
    uid: 'user-123',
    displayName: 'علیرضا',
    photoURL: 'https://example.com/a.png',
    email: 'test@example.com',
    profile: localProfile,
    cosmetics: localCosmetics,
    favoriteLoadoutId: 'awp',
    createdAt: 1000,
  });

  assert.equal(payload.coins, 42500);
  assert.equal(payload.loadout.favoriteLoadoutId, 'awp');
  assert.equal(payload.loadout.equippedKnifeId, 'knife_karambit');
  assert.deepEqual(payload.skins.ownedSkinIds, ['awp_saturn']);
  assert.equal(payload.stats.kills, 18);
  assert.ok(payload.dailyMissions && typeof payload.dailyMissions === 'object');

  const restored = parseCloudPayload(
    payload as unknown as Record<string, unknown>,
    getEmptyProfile(),
    getDefaultCosmeticState(),
    'ak47',
  );
  assert.equal(restored.profile.coins, 42500);
  assert.equal(restored.profile.kills, 18);
  assert.equal(restored.favoriteLoadoutId, 'awp');
  assert.equal(restored.cosmetics.equippedKnifeId, 'knife_karambit');
  assert.equal(restored.cosmetics.equippedSkins.awp, 'awp_saturn');
});
