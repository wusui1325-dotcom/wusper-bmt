import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BWF, QUALITY_PRESETS } from '../config/constants.js';
import {
  createHardwoodMaps,
  createBwfCourtMaps,
  createNetTexture,
  createLedBoardTexture,
  createJumbotron
} from '../graphics/textures.js';
import { createVolumetricBeamMaterial, createDustMotes } from '../graphics/shaders.js';

export function buildChampionshipArena(scene, arenaCfg, sharedMats, qualityId = 'high') {
  const qPreset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.high;
  const aniso = qPreset.anisotropy;
  const group = new THREE.Group();
  scene.add(group);

  // 1. Varnished Hardwood Floor (Normal + Roughness)
  let mapleMaps = createHardwoodMaps(arenaCfg.apronHex, aniso);
  const outerFloorMat = new THREE.MeshStandardMaterial({
    map: mapleMaps.map,
    normalMap: mapleMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: mapleMaps.roughnessMap,
    roughness: 0.92,
    metalness: 0.05
  });
  const outerFloor = new THREE.Mesh(new THREE.PlaneGeometry(54, 64), outerFloorMat);
  outerFloor.rotation.x = -Math.PI / 2;
  outerFloor.position.y = -0.022;
  outerFloor.receiveShadow = true;
  group.add(outerFloor);

  // 2. Official BWF Regulation PVC Tournament Mat (13.4m x 6.1m painted lines inside 8.6m x 17.6m mat)
  let courtMaps = createBwfCourtMaps(arenaCfg, aniso);
  const courtMat = new THREE.MeshPhysicalMaterial({
    map: courtMaps.map,
    normalMap: courtMaps.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: courtMaps.roughnessMap,
    roughness: 0.72,
    metalness: 0.02,
    clearcoat: 0.10, // faint stadium sheen on court mat!
    clearcoatRoughness: 0.55
  });
  const courtMesh = new THREE.Mesh(new RoundedBoxGeometry(BWF.MAT_W, 0.022, BWF.MAT_L, 2, 0.008), courtMat);
  courtMesh.position.y = -0.011;
  courtMesh.receiveShadow = true;
  group.add(courtMesh);

  // 3. Dynamic Catenary Net Assembly with Real Spring-Wave Ripple!
  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, metalness: 0.86 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.78 });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    normalMap: sharedMats.fabricNormal,
    roughness: 0.78
  });

  [-BWF.DOUBLES_HALF_W - 0.05, BWF.DOUBLES_HALF_W + 0.05].forEach(x => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, BWF.NET_POST_H + 0.03, 16), postMat);
    post.position.set(x, (BWF.NET_POST_H + 0.03) / 2, 0);
    post.castShadow = true;
    group.add(post);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 14), brassMat);
    cap.position.set(x, BWF.NET_POST_H + 0.03, 0);
    group.add(cap);

    // Tension ratchet housing
    const ratchet = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.08, 0.06, 2, 0.01), postMat);
    ratchet.position.set(x + Math.sign(x) * 0.042, BWF.NET_POST_H - 0.34, 0);
    group.add(ratchet);

    // Weighted rolling base block
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.085, 0.44, 2, 0.018), postMat);
    base.position.set(x + Math.sign(x) * 0.16, 0.042, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const sideTape = new THREE.Mesh(new THREE.BoxGeometry(0.042, BWF.NET_MESH_H, 0.02), tapeMat);
    sideTape.position.set(x - Math.sign(x) * 0.035, BWF.NET_POST_H - BWF.NET_MESH_H / 2, 0);
    group.add(sideTape);
  });

  // Deformable catenary net geometry
  const netW = BWF.DOUBLES_W + 0.08;
  const netGeo = new THREE.PlaneGeometry(netW, BWF.NET_MESH_H, 32, 8);
  const netBasePos = new Float32Array(netGeo.attributes.position.array.length);
  const nPos = netGeo.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const nx = nPos.getX(i) / (BWF.DOUBLES_HALF_W);
    const sag = (1 - Math.min(1, nx * nx)) * (BWF.NET_POST_H - BWF.NET_CENTER_H);
    nPos.setY(i, nPos.getY(i) - sag);
    netBasePos[i * 3] = nPos.getX(i);
    netBasePos[i * 3 + 1] = nPos.getY(i);
    netBasePos[i * 3 + 2] = nPos.getZ(i);
  }
  netGeo.computeVertexNormals();

  const netMesh = new THREE.Mesh(
    netGeo,
    new THREE.MeshStandardMaterial({
      map: createNetTexture(),
      transparent: true,
      side: THREE.DoubleSide,
      roughness: 0.90
    })
  );
  netMesh.position.set(0, BWF.NET_POST_H - BWF.NET_MESH_H / 2, 0);
  group.add(netMesh);

  // Deformable top white tape following exact catenary curve
  const tapeGeo = new THREE.BoxGeometry(netW + 0.04, BWF.NET_TAPE_H, 0.022, 32, 1, 1);
  const tapeBasePos = new Float32Array(tapeGeo.attributes.position.array.length);
  const tPos = tapeGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const nx = tPos.getX(i) / (BWF.DOUBLES_HALF_W);
    const sag = (1 - Math.min(1, nx * nx)) * (BWF.NET_POST_H - BWF.NET_CENTER_H);
    tPos.setY(i, tPos.getY(i) - sag);
    tapeBasePos[i * 3] = tPos.getX(i);
    tapeBasePos[i * 3 + 1] = tPos.getY(i);
    tapeBasePos[i * 3 + 2] = tPos.getZ(i);
  }
  const topTape = new THREE.Mesh(tapeGeo, tapeMat);
  topTape.position.set(0, BWF.NET_POST_H - 0.02, 0);
  topTape.castShadow = true;
  group.add(topTape);

  // Net ripple spring state
  const netWave = { active: false, x: 0, y: 0, amp: 0, t: 0, dirZ: 1 };
  function triggerNetRipple(hitX, hitY, strength = 0.08, dirZ = 1) {
    netWave.active = true;
    netWave.x = hitX;
    netWave.y = hitY - (BWF.NET_POST_H - BWF.NET_MESH_H / 2);
    netWave.amp = Math.min(0.16, strength);
    netWave.t = 0;
    netWave.dirZ = dirZ >= 0 ? 1 : -1;
  }

  function updateNetWave(dt) {
    if (!netWave.active) return;
    netWave.t += dt;
    const decay = Math.exp(-netWave.t * 4.5);
    if (decay < 0.015) {
      netWave.active = false;
      for (let i = 0; i < nPos.count; i++) nPos.setZ(i, netBasePos[i * 3 + 2]);
      for (let i = 0; i < tPos.count; i++) tPos.setZ(i, tapeBasePos[i * 3 + 2]);
      nPos.needsUpdate = true;
      tPos.needsUpdate = true;
      return;
    }
    const wave = Math.sin(netWave.t * 28) * netWave.amp * decay * netWave.dirZ;
    for (let i = 0; i < nPos.count; i++) {
      const dx = netBasePos[i * 3] - netWave.x;
      const dy = netBasePos[i * 3 + 1] - netWave.y;
      const falloff = Math.exp(-(dx * dx * 0.9 + dy * dy * 2.2));
      nPos.setZ(i, netBasePos[i * 3 + 2] + wave * falloff);
    }
    for (let i = 0; i < tPos.count; i++) {
      const dx = tapeBasePos[i * 3] - netWave.x;
      const falloff = Math.exp(-(dx * dx * 0.9));
      tPos.setZ(i, tapeBasePos[i * 3 + 2] + wave * falloff * 0.7);
    }
    nPos.needsUpdate = true;
    tPos.needsUpdate = true;
  }

  // 4. Scrolling Perimeter Digital LED Boards
  let ledBackTex = createLedBoardTexture(
    `${arenaCfg.subtitle}   ·   BWF WORLD TOUR   ·   LIVE`,
    arenaCfg.boardBg, arenaCfg.accentHex, arenaCfg.secondaryHex
  );
  let ledSideTex = createLedBoardTexture(
    `WUSPER BMT PRO   ·   OFFICIAL CHAMPIONSHIP COURT`,
    arenaCfg.boardBg, arenaCfg.secondaryHex, arenaCfg.accentHex
  );
  const backBoardMat = new THREE.MeshStandardMaterial({
    map: ledBackTex,
    emissiveMap: ledBackTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.42,
    roughness: 0.28
  });
  const sideBoardMat = new THREE.MeshStandardMaterial({
    map: ledSideTex,
    emissiveMap: ledSideTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.36,
    roughness: 0.28
  });
  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.92, 0.20), backBoardMat);
  backBoard.position.set(0, 0.46, -10.4);
  group.add(backBoard);
  [-7.2, 7.2].forEach(sx => {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.86, 20.6), sideBoardMat);
    sb.position.set(sx, 0.43, 0);
    group.add(sb);
  });

  // Behind player subtle safety barrier
  const rearLowBoard = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.88, 0.20), backBoardMat);
  rearLowBoard.position.set(0, 0.44, 10.4);
  group.add(rearLowBoard);

  // 5. Architectural Arena Walls, Acoustic Timber Slats, VIP Glass Skybox & Overhead Truss
  const wallMat = new THREE.MeshStandardMaterial({ color: arenaCfg.wallHex, roughness: 0.88, metalness: 0.08 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(48, 17), wallMat);
  backWall.position.set(0, 8.2, -19.2);
  group.add(backWall);

  [-19.5, 19.5].forEach(wx => {
    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(52, 17), wallMat);
    sideWall.rotation.y = wx < 0 ? Math.PI / 2 : -Math.PI / 2;
    sideWall.position.set(wx, 8.2, 0);
    group.add(sideWall);
  });

  const rearWall = new THREE.Mesh(new THREE.PlaneGeometry(48, 17), wallMat);
  rearWall.rotation.y = Math.PI;
  rearWall.position.set(0, 8.2, 19.2);
  group.add(rearWall);

  // Acoustic timber slats behind VIP gallery
  const slatMat = new THREE.MeshStandardMaterial({ color: 0x7c5430, roughness: 0.72 });
  const slatMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 12, 0.14), slatMat, 27);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 27; i++) {
    dummy.position.set(-19.5 + i * 1.5, 6.8, -19.0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    slatMesh.setMatrixAt(i, dummy.matrix);
  }
  slatMesh.instanceMatrix.needsUpdate = true;
  group.add(slatMesh);

  // Glass VIP Skybox gallery strip above back spectator stands
  const skyboxGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 2.2),
    new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      metalness: 0.15,
      roughness: 0.08,
      transmission: 0.15,
      transparent: true,
      opacity: 0.34,
      emissive: new THREE.Color(arenaCfg.accentNum),
      emissiveIntensity: 0.08
    })
  );
  skyboxGlass.position.set(0, 6.2, -18.2);
  group.add(skyboxGlass);

  // Glowing horizontal architectural neon accent line
  const accentStripMat = new THREE.MeshBasicMaterial({ color: arenaCfg.accentNum });
  const backAccentStrip = new THREE.Mesh(new THREE.BoxGeometry(24, 0.06, 0.08), accentStripMat);
  backAccentStrip.position.set(0, 5.05, -18.15);
  group.add(backAccentStrip);

  // 6. Giant Wall LED Jumbotron Scoreboard
  let jumbotron = createJumbotron(arenaCfg);
  const sbFrame = new THREE.Mesh(
    new RoundedBoxGeometry(9.2, 2.85, 0.34, 2, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x0b1019, roughness: 0.3, metalness: 0.72 })
  );
  sbFrame.position.set(0, 7.6, -17.9);
  group.add(sbFrame);
  const sbFaceMat = new THREE.MeshBasicMaterial({ map: jumbotron.tex });
  const sbFace = new THREE.Mesh(new THREE.PlaneGeometry(8.7, 2.45), sbFaceMat);
  sbFace.position.set(0, 7.6, -17.71);
  group.add(sbFace);

  // 7. Tiered Spectator Stands + Railings + 400+ Instanced Animated Crowd + Camera Flashes!
  const standMat = new THREE.MeshStandardMaterial({ color: arenaCfg.standHex, roughness: 0.84 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.32, metalness: 0.72 });
  const spectatorData = [];
  const skinPalette = [0xe8be9e, 0xd8a47f, 0xc68b64, 0xf0cbb0, 0xa87450];

  for (let row = 0; row < 6; row++) {
    const y = 0.58 + row * 0.72;
    const zBack = -11.9 - row * 1.12;
    const tier = new THREE.Mesh(new THREE.BoxGeometry(25.0, 0.64, 1.04), standMat);
    tier.position.set(0, y, zBack);
    tier.receiveShadow = true;
    group.add(tier);

    // Subtle safety railing on first row
    if (row === 0) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(24.8, 0.04, 0.04), railMat);
      rail.position.set(0, y + 0.78, zBack + 0.52);
      group.add(rail);
    }

    for (let s = -11.6; s <= 11.6; s += 0.86) {
      if (Math.abs(s) < 0.7 || Math.abs(Math.abs(s) - 6.2) < 0.6) continue; // concrete stair aisles!
      if (((Math.abs(Math.round(s * 10)) + row * 7) % 10) > 7) continue;
      spectatorData.push({
        x: s + (Math.random() - 0.5) * 0.14,
        y: y + 0.50,
        z: zBack + 0.10,
        ry: 0,
        phase: Math.random() * Math.PI * 2,
        scaleY: 0.90 + Math.random() * 0.22,
        colIdx: (Math.abs(Math.round(s * 3)) + row) % arenaCfg.seatPalette.length,
        skin: skinPalette[(Math.abs(Math.round(s * 5)) + row) % skinPalette.length]
      });
    }

    [-1, 1].forEach(side => {
      const xSide = side * (9.0 + row * 1.12);
      const sideTier = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.64, 24), standMat);
      sideTier.position.set(xSide, y, 0);
      sideTier.receiveShadow = true;
      group.add(sideTier);

      for (let sz = -10.5; sz <= 10.5; sz += 1.15) {
        if (Math.abs(sz) < 0.8) continue;
        if (((Math.abs(Math.round(sz * 10)) + row * 5) % 10) > 6) continue;
        spectatorData.push({
          x: xSide - side * 0.12,
          y: y + 0.50,
          z: sz,
          ry: side > 0 ? -Math.PI / 2 : Math.PI / 2,
          phase: Math.random() * Math.PI * 2,
          scaleY: 0.90 + Math.random() * 0.22,
          colIdx: (Math.abs(Math.round(sz * 2)) + row) % arenaCfg.seatPalette.length,
          skin: skinPalette[(Math.abs(Math.round(sz * 3)) + row) % skinPalette.length]
        });
      }
    });
  }

  const totalCrowd = spectatorData.length;
  const crowdBodies = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.18, 0.22, 4, 8),
    new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.0 }),
    totalCrowd
  );
  const crowdHeads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.12, 8, 8),
    new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.0 }),
    totalCrowd
  );
  const tmpCol = new THREE.Color();

  function colorizeCrowd(palette) {
    for (let i = 0; i < totalCrowd; i++) {
      crowdBodies.setColorAt(i, tmpCol.setHex(palette[spectatorData[i].colIdx % palette.length]));
      crowdHeads.setColorAt(i, tmpCol.setHex(spectatorData[i].skin));
    }
    if (crowdBodies.instanceColor) crowdBodies.instanceColor.needsUpdate = true;
    if (crowdHeads.instanceColor) crowdHeads.instanceColor.needsUpdate = true;
  }
  colorizeCrowd(arenaCfg.seatPalette);

  function updateCrowd(cheerAmp, timeVal) {
    for (let i = 0; i < totalCrowd; i++) {
      const sp = spectatorData[i];
      const breathe = Math.sin(timeVal * 0.18 + sp.phase) * 0.015;
      const hop = cheerAmp > 0 ? Math.abs(Math.sin(timeVal * 0.95 + sp.phase)) * 0.19 * cheerAmp : 0;
      dummy.position.set(sp.x, sp.y + hop + breathe, sp.z);
      dummy.rotation.set(0, sp.ry, 0);
      dummy.scale.set(1.05, sp.scaleY, 0.82);
      dummy.updateMatrix();
      crowdBodies.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sp.x, sp.y + 0.31 * sp.scaleY + hop + breathe, sp.z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      crowdHeads.setMatrixAt(i, dummy.matrix);
    }
    crowdBodies.instanceMatrix.needsUpdate = true;
    crowdHeads.instanceMatrix.needsUpdate = true;
  }
  updateCrowd(0, 0);
  group.add(crowdBodies);
  group.add(crowdHeads);

  // Camera flash pops in the stands (excitement on winners!)
  const flashGeo = new THREE.BufferGeometry();
  const flashCount = 12;
  const flashPos = new Float32Array(flashCount * 3);
  flashGeo.setAttribute('position', new THREE.BufferAttribute(flashPos, 3));
  const flashMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.72,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const cameraFlashes = new THREE.Points(flashGeo, flashMat);
  group.add(cameraFlashes);
  let flashTimer = 0;

  function triggerCameraFlashes() {
    for (let i = 0; i < flashCount; i++) {
      const pick = spectatorData[Math.floor(Math.random() * totalCrowd)];
      flashPos[i * 3] = pick.x;
      flashPos[i * 3 + 1] = pick.y + 0.36;
      flashPos[i * 3 + 2] = pick.z + (pick.z < 0 ? 0.2 : 0);
    }
    flashGeo.attributes.position.needsUpdate = true;
    flashTimer = 0.65;
  }

  // 8. Umpire Chair + Seated Umpire (Head tracks shuttle!) + Line Judge
  const chair = new THREE.Group();
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.82 });
  const darkSeatMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.62 });
  [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.95, 8), aluMat);
    leg.position.set(lx, 0.975, lz); leg.castShadow = true; chair.add(leg);
  });
  for (let r = 0; r < 4; r++) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.52, 6), aluMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, 0.35 + r * 0.40, 0.26);
    chair.add(rung);
  }
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.60, 0.08, 0.54, 2, 0.02), darkSeatMat);
  seat.position.set(0, 1.95, 0); chair.add(seat);
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.52, 0.54, 2, 0.02), darkSeatMat);
  back.position.set(-0.26, 2.24, 0); chair.add(back);

  // Umpire figure
  const umpTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.26, 6, 10), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }));
  umpTorso.position.set(-0.04, 2.26, 0); chair.add(umpTorso);
  const umpHead = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), sharedMats.skinMat);
  umpHead.position.set(-0.02, 2.62, 0); chair.add(umpHead);
  chair.position.set(-4.35, 0, 0);
  group.add(chair);

  // Shuttle tube dispenser + towel boxes
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.60, 14), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 }));
  tube.position.set(4.15, 0.30, 0); group.add(tube);
  const tubeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 14), accentStripMat);
  tubeCap.position.set(4.15, 0.59, 0); group.add(tubeCap);

  // 9. Dark Ceiling Deck, Steel Truss Gantries, LED Floodlights, Volumetric GLSL God-Rays & Dust Motes
  const ceilingMat = new THREE.MeshStandardMaterial({ color: arenaCfg.ceilingHex, roughness: 0.94, side: THREE.DoubleSide });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(50, 52), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 13.6, 0);
  group.add(ceiling);

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.38, metalness: 0.74 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x182230, roughness: 0.32, metalness: 0.68 });
  const panelMat = new THREE.MeshBasicMaterial({ color: arenaCfg.keyLightColor });

  const beamMat = createVolumetricBeamMaterial(arenaCfg.beamColor, arenaCfg.beamOpacity);
  const lightShafts = [];

  [-8.5, -2.8, 2.8, 8.5].forEach(z => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(28, 0.34, 0.28), trussMat);
    beam.position.set(0, 12.2, z);
    group.add(beam);

    [-4.8, 4.8].forEach(x => {
      const h = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 1.0), housingMat);
      h.position.set(x, 11.92, z);
      group.add(h);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 0.8), panelMat);
      panel.position.set(x, 11.83, z);
      group.add(panel);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 4.8, 11.8, 20, 1, true), beamMat);
      shaft.position.set(x, 5.9, z);
      shaft.visible = qPreset.shafts;
      group.add(shaft);
      lightShafts.push(shaft);
    });
  });

  const dustMotes = createDustMotes(qPreset.dustCount, arenaCfg.beamColor);
  group.add(dustMotes);

  // Per-frame ambient animation updater
  let ambientT = 0;
  function updateAmbient(dt, cheerAmp, shuttle) {
    ambientT += dt;
    beamMat.uniforms.uTime.value = ambientT;
    dustMotes.material.uniforms.uTime.value = ambientT;
    ledBackTex.offset.x = (ambientT * 0.032) % 1;
    ledSideTex.offset.x = (ambientT * 0.025) % 1;
    updateNetWave(dt);

    // Subtle crowd breathing + celebratory jump wave
    if (cheerAmp > 0 || Math.floor(ambientT * 8) !== Math.floor((ambientT - dt) * 8)) {
      updateCrowd(cheerAmp, ambientT * 9);
    }

    // Occasional camera flashes fading out
    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - dt);
      flashMat.opacity = Math.sin((flashTimer / 0.65) * Math.PI) * 0.92;
    } else {
      flashMat.opacity = 0;
    }

    // Umpire head gently tracks shuttle
    if (shuttle && shuttle.active) {
      umpHead.lookAt(shuttle.x, Math.max(1.2, shuttle.y), shuttle.z);
    }
  }

  function applyQuality(qId) {
    const p = QUALITY_PRESETS[qId] || QUALITY_PRESETS.high;
    lightShafts.forEach(s => { s.visible = p.shafts; });
    dustMotes.visible = p.dustCount > 80;
  }

  function applyArenaTheme(nextCfg) {
    mapleMaps.map.dispose(); mapleMaps.normalMap.dispose(); mapleMaps.roughnessMap.dispose();
    mapleMaps = createHardwoodMaps(nextCfg.apronHex, aniso);
    outerFloorMat.map = mapleMaps.map;
    outerFloorMat.normalMap = mapleMaps.normalMap;
    outerFloorMat.roughnessMap = mapleMaps.roughnessMap;
    outerFloorMat.needsUpdate = true;

    courtMaps.map.dispose(); courtMaps.normalMap.dispose(); courtMaps.roughnessMap.dispose();
    courtMaps = createBwfCourtMaps(nextCfg, aniso);
    courtMat.map = courtMaps.map;
    courtMat.normalMap = courtMaps.normalMap;
    courtMat.roughnessMap = courtMaps.roughnessMap;
    courtMat.needsUpdate = true;

    ledBackTex.dispose();
    ledSideTex.dispose();
    ledBackTex = createLedBoardTexture(`${nextCfg.subtitle}   ·   BWF WORLD TOUR   ·   LIVE`, nextCfg.boardBg, nextCfg.accentHex, nextCfg.secondaryHex);
    ledSideTex = createLedBoardTexture(`WUSPER BMT PRO   ·   OFFICIAL CHAMPIONSHIP COURT`, nextCfg.boardBg, nextCfg.secondaryHex, nextCfg.accentHex);
    backBoardMat.map = ledBackTex; backBoardMat.emissiveMap = ledBackTex; backBoardMat.needsUpdate = true;
    sideBoardMat.map = ledSideTex; sideBoardMat.emissiveMap = ledSideTex; sideBoardMat.needsUpdate = true;

    wallMat.color.setHex(nextCfg.wallHex);
    standMat.color.setHex(nextCfg.standHex);
    ceilingMat.color.setHex(nextCfg.ceilingHex);
    accentStripMat.color.setHex(nextCfg.accentNum);
    panelMat.color.setHex(nextCfg.keyLightColor);
    beamMat.uniforms.uColor.value.setHex(nextCfg.beamColor);
    beamMat.uniforms.uOpacity.value = nextCfg.beamOpacity;
    dustMotes.material.uniforms.uColor.value.setHex(nextCfg.beamColor);

    colorizeCrowd(nextCfg.seatPalette);
    jumbotron.tex.dispose();
    jumbotron = createJumbotron(nextCfg);
    sbFaceMat.map = jumbotron.tex;
    sbFaceMat.needsUpdate = true;
  }

  return {
    group,
    getJumbotron: () => jumbotron,
    triggerNetRipple,
    triggerCameraFlashes,
    updateAmbient,
    applyQuality,
    applyArenaTheme
  };
}
