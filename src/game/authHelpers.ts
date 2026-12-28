import { CosmeticSaveState, sanitizeCosmeticState } from './cosmetics';
import { getEmptyProfile } from './settings';
import { ProfileStats } from './types';

export type AuthProviderKind = 'google' | 'email' | 'guest';

export interface AppAuthUser {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
  provider: AuthProviderKind;
}

export interface ActiveSessionRecord {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
  provider: AuthProviderKind;
  updatedAt: number;
}

export interface CachedUidData {
  uid: string;
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  updatedAt: number;
  dirty: boolean;
  syncedCoins?: number;
  knownAdminAdjustedAt?: number;
}

export const GUEST_UID = 'guest_local';
export const ACTIVE_SESSION_KEY = 'meydan_atash_active_session_v1';
export const USER_CACHE_PREFIX = 'meydan_atash_user_cache_v1_';

export interface InAppBrowserInfo {
  isInApp: boolean;
  appNameFa: string | null;
}

export function detectInAppBrowser(userAgent: string): InAppBrowserInfo {
  const ua = userAgent || '';
  if (/Telegram|TGWebApp/i.test(ua)) return { isInApp: true, appNameFa: 'تلگرام' };
  if (/Instagram/i.test(ua)) return { isInApp: true, appNameFa: 'اینستاگرام' };
  if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) return { isInApp: true, appNameFa: 'فیسبوک/مسنجر' };
  if (/WhatsApp/i.test(ua)) return { isInApp: true, appNameFa: 'واتساپ' };
  if (/Snapchat/i.test(ua)) return { isInApp: true, appNameFa: 'اسنپ‌چت' };
  if (/BytedanceWebview|musical_ly|TikTok/i.test(ua)) return { isInApp: true, appNameFa: 'تیک‌تاک' };
  if (/\bLine\//i.test(ua)) return { isInApp: true, appNameFa: 'لاین' };
  if (/Twitter/i.test(ua)) return { isInApp: true, appNameFa: 'ایکس (توییتر)' };
  if (/Rubika|Bale|Eitaa|Soroush/i.test(ua)) return { isInApp: true, appNameFa: 'پیام‌رسان' };
  if (/; wv\)|\bWebView\b/i.test(ua)) return { isInApp: true, appNameFa: 'مرورگر داخلی برنامه' };
  return { isInApp: false, appNameFa: null };
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function validatePassword(password: string, isSignUp = false): string | null {
  if (!password) return 'لطفاً رمز عبور را وارد کنید.';
  if (isSignUp && password.length < 6) return 'رمز عبور باید حداقل ۶ کاراکتر باشد.';
  return null;
}

export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) return 'لطفاً نام خود را وارد کنید (حداقل ۲ حرف).';
  if (trimmed.length > 32) return 'نام نمی‌تواند بیشتر از ۳۲ حرف باشد.';
  return null;
}

export interface AuthErrorContext {
  mode?: 'google' | 'signin' | 'signup' | 'reset';
  isGoogleEmail?: boolean;
}

