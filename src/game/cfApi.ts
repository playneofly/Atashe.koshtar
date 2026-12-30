/**
 * Typed frontend client for the Cloudflare Pages D1 backend (/api/...).
 * Zero external Google/VPN dependencies — uses same-origin cookies and/or Bearer token.
 * Prepared for Phase 2 migration; keeps existing Firebase/Google flows intact.
 */

export interface CfAuthUser {
  uid: string;
  email: string | null;
  displayName: string;
  provider: 'email' | 'google' | 'phone' | string;
  photoURL: string | null;
  isVerified: boolean;
  isBanned: boolean;
  banReason: string | null;
  bannedUntil: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface CfApiErrorBody {
  ok: false;
  error?: string;
  messageFa?: string;
  bannedUntil?: number | null;
}

export class CfApiError extends Error {
  status: number;
  code: string;
  messageFa: string;

  constructor(status: number, code: string, messageFa: string) {
    super(messageFa || code || `HTTP ${status}`);
    this.name = 'CfApiError';
    this.status = status;
    this.code = code;
    this.messageFa = messageFa;
  }
}

export interface CfHealthResponse {
  ok: boolean;
  db: boolean;
  authConfigured: boolean;
  googleOAuthConfigured?: boolean;
  ts: number;
}

export interface CfAuthResponse {
  ok: true;
  user: CfAuthUser;
  token: string;
}

export interface CfMeResponse {
  ok: true;
  user: CfAuthUser;
}

export interface CfUserDataPayload {
  profile: Record<string, unknown>;
  cosmetics: Record<string, unknown>;
  favoriteLoadoutId: string;
  coins: number;
  updatedAt?: number;
}

export interface CfUserDataRecord extends CfUserDataPayload {
  adminAdjustedAt: number | null;
  subExpiresAtMs?: number | null;
  updatedAt: number;
}

export interface CfUserDataResponse {
  ok: true;
  exists: boolean;
  data: CfUserDataRecord | null;
}

export interface CfSaveUserDataResponse {
  ok: true;
  updatedAt: number;
  adminAdjustedAt: number | null;
  coins?: number;
  cosmetics?: Record<string, unknown>;
}

export interface CfRedeemResponse {
  ok: true;
  reward: number;
  nextCoins: number;
  updatedAt: number;
  messageFa: string;
}

export interface CfSubscriptionStatusResponse {
  ok: true;
  isSubscribed: boolean;
  subExpiresAtMs: number | null;
  daysLeft: number;
}

export interface CfPurchaseSubscriptionResponse {
  ok: true;
  nextCoins: number;
  newExpiresAtMs: number;
  messageFa: string;
}

export interface CfShopBuyResponse {
  ok: true;
  nextCoins: number;
  cosmetics: Record<string, unknown>;
  updatedAt: number;
}

export interface CfDrawSpinResponse {
  ok: true;
  chosenSkinId: string;
  slotIndex: number;
  pricePaid: number;
  usedFreeSpin: boolean;
  nextCoins: number;
  cosmetics: Record<string, unknown>;
  updatedAt: number;
}

export interface CfMissionClaimResponse {
  ok: true;
  reward: number;
  nextCoins: number;
  cosmetics: Record<string, unknown>;
  updatedAt: number;
}

export interface CfDailyGiftResponse {
  ok: true;
  reward: number;
  nextCoins: number;
  updatedAt: number;
  messageFa: string;
}

export interface CfMatchRewardResponse {
  ok: true;
  reward: number;
  nextCoins: number;
  updatedAt?: number;
}

export interface CfSmsQuotaResponse {
  ok: boolean;
  date: string;
  limit: number;
  used: number;
  remaining: number;
}

export interface CfSmsConsumeResponse extends CfSmsQuotaResponse {
  allowed: boolean;
  error?: string;
  messageFa?: string;
}

const DEFAULT_TIMEOUT_MS = 8000;
const CF_TOKEN_STORAGE_KEY = 'meydan_atash_cf_token_v1';

export function getCfSessionToken(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(CF_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage access issues
  }
  return null;
}

export function hasCfSessionToken(): boolean {
  return Boolean(getCfSessionToken());
}

export function isCfUserUid(uid: string | null | undefined): boolean {
  return typeof uid === 'string' && uid.startsWith('u_');
}

export function isCfApiHost(): boolean {
  if (typeof window === 'undefined' || typeof location === 'undefined') return false;
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return false;
  const host = (location.hostname || '').toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app')) {
    return false;
  }
  return true;
}

export function startCfGoogleOAuth(): void {
  if (typeof window === 'undefined' || typeof location === 'undefined') return;
  window.location.href = '/api/auth/google';
}

