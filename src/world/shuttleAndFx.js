import * as THREE from 'three';
import { BWF } from '../config/constants.js';
import { createShockwaveMaterial } from '../graphics/shaders.js';

/**
 * High-detail 16-feather goose shuttlecock + dynamic ribbon trail + smash shockwave +
 * feather burst particles + diegetic landing ring + drill target ring + Hawk-Eye 3D overlay!
 */
export function buildShuttleAndEffects(scene) {
  // 1. 16-Feather Goose Shuttlecock
  const shuttle = new THREE.Group();
  const corkMat = new THREE.MeshStandardMaterial({ color: 0xf7f1e1, roughness: 0.65, metalness: 0.0 });
  const cork = new THREE.Mesh(new THREE.SphereGeometry(0.044, 18, 14), corkMat);
  cork.scale.set(1.0, 1.0, 1.08);
  cork.position.set(0, 0, 0.038);
  shuttle.add(cork);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.02, 18),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.48 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0, 0.013);
  shuttle.add(collar);

  const goldBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.0455, 0.0028, 6, 18),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.65 })
  );
  goldBand.position.set(0, 0, 0.022);
  shuttle.add(goldBand);

  const threadMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.0028, 6, 20), threadMat);
  ring1.position.set(0, 0, -0.022);
  shuttle.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0026, 6, 20), threadMat);
  ring2.position.set(0, 0, -0.050);
  shuttle.add(ring2);

  const vaneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.14, // subtle readability boost under dark arena ceiling
    roughness: 0.68,
    side: THREE.DoubleSide
  });
  const quillMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const vaneShape = new THREE.Shape();
  vaneShape.moveTo(0, 0);
  vaneShape.quadraticCurveTo(0.014, 0.04, 0.017, 0.095);
  vaneShape.quadraticCurveTo(0.008, 0.118, 0, 0.120);
  vaneShape.quadraticCurveTo(-0.011, 0.112, -0.013, 0.085);
  vaneShape.quadraticCurveTo(-0.010, 0.035, 0, 0);
  const vaneGeo = new THREE.ShapeGeometry(vaneShape, 5);
  const quillGeo = new THREE.CylinderGeometry(0.0017, 0.0025, 0.15, 5);

  for (let i = 0; i < 16; i++) {
    const holder = new THREE.Group();
    holder.rotation.z = (i / 16) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(0.041, 0, 0.004);
    pivot.rotation.y = 0.39;
    pivot.rotation.x = 0.12;
    const quill = new THREE.Mesh(quillGeo, quillMat);
    quill.rotation.x = Math.PI / 2;
    quill.position.z = -0.075;
    pivot.add(quill);
    const vane = new THREE.Mesh(vaneGeo, vaneMat);
    vane.rotation.x = -Math.PI / 2;
    vane.rotation.z = Math.PI / 2;
    vane.position.set(0, 0.002, -0.034);
    pivot.add(vane);
    holder.add(pivot);
    shuttle.add(holder);
  }
  shuttle.scale.setScalar(1.48); // Crisp readable tournament silhouette on mobile
  scene.add(shuttle);

  // Soft floor contact shadow
  const shuttleShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.19, 24),
    new THREE.MeshBasicMaterial({ color: 0x040d09, transparent: true, opacity: 0.45, depthWrite: false })
  );
  shuttleShadow.rotation.x = -Math.PI / 2;
  shuttleShadow.position.y = 0.011;
  scene.add(shuttleShadow);

  // 2. Zero-GC Dynamic Ribbon Trail
  const TRAIL_LEN = 26;
  const trailPos = new Float32Array(TRAIL_LEN * 2 * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const indices = [];
  for (let i = 0; i < TRAIL_LEN - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  trailGeo.setIndex(indices);
  const trailMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.frustumCulled = false;
  trailMesh.visible = false;
  scene.add(trailMesh);

  const ringPts = Array.from({ length: TRAIL_LEN }, () => ({ x: 0, y: 0, z: 0 }));
  let trailCount = 0;

  function clearTrail() {
    trailCount = 0;
    trailMesh.visible = false;
  }

  function pushTrail(x, y, z, style, camera) {
    const lim = Math.min(trailCount, TRAIL_LEN - 1);
    for (let i = lim; i > 0; i--) {
      ringPts[i].x = ringPts[i - 1].x;
      ringPts[i].y = ringPts[i - 1].y;
      ringPts[i].z = ringPts[i - 1].z;
    }
    ringPts[0].x = x; ringPts[0].y = y; ringPts[0].z = z;
    if (trailCount < TRAIL_LEN) trailCount++;
    if (trailCount < 2) { trailMesh.visible = false; return; }

    trailMesh.visible = true;
    if (style === 'smash' || style === 'kill') {
      trailMat.color.setHex(0xfbbf24);
      trailMat.opacity = 0.72;
    } else if (style === 'drive' || style === 'flick') {
      trailMat.color.setHex(0x60a5fa);
      trailMat.opacity = 0.56;
    } else {
      trailMat.color.setHex(0xe2f5ee);
      trailMat.opacity = 0.28;
    }

    const camX = camera.position.x, camY = camera.position.y, camZ = camera.position.z;
    const arr = trailGeo.attributes.position.array;
    for (let i = 0; i < TRAIL_LEN; i++) {
      const idx = Math.min(i, trailCount - 1);
      const next = Math.min(idx + 1, trailCount - 1);
      const pt = ringPts[idx];
      const pt2 = ringPts[next];
      let tx = pt.x - pt2.x, ty = pt.y - pt2.y, tz = pt.z - pt2.z;
      if (Math.hypot(tx, ty, tz) < 0.001) { tx = 0; ty = 0; tz = -1; }
      const vx = camX - pt.x, vy = camY - pt.y, vz = camZ - pt.z;
      // Cross product tangent x view for crisp camera-facing billboard ribbon
      let nx = ty * vz - tz * vy;
      let ny = tz * vx - tx * vz;
      let nz = tx * vy - ty * vx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen; ny /= nLen; nz /= nLen;
      const frac = 1 - i / (TRAIL_LEN - 1);
      const hw = ((style === 'smash' || style === 'kill') ? 0.072 : 0.038) * frac;
      const base = i * 6;
      arr[base]     = pt.x - nx * hw;
      arr[base + 1] = pt.y - ny * hw;
      arr[base + 2] = pt.z - nz * hw;
      arr[base + 3] = pt.x + nx * hw;
      arr[base + 4] = pt.y + ny * hw;
      arr[base + 5] = pt.z + nz * hw;
    }
    trailGeo.attributes.position.needsUpdate = true;
  }

  // 3. Expanding Air-Vortex Shockwave Ring (Custom GLSL)
  const shockMat = createShockwaveMaterial(0xfef3c7);
  const shockMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), shockMat);
  shockMesh.visible = false;
  scene.add(shockMesh);
  let shockTimer = 0;

  function spawnShockwave(x, y, z, colorHex = 0xfef3c7, camera) {
    shockMesh.position.set(x, y, z);
    if (camera) shockMesh.lookAt(camera.position);
    shockMat.uniforms.uColor.value.setHex(colorHex);
    shockMat.uniforms.uProgress.value = 0;
    shockMesh.visible = true;
    shockTimer = 0.28;
  }

  // 4. Micro-Feather & Court Dust Particle Pool
  const P_COUNT = 28;
  const particles = [];
  const pGeo = new THREE.PlaneGeometry(0.045, 0.022);
  for (let i = 0; i < P_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(pGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    particles.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.6, spin: 0 });
  }

  function spawnBurst(x, y, z, count = 8, colorHex = 0xffffff, speed = 2.6) {
    let spawned = 0;
    for (let i = 0; i < P_COUNT && spawned < count; i++) {
      const p = particles[i];
      if (p.life > 0) continue;
      p.mesh.position.set(x, y, z);
      p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      p.vx = Math.cos(a) * spd;
      p.vy = (0.4 + Math.random() * 0.8) * speed * 0.7;
      p.vz = Math.sin(a) * spd;
      p.spin = (Math.random() - 0.5) * 14;
      p.maxLife = 0.38 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.mat.color.setHex(colorHex);
      p.mat.opacity = 0.9;
      p.mesh.visible = true;
      spawned++;
    }
  }

  // 5. Diegetic Floor Landing Ring + Timing Halo (fixes 2D phone depth perception!)
  const landingGroup = new THREE.Group();
  const outerRingMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const innerRingMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.39, 36), outerRingMat);
  outerRing.rotation.x = -Math.PI / 2;
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.21, 32), innerRingMat);
  innerRing.rotation.x = -Math.PI / 2;
  landingGroup.add(outerRing, innerRing);
  landingGroup.position.y = 0.018;
  scene.add(landingGroup);

  // Impact floor bounce ripple
  const bounceRipple = new THREE.Mesh(
    new THREE.RingGeometry(0.08, 0.14, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  bounceRipple.rotation.x = -Math.PI / 2;
  bounceRipple.position.y = 0.019;
  scene.add(bounceRipple);
  let bounceTimer = 0;

  function spawnFloorBounce(x, z, colorHex = 0xffffff) {
    bounceRipple.position.set(x, 0.019, z);
    bounceRipple.material.color.setHex(colorHex);
    bounceTimer = 0.48;
  }

  // 6. Training Drill Glowing Floor Target Zone
  const drillRingGroup = new THREE.Group();
  const drillRingMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
  const drillFillMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
  const drillOuter = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.0, 40), drillRingMat);
  drillOuter.rotation.x = -Math.PI / 2;
  const drillFill = new THREE.Mesh(new THREE.CircleGeometry(0.82, 40), drillFillMat);
  drillFill.rotation.x = -Math.PI / 2;
  drillRingGroup.add(drillOuter, drillFill);
  drillRingGroup.position.y = 0.02;
  drillRingGroup.visible = false;
  scene.add(drillRingGroup);

  // 7. HAWK-EYE 3D VISUALIZATION OVERLAY (Laser Arc + Line Impact Deformation Mark!)
  const hawkGroup = new THREE.Group();
  hawkGroup.visible = false;
  const hawkDarkPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(BWF.MAT_W + 2, BWF.MAT_L + 2),
    new THREE.MeshBasicMaterial({ color: 0x030712, transparent: true, opacity: 0.65, depthWrite: false })
  );
  hawkDarkPlate.rotation.x = -Math.PI / 2;
  hawkDarkPlate.position.y = 0.008;
  hawkGroup.add(hawkDarkPlate);

  const hawkMarkMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.96, depthWrite: false });
  const hawkMark = new THREE.Mesh(new THREE.CircleGeometry(0.055, 28), hawkMarkMat);
  hawkMark.rotation.x = -Math.PI / 2;
  hawkMark.scale.set(1.0, 1.38, 1); // realistic stretched oval landing stamp
  hawkMark.position.y = 0.025;
  hawkGroup.add(hawkMark);

  const hawkHaloMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
  const hawkHalo = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.105, 32), hawkHaloMat);
  hawkHalo.rotation.x = -Math.PI / 2;
  hawkHalo.position.y = 0.026;
  hawkGroup.add(hawkHalo);

  let hawkTube = null;
  function showHawkEye(points, impactX, impactZ, isIn) {
    if (hawkTube) {
      hawkGroup.remove(hawkTube);
      hawkTube.geometry.dispose();
      hawkTube.material.dispose();
      hawkTube = null;
    }
    const color = isIn ? 0x10b981 : 0xef4444;
    if (points && points.length >= 2) {
      const vecs = points.map(p => new THREE.Vector3(p.x, Math.max(0.03, p.y), p.z));
      const curve = new THREE.CatmullRomCurve3(vecs);
      const tGeo = new THREE.TubeGeometry(curve, Math.min(48, vecs.length * 3), 0.026, 8, false);
      const tMat = new THREE.MeshBasicMaterial({ color: isIn ? 0x34d399 : 0xf87171 });
      hawkTube = new THREE.Mesh(tGeo, tMat);
      hawkGroup.add(hawkTube);
    }
    hawkMarkMat.color.setHex(color);
    hawkHaloMat.color.setHex(color);
    hawkMark.position.set(impactX, 0.025, impactZ);
    hawkHalo.position.set(impactX, 0.026, impactZ);
    hawkGroup.visible = true;
  }

  function hideHawkEye() {
    hawkGroup.visible = false;
  }
  scene.add(hawkGroup);

  function updateFx(dt, state, landingPred, camera) {
    const s = state.shuttle;
    shuttle.position.set(s.x, s.y, s.z);
    if (s.active && Math.hypot(s.vx, s.vy, s.vz) > 0.15) {
      shuttle.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      // Natural cork-heavy turnover wobble right off the strings
      if (s.flightAge < 0.25) {
        const wob = Math.sin(s.flightAge * 48) * Math.exp(-s.flightAge * 10) * 0.42;
        shuttle.rotateX(wob);
      }
      if (s.spin > 4) shuttle.rotateX(performance.now() * 0.025);
    } else {
      shuttle.rotation.set(0.32, 0, 0);
    }

    shuttleShadow.position.set(s.x, 0.011, s.z);
    shuttleShadow.scale.setScalar(Math.max(0.35, 1.15 - s.y * 0.11));
    shuttleShadow.material.opacity = Math.max(0.10, 0.45 - s.y * 0.048);

    if (s.active) {
      pushTrail(s.x, s.y, s.z, s.trailStyle, camera);
    } else if (trailCount > 0) {
      trailCount = Math.max(0, trailCount - 2);
      if (trailCount < 2) trailMesh.visible = false;
    }

    if (shockTimer > 0) {
      shockTimer = Math.max(0, shockTimer - dt);
      const prog = 1 - shockTimer / 0.28;
      shockMat.uniforms.uProgress.value = prog;
      shockMesh.scale.setScalar(0.9 + prog * 1.45);
      if (camera) shockMesh.lookAt(camera.position);
      if (shockTimer === 0) shockMesh.visible = false;
    }

    for (let i = 0; i < P_COUNT; i++) {
      const p = particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.mesh.visible = false; continue; }
      p.vy -= 2.4 * dt; // flutter gently downward
      p.vx *= 0.96; p.vz *= 0.96;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.02, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.z += p.spin * dt;
      p.mesh.rotation.x += p.spin * 0.6 * dt;
      p.mat.opacity = (p.life / p.maxLife) * 0.88;
    }

    if (bounceTimer > 0) {
      bounceTimer = Math.max(0, bounceTimer - dt);
      const pr = 1 - bounceTimer / 0.48;
      bounceRipple.scale.setScalar(1 + pr * 4.2);
      bounceRipple.material.opacity = (1 - pr) * 0.6;
    } else {
      bounceRipple.material.opacity = 0;
    }

    // Diegetic floor landing ring + shrinking time halo
    if (state.settings.landingRing && state.mode === 'rally' && s.active && landingPred && state.lastHitter !== 'player') {
      landingGroup.position.set(landingPred.x, 0.018, landingPred.z);
      const tNorm = Math.max(0, Math.min(1, landingPred.t / 1.35));
      outerRingMat.opacity = 0.52;
      outerRingMat.color.setHex(tNorm < 0.25 ? 0x10b981 : (tNorm < 0.55 ? 0xfbbf24 : 0x38bdf8));
      innerRingMat.opacity = 0.72 * (1 - tNorm * 0.4);
      innerRing.scale.setScalar(0.55 + tNorm * 1.95);
    } else {
      outerRingMat.opacity = 0;
      innerRingMat.opacity = 0;
    }

    // Training drill glowing floor target ring
    if (state.drill.active) {
      drillRingGroup.visible = true;
      drillRingGroup.position.set(state.drill.targetX, 0.02, state.drill.targetZ);
      const pulse = 1.0 + Math.sin(performance.now() * 0.008) * 0.06;
      drillRingGroup.scale.setScalar(state.drill.targetR * pulse);
    } else {
      drillRingGroup.visible = false;
    }

    if (hawkGroup.visible) {
      const p = 1.0 + Math.sin(performance.now() * 0.01) * 0.14;
      hawkHalo.scale.setScalar(p);
    }
  }

  return {
    shuttle,
    clearTrail,
    spawnShockwave,
    spawnBurst,
    spawnFloorBounce,
    showHawkEye,
    hideHawkEye,
    updateFx
  };
}
