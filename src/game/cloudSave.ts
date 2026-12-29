import { doc, getDoc, onSnapshot, runTransaction } from 'firebase/firestore';
import { AppAuthUser, reconcileCloudAndLocal, withTimeout } from './authHelpers';
import { cfGetUserData, cfMe, cfSaveUserData, hasCfSessionToken, isCfApiHost, isCfUserUid } from './cfApi';
import { GAME_CONFIG } from './config';
import { CosmeticSaveState, DailyMissionProgress, normalizePromoCode, sanitizeCosmeticState } from './cosmetics';
import { getFirebaseDb } from './firebase';
import { getEmptyProfile } from './settings';
import { ProfileStats } from './types';

function isCfUser(uid: string | null | undefined): boolean {
  return isCfUserUid(uid) || (isCfApiHost() && hasCfSessionToken());
}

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
    equippedCharacterIdBlue?: string;
    equippedCharacterIdRed?: string;
    lobbyCharacterTeam?: 'blue' | 'red';
  };
  stats: Omit<ProfileStats, 'coins'>;
  dailyMissions: Record<string, DailyMissionProgress>;
  missionDayKey?: string;
  createdAt?: number;
  updatedAt: number;
  lastSeenAt?: number;
  adminAdjustedAt?: number;
}

export interface BanStatusInfo {
  banned: boolean;
  reason: string;
  bannedAt: number | null;
}

export interface SubscriptionStatusInfo {
  isSubscribed: boolean;
  subExpiresAtMs: number | null;
  daysLeft: number;
}

export interface HydratedUserData {
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  updatedAt: number;
  adminAdjustedAt: number;
  migrated: boolean;
  source: 'local' | 'cloud';
  shouldUpload: boolean;
}

export interface OnlineRedeemResult {
  ok: boolean;
  reward: number;
  nextCoins: number;
  updatedAt: number;
  messageFa: string;
}

export class PromoRedeemValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PromoRedeemValidationError';
  }
}

function clampNonNegInt(value: unknown, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
}

export function mapFirestoreErrorFa(err: unknown): string {
  const rawCode = String((err as { code?: string })?.code ?? '').toLowerCase();
  const rawMsg = String((err as { message?: string })?.message ?? err ?? '').toLowerCase();
  const status = Number((err as { status?: number })?.status ?? 0);

  if (
    rawCode.includes('permission-denied') ||
    rawCode.includes('unauthenticated') ||
    status === 401 ||
    rawMsg.includes('unauthorized')
  ) {
    return 'دسترسی به ذخیره ابری مجاز نیست. لطفاً دوباره وارد حساب خود شوید.';
  }
  if (status === 403 || rawMsg.includes('forbidden')) {
    return 'شما اجازه انجام این عملیات روی ذخیره ابری را ندارید.';
  }
  if (status === 429 || rawMsg.includes('too many requests') || rawMsg.includes('rate limit')) {
    return 'تعداد درخواست‌ها زیاد بوده است. لطفاً کمی بعد دوباره تلاش کنید.';
  }
  if (
    rawCode.includes('unavailable') ||
    rawCode.includes('failed-precondition') ||
    rawCode.includes('auth/timeout') ||
    rawCode.includes('deadline-exceeded') ||
    rawMsg.includes('failed to fetch') ||
    rawMsg.includes('networkerror') ||
    rawMsg.includes('network error') ||
    rawMsg.includes('timeout')
  ) {
    return 'ارتباط با سرور ذخیره ابری برقرار نشد. لطفاً دوباره تلاش کنید.';
  }
  if (status >= 500) {
    return 'سرور موقتاً دچار خطا شده است. لطفاً کمی بعد دوباره تلاش کنید.';
  }
  return 'خطا در همگام‌سازی اطلاعات حساب. لطفاً دوباره تلاش کنید.';
}

