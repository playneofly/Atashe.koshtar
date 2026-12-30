import { withTimeout } from './authHelpers';
import {
  CfApiError,
  cfGetSubscriptionStatus,
  cfPurchaseSubscription,
  isCfUserUid,
} from './cfApi';
import { GAME_CONFIG } from './config';
import { getFirebaseDb } from './firebase';

export interface SubscriptionStatusInfo {
  isSubscribed: boolean;
  subExpiresAtMs: number | null;
  daysLeft: number;
}

export function calculateDaysLeft(expiresAtMs: number | null, nowMs = Date.now()): number {
  if (!expiresAtMs || !Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) return 0;
  return Math.ceil((expiresAtMs - nowMs) / (1000 * 60 * 60 * 24));
}

export async function readSubscriptionStatus(uid: string): Promise<SubscriptionStatusInfo> {
  if (isCfUserUid(uid)) {
    try {
      const res = await cfGetSubscriptionStatus();
      return {
        isSubscribed: res.isSubscribed === true,
        subExpiresAtMs: res.subExpiresAtMs ?? null,
        daysLeft: Math.max(0, Math.floor(Number(res.daysLeft) || 0)),
      };
    } catch {
      return { isSubscribed: false, subExpiresAtMs: null, daysLeft: 0 };
    }
  }

  try {
    const [db, fsMod] = await Promise.all([
      withTimeout(getFirebaseDb(), GAME_CONFIG.authTimeoutMs, 'db-init-sub-status'),
      import('firebase/firestore'),
    ]);
    const snap = await withTimeout(
      fsMod.getDoc(fsMod.doc(db, 'verified', uid)),
      GAME_CONFIG.authTimeoutMs,
      'sub-status-read',
    );
    if (!snap.exists()) {
      return { isSubscribed: false, subExpiresAtMs: null, daysLeft: 0 };
    }
    const d = snap.data() as Record<string, unknown>;
    const rawExp = d.subExpiresAt as { toMillis?: () => number } | number | null | undefined;
    let expiresAtMs: number | null = null;
    if (rawExp && typeof rawExp === 'object' && typeof rawExp.toMillis === 'function') {
      expiresAtMs = rawExp.toMillis();
    } else if (typeof rawExp === 'number' && Number.isFinite(rawExp)) {
      expiresAtMs = rawExp;
    }

    const now = Date.now();
    const active = expiresAtMs !== null && expiresAtMs > now;
    const daysLeft = active ? calculateDaysLeft(expiresAtMs, now) : 0;

    return {
      isSubscribed: active,
      subExpiresAtMs: active ? expiresAtMs : null,
      daysLeft,
    };
  } catch {
    return { isSubscribed: false, subExpiresAtMs: null, daysLeft: 0 };
  }
}

export interface PurchaseSubscriptionResult {
  ok: boolean;
  nextCoins: number;
  newExpiresAtMs: number;
  messageFa: string;
  errorCode?: string;
}

class PurchaseCodedError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = 'PurchaseCodedError';
  }
}

function extractErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  const raw = err instanceof Error ? err.message : '';
  if (raw.includes('PERMISSION_DENIED') || raw.includes('permission-denied')) return 'permission-denied';
  if (raw.includes('UNAVAILABLE') || raw.includes('unavailable')) return 'unavailable';
  if (raw.includes('ABORTED') || raw.includes('aborted')) return 'aborted';
  if (raw.includes('FAILED_PRECONDITION') || raw.includes('failed-precondition')) return 'failed-precondition';
  if (raw.includes('UNAUTHENTICATED') || raw.includes('unauthenticated')) return 'unauthenticated';
  if (raw.includes('timeout')) return 'deadline-exceeded';
  return 'unknown';
}

