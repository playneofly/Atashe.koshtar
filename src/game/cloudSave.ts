import { AppAuthUser, reconcileCloudAndLocal, withTimeout } from './authHelpers';
import {
  CfApiError,
  cfGetSubscriptionStatus,
  cfGetUserData,
  cfMe,
  cfRedeemPromoCode,
  cfSaveUserData,
  isCfUserUid,
} from './cfApi';
import { GAME_CONFIG } from './config';
import { CosmeticSaveState, DailyMissionProgress, normalizePromoCode, sanitizeCosmeticState } from './cosmetics';
import { getFirebaseDb } from './firebase';
import { getEmptyProfile } from './settings';
import { ProfileStats } from './types';

function isCfUser(uid: string | null | undefined): boolean {
  return isCfUserUid(uid);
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

export function buildCloudPayload(params: {
  uid: string;
  displayName: string;
  photoURL: string | null;
  email: string | null;
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  createdAt?: number;
  updatedAt?: number;
  lastSeenAt?: number;
}): CloudUserDoc {
  const cleanCosmetics = sanitizeCosmeticState(params.cosmetics);
  const { coins, ...restStats } = params.profile;
  const safeCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const resolvedUpdatedAt =
    typeof params.updatedAt === 'number' && Number.isFinite(params.updatedAt) ? params.updatedAt : Date.now();
  const resolvedLastSeenAt =
    typeof params.lastSeenAt === 'number' && Number.isFinite(params.lastSeenAt)
      ? params.lastSeenAt
      : resolvedUpdatedAt;

  const payload: CloudUserDoc = {
    uid: params.uid,
    displayName: (params.displayName || 'بازیکن').slice(0, 64),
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
      equippedCharacterIdBlue: cleanCosmetics.equippedCharacterIdBlue,
      equippedCharacterIdRed: cleanCosmetics.equippedCharacterIdRed,
      lobbyCharacterTeam: cleanCosmetics.lobbyCharacterTeam,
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
    updatedAt: resolvedUpdatedAt,
    lastSeenAt: resolvedLastSeenAt,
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
): {
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  updatedAt: number;
  lastSeenAt: number;
  adminAdjustedAt: number;
} {
  if (!raw || typeof raw !== 'object') {
    return {
      profile: fallbackProfile,
      cosmetics: fallbackCosmetics,
      favoriteLoadoutId: fallbackFavoriteLoadoutId,
      updatedAt: 0,
      lastSeenAt: 0,
      adminAdjustedAt: 0,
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
    equippedCharacterIdBlue?: string;
    equippedCharacterIdRed?: string;
    lobbyCharacterTeam?: 'blue' | 'red';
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
    equippedCharacterIdBlue: rawLoadout.equippedCharacterIdBlue,
    equippedCharacterIdRed: rawLoadout.equippedCharacterIdRed,
    lobbyCharacterTeam: rawLoadout.lobbyCharacterTeam,
    missionDayKey: rawMissionDayKey,
    missions: rawMissions,
  });

  const favoriteLoadoutId =
    typeof rawLoadout.favoriteLoadoutId === 'string' && rawLoadout.favoriteLoadoutId.trim()
      ? rawLoadout.favoriteLoadoutId
      : fallbackFavoriteLoadoutId || 'ak47';

  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0;
  const lastSeenAt =
    typeof raw.lastSeenAt === 'number' && Number.isFinite(raw.lastSeenAt) ? raw.lastSeenAt : updatedAt;
  const adminAdjustedAt =
    typeof raw.adminAdjustedAt === 'number' && Number.isFinite(raw.adminAdjustedAt)
      ? Math.max(0, Math.floor(raw.adminAdjustedAt))
      : 0;

  return { profile, cosmetics, favoriteLoadoutId, updatedAt, lastSeenAt, adminAdjustedAt };
}

export function mapFirestoreErrorFa(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const status =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 0;
  const msg =
    err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message.toLowerCase()
      : '';

  if (code === 'permission-denied' || status === 403) {
    return 'دسترسی به پایگاه داده مسدود است یا حساب شما محدود شده است.';
  }
  if (status === 401 || code === 'unauthenticated' || code === 'unauthorized') {
    return 'نشست کاربری منقضی شده است. لطفاً دوباره وارد حساب خود شوید.';
  }
  if (status === 429 || code === 'rate_limited') {
    return 'تعداد درخواست‌ها زیاد است. لطفاً کمی بعد دوباره تلاش کنید.';
  }
  if (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    code === 'auth/timeout' ||
    code === 'deadline-exceeded' ||
    code === 'network_error' ||
    code === 'timeout' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror')
  ) {
    return 'حالت آفلاین — اطلاعات روی دستگاه ذخیره می‌شود.';
  }
  return 'خطا در همگام‌سازی اطلاعات حساب با سرور ابری.';
}

/**
 * Reads users/{uid} from Cloudflare D1 (for CF users) or Firestore (for Firebase/Google users)
 * with a strict timeout. Never writes anything during this step so callers can safely gate
 * uploads until the first cloud read succeeds.
 */
export async function readCloudUserDoc(uid: string): Promise<{
  exists: boolean;
  data: Record<string, unknown> | null;
}> {
  if (isCfUser(uid)) {
    const res = await cfGetUserData();
    if (!res.exists || !res.data) {
      return { exists: false, data: null };
    }
    const rawProfile = (
      res.data.profile && typeof res.data.profile === 'object' ? res.data.profile : {}
    ) as Record<string, unknown>;
    const rawCos = (
      res.data.cosmetics && typeof res.data.cosmetics === 'object' ? res.data.cosmetics : {}
    ) as Partial<CosmeticSaveState>;
    const cleanCos = sanitizeCosmeticState(rawCos);
    const updatedAt =
      typeof res.data.updatedAt === 'number' && Number.isFinite(res.data.updatedAt) ? res.data.updatedAt : 0;
    const adminAdjustedAt =
      typeof res.data.adminAdjustedAt === 'number' && Number.isFinite(res.data.adminAdjustedAt)
        ? Math.max(0, Math.floor(res.data.adminAdjustedAt))
        : 0;
    const safeCoins = Math.max(0, Math.floor(Number(res.data.coins ?? rawProfile.coins) || 0));

    return {
      exists: true,
      data: {
        uid,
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
        stats: rawProfile,
        dailyMissions: cleanCos.missions,
        missionDayKey: cleanCos.missionDayKey,
        updatedAt,
        lastSeenAt: updatedAt,
        adminAdjustedAt,
      },
    };
  }

  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'db-init'),
    import('firebase/firestore'),
  ]);
  const userRef = fsMod.doc(db, 'users', uid);
  const snap = await withTimeout(fsMod.getDoc(userRef), GAME_CONFIG.authTimeoutMs, 'firestore-read');
  return {
    exists: snap.exists(),
    data: snap.exists() ? (snap.data() as Record<string, unknown>) : null,
  };
}