export function buildCloudPayload(params: {
  user: AppAuthUser;
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  updatedAt?: number;
  lastSeenAt?: number;
  createdAt?: number;
}): CloudUserDoc {
  const { user, profile, cosmetics, favoriteLoadoutId } = params;
  const now = Date.now();
  const cleanCos = sanitizeCosmeticState(cosmetics);
  const safeCoins = clampNonNegInt(profile.coins, 0);
  const { coins: _ignoredCoins, ...restStats } = profile;

  const stats: Omit<ProfileStats, 'coins'> = {
    ...restStats,
    kills: clampNonNegInt(restStats.kills, 0),
    deaths: clampNonNegInt(restStats.deaths, 0),
    headshots: clampNonNegInt(restStats.headshots, 0),
    wins: clampNonNegInt(restStats.wins, 0),
    losses: clampNonNegInt(restStats.losses, 0),
    matches: clampNonNegInt(restStats.matches, 0),
    shotsFired: clampNonNegInt(restStats.shotsFired, 0),
    shotsHit: clampNonNegInt(restStats.shotsHit, 0),
    damageDealt: clampNonNegInt(restStats.damageDealt, 0),
    bestStreak: clampNonNegInt(restStats.bestStreak, 0),
    xp: clampNonNegInt(restStats.xp, 0),
    level: Math.max(1, clampNonNegInt(restStats.level, 1)),
    score: clampNonNegInt(restStats.score, 0),
  };

  const payload: CloudUserDoc = {
    uid: user.uid,
    displayName: (user.displayName || 'بازیکن').trim().slice(0, 64),
    photoURL: user.photoURL ?? null,
    email: user.email ?? null,
    coins: safeCoins,
    skins: {
      ownedSkinIds: cleanCos.ownedSkinIds,
      ownedKnifeIds: cleanCos.ownedKnifeIds,
      ownedCharacterIds: cleanCos.ownedCharacterIds,
      equippedSkins: cleanCos.equippedSkins,
      luckyDrawWonIds: cleanCos.luckyDrawWonIds,
      luckyDraw2WonIds: cleanCos.luckyDraw2WonIds,
    },
    loadout: {
      favoriteLoadoutId: favoriteLoadoutId || 'ak47',
      equippedKnifeId: cleanCos.equippedKnifeId,
      equippedCharacterId: cleanCos.equippedCharacterId,
      equippedCharacterIdBlue: cleanCos.equippedCharacterIdBlue,
      equippedCharacterIdRed: cleanCos.equippedCharacterIdRed,
      lobbyCharacterTeam: cleanCos.lobbyCharacterTeam,
    },
    stats,
    dailyMissions: cleanCos.missions,
    missionDayKey: cleanCos.missionDayKey,
    updatedAt: typeof params.updatedAt === 'number' && params.updatedAt > 0 ? params.updatedAt : now,
    lastSeenAt: typeof params.lastSeenAt === 'number' && params.lastSeenAt > 0 ? params.lastSeenAt : now,
  };

  if (typeof params.createdAt === 'number' && params.createdAt > 0) {
    payload.createdAt = params.createdAt;
  }

  return payload;
}

