import { BWF, PLAYER_CFG, PHYSICS } from '../config/constants.js';
import { solveArcWithClearance, solveBallisticVelocity, simulateTrajectory } from './shuttlePhysics.js';

/**
 * Evaluate whether the shuttle is inside the player's biomechanical 3D strike envelope.
 * Smooth continuous quality grading — NO artificial spam lockout punishment!
 */
export function evaluateStrikeZone(player, s, lastHitter, racketCfg, tension) {
  if (!s.active || lastHitter === 'player' || s.z < -0.10) {
    return { inRange: false, grade: 'none', score: 0, dist: 99, hand: 'forehand', heightBand: 'mid' };
  }

  // Tension trades sweet-spot forgiveness for razor accuracy/ping
  // 22 lbs -> +10% bigger sweet spot, 32 lbs -> -10% tighter sweet spot
  const tensionForgive = 1.0 + (26 - tension) * 0.018;
  const sweetScale = (racketCfg.sweetSpotMult || 1.0) * tensionForgive;

  const isLunge = player.lungeTimer > 0;
  const lungeBoost = isLunge ? 0.42 : 0;

  const dx = s.x - player.x;
  const dz = s.z - (player.z + PLAYER_CFG.STRIKE_Z_OFFSET);

  const reachX = (PLAYER_CFG.STRIKE_MAX_X + lungeBoost) * (0.94 + sweetScale * 0.06);
  const reachZ = dz <= 0
    ? (PLAYER_CFG.STRIKE_MAX_Z_FRONT + lungeBoost)
    : (PLAYER_CFG.STRIKE_MAX_Z_BACK + lungeBoost * 0.6);

  const normDist = Math.hypot(dx / reachX, dz / reachZ);
  const maxY = PLAYER_CFG.STRIKE_MAX_Y + player.y + (isLunge ? 0.15 : 0);
  const inHeight = s.y >= PLAYER_CFG.STRIKE_MIN_Y && s.y <= maxY;
  const hand = dx < -0.18 ? 'backhand' : 'forehand';

  let heightBand = 'mid';
  if (s.y >= 1.88) heightBand = 'overhead';
  else if (s.y < 1.12) heightBand = 'low';

  if (normDist <= 1.0 && inHeight) {
    const sweetThreshold = 0.50 * sweetScale;
    let grade = 'good';
    let score = 0.82;
    if (normDist <= sweetThreshold && s.y >= 0.45) {
      grade = 'perfect';
      score = 1.0;
    } else if (normDist >= 0.82) {
      grade = 'stretched';
      score = 0.58;
    } else if (dz > 0.35) {
      grade = 'late';
      score = 0.72;
    }
    return { inRange: true, grade, score, dist: normDist, hand, heightBand };
  }

  return { inRange: false, grade: 'none', score: 0, dist: normDist, hand, heightBand };
}

/**
 * Resolve a player's swipe/tap/mouse gesture into an authentic badminton shot
 * driven by: shuttle height + net distance + swipe direction + swipe speed + timing!
 */