export function setCfSessionToken(token: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (token) {
      window.localStorage.setItem(CF_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(CF_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage access issues
  }
}

async function apiRequest<T>(
  path: string,
  options?: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    token?: string | null;
    timeoutMs?: number;
  },
): Promise<T> {
  const method = options?.method ?? 'GET';
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    typeof window !== 'undefined' && ctrl
      ? window.setTimeout(() => ctrl.abort(), timeoutMs)
      : null;

  const headers: Record<string, string> = {};
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const bearer = options?.token !== undefined ? options.token : getCfSessionToken();
  if (bearer) {
    headers['Authorization'] = `Bearer ${bearer}`;
  }

  try {
    const res = await fetch(path, {
      method,
      headers,
      credentials: 'include',
      cache: 'no-store',
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: ctrl?.signal,
    });

    const data = (await res.json().catch(() => null)) as (T & Partial<CfApiErrorBody>) | null;
    if (!res.ok) {
      throw new CfApiError(
        res.status,
        data?.error || `http_${res.status}`,
        data?.messageFa || 'خطا در ارتباط با سرور.',
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof CfApiError) throw err;
    const isAbort = err instanceof Error && err.name === 'AbortError';
    throw new CfApiError(
      0,
      isAbort ? 'timeout' : 'network_error',
      isAbort ? 'زمان پاسخ‌گویی سرور به پایان رسید.' : 'اتصال به سرور برقرار نشد.',
    );
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}

export async function cfHealth(): Promise<CfHealthResponse> {
  return apiRequest<CfHealthResponse>('/api/health', { method: 'GET', timeoutMs: 4000 });
}

export async function cfRegister(params: {
  email: string;
  password: string;
  displayName: string;
}): Promise<CfAuthResponse> {
  const res = await apiRequest<CfAuthResponse>('/api/auth/register', {
    method: 'POST',
    body: params,
  });
  if (res.token) setCfSessionToken(res.token);
  return res;
}

export async function cfLogin(params: {
  email: string;
  password: string;
}): Promise<CfAuthResponse> {
  const res = await apiRequest<CfAuthResponse>('/api/auth/login', {
    method: 'POST',
    body: params,
  });
  if (res.token) setCfSessionToken(res.token);
  return res;
}

export async function cfLogout(): Promise<void> {
  try {
    await apiRequest<{ ok: true }>('/api/auth/logout', { method: 'POST' });
  } finally {
    setCfSessionToken(null);
  }
}

export async function cfMe(): Promise<CfMeResponse> {
  return apiRequest<CfMeResponse>('/api/auth/me', { method: 'GET' });
}

export async function cfGetUserData(): Promise<CfUserDataResponse> {
  return apiRequest<CfUserDataResponse>('/api/user/data', { method: 'GET' });
}

export async function cfSaveUserData(payload: CfUserDataPayload): Promise<CfSaveUserDataResponse> {
  return apiRequest<CfSaveUserDataResponse>('/api/user/data', {
    method: 'PUT',
    body: payload,
  });
}

export async function cfGetSmsQuota(): Promise<CfSmsQuotaResponse> {
  return apiRequest<CfSmsQuotaResponse>('/api/quota/sms', { method: 'GET' });
}

export async function cfConsumeSmsQuota(): Promise<CfSmsConsumeResponse> {
  return apiRequest<CfSmsConsumeResponse>('/api/quota/sms/consume', { method: 'POST' });
}

export async function cfRefundSmsQuota(): Promise<CfSmsQuotaResponse> {
  return apiRequest<CfSmsQuotaResponse>('/api/quota/sms/refund', { method: 'POST' });
}

export async function cfRedeemPromoCode(code: string): Promise<CfRedeemResponse> {
  return apiRequest<CfRedeemResponse>('/api/redeem', {
    method: 'POST',
    body: { code },
  });
}

export async function cfGetSubscriptionStatus(): Promise<CfSubscriptionStatusResponse> {
  return apiRequest<CfSubscriptionStatusResponse>('/api/subscription/status', {
    method: 'GET',
  });
}

export async function cfPurchaseSubscription(): Promise<CfPurchaseSubscriptionResponse> {
  return apiRequest<CfPurchaseSubscriptionResponse>('/api/subscription/purchase', {
    method: 'POST',
  });
}

export async function cfShopBuy(params: {
  kind: 'knife' | 'character' | 'skin';
  itemId: string;
  team?: 'blue' | 'red';
}): Promise<CfShopBuyResponse> {
  return apiRequest<CfShopBuyResponse>('/api/shop/buy', {
    method: 'POST',
    body: params,
  });
}

export async function cfDrawSpin(params: {
  pool: 'galaxy' | 'ember_dragon';
  useFreeSpin?: boolean;
}): Promise<CfDrawSpinResponse> {
  return apiRequest<CfDrawSpinResponse>('/api/draw/spin', {
    method: 'POST',
    body: params,
  });
}

export async function cfClaimMission(missionId: string): Promise<CfMissionClaimResponse> {
  return apiRequest<CfMissionClaimResponse>('/api/rewards/mission-claim', {
    method: 'POST',
    body: { missionId },
  });
}

export async function cfClaimDailyGift(): Promise<CfDailyGiftResponse> {
  return apiRequest<CfDailyGiftResponse>('/api/rewards/daily-gift', {
    method: 'POST',
  });
}

export async function cfClaimMatchReward(won: boolean): Promise<CfMatchRewardResponse> {
  return apiRequest<CfMatchRewardResponse>('/api/rewards/match', {
    method: 'POST',
    body: { won },
  });
}
