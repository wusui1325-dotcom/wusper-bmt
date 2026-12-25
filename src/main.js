import * as THREE from 'three';
import { BWF, PHYSICS, PLAYER_CFG, netHeightAt } from './config/constants.js';
import { ARENAS, RIVALS, RACKETS, DRILLS, getArena, getRival, getRacket, getDrill } from './config/content.js';
import { state, saveProgress, resetMatchStats, recordShotLand } from './core/state.js';
import { integrateShuttleStep, predictContactPoint, solveArcWithClearance, evaluateLineCall } from './physics/shuttlePhysics.js';
import { evaluateStrikeZone, resolveSwipeShot } from './physics/swingResolver.js';
import { createSharedMaterials, createStringBedTexture } from './graphics/textures.js';
import { initGraphics } from './graphics/sceneSetup.js';
import { buildChampionshipArena } from './world/arenaBuilder.js';
import { buildShuttleAndEffects } from './world/shuttleAndFx.js';
import { buildFirstPersonRig } from './world/firstPersonRig.js';
import { buildAthlete } from './world/athleteModel.js';
import { AudioEngine, haptic } from './audio/audioEngine.js';
import { updateAiMovement, chooseAiShot } from './gameplay/aiBrain.js';
import { createReplaySystem } from './gameplay/replaySystem.js';
import { initDrill, feedDrillShuttle, evaluateDrillLanding } from './gameplay/drills.js';
import { createPvpClient } from './gameplay/pvpClient.js';
import { createHud } from './ui/hud.js';
import { renderShotHeatmap } from './ui/heatmap.js';

// ============================================================
// 1. BOOTSTRAP THREE.JS 0.188.0 SCENE, WORLD & SYSTEMS
// ============================================================
const container = document.getElementById('game-container');
const initArena = getArena(state.settings.arenaId);
const initRacket = getRacket(state.settings.racketId);
const initRival = getRival(state.selectedRivalId);

const gfx = initGraphics(container, state.settings.quality, initArena);
const { scene, camera } = gfx;
scene.add(camera);

const sharedMats = createSharedMaterials(initRacket);
const arenaWorld = buildChampionshipArena(scene, initArena, sharedMats, state.settings.quality);
const fx = buildShuttleAndEffects(scene);
const fpRig = buildFirstPersonRig(camera, sharedMats, initRacket.colorHex);

const playerModel = buildAthlete(scene, sharedMats, {
  jerseyHex: '#f8fafc', stripeHex: '#10b981', shortsHex: 0x0f172a,
  accentHex: initRacket.colorHex, hairHex: 0x18181b, number: '01'
}, true);
const aiModel = buildAthlete(scene, sharedMats, initRival, false);

const replay = createReplaySystem();
const hud = createHud();

// Menu / Overlay Elements
const elMenuOverlay = document.getElementById('menu-overlay');
const elBrandHeader = document.getElementById('brand-header');
const elResultOverlay = document.getElementById('result-overlay');
const elChipPeak = document.getElementById('chip-peak');
const elBtnResume = document.getElementById('btn-resume');
const elBtnCam = document.getElementById('btn-cam');
const elBtnMute = document.getElementById('btn-mute');
const elPvpStats = document.getElementById('pvp-stats');
const elPvpState = document.getElementById('pvp-state');
const elPvpName = document.getElementById('pvp-name');
const elPvpRoom = document.getElementById('pvp-room');
const elBtnPvpQuick = document.getElementById('btn-pvp-quick');
const elBtnPvpRoom = document.getElementById('btn-pvp-room');
const elBtnPvpCancel = document.getElementById('btn-pvp-cancel');
const elHeatmapCanvas = document.getElementById('heatmap-canvas');

const CAM_LIST = ['first', 'dynamic', 'broadcast'];
const CAM_LABELS = { first: '第一人稱', dynamic: '動感視角', broadcast: '轉播視角' };

// Apply saved UI preferences
elBtnCam.textContent = CAM_LABELS[state.settings.camMode] || '第一人稱';
AudioEngine.muted = !!state.settings.muted;
elBtnMute.textContent = state.settings.muted ? '音效關' : '音效開';
elPvpName.value = state.settings.playerName || 'PLAYER';
elChipPeak.textContent = `${state.career.allTimePeakKmh || 0} km/h`;

// ============================================================
// 2. PVP ONLINE CLIENT (COMPATIBLE WITH EXISTING WORKER)
// ============================================================
const pvpClient = createPvpClient({
  onOpen(mode, code) {
    elPvpState.textContent = mode === 'room' ? `等待 ${code}` : '排隊中…';
  },
  onMessage(msg) {
    if (msg.type === 'waiting') {
      elPvpState.textContent = msg.mode === 'room' ? `房號 ${msg.code}` : '搜尋對手…';
    } else if (msg.type === 'matched') {
      state.pvp.searching = false;
      state.pvp.side = msg.side;
      state.pvp.roomId = msg.roomId || '';
      state.opponentName = msg.opponent || 'OPPONENT';
      state.settings.targetPoints = msg.targetPoints || 11;
      elBtnPvpCancel.style.display = 'none';
      elBtnPvpQuick.disabled = false;
      elBtnPvpRoom.disabled = false;
      elPvpState.textContent = '已配對';
      startMatch('pvp', state.pvp.side === 1 ? 'player' : 'ai');
      hud.showToast(`配對成功 · ${state.opponentName}`, 'perfect');
    } else if (msg.type === 'pos') {
      state.pvp.remoteTargetX = -msg.x;
      state.pvp.remoteTargetY = msg.y || 0;
      state.pvp.remoteTargetZ = -msg.z;
    } else if (msg.type === 'shot') {
      const s = state.shuttle;
      s.x = -msg.x; s.y = msg.y; s.z = -msg.z;
      s.vx = -msg.vx; s.vy = msg.vy; s.vz = -msg.vz;
      s.spin = msg.spin || 0; s.trailStyle = msg.shotType || 'clear';
      s.active = true; s.hitNetCord = false; s.flightAge = 0; s.maxHeight = s.y;
      replay.startNewShotArc(s.x, s.y, s.z);
      state.ai.swingType = msg.shotType || 'clear';
      state.ai.swingDur = msg.shotType === 'smash' ? 0.38 : 0.32;
      state.ai.swingTimer = state.ai.swingDur;
      if (msg.shotType === 'smash') state.ai.vy = 4.0;
      state.mode = 'rally';
      state.lastHitter = 'ai';
      state.rallyCount = msg.isServe ? 1 : state.rallyCount + 1;
      if (msg.kmh) {
        state.lastSpeedKmh = msg.kmh;
        if (msg.kmh > state.stats.peakSpeed) state.stats.peakSpeed = msg.kmh;
      }
      AudioEngine.playHit(msg.shotType || 'clear', 'good', 26);
      hud.updateScoreboard(state, arenaWorld.getJumbotron());
    } else if (msg.type === 'point') {
      const w = msg.winnerIsMe ? 'ai' : 'player';
      concludePoint(w, w === 'player' ? '得分 · YOUR POINT' : '對手得分', true, false, null);
    } else if (msg.type === 'rematch_req') {
      startMatch('pvp', state.pvp.side === 1 ? 'player' : 'ai');
      hud.showToast('對手發起再戰！', 'perfect');
    } else if (msg.type === 'opponent_left') {
      hud.showToast('對手已離開比賽', 'fault');
      closePvp();
      showMenu();
    }
  },
  onError() {
    elPvpState.textContent = '連線失敗';
    hud.showToast('無法連線 PvP 伺服器', 'fault');
  },
  onClose() {
    if (state.pvp.searching) closePvp();
  }
});

function closePvp() {
  state.pvp.searching = false;
  state.pvp.side = 0;
  state.pvp.roomId = '';
  elBtnPvpCancel.style.display = 'none';
  elBtnPvpQuick.disabled = false;
  elBtnPvpRoom.disabled = false;
  elPvpState.textContent = '待命';
  pvpClient.close();
}

async function refreshPvpLobby() {
  try {
    const d = await pvpClient.fetchStats();
    elPvpStats.textContent = `對戰中 ${(d.activeMatches || 0) * 2} 人 · 等待 ${d.waiting || 0} 人`;
  } catch {
    elPvpStats.textContent = '請於線上版 bmt.wusper.com 使用 PvP 匹配';
  }
}

