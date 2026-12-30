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

  const requiresSecret = path.startsWith('/api/auth/') || path.startsWith('/api/user/');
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

      return jsonResponse(request, url, 200, {
        ok: true,
        exists: true,
        data: {
          profile,
          cosmetics,
          favoriteLoadoutId: row.favorite_loadout_id || 'ak47',
          coins: Number(row.coins) || 0,
          adminAdjustedAt: row.admin_adjusted_at ?? null,
          updatedAt: Number(row.updated_at) || 0,
        },
      });
    }

    // PUT /api/user/data (never overwrites admin_adjusted_at)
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

      const profileJson = JSON.stringify(
        body.profile && typeof body.profile === 'object' ? body.profile : {},
      );
      const cosmeticsJson = JSON.stringify(
        body.cosmetics && typeof body.cosmetics === 'object' ? body.cosmetics : {},
      );
      const favoriteLoadoutId =
        typeof body.favoriteLoadoutId === 'string' && body.favoriteLoadoutId.trim()
          ? body.favoriteLoadoutId.trim().slice(0, 64)
          : 'ak47';
      const coins = Math.max(0, Math.floor(Number(body.coins) || 0));
      const updatedAt =
        typeof body.updatedAt === 'number' && Number.isFinite(body.updatedAt) && body.updatedAt > 0
          ? Math.floor(body.updatedAt)
          : Date.now();

      await env.DB.prepare(
        `INSERT INTO user_data (
           uid, profile_json, cosmetics_json, favorite_loadout_id, coins, admin_adjusted_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, NULL, ?6)
         ON CONFLICT(uid) DO UPDATE SET
           profile_json = excluded.profile_json,
           cosmetics_json = excluded.cosmetics_json,
           favorite_loadout_id = excluded.favorite_loadout_id,
           coins = excluded.coins,
           updated_at = excluded.updated_at`,
      )
        .bind(session.user.uid, profileJson, cosmeticsJson, favoriteLoadoutId, coins, updatedAt)
        .run();

      const current = await env.DB.prepare(
        'SELECT admin_adjusted_at, updated_at FROM user_data WHERE uid = ?1',
      )
        .bind(session.user.uid)
        .first();

      return jsonResponse(request, url, 200, {
        ok: true,
        updatedAt: current ? Number(current.updated_at) || updatedAt : updatedAt,
        adminAdjustedAt: current ? current.admin_adjusted_at ?? null : null,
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
