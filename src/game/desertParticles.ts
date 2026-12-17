import * as THREE from 'three';
import type { ImpactMaterial, SurfaceType } from './types';

// ============================================================================
// Pure-Logic Physics-Driven Wheel Dust Emission Model (Unit-Testable)
// Depends explicitly on: wheel speed, tire slip, acceleration, terrain material,
// vehicle speed, drifting state, and live wind vector.
// ============================================================================

export interface WheelDustInput {
  contact: boolean;
  wheelLinearSpeedMs: number; // |wheel.angularVelocity| * wheelRadius
  slipRatio: number;
  slipAngleRad: number;
  accelerationMps2: number; // Longitudinal vehicle acceleration (+ accel, - braking)
  surface: SurfaceType;
  vehicleSpeedKmh: number;
  isDrifting: boolean;
  handbrake: boolean;
  windX: number;
  windZ: number;
  rainIntensity: number;
}

export interface WheelDustOutput {
  dustCloudRate: number; // Large billowing dust clouds / sec
  fineSandRate: number; // Fine airborne sand grains / sec
  sandClodRate: number; // Ballistic flying sand clods / sec
  rockDebrisRate: number; // Angular rock/gravel chips / sec
  driftDustIntensity: number; // 0..1 extra lateral drift curtain boost
  cloudStartSize: number;
  cloudEndSize: number;
  cloudAlpha: number;
  tintHex: number;
  windCarryX: number;
  windCarryZ: number;
}