export function parseCloudPayload(
  raw: Partial<CloudUserDoc>,
  fallbackProfile: ProfileStats,
  fallbackCosmetics: CosmeticSaveState,
  fallbackFavoriteLoadoutId: string,
): {
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  updatedAt: number;
  lastSeenAt: number;
  adminAdjustedAt: number;
} {
  const empty = getEmptyProfile();
  const rawStats = (raw.stats && typeof raw.stats === 'object' ? raw.stats : {}) as Partial<Omit<ProfileStats, 'coins'>>;
  const mergedCoins = clampNonNegInt(
    raw.coins ?? fallbackProfile.coins ?? empty.coins,
    empty.coins,
  );

  const profile: ProfileStats = {
    ...empty,
    ...fallbackProfile,
    ...rawStats,
    coins: mergedCoins,
  };

  const rawSkins = (raw.skins && typeof raw.skins === 'object' ? raw.skins : {}) as Partial<CloudUserDoc['skins']>;
  const rawLoadout = (raw.loadout && typeof raw.loadout === 'object' ? raw.loadout : {}) as Partial<CloudUserDoc['loadout']>;
  const rawMissionDayKey = typeof raw.missionDayKey === 'string' ? raw.missionDayKey : undefined;

  const cosmetics = sanitizeCosmeticState({
    ...fallbackCosmetics,
    ownedSkinIds: Array.isArray(rawSkins.ownedSkinIds) ? rawSkins.ownedSkinIds : fallbackCosmetics.ownedSkinIds,
    ownedKnifeIds: Array.isArray(rawSkins.ownedKnifeIds) ? rawSkins.ownedKnifeIds : fallbackCosmetics.ownedKnifeIds,
    ownedCharacterIds: Array.isArray(rawSkins.ownedCharacterIds)
      ? rawSkins.ownedCharacterIds
      : fallbackCosmetics.ownedCharacterIds,
    equippedSkins:
      rawSkins.equippedSkins && typeof rawSkins.equippedSkins === 'object'
        ? rawSkins.equippedSkins
        : fallbackCosmetics.equippedSkins,
    luckyDrawWonIds: Array.isArray(rawSkins.luckyDrawWonIds)
      ? rawSkins.luckyDrawWonIds
      : fallbackCosmetics.luckyDrawWonIds,
    luckyDraw2WonIds: Array.isArray(rawSkins.luckyDraw2WonIds)
      ? rawSkins.luckyDraw2WonIds
      : fallbackCosmetics.luckyDraw2WonIds,
    equippedKnifeId:
      typeof rawLoadout.equippedKnifeId === 'string' && rawLoadout.equippedKnifeId
        ? rawLoadout.equippedKnifeId
        : fallbackCosmetics.equippedKnifeId,
    equippedCharacterId:
      typeof rawLoadout.equippedCharacterId === 'string' && rawLoadout.equippedCharacterId
        ? rawLoadout.equippedCharacterId
        : fallbackCosmetics.equippedCharacterId,
    equippedCharacterIdBlue:
      typeof rawLoadout.equippedCharacterIdBlue === 'string' && rawLoadout.equippedCharacterIdBlue
        ? rawLoadout.equippedCharacterIdBlue
        : fallbackCosmetics.equippedCharacterIdBlue,
    equippedCharacterIdRed:
      typeof rawLoadout.equippedCharacterIdRed === 'string' && rawLoadout.equippedCharacterIdRed
        ? rawLoadout.equippedCharacterIdRed
        : fallbackCosmetics.equippedCharacterIdRed,
    lobbyCharacterTeam:
      rawLoadout.lobbyCharacterTeam === 'blue' || rawLoadout.lobbyCharacterTeam === 'red'
        ? rawLoadout.lobbyCharacterTeam
        : fallbackCosmetics.lobbyCharacterTeam,
    missions:
      raw.dailyMissions && typeof raw.dailyMissions === 'object'
        ? raw.dailyMissions
        : fallbackCosmetics.missions,
    missionDayKey: rawMissionDayKey ?? fallbackCosmetics.missionDayKey,
  });

  const favoriteLoadoutId =
    typeof rawLoadout.favoriteLoadoutId === 'string' && rawLoadout.favoriteLoadoutId.trim()
      ? rawLoadout.favoriteLoadoutId
      : fallbackFavoriteLoadoutId || 'ak47';

  return {
    profile,
    cosmetics,
    favoriteLoadoutId,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
    lastSeenAt: typeof raw.lastSeenAt === 'number' && Number.isFinite(raw.lastSeenAt) ? raw.lastSeenAt : 0,
    adminAdjustedAt:
      typeof raw.adminAdjustedAt === 'number' && Number.isFinite(raw.adminAdjustedAt) ? raw.adminAdjustedAt : 0,
  };
}

