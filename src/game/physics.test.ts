import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GATE_PYLON_HALF_SPAN,
  INITIAL_CHECKPOINTS,
  JEBEL_SUMMIT,
  MESA_FORMATIONS,
  OASIS_CENTER,
  REPAIR_BAY,
  STATIC_OBSTACLES,
  computeHighwayLampPlacements,
  didCrossGateArchway,
  distanceToHighway,
  distanceToMountainRoad,
  raycastTerrain,
  setActivePlayground,
  surfaceTypeAt,
  terrainHeightAt,
  terrainHeightFast,
  terrainNormalAt,
  terrainNormalFast,
} from './terrain';
import { CITY_PALM_TREES, CITY_STREET_LAMPS } from './cityWorld';
import {
  PHYSICS_FIXED_DT,
  applyCollisionDamage,
  calculateDriveSpecs,
  captureVehiclePose,
  computeVehicleStats,
  createVehicleState,
  getSurfaceTireCharacteristics,
  interpolateVehiclePose,
  recoverVehicle,
  repairVehicle,
  requestManualShift,
  resolveVehicleToVehicleCollision,
  sampleEngineTorqueCurve,
  stepVehiclePhysics,
} from './physics';
import {
  AI_DIFFICULTY_PROFILES,
  computeAiDriverInput,
  computeAlignedGateTarget,
  computeMultiCarRaceStandings,
  computeRaceStandings,
  computeTargetDirection,
  createAiMemory,
  pickAiRivalGrid,
} from './ai';
import {
  VEHICLE_ORDER,
  VEHICLE_SPECS,
  WHEEL_FINISHES,
  WHEEL_STYLES,
  type InputState,
  type SurfaceType,
  type VehicleId,
} from './types';
import { VEHICLE_ASSET_MANIFEST } from './vehicleAssets';

const IDLE_INPUT: InputState = {
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  boost: false,
};

const DT = PHYSICS_FIXED_DT;

function stepMany(
  state: ReturnType<typeof createVehicleState>,
  vehicleId: VehicleId,
  tuning: (typeof VEHICLE_SPECS)[VehicleId]['defaultTuning'],
  input: InputState,
  seconds: number
) {
  const steps = Math.round(seconds / DT);
  let lastEv = stepVehiclePhysics(state, vehicleId, tuning, input, DT);
  for (let i = 1; i < steps; i++) {
    lastEv = stepVehiclePhysics(state, vehicleId, tuning, input, DT);
  }
  return lastEv;
}

test('UAE Dubai desert heightfield exposes all 5 terrain surfaces and accurate 3D terrain raycasting', () => {
  const spawnH = terrainHeightAt(0, 8);
  const bigRedH = terrainHeightAt(-12, -115);
  const oasisH = terrainHeightAt(OASIS_CENTER.x, OASIS_CENTER.z);
  const norm = terrainNormalAt(0, 8);

  assert.equal(Number.isFinite(spawnH), true);
  assert.ok(bigRedH > spawnH + 8, `Expected Big Red dune (${bigRedH}) above spawn (${spawnH})`);
  assert.ok(oasisH < OASIS_CENTER.waterY, `Expected Oasis center (${oasisH}) below water level`);
  assert.ok(Math.abs(Math.hypot(norm.nx, norm.ny, norm.nz) - 1) < 0.001, 'Normal must be unit length');

  // Verify all 6 required off-road & highway surfaces exist cleanly across the Dubai map
  assert.equal(surfaceTypeAt(OASIS_CENTER.x, OASIS_CENTER.z), 'wet_sand');
  assert.equal(surfaceTypeAt(-135, -55), 'rock');
  assert.equal(surfaceTypeAt(96, 128), 'gravel');
  assert.equal(surfaceTypeAt(0, 8), 'compacted_sand');
  assert.equal(surfaceTypeAt(42, -58), 'soft_sand');
  assert.equal(surfaceTypeAt(58, -12), 'asphalt');
  assert.ok(distanceToHighway(58, -12) < 5);
  assert.ok(distanceToMountainRoad(-152, 114) < 5);
  assert.ok(terrainHeightAt(JEBEL_SUMMIT.x, JEBEL_SUMMIT.z) > 34, 'Jebel Summit peak must rise above 34m');

  // Verify each surface has distinct physical tire parameters
  const surfaces: SurfaceType[] = ['soft_sand', 'compacted_sand', 'gravel', 'rock', 'wet_sand', 'asphalt'];
  const grips = surfaces.map((s) => getSurfaceTireCharacteristics(s, 24).muPeakLong);
  assert.ok(
    getSurfaceTireCharacteristics('rock', 26).muPeakLong >
      getSurfaceTireCharacteristics('soft_sand', 34).muPeakLong,
    'Rock must have higher peak grip than high-PSI soft sand'
  );
  assert.ok(
    getSurfaceTireCharacteristics('soft_sand', 16).muPeakLong >
      getSurfaceTireCharacteristics('soft_sand', 34).muPeakLong,
    'Deflating tires to 16 PSI must improve soft-sand grip'
  );
  assert.ok(grips.every((g) => Number.isFinite(g) && g > 0.5 && g < 1.5));

  // Verify 3D raycast hits terrain at accurate distance & misses when too high or aimed upward
  const hit = raycastTerrain(0, spawnH + 1.0, 8, 0, -1, 0, 2.0, 0);
  assert.equal(hit.hit, true);
  assert.ok(Math.abs(hit.distance - 1.0) < 0.05, `Expected ~1.0m hit, got ${hit.distance.toFixed(4)}`);
  const missHigh = raycastTerrain(0, spawnH + 5.0, 8, 0, -1, 0, 2.0, 0);
  assert.equal(missHigh.hit, false);
  const missUp = raycastTerrain(0, spawnH + 1.0, 8, 0, 1, 0, 2.0, 0);
  assert.equal(missUp.hit, false);
});

test('256x256 terrain LUT fast height & normal match analytical heightfield closely across biomes', () => {
  const samplePoints: [number, number][] = [
    [0, 8],
    [-12, -115],
    [OASIS_CENTER.x, OASIS_CENTER.z],
    [-132, -52],
    [96, 128],
    [45, -30],
    [-80, 90],
  ];
  for (const [x, z] of samplePoints) {
    const exactH = terrainHeightAt(x, z);
    const fastH = terrainHeightFast(x, z);
    assert.ok(
      Math.abs(exactH - fastH) < 0.18,
      `Fast LUT height at (${x},${z}) differed too much: exact=${exactH.toFixed(3)} fast=${fastH.toFixed(3)}`
    );
    const exactN = terrainNormalAt(x, z);
    const fastN = terrainNormalFast(x, z);
    const dot = exactN.nx * fastN.nx + exactN.ny * fastN.ny + exactN.nz * fastN.nz;
    assert.ok(dot > 0.985, `Fast normal at (${x},${z}) misaligned: dot=${dot.toFixed(4)}`);
  }
});

