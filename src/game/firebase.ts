import type { Auth, ConfirmationResult, GoogleAuthProvider, RecaptchaVerifier, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import {
  AppAuthUser,
  AuthProviderKind,
  detectInAppBrowser,
  mapFirebaseAuthErrorFa,
  withTimeout,
} from './authHelpers';
import {
  CfApiError,
  cfLogin,
  cfLogout,
  cfMe,
  cfRegister,
  hasCfSessionToken,
  isCfApiHost,
  setCfSessionToken,
  startCfGoogleOAuth,
  type CfAuthUser,
} from './cfApi';
import { ensureCloudflareProxyReady, isCloudflareProxyActive } from './cfProxy';
import { GAME_CONFIG } from './config';

export const firebaseConfig = GAME_CONFIG.firebase;

let appPromise: Promise<import('firebase/app').FirebaseApp> | null = null;
let authPromise: Promise<Auth> | null = null;
let dbPromise: Promise<Firestore> | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;
let persistencePromise: Promise<void> | null = null;
let phoneRecaptchaVerifier: RecaptchaVerifier | null = null;

const cfAuthListeners = new Set<(user: User | null) => void>();

function notifyCfAuthListeners(user: User | null): void {
  for (const listener of cfAuthListeners) {
    try {
      listener(user);
    } catch {
      // ignore listener errors
    }
  }
}

function toCompatFirebaseUser(cfUser: CfAuthUser): User {
  const providerId =
    cfUser.provider === 'google'
      ? 'google.com'
      : cfUser.provider === 'phone'
        ? 'phone'
        : 'password';
  return {
    uid: cfUser.uid,
    email: cfUser.email,
    displayName: cfUser.displayName,
    photoURL: cfUser.photoURL,
    phoneNumber: null,
    emailVerified: Boolean(cfUser.isVerified),
    isAnonymous: false,
    providerData: [
      {
        providerId,
        uid: cfUser.email || cfUser.uid,
        displayName: cfUser.displayName,
        email: cfUser.email,
        phoneNumber: null,
        photoURL: cfUser.photoURL,
      },
    ],
  } as unknown as User;
}

function mapCfErrorToFirebaseCode(err: CfApiError): string {
  switch (err.code) {
    case 'invalid_credentials':
      return 'auth/invalid-credential';
    case 'email_exists':
      return 'auth/email-already-in-use';
    case 'weak_password':
      return 'auth/weak-password';
    case 'invalid_email':
      return 'auth/invalid-email';
    case 'user_banned':
      return 'auth/user-disabled';
    case 'rate_limited':
      return 'auth/too-many-requests';
    case 'network_error':
    case 'timeout':
      return 'auth/network-request-failed';
    default:
      return err.code;
  }
}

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

export function detectUserProvider(user: User, fallback: AuthProviderKind = 'email'): AuthProviderKind {
  const providers = user.providerData?.map((p) => p?.providerId) ?? [];
  if (providers.includes('google.com')) return 'google';
  if (providers.includes('password')) return 'email';
  if (providers.includes('phone')) return 'phone';
  return fallback;
}

export function toAppAuthUser(user: User, fallbackProvider: AuthProviderKind = 'email'): AppAuthUser {
  const provider = detectUserProvider(user, fallbackProvider);
  const emailName = user.email ? user.email.split('@')[0] : '';
  return {
    uid: user.uid,
    displayName: user.displayName?.trim() || emailName || user.phoneNumber || 'بازیکن',
    email: user.email ?? null,
    photoURL: user.photoURL ?? null,
    provider,
  };
}

export function isCloudflareHost(): boolean {
  return isCfApiHost();
}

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

export async function signInWithGoogle(): Promise<User | null> {
  if (isCfApiHost()) {
    // Direct Cloudflare Worker Google OAuth 2.0 (bypasses Firebase completely, works without VPN)
    startCfGoogleOAuth();
    return null;
  }
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  if (!googleProviderInstance) {
    googleProviderInstance = new authMod.GoogleAuthProvider();
    googleProviderInstance.setCustomParameters({ prompt: 'select_account' });
  }
  try {
    const res = await authMod.signInWithPopup(auth, googleProviderInstance);
    return res.user;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await authMod.signInWithRedirect(auth, googleProviderInstance);
      return null;
    }
    throw err;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim();
  if (isCfApiHost()) {
    try {
      const res = await cfLogin({ email: cleanEmail, password });
      const compat = toCompatFirebaseUser(res.user);
      notifyCfAuthListeners(compat);
      return compat;
    } catch (err) {
      if (err instanceof CfApiError) {
        throw { code: mapCfErrorToFirebaseCode(err), original: err };
      }
      throw err;
    }
  }
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  const cred = await withTimeout(
    authMod.signInWithEmailAndPassword(auth, cleanEmail, password),
    GAME_CONFIG.authTimeoutMs,
    'email-signin',
  );
  return cred.user;
}

export async function createAccountWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<User> {
  const cleanName = name.trim();
  const cleanEmail = email.trim();
  if (isCfApiHost()) {
    try {
      const res = await cfRegister({ email: cleanEmail, password, displayName: cleanName });
      const compat = toCompatFirebaseUser(res.user);
      notifyCfAuthListeners(compat);
      return compat;
    } catch (err) {
      if (err instanceof CfApiError) {
        throw { code: mapCfErrorToFirebaseCode(err), original: err };
      }
      throw err;
    }
  }
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  const cred = await withTimeout(
    authMod.createUserWithEmailAndPassword(auth, cleanEmail, password),
    GAME_CONFIG.authTimeoutMs,
    'email-signup',
  );
  if (cleanName) {
    await authMod.updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
  }
  return cred.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  await withTimeout(
    authMod.sendPasswordResetEmail(auth, email.trim()),
    GAME_CONFIG.authTimeoutMs,
    'password-reset',
  );
}

export async function sendPhoneSignInCode(
  phoneNumber: string,
  containerId: string,
): Promise<ConfirmationResult> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  clearPhoneRecaptcha();
  phoneRecaptchaVerifier = new authMod.RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
  return authMod.signInWithPhoneNumber(auth, phoneNumber, phoneRecaptchaVerifier);
}

