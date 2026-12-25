/**
 * Crust & Crumb: Artisan Bakery 3D — Pure ASMR Foley & Cozy Ambient Audio Engine
 * STRICT PRINSIP SALAF: ZERO music, ZERO melodies, ZERO chords, ZERO musical instruments.
 * 100% procedural bakery ASMR foley (dough squish, flour pat, blade score, wooden peel scrape,
 * hearth ember crackle, cooling sourdough crust crackle, dry mechanical brass oven-timer click/ping,
 * paper bag crinkle, wooden cash drawer slide, gentle warm sunlit street breeze).
 */

class BakeryAsmrAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;

  private sfxEnabled = true;
  private ambientEnabled = true;
  private ambientRunning = false;
  private breezeSource: AudioBufferSourceNode | null = null;
  private emberTimer: number | null = null;

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;
        this.masterGain.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxEnabled ? 1.0 : 0.0;
        this.sfxGain.connect(this.masterGain);

        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.value = this.ambientEnabled ? 0.24 : 0.0;
        this.ambientGain.connect(this.masterGain);

        this.noiseBuffer = this.buildPinkNoiseBuffer(this.ctx, 3.0);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.ambientEnabled && !this.ambientRunning) {
        this.startCozyAmbient();
      }
    } catch {
      // Audio unavailable in headless / restricted environments
    }
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(enabled ? 1.0 : 0.0, this.ctx.currentTime, 0.03);
    }
  }

  public setAmbientEnabled(enabled: boolean): void {
    this.ambientEnabled = enabled;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(enabled ? 0.24 : 0.0, this.ctx.currentTime, 0.12);
    }
    if (enabled && this.ctx && !this.ambientRunning) {
      this.startCozyAmbient();
    }
  }

  public handleVisibility(visible: boolean): void {
    if (!this.ctx) return;
    if (visible) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } else {
      if (this.ctx.state === 'running') void this.ctx.suspend();
    }
  }

  private buildPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private startCozyAmbient(): void {
    if (!this.ctx || !this.noiseBuffer || !this.ambientGain || this.ambientRunning) return;
    this.ambientRunning = true;

    // 1. Gentle warm sunlit street breeze through arched bakery window
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;
    filter.Q.value = 0.7;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 55;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    src.connect(filter);
    filter.connect(this.ambientGain);
    src.start();
    this.breezeSource = src;

    // 2. Soft warm hearth ember micro-crackles
    const scheduleEmber = () => {
      if (!this.ambientRunning) return;
      if (this.ambientEnabled && this.ctx && this.ctx.state === 'running' && this.ambientGain) {
        this.spawnMicroCrackle(this.ambientGain, 0.06 + Math.random() * 0.08, 1800 + Math.random() * 2400);
      }
      this.emberTimer = window.setTimeout(scheduleEmber, 450 + Math.random() * 1400);
    };
    scheduleEmber();
  }

  private spawnMicroCrackle(dest: AudioNode, gainPeak: number, freq: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainPeak, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(now, Math.random() * 2.2, 0.04);
  }

  private canPlaySfx(): boolean {
    if (!this.sfxEnabled) return false;
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return false;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return true;
  }

  /** Soft wooden button tap thock */
  public playUiWoodTap(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + 0.035);
    bp.Q.value = 2.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 2.0, 0.05);
  }

  /** Soft dough squish & flour puff pat */
  public playDoughSquish(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // 1. Soft moist dough compression thud (filtered noise, no tone)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, now);
    lp.frequency.exponentialRampToValueAtTime(620, now + 0.045);
    lp.frequency.exponentialRampToValueAtTime(160, now + 0.14);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.55, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 2.0, 0.17);

    // 2. Soft airy flour puff cloud
    const puff = this.ctx.createBufferSource();
    puff.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1850;
    hp.Q.value = 0.8;
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.001, now + 0.01);
    pg.gain.linearRampToValueAtTime(0.14, now + 0.035);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    puff.connect(hp);
    hp.connect(pg);
    pg.connect(this.sfxGain);
    puff.start(now + 0.01, Math.random() * 2.0, 0.16);
  }

  /** Crisp baker's blade dough score slash */
  public playScoreSlice(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.exponentialRampToValueAtTime(3800, now + 0.075);
    bp.Q.value = 1.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 2.0, 0.11);
  }

  /** Heavy wooden baker's peel sliding onto hot brick hearth */
  public playPeelSlide(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.linearRampToValueAtTime(520, now + 0.16);
    bp.frequency.linearRampToValueAtTime(240, now + 0.34);
    bp.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 1.8, 0.38);
  }

  /** Crisp crackling sourdough crust singing as it cools */
  public playCrustCrackle(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    for (let i = 0; i < 6; i++) {
      const delay = i * 55 + Math.random() * 45;
      window.setTimeout(() => {
        if (this.sfxGain) {
          this.spawnMicroCrackle(this.sfxGain, 0.22 + Math.random() * 0.16, 2800 + Math.random() * 2600);
        }
      }, delay);
    }
  }

  /** Dry mechanical brass oven-timer / counter service bell ping (single non-melodic transient) */
  public playOvenBell(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // Inharmonic metallic brass dome ratios (non-musical mechanical strike)
    const freqs = [1940, 3810, 5420];
    const gains = [0.22, 0.10, 0.05];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gains[i], now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (0.36 - i * 0.08));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.40);
    });
  }

  /** Silky warm butter-glaze sprayer mist */
  public playGlazeSpray(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.20, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 2.0, 0.24);
  }

  /** Crunchy pastry paper bag fold & satin ribbon tie */
  public playPaperWrap(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    [0, 0.075, 0.14].forEach((off, idx) => {
      if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2100 + idx * 550;
      bp.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + off);
      g.gain.linearRampToValueAtTime(0.32, now + off + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.085);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now + off, Math.random() * 2.0, 0.1);
    });
  }

  /** Wooden cash-drawer mechanical slide & latch click */
  public playCashDrawer(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Slide
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.linearRampToValueAtTime(680, now + 0.11);
    bp.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.38, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 2.0, 0.16);

    // Crisp mechanical wooden stop click at +105ms
    const clk = this.ctx.createBufferSource();
    clk.buffer = this.noiseBuffer;
    const cbp = this.ctx.createBiquadFilter();
    cbp.type = 'bandpass';
    cbp.frequency.value = 1450;
    cbp.Q.value = 4.5;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, now + 0.105);
    cg.gain.linearRampToValueAtTime(0.45, now + 0.110);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.145);
    clk.connect(cbp);
    cbp.connect(cg);
    cg.connect(this.sfxGain);
    clk.start(now + 0.105, Math.random() * 2.0, 0.05);
  }

  /** Dry overbaked toast sizzle */
  public playBurnSizzle(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.28);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.36, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 2.0, 0.32);
  }

  /** Pressurized artisan hearth Steam Vent hiss for crisp blistered crust */
  public playSteamHiss(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(3600, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(1500, now + 0.55);
    bp.Q.value = 0.85;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.34, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 1.6, 0.58);
  }

  /** Soft velvety cream piping / warm honey drizzle pour foley */
  public playCreamSwirl(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.linearRampToValueAtTime(980, now + 0.10);
    bp.Q.value = 2.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 2.0, 0.16);
  }

  /** Crisp bakery cardboard box lid snap & satin ribbon bow pull */
  public playBoxSnap(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 920;
    bp.Q.value = 2.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 2.0, 0.09);
  }
}

export const asmrAudio = new BakeryAsmrAudio();
