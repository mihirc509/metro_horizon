import * as THREE from 'three';
import {
  DEFAULT_WEATHER_TIME_HOURS,
  GRAPHICS_PRESET_CONFIGS,
  computeSolarAtmosphere,
  resolveHeadlightStrength,
  type DesertHdrEnvironmentBank,
  type HdrEnvKey,
  type SolarAtmosphereSample,
} from './rendering';
import type { GraphicsPreset, HeadlightMode, WeatherMode } from './types';

const WEATHER_ORDER: WeatherMode[] = [
  'clear_sun',
  'desert_sunset',
  'shamal_sandstorm',
  'arabian_night',
  'monsoon_rain',
  'mixed_playground',
];

// Full 24h cycle completes in ~180 seconds (~8 game minutes per real second)
const DAY_NIGHT_HOURS_PER_SEC = 24 / 180;

export interface WeatherController {
  sunLight: THREE.DirectionalLight;
  bounceLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  skyMesh: THREE.Mesh;
  sunDisc: THREE.Mesh;
  currentMode: WeatherMode;
  autoCycle: boolean;
  dayNightCycle: boolean;
  timeOfDayHours: number;
  headlightMode: HeadlightMode;
  sandStormIntensity: number;
  rainIntensity: number;
  nightFactor: number;
  headlightStrength: number;
  windX: number;
  windZ: number;
  windSpeed: number;
  windAngleRad: number;
  sunDirX: number;
  sunDirY: number;
  sunDirZ: number;
  lightningTriggered: boolean;
  lightningFlash: number;
  activeHdrKey: HdrEnvKey;
  atmosphere: SolarAtmosphereSample;
  setMode: (mode: WeatherMode, snapClock?: boolean) => void;
  setAutoCycle: (enabled: boolean) => void;
  setDayNightCycle: (enabled: boolean) => void;
  setTimeOfDay: (hours: number) => void;
  setHeadlightMode: (mode: HeadlightMode) => void;
  applyGraphicsPreset: (
    preset: GraphicsPreset,
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean
  ) => void;
  update: (
    dt: number,
    playerX: number,
    playerZ: number,
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    hdrBank: DesertHdrEnvironmentBank,
    terrainMaterial: THREE.MeshStandardMaterial,
    snap?: boolean
  ) => WeatherMode;
  dispose: () => void;
}

function createSunCoronaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 5, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 250, 228, 0.96)');
  grad.addColorStop(0.24, 'rgba(255, 226, 158, 0.5)');
  grad.addColorStop(0.6, 'rgba(255, 188, 108, 0.14)');
  grad.addColorStop(1, 'rgba(255, 175, 90, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDesertCloudTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  const puffs: [number, number, number, number, number][] = [
    [128, 64, 96, 42, 0.56],
    [82, 58, 66, 34, 0.46],
    [172, 66, 68, 32, 0.44],
    [118, 48, 56, 28, 0.42],
    [144, 76, 60, 28, 0.38],
    [54, 66, 42, 22, 0.28],
    [202, 62, 42, 22, 0.28],
  ];
  for (const [cx, cy, rx, ry, alpha] of puffs) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
    grad.addColorStop(0, `rgba(255, 252, 246, ${alpha})`);
    grad.addColorStop(0.45, `rgba(255, 250, 242, ${alpha * 0.52})`);
    grad.addColorStop(0.8, `rgba(255, 248, 238, ${alpha * 0.14})`);
    grad.addColorStop(1, 'rgba(255, 248, 238, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _cloudDummy = new THREE.Object3D();

export function createWeatherController(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  initialPreset: GraphicsPreset = 'high'
): WeatherController {
  const initialAtm = computeSolarAtmosphere(DEFAULT_WEATHER_TIME_HOURS.clear_sun, 'clear_sun');

  // 1. High-Quality Physically-Inspired Atmospheric Sky Dome (Rayleigh + Mie Sun Glow + FBM Clouds + Milky Way)
  const skyGeo = new THREE.SphereGeometry(540, 32, 22);
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(initialAtm.skyTopHex) },
    uMidColor: { value: new THREE.Color(initialAtm.skyMidHex) },
    uHorizonColor: { value: new THREE.Color(initialAtm.skyHorizonHex) },
    uSunGlowColor: { value: new THREE.Color(initialAtm.sunGlowHex) },
    uCloudTint: { value: new THREE.Color(initialAtm.cloudTintHex) },
    uSunDir: { value: new THREE.Vector3(initialAtm.sunDirX, initialAtm.sunDirY, initialAtm.sunDirZ) },
    uCloudCoverage: { value: initialAtm.cloudCoverage },
    uNightFactor: { value: initialAtm.nightFactor },
    uHazeFactor: { value: initialAtm.sandStorm },
    uTime: { value: 0.0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uCloudTint;
      uniform vec3 uSunDir;
      uniform float uCloudCoverage;
      uniform float uNightFactor;
      uniform float uHazeFactor;
      uniform float uTime;
      varying vec3 vLocalDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbmClouds(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2D(p);
          p = rot * p * 2.04 + vec2(13.2, 7.4);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vLocalDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // 1. Rayleigh atmospheric gradient with horizon aerial scatter band
        vec3 lower = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.23, h));
        vec3 col = mix(lower, uTopColor, smoothstep(0.16, 0.78, h));

        // 2. Mie forward-scattering solar aureole & horizon sunset bloom
        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        float mieWide = pow(sunDot, 5.0) * (0.32 + (1.0 - h) * 0.25) * (1.0 - uHazeFactor * 0.45);
        float mieTight = pow(sunDot, 42.0) * 0.55 * (1.0 - uHazeFactor * 0.72);
        col += uSunGlowColor * (mieWide + mieTight) * (1.0 - uNightFactor * 0.86);

        // 3. Subtle Arabian Night Milky Way dust band across zenith
        if (uNightFactor > 0.25 && h > 0.08) {
          float mwBand = exp(-pow((dir.x * 0.68 + dir.z * 0.42 - 0.14) * 3.4, 2.0));
          float mwTex = noise2D(dir.xz * 7.0 + vec2(2.1, 4.7));
          float mwMask = mwBand * smoothstep(0.08, 0.45, h) * smoothstep(0.25, 0.9, uNightFactor) * (1.0 - uHazeFactor);
          col += vec3(0.11, 0.14, 0.24) * mwMask * (0.45 + mwTex * 0.55);
        }

        // 4. Procedural FBM sky cloud deck projected onto upper dome (zero extra draw calls)
        if (dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * 0.012, uTime * 0.006);
          float cNoise = fbmClouds(cloudUv);
          float threshold = mix(0.68, 0.34, clamp(uCloudCoverage, 0.0, 1.0));
          float cMask = smoothstep(threshold, threshold + 0.24, cNoise);
          // Fade clouds smoothly near horizon into desert mist
          cMask *= smoothstep(0.03, 0.22, dir.y) * (1.0 - uHazeFactor * 0.52);
          // Sun-lit cloud silver lining & warm underside
          float sunEdge = pow(sunDot, 6.0) * 0.42 * (1.0 - uNightFactor * 0.7);
          vec3 cloudCol = mix(uCloudTint * 0.78, uCloudTint + uSunGlowColor * sunEdge, clamp(cNoise * 1.2, 0.0, 1.0));
          col = mix(col, cloudCol, clamp(cMask * (0.58 + uCloudCoverage * 0.32), 0.0, 0.9));
        }

        // 5. Lower hemisphere sand-haze horizon lock (prevents void seams below dunes)
        if (dir.y < 0.0) {
          col = mix(uHorizonColor, uHorizonColor * 0.72, clamp(-dir.y * 2.5, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // 2. Arabian Night Starfield Dome (~540 crisp desert stars)
  const STAR_COUNT = 540;
  const starPositions = new Float32Array(STAR_COUNT * 3);
  const starColors = new Float32Array(STAR_COUNT * 3);
  const starCol = new THREE.Color();
  for (let i = 0; i < STAR_COUNT; i++) {
    const u = ((i * 0.6180339887) % 1) * Math.PI * 2;
    const elev = 0.08 + Math.pow((i + 0.5) / STAR_COUNT, 0.72) * (Math.PI * 0.45);
    const r = 492;
    starPositions[i * 3] = Math.cos(elev) * Math.cos(u) * r;
    starPositions[i * 3 + 1] = Math.sin(elev) * r;
    starPositions[i * 3 + 2] = Math.cos(elev) * Math.sin(u) * r;

    const tint = i % 5 === 0 ? 0xfde68a : i % 3 === 0 ? 0xbfdbfe : 0xffffff;
    const brightness = 0.55 + ((i * 19) % 10) * 0.048;
    starCol.setHex(tint).multiplyScalar(brightness);
    starColors[i * 3] = starCol.r;
    starColors[i * 3 + 1] = starCol.g;
    starColors[i * 3 + 2] = starCol.b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 2.3,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  starPoints.visible = false;
  scene.add(starPoints);

  // 3. Drifting 3D Feathered Desert Cirrus Cloud Deck (26 soft textured planes advected by live wind)
  const CLOUD_COUNT = 26;
  const cloudTex = createDesertCloudTexture();
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  cloudGeo.rotateX(Math.PI / 2);
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex,
    color: 0xfff8ef,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    fog: true,
    depthWrite: false,
  });
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_COUNT);
  cloudInst.frustumCulled = false;
  const cloudSeeds = Array.from({ length: CLOUD_COUNT }, (_, i) => ({
    x: (((i * 73) % 520) - 260) * 1.45,
    y: 96 + (i % 6) * 9,
    z: (((i * 119) % 520) - 260) * 1.45,
    sx: 68 + (i % 5) * 24,
    sy: 1,
    sz: 34 + (i % 4) * 14,
    speed: 2.2 + (i % 4) * 0.7,
    yaw: (i * 0.85) % Math.PI,
  }));
  scene.add(cloudInst);

  // 4. Sun / Moon visual disc + Soft Atmospheric Corona Halo
  const sunDiscGeo = new THREE.CircleGeometry(15, 24);
  const sunDiscMat = new THREE.MeshBasicMaterial({
    color: 0xfff4d2,
    fog: false,
    depthWrite: false,
  });
  const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
  scene.add(sunDisc);

  const coronaTex = createSunCoronaTexture();
  const coronaGeo = new THREE.PlaneGeometry(124, 124);
  const coronaMat = new THREE.MeshBasicMaterial({
    map: coronaTex,
    color: 0xffdf9e,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    fog: false,
    depthWrite: false,
  });
  const sunCorona = new THREE.Mesh(coronaGeo, coronaMat);
  scene.add(sunCorona);

  // 5. Texel-snapped Directional Sunlight + Warm Desert Sand Bounce Fill + Sky/Ground Hemisphere
  let shadowFrustumHalf = GRAPHICS_PRESET_CONFIGS[initialPreset].shadowFrustumHalf;
  let shadowMapSize = GRAPHICS_PRESET_CONFIGS[initialPreset].shadowMapSize;
  let shadowTexelSize = (shadowFrustumHalf * 2) / Math.max(256, shadowMapSize);
  let activeEnvMultiplier = GRAPHICS_PRESET_CONFIGS[initialPreset].envIntensityMultiplier;

  const sunLight = new THREE.DirectionalLight(initialAtm.sunColorHex, initialAtm.sunIntensity);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    const initialSize = Math.min(2048, shadowMapSize);
    sunLight.shadow.mapSize.set(initialSize, initialSize);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 185;
    sunLight.shadow.camera.left = -shadowFrustumHalf;
    sunLight.shadow.camera.right = shadowFrustumHalf;
    sunLight.shadow.camera.top = shadowFrustumHalf;
    sunLight.shadow.camera.bottom = -shadowFrustumHalf;
    sunLight.shadow.bias = -0.00035;
    sunLight.shadow.normalBias = 0.022;
    sunLight.shadow.radius = GRAPHICS_PRESET_CONFIGS[initialPreset].shadowRadius;
    shadowMapSize = initialSize;
    shadowTexelSize = (shadowFrustumHalf * 2) / shadowMapSize;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Opposite-angle desert sand bounce fill light (zero shadow cost, adds warm GI fill on vehicle shadow sides)
  const bounceLight = new THREE.DirectionalLight(
    initialAtm.bounceColorHex,
    initialAtm.bounceIntensity
  );
  bounceLight.castShadow = false;
  scene.add(bounceLight);
  scene.add(bounceLight.target);

  const hemiLight = new THREE.HemisphereLight(
    initialAtm.hemiSkyHex,
    initialAtm.hemiGroundHex,
    initialAtm.hemiIntensity
  );
  scene.add(hemiLight);

  const fog = new THREE.FogExp2(initialAtm.fogHex, initialAtm.fogDensity);
  scene.fog = fog;
  scene.background = new THREE.Color(initialAtm.fogHex);

  let currentMode: WeatherMode = 'clear_sun';
  let autoCycle = false;
  let dayNightCycle = false;
  let timeOfDayHours = DEFAULT_WEATHER_TIME_HOURS.clear_sun;
  let headlightMode: HeadlightMode = 'auto';
  let cycleTimer = 0;
  let lightningTimer = 4.2;
  let lightningFlash = 0;
  let cloudDrift = 0;

  let curElev = initialAtm.sunElevationDeg;
  let curAzim = initialAtm.sunAzimuthDeg;
  let curSand = initialAtm.sandStorm;
  let curRain = initialAtm.rainIntensity;
  let curNight = initialAtm.nightFactor;
  let curHeadlights = initialAtm.autoHeadlightStrength;
  let curExposure = initialAtm.exposure;
  let curEnvIntensity = initialAtm.envIntensity;
  let curWindSpeed = initialAtm.windSpeedMs;
  let curWindAngleDeg = initialAtm.windAngleDeg;
  let curCloudCoverage = initialAtm.cloudCoverage;
  let windGustPhase = 0;
  let activeHdrKey: HdrEnvKey = initialAtm.hdrEnvKey;

  const initWindRad = THREE.MathUtils.degToRad(curWindAngleDeg);

  const controller: WeatherController = {
    sunLight,
    bounceLight,
    hemiLight,
    fog,
    skyMesh,
    sunDisc,
    currentMode,
    autoCycle,
    dayNightCycle,
    timeOfDayHours,
    headlightMode,
    sandStormIntensity: curSand,
    rainIntensity: curRain,
    nightFactor: curNight,
    headlightStrength: curHeadlights,
    windX: Math.cos(initWindRad) * curWindSpeed,
    windZ: Math.sin(initWindRad) * curWindSpeed,
    windSpeed: curWindSpeed,
    windAngleRad: initWindRad,
    sunDirX: initialAtm.sunDirX,
    sunDirY: initialAtm.sunDirY,
    sunDirZ: initialAtm.sunDirZ,
    lightningTriggered: false,
    lightningFlash: 0,
    activeHdrKey,
    atmosphere: initialAtm,

    setMode(mode: WeatherMode, snapClock = true) {
      currentMode = mode;
      controller.currentMode = mode;
      cycleTimer = 0;
      if (snapClock) {
        timeOfDayHours = DEFAULT_WEATHER_TIME_HOURS[mode];
        controller.timeOfDayHours = timeOfDayHours;
      }
    },

    setAutoCycle(enabled: boolean) {
      autoCycle = enabled;
      controller.autoCycle = enabled;
      cycleTimer = 0;
    },

    setDayNightCycle(enabled: boolean) {
      dayNightCycle = enabled;
      controller.dayNightCycle = enabled;
    },

    setTimeOfDay(hours: number) {
      timeOfDayHours = ((hours % 24) + 24) % 24;
      controller.timeOfDayHours = timeOfDayHours;
    },

    setHeadlightMode(mode: HeadlightMode) {
      headlightMode = mode;
      controller.headlightMode = mode;
    },

    applyGraphicsPreset(preset, renderer, softwareGl) {
      const cfg = GRAPHICS_PRESET_CONFIGS[preset];
      activeEnvMultiplier = cfg.envIntensityMultiplier;
      shadowFrustumHalf = cfg.shadowFrustumHalf;

      if (!softwareGl) {
        const maxTex = renderer.capabilities.maxTextureSize || 2048;
        const nextSize = Math.min(cfg.shadowMapSize, maxTex);
        sunLight.castShadow = true;
        sunLight.shadow.camera.left = -shadowFrustumHalf;
        sunLight.shadow.camera.right = shadowFrustumHalf;
        sunLight.shadow.camera.top = shadowFrustumHalf;
        sunLight.shadow.camera.bottom = -shadowFrustumHalf;
        sunLight.shadow.camera.updateProjectionMatrix();
        sunLight.shadow.radius = cfg.shadowRadius;
        sunLight.shadow.bias = nextSize >= 2048 ? -0.00028 : -0.00048;
        sunLight.shadow.normalBias = nextSize >= 2048 ? 0.018 : 0.025;

        if (nextSize !== shadowMapSize) {
          shadowMapSize = nextSize;
          sunLight.shadow.mapSize.set(nextSize, nextSize);
          if (sunLight.shadow.map) {
            sunLight.shadow.map.dispose();
            sunLight.shadow.map = null;
          }
        }
        shadowTexelSize = (shadowFrustumHalf * 2) / Math.max(256, shadowMapSize);
      } else {
        sunLight.castShadow = false;
      }
    },

    update(dt, playerX, playerZ, renderer, targetScene, hdrBank, terrainMaterial, snap = false) {
      controller.lightningTriggered = false;

      // 1. Dynamic 24-hour Day/Night Cycle progression
      if (dayNightCycle && !snap) {
        timeOfDayHours = (timeOfDayHours + dt * DAY_NIGHT_HOURS_PER_SEC) % 24;
        controller.timeOfDayHours = timeOfDayHours;
      }

      // 2. Optional Automatic Weather Cycle across all 5 UAE desert conditions
      if (autoCycle && !snap) {
        cycleTimer += dt;
        if (cycleTimer >= 28) {
          cycleTimer = 0;
          const idx = WEATHER_ORDER.indexOf(currentMode);
          currentMode = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
          controller.currentMode = currentMode;
          if (!dayNightCycle) {
            timeOfDayHours = DEFAULT_WEATHER_TIME_HOURS[currentMode];
            controller.timeOfDayHours = timeOfDayHours;
          }
        }
      }

      const target = computeSolarAtmosphere(
        timeOfDayHours,
        currentMode,
        skyUniforms.uTime.value
      );
      controller.atmosphere = target;
      const alpha = snap ? 1 : 1 - Math.exp(-5.0 * dt);

      // Smooth atmospheric sky, fog, sun, bounce fill & hemisphere interpolation
      skyUniforms.uTopColor.value.lerp(_cA.setHex(target.skyTopHex), alpha);
      skyUniforms.uMidColor.value.lerp(_cB.setHex(target.skyMidHex), alpha);
      skyUniforms.uHorizonColor.value.lerp(_cA.setHex(target.skyHorizonHex), alpha);
      skyUniforms.uSunGlowColor.value.lerp(_cA.setHex(target.sunGlowHex), alpha);
      skyUniforms.uCloudTint.value.lerp(_cA.setHex(target.cloudTintHex), alpha);

      fog.color.lerp(_cA.setHex(target.fogHex), alpha);
      fog.density += (target.fogDensity - fog.density) * alpha;
      (targetScene.background as THREE.Color).copy(fog.color);

      sunLight.color.lerp(_cA.setHex(target.sunColorHex), alpha);
      sunLight.intensity += (target.sunIntensity - sunLight.intensity) * alpha;
      bounceLight.color.lerp(_cA.setHex(target.bounceColorHex), alpha);
      bounceLight.intensity += (target.bounceIntensity - bounceLight.intensity) * alpha;
      hemiLight.color.lerp(_cA.setHex(target.hemiSkyHex), alpha);
      hemiLight.groundColor.lerp(_cB.setHex(target.hemiGroundHex), alpha);
      hemiLight.intensity += (target.hemiIntensity - hemiLight.intensity) * alpha;

      // Smoothly swap cached HDR PMREM environment map when lighting regime shifts
      if (target.hdrEnvKey !== activeHdrKey) {
        activeHdrKey = target.hdrEnvKey;
        controller.activeHdrKey = activeHdrKey;
        targetScene.environment = hdrBank.getTexture(activeHdrKey);
      }
      curEnvIntensity += (target.envIntensity * activeEnvMultiplier - curEnvIntensity) * alpha;
      targetScene.environmentIntensity = curEnvIntensity;

      curElev += (target.sunElevationDeg - curElev) * alpha;
      curAzim += (target.sunAzimuthDeg - curAzim) * alpha;
      curSand += (target.sandStorm - curSand) * alpha;
      curRain += (target.rainIntensity - curRain) * alpha;
      curNight += (target.nightFactor - curNight) * alpha;
      curExposure += (target.exposure - curExposure) * alpha;
      curWindSpeed += (target.windSpeedMs - curWindSpeed) * alpha;
      curWindAngleDeg += (target.windAngleDeg - curWindAngleDeg) * alpha;
      curCloudCoverage += (target.cloudCoverage - curCloudCoverage) * alpha;

      const desiredHeadlights = resolveHeadlightStrength(
        target.autoHeadlightStrength,
        headlightMode
      );
      curHeadlights = snap
        ? desiredHeadlights
        : curHeadlights + (desiredHeadlights - curHeadlights) * (1 - Math.exp(-6.5 * dt));

      // Dynamic Shamal wind gusts & shifting desert wind vector
      windGustPhase += dt * (0.65 + curSand * 1.15);
      const gustMult =
        1.0 +
        Math.sin(windGustPhase * 1.7) * (0.14 + curSand * 0.22) +
        Math.cos(windGustPhase * 3.1) * (0.06 + curRain * 0.14);
      const liveWindSpeed = curWindSpeed * gustMult;
      const liveWindAngle = THREE.MathUtils.degToRad(
        curWindAngleDeg + Math.sin(windGustPhase * 0.55) * 9.0
      );
      const liveWindX = Math.cos(liveWindAngle) * liveWindSpeed;
      const liveWindZ = Math.sin(liveWindAngle) * liveWindSpeed;

      // Rainstorm lightning flashes + thunder audio event pulse
      if (curRain > 0.55) {
        lightningTimer -= dt;
        if (lightningTimer <= 0) {
          lightningFlash = 1.0;
          controller.lightningTriggered = true;
          lightningTimer = 4.8 + Math.random() * 6.2;
        }
      }
      lightningFlash = Math.max(0, lightningFlash - dt * 5.2);
      controller.lightningFlash = lightningFlash;

      const elevRad = THREE.MathUtils.degToRad(curElev);
      const azimRad = THREE.MathUtils.degToRad(curAzim);
      const sunDirX = Math.cos(elevRad) * Math.sin(azimRad);
      const sunDirY = Math.sin(elevRad);
      const sunDirZ = Math.cos(elevRad) * Math.cos(azimRad);

      skyUniforms.uSunDir.value.set(sunDirX, sunDirY, sunDirZ);
      skyUniforms.uCloudCoverage.value = curCloudCoverage;
      skyUniforms.uNightFactor.value = curNight;
      skyUniforms.uHazeFactor.value = curSand;
      skyUniforms.uTime.value += dt * (0.8 + liveWindSpeed * 0.06);

      skyMesh.position.set(playerX, 0, playerZ);

      // Night starfield fades in smoothly at twilight & Arabian Night
      const starAlpha = target.starIntensity;
      starPoints.visible = starAlpha > 0.02;
      if (starPoints.visible) {
        starPoints.position.set(playerX, 0, playerZ);
        starMat.opacity = starAlpha * (0.86 + Math.sin(skyUniforms.uTime.value * 1.8) * 0.08);
      }

      // Drifting 3D feathered desert clouds advected by live wind vector
      cloudDrift += dt;
      const cloudAlpha = Math.max(
        0.04,
        (0.28 + curRain * 0.3) * (1 - curNight * 0.72) * (1 - curSand * 0.58)
      );
      cloudMat.opacity = cloudAlpha;
      cloudMat.color.copy(skyUniforms.uCloudTint.value);
      const windDirX = Math.cos(liveWindAngle);
      const windDirZ = Math.sin(liveWindAngle);
      for (let i = 0; i < CLOUD_COUNT; i++) {
        const c = cloudSeeds[i];
        const driftScale = c.speed * (0.6 + liveWindSpeed * 0.08);
        const wrappedX =
          ((((c.x + cloudDrift * driftScale * windDirX - playerX + 360) % 720) + 720) % 720) -
          360 +
          playerX;
        const wrappedZ =
          ((((c.z + cloudDrift * driftScale * windDirZ - playerZ + 360) % 720) + 720) % 720) -
          360 +
          playerZ;
        _cloudDummy.position.set(wrappedX, c.y, wrappedZ);
        _cloudDummy.rotation.set(0, c.yaw, 0);
        _cloudDummy.scale.set(c.sx, c.sy, c.sz);
        _cloudDummy.updateMatrix();
        cloudInst.setMatrixAt(i, _cloudDummy.matrix);
      }
      cloudInst.instanceMatrix.needsUpdate = true;

      // Texel-snapped directional shadow frustum eliminates dune & chassis shadow shimmer
      const snapX = Math.floor(playerX / shadowTexelSize) * shadowTexelSize;
      const snapZ = Math.floor(playerZ / shadowTexelSize) * shadowTexelSize;
      sunLight.target.position.set(snapX, 0, snapZ);
      sunLight.position.set(snapX + sunDirX * 82, Math.max(12, sunDirY * 82), snapZ + sunDirZ * 82);
      sunLight.intensity += lightningFlash * 2.6;

      // Opposite-angle desert sand bounce light tracks player smoothly
      bounceLight.target.position.set(playerX, 0, playerZ);
      bounceLight.position.set(playerX - sunDirX * 38, 18, playerZ - sunDirZ * 38);

      const discVisible = curSand < 0.75 && curRain < 0.7;
      sunDisc.position.set(playerX + sunDirX * 450, sunDirY * 450, playerZ + sunDirZ * 450);
      sunDisc.lookAt(playerX, 0, playerZ);
      sunDiscMat.color.setHex(target.isMoonlit ? 0xdbeafe : 0xfff3cc);
      sunDisc.visible = discVisible;

      sunCorona.position.set(playerX + sunDirX * 454, sunDirY * 454, playerZ + sunDirZ * 454);
      sunCorona.lookAt(playerX, 0, playerZ);
      coronaMat.color.setHex(target.isMoonlit ? 0x93c5fd : target.sunGlowHex);
      coronaMat.opacity = target.isMoonlit ? 0.28 : 0.78;
      sunCorona.visible = discVisible;

      // Wet rain sheen on terrain PBR material
      terrainMaterial.roughness = 0.88 - curRain * 0.36;
      renderer.toneMappingExposure = curExposure + lightningFlash * 0.24;

      controller.sandStormIntensity = curSand;
      controller.rainIntensity = curRain;
      controller.nightFactor = curNight;
      controller.headlightStrength = curHeadlights;
      controller.windX = liveWindX;
      controller.windZ = liveWindZ;
      controller.windSpeed = liveWindSpeed;
      controller.windAngleRad = liveWindAngle;
      controller.sunDirX = sunDirX;
      controller.sunDirY = sunDirY;
      controller.sunDirZ = sunDirZ;

      return currentMode;
    },

    dispose() {
      skyGeo.dispose();
      skyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      cloudTex.dispose();
      sunDiscGeo.dispose();
      sunDiscMat.dispose();
      coronaGeo.dispose();
      coronaMat.dispose();
      coronaTex.dispose();
    },
  };

  return controller;
}
