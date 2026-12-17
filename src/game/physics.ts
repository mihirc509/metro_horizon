import {
  PLAYABLE_RADIUS,
  STATIC_OBSTACLES,
  isInRepairZone,
  raycastTerrain,
  surfaceTypeAt,
  terrainHeightFast,
} from './terrain';
import {
  applyLocationDamage,
  computeMechanicalDamageEffects,
  createHealthyDamageState,
  stepDamageThermals,
} from './damage';
import {
  TIRE_COMPOUNDS,
  VEHICLE_SPECS,
  type DamageState,
  type DrivetrainMode,
  type ImpactMaterial,
  type InputState,
  type SurfaceType,
  type TireCompoundId,
  type TransmissionMode,
  type VehicleId,
  type VehiclePhysicsState,
  type VehiclePoseSnapshot,
  type VehicleStatsSnapshot,
  type VehicleTuning,
  type WheelTelemetry,
} from './types';

let physicsSimClockSec = 0;

export const PHYSICS_FIXED_DT = 1 / 120;
const GRAVITY = 9.81;
const AIR_DENSITY = 1.18;
const AERO_CD_AREA = 1.68; // Tall off-road SUV frontal drag area (Cd * A)
const DRIVETRAIN_EFFICIENCY = 0.88;

const FORWARD_GEAR_RATIOS = [3.85, 2.48, 1.72, 1.26, 0.96, 0.76];
const REVERSE_GEAR_RATIO = 3.45;
const FINAL_DRIVE_RATIOS = {
  short: 4.35,
  balanced: 3.73,
  tall: 3.22,
} as const;

export interface DerivedDriveSpecs {
  massKg: number;
  cgHeight: number;
  inertiaX: number; // Pitch inertia (kg*m^2)
  inertiaY: number; // Yaw inertia (kg*m^2)
  inertiaZ: number; // Roll inertia (kg*m^2)
  suspensionRestLength: number;
  springK: number; // N/m per corner
  damperBump: number; // N*s/m per corner
  damperRebound: number; // N*s/m per corner
  antiRollK: number; // N/m across axle
  gripMultiplier: number;
  enginePowerMult: number;
  finalDriveRatio: number;
  transferRatio: number;
  maxForwardSpeedMs: number;
  maxReverseSpeedMs: number;
}

export interface SurfaceTireCharacteristics {
  name: string;
  muPeakLong: number;
  muPeakLat: number;
  pacejkaB: number; // Stiffness factor
  pacejkaC: number; // Shape factor
  pacejkaE: number; // Curvature factor
  rollingResistance: number; // Dimensionless Crr
  sandRutDrag: number; // Velocity-dependent viscous drag in deep sand/mud
  sinkageM: number; // Tire sinkage depth (m)
  optimalPsi: number; // Ideal tire pressure for maximum footprint
}

export function getSurfaceTireCharacteristics(
  surface: SurfaceType,
  tirePressurePsi: number,
  rainWetness = 0,
  sandStormIntensity = 0
): SurfaceTireCharacteristics {
  // Base 5 distinct off-road terrain tire profiles
  let base: SurfaceTireCharacteristics;
  switch (surface) {
    case 'soft_sand':
      base = {
        name: 'Soft Sand',
        muPeakLong: 0.84,
        muPeakLat: 0.72,
        pacejkaB: 6.2,
        pacejkaC: 1.38,
        pacejkaE: 0.15,
        rollingResistance: 0.072,
        sandRutDrag: 0.34,
        sinkageM: 0.072,
        optimalPsi: 16,
      };
      break;
    case 'compacted_sand':
      base = {
        name: 'Compacted Sand',
        muPeakLong: 1.08,
        muPeakLat: 1.02,
        pacejkaB: 9.2,
        pacejkaC: 1.52,
        pacejkaE: -0.25,
        rollingResistance: 0.022,
        sandRutDrag: 0.04,
        sinkageM: 0.008,
        optimalPsi: 30,
      };
      break;
    case 'gravel':
      base = {
        name: 'Gravel',
        muPeakLong: 0.96,
        muPeakLat: 0.86,
        pacejkaB: 7.8,
        pacejkaC: 1.44,
        pacejkaE: -0.1,
        rollingResistance: 0.036,
        sandRutDrag: 0.09,
        sinkageM: 0.018,
        optimalPsi: 24,
      };
      break;
    case 'rock':
      base = {
        name: 'Rock',
        muPeakLong: 1.24,
        muPeakLat: 1.18,
        pacejkaB: 11.4,
        pacejkaC: 1.62,
        pacejkaE: -0.45,
        rollingResistance: 0.016,
        sandRutDrag: 0.01,
        sinkageM: 0.0,
        optimalPsi: 20,
      };
      break;
    case 'wet_sand':
      base = {
        name: 'Wet Sand',
        muPeakLong: 0.74,
        muPeakLat: 0.66,
        pacejkaB: 5.8,
        pacejkaC: 1.32,
        pacejkaE: 0.2,
        rollingResistance: 0.072,
        sandRutDrag: 0.36,
        sinkageM: 0.055,
        optimalPsi: 18,
      };
      break;
    case 'asphalt':
      base = {
        name: 'Highway Asphalt',
        muPeakLong: 1.32,
        muPeakLat: 1.28,
        pacejkaB: 13.0,
        pacejkaC: 1.72,
        pacejkaE: -0.5,
        rollingResistance: 0.014,
        sandRutDrag: 0.0,
        sinkageM: 0.0,
        optimalPsi: 34,
      };
      break;
    case 'mud':
      base = {
        name: 'Deep Mud',
        muPeakLong: 0.62,
        muPeakLat: 0.54,
        pacejkaB: 5.2,
        pacejkaC: 1.28,
        pacejkaE: 0.25,
        rollingResistance: 0.092,
        sandRutDrag: 0.48,
        sinkageM: 0.085,
        optimalPsi: 16,
      };
      break;
    case 'snow':
      base = {
        name: 'Packed Alpine Snow',
        muPeakLong: 0.72,
        muPeakLat: 0.66,
        pacejkaB: 6.4,
        pacejkaC: 1.35,
        pacejkaE: 0.12,
        rollingResistance: 0.044,
        sandRutDrag: 0.16,
        sinkageM: 0.036,
        optimalPsi: 20,
      };
      break;
    case 'ice':
      base = {
        name: 'Glacier Ice',
        muPeakLong: 0.38,
        muPeakLat: 0.34,
        pacejkaB: 4.5,
        pacejkaC: 1.18,
        pacejkaE: 0.35,
        rollingResistance: 0.009,
        sandRutDrag: 0.0,
        sinkageM: 0.0,
        optimalPsi: 24,
      };
      break;
  }

  // Tire pressure footprint tuning (deflated 14-18 PSI floats on soft sand; 28-36 PSI sharpens hardpack)
  const psiDelta = Math.abs(tirePressurePsi - base.optimalPsi);
  const psiMatch = Math.max(0, 1 - psiDelta / 26); // 1 at optimal PSI
  const pressureGripMult = 0.86 + psiMatch * 0.18;
  const pressureSinkMult = surface === 'soft_sand' || surface === 'wet_sand' ? 1.22 - psiMatch * 0.38 : 1.0;

  // Dynamic monsoon rain blends dry surfaces smoothly toward wet sand behavior
  const wet = Math.max(0, Math.min(1, rainWetness));
  const wetGripMult = surface === 'wet_sand' ? 1.0 : 1 - wet * 0.18;
  const wetDragAdd = surface === 'wet_sand' ? 0 : wet * 0.02;

  // Shamal sandstorm blows loose powdery drift sand over exposed tracks
  const storm = Math.max(0, Math.min(1, sandStormIntensity));
  const stormGripMult = surface === 'rock' ? 1 - storm * 0.04 : 1 - storm * 0.09;
  const stormDragAdd = surface === 'rock' ? storm * 0.004 : storm * 0.015;

  const sandDragMult = surface === 'soft_sand' || surface === 'wet_sand' ? pressureSinkMult : 1.0;

  return {
    ...base,
    muPeakLong: base.muPeakLong * pressureGripMult * wetGripMult * stormGripMult,
    muPeakLat: base.muPeakLat * pressureGripMult * wetGripMult * stormGripMult,
    rollingResistance: base.rollingResistance * sandDragMult + wetDragAdd + stormDragAdd,
    sandRutDrag: base.sandRutDrag * sandDragMult,
    sinkageM: base.sinkageM * pressureSinkMult,
  };
}

/**
 * Evaluates a vehicle's real engine dyno torque curve (RPM -> Torque Nm) via piecewise linear interpolation.
 */
export function sampleEngineTorqueCurve(vehicleId: VehicleId, rpm: number): number {
  const curve = VEHICLE_SPECS[vehicleId].torqueCurve;
  if (rpm <= curve[0][0]) return curve[0][1];
  const last = curve[curve.length - 1];
  if (rpm >= last[0]) {
    // Soft rev-limiter roll-off above redline
    const over = Math.min(1, (rpm - last[0]) / 450);
    return Math.max(0, last[1] * (1 - over));
  }
  for (let i = 0; i < curve.length - 1; i++) {
    const [r0, t0] = curve[i];
    const [r1, t1] = curve[i + 1];
    if (rpm >= r0 && rpm <= r1) {
      const f = (rpm - r0) / Math.max(1, r1 - r0);
      return t0 + (t1 - t0) * f;
    }
  }
  return curve[0][1];
}

// ============================================================================
// Pure 3D Quaternion & Vector Helpers (zero allocations in hot paths)
// ============================================================================
function rotateVecByQuat(
  qx: number,
  qy: number,
  qz: number,
  qw: number,
  vx: number,
  vy: number,
  vz: number,
  out: [number, number, number]
): void {
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  out[0] = vx + qw * tx + (qy * tz - qz * ty);
  out[1] = vy + qw * ty + (qz * tx - qx * tz);
  out[2] = vz + qw * tz + (qx * ty - qy * tx);
}

function rotateVecByQuatInv(
  qx: number,
  qy: number,
  qz: number,
  qw: number,
  vx: number,
  vy: number,
  vz: number,
  out: [number, number, number]
): void {
  rotateVecByQuat(-qx, -qy, -qz, qw, vx, vy, vz, out);
}

function quatFromYawPitchRoll(
  yaw: number,
  pitch: number,
  roll: number
): { qx: number; qy: number; qz: number; qw: number } {
  // Matches Three.js Euler order 'YXZ': q = qY(yaw) * qX(pitch) * qZ(roll)
  const cy = Math.cos(yaw * 0.5);
  const sy = Math.sin(yaw * 0.5);
  const cx = Math.cos(pitch * 0.5);
  const sx = Math.sin(pitch * 0.5);
  const cz = Math.cos(roll * 0.5);
  const sz = Math.sin(roll * 0.5);

  return {
    qx: sx * cy * cz + cx * sy * sz,
    qy: cx * sy * cz - sx * cy * sz,
    qz: cx * cy * sz - sx * sy * cz,
    qw: cx * cy * cz + sx * sy * sz,
  };
}

function extractEulerYXZ(
  qx: number,
  qy: number,
  qz: number,
  qw: number
): { yaw: number; pitch: number; roll: number } {
  // Rotation matrix elements for YXZ extraction
  const m11 = 1 - 2 * (qy * qy + qz * qz);
  const m12 = 2 * (qx * qy - qz * qw);
  const m13 = 2 * (qx * qz + qy * qw);
  const m21 = 2 * (qx * qy + qz * qw);
  const m22 = 1 - 2 * (qx * qx + qz * qz);
  const m23 = 2 * (qy * qz - qx * qw);
  const m33 = 1 - 2 * (qx * qx + qy * qy);

  const pitch = Math.asin(-Math.max(-1, Math.min(1, m23)));
  let yaw = 0;
  let roll = 0;
  if (Math.abs(m23) < 0.9999) {
    yaw = Math.atan2(m13, m33);
    roll = Math.atan2(m21, m22);
  } else {
    yaw = Math.atan2(-m12, m11);
    roll = 0;
  }
  return { yaw, pitch, roll };
}

function pacejkaFormula(slip: number, B: number, C: number, E: number): number {
  const bx = B * slip;
  return Math.sin(C * Math.atan(bx - E * (bx - Math.atan(bx))));
}

export function createHealthyDamage(): DamageState {
  return createHealthyDamageState();
}