test('All 9 fleet vehicles settle stably at 120Hz with balanced tire loads and zero NaN', () => {
  assert.equal(VEHICLE_ORDER.length, 9, 'Fleet must include all 9 realistic vehicles');
  for (const id of VEHICLE_ORDER) {
    const tuning = { ...VEHICLE_SPECS[id].defaultTuning };
    const state = createVehicleState(id, tuning, 0, 8, 0);
    stepMany(state, id, tuning, IDLE_INPUT, 3.0);

    assert.equal(Number.isFinite(state.y), true, `${id} y must be finite`);
    assert.equal(Number.isFinite(state.vx), true, `${id} vx must be finite`);
    assert.equal(Number.isFinite(state.wy), true, `${id} wy must be finite`);
    assert.equal(state.groundedWheels, 4, `${id} should rest solidly on all 4 wheels`);
    assert.ok(state.speedKmh < 1.5, `${id} should remain calm at idle (got ${state.speedKmh.toFixed(2)} km/h)`);
    assert.equal(state.damage.overall, 100, `${id} should take zero damage when idling`);
    assert.equal(state.isRolledOver, false);

    // Every wheel should have positive load supporting the vehicle mass
    const totalNormalLoad = state.wheels.reduce((sum, w) => sum + w.normalForceN, 0);
    const expectedWeight = VEHICLE_SPECS[id].baseMassKg * 9.81;
    assert.ok(
      Math.abs(totalNormalLoad - expectedWeight) / expectedWeight < 0.14,
      `${id} total tire normal load (${totalNormalLoad.toFixed(0)} N) should balance weight (${expectedWeight.toFixed(0)} N)`
    );
  }
});

test('All 8 vehicles accelerate, steer, brake cleanly, and expose valid GLB manifest + 5 camera configs', () => {
  assert.equal(WHEEL_STYLES.length, 4);
  assert.equal(WHEEL_FINISHES.length, 4);

  for (const id of VEHICLE_ORDER) {
    const spec = VEHICLE_SPECS[id];
    const manifest = VEHICLE_ASSET_MANIFEST[id];
    assert.ok(manifest, `Manifest entry missing for ${id}`);
    assert.equal(manifest.id, id);
    assert.ok(manifest.glbPath.endsWith('.glb'), `Expected .glb path for ${id}`);
    assert.equal(manifest.nodeMap.wheelFL, 'Wheel_FL');
    assert.equal(manifest.nodeMap.steeringWheel, 'Interior_SteeringWheel');
    assert.ok(spec.cameraOffsets.chaseDist > spec.cameraOffsets.closeDist);
    assert.ok(spec.cameraOffsets.cockpitPos[1] > 0.8);

    // Verify acceleration, braking, reverse, and steering on every single vehicle (including Bus & Truck)
    const tuning = { ...spec.defaultTuning };
    const st = createVehicleState(id, tuning, 0, 8, 0);
    stepMany(st, id, tuning, { ...IDLE_INPUT, throttle: 1 }, 1.9);
    const speedAfterAccel = st.speedKmh;
    assert.ok(
      speedAfterAccel > 28,
      `${id} must accelerate cleanly over 1.9s (got ${speedAfterAccel.toFixed(1)} km/h)`
    );

    const fwdBeforeBrake = st.forwardSpeed;
    stepMany(st, id, tuning, { ...IDLE_INPUT, brake: 1 }, 1.6);
    assert.ok(
      st.forwardSpeed < fwdBeforeBrake * 0.45,
      `${id} mass-scaled brakes must decelerate forward velocity firmly (from ${fwdBeforeBrake.toFixed(1)} to ${st.forwardSpeed.toFixed(1)} m/s)`
    );

    // Holding brake/reverse further engages Reverse gear (-1) smoothly
    stepMany(st, id, tuning, { ...IDLE_INPUT, brake: 1 }, 1.6);
    assert.equal(st.gear, -1, `${id} must engage Reverse gear (-1) cleanly when holding brake past stop`);

    // Verify steering agility on a fresh run
    const steerSt = createVehicleState(id, tuning, 0, 8, 0);
    stepMany(steerSt, id, tuning, { ...IDLE_INPUT, throttle: 0.9 }, 1.5);
    const yawBefore = steerSt.yaw;
    stepMany(steerSt, id, tuning, { ...IDLE_INPUT, throttle: 0.6, steer: 1 }, 0.7);
    assert.ok(steerSt.yaw - yawBefore > 0.14, `${id} must steer left cleanly`);
    assert.equal(steerSt.isRolledOver, false, `${id} must remain upright through normal maneuvers`);
  }
});

test('Engine torque curve, automatic 6-speed transmission, wheel angular velocity, and authentic acceleration squat', () => {
  const lcTorqueMid = sampleEngineTorqueCurve('land_cruiser', 3200);
  const gtTorqueMid = sampleEngineTorqueCurve('bentley_continental', 3500);
  assert.ok(gtTorqueMid > lcTorqueMid, 'Monarch GT W12 must produce more peak torque than Apex Cruiser V6');

  const tuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning };
  const state = createVehicleState('nissan_patrol', tuning, 0, 8, 0);
  stepMany(state, 'nissan_patrol', tuning, IDLE_INPUT, 0.8);

  const idleRearLoad = state.wheels[2].normalForceN + state.wheels[3].normalForceN;
  const idleFrontLoad = state.wheels[0].normalForceN + state.wheels[1].normalForceN;

  // Hard acceleration for 0.6s -> verify authentic rear weight transfer (squat)
  const fullGas: InputState = { ...IDLE_INPUT, throttle: 1 };
  stepMany(state, 'nissan_patrol', tuning, fullGas, 0.6);
  const accelRearLoad = state.wheels[2].normalForceN + state.wheels[3].normalForceN;
  const accelFrontLoad = state.wheels[0].normalForceN + state.wheels[1].normalForceN;

  assert.ok(
    accelRearLoad - accelFrontLoad > idleRearLoad - idleFrontLoad + 800,
    `Hard acceleration must transfer real physical weight rearward (Δload idle=${(idleRearLoad - idleFrontLoad).toFixed(0)}N vs accel=${(accelRearLoad - accelFrontLoad).toFixed(0)}N)`
  );
  assert.ok(state.wheels[2].angularVelocity > 5, 'Driven wheels must spin with physical angular velocity');

  // Continue accelerating for 3.5s -> verify speed buildup & automatic upshifting past 1st gear
  stepMany(state, 'nissan_patrol', tuning, fullGas, 3.5);
  assert.ok(state.speedKmh > 60, `Expected strong acceleration, got ${state.speedKmh.toFixed(1)} km/h`);
  assert.ok(state.gear >= 2, `Automatic transmission must upshift past gear 1 (got gear ${state.gear})`);
});

test('Hard braking produces authentic forward weight transfer (nose dive) and brings SUV to a clean stop', () => {
  const tuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning };
  const state = createVehicleState('land_cruiser', tuning, 0, 8, 0);
  stepMany(state, 'land_cruiser', tuning, { ...IDLE_INPUT, throttle: 1 }, 2.6);
  const preBrakeSpeed = state.speedKmh;
  assert.ok(preBrakeSpeed > 45, `Expected cruise speed > 45 km/h before braking, got ${preBrakeSpeed.toFixed(1)}`);

  // Apply full brakes for 0.35s and measure front vs rear weight transfer
  stepMany(state, 'land_cruiser', tuning, { ...IDLE_INPUT, brake: 1 }, 0.35);
  const frontLoad = state.wheels[0].normalForceN + state.wheels[1].normalForceN;
  const rearLoad = state.wheels[2].normalForceN + state.wheels[3].normalForceN;
  assert.ok(
    frontLoad > rearLoad + 1500,
    `Hard braking must transfer physical weight onto front axle (front=${frontLoad.toFixed(0)}N vs rear=${rearLoad.toFixed(0)}N)`
  );

  // Hold brake until stopped (release before long reverse)
  stepMany(state, 'land_cruiser', tuning, { ...IDLE_INPUT, brake: 1 }, 1.6);
  assert.ok(state.speedKmh < preBrakeSpeed * 0.4, 'Braking must strongly decelerate the SUV');

  // Come to full neutral rest
  stepMany(state, 'land_cruiser', tuning, { ...IDLE_INPUT, handbrake: true }, 1.5);
  assert.ok(state.speedKmh < 3.0, `Expected full stop under handbrake, got ${state.speedKmh.toFixed(1)} km/h`);
});

