import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLocationDamage,
  computeMechanicalDamageEffects,
  createHealthyDamageState,
  stepDamageThermals,
} from './damage';
import {
  PHYSICS_FIXED_DT,
  applyCollisionDamage,
  calculateDriveSpecs,
  createVehicleState,
  repairVehicle,
  resolveVehicleToVehicleCollision,
  stepVehiclePhysics,
} from './physics';
import { REPAIR_BAY, STATIC_OBSTACLES, terrainHeightFast } from './terrain';
import { VEHICLE_SPECS, type InputState, type VehicleId } from './types';

const IDLE: InputState = {
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  boost: false,
};

function stepSec(
  state: ReturnType<typeof createVehicleState>,
  vehicleId: VehicleId,
  tuning: (typeof VEHICLE_SPECS)[VehicleId]['defaultTuning'],
  input: InputState,
  seconds: number
) {
  const n = Math.round(seconds / PHYSICS_FIXED_DT);
  let last = stepVehiclePhysics(state, vehicleId, tuning, input, PHYSICS_FIXED_DT);
  for (let i = 1; i < n; i++) {
    last = stepVehiclePhysics(state, vehicleId, tuning, input, PHYSICS_FIXED_DT);
  }
  return last;
}

test('Location-dependent collision rules isolate front, rear, left, right, and single-wheel impacts accurately', () => {
  // 1. Offset Front-Left collision hits front components & biases left headlight/FL wheel over right
  const frontDmg = createHealthyDamageState();
  const frontRes = applyLocationDamage(frontDmg, {
    zone: 'front',
    impactSpeedMs: 14,
    material: 'rock',
    localPoint: { x: -0.78, y: 0.62, z: -2.3 },
    halfWidth: 0.99,
    halfLength: 2.49,
    bodyHeight: 1.68,
  });
  assert.ok(frontRes.severity > 0.5);
  assert.ok(frontRes.affectedLabels.length > 0);
  assert.ok(frontDmg.components.frontBumper < 75, 'Front hit must damage front bumper');
  assert.ok(frontDmg.components.hood < 85, 'Front hit must damage hood');
  assert.ok(frontDmg.components.radiator < 85, 'Front hit must damage radiator');
  assert.ok(frontDmg.components.engine < 90, 'Front hit must damage engine');
  assert.ok(frontDmg.components.windshield < 95, 'High-speed front hit must crack windshield');
  assert.ok(
    frontDmg.components.leftHeadlight < frontDmg.components.rightHeadlight,
    `Front-left offset hit must damage left headlight (${frontDmg.components.leftHeadlight.toFixed(1)}) more than right (${frontDmg.components.rightHeadlight.toFixed(1)})`
  );
  assert.ok(
    frontDmg.components.wheels[0] < frontDmg.components.wheels[1],
    'Front-left offset hit must transfer more shock to FL wheel than FR wheel'
  );
  assert.equal(frontDmg.components.rearBumper, 100, 'Front hit must NOT damage rear bumper');
  assert.equal(frontDmg.components.leftDoor, 100, 'Direct front hit must NOT damage doors');
  assert.equal(frontDmg.components.rightDoor, 100, 'Direct front hit must NOT damage doors');

  // 2. Rear collision hits rear bumper, rear wheels/suspension & transmission while sparing front
  const rearDmg = createHealthyDamageState();
  applyLocationDamage(rearDmg, {
    zone: 'rear',
    impactSpeedMs: 13,
    material: 'rock',
    localPoint: { x: 0.1, y: 0.5, z: 2.4 },
  });
  assert.ok(rearDmg.components.rearBumper < 75, 'Rear hit must damage rear bumper');
  assert.ok(rearDmg.components.wheels[2] < 95 && rearDmg.components.wheels[3] < 95);
  assert.ok(rearDmg.components.suspension[2] < 95 && rearDmg.components.suspension[3] < 95);
  assert.ok(rearDmg.components.transmission < 96, 'Rear shock must stress transmission/driveshaft');
  assert.equal(rearDmg.components.frontBumper, 100, 'Rear hit must spare front bumper');
  assert.equal(rearDmg.components.radiator, 100, 'Rear hit must spare radiator');
  assert.equal(rearDmg.components.windshield, 100, 'Rear hit must spare windshield');

  // 3. Left-side collision hits Left Door, FL/RL wheels & suspension while sparing Right side completely
  const leftDmg = createHealthyDamageState();
  applyLocationDamage(leftDmg, {
    zone: 'left',
    impactSpeedMs: 12,
    material: 'vehicle',
    localPoint: { x: -0.95, y: 0.6, z: -0.2 },
  });
  assert.ok(leftDmg.components.leftDoor < 80, 'Left impact must damage left door');
  assert.equal(leftDmg.components.rightDoor, 100, 'Left impact must spare right door');
  assert.ok(leftDmg.components.wheels[0] < 95 && leftDmg.components.wheels[2] < 95);
  assert.equal(leftDmg.components.wheels[1], 100, 'Left impact must spare FR wheel');
  assert.equal(leftDmg.components.wheels[3], 100, 'Left impact must spare RR wheel');

  // 4. Right-side collision mirrors strictly to the right side
  const rightDmg = createHealthyDamageState();
  applyLocationDamage(rightDmg, {
    zone: 'right',
    impactSpeedMs: 12,
    material: 'vehicle',
    localPoint: { x: 0.95, y: 0.6, z: 0.2 },
  });
  assert.ok(rightDmg.components.rightDoor < 80, 'Right impact must damage right door');
  assert.equal(rightDmg.components.leftDoor, 100, 'Right impact must spare left door');
  assert.equal(rightDmg.components.wheels[0], 100, 'Right impact must spare FL wheel');
  assert.equal(rightDmg.components.wheels[2], 100, 'Right impact must spare RL wheel');

  // 5. Direct single-wheel impact (FR = index 1) targets FR tire, FR suspension & brakes only
  const wheelDmg = createHealthyDamageState();
  applyLocationDamage(wheelDmg, {
    zone: 'right',
    impactSpeedMs: 11,
    material: 'rock',
    wheelIndex: 1,
  });
  assert.ok(wheelDmg.components.wheels[1] < 80, 'Direct FR wheel hit must damage FR tire/rim');
  assert.ok(wheelDmg.components.suspension[1] < 82, 'Direct FR wheel hit must damage FR suspension');
  assert.ok(wheelDmg.components.brakes < 96, 'Direct wheel strike must degrade brakes');
  assert.equal(wheelDmg.components.wheels[0], 100);
  assert.equal(wheelDmg.components.wheels[2], 100);
  assert.equal(wheelDmg.components.wheels[3], 100);
});

