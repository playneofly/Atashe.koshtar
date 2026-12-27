import {
  LobbyData,
  LobbyPlayer,
  LobbySettings,
  ONLINE_MAX_PER_TEAM,
  ONLINE_MAX_PLAYERS,
} from './onlineTypes';
import { TeamId } from './types';

export const QUICK_CHAT_PRESETS: string[] = [
  'سلام!',
  'بزن بریم!',
  'آماده‌ام!',
  'یه لحظه صبر کنید',
  'برید سایت A',
  'برید سایت B',
  'نقشه رو عوض کن',
  'آفرین!',
];

export const DEFAULT_LOBBY_SETTINGS: LobbySettings = {
  mapId: 'harbor',
  roundsToWin: 6,
  fillBots: true,
  botDifficulty: 'medium',
  friendlyFire: false,
};

export const ROUND_WIN_OPTIONS = [4, 6, 8, 12] as const;

export function generateLobbyCode(): string {
  const n = Math.floor(100000 + Math.random() * 900000);
  return String(n);
}

/**
 * Converts Persian/Arabic digits to ASCII digits and returns a clean 6-digit lobby code or null.
 */
export function normalizeLobbyCode(raw: string): string | null {
  if (!raw) return null;
  const ascii = raw
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\D/g, '');
  return /^\d{6}$/.test(ascii) ? ascii : null;
}

export function buildInviteUrl(code: string, baseHref?: string): string {
  const origin =
    baseHref ??
    (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : 'https://example.com/');
  const url = new URL(origin);
  url.searchParams.set('lobby', code);
  return url.toString();
}

export function parseLobbyCodeFromUrl(href: string): string | null {
  try {
    const url = new URL(href);
    return normalizeLobbyCode(url.searchParams.get('lobby') ?? '');
  } catch {
    return null;
  }
}

export function countTeamPlayers(players: Record<string, LobbyPlayer> | undefined, team: TeamId): number {
  if (!players) return 0;
  let count = 0;
  for (const p of Object.values(players)) {
    if (p && p.team === team) count += 1;
  }
  return count;
}

export function canJoinTeam(
  players: Record<string, LobbyPlayer> | undefined,
  team: TeamId,
  uid?: string,
): boolean {
  if (!players) return true;
  let count = 0;
  for (const p of Object.values(players)) {
    if (!p) continue;
    if (uid && p.uid === uid) continue;
    if (p.team === team) count += 1;
  }
  return count < ONLINE_MAX_PER_TEAM;
}

export function isLobbyFull(players: Record<string, LobbyPlayer> | undefined): boolean {
  if (!players) return false;
  return Object.values(players).filter(Boolean).length >= ONLINE_MAX_PLAYERS;
}

export function pickBalancedTeam(players: Record<string, LobbyPlayer> | undefined): TeamId | null {
  const blue = countTeamPlayers(players, 'blue');
  const red = countTeamPlayers(players, 'red');
  if (blue >= ONLINE_MAX_PER_TEAM && red >= ONLINE_MAX_PER_TEAM) return null;
  if (blue <= red && blue < ONLINE_MAX_PER_TEAM) return 'blue';
  if (red < ONLINE_MAX_PER_TEAM) return 'red';
  return 'blue';
}

export function canHostStartLobby(
  lobby: LobbyData | null,
  myUid: string | null,
): { ok: boolean; reasonFa: string | null } {
  if (!lobby || !myUid) return { ok: false, reasonFa: 'لابی آماده نیست' };
  if (lobby.hostUid !== myUid) return { ok: false, reasonFa: 'فقط میزبان می‌تواند بازی را شروع کند' };
  if (lobby.status !== 'lobby') return { ok: false, reasonFa: 'بازی در حال شروع است' };

  const allPlayers = Object.values(lobby.players ?? {}).filter(Boolean);
  if (allPlayers.length === 0) return { ok: false, reasonFa: 'بازیکنی در لابی نیست' };

  const others = allPlayers.filter((p) => p.uid !== lobby.hostUid);
  const unready = others.filter((p) => !p.ready);
  if (unready.length > 0) {
    return { ok: false, reasonFa: `منتظر آماده شدن ${unready.length} بازیکن دیگر هستید` };
  }

  return { ok: true, reasonFa: null };
}

export function areAllPlayersLoaded(players: Record<string, LobbyPlayer> | undefined): boolean {
  if (!players) return false;
  const list = Object.values(players).filter(Boolean);
  if (list.length === 0) return false;
  return list.every((p) => p.loaded);
}

/**
 * Selects the next host when the current host leaves or disconnects (earliest joined remaining player).
 */
export function selectNextHostUid(
  players: Record<string, LobbyPlayer> | undefined,
  excludedUid: string,
): string | null {
  if (!players) return null;
  const candidates = Object.values(players)
    .filter((p): p is LobbyPlayer => Boolean(p && p.uid !== excludedUid))
    .sort((a, b) => a.joinedAt - b.joinedAt);
  return candidates[0]?.uid ?? null;
}

export function sanitizeQuickChatText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function mapRtdbErrorFa(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (/PERMISSION_DENIED/i.test(raw)) {
    return 'دسترسی به دیتابیس آنلاین مجاز نیست. لطفاً قوانین Realtime Database را در Firebase Console منتشر کنید.';
  }
  if (/network|offline|disconnected/i.test(raw)) {
    return 'اتصال به سرور آنلاین برقرار نشد. اینترنت خود را بررسی کنید.';
  }
  if (/LOBBY_NOT_FOUND/i.test(raw)) {
    return 'لابی با این کد پیدا نشد. کد ۶ رقمی را بررسی کنید.';
  }
  if (/LOBBY_FULL/i.test(raw)) {
    return 'ظرفیت این لابی تکمیل است (حداکثر ۱۰ بازیکن).';
  }
  if (/LOBBY_KICKED/i.test(raw)) {
    return 'شما توسط میزبان از این لابی اخراج شده‌اید.';
  }
  if (/LOBBY_ALREADY_STARTED/i.test(raw)) {
    return 'این مسابقه قبلاً شروع شده است.';
  }
  return 'خطا در اتصال آنلاین. لطفاً دوباره تلاش کنید.';
}

export function pingColorClass(pingMs: number): string {
  if (pingMs <= 0) return 'text-[#90A4AE]';
  if (pingMs < 85) return 'text-[#2ED573]';
  if (pingMs < 170) return 'text-[#FFD54F]';
  return 'text-[#FF5252]';
}

export function connectionLabelFa(type: LobbyPlayer['connectionType']): string {
  if (type === 'host') return 'میزبان';
  if (type === 'webrtc') return 'P2P';
  if (type === 'relay') return 'Relay';
  return 'در حال اتصال';
}