test('Steering produces Ackermann angles, lateral tire forces, authentic body roll, and vehicle-profile agility', () => {
  const lcTuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning };
  const npTuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning };
  const lcState = createVehicleState('land_cruiser', lcTuning, 0, 8, 0);
  const npState = createVehicleState('nissan_patrol', npTuning, 0, 8, 0);

  // Build moderate speed
  stepMany(lcState, 'land_cruiser', lcTuning, { ...IDLE_INPUT, throttle: 0.8 }, 1.8);
  stepMany(npState, 'nissan_patrol', npTuning, { ...IDLE_INPUT, throttle: 0.8 }, 1.8);

  const yawBeforeLc = lcState.yaw;
  const yawBeforeNp = npState.yaw;

  // Steer hard left (+1) for 0.7s
  const steerLeft: InputState = { ...IDLE_INPUT, throttle: 0.55, steer: 1 };
  stepMany(lcState, 'land_cruiser', lcTuning, steerLeft, 0.7);
  stepMany(npState, 'nissan_patrol', npTuning, steerLeft, 0.7);

  // Ackermann: inside left wheel turns slightly sharper than outside right wheel
  assert.ok(
    lcState.wheels[0].steerAngle > lcState.wheels[1].steerAngle,
    `Ackermann inner front-left steer (${lcState.wheels[0].steerAngle.toFixed(3)}) must exceed outer front-right (${lcState.wheels[1].steerAngle.toFixed(3)})`
  );

  // Yaw turns positive (left)
  assert.ok(lcState.yaw - yawBeforeLc > 0.25, 'Steering left must turn vehicle heading left (+yaw)');
  assert.ok(npState.yaw - yawBeforeNp > 0.25, 'Armada V8 must carve sharply under steering input');

  // Authentic cornering weight transfer: turning left loads RIGHT (outer) wheels heavier than LEFT (inner) wheels
  const rightLoad = lcState.wheels[1].normalForceN + lcState.wheels[3].normalForceN;
  const leftLoad = lcState.wheels[0].normalForceN + lcState.wheels[2].normalForceN;
  assert.ok(
    rightLoad > leftLoad + 1200,
    `Left turn must transfer weight onto outer right wheels (R=${rightLoad.toFixed(0)}N vs L=${leftLoad.toFixed(0)}N)`
  );
});

test('Drivetrain modes (2WD, 4H, 4L) and Center Differential Lock alter wheel torque distribution physically', () => {
  const t2wd = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning, drivetrain: '2WD' as const };
  const t4h = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning, drivetrain: '4H' as const, centerDiffLocked: false };
  const t4l = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning, drivetrain: '4L' as const, centerDiffLocked: true };

  const s2wd = createVehicleState('nissan_patrol', t2wd, 42, -58, 0);
  const s4h = createVehicleState('nissan_patrol', t4h, 42, -58, 0);
  const s4l = createVehicleState('nissan_patrol', t4l, 42, -58, 0);

  const gas: InputState = { ...IDLE_INPUT, throttle: 1 };
  stepMany(s2wd, 'nissan_patrol', t2wd, gas, 0.35);
  stepMany(s4h, 'nissan_patrol', t4h, gas, 0.35);
  stepMany(s4l, 'nissan_patrol', t4l, gas, 0.35);

  // In 2WD, rear wheels carry drive force while front wheels only experience rolling resistance
  const rearLong2wd = s2wd.wheels[2].longitudinalForceN + s2wd.wheels[3].longitudinalForceN;
  const frontLong2wd = s2wd.wheels[0].longitudinalForceN + s2wd.wheels[1].longitudinalForceN;
  assert.ok(rearLong2wd > 1500, '2WD must drive rear wheels strongly');
  assert.ok(frontLong2wd < 250, `2WD front wheels must not be powered (got ${frontLong2wd.toFixed(0)}N)`);

  // In 4H/4L, front wheels actively produce forward traction force
  const frontLong4h = s4h.wheels[0].longitudinalForceN + s4h.wheels[1].longitudinalForceN;
  assert.ok(frontLong4h > 1000, `4H must actively power front axle (got ${frontLong4h.toFixed(0)}N)`);

  // After sustained launch on deep soft sand, 4H should launch faster than 2WD
  stepMany(s2wd, 'nissan_patrol', t2wd, gas, 1.4);
  stepMany(s4h, 'nissan_patrol', t4h, gas, 1.4);
  assert.ok(
    s4h.speedKmh > s2wd.speedKmh + 2,
    `4H (${s4h.speedKmh.toFixed(1)} km/h) should accelerate stronger than 2WD (${s2wd.speedKmh.toFixed(1)} km/h) in deep sand`
  );

  // 4L low-range crawler has higher transfer ratio torque multiplication and lower top speed ceiling than 4H
  const specs4h = calculateDriveSpecs('nissan_patrol', t4h, s4h.damage);
  const specs4l = calculateDriveSpecs('nissan_patrol', t4l, s4l.damage);
  assert.ok(specs4l.transferRatio > specs4h.transferRatio * 2.0, '4L must multiply low-end torque via transfer case');
  assert.ok(specs4l.maxForwardSpeedMs < specs4h.maxForwardSpeedMs * 0.7, '4L must have lower top speed gearing');
});

test('Realistic wheel-terrain interaction: compacted sand outruns high-PSI soft sand', () => {
  const tuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning, tirePressurePsi: 34 };
  const trackCar = createVehicleState('nissan_patrol', tuning, 0, 8, 0);
  const sandCar = createVehicleState('nissan_patrol', tuning, 42, -58, 0);

  assert.equal(surfaceTypeAt(0, 8), 'compacted_sand');
  assert.equal(surfaceTypeAt(42, -58), 'soft_sand');

  const gas: InputState = { ...IDLE_INPUT, throttle: 1 };
  stepMany(trackCar, 'nissan_patrol', tuning, gas, 2.0);
  stepMany(sandCar, 'nissan_patrol', tuning, gas, 2.0);

  assert.ok(trackCar.speedKmh > 30, 'Vehicle should accelerate cleanly on compacted sand');
  assert.ok(
    trackCar.speedKmh > sandCar.speedKmh + 2,
    `Compacted sand (${trackCar.speedKmh.toFixed(1)}) should outrun high-PSI soft sand (${sandCar.speedKmh.toFixed(1)})`
  );
});

