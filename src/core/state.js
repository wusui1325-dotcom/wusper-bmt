import { PLAYER_CFG } from '../config/constants.js';

const STORAGE_KEY = 'wusper_bmt_v2_save';

const defaultSettings = {
  arenaId: 'emerald',
  racketId: 'control',
  tension: 26,              // 22..32 lbs
  quality: 'high',          // ultra | high | smooth
  footworkMode: 'assist',   // assist | manual
  camMode: 'first',         // first | broadcast | dynamic
  landingRing: true,        // diegetic ground landing indicator
  muted: false,
  targetPoints: 11,
  playerName: 'PLAYER'
};

const defaultCareer = {
  defeatedRivals: [],       // rival IDs beaten
  bestDrillScores: {},      // drillId -> number
  totalWins: 0,
  totalMatches: 0,
  allTimePeakKmh: 0
};

function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { settings: { ...defaultSettings }, career: { ...defaultCareer } };
    const parsed = JSON.parse(raw);
    return {
      settings: { ...defaultSettings, ...(parsed.settings || {}) },
      career: {
        ...defaultCareer,
        ...(parsed.career || {}),
        defeatedRivals: Array.isArray(parsed.career?.defeatedRivals) ? parsed.career.defeatedRivals : [],
        bestDrillScores: parsed.career?.bestDrillScores || {}
      }
    };
  } catch {
    return { settings: { ...defaultSettings }, career: { ...defaultCareer } };
  }
}

const initial = loadSave();

export const state = {
  // Mode: 'menu' | 'serve' | 'rally' | 'point_over' | 'replay' | 'hawkeye' | 'match_over'
  mode: 'menu',
  matchType: 'quick',       // 'quick' | 'career' | 'drill' | 'pvp'
  paused: false,
  selectedRivalId: 'kai',
  selectedDrillId: 'smash_def',
  opponentName: '林啟揚',

  settings: initial.settings,
  career: initial.career,

  server: 'player',
  score: { player: 0, ai: 0 },
  sets: { player: 0, ai: 0 },
  rallyCount: 0,
  lastHitter: null,
  lastShotType: 'clear',
  lastSpeedKmh: 0,
  lastTimingGrade: 'good',  // 'perfect' | 'good' | 'early' | 'late' | 'stretched'
  pointTimer: 0,
  crowdCheerTimer: 0,
  hitstopTimer: 0,
  slowMoTimer: 0,
  slowMoScale: 1.0,
  camShake: 0,
  camFovPunch: 0,

  // Hawk-Eye close-call challenge state
  challengesLeft: PLAYER_CFG.HAWKEYE_MAX_CHALLENGES,
  pendingChallenge: null,   // { actualWinner, calledWinner, x, z, lineDistMm, lineLabel, isOut, wasWrongCall, pointSnapshot }
  hawkEyeTimer: 0,

  // Drill runtime state
  drill: {
    active: false,
    id: 'smash_def',
    shotsCompleted: 0,
    goalShots: 12,
    score: 0,
    combo: 0,
    bestCombo: 0,
    timer: 0,
    nextFeedTimer: 0.9,
    targetX: 0,
    targetZ: -3.5,
    targetR: 1.05
  },

  // Current match telemetry & heatmap history
  stats: {
    peakSpeed: 0,
    longestRally: 0,
    smashes: 0,
    perfects: 0,
    winners: 0,
    netCordLucky: 0,
    shots: []               // { x, z, kmh, type, winner, byPlayer }
  },

  // Live shuttlecock state
  shuttle: {
    x: 0.16, y: 1.25, z: 3.1,
    vx: 0, vy: 0, vz: 0,
    active: false,
    spin: 0,
    wobble: 0,
    trailStyle: 'clear',
    lastCrossZ: 0,
    hitNetCord: false,
    maxHeight: 0,
    flightAge: 0
  },

  // Player kinematic & animation state
  player: {
    x: 1.15, y: 0, z: 3.25,
    vx: 0, vy: 0, vz: 0,
    lungeTimer: 0, lungeCooldown: 0, lungeDirX: 0, lungeDirZ: 0,
    swingTimer: 0, swingDur: 0.34, swingType: 'clear', swingHand: 'forehand',
    swingRecovery: 0,
    hitImpactVib: 0,
    celebrateTimer: 0,
    walkCycle: 0,
    bufferedSwing: null,    // { swipe, expires }
    isCharging: false
  },

  // Opponent / AI kinematic & animation state
  ai: {
    x: -1.15, y: 0, z: -3.9,
    vx: 0, vy: 0, vz: 0,
    lungeTimer: 0, lungeCooldown: 0, lungeDirX: 0, lungeDirZ: 0,
    swingTimer: 0, swingDur: 0.34, swingType: 'clear', swingHand: 'forehand',
    hitImpactVib: 0,
    celebrateTimer: 0,
    walkCycle: 0,
    serveTimer: 0,
    reactTimer: 0,
    targetX: 0, targetZ: -3.9,
    decidedShot: null
  },

  // Online PvP runtime
  pvp: {
    ws: null,
    side: 0,
    roomId: '',
    searching: false,
    remoteTargetX: 0,
    remoteTargetY: 0,
    remoteTargetZ: -3.9,
    lastSyncTime: 0
  }
};

export function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      settings: state.settings,
      career: state.career
    }));
  } catch {
    // Storage unavailable (private mode, etc.)
  }
}

export function resetMatchStats() {
  state.stats = {
    peakSpeed: 0,
    longestRally: 0,
    smashes: 0,
    perfects: 0,
    winners: 0,
    netCordLucky: 0,
    shots: []
  };
  state.challengesLeft = PLAYER_CFG.HAWKEYE_MAX_CHALLENGES;
  state.pendingChallenge = null;
}

export function recordShotLand(x, z, kmh, type, winner, byPlayer) {
  if (state.stats.shots.length > 220) state.stats.shots.shift();
  state.stats.shots.push({ x, z, kmh, type, winner, byPlayer });
}
