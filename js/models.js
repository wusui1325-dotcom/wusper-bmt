(function () {
  'use strict';
  window.BMT = window.BMT || {};

  // ------------------------------------------------------------
  // 1. HIGH-CONTRAST TOURNAMENT PMREM ENVIRONMENT MAP
  // ------------------------------------------------------------
  function createStadiumEnvMap(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    // Deep architectural slate-navy arena ceiling & walls so metallic/carbon highlights pop cleanly
    envScene.background = new THREE.Color(0x16202e);

    // Overhead high-intensity warm-white LED floodlight banks
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffaf0 });
    for (let x = -7; x <= 7; x += 3.5) {
      for (let z = -9; z <= 9; z += 4.5) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.1), lampMat);
        p.position.set(x, 8.5, z);
        p.rotation.x = Math.PI / 2;
        envScene.add(p);
      }
    }

    // Subtle emerald court bounce light from below
    const courtBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 22),
      new THREE.MeshBasicMaterial({ color: 0x165e42 })
    );
    courtBounce.rotation.x = -Math.PI / 2;
    courtBounce.position.y = -3.8;
    envScene.add(courtBounce);

    // Warm maple hardwood perimeter bounce
    const woodBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 38),
      new THREE.MeshBasicMaterial({ color: 0x6e4f32 })
    );
    woodBounce.rotation.x = -Math.PI / 2;
    woodBounce.position.y = -4.2;
    envScene.add(woodBounce);

    const rt = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    return rt.texture;
  }

  // ------------------------------------------------------------
  // 2. SHARED PBR MATERIALS LIBRARY (ZERO PLASTIC!)
  // ------------------------------------------------------------
  function createSharedMaterials() {
    const T = window.BMT.Textures;
    const carbon = T.createCarbonFiberMaps();
    const grip = T.createOvergripMaps();
    const skin = T.createSkinMaps();
    const fabricBump = T.createFabricBumpMap(false);
    const terryBump = T.createFabricBumpMap(true);
    const stringBedTex = T.createStringBedTexture();

    return {
      carbon,
      grip,
      skin,
      fabricBump,
      terryBump,
      stringBedTex,
      skinMat: new THREE.MeshStandardMaterial({
        map: skin.map,
        bumpMap: skin.bumpMap,
        bumpScale: 0.0022,
        roughnessMap: skin.roughnessMap,
        roughness: 1.0,
        metalness: 0.0
      }),
      nailMat: new THREE.MeshStandardMaterial({
        color: 0xf2d2be,
        roughness: 0.34,
        metalness: 0.02
      }),
      gripMat: new THREE.MeshStandardMaterial({
        map: grip.map,
        bumpMap: grip.bumpMap,
        bumpScale: 0.0045,
        roughness: 0.88,
        metalness: 0.02
      }),
      carbonShaftMat: new THREE.MeshStandardMaterial({
        map: carbon.map,
        bumpMap: carbon.bumpMap,
        bumpScale: 0.002,
        roughness: 0.28,
        metalness: 0.42
      })
    };
  }

  // ------------------------------------------------------------
  // 3. PRO-GRADE ISOMETRIC CARBON-FIBER BADMINTON RACKET
  // ------------------------------------------------------------
  function buildDetailedRacket(accentHex, sharedMats) {
    const racket = new THREE.Group();

    // Octagonal beveled badminton handle with spiral PU overgrip
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0175, 0.0195, 0.20, 8),
      sharedMats.gripMat
    );
    grip.position.y = 0.10;
    racket.add(grip);

    // Metallic butt cap with accent ring
    const buttCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0205, 0.021, 0.018, 8),
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.28, metalness: 0.55 })
    );
    buttCap.position.y = -0.002;
    racket.add(buttCap);

    // Grip finishing tape collar
    const finishTape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0182, 0.0182, 0.016, 12),
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.48, metalness: 0.12 })
    );
    finishTape.position.y = 0.202;
    racket.add(finishTape);

    // Aerodynamic tapered cone cap
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0075, 0.0175, 0.068, 12),
      new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.30, metalness: 0.35 })
    );
    cone.position.y = 0.242;
    racket.add(cone);

    // Ultra-slim 3K carbon-fiber shaft
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0052, 0.0062, 0.295, 10),
      sharedMats.carbonShaftMat
    );
    shaft.position.y = 0.415;
    racket.add(shaft);

    // Sculpted reinforced T-joint
    const tJoint = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.0085, 0.036, 12),
      new THREE.MeshStandardMaterial({ color: 0x141a22, roughness: 0.26, metalness: 0.52 })
    );
    tJoint.position.y = 0.562;
    racket.add(tJoint);

    // True ISOMETRIC aerodynamic frame (flattened top shoulders, NOT a generic round torus!)
    const isoPts = [];
    const segs = 36;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const sx = Math.sin(a);
      const cy = Math.cos(a);
      // Superellipse shaping for authentic Yonex-style isometric head
      const rx = Math.sign(sx) * Math.pow(Math.abs(sx), 0.88) * 0.122;
      let ry = Math.sign(cy) * Math.pow(Math.abs(cy), 0.90) * 0.158;
      if (cy > 0.65) ry *= 0.96; // subtle isometric top flatten
      isoPts.push(new THREE.Vector3(rx, 0.728 + ry, 0));
    }
    const isoCurve = new THREE.CatmullRomCurve3(isoPts, true);
    const frameGeo = new THREE.TubeGeometry(isoCurve, 44, 0.0095, 8, true);
    const frameMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      map: sharedMats.carbon.map,
      bumpMap: sharedMats.carbon.bumpMap,
      bumpScale: 0.0018,
      metalness: 0.48,
      roughness: 0.26
    });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.castShadow = true;
    racket.add(frame);

    // Subtle dark carbon bumper accents at 3 & 9 o'clock + top grommet strip
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.3 });
    [-0.122, 0.122].forEach(bx => {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.068, 0.021), accentMat);
      bumper.position.set(bx, 0.73, 0);
      racket.add(bumper);
    });

    // High-tension string bed with stencil logo
    const strings = new THREE.Mesh(
      new THREE.CircleGeometry(0.118, 28),
      new THREE.MeshBasicMaterial({
        map: sharedMats.stringBedTex,
        transparent: true,
        opacity: 0.80,
        side: THREE.DoubleSide
      })
    );
    strings.scale.set(1.0, 1.29, 1);
    strings.position.y = 0.728;
    racket.add(strings);

    return racket;
  }

  // ------------------------------------------------------------
  // 4. REAL 16-FEATHER GOOSE SHUTTLECOCK
  // ------------------------------------------------------------
  function createShuttlecock(scene) {
    const group = new THREE.Group();

    // Two-piece leather-wrapped cork base (matte ivory leather, NOT glossy plastic)
    const corkMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e4, roughness: 0.68, metalness: 0.0 });
    const cork = new THREE.Mesh(new THREE.SphereGeometry(0.048, 18, 14), corkMat);
    cork.scale.set(1.0, 1.0, 1.06);
    cork.position.set(0, 0, 0.040);
    group.add(cork);

    // Woven tournament collar tape (emerald + gold stripe)
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.049, 0.049, 0.022, 18),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.52, metalness: 0.05 })
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0, 0.014);
    group.add(band);

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.0495, 0.003, 6, 18),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.45 })
    );
    goldRing.position.set(0, 0, 0.024);
    group.add(goldRing);

    // Dual stitched cotton binding rings around feather quills
    const threadMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.003, 6, 20), threadMat);
    ring1.position.set(0, 0, -0.022);
    group.add(ring1);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.0028, 6, 20), threadMat);
    ring2.position.set(0, 0, -0.052);
    group.add(ring2);

    // 16 overlapping natural goose feathers (quill rachis + tapered vane)
    const vaneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    const quillMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.62 });

    // Custom tapered feather vane shape
    const vaneShape = new THREE.Shape();
    vaneShape.moveTo(0, 0);
    vaneShape.quadraticCurveTo(0.014, 0.04, 0.017, 0.095);
    vaneShape.quadraticCurveTo(0.008, 0.118, 0, 0.120);
    vaneShape.quadraticCurveTo(-0.011, 0.112, -0.013, 0.085);
    vaneShape.quadraticCurveTo(-0.010, 0.035, 0, 0);
    const vaneGeo = new THREE.ShapeGeometry(vaneShape, 5);
    const quillGeo = new THREE.CylinderGeometry(0.0018, 0.0026, 0.155, 5);

    const FEATHER_COUNT = 16;
    for (let i = 0; i < FEATHER_COUNT; i++) {
      const ang = (i / FEATHER_COUNT) * Math.PI * 2;
      const fHolder = new THREE.Group();
      fHolder.rotation.z = ang;

      const fPivot = new THREE.Group();
      fPivot.position.set(0.044, 0, 0.005);
      // Cone flare outward (~24 degrees) + natural clockwise overlap cant
      fPivot.rotation.y = 0.39;
      fPivot.rotation.x = 0.12;

      const quill = new THREE.Mesh(quillGeo, quillMat);
      quill.rotation.x = Math.PI / 2;
      quill.position.z = -0.078;
      fPivot.add(quill);

      const vane = new THREE.Mesh(vaneGeo, vaneMat);
      vane.rotation.x = -Math.PI / 2;
      vane.rotation.z = Math.PI / 2;
      vane.position.set(0, 0.002, -0.036);
      fPivot.add(vane);

      fHolder.add(fPivot);
      group.add(fHolder);
    }

    // Slightly enlarged for crisp screen readability at tournament distances
    group.scale.setScalar(1.42);
    scene.add(group);
    return group;
  }

  // ------------------------------------------------------------
  // 5. ANATOMICAL DUAL-HAND FIRST-PERSON VIEW-MODEL (NO PLASTIC!)
  // ------------------------------------------------------------
  function buildFirstPersonRig(camera, sharedMats) {
    const fpRig = new THREE.Group();
    const skinMat = sharedMats.skinMat;
    const nailMat = sharedMats.nailMat;

    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      bumpMap: sharedMats.fabricBump,
      bumpScale: 0.003,
      roughness: 0.82,
      metalness: 0.0
    });
    const sleeveTrimMat = new THREE.MeshStandardMaterial({
      color: 0x157347,
      bumpMap: sharedMats.fabricBump,
      bumpScale: 0.002,
      roughness: 0.72
    });
    const wristBandMat = new THREE.MeshStandardMaterial({
      color: 0x157347,
      bumpMap: sharedMats.terryBump,
      bumpScale: 0.006,
      roughness: 0.92,
      metalness: 0.0
    });

    // Sculpted forearm Lathe profile (realistic brachioradialis muscle swell -> slim wrist)
    const forePts = [
      new THREE.Vector2(0.028, 0.00),
      new THREE.Vector2(0.031, 0.06),
      new THREE.Vector2(0.038, 0.15),
      new THREE.Vector2(0.044, 0.25),
      new THREE.Vector2(0.046, 0.33),
      new THREE.Vector2(0.044, 0.38)
    ];
    const forearmGeo = new THREE.LatheGeometry(forePts, 18);

    // Helper for 2-segment articulated finger with knuckle & nail
    function makeFinger(len1, len2, rad) {
      const base = new THREE.Group();
      const k1 = new THREE.Mesh(new THREE.SphereGeometry(rad * 1.05, 8, 8), skinMat);
      base.add(k1);
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.92, rad, len1, 10), skinMat);
      p1.position.y = len1 * 0.5;
      base.add(p1);

      const mid = new THREE.Group();
      mid.position.y = len1;
      const k2 = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.94, 8, 8), skinMat);
      mid.add(k2);
      const p2 = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.78, rad * 0.90, len2, 10), skinMat);
      p2.position.y = len2 * 0.5;
      mid.add(p2);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(rad * 0.78, 8, 8), skinMat);
      tip.position.y = len2;
      mid.add(tip);

      // Subtle anatomical fingernail
      const nail = new THREE.Mesh(new THREE.BoxGeometry(rad * 1.1, len2 * 0.32, rad * 0.35), nailMat);
      nail.position.set(0, len2 * 0.85, rad * 0.68);
      mid.add(nail);

      base.add(mid);
      return { base, mid };
    }

    // ==================== RIGHT HAND (RACKET HAND) ====================
    const fpRightHand = new THREE.Group();

    const rFore = new THREE.Mesh(forearmGeo, skinMat);
    rFore.rotation.x = Math.PI + 0.12;
    rFore.position.set(0, -0.02, 0.01);
    fpRightHand.add(rFore);

    // Jersey sleeve cuff + green athletic trim
    const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.16, 16), sleeveMat);
    rSleeve.position.set(0, -0.40, 0.055);
    rSleeve.rotation.x = 0.12;
    fpRightHand.add(rSleeve);
    const rTrim = new THREE.Mesh(new THREE.TorusGeometry(0.0485, 0.005, 8, 18), sleeveTrimMat);
    rTrim.rotation.x = Math.PI / 2 + 0.12;
    rTrim.position.set(0, -0.325, 0.046);
    fpRightHand.add(rTrim);

    // Ribbed terrycloth wristband
    const rWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.068, 16), wristBandMat);
    rWrist.position.set(0, -0.062, 0.008);
    fpRightHand.add(rWrist);

    // Wrist pivot for fine pronation/supination & snap
    const fpRightWrist = new THREE.Group();
    fpRightHand.add(fpRightWrist);

    // Contoured palm (rounded metacarpal body + thenar thumb pad)
    const rPalm = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), skinMat);
    rPalm.scale.set(0.88, 1.18, 0.56);
    rPalm.position.set(0.012, 0.036, 0.008);
    fpRightWrist.add(rPalm);

    const rThenar = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), skinMat);
    rThenar.scale.set(0.95, 1.25, 0.85);
    rThenar.position.set(-0.016, 0.026, -0.005);
    fpRightWrist.add(rThenar);

    // Articulated right-hand fingers wrapped in badminton forehand V-grip
    const rGripFingers = new THREE.Group();
    const rFingerSpecs = [
      { y: 0.074, l1: 0.038, l2: 0.032, r: 0.0088, spread: -0.06 }, // Index (slightly higher trigger grip!)
      { y: 0.052, l1: 0.040, l2: 0.034, r: 0.0092, spread: 0.0 },   // Middle
      { y: 0.031, l1: 0.037, l2: 0.031, r: 0.0086, spread: 0.04 },  // Ring
      { y: 0.012, l1: 0.030, l2: 0.025, r: 0.0076, spread: 0.08 }   // Pinky
    ];
    rFingerSpecs.forEach(fs => {
      const f = makeFinger(fs.l1, fs.l2, fs.r);
      f.base.position.set(0.028, fs.y, 0.006);
      f.base.rotation.set(-0.12, 0.15, Math.PI * 0.52 + fs.spread);
      f.mid.rotation.z = 1.15;
      f.mid.rotation.x = 0.25;
      rGripFingers.add(f.base);
    });
    // Thumb wrapped across bevel
    const rThumb = makeFinger(0.034, 0.028, 0.0102);
    rThumb.base.position.set(-0.024, 0.048, -0.008);
    rThumb.base.rotation.set(0.45, -0.35, -0.58);
    rThumb.mid.rotation.z = -0.68;
    rGripFingers.add(rThumb.base);
    fpRightWrist.add(rGripFingers);

    // Pro Carbon Isometric Racket
    const fpRacket = buildDetailedRacket(0x157347, sharedMats);
    fpRacket.position.set(0.0, -0.028, -0.006);
    fpRightWrist.add(fpRacket);

    fpRig.add(fpRightHand);

    // ==================== LEFT HAND (BALANCING & SERVE PINCH) ====================
    const fpLeftHand = new THREE.Group();

    const lFore = new THREE.Mesh(forearmGeo, skinMat);
    lFore.rotation.x = Math.PI + 0.12;
    lFore.position.set(0, -0.02, 0.01);
    fpLeftHand.add(lFore);

    const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.055, 0.16, 16), sleeveMat);
    lSleeve.position.set(0, -0.40, 0.055);
    lSleeve.rotation.x = 0.12;
    fpLeftHand.add(lSleeve);
    const lTrim = new THREE.Mesh(new THREE.TorusGeometry(0.0475, 0.005, 8, 18), sleeveTrimMat);
    lTrim.rotation.x = Math.PI / 2 + 0.12;
    lTrim.position.set(0, -0.325, 0.046);
    fpLeftHand.add(lTrim);

    const lPalm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), skinMat);
    lPalm.scale.set(0.86, 1.15, 0.52);
    lPalm.position.set(0, 0.032, 0.004);
    fpLeftHand.add(lPalm);

    const lFingers = [];
    const lSpecs = [
      { x: -0.024, y: 0.072, l1: 0.030, l2: 0.024, r: 0.0074 }, // Pinky
      { x: -0.008, y: 0.078, l1: 0.036, l2: 0.029, r: 0.0082 }, // Ring
      { x: 0.009,  y: 0.080, l1: 0.039, l2: 0.032, r: 0.0086 }, // Middle
      { x: 0.025,  y: 0.074, l1: 0.036, l2: 0.029, r: 0.0084 }  // Index (pinches shuttle on serve!)
    ];
    lSpecs.forEach(ls => {
      const f = makeFinger(ls.l1, ls.l2, ls.r);
      f.base.position.set(ls.x, ls.y, 0.002);
      f.base.rotation.x = -0.35;
      f.mid.rotation.x = -0.45;
      fpLeftHand.add(f.base);
      lFingers.push(f);
    });

    const lThumb = makeFinger(0.032, 0.026, 0.0096);
    lThumb.base.position.set(0.032, 0.032, -0.008);
    lThumb.base.rotation.set(-0.35, 0.45, -0.52);
    lThumb.mid.rotation.z = 0.45;
    fpLeftHand.add(lThumb.base);

    fpRig.add(fpLeftHand);

    fpRig.visible = false;
    camera.add(fpRig);

    return {
      fpRig,
      fpRightHand,
      fpRightWrist,
      fpRacket,
      rGripFingers,
      fpLeftHand,
      lFingers,
      lThumb
    };
  }

  // ------------------------------------------------------------
  // 6. HIGH-CONTRAST CHAMPIONSHIP ARENA + INSTANCED CROWD (2 DRAW CALLS!)
  // ------------------------------------------------------------
  function buildArena(scene, config, sharedMats) {
    const T = window.BMT.Textures;
    const { COURT_W, COURT_L, HALF_W, HALF_L, NET_H, anisotropy } = config;
    const arenaScoreboard = T.createArenaScoreboard();
    const lightShafts = [];

    // 1. Varnished Honey-Maple Hardwood Outer Floor (Albedo + Bump + Roughness)
    const mapleMaps = T.createMapleFloorMaps(anisotropy);
    const outerFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(62, 72),
      new THREE.MeshStandardMaterial({
        map: mapleMaps.map,
        bumpMap: mapleMaps.bumpMap,
        bumpScale: 0.012,
        roughnessMap: mapleMaps.roughnessMap,
        roughness: 1.0,
        metalness: 0.04
      })
    );
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.025;
    outerFloor.receiveShadow = true;
    scene.add(outerFloor);

    // 2. BWF Tournament PVC Court Mat (Anti-Slip Micro-Pebble Bump + Roughness)
    const courtMaps = T.createCourtMaps(COURT_W, COURT_L, HALF_W, HALF_L, anisotropy);
    const courtMat = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.022, 19.4),
      new THREE.MeshStandardMaterial({
        map: courtMaps.map,
        bumpMap: courtMaps.bumpMap,
        bumpScale: 0.004,
        roughnessMap: courtMaps.roughnessMap,
        roughness: 0.85,
        metalness: 0.02
      })
    );
    courtMat.position.y = -0.011;
    courtMat.receiveShadow = true;
    scene.add(courtMat);

    // 3. Tournament Net Assembly (Brushed Steel Posts, Ratchet, Weighted Bases, Catenary Net)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.28, metalness: 0.82 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.30, metalness: 0.72 });
    const tapeMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      bumpMap: sharedMats.fabricBump,
      bumpScale: 0.003,
      roughness: 0.78
    });

    [-COURT_W / 2 - 0.06, COURT_W / 2 + 0.06].forEach(x => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, NET_H + 0.04, 16), postMat);
      post.position.set(x, (NET_H + 0.04) / 2, 0);
      post.castShadow = true;
      scene.add(post);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.042, 14), brassMat);
      cap.position.set(x, NET_H + 0.04, 0);
      scene.add(cap);

      // Tension ratchet crank on outer side
      const ratchet = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.06), postMat);
      ratchet.position.set(x + Math.sign(x) * 0.045, NET_H - 0.35, 0);
      scene.add(ratchet);

      // Weighted steel base with rubber wheels
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.085, 0.48), postMat);
      base.position.set(x + Math.sign(x) * 0.16, 0.042, 0);
      base.castShadow = true; base.receiveShadow = true;
      scene.add(base);

      const sideTape = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.78, 0.022), tapeMat);
      sideTape.position.set(x - Math.sign(x) * 0.038, NET_H - 0.39, 0);
      scene.add(sideTape);
    });

    // Subtle catenary-curved net geometry (authentic 2.5cm center dip)
    const netH = 0.78;
    const netGeo = new THREE.PlaneGeometry(COURT_W + 0.12, netH, 16, 2);
    const nPos = netGeo.attributes.position;
    for (let i = 0; i < nPos.count; i++) {
      const nx = nPos.getX(i) / (COURT_W * 0.5);
      const sag = (1 - nx * nx) * 0.026;
      nPos.setY(i, nPos.getY(i) - sag);
    }
    netGeo.computeVertexNormals();
    const netMesh = new THREE.Mesh(
      netGeo,
      new THREE.MeshStandardMaterial({
        map: T.createNetTexture(),
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.90
      })
    );
    netMesh.position.set(0, NET_H - netH / 2, 0);
    scene.add(netMesh);

    const topTape = new THREE.Mesh(new THREE.BoxGeometry(COURT_W + 0.16, 0.075, 0.026), tapeMat);
    topTape.position.set(0, NET_H - 0.012, 0);
    topTape.castShadow = true;
    scene.add(topTape);

    const centerStrap = new THREE.Mesh(new THREE.BoxGeometry(0.036, NET_H - 0.02, 0.030), tapeMat);
    centerStrap.position.set(0, (NET_H - 0.02) / 2, 0);
    scene.add(centerStrap);

    // 4. Illuminated Perimeter LED Boards (Rich dark navy + emerald accents)
    const boardBackTex = T.createBoardTexture('WUSPER OPEN   ·   BWF WORLD TOUR ARENA   ·   GRAND COURT', '#0b1626', '#f8fafc', '#10b981');
    const boardSideTex = T.createBoardTexture('WUSPER BMT PRO   ·   OFFICIAL CHAMPIONSHIP COURT', '#0f1c2e', '#e2e8f0', '#f59e0b');

    const backBoard = new THREE.Mesh(
      new THREE.BoxGeometry(19.6, 0.96, 0.22),
      new THREE.MeshStandardMaterial({ map: boardBackTex, roughness: 0.36, emissive: 0x0b1626, emissiveIntensity: 0.25 })
    );
    backBoard.position.set(0, 0.48, -12.0);
    backBoard.castShadow = true; backBoard.receiveShadow = true;
    scene.add(backBoard);

    [-8.4, 8.4].forEach(x => {
      const sideBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.88, 23.6),
        new THREE.MeshStandardMaterial({ map: boardSideTex, roughness: 0.36, emissive: 0x0b1626, emissiveIntensity: 0.22 })
      );
      sideBoard.position.set(x, 0.44, 0);
      sideBoard.castShadow = true; sideBoard.receiveShadow = true;
      scene.add(sideBoard);
    });

    // 5. Dark Architectural Arena Walls + Instanced Acoustic Timber Slats (1 draw call!)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x16202e, roughness: 0.88, metalness: 0.05 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(52, 18), wallMat);
    backWall.position.set(0, 8.6, -21.2);
    scene.add(backWall);

    [-22, 22].forEach(wx => {
      const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(56, 18), wallMat);
      sideWall.rotation.y = wx < 0 ? Math.PI / 2 : -Math.PI / 2;
      sideWall.position.set(wx, 8.6, 0);
      scene.add(sideWall);
    });

    // Instanced acoustic timber slats
    const slatCount = 25;
    const slatMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.22, 13.5, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x8c6239, roughness: 0.72 }),
      slatCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < slatCount; i++) {
      dummy.position.set(-19.2 + i * 1.6, 7.2, -21.05);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      slatMesh.setMatrixAt(i, dummy.matrix);
    }
    slatMesh.instanceMatrix.needsUpdate = true;
    scene.add(slatMesh);

    // Championship Hanging Banners
    const banner1 = T.createBannerTexture('WUSPER', 'OPEN 2026', '#0f1d30', '#10b981');
    const banner2 = T.createBannerTexture('BMT PRO', 'GRAND ARENA', '#0f3d2e', '#f59e0b');
    [[-10.8, banner1], [10.8, banner2]].forEach(([bx, tex]) => {
      const b = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 4.2),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, side: THREE.DoubleSide })
      );
      b.position.set(bx, 9.2, -18.2);
      scene.add(b);
    });

    // Giant LED Arena Scoreboard
    const wallSbFrame = new THREE.Mesh(
      new THREE.BoxGeometry(10.4, 2.7, 0.30),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32, metalness: 0.65 })
    );
    wallSbFrame.position.set(0, 7.4, -19.8);
    scene.add(wallSbFrame);

    const wallSbFace = new THREE.Mesh(
      new THREE.PlaneGeometry(9.9, 2.4),
      new THREE.MeshBasicMaterial({ map: arenaScoreboard.tex })
    );
    wallSbFace.position.set(0, 7.4, -19.64);
    scene.add(wallSbFace);
    arenaScoreboard.update(0, 0, 0, 0, 0, 'PLAYER', 'AI');

    // 6. Tiered Spectator Stands + INSTANCED CROWD (420+ spectators in 2 draw calls!)
    const standMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.84 });
    const spectatorData = [];
    const seatPalette = [0x1e3a5f, 0x157347, 0x334155, 0x1d4ed8, 0xb45309, 0x64748b, 0x0f766e, 0x991b1b];
    const skinPalette = [0xe8be9e, 0xd8a47f, 0xc68b64, 0xf0cbb0, 0x9c6848];

    for (let row = 0; row < 6; row++) {
      const y = 0.65 + row * 0.76;
      const zBack = -13.6 - row * 1.18;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.66, 1.08), standMat);
      tier.position.set(0, y, zBack);
      tier.receiveShadow = true;
      scene.add(tier);

      for (let s = -13.0; s <= 13.0; s += 0.85) {
        if (((Math.abs(Math.round(s * 10)) + row * 7) % 10) > 7) continue;
        spectatorData.push({
          x: s + (Math.random() - 0.5) * 0.14,
          y: y + 0.50,
          z: zBack + 0.14,
          ry: 0,
          phase: Math.random() * Math.PI * 2,
          col: seatPalette[(Math.abs(Math.round(s * 3)) + row) % seatPalette.length],
          skin: skinPalette[(Math.abs(Math.round(s * 5)) + row) % skinPalette.length]
        });
      }

      [-1, 1].forEach(side => {
        const xSide = side * (10.4 + row * 1.18);
        const sideTier = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.66, 27), standMat);
        sideTier.position.set(xSide, y, 0);
        sideTier.receiveShadow = true;
        scene.add(sideTier);

        for (let sz = -11.5; sz <= 11.5; sz += 1.25) {
          if (((Math.abs(Math.round(sz * 10)) + row * 5) % 10) > 6) continue;
          spectatorData.push({
            x: xSide - side * 0.14,
            y: y + 0.50,
            z: sz,
            ry: side > 0 ? -Math.PI / 2 : Math.PI / 2,
            phase: Math.random() * Math.PI * 2,
            col: seatPalette[(Math.abs(Math.round(sz * 2)) + row) % seatPalette.length],
            skin: skinPalette[(Math.abs(Math.round(sz * 3)) + row) % skinPalette.length]
          });
        }
      });
    }

    const totalCrowd = spectatorData.length;
    const crowdBodies = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.40, 0.44, 0.26),
      new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.0 }),
      totalCrowd
    );
    const crowdHeads = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.125, 8, 8),
      new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.0 }),
      totalCrowd
    );
    const tmpCol = new THREE.Color();

    function updateCrowdMatrices(cheerAmp, timeVal) {
      for (let i = 0; i < totalCrowd; i++) {
        const sp = spectatorData[i];
        const hop = cheerAmp > 0 ? Math.abs(Math.sin(timeVal + sp.phase)) * 0.17 * cheerAmp : 0;
        dummy.position.set(sp.x, sp.y + hop, sp.z);
        dummy.rotation.set(0, sp.ry, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        crowdBodies.setMatrixAt(i, dummy.matrix);

        dummy.position.set(sp.x, sp.y + 0.34 + hop, sp.z);
        dummy.updateMatrix();
        crowdHeads.setMatrixAt(i, dummy.matrix);
      }
      crowdBodies.instanceMatrix.needsUpdate = true;
      crowdHeads.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < totalCrowd; i++) {
      crowdBodies.setColorAt(i, tmpCol.setHex(spectatorData[i].col));
      crowdHeads.setColorAt(i, tmpCol.setHex(spectatorData[i].skin));
    }
    if (crowdBodies.instanceColor) crowdBodies.instanceColor.needsUpdate = true;
    if (crowdHeads.instanceColor) crowdHeads.instanceColor.needsUpdate = true;
    updateCrowdMatrices(0, 0);
    scene.add(crowdBodies);
    scene.add(crowdHeads);

    // 7. Court-Side Umpire Chair + Tablet + Shuttle Tube Stand + Towel Boxes
    const chairGroup = new THREE.Group();
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.78 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
    [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 2.05, 8), aluMat);
      leg.position.set(lx, 1.025, lz); leg.castShadow = true; chairGroup.add(leg);
    });
    // Ladder rungs
    for (let r = 0; r < 4; r++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 6), aluMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, 0.38 + r * 0.42, 0.28);
      chairGroup.add(rung);
    }
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.58), seatMat);
    chairSeat.position.set(0, 2.05, 0); chairGroup.add(chairSeat);
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.58), seatMat);
    chairBack.position.set(-0.28, 2.35, 0); chairGroup.add(chairBack);
    const deskArm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.44), aluMat);
    deskArm.position.set(0.32, 2.38, 0); chairGroup.add(deskArm);
    chairGroup.position.set(-5.35, 0, 0);
    scene.add(chairGroup);

    // Shuttlecock tube dispenser on right side of net
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const tubeCapMat = new THREE.MeshStandardMaterial({ color: 0x157347, roughness: 0.42 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 12), tubeMat);
    tube.position.set(5.1, 0.31, 0); scene.add(tube);
    const tubeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, 0.07, 12), tubeCapMat);
    tubeCap.position.set(5.1, 0.60, 0); scene.add(tubeCap);

    // Court-side player towel boxes (left back corners)
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x132238, roughness: 0.58 });
    [[-5.5, 5.2], [-5.5, -5.2]].forEach(([bx, bz]) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.46), boxMat);
      box.position.set(bx, 0.21, bz); box.castShadow = true; box.receiveShadow = true;
      scene.add(box);
    });

    // 8. Dark Architectural Ceiling Roof + Steel Trusses + High-Output LED Floodlight Rigs
    const ceilingDeck = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 58),
      new THREE.MeshStandardMaterial({ color: 0x101824, roughness: 0.92, side: THREE.DoubleSide })
    );
    ceilingDeck.rotation.x = Math.PI / 2;
    ceilingDeck.position.set(0, 14.4, -2);
    scene.add(ceilingDeck);

    const trussMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.72 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
    const panelMat = new THREE.MeshBasicMaterial({ color: 0xfffdf5 });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff8e6,
      transparent: true,
      opacity: 0.032,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    [-10, -3.5, 3.5, 10].forEach(z => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(30, 0.36, 0.32), trussMat);
      beam.position.set(0, 13.1, z);
      scene.add(beam);

      [-5.6, 5.6].forEach(x => {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 1.1), housingMat);
        housing.position.set(x, 12.82, z);
        scene.add(housing);
        const lightPanel = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.05, 0.9), panelMat);
        lightPanel.position.set(x, 12.73, z);
        scene.add(lightPanel);
        const shaft = new THREE.Mesh(new THREE.ConeGeometry(4.4, 12.0, 16, 1, true), beamMat);
        shaft.position.set(x, 6.8, z);
        scene.add(shaft);
        lightShafts.push(shaft);
      });
    });

    return { arenaScoreboard, updateCrowdMatrices, lightShafts };
  }

  // ------------------------------------------------------------
  // 7. SCULPTED THIRD-PERSON ATHLETE MODEL (NO PLASTIC CYLINDERS!)
  // ------------------------------------------------------------
  function createPlayer(scene, sharedMats, jerseyHex, stripeHex, shortsHex, accentHex, numberText, isPlayer) {
    const T = window.BMT.Textures;
    const root = new THREE.Group();

    const skinMat = sharedMats.skinMat;
    const jerseyMat = new THREE.MeshStandardMaterial({
      map: T.createJerseyTexture(jerseyHex, stripeHex, numberText),
      bumpMap: sharedMats.fabricBump,
      bumpScale: 0.003,
      roughness: 0.78,
      metalness: 0.0
    });
    const shortsMat = new THREE.MeshStandardMaterial({
      color: shortsHex,
      bumpMap: sharedMats.fabricBump,
      bumpScale: 0.003,
      roughness: 0.82
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      bumpMap: sharedMats.fabricBump,
      bumpScale: 0.0025,
      roughness: 0.65
    });
    const terryAccentMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      bumpMap: sharedMats.terryBump,
      bumpScale: 0.005,
      roughness: 0.90
    });
    const sockMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, bumpMap: sharedMats.terryBump, bumpScale: 0.003, roughness: 0.85 });
    const shoeUpperMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, bumpMap: sharedMats.fabricBump, bumpScale: 0.003, roughness: 0.56 });
    const midsoleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    const gumSoleMat = new THREE.MeshStandardMaterial({ color: 0xc27d38, roughness: 0.78 }); // Authentic badminton gum-rubber sole!
    const hairMat = new THREE.MeshStandardMaterial({ color: isPlayer ? 0x1a202c : 0x261d18, roughness: 0.86 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.22 });

    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 24),
      new THREE.MeshBasicMaterial({ color: 0x05140d, transparent: true, opacity: 0.34, depthWrite: false })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.013;
    root.add(contactShadow);

    // Sculpted athletic thigh & calf Lathe geometries
    const calfGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0.040, 0.00),
      new THREE.Vector2(0.044, 0.08),
      new THREE.Vector2(0.064, 0.21),
      new THREE.Vector2(0.062, 0.31),
      new THREE.Vector2(0.056, 0.34)
    ], 14);

    function makeLeg(xOff) {
      const hip = new THREE.Group();
      hip.position.set(xOff, 0.80, 0);
      hip.add(new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), shortsMat));
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.072, 0.37, 14), shortsMat);
      thigh.position.y = -0.185; thigh.castShadow = true; hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.37, 0); hip.add(knee);
      knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.060, 10, 10), skinMat));

      const calf = new THREE.Mesh(calfGeo, skinMat);
      calf.position.y = -0.34; calf.castShadow = true; knee.add(calf);

      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.046, 0.11, 12), sockMat);
      sock.position.y = -0.33; knee.add(sock);

      // Multi-part badminton court shoe (gum sole + EVA midsole + sculpted upper + accent toe)
      const dirZ = isPlayer ? -1 : 1;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.074, 0.27), shoeUpperMat);
      shoe.position.set(0, -0.382, dirZ * 0.045); shoe.castShadow = true; knee.add(shoe);
      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), accentMat);
      toeCap.scale.set(1.0, 0.56, 1.15); toeCap.position.set(0, -0.392, dirZ * 0.15); knee.add(toeCap);
      const midsole = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.022, 0.285), midsoleMat);
      midsole.position.set(0, -0.415, dirZ * 0.048); knee.add(midsole);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.016, 0.29), gumSoleMat);
      sole.position.set(0, -0.432, dirZ * 0.048); knee.add(sole);

      root.add(hip);
      return { hip, knee };
    }

    const leftLeg = makeLeg(-0.14);
    const rightLeg = makeLeg(0.14);

    const body = new THREE.Group();
    body.position.y = 0.80;
    root.add(body);

    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.21, 0.21, 16), shortsMat);
    pelvis.position.y = 0.08; pelvis.castShadow = true; body.add(pelvis);

    // Sculpted athletic V-taper torso
    const torsoGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0.180, 0.00),
      new THREE.Vector2(0.192, 0.12),
      new THREE.Vector2(0.228, 0.34),
      new THREE.Vector2(0.258, 0.52),
      new THREE.Vector2(0.215, 0.58)
    ], 20);
    const torso = new THREE.Mesh(torsoGeo, jerseyMat);
    torso.scale.set(1.0, 1.0, 0.78);
    torso.position.y = 0.18;
    torso.rotation.y = isPlayer ? Math.PI : 0;
    torso.castShadow = true;
    body.add(torso);

    [-0.25, 0.25].forEach(sx => {
      const delt = new THREE.Mesh(new THREE.SphereGeometry(0.084, 12, 10), accentMat);
      delt.position.set(sx, 0.69, 0); body.add(delt);
    });

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.020, 8, 18), accentMat);
    collar.rotation.x = Math.PI / 2; collar.position.y = 0.745; body.add(collar);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.13, 12), skinMat);
    neck.position.y = 0.80; body.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.y = 0.97;
    body.add(headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.156, 22, 20), skinMat);
    head.scale.set(0.93, 1.07, 0.97); head.castShadow = true; headGroup.add(head);

    // Subtle nose bridge + ears
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.042, 6), skinMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, -0.005, -0.155);
    headGroup.add(nose);

    [-0.145, 0.145].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), skinMat);
      ear.scale.set(0.55, 1.15, 0.8);
      ear.position.set(ex, 0.0, 0); headGroup.add(ear);
    });

    [-0.048, 0.048].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), eyeMat);
      eye.position.set(ex, 0.016, -0.140); headGroup.add(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.012), hairMat);
      brow.position.set(ex, 0.044, -0.142); headGroup.add(brow);
    });

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.164, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hair.scale.set(0.95, 1.06, 1.01); hair.position.y = 0.022; headGroup.add(hair);

    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.018, 8, 24), terryAccentMat);
    headband.rotation.x = Math.PI / 2 - 0.10; headband.position.set(0, 0.045, 0); headGroup.add(headband);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.295, 0.69, 0);
    const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.060, 0.16, 12), accentMat);
    lSleeve.position.y = -0.06; leftArm.add(lSleeve);
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.25, 12), skinMat);
    lUpper.position.y = -0.19; lUpper.castShadow = true; leftArm.add(lUpper);
    const leftElbow = new THREE.Group();
    leftElbow.position.set(0, -0.31, 0); leftArm.add(leftElbow);
    const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.035, 0.23, 12), skinMat);
    lFore.position.y = -0.11; lFore.castShadow = true; leftElbow.add(lFore);
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), skinMat);
    lHand.scale.set(0.85, 1.1, 0.7);
    lHand.position.y = -0.23; leftElbow.add(lHand);
    body.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.295, 0.69, 0);
    const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.060, 0.16, 12), accentMat);
    rSleeve.position.y = -0.06; rightArm.add(rSleeve);
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.047, 0.26, 12), skinMat);
    rUpper.position.y = -0.20; rUpper.castShadow = true; rightArm.add(rUpper);
    const rightElbow = new THREE.Group();
    rightElbow.position.set(0, -0.32, 0); rightArm.add(rightElbow);
    const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.037, 0.24, 12), skinMat);
    rFore.position.y = -0.11; rFore.castShadow = true; rightElbow.add(rFore);
    const wristband = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.055, 12), terryAccentMat);
    wristband.position.y = -0.21; rightElbow.add(wristband);
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), skinMat);
    rHand.scale.set(0.85, 1.1, 0.7);
    rHand.position.y = -0.24; rightElbow.add(rHand);

    const racket = buildDetailedRacket(accentHex, sharedMats);
    racket.position.set(0, -0.25, 0);
    racket.rotation.x = -Math.PI / 2.2;
    rightElbow.add(racket);
    body.add(rightArm);

    scene.add(root);
    return {
      root, body, headGroup, leftLeg, rightLeg, leftArm, leftElbow, rightArm, rightElbow, racket, contactShadow,
      x: 0, z: isPlayer ? 4.6 : -4.6, y: 0,
      vx: 0, vz: 0, vy: 0,
      swingTimer: 0, swingDur: 0.34, swingType: 'clear', swingHand: 'forehand',
      hitImpactVib: 0,
      dashTimer: 0, dashCooldown: 0, dashDirX: 0, dashDirZ: 0,
      celebrateTimer: 0,
      spamHeat: 0, lastPressTime: 0, lockoutTimer: 0,
      walkCycle: 0
    };
  }

  window.BMT.Models = {
    createStadiumEnvMap,
    createSharedMaterials,
    buildDetailedRacket,
    createShuttlecock,
    buildFirstPersonRig,
    buildArena,
    createPlayer
  };
})();
