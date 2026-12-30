import { ArsenalItem, GrenadeKind } from './arsenal';
import { SkinTier } from './cosmetics';
import { isSubscriptionRuntimeActive, loadSubscriptionPerks } from './subscriptionPerks';

export type WeaponMp3Key = 'pistol' | 'smg' | 'rifle' | 'sniper' | 'shotgun';

export const WEAPON_MP3_URLS: Record<WeaponMp3Key, string> = {
  pistol: '/sounds/pistol.mp3',
  smg: '/sounds/smg.mp3',
  rifle: '/sounds/rifle.mp3',
  sniper: '/sounds/sniper.mp3',
  shotgun: '/sounds/shotgun.mp3',
};

export interface AudioSkinLike {
  id?: string;
  tier?: SkinTier | string;
  pattern?: string;
  emberDragon?: boolean;
  saturnRings?: boolean;
}

/**
 * Maps normal firearms to their shared MP3 fire sample.
 * LMGs share the heavy rifle sample; equipment/knife/taser return null.
 */
export function resolveWeaponSoundCategory(item: Pick<ArsenalItem, 'subType'>): WeaponMp3Key | null {
  switch (item.subType) {
    case 'pistol':
      return 'pistol';
    case 'smg':
      return 'smg';
    case 'rifle':
    case 'mg':
      return 'rifle';
    case 'sniper':
      return 'sniper';
    case 'shotgun':
      return 'shotgun';
    default:
      return null;
  }
}

/**
 * Returns true for any skin that MUST bypass normal MP3 weapon sounds and use
 * its own unique synthesized audio (all mythic skins + karambit galaxy).
 */
export function isMythicAudioSkin(skin?: AudioSkinLike | null): boolean {
  if (!skin) return false;
  if (skin.tier === 'mythic') return true;
  if (skin.emberDragon || skin.saturnRings) return true;
  const id = skin.id ?? '';
  return (
    id === 'awp_saturn' ||
    id === 'm4a1s_ember_dragon' ||
    id === 'knife_karambit_galaxy' ||
    id.includes('karambit_galaxy')
  );
}

export interface WeaponSoundProfile {
  clickHz: number;
  clickVol: number;
  noiseHz: number;
  noiseQ: number;
  noiseDur: number;
  noiseVol: number;
  thumpF0: number;
  thumpF1: number;
  thumpDur: number;
  thumpVol: number;
  tailDur: number;
  tailVol: number;
  echoDelay?: number;
  echoGain?: number;
  mech?: 'bolt' | 'pump' | 'rattle' | 'revolver';
}

const DEFAULT_PROFILE: WeaponSoundProfile = {
  clickHz: 1850, clickVol: 0.14,
  noiseHz: 1950, noiseQ: 0.8, noiseDur: 0.085, noiseVol: 0.24,
  thumpF0: 250, thumpF1: 72, thumpDur: 0.08, thumpVol: 0.16,
  tailDur: 0.14, tailVol: 0.08,
};

