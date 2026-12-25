import { BWF } from '../config/constants.js';
import { getDrill } from '../config/content.js';
import { solveArcWithClearance } from '../physics/shuttlePhysics.js';

const CORNER_TARGETS = [
  { x: -1.85, z: -5.45 },
  { x:  1.85, z: -5.45 },
  { x: -1.78, z: -1.35 },
  { x:  1.78, z: -1.35 }
];

export function initDrill(state, drillId) {
  const cfg = getDrill(drillId);
  const d = state.drill;
  d.active = true;
  d.id = cfg.id;
  d.shotsCompleted = 0;
  d.goalShots = cfg.goalShots;
  d.score = 0;
  d.combo = 0;
  d.bestCombo = 0;
  d.nextFeedTimer = 0.75;
  pickNextTarget(d);
}

export function pickNextTarget(d) {
  if (d.id === 'target_zone') {
    const pick = CORNER_TARGETS[Math.floor(Math.random() * CORNER_TARGETS.length)];
    d.targetX = pick.x;
    d.targetZ = pick.z;
    d.targetR = 1.05;
  } else if (d.id === 'net_duel') {
    d.targetX = (Math.random() - 0.5) * 3.0;
    d.targetZ = -0.92 - Math.random() * 0.55;
    d.targetR = 0.92;
  } else {
    // Smash defense: aim defensive block/lift safely past the service line
    d.targetX = (Math.random() > 0.5 ? 1 : -1) * 1.4;
    d.targetZ = -4.2;
    d.targetR = 1.45;
  }
}

export function feedDrillShuttle(state) {
  const d = state.drill;
  const s = state.shuttle;
  const ai = state.ai;

  let fx = (Math.random() - 0.5) * 2.2;
  let fy = 2.4;
  let fz = -3.8;
  let tx = (Math.random() - 0.5) * 3.4;
  let tz = 3.2;
  let flight = 0.56;
  let clear = 0.14;
  let style = 'smash';
  let spin = 0;

  if (d.id === 'smash_def') {
    fx = (Math.random() - 0.5) * 3.2;
    fy = 2.65;
    fz = -3.2;
    tx = (Math.random() - 0.5) * 3.5;
    tz = 3.6 + Math.random() * 1.3;
    flight = 0.54 + Math.random() * 0.08;
    clear = 0.12;
    style = 'smash';
  } else if (d.id === 'target_zone') {
    fx = (Math.random() - 0.5) * 2.0;
    fy = 1.65;
    fz = -4.4;
    tx = (Math.random() - 0.5) * 2.8;
    tz = 3.1 + Math.random() * 1.5;
    flight = 1.25;
    clear = 1.05;
    style = 'clear';
  } else if (d.id === 'net_duel') {
    fx = (Math.random() - 0.5) * 2.8;
    fy = 1.48;
    fz = -0.95;
    tx = fx + (Math.random() - 0.5) * 1.2;
    tx = Math.max(-BWF.SINGLES_HALF_W + 0.3, Math.min(BWF.SINGLES_HALF_W - 0.3, tx));
    tz = 1.15 + Math.random() * 0.55;
    flight = 0.72;
    clear = 0.10;
    style = 'net';
    spin = 20;
  }

  ai.x = fx; ai.z = fz; ai.y = style === 'smash' ? 0.5 : 0;
  ai.swingType = style; ai.swingDur = 0.34; ai.swingTimer = 0.34;

  const vel = solveArcWithClearance(fx, fy, fz, tx, tz, flight, clear, spin);
  s.x = fx; s.y = fy; s.z = fz;
  s.vx = vel.vx; s.vy = vel.vy; s.vz = vel.vz;
  s.spin = spin; s.trailStyle = style; s.active = true;
  s.hitNetCord = false; s.flightAge = 0; s.maxHeight = fy;
  state.lastHitter = 'ai';
  state.mode = 'rally';
}

export function evaluateDrillLanding(state, x, z, hitByPlayer) {
  const d = state.drill;
  d.shotsCompleted++;
  if (!hitByPlayer || z >= 0) {
    d.combo = 0;
    return { hitTarget: false, points: 0 };
  }
  const dist = Math.hypot(x - d.targetX, z - d.targetZ);
  const inBounds = Math.abs(x) <= BWF.SINGLES_HALF_W + 0.05 && z >= -BWF.HALF_L - 0.05;
  if (dist <= d.targetR + 0.15) {
    d.combo++;
    if (d.combo > d.bestCombo) d.bestCombo = d.combo;
    const pts = 100 + (d.combo - 1) * 35 + (dist < d.targetR * 0.45 ? 50 : 0);
    d.score += pts;
    pickNextTarget(d);
    return { hitTarget: true, points: pts, bullseye: dist < d.targetR * 0.45 };
  }
  if (inBounds) {
    d.combo = 1;
    d.score += 40;
    return { hitTarget: false, points: 40, bullseye: false };
  }
  d.combo = 0;
  return { hitTarget: false, points: 0, bullseye: false };
}