export function mapFirebaseAuthErrorFa(err: unknown, context?: AuthErrorContext): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';

  if (context?.isGoogleEmail) {
    if (
      code === 'auth/email-already-in-use' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/account-exists-with-different-credential'
    ) {
      return 'این ایمیل قبلاً با حساب گوگل ثبت شده است. لطفاً با دکمه «ورود با گوگل» وارد شوید.';
    }
  }

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'ایمیل یا رمز عبور اشتباه است. اگر قبلاً با گوگل ثبت‌نام کرده‌اید، از دکمه «ورود با گوگل» استفاده کنید.';
    case 'auth/user-not-found':
      return context?.mode === 'reset'
        ? 'حسابی با این ایمیل پیدا نشد.'
        : 'حسابی با این ایمیل پیدا نشد. لطفاً ابتدا حساب جدید بسازید یا با گوگل وارد شوید.';
    case 'auth/email-already-in-use':
      return 'این ایمیل قبلاً ثبت شده است. اگر با گوگل وارد شده‌اید، از دکمه «ورود با گوگل» استفاده کنید؛ در غیر این صورت وارد شوید.';
    case 'auth/weak-password':
      return 'رمز عبور ضعیف است. لطفاً حداقل ۶ کاراکتر وارد کنید.';
    case 'auth/invalid-email':
      return 'فرمت ایمیل معتبر نیست.';
    case 'auth/missing-password':
      return 'لطفاً رمز عبور را وارد کنید.';
    case 'auth/popup-blocked':
      return 'پنجره ورود گوگل توسط مرورگر مسدود شد. لطفاً اجازه باز شدن پنجره (Popup) را فعال کنید و دوباره تلاش کنید.';
    case 'auth/popup-closed-by-user':
      return 'پنجره ورود گوگل بسته شد و ورود لغو گردید. برای ادامه دوباره تلاش کنید.';
    case 'auth/cancelled-popup-request':
      return 'درخواست قبلی ورود لغو شد. لطفاً دوباره روی دکمه «ورود با گوگل» بزنید.';
    case 'auth/network-request-failed':
    case 'auth/timeout':
      return 'اتصال به اینترنت برقرار نشد. می‌توانید بدون نیاز به اینترنت در حالت مهمان/آفلاین بازی کنید.';
    case 'auth/unauthorized-domain':
      return 'این دامنه در تنظیمات Firebase Authentication مجاز نیست.';
    case 'auth/operation-not-allowed':
      return context?.mode === 'google'
        ? 'ورود با گوگل در تنظیمات فعال نیست.'
        : 'ورود با ایمیل و رمز عبور در تنظیمات فعال نیست.';
    case 'auth/account-exists-with-different-credential':
      return 'این ایمیل قبلاً با حساب گوگل ثبت شده است. لطفاً با دکمه «ورود با گوگل» وارد شوید.';
    case 'auth/user-disabled':
      return 'این حساب کاربری غیرفعال شده است.';
    case 'auth/too-many-requests':
      return 'تعداد تلاش‌ها زیاد بوده است. لطفاً چند دقیقه صبر کنید و دوباره امتحان کنید.';
    case 'auth/internal-error':
      return 'خطای داخلی در سرور احراز هویت. لطفاً اتصال اینترنت خود را بررسی کنید.';
    default:
      if (context?.mode === 'signin' || context?.mode === 'signup' || context?.mode === 'reset') {
        return code
          ? `خطا در انجام درخواست (${code}). لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.`
          : 'درخواست انجام نشد. لطفاً اتصال اینترنت خود را بررسی کنید.';
      }
      return code
        ? `خطا در ورود با گوگل (${code}). در صورت محدودیت شبکه، بازی به صورت محلی و آفلاین اجرا می‌شود.`
        : 'ورود با گوگل انجام نشد. اتصال اینترنت یا دسترسی به گوگل برقرار نیست.';
  }
}

export class TimeoutError extends Error {
  code = 'auth/timeout';
  constructor(label = 'operation') {
    super(`Timed out: ${label}`);
    this.name = 'TimeoutError';
  }
}

export function withTimeout<T>(promise: Promise<T>, ms = 6000, label = 'operation'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new TimeoutError(label));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function isNetworkOrTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  if (err instanceof TimeoutError) return true;
  const code = 'code' in err && typeof (err as { code?: unknown }).code === 'string'
    ? (err as { code: string }).code
    : '';
  return (
    code === 'auth/network-request-failed' ||
    code === 'auth/timeout' ||
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    code === 'deadline-exceeded'
  );
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // ignore
  }
  return null;
}

export function getActiveSession(): ActiveSessionRecord | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<ActiveSessionRecord>;
    if (!p || typeof p.uid !== 'string' || !p.uid.trim()) return null;
    const provider: AuthProviderKind =
      p.provider === 'google' || p.provider === 'email' || p.provider === 'guest'
        ? p.provider
        : 'google';
    return {
      uid: p.uid,
      displayName: typeof p.displayName === 'string' && p.displayName.trim() ? p.displayName : 'بازیکن',
      email: typeof p.email === 'string' ? p.email : null,
      photoURL: typeof p.photoURL === 'string' ? p.photoURL : null,
      provider,
      updatedAt: typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? p.updatedAt : 0,
    };
  } catch {
    return null;
  }
}

