import { withTimeout } from './authHelpers';
import { ADMIN_UID, GAME_CONFIG } from './config';
import { normalizePromoCode } from './cosmetics';
import { getFirebaseDb } from './firebase';
import { toFaDigits } from './rules';

export interface AdminAccountRow {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  coins: number;
  lastSeenAt: number;
  updatedAt: number;
  createdAt: number;
  adminAdjustedAt: number;
  matchesPlayed: number;
  matchesWon: number;
  kills: number;
  banned: boolean;
  banReason: string;
  bannedAt: number | null;
  verified: boolean;
  isSubscribed: boolean;
  subExpiresAtMs: number | null;
}

export interface AdminPromoCodeRow {
  code: string;
  amount: number;
  maxUses: number | null;
  usedCount: number;
  expiresAtMs: number | null;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

export type AccountFilterMode = 'all' | 'banned' | 'verified';
export type AccountSortMode = 'lastSeen' | 'coinsDesc' | 'coinsAsc';

export function formatFaDateTime(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return 'نامشخص';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export function formatRelativeTimeFa(ms: number | null | undefined, nowMs = Date.now()): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return 'نامشخص';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return 'لحظاتی پیش';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toFaDigits(diffMin)} دقیقه پیش`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toFaDigits(diffHr)} ساعت پیش`;
  const diffDay = Math.floor(diffHr / 24);
  return `${toFaDigits(diffDay)} روز پیش`;
}

export function toDatetimeLocalValue(ms: number | null): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocalValue(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function filterAndSortAdminAccounts(
  accounts: AdminAccountRow[],
  rawQuery: string,
  filterMode: AccountFilterMode = 'all',
  sortMode: AccountSortMode = 'lastSeen',
): AdminAccountRow[] {
  const normalizeDigits = (s: string) =>
    s
      .replace(/[۰-۹]/g, (ch) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)))
      .replace(/[٠-٩]/g, (ch) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch)))
      .replace(/[,٬\s]+/g, '');

  const q = rawQuery.trim().toLowerCase();
  const qNorm = normalizeDigits(q);

  const filtered = accounts.filter((acc) => {
    if (filterMode === 'banned' && !acc.banned) return false;
    if (filterMode === 'verified' && !acc.verified) return false;
    if (!q) return true;

    const haystacks = [
      acc.displayName.toLowerCase(),
      acc.email.toLowerCase(),
      acc.uid.toLowerCase(),
      String(acc.coins),
      toFaDigits(acc.coins),
      formatFaDateTime(acc.lastSeenAt).toLowerCase(),
      formatRelativeTimeFa(acc.lastSeenAt).toLowerCase(),
    ];

    if (haystacks.some((h) => h.includes(q))) return true;
    if (qNorm && String(acc.coins).includes(qNorm)) return true;
    if (qNorm && normalizeDigits(formatFaDateTime(acc.lastSeenAt)).includes(qNorm)) return true;
    return false;
  });

  return [...filtered].sort((a, b) => {
    if (sortMode === 'coinsDesc') return b.coins - a.coins || b.lastSeenAt - a.lastSeenAt;
    if (sortMode === 'coinsAsc') return a.coins - b.coins || b.lastSeenAt - a.lastSeenAt;
    return b.lastSeenAt - a.lastSeenAt;
  });
}

