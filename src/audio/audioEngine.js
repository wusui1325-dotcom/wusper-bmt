// Procedural Broadcast-Grade Badminton Web Audio Engine
// Arena-sized stereo convolver reverb, tension-pitched string "PING!", crowd swells & Hawk-Eye SFX

export const AudioEngine = {
  ctx: null,
  master: null,
  reverb: null,
  wetGain: null,
  muted: false,
  reverbTail: 0.78,

  init(arenaCfg) {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.88;
      this.master.connect(this.ctx.destination);
      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = arenaCfg?.reverbWet ?? 0.26;
      this.wetGain.connect(this.master);
      this.rebuildReverb(arenaCfg?.reverbTail ?? 0.78, arenaCfg?.reverbWet ?? 0.26);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },

  rebuildReverb(tailSec = 0.78, wet = 0.26) {
    if (!this.ctx || !this.wetGain) return;
    this.reverbTail = tailSec;
    this.wetGain.gain.value = wet;
    try {
      const sr = this.ctx.sampleRate;
      const len = Math.max(1024, Math.floor(sr * tailSec));
      const ir = this.ctx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          const t = i / len;
          d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.1) * 0.28;
        }
      }
      if (this.reverb) this.reverb.disconnect();
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = ir;
      this.reverb.connect(this.wetGain);
    } catch {
      this.reverb = null;
    }
  },

  out(node, sendReverb = true) {
    if (!this.master) return;
    node.connect(this.master);
    if (sendReverb && this.reverb) node.connect(this.reverb);
  },

  playHit(type, grade = 'good', tensionLbs = 26) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const isSmash = type === 'smash' || type === 'kill';
    const isSoft = type === 'net' || type === 'drop';
    const isFast = type === 'drive' || type === 'flick';
    const isPerfect = grade === 'perfect';
    const isStretched = grade === 'stretched';

    // Pitch shifts organically with player's racket string tension (22..32 lbs)!
    const tRatio = 0.88 + ((tensionLbs - 22) / 10) * 0.26;

    // 1. String bed transient crack
    const dur = isSmash ? 0.16 : (isSoft ? 0.055 : 0.09);
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, isSmash ? 1.8 : 3.2);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (isStretched ? 760 : (isSmash ? 2450 : (isFast ? 1920 : (isSoft ? 1200 : 1620)))) * tRatio;
    bp.Q.value = isStretched ? 3.1 : (isSmash ? 1.1 : 1.7);

    const ng = this.ctx.createGain();
    ng.gain.value = (isSmash ? 0.68 : (isFast ? 0.42 : (isSoft ? 0.19 : 0.34))) * (isPerfect ? 1.15 : (isStretched ? 0.72 : 1.0));
    noise.connect(bp);
    bp.connect(ng);
    this.out(ng, true);
    noise.start(now);

    // 2. Cork-on-nylon resonant punch
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = isStretched ? 'sawtooth' : 'triangle';
    const baseF = (isSmash ? 640 : (isFast ? 520 : (isSoft ? 320 : 440))) * tRatio;
    osc.frequency.setValueAtTime(baseF * (isPerfect ? 1.12 : 1.0), now);
    osc.frequency.exponentialRampToValueAtTime(isSmash ? 82 : 108, now + dur);
    og.gain.setValueAtTime(isSmash ? 0.42 : (isSoft ? 0.10 : 0.22), now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(og);
    this.out(og, true);
    osc.start(now);
    osc.stop(now + dur + 0.015);

    // 3. Signature high-tension badminton "PING!" harmonic
    if (isPerfect || isSmash || isFast) {
      const ping = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      ping.type = 'sine';
      const pf = (isSmash ? 1560 : 1280) * tRatio;
      ping.frequency.setValueAtTime(pf, now);
      ping.frequency.exponentialRampToValueAtTime(pf * 0.74, now + 0.11);
      pg.gain.setValueAtTime(isSmash ? 0.16 : 0.08, now);
      pg.gain.exponentialRampToValueAtTime(0.0008, now + 0.115);
      ping.connect(pg);
      this.out(pg, true);
      ping.start(now);
      ping.stop(now + 0.12);
    }

    // 4. Smash chest-thump sub boom!
    if (isSmash) {
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(118, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      sg.gain.setValueAtTime(isPerfect ? 0.34 : 0.22, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      sub.connect(sg);
      this.out(sg, false);
      sub.start(now);
      sub.stop(now + 0.16);
    }
  },

  playWhoosh(intensity = 1.0) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = 0.11;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(380, now);
    bp.frequency.exponentialRampToValueAtTime(1250, now + dur * 0.6);
    bp.frequency.exponentialRampToValueAtTime(310, now + dur);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.value = Math.min(0.18, 0.08 * intensity);
    src.connect(bp);
    bp.connect(g);
    this.out(g, false);
    src.start(now);
  },

  playShoeSqueak() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const f0 = 2050 + Math.random() * 620;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.26, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.90, now + 0.085);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.036, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
    osc.connect(g);
    this.out(g, true);
    osc.start(now);
    osc.stop(now + 0.095);
  },

  playNetCord(hard = false) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hard ? 185 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.16);
    g.gain.setValueAtTime(hard ? 0.28 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    this.out(g, true);
    osc.start(now);
    osc.stop(now + 0.18);
  },

  playPoint(playerWon, bigMoment = false) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = playerWon ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 311.13];
    const used = playerWon && !bigMoment ? notes.slice(0, 3) : notes;
    used.forEach((f, idx) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now + idx * 0.075);
      g.gain.setValueAtTime(0.11, now + idx * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.28);
      o.connect(g);
      this.out(g, true);
      o.start(now + idx * 0.075);
      o.stop(now + idx * 0.075 + 0.30);
    });

    // Stadium crowd applause swell
    if (playerWon || bigMoment) {
      const dur = bigMoment ? 1.35 : 0.85;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length;
        const env = Math.sin(Math.pow(t, 0.55) * Math.PI);
        d[i] = (Math.random() * 2 - 1) * env * 0.42;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1420;
      bp.Q.value = 0.75;
      const g = this.ctx.createGain();
      g.gain.value = bigMoment ? 0.16 : 0.11;
      src.connect(bp);
      bp.connect(g);
      this.out(g, true);
      src.start(now + 0.08);
    }
  },

  playHawkEyeScan() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.95);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    osc.connect(lp);
    lp.connect(g);
    this.out(g, true);
    osc.start(now);
    osc.stop(now + 1.08);
  },

  playHawkEyeVerdict(isIn) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = isIn ? [587.33, 880.0] : [261.63, 196.0];
    freqs.forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now + i * 0.11);
      g.gain.setValueAtTime(0.18, now + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.48);
      o.connect(g);
      this.out(g, true);
      o.start(now + i * 0.11);
      o.stop(now + i * 0.11 + 0.5);
    });
  },

  playDrillTarget() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, now);
    o.frequency.exponentialRampToValueAtTime(1320, now + 0.14);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    o.connect(g);
    this.out(g, true);
    o.start(now);
    o.stop(now + 0.24);
  }
};

export function haptic(pattern) {
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try { navigator.vibrate(pattern); } catch { /* ignore */ }
  }
}