export function setActiveSession(session: ActiveSessionRecord): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function clearActiveSession(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

function sanitizeProfile(raw: Partial<ProfileStats> | undefined): ProfileStats {
  const empty = getEmptyProfile();
  if (!raw || typeof raw !== 'object') return empty;
  return {
    matchesPlayed: Math.max(0, Math.floor(Number(raw.matchesPlayed) || 0)),
    matchesWon: Math.max(0, Math.floor(Number(raw.matchesWon) || 0)),
    roundsWon: Math.max(0, Math.floor(Number(raw.roundsWon) || 0)),
    kills: Math.max(0, Math.floor(Number(raw.kills) || 0)),
    deaths: Math.max(0, Math.floor(Number(raw.deaths) || 0)),
    headshots: Math.max(0, Math.floor(Number(raw.headshots) || 0)),
    shotsFired: Math.max(0, Math.floor(Number(raw.shotsFired) || 0)),
    shotsHit: Math.max(0, Math.floor(Number(raw.shotsHit) || 0)),
    moneyEarned: Math.max(0, Math.floor(Number(raw.moneyEarned) || 0)),
    coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
    killsByWeapon: raw.killsByWeapon && typeof raw.killsByWeapon === 'object' ? { ...raw.killsByWeapon } : {},
  };
}

export function loadUidCache(uid: string): CachedUidData | null {
  if (!uid) return null;
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(USER_CACHE_PREFIX + uid);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<CachedUidData>;
    if (!p || typeof p !== 'object') return null;
    return {
      uid,
      profile: sanitizeProfile(p.profile),
      cosmetics: sanitizeCosmeticState(p.cosmetics),
      favoriteLoadoutId:
        typeof p.favoriteLoadoutId === 'string' && p.favoriteLoadoutId.trim()
          ? p.favoriteLoadoutId
          : 'ak47',
      updatedAt: typeof p.updatedAt === 'number' && Number.isFinite(p.updatedAt) ? p.updatedAt : 0,
      dirty: Boolean(p.dirty),
      syncedCoins:
        typeof p.syncedCoins === 'number' && Number.isFinite(p.syncedCoins)
          ? Math.max(0, Math.floor(p.syncedCoins))
          : undefined,
      knownAdminAdjustedAt:
        typeof p.knownAdminAdjustedAt === 'number' && Number.isFinite(p.knownAdminAdjustedAt)
          ? Math.max(0, Math.floor(p.knownAdminAdjustedAt))
          : undefined,
    };
  } catch {
    return null;
  }
}

export function saveUidCache(record: CachedUidData): void {
  if (!record.uid) return;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(
      USER_CACHE_PREFIX + record.uid,
      JSON.stringify({
        uid: record.uid,
        profile: record.profile,
        cosmetics: sanitizeCosmeticState(record.cosmetics),
        favoriteLoadoutId: record.favoriteLoadoutId || 'ak47',
        updatedAt: record.updatedAt,
        dirty: record.dirty,
        ...(typeof record.syncedCoins === 'number' ? { syncedCoins: record.syncedCoins } : {}),
        ...(typeof record.knownAdminAdjustedAt === 'number'
          ? { knownAdminAdjustedAt: record.knownAdminAdjustedAt }
          : {}),
      }),
    );
  } catch {
    // ignore storage errors
  }
}

export function hasMeaningfulProgress(profile: ProfileStats, cosmetics: CosmeticSaveState): boolean {
  return (
    profile.coins > 0 ||
    profile.matchesPlayed > 0 ||
    profile.kills > 0 ||
    profile.moneyEarned > 0 ||
    cosmetics.ownedSkinIds.length > 0 ||
    cosmetics.ownedKnifeIds.length > 1 ||
    cosmetics.ownedCharacterIds.length > 1 ||
    cosmetics.luckyDrawWonIds.length > 0 ||
    cosmetics.luckyDraw2WonIds.length > 0
  );
}

export interface ReconcileInput {
  local: {
    profile: ProfileStats;
    cosmetics: CosmeticSaveState;
    favoriteLoadoutId: string;
    updatedAt: number;
    dirty: boolean;
    syncedCoins?: number;
    knownAdminAdjustedAt?: number;
  };
  cloud: {
    exists: boolean;
    profile: ProfileStats;
    cosmetics: CosmeticSaveState;
    favoriteLoadoutId: string;
    updatedAt: number;
    adminAdjustedAt?: number;
  };
}

export interface ReconcileResult {
  source: 'local' | 'cloud';
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  updatedAt: number;
  adminAdjustedAt: number;
  shouldUpload: boolean;
  migrated: boolean;
}

/**
 * Pure conflict-resolution rule:
 * 1) Never overwrite newer local data with older cloud data.
 * 2) Never overwrite populated progress with empty defaults.
 * 3) If cloud is missing, keep local and upload it (first-time migration).
 * 4) Admin coin adjustments (cloud.adminAdjustedAt > local.knownAdminAdjustedAt) are NEVER overwritten by stale local cache.
 */