test('Slopes: 4L climbs Big Red dune slope while neutral coast rolls downhill under gravity', () => {
  // Position on the south-facing slope of Big Red dune (-12, -88) facing uphill (-Z)
  const climbTuning = {
    ...VEHICLE_SPECS.nissan_patrol.defaultTuning,
    drivetrain: '4L' as const,
    centerDiffLocked: true,
    tirePressurePsi: 16,
  };
  const climber = createVehicleState('nissan_patrol', climbTuning, -12, -88, 0);
  const startY = climber.y;
  stepMany(climber, 'nissan_patrol', climbTuning, { ...IDLE_INPUT, throttle: 1 }, 2.6);
  assert.ok(
    climber.y > startY + 2.0,
    `4L Patrol should climb uphill on Big Red dune (startY=${startY.toFixed(2)}, endY=${climber.y.toFixed(2)})`
  );

  // Coasting in neutral on steep dune slope rolls downhill (+Z)
  const coaster = createVehicleState('land_cruiser', VEHICLE_SPECS.land_cruiser.defaultTuning, -12, -96, 0);
  const coastStartZ = coaster.z;
  stepMany(coaster, 'land_cruiser', VEHICLE_SPECS.land_cruiser.defaultTuning, IDLE_INPUT, 2.5);
  assert.ok(
    coaster.z > coastStartZ + 0.5,
    `Neutral SUV on Big Red slope should roll downhill (startZ=${coastStartZ.toFixed(2)}, endZ=${coaster.z.toFixed(2)})`
  );
});

test('Dune jump and landing: airborne droop, compression impact, and stable post-landing recovery', () => {
  const tuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning };
  const state = createVehicleState('nissan_patrol', tuning, 0, 14, 0);
  // Launch airborne 3.8m above ground at controlled forward speed onto level desert basin
  const groundY = terrainHeightFast(0, 14);
  state.y = groundY + 3.8;
  state.vy = 2.4;
  state.vz = -8;

  // Step 0.25s in midair -> must detect 0 grounded wheels and full wheel droop
  stepMany(state, 'nissan_patrol', tuning, IDLE_INPUT, 0.25);
  assert.equal(state.groundedWheels, 0, 'Launched SUV must be fully airborne');
  assert.ok(state.airTime > 0.2, 'Air timer must accumulate while airborne');
  const spec = VEHICLE_SPECS.nissan_patrol;
  const expectedRest = spec.baseRestLength + tuning.rideHeight;
  for (const w of state.wheels) {
    assert.ok(
      Math.abs(w.suspensionLength - expectedRest) < 0.02,
      `Airborne wheel ${w.id} must droop to full rest length`
    );
  }

  // Let SUV land and settle over 2.6s
  let maxLandingCompression = 0;
  let landed = false;
  for (let i = 0; i < Math.round(2.6 / DT); i++) {
    const ev = stepVehiclePhysics(state, 'nissan_patrol', tuning, IDLE_INPUT, DT);
    if (ev.landedHard > 0) landed = true;
    for (const w of state.wheels) {
      if (w.compression > maxLandingCompression) maxLandingCompression = w.compression;
    }
  }
  assert.equal(landed, true, 'Landing must register a landing impact event');
  assert.ok(maxLandingCompression > 0.4, 'Landing must compress suspension significantly');
  assert.equal(state.groundedWheels, 4, 'SUV must settle back onto all 4 wheels cleanly');
  assert.equal(Number.isFinite(state.y), true);
  assert.equal(state.isRolledOver, false, 'Flat dune landing must remain upright');
});

test('Sand drifting: handbrake + steer locks rear wheels, generates slip angle, and triggers drift state', () => {
  const tuning = { ...VEHICLE_SPECS.bentley_continental.defaultTuning, drivetrain: '2WD' as const };
  const state = createVehicleState('bentley_continental', tuning, 55, 18, 0);

  // Accelerate up to drift speed on open sand
  stepMany(state, 'bentley_continental', tuning, { ...IDLE_INPUT, throttle: 1 }, 2.4);

  // Initiate handbrake drift
  let drifted = false;
  let peakRearSlipAngle = 0;
  for (let i = 0; i < Math.round(1.1 / DT); i++) {
    stepVehiclePhysics(
      state,
      'bentley_continental',
      tuning,
      { throttle: 0.9, brake: 0, steer: 1, handbrake: true, boost: false },
      DT
    );
    if (state.isDrifting) drifted = true;
    peakRearSlipAngle = Math.max(
      peakRearSlipAngle,
      Math.abs(state.wheels[2].slipAngleRad),
      Math.abs(state.wheels[3].slipAngleRad)
    );
  }
  assert.equal(drifted, true, 'Handbrake turn at speed on sand must trigger drift state');
  assert.ok(peakRearSlipAngle > 0.2, `Drifting must build genuine rear tire slip angle (got ${peakRearSlipAngle.toFixed(3)} rad)`);
  assert.equal(Number.isFinite(state.yaw), true);
});

test('Rollover detection, roof contact containment, auto-recovery, and manual recovery', () => {
  const tuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning };
  const state = createVehicleState('land_cruiser', tuning, 0, 8, 0);
  const groundY = terrainHeightFast(0, 8);

  // Force the SUV inverted (180° roll around Z axis) 1.6m above terrain
  state.y = groundY + 1.6;
  state.qx = 0;
  state.qy = 0;
  state.qz = 1; // 180 deg around Z -> upside down!
  state.qw = 0;

  // Run 1.2s -> vehicle drops onto roof contacts without tunneling underground and flags isRolledOver
  stepMany(state, 'land_cruiser', tuning, IDLE_INPUT, 1.2);
  assert.equal(state.isRolledOver, true, 'Inverted vehicle must detect rollover state');
  assert.ok(
    state.y > groundY + 0.35,
    `Roof hull contacts must prevent underground tunneling (y=${state.y.toFixed(2)}, ground=${groundY.toFixed(2)})`
  );
  assert.ok(state.rolloverProgress > 0.2, 'Auto-recovery progress must advance while rolled over');

  // Continue for 2.2s -> auto-recovery should right the vehicle back onto its wheels
  let autoRecovered = false;
  for (let i = 0; i < Math.round(2.4 / DT); i++) {
    const ev = stepVehiclePhysics(state, 'land_cruiser', tuning, IDLE_INPUT, DT);
    if (ev.recoveredRollover) {
      autoRecovered = true;
      break;
    }
  }
  assert.equal(autoRecovered, true, 'Auto-recovery must fire after sustained rollover');
  assert.equal(state.isRolledOver, false, 'Vehicle must be upright after auto-recovery');
  stepMany(state, 'land_cruiser', tuning, IDLE_INPUT, 0.8);
  assert.equal(state.groundedWheels, 4, 'Recovered SUV must rest solidly on all 4 wheels');

  // Manual instant recovery also restores an inverted vehicle cleanly
  state.qz = 1;
  state.qw = 0;
  state.isRolledOver = true;
  recoverVehicle(state, 'land_cruiser', tuning);
  assert.equal(state.isRolledOver, false);
  assert.ok(Math.abs(state.qw) > 0.9, 'Manual recovery must restore upright quaternion');
});