export async function readBanStatus(uid: string): Promise<BanStatusInfo> {
  if (isCfUser(uid)) {
    try {
      const res = await cfMe();
      return {
        banned: res.user.isBanned === true,
        reason: typeof res.user.banReason === 'string' ? res.user.banReason : '',
        bannedAt:
          typeof res.user.bannedUntil === 'number' && Number.isFinite(res.user.bannedUntil)
            ? res.user.bannedUntil
            : null,
      };
    } catch {
      return { banned: false, reason: '', bannedAt: null };
    }
  }

  try {
    const [db, fsMod] = await Promise.all([
      withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'db-init-ban'),
      import('firebase/firestore'),
    ]);
    const banRef = fsMod.doc(db, 'bans', uid);
    const snap = await withTimeout(fsMod.getDoc(banRef), GAME_CONFIG.authTimeoutMs, 'ban-read');
    if (!snap.exists()) return { banned: false, reason: '', bannedAt: null };
    const d = snap.data() as Record<string, unknown>;
    return {
      banned: d.banned === true,
      reason: typeof d.reason === 'string' ? d.reason : '',
      bannedAt: typeof d.bannedAt === 'number' && Number.isFinite(d.bannedAt) ? d.bannedAt : null,
    };
  } catch {
    return { banned: false, reason: '', bannedAt: null };
  }
}

