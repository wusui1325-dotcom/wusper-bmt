(function () {
  'use strict';
  window.BMT = window.BMT || {};

  // Procedural indoor championship hall acoustics + layered badminton SFX
  const SFX = {
    ctx: null,
    reverb: null,
    master: null,
    muted: false,

    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.85;
        this.master.connect(this.ctx.destination);

        // Build subtle indoor gymnasium hall impulse response (0.65s tail)
        try {
          const sr = this.ctx.sampleRate;
          const len = Math.floor(sr * 0.65);
          const ir = this.ctx.createBuffer(2, len, sr);
          for (let ch = 0; ch < 2; ch++) {
            const d = ir.getChannelData(ch);
            for (let i = 0; i < len; i++) {
              const t = i / len;
              const decay = Math.pow(1 - t, 3.2);
              d[i] = (Math.random() * 2 - 1) * decay * 0.28;
            }
          }
          const conv = this.ctx.createConvolver();
          conv.buffer = ir;
          const wet = this.ctx.createGain();
          wet.gain.value = 0.24;
          conv.connect(wet);
          wet.connect(this.master);
          this.reverb = conv;
        } catch (_) {
          this.reverb = null;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },

    connectOut(node, sendReverb) {
      if (!this.master) return;
      node.connect(this.master);
      if (sendReverb && this.reverb) node.connect(this.reverb);
    },

    playHit(type, mishit, quality) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const isPerfect = quality === 'perfect' && !mishit;
      const isSmash = type === 'smash';
      const isSoft = type === 'net' || type === 'drop';
      const isFast = type === 'drive' || type === 'flick';

      // 1. High-tension string bed transient crack (filtered noise burst)
      const dur = mishit ? 0.065 : (isSmash ? 0.145 : (isSoft ? 0.05 : 0.085));
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const env = Math.pow(1 - i / data.length, isSmash ? 1.9 : 3.1);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = mishit ? 560 : (isSmash ? 2350 : (isFast ? 1850 : (isSoft ? 1150 : 1580)));
      filter.Q.value = mishit ? 3.8 : (isSmash ? 1.15 : 1.85);

      const ng = this.ctx.createGain();
      ng.gain.value = mishit ? 0.22 : (isSmash ? 0.62 : (isFast ? 0.40 : (isSoft ? 0.17 : 0.31))) * (isPerfect ? 1.15 : 1.0);

      noise.connect(filter);
      filter.connect(ng);
      this.connectOut(ng, true);
      noise.start(now);

      // 2. Cork-on-nylon resonant body punch
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = mishit ? 'sawtooth' : 'triangle';
      const baseFreq = mishit ? 200 : (isSmash ? 620 : (isFast ? 520 : (isSoft ? 340 : 450)));
      osc.frequency.setValueAtTime(baseFreq * (isPerfect ? 1.12 : 1.0), now);
      osc.frequency.exponentialRampToValueAtTime(105, now + dur);
      og.gain.setValueAtTime(mishit ? 0.14 : (isSmash ? 0.36 : (isSoft ? 0.09 : 0.20)), now);
      og.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(og);
      this.connectOut(og, true);
      osc.start(now);
      osc.stop(now + dur + 0.01);

      // 3. Sweet-spot high-tension string ping harmonic (authentic badminton "PING!")
      if (isPerfect || isSmash) {
        const ping = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        ping.type = 'sine';
        const pFreq = isSmash ? 1480 : 1220;
        ping.frequency.setValueAtTime(pFreq, now);
        ping.frequency.exponentialRampToValueAtTime(pFreq * 0.72, now + 0.09);
        pg.gain.setValueAtTime(isSmash ? 0.13 : 0.075, now);
        pg.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);
        ping.connect(pg);
        this.connectOut(pg, true);
        ping.start(now);
        ping.stop(now + 0.10);
      }
    },

    playWhoosh(intensity) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dur = 0.11;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        const env = Math.sin(t * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.exponentialRampToValueAtTime(1150, now + dur * 0.6);
      bp.frequency.exponentialRampToValueAtTime(340, now + dur);
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.value = Math.min(0.16, 0.07 * (intensity || 1));
      src.connect(bp);
      bp.connect(g);
      this.connectOut(g, false);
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
      const f0 = 2100 + Math.random() * 550;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.28, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, now + 0.085);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.032, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
      osc.connect(g);
      this.connectOut(g, true);
      osc.start(now);
      osc.stop(now + 0.095);
    },

    playPenalty() {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.16);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      this.connectOut(gain, false);
      osc.start(now);
      osc.stop(now + 0.17);
    },

    playDash() {
      this.playShoeSqueak();
      this.playWhoosh(1.2);
    },

    playNet() {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.14);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      this.connectOut(gain, true);
      osc.start(now);
      osc.stop(now + 0.15);
    },

    playPoint(playerWon) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = playerWon ? [523.25, 659.25, 783.99] : [392.0, 329.63];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.10, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.24);
        osc.connect(gain);
        this.connectOut(gain, true);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.26);
      });

      // Subtle arena applause swell on player point
      if (playerWon) {
        const dur = 0.75;
        const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) {
          const t = i / d.length;
          const env = Math.sin(Math.pow(t, 0.65) * Math.PI);
          d[i] = (Math.random() * 2 - 1) * env * 0.35;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1350;
        bp.Q.value = 0.85;
        const cg = this.ctx.createGain();
        cg.gain.value = 0.11;
        src.connect(bp);
        bp.connect(cg);
        this.connectOut(cg, true);
        src.start(now + 0.08);
      }
    }
  };

  function haptic(ms) {
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (_) {}
    }
  }

  window.BMT.SFX = SFX;
  window.BMT.haptic = haptic;
})();
