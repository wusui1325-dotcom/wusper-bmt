import * as THREE from 'three';
import { BWF } from '../config/constants.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Convert a grayscale height canvas into a true tangent-space RGB normal map.
 * Makes PBR directional & stadium lights catch real surface bevels and weaves.
 */
function heightToNormalCanvas(heightCanvas, strength = 2.2) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext('2d');
  const outImg = oCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      const nx = (hL - hR) * strength;
      const ny = (hD - hU) * strength;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  oCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function configureTex(canvas, isColor, anisotropy = 8, rx = 1, ry = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = anisotropy;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 1. Varnished Hardwood Maple Floor (Albedo + Normal + Roughness)
 */
export function createHardwoodMaps(baseHex, anisotropy = 8) {
  const size = 512;
  const cCol = document.createElement('canvas'); cCol.width = size; cCol.height = size;
  const cH = document.createElement('canvas'); cH.width = size; cH.height = size;
  const cR = document.createElement('canvas'); cR.width = size; cR.height = size;
  const ctxC = cCol.getContext('2d');
  const ctxH = cH.getContext('2d');
  const ctxR = cR.getContext('2d');
  const rng = mulberry32(4219);

  const baseColor = new THREE.Color(baseHex || '#8d643d');
  const plankH = 32;
  const plankW = 128;

  for (let row = 0; row < size / plankH; row++) {
    const y = row * plankH;
    const xShift = (row % 2) * 64 + Math.floor(rng() * 14);
    for (let col = -1; col <= size / plankW + 1; col++) {
      const x = col * plankW + xShift;
      const v = 0.84 + rng() * 0.30;
      const r = Math.min(255, Math.round(baseColor.r * 255 * v));
      const g = Math.min(255, Math.round(baseColor.g * 255 * v));
      const b = Math.min(255, Math.round(baseColor.b * 255 * v));
      ctxC.fillStyle = `rgb(${r},${g},${b})`;
      ctxC.fillRect(x, y, plankW, plankH);

      const rough = Math.floor(54 + rng() * 38); // satin-gloss varnish
      ctxR.fillStyle = `rgb(${rough},${rough},${rough})`;
      ctxR.fillRect(x, y, plankW, plankH);

      ctxH.fillStyle = 'rgb(190,190,190)';
      ctxH.fillRect(x, y, plankW, plankH);

      for (let f = 0; f < 16; f++) {
        const fy = y + 2 + rng() * (plankH - 4);
        const alpha = 0.05 + rng() * 0.11;
        const dark = rng() > 0.36;
        ctxC.strokeStyle = dark ? `rgba(25,14,6,${alpha})` : `rgba(255,235,205,${alpha * 0.55})`;
        ctxC.lineWidth = 0.8 + rng() * 1.4;
        ctxC.beginPath();
        ctxC.moveTo(x, fy);
        const wave = (rng() - 0.5) * 4.5;
        ctxC.bezierCurveTo(x + plankW * 0.33, fy + wave, x + plankW * 0.66, fy - wave, x + plankW, fy);
        ctxC.stroke();

        ctxH.strokeStyle = dark ? 'rgba(135,135,135,0.4)' : 'rgba(220,220,220,0.3)';
        ctxH.lineWidth = 1;
        ctxH.beginPath(); ctxH.moveTo(x, fy); ctxH.lineTo(x + plankW, fy); ctxH.stroke();
      }

      ctxC.strokeStyle = 'rgba(15,10,6,0.48)';
      ctxC.lineWidth = 1.6;
      ctxC.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);

      ctxH.strokeStyle = 'rgb(30,30,30)';
      ctxH.lineWidth = 2.4;
      ctxH.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);

      ctxR.strokeStyle = 'rgb(210,210,210)';
      ctxR.lineWidth = 2.2;
      ctxR.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);
    }
  }

  return {
    map: configureTex(cCol, true, anisotropy, 9, 11),
    normalMap: configureTex(heightToNormalCanvas(cH, 2.4), false, anisotropy, 9, 11),
    roughnessMap: configureTex(cR, false, anisotropy, 9, 11)
  };
}