// ============================================================
// 3. MATCH LIFECYCLE, SERVE, CONTACT & HAWK-EYE / REPLAY
// ============================================================
function positionShuttleForServe() {
  const s = state.shuttle;
  const isFP = state.settings.camMode === 'first';
  if (state.server === 'player') {
    s.x = state.player.x + (isFP ? -0.14 : 0.24);
    s.y = isFP ? 1.30 : 1.15;
    s.z = state.player.z - (isFP ? 0.52 : 0.36);
  } else {
    s.x = state.ai.x - 0.22;
    s.y = 1.15;
    s.z = state.ai.z + 0.36;
  }
  s.vx = 0; s.vy = 0; s.vz = 0;
}

function setupServe() {
  fx.hideHawkEye();
  hud.hideBanner();
  hud.clearPrompts();
  replay.clear();
  fx.clearTrail();

  state.mode = 'serve';
  state.rallyCount = 0;
  state.lastHitter = null;
  state.lastSpeedKmh = 0;
  state.shuttle.active = false;
  state.shuttle.spin = 0;
  state.shuttle.hitNetCord = false;
  state.pendingChallenge = null;

  const sScore = state.server === 'player' ? state.score.player : state.score.ai;
  const rightSide = (sScore % 2 === 0);

  if (state.server === 'player') {
    state.player.x = rightSide ? 1.10 : -1.10;
    state.player.z = 2.65;
    state.ai.x = rightSide ? -1.10 : 1.10;
    state.ai.z = -3.75;
    hud.setServeHint(true);
  } else {
    state.ai.x = rightSide ? -1.10 : 1.10;
    state.ai.z = -2.65;
    state.player.x = rightSide ? 1.10 : -1.10;
    state.player.z = 3.75;
    state.ai.serveTimer = 0.85;
    hud.setServeHint(false);
  }

  state.player.y = 0; state.player.vy = 0; state.player.vx = 0; state.player.vz = 0;
  state.player.lungeTimer = 0; state.player.bufferedSwing = null; state.player.swingRecovery = 0;
  state.ai.y = 0; state.ai.vy = 0; state.ai.vx = 0; state.ai.vz = 0; state.ai.lungeTimer = 0;
  state.pvp.remoteTargetX = state.ai.x; state.pvp.remoteTargetZ = state.ai.z;

  positionShuttleForServe();
  hud.updateScoreboard(state, arenaWorld.getJumbotron());
}

function executeServe(who) {
  const s = state.shuttle;
  const isPlayer = who === 'player';
  const actor = isPlayer ? state.player : state.ai;
  const sScore = isPlayer ? state.score.player : state.score.ai;
  const rightSide = (sScore % 2 === 0);

  const tx = (isPlayer ? (rightSide ? -1.25 : 1.25) : (rightSide ? 1.25 : -1.25)) + (Math.random() - 0.5) * 0.45;
  const isShort = !isPlayer && Math.random() < 0.45;
  const tz = isPlayer ? (-3.8 - Math.random() * 1.4) : (isShort ? (2.35 + Math.random() * 0.6) : (4.4 + Math.random() * 1.2));
  const fTime = isShort ? 0.92 : 1.22;

  const vel = solveArcWithClearance(s.x, s.y, s.z, tx, tz, fTime, isShort ? 0.16 : 0.65);
  s.vx = vel.vx; s.vy = vel.vy; s.vz = vel.vz;
  s.active = true; s.trailStyle = 'clear'; s.spin = 0; s.hitNetCord = false; s.flightAge = 0; s.maxHeight = s.y;
  replay.startNewShotArc(s.x, s.y, s.z);

  actor.swingType = isPlayer ? 'serve' : (isShort ? 'drop' : 'clear');
  actor.swingDur = 0.32; actor.swingTimer = 0.32; actor.swingHand = 'forehand';

  state.mode = 'rally';
  state.lastHitter = who;
  state.rallyCount = 1;
  hud.setServeHint(false);

  const kmh = Math.round(Math.hypot(s.vx, s.vy, s.vz) * 3.6 * PHYSICS.RADAR_SCALE.serve);
  state.lastSpeedKmh = kmh;
  AudioEngine.playHit('clear', 'good', state.settings.tension);
  hud.updateScoreboard(state, arenaWorld.getJumbotron());

  if (isPlayer && state.matchType === 'pvp') {
    pvpClient.send({
      type: 'shot', x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz,
      shotType: 'clear', spin: 0, kmh, isServe: true
    });
  }
}

function executePlayerContact(swipe, strikeInfo) {
  const s = state.shuttle;
  const rCfg = getRacket(state.settings.racketId);
  const res = resolveSwipeShot(swipe, strikeInfo, state.player, s, rCfg, state.settings.tension);

  s.vx = res.vx; s.vy = res.vy; s.vz = res.vz;
  s.spin = res.spin; s.trailStyle = res.type;
  s.hitNetCord = false; s.flightAge = 0; s.maxHeight = s.y;
  replay.startNewShotArc(s.x, s.y, s.z);

  const p = state.player;
  p.swingType = res.type;
  p.swingHand = strikeInfo.hand;
  p.swingDur = Math.max(0.24, (res.type === 'smash' || res.type === 'kill' ? 0.38 : 0.31) / rCfg.recoveryMult);
  p.swingTimer = p.swingDur;
  p.swingRecovery = 0.14 / rCfg.recoveryMult;
  if (res.jumpVy > 0 && p.y <= 0.08) p.vy = res.jumpVy;

  const isSmash = res.type === 'smash' || res.type === 'kill';
  const isPerfect = strikeInfo.grade === 'perfect';

  state.lastHitter = 'player';
  state.lastShotType = res.type;
  state.lastTimingGrade = strikeInfo.grade;
  state.lastSpeedKmh = res.kmh;
  state.rallyCount++;
  if (state.rallyCount > state.stats.longestRally) state.stats.longestRally = state.rallyCount;
  if (res.kmh > state.stats.peakSpeed) state.stats.peakSpeed = res.kmh;
  if (res.kmh > state.career.allTimePeakKmh) state.career.allTimePeakKmh = res.kmh;
  if (isSmash) state.stats.smashes++;
  if (isPerfect) state.stats.perfects++;

  // Tactile Kinesthetic Juice: Hitstop + Shockwave + String Glow + Feathers + Camera Punch!
  p.hitImpactVib = isSmash ? 1.0 : (isPerfect ? 0.72 : 0.42);
  fpRig.triggerStringFlash(isSmash ? 0xfbbf24 : (isPerfect ? 0x34d399 : 0xe0f2fe), isSmash ? 0.95 : 0.6);

  if (isSmash) {
    state.hitstopTimer = isPerfect ? 0.044 : 0.028;
    state.camShake = isPerfect ? 0.068 : 0.042;
    state.camFovPunch = -4.2;
    fx.spawnShockwave(s.x, s.y, s.z, isPerfect ? 0xfde68a : 0xf59e0b, camera);
    fx.spawnBurst(s.x, s.y, s.z, 10, 0xffffff, 3.2);
    haptic([28, 18, 42]);
    hud.showToast(`${res.type === 'kill' ? '網前撲殺' : '跳殺'} ${res.kmh} km/h${isPerfect ? ' · 甜區!' : ''}`, 'smash');
  } else if (res.type === 'drive' || res.type === 'flick') {
    state.camShake = 0.02;
    fx.spawnBurst(s.x, s.y, s.z, 5, 0xbae6fd, 2.0);
    haptic(18);
    hud.showToast(`${res.type === 'drive' ? '平抽' : '假推'} ${res.kmh} km/h`, 'drive');
  } else if (res.type === 'net') {
    haptic(10);
    hud.showToast(`搓網旋球${isPerfect ? ' · 完美' : ''}`, isPerfect ? 'perfect' : '');
  } else if (isPerfect) {
    fx.spawnShockwave(s.x, s.y, s.z, 0x6ee7b7, camera);
    haptic(14);
    hud.showToast(`甜區 PERFECT · ${res.kmh} km/h`, 'perfect');
  }

  AudioEngine.playHit(res.type, strikeInfo.grade, state.settings.tension);

  // Set opponent reaction delay (deception/flick freezes opponent slightly!)
  const rival = getRival(state.selectedRivalId);
  state.ai.reactTimer = rival.ai.reactDelay + (res.type === 'flick' ? 0.14 : (res.type === 'net' ? 0.06 : 0));
  hud.updateScoreboard(state, arenaWorld.getJumbotron());

  if (state.matchType === 'pvp') {
    pvpClient.send({
      type: 'shot', x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz,
      shotType: res.type, spin: s.spin, kmh: res.kmh, isServe: false
    });
  }
}

