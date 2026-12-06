(function () {
  'use strict';
  window.BMT = window.BMT || {};

  // Deterministic pseudo-random helper so procedural textures look consistent & crisp
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------
  // 1. VARNISHED HARDWOOD MAPLE FLOOR (Albedo + Bump + Roughness)
  // ------------------------------------------------------------
  function createMapleFloorMaps(anisotropy) {
    const size = 512;
    const cCol = document.createElement('canvas'); cCol.width = size; cCol.height = size;
    const cBump = document.createElement('canvas'); cBump.width = size; cBump.height = size;
    const cRough = document.createElement('canvas'); cRough.width = size; cRough.height = size;

    const ctxC = cCol.getContext('2d');
    const ctxB = cBump.getContext('2d');
    const ctxR = cRough.getContext('2d');
    const rng = mulberry32(4217);

    const plankH = 32;
    const plankW = 128;

    for (let row = 0; row < size / plankH; row++) {
      const y = row * plankH;
      const xShift = (row % 2) * 64 + Math.floor(rng() * 18);
      for (let col = -1; col <= size / plankW + 1; col++) {
        const x = col * plankW + xShift;
        // Rich warm honey-maple palette (no flat beige!)
        const tone = rng();
        const r = Math.floor(172 + tone * 42);
        const g = Math.floor(126 + tone * 36);
        const b = Math.floor(78 + tone * 26);

        ctxC.fillStyle = `rgb(${r},${g},${b})`;
        ctxC.fillRect(x, y, plankW, plankH);

        // Per-plank varnish roughness variation (0.24 - 0.38 -> 62 - 97)
        const roughBase = Math.floor(64 + rng() * 32);
        ctxR.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
        ctxR.fillRect(x, y, plankW, plankH);

        // Base height in bump
        ctxB.fillStyle = 'rgb(180,180,180)';
        ctxB.fillRect(x, y, plankW, plankH);

        // Fine longitudinal wood grain fibers
        for (let f = 0; f < 16; f++) {
          const fy = y + 2 + rng() * (plankH - 4);
          const alpha = 0.05 + rng() * 0.10;
          const dark = rng() > 0.35;
          ctxC.strokeStyle = dark ? `rgba(74, 44, 18, ${alpha})` : `rgba(242, 214, 172, ${alpha * 0.7})`;
          ctxC.lineWidth = 0.8 + rng() * 1.4;
          ctxC.beginPath();
          ctxC.moveTo(x, fy);
          const wave = (rng() - 0.5) * 4.5;
          ctxC.bezierCurveTo(x + plankW * 0.33, fy + wave, x + plankW * 0.66, fy - wave, x + plankW, fy);
          ctxC.stroke();

          ctxB.strokeStyle = dark ? 'rgba(135,135,135,0.35)' : 'rgba(210,210,210,0.25)';
          ctxB.lineWidth = 1;
          ctxB.beginPath();
          ctxB.moveTo(x, fy);
          ctxB.lineTo(x + plankW, fy);
          ctxB.stroke();
        }

        // Crisp bevel plank seams (dark groove in color, deep recess in bump, rougher in seam)
        ctxC.strokeStyle = 'rgba(58, 36, 16, 0.42)';
        ctxC.lineWidth = 1.5;
        ctxC.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);

        ctxB.strokeStyle = 'rgb(40,40,40)';
        ctxB.lineWidth = 2;
        ctxB.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);

        ctxR.strokeStyle = 'rgb(215,215,215)';
        ctxR.lineWidth = 2;
        ctxR.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);
      }
    }

    const wrap = (tex, isSRGB) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(11, 13);
      tex.anisotropy = anisotropy || 8;
      if (isSRGB) tex.encoding = THREE.sRGBEncoding;
      return tex;
    };

    return {
      map: wrap(new THREE.CanvasTexture(cCol), true),
      bumpMap: wrap(new THREE.CanvasTexture(cBump), false),
      roughnessMap: wrap(new THREE.CanvasTexture(cRough), false)
    };
  }

  // ------------------------------------------------------------
  // 2. BWF TOURNAMENT PVC COURT MAT (Albedo + Micro-Pebble Bump/Roughness)
  // ------------------------------------------------------------
  function createCourtMaps(COURT_W, COURT_L, HALF_W, HALF_L, anisotropy) {
    const w = 1024, h = 2048;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const rng = mulberry32(9901);

    // Outer apron deep tournament teal-green
    ctx.fillStyle = '#0e523a';
    ctx.fillRect(0, 0, w, h);

    // Subtle PVC heat-weld roll seams (authentic multi-strip tournament mat)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = 2;
    for (let sx = 1; sx < 4; sx++) {
      const x = (sx / 4) * w;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }

    const matW = 9.6, matL = 19.4;
    const pxX = m => (m / matW + 0.5) * w;
    const pxZ = m => (m / matL + 0.5) * h;

    // Inner playable court surface with realistic spotlight falloff
    const grad = ctx.createRadialGradient(w / 2, h / 2, 100, w / 2, h / 2, 1020);
    grad.addColorStop(0, '#187c56');
    grad.addColorStop(0.7, '#146a49');
    grad.addColorStop(1, '#105c3f');
    ctx.fillStyle = grad;
    ctx.fillRect(pxX(-COURT_W / 2), pxZ(-HALF_L), (COURT_W / matW) * w, (COURT_L / matL) * h);

    // Micro anti-slip speckle grain
    for (let i = 0; i < 22000; i++) {
      const gx = rng() * w;
      const gy = rng() * h;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.032)';
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Subtle court scuff marks in service/center zones for realism
    ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
    for (let i = 0; i < 45; i++) {
      const sx = pxX((rng() - 0.5) * 5.2);
      const sz = pxZ((rng() - 0.5) * 11.5);
      ctx.beginPath();
      ctx.ellipse(sx, sz, 10 + rng() * 24, 3 + rng() * 6, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp painted court boundary lines (matte athletic paint)
    ctx.strokeStyle = '#f3f7f5';
    ctx.lineWidth = 6.5;
    ctx.strokeRect(pxX(-COURT_W / 2), pxZ(-HALF_L), (COURT_W / matW) * w, (COURT_L / matL) * h);

    const line = (x1, z1, x2, z2) => {
      ctx.beginPath(); ctx.moveTo(pxX(x1), pxZ(z1)); ctx.lineTo(pxX(x2), pxZ(z2)); ctx.stroke();
    };
    line(-HALF_W, -HALF_L, -HALF_W, HALF_L);
    line(HALF_W, -HALF_L, HALF_W, HALF_L);
    line(-COURT_W / 2, -HALF_L + 0.92, COURT_W / 2, -HALF_L + 0.92);
    line(-COURT_W / 2, HALF_L - 0.92, COURT_W / 2, HALF_L - 0.92);
    line(-COURT_W / 2, -2.35, COURT_W / 2, -2.35);
    line(-COURT_W / 2, 2.35, COURT_W / 2, 2.35);
    line(0, -HALF_L, 0, -2.35);
    line(0, 2.35, 0, HALF_L);

    // Subtle tournament floor lettering
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.font = '900 28px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WUSPER OPEN · BWF PRO COURT', w / 2, pxZ(-HALF_L - 0.72));
    ctx.fillText('WUSPER OPEN · BWF PRO COURT', w / 2, pxZ(HALF_L + 0.90));

    // Separate tiled PVC micro-pebble bump & roughness map
    const pSize = 256;
    const cPeb = document.createElement('canvas'); cPeb.width = pSize; cPeb.height = pSize;
    const ctxP = cPeb.getContext('2d');
    ctxP.fillStyle = 'rgb(142,142,142)';
    ctxP.fillRect(0, 0, pSize, pSize);
    for (let i = 0; i < 6500; i++) {
      const v = Math.floor(110 + rng() * 75);
      ctxP.fillStyle = `rgb(${v},${v},${v})`;
      ctxP.fillRect(rng() * pSize, rng() * pSize, 2, 2);
    }

    const colTex = new THREE.CanvasTexture(c);
    colTex.anisotropy = anisotropy || 8;
    colTex.encoding = THREE.sRGBEncoding;

    const pebTex = new THREE.CanvasTexture(cPeb);
    pebTex.wrapS = THREE.RepeatWrapping;
    pebTex.wrapT = THREE.RepeatWrapping;
    pebTex.repeat.set(16, 32);

    return { map: colTex, bumpMap: pebTex, roughnessMap: pebTex };
  }

  // ------------------------------------------------------------
  // 3. 3K TWILL CARBON FIBER (Racket Frame & Shaft — ZERO PLASTIC!)
  // ------------------------------------------------------------
  function createCarbonFiberMaps() {
    const size = 128;
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#14181f';
    ctx.fillRect(0, 0, size, size);

    const step = 8;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const diag = ((x / step) + (y / step)) % 2 === 0;
        const grad = ctx.createLinearGradient(x, y, x + step, y + step);
        if (diag) {
          grad.addColorStop(0, '#2a3240');
          grad.addColorStop(0.5, '#465266');
          grad.addColorStop(1, '#1a202a');
        } else {
          grad.addColorStop(0, '#10141a');
          grad.addColorStop(0.5, '#222a36');
          grad.addColorStop(1, '#0c0f14');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, step - 0.5, step - 0.5);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 14);
    tex.encoding = THREE.sRGBEncoding;

    const bump = new THREE.CanvasTexture(c);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(4, 14);

    return { map: tex, bumpMap: bump };
  }

  // ------------------------------------------------------------
  // 4. SPIRAL PU OVERGRIP TEXTURE (Tactile Grip Tape for First-Person!)
  // ------------------------------------------------------------
  function createOvergripMaps() {
    const w = 128, h = 256;
    const cCol = document.createElement('canvas'); cCol.width = w; cCol.height = h;
    const cBump = document.createElement('canvas'); cBump.width = w; cBump.height = h;
    const ctxC = cCol.getContext('2d');
    const ctxB = cBump.getContext('2d');

    ctxC.fillStyle = '#1b2029';
    ctxC.fillRect(0, 0, w, h);
    ctxB.fillStyle = 'rgb(160,160,160)';
    ctxB.fillRect(0, 0, w, h);

    // Diagonal wrapped grip bands + stitched overlap crease + micro-perforations
    for (let y = -128; y < h + 128; y += 26) {
      // Subtle highlight along band center
      ctxC.strokeStyle = 'rgba(255,255,255,0.06)';
      ctxC.lineWidth = 10;
      ctxC.beginPath(); ctxC.moveTo(0, y + 10); ctxC.lineTo(w, y + 42); ctxC.stroke();

      // Overlap ridge seam
      ctxC.strokeStyle = 'rgba(0,0,0,0.65)';
      ctxC.lineWidth = 3;
      ctxC.beginPath(); ctxC.moveTo(0, y); ctxC.lineTo(w, y + 32); ctxC.stroke();

      ctxB.strokeStyle = 'rgb(40,40,40)';
      ctxB.lineWidth = 4;
      ctxB.beginPath(); ctxB.moveTo(0, y); ctxB.lineTo(w, y + 32); ctxB.stroke();

      ctxB.strokeStyle = 'rgb(235,235,235)';
      ctxB.lineWidth = 3;
      ctxB.beginPath(); ctxB.moveTo(0, y + 4); ctxB.lineTo(w, y + 36); ctxB.stroke();
    }

    // Subtle breathable perforations
    ctxC.fillStyle = 'rgba(0,0,0,0.45)';
    ctxB.fillStyle = 'rgb(75,75,75)';
    for (let y = 6; y < h; y += 14) {
      for (let x = 8; x < w; x += 16) {
        ctxC.beginPath(); ctxC.arc(x, y, 1.3, 0, Math.PI * 2); ctxC.fill();
        ctxB.beginPath(); ctxB.arc(x, y, 1.4, 0, Math.PI * 2); ctxB.fill();
      }
    }

    const colTex = new THREE.CanvasTexture(cCol);
    colTex.wrapS = THREE.RepeatWrapping; colTex.wrapT = THREE.RepeatWrapping;
    colTex.encoding = THREE.sRGBEncoding;

    const bumpTex = new THREE.CanvasTexture(cBump);
    bumpTex.wrapS = THREE.RepeatWrapping; bumpTex.wrapT = THREE.RepeatWrapping;

    return { map: colTex, bumpMap: bumpTex };
  }

  // ------------------------------------------------------------
  // 5. NATURAL SKIN MICRO-TEXTURE (Eliminates Mannequin Plasticity!)
  // ------------------------------------------------------------
  function createSkinMaps() {
    const size = 256;
    const cCol = document.createElement('canvas'); cCol.width = size; cCol.height = size;
    const cBump = document.createElement('canvas'); cBump.width = size; cBump.height = size;
    const cRough = document.createElement('canvas'); cRough.width = size; cRough.height = size;
    const ctxC = cCol.getContext('2d');
    const ctxB = cBump.getContext('2d');
    const ctxR = cRough.getContext('2d');
    const rng = mulberry32(7331);

    // Warm organic skin undertone gradient (slight subsurface warmth)
    const grad = ctxC.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#e5b18c');
    grad.addColorStop(0.5, '#dea47d');
    grad.addColorStop(1, '#d79b73');
    ctxC.fillStyle = grad;
    ctxC.fillRect(0, 0, size, size);

    ctxB.fillStyle = 'rgb(128,128,128)';
    ctxB.fillRect(0, 0, size, size);
    // Natural matte-satin skin roughness (0.62 - 0.78 -> 158 - 200)
    ctxR.fillStyle = 'rgb(176,176,176)';
    ctxR.fillRect(0, 0, size, size);

    // Organic blotches (warm blood-flow undertones + subtle freckles)
    for (let i = 0; i < 65; i++) {
      const x = rng() * size, y = rng() * size, rad = 8 + rng() * 26;
      const g = ctxC.createRadialGradient(x, y, 1, x, y, rad);
      if (rng() > 0.45) {
        g.addColorStop(0, 'rgba(198, 108, 86, 0.08)');
        g.addColorStop(1, 'rgba(198, 108, 86, 0)');
      } else {
        g.addColorStop(0, 'rgba(248, 212, 182, 0.07)');
        g.addColorStop(1, 'rgba(248, 212, 182, 0)');
      }
      ctxC.fillStyle = g;
      ctxC.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    // Micro pores & fine skin grain
    for (let i = 0; i < 9000; i++) {
      const x = rng() * size, y = rng() * size;
      const v = Math.floor(108 + rng() * 44);
      ctxB.fillStyle = `rgb(${v},${v},${v})`;
      ctxB.fillRect(x, y, 1.5, 1.5);
      const rv = Math.floor(156 + rng() * 44);
      ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
      ctxR.fillRect(x, y, 2, 2);
    }

    const wrap = (tex, isSRGB) => {
      tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
      if (isSRGB) tex.encoding = THREE.sRGBEncoding;
      return tex;
    };

    return {
      map: wrap(new THREE.CanvasTexture(cCol), true),
      bumpMap: wrap(new THREE.CanvasTexture(cBump), false),
      roughnessMap: wrap(new THREE.CanvasTexture(cRough), false)
    };
  }

  // ------------------------------------------------------------
  // 6. ATHLETIC FABRIC MESH & RIBBED TERRYCLOTH WRISTBAND MAPS
  // ------------------------------------------------------------
  function createFabricBumpMap(isRibbed) {
    const size = 128;
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgb(135,135,135)';
    ctx.fillRect(0, 0, size, size);

    if (isRibbed) {
      for (let x = 0; x < size; x += 6) {
        ctx.fillStyle = 'rgb(205,205,205)';
        ctx.fillRect(x, 0, 3, size);
        ctx.fillStyle = 'rgb(85,85,85)';
        ctx.fillRect(x + 3, 0, 3, size);
      }
      // Subtle terry loops
      const rng = mulberry32(3141);
      for (let i = 0; i < 1800; i++) {
        const v = Math.floor(100 + rng() * 110);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
      }
    } else {
      // Micro-honeycomb athletic jersey weave
      for (let y = 0; y < size; y += 6) {
        for (let x = 0; x < size; x += 6) {
          const off = ((y / 6) % 2) * 3;
          ctx.fillStyle = 'rgb(95,95,95)';
          ctx.fillRect((x + off) % size, y, 2, 2);
          ctx.fillStyle = 'rgb(175,175,175)';
          ctx.fillRect((x + off + 3) % size, y + 3, 2, 2);
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(isRibbed ? 2 : 5, isRibbed ? 2 : 5);
    return tex;
  }

  // ------------------------------------------------------------
  // 7. HIGH-TENSION RACKET STRING BED (With Stencil Logo!)
  // ------------------------------------------------------------
  function createStringBedTexture() {
    const size = 256;
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    // Subtle nylon strings (22 mains x 21 crosses)
    ctx.strokeStyle = 'rgba(244, 248, 252, 0.86)';
    ctx.lineWidth = 2.2;
    for (let i = 10; i < size; i += 11) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
    }

    // Subtle painted tournament stencil "W" emblem in sweet spot
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(80, 96);
    ctx.lineTo(100, 162);
    ctx.lineTo(128, 114);
    ctx.lineTo(156, 162);
    ctx.lineTo(176, 96);
    ctx.stroke();
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function createNetTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    // Authentic dark burgundy/charcoal braided cord net
    ctx.strokeStyle = 'rgba(28, 34, 44, 0.92)';
    ctx.lineWidth = 2.2;
    for (let x = 0; x <= 256; x += 10) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 64); ctx.stroke();
    }
    for (let y = 0; y <= 64; y += 10) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    // Knot dots
    ctx.fillStyle = 'rgba(15, 20, 28, 0.95)';
    for (let x = 0; x <= 256; x += 10) {
      for (let y = 0; y <= 64; y += 10) {
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 1);
    return tex;
  }

  function createBoardTexture(text, bg, fg, accent) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1024, 0);
    g.addColorStop(0, bg);
    g.addColorStop(0.5, bg);
    g.addColorStop(1, bg);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 1024, 9);
    ctx.fillRect(0, 119, 1024, 9);
    ctx.fillStyle = fg;
    ctx.font = '900 40px Inter, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 512, 65);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createBannerTexture(title, sub, bg, accent) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 256, 26); ctx.fillRect(0, 486, 256, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath(); ctx.moveTo(0, 320); ctx.lineTo(256, 220); ctx.lineTo(256, 360); ctx.lineTo(0, 440); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 128, 224);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '700 21px Inter, sans-serif';
    ctx.fillText(sub, 128, 282);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createJerseyTexture(baseHex, stripeHex, numText) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 256);

    // Dynamic diagonal athletic chevron graphic
    ctx.fillStyle = stripeHex;
    ctx.fillRect(0, 0, 256, 26);
    ctx.beginPath();
    ctx.moveTo(0, 196); ctx.lineTo(256, 138); ctx.lineTo(256, 174); ctx.lineTo(0, 228);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    ctx.beginPath();
    ctx.moveTo(0, 228); ctx.lineTo(256, 174); ctx.lineTo(256, 186); ctx.lineTo(0, 240);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = baseHex === '#f8fafc' || baseHex === '#ffffff' ? '#0f172a' : '#ffffff';
    ctx.font = '900 70px Inter, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(numText, 128, 102);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Dynamic LED Arena Wall Scoreboard
  function createArenaScoreboard() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;

    function update(pPts, aPts, pSets, aSets, speedKmh, pName, aName) {
      ctx.fillStyle = '#09111d'; ctx.fillRect(0, 0, 1024, 256);
      ctx.fillStyle = '#10b981'; ctx.fillRect(0, 0, 1024, 10);
      ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 246, 1024, 10);

      // Subtle LED scanlines
      ctx.fillStyle = 'rgba(255,255,255,0.02)';
      for (let y = 14; y < 244; y += 6) ctx.fillRect(0, y, 1024, 2);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '800 22px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WUSPER BADMINTON CHAMPIONSHIP  ·  GRAND COURT', 512, 48);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 32px Inter, sans-serif';
      ctx.fillText((pName || 'PLAYER').slice(0, 10), 210, 110);
      ctx.fillStyle = '#34d399';
      ctx.font = '900 90px Inter, sans-serif';
      ctx.fillText(String(pPts), 210, 202);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '800 30px Inter, sans-serif';
      ctx.fillText(`SETS  ${pSets} - ${aSets}`, 512, 118);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '900 32px Inter, sans-serif';
      ctx.fillText(speedKmh > 0 ? `${speedKmh} KM/H` : 'LIVE MATCH', 512, 188);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 32px Inter, sans-serif';
      ctx.fillText((aName || 'OPPONENT').slice(0, 10), 814, 110);
      ctx.fillStyle = '#60a5fa';
      ctx.font = '900 90px Inter, sans-serif';
      ctx.fillText(String(aPts), 814, 202);

      tex.needsUpdate = true;
    }

    return { tex, update };
  }

  window.BMT.Textures = {
    createMapleFloorMaps,
    createCourtMaps,
    createCarbonFiberMaps,
    createOvergripMaps,
    createSkinMaps,
    createFabricBumpMap,
    createStringBedTexture,
    createNetTexture,
    createBoardTexture,
    createBannerTexture,
    createJerseyTexture,
    createArenaScoreboard
  };
})();