/**
 * 2. Official BWF Regulation Tournament PVC Court Mat (13.4m x 6.1m)
 */
export function createBwfCourtMaps(arenaCfg, anisotropy = 8) {
  const w = 1024;
  const h = 2048;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const rng = mulberry32(9907);

  // Outer apron
  ctx.fillStyle = arenaCfg.courtEdge;
  ctx.fillRect(0, 0, w, h);

  // Heat-welded tournament vinyl strip seams
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    const sx = (i / 4) * w;
    ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
  }

  const pxX = m => (m / BWF.MAT_W + 0.5) * w;
  const pxZ = m => (m / BWF.MAT_L + 0.5) * h;

  // Inner playable court surface with realistic spotlight luminance falloff
  const grad = ctx.createRadialGradient(w / 2, h / 2, 90, w / 2, h / 2, 960);
  grad.addColorStop(0, arenaCfg.courtCenter);
  grad.addColorStop(0.75, arenaCfg.courtCenter);
  grad.addColorStop(1, arenaCfg.courtEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(
    pxX(-BWF.DOUBLES_HALF_W),
    pxZ(-BWF.HALF_L),
    (BWF.DOUBLES_W / BWF.MAT_W) * w,
    (BWF.COURT_L / BWF.MAT_L) * h
  );

  // Micro anti-slip speckle grain
  for (let i = 0; i < 26000; i++) {
    const gx = rng() * w;
    const gy = rng() * h;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.034)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Authentic gum-rubber sneaker scuffs near center base & front net zones
  for (let i = 0; i < 65; i++) {
    const isNear = rng() > 0.5;
    const sz = pxZ((isNear ? 1 : -1) * (1.2 + rng() * 4.8));
    const sx = pxX((rng() - 0.5) * 4.6);
    ctx.fillStyle = `rgba(255,255,255,${0.012 + rng() * 0.016})`;
    ctx.beginPath();
    ctx.ellipse(sx, sz, 10 + rng() * 26, 2.5 + rng() * 5, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Exact BWF 40mm white painted lines
  ctx.strokeStyle = '#f5f8f7';
  const linePx = Math.max(5.5, (BWF.LINE_W / BWF.MAT_W) * w);
  ctx.lineWidth = linePx;

  const drawLine = (x1, z1, x2, z2) => {
    ctx.beginPath();
    ctx.moveTo(pxX(x1), pxZ(z1));
    ctx.lineTo(pxX(x2), pxZ(z2));
    ctx.stroke();
  };

  // Doubles outer rectangle
  ctx.strokeRect(
    pxX(-BWF.DOUBLES_HALF_W),
    pxZ(-BWF.HALF_L),
    (BWF.DOUBLES_W / BWF.MAT_W) * w,
    (BWF.COURT_L / BWF.MAT_L) * h
  );

  // Singles inner sidelines
  drawLine(-BWF.SINGLES_HALF_W, -BWF.HALF_L, -BWF.SINGLES_HALF_W, BWF.HALF_L);
  drawLine(BWF.SINGLES_HALF_W, -BWF.HALF_L, BWF.SINGLES_HALF_W, BWF.HALF_L);

  // Doubles long service lines (0.76m inside baseline)
  drawLine(-BWF.DOUBLES_HALF_W, -BWF.DOUBLES_LONG_SERVICE, BWF.DOUBLES_HALF_W, -BWF.DOUBLES_LONG_SERVICE);
  drawLine(-BWF.DOUBLES_HALF_W, BWF.DOUBLES_LONG_SERVICE, BWF.DOUBLES_HALF_W, BWF.DOUBLES_LONG_SERVICE);

  // Short service lines (1.98m from net)
  drawLine(-BWF.DOUBLES_HALF_W, -BWF.SHORT_SERVICE, BWF.DOUBLES_HALF_W, -BWF.SHORT_SERVICE);
  drawLine(-BWF.DOUBLES_HALF_W, BWF.SHORT_SERVICE, BWF.DOUBLES_HALF_W, BWF.SHORT_SERVICE);

  // Center lines (short service line to baseline)
  drawLine(0, -BWF.HALF_L, 0, -BWF.SHORT_SERVICE);
  drawLine(0, BWF.SHORT_SERVICE, 0, BWF.HALF_L);

  // Subtle painted baseline apron wordmark
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.font = '800 32px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(arenaCfg.subtitle, w / 2, pxZ(-BWF.HALF_L - 0.85));
  ctx.save();
  ctx.translate(w / 2, pxZ(BWF.HALF_L + 0.85));
  ctx.rotate(Math.PI);
  ctx.fillText(arenaCfg.subtitle, 0, 0);
  ctx.restore();

  // Tiled PVC micro-pebble normal & roughness map
  const pSize = 256;
  const cH = document.createElement('canvas'); cH.width = pSize; cH.height = pSize;
  const ctxH = cH.getContext('2d');
  ctxH.fillStyle = 'rgb(128,128,128)';
  ctxH.fillRect(0, 0, pSize, pSize);
  const cR = document.createElement('canvas'); cR.width = pSize; cR.height = pSize;
  const ctxR = cR.getContext('2d');
  ctxR.fillStyle = 'rgb(162,162,162)';
  ctxR.fillRect(0, 0, pSize, pSize);
  for (let i = 0; i < 8500; i++) {
    const px = rng() * pSize, py = rng() * pSize;
    const hv = Math.floor(85 + rng() * 110);
    ctxH.fillStyle = `rgb(${hv},${hv},${hv})`;
    ctxH.fillRect(px, py, 2, 2);
    const rv = Math.floor(135 + rng() * 70);
    ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
    ctxR.fillRect(px, py, 2, 2);
  }

  const colTex = new THREE.CanvasTexture(c);
  colTex.anisotropy = anisotropy;
  colTex.colorSpace = THREE.SRGBColorSpace;

  return {
    map: colTex,
    normalMap: configureTex(heightToNormalCanvas(cH, 1.5), false, anisotropy, 16, 32),
    roughnessMap: configureTex(cR, false, anisotropy, 16, 32)
  };
}

/**
 * 3. 3K Twill Carbon Fiber (Albedo + Normal)
 */
export function createCarbonMaps() {
  const size = 128;
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const cH = document.createElement('canvas'); cH.width = size; cH.height = size;
  const ctx = c.getContext('2d');
  const ctxH = cH.getContext('2d');
  const step = 8;

  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const diag = ((x / step) + (y / step)) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + step, y + step);
      if (diag) {
        g.addColorStop(0, '#2c3645');
        g.addColorStop(0.5, '#55637a');
        g.addColorStop(1, '#1a212d');
      } else {
        g.addColorStop(0, '#11151d');
        g.addColorStop(0.5, '#283142');
        g.addColorStop(1, '#0b0e14');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, step - 0.5, step - 0.5);

      ctxH.fillStyle = diag ? 'rgb(215,215,215)' : 'rgb(75,75,75)';
      ctxH.fillRect(x, y, step - 1, step - 1);
    }
  }

  return {
    map: configureTex(c, true, 4, 4, 14),
    normalMap: configureTex(heightToNormalCanvas(cH, 2.0), false, 4, 4, 14)
  };
}