export function calculateDriveSpecs(
  vehicleId: VehicleId,
  tuning: VehicleTuning,
  damage: DamageState
): DerivedDriveSpecs {
  const spec = VEHICLE_SPECS[vehicleId];
  const mech = computeMechanicalDamageEffects(damage, 0);

  const engineHealthFactor = mech.enginePowerFactor;
  const suspensionHealthFactor = 0.56 + 0.44 * (damage.suspension / 100);
  const tireHealthFactor = 0.52 + 0.48 * (damage.tires / 100);

  const massKg = spec.baseMassKg;
  const cgHeight = Math.max(0.14, Math.min(0.78, spec.cgHeight + (tuning.cgHeightOffset ?? 0)));

  // Box-model principal moments of inertia derived from exact vehicle body dimensions
  const w = spec.bodyWidth;
  const h = spec.bodyHeight;
  const l = spec.bodyLength;
  const inertiaX = (massKg / 12) * (h * h + l * l) * 1.08; // Pitch
  const inertiaY = (massKg / 12) * (w * w + l * l) * 1.12; // Yaw
  const inertiaZ = (massKg / 12) * (w * w + h * h) * 1.18; // Roll

  const finalDriveRatio = FINAL_DRIVE_RATIOS[tuning.gearRatio];
  const transferRatio = tuning.drivetrain === '4L' ? 2.45 : 1.0;

  const engineStage = tuning.engineStage ?? 1;
  const engineStageMult = engineStage === 3 ? 1.28 : engineStage === 2 ? 1.14 : 1.0;
  const suspStage = tuning.suspensionStage ?? 1;
  const suspStageMult = suspStage === 3 ? 1.24 : suspStage === 2 ? 1.12 : 1.0;
  const suspStageTravelBonus = (suspStage - 1) * 0.03;

  // Theoretical top speed in 6th gear at redline scaled by transfer case range (4H vs 4L)
  const topWheelRadSec =
    (spec.maxRpm * ((2 * Math.PI) / 60)) / (FORWARD_GEAR_RATIOS[5] * finalDriveRatio * transferRatio);
  const maxForwardSpeedMs = Math.min(
    58 / transferRatio,
    topWheelRadSec * spec.wheelRadius * (0.94 + tuning.enginePower * engineStageMult * 0.08)
  );

  // Per-corner suspension spring/damper degradation is applied independently per wheel in stepSingleSubstep;
  // base values here stay clean while anti-roll scales with average suspension health.
  const springK = spec.springRateNPerM * tuning.springStiffness * suspStageMult;
  const damperBump = spec.damperBumpNsPerM * (0.85 + tuning.damperRebound * 0.15) * suspStageMult;
  const damperRebound = spec.damperReboundNsPerM * tuning.damperRebound * suspStageMult;
  const antiRollK = spec.antiRollNPerM * (tuning.antiRollStiffness ?? 1.0) * suspensionHealthFactor * suspStageMult;

  return {
    massKg,
    cgHeight,
    inertiaX,
    inertiaY,
    inertiaZ,
    suspensionRestLength: Math.max(0.4, spec.baseRestLength + tuning.rideHeight + suspStageTravelBonus),
    springK,
    damperBump,
    damperRebound,
    antiRollK,
    gripMultiplier: tireHealthFactor,
    enginePowerMult: tuning.enginePower * engineStageMult * engineHealthFactor,
    finalDriveRatio,
    transferRatio,
    maxForwardSpeedMs,
    maxReverseSpeedMs: 14.5,
  };
}

export function getTireCompoundSurfaceMult(
  compound: TireCompoundId,
  surface: SurfaceType
): number {
  switch (compound) {
    case 'sand_paddle':
      if (surface === 'soft_sand') return 1.24;
      if (surface === 'wet_sand') return 1.08;
      if (surface === 'compacted_sand') return 1.04;
      if (surface === 'asphalt') return 0.9;
      return 0.95;
    case 'rock_crawler':
      if (surface === 'rock') return 1.22;
      if (surface === 'gravel') return 1.12;
      if (surface === 'soft_sand') return 1.04;
      if (surface === 'asphalt') return 0.92;
      return 1.0;
    case 'mud_terrain':
      if (surface === 'mud') return 1.32;
      if (surface === 'wet_sand') return 1.22;
      if (surface === 'snow') return 1.14;
      if (surface === 'gravel') return 1.14;
      if (surface === 'rock') return 1.05;
      if (surface === 'soft_sand') return 1.06;
      if (surface === 'ice') return 1.08;
      return 0.98;
    case 'all_terrain':
    default:
      if (surface === 'asphalt') return 1.1;
      if (surface === 'compacted_sand') return 1.06;
      if (surface === 'snow') return 1.04;
      if (surface === 'mud') return 0.96;
      return 1.0;
  }
}

export function computeVehicleStats(
  vehicleId: VehicleId,
  tuning: VehicleTuning
): VehicleStatsSnapshot {
  const spec = VEHICLE_SPECS[vehicleId];
  const derived = calculateDriveSpecs(vehicleId, tuning, createHealthyDamage());
  const engineStage = tuning.engineStage ?? 1;
  const suspStage = tuning.suspensionStage ?? 1;
  const tireId = tuning.tireCompound ?? 'all_terrain';
  void TIRE_COMPOUNDS;

  const baseHp = spec.basePowerKw * 1.341;
  const boostFactor = 1 + tuning.turboBoost * 0.16;
  const powerHp = Math.round(baseHp * derived.enginePowerMult * boostFactor);
  const peakCurveNm = Math.max(...spec.torqueCurve.map(([, t]) => t));
  const torqueNm = Math.round(peakCurveNm * derived.enginePowerMult * boostFactor);
  const weightKg = Math.round(spec.baseMassKg);
  const pwrToWeight = powerHp / Math.max(1.2, weightKg / 1000);
  const gearTopSpeedMult =
    tuning.gearRatio === 'tall' ? 1.12 : tuning.gearRatio === 'balanced' ? 1.04 : 0.95;
  const speedCapKmh =
    spec.category === 'hypercar' ? 420 : spec.category === 'luxury_gt' ? 335 : 235;
  const aeroBonusKmh =
    spec.category === 'hypercar' ? 128 : spec.category === 'luxury_gt' ? 68 : 0;
  const topSpeedKmh = Math.min(
    speedCapKmh,
    Math.round(
      (118 + aeroBonusKmh + Math.pow(pwrToWeight, 0.44) * 7.6) *
        gearTopSpeedMult /
        (tuning.drivetrain === '4L' ? 1.65 : 1.0)
    )
  );
  const clearanceCm = Math.round(
    24 +
      (spec.wheelRadius - 0.45) * 45 +
      (derived.suspensionRestLength - spec.baseRestLength) * 100
  );

  const sandGrip = getTireCompoundSurfaceMult(tireId, 'soft_sand');
  const rockGrip = getTireCompoundSurfaceMult(tireId, 'rock');
  const hwyGrip = getTireCompoundSurfaceMult(tireId, 'asphalt');

  const offroadScore = Math.min(
    100,
    Math.round(
      42 +
        (tuning.drivetrain !== '2WD' ? 14 : 0) +
        (tuning.centerDiffLocked ? 8 : 0) +
        (sandGrip - 0.9) * 45 +
        (suspStage - 1) * 7 +
        Math.min(18, (clearanceCm - 24) * 0.85)
    )
  );
  const climbScore = Math.min(
    100,
    Math.round(
      36 +
        (tuning.drivetrain === '4L' ? 18 : tuning.drivetrain === '4H' ? 10 : 0) +
        (tuning.gearRatio === 'short' ? 10 : tuning.gearRatio === 'balanced' ? 5 : 0) +
        (rockGrip - 0.9) * 52 +
        Math.min(18, pwrToWeight * 0.055) +
        (engineStage - 1) * 4
    )
  );
  const handlingScore = Math.min(
    100,
    Math.round(
      40 +
        (spec.steerResponse - 5.5) * 4.5 +
        (hwyGrip - 0.88) * 40 +
        Math.min(16, tuning.antiRollStiffness * 8) +
        (suspStage - 1) * 6 -
        Math.max(0, tuning.rideHeight) * 28
    )
  );

  return {
    powerHp,
    torqueNm,
    topSpeedKmh,
    weightKg,
    clearanceCm,
    offroadScore,
    climbScore,
    handlingScore,
  };
}

export function createVehicleState(
  vehicleId: VehicleId,
  tuning: VehicleTuning,
  spawnX = 0,
  spawnZ = 8,
  spawnYaw = 0
): VehiclePhysicsState {
  const spec = VEHICLE_SPECS[vehicleId];
  const derived = calculateDriveSpecs(vehicleId, tuning, createHealthyDamage());
  const groundY = terrainHeightFast(spawnX, spawnZ);
  const restLen = derived.suspensionRestLength;
  const staticSag = Math.min(restLen * 0.55, (derived.massKg * GRAVITY * 0.25) / derived.springK);
  const staticComp = staticSag / restLen;
  const halfW = spec.trackWidth * 0.5;
  const halfL = spec.wheelbase * 0.5;
  const surf = surfaceTypeAt(spawnX, spawnZ);
  const q = quatFromYawPitchRoll(spawnYaw, 0, 0);
  const chassisY = groundY + spec.wheelRadius + (restLen - staticSag);

  const makeWheel = (id: 'FL' | 'FR' | 'RL' | 'RR', lx: number, lz: number): WheelTelemetry => ({
    id,
    localX: lx,
    localY: 0,
    localZ: lz,
    suspensionLength: restLen - staticSag,
    compression: staticComp,
    compressionVelocity: 0,
    contact: true,
    worldY: groundY + spec.wheelRadius,
    rayOriginX: spawnX + lx,
    rayOriginY: chassisY,
    rayOriginZ: spawnZ + lz,
    rayEndX: spawnX + lx,
    rayEndY: groundY,
    rayEndZ: spawnZ + lz,
    contactX: spawnX + lx,
    contactY: groundY,
    contactZ: spawnZ + lz,
    normalX: 0,
    normalY: 1,
    normalZ: 0,
    springForceN: derived.massKg * GRAVITY * 0.25,
    damperForceN: 0,
    normalForceN: derived.massKg * GRAVITY * 0.25,
    longitudinalForceN: 0,
    lateralForceN: 0,
    driveTorqueNm: 0,
    angularVelocity: 0,
    wheelRpm: 0,
    spinAngle: 0,
    steerAngle: 0,
    slipRatio: 0,
    slipAngleRad: 0,
    surface: surf,
  });

  return {
    x: spawnX,
    y: chassisY,
    z: spawnZ,
    vx: 0,
    vy: 0,
    vz: 0,
    qx: q.qx,
    qy: q.qy,
    qz: q.qz,
    qw: q.qw,
    wx: 0,
    wy: 0,
    wz: 0,
    yaw: spawnYaw,
    pitch: 0,
    roll: 0,
    yawRate: 0,
    pitchRate: 0,
    rollRate: 0,
    cgWorldX: spawnX,
    cgWorldY: chassisY + derived.cgHeight,
    cgWorldZ: spawnZ,
    steerAngle: 0,
    speedKmh: 0,
    forwardSpeed: 0,
    rpm: spec.idleRpm,
    engineTorqueNm: 0,
    gear: 1,
    shiftCooldown: 0,
    turboPsi: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    centerDiffLocked: tuning.centerDiffLocked ?? true,
    groundedWheels: 4,
    airTime: 0,
    isDrifting: false,
    isRolledOver: false,
    rolloverTimer: 0,
    rolloverProgress: 0,
    weightTransferLongG: 0,
    weightTransferLatG: 0,
    surface: surf,
    wheels: [
      makeWheel('FL', -halfW, -halfL),
      makeWheel('FR', halfW, -halfL),
      makeWheel('RL', -halfW, halfL),
      makeWheel('RR', halfW, halfL),
    ],
    damage: createHealthyDamage(),
    lastImpactSeverity: 0,
    lastImpactZone: null,
    lastImpactMaterial: null,
    lastDamagedComponents: [],
    dirtLevel: 0,
    inRepairZone: false,
    fuelPct: 100,
    boostPct: 100,
    boostActive: false,
    tireTractionPct: 100,
  };
}

