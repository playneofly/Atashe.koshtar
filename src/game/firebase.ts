import { getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyA17dkfnPS2JBMoOO0H8fbzfbxySrhJ2yY',
  authDomain: 'atashekoshtar.firebaseapp.com',
  databaseURL: 'https://atashekoshtar-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'atashekoshtar',
  storageBucket: 'atashekoshtar.firebasestorage.app',
  messagingSenderId: '223558551078',
  appId: '1:223558551078:web:4ae1e43dc31116a40308e7',
};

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

/**
 * Detects common mobile in-app browsers/WebViews where Google OAuth popups fail.
 */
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

/**
 * Converts Firebase Auth error codes into clear Persian messages.
 */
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
      return 'اتصال اینترنت برقرار نشد. لطفاً اینترنت خود را بررسی کرده و دوباره تلاش کنید.';
    case 'auth/unauthorized-domain':
      return 'این دامنه در تنظیمات Firebase Authentication مجاز نیست. لطفاً دامنه سایت را در Authorized Domains پروژه atashekoshtar اضافه کنید.';
    case 'auth/operation-not-allowed':
      return 'ورود با گوگل در تنظیمات Firebase Console فعال نیست. لطفاً روش Google Sign-In را فعال کنید.';
    case 'auth/account-exists-with-different-credential':
      return 'این ایمیل قبلاً با روش دیگری ثبت شده است.';
    case 'auth/user-disabled':
      return 'این حساب کاربری غیرفعال شده است.';
    case 'auth/too-many-requests':
      return 'تعداد تلاش‌ها زیاد بوده است. لطفاً چند لحظه صبر کنید و دوباره امتحان کنید.';
    case 'auth/internal-error':
      return 'خطای داخلی در سرویس گوگل رخ داد. اگر داخل مرورگر برنامه هستید، لینک را در کروم (Chrome) باز کنید.';
    default:
      return code
        ? `خطا در ورود با گوگل (${code}). لطفاً دوباره تلاش کنید یا لینک را در مرورگر کروم باز کنید.`
        : 'ورود با گوگل انجام نشد. لطفاً دوباره تلاش کنید.';
  }
}

export async function signInWithGoogle(): Promise<User> {
  await ensureAuthPersistence();
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged };
export type { User };