test('Engine power, ride height customization, and pose interpolation work deterministically', () => {
  const baseTuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning, enginePower: 0.85, rideHeight: -0.08 };
  const liftedTuned = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning, enginePower: 1.45, rideHeight: 0.25 };

  const lowState = createVehicleState('nissan_patrol', baseTuning, 0, 8, 0);
  const highState = createVehicleState('nissan_patrol', liftedTuned, 0, 8, 0);

  stepMany(lowState, 'nissan_patrol', baseTuning, IDLE_INPUT, 1.5);
  stepMany(highState, 'nissan_patrol', liftedTuned, IDLE_INPUT, 1.5);
  assert.ok(
    highState.y > lowState.y + 0.18,
    `Lifted suspension height (${highState.y.toFixed(3)}) must exceed lowered (${lowState.y.toFixed(3)})`
  );

  const prevPose = captureVehiclePose(highState);
  stepMany(lowState, 'nissan_patrol', baseTuning, { ...IDLE_INPUT, throttle: 1 }, 2.2);
  stepMany(highState, 'nissan_patrol', liftedTuned, { ...IDLE_INPUT, throttle: 1 }, 2.2);
  const currPose = captureVehiclePose(highState);

  assert.ok(
    highState.speedKmh > lowState.speedKmh + 8,
    `Higher engine power (${highState.speedKmh.toFixed(1)} km/h) must out-accelerate low (${lowState.speedKmh.toFixed(1)} km/h)`
  );

  const midPose = captureVehiclePose(highState);
  interpolateVehiclePose(prevPose, currPose, 0.5, midPose);
  assert.ok(Math.abs(midPose.z - (prevPose.z + currPose.z) * 0.5) < 0.001, 'Interpolated pose must bisect positions');
  const qLen = Math.hypot(midPose.qx, midPose.qy, midPose.qz, midPose.qw);
  assert.ok(Math.abs(qLen - 1) < 0.001, 'Interpolated quaternion must stay unit length');
});

test('Damage model degrades zone integrity, reduces engine output, and repairs at Bedouin Camp bay', () => {
  const tuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning };
  const state = createVehicleState('land_cruiser', tuning, 0, 8, 0);

  const healthySpecs = calculateDriveSpecs('land_cruiser', tuning, state.damage);
  const severity = applyCollisionDamage(state, 'front', 18);

  assert.ok(severity > 0.5, 'High-speed front impact should register significant severity');
  assert.ok(state.damage.front < 80, 'Front structural integrity should drop');
  assert.ok(state.damage.engine < 85, 'Front impact should degrade engine integrity');
  assert.ok(state.damage.overall < 95, 'Overall vehicle integrity should drop');

  const damagedSpecs = calculateDriveSpecs('land_cruiser', tuning, state.damage);
  assert.ok(
    damagedSpecs.enginePowerMult < healthySpecs.enginePowerMult,
    'Engine damage must lower engine power output multiplier'
  );

  state.x = REPAIR_BAY.x;
  state.z = REPAIR_BAY.z;
  const events = stepVehiclePhysics(state, 'land_cruiser', tuning, IDLE_INPUT, DT);
  assert.equal(events.repaired, true);
  assert.equal(state.damage.overall, 100);

  applyCollisionDamage(state, 'bottom', 16);
  assert.ok(state.damage.suspension < 85);
  repairVehicle(state);
  assert.equal(state.damage.suspension, 100);
});

test('Stone OBB collision blocks SUV pass-through, reports rock material, and avoids phantom side hits', () => {
  const trailStone = STATIC_OBSTACLES.find((o) => o.id === 'trail_stone_0');
  assert.ok(trailStone, 'Near-trail desert stone must exist for immediate stone encounters');

  const tuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning };
  // 1. Direct offset hit into stone registers collision + yaw torque + rock impact material
  const state = createVehicleState(
    'nissan_patrol',
    tuning,
    trailStone.x + 1.0,
    trailStone.z + trailStone.radius + 2.6,
    0
  );
  state.vz = -18;

  let hitRegistered = false;
  let hasImpactPoint = false;
  let hitMaterial: string | null = null;
  for (let i = 0; i < 40; i++) {
    const ev = stepVehiclePhysics(state, 'nissan_patrol', tuning, { ...IDLE_INPUT, throttle: 1 }, DT);
    if (ev.impactSeverity > 0) {
      hitRegistered = true;
      if (ev.impactPoint) hasImpactPoint = true;
      hitMaterial = ev.impactMaterial;
      break;
    }
  }
  assert.equal(hitRegistered, true, 'Driving into a desert stone must register a solid collision');
  assert.equal(hasImpactPoint, true, 'Stone impact must report world contact point');
  assert.equal(hitMaterial, 'rock', 'Boulder impact must report rock acoustic material');
  assert.ok(state.damage.overall < 100, 'High-speed stone impact must reduce vehicle integrity');
  assert.ok(Math.abs(state.yawRate) > 0.08, 'Off-center stone hit must produce glancing yaw spin torque');

  // 2. Passing alongside a stone at 1.55m clearance from stone edge does NOT phantom-collide
  const sidePassCar = createVehicleState(
    'nissan_patrol',
    tuning,
    trailStone.x + trailStone.radius + 1.55,
    trailStone.z + 4.0,
    0
  );
  sidePassCar.vz = -16;
  let phantomHit = false;
  for (let i = 0; i < 60; i++) {
    const ev = stepVehiclePhysics(
      sidePassCar,
      'nissan_patrol',
      tuning,
      { ...IDLE_INPUT, throttle: 1 },
      DT
    );
    if (ev.impactSeverity > 0) phantomHit = true;
  }
  assert.equal(phantomHit, false, 'True OBB hull must not phantom-collide when passing cleanly beside a rock');

  // 3. Airborne jump high above a low boulder clears it vertically without colliding
  const jumpCar = createVehicleState('nissan_patrol', tuning, trailStone.x, trailStone.z + 2.5, 0);
  jumpCar.y = terrainHeightAt(trailStone.x, trailStone.z) + trailStone.height + 2.8;
  jumpCar.vy = 2.0;
  jumpCar.vz = -18;
  let airHit = false;
  for (let i = 0; i < 24; i++) {
    const ev = stepVehiclePhysics(jumpCar, 'nissan_patrol', tuning, IDLE_INPUT, DT);
    if (ev.impactSeverity > 0) airHit = true;
  }
  assert.equal(airHit, false, 'High airborne jump over a low boulder must clear vertically');
});

test('Rally gate pylons & Repair Bay pillars collide solidly while center archways stay driveable', () => {
  const gate0 = INITIAL_CHECKPOINTS[0];
  const leftPylon = STATIC_OBSTACLES.find((o) => o.id === 'gate_0_pylon_left');
  const rightPylon = STATIC_OBSTACLES.find((o) => o.id === 'gate_0_pylon_right');
  const repairLeft = STATIC_OBSTACLES.find((o) => o.id === 'repair_bay_pillar_left');
  const repairRight = STATIC_OBSTACLES.find((o) => o.id === 'repair_bay_pillar_right');
  assert.ok(leftPylon && rightPylon, 'Both left and right gate pylons must exist in STATIC_OBSTACLES');
  assert.ok(repairLeft && repairRight, 'Both Repair Bay steel pillars must exist in STATIC_OBSTACLES');
  assert.equal(leftPylon.x, gate0.x - GATE_PYLON_HALF_SPAN);
  assert.equal(rightPylon.x, gate0.x + GATE_PYLON_HALF_SPAN);

  const tuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning };

  // 1. Driving dead-center through Gate 0 passes cleanly with zero collision
  const centerCar = createVehicleState('land_cruiser', tuning, gate0.x, gate0.z + 5, 0);
  centerCar.vz = -16;
  let centerHit = false;
  for (let i = 0; i < 70; i++) {
    const ev = stepVehiclePhysics(centerCar, 'land_cruiser', tuning, { ...IDLE_INPUT, throttle: 1 }, DT);
    if (ev.impactSeverity > 0) centerHit = true;
  }
  assert.equal(centerHit, false, 'Driving through the center of a gate must not collide');

  // 2. Driving directly into the left steel pylon collides solidly and reports metal material
  const pylonCar = createVehicleState('land_cruiser', tuning, leftPylon.x, leftPylon.z + 3.6, 0);
  pylonCar.vz = -16;
  let pylonHit = false;
  let pylonMat: string | null = null;
  for (let i = 0; i < 40; i++) {
    const ev = stepVehiclePhysics(pylonCar, 'land_cruiser', tuning, { ...IDLE_INPUT, throttle: 1 }, DT);
    if (ev.impactSeverity > 0) {
      pylonHit = true;
      pylonMat = ev.impactMaterial;
      break;
    }
  }
  assert.equal(pylonHit, true, 'Hitting a gate steel pylon must trigger a real physical collision');
  assert.equal(pylonMat, 'metal', 'Gate steel pylon must report metal acoustic material');
  assert.ok(pylonCar.damage.overall < 100, 'Hitting a gate pylon at speed must damage the SUV');

  // 3. Driving directly into Repair Bay left pillar collides solidly
  const bayCar = createVehicleState('land_cruiser', tuning, repairLeft.x, repairLeft.z + 3.4, 0);
  bayCar.vz = -15;
  let bayPillarHit = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepVehiclePhysics(bayCar, 'land_cruiser', tuning, { ...IDLE_INPUT, throttle: 1 }, DT);
    if (ev.impactSeverity > 0) {
      bayPillarHit = true;
      break;
    }
  }
  assert.equal(bayPillarHit, true, 'Repair Bay steel pillar must collide solidly');
});