export function captureVehiclePose(state: VehiclePhysicsState): VehiclePoseSnapshot {
  return {
    x: state.x,
    y: state.y,
    z: state.z,
    qx: state.qx,
    qy: state.qy,
    qz: state.qz,
    qw: state.qw,
    wheelSuspensionLen: [
      state.wheels[0].suspensionLength,
      state.wheels[1].suspensionLength,
      state.wheels[2].suspensionLength,
      state.wheels[3].suspensionLength,
    ],
    wheelCompression: [
      state.wheels[0].compression,
      state.wheels[1].compression,
      state.wheels[2].compression,
      state.wheels[3].compression,
    ],
    wheelSteerAngle: [
      state.wheels[0].steerAngle,
      state.wheels[1].steerAngle,
      state.wheels[2].steerAngle,
      state.wheels[3].steerAngle,
    ],
    wheelSpinAngle: [
      state.wheels[0].spinAngle,
      state.wheels[1].spinAngle,
      state.wheels[2].spinAngle,
      state.wheels[3].spinAngle,
    ],
  };
}

export function copyVehiclePose(src: VehiclePhysicsState, dst: VehiclePoseSnapshot): void {
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
  dst.qx = src.qx;
  dst.qy = src.qy;
  dst.qz = src.qz;
  dst.qw = src.qw;
  for (let i = 0; i < 4; i++) {
    dst.wheelSuspensionLen[i] = src.wheels[i].suspensionLength;
    dst.wheelCompression[i] = src.wheels[i].compression;
    dst.wheelSteerAngle[i] = src.wheels[i].steerAngle;
    dst.wheelSpinAngle[i] = src.wheels[i].spinAngle;
  }
}

export function interpolateVehiclePose(
  prev: VehiclePoseSnapshot,
  curr: VehiclePoseSnapshot,
  alpha: number,
  out: VehiclePoseSnapshot
): void {
  const t = Math.max(0, Math.min(1, alpha));
  out.x = prev.x + (curr.x - prev.x) * t;
  out.y = prev.y + (curr.y - prev.y) * t;
  out.z = prev.z + (curr.z - prev.z) * t;

  // Shortest-path normalized quaternion slerp
  let dot = prev.qx * curr.qx + prev.qy * curr.qy + prev.qz * curr.qz + prev.qw * curr.qw;
  let cx = curr.qx;
  let cy = curr.qy;
  let cz = curr.qz;
  let cw = curr.qw;
  if (dot < 0) {
    dot = -dot;
    cx = -cx;
    cy = -cy;
    cz = -cz;
    cw = -cw;
  }
  let qx: number;
  let qy: number;
  let qz: number;
  let qw: number;
  if (dot > 0.9995) {
    qx = prev.qx + (cx - prev.qx) * t;
    qy = prev.qy + (cy - prev.qy) * t;
    qz = prev.qz + (cz - prev.qz) * t;
    qw = prev.qw + (cw - prev.qw) * t;
  } else {
    const theta0 = Math.acos(Math.max(-1, Math.min(1, dot)));
    const sinTheta0 = Math.sin(theta0);
    const s0 = Math.sin((1 - t) * theta0) / sinTheta0;
    const s1 = Math.sin(t * theta0) / sinTheta0;
    qx = prev.qx * s0 + cx * s1;
    qy = prev.qy * s0 + cy * s1;
    qz = prev.qz * s0 + cz * s1;
    qw = prev.qw * s0 + cw * s1;
  }
  const qLen = Math.hypot(qx, qy, qz, qw) || 1;
  out.qx = qx / qLen;
  out.qy = qy / qLen;
  out.qz = qz / qLen;
  out.qw = qw / qLen;

  for (let i = 0; i < 4; i++) {
    out.wheelSuspensionLen[i] =
      prev.wheelSuspensionLen[i] + (curr.wheelSuspensionLen[i] - prev.wheelSuspensionLen[i]) * t;
    out.wheelCompression[i] =
      prev.wheelCompression[i] + (curr.wheelCompression[i] - prev.wheelCompression[i]) * t;
    out.wheelSteerAngle[i] =
      prev.wheelSteerAngle[i] + (curr.wheelSteerAngle[i] - prev.wheelSteerAngle[i]) * t;
    out.wheelSpinAngle[i] =
      prev.wheelSpinAngle[i] + (curr.wheelSpinAngle[i] - prev.wheelSpinAngle[i]) * t;
  }
}

/**
 * Cleanly recovers a rolled-over or stuck SUV upright above local terrain while preserving heading.
 */
export function recoverVehicle(
  state: VehiclePhysicsState,
  vehicleId: VehicleId,
  tuning: VehicleTuning
): void {
  const spec = VEHICLE_SPECS[vehicleId];
  const restLen = Math.max(0.4, spec.baseRestLength + tuning.rideHeight);
  const groundY = terrainHeightFast(state.x, state.z);
  const q = quatFromYawPitchRoll(state.yaw, 0, 0);

  state.y = Math.max(state.y + 0.55, groundY + spec.wheelRadius + restLen + 0.35);
  state.qx = q.qx;
  state.qy = q.qy;
  state.qz = q.qz;
  state.qw = q.qw;
  state.vx *= 0.25;
  state.vy = 0;
  state.vz *= 0.25;
  state.wx = 0;
  state.wy = 0;
  state.wz = 0;
  state.pitch = 0;
  state.roll = 0;
  state.pitchRate = 0;
  state.rollRate = 0;
  state.yawRate = 0;
  state.isRolledOver = false;
  state.rolloverTimer = 0;
  state.rolloverProgress = 0;
  for (let i = 0; i < 4; i++) {
    state.wheels[i].angularVelocity = 0;
    state.wheels[i].wheelRpm = 0;
    state.wheels[i].compression = 0.2;
    state.wheels[i].suspensionLength = restLen * 0.8;
  }
}

export interface CollisionDamageOptions {
  localPoint?: { x: number; y: number; z: number };
  impulseNs?: number;
  wheelIndex?: 0 | 1 | 2 | 3;
  vehicleId?: VehicleId;
}

export function applyCollisionDamage(
  state: VehiclePhysicsState,
  zone: 'front' | 'rear' | 'left' | 'right' | 'bottom',
  impactSpeedMs: number,
  material: ImpactMaterial = 'rock',
  options?: CollisionDamageOptions
): number {
  const spec = options?.vehicleId ? VEHICLE_SPECS[options.vehicleId] : undefined;
  const result = applyLocationDamage(state.damage, {
    zone,
    impactSpeedMs,
    material,
    impulseNs: options?.impulseNs,
    vehicleMassKg: spec?.baseMassKg,
    localPoint: options?.localPoint,
    halfWidth: spec ? spec.bodyWidth * 0.5 : undefined,
    halfLength: spec ? spec.bodyLength * 0.5 : undefined,
    bodyHeight: spec?.bodyHeight,
    wheelIndex: options?.wheelIndex,
  });

  if (result.severity <= 0) return 0;

  state.lastImpactSeverity = Math.max(state.lastImpactSeverity, result.severity);
  state.lastImpactZone = zone;
  state.lastImpactMaterial = material;
  if (result.affectedLabels.length > 0) {
    state.lastDamagedComponents = result.affectedLabels;
  }
  return result.severity;
}

export function repairVehicle(state: VehiclePhysicsState): void {
  state.damage = createHealthyDamage();
  state.lastImpactSeverity = 0;
  state.lastImpactZone = null;
  state.lastImpactMaterial = null;
  state.lastDamagedComponents = [];
  state.dirtLevel = 0;
  state.fuelPct = 100;
  state.boostPct = 100;
}

/**
 * Sequential Manual Gearbox Shifter: R (-1) <-> N (0) <-> 1 <-> 2 <-> 3 <-> 4 <-> 5 <-> 6.
 * Applies realistic directional safety interlocks so players cannot slam Reverse at high forward speed.
 */
export function requestManualShift(
  state: VehiclePhysicsState,
  direction: 'up' | 'down',
  vehicleId: VehicleId
): boolean {
  const spec = VEHICLE_SPECS[vehicleId];
  const current = state.gear;
  const next = direction === 'up' ? current + 1 : current - 1;
  if (next < -1 || next > 6) return false;

  // Prevent slamming Reverse while moving forward > 10 km/h
  if (next === -1 && state.forwardSpeed > 2.8) return false;
  // Prevent slamming 1st while reversing > 10 km/h
  if (next >= 1 && current <= 0 && state.forwardSpeed < -2.8) return false;

  state.gear = next;
  state.shiftCooldown = 0.14;
  // Crisp throttle blip on downshift for tactile sequential rally feel
  if (direction === 'down' && next >= 1) {
    state.rpm = Math.min(spec.maxRpm, state.rpm + 650);
  }
  return true;
}

export interface PhysicsStepEvents {
  impactSeverity: number;
  impactZone: 'front' | 'rear' | 'left' | 'right' | 'bottom' | null;
  impactMaterial: ImpactMaterial | null;
  impactPoint: { x: number; y: number; z: number } | null;
  damagedComponents: string[];
  gearChanged: boolean;
  turboBlowOff: boolean;
  repaired: boolean;
  recoveredRollover: boolean;
  landedHard: number; // 0..1 landing intensity for landing dust puff
}

function getVehicleHalfExtents(vehicleId: VehicleId): { halfW: number; halfL: number } {
  const spec = VEHICLE_SPECS[vehicleId];
  return {
    halfW: spec.bodyWidth * 0.5,
    halfL: spec.bodyLength * 0.5,
  };
}

// Reusable scratch buffers to keep physics step 100% zero-GC
const _rightW: [number, number, number] = [1, 0, 0];
const _upW: [number, number, number] = [0, 1, 0];
const _fwdW: [number, number, number] = [0, 0, -1];
const _hpWorld: [number, number, number] = [0, 0, 0];
const _cgOffsetW: [number, number, number] = [0, 0, 0];
const _localTorque: [number, number, number] = [0, 0, 0];
const _worldAlpha: [number, number, number] = [0, 0, 0];
const _localOmega: [number, number, number] = [0, 0, 0];
const _hullWorld: [number, number, number] = [0, 0, 0];

// Roof & upper-chassis rigid hull corners for rollover ground contact (in chassis local frame)
const HULL_CONTACT_POINTS: [number, number, number, 'front' | 'rear' | 'left' | 'right'][] = [
  [-0.82, 1.56, -1.35, 'left'], // Front-left roof
  [0.82, 1.56, -1.35, 'right'], // Front-right roof
  [-0.82, 1.56, 1.75, 'left'], // Rear-left roof
  [0.82, 1.56, 1.75, 'right'], // Rear-right roof
  [0.0, 0.85, -2.25, 'front'], // Front hood nose
  [0.0, 0.85, 2.22, 'rear'], // Rear upper tailgate
];

/**
 * True 6-DOF Rigid-Body + Independent 4-Wheel Raycast Suspension Off-Road Physics Step.
 *
 * ZERO fake body pitch/roll animation:
 * All vertical heave, pitch (dive/squat/dune cresting), roll (cornering lean/rollovers),
 * and yaw emerge exclusively from physical wheel raycast spring-damper loads, anti-roll bars,
 * Pacejka longitudinal/lateral tire contact forces, drivetrain/differential torques, and
 * 3D r x F rigid-body moments around the real vehicle Center of Gravity.
 */
