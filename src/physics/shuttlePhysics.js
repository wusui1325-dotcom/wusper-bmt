import { BWF, PHYSICS, netHeightAt } from '../config/constants.js';

/**
 * Real aerodynamic quadratic drag acceleration for a goose-feather shuttlecock.
 * Gives badminton's unmistakable signature: blistering initial exit velocity
 * followed by steep exponential deceleration and near-vertical parachute drop.
 */
export function computeDragAccel(vx, vy, vz, spin) {
  const spd = Math.hypot(vx, vy, vz);
  const k = PHYSICS.DRAG_COEFF + Math.min(0.035, Math.abs(spin || 0) * 0.0012);
  // Subtle low-speed linear floor so feather skirt stabilizes around terminal speed
  return k * Math.max(spd, 2.2);
}

/**
 * Advance a shuttle state object by dt seconds using symplectic Euler at 240Hz.
 */
export function integrateShuttleStep(s, dt) {
  const drag = computeDragAccel(s.vx, s.vy, s.vz, s.spin);
  const ax = -s.vx * drag;
  const az = -s.vz * drag;
  let ay = -PHYSICS.GRAVITY - s.vy * drag;

  // Tumbling net-spin slice causes subtle late nose-drop right after crossing the tape
  if (s.spin > 4 && s.flightAge < 0.85) {
    ay -= Math.min(2.6, s.spin * 0.055);
  }

  s.vx += ax * dt;
  s.vy += ay * dt;
  s.vz += az * dt;

  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  s.flightAge = (s.flightAge || 0) + dt;
  if (s.y > (s.maxHeight || 0)) s.maxHeight = s.y;
}

/**
 * Simulate full trajectory from initial conditions and return landing spot,
 * net crossing height/x, and sampled trajectory points (for Hawk-Eye / AI reads).
 */
export function simulateTrajectory(x0, y0, z0, vx0, vy0, vz0, spin = 0, sampleEvery = 0) {
  const sim = { x: x0, y: y0, z: z0, vx: vx0, vy: vy0, vz: vz0, spin, flightAge: 0, maxHeight: y0 };
  const dt = 0.01;
  let yAtNet = null;
  let xAtNet = 0;
  let tAtNet = null;
  const points = sampleEvery > 0 ? [{ x: x0, y: y0, z: z0, t: 0 }] : null;
  const maxSteps = Math.ceil(PHYSICS.MAX_FLIGHT_TIME / dt);

  for (let i = 1; i <= maxSteps; i++) {
    const prevZ = sim.z;
    const prevY = sim.y;
    const prevX = sim.x;
    integrateShuttleStep(sim, dt);

    if (yAtNet === null && ((prevZ > 0 && sim.z <= 0) || (prevZ < 0 && sim.z >= 0))) {
      const f = Math.abs(prevZ) / Math.max(0.0001, Math.abs(prevZ - sim.z));
      yAtNet = prevY + (sim.y - prevY) * f;
      xAtNet = prevX + (sim.x - prevX) * f;
      tAtNet = (i - 1 + f) * dt;
    }

    if (sampleEvery > 0 && i % sampleEvery === 0) {
      points.push({ x: sim.x, y: sim.y, z: sim.z, t: i * dt });
    }

    if (sim.y <= BWF.FLOOR_Y) {
      if (sampleEvery > 0) points.push({ x: sim.x, y: BWF.FLOOR_Y, z: sim.z, t: i * dt });
      return {
        x: sim.x,
        z: sim.z,
        t: i * dt,
        yAtNet,
        xAtNet,
        tAtNet,
        maxHeight: sim.maxHeight,
        points
      };
    }
  }

  return { x: sim.x, z: sim.z, t: PHYSICS.MAX_FLIGHT_TIME, yAtNet, xAtNet, tAtNet, maxHeight: sim.maxHeight, points };
}

/**
 * Predict when the incoming shuttle will cross the player's optimal contact plane.
 * Used both for the diegetic timing ring and the subtle input buffer.
 */
export function predictContactPoint(s, playerZ, targetY = 1.65) {
  if (!s.active || s.vz <= 0.1) return null;
  const sim = { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, spin: s.spin || 0, flightAge: 0, maxHeight: s.y };
  const dt = 0.012;
  let best = null;
  for (let i = 1; i <= 220; i++) {
    const prevZ = sim.z;
    integrateShuttleStep(sim, dt);
    if (sim.y <= BWF.FLOOR_Y) {
      if (!best) best = { x: sim.x, y: BWF.FLOOR_Y, z: sim.z, t: i * dt, isLanding: true };
      break;
    }
    if (prevZ <= playerZ && sim.z >= playerZ) {
      const f = (playerZ - prevZ) / Math.max(0.0001, sim.z - prevZ);
      const cy = sim.y;
      best = {
        x: sim.x,
        y: Math.max(0.15, cy),
        z: playerZ,
        t: (i - 1 + f) * dt,
        isLanding: false
      };
      break;
    }
    if (!best && sim.z > 0.3 && Math.abs(sim.y - targetY) < 0.18 && sim.vy < 0) {
      best = { x: sim.x, y: sim.y, z: sim.z, t: i * dt, isLanding: false };
    }
  }
  return best;
}

