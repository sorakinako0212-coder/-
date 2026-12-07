import { WeaponCategoryKey, WeaponArchetype } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public playShoot(category: WeaponCategoryKey, archetype: WeaponArchetype) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    if (category === 'melee') {
      // Crisp air slash whoosh (+ electric thunder crackle for lightning_katana, twin-slash for dual_blades)
      const isDual = archetype === 'dual_blades';
      const passes = isDual ? 2 : 1;
      for (let i = 0; i < passes; i++) {
        const offset = i * 0.055;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(
          archetype === 'claymore' ? 480 : isDual ? (i === 0 ? 1350 : 1650) : 950,
          t + offset,
        );
        filter.frequency.exponentialRampToValueAtTime(220, t + offset + 0.14);
        filter.Q.value = isDual ? 2.2 : 1.6;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, t + offset);
        gain.gain.linearRampToValueAtTime(isDual ? 0.2 : 0.24, t + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.14);
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start(t + offset);
        src.stop(t + offset + 0.15);
      }

      if (archetype === 'lightning_katana') {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1150, t);
        osc.frequency.exponentialRampToValueAtTime(140, t + 0.18);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.16, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        osc.connect(og).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      } else if (archetype === 'inori_seimu') {
        // Crisp emerald wind-blade chime + slicing gale
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1320, t);
        osc.frequency.exponentialRampToValueAtTime(520, t + 0.22);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.12, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
        osc.connect(og).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      } else if (archetype === 'yumeyo_naginata') {
        // Sharp spirit sniper crack + resonant amethyst naginata sweep
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(940, t);
        osc.frequency.exponentialRampToValueAtTime(110, t + 0.22);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.18, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
        osc.connect(og).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      } else if (archetype === 'prototype_kq_h4ru') {
        // High-tech silver-pink katana grapple tether launch chime + energy zip
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(620, t);
        osc.frequency.exponentialRampToValueAtTime(1480, t + 0.14);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.16, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
        osc.connect(og).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
      }
      return;
    }

    if (archetype === 'crow_nightmare') {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.exponentialRampToValueAtTime(68, t + 0.068);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.072);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.078);

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2450, t);
      bp.Q.value = 1.0;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.145, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.068);
      noise.connect(bp).connect(nGain).connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.074);
      return;
    }

    if (archetype === 'mini_railgun') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.048);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.055);
      return;
    }

    if (archetype === 'tesla' || archetype === 'cryo_cannon' || archetype === 'inori_kouka') {
      const osc = ctx.createOscillator();
      osc.type = archetype === 'tesla' ? 'sawtooth' : archetype === 'inori_kouka' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(archetype === 'tesla' ? 920 : archetype === 'inori_kouka' ? 1040 : 1280, t);
      osc.frequency.exponentialRampToValueAtTime(archetype === 'tesla' ? 280 : archetype === 'inori_kouka' ? 760 : 620, t + 0.09);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.095);
      return;
    }

    if (
      archetype === 'cyan_carbine' ||
      archetype === 'cyan_revolver' ||
      archetype === 'cyan_lance'
    ) {
      const isRev = archetype === 'cyan_revolver';
      const isLance = archetype === 'cyan_lance';
      const dur = isRev ? 0.16 : isLance ? 0.12 : 0.065;
      const osc = ctx.createOscillator();
      osc.type = isRev ? 'triangle' : isLance ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(isRev ? 960 : isLance ? 1440 : 1180, t);
      osc.frequency.exponentialRampToValueAtTime(isRev ? 180 : isLance ? 420 : 340, t + dur);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(isRev ? 0.19 : isLance ? 0.14 : 0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.01);

      const chime = ctx.createOscillator();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(isRev ? 1920 : 2160, t);
      chime.frequency.exponentialRampToValueAtTime(isRev ? 1120 : 1480, t + dur * 0.85);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(isRev ? 0.075 : 0.045, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.9);
      chime.connect(cg).connect(ctx.destination);
      chime.start(t);
      chime.stop(t + dur + 0.01);
      return;
    }

    if (
      category === 'sniper' ||
      archetype === 'railgun' ||
      archetype === 'railpistol' ||
      archetype === 'exterminate_laser' ||
      archetype === 'kurozakura_saisei'
    ) {
      // High-energy crack + sub punch
      const isCheckmate = archetype === 'checkmate_sniper' || archetype === 'fatal_disaster';
      const dur = isCheckmate ? 0.11 : archetype === 'kurozakura_saisei' ? 0.15 : 0.23;
      const osc = ctx.createOscillator();
      osc.type =
        archetype === 'railgun' ||
        archetype === 'railpistol' ||
        archetype === 'exterminate_laser' ||
        archetype === 'kurozakura_saisei' ||
        archetype === 'soul_sniper' ||
        archetype === 'prototype_dlxxxvi' ||
        archetype === 'fatal_disaster' ||
        isCheckmate
          ? 'sawtooth'
          : 'triangle';
      osc.frequency.setValueAtTime(
        archetype === 'exterminate_laser'
          ? 1120
          : archetype === 'railgun'
          ? 880
          : archetype === 'fatal_disaster'
          ? 820
          : archetype === 'prototype_dlxxxvi'
          ? 760
          : isCheckmate
          ? 640
          : 420,
        t,
      );
      osc.frequency.exponentialRampToValueAtTime(isCheckmate ? 110 : 55, t + dur);
      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(isCheckmate ? 0.16 : 0.24, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.01);
      osc.connect(oscGain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'highpass';
      bp.frequency.setValueAtTime(isCheckmate ? 1400 : 900, t);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(isCheckmate ? 0.18 : 0.28, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      noise.connect(bp).connect(nGain).connect(ctx.destination);
      noise.start(t);
      noise.stop(t + dur + 0.01);
      return;
    }

    if (archetype === 'lethal_drone_system') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(1140, t + 0.13);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
      return;
    }

    if (category === 'heavy' && archetype !== 'heavy_shotgun' && archetype !== 'inori_senga') {
      const dur = archetype === 'flamethrower' ? 0.08 : 0.26;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(archetype === 'flamethrower' ? 180 : 140, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(archetype === 'flamethrower' ? 0.09 : 0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.01);

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(archetype === 'flamethrower' ? 1400 : 750, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(archetype === 'flamethrower' ? 0.1 : 0.22, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + dur);
      noise.connect(lp).connect(ng).connect(ctx.destination);
      noise.start(t);
      noise.stop(t + dur + 0.01);
      return;
    }

    // Standard auto / semi / shotgun punch
    const isShotgun =
      archetype === 'shotgun' ||
      archetype === 'heavy_shotgun' ||
      archetype === 'bird_strike' ||
      archetype === 'inori_senga' ||
      archetype === 'kakuzakura_hakai' ||
      archetype === 'deadly_access';
    const isGatling = archetype === 'gatling' || archetype === 'smg';
    const dur = isShotgun ? 0.18 : isGatling ? 0.065 : 0.11;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isShotgun ? 190 : isGatling ? 310 : 250, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + dur);
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(isShotgun ? 0.26 : isGatling ? 0.12 : 0.17, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.01);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isShotgun ? 1100 : 1850, t);
    filter.Q.value = 0.85;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(isShotgun ? 0.28 : isGatling ? 0.11 : 0.16, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + dur + 0.01);
  }

  public playExplosion(intensity = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(24, t + 0.42);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32 * Math.min(intensity, 1.3), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.46);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.45);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.3 * Math.min(intensity, 1.3), t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
    noise.connect(lp).connect(ng).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.47);
  }

  public playBombDetonate() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
    this.playExplosion(1.15);
  }

  public playPrototypeLaser() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(680, t);
    osc1.frequency.exponentialRampToValueAtTime(92, t + 0.38);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.24, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc1.connect(g1).connect(ctx.destination);
    osc1.start(t);
    osc1.stop(t + 0.42);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1020, t);
    osc2.frequency.exponentialRampToValueAtTime(220, t + 0.3);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.14, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc2.connect(g2).connect(ctx.destination);
    osc2.start(t);
    osc2.stop(t + 0.34);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    noise.connect(bp).connect(ng).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.34);
  }

  public playPrototypeLaserPulse() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(340, t);
    osc1.frequency.exponentialRampToValueAtTime(220, t + 0.22);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.01, t);
    g1.gain.linearRampToValueAtTime(0.11, t + 0.03);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
    osc1.connect(g1).connect(ctx.destination);
    osc1.start(t);
    osc1.stop(t + 0.24);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(680, t);
    osc2.frequency.exponentialRampToValueAtTime(510, t + 0.22);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.01, t);
    g2.gain.linearRampToValueAtTime(0.07, t + 0.03);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
    osc2.connect(g2).connect(ctx.destination);
    osc2.start(t);
    osc2.stop(t + 0.24);
  }

  public playPrototypeOrbs() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [520, 620, 740, 880];
    notes.forEach((freq, idx) => {
      const start = t + idx * 0.022;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.45, start + 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.11);
      osc.connect(g).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.12);
    });
  }

  public playHitmarker(crit: boolean, kill: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const base = kill ? 1320 : crit ? 1120 : 760;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.25, t + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(kill ? 0.14 : crit ? 0.11 : 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  public playReload() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [0, 0.12].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 0 ? 440 : 680, t + offset);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.05, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.04);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + offset);
      osc.stop(t + offset + 0.045);
    });
  }

  public playSwitch() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(720, t + 0.035);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.045);
  }

  public playPickup() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.045);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.12);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + i * 0.045);
      osc.stop(t + i * 0.045 + 0.13);
    });
  }

  public playJumpPad() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playDamage() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  public playWaveClear() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.1, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.25);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + i * 0.07);
      osc.stop(t + i * 0.07 + 0.26);
    });
  }

  public playCloak() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.28);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.31);
  }

  public playCrowDash() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(320, t + 0.28);
    bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    src.connect(bp).connect(ng).connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.31);
  }

  public playCheckmateReload() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [740, 1180].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.04);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.04 + 0.09);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + i * 0.04);
      osc.stop(t + i * 0.04 + 0.1);
    });
  }

  public playGadgetDeploy() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [360, 540, 810].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.045);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.11);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + i * 0.045);
      osc.stop(t + i * 0.045 + 0.12);
    });
  }

  public playShieldActivate() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.24);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.29);
  }

  public playMissileLaunch() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(680, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.21);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1200, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.15, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    noise.connect(bp).connect(ng).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.23);
  }

  public playTurretShot() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(680, t);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.055);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playGuardStart() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [392, 587.33].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.035);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + i * 0.035 + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, t + i * 0.035);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.035 + 0.16);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + i * 0.035);
      osc.stop(t + i * 0.035 + 0.17);
    });
  }

  public playGuardBlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Metallic barrier parry clang + crisp high harmonic chime
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1480, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);

    const chime = ctx.createOscillator();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(2120, t);
    chime.frequency.exponentialRampToValueAtTime(1640, t + 0.07);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.09, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    chime.connect(cg).connect(ctx.destination);
    chime.start(t);
    chime.stop(t + 0.09);
  }

  public playCrimsonThunder() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    // Deep thunderclap rumble + jagged high-voltage crack
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.28);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.24, t + 0.012);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    noise.connect(lp).connect(ng).connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.31);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(760, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.24);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.14, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(og).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playElectrifiedJam() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.linearRampToValueAtTime(95, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);

    const spark = ctx.createOscillator();
    spark.type = 'square';
    spark.frequency.setValueAtTime(1420, t);
    spark.frequency.exponentialRampToValueAtTime(380, t + 0.045);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.055, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    spark.connect(sg).connect(ctx.destination);
    spark.start(t);
    spark.stop(t + 0.055);
  }
}

export const soundEngine = new SoundEngine();
