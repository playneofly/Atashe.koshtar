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
let activeRecaptchaVerifier: RecaptchaVerifier | null = null;
let activeRecaptchaContainerId: string | null = null;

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

export async function ensureAuthPersistence(): Promise<void> {
  await getFirebaseAuth();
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

export function clearPhoneRecaptcha(): void {
  if (activeRecaptchaVerifier) {
    try {
      activeRecaptchaVerifier.clear();
    } catch {
      // ignore clear errors if DOM node already removed
    }
    activeRecaptchaVerifier = null;
  }
  if (activeRecaptchaContainerId && typeof document !== 'undefined') {
    const container = document.getElementById(activeRecaptchaContainerId);
    if (container) {
      container.innerHTML = '';
    }
  }
  activeRecaptchaContainerId = null;
}

async function createFreshRecaptchaVerifier(
  auth: Auth,
  authMod: typeof import('firebase/auth'),
  containerId: string,
): Promise<RecaptchaVerifier> {
  clearPhoneRecaptcha();
  const container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
  if (!container) {
    const err = new Error(`reCAPTCHA container #${containerId} not found`) as Error & { code?: string };
    err.code = 'auth/missing-client-identifier';
    throw err;
  }
  container.innerHTML = '';
  const verifier = new authMod.RecaptchaVerifier(auth, containerId, { size: 'invisible' });
  activeRecaptchaVerifier = verifier;
  activeRecaptchaContainerId = containerId;
  await verifier.render();
  return verifier;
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

export async function sendPhoneSignInCode(
  phoneNumber: string,
  containerId: string,
): Promise<ConfirmationResult> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  try {
    const appVerifier = await createFreshRecaptchaVerifier(auth, authMod, containerId);
    return await authMod.signInWithPhoneNumber(auth, phoneNumber, appVerifier);
  } catch (err) {
    console.error('[PhoneAuth] sendPhoneSignInCode failed:', err);
    clearPhoneRecaptcha();
    throw err;
  }
}

export async function subscribeAuthState(cb: (user: User | null) => void): Promise<() => void> {
  cfAuthListeners.add(cb);

  if (isCfApiHost() && hasCfSessionToken()) {
    void cfMe()
      .then((res) => {
        if (!cfAuthListeners.has(cb)) return;
        cb(toCompatFirebaseUser(res.user));
      })
      .catch((err) => {
        if (!cfAuthListeners.has(cb)) return;
        if (err instanceof CfApiError && err.status === 401) {
          setCfSessionToken(null);
          cb(null);
        }
        // On network/timeout errors, preserve existing session token and avoid forced sign-out
      });
    return () => {
      cfAuthListeners.delete(cb);
    };
  }

  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  const unsub = authMod.onAuthStateChanged(auth, cb);
  return () => {
    cfAuthListeners.delete(cb);
    unsub();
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

export async function linkPhoneAccount(phoneNumber: string, containerId: string): Promise<ConfirmationResult> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  if (!auth.currentUser) {
    throw new Error('کاربر وارد نشده است');
  }
  try {
    const appVerifier = await createFreshRecaptchaVerifier(auth, authMod, containerId);
    return await authMod.linkWithPhoneNumber(auth.currentUser, phoneNumber, appVerifier);
  } catch (err) {
    console.error('[PhoneAuth] linkPhoneAccount failed:', err);
    clearPhoneRecaptcha();
    throw err;
  }
}

export async function unlinkAccount(providerId: string): Promise<User> {
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  if (!auth.currentUser) {
    throw new Error('کاربر وارد نشده است');
  }
  return authMod.unlink(auth.currentUser, providerId);
}
