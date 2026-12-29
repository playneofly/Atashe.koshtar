import { getFirebaseDb } from './firebase';
import { doc, getDoc, runTransaction } from 'firebase/firestore';

const DAILY_LIMIT = 10;

function getTodayKey(): string {
  const d = new Date();
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export async function getRemainingSmsQuota(): Promise<number> {
  try {
    const db = await getFirebaseDb();
    const today = getTodayKey();
    const ref = doc(db, 'system_quotas', `sms_${today}`);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return DAILY_LIMIT;
    }
    const data = snap.data();
    const used = typeof data.used === 'number' ? data.used : 0;
    return Math.max(0, DAILY_LIMIT - used);
  } catch {
    return DAILY_LIMIT;
  }
}

export async function consumeSmsQuota(): Promise<boolean> {
  try {
    const db = await getFirebaseDb();
    const today = getTodayKey();
    const ref = doc(db, 'system_quotas', `sms_${today}`);
    let success = false;
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      let used = 0;
      if (snap.exists()) {
        used = typeof snap.data().used === 'number' ? snap.data().used : 0;
      }
      if (used >= DAILY_LIMIT) {
        success = false;
        return;
      }
      tx.set(ref, { used: used + 1, date: today }, { merge: true });
      success = true;
    });
    return success;
  } catch {
    return true; // Fallback allow if offline
  }
}
