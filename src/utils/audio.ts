/**
 * Web Audio API synthesizer for 5-in-a-Row: Hero Clash
 * No external audio files needed; guarantees 100% reliability, no broken links,
 * and zero latency.
 */

class SoundSystem {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private userSfxPreference = true;
  private externalMuted = false;
  private musicEnabled = false;
  private userMusicPreference = false;
  private bgmGain: GainNode | null = null;
  private isBgmPlaying = false;
  private bgmInterval: number | null = null;
  private splashWavUrl: string | null = null;
  private splashAudioEl: HTMLAudioElement | null = null;
  private splashPlayToken: number = 0;
  private splashWebAudioStartedAt: number = 0;

  private initCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public setSfxEnabled(enabled: boolean) {
    this.userSfxPreference = enabled;
    this.sfxEnabled = this.externalMuted ? false : enabled;
    if (!this.sfxEnabled) {
      this.stopFamilyCardNightIntro();
      if (this.donkeyAudio) {
        try {
          this.donkeyAudio.pause();
        } catch {
          // ignore
        }
      }
    }
  }

  public getSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public isMuted(): boolean {
    return !this.sfxEnabled;
  }

  public toggleMute(): boolean {
    const next = !this.userSfxPreference;
    this.setSfxEnabled(next);
    return !this.sfxEnabled;
  }

  /**
   * Portal-level mute hook (e.g. portal mute events / ad breaks).
   * Silences all SFX, intro jingles, and BGM while active, then restores user preferences.
   */
  public setExternalMute(muted: boolean) {
    this.externalMuted = muted;
    if (muted) {
      this.sfxEnabled = false;
      this.musicEnabled = false;
      this.stopFamilyCardNightIntro();
      this.stopBgm();
      if (this.donkeyAudio) {
        try {
          this.donkeyAudio.pause();
        } catch {
          // ignore
        }
      }
    } else {
      this.sfxEnabled = this.userSfxPreference;
      this.musicEnabled = this.userMusicPreference;
      if (this.musicEnabled) {
        this.startBgm();
      }
    }
  }

  public playCard() {
    this.playCardWhoosh();
  }

  public playPenalty() {
    this.playDefeat();
  }

  /**
   * Donkey Master: Dramatic multi-stage Cutting Card sound combining existing
   * sword slash (playJackAttack), comic explosion (playKaboom), penalty horns (playDefeat),
   * and card pickup cascade (playCardDeal).
   */
  public playCuttingCardStrike() {
    if (!this.sfxEnabled) return;
    this.playJackAttack();
    this.playKaboom();
    window.setTimeout(() => {
      if (!this.sfxEnabled) return;
      this.playDefeat();
      this.playCardDeal();
    }, 260);
  }

  public playWin() {
    this.playVictory();
  }

  private donkeyAudio: HTMLAudioElement | null = null;