function stepSingleSubstep(
  state: VehiclePhysicsState,
  vehicleId: VehicleId,
  tuning: VehicleTuning,
  input: InputState,
  dt: number,
  rainWetness: number,
  sandStormIntensity: number,
  windX: number,
  windZ: number,
  eventsOut: PhysicsStepEvents,
  allowAutoRepair = true,
  transmissionMode: TransmissionMode = 'auto'
): void {
  physicsSimClockSec += dt;
  const spec = VEHICLE_SPECS[vehicleId];
  const horizSpeedInit = Math.hypot(state.vx, state.vz);
  const rpmRatioInit = (state.rpm - spec.idleRpm) / Math.max(1, spec.maxRpm - spec.idleRpm);
  stepDamageThermals(state.damage, dt, state.throttle, rpmRatioInit, horizSpeedInit, state.turboPsi);

  const derived = calculateDriveSpecs(vehicleId, tuning, state.damage);
  const mech = computeMechanicalDamageEffects(state.damage, physicsSimClockSec);
  const wheelRadius = spec.wheelRadius;
  const restLen = derived.suspensionRestLength;
  const halfW = spec.trackWidth * 0.5;
  const halfL = spec.wheelbase * 0.5;
  const maxRayLen = restLen + wheelRadius;
  const mass = derived.massKg;
  const maxWheelForce = mass * GRAVITY * 4.2;

  const prevGear = state.gear;
  const prevThrottle = state.throttle;
  const prevTurbo = state.turboPsi;
  const prevGrounded = state.groundedWheels;
  state.centerDiffLocked = tuning.centerDiffLocked ?? true;

  // Normalize quaternion to prevent numerical drift
  const qNorm = Math.hypot(state.qx, state.qy, state.qz, state.qw) || 1;
  state.qx /= qNorm;
  state.qy /= qNorm;
  state.qz /= qNorm;
  state.qw /= qNorm;

  // Body basis vectors in world space
  rotateVecByQuat(state.qx, state.qy, state.qz, state.qw, 1, 0, 0, _rightW);
  rotateVecByQuat(state.qx, state.qy, state.qz, state.qw, 0, 1, 0, _upW);
  rotateVecByQuat(state.qx, state.qy, state.qz, state.qw, 0, 0, -1, _fwdW);

  const rx = _rightW[0], ry = _rightW[1], rz = _rightW[2];
  const ux = _upW[0], uy = _upW[1], uz = _upW[2];
  const fx = _fwdW[0], fy = _fwdW[1], fz = _fwdW[2];

  // World Center of Gravity position (chassis origin + local CG height along body +Y)
  _cgOffsetW[0] = ux * derived.cgHeight;
  _cgOffsetW[1] = uy * derived.cgHeight;
  _cgOffsetW[2] = uz * derived.cgHeight;
  const cgX = state.x + _cgOffsetW[0];
  const cgY = state.y + _cgOffsetW[1];
  const cgZ = state.z + _cgOffsetW[2];
  state.cgWorldX = cgX;
  state.cgWorldY = cgY;
  state.cgWorldZ = cgZ;

  // Progressive speed-sensitive steering (nimble at low speed, ultra-stable & planted at 120-200 km/h)
  const horizSpeed = Math.hypot(state.vx, state.vz);
  const vFwdBody = state.vx * fx + state.vy * fy + state.vz * fz;
  const vRightBody = state.vx * rx + state.vy * ry + state.vz * rz;
  const speedSteerScale = 1 / (1 + horizSpeed * 0.068 + horizSpeed * horizSpeed * 0.00055);
  const targetSteer = input.steer * spec.maxSteerRad * speedSteerScale + mech.steerPullRad;
  const steerRate = Math.abs(input.steer) > 0.05 ? spec.steerResponse * 0.92 : spec.steerResponse * 1.75;
  state.steerAngle += (targetSteer - state.steerAngle) * (1 - Math.exp(-steerRate * dt));

  // Throttle & brake pedal smoothing
  const targetThrottle = state.damage.overall > 0 ? input.throttle : 0;
  state.throttle += (targetThrottle - state.throttle) * (1 - Math.exp(-11.0 * dt));
  state.brake += (input.brake - state.brake) * (1 - Math.exp(-14.0 * dt));
  state.handbrake = input.handbrake;

  // Determine driving direction & 6-speed gearbox (Automatic or Sequential Manual R/N/1-6)
  state.shiftCooldown = Math.max(0, state.shiftCooldown - dt);
  const isManual = transmissionMode === 'manual';

  if (!isManual) {
    const wantReverse =
      (state.brake > 0.12 && vFwdBody < 0.7 && state.throttle < 0.05) ||
      (state.gear === -1 && vFwdBody < 0.45 && state.throttle < 0.15);

    const shiftJitterWave =
      mech.transmissionShiftJitterRpm > 0
        ? Math.sin(physicsSimClockSec * 4.3) * mech.transmissionShiftJitterRpm
        : 0;

    if (wantReverse) {
      state.gear = -1;
    } else {
      if (state.gear <= 0) state.gear = 1;
      if (state.shiftCooldown <= 0) {
        if (state.rpm > spec.shiftUpRpm + shiftJitterWave && state.gear < 6 && state.throttle > 0.15) {
          state.gear++;
          state.shiftCooldown = 0.22 * mech.shiftCooldownMult;
        } else if (state.rpm < spec.shiftDownRpm + shiftJitterWave * 0.6 && state.gear > 1) {
          state.gear--;
          state.shiftCooldown = 0.2 * mech.shiftCooldownMult;
        }
      }
    }
  }

  // Compute coupled engine RPM from driven wheel angular velocities + torque converter & damaged clutch slip
  const isNeutral = state.gear === 0;
  const activeGearRatio =
    state.gear === -1
      ? REVERSE_GEAR_RATIO
      : state.gear === 0
        ? 0
        : FORWARD_GEAR_RATIOS[Math.min(5, Math.max(0, state.gear - 1))];
  const totalGearRatio = activeGearRatio * derived.finalDriveRatio * derived.transferRatio;

  const drivenAvgOmega =
    tuning.drivetrain === '2WD'
      ? (state.wheels[2].angularVelocity + state.wheels[3].angularVelocity) * 0.5
      : (state.wheels[0].angularVelocity +
          state.wheels[1].angularVelocity +
          state.wheels[2].angularVelocity +
          state.wheels[3].angularVelocity) *
        0.25;
  const wheelCoupledRpm = Math.abs(drivenAvgOmega) * totalGearRatio * (60 / (2 * Math.PI));
  const effectivePedal = !isManual && state.gear === -1 ? state.brake : state.throttle;
  const converterSlipRpm =
    effectivePedal * 1150 * Math.max(0.15, 1 - horizSpeed / 14) +
    state.damage.transmissionSlip * effectivePedal * 950;
  const targetRpm = isNeutral
    ? Math.max(
        spec.idleRpm,
        Math.min(spec.maxRpm, spec.idleRpm + state.throttle * (spec.maxRpm - spec.idleRpm) * 0.92)
      )
    : Math.max(
        spec.idleRpm,
        Math.min(
          spec.maxRpm,
          Math.max(spec.idleRpm + converterSlipRpm, wheelCoupledRpm + converterSlipRpm * 0.45)
        )
      );
  state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-(isNeutral ? 15.0 : 12.5) * dt));

  // Turbocharger spool, boost reserve & fuel consumption
  const boostEngaged =
    !isNeutral && input.boost && state.boostPct > 1.5 && state.fuelPct > 0.5 && effectivePedal > 0.08;
  state.boostActive = boostEngaged;
  if (boostEngaged) {
    state.boostPct = Math.max(0, state.boostPct - 16.5 * dt);
  } else {
    const rechargeRate = horizSpeed > 5 ? 6.8 : 4.2;
    state.boostPct = Math.min(100, state.boostPct + rechargeRate * dt);
  }

  const fuelBurnRate =
    0.015 +
    effectivePedal * (0.14 + Math.max(0, rpmRatioInit) * 0.14) * (tuning.drivetrain === '4L' ? 1.15 : 1.0) +
    (boostEngaged ? 0.18 : 0);
  state.fuelPct = Math.max(0, state.fuelPct - fuelBurnRate * dt);
  const fuelFactor = state.fuelPct > 0.5 ? 1.0 : 0.22;

  const targetPsi =
    tuning.turboBoost *
    22 *
    effectivePedal *
    Math.min(1, Math.max(0, (state.rpm - 1450) / 3200));
  state.turboPsi += (targetPsi - state.turboPsi) * (1 - Math.exp(-6.5 * dt));
  if (tuning.turboBoost > 0.25 && prevThrottle > 0.52 && state.throttle < 0.2 && prevTurbo > 8.0) {
    eventsOut.turboBlowOff = true;
  }

  // Real Engine Torque Curve + Boost + Fuel + Overheating Derate + Transmission Clutch Slip Torque Loss
  const baseDynoTorque = sampleEngineTorqueCurve(vehicleId, state.rpm);
  const turboMult = 1 + (state.turboPsi / 22) * 0.22;
  const boostMult = boostEngaged ? 1.24 : 1.0;
  const engineNetTorque =
    effectivePedal > 0.02
      ? baseDynoTorque * effectivePedal * derived.enginePowerMult * turboMult * boostMult * fuelFactor
      : -Math.min(140, (state.rpm - spec.idleRpm) * 0.032) * (tuning.drivetrain === '4L' ? 1.75 : 1.0);
  state.engineTorqueNm = Math.max(0, engineNetTorque);

  const driveSign = state.gear === -1 ? -1 : state.gear === 0 ? 0 : 1;
  const totalDriveTorqueNm = isNeutral
    ? 0
    : engineNetTorque * totalGearRatio * DRIVETRAIN_EFFICIENCY * mech.transmissionTorqueMult * driveSign;

  // ============================================================================
  // 1. Differential Simulation: 2WD / 4H / 4L + Center Diff Lock + Axle LSD
  // ============================================================================
  const frontAvgOmega = (state.wheels[0].angularVelocity + state.wheels[1].angularVelocity) * 0.5;
  const rearAvgOmega = (state.wheels[2].angularVelocity + state.wheels[3].angularVelocity) * 0.5;

  let frontAxleTorque = 0;
  let rearAxleTorque = 0;
  const drivetrain: DrivetrainMode = tuning.drivetrain;

  if (drivetrain === '2WD') {
    frontAxleTorque = 0;
    rearAxleTorque = totalDriveTorqueNm;
  } else {
    // Nominal 45% front / 55% rear torque bias for balanced desert SUV handling
    const baseFrontSplit = 0.45;
    const baseRearSplit = 0.55;
    if (state.centerDiffLocked) {
      // Mechanically locked center differential: equal speed enforced via stiff coupling torque
      const lockStiffness = 520; // Nm per rad/s difference between front & rear propshafts
      const lockTransfer = Math.max(
        -Math.abs(totalDriveTorqueNm) * 0.85 - 1200,
        Math.min(Math.abs(totalDriveTorqueNm) * 0.85 + 1200, (rearAvgOmega - frontAvgOmega) * lockStiffness)
      );
      frontAxleTorque = totalDriveTorqueNm * baseFrontSplit + lockTransfer;
      rearAxleTorque = totalDriveTorqueNm * baseRearSplit - lockTransfer;
    } else {
      // Open / light-viscous center differential: spinning axle bleeds torque when grip is asymmetric!
      const speedDiff = Math.abs(frontAvgOmega) - Math.abs(rearAvgOmega);
      const bleed = Math.max(-0.26, Math.min(0.26, speedDiff * 0.045));
      const viscousBias = (rearAvgOmega - frontAvgOmega) * 35;
      frontAxleTorque = totalDriveTorqueNm * (baseFrontSplit - bleed) + viscousBias;
      rearAxleTorque = totalDriveTorqueNm * (baseRearSplit + bleed) - viscousBias;
    }
  }

  // Axle-level Limited-Slip Differentials (FL<->FR and RL<->RR)
  const wheelDriveTorques: [number, number, number, number] = [0, 0, 0, 0];
  const lsdK = 180 * spec.axleLsdLock;
  const frontLsd = Math.max(-1800, Math.min(1800, (state.wheels[1].angularVelocity - state.wheels[0].angularVelocity) * lsdK));
  const rearLsd = Math.max(-1800, Math.min(1800, (state.wheels[3].angularVelocity - state.wheels[2].angularVelocity) * lsdK));

  wheelDriveTorques[0] = frontAxleTorque * 0.5 + (drivetrain !== '2WD' ? frontLsd : 0);
  wheelDriveTorques[1] = frontAxleTorque * 0.5 - (drivetrain !== '2WD' ? frontLsd : 0);
  wheelDriveTorques[2] = rearAxleTorque * 0.5 + rearLsd;
  wheelDriveTorques[3] = rearAxleTorque * 0.5 - rearLsd;

  // ============================================================================
  // 2. Per-Wheel Ground Raycasting & Suspension Spring/Damper/Anti-Roll Forces
  // ============================================================================
  // Accumulate total 3D world force (N) and total 3D world torque around CG (N*m)
  let totalFx = 0;
  let totalFy = -mass * GRAVITY;
  let totalFz = 0;
  let totalTx = 0;
  let totalTy = 0;
  let totalTz = 0;

  // First pass: Raycast all 4 independent wheels to get exact contact & compression
  const rayDirX = -ux;
  const rayDirY = -uy;
  const rayDirZ = -uz;

  const surfCache: SurfaceTireCharacteristics[] = new Array(4);
  const compDists = [0, 0, 0, 0];
  const compVels = [0, 0, 0, 0];
  let groundedCount = 0;

  for (let i = 0; i < 4; i++) {
    const w = state.wheels[i];
    w.localX = i % 2 === 0 ? -halfW : halfW;
    w.localY = 0;
    w.localZ = i < 2 ? -halfL : halfL;

    // Ackermann steering geometry on front wheels
    if (i < 2) {
      const ackermann =
        (i === 0 && state.steerAngle > 0) || (i === 1 && state.steerAngle < 0) ? 1.12 : 0.92;
      w.steerAngle = state.steerAngle * ackermann;
    } else {
      w.steerAngle = 0;
    }

    // World hardpoint origin = chassisPos + R * (localX, 0, localZ)
    rotateVecByQuat(state.qx, state.qy, state.qz, state.qw, w.localX, w.localY, w.localZ, _hpWorld);
    const ox = state.x + _hpWorld[0];
    const oy = state.y + _hpWorld[1];
    const oz = state.z + _hpWorld[2];
    w.rayOriginX = ox;
    w.rayOriginY = oy;
    w.rayOriginZ = oz;

    // Pre-sample surface under wheel for sinkage
    const approxSurface = surfaceTypeAt(ox, oz);
    const approxChars = getSurfaceTireCharacteristics(
      approxSurface,
      tuning.tirePressurePsi,
      rainWetness,
      sandStormIntensity
    );

    const hit = raycastTerrain(ox, oy, oz, rayDirX, rayDirY, rayDirZ, maxRayLen, approxChars.sinkageM);
    w.surface = hit.surface;
    const surfChars =
      hit.surface === approxSurface
        ? approxChars
        : getSurfaceTireCharacteristics(
            hit.surface,
            tuning.tirePressurePsi,
            rainWetness,
            sandStormIntensity
          );
    surfCache[i] = surfChars;

    w.rayEndX = hit.x;
    w.rayEndY = hit.y;
    w.rayEndZ = hit.z;
    w.contactX = hit.x;
    w.contactY = hit.y;
    w.contactZ = hit.z;
    w.normalX = hit.nx;
    w.normalY = hit.ny;
    w.normalZ = hit.nz;

    if (hit.hit && hit.distance <= maxRayLen) {
      groundedCount++;
      w.contact = true;
      const suspLen = Math.max(0, Math.min(restLen, hit.distance - wheelRadius));
      const compDist = Math.max(0, restLen - suspLen);
      w.suspensionLength = suspLen;
      w.compression = Math.min(1.0, compDist / restLen);
      compDists[i] = compDist;

      // Exact hardpoint velocity from rigid-body state: v_hp = v + omega x (hp - cg)
      const rHpX = ox - cgX;
      const rHpY = oy - cgY;
      const rHpZ = oz - cgZ;
      const vHpX = state.vx + (state.wy * rHpZ - state.wz * rHpY);
      const vHpY = state.vy + (state.wz * rHpX - state.wx * rHpZ);
      const vHpZ = state.vz + (state.wx * rHpY - state.wy * rHpX);

      // Compression velocity along suspension axis (+ when compressing into body, - when rebounding)
      const compVel = -(vHpX * ux + vHpY * uy + vHpZ * uz);
      w.compressionVelocity = compVel;
      compVels[i] = compVel;

      // Hub world Y for particle/track emitters
      w.worldY = oy + rayDirY * suspLen;

      // Hard bottom-out protection when terrain reaches all the way into wheel well
      if (hit.distance < wheelRadius * 0.85) {
        const pen = wheelRadius * 0.85 - hit.distance;
        const bumpImp = Math.min(maxWheelForce * 0.65, pen * derived.springK * 3.8);
        totalFx += hit.nx * bumpImp;
        totalFy += hit.ny * bumpImp;
        totalFz += hit.nz * bumpImp;
        if (compVel > 6.8) {
          applyCollisionDamage(state, 'bottom', compVel, 'ground', {
            wheelIndex: i as 0 | 1 | 2 | 3,
            localPoint: { x: w.localX, y: 0.1, z: w.localZ },
            impulseNs: mass * compVel * 0.45,
            vehicleId,
          });
          eventsOut.impactPoint = { x: hit.x, y: hit.y + 0.25, z: hit.z };
        }
      }
    } else {
      w.contact = false;
      w.suspensionLength = Math.min(restLen, w.suspensionLength + dt * 2.8);
      w.compression = Math.max(0, (restLen - w.suspensionLength) / restLen);
      w.compressionVelocity = 0;
      w.springForceN = 0;
      w.damperForceN = 0;
      w.normalForceN = 0;
      w.longitudinalForceN = 0;
      w.lateralForceN = 0;
      w.slipRatio = 0;
      w.slipAngleRad = 0;
      w.worldY = oy + rayDirY * w.suspensionLength;
    }
  }

  // Landing shock detection after dune jumps
  if (prevGrounded === 0 && groundedCount > 0 && state.vy < -2.6) {
    eventsOut.landedHard = Math.max(eventsOut.landedHard, Math.min(1, Math.abs(state.vy) / 9.5));
    if (state.vy < -8.2) {
      const impactSpd = Math.abs(state.vy) * 1.15;
      applyCollisionDamage(state, 'bottom', impactSpd, 'ground', {
        localPoint: { x: 0, y: 0.05, z: 0 },
        impulseNs: mass * Math.abs(state.vy),
        vehicleId,
      });
      eventsOut.impactPoint = { x: state.x, y: state.y - 0.35, z: state.z };
    }
  }
  state.groundedWheels = groundedCount;
  state.airTime = groundedCount === 0 ? state.airTime + dt : 0;

  // Anti-roll bar displacement differences (in meters) across front & rear axles
  const frontSwayDelta = state.wheels[0].contact && state.wheels[1].contact ? compDists[0] - compDists[1] : 0;
  const rearSwayDelta = state.wheels[2].contact && state.wheels[3].contact ? compDists[2] - compDists[3] : 0;

  // Second pass: Compute suspension forces, tire slip, Pacejka tire forces, wheel angular velocity & 3D torques!
  const activeServiceBrake =
    !isManual && state.gear === -1 ? (state.throttle > 0.05 ? state.throttle : 0) : state.brake;
  const massWheelScale = (mass / 2580) * (wheelRadius / 0.48);
  const serviceBrakeTorqueTotal = activeServiceBrake * 14500 * massWheelScale * mech.brakeEffectiveness;
  const handbrakeRearTorque = 6800 * massWheelScale * (0.45 + 0.55 * mech.brakeEffectiveness);

  let totalTireLongN = 0;
  let totalTireLatN = 0;

  for (let i = 0; i < 4; i++) {
    const w = state.wheels[i];
    const isRear = i >= 2;
    const driveTorque = wheelDriveTorques[i];
    w.driveTorqueNm = driveTorque;

    // Asymmetric front brake bias when one front corner is damaged
    const frontBrakeAsym = !isRear ? (i === 0 ? 1 - mech.brakePullBias * 0.22 : 1 + mech.brakePullBias * 0.22) : 1;
    const wheelBrakeTorque =
      (isRear ? serviceBrakeTorqueTotal * 0.42 : serviceBrakeTorqueTotal * 0.58 * frontBrakeAsym) * 0.5 +
      (isRear && input.handbrake ? handbrakeRearTorque : 0);

    if (!w.contact) {
      // Airborne free-spinning wheel dynamics
      const spinDrag = w.angularVelocity * 1.6;
      let netTorque = driveTorque - spinDrag;
      if (wheelBrakeTorque > 1) {
        if (Math.abs(w.angularVelocity) < 0.8) {
          w.angularVelocity = 0;
          netTorque = 0;
        } else {
          netTorque -= Math.sign(w.angularVelocity) * wheelBrakeTorque;
        }
      }
      const alphaW = Math.max(-180, Math.min(180, netTorque / spec.wheelInertia));
      w.angularVelocity = Math.max(-140, Math.min(140, w.angularVelocity + alphaW * dt));
      w.wheelRpm = (w.angularVelocity * 60) / (2 * Math.PI);
      w.spinAngle += w.angularVelocity * dt;
      continue;
    }

    // 2a. Independent Corner Spring + Progressive Bump-Stop + Asymmetric Bump/Rebound Damper + Anti-Roll Bar
    // Damaged suspension corners sag physically, lose spring stiffness, and lose shock damping (pogo instability)!
    const cornerSpringK = derived.springK * mech.suspSpringFactor[i];
    const cornerDamperBump = derived.damperBump * mech.suspDamperFactor[i];
    const cornerDamperRebound = derived.damperRebound * mech.suspDamperFactor[i];
    const compDist = Math.max(0, compDists[i] - mech.suspSagM[i]);
    const compVel = compVels[i];
    const bumpStop =
      w.compression > 0.82 ? Math.pow(w.compression - 0.82, 2) * cornerSpringK * 8.5 * restLen : 0;
    const swayDelta = i < 2 ? frontSwayDelta : rearSwayDelta;
    const swaySign = i % 2 === 0 ? 1 : -1;
    const swayForce = swaySign * swayDelta * derived.antiRollK;

    const springForce = cornerSpringK * compDist + bumpStop + swayForce;
    const damperCoeff = compVel >= 0 ? cornerDamperBump : cornerDamperRebound;
    const damperForce = damperCoeff * compVel;

    // Clamped non-negative normal load prevents tension pull or explosive energy gain
    const rawNormalLoad = Math.max(0, Math.min(maxWheelForce, springForce + damperForce));
    const alignDot = Math.max(0.2, ux * w.normalX + uy * w.normalY + uz * w.normalZ);
    const normalForce = rawNormalLoad * alignDot;

    w.springForceN = springForce;
    w.damperForceN = damperForce;
    w.normalForceN = normalForce;

    // Apply suspension normal force along terrain normal at wheel hardpoint (r_hp x F_susp)
    const fSuspX = w.normalX * normalForce;
    const fSuspY = w.normalY * normalForce;
    const fSuspZ = w.normalZ * normalForce;
    const rHpX = w.rayOriginX - cgX;
    const rHpY = w.rayOriginY - cgY;
    const rHpZ = w.rayOriginZ - cgZ;

    totalFx += fSuspX;
    totalFy += fSuspY;
    totalFz += fSuspZ;
    totalTx += rHpY * fSuspZ - rHpZ * fSuspY;
    totalTy += rHpZ * fSuspX - rHpX * fSuspZ;
    totalTz += rHpX * fSuspY - rHpY * fSuspX;

    if (normalForce < 25) {
      w.longitudinalForceN = 0;
      w.lateralForceN = 0;
      w.slipRatio = 0;
      w.slipAngleRad = 0;
      w.spinAngle += w.angularVelocity * dt;
      continue;
    }

    // 2b. Build steered wheel basis tangent to terrain normal at contact patch
    const cosS = Math.cos(w.steerAngle);
    const sinS = Math.sin(w.steerAngle);
    // Steered forward in world space: fwd*cos(steer) - right*sin(steer) (steer > 0 turns left = -right)
    let wfX = fx * cosS - rx * sinS;
    let wfY = fy * cosS - ry * sinS;
    let wfZ = fz * cosS - rz * sinS;
    // Project wheel forward onto terrain tangent plane
    const wfDotN = wfX * w.normalX + wfY * w.normalY + wfZ * w.normalZ;
    wfX -= w.normalX * wfDotN;
    wfY -= w.normalY * wfDotN;
    wfZ -= w.normalZ * wfDotN;
    const wfLen = Math.hypot(wfX, wfY, wfZ) || 1;
    wfX /= wfLen;
    wfY /= wfLen;
    wfZ /= wfLen;

    // Wheel right tangent = wheelFwd x terrainNormal
    const wrX = wfY * w.normalZ - wfZ * w.normalY;
    const wrY = wfZ * w.normalX - wfX * w.normalZ;
    const wrZ = wfX * w.normalY - wfY * w.normalX;

    // Contact-patch velocity = v_cg + omega x r_contact
    const rCtX = w.contactX - cgX;
    const rCtY = w.contactY - cgY;
    const rCtZ = w.contactZ - cgZ;
    const vCtX = state.vx + (state.wy * rCtZ - state.wz * rCtY);
    const vCtY = state.vy + (state.wz * rCtX - state.wx * rCtZ);
    const vCtZ = state.vz + (state.wx * rCtY - state.wy * rCtX);

    const vLong = vCtX * wfX + vCtY * wfY + vCtZ * wfZ;
    const vLat = vCtX * wrX + vCtY * wrY + vCtZ * wrZ;

    // 2c. True Longitudinal Slip Ratio & Lateral Slip Angle
    const surf = surfCache[i];
    const vWheelSurface = w.angularVelocity * wheelRadius;
    const slipDenom = Math.max(Math.abs(vLong), Math.abs(vWheelSurface), 1.35);
    const prevLongSlip = Math.max(-1.5, Math.min(1.5, (vWheelSurface - vLong) / slipDenom));
    const latSlipAngle = Math.atan2(vLat, Math.abs(vLong) + 0.9);

    // 2d. Load-sensitive Pacejka Tire Model with Semi-Implicit Wheel Spin Integration
    // Mild tire load sensitivity makes dynamic weight transfer realistically influence cornering balance!
    const refCornerLoad = mass * GRAVITY * 0.25;
    const loadRatio = normalForce / Math.max(1, refCornerLoad);
    const loadSensitivity = Math.max(0.74, Math.min(1.12, 1.04 - (loadRatio - 1) * 0.1));
    const handbrakeLatMult = isRear && input.handbrake ? 0.28 : 1.0;

    const compoundMult = getTireCompoundSurfaceMult(tuning.tireCompound ?? 'all_terrain', w.surface);
    const cornerGrip = mech.wheelGripFactor[i] * compoundMult;
    const peakLongN = normalForce * surf.muPeakLong * cornerGrip * loadSensitivity;
    const peakLatN =
      normalForce * surf.muPeakLat * cornerGrip * loadSensitivity * handbrakeLatMult;

    // Linearized tire rotational stiffness (d(fLong*R)/dω) keeps 120Hz wheel spin unconditionally stable
    const fLongPredict =
      peakLongN * pacejkaFormula(prevLongSlip, surf.pacejkaB, surf.pacejkaC, surf.pacejkaE);
    const bxPrev = surf.pacejkaB * prevLongSlip;
    const pacejkaSlope = (surf.pacejkaB * surf.pacejkaC) / (1 + bxPrev * bxPrev);
    const tireSpinDamp = Math.max(
      0,
      ((peakLongN * pacejkaSlope) / slipDenom) * wheelRadius * wheelRadius
    );

    // 2e. Semi-Implicit Integration of Wheel Angular Velocity:
    // (I / dt + c_tire + c_bearing) * dω = T_drive - fLong_prev * R - T_brake - c_bearing * ω
    const bearingDrag = 1.4;
    let netWheelTorque = driveTorque - fLongPredict * wheelRadius - w.angularVelocity * bearingDrag;
    const effInertia = spec.wheelInertia / dt + tireSpinDamp + bearingDrag;

    if (wheelBrakeTorque > 1) {
      const stopTorqueNeeded = (w.angularVelocity * spec.wheelInertia) / dt;
      if (Math.abs(stopTorqueNeeded + netWheelTorque) <= wheelBrakeTorque) {
        // Static friction holds wheel cleanly locked without sign-flip jitter
        w.angularVelocity = 0;
      } else {
        netWheelTorque -= Math.sign(w.angularVelocity || vLong || 1) * wheelBrakeTorque;
        w.angularVelocity += Math.max(-14, Math.min(14, netWheelTorque / effInertia));
      }
    } else {
      w.angularVelocity += Math.max(-14, Math.min(14, netWheelTorque / effInertia));
    }

    // Anti-windup cap consistent with redline & terrain drag
    const maxOmega =
      ((spec.maxRpm * ((2 * Math.PI) / 60)) /
        Math.max(2.0, FORWARD_GEAR_RATIOS[5] * derived.finalDriveRatio * derived.transferRatio)) *
      1.28;
    w.angularVelocity = Math.max(-maxOmega * 0.55, Math.min(maxOmega, w.angularVelocity));

    // Gentle low-speed park hold when pedals released & nearly stopped
    if (
      effectivePedal < 0.02 &&
      activeServiceBrake < 0.02 &&
      Math.abs(vLong) < 0.2 &&
      Math.abs(w.angularVelocity) < 0.4
    ) {
      w.angularVelocity *= 0.85;
    }

    w.wheelRpm = (w.angularVelocity * 60) / (2 * Math.PI);
    w.spinAngle += w.angularVelocity * dt;

    // Evaluate final Pacejka tire forces using updated semi-implicit wheel angular velocity
    const newWheelSurface = w.angularVelocity * wheelRadius;
    const finalSlipDenom = Math.max(Math.abs(vLong), Math.abs(newWheelSurface), 1.35);
    const longSlip = Math.max(-1.5, Math.min(1.5, (newWheelSurface - vLong) / finalSlipDenom));
    w.slipRatio = longSlip;
    w.slipAngleRad = latSlipAngle;

    let fLong = peakLongN * pacejkaFormula(longSlip, surf.pacejkaB, surf.pacejkaC, surf.pacejkaE);
    let fLat =
      -peakLatN * pacejkaFormula(latSlipAngle, surf.pacejkaB * 1.15, surf.pacejkaC, surf.pacejkaE);

    // Smooth low-speed stabilization (prevents zero-speed lateral/longitudinal oscillation)
    const patchSpeed = Math.hypot(vLong, vLat);
    if (patchSpeed < 1.5) {
      const dampScale = Math.min(1, patchSpeed / 1.5);
      const maxStopLat = (Math.abs(vLat) * (mass * 0.25)) / Math.max(dt * 2.5, 0.016);
      fLat = Math.max(-maxStopLat, Math.min(maxStopLat, fLat));
      if (effectivePedal < 0.02 && activeServiceBrake < 0.02 && !input.handbrake) {
        fLong *= dampScale;
      }
    }

    // Combined friction ellipse: spinning tires (high longitudinal slip) shed lateral grip for natural sand drifts!
    const normL = peakLongN > 1 ? fLong / peakLongN : 0;
    const normS = peakLatN > 1 ? fLat / peakLatN : 0;
    const combined = Math.hypot(normL, normS);
    if (combined > 1.0) {
      fLong /= combined;
      fLat /= combined;
    }

    // Rolling resistance + deep sand/wet-sand rut drag + extra deflated/bent wheel drag
    const rollResistForce =
      -Math.sign(vLong) *
      Math.min(Math.abs(vLong) * 3.5, 1) *
      (normalForce * (surf.rollingResistance + mech.wheelDragAdd[i]) + Math.abs(vLong) * surf.sandRutDrag * 115);

    // Extra lateral sand digging resistance when sliding sideways across soft dunes
    const sandSideDrag =
      (w.surface === 'soft_sand' || w.surface === 'wet_sand') && Math.abs(vLat) > 1.5
        ? -Math.sign(vLong) * Math.abs(vLat) * 95
        : 0;

    const netLongForce = fLong + rollResistForce + sandSideDrag;
    w.longitudinalForceN = netLongForce;
    w.lateralForceN = fLat;
    totalTireLongN += netLongForce;
    totalTireLatN += fLat;

    // 2f. Apply Tire Force Vector at Contact Patch -> TRUE Weight Transfer, Roll-Center Stabilized Lean, Dive & Squat!
    const fLongX = wfX * netLongForce;
    const fLongY = wfY * netLongForce;
    const fLongZ = wfZ * netLongForce;
    const fLatX = wrX * fLat;
    const fLatY = wrY * fLat;
    const fLatZ = wrZ * fLat;

    totalFx += fLongX + fLatX;
    totalFy += fLongY + fLatY;
    totalFz += fLongZ + fLatZ;

    // Real multi-link/double-wishbone roll center & anti-dive/anti-squat geometry:
    // lateral forces react through the suspension roll center (~44% of CG-to-ground height)
    // so fast SUVs stay planted and composed without excessive tippy body roll!
    const rRollY = rCtY * 0.44;
    const rPitchY = rCtY * 0.72;
    totalTx += (rPitchY * fLongZ - rCtZ * fLongY) + (rRollY * fLatZ - rCtZ * fLatY);
    totalTy += rCtZ * (fLongX + fLatX) - rCtX * (fLongZ + fLatZ);
    totalTz += (rCtX * fLongY - rPitchY * fLongX) + (rCtX * fLatY - rRollY * fLatX);
  }

  // Record dynamic longitudinal/lateral G-force telemetry
  state.weightTransferLongG = totalTireLongN / (mass * GRAVITY);
  state.weightTransferLatG = totalTireLatN / (mass * GRAVITY);

  // ============================================================================
  // 3. Aerodynamic Drag, Weather Crosswind & Chassis Roof / Hull Ground Contact
  // ============================================================================
  const relAirVx = state.vx - windX;
  const relAirVy = state.vy;
  const relAirVz = state.vz - windZ;
  const relSpeedSq = relAirVx * relAirVx + relAirVy * relAirVy + relAirVz * relAirVz;
  if (relSpeedSq > 0.01) {
    const relSpd = Math.sqrt(relSpeedSq);
    // Relative air velocity decomposed along body forward vs side sail area
    const relFwd = relAirVx * fx + relAirVz * fz;
    const relRight = relAirVx * rx + relAirVz * rz;
    const frontalCdA = AERO_CD_AREA * ((spec.bodyWidth * spec.bodyHeight) / (1.98 * 1.64));
    const sideCdA = Math.min(4.8, spec.bodyLength * spec.bodyHeight * 0.42);
    const aeroFwd = -0.5 * AIR_DENSITY * frontalCdA * relFwd * Math.abs(relFwd);
    const aeroLat = -0.5 * AIR_DENSITY * sideCdA * relRight * Math.abs(relRight) * 0.45;
    const aeroVert = -0.5 * AIR_DENSITY * frontalCdA * 0.5 * relAirVy * relSpd;
    // Gentle speed-scaled aerodynamic downforce keeps fast vehicles planted on asphalt & crests
    const aeroDownforce =
      groundedCount > 0 && _upW[1] > 0.55
        ? -0.5 * AIR_DENSITY * 0.55 * relFwd * relFwd
        : 0;

    totalFx += fx * aeroFwd + rx * aeroLat;
    totalFy += aeroVert + aeroDownforce;
    totalFz += fz * aeroFwd + rz * aeroLat;
  }

  // Active ESC Lateral Slide Stabilization when lateral slip exceeds 1.25 m/s (catches fishtails while preserving crosswind feel & handbrake drifts!)
  if (
    groundedCount >= 2 &&
    !input.handbrake &&
    _upW[1] > 0.6 &&
    horizSpeed > 5.0 &&
    Math.abs(vRightBody) > 1.25
  ) {
    const isFirmSurface =
      state.surface === 'asphalt' ||
      state.surface === 'compacted_sand' ||
      state.surface === 'gravel' ||
      state.surface === 'rock';
    const surfaceEscScale = isFirmSurface ? 1.0 : 0.25;
    const steerQuiet = Math.max(0, 1 - Math.abs(input.steer) * 1.6);
    const excessLat = Math.sign(vRightBody) * (Math.abs(vRightBody) - 1.25);
    const escLatGain = (0.95 + steerQuiet * 1.65) * mass * surfaceEscScale;
    const escLatForce = Math.max(-mass * 9.5, Math.min(mass * 9.5, -excessLat * escLatGain));
    totalFx += rx * escLatForce;
    totalFz += rz * escLatForce;
  }

  // Test upper chassis/roof corners against terrain (scaled to vehicle body dimensions for SUVs, Bus & Truck)
  const hullScaleX = spec.bodyWidth / 1.98;
  const hullScaleY = spec.bodyHeight / 1.64;
  const hullScaleZ = spec.bodyLength / 4.98;
  for (let h = 0; h < HULL_CONTACT_POINTS.length; h++) {
    const [hlx, hly, hlz, hZone] = HULL_CONTACT_POINTS[h];
    rotateVecByQuat(
      state.qx,
      state.qy,
      state.qz,
      state.qw,
      hlx * hullScaleX,
      hly * hullScaleY,
      hlz * hullScaleZ,
      _hullWorld
    );
    const hx = state.x + _hullWorld[0];
    const hy = state.y + _hullWorld[1];
    const hz = state.z + _hullWorld[2];
    const terrainY = terrainHeightFast(hx, hz);
    if (hy < terrainY) {
      const pen = Math.min(0.65, terrainY - hy);
      const rHx = hx - cgX;
      const rHy = hy - cgY;
      const rHz = hz - cgZ;
      const vHx = state.vx + (state.wy * rHz - state.wz * rHy);
      const vHy = state.vy + (state.wz * rHx - state.wx * rHz);
      const vHz = state.vz + (state.wx * rHy - state.wy * rHx);

      // Clamped penalty normal + sliding friction on sand/rock
      const hullNormF = Math.max(0, Math.min(mass * GRAVITY * 2.5, pen * 92000 - vHy * 6800));
      const slipSpeed = Math.hypot(vHx, vHz);
      const fricMag = Math.min(hullNormF * 0.72, slipSpeed * 3200);
      const fhx = slipSpeed > 0.05 ? -(vHx / slipSpeed) * fricMag : 0;
      const fhz = slipSpeed > 0.05 ? -(vHz / slipSpeed) * fricMag : 0;

      totalFx += fhx;
      totalFy += hullNormF;
      totalFz += fhz;

      totalTx += rHy * fhz - rHz * hullNormF;
      totalTy += rHz * fhx - rHx * fhz;
      totalTz += rHx * hullNormF - rHy * fhx;

      if (vHy < -4.2) {
        applyCollisionDamage(state, hZone, Math.abs(vHy), 'ground', {
          localPoint: {
            x: hlx * hullScaleX,
            y: hly * hullScaleY,
            z: hlz * hullScaleZ,
          },
          impulseNs: mass * Math.abs(vHy) * 0.55,
          vehicleId,
        });
        eventsOut.impactPoint = { x: hx, y: terrainY + 0.15, z: hz };
      }
    }
  }

  // ============================================================================
  // 4. Semi-Implicit Symplectic 6-DOF Rigid-Body Integration (Zero Force Blowup)
  // ============================================================================
  const maxLinAccel = 52; // Safety clamp (m/s^2) prevents extreme penetration impulses from exploding
  const ax = Math.max(-maxLinAccel, Math.min(maxLinAccel, totalFx / mass));
  const ay = Math.max(-maxLinAccel, Math.min(maxLinAccel, totalFy / mass));
  const az = Math.max(-maxLinAccel, Math.min(maxLinAccel, totalFz / mass));

  state.vx += ax * dt;
  state.vy += ay * dt;
  state.vz += az * dt;

  // Enforce gentle parked halt on flat ground so idle SUV never micro-creeps
  if (
    effectivePedal < 0.02 &&
    activeServiceBrake < 0.02 &&
    groundedCount >= 3 &&
    Math.hypot(state.vx, state.vz) < 0.22 &&
    uy > 0.92
  ) {
    const parkDamp = Math.exp(-9.0 * dt);
    state.vx *= parkDamp;
    state.vz *= parkDamp;
  }

  // Speed cap aligned with drivetrain & gear ratios
  const newFwdSpeed = state.vx * fx + state.vz * fz;
  if (newFwdSpeed > derived.maxForwardSpeedMs) {
    const excess = newFwdSpeed - derived.maxForwardSpeedMs;
    state.vx -= fx * excess * 0.5;
    state.vz -= fz * excess * 0.5;
  } else if (newFwdSpeed < -derived.maxReverseSpeedMs) {
    const excess = -derived.maxReverseSpeedMs - newFwdSpeed;
    state.vx += fx * excess * 0.5;
    state.vz += fz * excess * 0.5;
  }

  // Transform world torque to body-local frame, divide by diagonal principal inertia, transform back
  rotateVecByQuatInv(state.qx, state.qy, state.qz, state.qw, totalTx, totalTy, totalTz, _localTorque);
  rotateVecByQuatInv(state.qx, state.qy, state.qz, state.qw, state.wx, state.wy, state.wz, _localOmega);

  // Critically-damped pitch/roll/yaw + Active Electronic Stability Control (ESC) for rock-solid handling
  const pitchDamp = groundedCount > 0 ? 2.65 : 1.35;
  const rollDamp = groundedCount > 0 ? 3.45 : 1.45;
  const yawDamp = groundedCount > 0 ? 1.85 : 1.1;
  const rollRestore = groundedCount >= 2 && _upW[1] > 0.55 ? -state.roll * 4.2 : 0;

  // Active ESC yaw-rate tracking: arrests unintended fishtailing/spinouts (> 0.08 rad/s overshoot) while preserving crosswind & handbrake drifts
  let escYawCorrection = 0;
  if (groundedCount >= 2 && !input.handbrake && _upW[1] > 0.55) {
    const expectedYawRate =
      (vFwdBody * Math.tan(state.steerAngle)) / Math.max(2.2, spec.wheelbase);
    const yawOvershoot = _localOmega[1] - expectedYawRate;
    if (Math.abs(yawOvershoot) > 0.08) {
      const excessYaw = Math.sign(yawOvershoot) * (Math.abs(yawOvershoot) - 0.08);
      escYawCorrection = Math.max(-6.5, Math.min(6.5, -excessYaw * 2.75));
    }
  }

  const alphaLocX = Math.max(-18, Math.min(18, _localTorque[0] / derived.inertiaX - _localOmega[0] * pitchDamp));
  const alphaLocY = Math.max(-14, Math.min(14, _localTorque[1] / derived.inertiaY - _localOmega[1] * yawDamp + escYawCorrection));
  const alphaLocZ = Math.max(-18, Math.min(18, _localTorque[2] / derived.inertiaZ - _localOmega[2] * rollDamp + rollRestore));

  rotateVecByQuat(state.qx, state.qy, state.qz, state.qw, alphaLocX, alphaLocY, alphaLocZ, _worldAlpha);
  state.wx = Math.max(-6.5, Math.min(6.5, state.wx + _worldAlpha[0] * dt));
  state.wy = Math.max(-5.5, Math.min(5.5, state.wy + _worldAlpha[1] * dt));
  state.wz = Math.max(-6.5, Math.min(6.5, state.wz + _worldAlpha[2] * dt));

  // Integrate CG world position & unit quaternion q' = q + 0.5 * (0, wx, wy, wz) * q * dt
  const newCgX = cgX + state.vx * dt;
  const newCgY = cgY + state.vy * dt;
  const newCgZ = cgZ + state.vz * dt;

  const halfDt = 0.5 * dt;
  const dqx = halfDt * (state.wx * state.qw + state.wy * state.qz - state.wz * state.qy);
  const dqy = halfDt * (state.wy * state.qw + state.wz * state.qx - state.wx * state.qz);
  const dqz = halfDt * (state.wz * state.qw + state.wx * state.qy - state.wy * state.qx);
  const dqw = halfDt * (-state.wx * state.qx - state.wy * state.qy - state.wz * state.qz);

  state.qx += dqx;
  state.qy += dqy;
  state.qz += dqz;
  state.qw += dqw;
  const invQLen = 1 / (Math.hypot(state.qx, state.qy, state.qz, state.qw) || 1);
  state.qx *= invQLen;
  state.qy *= invQLen;
  state.qz *= invQLen;
  state.qw *= invQLen;

  // Recover chassis origin from integrated CG position and updated orientation
  rotateVecByQuat(state.qx, state.qy, state.qz, state.qw, 0, 1, 0, _upW);
  state.x = newCgX - _upW[0] * derived.cgHeight;
  state.y = newCgY - _upW[1] * derived.cgHeight;
  state.z = newCgZ - _upW[2] * derived.cgHeight;
  state.cgWorldX = newCgX;
  state.cgWorldY = newCgY;
  state.cgWorldZ = newCgZ;

  // Hard ground floor clamp on chassis belly so vehicle can never tunnel underground
  const centerGroundY = terrainHeightFast(state.x, state.z);
  const minBellyY = centerGroundY + (_upW[1] > 0.35 ? wheelRadius * 0.55 : 0.25);
  if (state.y < minBellyY) {
    state.y = minBellyY;
    if (state.vy < 0) state.vy *= -0.15;
    state.cgWorldY = state.y + _upW[1] * derived.cgHeight;
  }

  // Extract derived Euler angles & body-frame angular rates for cameras, HUD, AI
  const euler = extractEulerYXZ(state.qx, state.qy, state.qz, state.qw);
  state.yaw = euler.yaw;
  state.pitch = euler.pitch;
  state.roll = euler.roll;
  rotateVecByQuatInv(state.qx, state.qy, state.qz, state.qw, state.wx, state.wy, state.wz, _localOmega);
  state.pitchRate = _localOmega[0];
  state.yawRate = _localOmega[1];
  state.rollRate = _localOmega[2];

  // ============================================================================
  // 5. Rollover Detection & Automatic Self-Righting Recovery
  // ============================================================================
  const rolledOverNow = _upW[1] < 0.36;
  state.isRolledOver = rolledOverNow;
  if (rolledOverNow && Math.hypot(state.vx, state.vz) < 3.2) {
    state.rolloverTimer += dt;
    state.rolloverProgress = Math.min(1, state.rolloverTimer / 2.6);
    if (state.rolloverTimer >= 2.6) {
      recoverVehicle(state, vehicleId, tuning);
      eventsOut.recoveredRollover = true;
    }
  } else {
    state.rolloverTimer = Math.max(0, state.rolloverTimer - dt * 1.8);
    state.rolloverProgress = Math.min(1, state.rolloverTimer / 2.6);
  }

  // ============================================================================
  // 6. True 2D OBB vs Circle Static Obstacle Collisions (with Y jump clearance)
  // ============================================================================
  const { halfW: obbHalfW, halfL: obbHalfL } = getVehicleHalfExtents(vehicleId);
  const sinNew = Math.sin(state.yaw);
  const cosNew = Math.cos(state.yaw);
  const nFwdX = -sinNew;
  const nFwdZ = -cosNew;
  const nRightX = cosNew;
  const nRightZ = -sinNew;
  const broadphaseR = Math.hypot(obbHalfW, obbHalfL);

  for (let i = 0; i < STATIC_OBSTACLES.length; i++) {
    const obs = STATIC_OBSTACLES[i];
    const relX = obs.x - state.x;
    const relZ = obs.z - state.z;
    const maxRange = broadphaseR + obs.radius;
    if (relX * relX + relZ * relZ > maxRange * maxRange) continue;

    const obsTopY = terrainHeightFast(obs.x, obs.z) + obs.height;
    if (state.y - wheelRadius > obsTopY + 0.35) continue;

    const localR = relX * nRightX + relZ * nRightZ;
    const localF = relX * nFwdX + relZ * nFwdZ;
    const clampedR = Math.max(-obbHalfW, Math.min(obbHalfW, localR));
    const clampedF = Math.max(-obbHalfL, Math.min(obbHalfL, localF));

    const diffR = localR - clampedR;
    const diffF = localF - clampedF;
    const distSq = diffR * diffR + diffF * diffF;
    const obsR = obs.radius * (obs.kind === 'boulder' ? 1.08 : 0.98);

    if (distSq < obsR * obsR) {
      let pushLocalR = 0;
      let pushLocalF = 0;
      let overlap = 0;
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        overlap = obsR - dist;
        pushLocalR = -diffR / dist;
        pushLocalF = -diffF / dist;
      } else {
        const penR = obbHalfW - Math.abs(localR) + obsR;
        const penF = obbHalfL - Math.abs(localF) + obsR;
        if (penR < penF) {
          overlap = penR;
          pushLocalR = localR >= 0 ? -1 : 1;
        } else {
          overlap = penF;
          pushLocalF = localF >= 0 ? -1 : 1;
        }
      }

      const nx = pushLocalR * nRightX + pushLocalF * nFwdX;
      const nz = pushLocalR * nRightZ + pushLocalF * nFwdZ;
      state.x += nx * overlap * 1.03;
      state.z += nz * overlap * 1.03;
      state.cgWorldX = state.x + _upW[0] * derived.cgHeight;
      state.cgWorldZ = state.z + _upW[2] * derived.cgHeight;

      const approachSpeed = -(state.vx * nx + state.vz * nz);
      if (approachSpeed > 0.25) {
        const isMetal = obs.kind === 'gate_pylon' || obs.kind === 'pillar' || obs.kind === 'tower';
        const mat: ImpactMaterial = isMetal ? 'metal' : obs.kind === 'boulder' ? 'rock' : 'wood';
        const restitution =
          obs.kind === 'gate_pylon' || obs.kind === 'pillar'
            ? 1.42
            : obs.kind === 'boulder'
              ? 1.36
              : 1.24;

        state.vx += nx * approachSpeed * restitution;
        state.vz += nz * approachSpeed * restitution;
        state.vx *= 0.68;
        state.vz *= 0.68;
        state.vy += Math.min(3.2, approachSpeed * 0.18);

        // True cross-product impulse angular kick around Y & pitch/roll axes
        const torqueCross = clampedR * pushLocalF - clampedF * pushLocalR;
        state.wy += Math.max(-3.2, Math.min(3.2, torqueCross * approachSpeed * 0.2));
        state.wx += Math.max(-1.8, Math.min(1.8, -nz * approachSpeed * 0.08));
        state.wz += Math.max(-1.8, Math.min(1.8, nx * approachSpeed * 0.08));
        rotateVecByQuatInv(state.qx, state.qy, state.qz, state.qw, state.wx, state.wy, state.wz, _localOmega);
        state.pitchRate = _localOmega[0];
        state.yawRate = _localOmega[1];
        state.rollRate = _localOmega[2];

        let zone: 'front' | 'rear' | 'left' | 'right' = 'front';
        if (Math.abs(pushLocalF) >= Math.abs(pushLocalR)) {
          zone = clampedF >= 0 ? 'front' : 'rear';
        } else {
          zone = clampedR >= 0 ? 'right' : 'left';
        }

        // Direct low-obstacle wheel strike detection (boulder/curb hitting an exposed wheel corner)
        const nearWheelCorner =
          Math.abs(clampedR) > obbHalfW * 0.72 &&
          Math.abs(Math.abs(clampedF) - halfL) < wheelRadius * 1.45 &&
          obs.kind === 'boulder' &&
          obs.height < 1.15;
        const hitWheelIdx: (0 | 1 | 2 | 3) | undefined = nearWheelCorner
          ? clampedF >= 0
            ? clampedR < 0
              ? 0
              : 1
            : clampedR < 0
              ? 2
              : 3
          : undefined;

        const dmgMult = isMetal ? 1.35 : 1.25;
        const sev = applyCollisionDamage(state, zone, approachSpeed * dmgMult, mat, {
          localPoint: {
            x: clampedR,
            y: Math.min(spec.bodyHeight * 0.85, Math.max(0.25, obs.height * 0.55)),
            z: -clampedF,
          },
          impulseNs: mass * approachSpeed * restitution * 0.72,
          wheelIndex: hitWheelIdx,
          vehicleId,
        });
        if (sev === 0 && approachSpeed > 0.9) {
          state.lastImpactSeverity = Math.max(state.lastImpactSeverity, Math.min(0.28, approachSpeed * 0.09));
          state.lastImpactZone = zone;
          state.lastImpactMaterial = mat;
        }

        eventsOut.impactPoint = {
          x: state.x + clampedR * nRightX + clampedF * nFwdX,
          y: state.y + 0.25,
          z: state.z + clampedR * nRightZ + clampedF * nFwdZ,
        };
      }
    }
  }

  // 7. Natural megadune boundary pushback
  const radial = Math.hypot(state.x, state.z);
  if (radial > PLAYABLE_RADIUS) {
    const nx = state.x / radial;
    const nz = state.z / radial;
    state.x = nx * PLAYABLE_RADIUS;
    state.z = nz * PLAYABLE_RADIUS;
    const outVel = state.vx * nx + state.vz * nz;
    if (outVel > 0) {
      state.vx -= nx * outVel * 1.25;
      state.vz -= nz * outVel * 1.25;
    }
  }

  // 8. Surface classification, progressive sand dusting, drift state, and Repair Bay
  const centerSurface = surfaceTypeAt(state.x, state.z);
  state.surface = centerSurface;
  state.forwardSpeed = vFwdBody;
  state.speedKmh = Math.hypot(state.vx, state.vz) * 3.6;
  state.isDrifting =
    groundedCount >= 2 &&
    state.speedKmh > 16 &&
    (Math.abs(vRightBody) > 2.8 ||
      (Math.abs(state.wheels[2].slipAngleRad) > 0.24 && Math.abs(state.wheels[3].slipAngleRad) > 0.24));

  if (groundedCount > 0 && state.speedKmh > 12) {
    if (centerSurface === 'wet_sand') {
      state.dirtLevel = Math.max(0, state.dirtLevel - dt * 0.35);
    } else if (
      centerSurface === 'mud' ||
      centerSurface === 'soft_sand' ||
      centerSurface === 'compacted_sand' ||
      centerSurface === 'gravel'
    ) {
      const dustGain =
        (centerSurface === 'mud' ? 0.055 : centerSurface === 'soft_sand' ? 0.018 : 0.01) *
        (state.speedKmh / 60);
      state.dirtLevel = Math.min(1, state.dirtLevel + dustGain * dt);
    }
  }

  if (state.gear !== prevGear && state.gear > 0 && prevGear > 0) {
    eventsOut.gearChanged = true;
  }

  // Compute composite live tire traction percentage (0..100%) across contacting corners
  let tractionSum = 0;
  for (let i = 0; i < 4; i++) {
    const wh = state.wheels[i];
    if (!wh.contact) continue;
    const sc = surfCache[i];
    const compoundBonus = getTireCompoundSurfaceMult(tuning.tireCompound ?? 'all_terrain', wh.surface);
    const baseGrip = Math.min(1.15, sc.muPeakLong * compoundBonus * mech.wheelGripFactor[i]);
    const slipLoss = Math.min(0.68, Math.abs(wh.slipRatio) * 0.45 + Math.abs(wh.slipAngleRad) * 0.42);
    tractionSum += Math.max(0.12, baseGrip - slipLoss);
  }
  const targetTractionPct =
    groundedCount > 0 ? Math.max(0, Math.min(100, (tractionSum / 4) * 96)) : 0;
  state.tireTractionPct += (targetTractionPct - state.tireTractionPct) * (1 - Math.exp(-10 * dt));

  const inRepair = isInRepairZone(state.x, state.z);
  state.inRepairZone = inRepair;
  if (
    allowAutoRepair &&
    inRepair &&
    state.lastImpactSeverity === 0 &&
    (state.damage.overall < 100 || state.dirtLevel > 0.2 || state.fuelPct < 96) &&
    state.speedKmh < 38
  ) {
    const neededRepair = state.damage.overall < 100 || state.fuelPct < 96;
    repairVehicle(state);
    if (neededRepair) eventsOut.repaired = true;
  }
}