export async function readCloudUserDoc(
  uid: string,
): Promise<{ exists: boolean; data: Partial<CloudUserDoc> | null }> {
  if (!uid) return { exists: false, data: null };

  if (isCfUser(uid)) {
    const res = await cfGetUserData();
    if (!res.exists || !res.data) {
      return { exists: false, data: null };
    }
    const rawProfile = (
      res.data.profile && typeof res.data.profile === 'object' ? res.data.profile : {}
    ) as Record<string, unknown>;
    const { coins: _pCoins, ...stats } = rawProfile;
    const rawCos = (
      res.data.cosmetics && typeof res.data.cosmetics === 'object' ? res.data.cosmetics : {}
    ) as Record<string, unknown>;
    const cleanCos = sanitizeCosmeticState(rawCos as Partial<CosmeticSaveState>);
    const updatedAt = typeof res.data.updatedAt === 'number' ? res.data.updatedAt : 0;
    const adminAdjustedAt = typeof res.data.adminAdjustedAt === 'number' ? res.data.adminAdjustedAt : 0;

    return {
      exists: true,
      data: {
        uid,
        coins: clampNonNegInt(res.data.coins ?? rawProfile.coins, 0),
        skins: {
          ownedSkinIds: cleanCos.ownedSkinIds,
          ownedKnifeIds: cleanCos.ownedKnifeIds,
          ownedCharacterIds: cleanCos.ownedCharacterIds,
          equippedSkins: cleanCos.equippedSkins,
          luckyDrawWonIds: cleanCos.luckyDrawWonIds,
          luckyDraw2WonIds: cleanCos.luckyDraw2WonIds,
        },
        loadout: {
          favoriteLoadoutId:
            typeof res.data.favoriteLoadoutId === 'string' && res.data.favoriteLoadoutId.trim()
              ? res.data.favoriteLoadoutId
              : 'ak47',
          equippedKnifeId: cleanCos.equippedKnifeId,
          equippedCharacterId: cleanCos.equippedCharacterId,
          equippedCharacterIdBlue: cleanCos.equippedCharacterIdBlue,
          equippedCharacterIdRed: cleanCos.equippedCharacterIdRed,
          lobbyCharacterTeam: cleanCos.lobbyCharacterTeam,
        },
        stats: stats as Omit<ProfileStats, 'coins'>,
        dailyMissions: cleanCos.missions,
        missionDayKey: cleanCos.missionDayKey,
        updatedAt,
        lastSeenAt: updatedAt,
        adminAdjustedAt,
      },
    };
  }

  const db = getFirebaseDb();
  const ref = doc(db, 'users', uid);
  const snap = await withTimeout(getDoc(ref), 9000, 'خواندن اطلاعات ابری طول کشید.');
  if (!snap.exists()) {
    return { exists: false, data: null };
  }
  return { exists: true, data: snap.data() as Partial<CloudUserDoc> };
}

export async function readBanStatus(uid: string): Promise<BanStatusInfo> {
  if (!uid) return { banned: false, reason: '', bannedAt: null };

  if (isCfUser(uid)) {
    try {
      const res = await cfMe();
      return {
        banned: Boolean(res.user.isBanned),
        reason: res.user.banReason || '',
        bannedAt: res.user.bannedUntil ?? null,
      };
    } catch {
      return { banned: false, reason: '', bannedAt: null };
    }
  }

  try {
    const db = getFirebaseDb();
    const snap = await withTimeout(getDoc(doc(db, 'bans', uid)), 7000, 'بررسی وضعیت مسدودیت طول کشید.');
    if (!snap.exists()) return { banned: false, reason: '', bannedAt: null };
    const data = snap.data() as { banned?: boolean; reason?: string; bannedAt?: number | null };
    return {
      banned: Boolean(data.banned ?? true),
      reason: typeof data.reason === 'string' ? data.reason : '',
      bannedAt: typeof data.bannedAt === 'number' ? data.bannedAt : null,
    };
  } catch {
    return { banned: false, reason: '', bannedAt: null };
  }
}

export async function readVerifiedStatus(uid: string): Promise<boolean> {
  if (!uid) return false;

  if (isCfUser(uid)) {
    try {
      const res = await cfMe();
      return Boolean(res.user.isVerified);
    } catch {
      return false;
    }
  }

  try {
    const db = getFirebaseDb();
    const snap = await withTimeout(getDoc(doc(db, 'verified', uid)), 7000, 'بررسی تیک تایید طول کشید.');
    if (!snap.exists()) return false;
    const data = snap.data() as { verified?: boolean };
    return Boolean(data.verified ?? true);
  } catch {
    return false;
  }
}

