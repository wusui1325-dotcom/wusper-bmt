import { BWF, PHYSICS } from '../config/constants.js';
import { solveArcWithClearance, simulateTrajectory } from '../physics/shuttlePhysics.js';

export function updateAiMovement(ai, s, player, rivalCfg, lastHitter, dt) {
  const cfg = rivalCfg.ai;
  if (ai.lungeCooldown > 0) ai.lungeCooldown = Math.max(0, ai.lungeCooldown - dt);

  if (lastHitter === 'player' && s.vz < -0.1) {
    ai.reactTimer -= dt;
    if (ai.reactTimer <= 0) {
      const sim = simulateTrajectory(s.x, s.y, s.z, s.vx, s.vy, s.vz, s.spin || 0, 0);
      ai.targetX = Math.max(-BWF.SINGLES_HALF_W - 0.1, Math.min(BWF.SINGLES_HALF_W + 0.1, sim.x));
      ai.targetZ = Math.max(-BWF.HALF_L + 0.25, Math.min(-0.68, sim.z));

      const dist = Math.hypot(ai.targetX - ai.x, ai.targetZ - ai.z);
      if (dist > 2.35 && sim.t < 0.72 && ai.lungeCooldown <= 0 && Math.random() < cfg.lungeChance) {
        ai.lungeDirX = (ai.targetX - ai.x) / dist;
        ai.lungeDirZ = (ai.targetZ - ai.z) / dist;
        ai.lungeTimer = 0.22;
        ai.lungeCooldown = 1.45;
      }
    }
  } else {
    // Authentic recovery to center T-zone shading slightly toward player's position
    ai.targetX = player.x * 0.20;
    ai.targetZ = -3.75;
  }

  if (ai.lungeTimer > 0) {
    ai.lungeTimer = Math.max(0, ai.lungeTimer - dt);
    ai.vx = ai.lungeDirX * (cfg.speed * 1.65);
    ai.vz = ai.lungeDirZ * (cfg.speed * 1.65);
    ai.x += ai.vx * dt;
    ai.z += ai.vz * dt;
  } else {
    const dx = ai.targetX - ai.x;
    const dz = ai.targetZ - ai.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.08) {
      const step = Math.min(d, cfg.speed * dt);
      ai.vx = (dx / d) * (step / Math.max(0.001, dt));
      ai.vz = (dz / d) * (step / Math.max(0.001, dt));
      ai.x += (dx / d) * step;
      ai.z += (dz / d) * step;
    } else {
      ai.vx *= 0.7;
      ai.vz *= 0.7;
    }
  }

  ai.x = Math.max(-BWF.DOUBLES_HALF_W - 0.45, Math.min(BWF.DOUBLES_HALF_W + 0.45, ai.x));
  ai.z = Math.max(-BWF.HALF_L - 0.55, Math.min(-0.62, ai.z));
}

export function chooseAiShot(ai, s, player, rivalCfg, isNetDuel = false) {
  const cfg = rivalCfg.ai;
  const playerDeep = player.z > 4.6;
  const playerNet = player.z < 2.5;
  const roll = Math.random();

  let type = 'clear';
  if (isNetDuel) {
    type = Math.random() < 0.72 ? 'net' : 'drop';
  } else if (s.y > 1.78 && s.z > -5.2 && roll < cfg.smashRate) {
    type = s.z > -2.3 ? 'kill' : 'smash';
  } else if (playerDeep && roll < cfg.dropRate + 0.32) {
    type = s.z > -2.6 ? 'net' : 'drop';
  } else if (playerNet && roll < cfg.deception + 0.35) {
    type = Math.random() < 0.58 ? 'flick' : 'lift';
  } else if (s.y >= 1.28 && s.y <= 1.92 && Math.random() < cfg.driveRate) {
    type = 'drive';
  } else if (s.z > -2.3 && Math.random() < cfg.netRate + 0.25) {
    type = Math.random() < 0.62 ? 'net' : 'lift';
  } else {
    type = Math.random() < 0.42 ? 'drop' : 'clear';
  }

  // Target open half of player's court, occasionally challenging lines (creates thrilling Hawk-Eye moments!)
  const openSide = player.x >= 0 ? -1 : 1;
  let tx = openSide * (1.55 + Math.random() * 0.92);
  if (Math.random() < cfg.aimSpread) tx = (Math.random() - 0.5) * 4.2;

  // Natural unforced error margin on tight shots
  const makeTightRisk = Math.random() < cfg.errorRate;
  if (makeTightRisk) {
    tx = (Math.random() > 0.5 ? 1 : -1) * (BWF.SINGLES_HALF_W + 0.08 + Math.random() * 0.22);
  } else {
    tx = Math.max(-BWF.SINGLES_HALF_W + 0.14, Math.min(BWF.SINGLES_HALF_W - 0.14, tx));
  }

  let tz, flightTime, minClearance, spin = 0;
  switch (type) {
    case 'kill':
      tz = 1.9 + Math.random() * 1.4;
      flightTime = 0.38;
      minClearance = 0.10;
      break;
    case 'smash':
      tz = 2.6 + Math.random() * 2.2;
      flightTime = 0.52 + (1 - cfg.smashRate) * 0.10;
      minClearance = 0.15;
      ai.vy = 4.0;
      break;
    case 'drive':
      tz = 4.3 + Math.random() * 1.5;
      flightTime = 0.66;
      minClearance = 0.18;
      break;
    case 'flick':
      tz = 5.4 + Math.random() * 0.9;
      flightTime = 0.78;
      minClearance = 0.45;
      break;
    case 'net':
      tz = 0.75 + Math.random() * 0.55;
      flightTime = 0.72;
      minClearance = 0.11;
      spin = 20;
      break;
    case 'drop':
      tz = 1.55 + Math.random() * 1.15;
      flightTime = 0.84;
      minClearance = 0.17;
      spin = 10;
      break;
    case 'lift':
      tz = 5.7 + Math.random() * 0.78;
      flightTime = 1.52;
      minClearance = 1.45;
      break;
    default:
      tz = 5.3 + Math.random() * 1.05;
      flightTime = 1.38;
      minClearance = 1.15;
      break;
  }

  // Allow occasional dramatic baseline close call!
  if (makeTightRisk && (type === 'clear' || type === 'lift')) {
    tz = BWF.HALF_L + 0.06 + Math.random() * 0.24;
  }

  const vel = solveArcWithClearance(s.x, s.y, s.z, tx, tz, flightTime, minClearance, spin);
  const rawSpd = Math.hypot(vel.vx, vel.vy, vel.vz);
  const kmh = Math.round(rawSpd * 3.6 * (PHYSICS.RADAR_SCALE[type] || 2.0));

  return { type, vx: vel.vx, vy: vel.vy, vz: vel.vz, spin, kmh };
}
