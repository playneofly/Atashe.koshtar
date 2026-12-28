import assert from 'node:assert/strict';
import test from 'node:test';
import { rewriteFirebaseUrl } from './cfProxy';

const ORIGIN = 'https://atashe-koshtar.pages.dev';
const WS_ORIGIN = 'wss://atashe-koshtar.pages.dev';

test('rewriteFirebaseUrl routes Firebase Auth, Firestore, and RTDB traffic through Cloudflare same-origin proxy', () => {
  assert.equal(
    rewriteFirebaseUrl('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=abc', ORIGIN, WS_ORIGIN),
    'https://atashe-koshtar.pages.dev/__fb/id/v1/accounts:signInWithPassword?key=abc',
  );
  assert.equal(
    rewriteFirebaseUrl('https://securetoken.googleapis.com/v1/token?key=abc', ORIGIN, WS_ORIGIN),
    'https://atashe-koshtar.pages.dev/__fb/st/v1/token?key=abc',
  );
  assert.equal(
    rewriteFirebaseUrl('https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel?VER=8', ORIGIN, WS_ORIGIN),
    'https://atashe-koshtar.pages.dev/__fb/fs/google.firestore.v1.Firestore/Listen/channel?VER=8',
  );
  assert.equal(
    rewriteFirebaseUrl('https://atashekoshtar-default-rtdb.europe-west1.firebasedatabase.app/.lp?start=t', ORIGIN, WS_ORIGIN),
    'https://atashe-koshtar.pages.dev/__fb/rtdb/.lp?start=t',
  );
  assert.equal(
    rewriteFirebaseUrl('wss://atashekoshtar-default-rtdb.europe-west1.firebasedatabase.app/.ws?v=5&ns=atashekoshtar-default-rtdb', ORIGIN, WS_ORIGIN),
    'wss://atashe-koshtar.pages.dev/__fb/rtdb/.ws?v=5&ns=atashekoshtar-default-rtdb',
  );
  assert.equal(
    rewriteFirebaseUrl('https://atashekoshtar.firebaseapp.com/__/auth/iframe?apiKey=123', ORIGIN, WS_ORIGIN),
    'https://atashe-koshtar.pages.dev/__fb/auth/iframe?apiKey=123',
  );
});

test('rewriteFirebaseUrl routes dynamic RTDB shard hosts safely and leaves unrelated URLs untouched', () => {
  assert.equal(
    rewriteFirebaseUrl('wss://s-euw1b-nss-205.europe-west1.firebasedatabase.app/.ws?v=5&ls=xyz', ORIGIN, WS_ORIGIN),
    'wss://atashe-koshtar.pages.dev/__fb/rtdb-s/s-euw1b-nss-205.europe-west1.firebasedatabase.app/.ws?v=5&ls=xyz',
  );
  assert.equal(
    rewriteFirebaseUrl('https://s-euw1b-nss-205.europe-west1.firebasedatabase.app/.lp?start=t', ORIGIN, WS_ORIGIN),
    'https://atashe-koshtar.pages.dev/__fb/rtdb-s/s-euw1b-nss-205.europe-west1.firebasedatabase.app/.lp?start=t',
  );
  assert.equal(
    rewriteFirebaseUrl('https://example.com/api/ping', ORIGIN, WS_ORIGIN),
    'https://example.com/api/ping',
  );
});