export function reconcileCloudAndLocal({ local, cloud }: ReconcileInput): ReconcileResult {
  const localHasData = hasMeaningfulProgress(local.profile, local.cosmetics);

  if (!cloud.exists) {
    return {
      source: 'local',
      profile: local.profile,
      cosmetics: sanitizeCosmeticState(local.cosmetics),
      favoriteLoadoutId: local.favoriteLoadoutId || 'ak47',
      updatedAt: local.updatedAt || Date.now(),
      adminAdjustedAt: 0,
      shouldUpload: true,
      migrated: true,
    };
  }

  const cloudAdminAdjustedAt = Math.max(0, Math.floor(Number(cloud.adminAdjustedAt) || 0));
  const localKnownAdminAdjustedAt = Math.max(0, Math.floor(Number(local.knownAdminAdjustedAt) || 0));
  const adminAdjusted = cloudAdminAdjustedAt > localKnownAdminAdjustedAt;
  const offlineCoinDelta =
    adminAdjusted && local.dirty && typeof local.syncedCoins === 'number'
      ? local.profile.coins - local.syncedCoins
      : 0;
  const adminProtectedCoins = Math.max(0, cloud.profile.coins + offlineCoinDelta);

  const cloudHasData = hasMeaningfulProgress(cloud.profile, cloud.cosmetics) || cloudAdminAdjustedAt > 0;

  const finalize = (res: Omit<ReconcileResult, 'adminAdjustedAt'>): ReconcileResult => {
    if (!adminAdjusted) {
      return { ...res, adminAdjustedAt: cloudAdminAdjustedAt };
    }
    return {
      ...res,
      profile: {
        ...res.profile,
        coins: adminProtectedCoins,
      },
      adminAdjustedAt: cloudAdminAdjustedAt,
    };
  };

  // Never let empty cloud defaults clobber real local progress (unless admin explicitly reset coins)
  if (!cloudHasData && localHasData) {
    return finalize({
      source: 'local',
      profile: local.profile,
      cosmetics: sanitizeCosmeticState(local.cosmetics),
      favoriteLoadoutId: local.favoriteLoadoutId || 'ak47',
      updatedAt: Math.max(local.updatedAt, Date.now()),
      shouldUpload: true,
      migrated: false,
    });
  }

  // Strictly newer unsynced local data wins and pushes up (keeping admin-adjusted coins intact)
  if (local.dirty && local.updatedAt > cloud.updatedAt) {
    return finalize({
      source: 'local',
      profile: local.profile,
      cosmetics: sanitizeCosmeticState(local.cosmetics),
      favoriteLoadoutId: local.favoriteLoadoutId || 'ak47',
      updatedAt: local.updatedAt,
      shouldUpload: true,
      migrated: false,
    });
  }

  // Newer cloud data or newer admin adjustment wins
  if (cloud.updatedAt > local.updatedAt || (adminAdjusted && !local.dirty)) {
    return finalize({
      source: 'cloud',
      profile: cloud.profile,
      cosmetics: sanitizeCosmeticState(cloud.cosmetics),
      favoriteLoadoutId: cloud.favoriteLoadoutId || 'ak47',
      updatedAt: Math.max(cloud.updatedAt, cloudAdminAdjustedAt),
      shouldUpload: offlineCoinDelta !== 0,
      migrated: false,
    });
  }

  // Equal timestamps: dirty local wins; otherwise prefer cloud when it has data
  if (local.dirty && localHasData) {
    return finalize({
      source: 'local',
      profile: local.profile,
      cosmetics: sanitizeCosmeticState(local.cosmetics),
      favoriteLoadoutId: local.favoriteLoadoutId || 'ak47',
      updatedAt: local.updatedAt || Date.now(),
      shouldUpload: true,
      migrated: false,
    });
  }

  if (cloudHasData || !localHasData) {
    return finalize({
      source: 'cloud',
      profile: cloud.profile,
      cosmetics: sanitizeCosmeticState(cloud.cosmetics),
      favoriteLoadoutId: cloud.favoriteLoadoutId || 'ak47',
      updatedAt: cloud.updatedAt || local.updatedAt || Date.now(),
      shouldUpload: offlineCoinDelta !== 0,
      migrated: false,
    });
  }

  return finalize({
    source: 'local',
    profile: local.profile,
    cosmetics: sanitizeCosmeticState(local.cosmetics),
    favoriteLoadoutId: local.favoriteLoadoutId || 'ak47',
    updatedAt: local.updatedAt || Date.now(),
    shouldUpload: true,
    migrated: false,
  });
}