export function subscribeAccountStatus(params: {
  uid: string;
  onBanChange: (info: BanStatusInfo) => void;
  onVerifiedChange: (verified: boolean) => void;
  onAdminBalanceUpdate?: (coins: number, adminAdjustedAt: number) => void;
  onSubscriptionChange?: (info: SubscriptionStatusInfo) => void;
}): () => void {
  const { uid, onBanChange, onVerifiedChange, onAdminBalanceUpdate, onSubscriptionChange } = params;
  if (!uid) return () => {};

  if (isCfUser(uid)) {
    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      try {
        const me = await cfMe();
        if (cancelled) return;
        onBanChange({
          banned: Boolean(me.user.isBanned),
          reason: me.user.banReason || '',
          bannedAt: me.user.bannedUntil ?? null,
        });
        onVerifiedChange(Boolean(me.user.isVerified));
        onSubscriptionChange?.({ isSubscribed: false, subExpiresAtMs: null, daysLeft: 0 });
      } catch {
        // Ignore transient network errors during background poll
      }

      if (cancelled || !onAdminBalanceUpdate) return;
      try {
        const dataRes = await cfGetUserData();
        if (cancelled || !dataRes.exists || !dataRes.data) return;
        const adminAdjustedAt =
          typeof dataRes.data.adminAdjustedAt === 'number' ? dataRes.data.adminAdjustedAt : 0;
        if (adminAdjustedAt > 0 && typeof dataRes.data.coins === 'number') {
          onAdminBalanceUpdate(clampNonNegInt(dataRes.data.coins, 0), adminAdjustedAt);
        }
      } catch {
        // Ignore transient network errors during background poll
      }
    };

    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }

  const db = getFirebaseDb();
  const unsubBan = onSnapshot(
    doc(db, 'bans', uid),
    (snap) => {
      if (!snap.exists()) {
        onBanChange({ banned: false, reason: '', bannedAt: null });
        return;
      }
      const data = snap.data() as { banned?: boolean; reason?: string; bannedAt?: number | null };
      onBanChange({
        banned: Boolean(data.banned ?? true),
        reason: typeof data.reason === 'string' ? data.reason : '',
        bannedAt: typeof data.bannedAt === 'number' ? data.bannedAt : null,
      });
    },
    () => {},
  );

  const unsubVerified = onSnapshot(
    doc(db, 'verified', uid),
    (snap) => {
      if (!snap.exists()) {
        onVerifiedChange(false);
        return;
      }
      const data = snap.data() as { verified?: boolean };
      onVerifiedChange(Boolean(data.verified ?? true));
    },
    () => {},
  );

  const unsubUser = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Partial<CloudUserDoc> & {
        isSubscribed?: boolean;
        subExpiresAtMs?: number | null;
        subExpiresAt?: number | null;
      };
      if (onAdminBalanceUpdate) {
        const adj = typeof data.adminAdjustedAt === 'number' ? data.adminAdjustedAt : 0;
        if (adj > 0 && typeof data.coins === 'number') {
          onAdminBalanceUpdate(clampNonNegInt(data.coins, 0), adj);
        }
      }
      if (onSubscriptionChange) {
        const rawExp =
          typeof data.subExpiresAtMs === 'number'
            ? data.subExpiresAtMs
            : typeof data.subExpiresAt === 'number'
              ? data.subExpiresAt
              : null;
        const active = Boolean(data.isSubscribed && rawExp && rawExp > Date.now());
        const daysLeft = active && rawExp ? Math.max(1, Math.ceil((rawExp - Date.now()) / 86_400_000)) : 0;
        onSubscriptionChange({
          isSubscribed: active,
          subExpiresAtMs: rawExp,
          daysLeft,
        });
      }
    },
    () => {},
  );

  return () => {
    unsubBan();
    unsubVerified();
    unsubUser();
  };
}