export function mapAdminFirestoreErrorFa(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  if (code === 'permission-denied') {
    return 'دسترسی ادمین توسط قوانین Firestore رد شد. مطمئن شوید مقدار ADMIN_UID در config و firestore.rules با UID شما برابر است و قوانین منتشر شده‌اند.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'خطا در ارتباط با پایگاه داده.';
}

export async function fetchAdminDashboardData(): Promise<{
  accounts: AdminAccountRow[];
  promoCodes: AdminPromoCodeRow[];
}> {
  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs + 3000, 'admin-db-init'),
    import('firebase/firestore'),
  ]);

  const [usersSnap, bansSnap, verifiedSnap, codesSnap] = await withTimeout(
    Promise.all([
      fsMod.getDocs(fsMod.query(fsMod.collection(db, 'users'), fsMod.limit(500))),
      fsMod.getDocs(fsMod.query(fsMod.collection(db, 'bans'), fsMod.limit(500))),
      fsMod.getDocs(fsMod.query(fsMod.collection(db, 'verified'), fsMod.limit(500))),
      fsMod.getDocs(fsMod.query(fsMod.collection(db, 'promoCodes'), fsMod.limit(200))),
    ]),
    GAME_CONFIG.authTimeoutMs + 4000,
    'admin-fetch-all',
  );

  const banMap = new Map<string, { banned: boolean; reason: string; bannedAt: number | null }>();
  bansSnap.forEach((d) => {
    const data = d.data() as Record<string, unknown>;
    banMap.set(d.id, {
      banned: data.banned === true,
      reason: typeof data.reason === 'string' ? data.reason : '',
      bannedAt: typeof data.bannedAt === 'number' && Number.isFinite(data.bannedAt) ? data.bannedAt : null,
    });
  });

  const verifiedSet = new Set<string>();
  const subMap = new Map<string, { isSubscribed: boolean; subExpiresAtMs: number | null }>();
  verifiedSnap.forEach((d) => {
    const data = d.data() as Record<string, unknown>;
    if (data.verified === true) verifiedSet.add(d.id);
    const rawExp = (data.subExpiresAt ?? data.expiresAt) as { toMillis?: () => number } | number | null | undefined;
    let expMs: number | null = null;
    if (rawExp && typeof rawExp === 'object' && typeof rawExp.toMillis === 'function') expMs = rawExp.toMillis();
    else if (typeof rawExp === 'number') expMs = rawExp;
    const now = Date.now();
    const active = expMs !== null && expMs > now;
    subMap.set(d.id, { isSubscribed: active, subExpiresAtMs: active ? expMs : null });
  });

  const accounts: AdminAccountRow[] = [];
  usersSnap.forEach((d) => {
    const raw = d.data() as Record<string, unknown>;
    const rawStats = (raw.stats && typeof raw.stats === 'object' ? raw.stats : {}) as Record<string, unknown>;
    const uid = typeof raw.uid === 'string' && raw.uid ? raw.uid : d.id;
    const ban = banMap.get(uid);
    const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0;
    const lastSeenAt =
      typeof raw.lastSeenAt === 'number' && Number.isFinite(raw.lastSeenAt) ? raw.lastSeenAt : updatedAt;
    const subInfo = subMap.get(uid);

    accounts.push({
      uid,
      displayName: typeof raw.displayName === 'string' && raw.displayName.trim() ? raw.displayName : 'بازیکن',
      email: typeof raw.email === 'string' ? raw.email : '',
      photoURL: typeof raw.photoURL === 'string' ? raw.photoURL : null,
      coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
      lastSeenAt,
      updatedAt,
      createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : 0,
      adminAdjustedAt:
        typeof raw.adminAdjustedAt === 'number' && Number.isFinite(raw.adminAdjustedAt)
          ? raw.adminAdjustedAt
          : 0,
      matchesPlayed: Math.max(0, Math.floor(Number(rawStats.matchesPlayed) || 0)),
      matchesWon: Math.max(0, Math.floor(Number(rawStats.matchesWon) || 0)),
      kills: Math.max(0, Math.floor(Number(rawStats.kills) || 0)),
      banned: ban?.banned === true,
      banReason: ban?.reason ?? '',
      bannedAt: ban?.bannedAt ?? null,
      verified: verifiedSet.has(uid),
      isSubscribed: subInfo?.isSubscribed ?? false,
      subExpiresAtMs: subInfo?.subExpiresAtMs ?? null,
    });
  });

  const promoCodes: AdminPromoCodeRow[] = [];
  codesSnap.forEach((d) => {
    const raw = d.data() as Record<string, unknown>;
    const rawExp = raw.expiresAt as { toMillis?: () => number } | number | null | undefined;
    let expiresAtMs: number | null = null;
    if (rawExp && typeof rawExp === 'object' && typeof rawExp.toMillis === 'function') {
      expiresAtMs = rawExp.toMillis();
    } else if (typeof rawExp === 'number' && Number.isFinite(rawExp)) {
      expiresAtMs = rawExp;
    }

    promoCodes.push({
      code: typeof raw.code === 'string' && raw.code ? raw.code : d.id,
      amount: Math.max(0, Math.floor(Number(raw.amount) || 0)),
      maxUses:
        raw.maxUses === null || raw.maxUses === undefined
          ? null
          : Math.max(1, Math.floor(Number(raw.maxUses) || 1)),
      usedCount: Math.max(0, Math.floor(Number(raw.usedCount) || 0)),
      expiresAtMs,
      enabled: raw.enabled === true,
      createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : 0,
      updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
      createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
    });
  });

  promoCodes.sort((a, b) => b.createdAt - a.createdAt);
  return { accounts, promoCodes };
}