test('Damage scales monotonically with impact speed, collision impulse, and surface material hardness', () => {
  const light = createHealthyDamageState();
  const heavy = createHealthyDamageState();
  applyLocationDamage(light, { zone: 'front', impactSpeedMs: 6, material: 'rock' });
  applyLocationDamage(heavy, { zone: 'front', impactSpeedMs: 16, material: 'rock' });
  assert.ok(
    heavy.overall < light.overall - 10,
    `Heavy impact (${heavy.overall}%) must cause far more overall damage than light impact (${light.overall}%)`
  );
  assert.ok(
    heavy.components.frontBumper < light.components.frontBumper - 25,
    `Heavy impact front bumper (${heavy.components.frontBumper.toFixed(1)}%) must crush much harder than light impact (${light.components.frontBumper.toFixed(1)}%)`
  );

  // Higher collision impulse at equal speed scales damage monotonically
  const lowImp = createHealthyDamageState();
  const highImp = createHealthyDamageState();
  applyLocationDamage(lowImp, { zone: 'front', impactSpeedMs: 10, impulseNs: 18000, material: 'rock' });
  applyLocationDamage(highImp, { zone: 'front', impactSpeedMs: 10, impulseNs: 42000, material: 'rock' });
  assert.ok(
    highImp.components.frontBumper < lowImp.components.frontBumper - 10,
    'Higher physical collision impulse must inflict strictly greater component damage'
  );

  // Material hierarchy: steel pylon ('metal') > wooden barrier ('wood') at equal speed & impulse
  const metalHit = createHealthyDamageState();
  const woodHit = createHealthyDamageState();
  applyLocationDamage(metalHit, {
    zone: 'front',
    impactSpeedMs: 11,
    impulseNs: 28000,
    material: 'metal',
  });
  applyLocationDamage(woodHit, {
    zone: 'front',
    impactSpeedMs: 11,
    impulseNs: 28000,
    material: 'wood',
  });
  assert.ok(
    metalHit.components.frontBumper < woodHit.components.frontBumper - 8,
    `Steel metal pylon (${metalHit.components.frontBumper.toFixed(1)}%) must damage bumper more than wood (${woodHit.components.frontBumper.toFixed(1)}%)`
  );
  assert.ok(
    metalHit.components.radiator < woodHit.components.radiator - 10,
    'Metal pylon must penetrate deeper into radiator than breakable wooden barrier'
  );

  // Visual dent & scratch accumulation track impact severity
  assert.ok(heavy.dentMap.front > light.dentMap.front);
  assert.ok(heavy.scratchLevel > light.scratchLevel);
});

