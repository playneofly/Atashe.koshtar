import assert from 'node:assert/strict';

interface TimestampLike {
  __type: 'timestamp';
  ms: number;
}

const ts = (ms: number): TimestampLike => ({ __type: 'timestamp', ms });
const isTimestamp = (v: unknown): v is TimestampLike =>
  typeof v === 'object' && v !== null && (v as TimestampLike).__type === 'timestamp' && typeof (v as TimestampLike).ms === 'number';

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_MS = 60 * 1000;
const COST = 350000;
const ADMIN_UID = 'AhCVIBTst1OvWS8IpZbQKaqfNz33';

function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function isValidUserDoc(data: Record<string, unknown>, userId: string): boolean {
  const required = ['uid', 'displayName', 'coins', 'updatedAt'];
  const allowed = new Set([
    'uid', 'displayName', 'photoURL', 'email', 'coins',
    'skins', 'loadout', 'stats', 'dailyMissions', 'missionDayKey',
    'createdAt', 'updatedAt', 'lastSeenAt', 'adminAdjustedAt',
  ]);
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.has(k))) return false;
  if (data.uid !== userId) return false;
  if (typeof data.displayName !== 'string' || data.displayName.length > 64) return false;
  if ('photoURL' in data && data.photoURL !== null && (typeof data.photoURL !== 'string' || data.photoURL.length > 1024)) return false;
  if ('email' in data && data.email !== null && (typeof data.email !== 'string' || data.email.length > 254)) return false;
  if (typeof data.coins !== 'number' || !Number.isInteger(data.coins) || data.coins < 0 || data.coins > 1000000000) return false;
  if ('createdAt' in data && (typeof data.createdAt !== 'number' || !Number.isInteger(data.createdAt) || data.createdAt < 0)) return false;
  if (typeof data.updatedAt !== 'number' || !Number.isInteger(data.updatedAt) || data.updatedAt < 0) return false;
  if ('lastSeenAt' in data && (typeof data.lastSeenAt !== 'number' || !Number.isInteger(data.lastSeenAt) || data.lastSeenAt < 0)) return false;
  if ('adminAdjustedAt' in data && (typeof data.adminAdjustedAt !== 'number' || !Number.isInteger(data.adminAdjustedAt) || data.adminAdjustedAt < 0)) return false;
  return true;
}

function isValidVerifiedDoc(data: Record<string, unknown>, userId: string): boolean {
  const required = ['uid', 'updatedAt'];
  const allowed = new Set(['uid', 'verified', 'verifiedAt', 'verifiedBy', 'subExpiresAt', 'subSubscribedAt', 'expiresAt', 'updatedAt']);
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.has(k))) return false;
  if (data.uid !== userId) return false;
  if ('verified' in data && typeof data.verified !== 'boolean') return false;
  if ('verifiedAt' in data && data.verifiedAt !== null && (typeof data.verifiedAt !== 'number' || !Number.isInteger(data.verifiedAt) || data.verifiedAt < 0)) return false;
  if ('verifiedBy' in data && data.verifiedBy !== null && (typeof data.verifiedBy !== 'string' || data.verifiedBy.length > 128)) return false;
  if ('subExpiresAt' in data && data.subExpiresAt !== null && !isTimestamp(data.subExpiresAt)) return false;
  if ('subSubscribedAt' in data && data.subSubscribedAt !== null && (typeof data.subSubscribedAt !== 'number' || !Number.isInteger(data.subSubscribedAt) || data.subSubscribedAt < 0)) return false;
  if ('expiresAt' in data && data.expiresAt !== null && !isTimestamp(data.expiresAt)) return false;
  if (typeof data.updatedAt !== 'number' || !Number.isInteger(data.updatedAt) || data.updatedAt < 0) return false;
  return true;
}

function getOr<T>(obj: Record<string, unknown>, key: string, fallback: T): unknown {
  return key in obj ? obj[key] : fallback;
}

interface RuleCtx {
  authUid: string | null;
  requestTimeMs: number;
  userId: string;
  banned?: boolean;
  userBefore: Record<string, unknown> | null;
  userAfter: Record<string, unknown> | null;
  verifiedBefore: Record<string, unknown> | null;
  verifiedWritePatch: Record<string, unknown>;
  merge?: boolean;
}

/**
 * Evaluates the exact transaction rules mirrored from /firestore.rules for
 * updating users/{userId} and creating/updating verified/{userId}.
 */
