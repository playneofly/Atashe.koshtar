import { ArsenalItem, GrenadeKind } from './arsenal';

export class FpsAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      const len = Math.floor(this.ctx.sampleRate * 0.85);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private jit(v: number, pct = 0.06): number {
    return v * (1 + (Math.random() * 2 - 1) * pct);
  }

  public playShoot(item: ArsenalItem, volumeScale = 1): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const v = Math.min(1, Math.max(0.06, volumeScale));

    if (item.subType === 'taser') {
      this.noise(ctx, t, 0.22, 4200, 0.24 * v);
      this.tone(ctx, t, 'sawtooth', 980, 140, 0.16, 0.22 * v);
      this.tone(ctx, t + 0.03, 'square', 1400, 420, 0.12, 0.14 * v);
      return;
    }

    if (item.silenced) {
      // Crisp muted suppressed thwip-pop
      this.noise(ctx, t, 0.055, 1600, 0.14 * v);
      this.tone(ctx, t, 'triangle', this.jit(240), 95, 0.048, 0.11 * v);
      return;
    }

    if (item.subType === 'sniper') {
      const heavy = item.id === 'awp';
      this.noise(ctx, t, heavy ? 0.42 : 0.3, heavy ? 1050 : 1450, (heavy ? 0.42 : 0.32) * v);
      this.tone(ctx, t, 'sawtooth', this.jit(heavy ? 150 : 210), 34, heavy ? 0.34 : 0.24, (heavy ? 0.28 : 0.22) * v);
      this.tone(ctx, t, 'square', this.jit(520), 110, 0.09, 0.13 * v);
      if (item.model.boltAction) {
        this.tone(ctx, t + 0.28, 'triangle', 520, 320, 0.07, 0.07 * v);
        this.tone(ctx, t + 0.38, 'triangle', 340, 620, 0.07, 0.07 * v);
      }
      return;
    }

    if (item.subType === 'shotgun') {
      this.noise(ctx, t, 0.26, 820, 0.36 * v);
      this.tone(ctx, t, 'sawtooth', this.jit(140), 36, 0.22, 0.25 * v);
      if (item.model.pumpAction) {
        this.tone(ctx, t + 0.14, 'triangle', 300, 460, 0.075, 0.085 * v);
      }
      return;
    }

    if (item.subType === 'pistol') {
      const big = item.id === 'deagle' || item.id === 'r8_revolver';
      this.noise(ctx, t, big ? 0.18 : 0.07, big ? 1300 : 2300, (big ? 0.32 : 0.18) * v);
      this.tone(ctx, t, big ? 'sawtooth' : 'triangle', this.jit(big ? 210 : 390), big ? 58 : 115, big ? 0.16 : 0.06, (big ? 0.22 : 0.12) * v);
      return;
    }

    if (item.subType === 'mg') {
      this.noise(ctx, t, 0.1, 1450, 0.26 * v);
      this.tone(ctx, t, 'sawtooth', this.jit(195), 62, 0.085, 0.16 * v);
      return;
    }

    if (item.subType === 'smg') {
      this.noise(ctx, t, 0.052, 2650, 0.17 * v);
      this.tone(ctx, t, 'triangle', this.jit(430), 140, 0.048, 0.11 * v);
      return;
    }

    // Assault rifles (AK heavier bass than M4)
    const heavyRifle = item.id === 'ak47' || item.id === 'sg553';
    this.noise(ctx, t, heavyRifle ? 0.095 : 0.078, heavyRifle ? 1650 : 2100, (heavyRifle ? 0.26 : 0.22) * v);
    this.tone(ctx, t, 'sawtooth', this.jit(heavyRifle ? 240 : 310), heavyRifle ? 68 : 92, 0.078, (heavyRifle ? 0.16 : 0.13) * v);
  }

  public playGrenade(kind: GrenadeKind): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (kind === 'he') {
      this.noise(ctx, t, 0.55, 620, 0.44);
      this.tone(ctx, t, 'sawtooth', 120, 28, 0.48, 0.34);
    } else if (kind === 'flash') {
      this.noise(ctx, t, 0.2, 3400, 0.35);
      this.tone(ctx, t, 'sine', 2400, 1850, 0.72, 0.14);
    } else if (kind === 'smoke') {
      this.noise(ctx, t, 0.65, 1100, 0.25);
    } else if (kind === 'molotov' || kind === 'incendiary') {
      this.noise(ctx, t, 0.5, 1800, 0.28);
      this.tone(ctx, t, 'sawtooth', 190, 90, 0.24, 0.14);
    } else {
      this.tone(ctx, t, 'triangle', 480, 260, 0.07, 0.15);
    }
  }

  public playBuy(ok: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (ok) {
      // Crisp mechanical latch + bright cash chime
      this.noise(ctx, t, 0.032, 2900, 0.14);
      this.tone(ctx, t, 'triangle', 740, 990, 0.07, 0.17);
      this.tone(ctx, t + 0.055, 'sine', 1175, 1568, 0.13, 0.18);
      this.tone(ctx, t + 0.095, 'sine', 1568, 1760, 0.11, 0.1);
    } else {
      this.tone(ctx, t, 'sawtooth', 190, 125, 0.1, 0.13);
      this.tone(ctx, t + 0.07, 'sawtooth', 150, 95, 0.12, 0.11);
    }
  }

  public playInspect(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(ctx, t, 'triangle', 520, 740, 0.06, 0.08);
    this.tone(ctx, t + 0.12, 'triangle', 680, 480, 0.06, 0.07);
  }

  public playHitMarker(headshot: boolean, kill: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (headshot) {
      this.tone(ctx, t, 'triangle', 1240, 1680, 0.07, 0.22);
      this.tone(ctx, t + 0.04, 'sine', 1960, 2240, 0.1, 0.18);
    } else {
      this.tone(ctx, t, 'triangle', 680, 460, 0.045, 0.14);
    }
    if (kill) {
      this.tone(ctx, t + 0.06, 'sine', 880, 1320, 0.14, 0.16);
    }
  }

  public playReloadStart(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.tone(ctx, ctx.currentTime, 'triangle', 460, 290, 0.07, 0.11);
  }

  public playReloadFinish(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(ctx, t, 'triangle', 380, 620, 0.065, 0.12);
    this.tone(ctx, t + 0.065, 'square', 720, 940, 0.065, 0.11);
  }

  public playSwitch(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.tone(ctx, ctx.currentTime, 'sine', 300, 520, 0.06, 0.09);
  }

  public playScope(on: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.tone(ctx, ctx.currentTime, 'sine', on ? 420 : 620, on ? 720 : 380, 0.075, 0.1);
  }

  public playJump(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.tone(ctx, ctx.currentTime, 'sine', 190, 420, 0.1, 0.12);
  }

  public playSlide(): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.noise(ctx, ctx.currentTime, 0.34, 680, 0.18);
  }

  public playLand(hard: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.tone(ctx, ctx.currentTime, 'sine', hard ? 120 : 95, 38, hard ? 0.13 : 0.07, hard ? 0.18 : 0.09);
  }

  public playHurt(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(ctx, t, 'sawtooth', 220, 72, 0.16, 0.22);
    this.noise(ctx, t, 0.09, 650, 0.15);
  }

  public playRoundEnd(won: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const seq = won ? [523, 659, 784] : [330, 294, 220];
    seq.forEach((f, i) => this.tone(ctx, t + i * 0.11, 'triangle', f, f * 1.01, 0.24, 0.16));
  }

  public playMatchEnd(won: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const seq = won ? [523, 659, 784, 1046] : [330, 294, 247, 196];
    seq.forEach((f, i) => this.tone(ctx, t + i * 0.12, 'triangle', f, f * 1.01, 0.28, 0.18));
  }

  private tone(
    ctx: AudioContext,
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
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private noise(ctx: AudioContext, startTime: number, dur: number, filterHz: number, vol: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterHz, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(150, filterHz * 0.22), startTime + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }
}
