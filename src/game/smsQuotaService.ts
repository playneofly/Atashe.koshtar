import { getFirebaseDb } from './firebase';
import { doc, getDoc, onSnapshot, runTransaction } from 'firebase/firestore';
import {
  CfApiError,
  cfConsumeSmsQuota,
  cfGetSmsQuota,
  cfRefundSmsQuota,
  isCfApiHost,
} from './cfApi';

export const SMS_DAILY_LIMIT = 10;

export function getTodaySmsQuotaKey(): string {
  const d = new Date();
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getQuotaRef(db: Awaited<ReturnType<typeof getFirebaseDb>>, dayKey = getTodaySmsQuotaKey()) {
  return doc(db, 'system_quotas', `sms_${dayKey}`);
}

function getFirestoreErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  return '';
}

export async function getRemainingSmsQuota(): Promise<number> {
  if (isCfApiHost()) {
    try {
      const res = await cfGetSmsQuota();
      return typeof res.remaining === 'number' && Number.isFinite(res.remaining)
        ? Math.max(0, Math.floor(res.remaining))
        : SMS_DAILY_LIMIT;
    } catch {
      return SMS_DAILY_LIMIT;
    }
  }
  try {
    const db = await getFirebaseDb();
    const snap = await getDoc(getQuotaRef(db));
    if (!snap.exists()) {
      return SMS_DAILY_LIMIT;
    }
    const data = snap.data();
    const used = typeof data.used === 'number' && Number.isFinite(data.used) ? Math.max(0, Math.floor(data.used)) : 0;
    return Math.max(0, SMS_DAILY_LIMIT - used);
  } catch {
    return SMS_DAILY_LIMIT;
  }
}

export function subscribeRemainingSmsQuota(
  onChange: (remaining: number) => void,
): () => void {
  if (isCfApiHost()) {
    let disposed = false;
    const poll = () => {
      void cfGetSmsQuota()
        .then((res) => {
          if (disposed) return;
          if (typeof res.remaining === 'number' && Number.isFinite(res.remaining)) {
            onChange(Math.max(0, Math.floor(res.remaining)));
          }
        })
        .catch(() => {
          // Ignore transient polling errors; caller keeps last known value
        });
    };
    poll();
    const timer = typeof window !== 'undefined' ? window.setInterval(poll, 60_000) : null;
    return () => {
      disposed = true;
      if (timer !== null && typeof window !== 'undefined') {
        window.clearInterval(timer);
      }
    };
  }

  let disposed = false;
  let unsub: (() => void) | null = null;

  void getFirebaseDb()
    .then((db) => {
      if (disposed) return;
      const ref = getQuotaRef(db);
      unsub = onSnapshot(
        ref,
        (snap) => {
          if (disposed) return;
          if (!snap.exists()) {
            onChange(SMS_DAILY_LIMIT);
            return;
          }
          const data = snap.data();
          const used =
            typeof data.used === 'number' && Number.isFinite(data.used)
              ? Math.max(0, Math.floor(data.used))
              : 0;
          onChange(Math.max(0, SMS_DAILY_LIMIT - used));
        },
        () => {
          // Ignore transient listener errors; caller keeps last known value
        },
      );
    })
    .catch(() => {
      // Ignore init errors; caller keeps last known value
    });

  return () => {
    disposed = true;
    if (unsub) {
      unsub();
      unsub = null;
    }
  };
}

export interface ConsumeSmsQuotaResult {
  allowed: boolean;
  /** Remaining slots when known (null if backend could not be reached/permitted). */
  remaining: number | null;
  error?: 'quota_exhausted' | 'permission_denied' | 'network_error' | 'unavailable';
  messageFa?: string;
}

/**
 * Atomically checks and reserves one SMS slot from the central daily quota
 * (Cloudflare D1 /api/quota/sms/consume on CF hosts, or Firestore fallback).
 */
