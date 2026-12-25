import * as THREE from 'three';

/**
 * Create the exact Yonex-style isometric superellipse curve for both
 * the carbon-fiber frame tube AND the precisely fitted string bed shape.
 */
function buildIsometricPoints(segs = 40, scale = 1.0) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const sx = Math.sin(a);
    const cy = Math.cos(a);
    // Superellipse exponent shapes classic flattened isometric top shoulders
    const rx = Math.sign(sx) * Math.pow(Math.abs(sx), 0.84) * 0.118 * scale;
    let ry = Math.sign(cy) * Math.pow(Math.abs(cy), 0.88) * 0.152 * scale;
    if (cy > 0.55) ry *= 0.945; // crisp isometric flat crown
    pts.push(new THREE.Vector2(rx, ry));
  }
  return pts;
}

/**
 * Build a tournament-grade 3K twill carbon isometric badminton racket.
 * Returns { group, frameMat, stringFlashMat, accentMats, applyRacketStyle }
 */
export function buildProRacket(sharedMats, accentHex = 0x10b981) {
  const group = new THREE.Group();
  const accentMats = [];

  // 1. Octagonal beveled handle wrapped in perforated spiral PU overgrip
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.019, 0.20, 8),
    sharedMats.gripMat
  );
  handle.position.y = 0.10;
  group.add(handle);

  // 2. Metallic butt cap
  const buttMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.26, metalness: 0.62 });
  accentMats.push(buttMat);
  const buttCap = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.0205, 0.016, 8), buttMat);
  buttCap.position.y = -0.002;
  group.add(buttCap);

  // Butt cap end emblem
  const capEmblem = new THREE.Mesh(
    new THREE.CircleGeometry(0.013, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.2 })
  );
  capEmblem.rotation.x = Math.PI / 2;
  capEmblem.position.y = -0.011;
  group.add(capEmblem);

  // 3. Finishing tape collar
  const tapeMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45, metalness: 0.18 });
  accentMats.push(tapeMat);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0178, 0.0178, 0.018, 16), tapeMat);
  collar.position.y = 0.204;
  group.add(collar);

  // 4. Sculpted aerodynamic cone cap (Lathe curve)
  const conePts = [
    new THREE.Vector2(0.0172, 0.0),
    new THREE.Vector2(0.0156, 0.025),
    new THREE.Vector2(0.0102, 0.052),
    new THREE.Vector2(0.0068, 0.072)
  ];
  const cone = new THREE.Mesh(
    new THREE.LatheGeometry(conePts, 16),
    new THREE.MeshPhysicalMaterial({ color: 0x111827, roughness: 0.22, metalness: 0.42, clearcoat: 0.7 })
  );
  cone.position.y = 0.212;
  group.add(cone);

  // 5. Ultra-slim 3K twill carbon shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0046, 0.0056, 0.285, 12),
    sharedMats.carbonMat
  );
  shaft.position.y = 0.415;
  group.add(shaft);

  // Shaft decal accent ring
  const shaftRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0051, 0.0053, 0.032, 12), buttMat);
  shaftRing.position.y = 0.47;
  group.add(shaftRing);

  // 6. Reinforced sculpted T-joint
  const tJoint = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.008, 0.038, 12),
    sharedMats.carbonMat
  );
  tJoint.position.y = 0.56;
  group.add(tJoint);

  // 7. True Isometric Carbon Frame (TubeGeometry following superellipse curve)
  const headCenterY = 0.722;
  const iso2D = buildIsometricPoints(44, 1.0);
  const iso3D = iso2D.map(p => new THREE.Vector3(p.x, headCenterY + p.y, 0));
  const isoCurve = new THREE.CatmullRomCurve3(iso3D, true);

  const frameMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    map: sharedMats.carbon.map,
    normalMap: sharedMats.carbon.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    metalness: 0.56,
    roughness: 0.22,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16
  });
  accentMats.push(frameMat);

  const frameGeo = new THREE.TubeGeometry(isoCurve, 52, 0.0092, 10, true);
  // Subtle box-profile aerodynamic squash along Z so frame looks razor-fast not tubular
  const fPos = frameGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    fPos.setZ(i, fPos.getZ(i) * 0.78);
  }
  frameGeo.computeVertexNormals();
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.castShadow = true;
  group.add(frame);

  // Dark grommet bumper strips at 10-2 o'clock and 3/9 o'clock power points
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.36, metalness: 0.35 });
  [-0.118, 0.118].forEach(bx => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.068, 0.017), bumperMat);
    b.position.set(bx, headCenterY + 0.002, 0);
    group.add(b);
  });
  const topStrip = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.010, 0.017), bumperMat);
  topStrip.position.set(0, headCenterY + 0.145, 0);
  group.add(topStrip);

  // 8. EXACTLY CLIPPED ISOMETRIC STRING BED (custom ShapeGeometry with clean UVs!)
  const inner2D = buildIsometricPoints(44, 0.94);
  const bedShape = new THREE.Shape(inner2D);
  const bedGeo = new THREE.ShapeGeometry(bedShape, 12);
  // Map UVs neatly to 0..1 across the string-bed rectangle
  const uvs = bedGeo.attributes.uv;
  const bPos = bedGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const u = (bPos.getX(i) / 0.222) + 0.5;
    const v = (bPos.getY(i) / 0.288) + 0.5;
    uvs.setXY(i, u, v);
  }
  const stringMesh = new THREE.Mesh(bedGeo, sharedMats.stringMat);
  stringMesh.position.y = headCenterY;
  group.add(stringMesh);

  // 9. Sweet-spot impact glow flash disc (subtle HDR pulse on clean contact!)
  const stringFlashMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const flashMesh = new THREE.Mesh(bedGeo, stringFlashMat);
  flashMesh.scale.setScalar(0.72);
  flashMesh.position.set(0, headCenterY + 0.006, 0.001);
  group.add(flashMesh);

  function applyRacketStyle(hex) {
    accentMats.forEach(m => m.color.setHex(hex));
  }

  return { group, frameMat, stringFlashMat, accentMats, applyRacketStyle, headCenterY };
}
