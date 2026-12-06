(function () {
  'use strict';
  window.BMT = window.BMT || {};

  // Smooth Hermite & cubic easing helpers for authentic athletic biomechanics
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function smoothstep(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
  function easeOutCubic(t) { t = clamp01(t); return 1 - Math.pow(1 - t, 3); }
  function easeInOutQuad(t) { t = clamp01(t); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // Evaluate a multi-keyframe pose array [{t, pose:[rx,ry,rz,rRotX,rRotY,rRotZ, wRotX,wRotY,wRotZ, lx,ly,lz,lRotX,lRotY,lRotZ]}]
  function evalKeyframes(keys, t) {
    if (t <= keys[0].t) return keys[0].p;
    const last = keys[keys.length - 1];
    if (t >= last.t) return last.p;
    for (let i = 0; i < keys.length - 1; i++) {
      const k0 = keys[i], k1 = keys[i + 1];
      if (t >= k0.t && t <= k1.t) {
        const span = Math.max(0.0001, k1.t - k0.t);
        const u = k1.ease ? k1.ease((t - k0.t) / span) : smoothstep((t - k0.t) / span);
        const out = new Array(15);
        for (let j = 0; j < 15; j++) out[j] = lerp(k0.p[j], k1.p[j], u);
        return out;
      }
    }
    return last.p;
  }

  // Biomechanically accurate keyframe tables for ALL 8 actions (Forehand & Backhand!)
  // Pose layout:
  // [0..2] rx, ry, rz | [3..5] rRotX, rRotY, rRotZ (forearm) | [6..8] wRotX, wRotY, wRotZ (wrist pronation/snap)
  // [9..11] lx, ly, lz | [12..14] lRotX, lRotY, lRotZ (left balancing arm)
  const ACTION_KEYFRAMES = {
    // 1. JUMP SMASH: Left arm aims up -> deep overhead backscratch coil -> violent forearm pronation slam -> cross-body follow-through
    smash_forehand: [
      { t: 0.00, p: [ 0.34, -0.26, -0.52,  -0.25, -0.22,  0.22,   0.00,  0.00,  0.00,  -0.36, -0.34, -0.56,  -0.35,  0.35, -0.25] },
      { t: 0.24, p: [ 0.44,  0.28, -0.40,   0.95, -0.42,  0.32,   0.45, -0.38,  0.18,  -0.24,  0.16, -0.66,  -0.08,  0.20,  0.12], ease: easeOutCubic },
      { t: 0.44, p: [ 0.18,  0.18, -0.68,  -0.48, -0.05,  0.52,  -0.55,  0.48,  0.35,  -0.44, -0.24, -0.52,  -0.55,  0.48, -0.35], ease: easeInOutQuad },
      { t: 0.64, p: [-0.26, -0.44, -0.62,  -1.65,  0.42,  0.98,  -0.38,  0.65,  0.25,  -0.54, -0.56, -0.46,  -0.75,  0.55, -0.52], ease: easeOutCubic },
      { t: 1.00, p: [ 0.32, -0.32, -0.56,  -0.35, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    // 2. CLEAR (FOREHAND): Smooth high overhead whip with full upward-forward extension
    clear_forehand: [
      { t: 0.00, p: [ 0.34, -0.28, -0.54,  -0.28, -0.22,  0.22,   0.00,  0.00,  0.00,  -0.38, -0.36, -0.56,  -0.35,  0.35, -0.25] },
      { t: 0.26, p: [ 0.42,  0.20, -0.44,   0.72, -0.35,  0.24,   0.38, -0.30,  0.10,  -0.26,  0.06, -0.64,  -0.15,  0.25,  0.05], ease: easeOutCubic },
      { t: 0.48, p: [ 0.14,  0.14, -0.66,  -0.55, -0.08,  0.42,  -0.42,  0.38,  0.22,  -0.44, -0.28, -0.54,  -0.52,  0.45, -0.35], ease: easeInOutQuad },
      { t: 0.72, p: [-0.14, -0.34, -0.60,  -1.35,  0.28,  0.76,  -0.20,  0.32,  0.14,  -0.50, -0.48, -0.50,  -0.62,  0.45, -0.42], ease: easeOutCubic },
      { t: 1.00, p: [ 0.32, -0.32, -0.56,  -0.35, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    // 2B. CLEAR (BACKHAND): Overhead backhand elbow lead -> explosive forearm supination snap!
    clear_backhand: [
      { t: 0.00, p: [ 0.06, -0.24, -0.54,  -0.30,  0.45,  0.65,   0.00,  0.25,  0.00,  -0.44, -0.38, -0.54,  -0.40,  0.35, -0.32] },
      { t: 0.25, p: [-0.24,  0.08, -0.48,   0.32,  0.88,  1.05,   0.25,  0.45, -0.22,  -0.52, -0.32, -0.48,  -0.25,  0.20, -0.55], ease: easeOutCubic },
      { t: 0.48, p: [ 0.24,  0.20, -0.66,  -0.62, -0.35,  0.32,  -0.45, -0.55,  0.28,  -0.48, -0.44, -0.50,  -0.48,  0.45, -0.42], ease: easeInOutQuad },
      { t: 0.72, p: [ 0.44, -0.05, -0.60,  -0.88, -0.62,  0.12,  -0.22, -0.30,  0.15,  -0.46, -0.46, -0.52,  -0.45,  0.40, -0.35], ease: easeOutCubic },
      { t: 1.00, p: [ 0.14, -0.30, -0.56,  -0.32,  0.35,  0.55,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    // 3. DROP (DECEPTIVE HIGH-POINT SLICE): Mimics clear prep -> sudden deceleration & angled racket-face cut!
    drop_forehand: [
      { t: 0.00, p: [ 0.34, -0.28, -0.54,  -0.28, -0.22,  0.22,   0.00,  0.00,  0.00,  -0.38, -0.36, -0.56,  -0.35,  0.35, -0.25] },
      { t: 0.28, p: [ 0.40,  0.16, -0.46,   0.58, -0.32,  0.26,   0.26, -0.25,  0.15,  -0.28, -0.02, -0.62,  -0.20,  0.28, -0.05], ease: easeOutCubic },
      { t: 0.56, p: [ 0.16,  0.04, -0.68,  -0.52, -0.42,  0.58,  -0.18, -0.38,  0.32,  -0.40, -0.26, -0.58,  -0.42,  0.38, -0.28], ease: easeOutCubic },
      { t: 0.78, p: [ 0.10, -0.14, -0.68,  -0.78, -0.46,  0.64,  -0.15, -0.32,  0.26,  -0.42, -0.36, -0.56,  -0.45,  0.38, -0.30], ease: smoothstep },
      { t: 1.00, p: [ 0.32, -0.32, -0.56,  -0.35, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    drop_backhand: [
      { t: 0.00, p: [ 0.06, -0.24, -0.54,  -0.30,  0.45,  0.65,   0.00,  0.20,  0.00,  -0.44, -0.38, -0.54,  -0.40,  0.35, -0.32] },
      { t: 0.28, p: [-0.18,  0.02, -0.50,   0.18,  0.75,  0.95,   0.15,  0.32, -0.18,  -0.50, -0.34, -0.50,  -0.30,  0.25, -0.45], ease: easeOutCubic },
      { t: 0.58, p: [ 0.14,  0.02, -0.68,  -0.58,  0.10,  0.48,  -0.16, -0.22,  0.22,  -0.46, -0.38, -0.54,  -0.42,  0.38, -0.34], ease: easeOutCubic },
      { t: 1.00, p: [ 0.14, -0.30, -0.56,  -0.32,  0.35,  0.55,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    // 4A. DRIVE (FOREHAND): Razor-flat chest-height horizontal whip with crisp forearm pronation
    drive_forehand: [
      { t: 0.00, p: [ 0.36, -0.24, -0.54,  -0.35, -0.25,  0.45,   0.00,  0.00,  0.00,  -0.44, -0.38, -0.54,  -0.40,  0.35, -0.30] },
      { t: 0.22, p: [ 0.56, -0.20, -0.44,  -0.32, -1.08,  1.08,   0.10, -0.45,  0.12,  -0.48, -0.34, -0.50,  -0.32,  0.42, -0.42], ease: easeOutCubic },
      { t: 0.48, p: [-0.08, -0.20, -0.66,  -0.38,  0.45,  0.92,  -0.12,  0.52, -0.10,  -0.52, -0.42, -0.48,  -0.55,  0.45, -0.48], ease: easeInOutQuad },
      { t: 0.72, p: [-0.28, -0.24, -0.58,  -0.45,  0.95,  0.76,  -0.08,  0.32, -0.08,  -0.50, -0.44, -0.50,  -0.52,  0.42, -0.42], ease: easeOutCubic },
      { t: 1.00, p: [ 0.32, -0.32, -0.56,  -0.35, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    // 4B. DRIVE (BACKHAND): Thumb-pressed chest-height outward horizontal snap!
    drive_backhand: [
      { t: 0.00, p: [ 0.04, -0.24, -0.54,  -0.35,  0.52,  0.78,   0.00,  0.22,  0.00,  -0.44, -0.38, -0.54,  -0.40,  0.35, -0.30] },
      { t: 0.22, p: [-0.30, -0.22, -0.48,  -0.42,  1.22,  1.18,   0.15,  0.48, -0.15,  -0.54, -0.36, -0.46,  -0.25,  0.22, -0.58], ease: easeOutCubic },
      { t: 0.48, p: [ 0.34, -0.20, -0.66,  -0.36, -0.58,  0.82,  -0.10, -0.55,  0.18,  -0.50, -0.44, -0.48,  -0.48,  0.42, -0.44], ease: easeInOutQuad },
      { t: 0.72, p: [ 0.48, -0.22, -0.58,  -0.38, -0.88,  0.65,  -0.05, -0.30,  0.10,  -0.46, -0.44, -0.52,  -0.45,  0.38, -0.36], ease: easeOutCubic },
      { t: 1.00, p: [ 0.14, -0.30, -0.56,  -0.32,  0.35,  0.55,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    // 5. UNDERHAND LIFT: Deep low scoop from knee level upward to eye level
    lift_forehand: [
      { t: 0.00, p: [ 0.30, -0.38, -0.58,  -0.65, -0.22,  0.30,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.54,  -0.45,  0.35, -0.30] },
      { t: 0.25, p: [ 0.34, -0.58, -0.64,  -1.52, -0.28,  0.32,  -0.38, -0.15,  0.08,  -0.52, -0.42, -0.44,   0.08,  0.22, -0.62], ease: easeOutCubic },
      { t: 0.55, p: [ 0.18, -0.02, -0.72,  -0.18, -0.08,  0.22,   0.42,  0.18, -0.06,  -0.46, -0.22, -0.52,  -0.25,  0.35, -0.38], ease: easeInOutQuad },
      { t: 0.78, p: [ 0.12,  0.08, -0.66,   0.12, -0.05,  0.18,   0.25,  0.10, -0.04,  -0.44, -0.28, -0.54,  -0.35,  0.35, -0.32], ease: easeOutCubic },
      { t: 1.00, p: [ 0.32, -0.32, -0.56,  -0.35, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    // 6. HAIRPIN NET SPIN: Extended forward reach with open flat face & delicate under-cork tumbling slice
    net_forehand: [
      { t: 0.00, p: [ 0.24, -0.28, -0.62,  -0.62, -0.18,  0.40,   0.00,  0.00,  0.00,  -0.44, -0.38, -0.52,  -0.32,  0.35, -0.36] },
      { t: 0.28, p: [ 0.22, -0.26, -0.80,  -1.16, -0.32,  0.66,  -0.18, -0.28,  0.18,  -0.50, -0.30, -0.44,   0.10,  0.20, -0.60], ease: easeOutCubic },
      { t: 0.58, p: [ 0.06, -0.16, -0.82,  -0.88,  0.24,  0.92,   0.16,  0.42,  0.28,  -0.48, -0.32, -0.46,   0.04,  0.24, -0.55], ease: smoothstep },
      { t: 0.80, p: [ 0.10, -0.20, -0.76,  -0.82,  0.18,  0.76,   0.10,  0.24,  0.18,  -0.46, -0.36, -0.50,  -0.18,  0.30, -0.42], ease: smoothstep },
      { t: 1.00, p: [ 0.32, -0.32, -0.56,  -0.35, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    // 7. DECEPTIVE FLICK: Holds slow net-shot posture until t=0.38, then EXPLOSIVE late wrist & finger snap!
    flick_forehand: [
      { t: 0.00, p: [ 0.24, -0.28, -0.62,  -0.68, -0.22,  0.42,   0.00,  0.00,  0.00,  -0.44, -0.38, -0.52,  -0.32,  0.35, -0.36] },
      { t: 0.38, p: [ 0.22, -0.28, -0.76,  -1.08, -0.36,  0.60,  -0.24, -0.32,  0.12,  -0.48, -0.32, -0.46,   0.05,  0.22, -0.55], ease: smoothstep },
      { t: 0.56, p: [-0.06, -0.02, -0.68,  -0.25,  0.48,  0.88,   0.52,  0.65, -0.18,  -0.50, -0.36, -0.48,  -0.32,  0.38, -0.44], ease: easeOutCubic },
      { t: 0.78, p: [-0.10, -0.08, -0.64,  -0.30,  0.42,  0.72,   0.25,  0.35, -0.10,  -0.46, -0.40, -0.52,  -0.38,  0.36, -0.36], ease: smoothstep },
      { t: 1.00, p: [ 0.32, -0.32, -0.56,  -0.35, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ],

    // 8. SERVE RELEASE: Crisp authentic backhand/underhand serve tap as left hand opens & withdraws
    serve_release: [
      { t: 0.00, p: [ 0.26, -0.36, -0.52,  -0.68, -0.42,  0.52,  -0.22, -0.18,  0.05,  -0.12, -0.32, -0.56,  -0.78,  0.48, -0.18] },
      { t: 0.32, p: [ 0.10, -0.30, -0.64,  -0.52,  0.18,  0.58,   0.36,  0.32, -0.08,  -0.24, -0.38, -0.52,  -0.55,  0.38, -0.28], ease: easeOutCubic },
      { t: 0.62, p: [ 0.06, -0.24, -0.62,  -0.42,  0.26,  0.46,   0.22,  0.18, -0.04,  -0.38, -0.42, -0.54,  -0.44,  0.35, -0.30], ease: smoothstep },
      { t: 1.00, p: [ 0.32, -0.32, -0.56,  -0.35, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.42, -0.42, -0.56,  -0.42,  0.35, -0.28], ease: smoothstep }
    ]
  };

  // Persistent smoothly-interpolated first-person rig state
  const fpState = {
    p: [0.32, -0.32, -0.56, -0.35, -0.20, 0.24, 0, 0, 0, -0.42, -0.42, -0.56, -0.42, 0.35, -0.28],
    pinch: 0,
    gripTight: 0
  };

  function updateFirstPersonHands(fpParts, p, state, isFP, dt) {
    p.root.visible = !isFP;
    fpParts.fpRig.visible = isFP;
    if (!isFP) return;

    const s = state.shuttle;
    const spd = Math.hypot(p.vx, p.vz);
    const now = performance.now() * 0.0045;
    const bobY = (spd > 0.35 && p.y <= 0.05) ? Math.sin(p.walkCycle) * 0.020 : Math.sin(now) * 0.0055;
    const bobX = (spd > 0.35 && p.y <= 0.05) ? Math.cos(p.walkCycle * 0.5) * 0.013 : 0;

    // Determine dynamic forehand vs backhand readiness from shuttle position
    const relX = s.active ? Math.max(-1, Math.min(1, (s.x - p.x) / 2.0)) : 0.22;
    const relY = s.active ? Math.max(-0.5, Math.min(1, (s.y - 1.5) / 1.8)) : 0.0;
    const isBackhand = relX < -0.22;

    // Default athletic ready stance (pro badminton split-step guard: racket up & centered!)
    let target = [
      (isBackhand ? 0.12 : 0.32) + relX * 0.08 + bobX,
      -0.31 + relY * 0.11 + bobY,
      -0.56,
      -0.34 + relY * 0.22,
      isBackhand ? 0.42 : -0.20,
      isBackhand ? 0.64 : 0.24,
      0.0, isBackhand ? 0.18 : 0.0, 0.0,
      -0.42 - bobX * 0.6,
      -0.41 + bobY * 0.75,
      -0.56,
      -0.42, 0.35, -0.28
    ];

    let targetPinch = 0;
    let targetGripTight = 0;

    if (state.mode === 'serve' && state.server === 'player') {
      // Authentic serve-hold stance: left thumb & index pinch shuttlecock right in front!
      target = [
        0.26, -0.36 + bobY * 0.4, -0.52,
        -0.68, -0.42, 0.52,
        -0.22, -0.18, 0.05,
        -0.12, -0.32 + bobY * 0.4, -0.56,
        -0.78, 0.48, -0.18
      ];
      targetPinch = 1.0;
    } else if (p.swingTimer > 0) {
      const t = clamp01(1 - p.swingTimer / Math.max(0.05, p.swingDur));
      const hand = p.swingHand || (isBackhand ? 'backhand' : 'forehand');

      let tableKey = p.swingType + '_' + hand;
      if (p.swingType === 'serve') tableKey = 'serve_release';
      else if (!ACTION_KEYFRAMES[tableKey]) tableKey = p.swingType + '_forehand';
      const kf = ACTION_KEYFRAMES[tableKey] || ACTION_KEYFRAMES.clear_forehand;

      target = evalKeyframes(kf, t);
      // Tighten finger grip at impact window (0.35 - 0.60)
      targetGripTight = (t > 0.30 && t < 0.62) ? 1.0 : 0.2;
      if (p.swingType === 'serve') targetPinch = Math.max(0, 1 - t * 4.5);
    } else if (p.dashTimer > 0) {
      // Directional explosive lunge reach!
      const lxBias = p.dashDirX * 0.14;
      target = [
        0.20 + lxBias, -0.26, -0.78,
        -0.88, -0.12 - lxBias * 1.4, 0.44 + lxBias * 0.8,
        -0.18, 0.10, 0.08,
        -0.54 - lxBias * 0.5, -0.30, -0.42,
        0.24, 0.18, -0.68
      ];
      targetGripTight = 0.6;
    } else if (p.lockoutTimer > 0) {
      // Exhausted stagger / recovery dip
      target = [
        0.34, -0.48, -0.50,
        -0.72, -0.28, 0.42,
        -0.25, 0.0, 0.10,
        -0.44, -0.52, -0.50,
        -0.62, 0.32, -0.34
      ];
    } else if (p.celebrateTimer > 0) {
      const pump = Math.sin(p.celebrateTimer * 13) * 0.09;
      target = [
        0.34, -0.18 - pump, -0.52,
        -0.12, -0.15, 0.16,
        0.15, 0.0, 0.0,
        -0.28, -0.12 + pump, -0.52,
        -0.15, 0.25, 0.18
      ];
    }

    // Fast, crisp interpolation (snappy during swings, silky during stance transitions)
    const speed = p.swingTimer > 0 ? 34 : (p.dashTimer > 0 ? 22 : 14);
    const f = Math.min(1, dt * speed);
    for (let i = 0; i < 15; i++) {
      fpState.p[i] += (target[i] - fpState.p[i]) * f;
    }
    fpState.pinch += (targetPinch - fpState.pinch) * Math.min(1, dt * 18);
    fpState.gripTight += (targetGripTight - fpState.gripTight) * Math.min(1, dt * 24);

    // Subtle high-frequency racket impact vibration after sweet-spot contact
    let vibX = 0, vibZ = 0;
    if (p.hitImpactVib > 0) {
      p.hitImpactVib = Math.max(0, p.hitImpactVib - dt * 5.5);
      const amp = p.hitImpactVib * 0.032;
      const osc = Math.sin(performance.now() * 0.095);
      vibX = osc * amp;
      vibZ = Math.cos(performance.now() * 0.095) * amp * 0.7;
    }

    const cur = fpState.p;
    fpParts.fpRightHand.position.set(cur[0], cur[1], cur[2]);
    fpParts.fpRightHand.rotation.set(cur[3], cur[4], cur[5]);
    fpParts.fpRightWrist.rotation.set(cur[6] + vibX, cur[7], cur[8] + vibZ);

    // Subtle finger grip squeeze on smash/flick impact
    fpParts.rGripFingers.scale.setScalar(1 - fpState.gripTight * 0.045);

    fpParts.fpLeftHand.position.set(cur[9], cur[10], cur[11]);
    fpParts.fpLeftHand.rotation.set(cur[12], cur[13], cur[14]);

    // Left hand index + thumb pinch animation for serve!
    const pin = fpState.pinch;
    if (fpParts.lFingers && fpParts.lFingers.length >= 4) {
      // Index finger curls forward to pinch shuttle feathers
      fpParts.lFingers[3].base.rotation.x = lerp(-0.32, -0.78, pin);
      fpParts.lFingers[3].mid.rotation.x = lerp(-0.40, -0.72, pin);
      // Other fingers relax slightly
      for (let i = 0; i < 3; i++) {
        fpParts.lFingers[i].base.rotation.x = lerp(-0.35, -0.95, pin * 0.65);
      }
      fpParts.lThumb.base.rotation.z = lerp(-0.52, -0.18, pin);
      fpParts.lThumb.mid.rotation.z = lerp(0.45, 0.85, pin);
    }
  }

  window.BMT.FPAnim = { updateFirstPersonHands };
})();
