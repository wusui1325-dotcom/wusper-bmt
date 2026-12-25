import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY_PRESETS } from '../config/constants.js';

export function buildArenaEnvMap(renderer, arenaCfg) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(arenaCfg.bgHex);

  const lampMat = new THREE.MeshBasicMaterial({ color: arenaCfg.keyLightColor });
  for (let x = -6; x <= 6; x += 3) {
    for (let z = -8; z <= 8; z += 4) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.0), lampMat);
      panel.position.set(x, 8.8, z);
      panel.rotation.x = Math.PI / 2;
      envScene.add(panel);
    }
  }

  // Colored LED accent strips reflect subtly off carbon frame & brushed steel posts
  const accentStripMat = new THREE.MeshBasicMaterial({ color: arenaCfg.accentNum });
  [-11, 11].forEach(z => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(18, 0.9), accentStripMat);
    strip.position.set(0, 1.2, z);
    strip.rotation.y = z < 0 ? 0 : Math.PI;
    envScene.add(strip);
  });

  // Floor bounce light
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 22),
    new THREE.MeshBasicMaterial({ color: arenaCfg.hemiGround })
  );
  floorBounce.rotation.x = -Math.PI / 2;
  floorBounce.position.y = -3.8;
  envScene.add(floorBounce);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export function initGraphics(container, qualityId, arenaCfg) {
  const preset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.high;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(arenaCfg.bgHex);
  scene.fog = new THREE.Fog(arenaCfg.bgHex, arenaCfg.fogNear, arenaCfg.fogFar);

  const w = container.clientWidth || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;
  const camera = new THREE.PerspectiveCamera(72, w / Math.max(1, h), 0.03, 120);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.dprCap));
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  const envTex = buildArenaEnvMap(renderer, arenaCfg);
  scene.environment = envTex;

  // Broadcast 3-point stadium lighting rig
  const hemiLight = new THREE.HemisphereLight(arenaCfg.hemiSky, arenaCfg.hemiGround, arenaCfg.hemiInt);
  hemiLight.position.set(0, 20, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(arenaCfg.keyLightColor, arenaCfg.keyLightInt);
  keyLight.position.set(5.5, 17.5, 7.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
  keyLight.shadow.camera.near = 3;
  keyLight.shadow.camera.far = 36;
  keyLight.shadow.camera.left = -7.8;
  keyLight.shadow.camera.right = 7.8;
  keyLight.shadow.camera.top = 9.5;
  keyLight.shadow.camera.bottom = -9.5;
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(arenaCfg.rimLightColor, arenaCfg.rimLightInt);
  rimLight.position.set(-7.5, 11.5, -10.5);
  scene.add(rimLight);

  // Overhead subtle specular fill right above the net for razor white shuttle readability
  const netSpot = new THREE.PointLight(arenaCfg.keyLightColor, 18, 22, 1.5);
  netSpot.position.set(0, 6.8, 0.2);
  scene.add(netSpot);

  // Post-processing pipeline: HDR RenderPass -> Selective UnrealBloomPass -> OutputPass (ACES)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(w, h),
    preset.bloom ? preset.bloomStrength : 0,
    0.42,
    0.92
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  function render() {
    if (bloomPass.strength > 0.005) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  function resize(width, height) {
    const rw = Math.max(1, width);
    const rh = Math.max(1, height);
    camera.aspect = rw / rh;
    camera.updateProjectionMatrix();
    renderer.setSize(rw, rh);
    composer.setSize(rw, rh);
    bloomPass.resolution.set(rw, rh);
  }

  function applyQuality(qId) {
    const p = QUALITY_PRESETS[qId] || QUALITY_PRESETS.high;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.dprCap));
    if (keyLight.shadow.mapSize.width !== p.shadowSize) {
      keyLight.shadow.mapSize.set(p.shadowSize, p.shadowSize);
      if (keyLight.shadow.map) {
        keyLight.shadow.map.dispose();
        keyLight.shadow.map = null;
      }
    }
    bloomPass.strength = p.bloom ? p.bloomStrength : 0;
  }

  function applyArenaLighting(nextCfg) {
    scene.background.setHex(nextCfg.bgHex);
    scene.fog.color.setHex(nextCfg.bgHex);
    scene.fog.near = nextCfg.fogNear;
    scene.fog.far = nextCfg.fogFar;
    hemiLight.color.setHex(nextCfg.hemiSky);
    hemiLight.groundColor.setHex(nextCfg.hemiGround);
    hemiLight.intensity = nextCfg.hemiInt;
    keyLight.color.setHex(nextCfg.keyLightColor);
    keyLight.intensity = nextCfg.keyLightInt;
    rimLight.color.setHex(nextCfg.rimLightColor);
    rimLight.intensity = nextCfg.rimLightInt;
    netSpot.color.setHex(nextCfg.keyLightColor);
    if (scene.environment) scene.environment.dispose();
    scene.environment = buildArenaEnvMap(renderer, nextCfg);
  }

  return {
    scene, camera, renderer, composer, bloomPass,
    hemiLight, keyLight, rimLight, netSpot,
    render, resize, applyQuality, applyArenaLighting
  };
}