export async function adjustAccountCoinsAsAdmin(params: {
  uid: string;
  mode: 'add' | 'subtract';
  amount: number;
}): Promise<{ nextCoins: number; adminAdjustedAt: number }> {
  const cleanAmount = Math.max(1, Math.floor(Number(params.amount) || 0));
  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'admin-coins-db'),
    import('firebase/firestore'),
  ]);
  const userRef = fsMod.doc(db, 'users', params.uid);

  return withTimeout(
    fsMod.runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        throw new Error('سند این کاربر در پایگاه داده پیدا نشد.');
      }
      const data = snap.data() as Record<string, unknown>;
      const prevCoins = Math.max(0, Math.floor(Number(data.coins) || 0));
      const nextCoins =
        params.mode === 'add'
          ? Math.min(1000000000, prevCoins + cleanAmount)
          : Math.max(0, prevCoins - cleanAmount);
      const now = Date.now();

      tx.update(userRef, {
        coins: nextCoins,
        adminAdjustedAt: now,
        updatedAt: now,
      });

      return { nextCoins, adminAdjustedAt: now };
    }),
    GAME_CONFIG.authTimeoutMs + 2000,
    'admin-coins-tx',
  );
}

export async function setAccountBanAsAdmin(params: {
  uid: string;
  banned: boolean;
  reason: string;
  adminUid: string;
}): Promise<{ banned: boolean; reason: string; bannedAt: number | null }> {
  if (params.uid === ADMIN_UID || params.uid === params.adminUid) {
    throw new Error('امکان مسدود کردن حساب ادمین وجود ندارد.');
  }
  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'admin-ban-db'),
    import('firebase/firestore'),
  ]);
  const now = Date.now();
  const cleanReason = params.banned
    ? (params.reason.trim() || 'نقض قوانین بازی').slice(0, 300)
    : '';
  const bannedAt = params.banned ? now : null;

  await withTimeout(
    fsMod.setDoc(fsMod.doc(db, 'bans', params.uid), {
      uid: params.uid,
      banned: params.banned,
      reason: cleanReason,
      bannedAt,
      bannedBy: params.adminUid,
      updatedAt: now,
    }),
    GAME_CONFIG.authTimeoutMs,
    'admin-ban-write',
  );

  return { banned: params.banned, reason: cleanReason, bannedAt };
}

export async function setAccountVerifiedAsAdmin(params: {
  uid: string;
  verified: boolean;
  adminUid: string;
}): Promise<boolean> {
  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'admin-ver-db'),
    import('firebase/firestore'),
  ]);
  const now = Date.now();
  await withTimeout(
    fsMod.setDoc(
      fsMod.doc(db, 'verified', params.uid),
      {
        uid: params.uid,
        verified: params.verified,
        verifiedAt: params.verified ? now : null,
        verifiedBy: params.adminUid,
        updatedAt: now,
      },
      { merge: true },
    ),
    GAME_CONFIG.authTimeoutMs,
    'admin-ver-write',
  );
  return params.verified;
}

export async function setAccountSubscriptionAsAdmin(params: {
  uid: string;
  days: number;
  adminUid: string;
}): Promise<boolean> {
  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'admin-sub-db'),
    import('firebase/firestore'),
  ]);
  const now = Date.now();
  const subExpiresAt =
    params.days > 0 ? fsMod.Timestamp.fromMillis(now + params.days * 24 * 60 * 60 * 1000) : null;
  await withTimeout(
    fsMod.setDoc(
      fsMod.doc(db, 'verified', params.uid),
      {
        uid: params.uid,
        subExpiresAt,
        subSubscribedAt: params.days > 0 ? now : null,
        updatedAt: now,
      },
      { merge: true },
    ),
    GAME_CONFIG.authTimeoutMs,
    'admin-sub-write',
  );
  return params.days > 0;
}

export interface SavePromoCodeInput {
  code: string;
  amount: number;
  maxUses: number | null;
  expiresAtMs: number | null;
  enabled: boolean;
}