/**
 * 4. Perforated Spiral PU Overgrip Tape (Albedo + Normal)
 */
export function createOvergripMaps(baseHex = '#1a202a') {
  const w = 128, h = 256;
  const cCol = document.createElement('canvas'); cCol.width = w; cCol.height = h;
  const cH = document.createElement('canvas'); cH.width = w; cH.height = h;
  const ctxC = cCol.getContext('2d');
  const ctxH = cH.getContext('2d');

  ctxC.fillStyle = baseHex;
  ctxC.fillRect(0, 0, w, h);
  ctxH.fillStyle = 'rgb(170,170,170)';
  ctxH.fillRect(0, 0, w, h);

  for (let y = -128; y < h + 128; y += 26) {
    ctxC.strokeStyle = 'rgba(255,255,255,0.07)';
    ctxC.lineWidth = 10;
    ctxC.beginPath(); ctxC.moveTo(0, y + 10); ctxC.lineTo(w, y + 42); ctxC.stroke();

    ctxC.strokeStyle = 'rgba(0,0,0,0.72)';
    ctxC.lineWidth = 3.2;
    ctxC.beginPath(); ctxC.moveTo(0, y); ctxC.lineTo(w, y + 32); ctxC.stroke();

    ctxH.strokeStyle = 'rgb(28,28,28)';
    ctxH.lineWidth = 4;
    ctxH.beginPath(); ctxH.moveTo(0, y); ctxH.lineTo(w, y + 32); ctxH.stroke();

    ctxH.strokeStyle = 'rgb(245,245,245)';
    ctxH.lineWidth = 3;
    ctxH.beginPath(); ctxH.moveTo(0, y + 5); ctxH.lineTo(w, y + 37); ctxH.stroke();
  }

  ctxC.fillStyle = 'rgba(0,0,0,0.5)';
  ctxH.fillStyle = 'rgb(50,50,50)';
  for (let y = 6; y < h; y += 14) {
    for (let x = 8; x < w; x += 16) {
      ctxC.beginPath(); ctxC.arc(x, y, 1.3, 0, Math.PI * 2); ctxC.fill();
      ctxH.beginPath(); ctxH.arc(x, y, 1.5, 0, Math.PI * 2); ctxH.fill();
    }
  }

  return {
    map: configureTex(cCol, true, 4, 1, 1),
    normalMap: configureTex(heightToNormalCanvas(cH, 2.5), false, 4, 1, 1)
  };
}

