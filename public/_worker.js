const FB_PROXY_ROUTES = [
  { prefix: '/__fb/id/', target: 'https://identitytoolkit.googleapis.com/' },
  { prefix: '/__fb/st/', target: 'https://securetoken.googleapis.com/' },
  { prefix: '/__fb/fs/', target: 'https://firestore.googleapis.com/' },
  { prefix: '/__fb/rtdb/', target: 'https://atashekoshtar-default-rtdb.europe-west1.firebasedatabase.app/' },
  { prefix: '/__fb/auth/', target: 'https://atashekoshtar.firebaseapp.com/__/auth/' },
];

const SESSION_COOKIE_NAME = 'ak_session';
const OAUTH_STATE_COOKIE_NAME = 'ak_oauth_state';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SESSION_TTL_SEC = 30 * 24 * 60 * 60;
const OAUTH_STATE_TTL_SEC = 600; // 10 minutes
const PBKDF2_ITERATIONS = 100000;
const SMS_DAILY_LIMIT = 10;
const textEncoder = new TextEncoder();

// ============================================================
// Server-Authoritative Economy Catalog (mirrors src/game/cosmetics.ts)
// ============================================================
const DEFAULT_OWNED_KNIVES = ['knife_tactical'];
const DEFAULT_OWNED_CHARS = ['char_classic'];

const KNIFE_PRICES = Object.freeze({
  knife_tactical: 0,
  knife_karambit: 900,
  knife_butterfly: 1200,
  knife_bayonet: 1000,
  knife_katana: 1500,
});

const CHARACTER_DEFS = Object.freeze({
  char_ronin: { price: 0, drawOnly: true, team: 'blue' },
  char_classic: { price: 0, drawOnly: false, team: 'red' },
  char_commando: { price: 800, drawOnly: false, team: 'blue' },
  char_shadow: { price: 1400, drawOnly: false, team: 'red' },
  char_cosmic: { price: 0, drawOnly: true, team: 'blue' },
});

const SHOP_SKIN_DEFS = Object.freeze({
  m4a4_crimson: { price: 900, targetId: 'm4a4', targetType: 'weapon' },
  awp_cobalt: { price: 650, targetId: 'awp', targetType: 'weapon' },
  knife_tactical_cobalt: { price: 450, targetId: 'knife_tactical', targetType: 'knife' },
  knife_butterfly_emerald: { price: 950, targetId: 'knife_butterfly', targetType: 'knife' },
  knife_bayonet_gold: { price: 1400, targetId: 'knife_bayonet', targetType: 'knife' },
  smoke_emerald: { price: 350, targetId: 'smoke', targetType: 'grenade' },
  flashbang_gold: { price: 550, targetId: 'flashbang', targetType: 'grenade' },
  p90_neon: { price: 750, targetId: 'p90', targetType: 'weapon' },
});

const SKIN_TARGETS = Object.freeze({
  awp_saturn: { targetType: 'weapon', targetId: 'awp' },
  usps_starlight: { targetType: 'weapon', targetId: 'usps' },
  knife_karambit_galaxy: { targetType: 'knife', targetId: 'knife_karambit' },
  skin_char_cosmic: { targetType: 'character', targetId: 'char_cosmic' },
  ak47_nebula: { targetType: 'weapon', targetId: 'ak47' },
  m4a1s_meteor: { targetType: 'weapon', targetId: 'm4a1s' },
  deagle_eclipse: { targetType: 'weapon', targetId: 'deagle' },
  glock18_emerald: { targetType: 'weapon', targetId: 'glock18' },
  mp7_aurora: { targetType: 'weapon', targetId: 'mp7' },
  he_nova: { targetType: 'grenade', targetId: 'he_grenade' },
  m4a1s_ember_dragon: { targetType: 'weapon', targetId: 'm4a1s' },
  deagle_phoenix: { targetType: 'weapon', targetId: 'deagle' },
  knife_katana_magma: { targetType: 'knife', targetId: 'knife_katana' },
  ak47_lava: { targetType: 'weapon', targetId: 'ak47' },
  skin_char_ronin: { targetType: 'character', targetId: 'char_ronin' },
  smoke_fire: { targetType: 'grenade', targetId: 'smoke' },
  mp7_ember: { targetType: 'weapon', targetId: 'mp7' },
  glock18_ember: { targetType: 'weapon', targetId: 'glock18' },
  charm_dragon: { targetType: 'weapon', targetId: 'ak47' },
  spray_flame: { targetType: 'grenade', targetId: 'he_grenade' },
  ...SHOP_SKIN_DEFS,
});

const GALAXY_DRAW_PRICES = [500, 800, 1200, 1600, 2200, 3000, 4000, 5500, 7500, 10000];
const GALAXY_DRAW_POOL = [
  { slotIndex: 0, skinId: 'awp_saturn', weight: 1 },
  { slotIndex: 1, skinId: 'usps_starlight', weight: 3 },
  { slotIndex: 2, skinId: 'knife_karambit_galaxy', weight: 4 },
  { slotIndex: 3, skinId: 'skin_char_cosmic', weight: 8 },
  { slotIndex: 4, skinId: 'ak47_nebula', weight: 10 },
  { slotIndex: 5, skinId: 'm4a1s_meteor', weight: 12 },
  { slotIndex: 6, skinId: 'deagle_eclipse', weight: 14 },
  { slotIndex: 7, skinId: 'glock18_emerald', weight: 18 },
  { slotIndex: 8, skinId: 'mp7_aurora', weight: 20 },
  { slotIndex: 9, skinId: 'he_nova', weight: 20 },
];

const EMBER_DRAGON_DRAW_PRICES = [500, 800, 1200, 1600, 2200, 3000, 4000, 5500, 7500, 10000];
const EMBER_DRAGON_DRAW_POOL = [
  { slotIndex: 0, skinId: 'm4a1s_ember_dragon', weight: 1 },
  { slotIndex: 1, skinId: 'deagle_phoenix', weight: 3 },
  { slotIndex: 2, skinId: 'knife_katana_magma', weight: 3 },
  { slotIndex: 3, skinId: 'ak47_lava', weight: 9 },
  { slotIndex: 4, skinId: 'skin_char_ronin', weight: 9 },
  { slotIndex: 5, skinId: 'smoke_fire', weight: 9 },
  { slotIndex: 6, skinId: 'mp7_ember', weight: 16.5 },
  { slotIndex: 7, skinId: 'glock18_ember', weight: 16.5 },
  { slotIndex: 8, skinId: 'charm_dragon', weight: 16.5 },
  { slotIndex: 9, skinId: 'spray_flame', weight: 16.5 },
];

const DAILY_MISSION_REWARDS = Object.freeze({
  d0_kills: 300,
  d0_headshots: 350,
  d0_rounds: 300,
  d0_melee_pistol: 400,
  d0_bomb: 450,
  d0_match: 600,
  d1_kills: 350,
  d1_headshots: 400,
  d1_rounds: 350,
  d1_melee_pistol: 450,
  d1_bomb: 500,
  d1_match: 600,
  d2_kills: 280,
  d2_headshots: 450,
  d2_rounds: 400,
  d2_melee_pistol: 300,
  d2_bomb: 450,
  d2_match: 750,
  vip_kills_18: 850,
  vip_headshots_6: 950,
  vip_rounds_6: 900,
  rep_kills_6: 360,
  rep_headshots_2: 380,
  rep_rounds_3: 340,
});

const SUBSCRIPTION_COST = 350000;
const SUBSCRIPTION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const MATCH_WIN_COINS = 2000;
const MATCH_REWARD_COOLDOWN_MS = 90 * 1000;
const MATCH_REWARD_DAILY_CAP = 25;