export async function readVerifiedStatus(uid: string): Promise<boolean> {
  if (isCfUser(uid)) {
    try {
      const res = await cfMe();
      return res.user.isVerified === true;
    } catch {
      return false;
    }
  }

  try {
    const [db, fsMod] = await Promise.all([
      withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'db-init-verified'),
      import('firebase/firestore'),
    ]);
    const verRef = fsMod.doc(db, 'verified', uid);
    const snap = await withTimeout(fsMod.getDoc(verRef), GAME_CONFIG.authTimeoutMs, 'verified-read');
    if (!snap.exists()) return false;
    return snap.data()?.verified === true;
  } catch {
    return false;
  }
}

export async function subscribeAccountStatus(params: {
  uid: string;
  onBanChange: (ban: BanStatusInfo) => void;
  onVerifiedChange: (verified: boolean) => void;
  onSubscriptionChange?: (info: { isSubscribed: boolean; subExpiresAtMs: number | null; daysLeft: number }) => void;
  onAdminBalanceUpdate: (serverCoins: number, serverAdminAdjustedAt: number) => void;
}): Promise<() => void> {
  if (isCfUser(params.uid)) {
    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      try {
        const me = await cfMe();
        if (cancelled) return;
        params.onBanChange({
          banned: me.user.isBanned === true,
          reason: typeof me.user.banReason === 'string' ? me.user.banReason : '',
          bannedAt:
            typeof me.user.bannedUntil === 'number' && Number.isFinite(me.user.bannedUntil)
              ? me.user.bannedUntil
              : null,
        });
        params.onVerifiedChange(me.user.isVerified === true);
        try {
          const subRes = await cfGetSubscriptionStatus();
          if (!cancelled) {
            params.onSubscriptionChange?.({
              isSubscribed: subRes.isSubscribed === true,
              subExpiresAtMs: subRes.subExpiresAtMs ?? null,
              daysLeft: Math.max(0, Math.floor(Number(subRes.daysLeft) || 0)),
            });
          }
        } catch {
          // ignore transient subscription polling errors
        }
      } catch {
        // ignore transient polling errors
      }
      if (cancelled) return;
      try {
        const dataRes = await cfGetUserData();
        if (cancelled || !dataRes.exists || !dataRes.data) return;
        const serverAdminAdjustedAt =
          typeof dataRes.data.adminAdjustedAt === 'number' && Number.isFinite(dataRes.data.adminAdjustedAt)
            ? Math.max(0, Math.floor(dataRes.data.adminAdjustedAt))
            : 0;
        if (serverAdminAdjustedAt > 0) {
          const serverCoins = Math.max(0, Math.floor(Number(dataRes.data.coins) || 0));
          params.onAdminBalanceUpdate(serverCoins, serverAdminAdjustedAt);
        }
      } catch {
        // ignore transient polling errors
      }
    };
    void poll();
    const timer = typeof window !== 'undefined' ? window.setInterval(() => { void poll(); }, 60_000) : null;
    return () => {
      cancelled = true;
      if (timer !== null && typeof window !== 'undefined') {
        window.clearInterval(timer);
      }
    };
  }

  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'db-init-sub'),
    import('firebase/firestore'),
  ]);

  const unsubBan = fsMod.onSnapshot(
    fsMod.doc(db, 'bans', params.uid),
    (snap) => {
      if (!snap.exists()) {
        params.onBanChange({ banned: false, reason: '', bannedAt: null });
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      params.onBanChange({
        banned: d.banned === true,
        reason: typeof d.reason === 'string' ? d.reason : '',
        bannedAt: typeof d.bannedAt === 'number' && Number.isFinite(d.bannedAt) ? d.bannedAt : null,
      });
    },
    () => {
      // ignore transient listener errors
    },
  );

  const unsubVerified = fsMod.onSnapshot(
    fsMod.doc(db, 'verified', params.uid),
    (snap) => {
      if (!snap.exists()) {
        params.onVerifiedChange(false);
        params.onSubscriptionChange?.({ isSubscribed: false, subExpiresAtMs: null, daysLeft: 0 });
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      params.onVerifiedChange(d.verified === true);
      const rawExp = (d.subExpiresAt ?? d.expiresAt) as { toMillis?: () => number } | number | null | undefined;
      let expMs: number | null = null;
      if (rawExp && typeof rawExp === 'object' && typeof rawExp.toMillis === 'function') {
        expMs = rawExp.toMillis();
      } else if (typeof rawExp === 'number' && Number.isFinite(rawExp)) {
        expMs = rawExp;
      }
      const now = Date.now();
      const active = expMs !== null && expMs > now;
      const daysLeft = active && expMs ? Math.ceil((expMs - now) / (1000 * 60 * 60 * 24)) : 0;
      params.onSubscriptionChange?.({
        isSubscribed: active,
        subExpiresAtMs: active ? expMs : null,
        daysLeft,
      });
    },
    () => {
      // ignore transient listener errors
    },
  );

  const unsubUser = fsMod.onSnapshot(
    fsMod.doc(db, 'users', params.uid),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      const serverAdminAdjustedAt =
        typeof d.adminAdjustedAt === 'number' && Number.isFinite(d.adminAdjustedAt)
          ? Math.max(0, Math.floor(d.adminAdjustedAt))
          : 0;
      const serverCoins = Math.max(0, Math.floor(Number(d.coins) || 0));
      if (serverAdminAdjustedAt > 0) {
        params.onAdminBalanceUpdate(serverCoins, serverAdminAdjustedAt);
      }
    },
    () => {
      // ignore transient listener errors
    },
  );

  return () => {
    unsubBan();
    unsubVerified();
    unsubUser();
  };
}