/**
 * 5. Natural Skin Micro-Texture with Subtle Vascular Variation & Pores
 */
export function createSkinMaps() {
  const size = 256;
  const cCol = document.createElement('canvas'); cCol.width = size; cCol.height = size;
  const cH = document.createElement('canvas'); cH.width = size; cH.height = size;
  const cR = document.createElement('canvas'); cR.width = size; cR.height = size;
  const ctxC = cCol.getContext('2d');
  const ctxH = cH.getContext('2d');
  const ctxR = cR.getContext('2d');
  const rng = mulberry32(7333);

  const g = ctxC.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#ebb591');
  g.addColorStop(0.5, '#e0a57f');
  g.addColorStop(1, '#d69971');
  ctxC.fillStyle = g;
  ctxC.fillRect(0, 0, size, size);

  ctxH.fillStyle = 'rgb(128,128,128)';
  ctxH.fillRect(0, 0, size, size);
  ctxR.fillStyle = 'rgb(165,165,165)';
  ctxR.fillRect(0, 0, size, size);

  for (let i = 0; i < 75; i++) {
    const x = rng() * size, y = rng() * size, rad = 10 + rng() * 28;
    const rg = ctxC.createRadialGradient(x, y, 1, x, y, rad);
    if (rng() > 0.45) {
      rg.addColorStop(0, 'rgba(195,95,78,0.09)');
      rg.addColorStop(1, 'rgba(195,95,78,0)');
    } else {
      rg.addColorStop(0, 'rgba(255,218,190,0.08)');
      rg.addColorStop(1, 'rgba(255,218,190,0)');
    }
    ctxC.fillStyle = rg;
    ctxC.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  for (let i = 0; i < 10000; i++) {
    const x = rng() * size, y = rng() * size;
    const hv = Math.floor(105 + rng() * 48);
    ctxH.fillStyle = `rgb(${hv},${hv},${hv})`;
    ctxH.fillRect(x, y, 1.5, 1.5);
    const rv = Math.floor(142 + rng() * 52); // subtle athletic sweat sheen variation
    ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
    ctxR.fillRect(x, y, 2, 2);
  }

  return {
    map: configureTex(cCol, true, 4, 1, 1),
    normalMap: configureTex(heightToNormalCanvas(cH, 0.9), false, 4, 1, 1),
    roughnessMap: configureTex(cR, false, 4, 1, 1)
  };
}

/**
 * 6. Athletic Fabric Honeycomb Weave & Ribbed Terrycloth Normal Map
 */
export function createFabricNormalMap(isRibbed = false) {
  const size = 128;
  const cH = document.createElement('canvas'); cH.width = size; cH.height = size;
  const ctx = cH.getContext('2d');
  ctx.fillStyle = 'rgb(130,130,130)';
  ctx.fillRect(0, 0, size, size);

  if (isRibbed) {
    for (let x = 0; x < size; x += 6) {
      ctx.fillStyle = 'rgb(220,220,220)';
      ctx.fillRect(x, 0, 3, size);
      ctx.fillStyle = 'rgb(70,70,70)';
      ctx.fillRect(x + 3, 0, 3, size);
    }
    const rng = mulberry32(3147);
    for (let i = 0; i < 2000; i++) {
      const v = Math.floor(90 + rng() * 130);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
  } else {
    for (let y = 0; y < size; y += 6) {
      for (let x = 0; x < size; x += 6) {
        const off = ((y / 6) % 2) * 3;
        ctx.fillStyle = 'rgb(80,80,80)';
        ctx.fillRect((x + off) % size, y, 2, 2);
        ctx.fillStyle = 'rgb(190,190,190)';
        ctx.fillRect((x + off + 3) % size, y + 3, 2, 2);
      }
    }
  }

  return configureTex(heightToNormalCanvas(cH, isRibbed ? 2.2 : 1.4), false, 4, isRibbed ? 3 : 6, isRibbed ? 3 : 6);
}

/**
 * 7. High-Tension Isometric Racket String Bed Texture with Custom Stencil
 */
export function createStringBedTexture(stencilColor = 'rgba(16,185,129,0.92)') {
  const size = 512;
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Authentic 22 mains x 21 crosses crisp nylon string bed
  ctx.strokeStyle = 'rgba(246, 250, 255, 0.90)';
  ctx.lineWidth = 3.2;
  const stepX = size / 22;
  const stepY = size / 21;
  for (let i = 1; i < 22; i++) {
    ctx.beginPath(); ctx.moveTo(i * stepX, 0); ctx.lineTo(i * stepX, size); ctx.stroke();
  }
  for (let j = 1; j < 21; j++) {
    ctx.beginPath(); ctx.moveTo(0, j * stepY); ctx.lineTo(size, j * stepY); ctx.stroke();
  }

  // Subtle cross shadows for woven depth
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
  ctx.lineWidth = 1.6;
  for (let i = 1; i < 22; i++) {
    ctx.beginPath(); ctx.moveTo(i * stepX + 2, 0); ctx.lineTo(i * stepX + 2, size); ctx.stroke();
  }

  // Stencil W logo clipped onto strings
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.strokeStyle = stencilColor;
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(155, 195);
  ctx.lineTo(202, 328);
  ctx.lineTo(256, 232);
  ctx.lineTo(310, 328);
  ctx.lineTo(357, 195);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 8. Braided Tournament Cord Net Mesh Texture
 */
export function createNetTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);

  ctx.strokeStyle = 'rgba(34, 24, 28, 0.94)';
  ctx.lineWidth = 2.4;
  for (let x = 0; x <= 256; x += 12) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 64); ctx.stroke();
  }
  for (let y = 0; y <= 64; y += 12) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(18, 12, 16, 0.98)';
  for (let x = 0; x <= 256; x += 12) {
    for (let y = 0; y <= 64; y += 12) {
      ctx.fillRect(x - 1.6, y - 1.6, 3.2, 3.2);
    }
  }
  return configureTex(c, true, 8, 12, 2);
}