export const WEAPON_SOUND_PROFILES: Record<string, WeaponSoundProfile> = {
  // === PISTOLS (sharp & short; suppressed muffled; Deagle/R8 deep & loud) ===
  glock18:       { clickHz: 2400, clickVol: 0.14, noiseHz: 2450, noiseQ: 1.0, noiseDur: 0.055, noiseVol: 0.19, thumpF0: 360, thumpF1: 110, thumpDur: 0.05, thumpVol: 0.12, tailDur: 0.09, tailVol: 0.05 },
  usps:          { clickHz: 1400, clickVol: 0.11, noiseHz: 1350, noiseQ: 1.8, noiseDur: 0.048, noiseVol: 0.12, thumpF0: 230, thumpF1: 95,  thumpDur: 0.045, thumpVol: 0.1,  tailDur: 0.06, tailVol: 0.025 },
  p2000:         { clickHz: 2200, clickVol: 0.14, noiseHz: 2200, noiseQ: 0.9, noiseDur: 0.06,  noiseVol: 0.2,  thumpF0: 340, thumpF1: 105, thumpDur: 0.055, thumpVol: 0.13, tailDur: 0.1,  tailVol: 0.055 },
  p250:          { clickHz: 2100, clickVol: 0.15, noiseHz: 2050, noiseQ: 0.9, noiseDur: 0.068, noiseVol: 0.22, thumpF0: 300, thumpF1: 92,  thumpDur: 0.062, thumpVol: 0.15, tailDur: 0.11, tailVol: 0.06 },
  dual_berettas: { clickHz: 2550, clickVol: 0.15, noiseHz: 2600, noiseQ: 1.1, noiseDur: 0.058, noiseVol: 0.2,  thumpF0: 380, thumpF1: 118, thumpDur: 0.052, thumpVol: 0.13, tailDur: 0.1,  tailVol: 0.05 },
  fiveseven:     { clickHz: 2900, clickVol: 0.16, noiseHz: 2950, noiseQ: 1.2, noiseDur: 0.062, noiseVol: 0.21, thumpF0: 420, thumpF1: 130, thumpDur: 0.05, thumpVol: 0.12, tailDur: 0.11, tailVol: 0.055 },
  tec9:          { clickHz: 2300, clickVol: 0.15, noiseHz: 2280, noiseQ: 0.8, noiseDur: 0.065, noiseVol: 0.21, thumpF0: 330, thumpF1: 98,  thumpDur: 0.058, thumpVol: 0.14, tailDur: 0.11, tailVol: 0.055 },
  cz75:          { clickHz: 2650, clickVol: 0.14, noiseHz: 2500, noiseQ: 1.0, noiseDur: 0.052, noiseVol: 0.19, thumpF0: 370, thumpF1: 115, thumpDur: 0.048, thumpVol: 0.12, tailDur: 0.09, tailVol: 0.045 },
  deagle:        { clickHz: 1650, clickVol: 0.2,  noiseHz: 1350, noiseQ: 0.65, noiseDur: 0.18, noiseVol: 0.36, thumpF0: 195, thumpF1: 48,  thumpDur: 0.18, thumpVol: 0.28, tailDur: 0.34, tailVol: 0.16, echoDelay: 0.14, echoGain: 0.26 },
  r8_revolver:   { clickHz: 1550, clickVol: 0.21, noiseHz: 1200, noiseQ: 0.6, noiseDur: 0.21, noiseVol: 0.38, thumpF0: 175, thumpF1: 42,  thumpDur: 0.2,  thumpVol: 0.3,  tailDur: 0.38, tailVol: 0.18, echoDelay: 0.16, echoGain: 0.28, mech: 'revolver' },

  // === SMGs (thin & fast; MP5-SD muffled) ===
  mac10:         { clickHz: 3100, clickVol: 0.13, noiseHz: 2900, noiseQ: 1.4, noiseDur: 0.044, noiseVol: 0.17, thumpF0: 440, thumpF1: 145, thumpDur: 0.04, thumpVol: 0.1,  tailDur: 0.07, tailVol: 0.035 },
  mp9:           { clickHz: 3300, clickVol: 0.13, noiseHz: 3150, noiseQ: 1.5, noiseDur: 0.042, noiseVol: 0.16, thumpF0: 470, thumpF1: 158, thumpDur: 0.038, thumpVol: 0.09, tailDur: 0.068, tailVol: 0.03 },
  mp7:           { clickHz: 2950, clickVol: 0.14, noiseHz: 2700, noiseQ: 1.2, noiseDur: 0.048, noiseVol: 0.18, thumpF0: 410, thumpF1: 132, thumpDur: 0.044, thumpVol: 0.11, tailDur: 0.08, tailVol: 0.04 },
  mp5sd:         { clickHz: 1300, clickVol: 0.09, noiseHz: 1200, noiseQ: 1.9, noiseDur: 0.042, noiseVol: 0.11, thumpF0: 215, thumpF1: 90,  thumpDur: 0.04, thumpVol: 0.09, tailDur: 0.05, tailVol: 0.02 },
  ump45:         { clickHz: 2100, clickVol: 0.15, noiseHz: 1850, noiseQ: 0.9, noiseDur: 0.068, noiseVol: 0.22, thumpF0: 295, thumpF1: 88,  thumpDur: 0.062, thumpVol: 0.15, tailDur: 0.11, tailVol: 0.06 },
  p90:           { clickHz: 3400, clickVol: 0.14, noiseHz: 3300, noiseQ: 1.3, noiseDur: 0.045, noiseVol: 0.18, thumpF0: 455, thumpF1: 150, thumpDur: 0.04, thumpVol: 0.1,  tailDur: 0.075, tailVol: 0.038 },
  pp_bizon:      { clickHz: 2750, clickVol: 0.13, noiseHz: 2600, noiseQ: 1.3, noiseDur: 0.046, noiseVol: 0.17, thumpF0: 390, thumpF1: 128, thumpDur: 0.042, thumpVol: 0.11, tailDur: 0.075, tailVol: 0.035 },

  // === SHOTGUNS (wide boom) ===
  nova:          { clickHz: 1100, clickVol: 0.18, noiseHz: 860,  noiseQ: 0.45, noiseDur: 0.26, noiseVol: 0.38, thumpF0: 145, thumpF1: 36, thumpDur: 0.24, thumpVol: 0.3,  tailDur: 0.38, tailVol: 0.18, echoDelay: 0.13, echoGain: 0.24, mech: 'pump' },
  xm1014:        { clickHz: 1250, clickVol: 0.18, noiseHz: 940,  noiseQ: 0.5,  noiseDur: 0.22, noiseVol: 0.35, thumpF0: 162, thumpF1: 42, thumpDur: 0.19, thumpVol: 0.27, tailDur: 0.31, tailVol: 0.15, echoDelay: 0.11, echoGain: 0.2 },
  mag7:          { clickHz: 1200, clickVol: 0.19, noiseHz: 880,  noiseQ: 0.48, noiseDur: 0.24, noiseVol: 0.37, thumpF0: 152, thumpF1: 38, thumpDur: 0.22, thumpVol: 0.28, tailDur: 0.35, tailVol: 0.17, echoDelay: 0.12, echoGain: 0.22, mech: 'pump' },
  sawed_off:     { clickHz: 980,  clickVol: 0.2,  noiseHz: 760,  noiseQ: 0.4,  noiseDur: 0.3,  noiseVol: 0.42, thumpF0: 128, thumpF1: 30, thumpDur: 0.26, thumpVol: 0.32, tailDur: 0.44, tailVol: 0.2,  echoDelay: 0.15, echoGain: 0.28, mech: 'pump' },

  // === MACHINE GUNS (mechanical rattle) ===
  m249:          { clickHz: 1950, clickVol: 0.18, noiseHz: 1520, noiseQ: 0.7, noiseDur: 0.105, noiseVol: 0.29, thumpF0: 210, thumpF1: 58, thumpDur: 0.095, thumpVol: 0.2,  tailDur: 0.2,  tailVol: 0.1,  echoDelay: 0.1, echoGain: 0.16, mech: 'rattle' },
  negev:         { clickHz: 2100, clickVol: 0.18, noiseHz: 1620, noiseQ: 0.75, noiseDur: 0.095, noiseVol: 0.27, thumpF0: 225, thumpF1: 64, thumpDur: 0.088, thumpVol: 0.19, tailDur: 0.18, tailVol: 0.09, echoDelay: 0.09, echoGain: 0.14, mech: 'rattle' },

  // === RIFLES (AK heavy crack, M4 crisp, M4A1-S muffled) ===
  galil:         { clickHz: 2050, clickVol: 0.16, noiseHz: 1750, noiseQ: 0.75, noiseDur: 0.09,  noiseVol: 0.26, thumpF0: 255, thumpF1: 68, thumpDur: 0.082, thumpVol: 0.18, tailDur: 0.17, tailVol: 0.09, echoDelay: 0.09, echoGain: 0.15 },
  famas:         { clickHz: 2350, clickVol: 0.15, noiseHz: 2150, noiseQ: 0.9,  noiseDur: 0.075, noiseVol: 0.24, thumpF0: 310, thumpF1: 86, thumpDur: 0.07,  thumpVol: 0.15, tailDur: 0.14, tailVol: 0.075 },
  ak47:          { clickHz: 1750, clickVol: 0.2,  noiseHz: 1480, noiseQ: 0.62, noiseDur: 0.115, noiseVol: 0.33, thumpF0: 215, thumpF1: 54, thumpDur: 0.1,   thumpVol: 0.24, tailDur: 0.24, tailVol: 0.13, echoDelay: 0.11, echoGain: 0.22 },
  m4a4:          { clickHz: 2450, clickVol: 0.17, noiseHz: 2180, noiseQ: 0.88, noiseDur: 0.078, noiseVol: 0.25, thumpF0: 305, thumpF1: 88, thumpDur: 0.072, thumpVol: 0.16, tailDur: 0.16, tailVol: 0.085, echoDelay: 0.08, echoGain: 0.13 },
  m4a1s:         { clickHz: 1420, clickVol: 0.11, noiseHz: 1420, noiseQ: 1.85, noiseDur: 0.052, noiseVol: 0.13, thumpF0: 235, thumpF1: 96, thumpDur: 0.048, thumpVol: 0.11, tailDur: 0.07, tailVol: 0.028 },
  sg553:         { clickHz: 1920, clickVol: 0.18, noiseHz: 1620, noiseQ: 0.72, noiseDur: 0.098, noiseVol: 0.29, thumpF0: 240, thumpF1: 64, thumpDur: 0.09,  thumpVol: 0.2,  tailDur: 0.2,  tailVol: 0.1,  echoDelay: 0.1, echoGain: 0.18 },
  aug:           { clickHz: 2280, clickVol: 0.16, noiseHz: 1980, noiseQ: 0.85, noiseDur: 0.082, noiseVol: 0.25, thumpF0: 288, thumpF1: 80, thumpDur: 0.076, thumpVol: 0.16, tailDur: 0.16, tailVol: 0.085, echoDelay: 0.08, echoGain: 0.14 },

  // === SNIPERS (AWP huge with long echo!) ===
  ssg08:         { clickHz: 1650, clickVol: 0.19, noiseHz: 1380, noiseQ: 0.58, noiseDur: 0.26, noiseVol: 0.34, thumpF0: 195, thumpF1: 42, thumpDur: 0.22, thumpVol: 0.25, tailDur: 0.48, tailVol: 0.2,  echoDelay: 0.16, echoGain: 0.28, mech: 'bolt' },
  awp:           { clickHz: 1350, clickVol: 0.24, noiseHz: 980,  noiseQ: 0.42, noiseDur: 0.44, noiseVol: 0.46, thumpF0: 148, thumpF1: 28, thumpDur: 0.38, thumpVol: 0.36, tailDur: 0.92, tailVol: 0.28, echoDelay: 0.22, echoGain: 0.38, mech: 'bolt' },
  g3sg1:         { clickHz: 1720, clickVol: 0.18, noiseHz: 1460, noiseQ: 0.65, noiseDur: 0.18, noiseVol: 0.31, thumpF0: 205, thumpF1: 50, thumpDur: 0.16, thumpVol: 0.23, tailDur: 0.34, tailVol: 0.16, echoDelay: 0.14, echoGain: 0.22 },
  scar20:        { clickHz: 1820, clickVol: 0.18, noiseHz: 1580, noiseQ: 0.68, noiseDur: 0.17, noiseVol: 0.3,  thumpF0: 220, thumpF1: 54, thumpDur: 0.15, thumpVol: 0.22, tailDur: 0.32, tailVol: 0.15, echoDelay: 0.13, echoGain: 0.2 },
};