/**
 * Safely reads users/{uid} and reconciles against local data using updatedAt
 * and adminAdjustedAt so older cloud data never overwrites local progress and
 * admin balance adjustments are never overwritten by stale local cache.
 */
export async function loadOrMigrateUserSave(
  user: Pick<AppAuthUser, 'uid' | 'displayName' | 'photoURL' | 'email'>,
  localProfile: ProfileStats,
  localCosmetics: CosmeticSaveState,
  localFavoriteLoadoutId: string,
  localUpdatedAt = 0,
  localDirty = false,
  localSyncedCoins?: number,
  localKnownAdminAdjustedAt?: number,
): Promise<HydratedUserData> {
  const { exists, data } = await readCloudUserDoc(user.uid);
  const parsed = parseCloudPayload(data, getEmptyProfile(), sanitizeCosmeticState({}), 'ak47');

  const reconciled = reconcileCloudAndLocal({
    local: {
      profile: localProfile,
      cosmetics: localCosmetics,
      favoriteLoadoutId: localFavoriteLoadoutId,
      updatedAt: localUpdatedAt,
      dirty: localDirty,
      syncedCoins: localSyncedCoins,
      knownAdminAdjustedAt: localKnownAdminAdjustedAt,
    },
    cloud: {
      exists,
      profile: parsed.profile,
      cosmetics: parsed.cosmetics,
      favoriteLoadoutId: parsed.favoriteLoadoutId,
      updatedAt: parsed.updatedAt,
      adminAdjustedAt: parsed.adminAdjustedAt,
    },
  });

  if (reconciled.shouldUpload) {
    await saveUserCloudData({
      user,
      profile: reconciled.profile,
      cosmetics: reconciled.cosmetics,
      favoriteLoadoutId: reconciled.favoriteLoadoutId,
      updatedAt: reconciled.updatedAt,
      createdAt: !exists ? Date.now() : undefined,
      syncedCoins: reconciled.profile.coins,
      knownAdminAdjustedAt: reconciled.adminAdjustedAt ?? undefined,
    });
  }

  return {
    profile: reconciled.profile,
    cosmetics: reconciled.cosmetics,
    favoriteLoadoutId: reconciled.favoriteLoadoutId,
    updatedAt: reconciled.updatedAt,
    adminAdjustedAt: reconciled.adminAdjustedAt ?? 0,
    migrated: reconciled.migrated,
    source: reconciled.source,
    shouldUpload: reconciled.shouldUpload,
  };
}