function canBuySubscription(ctx: RuleCtx): { allow: boolean; reason?: string } {
  const { authUid, requestTimeMs, userId, banned, userBefore, userAfter, verifiedBefore, verifiedWritePatch, merge } = ctx;
  if (!authUid) return { allow: false, reason: 'unauthenticated' };
  const isAdmin = authUid === ADMIN_UID;
  const isOwner = authUid === userId;

  // 1) Check users/{userId} update rule
  if (!userBefore || !userAfter) return { allow: false, reason: 'user-missing' };
  if (!isValidId(userId) || !isValidUserDoc(userAfter, userId)) return { allow: false, reason: 'invalid-user-doc' };
  if (!isAdmin) {
    if (!isOwner || banned) return { allow: false, reason: 'user-denied-or-banned' };
    if (userAfter.uid !== userBefore.uid) return { allow: false, reason: 'uid-changed' };
    if (getOr(userAfter, 'createdAt', 0) !== getOr(userBefore, 'createdAt', 0)) return { allow: false, reason: 'createdAt-changed' };
    if (getOr(userAfter, 'adminAdjustedAt', 0) !== getOr(userBefore, 'adminAdjustedAt', 0)) return { allow: false, reason: 'adminAdjustedAt-changed' };
  }

  // 2) Compute incoming verified/{userId} doc (Firestore merge semantics)
  const incoming: Record<string, unknown> =
    merge && verifiedBefore ? { ...verifiedBefore, ...verifiedWritePatch } : { ...verifiedWritePatch };

  if (!isValidId(userId) || !isValidVerifiedDoc(incoming, userId)) return { allow: false, reason: 'invalid-verified-doc' };
  if (isAdmin) return { allow: true };
  if (!isOwner) return { allow: false, reason: 'not-owner' };
  if (banned) return { allow: false, reason: 'banned' };

  if (!isTimestamp(incoming.subExpiresAt)) return { allow: false, reason: 'subExpiresAt-not-timestamp' };
  const beforeCoins = Number(userBefore.coins);
  const afterCoins = Number(userAfter.coins);
  if (beforeCoins < COST) return { allow: false, reason: 'insufficient-coins' };
  if (afterCoins !== beforeCoins - COST) return { allow: false, reason: 'wrong-coin-deduction' };

  if (getOr(incoming, 'verified', false) !== (verifiedBefore ? getOr(verifiedBefore, 'verified', false) : false)) {
    return { allow: false, reason: 'verified-changed' };
  }
  if (getOr(incoming, 'verifiedAt', null) !== (verifiedBefore ? getOr(verifiedBefore, 'verifiedAt', null) : null)) {
    return { allow: false, reason: 'verifiedAt-changed' };
  }
  if (getOr(incoming, 'verifiedBy', null) !== (verifiedBefore ? getOr(verifiedBefore, 'verifiedBy', null) : null)) {
    return { allow: false, reason: 'verifiedBy-changed' };
  }
  if (getOr(incoming, 'expiresAt', null) !== (verifiedBefore ? getOr(verifiedBefore, 'expiresAt', null) : null)) {
    return { allow: false, reason: 'expiresAt-changed' };
  }

  const nextExpMs = incoming.subExpiresAt.ms;
  const firstOrExpired =
    verifiedBefore === null ||
    !('subExpiresAt' in verifiedBefore) ||
    verifiedBefore.subExpiresAt === null ||
    !isTimestamp(verifiedBefore.subExpiresAt) ||
    requestTimeMs >= verifiedBefore.subExpiresAt.ms;

  if (!firstOrExpired) {
    return { allow: false, reason: 'subscription-already-active' };
  }
  if (nextExpMs < requestTimeMs + 29 * DAY_MS || nextExpMs > requestTimeMs + 30 * DAY_MS + 15 * MIN_MS) {
    return { allow: false, reason: 'first-expiry-out-of-range' };
  }
  return { allow: true };
}

// Run test cases
const now = Date.UTC(2026, 11, 29, 10, 0, 0);
const uid = 'player_abc_123';
const baseUser: Record<string, unknown> = {
  uid,
  displayName: 'علی',
  photoURL: null,
  email: 'ali@example.com',
  coins: 500000,
  skins: {},
  loadout: {},
  stats: {},
  createdAt: now - 10 * DAY_MS,
  updatedAt: now - 1000,
  lastSeenAt: now - 1000,
};
const userAfterOk = { ...baseUser, coins: 150000, updatedAt: now, lastSeenAt: now };
const validPatch = {
  uid,
  subExpiresAt: ts(now + 30 * DAY_MS),
  subSubscribedAt: now,
  updatedAt: now,
};

