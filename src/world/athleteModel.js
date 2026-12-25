import * as THREE from 'three';
import { createJerseyTexture } from '../graphics/textures.js';
import { buildProRacket } from './racketModel.js';

export function buildAthlete(scene, sharedMats, cfg, isPlayerSide = false) {
  const root = new THREE.Group();

  const skinMat = sharedMats.skinMat.clone();
  if (cfg.skinTint) skinMat.color.setHex(cfg.skinTint);

  const jerseyMat = new THREE.MeshPhysicalMaterial({
    map: createJerseyTexture(cfg.jerseyHex, cfg.stripeHex, cfg.number || '01'),
    normalMap: sharedMats.fabricNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.78,
    sheen: 0.25,
    sheenRoughness: 0.7
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: cfg.shortsHex || 0x0f172a,
    normalMap: sharedMats.fabricNormal,
    roughness: 0.82
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.accentHex || 0x10b981,
    normalMap: sharedMats.fabricNormal,
    roughness: 0.64
  });
  const terryMat = new THREE.MeshStandardMaterial({
    color: cfg.accentHex || 0x10b981,
    normalMap: sharedMats.terryNormal,
    roughness: 0.90
  });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, normalMap: sharedMats.terryNormal, roughness: 0.86 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.52 });
  const gumMat = new THREE.MeshStandardMaterial({ color: 0xb87534, roughness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairHex || 0x1a1d24, roughness: 0.84 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x040b08, transparent: true, opacity: 0.36, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.012;
  root.add(contactShadow);

  const calfGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.038, 0.00),
    new THREE.Vector2(0.044, 0.09),
    new THREE.Vector2(0.064, 0.22),
    new THREE.Vector2(0.060, 0.32),
    new THREE.Vector2(0.055, 0.36)
  ], 14);

  function makeLeg(xOff) {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0.82, 0);
    hip.add(new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), shortsMat));
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.24, 6, 12), shortsMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    hip.add(knee);
    knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), skinMat));
    const calf = new THREE.Mesh(calfGeo, skinMat);
    calf.position.y = -0.36;
    calf.castShadow = true;
    knee.add(calf);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.044, 0.11, 12), sockMat);
    sock.position.y = -0.34;
    knee.add(sock);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.07, 0.26), shoeMat);
    shoe.position.set(0, -0.39, -0.042);
    shoe.castShadow = true;
    knee.add(shoe);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), accentMat);
    toe.scale.set(1.0, 0.56, 1.15);
    toe.position.set(0, -0.40, -0.145);
    knee.add(toe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.018, 0.275), gumMat);
    sole.position.set(0, -0.432, -0.042);
    knee.add(sole);

    root.add(hip);
    return { hip, knee };
  }

  const leftLeg = makeLeg(-0.135);
  const rightLeg = makeLeg(0.135);

  const body = new THREE.Group();
  body.position.y = 0.82;
  root.add(body);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.20, 0.20, 16), shortsMat);
  pelvis.position.y = 0.08;
  pelvis.castShadow = true;
  body.add(pelvis);

  const torsoGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.175, 0.00),
    new THREE.Vector2(0.188, 0.12),
    new THREE.Vector2(0.228, 0.34),
    new THREE.Vector2(0.256, 0.52),
    new THREE.Vector2(0.210, 0.58)
  ], 20);
  const torso = new THREE.Mesh(torsoGeo, jerseyMat);
  torso.scale.set(1.0, 1.0, 0.78);
  torso.position.y = 0.18;
  torso.rotation.y = Math.PI;
  torso.castShadow = true;
  body.add(torso);

  [-0.245, 0.245].forEach(sx => {
    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), accentMat);
    delt.position.set(sx, 0.68, 0);
    body.add(delt);
  });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.02, 8, 18), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.745;
  body.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.064, 0.12, 12), skinMat);
  neck.position.y = 0.80;
  body.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.96;
  body.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 20), skinMat);
  head.scale.set(0.92, 1.06, 0.96);
  head.castShadow = true;
  headGroup.add(head);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.04, 6), skinMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, -0.006, -0.148);
  headGroup.add(nose);

  [-0.046, 0.046].forEach(ex => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeMat);
    eye.position.set(ex, 0.016, -0.135);
    headGroup.add(eye);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.012), hairMat);
    brow.position.set(ex, 0.043, -0.138);
    headGroup.add(brow);
  });

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.158, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.scale.set(0.95, 1.06, 1.02);
  hair.position.y = 0.022;
  headGroup.add(hair);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.147, 0.017, 8, 22), terryMat);
  band.rotation.x = Math.PI / 2 - 0.1;
  band.position.y = 0.044;
  headGroup.add(band);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.29, 0.68, 0);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.058, 0.15, 12), accentMat);
  lSleeve.position.y = -0.06; leftArm.add(lSleeve);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.16, 6, 10), skinMat);
  lUpper.position.y = -0.19; lUpper.castShadow = true; leftArm.add(lUpper);
  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.31, 0); leftArm.add(leftElbow);
  const lFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.16, 6, 10), skinMat);
  lFore.position.y = -0.11; lFore.castShadow = true; leftElbow.add(lFore);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 10), skinMat);
  lHand.position.y = -0.23; leftElbow.add(lHand);
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.29, 0.68, 0);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.058, 0.15, 12), accentMat);
  rSleeve.position.y = -0.06; rightArm.add(rSleeve);
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.16, 6, 10), skinMat);
  rUpper.position.y = -0.19; rUpper.castShadow = true; rightArm.add(rUpper);
  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.31, 0); rightArm.add(rightElbow);
  const rFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.16, 6, 10), skinMat);
  rFore.position.y = -0.11; rFore.castShadow = true; rightElbow.add(rFore);
  const wb = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.040, 0.055, 12), terryMat);
  wb.position.y = -0.20; rightElbow.add(wb);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), skinMat);
  rHand.position.y = -0.23; rightElbow.add(rHand);

  const racket = buildProRacket(sharedMats, cfg.accentHex || 0x10b981);
  racket.group.position.set(0, -0.24, 0);
  racket.group.rotation.x = -Math.PI / 2.2;
  rightElbow.add(racket.group);
  body.add(rightArm);

  root.rotation.y = isPlayerSide ? 0 : Math.PI;
  scene.add(root);

  function updateTheme(nextCfg) {
    jerseyMat.map.dispose();
    jerseyMat.map = createJerseyTexture(nextCfg.jerseyHex, nextCfg.stripeHex, nextCfg.number || '01');
    jerseyMat.needsUpdate = true;
    shortsMat.color.setHex(nextCfg.shortsHex || 0x0f172a);
    accentMat.color.setHex(nextCfg.accentHex || 0x10b981);
    terryMat.color.setHex(nextCfg.accentHex || 0x10b981);
    hairMat.color.setHex(nextCfg.hairHex || 0x1a1d24);
    skinMat.color.setHex(nextCfg.skinTint || 0xffffff);
    racket.applyRacketStyle(nextCfg.accentHex || 0x10b981);
  }

  function updatePose(pState, shuttle, isPlayer, dt) {
    root.position.set(pState.x, pState.y, pState.z);
    root.rotation.y = isPlayer ? 0 : Math.PI;
    contactShadow.position.y = -pState.y + 0.012;
    contactShadow.scale.setScalar(Math.max(0.55, 1 - pState.y * 0.16));

    const spd = Math.hypot(pState.vx, pState.vz);
    const now = performance.now() * 0.005;

    let bodyRotX = pState.lungeTimer > 0 ? 0.42 : Math.min(0.18, spd * 0.025);
    let bodyRotY = 0;
    let bodyRotZ = Math.max(-0.22, Math.min(0.22, -(isPlayer ? pState.vx : -pState.vx) * 0.03));
    let lArmX = -0.25, lArmZ = 0.34, lElbX = -0.45;
    let rArmX = -0.52, rArmZ = -0.24, rElbX = -0.42, rRackZ = 0;

    if (pState.lungeTimer > 0) {
      leftLeg.hip.rotation.x = 0.68; leftLeg.knee.rotation.x = 0.46;
      rightLeg.hip.rotation.x = -0.85; rightLeg.knee.rotation.x = 0.94;
      body.position.y = 0.66;
      lArmX = 0.58; lArmZ = 0.66;
    } else if (pState.y > 0.05) {
      const air = Math.min(1, pState.swingTimer > 0 ? 1 - pState.swingTimer / pState.swingDur : 0.5);
      leftLeg.hip.rotation.x = -0.45 + air * 0.85;
      rightLeg.hip.rotation.x = 0.45 - air * 0.95;
      leftLeg.knee.rotation.x = 0.85;
      rightLeg.knee.rotation.x = 0.80;
      body.position.y = 0.82;
    } else if (spd > 0.3) {
      pState.walkCycle += dt * spd * 3.1;
      const stride = Math.sin(pState.walkCycle) * 0.56;
      leftLeg.hip.rotation.x = stride; rightLeg.hip.rotation.x = -stride;
      leftLeg.knee.rotation.x = Math.max(0, -stride) * 0.9;
      rightLeg.knee.rotation.x = Math.max(0, stride) * 0.9;
      body.position.y = 0.82 + Math.abs(Math.sin(pState.walkCycle)) * 0.045;
    } else {
      leftLeg.hip.rotation.x *= 0.82; rightLeg.hip.rotation.x *= 0.82;
      leftLeg.knee.rotation.x += (0.16 - leftLeg.knee.rotation.x) * Math.min(1, dt * 10);
      rightLeg.knee.rotation.x += (0.16 - rightLeg.knee.rotation.x) * Math.min(1, dt * 10);
      body.position.y = 0.80 + Math.sin(now) * 0.014;
    }

    if (pState.swingTimer > 0) {
      const t = 1 - pState.swingTimer / Math.max(0.05, pState.swingDur);
      const st = pState.swingType;
      if (st === 'smash' || st === 'kill') {
        bodyRotX = t < 0.32 ? -0.28 : (-0.28 + (t - 0.32) * 1.1);
        bodyRotY = -0.46 + t * 0.96;
        lArmX = -1.6 + t * 2.2; lArmZ = 0.45; lElbX = -0.3;
        rArmX = -2.85 + t * 3.85; rArmZ = -0.32; rElbX = -0.55 + t * 0.7;
      } else if (st === 'clear' || st === 'serve') {
        bodyRotY = -0.50 + t * 0.86;
        lArmX = -1.35 + t * 1.05; lArmZ = 0.38;
        rArmX = -2.35 + t * 3.1; rArmZ = -0.26; rElbX = -0.45 + t * 0.5;
      } else if (st === 'drop') {
        bodyRotX = 0.16; bodyRotY = -0.25 + t * 0.42;
        rArmX = -1.85 + Math.sin(t * Math.PI * 0.8) * 1.25;
        rArmZ = -0.22; rElbX = -0.35;
      } else if (st === 'drive') {
        bodyRotX = 0.24; bodyRotY = -0.75 + t * 1.5;
        lArmX = 0.3; lArmZ = 0.65;
        rArmX = -1.15; rArmZ = -1.35 + t * 1.85; rElbX = -0.65 + t * 0.6;
      } else if (st === 'lift') {
        bodyRotX = 0.36 - t * 0.24; bodyRotY = -0.2 + t * 0.45;
        rightLeg.hip.rotation.x = -0.64; rightLeg.knee.rotation.x = 0.72;
        rArmX = 0.75 - t * 2.35; rArmZ = -0.18; rElbX = -0.22;
      } else if (st === 'net') {
        bodyRotX = 0.32;
        rightLeg.hip.rotation.x = -0.58; rightLeg.knee.rotation.x = 0.65;
        lArmX = 0.5; lArmZ = 0.55;
        rArmX = -1.25 + Math.sin(t * Math.PI) * 0.35; rArmZ = -0.12; rElbX = -0.2;
        rRackZ = Math.sin(t * Math.PI) * 0.75;
      } else if (st === 'flick') {
        const snap = t < 0.40 ? t * 0.25 : 0.10 + Math.pow((t - 0.40) / 0.60, 0.55) * 0.90;
        bodyRotY = -0.4 + snap * 0.95;
        rArmX = -1.35 + snap * 0.75; rArmZ = -0.85 + snap * 1.25;
        rElbX = -0.6 + snap * 0.55; rRackZ = -0.4 + snap * 0.9;
      }
    } else if (pState.celebrateTimer > 0) {
      const pump = Math.sin(pState.celebrateTimer * 12) * 0.25;
      lArmX = -2.1 + pump; lArmZ = 0.45; lElbX = -1.1;
      rArmX = -1.9 - pump; rArmZ = -0.45; rElbX = -0.8;
    }

    const lf = Math.min(1, dt * 16);
    body.rotation.x += (bodyRotX - body.rotation.x) * lf;
    body.rotation.y += (bodyRotY - body.rotation.y) * lf;
    body.rotation.z += (bodyRotZ - body.rotation.z) * lf;
    leftArm.rotation.x += (lArmX - leftArm.rotation.x) * lf;
    leftArm.rotation.z += (lArmZ - leftArm.rotation.z) * lf;
    leftElbow.rotation.x += (lElbX - leftElbow.rotation.x) * lf;
    rightArm.rotation.x += (rArmX - rightArm.rotation.x) * lf;
    rightArm.rotation.z += (rArmZ - rightArm.rotation.z) * lf;
    rightElbow.rotation.x += (rElbX - rightElbow.rotation.x) * lf;
    racket.group.rotation.z += (rRackZ - racket.group.rotation.z) * lf;

    // Subtle head gaze tracking toward the shuttle
    if (shuttle && shuttle.active) {
      const dx = (shuttle.x - pState.x) * (isPlayer ? 1 : -1);
      const dy = shuttle.y - 1.6;
      const targetYaw = Math.max(-0.55, Math.min(0.55, dx * 0.14));
      const targetPitch = Math.max(-0.32, Math.min(0.45, dy * 0.12));
      headGroup.rotation.y += (targetYaw - headGroup.rotation.y) * Math.min(1, dt * 8);
      headGroup.rotation.x += (targetPitch - headGroup.rotation.x) * Math.min(1, dt * 8);
    }
  }

  return { root, body, headGroup, racket, updatePose, updateTheme };
}
