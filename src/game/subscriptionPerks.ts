import { toFaDigits } from './rules';
import { ProfileStats } from './types';

export interface SubscriptionPerksConfig {
  fireTick: boolean;
  gradientName: boolean;
  mvpEntrance: boolean;
  doubleRewards: boolean;
  freeSpinEnabled: boolean;
  extraMissions: boolean;
  detailedStatsEnabled: boolean;
  emotesEnabled: boolean;
  activeEmoteId: string;
  dailyGiftEnabled: boolean;
  skipMissionEnabled: boolean;
  killSoundEnabled: boolean;
  mvpMusicEnabled: boolean;
  profileCard: boolean;
  killSound: 'default' | 'laser' | 'katana' | 'dragon' | 'golden_coin';
  mvpMusic: 'default' | 'fire_anthem' | 'epic_synth' | 'cyber_victory';
  lastDailyGiftDateKey?: string;
  lastFreeSpinDateKey?: string;
  lastSkipMissionDateKey?: string;
  /** Map of replaced missionId -> replacement mission definition id for today */
  replacedMissions?: Record<string, string>;
  replacedMissionsDayKey?: string;
}

export interface EmoteDef {
  id: string;
  nameFa: string;
  emoji: string;
  color: string;
}

export const CARTOON_EMOTES: EmoteDef[] = [
  { id: 'laugh', nameFa: 'خنده شیطانی', emoji: '🤣', color: '#FFD54F' },
  { id: 'fire', nameFa: 'خشم آتشین', emoji: '🔥', color: '#FF4757' },
  { id: 'cool', nameFa: 'عینک خفن', emoji: '😎', color: '#2ED573' },
  { id: 'shocked', nameFa: 'وحشت‌زده', emoji: '😱', color: '#70A1FF' },
  { id: 'chicken', nameFa: 'مرغ ترسو', emoji: '🍗', color: '#FFA502' },
  { id: 'crown', nameFa: 'پادشاه میدان', emoji: '👑', color: '#ECCC68' },
];

export const KILL_SOUND_OPTIONS = [
  { id: 'default', nameFa: 'پیش‌فرض (چایم متالیک)', descFa: 'صدای کلاسیک تایید کیل' },
  { id: 'laser', nameFa: 'لیزر سایبری', descFa: 'شلیک لیزر کوتاه با فرکانس بالا' },
  { id: 'katana', nameFa: 'برش کاتانا', descFa: 'برخورد و چرخش تیغه برنده' },
  { id: 'dragon', nameFa: 'غرش اژدها', descFa: 'انفجار آتشین با بیس عمیق' },
  { id: 'golden_coin', nameFa: 'سکه آرکید طلایی', descFa: 'صدای شیرین دریافت سکه دوتایی' },
] as const;

export const MVP_MUSIC_OPTIONS = [
  { id: 'default', nameFa: 'سرود پیروزی کلاسیک', descFa: 'سه‌صدایی برنجی پیروزمندانه' },
  { id: 'fire_anthem', nameFa: 'مارش آتشین آتشی ویژه', descFa: 'آرپژهای شورانگیز پرانرژی و افتخارآمیز' },
  { id: 'epic_synth', nameFa: 'سینت‌ویو حماسی', descFa: 'تم رترو سایبرپانک با بیس کوبنده' },
  { id: 'cyber_victory', nameFa: 'فانفار سایبری', descFa: 'پژواک پیروزی مدرن و کریستالی' },
] as const;

const PERKS_STORAGE_KEY = 'atashi_vizheh_perks_v1';
export const PERKS_UPDATED_EVENT = 'atashi-perks-updated';

let runtimeSubscribed = false;

export function setActiveSubscriptionFlag(active: boolean): void {
  runtimeSubscribed = Boolean(active);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PERKS_UPDATED_EVENT));
  }
}

export function isSubscriptionRuntimeActive(): boolean {
  return runtimeSubscribed;
}

export const DEFAULT_PERKS_CONFIG: SubscriptionPerksConfig = {
  fireTick: true,
  gradientName: true,
  mvpEntrance: true,
  doubleRewards: true,
  freeSpinEnabled: true,
  extraMissions: true,
  detailedStatsEnabled: true,
  emotesEnabled: true,
  activeEmoteId: 'laugh',
  dailyGiftEnabled: true,
  skipMissionEnabled: true,
  killSoundEnabled: true,
  mvpMusicEnabled: true,
  profileCard: true,
  killSound: 'default',
  mvpMusic: 'default',
};

/**
 * Computes calendar date key YYYY-MM-DD in Asia/Tehran timezone.
 * Resets daily at 00:00 Tehran time.
 */
export function getTehranDateKey(nowMs = Date.now()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date(nowMs));
  } catch {
    const tehranOffsetMs = (3 * 60 + 30) * 60 * 1000;
    const d = new Date(nowMs + tehranOffsetMs);
    return d.toISOString().slice(0, 10);
  }
}

export function loadSubscriptionPerks(): SubscriptionPerksConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_PERKS_CONFIG };
  try {
    const raw = localStorage.getItem(PERKS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PERKS_CONFIG };
    const parsed = JSON.parse(raw) as Partial<SubscriptionPerksConfig>;
    return {
      ...DEFAULT_PERKS_CONFIG,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_PERKS_CONFIG };
  }
}