/**
 * 9. Perimeter Digital LED Ribbon Board Texture
 */
export function createLedBoardTexture(text, bg, accent, secondary) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 128);

  // Subtle LED dot matrix pattern
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 4; y < 128; y += 8) {
    for (let x = 4; x < 1024; x += 8) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1024, 8);
  ctx.fillStyle = secondary;
  ctx.fillRect(0, 120, 1024, 8);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 40px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 65);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 10. Jersey Texture with Athletic Chevron
 */
export function createJerseyTexture(baseHex, stripeHex, numText) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 0, 256, 28);
  ctx.beginPath();
  ctx.moveTo(0, 198); ctx.lineTo(256, 134); ctx.lineTo(256, 174); ctx.lineTo(0, 232);
  ctx.closePath(); ctx.fill();

  const lightBase = baseHex === '#e2e8f0' || baseHex === '#f8fafc' || baseHex === '#ffffff';
  ctx.fillStyle = lightBase ? '#0f172a' : '#ffffff';
  ctx.font = '900 72px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numText, 128, 104);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 11. Live Arena Wall Jumbotron Scoreboard
 */
export function createJumbotron(arenaCfg) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  function update(opts) {
    const {
      pPts = 0, aPts = 0, pSets = 0, aSets = 0,
      speedKmh = 0, pName = 'YOU', aName = 'OPPONENT',
      callout = 'LIVE CHAMPIONSHIP', accent = arenaCfg.accentHex,
      secondary = arenaCfg.secondaryHex
    } = opts || {};

    ctx.fillStyle = arenaCfg.boardBg;
    ctx.fillRect(0, 0, 1024, 320);

    // Subtle LED scanlines
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 0; y < 320; y += 6) ctx.fillRect(0, y, 1024, 2);

    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 1024, 12);
    ctx.fillStyle = secondary;
    ctx.fillRect(0, 308, 1024, 12);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 22px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${arenaCfg.subtitle}  ·  ${callout}`, 512, 48);

    // Player left block
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 32px Inter, system-ui, sans-serif';
    ctx.fillText((pName || 'YOU').slice(0, 10), 215, 114);
    ctx.fillStyle = accent;
    ctx.font = '900 116px Inter, system-ui, sans-serif';
    ctx.fillText(String(pPts), 215, 224);

    // Center telemetry
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '800 28px Inter, system-ui, sans-serif';
    ctx.fillText(`SETS  ${pSets} - ${aSets}`, 512, 132);
    ctx.fillStyle = speedKmh > 0 ? secondary : '#64748b';
    ctx.font = '900 38px Inter, system-ui, sans-serif';
    ctx.fillText(speedKmh > 0 ? `${speedKmh} KM/H` : 'READY', 512, 206);

    // Opponent right block
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 32px Inter, system-ui, sans-serif';
    ctx.fillText((aName || 'RIVAL').slice(0, 10), 809, 114);
    ctx.fillStyle = '#60a5fa';
    ctx.font = '900 116px Inter, system-ui, sans-serif';
    ctx.fillText(String(aPts), 809, 224);

    tex.needsUpdate = true;
  }

  update({});
  return { tex, update };
}

/**
 * 12. Shared PBR Materials Library (Zero plastic look!)
 */
export function createSharedMaterials(racketCfg) {
  const carbon = createCarbonMaps();
  const grip = createOvergripMaps(racketCfg?.gripHex || '#1a202a');
  const skin = createSkinMaps();
  const fabricNormal = createFabricNormalMap(false);
  const terryNormal = createFabricNormalMap(true);
  const stringTex = createStringBedTexture(racketCfg?.stencilHex || 'rgba(16,185,129,0.92)');

  return {
    carbon,
    grip,
    skin,
    fabricNormal,
    terryNormal,
    stringTex,
    skinMat: new THREE.MeshPhysicalMaterial({
      map: skin.map,
      normalMap: skin.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: skin.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.28,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xffbfa3),
      clearcoat: 0.14,          // faint athletic sweat highlight under spotlights
      clearcoatRoughness: 0.48
    }),
    nailMat: new THREE.MeshPhysicalMaterial({
      color: 0xf4d2c0,
      roughness: 0.28,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22
    }),
    gripMat: new THREE.MeshStandardMaterial({
      map: grip.map,
      normalMap: grip.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.86,
      metalness: 0.02
    }),
    carbonMat: new THREE.MeshPhysicalMaterial({
      map: carbon.map,
      normalMap: carbon.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.24,
      metalness: 0.52,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18
    }),
    stringMat: new THREE.MeshBasicMaterial({
      map: stringTex,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide
    })
  };
}