  /**
   * Donkey Clash: Plays the attached Donkey Bray sound
   * (/assets/aistudio/Donkey_Sound__animals__N4hwAcAZBJ4__5fb9d487.mp3)
   * when a player loses and is crowned The Donkey.
   */
  public playDonkeyHeeHaw() {
    if (!this.sfxEnabled) return;

    try {
      if (!this.donkeyAudio) {
        this.donkeyAudio = new Audio('./assets/aistudio/Donkey_Sound__animals__N4hwAcAZBJ4__5fb9d487.mp3');
        this.donkeyAudio.preload = 'auto';
      }
      this.donkeyAudio.pause();
      this.donkeyAudio.currentTime = 0;
      this.donkeyAudio.volume = 1.0;
      const playPromise = this.donkeyAudio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Ignore autoplay restriction errors until user interacts
        });
      }
    } catch {
      // Ignore audio errors
    }
  }

  public setMusicEnabled(enabled: boolean) {
    this.userMusicPreference = enabled;
    this.musicEnabled = this.externalMuted ? false : enabled;
    if (this.musicEnabled) {
      this.startBgm();
    } else {
      this.stopBgm();
    }
  }

  public getMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  /**
   * Schedules the Family Card Night jingle onto any BaseAudioContext (AudioContext or OfflineAudioContext).
   */
  private scheduleFamilyCardNightNodes(ctx: BaseAudioContext, startAt: number): void {
    // 1. Card-deal whoosh sweep (bandpass noise) + 6 crisp card-deal flicks
    const noiseDur = 0.44;
    const bufferSize = Math.floor(ctx.sampleRate * noiseDur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(650, startAt);
    bandpass.frequency.exponentialRampToValueAtTime(2400, startAt + 0.24);
    bandpass.frequency.exponentialRampToValueAtTime(900, startAt + noiseDur);
    bandpass.Q.setValueAtTime(1.4, startAt);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, startAt);
    noiseGain.gain.linearRampToValueAtTime(0.14, startAt + 0.1);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, startAt + noiseDur);
    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(startAt);
    noise.stop(startAt + noiseDur + 0.02);

    for (let i = 0; i < 6; i++) {
      const t = startAt + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(840 + i * 72, t);
      osc.frequency.exponentialRampToValueAtTime(260, t + 0.042);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.052);
    }

    // 2. Upbeat Family Card Night marimba-and-bell melody (C5 - E5 - G5 - A5 - G5 - E5 - G5 - C6)
    const melody: { freq: number; offset: number; dur: number; accent?: boolean }[] = [
      { freq: 523.25, offset: 0.42, dur: 0.22 },
      { freq: 659.25, offset: 0.56, dur: 0.22 },
      { freq: 783.99, offset: 0.7, dur: 0.24 },
      { freq: 880.0, offset: 0.85, dur: 0.22 },
      { freq: 783.99, offset: 1.0, dur: 0.22 },
      { freq: 659.25, offset: 1.15, dur: 0.22 },
      { freq: 783.99, offset: 1.3, dur: 0.24 },
      { freq: 1046.5, offset: 1.46, dur: 0.55, accent: true },
    ];

    melody.forEach(({ freq, offset, dur, accent }) => {
      const t = startAt + offset;

      const marimba = ctx.createOscillator();
      const marimbaGain = ctx.createGain();
      marimba.type = 'sine';
      marimba.frequency.setValueAtTime(freq, t);
      marimbaGain.gain.setValueAtTime(0.001, t);
      marimbaGain.gain.linearRampToValueAtTime(accent ? 0.22 : 0.175, t + 0.01);
      marimbaGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      marimba.connect(marimbaGain);
      marimbaGain.connect(ctx.destination);
      marimba.start(t);
      marimba.stop(t + dur + 0.02);

      const mallet = ctx.createOscillator();
      const malletGain = ctx.createGain();
      mallet.type = 'triangle';
      mallet.frequency.setValueAtTime(freq * 4, t);
      malletGain.gain.setValueAtTime(0.001, t);
      malletGain.gain.linearRampToValueAtTime(0.038, t + 0.005);
      malletGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      mallet.connect(malletGain);
      malletGain.connect(ctx.destination);
      mallet.start(t);
      mallet.stop(t + 0.06);

      const bell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq * 2, t + 0.008);
      bellGain.gain.setValueAtTime(0.001, t + 0.008);
      bellGain.gain.linearRampToValueAtTime(accent ? 0.09 : 0.055, t + 0.02);
      bellGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 1.15);
      bell.connect(bellGain);
      bellGain.connect(ctx.destination);
      bell.start(t + 0.008);
      bell.stop(t + dur * 1.2);
    });

    // 3. Warm golden C-major-9 chord bloom
    const bloomStart = startAt + 1.62;
    const chordVoices = [
      { freq: 130.81, type: 'sine' as OscillatorType, amp: 0.14, dur: 1.75 },
      { freq: 261.63, type: 'triangle' as OscillatorType, amp: 0.1, dur: 1.65 },
      { freq: 329.63, type: 'sine' as OscillatorType, amp: 0.1, dur: 1.65 },
      { freq: 392.0, type: 'triangle' as OscillatorType, amp: 0.095, dur: 1.6 },
      { freq: 493.88, type: 'sine' as OscillatorType, amp: 0.072, dur: 1.55 },
      { freq: 587.33, type: 'sine' as OscillatorType, amp: 0.072, dur: 1.55 },
      { freq: 1046.5, type: 'sine' as OscillatorType, amp: 0.065, dur: 1.5 },
    ];

    chordVoices.forEach(({ freq, type, amp, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, bloomStart);
      gain.gain.setValueAtTime(0.001, bloomStart);
      gain.gain.linearRampToValueAtTime(amp, bloomStart + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, bloomStart + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(bloomStart);
      osc.stop(bloomStart + dur + 0.03);
    });
  }

  /**
   * Pre-renders the Family Card Night jingle to an in-memory WAV Blob URL using OfflineAudioContext.
   * Playing via HTMLAudioElement succeeds much more reliably on initial load across mobile & desktop browsers.
   */
  private async getOrCreateSplashWavUrl(): Promise<string | null> {
    if (this.splashWavUrl) return this.splashWavUrl;
    if (typeof window === 'undefined') return null;
    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;
    if (!OfflineCtx) return null;

    try {
      const sampleRate = 22050;
      const durationSec = 3.55;
      const offline = new OfflineCtx(1, Math.ceil(sampleRate * durationSec), sampleRate);
      this.scheduleFamilyCardNightNodes(offline, 0.03);
      const rendered = await offline.startRendering();
      const channel = rendered.getChannelData(0);

      // Encode 16-bit mono PCM WAV
      const dataLength = channel.length * 2;
      const buffer = new ArrayBuffer(44 + dataLength);
      const view = new DataView(buffer);
      const writeStr = (offset: number, str: string) => {
        for (let i = 0; i < str.length; i++) {
          view.setUint8(offset + i, str.charCodeAt(i));
        }
      };

      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataLength, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // PCM
      view.setUint16(22, 1, true); // Mono
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataLength, true);

      let offset = 44;
      for (let i = 0; i < channel.length; i++) {
        const clamped = Math.max(-1, Math.min(1, channel[i]));
        view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
        offset += 2;
      }

      const blob = new Blob([buffer], { type: 'audio/wav' });
      this.splashWavUrl = URL.createObjectURL(blob);
      return this.splashWavUrl;
    } catch {
      return null;
    }
  }

  /**
   * Stops any active or pending splash screen intro jingle immediately (on skip, unmount, or mute).
   */
  public stopFamilyCardNightIntro(): void {
    this.splashPlayToken += 1;
    if (this.splashAudioEl) {
      try {
        this.splashAudioEl.pause();
        this.splashAudioEl.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }

  /**
   * Plays the custom Family Card Night intro jingle automatically:
   * Engine 1: HTMLAudioElement with synthesized in-memory WAV (highest autoplay reliability).
   * Engine 2: Direct Web Audio AudioContext fallback.
   * Deduplicated via token so React StrictMode never double-plays or cuts off audio.
   */
  public async playFamilyCardNightIntro(fromUserGesture = false): Promise<boolean> {
    if (!this.sfxEnabled) return false;

    // Prevent React StrictMode double-mount from restarting a jingle that just began playing
    if (
      !fromUserGesture &&
      ((this.splashAudioEl && !this.splashAudioEl.paused && this.splashAudioEl.currentTime < 3.2) ||
        Date.now() - this.splashWebAudioStartedAt < 2500)
    ) {
      return true;
    }

    const token = ++this.splashPlayToken;

    // On a real user gesture, resume Web Audio synchronously before the first
    // await. Android Chrome can discard autoplay permission if playback is
    // deferred until after asynchronous WAV synthesis has completed.
    if (fromUserGesture) {
      try {
        this.initCtx();
        const ctx = this.ctx;
        if (ctx) {
          const resumePromise = ctx.state === 'running' ? Promise.resolve() : ctx.resume();
          // Schedule as soon as the context is running, while preserving the
          // user-gesture activation path. Do not wait for the WAV generator.
          void resumePromise.then(() => {
            if (token !== this.splashPlayToken || !this.sfxEnabled || !this.ctx) return;
            if (this.ctx.state !== 'running') return;
            this.splashWebAudioStartedAt = Date.now();
            this.scheduleFamilyCardNightNodes(this.ctx, this.ctx.currentTime + 0.03);
          }).catch(() => {});
          return true;
        }
      } catch {
        // Fall through to the HTMLAudioElement path when Web Audio is unavailable.
      }
    }

    // Engine 1: HTMLAudioElement WAV playback
    try {
      const wavUrl = await this.getOrCreateSplashWavUrl();
      if (token !== this.splashPlayToken || !this.sfxEnabled) return false;

      if (wavUrl) {
        if (!this.splashAudioEl) {
          this.splashAudioEl = new Audio(wavUrl);
          this.splashAudioEl.preload = 'auto';
        }
        this.splashAudioEl.muted = false;
        this.splashAudioEl.volume = 0.95;
        this.splashAudioEl.currentTime = 0;
        await this.splashAudioEl.play();
        if (token !== this.splashPlayToken || !this.sfxEnabled) {
          this.splashAudioEl.pause();
          return false;
        }
        return true;
      }
    } catch {
      // Fall through to Web Audio API engine
    }

    // Engine 2: Direct Web Audio API playback
    try {
      if (token !== this.splashPlayToken || !this.sfxEnabled) return false;
      this.initCtx();
      if (!this.ctx) return false;
      const ctx = this.ctx;

      if (ctx.state !== 'running') {
        try {
          await Promise.race([
            ctx.resume(),
            new Promise<void>(resolve => window.setTimeout(resolve, fromUserGesture ? 300 : 120)),
          ]);
        } catch {
          // ignore
        }
      }

      if (token !== this.splashPlayToken || !this.sfxEnabled) return false;
      if (!fromUserGesture && ctx.state !== 'running') {
        return false;
      }

      this.splashWebAudioStartedAt = Date.now();
      this.scheduleFamilyCardNightNodes(ctx, ctx.currentTime + 0.03);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Plays a joyful entry chime when the player taps Play Now or taps anywhere to enter the Home Page.
   */
  public playJoyfulEntryChime(): void {
    if (!this.sfxEnabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const ctx = this.ctx;
      if (ctx.state !== 'running') {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime + 0.01;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.042;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx < 3 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.12, t + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.45);
      });
    } catch {
      // ignore audio context errors
    }
  }

  public playButton() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.08);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.08);
  }

  public playCardSelect() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(740, this.ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.1);
  }

  // Distinct One-Eyed Jack Chip Removal Sound Effect (Target Lock + Descending Rip Sweep + Alert Double Chime)
  public playOneEyedJackRemove() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    // 1. High target-lock alert beep
    const lockOsc = this.ctx.createOscillator();
    const lockGain = this.ctx.createGain();
    lockOsc.type = 'square';
    lockOsc.frequency.setValueAtTime(980, now);
    lockOsc.frequency.setValueAtTime(1280, now + 0.06);
    lockGain.gain.setValueAtTime(0.2, now);
    lockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    lockOsc.connect(lockGain);
    lockGain.connect(this.ctx.destination);
    lockOsc.start(now);
    lockOsc.stop(now + 0.14);

    // 2. Descending laser/rip sweep (removing opponent chip from the board)
    const sweepOsc = this.ctx.createOscillator();
    const sweepGain = this.ctx.createGain();
    sweepOsc.type = 'sawtooth';
    sweepOsc.frequency.setValueAtTime(780, now + 0.12);
    sweepOsc.frequency.exponentialRampToValueAtTime(130, now + 0.44);
    sweepGain.gain.setValueAtTime(0.28, now + 0.12);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    sweepOsc.connect(sweepGain);
    sweepGain.connect(this.ctx.destination);
    sweepOsc.start(now + 0.12);
    sweepOsc.stop(now + 0.46);

    // 3. Final impact warning double chime
    const chimeOsc1 = this.ctx.createOscillator();
    const chimeGain1 = this.ctx.createGain();
    chimeOsc1.type = 'triangle';
    chimeOsc1.frequency.setValueAtTime(340, now + 0.36);
    chimeGain1.gain.setValueAtTime(0.25, now + 0.36);
    chimeGain1.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    chimeOsc1.connect(chimeGain1);
    chimeGain1.connect(this.ctx.destination);
    chimeOsc1.start(now + 0.36);
    chimeOsc1.stop(now + 0.54);

    const chimeOsc2 = this.ctx.createOscillator();
    const chimeGain2 = this.ctx.createGain();
    chimeOsc2.type = 'sawtooth';
    chimeOsc2.frequency.setValueAtTime(220, now + 0.46);
    chimeGain2.gain.setValueAtTime(0.28, now + 0.46);
    chimeGain2.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    chimeOsc2.connect(chimeGain2);
    chimeGain2.connect(this.ctx.destination);
    chimeOsc2.start(now + 0.46);
    chimeOsc2.stop(now + 0.72);
  }

  public playChipPlace() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    
    // Thump (low body)
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.16);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    // Clink (poker chip resonance)
    const clink = this.ctx.createOscillator();
    const clinkGain = this.ctx.createGain();
    clink.type = 'triangle';
    clink.frequency.setValueAtTime(1400, now);
    clink.frequency.exponentialRampToValueAtTime(2200, now + 0.05);
    clink.frequency.exponentialRampToValueAtTime(900, now + 0.18);

    clinkGain.gain.setValueAtTime(0.2, now);
    clinkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    clink.connect(clinkGain);
    clinkGain.connect(this.ctx.destination);
    clink.start(now);
    clink.stop(now + 0.18);
  }

  public playJackAttack() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    // Sword clash metallic slice sound
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.25);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    // High shimmer
    const shimmer = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    shimmer.type = 'triangle';
    shimmer.frequency.setValueAtTime(2400, now);
    shimmer.frequency.exponentialRampToValueAtTime(800, now + 0.3);
    sGain.gain.setValueAtTime(0.25, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    shimmer.connect(sGain);
    sGain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.25);
    shimmer.start(now);
    shimmer.stop(now + 0.3);
  }

  public playVictoryFanfare() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const notes = [392, 523.25, 659.25, 783.99, 1046.5]; // G4, C5, E5, G5, C6 (Epic arpeggio)
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      const noteTime = now + idx * 0.09;
      const duration = idx === notes.length - 1 ? 0.6 : 0.25;

      gain.gain.setValueAtTime(0.25, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(noteTime);
      osc.stop(noteTime + duration);
    });
  }

  public playVictory() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const chords = [
      [523.25, 659.25, 783.99], // C
      [587.33, 739.99, 880.00], // D
      [659.25, 830.61, 987.77], // E
      [783.99, 987.77, 1174.66, 1567.98], // G triumphant finish
    ];

    const now = this.ctx.currentTime;
    chords.forEach((chord, step) => {
      if (!this.ctx) return;
      const stepTime = now + step * 0.22;
      const duration = step === chords.length - 1 ? 1.0 : 0.25;

      chord.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, stepTime);

        gain.gain.setValueAtTime(0.18, stepTime);
        gain.gain.exponentialRampToValueAtTime(0.001, stepTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(stepTime);
        osc.stop(stepTime + duration);
      });
    });
  }

  /**
   * Celebratory multi-stage Level-Up fanfare:
   * 1) Rising threshold energy swell (0.00s - 0.34s)
   * 2) Crisp heroic ascending bell arpeggio (0.34s - 0.72s)
   * 3) Radiant C-major resolution chord + optional Rank Promotion high crown shimmer (0.74s - 1.75s)
   */
  public playLevelUp(isRankPromotion = false) {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Rising threshold shimmer swell
    const swellOsc = ctx.createOscillator();
    const swellGain = ctx.createGain();
    swellOsc.type = 'sine';
    swellOsc.frequency.setValueAtTime(329.63, now); // E4
    swellOsc.frequency.exponentialRampToValueAtTime(659.25, now + 0.32); // E5
    swellGain.gain.setValueAtTime(0.001, now);
    swellGain.gain.linearRampToValueAtTime(0.14, now + 0.24);
    swellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    swellOsc.connect(swellGain);
    swellGain.connect(ctx.destination);
    swellOsc.start(now);
    swellOsc.stop(now + 0.36);

    const swellHarm = ctx.createOscillator();
    const swellHarmGain = ctx.createGain();
    swellHarm.type = 'triangle';
    swellHarm.frequency.setValueAtTime(493.88, now); // B4
    swellHarm.frequency.exponentialRampToValueAtTime(987.77, now + 0.32); // B5
    swellHarmGain.gain.setValueAtTime(0.001, now);
    swellHarmGain.gain.linearRampToValueAtTime(0.08, now + 0.26);
    swellHarmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    swellHarm.connect(swellHarmGain);
    swellHarmGain.connect(ctx.destination);
    swellHarm.start(now);
    swellHarm.stop(now + 0.36);

    // 2. Heroic ascending bell arpeggio on threshold breakthrough
    const arpNotes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51]; // C5 E5 G5 B5 C6 E6
    arpNotes.forEach((freq, idx) => {
      const t = now + 0.34 + idx * 0.062;
      const dur = idx === arpNotes.length - 1 ? 0.42 : 0.24;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur);

      // Subtle octave bell overtone
      const chime = ctx.createOscillator();
      const chimeGain = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(freq * 2, t);
      chimeGain.gain.setValueAtTime(0.001, t);
      chimeGain.gain.linearRampToValueAtTime(0.075, t + 0.01);
      chimeGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.75);
      chime.connect(chimeGain);
      chimeGain.connect(ctx.destination);
      chime.start(t);
      chime.stop(t + dur * 0.75);
    });

    // 3. Radiant triumphant resolution chord
    const chordStart = now + 0.74;
    const chordNotes = [
      { freq: 261.63, type: 'sine' as OscillatorType, amp: 0.16, dur: 1.05 }, // C4 warm anchor
      { freq: 523.25, type: 'triangle' as OscillatorType, amp: 0.17, dur: 1.0 }, // C5
      { freq: 783.99, type: 'triangle' as OscillatorType, amp: 0.15, dur: 0.98 }, // G5
      { freq: 1046.5, type: 'triangle' as OscillatorType, amp: 0.18, dur: 1.05 }, // C6
      { freq: 1318.51, type: 'sine' as OscillatorType, amp: 0.13, dur: 1.05 }, // E6
      { freq: 1567.98, type: 'sine' as OscillatorType, amp: 0.11, dur: 1.1 }, // G6
    ];

    chordNotes.forEach(({ freq, type, amp, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, chordStart);
      gain.gain.setValueAtTime(0.001, chordStart);
      gain.gain.linearRampToValueAtTime(amp, chordStart + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, chordStart + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(chordStart);
      osc.stop(chordStart + dur);
    });

    // 4. Extra sparkling crown flourish when promoted to a new Rank Tier
    if (isRankPromotion) {
      const promoNotes = [1567.98, 1975.53, 2093.0]; // G6 -> B6 -> C7
      promoNotes.forEach((freq, idx) => {
        const t = chordStart + 0.14 + idx * 0.095;
        const dur = idx === promoNotes.length - 1 ? 0.75 : 0.25;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur);
      });
    }
  }

  public playDefeat() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const notes = [440, 415.3, 392, 349.23];
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.18);

      const noteTime = now + idx * 0.18;
      gain.gain.setValueAtTime(0.15, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.3);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(noteTime);
      osc.stop(noteTime + 0.3);
    });
  }

  public playCardWhoosh() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.12);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /**
   * Crisp card-in-flight air swoosh, plus an optional subtle mid-flight flip flick
   * when an opponent's face-down card flips face-up.
   */
  public playCardFlight(withFlip = false) {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Soft bandpass-filtered air swoosh (tactile card slide)
    const bufferSize = Math.floor(ctx.sampleRate * 0.12);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.11);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.12);

    // Subtle crisp mid-flight flip flick for face-down opponent cards
    if (withFlip) {
      const flipTime = now + 0.14;
      const osc = ctx.createOscillator();
      const flipGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, flipTime);
      osc.frequency.exponentialRampToValueAtTime(1180, flipTime + 0.045);

      flipGain.gain.setValueAtTime(0.075, flipTime);
      flipGain.gain.exponentialRampToValueAtTime(0.001, flipTime + 0.05);

      osc.connect(flipGain);
      flipGain.connect(ctx.destination);
      osc.start(flipTime);
      osc.stop(flipTime + 0.055);
    }
  }

  /**
   * Snappy tactile card landing tap onto the table surface.
   */
  public playCardLand() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.055);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }


  /**
   * Stay Alive: Card dealing / shuffling cascade sound
   */
  public playCardDeal() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const start = now + i * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(950 + i * 70, start);
      osc.frequency.exponentialRampToValueAtTime(320, start + 0.04);

      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.04);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.04);
    }
  }

  /**
   * Stay Alive: Dramatic "tick-tick" warning sound when Running Total reaches 19, 20, or 21
   */
  public playTickWarning(total = 21) {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const baseFreq = total >= 21 ? 1320 : total === 20 ? 1100 : 920;

    // Double tick-tick pulse
    [0, 0.12].forEach((offset, idx) => {
      if (!this.ctx) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? baseFreq : baseFreq * 1.18, t);

      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.07);
    });
  }

  /**
   * Stay Alive: Cartoony "KABOOM!" explosion noise when BOMB is played or a player busts over 21
   */
  public playKaboom() {
    if (!this.sfxEnabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    // 1. Deep comic boom sub-drop
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(190, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.55);

    subGain.gain.setValueAtTime(0.42, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    sub.connect(subGain);
    subGain.connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + 0.55);

    // 2. White noise explosion burst
    const bufferSize = this.ctx.sampleRate * 0.45;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = this.ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.45);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.35, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    whiteNoise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    whiteNoise.start(now);
    whiteNoise.stop(now + 0.45);
  }

  public startBgm() {
    if (this.isBgmPlaying) return;
    this.initCtx();
    if (!this.ctx) return;

    this.isBgmPlaying = true;
    const notes = [130.81, 146.83, 164.81, 196.00, 220.00]; // C3 groove
    let step = 0;

    this.bgmInterval = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = notes[step % notes.length];
      step++;

      // Subtle warm walking bass
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);

      // Light acoustic click on offbeat
      if (step % 2 === 0) {
        const click = this.ctx.createOscillator();
        const clickGain = this.ctx.createGain();
        click.type = 'triangle';
        click.frequency.setValueAtTime(800, now + 0.2);
        clickGain.gain.setValueAtTime(0.015, now + 0.2);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        click.connect(clickGain);
        clickGain.connect(this.ctx.destination);
        click.start(now + 0.2);
        click.stop(now + 0.25);
      }
    }, 450);
  }

  public stopBgm() {
    this.isBgmPlaying = false;
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }
}

export const soundFx = new SoundSystem();