export async function subscribeAuthState(cb: (user: User | null) => void): Promise<() => void> {
  cfAuthListeners.add(cb);
  let disposed = false;
  let fbUnsub: (() => void) | null = null;

  const attachFirebase = () => {
    if (disposed || fbUnsub) return;
    void Promise.all([getFirebaseAuth(), import('firebase/auth')])
      .then(([auth, authMod]) => {
        if (disposed) return;
        fbUnsub = authMod.onAuthStateChanged(auth, (fbUser) => {
          if (disposed) return;
          // Do not overwrite an active CF session with null from Firebase
          if (!fbUser && hasCfSessionToken()) return;
          cb(fbUser);
        });
      })
      .catch(() => {
        if (!disposed) cb(null);
      });
  };

  if (isCfApiHost()) {
    try {
      const res = await cfMe();
      if (!disposed && res?.user) {
        cb(toCompatFirebaseUser(res.user));
        // Still attach Firebase listener lazily only if needed? No — CF session is authoritative
        return () => {
          disposed = true;
          cfAuthListeners.delete(cb);
          fbUnsub?.();
        };
      }
    } catch (err) {
      if (err instanceof CfApiError && err.status === 401) {
        setCfSessionToken(null);
      }
    }
    // No valid CF session (cookie or token): fall back cleanly to Firebase onAuthStateChanged
    attachFirebase();
    return () => {
      disposed = true;
      cfAuthListeners.delete(cb);
      fbUnsub?.();
    };
  }

  attachFirebase();
  return () => {
    disposed = true;
    cfAuthListeners.delete(cb);
    fbUnsub?.();
  };
}

export async function logoutUser(): Promise<void> {
  if (isCfApiHost() || hasCfSessionToken()) {
    await cfLogout().catch(() => {
      setCfSessionToken(null);
    });
    notifyCfAuthListeners(null);
  }
  try {
    const [auth, authMod] = await Promise.all([
      withTimeout(getFirebaseAuth(), 2500, 'auth-init-logout'),
      import('firebase/auth'),
    ]);
    if (auth.currentUser) {
      await authMod.signOut(auth);
    }
  } catch {
    // ignore Firebase logout errors on CF-only hosts
  }
}

export { detectInAppBrowser, mapFirebaseAuthErrorFa };
export type { AppAuthUser, AuthProviderKind, ConfirmationResult, User };

export async function linkGoogleAccount(): Promise<User> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  if (!auth.currentUser) {
    throw new Error('کاربر وارد نشده است');
  }
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const res = await authMod.linkWithPopup(auth.currentUser, provider);
  return res.user;
}

export async function linkPhoneAccount(
  phoneNumber: string,
  containerId: string,
): Promise<ConfirmationResult> {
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
