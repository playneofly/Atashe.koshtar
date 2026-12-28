export const ADMIN_UID: string = 'AhCVIBTst1OvWS8IpZbQKaqfNz33';

export function isConfiguredAdminUid(uid: string | null | undefined): boolean {
  return Boolean(uid) && ADMIN_UID !== 'ADMIN_UID' && uid === ADMIN_UID;
}

export const GAME_CONFIG = {
  appNameFa: 'میدان آتش',
  version: '1.0.0',
  adminUid: ADMIN_UID,
  firebase: {
    apiKey: 'AIzaSyA17dkfnPS2JBMoOO0H8fbzfbxySrhJ2yY',
    authDomain: 'atashekoshtar.firebaseapp.com',
    databaseURL: 'https://atashekoshtar-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'atashekoshtar',
    storageBucket: 'atashekoshtar.firebasestorage.app',
    messagingSenderId: '223558551078',
    appId: '1:223558551078:web:4ae1e43dc31116a40308e7',
  },
  authTimeoutMs: 6000, // 6s timeout so weak network or blocked Google never blocks gameplay
};