/**
 * Solve ballistic initial velocity from (x0,y0,z0) to reach (tx,tz) in approx flightTime,
 * respecting real quadratic drag. Unlike the old game, this does NOT force fake net
 * clearance unconditionally — if you attempt a bad steep smash from too low, it CAN clip the net!
 */
export function solveBallisticVelocity(x0, y0, z0, tx, tz, flightTime, spin = 0) {
  // Analytic quadratic-drag approximation seed for snappy convergence
  const t = Math.max(0.24, flightTime);
  const effDrag = 1.05;
  const expFactor = (1 - Math.exp(-effDrag * t)) / effDrag;

  let vx = (tx - x0) / Math.max(0.1, expFactor);
  let vz = (tz - z0) / Math.max(0.1, expFactor);
  let vy = (BWF.FLOOR_Y - y0 + (PHYSICS.GRAVITY / effDrag) * (t - expFactor)) / Math.max(0.1, expFactor);

  // Refine with real 100Hz quadratic drag simulator
  for (let iter = 0; iter < 14; iter++) {
    const sim = simulateTrajectory(x0, y0, z0, vx, vy, vz, spin, 0);
    const errX = tx - sim.x;
    const errZ = tz - sim.z;
    const errT = t - sim.t;

    if (Math.abs(errX) < 0.06 && Math.abs(errZ) < 0.06 && Math.abs(errT) < 0.04) break;

    const kPos = 0.85 / Math.max(0.25, sim.t);
    vx += errX * kPos * 1.4;
    vz += errZ * kPos * 1.4;
    vy += errT * 6.5;

    const maxV = 58;
    const spd = Math.hypot(vx, vy, vz);
    if (spd > maxV) {
      const k = maxV / spd;
      vx *= k; vy *= k; vz *= k;
    }
  }

  return { vx, vy, vz };
}

/**
 * Solve shot specifically for AI/serves/smashes/clears with a minimum net clearance.
 * Keeps horizontal drive blistering fast on smashes by nudging targetZ deeper slightly
 * rather than ballooning flight time into a slow float.
 */
export function solveArcWithClearance(x0, y0, z0, tx, tz, flightTime, minClearance = 0.14, spin = 0) {
  let t = Math.max(0.26, flightTime);
  let adjTz = tz;
  const dir = tz < z0 ? -1 : 1; // -1 toward opponent, +1 toward player
  let vel = solveBallisticVelocity(x0, y0, z0, tx, adjTz, t, spin);
  for (let attempt = 0; attempt < 6; attempt++) {
    const sim = simulateTrajectory(x0, y0, z0, vel.vx, vel.vy, vel.vz, spin, 0);
    const netH = netHeightAt(sim.xAtNet || 0);
    if (sim.yAtNet !== null && sim.yAtNet >= netH + minClearance) break;
    if (t <= 0.56) {
      // Fast attack shot: push landing slightly deeper + tiny arc tweak to keep rocket speed!
      adjTz += dir * 0.42;
      t += 0.035;
    } else {
      t += 0.09;
    }
    vel = solveBallisticVelocity(x0, y0, z0, tx, adjTz, t, spin);
  }
  return vel;
}

/**
 * Exact BWF Singles Line Call + millimeter distance to nearest boundary line.
 */
export function evaluateLineCall(x, z, sideIsOpponent) {
  const halfW = BWF.SINGLES_HALF_W;
  const halfL = BWF.HALF_L;

  const distSide = halfW - Math.abs(x);                 // > 0 inside, < 0 outside
  const distBase = sideIsOpponent ? (z + halfL) : (halfL - z); // > 0 inside, < 0 outside
  const distNet = sideIsOpponent ? (-z) : z;

  const absX = Math.abs(x);
  const inBounds = absX <= halfW + 0.022 && (sideIsOpponent ? z >= -halfL - 0.022 && z <= 0 : z >= 0 && z <= halfL + 0.022);

  // Determine nearest boundary line for Hawk-Eye zoom readout
  let lineLabel = '底線 BASELINE';
  let signedDistM = distBase;
  let lineCoord = { x: Math.max(-halfW, Math.min(halfW, x)), z: sideIsOpponent ? -halfL : halfL, axis: 'z' };

  if (Math.abs(distSide) < Math.abs(distBase) || distNet < 0.25) {
    if (Math.abs(distSide) <= Math.abs(distBase)) {
      lineLabel = x < 0 ? '左邊線 SIDELINE' : '右邊線 SIDELINE';
      signedDistM = distSide;
      lineCoord = { x: x < 0 ? -halfW : halfW, z: Math.max(-halfL, Math.min(halfL, z)), axis: 'x' };
    }
  }

  // Signed mm (positive = IN, negative = OUT; note BWF rules: touching the 40mm line is IN)
  const mm = Math.round((signedDistM + 0.022) * 1000);
  return {
    inBounds,
    lineLabel,
    lineCoord,
    signedMm: mm,
    marginM: Math.abs(signedDistM)
  };
}