export function computeWheelDustEmission(input: WheelDustInput): WheelDustOutput {
  const windCarryX = input.windX * 0.42;
  const windCarryZ = input.windZ * 0.42;

  if (!input.contact) {
    return {
      dustCloudRate: 0,
      fineSandRate: 0,
      sandClodRate: 0,
      rockDebrisRate: 0,
      driftDustIntensity: 0,
      cloudStartSize: 1.0,
      cloudEndSize: 3.0,
      cloudAlpha: 0,
      tintHex: 0xebb176,
      windCarryX,
      windCarryZ,
    };
  }

  const speedMs = input.vehicleSpeedKmh / 3.6;
  const wheelSpd = Math.abs(input.wheelLinearSpeedMs);
  const absSlip = Math.min(2.0, Math.abs(input.slipRatio));
  const absSlipAng = Math.min(1.4, Math.abs(input.slipAngleRad));
  const slipEnergy = absSlip * 1.15 + absSlipAng * 1.65;
  const accelSurge = Math.max(0, input.accelerationMps2) * 0.24 + Math.max(0, -input.accelerationMps2) * 0.14;
  const rainDampen = Math.max(0.28, 1 - input.rainIntensity * 0.65);

  // Material-specific dust, clod, and rock chip multipliers
  let cloudMatMult = 1.0;
  let fineMatMult = 1.0;
  let clodMatMult = 0.6;
  let rockMatMult = 0.0;
  let tintHex = 0xebb176;

  switch (input.surface) {
    case 'soft_sand':
      cloudMatMult = 1.65;
      fineMatMult = 1.85;
      clodMatMult = 1.55;
      rockMatMult = 0.05;
      tintHex = 0xebac72;
      break;
    case 'compacted_sand':
      cloudMatMult = 1.15;
      fineMatMult = 1.25;
      clodMatMult = 0.72;
      rockMatMult = 0.12;
      tintHex = 0xe2c199;
      break;
    case 'gravel':
      cloudMatMult = 1.05;
      fineMatMult = 0.95;
      clodMatMult = 0.45;
      rockMatMult = 1.55;
      tintHex = 0xd6c4ae;
      break;
    case 'rock':
      cloudMatMult = 0.48;
      fineMatMult = 0.35;
      clodMatMult = 0.08;
      rockMatMult = 1.25;
      tintHex = 0xcbb396;
      break;
    case 'wet_sand':
      cloudMatMult = 0.92;
      fineMatMult = 0.35;
      clodMatMult = 1.35;
      rockMatMult = 0.0;
      tintHex = 0xc2e6ea;
      break;
    case 'mud':
      cloudMatMult = 1.15;
      fineMatMult = 0.4;
      clodMatMult = 2.1;
      rockMatMult = 0.15;
      tintHex = 0x5c3d24;
      break;
    case 'snow':
      cloudMatMult = 1.55;
      fineMatMult = 1.75;
      clodMatMult = 0.95;
      rockMatMult = 0.0;
      tintHex = 0xeff6ff;
      break;
    case 'ice':
      cloudMatMult = 0.55;
      fineMatMult = 0.72;
      clodMatMult = 0.35;
      rockMatMult = 0.2;
      tintHex = 0xdbeafe;
      break;
    case 'asphalt':
      // Paved highway kicks up minimal sand, mostly pale rubber smoke on hard slip/drift
      cloudMatMult = Math.min(0.75, slipEnergy * 0.55);
      fineMatMult = 0.06;
      clodMatMult = 0.0;
      rockMatMult = 0.0;
      tintHex = 0xd8dce2;
      break;
  }

  // Wind speed lifts additional fine airborne grains off moving treads
  const windMag = Math.hypot(input.windX, input.windZ);
  const windBoost = 1 + Math.min(0.9, windMag * 0.045);

  // Motion drive combines wheel peripheral speed + chassis speed + tire slip + acceleration burst
  const effectiveSpeed = Math.max(speedMs, wheelSpd * 0.85);
  if (effectiveSpeed < 0.7 && slipEnergy < 0.14) {
    return {
      dustCloudRate: 0,
      fineSandRate: 0,
      sandClodRate: 0,
      rockDebrisRate: 0,
      driftDustIntensity: 0,
      cloudStartSize: 1.0,
      cloudEndSize: 3.0,
      cloudAlpha: 0,
      tintHex,
      windCarryX,
      windCarryZ,
    };
  }

  const driftDustIntensity = Math.min(
    1,
    (input.isDrifting ? 0.65 : 0) +
      (input.handbrake && speedMs > 3 ? 0.3 : 0) +
      Math.max(0, absSlipAng - 0.16) * 0.95
  );

  const speedFactor = Math.min(28, effectiveSpeed * 0.68);
  const wheelSpinFactor = Math.min(18, absSlip * Math.max(4, wheelSpd) * 0.62);

  const dustCloudRate =
    (speedFactor * 0.42 + wheelSpinFactor * 0.65 + accelSurge * 3.8 + driftDustIntensity * 14.5) *
    cloudMatMult *
    rainDampen;

  const fineSandRate =
    (speedFactor * 0.72 + wheelSpinFactor * 0.85 + accelSurge * 4.5 + driftDustIntensity * 16) *
    fineMatMult *
    windBoost *
    rainDampen;

  const sandClodRate =
    (speedFactor * 0.18 + wheelSpinFactor * 0.95 + accelSurge * 3.2 + driftDustIntensity * 8.5) *
    clodMatMult;

  const rockDebrisRate =
    (speedFactor * 0.14 + wheelSpinFactor * 0.75 + accelSurge * 2.2 + driftDustIntensity * 6.5) *
    rockMatMult;

  const cloudStartSize =
    1.05 + Math.min(1.25, speedMs * 0.045) + driftDustIntensity * 0.65 + Math.min(0.45, accelSurge * 0.18);
  const cloudEndSize =
    3.4 + Math.min(3.8, speedMs * 0.12) + driftDustIntensity * 2.15 + Math.min(1.2, windMag * 0.06);
  const cloudAlpha = Math.min(
    0.76,
    (0.32 + Math.min(0.24, speedMs * 0.009) + driftDustIntensity * 0.18 + Math.min(0.12, slipEnergy * 0.08)) *
      rainDampen
  );

  return {
    dustCloudRate,
    fineSandRate,
    sandClodRate,
    rockDebrisRate,
    driftDustIntensity,
    cloudStartSize,
    cloudEndSize,
    cloudAlpha,
    tintHex,
    windCarryX,
    windCarryZ,
  };
}

// ============================================================================
// Pooled GPU Particle & Instanced Debris System (Zero Per-Frame Heap Allocations)
// ============================================================================

export type SolidDebrisKind = 'sand_clod' | 'rock_debris' | 'spark' | 'water' | 'rain';

export interface EmissionDebugPoint {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  intensity: number; // 0..1
  active: boolean;
  kind: 'wheel' | 'burst';
}

export interface ParticlePoolStats {
  activeDustClouds: number;
  maxDustClouds: number;
  activeFineSand: number;
  maxFineSand: number;
  activeDebris: number;
  maxDebris: number;
}

