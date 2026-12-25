import * as THREE from 'three';
import { buildProRacket } from './racketModel.js';

function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function smoothstep(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
function easeOutCubic(t) { t = clamp01(t); return 1 - Math.pow(1 - t, 3); }
function easeInOutQuad(t) { t = clamp01(t); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function lerp(a, b, t) { return a + (b - a) * t; }

function evalKeys(keys, t) {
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

// Pose layout: [rx,ry,rz, rRotX,rRotY,rRotZ, wRotX,wRotY,wRotZ, lx,ly,lz, lRotX,lRotY,lRotZ]
const KEYFRAMES = {
  smash_forehand: [
    { t: 0.00, p: [ 0.36, -0.28, -0.54,  -0.25, -0.22,  0.22,   0.00,  0.00,  0.00,  -0.38, -0.36, -0.56,  -0.35,  0.34, -0.24] },
    { t: 0.22, p: [ 0.44,  0.30, -0.40,   0.98, -0.42,  0.30,   0.48, -0.36,  0.18,  -0.24,  0.18, -0.66,  -0.06,  0.22,  0.14], ease: easeOutCubic },
    { t: 0.42, p: [ 0.16,  0.18, -0.70,  -0.52, -0.05,  0.54,  -0.62,  0.52,  0.38,  -0.44, -0.26, -0.52,  -0.56,  0.48, -0.36], ease: easeInOutQuad },
    { t: 0.64, p: [-0.28, -0.46, -0.62,  -1.68,  0.44,  1.00,  -0.38,  0.66,  0.24,  -0.54, -0.56, -0.46,  -0.75,  0.55, -0.52], ease: easeOutCubic },
    { t: 1.00, p: [ 0.33, -0.33, -0.56,  -0.34, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  kill_forehand: [
    { t: 0.00, p: [ 0.34, -0.22, -0.62,  -0.35, -0.18,  0.28,   0.15,  0.00,  0.00,  -0.40, -0.34, -0.54,  -0.28,  0.30, -0.30] },
    { t: 0.18, p: [ 0.38,  0.16, -0.58,   0.52, -0.34,  0.38,   0.42, -0.26,  0.12,  -0.32,  0.02, -0.60,  -0.18,  0.26, -0.04], ease: easeOutCubic },
    { t: 0.38, p: [ 0.04, -0.08, -0.78,  -0.88,  0.14,  0.62,  -0.78,  0.32,  0.28,  -0.48, -0.34, -0.50,  -0.56,  0.44, -0.36], ease: easeInOutQuad },
    { t: 1.00, p: [ 0.33, -0.33, -0.56,  -0.34, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  clear_forehand: [
    { t: 0.00, p: [ 0.34, -0.28, -0.54,  -0.28, -0.22,  0.22,   0.00,  0.00,  0.00,  -0.38, -0.38, -0.56,  -0.35,  0.34, -0.25] },
    { t: 0.25, p: [ 0.42,  0.22, -0.44,   0.74, -0.35,  0.24,   0.40, -0.30,  0.10,  -0.26,  0.08, -0.64,  -0.14,  0.24,  0.06], ease: easeOutCubic },
    { t: 0.47, p: [ 0.14,  0.14, -0.68,  -0.56, -0.08,  0.42,  -0.44,  0.38,  0.22,  -0.44, -0.28, -0.54,  -0.52,  0.44, -0.35], ease: easeInOutQuad },
    { t: 0.72, p: [-0.14, -0.34, -0.60,  -1.36,  0.28,  0.76,  -0.20,  0.32,  0.14,  -0.50, -0.48, -0.50,  -0.62,  0.45, -0.42], ease: easeOutCubic },
    { t: 1.00, p: [ 0.33, -0.33, -0.56,  -0.34, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  clear_backhand: [
    { t: 0.00, p: [ 0.08, -0.24, -0.54,  -0.30,  0.45,  0.65,   0.00,  0.25,  0.00,  -0.44, -0.40, -0.54,  -0.40,  0.34, -0.32] },
    { t: 0.25, p: [-0.24,  0.08, -0.48,   0.32,  0.88,  1.05,   0.25,  0.45, -0.22,  -0.52, -0.34, -0.48,  -0.25,  0.20, -0.55], ease: easeOutCubic },
    { t: 0.48, p: [ 0.24,  0.20, -0.66,  -0.62, -0.35,  0.32,  -0.45, -0.55,  0.28,  -0.48, -0.44, -0.50,  -0.48,  0.44, -0.42], ease: easeInOutQuad },
    { t: 0.72, p: [ 0.44, -0.05, -0.60,  -0.88, -0.62,  0.12,  -0.22, -0.30,  0.15,  -0.46, -0.46, -0.52,  -0.45,  0.40, -0.35], ease: easeOutCubic },
    { t: 1.00, p: [ 0.14, -0.30, -0.56,  -0.32,  0.35,  0.55,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  drop_forehand: [
    { t: 0.00, p: [ 0.34, -0.28, -0.54,  -0.28, -0.22,  0.22,   0.00,  0.00,  0.00,  -0.38, -0.38, -0.56,  -0.35,  0.34, -0.25] },
    { t: 0.28, p: [ 0.40,  0.16, -0.46,   0.58, -0.32,  0.26,   0.26, -0.25,  0.15,  -0.28, -0.04, -0.62,  -0.20,  0.28, -0.05], ease: easeOutCubic },
    { t: 0.56, p: [ 0.16,  0.04, -0.68,  -0.52, -0.42,  0.58,  -0.18, -0.38,  0.32,  -0.40, -0.28, -0.58,  -0.42,  0.38, -0.28], ease: easeOutCubic },
    { t: 1.00, p: [ 0.33, -0.33, -0.56,  -0.34, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  drop_backhand: [
    { t: 0.00, p: [ 0.06, -0.24, -0.54,  -0.30,  0.45,  0.65,   0.00,  0.20,  0.00,  -0.44, -0.40, -0.54,  -0.40,  0.34, -0.32] },
    { t: 0.28, p: [-0.18,  0.02, -0.50,   0.18,  0.75,  0.95,   0.15,  0.32, -0.18,  -0.50, -0.34, -0.50,  -0.30,  0.25, -0.45], ease: easeOutCubic },
    { t: 0.58, p: [ 0.14,  0.02, -0.68,  -0.58,  0.10,  0.48,  -0.16, -0.22,  0.22,  -0.46, -0.40, -0.54,  -0.42,  0.38, -0.34], ease: easeOutCubic },
    { t: 1.00, p: [ 0.14, -0.30, -0.56,  -0.32,  0.35,  0.55,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  drive_forehand: [
    { t: 0.00, p: [ 0.36, -0.24, -0.54,  -0.35, -0.25,  0.45,   0.00,  0.00,  0.00,  -0.44, -0.40, -0.54,  -0.40,  0.35, -0.30] },
    { t: 0.20, p: [ 0.56, -0.20, -0.44,  -0.32, -1.08,  1.08,   0.10, -0.45,  0.12,  -0.48, -0.34, -0.50,  -0.32,  0.42, -0.42], ease: easeOutCubic },
    { t: 0.48, p: [-0.08, -0.20, -0.66,  -0.38,  0.45,  0.92,  -0.12,  0.52, -0.10,  -0.52, -0.42, -0.48,  -0.55,  0.45, -0.48], ease: easeInOutQuad },
    { t: 1.00, p: [ 0.33, -0.33, -0.56,  -0.34, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  drive_backhand: [
    { t: 0.00, p: [ 0.04, -0.24, -0.54,  -0.35,  0.52,  0.78,   0.00,  0.22,  0.00,  -0.44, -0.40, -0.54,  -0.40,  0.35, -0.30] },
    { t: 0.20, p: [-0.30, -0.22, -0.48,  -0.42,  1.22,  1.18,   0.15,  0.48, -0.15,  -0.54, -0.36, -0.46,  -0.25,  0.22, -0.58], ease: easeOutCubic },
    { t: 0.48, p: [ 0.34, -0.20, -0.66,  -0.36, -0.58,  0.82,  -0.10, -0.55,  0.18,  -0.50, -0.44, -0.48,  -0.48,  0.42, -0.44], ease: easeInOutQuad },
    { t: 1.00, p: [ 0.14, -0.30, -0.56,  -0.32,  0.35,  0.55,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  lift_forehand: [
    { t: 0.00, p: [ 0.30, -0.38, -0.58,  -0.65, -0.22,  0.30,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.54,  -0.45,  0.35, -0.30] },
    { t: 0.25, p: [ 0.34, -0.58, -0.64,  -1.52, -0.28,  0.32,  -0.38, -0.15,  0.08,  -0.52, -0.42, -0.44,   0.08,  0.22, -0.62], ease: easeOutCubic },
    { t: 0.55, p: [ 0.18, -0.02, -0.72,  -0.18, -0.08,  0.22,   0.42,  0.18, -0.06,  -0.46, -0.22, -0.52,  -0.25,  0.35, -0.38], ease: easeInOutQuad },
    { t: 1.00, p: [ 0.33, -0.33, -0.56,  -0.34, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  net_forehand: [
    { t: 0.00, p: [ 0.24, -0.28, -0.62,  -0.62, -0.18,  0.40,   0.00,  0.00,  0.00,  -0.44, -0.38, -0.52,  -0.32,  0.35, -0.36] },
    { t: 0.28, p: [ 0.22, -0.26, -0.80,  -1.16, -0.32,  0.66,  -0.18, -0.28,  0.18,  -0.50, -0.30, -0.44,   0.10,  0.20, -0.60], ease: easeOutCubic },
    { t: 0.60, p: [ 0.06, -0.16, -0.82,  -0.88,  0.24,  0.92,   0.16,  0.42,  0.28,  -0.48, -0.32, -0.46,   0.04,  0.24, -0.55], ease: smoothstep },
    { t: 1.00, p: [ 0.33, -0.33, -0.56,  -0.34, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  flick_forehand: [
    { t: 0.00, p: [ 0.24, -0.28, -0.62,  -0.68, -0.22,  0.42,   0.00,  0.00,  0.00,  -0.44, -0.38, -0.52,  -0.32,  0.35, -0.36] },
    { t: 0.36, p: [ 0.22, -0.28, -0.76,  -1.08, -0.36,  0.60,  -0.24, -0.32,  0.12,  -0.48, -0.32, -0.46,   0.05,  0.22, -0.55], ease: smoothstep },
    { t: 0.56, p: [-0.06, -0.02, -0.68,  -0.25,  0.48,  0.88,   0.52,  0.65, -0.18,  -0.50, -0.36, -0.48,  -0.32,  0.38, -0.44], ease: easeOutCubic },
    { t: 1.00, p: [ 0.33, -0.33, -0.56,  -0.34, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ],
  serve_release: [
    { t: 0.00, p: [ 0.25, -0.38, -0.50,  -0.66, -0.40,  0.52,  -0.20, -0.16,  0.05,  -0.14, -0.34, -0.56,  -0.78,  0.46, -0.18] },
    { t: 0.30, p: [ 0.08, -0.30, -0.64,  -0.52,  0.18,  0.58,   0.38,  0.32, -0.08,  -0.26, -0.40, -0.52,  -0.54,  0.38, -0.28], ease: easeOutCubic },
    { t: 0.60, p: [ 0.06, -0.26, -0.60,  -0.42,  0.26,  0.46,   0.22,  0.18, -0.04,  -0.40, -0.44, -0.54,  -0.44,  0.34, -0.30], ease: smoothstep },
    { t: 1.00, p: [ 0.33, -0.33, -0.56,  -0.34, -0.20,  0.24,   0.00,  0.00,  0.00,  -0.44, -0.44, -0.58,  -0.42,  0.34, -0.28], ease: smoothstep }
  ]
};

/**
 * Create sculpted anatomical palm geometry using extruded rounded hand silhouette.
 */
function createPalmGeo(width = 0.078, height = 0.095, depth = 0.028) {
  const s = new THREE.Shape();
  const hw = width * 0.5;
  s.moveTo(-hw * 0.72, -height * 0.45);
  s.quadraticCurveTo(-hw * 1.08, -height * 0.05, -hw * 0.92, height * 0.42);
  s.quadraticCurveTo(-hw * 0.25, height * 0.56, hw * 0.45, height * 0.50);
  s.quadraticCurveTo(hw * 1.06, height * 0.42, hw * 0.95, -height * 0.08);
  s.quadraticCurveTo(hw * 0.85, -height * 0.45, 0, -height * 0.50);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: depth * 0.55,
    bevelEnabled: true,
    bevelThickness: depth * 0.38,
    bevelSize: 0.011,
    bevelSegments: 4,
    curveSegments: 10
  });
  geo.center();
  return geo;
}

function makeArticulatedFinger(len1, len2, len3, rad, skinMat, nailMat) {
  const base = new THREE.Group();
  const knuckle1 = new THREE.Mesh(new THREE.SphereGeometry(rad * 1.04, 10, 8), skinMat);
  base.add(knuckle1);

  const p1 = new THREE.Mesh(new THREE.CapsuleGeometry(rad * 0.94, Math.max(0.005, len1 - rad), 6, 10), skinMat);
  p1.position.y = len1 * 0.5;
  base.add(p1);

  const mid = new THREE.Group();
  mid.position.y = len1;
  const p2 = new THREE.Mesh(new THREE.CapsuleGeometry(rad * 0.84, Math.max(0.004, len2 - rad * 0.8), 6, 10), skinMat);
  p2.position.y = len2 * 0.5;
  mid.add(p2);

  const tip = new THREE.Group();
  tip.position.y = len2;
  const p3 = new THREE.Mesh(new THREE.CapsuleGeometry(rad * 0.72, Math.max(0.004, len3 - rad * 0.6), 6, 10), skinMat);
  p3.position.y = len3 * 0.5;
  tip.add(p3);

  const nail = new THREE.Mesh(new THREE.BoxGeometry(rad * 1.05, len3 * 0.45, rad * 0.25), nailMat);
  nail.position.set(0, len3 * 0.68, rad * 0.68);
  tip.add(nail);

  mid.add(tip);
  base.add(mid);
  return { base, mid, tip };
}

export function buildFirstPersonRig(camera, sharedMats, accentHex = 0x10b981) {
  const root = new THREE.Group();
  const { skinMat, nailMat } = sharedMats;

  const sleeveMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    normalMap: sharedMats.fabricNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.80,
    sheen: 0.35,
    sheenRoughness: 0.75
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    normalMap: sharedMats.fabricNormal,
    roughness: 0.68
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    normalMap: sharedMats.terryNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.92
  });

  // Sculpted anatomical forearm profile (tapered wrist -> brachioradialis muscle swell)
  const forearmGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.025, 0.00),
    new THREE.Vector2(0.028, 0.06),
    new THREE.Vector2(0.036, 0.16),
    new THREE.Vector2(0.043, 0.26),
    new THREE.Vector2(0.046, 0.35),
    new THREE.Vector2(0.043, 0.42)
  ], 20);
  // Subtle oval cross-section matching real human forearm
  forearmGeo.scale(1.0, 1.0, 0.84);

  const palmGeo = createPalmGeo(0.078, 0.095, 0.028);

  // ==================== RIGHT HAND (RACKET HAND) ====================
  const rightHand = new THREE.Group();
  const rFore = new THREE.Mesh(forearmGeo, skinMat);
  rFore.rotation.x = Math.PI + 0.12;
  rFore.position.set(0, -0.02, 0.012);
  rightHand.add(rFore);

  const rWristBand = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.037, 0.066, 20), bandMat);
  rWristBand.scale.set(1, 1, 0.88);
  rWristBand.position.set(0, -0.062, 0.008);
  rightHand.add(rWristBand);

  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.058, 0.18, 20), sleeveMat);
  rSleeve.position.set(0, -0.41, 0.055);
  rSleeve.rotation.x = 0.12;
  rightHand.add(rSleeve);
  const rTrim = new THREE.Mesh(new THREE.TorusGeometry(0.0495, 0.0055, 10, 22), trimMat);
  rTrim.rotation.x = Math.PI / 2 + 0.12;
  rTrim.position.set(0, -0.328, 0.045);
  rightHand.add(rTrim);

  const rightWrist = new THREE.Group();
  rightHand.add(rightWrist);

  const rPalm = new THREE.Mesh(palmGeo, skinMat);
  rPalm.position.set(0.008, 0.036, 0.006);
  rPalm.rotation.y = 0.18;
  rightWrist.add(rPalm);

  const rGripFingers = new THREE.Group();
  const rSpecs = [
    { y: 0.075, l1: 0.031, l2: 0.022, l3: 0.018, r: 0.0086, spread: -0.08 },
    { y: 0.053, l1: 0.033, l2: 0.024, l3: 0.019, r: 0.0090, spread: 0.0 },
    { y: 0.031, l1: 0.030, l2: 0.022, l3: 0.018, r: 0.0084, spread: 0.05 },
    { y: 0.011, l1: 0.024, l2: 0.018, l3: 0.015, r: 0.0074, spread: 0.10 }
  ];
  rSpecs.forEach(fs => {
    const f = makeArticulatedFinger(fs.l1, fs.l2, fs.l3, fs.r, skinMat, nailMat);
    f.base.position.set(0.028, fs.y, 0.005);
    f.base.rotation.set(-0.14, 0.18, Math.PI * 0.52 + fs.spread);
    f.mid.rotation.z = 1.08;
    f.tip.rotation.z = 0.65;
    rGripFingers.add(f.base);
  });
  const rThumb = makeArticulatedFinger(0.028, 0.022, 0.017, 0.0098, skinMat, nailMat);
  rThumb.base.position.set(-0.026, 0.044, -0.008);
  rThumb.base.rotation.set(0.45, -0.35, -0.58);
  rThumb.mid.rotation.z = -0.62;
  rGripFingers.add(rThumb.base);
  rightWrist.add(rGripFingers);

  const racketObj = buildProRacket(sharedMats, accentHex);
  racketObj.group.position.set(0, -0.026, -0.008);
  rightWrist.add(racketObj.group);
  root.add(rightHand);

  // ==================== LEFT HAND (BALANCING & SERVE PINCH) ====================
  const leftHand = new THREE.Group();
  const lFore = new THREE.Mesh(forearmGeo, skinMat);
  lFore.rotation.x = Math.PI + 0.12;
  lFore.position.set(0, -0.02, 0.012);
  leftHand.add(lFore);

  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.18, 20), sleeveMat);
  lSleeve.position.set(0, -0.41, 0.055);
  lSleeve.rotation.x = 0.12;
  leftHand.add(lSleeve);
  const lTrim = new THREE.Mesh(new THREE.TorusGeometry(0.0485, 0.0055, 10, 22), trimMat);
  lTrim.rotation.x = Math.PI / 2 + 0.12;
  lTrim.position.set(0, -0.328, 0.045);
  leftHand.add(lTrim);

  const lPalm = new THREE.Mesh(palmGeo, skinMat);
  lPalm.scale.set(0.95, 0.96, 0.92);
  lPalm.position.set(0, 0.032, 0.004);
  leftHand.add(lPalm);

  const lFingers = [];
  const lSpecs = [
    { x: -0.024, y: 0.072, l1: 0.024, l2: 0.018, l3: 0.015, r: 0.0072 },
    { x: -0.008, y: 0.078, l1: 0.030, l2: 0.022, l3: 0.018, r: 0.0080 },
    { x: 0.009,  y: 0.080, l1: 0.033, l2: 0.024, l3: 0.019, r: 0.0084 },
    { x: 0.025,  y: 0.074, l1: 0.030, l2: 0.022, l3: 0.018, r: 0.0082 }
  ];
  lSpecs.forEach(ls => {
    const f = makeArticulatedFinger(ls.l1, ls.l2, ls.l3, ls.r, skinMat, nailMat);
    f.base.position.set(ls.x, ls.y, 0.002);
    f.base.rotation.x = -0.34;
    f.mid.rotation.x = -0.44;
    leftHand.add(f.base);
    lFingers.push(f);
  });
  const lThumb = makeArticulatedFinger(0.026, 0.020, 0.016, 0.0095, skinMat, nailMat);
  lThumb.base.position.set(0.032, 0.030, -0.008);
  lThumb.base.rotation.set(-0.35, 0.45, -0.52);
  lThumb.mid.rotation.z = 0.45;
  leftHand.add(lThumb.base);
  root.add(leftHand);

  root.visible = false;
  camera.add(root);

  const anim = {
    p: [0.33, -0.33, -0.56, -0.34, -0.20, 0.24, 0, 0, 0, -0.44, -0.44, -0.58, -0.42, 0.34, -0.28],
    pinch: 0,
    gripTight: 0,
    flash: 0
  };

  function triggerStringFlash(colorHex = 0xfef08a, intensity = 0.85) {
    racketObj.stringFlashMat.color.setHex(colorHex);
    anim.flash = intensity;
  }

  function applyAccent(hex) {
    racketObj.applyRacketStyle(hex);
    trimMat.color.setHex(hex);
    bandMat.color.setHex(hex);
  }

  function update(player, state, visible, dt) {
    root.visible = visible;
    if (!visible) return;

    const s = state.shuttle;
    const spd = Math.hypot(player.vx, player.vz);
    const tNow = performance.now() * 0.0042;
    const bobY = (spd > 0.3 && player.y <= 0.05) ? Math.sin(player.walkCycle) * 0.018 : Math.sin(tNow) * 0.005;
    const bobX = (spd > 0.3 && player.y <= 0.05) ? Math.cos(player.walkCycle * 0.5) * 0.012 : 0;

    const relX = s.active ? Math.max(-1, Math.min(1, (s.x - player.x) / 1.8)) : 0.18;
    const relY = s.active ? Math.max(-0.5, Math.min(1, (s.y - 1.45) / 1.6)) : 0;
    const isBackhand = relX < -0.20;

    // Ready split-step athletic stance — framed low/wide so mobile center stays clear!
    let target = [
      (isBackhand ? 0.14 : 0.33) + relX * 0.07 + bobX,
      -0.33 + relY * 0.10 + bobY,
      -0.56,
      -0.34 + relY * 0.20,
      isBackhand ? 0.42 : -0.20,
      isBackhand ? 0.62 : 0.24,
      0, isBackhand ? 0.18 : 0, 0,
      -0.44 - bobX * 0.5,
      -0.44 + bobY * 0.7,
      -0.58,
      -0.42, 0.34, -0.28
    ];

    let targetPinch = 0;
    let targetGripTight = 0;

    if (state.mode === 'serve' && state.server === 'player') {
      target = [
        0.25, -0.38 + bobY * 0.4, -0.50,
        -0.66, -0.40, 0.52,
        -0.20, -0.16, 0.05,
        -0.14, -0.34 + bobY * 0.4, -0.56,
        -0.78, 0.46, -0.18
      ];
      targetPinch = 1.0;
    } else if (player.swingTimer > 0) {
      const t = clamp01(1 - player.swingTimer / Math.max(0.05, player.swingDur));
      const hand = player.swingHand || (isBackhand ? 'backhand' : 'forehand');
      let key = `${player.swingType}_${hand}`;
      if (player.swingType === 'serve') key = 'serve_release';
      else if (!KEYFRAMES[key]) key = `${player.swingType}_forehand`;
      target = evalKeys(KEYFRAMES[key] || KEYFRAMES.clear_forehand, t);
      targetGripTight = (t > 0.26 && t < 0.60) ? 1.0 : 0.2;
      if (player.swingType === 'serve') targetPinch = Math.max(0, 1 - t * 4.5);
    } else if (player.lungeTimer > 0) {
      const bias = player.lungeDirX * 0.14;
      target = [
        0.20 + bias, -0.28, -0.78,
        -0.86, -0.12 - bias * 1.4, 0.44 + bias * 0.8,
        -0.18, 0.10, 0.08,
        -0.54 - bias * 0.4, -0.32, -0.44,
        0.22, 0.18, -0.66
      ];
      targetGripTight = 0.65;
    } else if (player.celebrateTimer > 0) {
      const pump = Math.sin(player.celebrateTimer * 12) * 0.09;
      target = [
        0.34, -0.18 - pump, -0.52,
        -0.12, -0.15, 0.16,
        0.15, 0, 0,
        -0.28, -0.12 + pump, -0.52,
        -0.15, 0.25, 0.18
      ];
    }

    const lerpRate = player.swingTimer > 0 ? 32 : (player.lungeTimer > 0 ? 22 : 14);
    const f = Math.min(1, dt * lerpRate);
    for (let i = 0; i < 15; i++) anim.p[i] += (target[i] - anim.p[i]) * f;
    anim.pinch += (targetPinch - anim.pinch) * Math.min(1, dt * 18);
    anim.gripTight += (targetGripTight - anim.gripTight) * Math.min(1, dt * 24);

    // Impact string-bed flash decay
    if (anim.flash > 0.01) {
      anim.flash = Math.max(0, anim.flash - dt * 5.2);
      racketObj.stringFlashMat.opacity = anim.flash;
    } else {
      racketObj.stringFlashMat.opacity = 0;
    }

    // High-frequency frame vibration on smash/sweet-spot hits
    let vx = 0, vz = 0;
    if (player.hitImpactVib > 0) {
      player.hitImpactVib = Math.max(0, player.hitImpactVib - dt * 5.8);
      const amp = player.hitImpactVib * 0.036;
      const osc = Math.sin(performance.now() * 0.095);
      vx = osc * amp;
      vz = Math.cos(performance.now() * 0.095) * amp * 0.7;
    }

    const c = anim.p;
    rightHand.position.set(c[0], c[1], c[2]);
    rightHand.rotation.set(c[3], c[4], c[5]);
    rightWrist.rotation.set(c[6] + vx, c[7], c[8] + vz);
    rGripFingers.scale.setScalar(1 - anim.gripTight * 0.045);

    leftHand.position.set(c[9], c[10], c[11]);
    leftHand.rotation.set(c[12], c[13], c[14]);
    const pin = anim.pinch;
    lFingers[3].base.rotation.x = lerp(-0.34, -0.78, pin);
    lFingers[3].mid.rotation.x = lerp(-0.44, -0.72, pin);
    for (let i = 0; i < 3; i++) lFingers[i].base.rotation.x = lerp(-0.34, -0.94, pin * 0.65);
    lThumb.base.rotation.z = lerp(-0.52, -0.18, pin);
    lThumb.mid.rotation.z = lerp(0.45, 0.85, pin);
  }

  return { root, rightHand, rightWrist, racketObj, leftHand, update, triggerStringFlash, applyAccent };
}