export async function saveUserCloudData(params: {
  user: Pick<AppAuthUser, 'uid' | 'displayName' | 'photoURL' | 'email'>;
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  updatedAt?: number;
  createdAt?: number;
  syncedCoins?: number;
  knownAdminAdjustedAt?: number;
}): Promise<{ coins: number; adminAdjustedAt: number }> {
  const now = Date.now();
  const payload = buildCloudPayload({
    uid: params.user.uid,
    displayName: params.user.displayName || 'بازیکن',
    photoURL: params.user.photoURL ?? null,
    email: params.user.email ?? null,
    profile: params.profile,
    cosmetics: params.cosmetics,
    favoriteLoadoutId: params.favoriteLoadoutId,
    updatedAt: params.updatedAt ?? now,
    lastSeenAt: now,
    createdAt: params.createdAt,
  });

  if (isCfUser(params.user.uid)) {
    const cleanCosmetics = sanitizeCosmeticState(params.cosmetics);
    const res = await cfSaveUserData({
      profile: { ...payload.stats, coins: payload.coins },
      cosmetics: cleanCosmetics as unknown as Record<string, unknown>,
      favoriteLoadoutId: payload.loadout.favoriteLoadoutId,
      coins: payload.coins,
      updatedAt: payload.updatedAt,
    });
    return {
      coins: typeof res.coins === 'number' ? Math.max(0, Math.floor(res.coins)) : payload.coins,
      adminAdjustedAt:
        typeof res.adminAdjustedAt === 'number' && Number.isFinite(res.adminAdjustedAt)
          ? Math.max(0, Math.floor(res.adminAdjustedAt))
          : 0,
    };
  }

  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'db-init-save'),
    import('firebase/firestore'),
  ]);
  const userRef = fsMod.doc(db, 'users', params.user.uid);

  return withTimeout(
    fsMod.runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        tx.set(userRef, {
          ...payload,
          createdAt: payload.createdAt ?? now,
        });
        return { coins: payload.coins, adminAdjustedAt: 0 };
      }

      const serverData = snap.data() as Record<string, unknown>;
      const serverCoins = Math.max(0, Math.floor(Number(serverData.coins) || 0));
      const serverAdminAdjustedAt =
        typeof serverData.adminAdjustedAt === 'number' && Number.isFinite(serverData.adminAdjustedAt)
          ? Math.max(0, Math.floor(serverData.adminAdjustedAt))
          : 0;
      const knownAdminAdj = Math.max(0, Math.floor(Number(params.knownAdminAdjustedAt) || 0));

      let resolvedCoins = payload.coins;
      if (serverAdminAdjustedAt > knownAdminAdj) {
        const delta =
          typeof params.syncedCoins === 'number' && Number.isFinite(params.syncedCoins)
            ? payload.coins - params.syncedCoins
            : 0;
        resolvedCoins = Math.max(0, serverCoins + delta);
      }

      const { createdAt: _omitCreatedAt, ...restPayload } = payload;
      tx.set(
        userRef,
        {
          ...restPayload,
          coins: resolvedCoins,
        },
        { merge: true },
      );

      return { coins: resolvedCoins, adminAdjustedAt: serverAdminAdjustedAt };
    }),
    GAME_CONFIG.authTimeoutMs,
    'firestore-write',
  );
}

export interface OnlineRedeemResult {
  ok: boolean;
  reward: number;
  nextCoins: number;
  updatedAt: number;
  messageFa: string;
}

