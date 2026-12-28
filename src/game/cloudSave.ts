import { doc, getDoc, setDoc } from 'firebase/firestore';
import { CosmeticSaveState, DailyMissionProgress, sanitizeCosmeticState } from './cosmetics';
import { db, User } from './firebase';
import { getEmptyProfile } from './settings';
import { ProfileStats } from './types';

export interface CloudUserDoc {
  uid: string;
  displayName: string;
  photoURL: string | null;
  email: string | null;
  coins: number;
  skins: {
    ownedSkinIds: string[];
    ownedKnifeIds: string[];
    ownedCharacterIds: string[];
    equippedSkins: Record<string, string>;
    luckyDrawWonIds: string[];
    luckyDraw2WonIds?: string[];
  };
  loadout: {
    favoriteLoadoutId: string;
    equippedKnifeId: string;
    equippedCharacterId: string;
  };
  stats: Omit<ProfileStats, 'coins'>;
  dailyMissions: Record<string, DailyMissionProgress>;
  missionDayKey?: string;
  createdAt?: number;
  updatedAt: number;
}

export interface HydratedUserData {
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  migrated: boolean;
}

export function buildCloudPayload(params: {
  uid: string;
  displayName: string;
  photoURL: string | null;
  email: string | null;
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  createdAt?: number;
}): CloudUserDoc {
  const cleanCosmetics = sanitizeCosmeticState(params.cosmetics);
  const { coins, ...restStats } = params.profile;
  const safeCoins = Math.max(0, Math.floor(Number(coins) || 0));

  const payload: CloudUserDoc = {
    uid: params.uid,
    displayName: params.displayName || 'بازیکن',
    photoURL: params.photoURL ?? null,
    email: params.email ?? null,
    coins: safeCoins,
    skins: {
      ownedSkinIds: cleanCosmetics.ownedSkinIds,
      ownedKnifeIds: cleanCosmetics.ownedKnifeIds,
      ownedCharacterIds: cleanCosmetics.ownedCharacterIds,
      equippedSkins: cleanCosmetics.equippedSkins,
      luckyDrawWonIds: cleanCosmetics.luckyDrawWonIds,
      luckyDraw2WonIds: cleanCosmetics.luckyDraw2WonIds,
    },
    loadout: {
      favoriteLoadoutId: params.favoriteLoadoutId || 'ak47',
      equippedKnifeId: cleanCosmetics.equippedKnifeId,
      equippedCharacterId: cleanCosmetics.equippedCharacterId,
    },
    stats: {
      matchesPlayed: Math.max(0, Math.floor(Number(restStats.matchesPlayed) || 0)),
      matchesWon: Math.max(0, Math.floor(Number(restStats.matchesWon) || 0)),
      roundsWon: Math.max(0, Math.floor(Number(restStats.roundsWon) || 0)),
      kills: Math.max(0, Math.floor(Number(restStats.kills) || 0)),
      deaths: Math.max(0, Math.floor(Number(restStats.deaths) || 0)),
      headshots: Math.max(0, Math.floor(Number(restStats.headshots) || 0)),
      shotsFired: Math.max(0, Math.floor(Number(restStats.shotsFired) || 0)),
      shotsHit: Math.max(0, Math.floor(Number(restStats.shotsHit) || 0)),
      moneyEarned: Math.max(0, Math.floor(Number(restStats.moneyEarned) || 0)),
      killsByWeapon:
        restStats.killsByWeapon && typeof restStats.killsByWeapon === 'object'
          ? { ...restStats.killsByWeapon }
          : {},
    },
    dailyMissions: cleanCosmetics.missions,
    missionDayKey: cleanCosmetics.missionDayKey,
    updatedAt: Date.now(),
  };

  if (typeof params.createdAt === 'number') {
    payload.createdAt = params.createdAt;
  }
  return payload;
}