function getTehranDayKey(nowMs = Date.now()) {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = dtf.formatToParts(new Date(nowMs));
    const num = (type) => String(parts.find((p) => p.type === type)?.value || '00');
    return `${num('year').padStart(4, '0')}-${num('month').padStart(2, '0')}-${num('day').padStart(2, '0')}`;
  } catch {
    const shifted = new Date(nowMs + 3.5 * 3600 * 1000);
    return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`;
  }
}

function secureRandomFloat() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] / 4294967296;
}

function secureRandomInt(min, maxInclusive) {
  const span = Math.max(1, maxInclusive - min + 1);
  return min + Math.floor(secureRandomFloat() * span);
}

function normalizePromoCodeStr(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  return /^[A-Z0-9_-]{2,40}$/.test(cleaned) ? cleaned : '';
}

function uniqueStringList(arr, fallback) {
  if (!Array.isArray(arr)) return [...fallback];
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    if (typeof item === 'string' && item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function sanitizeServerCosmetics(serverRaw, clientRaw) {
  const srv = serverRaw && typeof serverRaw === 'object' ? serverRaw : {};
  const cli = clientRaw && typeof clientRaw === 'object' ? clientRaw : {};

  // Strictly preserve server-owned ownership & draw winner lists
  const ownedKnifeIds = uniqueStringList(
    ['knife_tactical', ...(Array.isArray(srv.ownedKnifeIds) ? srv.ownedKnifeIds : DEFAULT_OWNED_KNIVES)],
    DEFAULT_OWNED_KNIVES,
  );
  const ownedCharacterIds = uniqueStringList(
    ['char_classic', ...(Array.isArray(srv.ownedCharacterIds) ? srv.ownedCharacterIds : DEFAULT_OWNED_CHARS)],
    DEFAULT_OWNED_CHARS,
  );
  const ownedSkinIds = uniqueStringList(srv.ownedSkinIds, []);
  const luckyDrawWonIds = uniqueStringList(srv.luckyDrawWonIds, []);
  const luckyDraw2WonIds = uniqueStringList(srv.luckyDraw2WonIds, []);

  // Validate client-chosen equipped items against server-owned lists only
  const knifeCandidate = typeof cli.equippedKnifeId === 'string' ? cli.equippedKnifeId : srv.equippedKnifeId;
  const equippedKnifeId = ownedKnifeIds.includes(knifeCandidate) ? knifeCandidate : 'knife_tactical';

  const charCandidate = typeof cli.equippedCharacterId === 'string' ? cli.equippedCharacterId : srv.equippedCharacterId;
  const equippedCharacterId = ownedCharacterIds.includes(charCandidate) ? charCandidate : 'char_classic';

  const blueCand = typeof cli.equippedCharacterIdBlue === 'string' ? cli.equippedCharacterIdBlue : srv.equippedCharacterIdBlue;
  const equippedCharacterIdBlue = ownedCharacterIds.includes(blueCand) ? blueCand : equippedCharacterId;

  const redCand = typeof cli.equippedCharacterIdRed === 'string' ? cli.equippedCharacterIdRed : srv.equippedCharacterIdRed;
  const equippedCharacterIdRed = ownedCharacterIds.includes(redCand) ? redCand : equippedCharacterId;

  const lobbyTeamCand = cli.lobbyCharacterTeam ?? srv.lobbyCharacterTeam;
  const lobbyCharacterTeam = lobbyTeamCand === 'red' ? 'red' : 'blue';

  const rawEqSkins = cli.equippedSkins && typeof cli.equippedSkins === 'object'
    ? cli.equippedSkins
    : (srv.equippedSkins && typeof srv.equippedSkins === 'object' ? srv.equippedSkins : {});
  const equippedSkins = {};
  for (const [targetId, skinId] of Object.entries(rawEqSkins)) {
    if (
      typeof targetId === 'string' &&
      targetId.length <= 64 &&
      typeof skinId === 'string' &&
      ownedSkinIds.includes(skinId)
    ) {
      const def = SKIN_TARGETS[skinId];
      if (!def || def.targetId === targetId) {
        equippedSkins[targetId] = skinId;
      }
    }
  }

  // Keep mission progress from client (server validates claim eligibility separately)
  const missionDayKey = typeof cli.missionDayKey === 'string' && cli.missionDayKey.length <= 20
    ? cli.missionDayKey
    : (typeof srv.missionDayKey === 'string' ? srv.missionDayKey : undefined);
  const rawMissions = cli.missions && typeof cli.missions === 'object'
    ? cli.missions
    : (srv.missions && typeof srv.missions === 'object' ? srv.missions : {});
  const missions = {};
  for (const [mId, mProg] of Object.entries(rawMissions)) {
    if (mId in DAILY_MISSION_REWARDS && mProg && typeof mProg === 'object') {
      const prevSrvClaimed = Boolean(srv.missions && srv.missions[mId] && srv.missions[mId].claimed);
      missions[mId] = {
        progress: Math.max(0, Math.min(1000, Math.floor(Number(mProg.progress) || 0))),
        claimed: prevSrvClaimed,
      };
    }
  }

  return {
    ownedKnifeIds,
    ownedSkinIds,
    ownedCharacterIds,
    equippedKnifeId,
    equippedCharacterId,
    equippedCharacterIdBlue,
    equippedCharacterIdRed,
    lobbyCharacterTeam,
    equippedSkins,
    luckyDrawWonIds,
    luckyDraw2WonIds,
    ...(missionDayKey ? { missionDayKey } : {}),
    missions,
  };
}

function parseJsonSafe(raw, fallback) {
  try {
    const parsed = JSON.parse(raw || '');
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

async function readActiveSubscription(db, uid, nowMs = Date.now()) {
  try {
    const row = await db
      .prepare('SELECT sub_expires_at FROM subscriptions WHERE uid = ?1')
      .bind(uid)
      .first();
    const exp = row ? Number(row.sub_expires_at) || 0 : 0;
    const isSubscribed = exp > nowMs;
    const daysLeft = isSubscribed ? Math.ceil((exp - nowMs) / (24 * 60 * 60 * 1000)) : 0;
    return { isSubscribed, subExpiresAtMs: isSubscribed ? exp : null, daysLeft };
  } catch {
    return { isSubscribed: false, subExpiresAtMs: null, daysLeft: 0 };
  }
}

function rollWeightedDrawSlot(pool, wonSet) {
  const remaining = pool.filter((s) => !wonSet.has(s.skinId));
  if (remaining.length === 0) return null;
  let total = 0;
  for (const s of remaining) total += Math.max(0.0001, Number(s.weight) || 1);
  let r = secureRandomFloat() * total;
  for (const s of remaining) {
    r -= Math.max(0.0001, Number(s.weight) || 1);
    if (r <= 0) return s;
  }
  return remaining[remaining.length - 1];
}

async function ensureUserDataRow(db, uid, nowMs) {
  const defaultCos = JSON.stringify({
    ownedKnifeIds: DEFAULT_OWNED_KNIVES,
    ownedSkinIds: [],
    ownedCharacterIds: DEFAULT_OWNED_CHARS,
    equippedKnifeId: 'knife_tactical',
    equippedCharacterId: 'char_classic',
    equippedCharacterIdBlue: 'char_classic',
    equippedCharacterIdRed: 'char_classic',
    lobbyCharacterTeam: 'blue',
    equippedSkins: {},
    luckyDrawWonIds: [],
    luckyDraw2WonIds: [],
    missions: {},
  });
  await db
    .prepare(
      `INSERT OR IGNORE INTO user_data (
         uid, profile_json, cosmetics_json, favorite_loadout_id, coins, admin_adjusted_at, updated_at
       ) VALUES (?1, '{}', ?2, 'ak47', 0, NULL, ?3)`,
    )
    .bind(uid, defaultCos, nowMs)
    .run();
}

async function updateProfileCoinsJson(db, uid, coins, updatedAt) {
  const row = await db.prepare('SELECT profile_json FROM user_data WHERE uid = ?1').bind(uid).first();
  const profile = parseJsonSafe(row?.profile_json, {});
  profile.coins = coins;
  await db
    .prepare('UPDATE user_data SET profile_json = ?1, updated_at = ?2 WHERE uid = ?3')
    .bind(JSON.stringify(profile), updatedAt, uid)
    .run();
}

function buildUpstreamHeaders(incoming, targetUrl) {
  const headers = new Headers();
  const skip = new Set([
    'host',
    'cf-connecting-ip',
    'cf-ipcountry',
    'cf-ray',
    'cf-visitor',
    'cf-worker',
    'x-forwarded-for',
    'x-forwarded-host',
    'x-forwarded-proto',
    'x-real-ip',
    'connection',
    'keep-alive',
    'transfer-encoding',
  ]);
  const isWs = (incoming.get('upgrade') || '').toLowerCase() === 'websocket';
  for (const [k, v] of incoming.entries()) {
    const lower = k.toLowerCase();
    if (skip.has(lower)) continue;
    if (lower === 'origin' || lower === 'referer') {
      continue;
    }
    headers.set(k, v);
  }
  if (isWs) {
    headers.set('Connection', 'Upgrade');
    headers.set('Upgrade', 'websocket');
  }
  // Present the deployed origin cleanly if Firebase API key checks HTTP Referer
  const incomingOrigin = incoming.get('origin');
  const incomingReferer = incoming.get('referer');
  if (incomingReferer) headers.set('Referer', incomingReferer);
  if (incomingOrigin) headers.set('Origin', incomingOrigin);
  headers.set('Host', targetUrl.host);
  return headers;
}

// ============================================================
// Pure Web Crypto & D1 Helpers (No Node.js built-ins required)
// ============================================================

function bytesToHex(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex) {
  const clean = typeof hex === 'string' ? hex.trim() : '';
  if (clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function randomHex(byteLen) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  return bytesToHex(new Uint8Array(digest));
}

async function hashPassword(password, saltHex) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

async function hmacSignBase64Url(secret, payload) {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payload));
  return bytesToBase64Url(new Uint8Array(sig));
}

async function issueSessionToken(secret, uid) {
  const nonce = randomHex(16);
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = `${uid}.${nonce}.${exp}`;
  const sig = await hmacSignBase64Url(secret, payload);
  return { token: `${payload}.${sig}`, expiresAt: exp };
}

async function verifySessionTokenSignature(secret, token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [uid, nonce, expStr, sig] = parts;
  if (!uid || !nonce || !expStr || !sig) return null;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now()) return null;
  const expectedSig = await hmacSignBase64Url(secret, `${uid}.${nonce}.${expStr}`);
  if (!timingSafeEqualStr(sig, expectedSig)) return null;
  return { uid, expiresAt: exp };
}

function getAllowedCorsOrigin(request, requestOriginUrl) {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  if (origin === requestOriginUrl.origin) return origin;
  if (origin === 'https://playneofly.ir' || origin === 'https://www.playneofly.ir') {
    return origin;
  }
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.pages.dev')) {
      return origin;
    }
  } catch {
    return null;
  }
  return null;
}

function buildApiHeaders(request, requestOriginUrl, extraHeaders) {
  const headers = new Headers(extraHeaders || {});
  if (!headers.has('content-type')) {
    headers.set('content-type', 'application/json; charset=utf-8');
  }
  headers.set('cache-control', 'no-store, no-cache, must-revalidate');
  headers.set('x-content-type-options', 'nosniff');
  const allowedOrigin = getAllowedCorsOrigin(request, requestOriginUrl);
  if (allowedOrigin) {
    headers.set('access-control-allow-origin', allowedOrigin);
    headers.set('access-control-allow-credentials', 'true');
    headers.set('vary', 'Origin');
  }
  return headers;
}

function jsonResponse(request, requestOriginUrl, status, body, extraHeaders) {
  const headers = buildApiHeaders(request, requestOriginUrl, extraHeaders);
  return new Response(JSON.stringify(body), { status, headers });
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  const pairs = cookieHeader.split(';');
  for (let i = 0; i < pairs.length; i++) {
    const idx = pairs[i].indexOf('=');
    if (idx === -1) continue;
    const key = pairs[i].slice(0, idx).trim();
    const val = pairs[i].slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function extractSessionToken(request) {
  const authHeader = request.headers.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(request.headers.get('cookie'));
  return cookies[SESSION_COOKIE_NAME] || null;
}

function buildCookieHeader(name, value, maxAgeSec, isHttps) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

function buildSetSessionCookie(token, maxAgeSec, isHttps) {
  return buildCookieHeader(SESSION_COOKIE_NAME, token, maxAgeSec, isHttps);
}

function redirectWithCookies(location, cookies) {
  const headers = new Headers({
    Location: location,
    'cache-control': 'no-store, no-cache, must-revalidate',
  });
  for (const c of cookies) {
    headers.append('set-cookie', c);
  }
  return new Response(null, { status: 302, headers });
}

function getClientIp(request) {
  return request.headers.get('cf-connecting-ip') || 'unknown';
}

function getTodayKeyUtc() {
  const d = new Date();
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

function formatUserRow(row) {
  const now = Date.now();
  const bannedUntil =
    typeof row.banned_until === 'number' && Number.isFinite(row.banned_until)
      ? row.banned_until
      : null;
  const isBanned = Boolean(row.is_banned) && (bannedUntil === null || bannedUntil > now);
  return {
    uid: row.uid,
    email: row.email || null,
    displayName: row.display_name || 'بازیکن',
    provider: row.provider || 'email',
    photoURL: row.photo_url || null,
    isVerified: Boolean(row.is_verified),
    isBanned,
    banReason: isBanned ? row.ban_reason || null : null,
    bannedUntil: isBanned ? bannedUntil : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function readJsonBody(request) {
  try {
    const raw = await request.text();
    if (!raw || raw.length > 1024 * 1024) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

async function checkRateLimit(db, rateKey, maxRequests, windowMs) {
  const now = Date.now();
  const resetAt = now + windowMs;
  const existing = await db
    .prepare('SELECT count, reset_at FROM rate_limits WHERE rate_key = ?1')
    .bind(rateKey)
    .first();

  if (!existing || existing.reset_at <= now) {
    await db
      .prepare(
        'INSERT INTO rate_limits (rate_key, count, reset_at) VALUES (?1, 1, ?2) ON CONFLICT(rate_key) DO UPDATE SET count = 1, reset_at = ?2',
      )
      .bind(rateKey, resetAt)
      .run();
    return { allowed: true, remaining: Math.max(0, maxRequests - 1) };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, retryAfterMs: Math.max(1000, existing.reset_at - now) };
  }

  await db
    .prepare('UPDATE rate_limits SET count = count + 1 WHERE rate_key = ?1')
    .bind(rateKey)
    .run();
  return { allowed: true, remaining: Math.max(0, maxRequests - (existing.count + 1)) };
}

async function authenticateRequest(request, env) {
  const token = extractSessionToken(request);
  if (!token) return null;

  const verified = await verifySessionTokenSignature(env.AUTH_SECRET, token);
  if (!verified) return null;

  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.uid, u.email, u.display_name, u.provider, u.photo_url,
            u.is_verified, u.is_banned, u.ban_reason, u.banned_until,
            u.created_at, u.updated_at, s.expires_at
     FROM sessions s
     INNER JOIN users u ON u.uid = s.uid
     WHERE s.token_hash = ?1`,
  )
    .bind(tokenHash)
    .first();

  if (!row || row.expires_at <= now || row.uid !== verified.uid) {
    return null;
  }

  return { token, tokenHash, user: formatUserRow(row) };
}

