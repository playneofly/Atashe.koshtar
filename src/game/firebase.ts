import { getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { getFirestore } from 'firebase/firestore';
import { GAME_CONFIG } from './config';

export const firebaseConfig = GAME_CONFIG.firebase;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const rtdb = getDatabase(app, firebaseConfig.databaseURL);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let persistencePromise: Promise<void> | null = null;

export function ensureAuthPersistence(): Promise<void> {
  if (!persistencePromise) {
    persistencePromise = setPersistence(auth, browserLocalPersistence).catch((err) => {
      console.warn('Auth persistence setup warning:', err);
    });
  }
  return persistencePromise;
}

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

export function mapFirebaseAuthErrorFa(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'پنجره ورود گوگل توسط مرورگر مسدود شد. لطفاً اجازه باز شدن پنجره (Popup) را فعال کنید و دوباره تلاش کنید.';
    case 'auth/popup-closed-by-user':
      return 'پنجره ورود گوگل بسته شد و ورود لغو گردید. برای ادامه دوباره تلاش کنید.';
    case 'auth/cancelled-popup-request':
      return 'درخواست قبلی ورود لغو شد. لطفاً دوباره روی دکمه «ورود با گوگل» بزنید.';
    case 'auth/network-request-failed':
      return 'اتصال به اینترنت برقرار نشد (تحریم یا کندی شبکه). لطفاً بدون نیاز به گوگل، در حالت آفلاین/مهمان بازی کنید.';
    case 'auth/unauthorized-domain':
      return 'این دامنه در تنظیمات Firebase Authentication مجاز نیست.';
    case 'auth/operation-not-allowed':
      return 'ورود با گوگل در تنظیمات فعال نیست.';
    case 'auth/account-exists-with-different-credential':
      return 'این ایمیل قبلاً با روش دیگری ثبت شده است.';
    case 'auth/user-disabled':
      return 'این حساب کاربری غیرفعال شده است.';
    case 'auth/too-many-requests':
      return 'تعداد تلاش‌ها زیاد بوده است. لطفاً چند لحظه صبر کنید.';
    case 'auth/internal-error':
      return 'خطای داخلی در سرویس گوگل. لطفاً اتصال اینترنت خود را بررسی کنید.';
    default:
      return code
        ? `خطا در ورود با گوگل (${code}). در صورت محدودیت شبکه، بازی به صورت محلی و آفلاین اجرا می‌شود.`
        : 'ورود با گوگل انجام نشد. اتصال اینترنت یا دسترسی به گوگل برقرار نیست.';
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  await ensureAuthPersistence();
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    return credential.user;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged };
export type { User };