function triggerPlayerGesture(swipe) {
  AudioEngine.init(getArena(state.settings.arenaId));
  hud.fadeGestureHint();
  if (state.paused) return;

  if (state.mode === 'serve' && state.server === 'player') {
    executeServe('player');
    haptic(20);
    return;
  }
  if (state.mode !== 'rally') return;

  const rCfg = getRacket(state.settings.racketId);
  const strike = evaluateStrikeZone(state.player, state.shuttle, state.lastHitter, rCfg, state.settings.tension);

  if (strike.inRange) {
    state.player.bufferedSwing = null;
    executePlayerContact(swipe, strike);
    return;
  }

  // Generous 220ms input buffer — if the shuttle is flying in toward us, coil & release cleanly on contact!
  if (state.lastHitter !== 'player' && state.shuttle.vz > 0 && state.shuttle.z > -0.5) {
    state.player.bufferedSwing = { swipe, expires: performance.now() * 0.001 + PLAYER_CFG.INPUT_BUFFER_SEC };
    state.player.swingType = swipe.kind === 'drop_btn' ? 'drop' : (swipe.dy > 0.3 ? 'clear' : 'drive');
    state.player.swingDur = 0.28;
    state.player.swingTimer = 0.22;
    state.player.swingHand = strike.hand;
    AudioEngine.playWhoosh(0.9);
    return;
  }

  // Harmless natural air swing — ZERO lockout punishment!
  if (state.player.swingTimer <= 0.05) {
    state.player.swingType = swipe.kind === 'drop_btn' ? 'drop' : 'clear';
    state.player.swingDur = 0.24;
    state.player.swingTimer = 0.24;
    AudioEngine.playWhoosh(0.65);
  }
}

function triggerPlayerLunge(mx, mz) {
  const p = state.player;
  if (state.paused || state.mode !== 'rally' || p.lungeCooldown > 0) return;
  const mag = Math.hypot(mx, mz);
  p.lungeDirX = mag > 0.1 ? mx / mag : 0;
  p.lungeDirZ = mag > 0.1 ? mz / mag : -1;
  p.lungeTimer = PLAYER_CFG.LUNGE_DURATION;
  p.lungeCooldown = PLAYER_CFG.LUNGE_COOLDOWN;
  AudioEngine.playShoeSqueak();
  AudioEngine.playWhoosh(1.1);
  haptic(16);
}

// Award point (with optional Hawk-Eye close-call drama & Instant Slow-Mo Replay prompt!)
function concludePoint(actualWinner, reasonText, fromNetwork = false, isLineCall = false, lineInfo = null) {
  if (state.mode !== 'rally') return;
  state.mode = 'point_over';
  state.shuttle.active = false;
  state.player.bufferedSwing = null;

  // Record landing spot for top-down heatmap
  if (lineInfo) {
    recordShotLand(state.shuttle.x, state.shuttle.z, state.lastSpeedKmh, state.lastShotType, actualWinner, state.lastHitter === 'player');
  }

  // Occasionally let the line judge make a subtle mistake on razor-thin close calls (thrilling Hawk-Eye!)
  let calledWinner = actualWinner;
  let wasWrongCall = false;
  if (isLineCall && lineInfo && lineInfo.marginM < 0.065 && state.matchType !== 'pvp' && state.matchType !== 'drill') {
    const rival = getRival(state.selectedRivalId);
    if (Math.random() < (rival.ai.hawkEyeMistakeRate || 0.25)) {
      calledWinner = actualWinner === 'player' ? 'ai' : 'player';
      wasWrongCall = true;
    }
  }

  const displayReason = wasWrongCall
    ? (calledWinner === 'ai' ? '司線員判界外 · OUT' : '司線員判界內 · IN')
    : reasonText;

  // Apply scoreboard provisionally
  state.score[calledWinner]++;
  state.server = calledWinner;
  if (calledWinner === 'player') {
    state.player.celebrateTimer = 1.2;
    if (state.lastShotType === 'smash' || state.lastShotType === 'kill') state.stats.winners++;
  } else {
    state.ai.celebrateTimer = 1.2;
  }

  const isBigWinner = (state.lastShotType === 'smash' || state.lastShotType === 'kill' || state.rallyCount >= 6);
  state.crowdCheerTimer = isBigWinner ? 1.8 : 1.1;
  if (isBigWinner) arenaWorld.triggerCameraFlashes();

  AudioEngine.playPoint(calledWinner === 'player', isBigWinner);
  hud.showToast(displayReason, calledWinner === 'player' ? 'perfect' : (wasWrongCall ? 'fault' : ''));

  if (state.matchType === 'pvp' && !fromNetwork) {
    pvpClient.send({ type: 'point', winnerIsMe: (calledWinner === 'player'), reason: displayReason });
  }

  // Prepare interactive broadcast action chips (Hawk-Eye Challenge + Slow-Mo Replay!)
  const prompts = [];
  const canChallenge = isLineCall && lineInfo && lineInfo.marginM <= PLAYER_CFG.HAWKEYE_CLOSE_MARGIN
    && state.challengesLeft > 0 && state.matchType !== 'pvp' && state.matchType !== 'drill';

  if (canChallenge) {
    state.pendingChallenge = {
      actualWinner, calledWinner, wasWrongCall,
      x: state.shuttle.x, z: state.shuttle.z,
      lineInfo,
      arcPoints: replay.getLastShotArc()
    };
    state.pointTimer = 3.2; // extra window so player comfortably taps Challenge!
    prompts.push({
      label: `鷹眼挑戰 (${state.challengesLeft})`,
      cls: 'challenge',
      onClick: () => startHawkEyeReview()
    });
  } else {
    state.pendingChallenge = null;
    state.pointTimer = isBigWinner ? 2.4 : 1.55;
  }

  if (isBigWinner && replay.canReplay() && state.matchType !== 'pvp') {
    prompts.push({
      label: '慢動作重播',
      cls: 'replay',
      onClick: () => startSlowMoReplay()
    });
  }

  if (prompts.length > 0) hud.showPrompts(prompts);
  hud.updateScoreboard(state, arenaWorld.getJumbotron());

  // Check if set / match ends (delay slightly if a Hawk-Eye challenge is still available!)
  if (!canChallenge) checkSetAndMatchOver(calledWinner);
}

function checkSetAndMatchOver(winner) {
  const p = state.score.player;
  const a = state.score.ai;
  const target = state.settings.targetPoints;
  const cap = target === 21 ? 30 : target + 4;

  let setWinner = null;
  if ((p >= target && p - a >= 2) || p >= cap) setWinner = 'player';
  if ((a >= target && a - p >= 2) || a >= cap) setWinner = 'ai';

  if (setWinner) {
    state.sets[setWinner]++;
    hud.updateScoreboard(state, arenaWorld.getJumbotron());
    if (state.sets[setWinner] >= 2) {
      state.mode = 'match_over';
      state.career.totalMatches++;
      if (setWinner === 'player') {
        state.career.totalWins++;
        if (!state.career.defeatedRivals.includes(state.selectedRivalId)) {
          state.career.defeatedRivals.push(state.selectedRivalId);
        }
      }
      saveProgress();
      elChipPeak.textContent = `${state.career.allTimePeakKmh} km/h`;
      setTimeout(() => showResultScreen(setWinner === 'player'), 1100);
    } else {
      state.score.player = 0;
      state.score.ai = 0;
      hud.showToast(setWinner === 'player' ? '拿下此局！' : '對手拿下此局', setWinner === 'player' ? 'perfect' : 'fault', 1800);
    }
  }
}