async function handleApiRequest(request, env, url) {
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const isHttps = url.protocol === 'https:';

  if (method === 'OPTIONS') {
    const allowedOrigin = getAllowedCorsOrigin(request, url);
    const headers = new Headers({
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': 'Content-Type, Authorization',
      'access-control-max-age': '86400',
    });
    if (allowedOrigin) {
      headers.set('access-control-allow-origin', allowedOrigin);
      headers.set('access-control-allow-credentials', 'true');
      headers.set('vary', 'Origin');
    }
    return new Response(null, { status: 204, headers });
  }

  // GET /api/health
  if (path === '/api/health' && method === 'GET') {
    const hasDb = Boolean(env && env.DB);
    return jsonResponse(request, url, 200, {
      ok: true,
      db: hasDb,
      authConfigured: Boolean(env && env.AUTH_SECRET),
      googleOAuthConfigured: Boolean(env && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      ts: Date.now(),
    });
  }

  if (!env || !env.DB) {
    return jsonResponse(request, url, 503, {
      ok: false,
      error: 'db_unavailable',
      messageFa: 'پایگاه داده D1 متصل نیست.',
    });
  }

  const requiresSecret =
    path.startsWith('/api/auth/') ||
    path.startsWith('/api/user/') ||
    path === '/api/redeem' ||
    path.startsWith('/api/subscription/') ||
    path.startsWith('/api/shop/') ||
    path.startsWith('/api/draw/') ||
    path.startsWith('/api/rewards/');
  if (requiresSecret && !env.AUTH_SECRET) {
    return jsonResponse(request, url, 503, {
      ok: false,
      error: 'auth_not_configured',
      messageFa: 'کلید امنیتی احراز هویت تنظیم نشده است.',
    });
  }

  try {
    // POST /api/auth/register
    if (path === '/api/auth/register' && method === 'POST') {
      const ip = getClientIp(request);
      const rl = await checkRateLimit(env.DB, `reg:${ip}`, 10, 15 * 60 * 1000);
      if (!rl.allowed) {
        return jsonResponse(request, url, 429, {
          ok: false,
          error: 'rate_limited',
          messageFa: 'تعداد تلاش‌های ثبت‌نام زیاد بوده است. لطفاً چند دقیقه صبر کنید.',
        });
      }

      const body = await readJsonBody(request);
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body?.password === 'string' ? body.password : '';
      const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';

      if (!isValidEmail(email)) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'invalid_email',
          messageFa: 'لطفاً یک ایمیل معتبر وارد کنید.',
        });
      }
      if (password.length < 6 || password.length > 128) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'weak_password',
          messageFa: 'رمز عبور باید حداقل ۶ کاراکتر باشد.',
        });
      }
      if (displayName.length < 2 || displayName.length > 32) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'invalid_display_name',
          messageFa: 'نام بازیکن باید بین ۲ تا ۳۲ حرف باشد.',
        });
      }

      const existing = await env.DB.prepare('SELECT uid FROM users WHERE email = ?1')
        .bind(email)
        .first();
      if (existing) {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'email_exists',
          messageFa: 'این ایمیل قبلاً ثبت شده است.',
        });
      }

      const uid = `u_${crypto.randomUUID().replace(/-/g, '')}`;
      const saltHex = randomHex(16);
      const passwordHash = await hashPassword(password, saltHex);
      const now = Date.now();

      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO users (
            uid, email, display_name, password_hash, password_salt,
            provider, photo_url, is_verified, is_banned, created_at, updated_at
          ) VALUES (?1, ?2, ?3, ?4, ?5, 'email', NULL, 0, 0, ?6, ?6)`,
        ).bind(uid, email, displayName, passwordHash, saltHex, now),
        env.DB.prepare(
          `INSERT INTO user_data (
            uid, profile_json, cosmetics_json, favorite_loadout_id, coins, admin_adjusted_at, updated_at
          ) VALUES (?1, '{}', '{}', 'ak47', 0, NULL, ?2)`,
        ).bind(uid, now),
      ]);

      const { token, expiresAt } = await issueSessionToken(env.AUTH_SECRET, uid);
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare(
        'INSERT INTO sessions (token_hash, uid, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)',
      )
        .bind(tokenHash, uid, expiresAt, now)
        .run();

      const user = {
        uid,
        email,
        displayName,
        provider: 'email',
        photoURL: null,
        isVerified: false,
        isBanned: false,
        banReason: null,
        bannedUntil: null,
        createdAt: now,
        updatedAt: now,
      };

      const headers = new Headers();
      headers.append('set-cookie', buildSetSessionCookie(token, SESSION_TTL_SEC, isHttps));
      return jsonResponse(request, url, 201, { ok: true, user, token }, headers);
    }

    // POST /api/auth/login
    if (path === '/api/auth/login' && method === 'POST') {
      const ip = getClientIp(request);
      const body = await readJsonBody(request);
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body?.password === 'string' ? body.password : '';

      const rlKey = `login:${ip}:${email.slice(0, 64)}`;
      const rl = await checkRateLimit(env.DB, rlKey, 15, 15 * 60 * 1000);
      if (!rl.allowed) {
        return jsonResponse(request, url, 429, {
          ok: false,
          error: 'rate_limited',
          messageFa: 'تعداد تلاش‌های ورود زیاد بوده است. لطفاً چند دقیقه صبر کنید.',
        });
      }

      if (!isValidEmail(email) || !password) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'invalid_credentials',
          messageFa: 'ایمیل یا رمز عبور اشتباه است.',
        });
      }

      const row = await env.DB.prepare(
        `SELECT uid, email, display_name, password_hash, password_salt,
                provider, photo_url, is_verified, is_banned, ban_reason, banned_until,
                created_at, updated_at
         FROM users WHERE email = ?1`,
      )
        .bind(email)
        .first();

      if (!row || !row.password_hash || !row.password_salt) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'invalid_credentials',
          messageFa: 'ایمیل یا رمز عبور اشتباه است.',
        });
      }

      const computedHash = await hashPassword(password, row.password_salt);
      if (!timingSafeEqualStr(computedHash, row.password_hash)) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'invalid_credentials',
          messageFa: 'ایمیل یا رمز عبور اشتباه است.',
        });
      }

      const user = formatUserRow(row);
      if (user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: user.banReason
            ? `حساب شما مسدود شده است: ${user.banReason}`
            : 'این حساب کاربری مسدود شده است.',
          bannedUntil: user.bannedUntil,
        });
      }

      const now = Date.now();
      const { token, expiresAt } = await issueSessionToken(env.AUTH_SECRET, user.uid);
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare(
        'INSERT INTO sessions (token_hash, uid, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)',
      )
        .bind(tokenHash, user.uid, expiresAt, now)
        .run();

      const headers = new Headers();
      headers.append('set-cookie', buildSetSessionCookie(token, SESSION_TTL_SEC, isHttps));
      return jsonResponse(request, url, 200, { ok: true, user, token }, headers);
    }

    // POST /api/auth/logout
    if (path === '/api/auth/logout' && method === 'POST') {
      const token = extractSessionToken(request);
      if (token) {
        const tokenHash = await sha256Hex(token);
        await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1')
          .bind(tokenHash)
          .run();
      }
      const headers = new Headers();
      headers.append('set-cookie', buildSetSessionCookie('', 0, isHttps));
      return jsonResponse(request, url, 200, { ok: true }, headers);
    }

    // GET /api/auth/me
    if (path === '/api/auth/me' && method === 'GET') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'نشست کاربری معتبر نیست.',
        });
      }
      return jsonResponse(request, url, 200, { ok: true, user: session.user });
    }

    // GET /api/user/data
    if (path === '/api/user/data' && method === 'GET') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'نشست کاربری معتبر نیست.',
        });
      }
      if (session.user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: session.user.banReason || 'این حساب کاربری مسدود شده است.',
        });
      }

      const row = await env.DB.prepare(
        `SELECT profile_json, cosmetics_json, favorite_loadout_id, coins, admin_adjusted_at, updated_at
         FROM user_data WHERE uid = ?1`,
      )
        .bind(session.user.uid)
        .first();

      if (!row) {
        return jsonResponse(request, url, 200, { ok: true, exists: false, data: null });
      }

      let profile = {};
      let cosmetics = {};
      try {
        profile = JSON.parse(row.profile_json || '{}');
      } catch {
        profile = {};
      }
      try {
        cosmetics = JSON.parse(row.cosmetics_json || '{}');
      } catch {
        cosmetics = {};
      }

      const sub = await readActiveSubscription(env.DB, session.user.uid);
      const serverCoins = Math.max(0, Math.floor(Number(row.coins) || 0));
      profile.coins = serverCoins;

      return jsonResponse(request, url, 200, {
        ok: true,
        exists: true,
        data: {
          profile,
          cosmetics: sanitizeServerCosmetics(cosmetics, cosmetics),
          favoriteLoadoutId: row.favorite_loadout_id || 'ak47',
          coins: serverCoins,
          adminAdjustedAt: row.admin_adjusted_at ?? null,
          updatedAt: Number(row.updated_at) || 0,
          subExpiresAtMs: sub.subExpiresAtMs,
        },
      });
    }

    // PUT /api/user/data — NEVER trusts client coins, owned skins/knives/chars, draw winners, or subscription!
    if (path === '/api/user/data' && method === 'PUT') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'نشست کاربری معتبر نیست.',
        });
      }
      if (session.user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: session.user.banReason || 'این حساب کاربری مسدود شده است.',
        });
      }

      const body = await readJsonBody(request);
      if (!body) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'invalid_payload',
          messageFa: 'داده ارسالی نامعتبر است.',
        });
      }

      const now = Date.now();
      await ensureUserDataRow(env.DB, session.user.uid, now);

      const existing = await env.DB.prepare(
        'SELECT coins, cosmetics_json, admin_adjusted_at, updated_at FROM user_data WHERE uid = ?1',
      )
        .bind(session.user.uid)
        .first();

      const serverCoins = existing ? Math.max(0, Math.floor(Number(existing.coins) || 0)) : 0;
      const serverCosmetics = parseJsonSafe(existing?.cosmetics_json, {});
      const cleanCosmetics = sanitizeServerCosmetics(serverCosmetics, body.cosmetics);

      // Force authoritative server coins inside profile stats; drop any forged subscription fields
      const rawProfile = body.profile && typeof body.profile === 'object' ? { ...body.profile } : {};
      delete rawProfile.isSubscribed;
      delete rawProfile.subExpiresAt;
      delete rawProfile.subExpiresAtMs;
      delete rawProfile.isVerified;
      delete rawProfile.adminAdjustedAt;
      rawProfile.coins = serverCoins;

      const favoriteLoadoutId =
        typeof body.favoriteLoadoutId === 'string' && body.favoriteLoadoutId.trim()
          ? body.favoriteLoadoutId.trim().slice(0, 64)
          : 'ak47';
      const updatedAt = Math.max(now, Number(existing?.updated_at) || 0);

      await env.DB.prepare(
        `UPDATE user_data SET
           profile_json = ?1,
           cosmetics_json = ?2,
           favorite_loadout_id = ?3,
           updated_at = ?4
         WHERE uid = ?5`,
      )
        .bind(
          JSON.stringify(rawProfile),
          JSON.stringify(cleanCosmetics),
          favoriteLoadoutId,
          updatedAt,
          session.user.uid,
        )
        .run();

      return jsonResponse(request, url, 200, {
        ok: true,
        coins: serverCoins,
        cosmetics: cleanCosmetics,
        updatedAt,
        adminAdjustedAt: existing ? existing.admin_adjusted_at ?? null : null,
      });
    }

    // GET /api/quota/sms
    if (path === '/api/quota/sms' && method === 'GET') {
      const today = getTodayKeyUtc();
      const quotaId = `sms_${today}`;
      const row = await env.DB.prepare('SELECT used FROM system_quotas WHERE quota_id = ?1')
        .bind(quotaId)
        .first();
      const used = row ? Math.max(0, Math.min(SMS_DAILY_LIMIT, Number(row.used) || 0)) : 0;
      const remaining = Math.max(0, SMS_DAILY_LIMIT - used);
      return jsonResponse(request, url, 200, {
        ok: true,
        date: today,
        limit: SMS_DAILY_LIMIT,
        used,
        remaining,
      });
    }

    // POST /api/quota/sms/consume
    if (path === '/api/quota/sms/consume' && method === 'POST') {
      const ip = getClientIp(request);
      const rl = await checkRateLimit(env.DB, `sms_consume:${ip}`, 10, 10 * 60 * 1000);
      if (!rl.allowed) {
        return jsonResponse(request, url, 429, {
          ok: false,
          allowed: false,
          error: 'rate_limited',
          messageFa: 'تعداد درخواست‌های پیامک زیاد است. لطفاً کمی صبر کنید.',
        });
      }

      const today = getTodayKeyUtc();
      const quotaId = `sms_${today}`;
      const updateRes = await env.DB.prepare(
        `INSERT INTO system_quotas (quota_id, used, date) VALUES (?1, 1, ?2)
         ON CONFLICT(quota_id) DO UPDATE SET used = system_quotas.used + 1
         WHERE system_quotas.used < ?3`,
      )
        .bind(quotaId, today, SMS_DAILY_LIMIT)
        .run();

      const row = await env.DB.prepare('SELECT used FROM system_quotas WHERE quota_id = ?1')
        .bind(quotaId)
        .first();
      const used = row ? Math.max(0, Number(row.used) || 0) : 0;
      const remaining = Math.max(0, SMS_DAILY_LIMIT - used);
      const changed = Number(updateRes?.meta?.changes || 0);

      if (changed === 0) {
        return jsonResponse(request, url, 429, {
          ok: false,
          allowed: false,
          error: 'quota_exhausted',
          messageFa: 'ورود با شماره موبایل برای امروز تمام شده است.',
          date: today,
          limit: SMS_DAILY_LIMIT,
          used,
          remaining: 0,
        });
      }

      return jsonResponse(request, url, 200, {
        ok: true,
        allowed: true,
        date: today,
        limit: SMS_DAILY_LIMIT,
        used,
        remaining,
      });
    }

    // POST /api/quota/sms/refund
    if (path === '/api/quota/sms/refund' && method === 'POST') {
      const today = getTodayKeyUtc();
      const quotaId = `sms_${today}`;
      await env.DB.prepare(
        'UPDATE system_quotas SET used = MAX(0, used - 1) WHERE quota_id = ?1',
      )
        .bind(quotaId)
        .run();

      const row = await env.DB.prepare('SELECT used FROM system_quotas WHERE quota_id = ?1')
        .bind(quotaId)
        .first();
      const used = row ? Math.max(0, Math.min(SMS_DAILY_LIMIT, Number(row.used) || 0)) : 0;
      const remaining = Math.max(0, SMS_DAILY_LIMIT - used);

      return jsonResponse(request, url, 200, {
        ok: true,
        date: today,
        limit: SMS_DAILY_LIMIT,
        used,
        remaining,
      });
    }

    // GET /api/auth/google
    if (path === '/api/auth/google' && method === 'GET') {
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
        return jsonResponse(request, url, 503, {
          ok: false,
          error: 'google_not_configured',
          messageFa: 'ورود با حساب گوگل در سرور تنظیم نشده است.',
        });
      }

      const stateNonce = randomHex(16);
      const stateExp = Date.now() + OAUTH_STATE_TTL_SEC * 1000;
      const statePayload = `${stateNonce}.${stateExp}`;
      const stateSig = await hmacSignBase64Url(env.AUTH_SECRET, statePayload);
      const state = `${statePayload}.${stateSig}`;

      const redirectUri = `${url.origin}/api/auth/google/callback`;
      const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      googleAuthUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
      googleAuthUrl.searchParams.set('redirect_uri', redirectUri);
      googleAuthUrl.searchParams.set('response_type', 'code');
      googleAuthUrl.searchParams.set('scope', 'openid email profile');
      googleAuthUrl.searchParams.set('state', state);
      googleAuthUrl.searchParams.set('prompt', 'select_account');

      return redirectWithCookies(googleAuthUrl.toString(), [
        buildCookieHeader(OAUTH_STATE_COOKIE_NAME, state, OAUTH_STATE_TTL_SEC, isHttps),
      ]);
    }

    // GET /api/auth/google/callback
    if (path === '/api/auth/google/callback' && method === 'GET') {
      const clearStateCookie = buildCookieHeader(OAUTH_STATE_COOKIE_NAME, '', 0, isHttps);
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const errorParam = url.searchParams.get('error');

      if (errorParam) {
        return redirectWithCookies(
          `${url.origin}/?auth_error=${encodeURIComponent(errorParam)}`,
          [clearStateCookie],
        );
      }

      if (!code || !state) {
        return redirectWithCookies(`${url.origin}/?auth_error=missing_code_or_state`, [
          clearStateCookie,
        ]);
      }

      const cookies = parseCookies(request.headers.get('cookie'));
      const stateCookie = cookies[OAUTH_STATE_COOKIE_NAME] || '';
      if (!stateCookie || !timingSafeEqualStr(stateCookie, state)) {
        return redirectWithCookies(`${url.origin}/?auth_error=state_mismatch`, [
          clearStateCookie,
        ]);
      }

      const stateParts = state.split('.');
      if (stateParts.length !== 3) {
        return redirectWithCookies(`${url.origin}/?auth_error=invalid_state`, [
          clearStateCookie,
        ]);
      }
      const [nonce, expStr, sig] = stateParts;
      const exp = Number(expStr);
      if (!Number.isFinite(exp) || exp <= Date.now()) {
        return redirectWithCookies(`${url.origin}/?auth_error=expired_state`, [
          clearStateCookie,
        ]);
      }
      const expectedSig = await hmacSignBase64Url(env.AUTH_SECRET, `${nonce}.${expStr}`);
      if (!timingSafeEqualStr(sig, expectedSig)) {
        return redirectWithCookies(`${url.origin}/?auth_error=tampered_state`, [
          clearStateCookie,
        ]);
      }

      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
        return redirectWithCookies(`${url.origin}/?auth_error=google_secrets_missing`, [
          clearStateCookie,
        ]);
      }

      const redirectUri = `${url.origin}/api/auth/google/callback`;
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      if (!tokenRes.ok) {
        return redirectWithCookies(`${url.origin}/?auth_error=token_exchange_failed`, [
          clearStateCookie,
        ]);
      }

      const tokenData = await tokenRes.json();
      const accessToken = tokenData.access_token;
      if (!accessToken) {
        return redirectWithCookies(`${url.origin}/?auth_error=no_access_token`, [
          clearStateCookie,
        ]);
      }

      const userinfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!userinfoRes.ok) {
        return redirectWithCookies(`${url.origin}/?auth_error=userinfo_failed`, [
          clearStateCookie,
        ]);
      }

      const gUser = await userinfoRes.json();
      const email = typeof gUser?.email === 'string' ? gUser.email.trim().toLowerCase() : '';
      if (!email) {
        return redirectWithCookies(`${url.origin}/?auth_error=no_email_in_profile`, [
          clearStateCookie,
        ]);
      }

      const displayName =
        typeof gUser.name === 'string' && gUser.name.trim()
          ? gUser.name.trim().slice(0, 32)
          : (email.split('@')[0] || 'بازیکن').slice(0, 32);
      const photoUrl = typeof gUser.picture === 'string' ? gUser.picture : null;
      const now = Date.now();

      const existing = await env.DB.prepare(
        'SELECT uid, email, display_name, provider, photo_url, is_banned, ban_reason, banned_until, created_at, updated_at FROM users WHERE email = ?1',
      )
        .bind(email)
        .first();

      let uid = '';
      if (existing) {
        if (existing.is_banned) {
          return redirectWithCookies(`${url.origin}/?auth_error=user_banned`, [
            clearStateCookie,
          ]);
        }
        uid = existing.uid;
        await env.DB.prepare(
          `UPDATE users
           SET photo_url = COALESCE(photo_url, ?1),
               display_name = COALESCE(NULLIF(display_name, ''), ?2),
               updated_at = ?3
           WHERE uid = ?4`,
        )
          .bind(photoUrl, displayName, now, uid)
          .run();
      } else {
        uid = `u_${crypto.randomUUID().replace(/-/g, '')}`;
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO users (
              uid, email, display_name, password_hash, password_salt,
              provider, photo_url, is_verified, is_banned, created_at, updated_at
            ) VALUES (?1, ?2, ?3, NULL, NULL, 'google', ?4, 1, 0, ?5, ?5)`,
          ).bind(uid, email, displayName, photoUrl, now),
          env.DB.prepare(
            `INSERT INTO user_data (
              uid, profile_json, cosmetics_json, favorite_loadout_id, coins, admin_adjusted_at, updated_at
            ) VALUES (?1, '{}', '{}', 'ak47', 0, NULL, ?2)`,
          ).bind(uid, now),
        ]);
      }

      const { token, expiresAt } = await issueSessionToken(env.AUTH_SECRET, uid);
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare(
        'INSERT INTO sessions (token_hash, uid, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)',
      )
        .bind(tokenHash, uid, expiresAt, now)
        .run();

      const redirectTarget = `${url.origin}/?auth=google_ok&token=${encodeURIComponent(token)}`;
      return redirectWithCookies(redirectTarget, [
        clearStateCookie,
        buildSetSessionCookie(token, SESSION_TTL_SEC, isHttps),
      ]);
    }

    // POST /api/redeem — atomic server-side promo code redemption for D1 users
    if (path === '/api/redeem' && method === 'POST') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'برای استفاده از کد هدیه باید وارد حساب کاربری شوید.',
        });
      }
      if (session.user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: 'حساب شما مسدود شده است و امکان استفاده از کد هدیه وجود ندارد.',
        });
      }

      const rl = await checkRateLimit(env.DB, `redeem:${session.user.uid}`, 12, 10 * 60 * 1000);
      if (!rl.allowed) {
        return jsonResponse(request, url, 429, {
          ok: false,
          error: 'rate_limited',
          messageFa: 'تعداد تلاش‌های بررسی کد زیاد است. لطفاً چند دقیقه صبر کنید.',
        });
      }

      const body = await readJsonBody(request);
      const code = normalizePromoCodeStr(body?.code);
      if (!code) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'invalid_code',
          messageFa: 'کد وارد شده نامعتبر یا اشتباه است!',
        });
      }

      const now = Date.now();
      const promo = await env.DB.prepare(
        'SELECT code, amount, max_uses, used_count, expires_at, enabled FROM promo_codes WHERE code = ?1',
      )
        .bind(code)
        .first();

      if (!promo) {
        return jsonResponse(request, url, 404, {
          ok: false,
          error: 'code_not_found',
          messageFa: 'کد وارد شده نامعتبر یا اشتباه است!',
        });
      }
      if (Number(promo.enabled) !== 1) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'code_disabled',
          messageFa: 'این کد هدیه در حال حاضر غیرفعال است.',
        });
      }
      const expiresAt = promo.expires_at !== null && promo.expires_at !== undefined ? Number(promo.expires_at) : null;
      if (expiresAt !== null && Number.isFinite(expiresAt) && now >= expiresAt) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'code_expired',
          messageFa: 'مهلت استفاده از این کد هدیه به پایان رسیده است.',
        });
      }
      const maxUses = promo.max_uses !== null && promo.max_uses !== undefined ? Number(promo.max_uses) : null;
      const usedCount = Math.max(0, Math.floor(Number(promo.used_count) || 0));
      if (maxUses !== null && usedCount >= maxUses) {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'code_exhausted',
          messageFa: 'ظرفیت استفاده از این کد هدیه تکمیل شده است.',
        });
      }
      const amount = Math.max(0, Math.floor(Number(promo.amount) || 0));
      if (amount <= 0 || amount > 10000000) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'invalid_amount',
          messageFa: 'مقدار پاداش این کد معتبر نیست.',
        });
      }

      const already = await env.DB.prepare(
        'SELECT 1 AS ok FROM promo_redemptions WHERE code = ?1 AND uid = ?2',
      )
        .bind(code, session.user.uid)
        .first();
      if (already) {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'already_redeemed',
          messageFa: 'شما قبلاً از این کد هدیه استفاده کرده‌اید!',
        });
      }

      // Reserve redemption slot atomically
      const reserveRes = await env.DB.prepare(
        `UPDATE promo_codes
         SET used_count = used_count + 1, updated_at = ?1
         WHERE code = ?2
           AND enabled = 1
           AND (expires_at IS NULL OR expires_at > ?1)
           AND (max_uses IS NULL OR used_count < max_uses)`,
      )
        .bind(now, code)
        .run();

      if (Number(reserveRes?.meta?.changes || 0) === 0) {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'code_exhausted',
          messageFa: 'ظرفیت استفاده از این کد هدیه تکمیل شده یا منقضی شده است.',
        });
      }

      try {
        await env.DB.prepare(
          'INSERT INTO promo_redemptions (code, uid, amount, redeemed_at) VALUES (?1, ?2, ?3, ?4)',
        )
          .bind(code, session.user.uid, amount, now)
          .run();
      } catch {
        // Concurrent duplicate redemption -> roll back counter cleanly
        await env.DB.prepare(
          'UPDATE promo_codes SET used_count = MAX(0, used_count - 1) WHERE code = ?1',
        )
          .bind(code)
          .run();
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'already_redeemed',
          messageFa: 'شما قبلاً از این کد هدیه استفاده کرده‌اید!',
        });
      }

      await ensureUserDataRow(env.DB, session.user.uid, now);
      await env.DB.prepare(
        'UPDATE user_data SET coins = coins + ?1, updated_at = ?2 WHERE uid = ?3',
      )
        .bind(amount, now, session.user.uid)
        .run();

      const updatedRow = await env.DB.prepare(
        'SELECT coins FROM user_data WHERE uid = ?1',
      )
        .bind(session.user.uid)
        .first();
      const nextCoins = Math.max(0, Math.floor(Number(updatedRow?.coins) || 0));
      await updateProfileCoinsJson(env.DB, session.user.uid, nextCoins, now);
      await env.DB.prepare(
        'INSERT INTO economy_events (event_id, uid, kind, delta, meta_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
      )
        .bind(`ev_${crypto.randomUUID()}`, session.user.uid, 'redeem', amount, JSON.stringify({ code }), now)
        .run();

      return jsonResponse(request, url, 200, {
        ok: true,
        reward: amount,
        nextCoins,
        updatedAt: now,
        messageFa: 'کد هدیه با موفقیت اعمال شد!',
      });
    }

    // GET /api/subscription/status
    if (path === '/api/subscription/status' && method === 'GET') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'نشست کاربری معتبر نیست.',
        });
      }
      const sub = await readActiveSubscription(env.DB, session.user.uid);
      return jsonResponse(request, url, 200, { ok: true, ...sub });
    }

    // POST /api/subscription/purchase — server-side atomic balance deduction & subscription grant
    if (path === '/api/subscription/purchase' && method === 'POST') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'برای خرید اشتراک ویژه باید وارد حساب کاربری شوید.',
        });
      }
      if (session.user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: 'حساب شما مسدود شده است.',
        });
      }

      const now = Date.now();
      const existingSub = await readActiveSubscription(env.DB, session.user.uid, now);
      if (existingSub.isSubscribed) {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'already_active',
          messageFa: `اشتراک شما فعال است (${existingSub.daysLeft} روز مانده) و تا پایان دوره امکان خرید مجدد وجود ندارد.`,
        });
      }

      await ensureUserDataRow(env.DB, session.user.uid, now);
      const deduct = await env.DB.prepare(
        'UPDATE user_data SET coins = coins - ?1, updated_at = ?2 WHERE uid = ?3 AND coins >= ?1',
      )
        .bind(SUBSCRIPTION_COST, now, session.user.uid)
        .run();

      if (Number(deduct?.meta?.changes || 0) === 0) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'insufficient_coins',
          messageFa: `موجودی پوکه شما کافی نیست! (نیاز به ${SUBSCRIPTION_COST.toLocaleString('en-US')} پوکه)`,
        });
      }

      const newExpiresAtMs = now + SUBSCRIPTION_DURATION_MS;
      await env.DB.prepare(
        `INSERT INTO subscriptions (uid, sub_expires_at, subscribed_at, updated_at)
         VALUES (?1, ?2, ?3, ?3)
         ON CONFLICT(uid) DO UPDATE SET
           sub_expires_at = excluded.sub_expires_at,
           subscribed_at = excluded.subscribed_at,
           updated_at = excluded.updated_at`,
      )
        .bind(session.user.uid, newExpiresAtMs, now)
        .run();

      const updatedRow = await env.DB.prepare('SELECT coins FROM user_data WHERE uid = ?1')
        .bind(session.user.uid)
        .first();
      const nextCoins = Math.max(0, Math.floor(Number(updatedRow?.coins) || 0));
      await updateProfileCoinsJson(env.DB, session.user.uid, nextCoins, now);
      await env.DB.prepare(
        'INSERT INTO economy_events (event_id, uid, kind, delta, meta_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
      )
        .bind(`ev_${crypto.randomUUID()}`, session.user.uid, 'sub_purchase', -SUBSCRIPTION_COST, JSON.stringify({ newExpiresAtMs }), now)
        .run();

      return jsonResponse(request, url, 200, {
        ok: true,
        nextCoins,
        newExpiresAtMs,
        messageFa: 'اشتراک ۳۰ روزه «آتشی ویژه» با موفقیت فعال شد!',
      });
    }

    // POST /api/shop/buy — server-side validated purchase of knives, characters, or direct skins
    if (path === '/api/shop/buy' && method === 'POST') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'برای خرید آیتم باید وارد حساب کاربری شوید.',
        });
      }
      if (session.user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: 'حساب شما مسدود شده است.',
        });
      }

      const body = await readJsonBody(request);
      const kind = typeof body?.kind === 'string' ? body.kind : '';
      const itemId = typeof body?.itemId === 'string' ? body.itemId.trim() : '';
      const team = body?.team === 'red' ? 'red' : 'blue';

      let price = -1;
      if (kind === 'knife' && itemId in KNIFE_PRICES) {
        price = KNIFE_PRICES[itemId];
      } else if (kind === 'character' && itemId in CHARACTER_DEFS && !CHARACTER_DEFS[itemId].drawOnly) {
        price = CHARACTER_DEFS[itemId].price;
      } else if (kind === 'skin' && itemId in SHOP_SKIN_DEFS) {
        price = SHOP_SKIN_DEFS[itemId].price;
      } else {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'invalid_item',
          messageFa: 'آیتم انتخاب‌شده نامعتبر است یا قابل خرید مستقیم نیست.',
        });
      }

      const now = Date.now();
      await ensureUserDataRow(env.DB, session.user.uid, now);
      const row = await env.DB.prepare('SELECT coins, cosmetics_json FROM user_data WHERE uid = ?1')
        .bind(session.user.uid)
        .first();
      const cos = sanitizeServerCosmetics(parseJsonSafe(row?.cosmetics_json, {}), parseJsonSafe(row?.cosmetics_json, {}));

      const alreadyOwned =
        (kind === 'knife' && cos.ownedKnifeIds.includes(itemId)) ||
        (kind === 'character' && cos.ownedCharacterIds.includes(itemId)) ||
        (kind === 'skin' && cos.ownedSkinIds.includes(itemId));
      if (alreadyOwned) {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'already_owned',
          messageFa: 'این آیتم قبلاً خریداری شده است.',
        });
      }

      if (price > 0) {
        const deduct = await env.DB.prepare(
          'UPDATE user_data SET coins = coins - ?1, updated_at = ?2 WHERE uid = ?3 AND coins >= ?1',
        )
          .bind(price, now, session.user.uid)
          .run();
        if (Number(deduct?.meta?.changes || 0) === 0) {
          return jsonResponse(request, url, 400, {
            ok: false,
            error: 'insufficient_coins',
            messageFa: 'موجودی پوکه شما کافی نیست.',
          });
        }
      }

      if (kind === 'knife') {
        cos.ownedKnifeIds = uniqueStringList([...cos.ownedKnifeIds, itemId], DEFAULT_OWNED_KNIVES);
        cos.equippedKnifeId = itemId;
      } else if (kind === 'character') {
        cos.ownedCharacterIds = uniqueStringList([...cos.ownedCharacterIds, itemId], DEFAULT_OWNED_CHARS);
        const charTeam = CHARACTER_DEFS[itemId]?.team || team;
        if (charTeam === 'red') cos.equippedCharacterIdRed = itemId;
        else cos.equippedCharacterIdBlue = itemId;
        cos.equippedCharacterId = itemId;
      } else if (kind === 'skin') {
        cos.ownedSkinIds = uniqueStringList([...cos.ownedSkinIds, itemId], []);
        const skinDef = SHOP_SKIN_DEFS[itemId];
        if (skinDef) {
          cos.equippedSkins[skinDef.targetId] = itemId;
        }
      }

      await env.DB.prepare(
        'UPDATE user_data SET cosmetics_json = ?1, updated_at = ?2 WHERE uid = ?3',
      )
        .bind(JSON.stringify(cos), now, session.user.uid)
        .run();
      const after = await env.DB.prepare('SELECT coins FROM user_data WHERE uid = ?1')
        .bind(session.user.uid)
        .first();
      const nextCoins = Math.max(0, Math.floor(Number(after?.coins) || 0));
      await updateProfileCoinsJson(env.DB, session.user.uid, nextCoins, now);
      await env.DB.prepare(
        'INSERT INTO economy_events (event_id, uid, kind, delta, meta_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
      )
        .bind(`ev_${crypto.randomUUID()}`, session.user.uid, `shop_${kind}`, -price, JSON.stringify({ itemId }), now)
        .run();

      return jsonResponse(request, url, 200, {
        ok: true,
        nextCoins,
        cosmetics: cos,
        updatedAt: now,
      });
    }

    // POST /api/draw/spin — server-authoritative CSPRNG lucky draw
    if (path === '/api/draw/spin' && method === 'POST') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'برای شرکت در گردونه باید وارد حساب کاربری شوید.',
        });
      }
      if (session.user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: 'حساب شما مسدود شده است.',
        });
      }

      const body = await readJsonBody(request);
      const poolName = body?.pool === 'ember_dragon' ? 'ember_dragon' : body?.pool === 'galaxy' ? 'galaxy' : '';
      if (!poolName) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'invalid_pool',
          messageFa: 'گردونه انتخاب‌شده نامعتبر است.',
        });
      }

      const useFreeSpinReq = body?.useFreeSpin === true;
      const now = Date.now();
      await ensureUserDataRow(env.DB, session.user.uid, now);
      const row = await env.DB.prepare('SELECT coins, cosmetics_json FROM user_data WHERE uid = ?1')
        .bind(session.user.uid)
        .first();
      const cos = sanitizeServerCosmetics(parseJsonSafe(row?.cosmetics_json, {}), parseJsonSafe(row?.cosmetics_json, {}));

      const pool = poolName === 'ember_dragon' ? EMBER_DRAGON_DRAW_POOL : GALAXY_DRAW_POOL;
      const prices = poolName === 'ember_dragon' ? EMBER_DRAGON_DRAW_PRICES : GALAXY_DRAW_PRICES;
      const wonList = poolName === 'ember_dragon' ? cos.luckyDraw2WonIds : cos.luckyDrawWonIds;

      if (wonList.length >= prices.length) {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'pool_complete',
          messageFa: 'تمامی جوایز این گردونه دریافت شده‌اند.',
        });
      }

      const chosen = rollWeightedDrawSlot(pool, new Set(wonList));
      if (!chosen) {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'pool_complete',
          messageFa: 'تمامی جوایز این گردونه دریافت شده‌اند.',
        });
      }

      let price = prices[wonList.length];
      let usedFreeSpin = false;
      if (useFreeSpinReq) {
        const sub = await readActiveSubscription(env.DB, session.user.uid, now);
        if (!sub.isSubscribed) {
          return jsonResponse(request, url, 403, {
            ok: false,
            error: 'subscription_required',
            messageFa: 'چرخش رایگان روزانه مخصوص اشتراک آتشی ویژه است.',
          });
        }
        const dayKey = getTehranDayKey(now);
        try {
          await env.DB.prepare(
            'INSERT INTO daily_claims (uid, claim_type, day_key, claimed_at) VALUES (?1, ?2, ?3, ?4)',
          )
            .bind(session.user.uid, 'free_spin', dayKey, now)
            .run();
          usedFreeSpin = true;
          price = 0;
        } catch {
          return jsonResponse(request, url, 409, {
            ok: false,
            error: 'free_spin_used',
            messageFa: 'چرخش رایگان امروز شما قبلاً استفاده شده است.',
          });
        }
      }

      if (price > 0) {
        const deduct = await env.DB.prepare(
          'UPDATE user_data SET coins = coins - ?1, updated_at = ?2 WHERE uid = ?3 AND coins >= ?1',
        )
          .bind(price, now, session.user.uid)
          .run();
        if (Number(deduct?.meta?.changes || 0) === 0) {
          return jsonResponse(request, url, 400, {
            ok: false,
            error: 'insufficient_coins',
            messageFa: 'موجودی پوکه شما کافی نیست.',
          });
        }
      }

      cos.ownedSkinIds = uniqueStringList([...cos.ownedSkinIds, chosen.skinId], []);
      const targetDef = SKIN_TARGETS[chosen.skinId];
      if (targetDef) {
        if (targetDef.targetType === 'knife') {
          cos.ownedKnifeIds = uniqueStringList([...cos.ownedKnifeIds, targetDef.targetId], DEFAULT_OWNED_KNIVES);
        } else if (targetDef.targetType === 'character') {
          cos.ownedCharacterIds = uniqueStringList([...cos.ownedCharacterIds, targetDef.targetId], DEFAULT_OWNED_CHARS);
        }
      }
      if (poolName === 'ember_dragon') {
        cos.luckyDraw2WonIds = uniqueStringList([...cos.luckyDraw2WonIds, chosen.skinId], []);
      } else {
        cos.luckyDrawWonIds = uniqueStringList([...cos.luckyDrawWonIds, chosen.skinId], []);
      }

      await env.DB.prepare('UPDATE user_data SET cosmetics_json = ?1, updated_at = ?2 WHERE uid = ?3')
        .bind(JSON.stringify(cos), now, session.user.uid)
        .run();
      const after = await env.DB.prepare('SELECT coins FROM user_data WHERE uid = ?1')
        .bind(session.user.uid)
        .first();
      const nextCoins = Math.max(0, Math.floor(Number(after?.coins) || 0));
      await updateProfileCoinsJson(env.DB, session.user.uid, nextCoins, now);
      await env.DB.prepare(
        'INSERT INTO economy_events (event_id, uid, kind, delta, meta_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
      )
        .bind(`ev_${crypto.randomUUID()}`, session.user.uid, `draw_${poolName}`, -price, JSON.stringify({ skinId: chosen.skinId, usedFreeSpin }), now)
        .run();

      return jsonResponse(request, url, 200, {
        ok: true,
        chosenSkinId: chosen.skinId,
        slotIndex: chosen.slotIndex,
        pricePaid: price,
        usedFreeSpin,
        nextCoins,
        cosmetics: cos,
        updatedAt: now,
      });
    }

    // POST /api/rewards/mission-claim — server-validated daily mission reward (1x/day per mission)
    if (path === '/api/rewards/mission-claim' && method === 'POST') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'نشست کاربری معتبر نیست.',
        });
      }
      if (session.user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: 'حساب شما مسدود شده است.',
        });
      }

      const body = await readJsonBody(request);
      const missionId = typeof body?.missionId === 'string' ? body.missionId.trim() : '';
      if (!(missionId in DAILY_MISSION_REWARDS)) {
        return jsonResponse(request, url, 400, {
          ok: false,
          error: 'invalid_mission',
          messageFa: 'مأموریت نامعتبر است.',
        });
      }

      const now = Date.now();
      const sub = await readActiveSubscription(env.DB, session.user.uid, now);
      if (missionId.startsWith('vip_') && !sub.isSubscribed) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'subscription_required',
          messageFa: 'این مأموریت مخصوص اشتراک آتشی ویژه است.',
        });
      }

      const dayKey = getTehranDayKey(now);
      try {
        await env.DB.prepare(
          'INSERT INTO daily_claims (uid, claim_type, day_key, claimed_at) VALUES (?1, ?2, ?3, ?4)',
        )
          .bind(session.user.uid, `mission:${missionId}`, dayKey, now)
          .run();
      } catch {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'already_claimed',
          messageFa: 'جایزه این مأموریت امروز قبلاً دریافت شده است.',
        });
      }

      const baseReward = DAILY_MISSION_REWARDS[missionId];
      const reward = sub.isSubscribed ? baseReward * 2 : baseReward;
      await ensureUserDataRow(env.DB, session.user.uid, now);
      await env.DB.prepare('UPDATE user_data SET coins = coins + ?1, updated_at = ?2 WHERE uid = ?3')
        .bind(reward, now, session.user.uid)
        .run();

      const row = await env.DB.prepare('SELECT coins, cosmetics_json FROM user_data WHERE uid = ?1')
        .bind(session.user.uid)
        .first();
      const cos = sanitizeServerCosmetics(parseJsonSafe(row?.cosmetics_json, {}), parseJsonSafe(row?.cosmetics_json, {}));
      cos.missions[missionId] = {
        progress: Math.max(0, Number(cos.missions[missionId]?.progress) || 0),
        claimed: true,
      };
      await env.DB.prepare('UPDATE user_data SET cosmetics_json = ?1 WHERE uid = ?2')
        .bind(JSON.stringify(cos), session.user.uid)
        .run();
      const nextCoins = Math.max(0, Math.floor(Number(row?.coins) || 0));
      await updateProfileCoinsJson(env.DB, session.user.uid, nextCoins, now);
      await env.DB.prepare(
        'INSERT INTO economy_events (event_id, uid, kind, delta, meta_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
      )
        .bind(`ev_${crypto.randomUUID()}`, session.user.uid, 'mission_claim', reward, JSON.stringify({ missionId, dayKey }), now)
        .run();

      return jsonResponse(request, url, 200, {
        ok: true,
        reward,
        nextCoins,
        cosmetics: cos,
        updatedAt: now,
      });
    }

    // POST /api/rewards/daily-gift — VIP daily gift box (5,000–25,000, server CSPRNG, 1x/day)
    if (path === '/api/rewards/daily-gift' && method === 'POST') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'نشست کاربری معتبر نیست.',
        });
      }
      if (session.user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: 'حساب شما مسدود شده است.',
        });
      }

      const now = Date.now();
      const sub = await readActiveSubscription(env.DB, session.user.uid, now);
      if (!sub.isSubscribed) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'subscription_required',
          messageFa: 'جعبه هدیه روزانه مخصوص اشتراک آتشی ویژه است.',
        });
      }

      const dayKey = getTehranDayKey(now);
      try {
        await env.DB.prepare(
          'INSERT INTO daily_claims (uid, claim_type, day_key, claimed_at) VALUES (?1, ?2, ?3, ?4)',
        )
          .bind(session.user.uid, 'daily_gift', dayKey, now)
          .run();
      } catch {
        return jsonResponse(request, url, 409, {
          ok: false,
          error: 'already_claimed',
          messageFa: 'جعبه هدیه امروز قبلاً دریافت شده است. لطفاً فردا ساعت ۰۰:۰۰ بامداد تهران مراجعه کنید.',
        });
      }

      const step = secureRandomInt(0, 40);
      const reward = 5000 + step * 500;
      await ensureUserDataRow(env.DB, session.user.uid, now);
      await env.DB.prepare('UPDATE user_data SET coins = coins + ?1, updated_at = ?2 WHERE uid = ?3')
        .bind(reward, now, session.user.uid)
        .run();
      const row = await env.DB.prepare('SELECT coins FROM user_data WHERE uid = ?1')
        .bind(session.user.uid)
        .first();
      const nextCoins = Math.max(0, Math.floor(Number(row?.coins) || 0));
      await updateProfileCoinsJson(env.DB, session.user.uid, nextCoins, now);
      await env.DB.prepare(
        'INSERT INTO economy_events (event_id, uid, kind, delta, meta_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
      )
        .bind(`ev_${crypto.randomUUID()}`, session.user.uid, 'daily_gift', reward, JSON.stringify({ dayKey }), now)
        .run();

      return jsonResponse(request, url, 200, {
        ok: true,
        reward,
        nextCoins,
        updatedAt: now,
        messageFa: `مبارک است! ${reward.toLocaleString('en-US')} پوکه هدیه روزانه دریافت کردید.`,
      });
    }

    // POST /api/rewards/match — cooldown- and cap-guarded server-side match win reward
    if (path === '/api/rewards/match' && method === 'POST') {
      const session = await authenticateRequest(request, env);
      if (!session) {
        return jsonResponse(request, url, 401, {
          ok: false,
          error: 'unauthorized',
          messageFa: 'نشست کاربری معتبر نیست.',
        });
      }
      if (session.user.isBanned) {
        return jsonResponse(request, url, 403, {
          ok: false,
          error: 'user_banned',
          messageFa: 'حساب شما مسدود شده است.',
        });
      }

      const body = await readJsonBody(request);
      if (body?.won !== true) {
        const cur = await env.DB.prepare('SELECT coins FROM user_data WHERE uid = ?1')
          .bind(session.user.uid)
          .first();
        return jsonResponse(request, url, 200, {
          ok: true,
          reward: 0,
          nextCoins: Math.max(0, Math.floor(Number(cur?.coins) || 0)),
        });
      }

      const now = Date.now();
      const last = await env.DB.prepare(
        `SELECT created_at FROM economy_events
         WHERE uid = ?1 AND kind = 'match_win'
         ORDER BY created_at DESC LIMIT 1`,
      )
        .bind(session.user.uid)
        .first();
      if (last && now - Number(last.created_at) < MATCH_REWARD_COOLDOWN_MS) {
        return jsonResponse(request, url, 429, {
          ok: false,
          error: 'cooldown',
          messageFa: 'پاداش مسابقه قبلی به تازگی ثبت شده است.',
        });
      }

      const dayKey = getTehranDayKey(now);
      const rl = await checkRateLimit(env.DB, `match_win:${session.user.uid}:${dayKey}`, MATCH_REWARD_DAILY_CAP, 24 * 60 * 60 * 1000);
      if (!rl.allowed) {
        return jsonResponse(request, url, 429, {
          ok: false,
          error: 'daily_cap',
          messageFa: 'سقف پاداش پیروزی روزانه تکمیل شده است.',
        });
      }

      const sub = await readActiveSubscription(env.DB, session.user.uid, now);
      const reward = sub.isSubscribed ? MATCH_WIN_COINS * 2 : MATCH_WIN_COINS;
      await ensureUserDataRow(env.DB, session.user.uid, now);
      await env.DB.prepare('UPDATE user_data SET coins = coins + ?1, updated_at = ?2 WHERE uid = ?3')
        .bind(reward, now, session.user.uid)
        .run();
      const row = await env.DB.prepare('SELECT coins FROM user_data WHERE uid = ?1')
        .bind(session.user.uid)
        .first();
      const nextCoins = Math.max(0, Math.floor(Number(row?.coins) || 0));
      await updateProfileCoinsJson(env.DB, session.user.uid, nextCoins, now);
      await env.DB.prepare(
        'INSERT INTO economy_events (event_id, uid, kind, delta, meta_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
      )
        .bind(`ev_${crypto.randomUUID()}`, session.user.uid, 'match_win', reward, JSON.stringify({ dayKey }), now)
        .run();

      return jsonResponse(request, url, 200, {
        ok: true,
        reward,
        nextCoins,
        updatedAt: now,
      });
    }

    return jsonResponse(request, url, 404, {
      ok: false,
      error: 'not_found',
      messageFa: 'مسیر API یافت نشد.',
    });
  } catch (err) {
    console.error('API error:', path, err instanceof Error ? err.message : String(err));
    return jsonResponse(request, url, 500, {
      ok: false,
      error: 'internal_error',
      messageFa: 'خطای داخلی سرور رخ داد.',
    });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Phase 1/2 Cloudflare D1 API routes
    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env, url);
    }

    if (url.pathname === '/__fb/ping') {
      return new Response(
        JSON.stringify({ ok: true, edge: 'cf-pages', ts: Date.now() }),
        {
          status: 200,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store, no-cache, must-revalidate',
            'x-fb-proxy': '1',
          },
        },
      );
    }

    const rtdbShardPrefix = '/__fb/rtdb-s/';
    if (url.pathname.startsWith(rtdbShardPrefix)) {
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'access-control-allow-origin': request.headers.get('origin') || '*',
            'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
            'access-control-allow-headers':
              request.headers.get('access-control-request-headers') ||
              'Content-Type, Authorization, X-Goog-Api-Client, X-Firebase-Client',
            'access-control-max-age': '86400',
          },
        });
      }
      const after = url.pathname.slice(rtdbShardPrefix.length);
      const slashIdx = after.indexOf('/');
      const host = slashIdx === -1 ? after : after.slice(0, slashIdx);
      const restPath = slashIdx === -1 ? '' : after.slice(slashIdx + 1);
      if (
        !/^[a-z0-9-]+\.(?:europe-west1\.firebasedatabase\.app|firebaseio\.com)$/i.test(host)
      ) {
        return new Response('Forbidden host', { status: 403 });
      }
      const upstreamUrl = new URL(`https://${host}/${restPath}${url.search}`);
      const isWebSocket = (request.headers.get('upgrade') || '').toLowerCase() === 'websocket';
      if (isWebSocket) {
        const wsHeaders = buildUpstreamHeaders(request.headers, upstreamUrl);
        return fetch(new Request(upstreamUrl.toString(), { method: request.method, headers: wsHeaders }));
      }
      const upstreamHeaders = buildUpstreamHeaders(request.headers, upstreamUrl);
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
      const upstreamRes = await fetch(
        new Request(upstreamUrl.toString(), {
          method: request.method,
          headers: upstreamHeaders,
          body: hasBody ? request.body : undefined,
          redirect: 'follow',
        }),
      );
      const resHeaders = new Headers(upstreamRes.headers);
      resHeaders.set('cache-control', 'no-store');
      resHeaders.delete('content-encoding');
      resHeaders.delete('content-length');
      const body = upstreamRes.status === 204 || upstreamRes.status === 304 ? null : upstreamRes.body;
      return new Response(body, {
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        headers: resHeaders,
      });
    }

    for (const route of FB_PROXY_ROUTES) {
      if (url.pathname.startsWith(route.prefix)) {
        if (request.method === 'OPTIONS') {
          return new Response(null, {
            status: 204,
            headers: {
              'access-control-allow-origin': request.headers.get('origin') || '*',
              'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
              'access-control-allow-headers':
                request.headers.get('access-control-request-headers') ||
                'Content-Type, Authorization, X-Goog-Api-Client, X-Firebase-Client, X-Firebase-AppCheck, X-Goog-Request-Params',
              'access-control-max-age': '86400',
            },
          });
        }

        const restPath = url.pathname.slice(route.prefix.length);
        const upstreamUrl = new URL(route.target + restPath + url.search);
        const isWebSocket = (request.headers.get('upgrade') || '').toLowerCase() === 'websocket';

        if (isWebSocket) {
          const wsHeaders = buildUpstreamHeaders(request.headers, upstreamUrl);
          const wsReq = new Request(upstreamUrl.toString(), {
            method: request.method,
            headers: wsHeaders,
          });
          return fetch(wsReq);
        }

        const upstreamHeaders = buildUpstreamHeaders(request.headers, upstreamUrl);
        const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
        const upstreamReq = new Request(upstreamUrl.toString(), {
          method: request.method,
          headers: upstreamHeaders,
          body: hasBody ? request.body : undefined,
          redirect: 'follow',
        });

        const upstreamRes = await fetch(upstreamReq);
        const resHeaders = new Headers(upstreamRes.headers);
        resHeaders.set('cache-control', 'no-store');
        resHeaders.delete('content-encoding');
        resHeaders.delete('content-length');
        const body = upstreamRes.status === 204 || upstreamRes.status === 304 ? null : upstreamRes.body;
        return new Response(body, {
          status: upstreamRes.status,
          statusText: upstreamRes.statusText,
          headers: resHeaders,
        });
      }
    }

    const assetRes = await env.ASSETS.fetch(request);

    // Never return SPA index.html (text/html) for missing JS/CSS/MJS chunks after deploys!
    if (
      url.pathname.startsWith('/assets/') &&
      /\.(js|mjs|css|map|wasm)$/i.test(url.pathname)
    ) {
      const ct = (assetRes.headers.get('content-type') || '').toLowerCase();
      if (assetRes.status === 404 || ct.includes('text/html')) {
        return new Response('Chunk not found', {
          status: 404,
          headers: {
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'no-store',
          },
        });
      }
    }

    return assetRes;
  },
};