test('True gate archway plane crossing accepts passage between pylons and rejects outside bypass', () => {
  const gate0 = INITIAL_CHECKPOINTS[0];
  assert.equal(
    didCrossGateArchway(gate0.x, gate0.z + 2, gate0.x + 1.5, gate0.z - 2, gate0.x, gate0.z),
    true
  );
  assert.equal(
    didCrossGateArchway(gate0.x - 2.0, gate0.z - 2, gate0.x - 1.0, gate0.z + 2, gate0.x, gate0.z),
    true
  );
  assert.equal(
    didCrossGateArchway(
      gate0.x + 7.5,
      gate0.z + 2,
      gate0.x + 7.5,
      gate0.z - 2,
      gate0.x,
      gate0.z
    ),
    false
  );
  assert.equal(
    didCrossGateArchway(gate0.x, gate0.z + 4, gate0.x, gate0.z + 1, gate0.x, gate0.z),
    false
  );
});

test('1v1 AI racer controller, aligned gate entry, difficulty tiers, standings, and OBB car-to-car bumps', () => {
  const tuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning };
  const ahead = computeTargetDirection(0, 8, 0, 0, -42);
  assert.equal(Math.round(ahead.distanceM), 50);
  assert.ok(Math.abs(ahead.hudArrowDeg) < 0.01);

  const toLeft = computeTargetDirection(0, 0, 0, -25, -25);
  assert.ok(toLeft.relativeAngleRad > 0 && toLeft.hudArrowDeg < -40);

  const toRight = computeTargetDirection(0, 0, 0, 25, -25);
  assert.ok(toRight.relativeAngleRad < 0 && toRight.hudArrowDeg > 40);

  const aligned = computeAlignedGateTarget(40, -100, 0, -100);
  assert.ok(Math.abs(aligned.aimZ - -100) >= 6);

  assert.ok(AI_DIFFICULTY_PROFILES.casual.enginePowerMult < AI_DIFFICULTY_PROFILES.pro.enginePowerMult);
  assert.ok(AI_DIFFICULTY_PROFILES.pro.enginePowerMult < AI_DIFFICULTY_PROFILES.dakar.enginePowerMult);
  assert.ok(AI_DIFFICULTY_PROFILES.casual.baseThrottle < AI_DIFFICULTY_PROFILES.dakar.baseThrottle);

  const aiState = createVehicleState('nissan_patrol', tuning, 0, 8, 0);
  const mem = createAiMemory();
  const cmd = computeAiDriverInput(aiState, -30, -30, STATIC_OBSTACLES, null, mem, DT, true, 'pro');
  assert.ok(cmd.steer > 0.3);
  assert.ok(cmd.throttle > 0.5);

  const lead = computeRaceStandings(2, -14, -118, 1, 0, -42, INITIAL_CHECKPOINTS);
  assert.equal(lead.playerPosition, 1);
  assert.ok(lead.gapMeters > 0);

  const pCar = createVehicleState('land_cruiser', VEHICLE_SPECS.land_cruiser.defaultTuning, 0, 0, 0);
  const aCar = createVehicleState('nissan_patrol', tuning, 1.5, 0, 0);
  pCar.vx = 10;
  aCar.vx = -10;
  const col = resolveVehicleToVehicleCollision(pCar, aCar, 'land_cruiser', 'nissan_patrol');
  assert.equal(col.collided, true);
  assert.ok(col.severity > 0.2);
  assert.ok(pCar.damage.overall < 100);
  assert.ok(Math.hypot(pCar.x - aCar.x, pCar.z - aCar.z) >= 1.9);
});

test('Garage upgrades, fuel & boost telemetry, tire compounds, and Monarch GT stats scale authentically', () => {
  const baseTuning = { ...VEHICLE_SPECS.bentley_continental.defaultTuning, engineStage: 1 as const, suspensionStage: 1 as const };
  const upgradedTuning = {
    ...baseTuning,
    engineStage: 3 as const,
    suspensionStage: 3 as const,
    tireCompound: 'rock_crawler' as const,
    gearRatio: 'tall' as const,
  };
  const baseStats = computeVehicleStats('bentley_continental', baseTuning);
  const upStats = computeVehicleStats('bentley_continental', upgradedTuning);
  assert.ok(upStats.powerHp > baseStats.powerHp + 80);
  assert.ok(upStats.clearanceCm > baseStats.clearanceCm + 5);
  assert.ok(upStats.topSpeedKmh > baseStats.topSpeedKmh);

  const st = createVehicleState('bentley_continental', upgradedTuning, 0, 8, 0);
  assert.equal(st.fuelPct, 100);
  assert.equal(st.boostPct, 100);
  stepMany(st, 'bentley_continental', upgradedTuning, { throttle: 1, brake: 0, steer: 0, handbrake: false, boost: true }, 1.2);
  assert.ok(st.boostPct < 100, 'Active boost must consume boost reserve');
  assert.ok(st.fuelPct < 100, 'Sustained full throttle must consume fuel');
  assert.ok(st.tireTractionPct > 40 && st.tireTractionPct <= 100);

  repairVehicle(st);
  assert.equal(st.fuelPct, 100);
  assert.equal(st.boostPct, 100);
});

