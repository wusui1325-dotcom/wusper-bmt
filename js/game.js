(function () {
  'use strict';

  const { SFX, haptic, Models, FPAnim } = window.BMT;

  // ============================================================
  // 1. CONSTANTS, QUALITY PRESETS & AI CONFIG
  // ============================================================
  const PVP_HTTP = 'https://wusper-bmt-pvp.wusui1325.workers.dev';
  const PVP_WS   = 'wss://wusper-bmt-pvp.wusui1325.workers.dev/ws';

  const COURT_L = 16.4;
  const COURT_W = 7.6;
  const SINGLES_W = 6.5;
  const HALF_L = COURT_L / 2;         // 8.20
  const HALF_W = SINGLES_W / 2;       // 3.25
  const NET_H = 1.62;
  const GRAVITY = 9.8;
  const AIR_DRAG = 0.215;
  const MAX_SUBSTEP = 0.008;          // 125Hz+ deterministic shuttlecock physics!

  const DIFF_CONFIG = {
    club:  { label: '業餘',   speed: 6.1, react: 0.19, error: 0.42, smashChance: 0.34, dashChance: 0.15, tactical: 0.45 },
    pro:   { label: '專業',   speed: 7.9, react: 0.09, error: 0.15, smashChance: 0.68, dashChance: 0.55, tactical: 0.80 },
    champ: { label: '錦標賽', speed: 9.2, react: 0.03, error: 0.04, smashChance: 0.88, dashChance: 0.90, tactical: 0.98 }
  };

  const QUALITY_PRESETS = {
    ultra:  { label: '畫質：極致', dprCap: 2.0, shadowSize: 2048, shafts: true,  anisotropy: 8 },
    high:   { label: '畫質：高',   dprCap: 1.5, shadowSize: 1024, shafts: true,  anisotropy: 4 },
    smooth: { label: '畫質：流暢', dprCap: 1.0, shadowSize: 512,  shafts: false, anisotropy: 2 }
  };

  const CAM_MODES = [
    { id: 'standard',  label: '視角：標準',     pos: [0, 5.9, 13.6], look: [0, 1.0, -1.8] },
    { id: 'first',     label: '視角：第一人稱', pos: [0, 1.68, 4.0], look: [0, 1.4, -5.0] },
    { id: 'broadcast', label: '視角：轉播',     pos: [0, 9.2, 15.2], look: [0, 0.5, -0.6] },
    { id: 'dynamic',   label: '視角：動感',     pos: [0, 4.9, 12.4], look: [0, 1.2, -2.2] }
  ];

  // Load persisted user preferences
  let savedQuality = 'high';
  let savedCamIdx = 0;
  try {
    const q = localStorage.getItem('bmt_quality');
    if (q && QUALITY_PRESETS[q]) savedQuality = q;
    const c = parseInt(localStorage.getItem('bmt_cam_idx'), 10);
    if (!isNaN(c) && c >= 0 && c < CAM_MODES.length) savedCamIdx = c;
  } catch (_) {}

  // ============================================================
  // 2. THREE.JS HIGH-CONTRAST RENDERER, PMREM & LIGHTING
  // ============================================================
  const container = document.getElementById('game-container');
  const scene = new THREE.Scene();
  // Deep architectural arena navy-charcoal so the white goose shuttlecock has razor contrast
  scene.background = new THREE.Color(0x0d1520);
  scene.fog = new THREE.Fog(0x0d1520, 40, 90);

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.04, 150);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY_PRESETS[savedQuality].dprCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  container.appendChild(renderer.domElement);

  scene.environment = Models.createStadiumEnvMap(renderer);

  // Balanced tournament lighting: warm-white overhead LED key + cool rim + court bounce hemi
  const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x164e36, 0.72);
  hemiLight.position.set(0, 24, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff9ed, 1.38);
  keyLight.position.set(6.5, 20.5, 8.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = QUALITY_PRESETS[savedQuality].shadowSize;
  keyLight.shadow.mapSize.height = QUALITY_PRESETS[savedQuality].shadowSize;
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 42;
  // Tight court-focused shadow frustum for ultra-crisp athlete & racket shadows
  keyLight.shadow.camera.left = -9.5;
  keyLight.shadow.camera.right = 9.5;
  keyLight.shadow.camera.top = 11.5;
  keyLight.shadow.camera.bottom = -11.5;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.52);
  rimLight.position.set(-9, 13, -11);
  scene.add(rimLight);

  const sharedMats = Models.createSharedMaterials();
  const arena = Models.buildArena(scene, {
    COURT_W, COURT_L, HALF_W, HALF_L, NET_H,
    anisotropy: QUALITY_PRESETS[savedQuality].anisotropy
  }, sharedMats);

  // Apply initial light shaft visibility
  arena.lightShafts.forEach(s => { s.visible = QUALITY_PRESETS[savedQuality].shafts; });

  // ============================================================
  // 3. SHUTTLECOCK, ZERO-ALLOCATION RIBBON TRAIL & ATHLETES
  // ============================================================
  const shuttleMesh = Models.createShuttlecock(scene);
  const shuttleShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.18, 22),
    new THREE.MeshBasicMaterial({ color: 0x04120b, transparent: true, opacity: 0.46, depthWrite: false })
  );
  shuttleShadow.rotation.x = -Math.PI / 2;
  shuttleShadow.position.y = 0.015;
  scene.add(shuttleShadow);

  // Floor bounce ripple (purely visual impact feedback, NOT a landing predictor)
  const impactRipple = new THREE.Mesh(
    new THREE.RingGeometry(0.08, 0.15, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  impactRipple.rotation.x = -Math.PI / 2;
  impactRipple.position.y = 0.017;
  scene.add(impactRipple);
  let rippleTimer = 0;

  function spawnImpactRipple(x, z) {
    impactRipple.position.set(x, 0.017, z);
    rippleTimer = 0.45;
  }

  // Zero-GC dynamic ribbon trail (replaces sphere allocations!)
  const TRAIL_SEGS = 22;
  const trailPositions = new Float32Array(TRAIL_SEGS * 2 * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  const trailIndices = [];
  for (let i = 0; i < TRAIL_SEGS - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    trailIndices.push(a, b, c, b, d, c);
  }
  trailGeo.setIndex(trailIndices);
  const trailMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const trailRibbon = new THREE.Mesh(trailGeo, trailMat);
  trailRibbon.frustumCulled = false;
  trailRibbon.visible = false;
  scene.add(trailRibbon);

  // Pre-allocated ring buffer for trail centers
  const trailRing = [];
  for (let i = 0; i < TRAIL_SEGS; i++) trailRing.push({ x: 0, y: 0, z: 0 });
  let trailCount = 0;

  function clearTrail() {
    trailCount = 0;
    trailRibbon.visible = false;
  }

  function pushTrailPoint(x, y, z) {
    const limit = Math.min(trailCount, TRAIL_SEGS - 1);
    for (let i = limit; i > 0; i--) {
      trailRing[i].x = trailRing[i - 1].x;
      trailRing[i].y = trailRing[i - 1].y;
      trailRing[i].z = trailRing[i - 1].z;
    }
    trailRing[0].x = x;
    trailRing[0].y = y;
    trailRing[0].z = z;
    if (trailCount < TRAIL_SEGS) trailCount++;
  }

  function updateTrailGeometry(shotStyle) {
    if (trailCount < 2) {
      trailRibbon.visible = false;
      return;
    }
    trailRibbon.visible = true;
    if (shotStyle === 'smash') {
      trailMat.color.setHex(0xfbbf24);
      trailMat.opacity = 0.62;
    } else if (shotStyle === 'drive' || shotStyle === 'flick') {
      trailMat.color.setHex(0x60a5fa);
      trailMat.opacity = 0.50;
    } else {
      trailMat.color.setHex(0xf8fafc);
      trailMat.opacity = 0.30;
    }

    const posArr = trailGeo.attributes.position.array;
    for (let i = 0; i < TRAIL_SEGS; i++) {
      const idx = Math.min(i, trailCount - 1);
      const pt = trailRing[idx];
      const frac = 1 - i / (TRAIL_SEGS - 1);
      const halfW = (shotStyle === 'smash' ? 0.068 : 0.044) * frac;
      const base = i * 6;
      posArr[base]     = pt.x - halfW;
      posArr[base + 1] = pt.y + halfW * 0.35;
      posArr[base + 2] = pt.z;
      posArr[base + 3] = pt.x + halfW;
      posArr[base + 4] = pt.y - halfW * 0.35;
      posArr[base + 5] = pt.z;
    }
    trailGeo.attributes.position.needsUpdate = true;
  }

  const fpParts = Models.buildFirstPersonRig(camera, sharedMats);
  scene.add(camera);

  const player = Models.createPlayer(scene, sharedMats, '#f8fafc', '#157347', 0x0f172a, 0x157347, '01', true);
  const ai     = Models.createPlayer(scene, sharedMats, '#1d4ed8', '#d97706', 0x0f172a, 0xd97706, '07', false);

  // Input buffer & camera juice properties on player
  player.bufferedShot = null;
  player.bufferTimer = 0;

  // ============================================================
  // 4. EXACT SIMULATED BALLISTIC SOLVER
  // ============================================================
  function simulateArc(x0, y0, z0, vx0, vy0, vz0) {
    let x = x0, y = y0, z = z0;
    let vx = vx0, vy = vy0, vz = vz0;
    let yAtNet = null;
    const dt = 0.016;
    for (let i = 0; i < 260; i++) {
      const prevZ = z;
      const prevY = y;
      const spd = Math.hypot(vx, vy, vz);
      const dragAcc = AIR_DRAG * (0.45 + 0.052 * spd);
      vx -= vx * dragAcc * dt;
      vy -= (GRAVITY + vy * dragAcc) * dt;
      vz -= vz * dragAcc * dt;
      x += vx * dt; y += vy * dt; z += vz * dt;
      if (yAtNet === null && ((prevZ > 0 && z <= 0) || (prevZ < 0 && z >= 0))) {
        const frac = Math.abs(prevZ) / Math.max(0.0001, Math.abs(prevZ - z));
        yAtNet = prevY + (y - prevY) * frac;
      }
      if (y <= 0.08) return { x, z, yAtNet, t: i * dt };
    }
    return { x, z, yAtNet, t: 4.0 };
  }

  function solveSafeShot(x0, y0, z0, tx, tz, flightTime, minNetClearance) {
    const approxDrag = AIR_DRAG * 1.32;
    const factor = (1 - Math.exp(-approxDrag * flightTime)) / approxDrag;
    let vx = (tx - x0) / factor;
    let vz = (tz - z0) / factor;
    let vy = (0.08 - y0 + (GRAVITY / approxDrag) * (flightTime - factor)) / factor;

    const targetNetY = NET_H + (minNetClearance !== undefined ? minNetClearance : 0.22);

    for (let iter = 0; iter < 6; iter++) {
      const sim = simulateArc(x0, y0, z0, vx, vy, vz);
      if (sim.yAtNet === null) {
        vz *= 1.18;
        vy += 1.4;
        continue;
      }
      if (sim.yAtNet < targetNetY) {
        const deficit = targetNetY - sim.yAtNet;
        vy += Math.max(0.45, deficit * 2.2);
        vz *= 0.96;
        continue;
      }
      const errZ = tz - sim.z;
      const errX = tx - sim.x;
      if (Math.abs(errZ) < 0.20 && Math.abs(errX) < 0.20) break;
      const tSafe = Math.max(0.35, sim.t);
      vx += (errX / tSafe) * 0.65;
      vz += (errZ / tSafe) * 0.65;
    }
    return { vx, vy, vz };
  }

  function predictLanding() {
    const s = state.shuttle;
    const sim = simulateArc(s.x, s.y, s.z, s.vx, s.vy, s.vz);
    return { x: sim.x, z: sim.z, t: sim.t };
  }

  // ============================================================
  // 5. GAME STATE, HIT ZONE GRADING & PVP NETWORKING
  // ============================================================
  const state = {
    mode: 'menu',
    matchType: 'ai',
    paused: false,
    difficulty: 'pro',
    quality: savedQuality,
    targetPoints: 11,
    camIndex: savedCamIdx,
    server: 'player',
    score: { player: 0, ai: 0 },
    sets: { player: 0, ai: 0 },
    rallyCount: 0,
    lastHitter: null,
    pointTimer: 0,
    crowdCheerTimer: 0,
    aiServeTimer: 0,
    aiReactionTimer: 0,
    aiTargetX: 0,
    aiTargetZ: -4.6,
    lastSpeedKmh: 0,
    camShake: 0,
    camFovPunch: 0,
    playerName: 'PLAYER',
    opponentName: 'AI',
    stats: { peakSpeed: 0, longestRally: 0, smashes: 0 },
    shuttle: {
      x: 0, y: 1.2, z: 3.8,
      vx: 0, vy: 0, vz: 0,
      active: false, fastTrail: false, trailStyle: 'clear', spin: 0
    }
  };

  const pvp = {
    ws: null, side: 0, roomId: '', searching: false,
    remoteTargetX: 0, remoteTargetY: 0, remoteTargetZ: -4.6, lastSyncTime: 0
  };

  const keys = {};
  const joy = { active: false, dx: 0, dz: 0, id: null, originX: 0, originY: 0 };

  const elPtsP = document.getElementById('pts-player');
  const elPtsA = document.getElementById('pts-ai');
  const elSetsP = document.getElementById('sets-player');
  const elSetsA = document.getElementById('sets-ai');
  const elNameP = document.getElementById('name-player');
  const elNameA = document.getElementById('name-ai');
  const elDotP = document.getElementById('dot-player');
  const elDotA = document.getElementById('dot-ai');
  const elFormat = document.getElementById('sb-format');
  const elCourtTitle = document.getElementById('sb-court-title');
  const elRally = document.getElementById('hud-rally');
  const elSpeed = document.getElementById('hud-speed');
  const elRhythmFill = document.getElementById('rhythm-fill');
  const elToast = document.getElementById('shot-toast');
  const elMenuOverlay = document.getElementById('menu-overlay');
  const elResultOverlay = document.getElementById('result-overlay');
  const elFpReticle = document.getElementById('fp-reticle');
  const btnResume = document.getElementById('btn-resume');
  const btnTouchDash = document.getElementById('touch-dash');
  const btnCam = document.getElementById('btn-cam');
  const btnQuality = document.getElementById('btn-quality');
  const allShotArcBtns = [
    document.getElementById('touch-clear'),
    document.getElementById('touch-drop'),
    document.getElementById('touch-drive'),
    document.getElementById('touch-lift'),
    document.getElementById('touch-net'),
    document.getElementById('touch-flick'),
    document.getElementById('touch-smash')
  ];

  btnCam.textContent = CAM_MODES[state.camIndex].label;
  if (btnQuality) btnQuality.textContent = QUALITY_PRESETS[state.quality].label;

  function applyQuality(qKey) {
    if (!QUALITY_PRESETS[qKey]) return;
    state.quality = qKey;
    const preset = QUALITY_PRESETS[qKey];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.dprCap));
    if (keyLight.shadow.mapSize.width !== preset.shadowSize) {
      keyLight.shadow.mapSize.width = preset.shadowSize;
      keyLight.shadow.mapSize.height = preset.shadowSize;
      if (keyLight.shadow.map) { keyLight.shadow.map.dispose(); keyLight.shadow.map = null; }
    }
    arena.lightShafts.forEach(s => { s.visible = preset.shafts; });
    if (btnQuality) btnQuality.textContent = preset.label;
    document.querySelectorAll('#quality-group .seg-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.quality === qKey);
    });
    try { localStorage.setItem('bmt_quality', qKey); } catch (_) {}
  }

  let toastTimer = null;
  function showToast(text, cls) {
    elToast.textContent = text;
    elToast.className = 'shot-toast show' + (cls ? ' ' + cls : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('show'), 1350);
  }

  function updateScoreUI() {
    elPtsP.textContent = state.score.player;
    elPtsA.textContent = state.score.ai;
    elSetsP.textContent = state.sets.player;
    elSetsA.textContent = state.sets.ai;
    elNameP.textContent = state.matchType === 'pvp' ? state.playerName : '玩家 (YOU)';
    elNameA.textContent = state.matchType === 'pvp' ? state.opponentName : '對手 (AI)';
    elDotP.classList.toggle('serving', state.server === 'player');
    elDotA.classList.toggle('serving', state.server === 'ai');
    elFormat.textContent = state.matchType === 'pvp' ? ('PvP · ' + state.targetPoints + '分') : (state.targetPoints + ' 分賽');
    elFormat.classList.toggle('pvp', state.matchType === 'pvp');
    elCourtTitle.textContent = state.matchType === 'pvp' && pvp.roomId ? ('PVP ROOM · ' + pvp.roomId) : 'WUSPER OPEN · GRAND COURT';
    elRally.textContent = state.rallyCount;
    arena.arenaScoreboard.update(
      state.score.player, state.score.ai,
      state.sets.player, state.sets.ai,
      state.lastSpeedKmh,
      state.matchType === 'pvp' ? state.playerName : 'PLAYER',
      state.matchType === 'pvp' ? state.opponentName : 'AI'
    );
  }

  function setupServe() {
    state.mode = 'serve';
    state.rallyCount = 0;
    state.lastHitter = null;
    state.lastSpeedKmh = 0;
    state.shuttle.active = false;
    state.shuttle.fastTrail = false;
    state.shuttle.spin = 0;
    clearTrail();

    const serverScore = state.server === 'player' ? state.score.player : state.score.ai;
    const rightSide = (serverScore % 2 === 0);

    if (state.server === 'player') {
      player.x = rightSide ? 1.45 : -1.45;
      player.z = 3.25;
      ai.x = rightSide ? -1.45 : 1.45;
      ai.z = -4.2;
    } else {
      ai.x = rightSide ? -1.45 : 1.45;
      ai.z = -3.25;
      player.x = rightSide ? 1.45 : -1.45;
      player.z = 4.2;
      if (state.matchType === 'ai') state.aiServeTimer = 0.78;
    }
    pvp.remoteTargetX = ai.x; pvp.remoteTargetY = 0; pvp.remoteTargetZ = ai.z;
    player.y = 0; player.vy = 0; player.dashTimer = 0; player.spamHeat = 0; player.lockoutTimer = 0;
    player.bufferedShot = null; player.bufferTimer = 0;
    ai.y = 0; ai.vy = 0; ai.dashTimer = 0;

    positionShuttleForServe();
    updateScoreUI();
  }

  function positionShuttleForServe() {
    const s = state.shuttle;
    if (state.server === 'player') {
      const isFP = CAM_MODES[state.camIndex].id === 'first';
      // Aligned directly with the left pinching hand in First-Person!
      s.x = player.x + (isFP ? -0.12 : 0.28);
      s.y = isFP ? 1.34 : 1.15;
      s.z = player.z - (isFP ? 0.52 : 0.38);
    } else {
      s.x = ai.x - 0.28; s.y = 1.15; s.z = ai.z + 0.38;
    }
    s.vx = 0; s.vy = 0; s.vz = 0;
  }

  function updateSpeedDisplay(vx, vy, vz, mult) {
    const rawKmh = Math.hypot(vx, vy, vz) * 3.6;
    const kmh = Math.round(rawKmh * mult);
    state.lastSpeedKmh = kmh;
    elSpeed.textContent = kmh + ' km/h';
    if (kmh > state.stats.peakSpeed) state.stats.peakSpeed = kmh;
    return kmh;
  }

  function pvpSend(obj) {
    if (state.matchType === 'pvp' && pvp.ws && pvp.ws.readyState === 1) {
      try { pvp.ws.send(JSON.stringify(obj)); } catch (_) {}
    }
  }

  function triggerSwing(actor, type, dur, hand) {
    actor.swingType = type;
    actor.swingDur = dur || 0.34;
    actor.swingTimer = actor.swingDur;
    actor.swingHand = hand || 'forehand';
  }

  // ============================================================
  // 6. OVERHAULED 3D ANATOMICAL HIT DETECTION & SWEET-SPOT GRADING
  // ============================================================
  function evaluateHitZone(p, s, isFP) {
    if (state.lastHitter === 'player' || s.z < 0.04) {
      return { inRange: false, quality: 'none', dist: 99, hand: 'forehand' };
    }
    // Forward-biased center so natural First-Person hitting in front of eyes feels spot-on!
    const zOffset = isFP ? -0.44 : -0.26;
    const dx = s.x - p.x;
    const dz = s.z - (p.z + zOffset);
    const isDash = p.dashTimer > 0;

    // Asymmetric athletic ellipse (wider laterally, generous forward reach, tighter behind back)
    const reachX = isDash ? 2.42 : (isFP ? 2.12 : 1.98);
    const reachZ = dz <= 0 ? (isDash ? 2.38 : (isFP ? 2.08 : 1.92)) : (isDash ? 1.65 : 1.38);
    const normDist = Math.hypot(dx / reachX, dz / reachZ);

    const maxH = 3.45 + p.y + (isDash ? 0.25 : 0);
    const inHeight = s.y >= 0.06 && s.y <= maxH;
    const hand = dx < -0.22 ? 'backhand' : 'forehand';

    if (normDist <= 1.0 && inHeight) {
      // Grade sweet-spot quality!
      let quality = 'good';
      if (normDist <= 0.62 && s.y >= 0.60 && s.y <= 2.75 + p.y) quality = 'perfect';
      else if (normDist >= 0.84) quality = 'stretched';
      return { inRange: true, quality, dist: normDist, hand };
    }
    return { inRange: false, quality: 'none', dist: normDist, hand };
  }

  function executeServe(who) {
    const s = state.shuttle;
    const isPlayer = (who === 'player');
    const actor = isPlayer ? player : ai;
    const serverScore = isPlayer ? state.score.player : state.score.ai;
    const rightSide = (serverScore % 2 === 0);

    let tx = isPlayer ? (rightSide ? -1.55 : 1.55) : (rightSide ? 1.55 : -1.55);
    tx += (Math.random() - 0.5) * 0.60;
    const isShortServe = !isPlayer && Math.random() < (DIFF_CONFIG[state.difficulty].tactical * 0.45);
    const tz = isPlayer
      ? (-4.5 - Math.random() * 1.6)
      : (isShortServe ? (2.7 + Math.random() * 0.8) : (4.8 + Math.random() * 1.8));
    const fTime = isShortServe ? 1.02 : 1.42;

    const vel = solveSafeShot(s.x, s.y, s.z, tx, tz, fTime, isShortServe ? 0.24 : 0.65);
    s.vx = vel.vx; s.vy = vel.vy; s.vz = vel.vz;
    s.active = true; s.fastTrail = true; s.trailStyle = 'clear'; s.spin = 0;

    triggerSwing(actor, isPlayer ? 'serve' : (isShortServe ? 'drop' : 'clear'), 0.34, 'forehand');
    state.mode = 'rally';
    state.lastHitter = who;
    state.rallyCount = 1;
    SFX.playHit('clear', false, 'good');
    const kmh = updateSpeedDisplay(s.vx, s.vy, s.vz, 1.85);
    updateScoreUI();

    if (isPlayer && state.matchType === 'pvp') {
      pvpSend({
        type: 'shot',
        x: s.x, y: s.y, z: s.z,
        vx: s.vx, vy: s.vy, vz: s.vz,
        shotType: 'clear', fastTrail: false, spin: 0, kmh, isServe: true
      });
    }
  }

  function triggerPlayerDash() {
    if (state.paused || state.mode !== 'rally') return;
    if (player.dashCooldown > 0 || player.lockoutTimer > 0) return;

    let mx = 0, mz = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
    if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) mz += 1;
    if (joy.active && Math.hypot(joy.dx, joy.dz) > 0.15) { mx = joy.dx; mz = joy.dz; }
    const mag = Math.hypot(mx, mz);
    if (mag < 0.08) { mx = 0; mz = -1; } else { mx /= mag; mz /= mag; }

    player.dashDirX = mx;
    player.dashDirZ = mz;
    player.dashTimer = 0.24;
    player.dashCooldown = 1.02;
    SFX.playDash();
    haptic(18);
  }

  function executePlayerContact(shotType, hitInfo) {
    const s = state.shuttle;
    const isOverheated = player.spamHeat >= 60;
    const isPerfect = !isOverheated && hitInfo.quality === 'perfect';
    const isStretched = !isOverheated && hitInfo.quality === 'stretched';
    const penaltyScatter = isOverheated ? (Math.random() - 0.5) * 3.0 : (isPerfect ? 0 : (Math.random() - 0.5) * 0.45);

    let aimDir = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) aimDir -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) aimDir += 1;
    if (joy.active && Math.abs(joy.dx) > 0.22) aimDir = Math.sign(joy.dx);

    let tx = aimDir !== 0
      ? aimDir * (2.42 + Math.random() * 0.52)
      : (Math.random() - 0.5) * 4.4;
    tx += penaltyScatter;
    if (!isOverheated) tx = Math.max(-HALF_W + 0.18, Math.min(HALF_W - 0.18, tx));

    let tz, flightTime, netClear;
    let actualType = shotType;
    let spinVal = 0;

    // Allow jump-smash even on medium-high balls (y >= 1.38)
    if (shotType === 'smash' && s.y < 1.38) actualType = 'drive';

    const speedBonus = isPerfect ? 0.92 : (isStretched ? 1.12 : 1.0);
    const stretchClear = isStretched ? 0.28 : 0;

    if (actualType === 'smash') {
      tz = -3.3 - Math.random() * 2.8;
      flightTime = (isOverheated ? 0.85 : 0.46) * speedBonus;
      netClear = isOverheated ? -0.15 : (0.15 + stretchClear);
      player.vy = isOverheated ? 2.1 : 4.4;
      state.camShake = isPerfect ? 0.055 : 0.035;
      state.camFovPunch = -3.2;
      if (!isOverheated) state.stats.smashes++;
    } else if (actualType === 'drive') {
      tz = -5.2 - Math.random() * 1.8;
      flightTime = (isOverheated ? 0.94 : 0.66) * speedBonus;
      netClear = 0.18 + stretchClear;
      state.camShake = 0.018;
    } else if (actualType === 'flick') {
      tz = -6.3 - Math.random() * 1.4;
      flightTime = 0.82 * speedBonus;
      netClear = 0.42 + stretchClear;
      if (aimDir === 0) tx = (ai.x > 0 ? -2.75 : 2.75) + penaltyScatter;
    } else if (actualType === 'net') {
      tz = -0.85 - Math.random() * 0.62;
      flightTime = 0.72;
      netClear = 0.13 + stretchClear * 0.5;
      spinVal = 18;
    } else if (actualType === 'drop') {
      tz = -1.65 - Math.random() * 1.42;
      flightTime = (s.y > 1.9 ? 0.92 : 0.84) * speedBonus;
      netClear = 0.21 + stretchClear * 0.5;
    } else if (actualType === 'lift') {
      tz = -7.0 - Math.random() * 1.02;
      flightTime = 1.82;
      netClear = 1.65;
    } else {
      tz = -6.1 - Math.random() * 1.55;
      flightTime = 1.52 * speedBonus;
      netClear = 1.15;
    }

    if (isOverheated) tz -= Math.random() * 1.45;

    const vel = solveSafeShot(s.x, s.y, s.z, tx, tz, flightTime, netClear);
    s.vx = vel.vx; s.vy = vel.vy; s.vz = vel.vz;
    s.fastTrail = !isOverheated;
    s.trailStyle = actualType;
    s.spin = spinVal;

    player.hitImpactVib = actualType === 'smash' ? 1.0 : (isPerfect ? 0.75 : 0.45);
    triggerSwing(player, actualType, actualType === 'smash' ? 0.42 : (actualType === 'flick' ? 0.40 : 0.36), hitInfo.hand);
    state.lastHitter = 'player';
    state.rallyCount++;
    if (state.rallyCount > state.stats.longestRally) state.stats.longestRally = state.rallyCount;

    if (isOverheated) {
      player.lockoutTimer = 0.34;
      SFX.playHit(actualType, true, 'none');
      showToast('節奏失誤 · 擊球偏離', 'fault');
    } else {
      player.spamHeat = Math.max(0, player.spamHeat - (isPerfect ? 22 : 14));
      SFX.playHit(actualType, false, hitInfo.quality);
    }

    const speedMult = isOverheated ? 1.45 : (actualType === 'smash' ? (isPerfect ? 2.82 : 2.65) : (actualType === 'drive' || actualType === 'flick' ? 2.22 : 1.85));
    const kmh = updateSpeedDisplay(s.vx, s.vy, s.vz, speedMult);

    if (!isOverheated) {
      const perfTag = isPerfect ? ' · 完美甜區' : '';
      if (actualType === 'smash') { haptic(36); showToast('跳殺 SMASH · ' + kmh + ' km/h' + perfTag, 'smash'); }
      else if (actualType === 'drive') { haptic(22); showToast('平抽 DRIVE · ' + kmh + ' km/h' + perfTag, 'drive'); }
      else if (actualType === 'flick') { haptic(20); showToast('假推 FLICK' + perfTag, 'drive'); }
      else if (actualType === 'net') { haptic(12); showToast('搓網 NET SPIN' + perfTag, ''); }
      else if (isPerfect) { haptic(15); showToast('完美甜區 PERFECT · ' + kmh + ' km/h', 'point-player'); }
    }

    const extraDelay = (actualType === 'flick' && !isOverheated) ? 0.16 : 0;
    state.aiReactionTimer = DIFF_CONFIG[state.difficulty].react + extraDelay;
    updateScoreUI();

    if (state.matchType === 'pvp') {
      pvpSend({
        type: 'shot',
        x: s.x, y: s.y, z: s.z,
        vx: s.vx, vy: s.vy, vz: s.vz,
        shotType: actualType, fastTrail: s.fastTrail, spin: s.spin, kmh, isServe: false
      });
    }
  }

  function attemptPlayerShot(shotType) {
    if (state.paused) return;
    SFX.init();

    if (state.mode === 'serve' && state.server === 'player') {
      executeServe('player');
      haptic(20);
      return;
    }
    if (state.mode !== 'rally') return;

    const now = performance.now() / 1000;
    if (player.lockoutTimer > 0) {
      player.spamHeat = Math.min(100, player.spamHeat + 16);
      player.lockoutTimer = Math.min(0.80, player.lockoutTimer + 0.16);
      SFX.playPenalty();
      haptic(25);
      showToast('連按僵直 · RECOVERY LOCK', 'fault');
      return;
    }

    const dtPress = now - player.lastPressTime;
    player.lastPressTime = now;
    if (dtPress < 0.52) player.spamHeat = Math.min(100, player.spamHeat + 24);

    const s = state.shuttle;
    const isFP = CAM_MODES[state.camIndex].id === 'first';
    const hitInfo = evaluateHitZone(player, s, isFP);

    if (hitInfo.inRange) {
      player.bufferedShot = null;
      player.bufferTimer = 0;
      executePlayerContact(shotType, hitInfo);
      return;
    }

    // 135ms Input Buffer: if shuttle is flying toward us & close, buffer the swing cleanly!
    const distRaw = Math.hypot(s.x - player.x, s.z - player.z);
    if (state.lastHitter !== 'player' && s.vz > 0 && distRaw < 4.5 && s.z > -1.2) {
      player.bufferedShot = shotType;
      player.bufferTimer = 0.135;
      triggerSwing(player, shotType, 0.34, hitInfo.hand);
      SFX.playWhoosh(0.8);
      return;
    }

    // Genuine whiff (way out of range or already our shot)
    triggerSwing(player, shotType, 0.30, hitInfo.hand);
    SFX.playWhoosh(0.7);
    player.spamHeat = Math.min(100, player.spamHeat + 32);
    if (player.spamHeat >= 66) {
      player.lockoutTimer = 0.54;
      SFX.playPenalty();
      haptic(30);
      showToast('連按失衡 · 揮拍僵直', 'fault');
    } else {
      player.lockoutTimer = 0.18;
    }
  }

  // ============================================================
  // 7. REINFORCED TACTICAL AI
  // ============================================================
  function executeAiShot() {
    const s = state.shuttle;
    const cfg = DIFF_CONFIG[state.difficulty];

    const playerDeep = player.z > 5.4;
    const playerNet  = player.z < 2.9;
    const playerStunned = player.lockoutTimer > 0;

    let shotType = 'clear';
    if (s.y > 1.78 && s.z > -6.2 && (Math.random() < cfg.smashChance || playerStunned)) {
      shotType = 'smash';
    } else if (playerDeep && Math.random() < cfg.tactical * 0.78) {
      shotType = s.z > -3.0 ? 'net' : 'drop';
    } else if (playerNet && Math.random() < cfg.tactical * 0.85) {
      shotType = Math.random() < 0.55 ? 'flick' : 'lift';
    } else if (s.y > 1.35 && s.y < 1.95 && Math.random() < cfg.tactical * 0.45) {
      shotType = Math.random() < 0.55 ? 'drive' : 'flick';
    } else if (s.z > -2.5 && Math.random() < 0.55) {
      shotType = Math.random() < 0.55 ? 'net' : 'lift';
    } else {
      shotType = Math.random() < 0.38 ? 'drop' : 'clear';
    }

    const openSide = player.x >= 0 ? -1 : 1;
    let tx = openSide * (2.35 + Math.random() * (0.68 * cfg.tactical));
    tx += (Math.random() - 0.5) * cfg.error * 1.3;
    tx = Math.max(-HALF_W + 0.18, Math.min(HALF_W - 0.18, tx));

    let tz, flightTime, netClear;
    if (shotType === 'smash') {
      tz = 3.5 + Math.random() * 2.8;
      flightTime = 0.50 + (1 - cfg.tactical) * 0.14;
      netClear = 0.22;
      ai.vy = 4.1;
    } else if (shotType === 'drive') {
      tz = 5.2 + Math.random() * 1.9;
      flightTime = 0.70;
      netClear = 0.24;
    } else if (shotType === 'flick') {
      tz = 6.5 + Math.random() * 1.35;
      flightTime = 0.84;
      netClear = 0.48;
    } else if (shotType === 'net') {
      tz = 1.05 + Math.random() * 0.65;
      flightTime = 0.76;
      netClear = 0.18;
    } else if (shotType === 'drop') {
      tz = 1.75 + Math.random() * 1.45;
      flightTime = 0.92;
      netClear = 0.26;
    } else if (shotType === 'lift') {
      tz = 7.0 + Math.random() * 0.95;
      flightTime = 1.78;
      netClear = 1.65;
    } else {
      tz = 6.2 + Math.random() * 1.5;
      flightTime = 1.52;
      netClear = 1.20;
    }

    const vel = solveSafeShot(s.x, s.y, s.z, tx, tz, flightTime, netClear);
    s.vx = vel.vx; s.vy = vel.vy; s.vz = vel.vz;
    s.fastTrail = true;
    s.trailStyle = shotType;
    s.spin = shotType === 'net' ? 18 : 0;

    triggerSwing(ai, shotType, shotType === 'smash' ? 0.40 : 0.34, 'forehand');
    state.lastHitter = 'ai';
    state.rallyCount++;
    if (state.rallyCount > state.stats.longestRally) state.stats.longestRally = state.rallyCount;

    SFX.playHit(shotType, false, 'good');
    const kmh = updateSpeedDisplay(s.vx, s.vy, s.vz, shotType === 'smash' ? 2.62 : 1.95);
    if (shotType === 'smash') showToast('對手跳殺 · ' + kmh + ' km/h', '');
    else if (shotType === 'flick') showToast('對手假推變線', '');
    updateScoreUI();
  }

  function awardPoint(winner, reasonText, fromNetwork) {
    if (state.mode !== 'rally') return;
    state.mode = 'point_over';
    state.shuttle.active = false;
    state.pointTimer = 1.55;
    state.crowdCheerTimer = 1.5;
    state.server = winner;
    state.score[winner]++;
    player.bufferedShot = null;
    player.bufferTimer = 0;

    if (winner === 'player') player.celebrateTimer = 1.25;
    else ai.celebrateTimer = 1.25;

    if (state.matchType === 'pvp' && !fromNetwork) {
      pvpSend({ type: 'point', winnerIsMe: (winner === 'player'), reason: reasonText });
    }

    SFX.playPoint(winner === 'player');
    showToast(reasonText, winner === 'player' ? 'point-player' : 'point-ai');
    updateScoreUI();

    const p = state.score.player;
    const a = state.score.ai;
    const target = state.targetPoints;
    const cap = target === 21 ? 30 : 15;

    let setWinner = null;
    if ((p >= target && p - a >= 2) || p >= cap) setWinner = 'player';
    if ((a >= target && a - p >= 2) || a >= cap) setWinner = 'ai';

    if (setWinner) {
      state.sets[setWinner]++;
      updateScoreUI();
      if (state.sets[setWinner] >= 2) {
        setTimeout(() => showMatchResult(setWinner), 1100);
        state.mode = 'match_over';
      } else {
        state.score.player = 0;
        state.score.ai = 0;
        showToast(setWinner === 'player' ? '你拿下此局！' : '對手拿下此局！', setWinner === 'player' ? 'point-player' : 'point-ai');
      }
    }
  }

  function showMatchResult(winner) {
    const hero = document.getElementById('result-hero');
    const title = document.getElementById('result-title');
    const sub = document.getElementById('result-sub');
    document.getElementById('stat-peak').textContent = state.stats.peakSpeed;
    document.getElementById('stat-rally').textContent = state.stats.longestRally;
    document.getElementById('stat-smashes').textContent = state.stats.smashes;

    const oppLabel = state.matchType === 'pvp' ? state.opponentName : (DIFF_CONFIG[state.difficulty].label + '級 AI');
    if (winner === 'player') {
      hero.style.background = 'linear-gradient(135deg, #0f2942 0%, #157347 100%)';
      title.textContent = '錦標賽勝利！';
      sub.textContent = `你以局數 ${state.sets.player} - ${state.sets.ai} 擊敗 ${oppLabel}！`;
    } else {
      hero.style.background = 'linear-gradient(135deg, #1e293b 0%, #1d4ed8 100%)';
      title.textContent = '惜敗完賽';
      sub.textContent = `${oppLabel} 以局數 ${state.sets.ai} - ${state.sets.player} 獲勝。`;
    }
    elResultOverlay.classList.remove('hidden');
  }

  function startNewMatch(type, firstServer) {
    state.matchType = type || 'ai';
    state.score.player = 0; state.score.ai = 0;
    state.sets.player = 0; state.sets.ai = 0;
    state.stats = { peakSpeed: 0, longestRally: 0, smashes: 0 };
    state.server = firstServer || 'player';
    state.paused = false;
    state.lastSpeedKmh = 0;
    elSpeed.textContent = '0 km/h';
    elMenuOverlay.classList.add('hidden');
    elResultOverlay.classList.add('hidden');
    btnResume.style.display = state.matchType === 'ai' ? 'block' : 'none';
    setupServe();
  }

  // ============================================================
  // 8. PVP ONLINE MATCHMAKING
  // ============================================================
  const elPvpStats = document.getElementById('pvp-server-stats');
  const elPvpConn = document.getElementById('pvp-conn-state');
  const elPvpName = document.getElementById('pvp-name');
  const elPvpRoom = document.getElementById('pvp-room-code');
  const btnPvpQuick = document.getElementById('btn-pvp-quick');
  const btnPvpRoom = document.getElementById('btn-pvp-room');
  const btnPvpCancel = document.getElementById('btn-pvp-cancel');

  async function refreshPvpStats() {
    try {
      const res = await fetch(PVP_HTTP + '/stats');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const d = await res.json();
      elPvpStats.textContent = `線上對戰中：${d.activeMatches * 2} 人 · 等待匹配：${d.waiting} 人`;
    } catch (_) {
      elPvpStats.textContent = '請於正式網域 bmt.wusper.com 連線線上匹配';
    }
  }

  function closePvpSocket() {
    pvp.searching = false; pvp.side = 0; pvp.roomId = '';
    btnPvpCancel.style.display = 'none';
    btnPvpQuick.disabled = false; btnPvpRoom.disabled = false;
    elPvpConn.textContent = '待命';
    if (pvp.ws) { try { pvp.ws.close(); } catch (_) {} pvp.ws = null; }
  }

  function connectPvp(mode, roomCode) {
    closePvpSocket();
    SFX.init();
    const name = (elPvpName.value || 'PLAYER').trim().slice(0, 12) || 'PLAYER';
    state.playerName = name;
    const code = (roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const url = `${PVP_WS}?mode=${encodeURIComponent(mode)}&code=${encodeURIComponent(code)}&name=${encodeURIComponent(name)}&points=${state.targetPoints}`;

    pvp.searching = true;
    btnPvpQuick.disabled = true; btnPvpRoom.disabled = true;
    btnPvpCancel.style.display = 'block';
    elPvpConn.textContent = '連線中…';

    try {
      const ws = new WebSocket(url);
      pvp.ws = ws;
      ws.onopen = () => { elPvpConn.textContent = mode === 'room' ? `等待好友 (${code})` : '排隊匹配中…'; };
      ws.onmessage = evt => {
        let msg;
        try { msg = JSON.parse(evt.data); } catch (_) { return; }
        if (msg.type === 'waiting') {
          elPvpConn.textContent = msg.mode === 'room' ? `房間 ${msg.code} 等待加入` : '搜尋對手中…';
        } else if (msg.type === 'matched') {
          pvp.searching = false; pvp.side = msg.side; pvp.roomId = msg.roomId || '';
          state.opponentName = msg.opponent || 'OPPONENT';
          state.targetPoints = msg.targetPoints || 11;
          btnPvpCancel.style.display = 'none';
          btnPvpQuick.disabled = false; btnPvpRoom.disabled = false;
          elPvpConn.textContent = '已配對';
          startNewMatch('pvp', pvp.side === 1 ? 'player' : 'ai');
          showToast(`配對成功 · 對手 ${state.opponentName}`, 'point-player');
        } else if (msg.type === 'pos') {
          pvp.remoteTargetX = -msg.x; pvp.remoteTargetY = msg.y || 0; pvp.remoteTargetZ = -msg.z;
        } else if (msg.type === 'shot') {
          const s = state.shuttle;
          s.x = -msg.x; s.y = msg.y; s.z = -msg.z;
          s.vx = -msg.vx; s.vy = msg.vy; s.vz = -msg.vz;
          s.active = true; s.fastTrail = true; s.trailStyle = msg.shotType || 'clear'; s.spin = msg.spin || 0;
          triggerSwing(ai, msg.shotType || 'clear', msg.shotType === 'smash' ? 0.40 : 0.34, 'forehand');
          if (msg.shotType === 'smash') ai.vy = 4.0;
          state.mode = 'rally'; state.lastHitter = 'ai';
          state.rallyCount = msg.isServe ? 1 : state.rallyCount + 1;
          if (state.rallyCount > state.stats.longestRally) state.stats.longestRally = state.rallyCount;
          SFX.playHit(msg.shotType || 'clear', false, 'good');
          if (msg.kmh) {
            state.lastSpeedKmh = msg.kmh;
            elSpeed.textContent = msg.kmh + ' km/h';
            if (msg.kmh > state.stats.peakSpeed) state.stats.peakSpeed = msg.kmh;
          }
          updateScoreUI();
        } else if (msg.type === 'point') {
          const winner = msg.winnerIsMe ? 'ai' : 'player';
          awardPoint(winner, winner === 'player' ? '得分 · YOUR POINT' : '對手得分 · OPPONENT', true);
        } else if (msg.type === 'rematch_req') {
          startNewMatch('pvp', pvp.side === 1 ? 'player' : 'ai');
          showToast('對手發起再戰！', 'point-player');
        } else if (msg.type === 'opponent_left') {
          showToast('對手已離開比賽', 'fault');
          closePvpSocket();
          state.mode = 'menu';
          elMenuOverlay.classList.remove('hidden');
          elResultOverlay.classList.add('hidden');
        }
      };
      ws.onerror = () => { elPvpConn.textContent = '連線失敗'; showToast('無法連線匹配伺服器', 'fault'); };
      ws.onclose = () => { if (pvp.searching) closePvpSocket(); };
    } catch (_) {
      elPvpConn.textContent = '環境不支援連線';
      pvp.searching = false; btnPvpQuick.disabled = false; btnPvpRoom.disabled = false;
      btnPvpCancel.style.display = 'none';
    }
  }

  // ============================================================
  // 9. INPUT LISTENERS & CONTROLS
  // ============================================================
  function cycleCameraMode() {
    state.camIndex = (state.camIndex + 1) % CAM_MODES.length;
    btnCam.textContent = CAM_MODES[state.camIndex].label;
    try { localStorage.setItem('bmt_cam_idx', String(state.camIndex)); } catch (_) {}
  }

  function cycleQualityMode() {
    const order = ['ultra', 'high', 'smooth'];
    const next = order[(order.indexOf(state.quality) + 1) % order.length];
    applyQuality(next);
  }

  window.addEventListener('keydown', e => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyV' && !e.repeat) { cycleCameraMode(); return; }
    if (state.mode === 'menu' || state.mode === 'match_over') return;
    if (e.code === 'Escape') { togglePauseMenu(); return; }
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'KeyL') attemptPlayerShot('smash');
    else if (e.code === 'KeyJ') attemptPlayerShot('clear');
    else if (e.code === 'KeyK') attemptPlayerShot('drop');
    else if (e.code === 'KeyU') attemptPlayerShot('drive');
    else if (e.code === 'KeyI') attemptPlayerShot('lift');
    else if (e.code === 'KeyO') attemptPlayerShot('net');
    else if (e.code === 'KeyH') attemptPlayerShot('flick');
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') triggerPlayerDash();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  renderer.domElement.addEventListener('pointerdown', e => {
    if (state.mode === 'menu' || state.mode === 'match_over' || state.paused) return;
    if (e.pointerType === 'touch') return;
    if (e.button === 2) attemptPlayerShot('drop');
    else if (e.shiftKey) attemptPlayerShot('smash');
    else if (state.mode === 'serve' && state.server === 'player') executeServe('player');
    else attemptPlayerShot('clear');
  });
  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());

  // Floating Left-Half-Screen Joystick
  const leftTouchZone = document.getElementById('left-touch-zone');
  const floatingJoy = document.getElementById('floating-joystick');
  const joyKnob = document.getElementById('joystick-knob');
  const JOY_MAX_R = 46;

  function updateFloatingJoystick(clientX, clientY) {
    let dx = clientX - joy.originX;
    let dy = clientY - joy.originY;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_MAX_R) { dx = (dx / dist) * JOY_MAX_R; dy = (dy / dist) * JOY_MAX_R; }
    joy.dx = dx / JOY_MAX_R;
    joy.dz = dy / JOY_MAX_R;
    joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  leftTouchZone.addEventListener('pointerdown', e => {
    if (joy.active) return;
    SFX.init();
    joy.active = true; joy.id = e.pointerId;
    joy.originX = e.clientX; joy.originY = e.clientY;
    joy.dx = 0; joy.dz = 0;
    leftTouchZone.setPointerCapture(e.pointerId);
    floatingJoy.style.left = joy.originX + 'px';
    floatingJoy.style.top = joy.originY + 'px';
    joyKnob.style.transform = 'translate(-50%, -50%)';
    floatingJoy.classList.add('active');
  });
  leftTouchZone.addEventListener('pointermove', e => {
    if (joy.active && e.pointerId === joy.id) updateFloatingJoystick(e.clientX, e.clientY);
  });
  function releaseFloatingJoystick(e) {
    if (!joy.active || (e && e.pointerId !== joy.id)) return;
    joy.active = false; joy.id = null; joy.dx = 0; joy.dz = 0;
    floatingJoy.classList.remove('active');
    joyKnob.style.transform = 'translate(-50%, -50%)';
  }
  leftTouchZone.addEventListener('pointerup', releaseFloatingJoystick);
  leftTouchZone.addEventListener('pointercancel', releaseFloatingJoystick);

  document.getElementById('touch-clear').addEventListener('pointerdown', e => { e.preventDefault(); attemptPlayerShot('clear'); });
  document.getElementById('touch-drop').addEventListener('pointerdown', e => { e.preventDefault(); attemptPlayerShot('drop'); });
  document.getElementById('touch-drive').addEventListener('pointerdown', e => { e.preventDefault(); attemptPlayerShot('drive'); });
  document.getElementById('touch-lift').addEventListener('pointerdown', e => { e.preventDefault(); attemptPlayerShot('lift'); });
  document.getElementById('touch-net').addEventListener('pointerdown', e => { e.preventDefault(); attemptPlayerShot('net'); });
  document.getElementById('touch-flick').addEventListener('pointerdown', e => { e.preventDefault(); attemptPlayerShot('flick'); });
  document.getElementById('touch-smash').addEventListener('pointerdown', e => { e.preventDefault(); attemptPlayerShot('smash'); });
  btnTouchDash.addEventListener('pointerdown', e => { e.preventDefault(); triggerPlayerDash(); });

  // Menu Tabs & Settings
  const tabAi = document.getElementById('tab-ai');
  const tabPvp = document.getElementById('tab-pvp');
  const panelAi = document.getElementById('panel-ai');
  const panelPvp = document.getElementById('panel-pvp');

  tabAi.addEventListener('click', () => {
    tabAi.classList.add('active'); tabPvp.classList.remove('active');
    panelAi.style.display = 'block'; panelPvp.style.display = 'none';
  });
  tabPvp.addEventListener('click', () => {
    tabPvp.classList.add('active'); tabAi.classList.remove('active');
    panelPvp.style.display = 'block'; panelAi.style.display = 'none';
    refreshPvpStats();
  });

  btnPvpQuick.addEventListener('click', () => connectPvp('quick', ''));
  btnPvpRoom.addEventListener('click', () => {
    let code = elPvpRoom.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) { code = 'BMT' + Math.floor(10 + Math.random() * 89); elPvpRoom.value = code; }
    connectPvp('room', code);
  });
  btnPvpCancel.addEventListener('click', closePvpSocket);

  document.querySelectorAll('#diff-group .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#diff-group .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.difficulty = btn.dataset.diff;
    });
  });

  document.querySelectorAll('#format-group .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#format-group .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.targetPoints = parseInt(btn.dataset.points, 10);
      updateScoreUI();
    });
  });

  document.querySelectorAll('#quality-group .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.quality === state.quality);
    btn.addEventListener('click', () => applyQuality(btn.dataset.quality));
  });

  document.getElementById('btn-start').addEventListener('click', () => { closePvpSocket(); SFX.init(); startNewMatch('ai', 'player'); });
  const btnStartFP = document.getElementById('btn-start-fp');
  if (btnStartFP) {
    btnStartFP.addEventListener('click', () => {
      state.camIndex = 1;
      btnCam.textContent = CAM_MODES[1].label;
      try { localStorage.setItem('bmt_cam_idx', '1'); } catch (_) {}
      closePvpSocket(); SFX.init(); startNewMatch('ai', 'player');
    });
  }
  btnResume.addEventListener('click', () => { state.paused = false; elMenuOverlay.classList.add('hidden'); });
  document.getElementById('btn-rematch').addEventListener('click', () => {
    SFX.init();
    if (state.matchType === 'pvp') {
      pvpSend({ type: 'rematch_req' });
      startNewMatch('pvp', pvp.side === 1 ? 'player' : 'ai');
    } else {
      startNewMatch('ai', 'player');
    }
  });
  document.getElementById('btn-back-menu').addEventListener('click', () => {
    if (state.matchType === 'pvp') closePvpSocket();
    elResultOverlay.classList.add('hidden');
    elMenuOverlay.classList.remove('hidden');
    btnResume.style.display = 'none';
    state.mode = 'menu';
  });

  btnCam.addEventListener('click', cycleCameraMode);
  if (btnQuality) btnQuality.addEventListener('click', cycleQualityMode);
  const btnMute = document.getElementById('btn-mute');
  btnMute.addEventListener('click', () => {
    SFX.muted = !SFX.muted;
    btnMute.textContent = SFX.muted ? '音效：關' : '音效：開';
  });

  function togglePauseMenu() {
    if (state.mode === 'menu' || state.mode === 'match_over') return;
    if (state.matchType === 'pvp') { elMenuOverlay.classList.toggle('hidden'); return; }
    state.paused = !state.paused;
    elMenuOverlay.classList.toggle('hidden', !state.paused);
  }
  document.getElementById('btn-pause').addEventListener('click', togglePauseMenu);

  // ============================================================
  // 10. THIRD-PERSON ANIMATIONS + SIMULATION LOOP
  // ============================================================
  function updatePlayerModel(p, isPlayer, dt) {
    if (p.y > 0 || p.vy !== 0) {
      p.vy -= 14.8 * dt;
      p.y += p.vy * dt;
      if (p.y < 0) { p.y = 0; p.vy = 0; }
    }
    if (p.celebrateTimer > 0) p.celebrateTimer = Math.max(0, p.celebrateTimer - dt);

    p.root.position.set(p.x, p.y, p.z);
    p.root.rotation.y = isPlayer ? 0 : Math.PI;
    p.contactShadow.position.y = -p.y + 0.013;
    p.contactShadow.scale.setScalar(Math.max(0.55, 1 - p.y * 0.18));

    const spd = Math.hypot(p.vx, p.vz);
    const now = performance.now() * 0.005;

    let bodyRotX = p.dashTimer > 0 ? 0.42 : Math.min(0.18, spd * 0.022);
    let bodyRotY = 0;
    let bodyRotZ = Math.max(-0.22, Math.min(0.22, -(isPlayer ? p.vx : -p.vx) * 0.028));
    let lArmX = -0.25, lArmZ = 0.34, lElbX = -0.45;
    let rArmX = -0.52, rArmZ = -0.25, rElbX = -0.42, rRackZ = 0;

    if (p.dashTimer > 0) {
      p.leftLeg.hip.rotation.x = 0.65; p.leftLeg.knee.rotation.x = 0.45;
      p.rightLeg.hip.rotation.x = -0.82; p.rightLeg.knee.rotation.x = 0.92;
      p.body.position.y = 0.66;
      lArmX = 0.55; lArmZ = 0.65;
    } else if (p.y > 0.06) {
      const airPhase = Math.min(1, p.swingTimer > 0 ? 1 - p.swingTimer / p.swingDur : 0.5);
      p.leftLeg.hip.rotation.x = -0.45 + airPhase * 0.85;
      p.rightLeg.hip.rotation.x = 0.45 - airPhase * 0.95;
      p.leftLeg.knee.rotation.x = 0.85; p.rightLeg.knee.rotation.x = 0.78;
      p.body.position.y = 0.80;
    } else if (spd > 0.35) {
      p.walkCycle += dt * spd * 2.9;
      const stride = Math.sin(p.walkCycle) * 0.58;
      p.leftLeg.hip.rotation.x = stride; p.rightLeg.hip.rotation.x = -stride;
      p.leftLeg.knee.rotation.x = Math.max(0, -stride) * 0.9;
      p.rightLeg.knee.rotation.x = Math.max(0, stride) * 0.9;
      p.body.position.y = 0.80 + Math.abs(Math.sin(p.walkCycle)) * 0.045;
    } else {
      p.leftLeg.hip.rotation.x *= 0.82; p.rightLeg.hip.rotation.x *= 0.82;
      p.leftLeg.knee.rotation.x += (0.16 - p.leftLeg.knee.rotation.x) * Math.min(1, dt * 10);
      p.rightLeg.knee.rotation.x += (0.16 - p.rightLeg.knee.rotation.x) * Math.min(1, dt * 10);
      p.body.position.y = 0.78 + Math.sin(now) * 0.014;
    }

    if (p.swingTimer > 0) {
      p.swingTimer = Math.max(0, p.swingTimer - dt);
      const t = 1 - p.swingTimer / p.swingDur;

      if (p.swingType === 'smash') {
        bodyRotX = t < 0.35 ? -0.28 : (-0.28 + (t - 0.35) * 1.05);
        bodyRotY = -0.45 + t * 0.95;
        lArmX = -1.6 + t * 2.2; lArmZ = 0.45; lElbX = -0.3;
        rArmX = -2.85 + t * 3.75; rArmZ = -0.32; rElbX = -0.55 + t * 0.7;
      } else if (p.swingType === 'clear' || p.swingType === 'serve') {
        bodyRotY = -0.52 + t * 0.85;
        lArmX = -1.4 + t * 1.1; lArmZ = 0.38;
        rArmX = -2.35 + t * 3.1; rArmZ = -0.28; rElbX = -0.45 + t * 0.5;
      } else if (p.swingType === 'drop') {
        bodyRotX = 0.16; bodyRotY = -0.25 + t * 0.42;
        rArmX = -1.85 + Math.sin(t * Math.PI * 0.8) * 1.25;
        rArmZ = -0.22; rElbX = -0.35;
      } else if (p.swingType === 'drive') {
        bodyRotX = 0.24; bodyRotY = -0.75 + t * 1.5;
        lArmX = 0.3; lArmZ = 0.65;
        rArmX = -1.15; rArmZ = -1.35 + t * 1.85; rElbX = -0.65 + t * 0.6;
      } else if (p.swingType === 'lift') {
        bodyRotX = 0.38 - t * 0.25; bodyRotY = -0.2 + t * 0.45;
        p.rightLeg.hip.rotation.x = -0.65; p.rightLeg.knee.rotation.x = 0.72;
        rArmX = 0.75 - t * 2.35; rArmZ = -0.18; rElbX = -0.22;
      } else if (p.swingType === 'net') {
        bodyRotX = 0.32;
        p.rightLeg.hip.rotation.x = -0.58; p.rightLeg.knee.rotation.x = 0.65;
        lArmX = 0.5; lArmZ = 0.55;
        rArmX = -1.25 + Math.sin(t * Math.PI) * 0.35; rArmZ = -0.12; rElbX = -0.2;
        rRackZ = Math.sin(t * Math.PI) * 0.75;
      } else if (p.swingType === 'flick') {
        const snap = t < 0.42 ? t * 0.25 : 0.105 + Math.pow((t - 0.42) / 0.58, 0.55) * 0.895;
        bodyRotY = -0.4 + snap * 0.95;
        rArmX = -1.35 + snap * 0.75; rArmZ = -0.85 + snap * 1.25;
        rElbX = -0.6 + snap * 0.55; rRackZ = -0.4 + snap * 0.9;
      }
    } else if (p.celebrateTimer > 0) {
      const pump = Math.sin(p.celebrateTimer * 12) * 0.25;
      lArmX = -2.1 + pump; lArmZ = 0.45; lElbX = -1.1;
      rArmX = -1.9 - pump; rArmZ = -0.45; rElbX = -0.8;
    }

    const lerpF = Math.min(1, dt * 16);
    p.body.rotation.x += (bodyRotX - p.body.rotation.x) * lerpF;
    p.body.rotation.y += (bodyRotY - p.body.rotation.y) * lerpF;
    p.body.rotation.z += (bodyRotZ - p.body.rotation.z) * lerpF;
    p.leftArm.rotation.x += (lArmX - p.leftArm.rotation.x) * lerpF;
    p.leftArm.rotation.z += (lArmZ - p.leftArm.rotation.z) * lerpF;
    p.leftElbow.rotation.x += (lElbX - p.leftElbow.rotation.x) * lerpF;
    p.rightArm.rotation.x += (rArmX - p.rightArm.rotation.x) * lerpF;
    p.rightArm.rotation.z += (rArmZ - p.rightArm.rotation.z) * lerpF;
    p.rightElbow.rotation.x += (rElbX - p.rightElbow.rotation.x) * lerpF;
    p.racket.rotation.z += (rRackZ - p.racket.rotation.z) * lerpF;

    if (isPlayer) {
      const isFP = CAM_MODES[state.camIndex].id === 'first' && state.mode !== 'menu';
      FPAnim.updateFirstPersonHands(fpParts, p, state, isFP, dt);
    }
  }

  function stepShuttlePhysics(subDt) {
    const s = state.shuttle;
    if (state.mode !== 'rally' || !s.active) return;

    const prevZ = s.z;
    const spd = Math.hypot(s.vx, s.vy, s.vz);
    const dragAcc = AIR_DRAG * (0.45 + 0.052 * spd);

    s.vx -= s.vx * dragAcc * subDt;
    s.vy -= (GRAVITY + s.vy * dragAcc) * subDt;
    s.vz -= s.vz * dragAcc * subDt;

    s.x += s.vx * subDt;
    s.y += s.vy * subDt;
    s.z += s.vz * subDt;

    // Check buffered player swing inside 125Hz substep so contact is razor-accurate!
    if (player.bufferTimer > 0 && player.bufferedShot) {
      const isFP = CAM_MODES[state.camIndex].id === 'first';
      const hitInfo = evaluateHitZone(player, s, isFP);
      if (hitInfo.inRange) {
        const shot = player.bufferedShot;
        player.bufferedShot = null;
        player.bufferTimer = 0;
        executePlayerContact(shot, hitInfo);
        return;
      }
    }

    // Net crossing collision
    if ((prevZ > 0 && s.z <= 0) || (prevZ < 0 && s.z >= 0)) {
      if (s.y < NET_H - 0.055) {
        SFX.playNet();
        s.vx *= 0.25; s.vz *= -0.18; s.vy = -1.2;
        if (state.matchType === 'ai' || state.lastHitter === 'player') {
          const winner = state.lastHitter === 'player' ? 'ai' : 'player';
          awardPoint(winner, '掛網失分 · NET FAULT', false);
        }
        return;
      } else if (s.y < NET_H + 0.045) {
        SFX.playNet();
        s.vx *= 0.74; s.vz *= 0.74;
      }
    }

    // Floor bounce
    if (s.y <= 0.08 && state.mode === 'rally') {
      s.y = 0.08;
      spawnImpactRipple(s.x, s.z);
      const inBounds = (Math.abs(s.x) <= HALF_W + 0.05) && (Math.abs(s.z) <= HALF_L + 0.05);
      if (state.matchType === 'ai') {
        if (s.z > 0) awardPoint(inBounds ? 'ai' : 'player', inBounds ? '界內得分 · AI POINT' : '對手出界 · OUT', false);
        else awardPoint(inBounds ? 'player' : 'ai', inBounds ? '界內得分 · YOUR POINT' : '出界失分 · OUT', false);
      } else if (s.z > 0) {
        awardPoint(inBounds ? 'ai' : 'player', inBounds ? '對手得分 · IN' : '對手出界 · OUT', false);
      }
    }
  }

  function stepSimulation(dt) {
    if (state.paused && state.matchType === 'ai') return;

    // Impact ripple animation
    if (rippleTimer > 0) {
      rippleTimer = Math.max(0, rippleTimer - dt);
      const p = 1 - rippleTimer / 0.45;
      impactRipple.scale.setScalar(1 + p * 4.5);
      impactRipple.material.opacity = (1 - p) * 0.55;
    } else {
      impactRipple.material.opacity = 0;
    }

    // InstancedMesh crowd cheering (2 draw calls!)
    if (state.crowdCheerTimer > 0) {
      state.crowdCheerTimer = Math.max(0, state.crowdCheerTimer - dt);
      arena.updateCrowdMatrices(state.crowdCheerTimer / 1.5, performance.now() * 0.018);
    }

    // Decrement input buffer; apply mild penalty only if buffer expires with no hit
    if (player.bufferTimer > 0) {
      player.bufferTimer = Math.max(0, player.bufferTimer - dt);
      if (player.bufferTimer === 0 && player.bufferedShot) {
        player.bufferedShot = null;
        player.spamHeat = Math.min(100, player.spamHeat + 20);
        if (player.spamHeat >= 68) {
          player.lockoutTimer = 0.45;
          SFX.playPenalty();
          showToast('揮空失衡 · EARLY SWING', 'fault');
        }
      }
    }

    if (player.spamHeat > 0) player.spamHeat = Math.max(0, player.spamHeat - 34 * dt);
    if (player.lockoutTimer > 0) player.lockoutTimer = Math.max(0, player.lockoutTimer - dt);
    const stability = Math.max(0, 100 - player.spamHeat);
    elRhythmFill.style.width = stability + '%';
    elRhythmFill.style.background = stability < 40 ? '#ef4444' : (stability < 70 ? '#f59e0b' : '#10b981');
    const locked = player.lockoutTimer > 0;
    allShotArcBtns.forEach(b => b.classList.toggle('locked', locked));

    if (player.dashCooldown > 0) {
      player.dashCooldown = Math.max(0, player.dashCooldown - dt);
      btnTouchDash.classList.toggle('cooldown', player.dashCooldown > 0 || locked);
    } else {
      btnTouchDash.classList.toggle('cooldown', locked);
    }

    // Player Movement (with smooth acceleration feel)
    if (state.mode === 'rally' || state.mode === 'serve') {
      if (player.dashTimer > 0) {
        player.dashTimer = Math.max(0, player.dashTimer - dt);
        player.vx = player.dashDirX * 14.6;
        player.vz = player.dashDirZ * 14.6;
      } else {
        let mx = 0, mz = 0;
        if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
        if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) mz += 1;
        if (joy.active) { mx = joy.dx; mz = joy.dz; }
        const mag = Math.hypot(mx, mz);
        if (mag > 1) { mx /= mag; mz /= mag; }
        const baseSpeed = state.mode === 'serve' ? 2.8 : 7.6;
        const moveSpeed = player.lockoutTimer > 0 ? baseSpeed * 0.58 : baseSpeed;
        const accel = Math.min(1, dt * 18);
        player.vx += (mx * moveSpeed - player.vx) * accel;
        player.vz += (mz * moveSpeed - player.vz) * accel;
      }

      player.x += player.vx * dt;
      player.z += player.vz * dt;
      player.x = Math.max(-COURT_W / 2 - 0.5, Math.min(COURT_W / 2 + 0.5, player.x));
      const minZ = state.mode === 'serve' ? 2.4 : 0.65;
      player.z = Math.max(minZ, Math.min(HALF_L + 0.75, player.z));

      if (state.matchType === 'pvp') {
        const now = performance.now();
        if (now - pvp.lastSyncTime > 48) {
          pvp.lastSyncTime = now;
          pvpSend({ type: 'pos', x: player.x, y: player.y, z: player.z });
        }
      }
    } else {
      player.vx = 0; player.vz = 0;
    }

    if (state.matchType === 'pvp' && (state.mode === 'rally' || state.mode === 'serve')) {
      const prevX = ai.x, prevZ = ai.z;
      const alpha = Math.min(1, dt * 14);
      ai.x += (pvp.remoteTargetX - ai.x) * alpha;
      ai.z += (pvp.remoteTargetZ - ai.z) * alpha;
      ai.vx = (ai.x - prevX) / Math.max(0.008, dt);
      ai.vz = (ai.z - prevZ) / Math.max(0.008, dt);
    }

    if (state.mode === 'serve') {
      positionShuttleForServe();
      if (state.server === 'ai' && state.matchType === 'ai') {
        state.aiServeTimer -= dt;
        if (state.aiServeTimer <= 0) executeServe('ai');
      }
    }

    if (state.mode === 'point_over') {
      state.pointTimer -= dt;
      if (state.pointTimer <= 0) setupServe();
    }

    // Fixed-substep shuttlecock physics
    const s = state.shuttle;
    if (state.mode === 'rally' && s.active) {
      const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
      const subDt = dt / steps;
      for (let i = 0; i < steps; i++) {
        stepShuttlePhysics(subDt);
        if (state.mode !== 'rally' || !s.active) break;
      }

      // Tactical AI movement & hit decision
      if (state.matchType === 'ai' && state.mode === 'rally' && s.active) {
        const cfg = DIFF_CONFIG[state.difficulty];
        if (ai.dashCooldown > 0) ai.dashCooldown = Math.max(0, ai.dashCooldown - dt);

        if (state.lastHitter === 'player' && s.vz < 0) {
          state.aiReactionTimer -= dt;
          if (state.aiReactionTimer <= 0) {
            const pred = predictLanding();
            state.aiTargetX = Math.max(-HALF_W, Math.min(HALF_W, pred.x));
            state.aiTargetZ = Math.max(-HALF_L + 0.3, Math.min(-0.75, pred.z));

            const distToPred = Math.hypot(state.aiTargetX - ai.x, state.aiTargetZ - ai.z);
            if (distToPred > 2.8 && pred.t < 0.72 && ai.dashCooldown <= 0 && Math.random() < cfg.dashChance) {
              ai.dashDirX = (state.aiTargetX - ai.x) / distToPred;
              ai.dashDirZ = (state.aiTargetZ - ai.z) / distToPred;
              ai.dashTimer = 0.22;
              ai.dashCooldown = 1.6;
            }
          }
        } else {
          state.aiTargetX = player.x * 0.22 * cfg.tactical;
          state.aiTargetZ = -4.3;
        }

        if (ai.dashTimer > 0) {
          ai.dashTimer = Math.max(0, ai.dashTimer - dt);
          ai.vx = ai.dashDirX * (cfg.speed * 1.75);
          ai.vz = ai.dashDirZ * (cfg.speed * 1.75);
          ai.x += ai.vx * dt;
          ai.z += ai.vz * dt;
        } else {
          const adx = state.aiTargetX - ai.x;
          const adz = state.aiTargetZ - ai.z;
          const adist = Math.hypot(adx, adz);
          if (adist > 0.08) {
            const step = Math.min(adist, cfg.speed * dt);
            ai.vx = (adx / adist) * (step / dt);
            ai.vz = (adz / adist) * (step / dt);
            ai.x += (adx / adist) * step;
            ai.z += (adz / adist) * step;
          } else {
            ai.vx = 0; ai.vz = 0;
          }
        }

        ai.x = Math.max(-COURT_W / 2 - 0.5, Math.min(COURT_W / 2 + 0.5, ai.x));
        ai.z = Math.max(-HALF_L - 0.7, Math.min(-0.65, ai.z));

        if (state.lastHitter === 'player' && s.z < -0.25 && s.y < 3.25) {
          const dToShuttle = Math.hypot(s.x - ai.x, s.z - ai.z);
          const aiReach = ai.dashTimer > 0 ? 1.98 : 1.66;
          if (dToShuttle < aiReach && (s.vy < 1.8 || s.y < 2.45)) {
            executeAiShot();
          }
        }
      }
    } else if (state.matchType === 'ai') {
      ai.vx = 0; ai.vz = 0;
    }

    // Update shuttlecock mesh & natural flight orientation
    shuttleMesh.position.set(s.x, s.y, s.z);
    if (s.active && Math.hypot(s.vx, s.vy, s.vz) > 0.2) {
      shuttleMesh.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      if (s.spin > 0) shuttleMesh.rotateX(performance.now() * 0.022);
    } else {
      shuttleMesh.rotation.set(0.35, 0, 0);
    }

    shuttleShadow.position.set(s.x, 0.015, s.z);
    shuttleShadow.scale.setScalar(Math.max(0.42, 1.15 - s.y * 0.11));
    shuttleShadow.material.opacity = Math.max(0.12, 0.48 - s.y * 0.05);

    // Update zero-allocation ribbon trail
    if (s.active && s.fastTrail) {
      pushTrailPoint(s.x, s.y, s.z);
      updateTrailGeometry(s.trailStyle);
    } else if (trailCount > 0) {
      trailCount = Math.max(0, trailCount - 2);
      updateTrailGeometry(s.trailStyle);
    }

    // First-Person diegetic timing cue (subtle sweet-spot readiness ring — NOT a floor marker!)
    if (elFpReticle) {
      const isFP = CAM_MODES[state.camIndex].id === 'first' && state.mode !== 'menu';
      elFpReticle.style.display = isFP ? 'block' : 'none';
      if (isFP && state.mode === 'rally' && s.active) {
        const hitInfo = evaluateHitZone(player, s, true);
        elFpReticle.classList.toggle('sweet', hitInfo.inRange && hitInfo.quality === 'perfect');
        elFpReticle.classList.toggle('ready', hitInfo.inRange && hitInfo.quality !== 'perfect');
      } else {
        elFpReticle.classList.remove('sweet', 'ready');
      }
    }

    updatePlayerModel(player, true, dt);
    updatePlayerModel(ai, false, dt);
  }

  // ============================================================
  // 11. OVERHAULED FIRST-PERSON & BROADCAST CAMERA SYSTEM
  // ============================================================
  const camTargetPos = new THREE.Vector3(0, 5.9, 13.6);
  const camTargetLook = new THREE.Vector3(0, 1.0, -1.8);
  const currentLook = new THREE.Vector3(0, 1.0, -1.8);
  let camRoll = 0;

  function updateCamera(dt) {
    const mode = CAM_MODES[state.camIndex];
    const isFP = mode.id === 'first' && state.mode !== 'menu';

    // Decay impact FOV punch & camera micro-shake
    state.camFovPunch *= Math.pow(0.015, dt);
    state.camShake = Math.max(0, state.camShake - dt * 0.28);

    // Dynamic FOV: wider 74° in First-Person for peripheral court + high-shuttle awareness!
    let targetFov = isFP ? 74 : 46;
    if (isFP) {
      if (player.dashTimer > 0) targetFov += 4.5;
      if (state.shuttle.active && state.shuttle.y > 4.2) targetFov += 3.0;
      targetFov += state.camFovPunch;
    }
    if (Math.abs(camera.fov - targetFov) > 0.08) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 9);
      camera.updateProjectionMatrix();
    }

    let targetRoll = 0;

    if (state.mode === 'menu') {
      const t = performance.now() * 0.00024;
      camTargetPos.set(Math.sin(t) * 4.8, 6.2, 13.5);
      camTargetLook.set(0, 1.1, -0.8);
    } else if (isFP) {
      const spd = Math.hypot(player.vx, player.vz);
      const bob = (spd > 0.35 && player.y <= 0.05 && player.dashTimer <= 0)
        ? Math.abs(Math.sin(player.walkCycle)) * 0.036
        : 0;
      const lungeDip = player.dashTimer > 0 ? -0.28 : 0;

      // Athletic eye height (1.68m + jump + bob + lunge dip)
      const eyeY = player.y + 1.68 + bob + lungeDip;
      camTargetPos.set(player.x, eyeY, player.z + 0.04);

      // Smart 3D gaze elevation: tracks overhead clears AND tight net drops cleanly!
      const s = state.shuttle;
      const forwardDist = 8.5;
      const forwardZ = player.z - forwardDist;

      // Capped horizontal yaw so WASD never feels disorienting
      const rawDx = s.active ? (s.x - player.x) * 0.36 : (ai.x - player.x) * 0.24;
      const lookX = player.x + Math.max(-2.3, Math.min(2.3, rawDx));

      let lookY = 1.48;
      if (s.active) {
        const distToShuttle = Math.max(1.4, Math.hypot(s.x - player.x, player.z - s.z));
        // True elevation angle toward shuttle, blended smoothly so it never snaps violently
        const pitchRad = Math.atan2(s.y - eyeY, distToShuttle);
        const clampedPitch = Math.max(-0.34, Math.min(0.68, pitchRad * 0.78));
        lookY = eyeY + Math.tan(clampedPitch) * forwardDist;
      }
      camTargetLook.set(lookX, lookY, forwardZ);

      // Subtle athletic strafe / lunge head roll
      targetRoll = Math.max(-0.042, Math.min(0.042, -player.vx * 0.0042));
    } else if (mode.id === 'dynamic') {
      camTargetPos.set(player.x * 0.44, mode.pos[1], mode.pos[2] + (player.z - 4.4) * 0.28);
      camTargetLook.set(state.shuttle.x * 0.28, 1.15, -2.1);
    } else {
      camTargetPos.set(mode.pos[0] + player.x * 0.15, mode.pos[1], mode.pos[2]);
      camTargetLook.set(mode.look[0] + state.shuttle.x * 0.1, mode.look[1], mode.look[2]);
    }

    camera.position.lerp(camTargetPos, Math.min(1, dt * (isFP ? 20 : 5.2)));
    currentLook.lerp(camTargetLook, Math.min(1, dt * (isFP ? 11.5 : 5.2)));

    if (state.camShake > 0.001) {
      camera.position.x += (Math.random() - 0.5) * state.camShake;
      camera.position.y += (Math.random() - 0.5) * state.camShake;
    }

    camera.lookAt(currentLook);

    if (isFP) {
      camRoll += (targetRoll - camRoll) * Math.min(1, dt * 10);
      camera.rotation.z += camRoll;
    } else {
      camRoll = 0;
    }
  }

  function onResize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  let lastTime = 0;
  let animId = null;

  function animate(now) {
    animId = requestAnimationFrame(animate);
    const dt = Math.min(0.035, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    stepSimulation(dt);
    updateCamera(dt);
    renderer.render(scene, camera);
  }

  // Expose debug helper for visual verification screenshots
  window.BMT._debug = {
    startFP() {
      state.camIndex = 1;
      btnCam.textContent = CAM_MODES[1].label;
      startNewMatch('ai', 'player');
    },
    startStd() {
      state.camIndex = 0;
      btnCam.textContent = CAM_MODES[0].label;
      startNewMatch('ai', 'player');
    },
    triggerTestSmash() {
      state.mode = 'rally';
      state.shuttle.active = true;
      state.shuttle.x = player.x + 0.3;
      state.shuttle.y = 2.4;
      state.shuttle.z = player.z - 0.5;
      state.lastHitter = 'ai';
      attemptPlayerShot('smash');
    }
  };

  window.addEventListener('load', () => {
    onResize();
    updateScoreUI();
    lastTime = performance.now();
    if (animId) cancelAnimationFrame(animId);
    animate(lastTime);
  });
})();