function startHawkEyeReview() {
  const ch = state.pendingChallenge;
  if (!ch) return;
  hud.clearPrompts();
  state.mode = 'hawkeye';
  state.hawkEyeTimer = 3.6;
  const { x, z, lineInfo, arcPoints, actualWinner, calledWinner, wasWrongCall } = ch;
  const isIn = lineInfo.inBounds;

  fx.showHawkEye(arcPoints, x, z, isIn);
  AudioEngine.playHawkEyeScan();
  hud.showBanner('HAWK-EYE LIVE · 鷹眼影像追蹤', '判定中…', lineInfo.lineLabel, '');
  hud.updateScoreboard(state, arenaWorld.getJumbotron());

  setTimeout(() => {
    if (state.mode !== 'hawkeye') return;
    AudioEngine.playHawkEyeVerdict(isIn);
    const mmTxt = isIn ? `壓線 ${Math.max(0, lineInfo.signedMm)} mm` : `偏出 ${Math.abs(lineInfo.signedMm)} mm`;
    let sub = `${lineInfo.lineLabel} · ${mmTxt}`;
    if (wasWrongCall) {
      // Overturn call & refund challenge!
      state.score[calledWinner] = Math.max(0, state.score[calledWinner] - 1);
      state.score[actualWinner]++;
      state.server = actualWinner;
      sub += ' · 改判成功！（保留挑戰次數）';
      arenaWorld.triggerCameraFlashes();
    } else {
      state.challengesLeft = Math.max(0, state.challengesLeft - 1);
      sub += ' · 維持原判';
    }
    hud.showBanner('HAWK-EYE OFFICIAL VERDICT', isIn ? '界內 · IN' : '界外 · OUT', sub, isIn ? 'in' : 'out');
    hud.updateScoreboard(state, arenaWorld.getJumbotron());
  }, 1150);
}

function startSlowMoReplay() {
  if (!replay.beginReplay(state)) return;
  hud.clearPrompts();
  fx.hideHawkEye();
  state.mode = 'replay';
  hud.showBanner('INSTANT REPLAY · 0.34×', '精彩回放', '點擊右上略過或稍候返回', '');
  hud.showPrompts([{ label: '跳過重播', cls: '', onClick: () => finishReplay() }]);
  hud.updateScoreboard(state, arenaWorld.getJumbotron());
}

function finishReplay() {
  replay.endReplay(state);
  hud.hideBanner();
  hud.clearPrompts();
  state.mode = 'point_over';
  state.pointTimer = 0.4;
}

function showResultScreen(won, isDrill = false) {
  hud.hideBanner();
  hud.clearPrompts();
  hud.setGameplayVisible(false, false);

  const title = document.getElementById('res-title');
  const sub = document.getElementById('res-sub');
  if (isDrill) {
    const dCfg = getDrill(state.drill.id);
    const prevBest = state.career.bestDrillScores[state.drill.id] || 0;
    if (state.drill.score > prevBest) {
      state.career.bestDrillScores[state.drill.id] = state.drill.score;
      saveProgress();
    }
    title.textContent = `特訓完成 · ${state.drill.score} 分`;
    sub.textContent = `${dCfg.name} · 最高連擊 x${state.drill.bestCombo}（紀錄 ${Math.max(prevBest, state.drill.score)}）`;
  } else {
    title.textContent = won ? '錦標賽勝利！' : '惜敗完賽';
    sub.textContent = `局數 ${state.sets.player} - ${state.sets.ai} · 對手 ${state.opponentName}`;
  }

  document.getElementById('st-peak').textContent = `${state.stats.peakSpeed}`;
  document.getElementById('st-rally').textContent = `${state.stats.longestRally}`;
  document.getElementById('st-smash').textContent = `${state.stats.smashes}`;
  document.getElementById('st-perf').textContent = `${state.stats.perfects}`;

  renderShotHeatmap(elHeatmapCanvas, state.stats.shots);
  elResultOverlay.classList.remove('hidden');
  renderMenuCards();
}

function startMatch(type, firstServer = 'player') {
  state.matchType = type;
  state.drill.active = false;
  state.paused = false;
  state.score.player = 0; state.score.ai = 0;
  state.sets.player = 0; state.sets.ai = 0;
  state.server = firstServer;
  resetMatchStats();

  const rival = getRival(state.selectedRivalId);
  if (type !== 'pvp') {
    state.opponentName = rival.name;
    aiModel.updateTheme(rival);
  }
  elMenuOverlay.classList.add('hidden');
  elBrandHeader.classList.add('hidden');
  elResultOverlay.classList.add('hidden');
  elBtnResume.style.display = type === 'pvp' ? 'none' : 'inline-block';
  hud.setGameplayVisible(true, state.settings.camMode === 'first');
  setupServe();
}

function startDrillSession(drillId) {
  state.matchType = 'drill';
  state.paused = false;
  resetMatchStats();
  initDrill(state, drillId);
  elMenuOverlay.classList.add('hidden');
  elBrandHeader.classList.add('hidden');
  elResultOverlay.classList.add('hidden');
  elBtnResume.style.display = 'inline-block';
  state.player.x = 0; state.player.z = 3.2; state.player.y = 0;
  hud.setGameplayVisible(true, state.settings.camMode === 'first');
  hud.setServeHint(false);
  hud.showToast(`${getDrill(drillId).name} 開始！`, 'perfect');
  hud.updateScoreboard(state, arenaWorld.getJumbotron());
}

function showMenu() {
  fx.hideHawkEye();
  hud.hideBanner();
  hud.clearPrompts();
  hud.setGameplayVisible(false, false);
  elResultOverlay.classList.add('hidden');
  elMenuOverlay.classList.remove('hidden');
  elBrandHeader.classList.remove('hidden');
  state.mode = 'menu';
  state.drill.active = false;
  elBtnResume.style.display = 'none';
  renderMenuCards();
}

// ============================================================
// 4. PHYSICS SUBSTEP & MAIN SIMULATION LOOP
// ============================================================
function stepPhysicsSub(subDt) {
  const s = state.shuttle;
  if (state.mode !== 'rally' || !s.active) return;

  const prevZ = s.z;
  integrateShuttleStep(s, subDt);

  // Check buffered player swing inside 240Hz substep for silky contact accuracy!
  if (state.player.bufferedSwing) {
    const nowSec = performance.now() * 0.001;
    if (nowSec > state.player.bufferedSwing.expires) {
      state.player.bufferedSwing = null;
    } else {
      const rCfg = getRacket(state.settings.racketId);
      const strike = evaluateStrikeZone(state.player, s, state.lastHitter, rCfg, state.settings.tension);
      if (strike.inRange && strike.dist < 0.72) {
        const sw = state.player.bufferedSwing.swipe;
        state.player.bufferedSwing = null;
        executePlayerContact(sw, strike);
        return;
      }
    }
  }

  // Real Catenary Net Cord Collision + Dynamic Mesh Wave!
  if ((prevZ > 0 && s.z <= 0) || (prevZ < 0 && s.z >= 0)) {
    const netH = netHeightAt(s.x);
    if (s.y < netH - 0.04) {
      // Genuine net impact — deflects physically & ripples net vertices!
      const spd = Math.hypot(s.vx, s.vy, s.vz);
      arenaWorld.triggerNetRipple(s.x, s.y, 0.045 + spd * 0.006, s.vz > 0 ? 1 : -1);
      AudioEngine.playNetCord(true);
      s.vx *= 0.22;
      s.vz *= -PHYSICS.NET_RESTITUTION;
      s.vy = -1.0;

      if (state.drill.active) {
        evaluateDrillLanding(state, s.x, 0.2, state.lastHitter === 'player');
        state.mode = 'point_over';
        state.shuttle.active = false;
        state.drill.nextFeedTimer = 0.85;
        hud.showToast('掛網 · 再接再厲', 'fault');
        hud.updateScoreboard(state, arenaWorld.getJumbotron());
      } else if (state.matchType !== 'pvp' || state.lastHitter === 'player') {
        concludePoint(state.lastHitter === 'player' ? 'ai' : 'player', '掛網失分 · NET', false, false, null);
      }
      return;
    } else if (s.y <= netH + 0.05 && !s.hitNetCord) {
      // Lucky Net Cord Tape Clip! Tumbles softly over for electric badminton drama!
      s.hitNetCord = true;
      arenaWorld.triggerNetRipple(s.x, netH, 0.05, s.vz > 0 ? 1 : -1);
      AudioEngine.playNetCord(false);
      s.vx *= 0.65;
      s.vz *= 0.68;
      s.vy *= 0.72;
      state.stats.netCordLucky++;
      hud.showToast('擦網滾球 · NET CORD!', 'drive', 950);
    }
  }

  // Floor Landing
  if (s.y <= BWF.FLOOR_Y && state.mode === 'rally') {
    s.y = BWF.FLOOR_Y;
    fx.spawnFloorBounce(s.x, s.z, Math.abs(s.x) <= BWF.SINGLES_HALF_W ? 0x34d399 : 0xf87171);

    if (state.drill.active) {
      const ev = evaluateDrillLanding(state, s.x, s.z, state.lastHitter === 'player');
      recordShotLand(s.x, s.z, state.lastSpeedKmh, state.lastShotType, ev.hitTarget ? 'player' : 'ai', state.lastHitter === 'player');
      s.active = false;
      if (ev.hitTarget) {
        AudioEngine.playDrillTarget();
        fx.spawnBurst(s.x, 0.08, s.z, 10, 0xfbbf24, 2.5);
        hud.showToast(`${ev.bullseye ? '正中紅心' : '命中目標'} +${ev.points} (x${state.drill.combo})`, 'perfect', 950);
      } else if (ev.points > 0) {
        hud.showToast(`界內 +${ev.points}`, '', 800);
      } else {
        hud.showToast('未命中 · 連擊歸零', 'fault', 800);
      }
      hud.updateScoreboard(state, arenaWorld.getJumbotron());
      if (state.drill.shotsCompleted >= state.drill.goalShots) {
        state.mode = 'match_over';
        setTimeout(() => showResultScreen(true, true), 700);
      } else {
        state.mode = 'point_over';
        state.drill.nextFeedTimer = 0.85;
      }
      return;
    }

    const oppSide = s.z < 0;
    const call = evaluateLineCall(s.x, s.z, oppSide);
    const winner = oppSide ? (call.inBounds ? 'player' : 'ai') : (call.inBounds ? 'ai' : 'player');
    const txt = oppSide
      ? (call.inBounds ? '界內得分 · WINNER' : '出界失分 · OUT')
      : (call.inBounds ? '對手得分 · IN' : '對手出界 · OUT');

    if (state.matchType === 'pvp' && oppSide) {
      // Wait cleanly for opponent sync or award local? Only side receiving owns call
      return;
    }
    concludePoint(winner, txt, false, true, call);
  }
}