class PromoRedeemValidationError extends Error {
  constructor(messageFa: string) {
    super(messageFa);
    this.name = 'PromoRedeemValidationError';
  }
}

export async function redeemPromoCodeOnline(params: {
  user: Pick<AppAuthUser, 'uid' | 'displayName' | 'photoURL' | 'email' | 'provider'>;
  rawCode: string;
  currentCoins: number;
  fallbackProfile: ProfileStats;
  fallbackCosmetics: CosmeticSaveState;
  fallbackFavoriteLoadoutId: string;
}): Promise<OnlineRedeemResult> {
  if (!params.user || params.user.provider === 'guest' || !params.user.uid) {
    return {
      ok: false,
      reward: 0,
      nextCoins: params.currentCoins,
      updatedAt: 0,
      messageFa: 'برای استفاده از کد هدیه باید با حساب گوگل یا ایمیل وارد شوید.',
    };
  }

  const trimmed = params.rawCode.trim();
  if (!trimmed) {
    return {
      ok: false,
      reward: 0,
      nextCoins: params.currentCoins,
      updatedAt: 0,
      messageFa: 'لطفاً کد هدیه را وارد کنید!',
    };
  }

  if (isCfUser(params.user.uid)) {
    try {
      const res = await cfRedeemPromoCode(trimmed);
      return {
        ok: true,
        reward: Math.max(0, Math.floor(Number(res.reward) || 0)),
        nextCoins: Math.max(0, Math.floor(Number(res.nextCoins) || 0)),
        updatedAt: typeof res.updatedAt === 'number' ? res.updatedAt : Date.now(),
        messageFa: res.messageFa || 'کد هدیه با موفقیت اعمال شد!',
      };
    } catch (err) {
      const messageFa =
        err instanceof CfApiError
          ? err.messageFa
          : 'خطا در بررسی کد هدیه روی سرور. لطفاً دوباره تلاش کنید.';
      return {
        ok: false,
        reward: 0,
        nextCoins: params.currentCoins,
        updatedAt: 0,
        messageFa,
      };
    }
  }

  const normalizedCode = normalizePromoCode(trimmed);
  if (!normalizedCode) {
    return {
      ok: false,
      reward: 0,
      nextCoins: params.currentCoins,
      updatedAt: 0,
      messageFa: 'کد وارد شده نامعتبر یا اشتباه است!',
    };
  }

  try {
    const [db, fsMod] = await Promise.all([
      withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'db-init-redeem'),
      import('firebase/firestore'),
    ]);

    const userRef = fsMod.doc(db, 'users', params.user.uid);
    const initialUserSnap = await withTimeout(
      fsMod.getDoc(userRef),
      GAME_CONFIG.authTimeoutMs,
      'redeem-user-check',
    );
    if (!initialUserSnap.exists()) {
      await saveUserCloudData({
        user: params.user,
        profile: params.fallbackProfile,
        cosmetics: params.fallbackCosmetics,
        favoriteLoadoutId: params.fallbackFavoriteLoadoutId,
        createdAt: Date.now(),
      });
    }

    const codeRef = fsMod.doc(db, 'promoCodes', normalizedCode);
    const redemptionRef = fsMod.doc(db, 'promoCodes', normalizedCode, 'redemptions', params.user.uid);
    const banRef = fsMod.doc(db, 'bans', params.user.uid);

    const txRes = await withTimeout(
      fsMod.runTransaction(db, async (tx) => {
        const [banSnap, codeSnap, redemptionSnap, userSnap] = await Promise.all([
          tx.get(banRef),
          tx.get(codeRef),
          tx.get(redemptionRef),
          tx.get(userRef),
        ]);

        if (banSnap.exists() && banSnap.data()?.banned === true) {
          throw new PromoRedeemValidationError('حساب شما مسدود شده است و امکان استفاده از کد هدیه وجود ندارد.');
        }

        if (!codeSnap.exists()) {
          throw new PromoRedeemValidationError('کد وارد شده نامعتبر یا اشتباه است!');
        }

        const promo = codeSnap.data() as Record<string, unknown>;
        if (promo.enabled !== true) {
          throw new PromoRedeemValidationError('این کد هدیه در حال حاضر غیرفعال است.');
        }

        const rawExpires = promo.expiresAt as { toMillis?: () => number } | number | null | undefined;
        let expiresAtMs: number | null = null;
        if (rawExpires && typeof rawExpires === 'object' && typeof rawExpires.toMillis === 'function') {
          expiresAtMs = rawExpires.toMillis();
        } else if (typeof rawExpires === 'number' && Number.isFinite(rawExpires)) {
          expiresAtMs = rawExpires;
        }
        if (expiresAtMs !== null && Date.now() >= expiresAtMs) {
          throw new PromoRedeemValidationError('مهلت استفاده از این کد هدیه به پایان رسیده است.');
        }

        const usedCount = Math.max(0, Math.floor(Number(promo.usedCount) || 0));
        const maxUses =
          promo.maxUses === null || promo.maxUses === undefined
            ? null
            : Math.max(0, Math.floor(Number(promo.maxUses) || 0));
        if (maxUses !== null && usedCount >= maxUses) {
          throw new PromoRedeemValidationError('ظرفیت استفاده از این کد هدیه تکمیل شده است.');
        }

        if (redemptionSnap.exists()) {
          throw new PromoRedeemValidationError('شما قبلاً از این کد هدیه استفاده کرده‌اید!');
        }

        if (!userSnap.exists()) {
          throw new PromoRedeemValidationError('اطلاعات حساب هنوز روی سرور ثبت نشده است. چند لحظه بعد دوباره تلاش کنید.');
        }

        const amount = Math.max(0, Math.floor(Number(promo.amount) || 0));
        if (amount <= 0) {
          throw new PromoRedeemValidationError('مقدار پاداش این کد معتبر نیست.');
        }

        const serverCoins = Math.max(0, Math.floor(Number(userSnap.data()?.coins) || 0));
        const nextCoins = serverCoins + amount;
        const now = Date.now();

        tx.update(codeRef, {
          usedCount: usedCount + 1,
        });
        tx.set(redemptionRef, {
          uid: params.user.uid,
          code: normalizedCode,
          amount,
          redeemedAt: fsMod.serverTimestamp(),
        });
        tx.update(userRef, {
          coins: nextCoins,
          updatedAt: now,
          lastSeenAt: now,
        });

        return { reward: amount, nextCoins, updatedAt: now };
      }),
      GAME_CONFIG.authTimeoutMs + 2000,
      'redeem-transaction',
    );

    return {
      ok: true,
      reward: txRes.reward,
      nextCoins: txRes.nextCoins,
      updatedAt: txRes.updatedAt,
      messageFa: 'کد هدیه با موفقیت اعمال شد!',
    };
  } catch (err) {
    if (err instanceof PromoRedeemValidationError) {
      return {
        ok: false,
        reward: 0,
        nextCoins: params.currentCoins,
        updatedAt: 0,
        messageFa: err.message,
      };
    }

    const code =
      err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    if (code === 'permission-denied') {
      return {
        ok: false,
        reward: 0,
        nextCoins: params.currentCoins,
        updatedAt: 0,
        messageFa: 'کد هدیه معتبر نیست، منقضی شده یا قبلاً استفاده شده است.',
      };
    }
    if (
      code === 'unavailable' ||
      code === 'auth/timeout' ||
      code === 'deadline-exceeded' ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    ) {
      return {
        ok: false,
        reward: 0,
        nextCoins: params.currentCoins,
        updatedAt: 0,
        messageFa: 'اتصال به اینترنت برای بررسی کد هدیه برقرار نیست.',
      };
    }

    return {
      ok: false,
      reward: 0,
      nextCoins: params.currentCoins,
      updatedAt: 0,
      messageFa: 'خطا در بررسی کد هدیه. لطفاً دوباره تلاش کنید.',
    };
  }
}