export function resolveSwipeShot(swipe, strikeInfo, player, s, racketCfg, tension) {
  // swipe: { dx, dy, speed (px/s normalized 0..1), kind: 'swipe'|'tap'|'drop_btn'|'smash_btn' }
  const h = s.y;
  const nearNet = s.z < 2.65;
  const deepCourt = s.z > 4.6;
  const dirX = Math.max(-1, Math.min(1, swipe.dx || 0));   // -1 left, +1 right
  const dirY = Math.max(-1, Math.min(1, swipe.dy || 0));   // +1 up (forward), -1 down
  const power = Math.max(0.15, Math.min(1.0, swipe.speed ?? 0.55));
  const isPerfect = strikeInfo.grade === 'perfect';
  const isStretched = strikeInfo.grade === 'stretched';

  // Determine natural shot type from swipe + height + court depth
  let type = 'clear';
  if (swipe.kind === 'drop_btn') {
    type = nearNet && h < 1.85 ? 'net' : 'drop';
  } else if (swipe.kind === 'smash_btn') {
    type = h >= 1.55 ? (nearNet ? 'kill' : 'smash') : (nearNet && h < 1.05 ? 'lift' : 'drive');
  } else if (swipe.kind === 'tap') {
    // One-tap smart return: always intuitive and playable!
    if (h >= 2.05 && s.z < 4.5) type = 'smash';
    else if (nearNet && h < 1.2) type = 'net';
    else if (h >= 1.35 && h < 1.95 && !deepCourt) type = 'drive';
    else type = 'clear';
  } else {
    // Tactile Swipe-to-Swing!
    const mostlyHorizontal = Math.abs(dirX) > Math.abs(dirY) * 1.45 && Math.abs(dirY) < 0.35;
    if (dirY < -0.22 || (power < 0.30 && !deepCourt)) {
      // Gentle or downward cut -> slice drop or tumbling hairpin net shot!
      type = nearNet && h < 1.75 ? 'net' : 'drop';
    } else if (h >= 1.82 && power >= 0.56 && !deepCourt) {
      // High contact + energetic flick -> KILL at net or JUMP SMASH!
      type = nearNet ? 'kill' : 'smash';
    } else if (h >= 1.88 && power >= 0.72 && deepCourt) {
      type = 'smash';
    } else if (mostlyHorizontal && h >= 1.05 && h < 2.05) {
      // Crisp sideways rip -> blistering FLAT DRIVE!
      type = 'drive';
    } else if (nearNet && h < 1.22) {
      type = power > 0.58 ? 'lift' : 'net';
    } else if (nearNet && power > 0.72 && h >= 1.22) {
      type = 'flick';
    } else if (h < 1.15) {
      type = power > 0.38 ? 'lift' : 'net';
    } else if (power >= 0.76 && h >= 1.35 && !deepCourt) {
      type = 'drive';
    } else {
      type = 'clear';
    }
  }

  // Convert swipe horizontal direction into exact target X across the opponent's singles court
  const tensionPrecision = 1.0 - (tension - 22) * 0.045; // 32 lbs = tighter spread
  const baseSpread = (isPerfect ? 0.14 : (isStretched ? 0.58 : 0.32)) * tensionPrecision;
  const aimSpreadX = (Math.random() - 0.5) * baseSpread;

  // Center-relative aim so straight swipe goes straight, angled swipe paints the sidelines!
  let targetX;
  if (Math.abs(dirX) < 0.12 && swipe.kind === 'tap') {
    // Smart gentle cross/open placement on simple taps
    targetX = s.x * -0.35 + aimSpreadX;
  } else {
    targetX = dirX * (BWF.SINGLES_HALF_W - 0.12) + aimSpreadX;
  }
  // Keep slightly tighter inside lines on control/perfect shots, allow riskier paint-the-line smashes
  const maxSafeX = (type === 'smash' || type === 'kill' || isStretched) ? BWF.SINGLES_HALF_W + 0.18 : BWF.SINGLES_HALF_W - 0.08;
  targetX = Math.max(-maxSafeX, Math.min(maxSafeX, targetX));

  // Racket & sweet-spot power modifiers
  const rPower = racketCfg.powerMult || 1.0;
  const timingPower = isPerfect ? 1.08 : (isStretched ? 0.86 : 0.98);
  const totalPower = rPower * timingPower * (0.94 + power * 0.10);

  let targetZ, flightTime, minClearance, spin = 0;

  switch (type) {
    case 'kill':
      targetZ = -2.25 - (1 - power) * 1.1;
      flightTime = Math.max(0.24, 0.30 / totalPower);
      minClearance = 0.05;
      break;
    case 'smash':
      targetZ = -3.1 - (1 - Math.max(0, Math.min(1, dirY))) * 1.9 + (Math.random() - 0.5) * 0.45;
      flightTime = Math.max(0.32, 0.38 / totalPower);
      minClearance = isStretched ? 0.18 : 0.07;
      break;
    case 'drive':
      targetZ = -4.5 - power * 1.5 + (Math.random() - 0.5) * 0.4;
      flightTime = Math.max(0.42, 0.52 / totalPower);
      minClearance = 0.10;
      break;
    case 'flick':
      targetZ = -5.7 - Math.random() * 0.75;
      flightTime = 0.68 / (0.95 + totalPower * 0.05);
      minClearance = 0.40;
      break;
    case 'net':
      targetZ = -0.66 - Math.random() * 0.46;
      flightTime = 0.52;
      minClearance = 0.05;
      spin = 26 * (racketCfg.spinBonus || 1.0);
      break;
    case 'drop':
      targetZ = -1.65 - Math.random() * 1.0;
      flightTime = h > 1.85 ? 0.74 : 0.70;
      minClearance = 0.11;
      spin = 14 * (racketCfg.spinBonus || 1.0);
      break;
    case 'lift':
      targetZ = -5.85 - Math.random() * 0.68;
      flightTime = 1.66;
      minClearance = 1.65;
      break;
    default: // clear
      targetZ = -5.55 - Math.random() * 0.90;
      flightTime = 1.54 / (0.95 + (totalPower - 1) * 0.3);
      minClearance = 1.35;
      break;
  }

  // Slight natural risk on extreme stretched lunge smashes (can clip net or sail slightly wide)
  let vel;
  if (type === 'smash' && h < 1.85) {
    // Smashing too low risks skimming/clipping the net truthfully!
    vel = solveBallisticVelocity(s.x, s.y, s.z, targetX, targetZ, flightTime * 1.04, spin);
  } else {
    vel = solveArcWithClearance(s.x, s.y, s.z, targetX, targetZ, flightTime, minClearance, spin);
  }

  // Compute realistic BWF radar gun exit speed display
  const rawSpd = Math.hypot(vel.vx, vel.vy, vel.vz);
  const scale = PHYSICS.RADAR_SCALE[type] || 2.0;
  const kmh = Math.min(418, Math.round(rawSpd * 3.6 * scale * (isPerfect ? 1.06 : 1.0) * (rPower > 1 ? rPower : 1)));

  // Pre-compute landing info (optional telemetry)
  const sim = simulateTrajectory(s.x, s.y, s.z, vel.vx, vel.vy, vel.vz, spin, 0);

  return {
    type,
    vx: vel.vx,
    vy: vel.vy,
    vz: vel.vz,
    spin,
    kmh,
    targetX,
    targetZ,
    predictedX: sim.x,
    predictedZ: sim.z,
    jumpVy: (type === 'smash' && !isStretched && h >= 1.85) ? 4.4 : 0
  };
}