function stepFrame(dt) {
  hud.renderSwipeTrail(dt);

  if (state.paused && state.matchType !== 'pvp') return;

  // Hitstop micro freeze-frame for thunderous smash satisfaction
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  // Slow-Mo Instant Replay branch
  if (state.mode === 'replay') {
    const alive = replay.stepReplay(state, dt, 0.34);
    playerModel.updatePose(state.player, state.shuttle, true, dt);
    aiModel.updatePose(state.ai, state.shuttle, false, dt);
    fx.updateFx(dt * 0.34, state, null, camera);
    arenaWorld.updateAmbient(dt * 0.4, 0.4, state.shuttle);
    if (!alive) finishReplay();
    return;
  }

  // Hawk-Eye 3D Laser Zoom branch
  if (state.mode === 'hawkeye') {
    state.hawkEyeTimer -= dt;
    fx.updateFx(dt, state, null, camera);
    arenaWorld.updateAmbient(dt, 0.2, state.shuttle);
    if (state.hawkEyeTimer <= 0) {
      fx.hideHawkEye();
      hud.hideBanner();
      state.pendingChallenge = null;
      state.mode = 'point_over';
      state.pointTimer = 0.25;
      checkSetAndMatchOver(state.server);
    }
    return;
  }

  // Decrement player & AI timers
  const p = state.player;
  const a = state.ai;
  if (p.swingTimer > 0) p.swingTimer = Math.max(0, p.swingTimer - dt);
  if (p.swingRecovery > 0) p.swingRecovery = Math.max(0, p.swingRecovery - dt);
  if (p.lungeCooldown > 0) p.lungeCooldown = Math.max(0, p.lungeCooldown - dt);
  if (p.celebrateTimer > 0) p.celebrateTimer = Math.max(0, p.celebrateTimer - dt);
  if (a.swingTimer > 0) a.swingTimer = Math.max(0, a.swingTimer - dt);
  if (a.celebrateTimer > 0) a.celebrateTimer = Math.max(0, a.celebrateTimer - dt);

  if (state.crowdCheerTimer > 0) state.crowdCheerTimer = Math.max(0, state.crowdCheerTimer - dt);

  // Player jump vertical physics
  if (p.y > 0 || p.vy !== 0) {
    p.vy -= PLAYER_CFG.JUMP_GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y < 0) { p.y = 0; p.vy = 0; }
  }
  if (a.y > 0 || a.vy !== 0) {
    a.vy -= PLAYER_CFG.JUMP_GRAVITY * dt;
    a.y += a.vy * dt;
    if (a.y < 0) { a.y = 0; a.vy = 0; }
  }

  // Predict incoming shuttle contact point (for Semi-Auto Footwork & Diegetic Timing Ring!)
  const incoming = (state.mode === 'rally' && state.lastHitter !== 'player' && state.shuttle.vz > 0.1)
    ? predictContactPoint(state.shuttle, Math.max(1.2, Math.min(5.6, p.z)), 1.68)
    : null;

  // Player movement: Smooth Semi-Auto Footwork Assist + Full Manual Override (Thumbstick / WASD)
  if (state.mode === 'rally' || state.mode === 'serve') {
    if (p.lungeTimer > 0) {
      p.lungeTimer = Math.max(0, p.lungeTimer - dt);
      p.vx = p.lungeDirX * PLAYER_CFG.LUNGE_SPEED;
      p.vz = p.lungeDirZ * PLAYER_CFG.LUNGE_SPEED;
    } else {
      let mx = 0, mz = 0;
      if (keys.KeyA || keys.ArrowLeft) mx -= 1;
      if (keys.KeyD || keys.ArrowRight) mx += 1;
      if (keys.KeyW || keys.ArrowUp) mz -= 1;
      if (keys.KeyS || keys.ArrowDown) mz += 1;
      if (joy.active) { mx = joy.dx; mz = joy.dz; }
      const manualMag = Math.hypot(mx, mz);

      if (manualMag > 0.12) {
        const nm = Math.max(1, manualMag);
        const speed = state.mode === 'serve' ? 2.4 : PLAYER_CFG.MAX_MOVE_SPEED;
        p.vx += ((mx / nm) * speed - p.vx) * Math.min(1, dt * 15);
        p.vz += ((mz / nm) * speed - p.vz) * Math.min(1, dt * 15);
      } else if (state.settings.footworkMode === 'assist' && state.mode === 'rally') {
        // Smart athletic footwork assist guides you cleanly toward the strike window!
        let tx = 0;
        let tz = 3.55;
        if (incoming) {
          tx = Math.max(-BWF.SINGLES_HALF_W + 0.15, Math.min(BWF.SINGLES_HALF_W - 0.15, incoming.x));
          tz = Math.max(1.15, Math.min(BWF.HALF_L - 0.25, incoming.z + (incoming.isLanding ? 0.35 : 0.48)));
        }
        const dx = tx - p.x;
        const dz = tz - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.12) {
          const spd = Math.min(PLAYER_CFG.ASSIST_SPEED, d * 5.2);
          p.vx += ((dx / d) * spd - p.vx) * Math.min(1, dt * 11);
          p.vz += ((dz / d) * spd - p.vz) * Math.min(1, dt * 11);
        } else {
          p.vx *= 0.82;
          p.vz *= 0.82;
        }
      } else {
        p.vx *= 0.78;
        p.vz *= 0.78;
      }
    }

    p.x = Math.max(-BWF.DOUBLES_HALF_W - 0.5, Math.min(BWF.DOUBLES_HALF_W + 0.5, p.x + p.vx * dt));
    const minZ = state.mode === 'serve' ? 2.02 : 0.58;
    p.z = Math.max(minZ, Math.min(BWF.HALF_L + 0.65, p.z + p.vz * dt));

    if (state.matchType === 'pvp') {
      const now = performance.now();
      if (now - state.pvp.lastSyncTime > 48) {
        state.pvp.lastSyncTime = now;
        pvpClient.send({ type: 'pos', x: p.x, y: p.y, z: p.z });
      }
    }
  } else {
    p.vx = 0; p.vz = 0;
  }

  // PvP Remote Sync
  if (state.matchType === 'pvp' && (state.mode === 'rally' || state.mode === 'serve')) {
    const px = a.x, pz = a.z;
    a.x += (state.pvp.remoteTargetX - a.x) * Math.min(1, dt * 14);
    a.z += (state.pvp.remoteTargetZ - a.z) * Math.min(1, dt * 14);
    a.vx = (a.x - px) / Math.max(0.008, dt);
    a.vz = (a.z - pz) / Math.max(0.008, dt);
  }

  // Serve & Point transitions
  if (state.mode === 'serve') {
    positionShuttleForServe();
    if (state.server === 'ai' && state.matchType !== 'pvp') {
      a.serveTimer -= dt;
      if (a.serveTimer <= 0) executeServe('ai');
    }
  } else if (state.mode === 'point_over') {
    if (state.drill.active) {
      state.drill.nextFeedTimer -= dt;
      if (state.drill.nextFeedTimer <= 0 && state.drill.shotsCompleted < state.drill.goalShots) {
        feedDrillShuttle(state);
      }
    } else {
      state.pointTimer -= dt;
      if (state.pointTimer <= 0) {
        if (state.pendingChallenge) {
          const w = state.pendingChallenge.calledWinner;
          state.pendingChallenge = null;
          checkSetAndMatchOver(w);
        }
        if (state.mode !== 'match_over') setupServe();
      }
    }
  }

  // 240Hz Aerodynamic Shuttle Physics Substepping
  if (state.mode === 'rally' && state.shuttle.active) {
    const steps = Math.max(1, Math.ceil(dt / PHYSICS.SUBSTEP_DT));
    const subDt = dt / steps;
    for (let i = 0; i < steps; i++) {
      stepPhysicsSub(subDt);
      if (state.mode !== 'rally' || !state.shuttle.active) break;
    }

    // AI Opponent logic (skip in smash_def / target_zone drills unless net_duel!)
    const rival = getRival(state.selectedRivalId);
    if (state.matchType !== 'pvp' && (!state.drill.active || state.drill.id === 'net_duel') && state.mode === 'rally') {
      updateAiMovement(a, state.shuttle, p, rival, state.lastHitter, dt);
      if (state.lastHitter === 'player' && state.shuttle.z < -0.25 && state.shuttle.y < 3.1) {
        const d = Math.hypot(state.shuttle.x - a.x, state.shuttle.z - a.z);
        const reach = a.lungeTimer > 0 ? 1.85 : 1.56;
        if (d < reach && (state.shuttle.vy < 2.2 || state.shuttle.y < 2.4)) {
          const s = state.shuttle;
          const aiShot = chooseAiShot(a, s, p, rival, state.drill.id === 'net_duel');
          s.vx = aiShot.vx; s.vy = aiShot.vy; s.vz = aiShot.vz;
          s.spin = aiShot.spin; s.trailStyle = aiShot.type;
          s.hitNetCord = false; s.flightAge = 0; s.maxHeight = s.y;
          replay.startNewShotArc(s.x, s.y, s.z);
          a.swingType = aiShot.type; a.swingDur = aiShot.type === 'smash' ? 0.38 : 0.32; a.swingTimer = a.swingDur;
          state.lastHitter = 'ai';
          state.lastShotType = aiShot.type;
          state.lastSpeedKmh = aiShot.kmh;
          state.rallyCount++;
          if (state.rallyCount > state.stats.longestRally) state.stats.longestRally = state.rallyCount;
          if (aiShot.type === 'smash' || aiShot.type === 'kill') {
            fx.spawnShockwave(s.x, s.y, s.z, 0x93c5fd, camera);
            hud.showToast(`對手${aiShot.type === 'kill' ? '撲殺' : '跳殺'} ${aiShot.kmh} km/h`, '');
          }
          AudioEngine.playHit(aiShot.type, 'good', 27);
          hud.updateScoreboard(state, arenaWorld.getJumbotron());
        }
      }
    }

    replay.pushFrame(state);
  }

  // Diegetic First-Person Timing Ring
  const rCfg = getRacket(state.settings.racketId);
  const strikeNow = evaluateStrikeZone(p, state.shuttle, state.lastHitter, rCfg, state.settings.tension);
  const inTime = incoming ? incoming.t : 99;
  hud.updateReticle(strikeNow, inTime, state.mode === 'rally' && state.settings.camMode === 'first');

  // Update 3D visuals
  const isFP = state.settings.camMode === 'first' && state.mode !== 'menu' && state.mode !== 'match_over';
  playerModel.root.visible = !isFP;
  if (!isFP) playerModel.updatePose(p, state.shuttle, true, dt);
  aiModel.updatePose(a, state.shuttle, false, dt);
  fpRig.update(p, state, isFP, dt);
  fx.updateFx(dt, state, incoming, camera);
  arenaWorld.updateAmbient(dt, state.crowdCheerTimer / 1.8, state.shuttle);
}

