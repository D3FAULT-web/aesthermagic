export class SoundFX {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      return null;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', gainVal = 0.08, slideTo?: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // ignore audio errors
    }
  }

  public playClick(): void {
    this.tone(540, 0.06, 'triangle', 0.06, 420);
  }

  public playBuy(): void {
    this.tone(587, 0.09, 'triangle', 0.08, 880);
  }

  public playSell(): void {
    this.tone(720, 0.12, 'sine', 0.07, 460);
  }

  public playPickup(): void {
    this.tone(360, 0.06, 'sine', 0.06, 480);
  }

  public playDrop(): void {
    this.tone(240, 0.08, 'triangle', 0.08, 160);
  }

  public playStarUp(star: number): void {
    const base = star === 3 ? 660 : 520;
    this.tone(base, 0.12, 'triangle', 0.1);
    setTimeout(() => this.tone(base * 1.25, 0.14, 'triangle', 0.1), 70);
    setTimeout(() => this.tone(base * 1.5, 0.22, 'sine', 0.1), 140);
  }

  public playSlash(): void {
    this.tone(290, 0.08, 'sawtooth', 0.045, 110);
  }

  public playShot(): void {
    this.tone(620, 0.07, 'sine', 0.04, 290);
  }

  public playUltimate(): void {
    this.tone(330, 0.18, 'sawtooth', 0.065, 660);
  }

  public playRoundStart(): void {
    this.tone(392, 0.14, 'triangle', 0.08);
    setTimeout(() => this.tone(523, 0.2, 'triangle', 0.08), 110);
  }

  public playVictory(): void {
    this.tone(523, 0.12, 'triangle', 0.09);
    setTimeout(() => this.tone(659, 0.14, 'triangle', 0.09), 90);
    setTimeout(() => this.tone(784, 0.24, 'sine', 0.1), 190);
  }

  public playDefeat(): void {
    this.tone(330, 0.18, 'sawtooth', 0.07, 220);
    setTimeout(() => this.tone(220, 0.28, 'sawtooth', 0.07, 145), 140);
  }
}
