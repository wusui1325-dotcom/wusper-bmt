import * as THREE from 'three';

/**
 * Soft Volumetric Stadium Light Shaft GLSL Material
 * Replaces ugly hard-edged ConeGeometry transparency with smooth Fresnel + height fade.
 */
export function createVolumetricBeamMaterial(colorHex, opacity = 0.06) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 }
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vViewPos);
        // Edge-softening Fresnel so beam never shows crisp cone silhouette
        float fresnel = pow(abs(dot(n, v)), 1.85);
        // Strong near floodlight ceiling (vUv.y = 1), softly dissipates near floor
        float vFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        float dust = 0.90 + 0.10 * sin(vUv.y * 12.0 - uTime * 0.45 + vUv.x * 6.2831);
        float alpha = fresnel * vFade * uOpacity * dust;
        gl_FragColor = vec4(uColor, alpha);
      }
    `
  });
}

/**
 * Floating Stadium Bokeh Dust Motes GLSL Shader
 */
export function createDustMotes(count = 180, colorHex = 0xfff7e2) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 14;
    pos[i * 3 + 1] = 0.8 + Math.random() * 10.5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 18;
    seeds[i] = Math.random() * Math.PI * 2;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) }
    },
    vertexShader: /* glsl */`
      attribute float aSeed;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.35 + aSeed) * 0.35;
        p.y += cos(uTime * 0.28 + aSeed * 1.3) * 0.25;
        p.z += sin(uTime * 0.22 + aSeed * 0.7) * 0.3;
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(28.0 / max(1.0, -mvPos.z), 1.5, 5.5);
        vAlpha = 0.14 + 0.18 * sin(uTime * 1.1 + aSeed * 2.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float soft = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(uColor, soft * vAlpha);
      }
    `
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/**
 * Expanding Air-Vortex Shockwave Ring Shader for 300+ km/h Jump Smashes
 */
export function createShockwaveMaterial(colorHex = 0xfef3c7) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uProgress: { value: 0 }
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uProgress;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - vec2(0.5);
        float r = length(p) * 2.0;
        float ringR = 0.18 + uProgress * 0.78;
        float w = mix(0.14, 0.04, uProgress);
        float ring = smoothstep(ringR - w, ringR, r) * (1.0 - smoothstep(ringR, ringR + w, r));
        float fade = (1.0 - uProgress) * (1.0 - uProgress);
        gl_FragColor = vec4(uColor, ring * fade * 0.85);
      }
    `
  });
}