export class FpsAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private weaponBuffers = new Map<WeaponMp3Key, AudioBuffer>();
  private weaponBufferPromises = new Map<WeaponMp3Key, Promise<AudioBuffer | null>>();
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private muted = false;
  private autoUnlockBound = false;

  constructor() {
    this.bindAutoUnlock();
  }

  private bindAutoUnlock(): void {
    if (this.autoUnlockBound || typeof window === 'undefined') return;
    this.autoUnlockBound = true;
    const onGesture = () => {
      this.unlock();
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', onGesture);
        window.removeEventListener('touchstart', onGesture);
        window.removeEventListener('keydown', onGesture);
      }
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('touchstart', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const len = Math.floor(ctx.sampleRate * 1.1);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  private getOutput(ctx: AudioContext): AudioNode {
    if (!this.masterGain) {
      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : 1.28;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 12;
        comp.ratio.value = 6;
        comp.attack.value = 0.003;
        comp.release.value = 0.12;
        comp.connect(gain);
        gain.connect(ctx.destination);
        this.compressor = comp;
      } else {
        gain.connect(ctx.destination);
      }
      this.masterGain = gain;
    }
    return this.compressor ?? this.masterGain ?? ctx.destination;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
      this.ensureNoiseBuffer(this.ctx);
      this.getOutput(this.ctx);
      this.preloadWeaponSounds();
    }
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
      // Play a 1-sample silent wake-up buffer to unlock iOS/Android hardware audio output
      try {
        const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // ignore
      }
    }
  }

  /** Fetches and decodes each normal weapon fire MP3 once into memory. */
  public preloadWeaponSounds(): void {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
      this.ensureNoiseBuffer(this.ctx);
      this.getOutput(this.ctx);
    }
    const ctx = this.ctx;
    (Object.keys(WEAPON_MP3_URLS) as WeaponMp3Key[]).forEach((key) => {
      if (this.weaponBuffers.has(key) || this.weaponBufferPromises.has(key)) return;
      const url = WEAPON_MP3_URLS[key];
      const promise = fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then((buf) => ctx.decodeAudioData(buf.slice(0)))
        .then((decoded) => {
          this.weaponBuffers.set(key, decoded);
          return decoded;
        })
        .catch(() => null)
        .finally(() => {
          this.weaponBufferPromises.delete(key);
        });
      this.weaponBufferPromises.set(key, promise);
    });
  }

  public isWeaponSoundLoaded(key: WeaponMp3Key): boolean {
    return this.weaponBuffers.has(key);
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain) {
      this.masterGain.gain.value = m ? 0 : 1.28;
    }
    if (!m) {
      this.unlock();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      this.unlock();
    }
    if (!this.ctx) return null;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Random ±4% pitch jitter per Phase 4 spec */
  private jit(v: number, pct = 0.04): number {
    return v * (1 + (Math.random() * 2 - 1) * pct);
  }

  private makeBus(ctx: AudioContext, pan = 0): AudioNode {
    const dest = this.getOutput(ctx);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(dest);
      return panner;
    }
    return dest;
  }

  /**
   * Plays decoded MP3 fire sound for normal/epic/legendary guns with slight random
   * pitch variation, OR unique synthesized audio for mythic skins.
   * Falls back to 4-layer synthesis if an MP3 buffer has not finished decoding yet.
   */
  public playShoot(item: ArsenalItem, volumeScale = 1, pan = 0, skin?: AudioSkinLike | null): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const v = Math.min(1, Math.max(0.04, volumeScale));

    // Mythic skins MUST keep their own unique synthesized sounds and never play MP3s
    if (isMythicAudioSkin(skin)) {
      if (skin?.id === 'awp_saturn' || skin?.saturnRings) {
        this.playSaturnShot(v, pan);
        return;
      }
      if (skin?.id === 'm4a1s_ember_dragon' || skin?.emberDragon) {
        this.playEmberDragonShot(v, pan);
        return;
      }
      this.playGenericMythicShot(item, v, pan);
      return;
    }

    const p = WEAPON_SOUND_PROFILES[item.id] ?? DEFAULT_PROFILE;
    const mp3Key = resolveWeaponSoundCategory(item);
    if (mp3Key) {
      const buffer = this.weaponBuffers.get(mp3Key);
      if (buffer) {
        const out = this.makeBus(ctx, pan);
        const src = ctx.createBufferSource();
        src.buffer = buffer;

        // Slight random pitch per shot + subtle per-weapon timbre shaping
        let basePitch = 1.0;
        let gainScale = 0.9;
        if (item.id === 'deagle') {
          basePitch = 0.84;
          gainScale = 1.08;
        } else if (item.id === 'r8_revolver') {
          basePitch = 0.8;
          gainScale = 1.1;
        } else if (item.id === 'awp') {
          basePitch = 0.9;
          gainScale = 1.08;
        } else if (item.id === 'ssg08') {
          basePitch = 1.05;
          gainScale = 0.95;
        } else if (item.id === 'g3sg1' || item.id === 'scar20') {
          basePitch = 1.08;
          gainScale = 0.88;
        } else if (item.id === 'sawed_off') {
          basePitch = 0.88;
          gainScale = 1.05;
        } else if (item.id === 'mac10' || item.id === 'mp9') {
          basePitch = 1.06;
        } else if (item.id === 'ump45') {
          basePitch = 0.92;
        } else if (item.id === 'ak47') {
          basePitch = 0.94;
          gainScale = 1.0;
        } else if (item.id === 'm249' || item.id === 'negev') {
          basePitch = 0.91;
          gainScale = 0.96;
        }
        src.playbackRate.value = basePitch * (1 + (Math.random() * 2 - 1) * 0.055);

        const gain = ctx.createGain();
        gain.gain.value = (item.silenced ? 0.64 : gainScale) * v;

        if (item.silenced) {
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 2400;
          lp.Q.value = 0.85;
          src.connect(lp);
          lp.connect(gain);
        } else {
          src.connect(gain);
        }
        gain.connect(out);
        src.start(t);

        if (p.mech === 'bolt') {
          this.playBoltCycle(0.28, v * 0.62, pan);
        } else if (p.mech === 'pump') {
          this.playPumpRack(0.16, v * 0.68, pan);
        } else if (p.mech === 'rattle') {
          this.toneOut(ctx, out, t + 0.03, 'triangle', this.jit(720), this.jit(480), 0.022, 0.055 * v);
        } else if (p.mech === 'revolver') {
          this.toneOut(ctx, out, t + 0.22, 'square', this.jit(1180), this.jit(760), 0.025, 0.05 * v);
        }
        return;
      }
      this.preloadWeaponSounds();
    }

    const out = this.makeBus(ctx, pan);

    if (item.subType === 'taser') {
      this.noiseOut(ctx, out, t, 0.22, 4200, 1.8, 0.24 * v);
      this.toneOut(ctx, out, t, 'sawtooth', this.jit(980), 140, 0.16, 0.22 * v);
      this.toneOut(ctx, out, t + 0.03, 'square', this.jit(1420), 420, 0.12, 0.14 * v);
      return;
    }

    // Layer 1: Transient mechanical click / hammer snap
    this.toneOut(ctx, out, t, 'square', this.jit(p.clickHz), this.jit(p.clickHz * 0.35), 0.014, p.clickVol * v);

    // Layer 2: Filtered noise blast
    this.noiseOut(ctx, out, t, p.noiseDur, this.jit(p.noiseHz), p.noiseQ, p.noiseVol * v);

    // Layer 3: Low-end thump body
    this.toneOut(ctx, out, t, item.silenced ? 'triangle' : 'sawtooth', this.jit(p.thumpF0), this.jit(p.thumpF1), p.thumpDur, p.thumpVol * v);

    // Layer 4: Room tail + optional slapback echo (AWP, Deagle, shotguns, rifles)
    this.noiseOut(ctx, out, t + 0.015, p.tailDur, this.jit(p.noiseHz * 0.48), 0.45, p.tailVol * v);
    if (p.echoDelay && p.echoGain) {
      this.noiseOut(ctx, out, t + p.echoDelay, p.tailDur * 0.65, this.jit(p.noiseHz * 0.38), 0.5, p.tailVol * p.echoGain * v);
    }

    // Mechanical secondary actions (bolt, pump, MG rattle, revolver cylinder click)
    if (p.mech === 'bolt') {
      this.playBoltCycle(0.28, v * 0.72, pan);
    } else if (p.mech === 'pump') {
      this.playPumpRack(0.16, v * 0.75, pan);
    } else if (p.mech === 'rattle') {
      this.toneOut(ctx, out, t + 0.032, 'triangle', this.jit(720), this.jit(480), 0.025, 0.075 * v);
    } else if (p.mech === 'revolver') {
      this.toneOut(ctx, out, t + 0.24, 'square', this.jit(1180), this.jit(760), 0.028, 0.065 * v);
    }
  }

  // === Dedicated Foley & Mechanical Sounds ===

  public playMagOut(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.toneOut(ctx, out, t, 'triangle', this.jit(520), this.jit(240), 0.065, 0.13);
    this.noiseOut(ctx, out, t + 0.01, 0.045, 2200, 1.5, 0.08);
  }

  public playMagIn(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.toneOut(ctx, out, t, 'triangle', this.jit(320), this.jit(680), 0.06, 0.14);
    this.toneOut(ctx, out, t + 0.055, 'square', this.jit(880), this.jit(520), 0.03, 0.09);
  }

  public playSlideRack(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.noiseOut(ctx, out, t, 0.06, 2600, 2.0, 0.1);
    this.toneOut(ctx, out, t, 'triangle', this.jit(620), this.jit(980), 0.055, 0.1);
    this.toneOut(ctx, out, t + 0.075, 'triangle', this.jit(980), this.jit(540), 0.055, 0.11);
  }

  public playBoltCycle(delay = 0, vol = 1, pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const out = this.makeBus(ctx, pan);
    this.toneOut(ctx, out, t, 'triangle', this.jit(560), this.jit(340), 0.065, 0.09 * vol);
    this.noiseOut(ctx, out, t, 0.045, 2300, 2.0, 0.06 * vol);
    this.toneOut(ctx, out, t + 0.11, 'triangle', this.jit(360), this.jit(660), 0.065, 0.1 * vol);
  }

  public playPumpRack(delay = 0, vol = 1, pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const out = this.makeBus(ctx, pan);
    this.noiseOut(ctx, out, t, 0.06, 1750, 1.4, 0.11 * vol);
    this.toneOut(ctx, out, t, 'triangle', this.jit(290), this.jit(470), 0.07, 0.11 * vol);
    this.noiseOut(ctx, out, t + 0.09, 0.055, 1950, 1.6, 0.1 * vol);
    this.toneOut(ctx, out, t + 0.09, 'triangle', this.jit(450), this.jit(280), 0.06, 0.1 * vol);
  }

  public playMagSlap(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.toneOut(ctx, out, t, 'sine', this.jit(185), this.jit(78), 0.065, 0.16);
    this.noiseOut(ctx, out, t, 0.04, 1550, 1.1, 0.11);
    this.toneOut(ctx, out, t + 0.012, 'square', this.jit(960), this.jit(620), 0.022, 0.07);
  }

  public playChargingHandle(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.noiseOut(ctx, out, t, 0.068, 2850, 1.9, 0.11);
    this.toneOut(ctx, out, t, 'triangle', this.jit(540), this.jit(890), 0.06, 0.09);
    this.noiseOut(ctx, out, t + 0.09, 0.052, 2350, 1.7, 0.12);
    this.toneOut(ctx, out, t + 0.09, 'square', this.jit(1040), this.jit(460), 0.036, 0.1);
  }

  public playShellInsert(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.noiseOut(ctx, out, t, 0.038, 2600, 1.8, 0.09);
    this.toneOut(ctx, out, t, 'triangle', this.jit(490), this.jit(780), 0.042, 0.11);
    this.toneOut(ctx, out, t + 0.04, 'sine', this.jit(1420), this.jit(980), 0.028, 0.08);
  }

  public playRevolverOpen(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.toneOut(ctx, out, t, 'square', this.jit(1100), this.jit(520), 0.028, 0.09);
    this.noiseOut(ctx, out, t + 0.02, 0.05, 1900, 1.5, 0.08);
  }

  public playRevolverSpin(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    for (let i = 0; i < 6; i++) {
      this.toneOut(ctx, out, t + i * 0.038, 'triangle', this.jit(1680 + i * 60), this.jit(1180), 0.02, 0.06);
    }
  }

  public playRevolverClose(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.toneOut(ctx, out, t, 'square', this.jit(940), this.jit(420), 0.035, 0.12);
    this.toneOut(ctx, out, t + 0.02, 'sine', this.jit(260), this.jit(110), 0.055, 0.11);
  }

  public playShellDrop(pan = 0.35): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.toneOut(ctx, out, t, 'sine', this.jit(3400, 0.08), this.jit(2800, 0.08), 0.032, 0.045);
    this.toneOut(ctx, out, t + 0.08, 'sine', this.jit(3100, 0.08), this.jit(2600, 0.08), 0.025, 0.028);
  }

  public playEmptyClick(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    this.toneOut(ctx, out, t, 'square', this.jit(1950), this.jit(900), 0.018, 0.12);
    this.noiseOut(ctx, out, t, 0.018, 3200, 2.2, 0.06);
  }

  public playFootstep(sprinting = false, pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    const v = sprinting ? 0.11 : 0.068;
    this.noiseOut(ctx, out, t, 0.065, this.jit(sprinting ? 640 : 480), 0.8, v);
    this.toneOut(ctx, out, t, 'sine', this.jit(110), 48, 0.055, v * 0.7);
  }

  public playGrenade(kind: GrenadeKind, volumeScale = 1, pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const v = Math.min(1, Math.max(0.05, volumeScale));
    const out = this.makeBus(ctx, pan);
    if (kind === 'he') {
      this.noiseOut(ctx, out, t, 0.62, 620, 0.45, 0.46 * v);
      this.toneOut(ctx, out, t, 'sawtooth', this.jit(120), 26, 0.52, 0.36 * v);
      this.noiseOut(ctx, out, t + 0.16, 0.48, 420, 0.4, 0.18 * v);
    } else if (kind === 'flash') {
      this.noiseOut(ctx, out, t, 0.22, 3400, 0.9, 0.36 * v);
      this.toneOut(ctx, out, t, 'sine', 2400, 1850, 0.72, 0.14 * v);
    } else if (kind === 'smoke') {
      this.noiseOut(ctx, out, t, 0.68, 1100, 0.7, 0.25 * v);
    } else if (kind === 'molotov' || kind === 'incendiary') {
      this.noiseOut(ctx, out, t, 0.52, 1800, 0.8, 0.28 * v);
      this.toneOut(ctx, out, t, 'sawtooth', this.jit(190), 90, 0.24, 0.14 * v);
    } else {
      this.toneOut(ctx, out, t, 'triangle', this.jit(480), 260, 0.07, 0.15 * v);
    }
  }

  public playBuy(ok: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    if (ok) {
      this.noiseOut(ctx, out, t, 0.032, 2900, 1.4, 0.14);
      this.toneOut(ctx, out, t, 'triangle', 740, 990, 0.07, 0.17);
      this.toneOut(ctx, out, t + 0.055, 'sine', 1175, 1568, 0.13, 0.18);
      this.toneOut(ctx, out, t + 0.095, 'sine', 1568, 1760, 0.11, 0.1);
    } else {
      this.toneOut(ctx, out, t, 'sawtooth', 190, 125, 0.1, 0.13);
      this.toneOut(ctx, out, t + 0.07, 'sawtooth', 150, 95, 0.12, 0.11);
    }
  }

  public playInspect(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    this.toneOut(ctx, out, t, 'triangle', 520, 740, 0.06, 0.08);
    this.toneOut(ctx, out, t + 0.12, 'triangle', 680, 480, 0.06, 0.07);
  }

  public playHitMarker(headshot: boolean, kill: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    if (headshot) {
      // Iconic crisp metallic headshot ding!
      this.toneOut(ctx, out, t, 'triangle', 1480, 1860, 0.09, 0.24);
      this.toneOut(ctx, out, t + 0.025, 'sine', 2480, 2320, 0.18, 0.22);
    } else {
      this.toneOut(ctx, out, t, 'triangle', 680, 460, 0.045, 0.14);
    }
    if (kill) {
      try {
        const perks = loadSubscriptionPerks();
        if (isSubscriptionRuntimeActive() && perks.killSoundEnabled) {
          this.playCustomKillSound(perks.killSound);
        } else {
          this.playCustomKillSound('default');
        }
      } catch {
        this.playCustomKillSound('default');
      }
    }
  }

  public playCustomKillSound(killSoundId: 'default' | 'laser' | 'katana' | 'dragon' | 'golden_coin' = 'default'): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);

    switch (killSoundId) {
      case 'laser': {
        this.toneOut(ctx, out, t, 'sawtooth', 2200, 320, 0.14, 0.22);
        this.noiseOut(ctx, out, t + 0.02, 0.08, 3200, 1.4, 0.16);
        break;
      }
      case 'katana': {
        this.toneOut(ctx, out, t, 'triangle', 2800, 3400, 0.09, 0.26);
        this.toneOut(ctx, out, t + 0.03, 'sine', 1960, 2480, 0.18, 0.18);
        this.noiseOut(ctx, out, t, 0.06, 4200, 2.0, 0.14);
        break;
      }
      case 'dragon': {
        this.toneOut(ctx, out, t, 'sawtooth', 140, 48, 0.35, 0.32);
        this.noiseOut(ctx, out, t, 0.28, 620, 0.8, 0.28);
        this.toneOut(ctx, out, t + 0.05, 'triangle', 280, 120, 0.22, 0.24);
        break;
      }
      case 'golden_coin': {
        this.toneOut(ctx, out, t, 'sine', 987, 990, 0.09, 0.22);
        this.toneOut(ctx, out, t + 0.08, 'sine', 1318, 1320, 0.15, 0.24);
        this.toneOut(ctx, out, t + 0.16, 'triangle', 1975, 1980, 0.22, 0.2);
        break;
      }
      case 'default':
      default: {
        this.toneOut(ctx, out, t, 'sine', 880, 1320, 0.16, 0.2);
        break;
      }
    }
  }

  public playCustomMvpMusic(mvpMusicId: 'default' | 'fire_anthem' | 'epic_synth' | 'cyber_victory' = 'default'): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);

    switch (mvpMusicId) {
      case 'fire_anthem': {
        this.toneOut(ctx, out, t, 'sawtooth', 110, 55, 0.45, 0.32);
        [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
          this.toneOut(ctx, out, t + i * 0.085, 'triangle', f, f * 1.01, 0.28, 0.22);
        });
        this.toneOut(ctx, out, t + 0.42, 'sine', 1318.5, 1320, 0.6, 0.18);
        break;
      }
      case 'epic_synth': {
        this.toneOut(ctx, out, t, 'sawtooth', 130.8, 65.4, 0.6, 0.28);
        [261.63, 329.63, 392.0, 523.25].forEach((f, i) => {
          this.toneOut(ctx, out, t + i * 0.1, 'sawtooth', f, f, 0.3, 0.14);
        });
        [523.25, 659.25, 783.99].forEach((f, i) => {
          this.toneOut(ctx, out, t + 0.35 + i * 0.08, 'square', f, f, 0.22, 0.12);
        });
        break;
      }
      case 'cyber_victory': {
        [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) => {
          this.toneOut(ctx, out, t + i * 0.075, 'sine', f, f * 1.008, 0.35, 0.2);
          this.toneOut(ctx, out, t + i * 0.075, 'triangle', f * 0.5, f * 0.5, 0.3, 0.12);
        });
        break;
      }
      case 'default':
      default: {
        this.toneOut(ctx, out, t, 'sine', 130.8, 98, 0.42, 0.24);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.toneOut(ctx, out, t + i * 0.095, 'triangle', f, f * 1.005, 0.36, 0.2);
        });
        this.toneOut(ctx, out, t + 0.28, 'sine', 1046.5, 1052, 0.55, 0.14);
        break;
      }
    }
  }

  public playStreak(streak: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    const notes =
      streak >= 4
        ? [523, 659, 784, 1046, 1318]
        : streak === 3
          ? [523, 659, 784, 1046]
          : [523, 659, 784];
    notes.forEach((hz, i) => {
      this.toneOut(ctx, out, t + i * 0.065, 'triangle', hz, hz * 1.02, 0.22, 0.15);
    });
  }

  public playReloadStart(): void {
    this.playMagOut(0.1);
  }

  public playReloadFinish(): void {
    this.playMagIn(0.1);
    const ctx = this.ready();
    if (!ctx) return;
    window.setTimeout(() => this.playSlideRack(0.08), 110);
  }

  public playSwitch(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.toneOut(ctx, this.getOutput(ctx), ctx.currentTime, 'sine', 300, 520, 0.06, 0.09);
  }

  public playScope(on: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.toneOut(ctx, this.getOutput(ctx), ctx.currentTime, 'sine', on ? 420 : 620, on ? 720 : 380, 0.075, 0.1);
  }

  public playJump(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.toneOut(ctx, this.getOutput(ctx), ctx.currentTime, 'sine', 190, 420, 0.1, 0.12);
  }

  public playSlide(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.noiseOut(ctx, this.getOutput(ctx), ctx.currentTime, 0.34, 680, 0.8, 0.18);
  }

  public playLand(hard: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.toneOut(ctx, this.getOutput(ctx), ctx.currentTime, 'sine', hard ? 120 : 95, 38, hard ? 0.13 : 0.07, hard ? 0.18 : 0.09);
  }

  public playHurt(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    this.toneOut(ctx, out, t, 'sawtooth', 220, 72, 0.16, 0.22);
    this.noiseOut(ctx, out, t, 0.09, 650, 0.9, 0.15);
  }

  public playRoundStart(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    this.toneOut(ctx, out, t, 'triangle', 440, 460, 0.14, 0.14);
    this.toneOut(ctx, out, t + 0.08, 'triangle', 659, 680, 0.22, 0.16);
  }

  public playRoundEnd(won: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    if (won) {
      try {
        const perks = loadSubscriptionPerks();
        if (isSubscriptionRuntimeActive() && perks.mvpMusicEnabled && perks.mvpMusic && perks.mvpMusic !== 'default') {
          this.playCustomMvpMusic(perks.mvpMusic);
          return;
        }
      } catch {}
      // Crisp triumphant brassy triad + warm low hit
      this.toneOut(ctx, out, t, 'sine', 130.8, 98, 0.42, 0.24);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.toneOut(ctx, out, t + i * 0.095, 'triangle', f, f * 1.005, 0.36, 0.2);
      });
      this.toneOut(ctx, out, t + 0.28, 'sine', 1046.5, 1052, 0.55, 0.14);
    } else {
      // Heavy subdued descending loss sting
      this.toneOut(ctx, out, t, 'sawtooth', 146.8, 73.4, 0.65, 0.14);
      [329.6, 293.66, 220, 196].forEach((f, i) => {
        this.toneOut(ctx, out, t + i * 0.115, 'triangle', f, f * 0.992, 0.38, 0.18);
      });
    }
  }

  public playBombDefused(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Clean blue crystalline disarm confirmation chime
    [587.33, 880, 1174.66, 1567.98].forEach((f, i) => {
      this.toneOut(ctx, out, t + i * 0.065, 'sine', f, f * 1.01, 0.32, 0.18);
      this.toneOut(ctx, out, t + i * 0.065, 'triangle', f * 0.5, f * 0.5, 0.28, 0.08);
    });
  }

  public playMatchEnd(won: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    const seq = won ? [523, 659, 784, 1046] : [330, 294, 247, 196];
    seq.forEach((f, i) => this.toneOut(ctx, out, t + i * 0.12, 'triangle', f, f * 1.01, 0.28, 0.18));
  }

  public playBombBeep(urgency01: number, vol = 0.22, pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    const freq = 1760 + urgency01 * 760;
    this.toneOut(ctx, out, t, 'square', freq, freq * 0.98, 0.075, vol * 0.45);
    this.toneOut(ctx, out, t, 'sine', freq * 1.5, freq * 1.48, 0.075, vol * 0.55);
  }

  public playBombPlanted(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    [660, 880, 1320].forEach((f, i) => {
      this.toneOut(ctx, out, t + i * 0.08, 'triangle', f, f * 1.02, 0.14, 0.2);
    });
  }

  public playBombExplosion(pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    this.toneOut(ctx, out, t, 'sine', 64, 18, 2.0, 0.62);
    this.toneOut(ctx, out, t, 'sawtooth', 120, 24, 1.55, 0.48);
    this.toneOut(ctx, out, t, 'sine', 95, 22, 1.75, 0.52);
    this.noiseOut(ctx, out, t, 1.85, 1350, 0.65, 0.58);
    this.noiseOut(ctx, out, t + 0.08, 1.35, 420, 0.85, 0.4);
  }

  public playKnifeSlash(heavy = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    this.noiseOut(ctx, out, t, heavy ? 0.16 : 0.1, heavy ? 1750 : 2500, 1.1, heavy ? 0.24 : 0.18);
    this.toneOut(ctx, out, t, 'triangle', heavy ? 420 : 620, heavy ? 140 : 240, heavy ? 0.14 : 0.08, 0.14);
  }

  public playKnifeHit(flesh: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    if (flesh) {
      this.toneOut(ctx, out, t, 'sawtooth', 190, 58, 0.12, 0.24);
      this.noiseOut(ctx, out, t, 0.09, 980, 0.8, 0.2);
    } else {
      // Metallic spark clang on wall/crate
      this.toneOut(ctx, out, t, 'sine', 2400, 1950, 0.18, 0.16);
      this.toneOut(ctx, out, t + 0.01, 'triangle', 3250, 2800, 0.12, 0.11);
      this.noiseOut(ctx, out, t, 0.045, 3600, 1.8, 0.12);
    }
  }

  public playDrawTick(step = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const hz = 520 + (step % 10) * 48;
    this.toneOut(ctx, this.getOutput(ctx), t, 'sine', hz, hz * 1.12, 0.055, 0.12);
  }

  public playDrawWin(tier: SkinTier): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    const notes =
      tier === 'mythic'
        ? [523, 659, 784, 1046, 1318, 1568]
        : tier === 'legendary'
          ? [523, 659, 784, 1046, 1318]
          : tier === 'epic'
            ? [440, 554, 659, 880]
            : [440, 554, 659];
    notes.forEach((hz, i) => {
      this.toneOut(ctx, out, t + i * 0.08, 'triangle', hz, hz * 1.015, 0.26, 0.18);
    });
  }

  public playEmberDragonShot(volumeScale = 1, pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    const v = Math.max(0.1, volumeScale);
    // Deep dragon chest thump + metallic silenced crack + subtle fiery hiss
    this.toneOut(ctx, out, t, 'sawtooth', 145, 38, 0.19, 0.34 * v);
    this.toneOut(ctx, out, t, 'sine', 96, 30, 0.22, 0.42 * v);
    this.noiseOut(ctx, out, t, 0.14, 920, 0.75, 0.28 * v);
    this.noiseOut(ctx, out, t + 0.02, 0.18, 2200, 1.3, 0.1 * v);
  }

  public playDragonRoar(volumeScale = 1, pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    const v = Math.max(0.1, volumeScale);
    this.toneOut(ctx, out, t, 'sawtooth', 165, 58, 0.85, 0.24 * v);
    this.toneOut(ctx, out, t + 0.05, 'triangle', 220, 74, 0.78, 0.16 * v);
    this.noiseOut(ctx, out, t, 0.92, 640, 0.65, 0.3 * v);
    this.noiseOut(ctx, out, t + 0.14, 0.68, 1280, 0.95, 0.18 * v);
  }

  public playFireBreath(volumeScale = 1): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    const v = Math.max(0.1, volumeScale);
    this.noiseOut(ctx, out, t, 0.75, 860, 0.6, 0.22 * v);
    this.noiseOut(ctx, out, t + 0.08, 0.55, 1950, 1.1, 0.12 * v);
    this.toneOut(ctx, out, t, 'sawtooth', 130, 52, 0.52, 0.12 * v);
  }

  public playMoltenOrbReload(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Ash crumble + fiery whoosh + crystalline magma lock-in
    this.noiseOut(ctx, out, t, 0.24, 1800, 1.2, 0.15);
    this.toneOut(ctx, out, t + 0.32, 'sine', 280, 620, 0.22, 0.14);
    this.toneOut(ctx, out, t + 0.55, 'triangle', 520, 260, 0.14, 0.16);
  }

  public playSaturnShot(volumeScale = 1, pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    const v = Math.max(0.08, Math.min(1.1, volumeScale));
    // Deep cosmic gravity sub-boom
    this.toneOut(ctx, out, t, 'sine', this.jit(168), this.jit(26), 0.56, 0.44 * v);
    this.toneOut(ctx, out, t, 'sawtooth', this.jit(128), this.jit(36), 0.38, 0.28 * v);
    // Nebula blast transient
    this.noiseOut(ctx, out, t, 0.42, this.jit(1180), 0.52, 0.36 * v);
    // Golden planetary ring resonant shimmer
    this.toneOut(ctx, out, t + 0.01, 'triangle', this.jit(740), this.jit(520), 0.46, 0.14 * v);
    this.toneOut(ctx, out, t + 0.025, 'sine', this.jit(1480), this.jit(1120), 0.54, 0.11 * v);
    // Distant cosmic echo tail
    this.noiseOut(ctx, out, t + 0.18, 0.72, this.jit(680), 0.55, 0.16 * v);
    // Crisp cosmic bolt cycle follow-up
    this.playBoltCycle(0.32, v * 0.65, pan);
  }

  public playGenericMythicShot(item: ArsenalItem, volumeScale = 1, pan = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.makeBus(ctx, pan);
    const v = Math.max(0.08, Math.min(1.1, volumeScale));
    const p = WEAPON_SOUND_PROFILES[item.id] ?? DEFAULT_PROFILE;
    this.toneOut(ctx, out, t, 'sawtooth', this.jit(p.thumpF0 * 0.85), this.jit(p.thumpF1 * 0.7), p.thumpDur + 0.08, 0.28 * v);
    this.noiseOut(ctx, out, t, p.noiseDur + 0.06, this.jit(p.noiseHz * 0.9), p.noiseQ, 0.28 * v);
    this.toneOut(ctx, out, t + 0.01, 'triangle', this.jit(980), this.jit(660), 0.24, 0.1 * v);
    if (p.mech === 'bolt') this.playBoltCycle(0.28, v * 0.65, pan);
    else if (p.mech === 'pump') this.playPumpRack(0.16, v * 0.68, pan);
  }

  public playGalaxyKnifeSlash(heavy = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    this.noiseOut(ctx, out, t, heavy ? 0.22 : 0.14, heavy ? 2100 : 3000, 1.35, heavy ? 0.22 : 0.16);
    this.toneOut(ctx, out, t, 'sine', this.jit(heavy ? 780 : 1040), this.jit(heavy ? 320 : 520), heavy ? 0.22 : 0.14, 0.13);
    this.toneOut(ctx, out, t + 0.02, 'triangle', this.jit(1560), this.jit(1980), 0.18, 0.09);
  }

  public playGalaxyStarReload(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Starlight scatter dissolve
    [1318, 1760, 1480, 1975].forEach((hz, i) => {
      this.toneOut(ctx, out, t + i * 0.045, 'sine', this.jit(hz), this.jit(hz * 0.72), 0.14, 0.065);
    });
    this.noiseOut(ctx, out, t + 0.05, 0.28, 3400, 1.8, 0.08);
    // Celestial chime reassembly
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((hz, i) => {
      this.toneOut(ctx, out, t + 0.45 + i * 0.06, 'sine', hz, hz * 1.015, 0.24, 0.085);
    });
    this.toneOut(ctx, out, t + 0.8, 'triangle', 1046.5, 523.25, 0.12, 0.1);
  }

  public playSaturnInspect(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    [220, 330, 440, 659].forEach((hz, i) => {
      this.toneOut(ctx, out, t + i * 0.18, 'sine', hz, hz * 1.03, 0.9, 0.075);
    });
    this.toneOut(ctx, out, t + 0.85, 'triangle', 880, 1320, 0.45, 0.06);
  }

  public playSaturnVoxelReload(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    // Voxel shatter
    [980, 1320, 1760, 740].forEach((hz, i) => {
      this.toneOut(ctx, out, t + i * 0.04, 'square', hz, hz * 0.6, 0.06, 0.065);
    });
    // Cosmic stardust hum
    this.noiseOut(ctx, out, t + 0.18, 0.34, 2800, 1.5, 0.07);
    // Voxel assemble chime
    [523, 659, 987, 1318].forEach((hz, i) => {
      this.toneOut(ctx, out, t + 0.52 + i * 0.055, 'sine', hz, hz * 1.02, 0.14, 0.085);
    });
  }

  public playPhoenixBurst(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    this.noiseOut(ctx, out, t, 0.42, 1450, 0.8, 0.24);
    this.toneOut(ctx, out, t, 'triangle', 587, 1174, 0.34, 0.14);
    this.toneOut(ctx, out, t + 0.08, 'sine', 880, 1760, 0.28, 0.1);
  }

  public playMagmaSlash(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    this.noiseOut(ctx, out, t, 0.26, 2200, 0.9, 0.22);
    this.toneOut(ctx, out, t, 'sawtooth', 320, 95, 0.2, 0.16);
  }

  public playDragonFlyThrough(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.getOutput(ctx);
    this.noiseOut(ctx, out, t, 0.95, 720, 0.65, 0.28);
    this.toneOut(ctx, out, t + 0.12, 'sawtooth', 140, 52, 0.82, 0.2);
    [440, 587, 880, 1174].forEach((hz, i) => {
      this.toneOut(ctx, out, t + 0.2 + i * 0.09, 'triangle', hz, hz * 1.03, 0.36, 0.13);
    });
  }

  private toneOut(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), startTime + dur);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private noiseOut(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    dur: number,
    filterHz: number,
    q: number,
    vol: number,
  ): void {
    const buf = this.ensureNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.max(120, filterHz), startTime);
    filter.Q.value = q;
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, filterHz * 0.2), startTime + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }
}
