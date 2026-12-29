import type { Auth, ConfirmationResult, GoogleAuthProvider, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import {
  AppAuthUser,
  AuthProviderKind,
  detectInAppBrowser,
  mapFirebaseAuthErrorFa,
  withTimeout,
} from './authHelpers';
import { ensureCloudflareProxyReady, isCloudflareProxyActive } from './cfProxy';
import { GAME_CONFIG } from './config';

export const firebaseConfig = GAME_CONFIG.firebase;

let appPromise: Promise<import('firebase/app').FirebaseApp> | null = null;
let authPromise: Promise<Auth> | null = null;
let dbPromise: Promise<Firestore> | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;
let persistencePromise: Promise<void> | null = null;

async function getFirebaseApp() {
  if (!appPromise) {
    appPromise = (async () => {
      await ensureCloudflareProxyReady().catch(() => false);
      const mod = await import('firebase/app');
      return mod.getApps().length > 0 ? mod.getApps()[0] : mod.initializeApp(firebaseConfig);
    })();
  }
  return appPromise;
}

export async function getFirebaseAuth(): Promise<Auth> {
  if (!authPromise) {
    authPromise = (async () => {
      const [app, authMod] = await Promise.all([getFirebaseApp(), import('firebase/auth')]);
      const auth = authMod.getAuth(app);
      if (!persistencePromise) {
        persistencePromise = withTimeout(
          authMod.setPersistence(auth, authMod.browserLocalPersistence),
          2000,
          'auth-persistence',
        ).catch((err) => {
          console.warn('Auth persistence setup warning:', err);
        });
      }
      await persistencePromise;
      return auth;
    })();
  }
  return authPromise;
}

export async function getFirebaseDb(): Promise<Firestore> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const [app, fsMod] = await Promise.all([getFirebaseApp(), import('firebase/firestore')]);
      try {
        return fsMod.initializeFirestore(
          app,
          isCloudflareProxyActive()
            ? { experimentalForceLongPolling: true }
            : { experimentalAutoDetectLongPolling: true },
        );
      } catch {
        return fsMod.getFirestore(app);
      }
    })();
  }
  return dbPromise;
}

export async function ensureAuthPersistence(): Promise<void> {
  await getFirebaseAuth();
}

export function detectUserProvider(user: User, fallback: AuthProviderKind = 'email'): AuthProviderKind {
  const providers = user.providerData?.map((p) => p?.providerId) ?? [];
  if (providers.includes('google.com')) return 'google';
  if (providers.includes('password')) return 'email';
  return fallback;
}

export function toAppAuthUser(user: User, fallbackProvider: AuthProviderKind = 'email'): AppAuthUser {
  const provider = detectUserProvider(user, fallbackProvider);
  const emailName = user.email ? user.email.split('@')[0] : '';
  return {
    uid: user.uid,
    displayName: user.displayName?.trim() || emailName || 'بازیکن',
    email: user.email ?? null,
    photoURL: user.photoURL ?? null,
    provider,
  };
}

async function isEmailRegisteredWithGoogle(auth: Auth, email: string): Promise<boolean> {
  try {
    const authMod = await import('firebase/auth');
    const methods = await withTimeout(
      authMod.fetchSignInMethodsForEmail(auth, email.trim()),
      3000,
      'fetch-signin-methods',
    );
    return Array.isArray(methods) && methods.includes('google.com') && !methods.includes('password');
  } catch {
    // Email enumeration protection or network error -> return false safely
    return false;
  }
}

export interface AuthActionError {
  code?: string;
  isGoogleEmail?: boolean;
  original?: unknown;
}

function makeAuthError(err: unknown, isGoogleEmail: boolean): AuthActionError {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  return { code, isGoogleEmail, original: err };
}