// ============================================================
// 5. CAMERA DIRECTOR (FIRST-PERSON, REPLAY & HAWK-EYE LINE ZOOM)
// ============================================================
const camGoalPos = new THREE.Vector3(0, 4.8, 10.6);
const camGoalLook = new THREE.Vector3(0, 1.2, -1.2);
const camLookCur = new THREE.Vector3(0, 1.2, -1.2);
let camRoll = 0;

function updateCamera(dt) {
  state.camFovPunch *= Math.pow(0.015, dt);
  state.camShake = Math.max(0, state.camShake - dt * 0.28);

  let targetFov = state.settings.camMode === 'first' ? 74 : 46;
  let targetRoll = 0;

  if (state.mode === 'menu' || state.mode === 'match_over') {
    const t = performance.now() * 0.00022;
    camGoalPos.set(Math.sin(t) * 4.6, 3.8 + Math.cos(t * 0.8) * 0.5, 9.8);
    camGoalLook.set(0, 1.35, -1.8);
    targetFov = 52;
  } else if (state.mode === 'hawkeye' && state.pendingChallenge) {
    // Dramatic zoom right down onto the painted boundary line!
    const { x, z } = state.pendingChallenge;
    camGoalPos.set(x + (x >= 0 ? 1.55 : -1.55), 1.35, z + (z < 0 ? 1.95 : -1.95));
    camGoalLook.set(x, 0.06, z);
    targetFov = 40;
  } else if (state.mode === 'replay') {
    // Cinematic broadcast courtside angle tracking the shuttle & winner
    camGoalPos.set(4.8, 2.7, 3.4);
    camGoalLook.set(state.shuttle.x * 0.6, Math.max(0.8, state.shuttle.y * 0.8), state.shuttle.z * 0.6);
    targetFov = 48;
  } else if (state.settings.camMode === 'first') {
    const spd = Math.hypot(state.player.vx, state.player.vz);
    const bob = (spd > 0.35 && state.player.y <= 0.05 && state.player.lungeTimer <= 0)
      ? Math.abs(Math.sin(state.player.walkCycle)) * 0.028 : 0;
    const lungeDip = state.player.lungeTimer > 0 ? -0.22 : 0;
    const eyeY = state.player.y + PLAYER_CFG.EYE_HEIGHT + bob + lungeDip;

    camGoalPos.set(state.player.x, eyeY, state.player.z + 0.04);

    // Subtle stable gaze lead — NEVER violently yanks your camera or loses the court!
    const s = state.shuttle;
    const yawLead = s.active ? Math.max(-0.95, Math.min(0.95, (s.x - state.player.x) * 0.24)) : 0;
    const pitchLead = s.active
      ? Math.max(-0.18, Math.min(0.46, Math.atan2(s.y - eyeY, Math.max(2.2, state.player.z - s.z)) * 0.56))
      : -0.04;
    camGoalLook.set(state.player.x + yawLead, eyeY + Math.tan(pitchLead) * 7.8, state.player.z - 7.8);

    targetRoll = Math.max(-0.028, Math.min(0.028, -state.player.vx * 0.003));
    if (state.player.lungeTimer > 0) targetFov += 3.8;
    targetFov += state.camFovPunch;
  } else if (state.settings.camMode === 'dynamic') {
    camGoalPos.set(state.player.x * 0.42, 4.2, 10.6 + (state.player.z - 3.6) * 0.25);
    camGoalLook.set(state.shuttle.x * 0.25, 1.1, -1.6);
  } else {
    camGoalPos.set(0 + state.player.x * 0.14, 7.2, 12.6);
    camGoalLook.set(state.shuttle.x * 0.12, 0.7, -0.6);
  }

  if (Math.abs(camera.fov - targetFov) > 0.08) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10);
    camera.updateProjectionMatrix();
  }

  const posRate = state.mode === 'hawkeye' ? 5.2 : (state.settings.camMode === 'first' ? 18 : 6.0);
  camera.position.lerp(camGoalPos, Math.min(1, dt * posRate));
  camLookCur.lerp(camGoalLook, Math.min(1, dt * (state.settings.camMode === 'first' ? 10.5 : 5.8)));

  if (state.camShake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * state.camShake;
    camera.position.y += (Math.random() - 0.5) * state.camShake;
  }
  camera.lookAt(camLookCur);
  camRoll += (targetRoll - camRoll) * Math.min(1, dt * 10);
  if (state.settings.camMode === 'first' && state.mode !== 'hawkeye' && state.mode !== 'replay') {
    camera.rotation.z += camRoll;
  }
}