/**
 * Steps the custom 4-wheel 6-DOF vehicle physics solver.
 * Automatically substeps down to <= PHYSICS_FIXED_DT (120Hz) so springs, dampers,
 * and wheel spin dynamics remain rock-solid stable even if called with 1/60s frames.
 */
export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  vehicleId: VehicleId,
  tuning: VehicleTuning,
  input: InputState,
  rawDt: number,
  rainWetness = 0,
  sandStormIntensity = 0,
  windX = 0,
  windZ = 0,
  allowAutoRepair = true,
  transmissionMode: TransmissionMode = 'auto'
): PhysicsStepEvents {
  const clampedDt = Math.min(Math.max(rawDt, 0.0005), 0.05);
  state.lastImpactSeverity = 0;
  state.lastImpactZone = null;
  state.lastImpactMaterial = null;
  state.lastDamagedComponents = [];

  const events: PhysicsStepEvents = {
    impactSeverity: 0,
    impactZone: null,
    impactMaterial: null,
    impactPoint: null,
    damagedComponents: [],
    gearChanged: false,
    turboBlowOff: false,
    repaired: false,
    recoveredRollover: false,
    landedHard: 0,
  };

  const substeps = Math.max(1, Math.min(6, Math.ceil(clampedDt / PHYSICS_FIXED_DT)));
  const subDt = clampedDt / substeps;

  for (let s = 0; s < substeps; s++) {
    stepSingleSubstep(
      state,
      vehicleId,
      tuning,
      input,
      subDt,
      rainWetness,
      sandStormIntensity,
      windX,
      windZ,
      events,
      allowAutoRepair,
      transmissionMode
    );
  }

  events.impactSeverity = state.lastImpactSeverity;
  events.impactZone = state.lastImpactZone;
  events.impactMaterial = state.lastImpactMaterial;
  events.damagedComponents = state.lastDamagedComponents;
  return events;
}