export async function loadOrMigrateUserSave(params: {
  user: AppAuthUser;
  localProfile: ProfileStats;
  localCosmetics: CosmeticSaveState;
  localFavoriteLoadoutId: string;
  localUpdatedAt?: number;
}): Promise<HydratedUserData> {
  const { user, localProfile, localCosmetics, localFavoriteLoadoutId, localUpdatedAt = 0 } = params;
  const now = Date.now();
  const cloudRes = await readCloudUserDoc(user.uid);

  if (!cloudRes.exists || !cloudRes.data) {
    const saved = await saveUserCloudData({
      user,
      profile: localProfile,
      cosmetics: localCosmetics,
      favoriteLoadoutId: localFavoriteLoadoutId,
      updatedAt: now,
      isInitialCreate: true,
    });
    return {
      profile: { ...localProfile, coins: saved.coins },
      cosmetics: sanitizeCosmeticState(localCosmetics),
      favoriteLoadoutId: localFavoriteLoadoutId || 'ak47',
      updatedAt: now,
      adminAdjustedAt: saved.adminAdjustedAt,
      migrated: true,
      source: 'local',
      shouldUpload: false,
    };
  }

  const parsed = parseCloudPayload(cloudRes.data, localProfile, localCosmetics, localFavoriteLoadoutId);
  const reconciled = reconcileCloudAndLocal({
    localUpdatedAt,
    cloudUpdatedAt: parsed.updatedAt,
    hasCloudDoc: true,
  });

  if (reconciled.source === 'local') {
    if (reconciled.shouldUpload) {
      const saved = await saveUserCloudData({
        user,
        profile: localProfile,
        cosmetics: localCosmetics,
        favoriteLoadoutId: localFavoriteLoadoutId,
        updatedAt: Math.max(localUpdatedAt, now),
      });
      return {
        profile: { ...localProfile, coins: saved.coins },
        cosmetics: sanitizeCosmeticState(localCosmetics),
        favoriteLoadoutId: localFavoriteLoadoutId || 'ak47',
        updatedAt: Math.max(localUpdatedAt, now),
        adminAdjustedAt: Math.max(parsed.adminAdjustedAt, saved.adminAdjustedAt),
        migrated: false,
        source: 'local',
        shouldUpload: false,
      };
    }
    return {
      profile: localProfile,
      cosmetics: sanitizeCosmeticState(localCosmetics),
      favoriteLoadoutId: localFavoriteLoadoutId || 'ak47',
      updatedAt: localUpdatedAt,
      adminAdjustedAt: parsed.adminAdjustedAt,
      migrated: false,
      source: 'local',
      shouldUpload: reconciled.shouldUpload,
    };
  }

  return {
    profile: parsed.profile,
    cosmetics: parsed.cosmetics,
    favoriteLoadoutId: parsed.favoriteLoadoutId,
    updatedAt: parsed.updatedAt,
    adminAdjustedAt: parsed.adminAdjustedAt,
    migrated: false,
    source: 'cloud',
    shouldUpload: false,
  };
}

export async function saveUserCloudData(params: {
  user: AppAuthUser;
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  updatedAt?: number;
  isInitialCreate?: boolean;
}): Promise<{ coins: number; adminAdjustedAt: number }> {
  const { user, profile, cosmetics, favoriteLoadoutId, updatedAt, isInitialCreate = false } = params;
  const now = typeof updatedAt === 'number' && updatedAt > 0 ? updatedAt : Date.now();

  if (isCfUser(user.uid)) {
    const cleanCosmetics = sanitizeCosmeticState(cosmetics);
    const { coins, ...restStats } = profile;
    const safeCoins = clampNonNegInt(coins, 0);
    const res = await cfSaveUserData({
      profile: { ...restStats, coins: safeCoins },
      cosmetics: cleanCosmetics as unknown as Record<string, unknown>,
      favoriteLoadoutId: favoriteLoadoutId || 'ak47',
      coins: safeCoins,
      updatedAt: now,
    });
    return {
      coins: typeof res.coins === 'number' ? clampNonNegInt(res.coins, safeCoins) : safeCoins,
      adminAdjustedAt: typeof res.adminAdjustedAt === 'number' ? res.adminAdjustedAt : 0,
    };
  }

  const db = getFirebaseDb();
  const ref = doc(db, 'users', user.uid);
  const payload = buildCloudPayload({
    user,
    profile,
    cosmetics,
    favoriteLoadoutId,
    updatedAt: now,
    lastSeenAt: Date.now(),
    createdAt: isInitialCreate ? now : undefined,
  });

  try {
    return await withTimeout(
      runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          tx.set(ref, { ...payload, createdAt: now });
          return { coins: payload.coins, adminAdjustedAt: 0 };
        }
        const existing = snap.data() as Partial<CloudUserDoc>;
        const existingAdj = typeof existing.adminAdjustedAt === 'number' ? existing.adminAdjustedAt : 0;
        const serverNewerAdmin = existingAdj > 0 && existingAdj >= now;
        const nextCoins = serverNewerAdmin
          ? clampNonNegInt(existing.coins, payload.coins)
          : payload.coins;

        tx.set(
          ref,
          {
            ...payload,
            coins: nextCoins,
            adminAdjustedAt: existingAdj || undefined,
          },
          { merge: true },
        );
        return { coins: nextCoins, adminAdjustedAt: existingAdj };
      }),
      10000,
      'ذخیره اطلاعات ابری طول کشید.',
    );
  } catch (err) {
    throw new Error(mapFirestoreErrorFa(err));
  }
}