// ============================================================
// 6. MOBILE-FIRST INPUT (SWIPE-TO-SWING + LEFT THUMB + DESKTOP PARITY)
// ============================================================
const keys = {};
const joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dz: 0 };
const leftZone = document.getElementById('left-zone');
const rightZone = document.getElementById('right-zone');
const elJoy = document.getElementById('floating-joy');
const elKnob = document.getElementById('joy-knob');

leftZone.addEventListener('pointerdown', e => {
  e.preventDefault();
  AudioEngine.init(getArena(state.settings.arenaId));
  if (joy.active) return;
  joy.active = true; joy.id = e.pointerId;
  joy.ox = e.clientX; joy.oy = e.clientY;
  joy.dx = 0; joy.dz = 0;
  leftZone.setPointerCapture(e.pointerId);
  elJoy.style.left = `${joy.ox}px`;
  elJoy.style.top = `${joy.oy}px`;
  elKnob.style.transform = 'translate(-50%, -50%)';
  elJoy.classList.add('active');
});
leftZone.addEventListener('pointermove', e => {
  if (!joy.active || e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.ox;
  let dy = e.clientY - joy.oy;
  const dist = Math.hypot(dx, dy);
  const maxR = 44;
  if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
  joy.dx = dx / maxR; joy.dz = dy / maxR;
  elKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
});
function endJoy(e) {
  if (!joy.active || (e && e.pointerId !== joy.id)) return;
  joy.active = false; joy.id = null; joy.dx = 0; joy.dz = 0;
  elJoy.classList.remove('active');
}
leftZone.addEventListener('pointerup', endJoy);
leftZone.addEventListener('pointercancel', endJoy);

// Right-half SWIPE-TO-SWING gesture zone (works for touch AND desktop mouse drag!)
let swActive = false, swId = null, swStartX = 0, swStartY = 0, swStartT = 0, swLastX = 0, swLastY = 0;
rightZone.addEventListener('pointerdown', e => {
  if (e.button === 2) {
    e.preventDefault();
    triggerPlayerGesture({ dx: 0, dy: -0.5, speed: 0.3, kind: 'drop_btn' });
    return;
  }
  e.preventDefault();
  AudioEngine.init(getArena(state.settings.arenaId));
  swActive = true; swId = e.pointerId;
  swStartX = swLastX = e.clientX;
  swStartY = swLastY = e.clientY;
  swStartT = performance.now();
  rightZone.setPointerCapture(e.pointerId);
  hud.addSwipePoint(e.clientX, e.clientY);
});
rightZone.addEventListener('pointermove', e => {
  if (!swActive || e.pointerId !== swId) return;
  swLastX = e.clientX; swLastY = e.clientY;
  hud.addSwipePoint(e.clientX, e.clientY);
});
function endSwipe(e) {
  if (!swActive || (e && e.pointerId !== swId)) return;
  const dxPx = swLastX - swStartX;
  const dyPx = swStartY - swLastY; // positive = swipe UP toward opponent!
  const dist = Math.hypot(dxPx, dyPx);
  const dtSec = Math.max(0.05, (performance.now() - swStartT) / 1000);
  swActive = false; swId = null;

  if (dist < 18) {
    triggerPlayerGesture({ dx: 0, dy: 0.6, speed: 0.55, kind: 'tap' });
  } else {
    const dirX = dxPx / Math.max(1, dist);
    const dirY = dyPx / Math.max(1, dist);
    const speedNorm = Math.min(1.0, (dist / dtSec) / 980);
    triggerPlayerGesture({ dx: dirX * 1.15, dy: dirY, speed: speedNorm, kind: 'swipe' });
  }
}
rightZone.addEventListener('pointerup', endSwipe);
rightZone.addEventListener('pointercancel', endSwipe);
rightZone.addEventListener('contextmenu', e => e.preventDefault());

document.getElementById('btn-quick-drop').addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  triggerPlayerGesture({ dx: joy.active ? joy.dx * 0.85 : 0, dy: -0.45, speed: 0.30, kind: 'drop_btn' });
});
document.getElementById('btn-quick-smash').addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  triggerPlayerGesture({ dx: joy.active ? joy.dx * 0.9 : 0, dy: 0.85, speed: 0.94, kind: 'smash_btn' });
});

window.addEventListener('keydown', e => {
  if (document.activeElement?.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyV') { cycleCamera(); return; }
  if (e.code === 'Escape' && state.mode !== 'menu') { togglePause(); return; }
  if (e.code === 'Space') triggerPlayerGesture({ dx: (keys.KeyD ? 0.7 : (keys.KeyA ? -0.7 : 0)), dy: 0.9, speed: 0.95, kind: 'smash_btn' });
  else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    const mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const mz = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
    triggerPlayerLunge(mx, mz);
  } else if (e.code === 'KeyJ') triggerPlayerGesture({ dx: 0, dy: 0.85, speed: 0.55, kind: 'tap' });
  else if (e.code === 'KeyK') triggerPlayerGesture({ dx: 0, dy: -0.45, speed: 0.25, kind: 'drop_btn' });
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

// ============================================================
// 7. MENU, GEAR, ARENA THEME & SETTINGS WIRING
// ============================================================
function renderMenuCards() {
  // Rivals Grid
  const rg = document.getElementById('rival-grid');
  rg.innerHTML = '';
  RIVALS.forEach(r => {
    const won = state.career.defeatedRivals.includes(r.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sel-card${state.selectedRivalId === r.id ? ' active' : ''}`;
    btn.innerHTML = `
      <div class="sc-top">
        <span>${r.name} · ${r.code}</span>
        <span class="sc-badge${won ? ' won' : ''}">${won ? '已勝' : r.rating}</span>
      </div>
      <div class="sc-sub">${r.title} · ${r.style}</div>
    `;
    btn.addEventListener('click', () => {
      state.selectedRivalId = r.id;
      document.getElementById('rival-weakness').textContent = `弱點：${r.weakness}`;
      renderMenuCards();
    });
    rg.appendChild(btn);
  });

  // Drills Grid
  const dg = document.getElementById('drill-grid');
  dg.innerHTML = '';
  DRILLS.forEach(d => {
    const best = state.career.bestDrillScores[d.id] || 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sel-card${state.selectedDrillId === d.id ? ' active' : ''}`;
    btn.innerHTML = `
      <div class="sc-top"><span>${d.name}</span><span class="sc-badge">${best ? best + '分' : '新'}</span></div>
      <div class="sc-sub">${d.desc}</div>
    `;
    btn.addEventListener('click', () => { state.selectedDrillId = d.id; renderMenuCards(); });
    dg.appendChild(btn);
  });

  // Rackets Grid
  const kg = document.getElementById('racket-grid');
  kg.innerHTML = '';
  RACKETS.forEach(rk => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sel-card${state.settings.racketId === rk.id ? ' active' : ''}`;
    btn.innerHTML = `
      <div class="sc-top"><span>${rk.name}</span><span class="sc-badge">${rk.tag}</span></div>
      <div class="sc-sub">${rk.desc}</div>
    `;
    btn.addEventListener('click', () => {
      state.settings.racketId = rk.id;
      fpRig.applyAccent(rk.colorHex);
      sharedMats.stringMat.map.dispose();
      sharedMats.stringMat.map = createStringBedTexture(rk.stencilHex);
      sharedMats.stringMat.needsUpdate = true;
      saveProgress();
      renderMenuCards();
    });
    kg.appendChild(btn);
  });

  // Arenas Grid
  const ag = document.getElementById('arena-grid');
  ag.innerHTML = '';
  ARENAS.forEach(ar => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sel-card${state.settings.arenaId === ar.id ? ' active' : ''}`;
    btn.innerHTML = `
      <div class="sc-top"><span>${ar.name}</span><span class="sc-badge">${ar.badge}</span></div>
      <div class="sc-sub">${ar.subtitle}</div>
    `;
    btn.addEventListener('click', () => {
      state.settings.arenaId = ar.id;
      gfx.applyArenaLighting(ar);
      arenaWorld.applyArenaTheme(ar);
      AudioEngine.rebuildReverb(ar.reverbTail, ar.reverbWet);
      saveProgress();
      renderMenuCards();
    });
    ag.appendChild(btn);
  });
}

// Tabs
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-panel').forEach(p => p.style.display = 'none');
    document.getElementById(`tab-${target}`).style.display = 'block';
    if (target === 'pvp') refreshPvpLobby();
  });
});