test('Mechanical damage causes radiator overheating, engine power loss, brake fade, transmission slip, and suspension/tire degradation', () => {
  const tuning = { ...VEHICLE_SPECS.land_cruiser.defaultTuning };

  // 1. Radiator damage -> overheating (>108°C) -> additional engine power derate & boiling wear
  const hotDmg = createHealthyDamageState();
  hotDmg.components.radiator = 18;
  const coolPowerBefore = calculateDriveSpecs('land_cruiser', tuning, hotDmg).enginePowerMult;
  for (let i = 0; i < 900; i++) {
    stepDamageThermals(hotDmg, 1 / 30, 1.0, 0.85, 8, 16);
  }
  assert.equal(hotDmg.overheating, true, `Ruptured radiator under load must overheat (temp=${hotDmg.coolantTempC.toFixed(1)}°C)`);
  assert.ok(hotDmg.coolantTempC >= 115, `Expected boiling coolant >= 115°C, got ${hotDmg.coolantTempC.toFixed(1)}°C`);
  const hotPowerAfter = calculateDriveSpecs('land_cruiser', tuning, hotDmg).enginePowerMult;
  assert.ok(
    hotPowerAfter < coolPowerBefore * 0.82,
    `Overheating must thermally derate engine output (${hotPowerAfter.toFixed(3)} vs ${coolPowerBefore.toFixed(3)})`
  );
  assert.ok(hotDmg.components.engine < 99.5, 'Sustained boiling (>122°C) must wear engine block');

  // 2. Brake degradation -> significantly longer stopping distance / higher residual speed
  const healthyBrk = createVehicleState('land_cruiser', tuning, 0, 8, 0);
  const fadedBrk = createVehicleState('land_cruiser', tuning, 0, 8, 0);
  fadedBrk.damage.components.brakes = 10;
  stepSec(healthyBrk, 'land_cruiser', tuning, { ...IDLE, throttle: 1 }, 2.0);
  stepSec(fadedBrk, 'land_cruiser', tuning, { ...IDLE, throttle: 1 }, 2.0);
  // Match exact initial braking speed
  fadedBrk.vx = healthyBrk.vx;
  fadedBrk.vz = healthyBrk.vz;
  stepSec(healthyBrk, 'land_cruiser', tuning, { ...IDLE, brake: 1 }, 0.85);
  stepSec(fadedBrk, 'land_cruiser', tuning, { ...IDLE, brake: 1 }, 0.85);
  assert.ok(
    fadedBrk.forwardSpeed > healthyBrk.forwardSpeed + 2.0,
    `Degraded brakes (${fadedBrk.forwardSpeed.toFixed(2)} m/s) must decelerate weaker than healthy brakes (${healthyBrk.forwardSpeed.toFixed(2)} m/s)`
  );

  // 3. Transmission damage -> clutch slip, slower shift cooldown & reduced drive torque
  const transDmg = createHealthyDamageState();
  transDmg.components.transmission = 18;
  stepDamageThermals(transDmg, 0.1, 1.0, 0.7, 10, 12);
  const transEff = computeMechanicalDamageEffects(transDmg, 1.0);
  assert.ok(transDmg.transmissionSlip > 0.65, 'Severely damaged transmission must register high slip');
  assert.ok(transEff.shiftCooldownMult > 2.2, 'Damaged transmission must delay gear shifts');
  assert.ok(transEff.transmissionTorqueMult < 0.78, 'Slipping transmission must lose delivered drive torque');

  // 4. Asymmetric FL wheel & suspension damage -> lower FL grip, lower FL damping, corner sag & steering pull
  const cornerDmg = createHealthyDamageState();
  cornerDmg.components.wheels[0] = 15;
  cornerDmg.components.suspension[0] = 15;
  const cornerEff = computeMechanicalDamageEffects(cornerDmg, 0);
  assert.ok(cornerEff.wheelGripFactor[0] < 0.6 && cornerEff.wheelGripFactor[1] === 1);
  assert.ok(cornerEff.suspDamperFactor[0] < 0.45 && cornerEff.suspDamperFactor[1] === 1);
  assert.ok(cornerEff.suspSagM[0] > 0.06 && cornerEff.suspSagM[1] === 0);
  assert.ok(cornerEff.steerPullRad > 0.04, 'Damaged front-left corner must pull steering left');
});

