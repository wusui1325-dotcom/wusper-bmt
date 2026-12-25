// Official BWF Singles/Doubles Court Specifications & Tuned Physics Constants
export const BWF = Object.freeze({
  COURT_L: 13.4,           // Official full court length (m)
  HALF_L: 6.7,             // Half length from net to baseline (m)
  DOUBLES_W: 6.1,          // Outer doubles width (m)
  DOUBLES_HALF_W: 3.05,
  SINGLES_W: 5.18,         // Inner singles playable width (m)
  SINGLES_HALF_W: 2.59,
  SHORT_SERVICE: 1.98,     // From net to short service line (m)
  DOUBLES_LONG_SERVICE: 5.94, // 0.76m inside back boundary
  LINE_W: 0.04,            // 40mm court tape
  NET_POST_H: 1.55,        // Net height at posts (m)
  NET_CENTER_H: 1.524,     // Official center sag height (m)
  NET_MESH_H: 0.76,        // Vertical band of mesh (m)
  NET_TAPE_H: 0.075,       // Top white cotton tape (m)
  MAT_W: 8.6,              // Green/blue tournament mat width
  MAT_L: 17.6,             // Tournament mat length
  SHUTTLE_RADIUS: 0.036,   // Physical collision cork radius (m)
  FLOOR_Y: 0.036
});

// Helper: exact catenary net height at lateral coordinate x
export function netHeightAt(x) {
  const frac = Math.min(1, Math.abs(x) / (BWF.DOUBLES_HALF_W + 0.04));
  return BWF.NET_CENTER_H + (BWF.NET_POST_H - BWF.NET_CENTER_H) * (frac * frac);
}

// Quadratic aerodynamic shuttlecock physics (real parachute-drop feel!)
export const PHYSICS = Object.freeze({
  GRAVITY: 9.81,
  // Real shuttle deceleration is ~0.22 m^-1; tuned to 0.148 for exhilarating
  // authentic "snap off racket -> hang -> steep vertical drop" on mobile screens
  DRAG_COEFF: 0.118,
  DRAG_SPIN_BONUS: 0.012,
  TERMINAL_SPEED: 7.4,
  SUBSTEP_DT: 1 / 240,     // 240 Hz deterministic physics integration
  NET_RESTITUTION: 0.18,
  MAX_FLIGHT_TIME: 4.0,
  // Calibrated BWF radar display multiplier (converts physical screen velocity to realistic peak exit km/h)
  RADAR_SCALE: {
    smash: 2.75,
    kill: 2.85,
    drive: 2.48,
    flick: 2.30,
    clear: 2.15,
    drop: 1.65,
    net: 1.45,
    lift: 2.05,
    serve: 1.95
  }
});

// First-Person camera & biomechanical player specs
export const PLAYER_CFG = Object.freeze({
  EYE_HEIGHT: 1.64,
  MAX_MOVE_SPEED: 6.4,
  ASSIST_SPEED: 6.2,
  LUNGE_SPEED: 11.4,
  LUNGE_DURATION: 0.24,
  LUNGE_COOLDOWN: 0.72,
  JUMP_VELOCITY: 4.8,
  JUMP_GRAVITY: 14.5,
  // Optimal strike plane in front of the player's eyes
  STRIKE_Z_OFFSET: -0.58,
  STRIKE_MAX_X: 2.05,
  STRIKE_MAX_Z_FRONT: 2.25,
  STRIKE_MAX_Z_BACK: 1.25,
  STRIKE_MIN_Y: 0.10,
  STRIKE_MAX_Y: 3.25,
  // Input buffer window so early swipes coil & fire smoothly on sweet spot
  INPUT_BUFFER_SEC: 0.22,
  // Close-call boundary threshold for Hawk-Eye challenge (m)
  HAWKEYE_CLOSE_MARGIN: 0.42,
  HAWKEYE_MAX_CHALLENGES: 2
});

export const QUALITY_PRESETS = Object.freeze({
  ultra: {
    id: 'ultra',
    label: '極致',
    dprCap: 2.0,
    shadowSize: 2048,
    bloom: true,
    bloomStrength: 0.26,
    shafts: true,
    dustCount: 280,
    anisotropy: 16
  },
  high: {
    id: 'high',
    label: '高畫質',
    dprCap: 1.65,
    shadowSize: 1024,
    bloom: true,
    bloomStrength: 0.20,
    shafts: true,
    dustCount: 160,
    anisotropy: 8
  },
  smooth: {
    id: 'smooth',
    label: '流暢',
    dprCap: 1.2,
    shadowSize: 512,
    bloom: false,
    bloomStrength: 0,
    shafts: false,
    dustCount: 60,
    anisotropy: 4
  }
});

export const PVP_CONFIG = Object.freeze({
  HTTP: 'https://wusper-bmt-pvp.wusui1325.workers.dev',
  WS: 'wss://wusper-bmt-pvp.wusui1325.workers.dev/ws'
});