export interface VehicleCollisionResult {
  collided: boolean;
  severity: number;
  playerZone: 'front' | 'rear' | 'left' | 'right' | null;
  impactPoint: { x: number; y: number; z: number } | null;
}

/**
 * True 2D Separating Axis Theorem (SAT) OBB-vs-OBB wheel-to-wheel SUV collision
 * between Player and Computer AI Rival.
 */
export function resolveVehicleToVehicleCollision(
  player: VehiclePhysicsState,
  rival: VehiclePhysicsState,
  playerVehicleId: VehicleId = 'land_cruiser',
  rivalVehicleId: VehicleId = 'nissan_patrol'
): VehicleCollisionResult {
  const dx = player.x - rival.x;
  const dz = player.z - rival.z;
  if (dx * dx + dz * dz > 28) {
    return { collided: false, severity: 0, playerZone: null, impactPoint: null };
  }

  const pExt = getVehicleHalfExtents(playerVehicleId);
  const rExt = getVehicleHalfExtents(rivalVehicleId);

  const pSin = Math.sin(player.yaw);
  const pCos = Math.cos(player.yaw);
  const pRx = pCos;
  const pRz = -pSin;
  const pFx = -pSin;
  const pFz = -pCos;

  const rSin = Math.sin(rival.yaw);
  const rCos = Math.cos(rival.yaw);
  const rRx = rCos;
  const rRz = -rSin;
  const rFx = -rSin;
  const rFz = -rCos;

  const axes: [number, number][] = [
    [pRx, pRz],
    [pFx, pFz],
    [rRx, rRz],
    [rFx, rFz],
  ];

  let minOverlap = Infinity;
  let mtvX = 0;
  let mtvZ = 0;

  for (let i = 0; i < 4; i++) {
    const ax = axes[i][0];
    const az = axes[i][1];

    const pProj =
      Math.abs(ax * pRx + az * pRz) * pExt.halfW + Math.abs(ax * pFx + az * pFz) * pExt.halfL;
    const rProj =
      Math.abs(ax * rRx + az * rRz) * rExt.halfW + Math.abs(ax * rFx + az * rFz) * rExt.halfL;

    const centerDist = dx * ax + dz * az;
    const overlap = pProj + rProj - Math.abs(centerDist);
    if (overlap <= 0) {
      return { collided: false, severity: 0, playerZone: null, impactPoint: null };
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sign = centerDist >= 0 ? 1 : -1;
      mtvX = ax * sign;
      mtvZ = az * sign;
    }
  }

  player.x += mtvX * minOverlap * 0.52;
  player.z += mtvZ * minOverlap * 0.52;
  rival.x -= mtvX * minOverlap * 0.52;
  rival.z -= mtvZ * minOverlap * 0.52;

  const relVx = player.vx - rival.vx;
  const relVz = player.vz - rival.vz;
  const closingSpeed = -(relVx * mtvX + relVz * mtvZ);

  let severity = 0;
  let playerZone: 'front' | 'rear' | 'left' | 'right' | null = null;

  if (closingSpeed > 0.35) {
    const impulse = closingSpeed * 0.78;
    player.vx += mtvX * impulse;
    player.vz += mtvZ * impulse;
    rival.vx -= mtvX * impulse;
    rival.vz -= mtvZ * impulse;

    const relFwd = -(mtvX * pFx + mtvZ * pFz);
    const relRight = -(mtvX * pRx + mtvZ * pRz);

    playerZone =
      Math.abs(relFwd) >= Math.abs(relRight)
        ? relFwd >= 0
          ? 'front'
          : 'rear'
        : relRight >= 0
          ? 'right'
          : 'left';

    player.wy += Math.max(-2.4, Math.min(2.4, -relRight * closingSpeed * 0.16));
    rival.wy += Math.max(-2.4, Math.min(2.4, relRight * closingSpeed * 0.16));

    const pMass = VEHICLE_SPECS[playerVehicleId].baseMassKg;
    const rMass = VEHICLE_SPECS[rivalVehicleId].baseMassKg;
    const reducedMass = (pMass * rMass) / Math.max(1, pMass + rMass);
    const carImpulseNs = reducedMass * closingSpeed * 1.56;

    severity = applyCollisionDamage(player, playerZone, closingSpeed * 1.15, 'vehicle', {
      localPoint: {
        x: relRight * pExt.halfW,
        y: 0.65,
        z: -relFwd * pExt.halfL,
      },
      impulseNs: carImpulseNs,
      vehicleId: playerVehicleId,
    });
    const rivalZone: 'front' | 'rear' | 'left' | 'right' =
      playerZone === 'left' ? 'right' : playerZone === 'right' ? 'left' : 'front';
    applyCollisionDamage(rival, rivalZone, closingSpeed * 0.7, 'vehicle', {
      localPoint: {
        x: -relRight * rExt.halfW,
        y: 0.65,
        z: relFwd * rExt.halfL,
      },
      impulseNs: carImpulseNs * 0.7,
      vehicleId: rivalVehicleId,
    });
    if (severity === 0 && closingSpeed > 1.0) {
      severity = Math.min(0.25, closingSpeed * 0.08);
      player.lastImpactSeverity = Math.max(player.lastImpactSeverity, severity);
      player.lastImpactZone = playerZone;
      player.lastImpactMaterial = 'vehicle';
    }
  }

  return {
    collided: true,
    severity,
    playerZone,
    impactPoint: {
      x: (player.x + rival.x) * 0.5,
      y: (player.y + rival.y) * 0.5 + 0.3,
      z: (player.z + rival.z) * 0.5,
    },
  };
}