test('End-to-end collisions from rocks, terrain, rally gates, and AI opponents all trigger location-accurate damage and Repair Bay restores 100%', () => {
  const tuning = { ...VEHICLE_SPECS.nissan_patrol.defaultTuning };

  // A. ROCK COLLISION (trail_stone_0)
  const rock = STATIC_OBSTACLES.find((o) => o.id === 'trail_stone_0')!;
  const rockCar = createVehicleState('nissan_patrol', tuning, rock.x, rock.z + rock.radius + 2.8, 0);
  rockCar.vz = -18;
  let rockHit = false;
  for (let i = 0; i < 45; i++) {
    const ev = stepVehiclePhysics(rockCar, 'nissan_patrol', tuning, { ...IDLE, throttle: 1 }, PHYSICS_FIXED_DT);
    if (ev.impactSeverity > 0) {
      rockHit = true;
      assert.equal(ev.impactMaterial, 'rock');
      assert.ok(ev.damagedComponents.length > 0);
      break;
    }
  }
  assert.equal(rockHit, true, 'Rock impact must register');
  assert.ok(rockCar.damage.components.frontBumper < 90, 'Frontal rock hit must damage front bumper');
  assert.equal(rockCar.damage.components.rearBumper, 100, 'Frontal rock hit must leave rear bumper intact');

  // B. TERRAIN COLLISION (hard dune landing + rollover roof hit)
  const jumpCar = createVehicleState('nissan_patrol', tuning, 0, 14, 0);
  jumpCar.y = terrainHeightFast(0, 14) + 7.5;
  jumpCar.vy = -12.5;
  stepSec(jumpCar, 'nissan_patrol', tuning, IDLE, 1.4);
  assert.ok(jumpCar.damage.suspension < 92, `Hard terrain landing must damage suspension (${jumpCar.damage.suspension.toFixed(1)}%)`);
  assert.ok(jumpCar.damage.components.transmission < 98, 'Hard dune landing must shock transmission');

  // C. RALLY GATE PYLON COLLISION (metal steel pylon)
  const gatePylon = STATIC_OBSTACLES.find((o) => o.id === 'gate_0_pylon_left')!;
  const gateCar = createVehicleState('land_cruiser', VEHICLE_SPECS.land_cruiser.defaultTuning, gatePylon.x, gatePylon.z + 3.6, 0);
  gateCar.vz = -17;
  let gateHit = false;
  for (let i = 0; i < 45; i++) {
    const ev = stepVehiclePhysics(gateCar, 'land_cruiser', VEHICLE_SPECS.land_cruiser.defaultTuning, { ...IDLE, throttle: 1 }, PHYSICS_FIXED_DT);
    if (ev.impactSeverity > 0) {
      gateHit = true;
      assert.equal(ev.impactMaterial, 'metal');
      break;
    }
  }
  assert.equal(gateHit, true, 'Gate pylon hit must register');
  assert.ok(gateCar.damage.components.radiator < 90, 'Steel gate pylon hit must damage radiator');
  assert.ok(gateCar.damage.components.headlights < 90, 'Steel gate pylon hit must damage headlights');

  // D. AI OPPONENT CAR-TO-CAR SIDE COLLISION
  const playerCar = createVehicleState('land_cruiser', VEHICLE_SPECS.land_cruiser.defaultTuning, 0, 0, 0);
  const aiCar = createVehicleState('nissan_patrol', VEHICLE_SPECS.nissan_patrol.defaultTuning, 1.45, 0, 0);
  playerCar.vx = 11;
  aiCar.vx = -11;
  const vsCol = resolveVehicleToVehicleCollision(playerCar, aiCar, 'land_cruiser', 'nissan_patrol');
  assert.equal(vsCol.collided, true);
  assert.equal(vsCol.playerZone, 'right', 'Rival colliding from +X must impact player right flank');
  assert.ok(playerCar.damage.components.rightDoor < 88, 'Right-side AI collision must damage player right door');
  assert.equal(playerCar.damage.components.leftDoor, 100, 'Right-side AI collision must spare player left door');
  assert.ok(aiCar.damage.components.leftDoor < 94, 'AI rival must take matching left-door impact damage');

  // E. BEDOUIN CAMP REPAIR BAY & MANUAL REPAIR RESTORE ALL 12 COMPONENTS & THERMALS TO 100%
  gateCar.damage.coolantTempC = 124;
  gateCar.damage.overheating = true;
  gateCar.x = REPAIR_BAY.x;
  gateCar.z = REPAIR_BAY.z;
  gateCar.vx = 0;
  gateCar.vz = 0;
  const repEv = stepVehiclePhysics(gateCar, 'land_cruiser', VEHICLE_SPECS.land_cruiser.defaultTuning, IDLE, PHYSICS_FIXED_DT);
  assert.equal(repEv.repaired, true, 'Bedouin Camp Repair Bay must automatically trigger repair');
  assert.equal(gateCar.damage.overall, 100);
  assert.equal(gateCar.damage.components.frontBumper, 100);
  assert.equal(gateCar.damage.components.radiator, 100);
  assert.equal(gateCar.damage.components.windshield, 100);
  assert.equal(gateCar.damage.components.transmission, 100);
  assert.equal(gateCar.damage.components.brakes, 100);
  assert.equal(gateCar.damage.overheating, false);
  assert.ok(gateCar.damage.coolantTempC <= 90);
  assert.equal(gateCar.damage.scratchLevel, 0);
  assert.equal(gateCar.damage.dentMap.front, 0);

  // Also test manual repairVehicle() directly
  applyCollisionDamage(playerCar, 'front', 15, 'rock');
  assert.ok(playerCar.damage.overall < 100);
  repairVehicle(playerCar);
  assert.equal(playerCar.damage.overall, 100);
  assert.equal(playerCar.damage.components.frontBumper, 100);
  assert.equal(playerCar.damage.components.leftHeadlight, 100);
});
