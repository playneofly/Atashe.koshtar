import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearActiveSession,
  getActiveSession,
  isValidEmail,
  loadUidCache,
  reconcileCloudAndLocal,
  saveUidCache,
  setActiveSession,
  USER_CACHE_PREFIX,
  validateDisplayName,
  validatePassword,
} from './authHelpers';
import { buildCloudPayload, parseCloudPayload } from './cloudSave';
import { getDefaultCosmeticState, sanitizeCosmeticState } from './cosmetics';
import { detectInAppBrowser, firebaseConfig, mapFirebaseAuthErrorFa } from './firebase';
import { getEmptyProfile } from './settings';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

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

test('mapFirebaseAuthErrorFa returns clear Persian messages for Google and Email/Password errors', () => {
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/popup-blocked' }), /مسدود/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/popup-closed-by-user' }), /بسته/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/cancelled-popup-request' }), /لغو/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/network-request-failed' }), /اینترنت/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/unauthorized-domain' }), /مجاز نیست/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/invalid-credential' }, { mode: 'signin' }), /اشتباه/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/email-already-in-use' }, { mode: 'signup' }), /قبلاً ثبت/);
  assert.match(mapFirebaseAuthErrorFa({ code: 'auth/weak-password' }, { mode: 'signup' }), /۶ کاراکتر/);
  assert.match(
    mapFirebaseAuthErrorFa({ code: 'auth/email-already-in-use' }, { mode: 'signup', isGoogleEmail: true }),
    /ورود با گوگل/,
  );
  assert.match(
    mapFirebaseAuthErrorFa({ code: 'auth/invalid-credential' }, { mode: 'signin', isGoogleEmail: true }),
    /ورود با گوگل/,
  );
});

