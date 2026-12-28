import { BotDifficulty, GameSettings, MapId, ProfileStats, QualityLevel } from './types';

const SETTINGS_KEY = 'meydan_atash_settings_v2';
const PROFILE_KEY = 'meydan_atash_profile_v2';

export function detectDefaultTouch(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

export function detectDefaultQuality(): QualityLevel {
  if (typeof window === 'undefined') return 'medium';
  const isMobile = detectDefaultTouch() || window.innerWidth <= 920;
  return isMobile ? 'medium' : 'high';
}

export function getDefaultSettings(): GameSettings {
  return {
    sensitivity: 1.0,
    scopeSensitivity: 0.52,
    aimAssist: true,
    quality: detectDefaultQuality(),
    showTouchControls: 'auto',
    showTouchDebug: false,
    muted: false,
    mapId: 'harbor',
    difficulty: 'medium',
    favoriteLoadoutId: 'ak47',
    touchLayout: {
      buttonScale: 1.0,
      fireOffsetX: 12,
      fireOffsetY: 12,
      stickOffsetX: 12,
      stickOffsetY: 12,
    },
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function loadSettings(): GameSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw) as Partial<GameSettings>;
    const mapId: MapId =
      p.mapId === 'harbor' ||
      p.mapId === 'desert' ||
      p.mapId === 'industrial' ||
      p.mapId === 'karvansara' ||
      p.mapId === 'nightport'
        ? p.mapId
        : defaults.mapId;
    const difficulty: BotDifficulty =
      p.difficulty === 'easy' || p.difficulty === 'medium' || p.difficulty === 'hard' || p.difficulty === 'pro'
        ? p.difficulty
        : defaults.difficulty;
    const tl = p.touchLayout ?? defaults.touchLayout;
    return {
      sensitivity: typeof p.sensitivity === 'number' ? clamp(p.sensitivity, 0.25, 3.0) : defaults.sensitivity,
      scopeSensitivity: typeof p.scopeSensitivity === 'number' ? clamp(p.scopeSensitivity, 0.15, 2.5) : defaults.scopeSensitivity,
      aimAssist: typeof p.aimAssist === 'boolean' ? p.aimAssist : defaults.aimAssist,
      quality: p.quality === 'low' || p.quality === 'medium' || p.quality === 'high' ? p.quality : defaults.quality,
      showTouchControls:
        p.showTouchControls === 'on' || p.showTouchControls === 'off' || p.showTouchControls === 'auto'
          ? p.showTouchControls
          : defaults.showTouchControls,
      showTouchDebug: typeof p.showTouchDebug === 'boolean' ? p.showTouchDebug : defaults.showTouchDebug,
      muted: typeof p.muted === 'boolean' ? p.muted : defaults.muted,
      mapId,
      difficulty,
      favoriteLoadoutId: typeof p.favoriteLoadoutId === 'string' && p.favoriteLoadoutId ? p.favoriteLoadoutId : defaults.favoriteLoadoutId,
      touchLayout: {
        buttonScale: typeof tl.buttonScale === 'number' ? clamp(tl.buttonScale, 0.75, 1.35) : defaults.touchLayout.buttonScale,
        fireOffsetX: typeof tl.fireOffsetX === 'number' ? clamp(tl.fireOffsetX, 4, 80) : defaults.touchLayout.fireOffsetX,
        fireOffsetY: typeof tl.fireOffsetY === 'number' ? clamp(tl.fireOffsetY, 4, 90) : defaults.touchLayout.fireOffsetY,
        stickOffsetX: typeof tl.stickOffsetX === 'number' ? clamp(tl.stickOffsetX, 4, 80) : defaults.touchLayout.stickOffsetX,
        stickOffsetY: typeof tl.stickOffsetY === 'number' ? clamp(tl.stickOffsetY, 4, 90) : defaults.touchLayout.stickOffsetY,
      },
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function getEmptyProfile(): ProfileStats {
  return {
    matchesPlayed: 0,
    matchesWon: 0,
    roundsWon: 0,
    kills: 0,
    deaths: 0,
    headshots: 0,
    shotsFired: 0,
    shotsHit: 0,
    moneyEarned: 0,
    coins: 0,
    killsByWeapon: {},
  };
}

export function loadProfile(): ProfileStats {
  const empty = getEmptyProfile();
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return empty;
    const p = JSON.parse(raw) as Partial<ProfileStats>;
    return {
      matchesPlayed: Number(p.matchesPlayed) || 0,
      matchesWon: Number(p.matchesWon) || 0,
      roundsWon: Number(p.roundsWon) || 0,
      kills: Number(p.kills) || 0,
      deaths: Number(p.deaths) || 0,
      headshots: Number(p.headshots) || 0,
      shotsFired: Number(p.shotsFired) || 0,
      shotsHit: Number(p.shotsHit) || 0,
      moneyEarned: Number(p.moneyEarned) || 0,
      coins: Math.max(0, Math.floor(Number(p.coins) || 0)),
      killsByWeapon: p.killsByWeapon && typeof p.killsByWeapon === 'object' ? { ...p.killsByWeapon } : {},
    };
  } catch {
    return empty;
  }
}

export function saveProfile(profile: ProfileStats): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}