export function parseCloudPayload(
  raw: Record<string, unknown> | null | undefined,
  fallbackProfile: ProfileStats,
  fallbackCosmetics: CosmeticSaveState,
  fallbackFavoriteLoadoutId: string,
): Omit<HydratedUserData, 'migrated'> {
  if (!raw || typeof raw !== 'object') {
    return {
      profile: fallbackProfile,
      cosmetics: fallbackCosmetics,
      favoriteLoadoutId: fallbackFavoriteLoadoutId,
    };
  }

  const empty = getEmptyProfile();
  const rawStats = (raw.stats && typeof raw.stats === 'object' ? raw.stats : {}) as Partial<ProfileStats>;
  const safeCoins = Math.max(0, Math.floor(Number(raw.coins ?? rawStats.coins ?? fallbackProfile.coins) || 0));

  const profile: ProfileStats = {
    matchesPlayed: Math.max(0, Math.floor(Number(rawStats.matchesPlayed ?? empty.matchesPlayed) || 0)),
    matchesWon: Math.max(0, Math.floor(Number(rawStats.matchesWon ?? empty.matchesWon) || 0)),
    roundsWon: Math.max(0, Math.floor(Number(rawStats.roundsWon ?? empty.roundsWon) || 0)),
    kills: Math.max(0, Math.floor(Number(rawStats.kills ?? empty.kills) || 0)),
    deaths: Math.max(0, Math.floor(Number(rawStats.deaths ?? empty.deaths) || 0)),
    headshots: Math.max(0, Math.floor(Number(rawStats.headshots ?? empty.headshots) || 0)),
    shotsFired: Math.max(0, Math.floor(Number(rawStats.shotsFired ?? empty.shotsFired) || 0)),
    shotsHit: Math.max(0, Math.floor(Number(rawStats.shotsHit ?? empty.shotsHit) || 0)),
    moneyEarned: Math.max(0, Math.floor(Number(rawStats.moneyEarned ?? empty.moneyEarned) || 0)),
    coins: safeCoins,
    killsByWeapon:
      rawStats.killsByWeapon && typeof rawStats.killsByWeapon === 'object'
        ? { ...rawStats.killsByWeapon }
        : {},
  };

  const rawSkins = (raw.skins && typeof raw.skins === 'object' ? raw.skins : {}) as Partial<CosmeticSaveState>;
  const rawLoadout = (raw.loadout && typeof raw.loadout === 'object' ? raw.loadout : {}) as {
    favoriteLoadoutId?: string;
    equippedKnifeId?: string;
    equippedCharacterId?: string;
  };
  const rawMissions =
    raw.dailyMissions && typeof raw.dailyMissions === 'object'
      ? (raw.dailyMissions as Record<string, DailyMissionProgress>)
      : undefined;

  const rawMissionDayKey = typeof raw.missionDayKey === 'string' ? raw.missionDayKey : undefined;

  const cosmetics = sanitizeCosmeticState({
    ownedKnifeIds: rawSkins.ownedKnifeIds,
    ownedSkinIds: rawSkins.ownedSkinIds,
    ownedCharacterIds: rawSkins.ownedCharacterIds,
    equippedSkins: rawSkins.equippedSkins,
    luckyDrawWonIds: rawSkins.luckyDrawWonIds,
    luckyDraw2WonIds: rawSkins.luckyDraw2WonIds,
    equippedKnifeId: rawLoadout.equippedKnifeId,
    equippedCharacterId: rawLoadout.equippedCharacterId,
    missionDayKey: rawMissionDayKey,
    missions: rawMissions,
  });

  const favoriteLoadoutId =
    typeof rawLoadout.favoriteLoadoutId === 'string' && rawLoadout.favoriteLoadoutId.trim()
      ? rawLoadout.favoriteLoadoutId
      : fallbackFavoriteLoadoutId || 'ak47';

  return { profile, cosmetics, favoriteLoadoutId };
}

export function mapFirestoreErrorFa(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  if (code === 'permission-denied') {
    return 'دسترسی به پایگاه داده Firestore مسدود است. لطفاً قوانین امنیتی (Rules) را برای مسیر users/{uid} تنظیم کنید.';
  }
  if (code === 'unavailable' || code === 'failed-precondition') {
    return 'اتصال به سرور ذخیره ابری برقرار نشد. اطلاعات موقتاً روی دستگاه ذخیره می‌شود.';
  }
  return 'خطا در همگام‌سازی اطلاعات حساب با سرور ابری.';
}

/**
 * Loads users/{uid} from Firestore. On first login (no document yet),
 * migrates the existing localStorage save to Firestore.
 */
export async function loadOrMigrateUserSave(
  user: User,
  localProfile: ProfileStats,
  localCosmetics: CosmeticSaveState,
  localFavoriteLoadoutId: string,
): Promise<HydratedUserData> {
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const parsed = parseCloudPayload(
      snap.data() as Record<string, unknown>,
      localProfile,
      localCosmetics,
      localFavoriteLoadoutId,
    );
    // Keep basic Google display info fresh in Firestore
    await setDoc(
      userRef,
      {
        displayName: user.displayName || 'بازیکن',
        photoURL: user.photoURL ?? null,
        email: user.email ?? null,
        updatedAt: Date.now(),
      },
      { merge: true },
    ).catch(() => {});
    return { ...parsed, migrated: false };
  }

  // First login for this Google account -> migrate local save to users/{uid}
  const payload = buildCloudPayload({
    uid: user.uid,
    displayName: user.displayName || 'بازیکن',
    photoURL: user.photoURL ?? null,
    email: user.email ?? null,
    profile: localProfile,
    cosmetics: localCosmetics,
    favoriteLoadoutId: localFavoriteLoadoutId,
    createdAt: Date.now(),
  });
  await setDoc(userRef, payload, { merge: true });
  return {
    profile: localProfile,
    cosmetics: sanitizeCosmeticState(localCosmetics),
    favoriteLoadoutId: localFavoriteLoadoutId,
    migrated: true,
  };
}

export async function saveUserCloudData(params: {
  user: User;
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
}): Promise<void> {
  const userRef = doc(db, 'users', params.user.uid);
  const payload = buildCloudPayload({
    uid: params.user.uid,
    displayName: params.user.displayName || 'بازیکن',
    photoURL: params.user.photoURL ?? null,
    email: params.user.email ?? null,
    profile: params.profile,
    cosmetics: params.cosmetics,
    favoriteLoadoutId: params.favoriteLoadoutId,
  });
  await setDoc(userRef, payload, { merge: true });
}