// Points, Footwork, Quality, Tension, Landing Ring
document.querySelectorAll('#points-group .seg-btn').forEach(b => {
  b.classList.toggle('active', parseInt(b.dataset.pts, 10) === state.settings.targetPoints);
  b.addEventListener('click', () => {
    document.querySelectorAll('#points-group .seg-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    state.settings.targetPoints = parseInt(b.dataset.pts, 10);
    saveProgress();
  });
});
document.querySelectorAll('#footwork-group .seg-btn').forEach(b => {
  b.classList.toggle('active', b.dataset.fw === state.settings.footworkMode);
  b.addEventListener('click', () => {
    document.querySelectorAll('#footwork-group .seg-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    state.settings.footworkMode = b.dataset.fw;
    saveProgress();
  });
});
document.querySelectorAll('#quality-group .seg-btn').forEach(b => {
  b.classList.toggle('active', b.dataset.q === state.settings.quality);
  b.addEventListener('click', () => {
    document.querySelectorAll('#quality-group .seg-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    state.settings.quality = b.dataset.q;
    gfx.applyQuality(b.dataset.q);
    arenaWorld.applyQuality(b.dataset.q);
    saveProgress();
  });
});

const tensionSlider = document.getElementById('tension-slider');
const tensionVal = document.getElementById('tension-val');
tensionSlider.value = state.settings.tension;
tensionVal.textContent = `${state.settings.tension} lbs`;
tensionSlider.addEventListener('input', () => {
  state.settings.tension = parseInt(tensionSlider.value, 10);
  tensionVal.textContent = `${state.settings.tension} lbs`;
  saveProgress();
});

const btnToggleRing = document.getElementById('btn-toggle-ring');
btnToggleRing.classList.toggle('active', state.settings.landingRing);
btnToggleRing.textContent = state.settings.landingRing ? '開啟' : '關閉';
btnToggleRing.addEventListener('click', () => {
  state.settings.landingRing = !state.settings.landingRing;
  btnToggleRing.classList.toggle('active', state.settings.landingRing);
  btnToggleRing.textContent = state.settings.landingRing ? '開啟' : '關閉';
  saveProgress();
});

function cycleCamera() {
  const next = CAM_LIST[(CAM_LIST.indexOf(state.settings.camMode) + 1) % CAM_LIST.length];
  state.settings.camMode = next;
  elBtnCam.textContent = CAM_LABELS[next];
  hud.setGameplayVisible(state.mode !== 'menu' && state.mode !== 'match_over', next === 'first');
  saveProgress();
}
function togglePause() {
  if (state.mode === 'menu' || state.mode === 'match_over') return;
  if (state.matchType === 'pvp') { elMenuOverlay.classList.toggle('hidden'); return; }
  state.paused = !state.paused;
  elMenuOverlay.classList.toggle('hidden', !state.paused);
  hud.setGameplayVisible(!state.paused, state.settings.camMode === 'first');
}

elBtnCam.addEventListener('click', cycleCamera);
elBtnMute.addEventListener('click', () => {
  state.settings.muted = !state.settings.muted;
  AudioEngine.muted = state.settings.muted;
  elBtnMute.textContent = state.settings.muted ? '音效關' : '音效開';
  saveProgress();
});
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-start-match').addEventListener('click', () => { closePvp(); AudioEngine.init(getArena(state.settings.arenaId)); startMatch('career', 'player'); });
document.getElementById('btn-start-drill').addEventListener('click', () => { closePvp(); AudioEngine.init(getArena(state.settings.arenaId)); startDrillSession(state.selectedDrillId); });
elBtnResume.addEventListener('click', () => {
  state.paused = false;
  elMenuOverlay.classList.add('hidden');
  hud.setGameplayVisible(true, state.settings.camMode === 'first');
});
document.getElementById('btn-rematch').addEventListener('click', () => {
  if (state.matchType === 'drill') startDrillSession(state.drill.id);
  else if (state.matchType === 'pvp') { pvpClient.send({ type: 'rematch_req' }); startMatch('pvp', state.pvp.side === 1 ? 'player' : 'ai'); }
  else startMatch('career', 'player');
});
document.getElementById('btn-to-menu').addEventListener('click', () => {
  if (state.matchType === 'pvp') closePvp();
  showMenu();
});

// PvP Buttons
elBtnPvpQuick.addEventListener('click', () => {
  AudioEngine.init(getArena(state.settings.arenaId));
  state.settings.playerName = (elPvpName.value || 'PLAYER').trim().slice(0, 12);
  saveProgress();
  state.pvp.searching = true;
  elBtnPvpQuick.disabled = true; elBtnPvpRoom.disabled = true; elBtnPvpCancel.style.display = 'block';
  elPvpState.textContent = '連線中…';
  pvpClient.connect('quick', '', state.settings.playerName, state.settings.targetPoints);
});
elBtnPvpRoom.addEventListener('click', () => {
  let code = elPvpRoom.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) { code = 'BMT' + Math.floor(10 + Math.random() * 89); elPvpRoom.value = code; }
  state.settings.playerName = (elPvpName.value || 'PLAYER').trim().slice(0, 12);
  saveProgress();
  state.pvp.searching = true;
  elBtnPvpQuick.disabled = true; elBtnPvpRoom.disabled = true; elBtnPvpCancel.style.display = 'block';
  elPvpState.textContent = '開房中…';
  pvpClient.connect('room', code, state.settings.playerName, state.settings.targetPoints);
});
elBtnPvpCancel.addEventListener('click', closePvp);

// Resize & Main RAF Loop
window.addEventListener('resize', () => {
  const w = container.clientWidth || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;
  gfx.resize(w, h);
});

renderMenuCards();
hud.updateScoreboard(state, arenaWorld.getJumbotron());

let lastTs = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.036, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;
  stepFrame(dt);
  updateCamera(dt);
  gfx.render();
}
requestAnimationFrame(loop);

// Clean debug hook for automated browser inspection
window.__BMT_DEBUG__ = {
  state,
  startMatch: () => startMatch('career', 'player'),
  startDrill: id => startDrillSession(id || 'smash_def'),
  serveNow: () => { if (state.mode === 'serve') executeServe('player'); },
  setArena: id => {
    const ar = getArena(id);
    state.settings.arenaId = ar.id;
    gfx.applyArenaLighting(ar);
    arenaWorld.applyArenaTheme(ar);
    renderMenuCards();
  },
  demoSmash: () => {
    state.mode = 'rally';
    state.lastHitter = 'ai';
    state.shuttle.active = true;
    state.shuttle.x = state.player.x + 0.25;
    state.shuttle.y = 2.45;
    state.shuttle.z = state.player.z - 0.65;
    state.shuttle.vx = 0; state.shuttle.vy = -0.5; state.shuttle.vz = 4;
    triggerPlayerGesture({ dx: 0.45, dy: 0.9, speed: 0.98, kind: 'smash_btn' });
  },
  demoHawkEye: () => {
    state.mode = 'rally';
    state.shuttle.active = true;
    state.shuttle.x = BWF.SINGLES_HALF_W - 0.015;
    state.shuttle.z = -BWF.HALF_L + 0.025;
    state.shuttle.y = 0.036;
    state.challengesLeft = 2;
    replay.startNewShotArc(0, 2.4, 3.0);
    replay.pushFrame(state);
    const call = evaluateLineCall(state.shuttle.x, state.shuttle.z, true);
    concludePoint('player', '界內得分', false, true, call);
    startHawkEyeReview();
  },
  setCam: id => {
    state.settings.camMode = id;
    elBtnCam.textContent = CAM_LABELS[id];
    hud.setGameplayVisible(state.mode !== 'menu' && state.mode !== 'match_over', id === 'first');
  },
  showResult: () => showResultScreen(true, false)
};
