import { withTimeout } from './authHelpers';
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
    const rawExp = (d.subExpiresAt ?? d.expiresAt) as { toMillis?: () => number } | number | null | undefined;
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
    };
  }

  const COST = 350000;
  if (params.currentCoins < COST) {
    return {
      ok: false,
      nextCoins: params.currentCoins,
      newExpiresAtMs: 0,
      messageFa: `موجودی پوکه شما کافی نیست! (نیاز به ${COST.toLocaleString('en-US')} پوکه)`,
    };
  }

  // 12-second overall timeout wrapping dynamic imports, network, and transaction
  const OVERALL_TIMEOUT_MS = 12000;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('مهلت اتصال به سرور (۱۲ ثانیه) به پایان رسید. لطفاً اتصال اینترنت خود را بررسی کنید.'));
    }, OVERALL_TIMEOUT_MS);
  });

  const purchaseWorker = async (): Promise<PurchaseSubscriptionResult> => {
    const [db, fsMod] = await Promise.all([
      withTimeout(getFirebaseDb(), 6000, 'db-init-buy-sub'),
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
          throw new Error('حساب شما مسدود شده است.');
        }
        if (!userSnap.exists()) {
          throw new Error('اطلاعات حساب روی سرور یافت نشد.');
        }

        const userData = userSnap.data() as Record<string, unknown>;
        const currentCoins = Math.max(0, Math.floor(Number(userData.coins) || 0));
        if (currentCoins < COST) {
          throw new Error('موجودی پوکه برای خرید اشتراک کافی نیست.');
        }

        const nextCoins = currentCoins - COST;
        const now = Date.now();
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

        let baseExpiry = now;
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
            baseExpiry = existingExp;
          }
        }

        const newExpiresAtMs = baseExpiry + thirtyDaysMs;
        const expiresAtTimestamp = fsMod.Timestamp.fromMillis(newExpiresAtMs);

        tx.update(userRef, {
          coins: nextCoins,
          updatedAt: now,
          lastSeenAt: now,
        });

        // Separate admin verified badge from subscription fire tick
        const docPayload: Record<string, unknown> = {
          uid: params.user.uid,
          subExpiresAt: expiresAtTimestamp,
          subSubscribedAt: now,
          updatedAt: now,
        };

        // Preserve admin verified status if set
        if (existingData && existingData.verified === true) {
          docPayload.verified = true;
          if (existingData.verifiedAt !== undefined) docPayload.verifiedAt = existingData.verifiedAt;
          if (existingData.verifiedBy !== undefined) docPayload.verifiedBy = existingData.verifiedBy;
        }

        tx.set(verifiedRef, docPayload, { merge: true });

        return { nextCoins, newExpiresAtMs };
      }),
      8000,
      'buy-sub-tx',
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
    const rawMsg = err instanceof Error ? err.message : 'خطای ناشناخته در خرید اشتراک.';
    let faMsg = rawMsg;
    if (rawMsg.includes('permission-denied') || rawMsg.includes('PERMISSION_DENIED')) {
      faMsg = 'خطای دسترسی سرور: قوانین امنیتی یا کسر پوکه تأیید نشد.';
    } else if (rawMsg.includes('unavailable') || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('network')) {
      faMsg = 'سرور در دسترس نیست یا اتصال اینترنت با وقفه مواجه شد.';
    }
    return {
      ok: false,
      nextCoins: params.currentCoins,
      newExpiresAtMs: 0,
      messageFa: faMsg,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