test('email, password, and display name validation rules', () => {
  assert.equal(isValidEmail('player@example.com'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(validatePassword('12345', true) !== null, true);
  assert.equal(validatePassword('123456', true), null);
  assert.equal(validatePassword('', false) !== null, true);
  assert.equal(validateDisplayName('ا'), 'لطفاً نام خود را وارد کنید (حداقل ۲ حرف).');
  assert.equal(validateDisplayName('علیرضا'), null);
});

test('per-uid session cache persists progress while clearActiveSession prevents auto-login without deleting data', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const mockStorage = createMemoryStorage();
  (globalThis as { window?: unknown }).window = { localStorage: mockStorage };
  try {
    const uid = 'uid_email_42';
    setActiveSession({
      uid,
      displayName: 'مریم',
      email: 'maryam@example.com',
      photoURL: null,
      provider: 'email',
      updatedAt: 5000,
    });
    saveUidCache({
      uid,
      profile: { ...getEmptyProfile(), coins: 12000, kills: 15 },
      cosmetics: sanitizeCosmeticState({ ...getDefaultCosmeticState(), ownedSkinIds: ['ak47_lava'] }),
      favoriteLoadoutId: 'm4a1s',
      updatedAt: 5000,
      dirty: true,
    });

    assert.equal(getActiveSession()?.uid, uid);
    assert.equal(loadUidCache(uid)?.profile.coins, 12000);
    assert.equal(loadUidCache(uid)?.favoriteLoadoutId, 'm4a1s');
    assert.equal(mockStorage.getItem(USER_CACHE_PREFIX + uid) !== null, true);

    clearActiveSession();
    assert.equal(getActiveSession(), null);
    // Per-uid data remains safely preserved!
    assert.equal(loadUidCache(uid)?.profile.coins, 12000);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('reconcileCloudAndLocal never overwrites newer local progress or populated data with empty defaults', () => {
  const richProfile = { ...getEmptyProfile(), coins: 9000, kills: 12 };
  const olderCloudProfile = { ...getEmptyProfile(), coins: 3000, kills: 4 };
  const emptyCos = getDefaultCosmeticState();

  // Case 1: Local dirty & strictly newer -> keep local & upload
  const r1 = reconcileCloudAndLocal({
    local: { profile: richProfile, cosmetics: emptyCos, favoriteLoadoutId: 'ak47', updatedAt: 2000, dirty: true },
    cloud: { exists: true, profile: olderCloudProfile, cosmetics: emptyCos, favoriteLoadoutId: 'ak47', updatedAt: 1000 },
  });
  assert.equal(r1.source, 'local');
  assert.equal(r1.shouldUpload, true);
  assert.equal(r1.profile.coins, 9000);

  // Case 2: Cloud empty defaults must not clobber local progress even if cloud timestamp is newer
  const r2 = reconcileCloudAndLocal({
    local: { profile: richProfile, cosmetics: emptyCos, favoriteLoadoutId: 'ak47', updatedAt: 1000, dirty: false },
    cloud: { exists: true, profile: getEmptyProfile(), cosmetics: emptyCos, favoriteLoadoutId: 'ak47', updatedAt: 5000 },
  });
  assert.equal(r2.source, 'local');
  assert.equal(r2.shouldUpload, true);
  assert.equal(r2.profile.coins, 9000);

  // Case 3: Cloud genuinely newer and populated -> adopt cloud without uploading
  const newerCloudProfile = { ...getEmptyProfile(), coins: 25000, kills: 30 };
  const r3 = reconcileCloudAndLocal({
    local: { profile: richProfile, cosmetics: emptyCos, favoriteLoadoutId: 'ak47', updatedAt: 1000, dirty: false },
    cloud: { exists: true, profile: newerCloudProfile, cosmetics: emptyCos, favoriteLoadoutId: 'awp', updatedAt: 4000 },
  });
  assert.equal(r3.source, 'cloud');
  assert.equal(r3.shouldUpload, false);
  assert.equal(r3.profile.coins, 25000);
  assert.equal(r3.favoriteLoadoutId, 'awp');

  // Case 4: Cloud doc missing -> migrate local
  const r4 = reconcileCloudAndLocal({
    local: { profile: richProfile, cosmetics: emptyCos, favoriteLoadoutId: 'ak47', updatedAt: 1000, dirty: false },
    cloud: { exists: false, profile: getEmptyProfile(), cosmetics: emptyCos, favoriteLoadoutId: 'ak47', updatedAt: 0 },
  });
  assert.equal(r4.source, 'local');
  assert.equal(r4.shouldUpload, true);
  assert.equal(r4.migrated, true);
});

test('buildCloudPayload and parseCloudPayload round-trip coins, skins, loadout, stats, dailyMissions, and updatedAt', () => {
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
    updatedAt: 9999,
  });

  assert.equal(payload.coins, 42500);
  assert.equal(payload.updatedAt, 9999);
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
  assert.equal(restored.updatedAt, 9999);
  assert.equal(restored.favoriteLoadoutId, 'awp');
  assert.equal(restored.cosmetics.equippedKnifeId, 'knife_karambit');
  assert.equal(restored.cosmetics.equippedSkins.awp, 'awp_saturn');
});

test('reconcileCloudAndLocal preserves admin coin additions and subtractions over stale or dirty local cache', () => {
  const emptyCos = getDefaultCosmeticState();

  // Case A: Admin added +5000 while local cache was stale (dirty: false) even with higher local updatedAt
  const localCacheProfile = { ...getEmptyProfile(), coins: 2000, kills: 5 };
  const adminAddedCloud = { ...getEmptyProfile(), coins: 7000, kills: 5 };
  const rA = reconcileCloudAndLocal({
    local: {
      profile: localCacheProfile,
      cosmetics: emptyCos,
      favoriteLoadoutId: 'ak47',
      updatedAt: 9000,
      dirty: false,
      syncedCoins: 2000,
      knownAdminAdjustedAt: 0,
    },
    cloud: {
      exists: true,
      profile: adminAddedCloud,
      cosmetics: emptyCos,
      favoriteLoadoutId: 'ak47',
      updatedAt: 5000,
      adminAdjustedAt: 5000,
    },
  });
  assert.equal(rA.profile.coins, 7000);
  assert.equal(rA.adminAdjustedAt, 5000);

  // Case B: Admin subtracted coins down to 0 while player played offline (+2000 dirty delta since syncedCoins)
  const localOfflineWin = { ...getEmptyProfile(), coins: 4000, kills: 10 }; // syncedCoins was 2000 -> +2000 offline delta
  const adminWipedCloud = { ...getEmptyProfile(), coins: 0, kills: 8 };
  const rB = reconcileCloudAndLocal({
    local: {
      profile: localOfflineWin,
      cosmetics: emptyCos,
      favoriteLoadoutId: 'ak47',
      updatedAt: 9500,
      dirty: true,
      syncedCoins: 2000,
      knownAdminAdjustedAt: 1000,
    },
    cloud: {
      exists: true,
      profile: adminWipedCloud,
      cosmetics: emptyCos,
      favoriteLoadoutId: 'ak47',
      updatedAt: 6000,
      adminAdjustedAt: 6000,
    },
  });
  // Cloud became 0 after admin subtraction; only the +2000 offline delta applies cleanly on top of 0 (not old 4000!)
  assert.equal(rB.profile.coins, 2000);
  assert.equal(rB.adminAdjustedAt, 6000);
});