export interface DesertParticleSystem {
  group: THREE.Group;
  stats: ParticlePoolStats;
  wheelEmissionPoints: [
    EmissionDebugPoint,
    EmissionDebugPoint,
    EmissionDebugPoint,
    EmissionDebugPoint,
  ];
  burstEmissionPoints: EmissionDebugPoint[];
  recordWheelEmitter: (
    wheelIdx: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    intensity: number,
    active: boolean
  ) => void;
  emitDustCloud: (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    startSize: number,
    endSize: number,
    life: number,
    hexColor: number,
    alpha?: number
  ) => void;
  emitFineSand: (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    hexColor: number,
    alpha?: number
  ) => void;
  emitDebris: (
    kind: SolidDebrisKind,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    scale: number,
    life: number
  ) => void;
  emitLandingDust: (
    x: number,
    y: number,
    z: number,
    intensity: number,
    surface: SurfaceType,
    windX: number,
    windZ: number
  ) => void;
  emitCollisionBurst: (
    x: number,
    y: number,
    z: number,
    severity: number,
    material: ImpactMaterial,
    windX: number,
    windZ: number
  ) => void;
  update: (
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    sandStormIntensity: number,
    rainIntensity: number,
    windX: number,
    windZ: number
  ) => void;
  dispose: () => void;
}

const MAX_DUST_CLOUDS = 640;
const MAX_FINE_SAND = 560;
const MAX_DEBRIS = 360;

interface DustSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  startSize: number;
  endSize: number;
  baseAlpha: number;
  r: number;
  g: number;
  b: number;
}

interface FineSandSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
  baseAlpha: number;
  r: number;
  g: number;
  b: number;
}

interface DebrisSlot {
  active: boolean;
  kind: SolidDebrisKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  scale: number;
  age: number;
  maxAge: number;
}

function createVolumetricDustTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const lobes: [number, number, number, number][] = [
    [64, 64, 46, 0.54],
    [48, 56, 34, 0.42],
    [80, 58, 32, 0.4],
    [56, 78, 33, 0.36],
    [76, 76, 30, 0.34],
  ];
  for (const [cx, cy, rad, alpha] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
    grad.addColorStop(0, `rgba(255, 248, 238, ${alpha})`);
    grad.addColorStop(0.45, `rgba(255, 240, 222, ${alpha * 0.56})`);
    grad.addColorStop(0.82, `rgba(255, 232, 206, ${alpha * 0.14})`);
    grad.addColorStop(1, 'rgba(255, 230, 200, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFineGrainTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 14);
  grad.addColorStop(0, 'rgba(255, 246, 230, 0.95)');
  grad.addColorStop(0.55, 'rgba(245, 215, 178, 0.5)');
  grad.addColorStop(1, 'rgba(235, 195, 150, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _dummy = new THREE.Object3D();
const _tmpCol = new THREE.Color();

export function createDesertParticleSystem(): DesertParticleSystem {
  const group = new THREE.Group();

  // --------------------------------------------------------------------------
  // 1. Pooled Volumetric Dust Clouds (640 soft wind-advected puffs)
  // --------------------------------------------------------------------------
  const dustTex = createVolumetricDustTexture();
  const dustPositions = new Float32Array(MAX_DUST_CLOUDS * 3);
  const dustColors = new Float32Array(MAX_DUST_CLOUDS * 3);
  const dustSizes = new Float32Array(MAX_DUST_CLOUDS);
  const dustAlphas = new Float32Array(MAX_DUST_CLOUDS);

  const dustGeo = new THREE.BufferGeometry();
  const dustPosAttr = new THREE.BufferAttribute(dustPositions, 3);
  const dustColAttr = new THREE.BufferAttribute(dustColors, 3);
  const dustSizeAttr = new THREE.BufferAttribute(dustSizes, 1);
  const dustAlphaAttr = new THREE.BufferAttribute(dustAlphas, 1);
  dustPosAttr.setUsage(THREE.DynamicDrawUsage);
  dustColAttr.setUsage(THREE.DynamicDrawUsage);
  dustSizeAttr.setUsage(THREE.DynamicDrawUsage);
  dustAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  dustGeo.setAttribute('position', dustPosAttr);
  dustGeo.setAttribute('color', dustColAttr);
  dustGeo.setAttribute('aSize', dustSizeAttr);
  dustGeo.setAttribute('aAlpha', dustAlphaAttr);

  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: dustTex } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      attribute vec3 color;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = color;
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.8, -mvPosition.z);
        gl_PointSize = clamp(aSize * (390.0 / dist), 0.0, 235.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.004) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float outA = tex.a * vAlpha;
        if (outA <= 0.004) discard;
        gl_FragColor = vec4(vColor * tex.rgb, outA);
      }
    `,
  });

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  dustPoints.renderOrder = 8;
  group.add(dustPoints);

  const dustPool: DustSlot[] = Array.from({ length: MAX_DUST_CLOUDS }, () => ({
    active: false,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    maxAge: 1,
    startSize: 1,
    endSize: 3,
    baseAlpha: 0.5,
    r: 0.9,
    g: 0.72,
    b: 0.5,
  }));
  let dustCursor = 0;

  // --------------------------------------------------------------------------
  // 2. Pooled Fine Airborne Sand & Shamal Sandstorm Particles (560 grains)
  // --------------------------------------------------------------------------
  const fineTex = createFineGrainTexture();
  const finePositions = new Float32Array(MAX_FINE_SAND * 3);
  const fineColors = new Float32Array(MAX_FINE_SAND * 3);
  const fineSizes = new Float32Array(MAX_FINE_SAND);
  const fineAlphas = new Float32Array(MAX_FINE_SAND);

  const fineGeo = new THREE.BufferGeometry();
  const finePosAttr = new THREE.BufferAttribute(finePositions, 3);
  const fineColAttr = new THREE.BufferAttribute(fineColors, 3);
  const fineSizeAttr = new THREE.BufferAttribute(fineSizes, 1);
  const fineAlphaAttr = new THREE.BufferAttribute(fineAlphas, 1);
  finePosAttr.setUsage(THREE.DynamicDrawUsage);
  fineColAttr.setUsage(THREE.DynamicDrawUsage);
  fineSizeAttr.setUsage(THREE.DynamicDrawUsage);
  fineAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  fineGeo.setAttribute('position', finePosAttr);
  fineGeo.setAttribute('color', fineColAttr);
  fineGeo.setAttribute('aSize', fineSizeAttr);
  fineGeo.setAttribute('aAlpha', fineAlphaAttr);

  const fineMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: fineTex } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      attribute vec3 color;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = color;
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.4, -mvPosition.z);
        gl_PointSize = clamp(aSize * (240.0 / dist), 1.5, 42.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.005) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float outA = tex.a * vAlpha;
        if (outA <= 0.005) discard;
        gl_FragColor = vec4(vColor * tex.rgb, outA);
      }
    `,
  });

  const finePoints = new THREE.Points(fineGeo, fineMat);
  finePoints.frustumCulled = false;
  finePoints.renderOrder = 9;
  group.add(finePoints);

  const finePool: FineSandSlot[] = Array.from({ length: MAX_FINE_SAND }, () => ({
    active: false,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    maxAge: 1,
    size: 0.25,
    baseAlpha: 0.6,
    r: 0.94,
    g: 0.76,
    b: 0.52,
  }));
  let fineCursor = 0;

  // --------------------------------------------------------------------------
  // 3. Pooled Instanced Solid Debris: Sand Clods, Rock Shards, Sparks, Water, Rain
  // --------------------------------------------------------------------------
  const debrisGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const debrisMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
  });
  const debrisInst = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
  debrisInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debrisInst.frustumCulled = false;

  const debrisPool: DebrisSlot[] = Array.from({ length: MAX_DEBRIS }, () => ({
    active: false,
    kind: 'sand_clod',
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    vrx: 0,
    vry: 0,
    scale: 0.001,
    age: 0,
    maxAge: 1,
  }));
  let debrisCursor = 0;

  _dummy.position.set(0, -999, 0);
  _dummy.scale.setScalar(0.0001);
  _dummy.updateMatrix();
  for (let i = 0; i < MAX_DEBRIS; i++) {
    debrisInst.setMatrixAt(i, _dummy.matrix);
    debrisInst.setColorAt(i, _tmpCol.setHex(0xdcb486));
  }
  debrisInst.instanceMatrix.needsUpdate = true;
  if (debrisInst.instanceColor) debrisInst.instanceColor.needsUpdate = true;
  group.add(debrisInst);

  // --------------------------------------------------------------------------
  // Debug Emission Trackers (Zero Allocation Ring)
  // --------------------------------------------------------------------------
  const wheelEmissionPoints: [
    EmissionDebugPoint,
    EmissionDebugPoint,
    EmissionDebugPoint,
    EmissionDebugPoint,
  ] = [
    { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, intensity: 0, active: false, kind: 'wheel' },
    { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, intensity: 0, active: false, kind: 'wheel' },
    { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, intensity: 0, active: false, kind: 'wheel' },
    { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, intensity: 0, active: false, kind: 'wheel' },
  ];

  const burstEmissionPoints: EmissionDebugPoint[] = Array.from({ length: 6 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    intensity: 0,
    active: false,
    kind: 'burst',
  }));
  let burstCursor = 0;

  const recordBurstPoint = (x: number, y: number, z: number, intensity: number) => {
    const slot = burstEmissionPoints[burstCursor];
    burstCursor = (burstCursor + 1) % burstEmissionPoints.length;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = 0;
    slot.vy = 1.6;
    slot.vz = 0;
    slot.intensity = Math.min(1, Math.max(0.25, intensity));
    slot.active = true;
  };

  const stats: ParticlePoolStats = {
    activeDustClouds: 0,
    maxDustClouds: MAX_DUST_CLOUDS,
    activeFineSand: 0,
    maxFineSand: MAX_FINE_SAND,
    activeDebris: 0,
    maxDebris: MAX_DEBRIS,
  };

  let stormDustAccum = 0;
  let stormFineAccum = 0;
  let rainAccum = 0;

  const emitDustCloud = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    startSize: number,
    endSize: number,
    life: number,
    hexColor: number,
    alpha = 0.56
  ) => {
    const slot = dustPool[dustCursor];
    dustCursor = (dustCursor + 1) % MAX_DUST_CLOUDS;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.maxAge = Math.max(0.2, life);
    slot.startSize = startSize;
    slot.endSize = endSize;
    slot.baseAlpha = alpha;
    _tmpCol.setHex(hexColor);
    slot.r = _tmpCol.r;
    slot.g = _tmpCol.g;
    slot.b = _tmpCol.b;
  };

  const emitFineSand = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    hexColor: number,
    alpha = 0.65
  ) => {
    const slot = finePool[fineCursor];
    fineCursor = (fineCursor + 1) % MAX_FINE_SAND;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.maxAge = Math.max(0.18, life);
    slot.size = size;
    slot.baseAlpha = alpha;
    _tmpCol.setHex(hexColor);
    slot.r = _tmpCol.r;
    slot.g = _tmpCol.g;
    slot.b = _tmpCol.b;
  };

  const emitDebris = (
    kind: SolidDebrisKind,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    scale: number,
    life: number
  ) => {
    const slot = debrisPool[debrisCursor];
    debrisCursor = (debrisCursor + 1) % MAX_DEBRIS;
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.rx = Math.random() * Math.PI;
    slot.ry = Math.random() * Math.PI;
    slot.rz = Math.random() * Math.PI;
    slot.vrx = (Math.random() - 0.5) * 14;
    slot.vry = (Math.random() - 0.5) * 14;
    slot.scale = scale;
    slot.age = 0;
    slot.maxAge = Math.max(0.14, life);

    const colorHex =
      kind === 'spark'
        ? 0xffcf48
        : kind === 'rock_debris'
          ? 0x8b6c52
          : kind === 'water'
            ? 0xd2f1f5
            : kind === 'rain'
              ? 0xc6dff5
              : 0xd99b62;
    debrisInst.setColorAt(debrisCursor === 0 ? MAX_DEBRIS - 1 : debrisCursor - 1, _tmpCol.setHex(colorHex));
  };

  return {
    group,
    stats,
    wheelEmissionPoints,
    burstEmissionPoints,

    recordWheelEmitter(wheelIdx, x, y, z, vx, vy, vz, intensity, active) {
      if (wheelIdx < 0 || wheelIdx > 3) return;
      const p = wheelEmissionPoints[wheelIdx];
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.intensity = intensity;
      p.active = active;
    },

    emitDustCloud,
    emitFineSand,
    emitDebris,

    emitLandingDust(x, y, z, intensity, surface, windX, windZ) {
      recordBurstPoint(x, y + 0.15, z, intensity);
      const isWet = surface === 'wet_sand';
      const cloudColor = isWet
        ? 0xc8eaee
        : surface === 'mud'
          ? 0x5c3d24
          : surface === 'snow' || surface === 'ice'
            ? 0xeef6ff
            : surface === 'rock'
              ? 0xd2bca0
              : 0xebb176;
      const ringCount = Math.round(10 + intensity * 12);

      for (let i = 0; i < ringCount; i++) {
        const ang = (i / ringCount) * Math.PI * 2 + Math.random() * 0.25;
        const radialSpd = 3.2 + intensity * 5.2 + Math.random() * 1.6;
        emitDustCloud(
          x + Math.cos(ang) * 1.15,
          y + 0.12,
          z + Math.sin(ang) * 1.45,
          Math.cos(ang) * radialSpd + windX * 0.28,
          0.95 + Math.random() * 1.65,
          Math.sin(ang) * radialSpd + windZ * 0.28,
          1.65,
          5.0 + intensity * 2.4,
          1.2 + Math.random() * 0.45,
          cloudColor,
          0.72
        );
      }

      // Fine airborne sand spray + ballistic sand clods/rock chips on touchdown
      const fineCount = Math.round(14 + intensity * 18);
      for (let i = 0; i < fineCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.8 + Math.random() * (4.5 + intensity * 4.0);
        emitFineSand(
          x + Math.cos(ang) * 1.0,
          y + 0.2,
          z + Math.sin(ang) * 1.2,
          Math.cos(ang) * spd + windX * 0.55,
          1.4 + Math.random() * 2.8,
          Math.sin(ang) * spd + windZ * 0.55,
          0.32 + Math.random() * 0.26,
          0.85 + Math.random() * 0.6,
          cloudColor,
          0.78
        );
      }

      const clodCount = Math.round(6 + intensity * 8);
      const debrisKind: SolidDebrisKind = isWet
        ? 'water'
        : surface === 'rock' || surface === 'gravel'
          ? 'rock_debris'
          : 'sand_clod';
      for (let i = 0; i < clodCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * (4.2 + intensity * 3.5);
        emitDebris(
          debrisKind,
          x + Math.cos(ang) * 0.9,
          y + 0.18,
          z + Math.sin(ang) * 0.9,
          Math.cos(ang) * spd,
          2.2 + Math.random() * 3.2,
          Math.sin(ang) * spd,
          0.36 + Math.random() * 0.3,
          0.55 + Math.random() * 0.35
        );
      }
    },

    emitCollisionBurst(x, y, z, severity, material, windX, windZ) {
      recordBurstPoint(x, y, z, severity);

      // 1. Bright metallic/rock collision sparks
      const sparkCount = material === 'wood' ? Math.round(3 + severity * 5) : Math.round(10 + severity * 20);
      for (let i = 0; i < sparkCount; i++) {
        emitDebris(
          'spark',
          x + (Math.random() - 0.5) * 0.55,
          y + (Math.random() - 0.2) * 0.4,
          z + (Math.random() - 0.5) * 0.55,
          (Math.random() - 0.5) * (9 + severity * 8),
          2.8 + Math.random() * (5.5 + severity * 4),
          (Math.random() - 0.5) * (9 + severity * 8),
          0.22 + Math.random() * 0.16,
          0.32 + Math.random() * 0.24
        );
      }

      // 2. Angular sandstone rock debris shards on rock/ground hits
      const debrisCount = Math.round(6 + severity * 12);
      const debrisKind: SolidDebrisKind = material === 'rock' ? 'rock_debris' : 'sand_clod';
      for (let i = 0; i < debrisCount; i++) {
        emitDebris(
          debrisKind,
          x + (Math.random() - 0.5) * 0.7,
          y + (Math.random() - 0.1) * 0.45,
          z + (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * 10.5,
          2.4 + Math.random() * 5.8,
          (Math.random() - 0.5) * 10.5,
          0.42 + Math.random() * 0.45,
          0.62 + Math.random() * 0.4
        );
      }

      // 3. Radial impact dust plume advected by live wind
      const dustCount = Math.round(7 + severity * 10);
      const dustHex = material === 'rock' ? 0xd0b08e : material === 'wood' ? 0xc9a374 : 0xdcb486;
      for (let i = 0; i < dustCount; i++) {
        const ang = (i / dustCount) * Math.PI * 2 + Math.random() * 0.45;
        const spd = 2.0 + Math.random() * (3.2 + severity * 4.0);
        emitDustCloud(
          x + (Math.random() - 0.5) * 0.5,
          y + 0.15,
          z + (Math.random() - 0.5) * 0.5,
          Math.cos(ang) * spd + windX * 0.25,
          1.3 + Math.random() * 2.4,
          Math.sin(ang) * spd + windZ * 0.25,
          1.35,
          4.2 + severity * 2.1,
          1.1 + Math.random() * 0.5,
          dustHex,
          0.74
        );
      }
    },

    update(dt, playerX, playerY, playerZ, sandStormIntensity, rainIntensity, windX, windZ) {
      // Fade debug burst indicators smoothly
      for (let i = 0; i < burstEmissionPoints.length; i++) {
        const bp = burstEmissionPoints[i];
        if (!bp.active) continue;
        bp.intensity -= dt * 0.55;
        if (bp.intensity <= 0.04) {
          bp.active = false;
          bp.intensity = 0;
        }
      }

      // 1. Ambient wind-driven Shamal sandstorm rolling dust sheets + airborne sand streaks
      const windMag = Math.hypot(windX, windZ) || 1;
      const windDirX = windX / windMag;
      const windDirZ = windZ / windMag;

      if (sandStormIntensity > 0.08) {
        stormDustAccum += sandStormIntensity * 28 * dt;
        let spawned = 0;
        while (stormDustAccum >= 1 && spawned < 4) {
          stormDustAccum -= 1;
          spawned++;
          // Spawn upwind of player so gusts blow naturally across the windshield & dunes
          const along = -18 + Math.random() * 34;
          const across = (Math.random() - 0.5) * 44;
          const sx = playerX + windDirX * along - windDirZ * across;
          const sz = playerZ + windDirZ * along + windDirX * across;
          emitDustCloud(
            sx,
            playerY + 0.5 + Math.random() * 5.5,
            sz,
            windX * (0.85 + Math.random() * 0.45),
            0.3 + Math.random() * 0.85,
            windZ * (0.85 + Math.random() * 0.45),
            2.6,
            6.8,
            1.45 + Math.random() * 0.6,
            0xdda468,
            0.22 + sandStormIntensity * 0.26
          );
        }

        // Dense fast airborne sandstorm grit streaks aligned with wind vector
        stormFineAccum += sandStormIntensity * 95 * dt;
        let fineSpawned = 0;
        while (stormFineAccum >= 1 && fineSpawned < 10) {
          stormFineAccum -= 1;
          fineSpawned++;
          const along = -20 + Math.random() * 30;
          const across = (Math.random() - 0.5) * 34;
          emitFineSand(
            playerX + windDirX * along - windDirZ * across,
            playerY + 0.2 + Math.random() * 6.5,
            playerZ + windDirZ * along + windDirX * across,
            windX * (1.05 + Math.random() * 0.4),
            -0.3 + Math.random() * 1.1,
            windZ * (1.05 + Math.random() * 0.4),
            0.28 + Math.random() * 0.24,
            0.95 + Math.random() * 0.55,
            0xf0c28a,
            0.52 + sandStormIntensity * 0.34
          );
        }
      }

      // 2. Desert Squall rain streaks angled by wind vector
      if (rainIntensity > 0.1) {
        rainAccum += rainIntensity * 115 * dt;
        let rainCount = 0;
        while (rainAccum >= 1 && rainCount < 10) {
          rainAccum -= 1;
          rainCount++;
          emitDebris(
            'rain',
            playerX + (Math.random() - 0.5) * 36,
            playerY + 12 + Math.random() * 10,
            playerZ + (Math.random() - 0.5) * 36,
            windX * 0.32,
            -27 - Math.random() * 6,
            windZ * 0.32,
            0.16,
            0.78
          );
        }
      }

      // 3. Step Volumetric Dust Clouds (wind advection + gentle buoyancy + billow growth)
      let activeDust = 0;
      const windPull = 1 - Math.exp(-1.15 * dt);
      const drag = Math.exp(-1.35 * dt);
      for (let i = 0; i < MAX_DUST_CLOUDS; i++) {
        const s = dustPool[i];
        const i3 = i * 3;
        if (!s.active) {
          dustAlphas[i] = 0;
          dustSizes[i] = 0;
          continue;
        }
        s.age += dt;
        if (s.age >= s.maxAge) {
          s.active = false;
          dustAlphas[i] = 0;
          dustSizes[i] = 0;
          continue;
        }
        activeDust++;
        // Blend velocity smoothly toward ambient desert wind vector
        s.vx = s.vx * drag + windX * 0.52 * windPull;
        s.vz = s.vz * drag + windZ * 0.52 * windPull;
        s.vy *= Math.exp(-0.78 * dt);
        s.vy += 0.48 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;

        const t = s.age / s.maxAge;
        dustPositions[i3] = s.x;
        dustPositions[i3 + 1] = s.y;
        dustPositions[i3 + 2] = s.z;
        dustColors[i3] = s.r;
        dustColors[i3 + 1] = s.g;
        dustColors[i3 + 2] = s.b;
        dustSizes[i] = s.startSize + (s.endSize - s.startSize) * Math.pow(t, 0.7);
        const fadeIn = Math.min(1, t * 5.2);
        const fadeOut = Math.pow(1 - t, 1.35);
        dustAlphas[i] = s.baseAlpha * fadeIn * fadeOut;
      }
      dustPosAttr.needsUpdate = true;
      dustColAttr.needsUpdate = true;
      dustSizeAttr.needsUpdate = true;
      dustAlphaAttr.needsUpdate = true;

      // 4. Step Fine Airborne Sand (strong wind entrainment + slight settling gravity)
      let activeFine = 0;
      const fineWindPull = 1 - Math.exp(-2.4 * dt);
      for (let i = 0; i < MAX_FINE_SAND; i++) {
        const s = finePool[i];
        const i3 = i * 3;
        if (!s.active) {
          fineAlphas[i] = 0;
          fineSizes[i] = 0;
          continue;
        }
        s.age += dt;
        if (s.age >= s.maxAge) {
          s.active = false;
          fineAlphas[i] = 0;
          fineSizes[i] = 0;
          continue;
        }
        activeFine++;
        s.vx += (windX * 0.78 - s.vx) * fineWindPull;
        s.vz += (windZ * 0.78 - s.vz) * fineWindPull;
        s.vy -= 2.1 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;

        const t = s.age / s.maxAge;
        finePositions[i3] = s.x;
        finePositions[i3 + 1] = s.y;
        finePositions[i3 + 2] = s.z;
        fineColors[i3] = s.r;
        fineColors[i3 + 1] = s.g;
        fineColors[i3 + 2] = s.b;
        fineSizes[i] = s.size * (1 - t * 0.35);
        fineAlphas[i] = s.baseAlpha * Math.min(1, t * 6.0) * (1 - t);
      }
      finePosAttr.needsUpdate = true;
      fineColAttr.needsUpdate = true;
      fineSizeAttr.needsUpdate = true;
      fineAlphaAttr.needsUpdate = true;

      // 5. Step Solid Ballistic Debris (clods, angular rock chips, collision sparks, water, rain)
      let activeDebris = 0;
      for (let i = 0; i < MAX_DEBRIS; i++) {
        const p = debrisPool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          _dummy.position.set(0, -999, 0);
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          debrisInst.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        activeDebris++;
        if (p.kind !== 'rain') {
          p.vy -= (p.kind === 'spark' ? 9.5 : 14.5) * dt;
          p.vx *= 1 - Math.min(0.25, dt * 0.7);
          p.vz *= 1 - Math.min(0.25, dt * 0.7);
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;

        const lifeRatio = 1 - p.age / p.maxAge;
        _dummy.position.set(p.x, p.y, p.z);
        if (p.kind === 'rain') {
          _dummy.rotation.set(0, 0, -0.14);
          _dummy.scale.set(0.08, 3.4, 0.08);
        } else if (p.kind === 'spark') {
          _dummy.rotation.set(p.rx, p.ry, p.rz);
          const sc = p.scale * (0.35 + lifeRatio * 0.9);
          _dummy.scale.set(sc * 0.45, sc * 2.1, sc * 0.45);
        } else if (p.kind === 'rock_debris') {
          _dummy.rotation.set(p.rx, p.ry, p.rz);
          const sc = p.scale * (0.45 + lifeRatio * 0.65);
          _dummy.scale.set(sc * 1.25, sc * 0.75, sc * 0.95);
        } else {
          _dummy.rotation.set(p.rx, p.ry, p.rz);
          _dummy.scale.setScalar(p.scale * (0.4 + lifeRatio * 0.75));
        }
        _dummy.updateMatrix();
        debrisInst.setMatrixAt(i, _dummy.matrix);
      }
      debrisInst.instanceMatrix.needsUpdate = true;
      if (debrisInst.instanceColor) debrisInst.instanceColor.needsUpdate = true;

      stats.activeDustClouds = activeDust;
      stats.activeFineSand = activeFine;
      stats.activeDebris = activeDebris;
    },

    dispose() {
      dustGeo.dispose();
      dustMat.dispose();
      dustTex.dispose();
      fineGeo.dispose();
      fineMat.dispose();
      fineTex.dispose();
      debrisGeo.dispose();
      debrisMat.dispose();
    },
  };
}