test('6 AI rival grid, 7-car standings ordering, and solid mesa rock collision blocking', () => {
  setActivePlayground('desert_oasis');
  const pack = pickAiRivalGrid('land_cruiser', 'nissan_patrol');
  assert.equal(pack.length, 6, 'Race grid must spawn exactly 6 AI opponents');
  assert.equal(
    pack.some((r) => r.vehicleId === 'land_cruiser'),
    false,
    'AI pack should avoid duplicating player chassis when alternate models exist'
  );
  assert.equal(new Set(pack.map((r) => r.driverName)).size, 6);

  const standings = computeMultiCarRaceStandings(
    [
      { id: 'ai_0', name: pack[0].driverName, vehicleId: pack[0].vehicleId, isPlayer: false, gateIndex: 4, x: 158, z: -22, yaw: 0, speedKmh: 90, finishSec: null },
      { id: 'ai_1', name: pack[1].driverName, vehicleId: pack[1].vehicleId, isPlayer: false, gateIndex: 3, x: 102, z: -76, yaw: 0, speedKmh: 88, finishSec: null },
      { id: 'player', name: 'Land Cruiser', vehicleId: 'land_cruiser', isPlayer: true, gateIndex: 2, x: 42, z: -182, yaw: 0, speedKmh: 92, finishSec: null },
      { id: 'ai_2', name: pack[2].driverName, vehicleId: pack[2].vehicleId, isPlayer: false, gateIndex: 1, x: -14, z: -118, yaw: 0, speedKmh: 84, finishSec: null },
      { id: 'ai_3', name: pack[3].driverName, vehicleId: pack[3].vehicleId, isPlayer: false, gateIndex: 1, x: -12, z: -100, yaw: 0, speedKmh: 81, finishSec: null },
      { id: 'ai_4', name: pack[4].driverName, vehicleId: pack[4].vehicleId, isPlayer: false, gateIndex: 0, x: 0, z: -42, yaw: 0, speedKmh: 78, finishSec: null },
      { id: 'ai_5', name: pack[5].driverName, vehicleId: pack[5].vehicleId, isPlayer: false, gateIndex: 0, x: 0, z: -20, yaw: 0, speedKmh: 76, finishSec: null },
    ],
    INITIAL_CHECKPOINTS,
    1
  );
  assert.equal(standings.racers.length, 7);
  assert.equal(standings.playerPosition, 3, 'Player ahead of 4 rivals places P3 (Top 3 qualifies)');
  assert.equal(standings.racers[0].position, 1);
  assert.equal(standings.racers[6].position, 7);

  // Every desert mesa must have an active solid obstacle collider blocking drive-through
  assert.ok(MESA_FORMATIONS.length >= 6);
  const mesa0 = STATIC_OBSTACLES.find((o) => o.id === 'mesa_0');
  assert.ok(mesa0, 'mesa_0 collider must exist in desert_oasis');
  const tuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning };
  const mesaCar = createVehicleState(
    'nissan_patrol',
    tuning,
    mesa0.x,
    mesa0.z + mesa0.radius + 3.2,
    0
  );
  mesaCar.vz = -18;
  let mesaHit = false;
  for (let i = 0; i < 45; i++) {
    const ev = stepVehiclePhysics(mesaCar, 'nissan_patrol', tuning, { ...IDLE_INPUT, throttle: 1 }, DT);
    if (ev.impactSeverity > 0) {
      mesaHit = true;
      break;
    }
  }
  assert.equal(mesaHit, true, 'Driving into a sandstone mesa must trigger a solid collision');
});

test('Manual sequential gear shift (R/N/1..6) holds gears, enforces safety interlocks, rev-matches downshifts, and supports neutral/reverse', () => {
  const tuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning };
  const state = createVehicleState('nissan_patrol', tuning, 0, 8, 0);

  // 1. In manual mode, full throttle in 1st gear must HOLD 1st gear without auto-upshifting
  for (let i = 0; i < Math.round(3.6 / DT); i++) {
    stepVehiclePhysics(state, 'nissan_patrol', tuning, { ...IDLE_INPUT, throttle: 1 }, DT, 0, 0, 0, 0, true, 'manual');
  }
  assert.equal(state.gear, 1, 'Manual transmission must hold 1st gear instead of auto-upshifting');
  assert.ok(state.rpm > 4500, `Expected high RPM near redline in 1st gear (got ${state.rpm.toFixed(0)})`);

  // 2. Upshifting steps 1 -> 2 -> ... -> 6 and clamps at 6
  assert.equal(requestManualShift(state, 'up', 'nissan_patrol'), true);
  assert.equal(state.gear, 2);
  for (let g = 3; g <= 6; g++) {
    assert.equal(requestManualShift(state, 'up', 'nissan_patrol'), true);
    assert.equal(state.gear, g);
  }
  assert.equal(requestManualShift(state, 'up', 'nissan_patrol'), false, 'Must clamp at top gear 6');
  assert.equal(state.gear, 6);

  // 3. Downshifting rev-matches RPM upward
  state.rpm = 2400;
  assert.equal(requestManualShift(state, 'down', 'nissan_patrol'), true);
  assert.equal(state.gear, 5);
  assert.ok(state.rpm > 2900, `Downshift must blip RPM upward (got ${state.rpm.toFixed(0)})`);

  // 4. Safety interlock: moving forward at speed blocks shifting from Neutral (0) into Reverse (-1)
  state.gear = 0;
  state.forwardSpeed = 12;
  assert.equal(
    requestManualShift(state, 'down', 'nissan_patrol'),
    false,
    'Safety interlock must prevent shifting into Reverse while moving forward at speed'
  );
  assert.equal(state.gear, 0);

  // 5. Neutral free-revving raises RPM without propelling a stopped car forward
  const neutralCar = createVehicleState('nissan_patrol', tuning, 0, 8, 0);
  neutralCar.gear = 0;
  for (let i = 0; i < Math.round(1.0 / DT); i++) {
    stepVehiclePhysics(neutralCar, 'nissan_patrol', tuning, { ...IDLE_INPUT, throttle: 1 }, DT, 0, 0, 0, 0, true, 'manual');
  }
  assert.ok(neutralCar.rpm > 3500, `Neutral throttle must rev engine freely (got ${neutralCar.rpm.toFixed(0)})`);
  assert.ok(neutralCar.speedKmh < 2.0, `Neutral must transmit zero drive torque (got ${neutralCar.speedKmh.toFixed(1)} km/h)`);

  // 6. When stopped, shifting down from Neutral engages Reverse (-1) and throttle drives backward
  assert.equal(requestManualShift(neutralCar, 'down', 'nissan_patrol'), true);
  assert.equal(neutralCar.gear, -1);
  for (let i = 0; i < Math.round(1.4 / DT); i++) {
    stepVehiclePhysics(neutralCar, 'nissan_patrol', tuning, { ...IDLE_INPUT, throttle: 1 }, DT, 0, 0, 0, 0, true, 'manual');
  }
  assert.ok(
    neutralCar.forwardSpeed < -3.0,
    `Manual Reverse gear under throttle must drive backward (got forwardSpeed=${neutralCar.forwardSpeed.toFixed(2)} m/s)`
  );
});

test('AI parallel laneOffsetM guides rivals along distinct side-by-side racing lines on approach', () => {
  const tuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning };
  const aiLeft = createVehicleState('nissan_patrol', tuning, 0, 10, 0);
  const aiRight = createVehicleState('nissan_patrol', tuning, 0, 10, 0);
  const cmdLeft = computeAiDriverInput(aiLeft, 0, -50, [], null, createAiMemory(), DT, true, 'pro', undefined, -3.0);
  const cmdRight = computeAiDriverInput(aiRight, 0, -50, [], null, createAiMemory(), DT, true, 'pro', undefined, 3.0);
  assert.ok(
    cmdLeft.steer > cmdRight.steer + 0.04,
    `Negative laneOffsetM should steer further left than positive laneOffsetM (L=${cmdLeft.steer.toFixed(3)} vs R=${cmdRight.steer.toFixed(3)})`
  );
});