export async function consumeSmsQuotaDetailed(): Promise<ConsumeSmsQuotaResult> {
  if (isCfApiHost()) {
    try {
      const res = await cfConsumeSmsQuota();
      if (!res.allowed) {
        return {
          allowed: false,
          remaining: typeof res.remaining === 'number' ? Math.max(0, Math.floor(res.remaining)) : 0,
          error: res.error === 'quota_exhausted' ? 'quota_exhausted' : 'unavailable',
          messageFa: res.messageFa,
        };
      }
      return {
        allowed: true,
        remaining: typeof res.remaining === 'number' ? Math.max(0, Math.floor(res.remaining)) : 0,
      };
    } catch (err) {
      if (err instanceof CfApiError) {
        if (err.code === 'quota_exhausted') {
          return {
            allowed: false,
            remaining: 0,
            error: 'quota_exhausted',
            messageFa: err.messageFa,
          };
        }
        if (err.status === 429 || err.code === 'rate_limited') {
          return {
            allowed: false,
            remaining: null,
            error: 'unavailable',
            messageFa: err.messageFa || 'تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.',
          };
        }
        if (err.code === 'network_error' || err.code === 'timeout') {
          return {
            allowed: false,
            remaining: null,
            error: 'network_error',
            messageFa: err.messageFa,
          };
        }
        return {
          allowed: false,
          remaining: null,
          error: 'unavailable',
          messageFa: err.messageFa,
        };
      }
      return {
        allowed: false,
        remaining: null,
        error: 'unavailable',
        messageFa: 'خطا در بررسی سهمیه پیامک روزانه. لطفاً دوباره تلاش کنید.',
      };
    }
  }

  try {
    const db = await getFirebaseDb();
    const today = getTodaySmsQuotaKey();
    const ref = getQuotaRef(db, today);
    let result: ConsumeSmsQuotaResult = { allowed: false, remaining: 0, error: 'quota_exhausted' };

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      let used = 0;
      if (snap.exists()) {
        const rawUsed = snap.data().used;
        used = typeof rawUsed === 'number' && Number.isFinite(rawUsed) ? Math.max(0, Math.floor(rawUsed)) : 0;
      }
      if (used >= SMS_DAILY_LIMIT) {
        result = { allowed: false, remaining: 0, error: 'quota_exhausted' };
        return;
      }
      const nextUsed = used + 1;
      tx.set(ref, { used: nextUsed, date: today });
      result = { allowed: true, remaining: Math.max(0, SMS_DAILY_LIMIT - nextUsed) };
    });

    return result;
  } catch (err) {
    console.warn('SMS quota transaction failed:', err);
    const code = getFirestoreErrorCode(err);
    if (code === 'permission-denied' || code.includes('permission-denied')) {
      return {
        allowed: false,
        remaining: null,
        error: 'permission_denied',
        messageFa: 'خطای دسترسی به سهمیه پیامک؛ قوانین Firestore (بخش system_quotas) را بررسی و Publish کنید.',
      };
    }
    if (code === 'unavailable' || code === 'deadline-exceeded' || code === 'failed-precondition') {
      return {
        allowed: false,
        remaining: null,
        error: 'network_error',
        messageFa: 'خطای اتصال هنگام بررسی سهمیه پیامک. لطفاً اینترنت خود را بررسی کنید و دوباره تلاش کنید.',
      };
    }
    return {
      allowed: false,
      remaining: null,
      error: 'unavailable',
      messageFa: 'خطا در بررسی سهمیه پیامک روزانه. لطفاً دوباره تلاش کنید.',
    };
  }
}

export async function consumeSmsQuota(): Promise<boolean> {
  const res = await consumeSmsQuotaDetailed();
  return res.allowed;
}

/**
 * Refunds one reserved SMS slot if sending fails.
 */
export async function refundSmsQuota(): Promise<void> {
  if (isCfApiHost()) {
    await cfRefundSmsQuota().catch(() => {
      // Best-effort refund only
    });
    return;
  }

  try {
    const db = await getFirebaseDb();
    const today = getTodaySmsQuotaKey();
    const ref = getQuotaRef(db, today);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const rawUsed = snap.data().used;
      const used = typeof rawUsed === 'number' && Number.isFinite(rawUsed) ? Math.max(0, Math.floor(rawUsed)) : 0;
      if (used <= 0) return;
      tx.set(ref, { used: used - 1, date: today });
    });
  } catch {
    // Best-effort refund only
  }
}