export async function createPromoCodeAsAdmin(
  input: SavePromoCodeInput,
  adminUid: string,
): Promise<AdminPromoCodeRow> {
  const normalized = normalizePromoCode(input.code);
  if (!normalized) {
    throw new Error('کد هدیه باید ۲ تا ۴۰ کاراکتر (حروف انگلیسی، اعداد، _ یا -) باشد.');
  }
  const amount = Math.floor(Number(input.amount) || 0);
  if (amount < 1 || amount > 10000000) {
    throw new Error('مقدار پوکه باید بین ۱ تا ۱۰٬۰۰۰٬۰۰۰ باشد.');
  }
  const maxUses = input.maxUses === null ? null : Math.floor(Number(input.maxUses) || 0);
  if (maxUses !== null && (maxUses < 1 || maxUses > 10000000)) {
    throw new Error('حداکثر تعداد کاربر باید حداقل ۱ باشد.');
  }

  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'admin-code-create-db'),
    import('firebase/firestore'),
  ]);
  const codeRef = fsMod.doc(db, 'promoCodes', normalized);
  const now = Date.now();
  const expiresAtTs =
    input.expiresAtMs && Number.isFinite(input.expiresAtMs)
      ? fsMod.Timestamp.fromMillis(input.expiresAtMs)
      : null;

  await withTimeout(
    fsMod.runTransaction(db, async (tx) => {
      const existing = await tx.get(codeRef);
      if (existing.exists()) {
        throw new Error('این کد هدیه قبلاً ثبت شده است.');
      }
      tx.set(codeRef, {
        code: normalized,
        amount,
        maxUses,
        usedCount: 0,
        expiresAt: expiresAtTs,
        enabled: input.enabled,
        createdAt: now,
        updatedAt: now,
        createdBy: adminUid,
      });
    }),
    GAME_CONFIG.authTimeoutMs + 2000,
    'admin-code-create-tx',
  );

  return {
    code: normalized,
    amount,
    maxUses,
    usedCount: 0,
    expiresAtMs: input.expiresAtMs,
    enabled: input.enabled,
    createdAt: now,
    updatedAt: now,
    createdBy: adminUid,
  };
}

export async function updatePromoCodeAsAdmin(
  code: string,
  input: Omit<SavePromoCodeInput, 'code'>,
): Promise<{
  amount: number;
  maxUses: number | null;
  expiresAtMs: number | null;
  enabled: boolean;
  updatedAt: number;
}> {
  const amount = Math.floor(Number(input.amount) || 0);
  if (amount < 1 || amount > 10000000) {
    throw new Error('مقدار پوکه باید بین ۱ تا ۱۰٬۰۰۰٬۰۰۰ باشد.');
  }
  const maxUses = input.maxUses === null ? null : Math.floor(Number(input.maxUses) || 0);
  if (maxUses !== null && (maxUses < 1 || maxUses > 10000000)) {
    throw new Error('حداکثر تعداد کاربر باید حداقل ۱ باشد.');
  }

  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'admin-code-update-db'),
    import('firebase/firestore'),
  ]);
  const codeRef = fsMod.doc(db, 'promoCodes', code);
  const now = Date.now();
  const expiresAtTs =
    input.expiresAtMs && Number.isFinite(input.expiresAtMs)
      ? fsMod.Timestamp.fromMillis(input.expiresAtMs)
      : null;

  await withTimeout(
    fsMod.updateDoc(codeRef, {
      amount,
      maxUses,
      expiresAt: expiresAtTs,
      enabled: input.enabled,
      updatedAt: now,
    }),
    GAME_CONFIG.authTimeoutMs,
    'admin-code-update',
  );

  return {
    amount,
    maxUses,
    expiresAtMs: input.expiresAtMs,
    enabled: input.enabled,
    updatedAt: now,
  };
}

export async function togglePromoCodeEnabledAsAdmin(code: string, enabled: boolean): Promise<number> {
  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'admin-code-toggle-db'),
    import('firebase/firestore'),
  ]);
  const now = Date.now();
  await withTimeout(
    fsMod.updateDoc(fsMod.doc(db, 'promoCodes', code), {
      enabled,
      updatedAt: now,
    }),
    GAME_CONFIG.authTimeoutMs,
    'admin-code-toggle',
  );
  return now;
}

export async function deletePromoCodeAsAdmin(code: string): Promise<void> {
  const [db, fsMod] = await Promise.all([
    withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'admin-code-delete-db'),
    import('firebase/firestore'),
  ]);
  await withTimeout(
    fsMod.deleteDoc(fsMod.doc(db, 'promoCodes', code)),
    GAME_CONFIG.authTimeoutMs,
    'admin-code-delete',
  );
}