export function saveSubscriptionPerks(updates: Partial<SubscriptionPerksConfig>): SubscriptionPerksConfig {
  const current = loadSubscriptionPerks();
  const next: SubscriptionPerksConfig = {
    ...current,
    ...updates,
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PERKS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(PERKS_UPDATED_EVENT));
    } catch {}
  }
  return next;
}

export function canClaimDailyGift(perks: SubscriptionPerksConfig, nowMs = Date.now()): boolean {
  const todayKey = getTehranDateKey(nowMs);
  return perks.lastDailyGiftDateKey !== todayKey;
}

export function claimDailyGift(
  currentCoins: number,
  nowMs = Date.now(),
): {
  ok: boolean;
  coinsAwarded: number;
  nextCoins: number;
  messageFa: string;
} {
  const perks = loadSubscriptionPerks();
  const todayKey = getTehranDateKey(nowMs);
  if (perks.lastDailyGiftDateKey === todayKey) {
    return {
      ok: false,
      coinsAwarded: 0,
      nextCoins: currentCoins,
      messageFa: 'جعبه هدیه امروز قبلاً دریافت شده است. لطفاً فردا ساعت ۰۰:۰۰ بامداد تهران مراجعه کنید.',
    };
  }

  // Random reward between 5,000 and 25,000 in steps of 500
  const step = Math.floor(Math.random() * 41); // 0 to 40
  const coinsAwarded = 5000 + step * 500;
  const nextCoins = currentCoins + coinsAwarded;

  saveSubscriptionPerks({ lastDailyGiftDateKey: todayKey });

  return {
    ok: true,
    coinsAwarded,
    nextCoins,
    messageFa: `جعبه هدیه روزانه باز شد! ${toFaDigits(coinsAwarded.toLocaleString('en-US'))} پوکه دریافت کردید!`,
  };
}

export function canClaimDailyFreeSpin(perks: SubscriptionPerksConfig, nowMs = Date.now()): boolean {
  const todayKey = getTehranDateKey(nowMs);
  return perks.lastFreeSpinDateKey !== todayKey;
}

export function recordFreeSpinClaimed(nowMs = Date.now()): void {
  const todayKey = getTehranDateKey(nowMs);
  saveSubscriptionPerks({ lastFreeSpinDateKey: todayKey });
}

export function canSkipDailyMission(perks: SubscriptionPerksConfig, nowMs = Date.now()): boolean {
  const todayKey = getTehranDateKey(nowMs);
  return perks.lastSkipMissionDateKey !== todayKey;
}

export function getReplacedMissionsToday(perks: SubscriptionPerksConfig, nowMs = Date.now()): Record<string, string> {
  const todayKey = getTehranDateKey(nowMs);
  if (perks.replacedMissionsDayKey !== todayKey || !perks.replacedMissions) return {};
  return perks.replacedMissions;
}

export function recordDailyMissionReplaced(
  originalMissionId: string,
  replacementMissionId: string,
  nowMs = Date.now(),
): SubscriptionPerksConfig {
  const todayKey = getTehranDateKey(nowMs);
  const current = loadSubscriptionPerks();
  const prevMap = current.replacedMissionsDayKey === todayKey && current.replacedMissions ? current.replacedMissions : {};
  return saveSubscriptionPerks({
    lastSkipMissionDateKey: todayKey,
    replacedMissionsDayKey: todayKey,
    replacedMissions: {
      ...prevMap,
      [originalMissionId]: replacementMissionId,
    },
  });
}

export function computePlayerRank(profile: Partial<ProfileStats> & { kills?: number; headshots?: number; roundsWon?: number; matchesWon?: number }): {
  xp: number;
  level: number;
  titleFa: string;
  colorHex: string;
} {
  const kills = Math.max(0, Math.floor(Number(profile.kills) || 0));
  const headshots = Math.max(0, Math.floor(Number(profile.headshots) || 0));
  const roundsWon = Math.max(0, Math.floor(Number(profile.roundsWon) || 0));
  const matchesWon = Math.max(0, Math.floor(Number(profile.matchesWon) || 0));
  const xp = kills * 25 + headshots * 15 + roundsWon * 40 + matchesWon * 120;
  const level = Math.max(1, Math.floor(xp / 250) + 1);

  if (xp >= 5000) return { xp, level, titleFa: 'افسانه آتش', colorHex: '#FF4757' };
  if (xp >= 2800) return { xp, level, titleFa: 'استاد میدان', colorHex: '#FFA502' };
  if (xp >= 1500) return { xp, level, titleFa: 'فرمانده نخبه', colorHex: '#A29BFE' };
  if (xp >= 700) return { xp, level, titleFa: 'تک‌تیرانداز', colorHex: '#0EA5E9' };
  if (xp >= 250) return { xp, level, titleFa: 'مبارز باتجربه', colorHex: '#2ED573' };
  return { xp, level, titleFa: 'تازه‌کار', colorHex: '#95A5A6' };
}