// 1. Brand-new verified doc
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: null, verifiedWritePatch: validPatch, merge: true,
  }).allow,
  true,
  'first purchase with no verified doc should pass',
);

// 2. Existing admin-verified doc (blue check)
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: { uid, verified: true, verifiedAt: now - 5 * DAY_MS, verifiedBy: ADMIN_UID, updatedAt: now - 5 * DAY_MS },
    verifiedWritePatch: validPatch, merge: true,
  }).allow,
  true,
  'admin-verified user buying subscription should pass and keep blue check',
);

// 3. Existing admin-verified doc with verifiedBy: null
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: { uid, verified: true, verifiedAt: null, verifiedBy: null, updatedAt: now - 5 * DAY_MS },
    verifiedWritePatch: validPatch, merge: true,
  }).allow,
  true,
  'admin-verified doc with null verifiedBy/verifiedAt should pass',
);

// 4. Existing legacy expiresAt doc
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: { uid, verified: true, expiresAt: ts(now + 10 * DAY_MS), updatedAt: now - 5 * DAY_MS },
    verifiedWritePatch: validPatch, merge: true,
  }).allow,
  true,
  'legacy expiresAt doc should pass without touching expiresAt',
);

// 5. Active subscription CANNOT be purchased again
const existingActiveExp = now + 12 * DAY_MS;
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: { uid, subExpiresAt: ts(existingActiveExp), subSubscribedAt: now - 18 * DAY_MS, updatedAt: now - 18 * DAY_MS },
    verifiedWritePatch: { ...validPatch, subExpiresAt: ts(existingActiveExp + 30 * DAY_MS) }, merge: true,
  }).allow,
  false,
  'buying while subscription is active must be rejected',
);
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: { uid, subExpiresAt: ts(existingActiveExp), subSubscribedAt: now - 18 * DAY_MS, updatedAt: now - 18 * DAY_MS },
    verifiedWritePatch: validPatch, merge: true,
  }).allow,
  false,
  'overwriting active subscription with now+30d must also be rejected',
);

// 6. Expired renewal starts from now + 30 days
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: { uid, subExpiresAt: ts(now - 2 * DAY_MS), subSubscribedAt: now - 32 * DAY_MS, updatedAt: now - 32 * DAY_MS },
    verifiedWritePatch: validPatch, merge: true,
  }).allow,
  true,
  'expired subscription renewal starts from request.time + 30d',
);

// 7. Reject banned user
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid, banned: true,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: null, verifiedWritePatch: validPatch, merge: true,
  }).allow,
  false,
  'banned user must be rejected',
);

// 8. Reject insufficient coins
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: { ...baseUser, coins: 349999 }, userAfter: { ...baseUser, coins: 0, updatedAt: now, lastSeenAt: now },
    verifiedBefore: null, verifiedWritePatch: validPatch, merge: true,
  }).allow,
  false,
  'insufficient coins must be rejected',
);

// 9. Reject wrong coin deduction
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: { ...baseUser, coins: 400000, updatedAt: now, lastSeenAt: now },
    verifiedBefore: null, verifiedWritePatch: validPatch, merge: true,
  }).allow,
  false,
  'wrong coin deduction must be rejected',
);

// 10. Reject forging verified: true
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: null, verifiedWritePatch: { ...validPatch, verified: true }, merge: true,
  }).allow,
  false,
  'forging verified badge must be rejected',
);

// 11. Reject expiry > 30d + 15m on first purchase
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: null, verifiedWritePatch: { ...validPatch, subExpiresAt: ts(now + 45 * DAY_MS) }, merge: true,
  }).allow,
  false,
  'expiry beyond 30d+15m must be rejected',
);

// 12. Reject client clock ahead by 20m (outside 15m tolerance) vs inside 10m tolerance
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: null, verifiedWritePatch: { ...validPatch, subExpiresAt: ts(now + 30 * DAY_MS + 10 * MIN_MS) }, merge: true,
  }).allow,
  true,
  'small clock skew (+10m) should pass',
);
assert.equal(
  canBuySubscription({
    authUid: uid, requestTimeMs: now, userId: uid,
    userBefore: baseUser, userAfter: userAfterOk,
    verifiedBefore: null, verifiedWritePatch: { ...validPatch, subExpiresAt: ts(now + 30 * DAY_MS + 20 * MIN_MS) }, merge: true,
  }).allow,
  false,
  'large future skew (+20m) should be rejected',
);

console.log('PASS: all 14 subscription firestore.rules tests passed.');