export async function redeemPromoCodeOnline(params: {
  user: AppAuthUser;
  code: string;
  currentCoins: number;
}): Promise<OnlineRedeemResult> {
  const { user, code, currentCoins } = params;
  const normalized = normalizePromoCode(code);
  if (!normalized) {
    return {
      ok: false,
      reward: 0,
      nextCoins: currentCoins,
      updatedAt: 0,
      messageFa: 'کد هدیه معتبر نیست.',
    };
  }

  if (isCfUser(user.uid)) {
    return {
      ok: false,
      reward: 0,
      nextCoins: currentCoins,
      updatedAt: 0,
      messageFa: 'استفاده از کد هدیه روی سرور جدید به‌زودی فعال می‌شود.',
    };
  }

  const db = getFirebaseDb();
  const promoRef = doc(db, 'promoCodes', normalized);
  const redemptionRef = doc(db, 'promoCodes', normalized, 'redemptions', user.uid);
  const userRef = doc(db, 'users', user.uid);

  try {
    return await withTimeout(
      runTransaction(db, async (tx) => {
        const promoSnap = await tx.get(promoRef);
        if (!promoSnap.exists()) {
          throw new PromoRedeemValidationError('این کد هدیه وجود ندارد یا منقضی شده است.');
        }

        const promo = promoSnap.data() as {
          active?: boolean;
          rewardCoins?: number;
          reward?: number;
          maxUses?: number;
          usedCount?: number;
          expiresAt?: number;
        };

        if (promo.active === false) {
          throw new PromoRedeemValidationError('این کد هدیه غیرفعال شده است.');
        }
        if (typeof promo.expiresAt === 'number' && promo.expiresAt > 0 && Date.now() > promo.expiresAt) {
          throw new PromoRedeemValidationError('مهلت استفاده از این کد هدیه به پایان رسیده است.');
        }

        const redSnap = await tx.get(redemptionRef);
        if (redSnap.exists()) {
          throw new PromoRedeemValidationError('شما قبلاً از این کد هدیه استفاده کرده‌اید.');
        }

        const usedCount = clampNonNegInt(promo.usedCount, 0);
        const maxUses = typeof promo.maxUses === 'number' && promo.maxUses > 0 ? promo.maxUses : 0;
        if (maxUses > 0 && usedCount >= maxUses) {
          throw new PromoRedeemValidationError('ظرفیت استفاده از این کد هدیه تکمیل شده است.');
        }

        const reward = clampNonNegInt(promo.rewardCoins ?? promo.reward, 0);
        if (reward <= 0) {
          throw new PromoRedeemValidationError('مقدار پاداش این کد نامعتبر است.');
        }

        const userSnap = await tx.get(userRef);
        const now = Date.now();
        const existingCoins = userSnap.exists()
          ? clampNonNegInt((userSnap.data() as Partial<CloudUserDoc>).coins, currentCoins)
          : clampNonNegInt(currentCoins, 0);
        const nextCoins = Math.min(GAME_CONFIG.economy?.maxCoins ?? 99_999_999, existingCoins + reward);

        tx.set(redemptionRef, {
          uid: user.uid,
          code: normalized,
          reward,
          redeemedAt: now,
        });
        tx.set(promoRef, { usedCount: usedCount + 1 }, { merge: true });
        tx.set(userRef, { coins: nextCoins, updatedAt: now }, { merge: true });

        return {
          ok: true,
          reward,
          nextCoins,
          updatedAt: now,
          messageFa: `کد هدیه با موفقیت ثبت شد! ${reward.toLocaleString('fa-IR')} سکه به حساب شما اضافه شد.`,
        };
      }),
      10000,
      'بررسی کد هدیه طول کشید.',
    );
  } catch (err) {
    if (err instanceof PromoRedeemValidationError) {
      return {
        ok: false,
        reward: 0,
        nextCoins: currentCoins,
        updatedAt: 0,
        messageFa: err.message,
      };
    }
    return {
      ok: false,
      reward: 0,
      nextCoins: currentCoins,
      updatedAt: 0,
      messageFa: mapFirestoreErrorFa(err),
    };
  }
}