test('Active ESC high-speed stability: fast lane change on Metro City asphalt stays planted with low roll and zero spinout', () => {
  try {
    setActivePlayground('metro_city');
    const tuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning };
    const state = createVehicleState('land_cruiser', tuning, 0, 120, 0);

    // Accelerate to high city boulevard speed
    stepMany(state, 'land_cruiser', tuning, { ...IDLE_INPUT, throttle: 1 }, 3.2);
    assert.ok(state.speedKmh > 65, `Should reach brisk boulevard speed (got ${state.speedKmh.toFixed(1)} km/h)`);

    // Execute crisp lane change (steer left 0.45s, then straighten out 0.9s)
    let maxRollDeg = 0;
    for (let i = 0; i < Math.round(0.45 / DT); i++) {
      stepVehiclePhysics(
        state,
        'land_cruiser',
        tuning,
        { throttle: 0.7, brake: 0, steer: 0.75, handbrake: false, boost: false },
        DT
      );
      maxRollDeg = Math.max(maxRollDeg, Math.abs((state.roll * 180) / Math.PI));
    }
    for (let i = 0; i < Math.round(0.9 / DT); i++) {
      stepVehiclePhysics(
        state,
        'land_cruiser',
        tuning,
        { throttle: 0.6, brake: 0, steer: 0, handbrake: false, boost: false },
        DT
      );
      maxRollDeg = Math.max(maxRollDeg, Math.abs((state.roll * 180) / Math.PI));
    }

    assert.equal(state.isRolledOver, false, 'High-speed city lane change must never roll over');
    assert.ok(maxRollDeg < 14, `Active ESC must keep peak body roll composed (<14 deg, got ${maxRollDeg.toFixed(1)} deg)`);
    assert.ok(
      Math.abs(state.yawRate) < 0.35,
      `Active ESC must settle yaw rate smoothly after releasing steering (got ${state.yawRate.toFixed(3)} rad/s)`
    );
  } finally {
    setActivePlayground('desert_oasis');
  }
});

test('Trees and street lights collide solidly across Metro Horizon, Dubai Oasis, and highways', () => {
  try {
    // 1. Metro Horizon: every palm tree and street light is registered in STATIC_OBSTACLES
    setActivePlayground('metro_city');
    const tuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning };

    const samplePalm = CITY_PALM_TREES[0];
    const palmObs = STATIC_OBSTACLES.find((o) => o.id === samplePalm.id);
    assert.ok(palmObs && palmObs.kind === 'palm', 'Metro Horizon palm tree must have a palm obstacle collider');

    const sampleLamp = CITY_STREET_LAMPS[0];
    const lampObs = STATIC_OBSTACLES.find((o) => o.id === sampleLamp.id);
    assert.ok(lampObs && lampObs.kind === 'pillar', 'Metro Horizon street light must have a pillar obstacle collider');

    // Driving directly into a Metro Horizon palm tree collides solidly with wood impact & blocks pass-through
    const palmCar = createVehicleState('land_cruiser', tuning, palmObs.x, palmObs.z + 4.5, 0);
    palmCar.vz = -16;
    let palmHit = false;
    let palmMat: string | null = null;
    for (let i = 0; i < 45; i++) {
      const ev = stepVehiclePhysics(palmCar, 'land_cruiser', tuning, { ...IDLE_INPUT, throttle: 1 }, DT);
      if (ev.impactSeverity > 0) {
        palmHit = true;
        palmMat = ev.impactMaterial;
        break;
      }
    }
    assert.equal(palmHit, true, 'Driving into a Metro Horizon palm tree must register a solid collision');
    assert.equal(palmMat, 'wood', 'Palm tree collision must report wood material');
    assert.ok(palmCar.damage.overall < 100, 'Palm collision must damage vehicle');
    assert.ok(
      Math.hypot(palmCar.x - palmObs.x, palmCar.z - palmObs.z) >= palmObs.radius + 0.5,
      'Car must not pass through palm trunk center'
    );

    // Driving directly into a Metro Horizon street light collides solidly with metal impact & blocks pass-through
    const lampCar = createVehicleState('land_cruiser', tuning, lampObs.x, lampObs.z + 4.5, 0);
    lampCar.vz = -16;
    let lampHit = false;
    let lampMat: string | null = null;
    for (let i = 0; i < 45; i++) {
      const ev = stepVehiclePhysics(lampCar, 'land_cruiser', tuning, { ...IDLE_INPUT, throttle: 1 }, DT);
      if (ev.impactSeverity > 0) {
        lampHit = true;
        lampMat = ev.impactMaterial;
        break;
      }
    }
    assert.equal(lampHit, true, 'Driving into a Metro Horizon street light must register a solid collision');
    assert.equal(lampMat, 'metal', 'Street light collision must report metal material');
    assert.ok(lampCar.damage.overall < 100, 'Street light collision must damage vehicle');
    assert.ok(
      Math.hypot(lampCar.x - lampObs.x, lampCar.z - lampObs.z) >= lampObs.radius + 0.5,
      'Car must not pass through street light pole'
    );

    // 2. Dubai Oasis: oasis palm tree & highway streetlamp collide solidly
    setActivePlayground('desert_oasis');
    const oasisPalm = STATIC_OBSTACLES.find((o) => o.kind === 'palm');
    assert.ok(oasisPalm, 'Dubai Oasis must have solid palm tree colliders');
    const oasisCar = createVehicleState('land_cruiser', tuning, oasisPalm.x, oasisPalm.z + 4.6, 0);
    oasisCar.vz = -16;
    let oasisHit = false;
    let oasisMat: string | null = null;
    for (let i = 0; i < 45; i++) {
      const ev = stepVehiclePhysics(oasisCar, 'land_cruiser', tuning, { ...IDLE_INPUT, throttle: 1 }, DT);
      if (ev.impactSeverity > 0) {
        oasisHit = true;
        oasisMat = ev.impactMaterial;
        break;
      }
    }
    assert.equal(oasisHit, true, 'Oasis palm tree must block vehicle pass-through');
    assert.equal(oasisMat, 'wood', 'Oasis palm tree must report wood material');

    // 3. Pure Highway: solar streetlamp poles have solid metal colliders
    setActivePlayground('pure_highway');
    const expectedHwyLamps = computeHighwayLampPlacements('pure_highway');
    assert.ok(expectedHwyLamps.length > 0);
    const hwyLampObs = STATIC_OBSTACLES.find((o) => o.id === 'hwy_lamp_pure_highway_0');
    assert.ok(hwyLampObs && hwyLampObs.kind === 'pillar', 'Pure Highway streetlamp must exist as pillar collider');

    const hwyCar = createVehicleState('land_cruiser', tuning, hwyLampObs.x, hwyLampObs.z + 4.5, 0);
    hwyCar.vz = -16;
    let hwyLampHit = false;
    let hwyLampMat: string | null = null;
    for (let i = 0; i < 45; i++) {
      const ev = stepVehiclePhysics(hwyCar, 'land_cruiser', tuning, { ...IDLE_INPUT, throttle: 1 }, DT);
      if (ev.impactSeverity > 0) {
        hwyLampHit = true;
        hwyLampMat = ev.impactMaterial;
        break;
      }
    }
    assert.equal(hwyLampHit, true, 'Touching a highway street light must trigger a solid collision');
    assert.equal(hwyLampMat, 'metal', 'Highway street light must report metal material');
  } finally {
    setActivePlayground('desert_oasis');
  }
});