export async function signInWithGoogle(): Promise<User | null> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  if (!googleProviderInstance) {
    googleProviderInstance = new authMod.GoogleAuthProvider();
    googleProviderInstance.setCustomParameters({ prompt: 'select_account' });
  }
  try {
    const credential = await authMod.signInWithPopup(auth, googleProviderInstance);
    return credential.user;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    if (code === 'auth/popup-blocked') {
      await authMod.signInWithRedirect(auth, googleProviderInstance);
      return null;
    }
    throw err;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim();
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  try {
    const cred = await withTimeout(
      authMod.signInWithEmailAndPassword(auth, cleanEmail, password),
      GAME_CONFIG.authTimeoutMs + 4000,
      'email-signin',
    );
    return cred.user;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      const googleOnly = await isEmailRegisteredWithGoogle(auth, cleanEmail);
      if (googleOnly) {
        throw makeAuthError(err, true);
      }
    }
    throw err;
  }
}

export async function createAccountWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<User> {
  const cleanName = name.trim();
  const cleanEmail = email.trim();
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  try {
    const cred = await withTimeout(
      authMod.createUserWithEmailAndPassword(auth, cleanEmail, password),
      GAME_CONFIG.authTimeoutMs + 4000,
      'email-signup',
    );
    if (cleanName) {
      await withTimeout(
        authMod.updateProfile(cred.user, { displayName: cleanName }),
        4000,
        'update-profile',
      ).catch(() => {});
    }
    return cred.user;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';
    if (code === 'auth/email-already-in-use') {
      const googleOnly = await isEmailRegisteredWithGoogle(auth, cleanEmail);
      if (googleOnly) {
        throw makeAuthError(err, true);
      }
    }
    throw err;
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim();
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  await withTimeout(
    authMod.sendPasswordResetEmail(auth, cleanEmail),
    GAME_CONFIG.authTimeoutMs + 4000,
    'password-reset',
  );
}

export function isCloudflareHost(): boolean {
  if (typeof window === 'undefined' || typeof location === 'undefined') return false;
  const host = location.hostname.toLowerCase();
  return host.endsWith('.pages.dev') || host.includes('cloudflare');
}

export async function subscribeAuthState(cb: (user: User | null) => void): Promise<() => void> {
  if (isCloudflareHost()) {
    cb(null);
    return () => {};
  }
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  return authMod.onAuthStateChanged(auth, cb);
}

export async function logoutUser(): Promise<void> {
  try {
    const [auth, authMod] = await Promise.all([
      withTimeout(getFirebaseAuth(), 2500, 'auth-init-logout'),
      import('firebase/auth'),
    ]);
    await withTimeout(authMod.signOut(auth), 3000, 'signout');
  } catch (err) {
    console.warn('Logout network warning (local session already cleared):', err);
  }
}

export { detectInAppBrowser, mapFirebaseAuthErrorFa };
export type { AppAuthUser, AuthProviderKind, ConfirmationResult, User };

export async function linkGoogleAccount(): Promise<User> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  const provider = new authMod.GoogleAuthProvider();
  if (auth.currentUser) {
    const cred = await authMod.linkWithPopup(auth.currentUser, provider);
    return cred.user;
  }
  throw new Error('کاربر وارد نشده است');
}

let phoneRecaptchaVerifier: import('firebase/auth').RecaptchaVerifier | null = null;

export function clearPhoneRecaptcha(): void {
  if (phoneRecaptchaVerifier) {
    try {
      phoneRecaptchaVerifier.clear();
    } catch {
      // ignore widget clear error
    }
    phoneRecaptchaVerifier = null;
  }
}

export async function sendPhoneSignInCode(
  phoneNumber: string,
  containerId: string,
): Promise<import('firebase/auth').ConfirmationResult> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  clearPhoneRecaptcha();
  phoneRecaptchaVerifier = new authMod.RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
  return authMod.signInWithPhoneNumber(auth, phoneNumber, phoneRecaptchaVerifier);
}

export async function linkPhoneAccount(
  phoneNumber: string,
  containerId: string,
): Promise<import('firebase/auth').ConfirmationResult> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  if (!auth.currentUser) {
    throw new Error('کاربر وارد نشده است');
  }
  clearPhoneRecaptcha();
  phoneRecaptchaVerifier = new authMod.RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
  return authMod.linkWithPhoneNumber(auth.currentUser, phoneNumber, phoneRecaptchaVerifier);
}

export async function unlinkAccount(providerId: string): Promise<User> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  if (!auth.currentUser) {
    throw new Error('کاربر وارد نشده است');
  }
  return authMod.unlink(auth.currentUser, providerId);
}

