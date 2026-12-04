(() => {
  const MM = (window.MeltMelon = window.MeltMelon || {});

  const STORAGE_KEY = 'melt_melon_muted_v1';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = localStorage.getItem(STORAGE_KEY) === '1';
      this.lastImpactAt = 0;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
      if (!this.muted) {
        this.playClick();
      }
      return this.muted;
    }

    playClick() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.055);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playDrop(tier) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const baseFreq = 390 - tier * 24;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * 1.18, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.78, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    }

    playImpact(intensity = 0.4, tier = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (intensity < 0.06) return;
      const nowMs = performance.now();
      if (nowMs - this.lastImpactAt < 120) return;
      this.lastImpactAt = nowMs;

      const now = ctx.currentTime;
      // Soft jelly "boing / bloop" pitch dip-and-rebound
      const baseFreq = Math.max(115, 250 - tier * 13);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * 1.08, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.96, now + 0.11);

      const vol = Math.min(0.075, 0.014 + intensity * 0.058);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.135);
    }

    playMerge(toTier, combo = 1) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Pentatonic pleasant marimba scale
      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const idx = Math.min(scale.length - 1, Math.max(0, toTier - 1 + Math.min(combo - 1, 3)));
      const root = scale[idx];

      // Jelly pop bubble
      const popOsc = ctx.createOscillator();
      const popGain = ctx.createGain();
      popOsc.type = 'sine';
      popOsc.frequency.setValueAtTime(root * 0.55, now);
      popOsc.frequency.exponentialRampToValueAtTime(root * 1.15, now + 0.08);
      popGain.gain.setValueAtTime(0.11, now);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      popOsc.connect(popGain).connect(ctx.destination);
      popOsc.start(now);
      popOsc.stop(now + 0.13);

      // Warm bell harmonic
      const bell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bell.type = 'triangle';
      bell.frequency.setValueAtTime(root, now + 0.02);
      bellGain.gain.setValueAtTime(0.12, now + 0.02);
      bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      bell.connect(bellGain).connect(ctx.destination);
      bell.start(now + 0.02);
      bell.stop(now + 0.36);

      // Extra shimmer on big merges or combos
      if (combo >= 2 || toTier >= 7) {
        const fifth = ctx.createOscillator();
        const fifthGain = ctx.createGain();
        fifth.type = 'sine';
        fifth.frequency.setValueAtTime(root * 1.5, now + 0.055);
        fifthGain.gain.setValueAtTime(0.075, now + 0.055);
        fifthGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        fifth.connect(fifthGain).connect(ctx.destination);
        fifth.start(now + 0.055);
        fifth.stop(now + 0.4);
      }

      // Watermelon triumph arpeggio!
      if (toTier === 10) {
        const chord = [523.25, 659.25, 783.99, 1046.5];
        chord.forEach((f, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'triangle';
          const t = now + i * 0.075;
          o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.11, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
          o.connect(g).connect(ctx.destination);
          o.start(t);
          o.stop(t + 0.55);
        });
      }
    }

    playSoften() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [330, 392, 493.88, 587.33];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.055;
        osc.frequency.setValueAtTime(f * 0.94, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.03, t + 0.24);
        gain.gain.setValueAtTime(0.07, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.35);
      });
    }

    playGameOver() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [440, 392, 329.63, 261.63];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.12;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    }
  }

  MM.audio = new SoundEngine();
})();