export async function purchaseAtashiVizhehSubscription(params: {
  user: { uid: string; provider: string };
  currentCoins: number;
}): Promise<PurchaseSubscriptionResult> {
  if (!params.user || params.user.provider === 'guest' || !params.user.uid) {
    return {
      ok: false,
      nextCoins: params.currentCoins,
      newExpiresAtMs: 0,
      messageFa: 'برای خرید اشتراک ویژه باید با حساب گوگل یا ایمیل وارد شوید.',
      errorCode: 'unauthenticated',
    };
  }

  const COST = 350000;
  if (params.currentCoins < COST) {
    return {
      ok: false,
      nextCoins: params.currentCoins,
      newExpiresAtMs: 0,
      messageFa: `موجودی پوکه شما کافی نیست! (نیاز به ${COST.toLocaleString('en-US')} پوکه)`,
      errorCode: 'insufficient-coins',
    };
  }

  if (isCfUserUid(params.user.uid)) {
    try {
      const res = await cfPurchaseSubscription();
      return {
        ok: true,
        nextCoins: Math.max(0, Math.floor(Number(res.nextCoins) || 0)),
        newExpiresAtMs: Number(res.newExpiresAtMs) || 0,
        messageFa: res.messageFa || 'اشتراک ۳۰ روزه «آتشی ویژه» با موفقیت فعال شد!',
      };
    } catch (err) {
      if (err instanceof CfApiError) {
        return {
          ok: false,
          nextCoins: params.currentCoins,
          newExpiresAtMs: 0,
          messageFa: err.messageFa,
          errorCode: err.code,
        };
      }
      return {
        ok: false,
        nextCoins: params.currentCoins,
        newExpiresAtMs: 0,
        messageFa: 'خطا در خرید اشتراک روی سرور. لطفاً دوباره تلاش کنید.',
        errorCode: 'unknown',
      };
    }
  }

  // 12-second overall timeout wrapping dynamic imports, network, and transaction
  const OVERALL_TIMEOUT_MS = 12000;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new PurchaseCodedError(
          'deadline-exceeded',
          'مهلت اتصال به سرور (۱۲ ثانیه) به پایان رسید. لطفاً اتصال اینترنت خود را بررسی کنید.',
        ),
      );
    }, OVERALL_TIMEOUT_MS);
  });

  const purchaseWorker = async (): Promise<PurchaseSubscriptionResult> => {
    const [db, fsMod] = await Promise.all([
      withTimeout(getFirebaseDb(), 6000, 'db-init-buy-sub-timeout'),
      import('firebase/firestore'),
    ]);

    const userRef = fsMod.doc(db, 'users', params.user.uid);
    const verifiedRef = fsMod.doc(db, 'verified', params.user.uid);
    const banRef = fsMod.doc(db, 'bans', params.user.uid);

    const res = await withTimeout(
      fsMod.runTransaction(db, async (tx) => {
        const [banSnap, userSnap, verifiedSnap] = await Promise.all([
          tx.get(banRef),
          tx.get(userRef),
          tx.get(verifiedRef),
        ]);

        if (banSnap.exists() && banSnap.data()?.banned === true) {
          throw new PurchaseCodedError('account-banned', 'حساب شما مسدود شده است.');
        }
        if (!userSnap.exists()) {
          throw new PurchaseCodedError('user-doc-missing', 'اطلاعات حساب روی سرور یافت نشد.');
        }

        const userData = userSnap.data() as Record<string, unknown>;
        const currentCoins = Math.max(0, Math.floor(Number(userData.coins) || 0));
        if (currentCoins < COST) {
          throw new PurchaseCodedError('insufficient-coins', 'موجودی پوکه روی سرور برای خرید اشتراک کافی نیست.');
        }

        const nextCoins = currentCoins - COST;
        const now = Date.now();
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

        const existingData = verifiedSnap.exists() ? (verifiedSnap.data() as Record<string, unknown>) : null;
        if (existingData) {
          const rawExp = existingData.subExpiresAt as
            | { toMillis?: () => number }
            | number
            | null
            | undefined;
          let existingExp = 0;
          if (rawExp && typeof rawExp === 'object' && typeof rawExp.toMillis === 'function') {
            existingExp = rawExp.toMillis();
          } else if (typeof rawExp === 'number' && Number.isFinite(rawExp)) {
            existingExp = rawExp;
          }
          if (existingExp > now) {
            const left = calculateDaysLeft(existingExp, now);
            throw new PurchaseCodedError(
              'already-active',
              `اشتراک شما فعال است (${left} روز مانده) و تا پایان دوره امکان خرید مجدد وجود ندارد.`,
            );
          }
        }

        const newExpiresAtMs = now + thirtyDaysMs;
        const expiresAtTimestamp = fsMod.Timestamp.fromMillis(newExpiresAtMs);

        tx.update(userRef, {
          coins: nextCoins,
          updatedAt: now,
          lastSeenAt: now,
        });

        // Separate admin verified badge (blue check) from subscription fire tick (subExpiresAt)
        const docPayload: Record<string, unknown> = {
          uid: params.user.uid,
          subExpiresAt: expiresAtTimestamp,
          subSubscribedAt: now,
          updatedAt: now,
        };

        // Merge keeps admin verified / verifiedAt / verifiedBy / legacy expiresAt intact
        tx.set(verifiedRef, docPayload, { merge: true });

        return { nextCoins, newExpiresAtMs };
      }),
      9000,
      'buy-sub-tx-timeout',
    );

    return {
      ok: true,
      nextCoins: res.nextCoins,
      newExpiresAtMs: res.newExpiresAtMs,
      messageFa: 'اشتراک ۳۰ روزه «آتشی ویژه» با موفقیت فعال شد!',
    };
  };

  try {
    return await Promise.race([purchaseWorker(), timeoutPromise]);
  } catch (err) {
    const errorCode = extractErrorCode(err);
    const rawMsg = err instanceof Error ? err.message : 'خطای ناشناخته در خرید اشتراک.';
    let faMsg = rawMsg;
    if (errorCode === 'permission-denied') {
      faMsg = 'خطای دسترسی سرور: قوانین Firestore تراکنش خرید اشتراک را رد کرد (ممکن است قوانین منتشر نشده باشند یا سند کاربر نامعتبر باشد).';
    } else if (errorCode === 'unavailable') {
      faMsg = 'سرور در دسترس نیست یا اتصال اینترنت قطع شده است.';
    } else if (errorCode === 'aborted') {
      faMsg = 'تراکنش به دلیل تداخل همزمان لغو شد. لطفاً دوباره تلاش کنید.';
    } else if (errorCode === 'failed-precondition') {
      faMsg = 'پیش‌شرط پایگاه داده برقرار نیست. صفحه را بازآوری کنید و دوباره امتحان کنید.';
    } else if (errorCode === 'unauthenticated') {
      faMsg = 'نشست کاربری شما منقضی شده است. دوباره وارد حساب شوید.';
    } else if (errorCode === 'deadline-exceeded') {
      faMsg = 'مهلت اتصال به سرور به پایان رسید. اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.';
    }
    return {
      ok: false,
      nextCoins: params.currentCoins,
      newExpiresAtMs: 0,
      messageFa: faMsg,
      errorCode,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
