import type { DamageState, ImpactMaterial } from './types';

// ============================================================================
// Location-Dependent 12-Component Real-Time Off-Road Vehicle Damage Solver
// Pure deterministic math (zero DOM / Three.js dependencies -> node:test ready)
// ============================================================================

export type ImpactZone = 'front' | 'rear' | 'left' | 'right' | 'bottom';

export interface CollisionImpactInput {
  /** Vehicle-zone fallback ('front' | 'rear' | 'left' | 'right' | 'bottom') */
  zone: ImpactZone;
  /** Closing speed along collision normal (m/s) */
  impactSpeedMs: number;
  /** Physical collision impulse (N*s = mass * deltaV). If omitted, derived from speed * reference mass */
  impulseNs?: number;
  /** Vehicle mass in kg (used to normalize impulse across SUVs, Bus & Dakar Truck) */
  vehicleMassKg?: number;
  /** Impact surface material governing penetration & scratch vs blunt shock */
  material: ImpactMaterial;
  /** Impact point in vehicle-local frame: x (+right/-left), y (+up from sill), z (-front/+rear) */
  localPoint?: { x: number; y: number; z: number };
  /** Vehicle half-extents for normalizing local impact coordinates */
  halfWidth?: number;
  halfLength?: number;
  bodyHeight?: number;
  /** Explicit wheel corner hit (0=FL, 1=FR, 2=RL, 3=RR) for curb/boulder/bottom-out wheel strikes */
  wheelIndex?: 0 | 1 | 2 | 3;
}

export interface DamageApplicationResult {
  severity: number; // 0..1 normalized severity
  overallDrop: number;
  affectedLabels: string[]; // Top impacted component labels for real-time HUD alert
}

export interface MechanicalDamageEffects {
  enginePowerFactor: number; // 0.25..1.0 (engine health + overheating derate)
  brakeEffectiveness: number; // 0.32..1.0 (brakes health)
  brakePullBias: number; // -1..+1 lateral brake pull from asymmetric front damage
  steerPullRad: number; // Static steering pull from damaged front wheel/suspension
  wheelGripFactor: [number, number, number, number]; // Per-wheel grip multiplier
  wheelDragAdd: [number, number, number, number]; // Per-wheel extra rolling resistance (flat/bent wheel)
  suspSpringFactor: [number, number, number, number]; // Per-corner spring stiffness multiplier
  suspDamperFactor: [number, number, number, number]; // Per-corner shock damping multiplier (instability)
  suspSagM: [number, number, number, number]; // Per-corner physical sag/droop (m)
  shiftCooldownMult: number; // 1.0..3.2x slower gear changes when transmission damaged
  transmissionTorqueMult: number; // 0.45..1.0 clutch/gear slip torque loss
  transmissionShiftJitterRpm: number; // Erratic upshift/downshift RPM variance
}

const REFERENCE_MASS_KG = 2580;

/**
 * Material hardness & structural penetration multipliers:
 * Steel gate pylons and boulders bite sharply into body panels/radiators/wheels;
 * wooden barriers mostly scuff paint, bumpers, and headlights.
 */
export const MATERIAL_DAMAGE_PROFILE: Record<
  ImpactMaterial,
  {
    structuralMult: number;
    mechanicalMult: number;
    scratchMult: number;
    glassLightMult: number;
  }
> = {
  metal: { structuralMult: 1.32, mechanicalMult: 1.24, scratchMult: 1.35, glassLightMult: 1.35 },
  rock: { structuralMult: 1.2, mechanicalMult: 1.28, scratchMult: 1.25, glassLightMult: 1.15 },
  vehicle: { structuralMult: 1.06, mechanicalMult: 0.94, scratchMult: 1.15, glassLightMult: 1.1 },
  ground: { structuralMult: 0.95, mechanicalMult: 1.18, scratchMult: 0.85, glassLightMult: 1.0 },
  wood: { structuralMult: 0.72, mechanicalMult: 0.55, scratchMult: 0.9, glassLightMult: 0.95 },
};

/**
 * Intrinsic component vulnerability multipliers (glass/lights/radiator are fragile;
 * heavy chassis bumpers & transmission housings absorb more abuse).
 */
export const COMPONENT_VULNERABILITY = {
  frontBumper: 1.22,
  rearBumper: 1.18,
  doors: 1.12,
  hood: 0.96,
  windshield: 1.32,
  headlights: 1.52,
  wheels: 1.08,
  suspension: 1.04,
  engine: 0.84,
  transmission: 0.78,
  radiator: 1.26,
  brakes: 0.92,
} as const;

export function createHealthyDamageState(): DamageState {
  return {
    front: 100,
    rear: 100,
    left: 100,
    right: 100,
    engine: 100,
    suspension: 100,
    tires: 100,
    overall: 100,
    components: {
      frontBumper: 100,
      rearBumper: 100,
      doors: 100,
      leftDoor: 100,
      rightDoor: 100,
      hood: 100,
      windshield: 100,
      headlights: 100,
      leftHeadlight: 100,
      rightHeadlight: 100,
      wheels: [100, 100, 100, 100],
      suspension: [100, 100, 100, 100],
      engine: 100,
      transmission: 100,
      radiator: 100,
      brakes: 100,
    },
    coolantTempC: 88,
    overheating: false,
    transmissionSlip: 0,
    scratchLevel: 0,
    dentMap: {
      front: 0,
      rear: 0,
      left: 0,
      right: 0,
      hood: 0,
    },
  };
}

export function cloneDamageState(src: DamageState, round = false): DamageState {
  const fmt = (v: number) => (round ? Math.round(v) : v);
  const c = src.components;
  return {
    front: fmt(src.front),
    rear: fmt(src.rear),
    left: fmt(src.left),
    right: fmt(src.right),
    engine: fmt(src.engine),
    suspension: fmt(src.suspension),
    tires: fmt(src.tires),
    overall: fmt(src.overall),
    components: {
      frontBumper: fmt(c.frontBumper),
      rearBumper: fmt(c.rearBumper),
      doors: fmt(c.doors),
      leftDoor: fmt(c.leftDoor),
      rightDoor: fmt(c.rightDoor),
      hood: fmt(c.hood),
      windshield: fmt(c.windshield),
      headlights: fmt(c.headlights),
      leftHeadlight: fmt(c.leftHeadlight),
      rightHeadlight: fmt(c.rightHeadlight),
      wheels: [fmt(c.wheels[0]), fmt(c.wheels[1]), fmt(c.wheels[2]), fmt(c.wheels[3])],
      suspension: [
        fmt(c.suspension[0]),
        fmt(c.suspension[1]),
        fmt(c.suspension[2]),
        fmt(c.suspension[3]),
      ],
      engine: fmt(c.engine),
      transmission: fmt(c.transmission),
      radiator: fmt(c.radiator),
      brakes: fmt(c.brakes),
    },
    coolantTempC: round ? Math.round(src.coolantTempC) : src.coolantTempC,
    overheating: src.overheating,
    transmissionSlip: Number(src.transmissionSlip.toFixed(2)),
    scratchLevel: Number(src.scratchLevel.toFixed(3)),
    dentMap: { ...src.dentMap },
  };
}

function clamp100(v: number): number {
  return Math.max(0, Math.min(100, v));
}

/**
 * Recomputes all summary zone healths, overall integrity, and localized dent intensities
 * directly from the 12 individual components so HUD & legacy fields stay 100% consistent.
 */
export function syncAggregateDamage(d: DamageState): void {
  const c = d.components;
  c.frontBumper = clamp100(c.frontBumper);
  c.rearBumper = clamp100(c.rearBumper);
  c.leftDoor = clamp100(c.leftDoor);
  c.rightDoor = clamp100(c.rightDoor);
  c.doors = (c.leftDoor + c.rightDoor) * 0.5;
  c.hood = clamp100(c.hood);
  c.windshield = clamp100(c.windshield);
  c.leftHeadlight = clamp100(c.leftHeadlight);
  c.rightHeadlight = clamp100(c.rightHeadlight);
  c.headlights = (c.leftHeadlight + c.rightHeadlight) * 0.5;
  for (let i = 0; i < 4; i++) {
    c.wheels[i] = clamp100(c.wheels[i]);
    c.suspension[i] = clamp100(c.suspension[i]);
  }
  c.engine = clamp100(c.engine);
  c.transmission = clamp100(c.transmission);
  c.radiator = clamp100(c.radiator);
  c.brakes = clamp100(c.brakes);

  const avgWheels = (c.wheels[0] + c.wheels[1] + c.wheels[2] + c.wheels[3]) * 0.25;
  const avgSusp = (c.suspension[0] + c.suspension[1] + c.suspension[2] + c.suspension[3]) * 0.25;

  // Legacy 4-zone + 3-subsystem summaries derived from exact component healths
  d.front = c.frontBumper * 0.48 + c.hood * 0.28 + c.headlights * 0.14 + c.radiator * 0.1;
  d.rear = c.rearBumper;
  d.left = c.leftDoor * 0.65 + ((c.wheels[0] + c.wheels[2]) * 0.5) * 0.35;
  d.right = c.rightDoor * 0.65 + ((c.wheels[1] + c.wheels[3]) * 0.5) * 0.35;
  d.engine = c.engine;
  d.suspension = avgSusp;
  d.tires = avgWheels;

  const bodyAvg =
    c.frontBumper * 0.22 +
    c.rearBumper * 0.16 +
    c.doors * 0.22 +
    c.hood * 0.16 +
    c.windshield * 0.12 +
    c.headlights * 0.12;
  const mechAvg =
    c.engine * 0.26 +
    c.transmission * 0.16 +
    c.radiator * 0.14 +
    c.brakes * 0.14 +
    avgSusp * 0.16 +
    avgWheels * 0.14;

  // Overall integrity drops to 0 if the engine is completely destroyed or average integrity depletes
  const rawOverall = bodyAvg * 0.42 + mechAvg * 0.58;
  d.overall =
    c.engine <= 0
      ? 0
      : Math.max(0, Math.min(100, Math.round(rawOverall)));

  // Visual dent deformation intensities (0..1) per panel region
  d.dentMap.front = Math.min(1, (100 - c.frontBumper) / 100);
  d.dentMap.rear = Math.min(1, (100 - c.rearBumper) / 100);
  d.dentMap.left = Math.min(1, (100 - c.leftDoor) / 100);
  d.dentMap.right = Math.min(1, (100 - c.rightDoor) / 100);
  d.dentMap.hood = Math.min(1, (100 - c.hood) / 100);
}

/**
 * Applies physical, location-dependent damage across the 12 vehicle components using
 * collision impulse, impact point, surface material, and component vulnerability.
 */
export function applyLocationDamage(
  d: DamageState,
  input: CollisionImpactInput
): DamageApplicationResult {
  const speedMs = Math.max(0, input.impactSpeedMs);
  if (speedMs < 2.2) {
    return { severity: 0, overallDrop: 0, affectedLabels: [] };
  }

  const prevOverall = d.overall;
  const massKg = input.vehicleMassKg ?? REFERENCE_MASS_KG;
  const impulseNs = input.impulseNs ?? massKg * speedMs;
  // Normalize physical impulse relative to a standard 2580kg SUV impact; heavier trucks resist light knocks slightly better
  const effectiveSpeedFromImpulse = impulseNs / Math.max(1400, massKg * 0.92 + REFERENCE_MASS_KG * 0.08);
  const blendedSpeed = speedMs * 0.55 + effectiveSpeedFromImpulse * 0.45;
  const severity = Math.min(1, Math.max(0, (blendedSpeed - 2.2) / 17.5));
  if (severity <= 0.001) {
    return { severity: 0, overallDrop: 0, affectedLabels: [] };
  }

  const mat = MATERIAL_DAMAGE_PROFILE[input.material];
  const baseDamage = severity * 35;

  const halfW = Math.max(0.6, input.halfWidth ?? 0.99);
  const halfL = Math.max(1.5, input.halfLength ?? 2.49);
  const bodyH = Math.max(1.2, input.bodyHeight ?? 1.68);

  // Normalized impact coordinates: nx in [-1..+1] (L..R), nz in [-1..+1] (Front..Rear), ny in [0..1.2]
  const rawPt = input.localPoint;
  const nx = rawPt
    ? Math.max(-1, Math.min(1, rawPt.x / halfW))
    : input.zone === 'left'
      ? -1
      : input.zone === 'right'
        ? 1
        : 0;
  const nz = rawPt
    ? Math.max(-1, Math.min(1, rawPt.z / halfL))
    : input.zone === 'front'
      ? -1
      : input.zone === 'rear'
        ? 1
        : 0;
  const ny = rawPt ? Math.max(0, Math.min(1.4, rawPt.y / bodyH)) : input.zone === 'bottom' ? 0.05 : 0.42;

  const c = d.components;
  const hits: { label: string; amount: number }[] = [];
  const deal = (label: string, current: number, amt: number): number => {
    if (amt <= 0.05) return current;
    hits.push({ label, amount: amt });
    return Math.max(0, current - amt);
  };

  // Accumulate surface scratches & desert scuff marks on any exterior impact
  d.scratchLevel = Math.min(1, d.scratchLevel + severity * 0.28 * mat.scratchMult);

  // 1. Direct single-wheel impact (curb/boulder wheel strike or hard corner bottom-out)
  if (input.wheelIndex !== undefined) {
    const wi = input.wheelIndex;
    const cornerLabel = ['FL', 'FR', 'RL', 'RR'][wi];
    c.wheels[wi] = deal(
      `${cornerLabel} Wheel`,
      c.wheels[wi],
      baseDamage * 1.18 * mat.mechanicalMult * COMPONENT_VULNERABILITY.wheels
    );
    c.suspension[wi] = deal(
      `${cornerLabel} Suspension`,
      c.suspension[wi],
      baseDamage * 1.05 * mat.mechanicalMult * COMPONENT_VULNERABILITY.suspension
    );
    c.brakes = deal(
      'Brakes',
      c.brakes,
      baseDamage * 0.42 * mat.mechanicalMult * COMPONENT_VULNERABILITY.brakes
    );
    if (severity > 0.45) {
      c.transmission = deal(
        'Transmission',
        c.transmission,
        baseDamage * 0.22 * mat.mechanicalMult * COMPONENT_VULNERABILITY.transmission
      );
    }
  } else if (input.zone === 'front') {
    // FRONT COLLISION: Front Bumper absorbs primary impact; once crumpled (<65%), Radiator & Engine take more energy!
    const bumperShieldFactor = c.frontBumper < 65 ? 1.38 : 1.0;
    const leftBias = Math.max(0.18, Math.min(1.0, 0.5 - nx * 0.65));
    const rightBias = Math.max(0.18, Math.min(1.0, 0.5 + nx * 0.65));

    c.frontBumper = deal(
      'Front Bumper',
      c.frontBumper,
      baseDamage * 1.12 * mat.structuralMult * COMPONENT_VULNERABILITY.frontBumper
    );
    c.hood = deal(
      'Hood',
      c.hood,
      baseDamage * (0.68 + ny * 0.32) * mat.structuralMult * COMPONENT_VULNERABILITY.hood
    );
    c.leftHeadlight = deal(
      'Left Headlight',
      c.leftHeadlight,
      baseDamage * 0.92 * leftBias * mat.glassLightMult * COMPONENT_VULNERABILITY.headlights
    );
    c.rightHeadlight = deal(
      'Right Headlight',
      c.rightHeadlight,
      baseDamage * 0.92 * rightBias * mat.glassLightMult * COMPONENT_VULNERABILITY.headlights
    );
    c.radiator = deal(
      'Radiator',
      c.radiator,
      baseDamage * 0.82 * bumperShieldFactor * mat.mechanicalMult * COMPONENT_VULNERABILITY.radiator
    );
    c.engine = deal(
      'Engine',
      c.engine,
      baseDamage * 0.78 * bumperShieldFactor * mat.mechanicalMult * COMPONENT_VULNERABILITY.engine
    );

    // High-energy or tall impacts crack the front windshield & shock front transmission/brakes
    if (severity > 0.25 || ny > 0.55) {
      c.windshield = deal(
        'Windshield',
        c.windshield,
        baseDamage * (0.36 + ny * 0.45) * mat.glassLightMult * COMPONENT_VULNERABILITY.windshield
      );
    }
    if (severity > 0.35) {
      c.transmission = deal(
        'Transmission',
        c.transmission,
        baseDamage * 0.34 * mat.mechanicalMult * COMPONENT_VULNERABILITY.transmission
      );
    }

    // Offset front corner impacts also transfer shock into the impacted front wheel & suspension!
    c.wheels[0] = deal(
      'FL Wheel',
      c.wheels[0],
      baseDamage * 0.44 * leftBias * mat.mechanicalMult * COMPONENT_VULNERABILITY.wheels
    );
    c.wheels[1] = deal(
      'FR Wheel',
      c.wheels[1],
      baseDamage * 0.44 * rightBias * mat.mechanicalMult * COMPONENT_VULNERABILITY.wheels
    );
    c.suspension[0] = deal(
      'FL Suspension',
      c.suspension[0],
      baseDamage * 0.42 * leftBias * mat.mechanicalMult * COMPONENT_VULNERABILITY.suspension
    );
    c.suspension[1] = deal(
      'FR Suspension',
      c.suspension[1],
      baseDamage * 0.42 * rightBias * mat.mechanicalMult * COMPONENT_VULNERABILITY.suspension
    );
    c.brakes = deal(
      'Brakes',
      c.brakes,
      baseDamage * 0.26 * mat.mechanicalMult * COMPONENT_VULNERABILITY.brakes
    );
  } else if (input.zone === 'rear') {
    // REAR COLLISION: Primarily Rear Bumper, rear wheels/suspension, and rear driveshaft/transmission shock
    const leftBias = Math.max(0.2, Math.min(1.0, 0.5 - nx * 0.65));
    const rightBias = Math.max(0.2, Math.min(1.0, 0.5 + nx * 0.65));

    c.rearBumper = deal(
      'Rear Bumper',
      c.rearBumper,
      baseDamage * 1.16 * mat.structuralMult * COMPONENT_VULNERABILITY.rearBumper
    );
    c.wheels[2] = deal(
      'RL Wheel',
      c.wheels[2],
      baseDamage * 0.52 * leftBias * mat.mechanicalMult * COMPONENT_VULNERABILITY.wheels
    );
    c.wheels[3] = deal(
      'RR Wheel',
      c.wheels[3],
      baseDamage * 0.52 * rightBias * mat.mechanicalMult * COMPONENT_VULNERABILITY.wheels
    );
    c.suspension[2] = deal(
      'RL Suspension',
      c.suspension[2],
      baseDamage * 0.58 * leftBias * mat.mechanicalMult * COMPONENT_VULNERABILITY.suspension
    );
    c.suspension[3] = deal(
      'RR Suspension',
      c.suspension[3],
      baseDamage * 0.58 * rightBias * mat.mechanicalMult * COMPONENT_VULNERABILITY.suspension
    );
    c.transmission = deal(
      'Transmission',
      c.transmission,
      baseDamage * 0.44 * mat.mechanicalMult * COMPONENT_VULNERABILITY.transmission
    );
    c.brakes = deal(
      'Brakes',
      c.brakes,
      baseDamage * 0.28 * mat.mechanicalMult * COMPONENT_VULNERABILITY.brakes
    );
  } else if (input.zone === 'left' || input.zone === 'right') {
    // SIDE IMPACT: Strictly targets the impacted side's door, wheels, suspension, and corner fittings!
    const isLeft = input.zone === 'left';
    const frontWheelIdx = isLeft ? 0 : 1;
    const rearWheelIdx = isLeft ? 2 : 3;
    const frontWeight = Math.max(0.12, Math.min(1.0, 0.5 - nz * 0.68));
    const rearWeight = Math.max(0.12, Math.min(1.0, 0.5 + nz * 0.68));
    const sideName = isLeft ? 'Left' : 'Right';
    const fCode = isLeft ? 'FL' : 'FR';
    const rCode = isLeft ? 'RL' : 'RR';

    // Rollover roof/pillar strike (high ny) hits windshield & hood heavily too
    const isHighCabHit = ny > 0.75;

    if (isLeft) {
      c.leftDoor = deal(
        'Left Door',
        c.leftDoor,
        baseDamage * 1.1 * mat.structuralMult * COMPONENT_VULNERABILITY.doors
      );
    } else {
      c.rightDoor = deal(
        'Right Door',
        c.rightDoor,
        baseDamage * 1.1 * mat.structuralMult * COMPONENT_VULNERABILITY.doors
      );
    }

    c.wheels[frontWheelIdx] = deal(
      `${fCode} Wheel`,
      c.wheels[frontWheelIdx],
      baseDamage * 0.92 * frontWeight * mat.mechanicalMult * COMPONENT_VULNERABILITY.wheels
    );
    c.wheels[rearWheelIdx] = deal(
      `${rCode} Wheel`,
      c.wheels[rearWheelIdx],
      baseDamage * 0.92 * rearWeight * mat.mechanicalMult * COMPONENT_VULNERABILITY.wheels
    );
    c.suspension[frontWheelIdx] = deal(
      `${fCode} Suspension`,
      c.suspension[frontWheelIdx],
      baseDamage * 0.86 * frontWeight * mat.mechanicalMult * COMPONENT_VULNERABILITY.suspension
    );
    c.suspension[rearWheelIdx] = deal(
      `${rCode} Suspension`,
      c.suspension[rearWheelIdx],
      baseDamage * 0.86 * rearWeight * mat.mechanicalMult * COMPONENT_VULNERABILITY.suspension
    );
    c.brakes = deal(
      'Brakes',
      c.brakes,
      baseDamage * 0.42 * mat.mechanicalMult * COMPONENT_VULNERABILITY.brakes
    );

    if (isHighCabHit || severity > 0.35) {
      c.windshield = deal(
        'Windshield',
        c.windshield,
        baseDamage * (isHighCabHit ? 0.95 : 0.34) * mat.glassLightMult * COMPONENT_VULNERABILITY.windshield
      );
    }

    // Glancing front-side fender hits clip the matching headlight & front bumper corner
    if (nz < -0.35) {
      if (isLeft) {
        c.leftHeadlight = deal(
          `${sideName} Headlight`,
          c.leftHeadlight,
          baseDamage * 0.58 * frontWeight * mat.glassLightMult * COMPONENT_VULNERABILITY.headlights
        );
      } else {
        c.rightHeadlight = deal(
          `${sideName} Headlight`,
          c.rightHeadlight,
          baseDamage * 0.58 * frontWeight * mat.glassLightMult * COMPONENT_VULNERABILITY.headlights
        );
      }
      c.frontBumper = deal(
        'Front Bumper',
        c.frontBumper,
        baseDamage * 0.38 * frontWeight * mat.structuralMult * COMPONENT_VULNERABILITY.frontBumper
      );
    } else if (nz > 0.35) {
      c.rearBumper = deal(
        'Rear Bumper',
        c.rearBumper,
        baseDamage * 0.38 * rearWeight * mat.structuralMult * COMPONENT_VULNERABILITY.rearBumper
      );
    }

    if (severity > 0.42) {
      c.transmission = deal(
        'Transmission',
        c.transmission,
        baseDamage * 0.25 * mat.mechanicalMult * COMPONENT_VULNERABILITY.transmission
      );
    }
  } else {
    // BOTTOM / HARD DUNE LANDING: Shocks all 4 suspension corners, tires, brakes, transmission & underbody engine/radiator
    for (let i = 0; i < 4; i++) {
      c.suspension[i] = deal(
        'Suspension',
        c.suspension[i],
        baseDamage * 0.98 * mat.mechanicalMult * COMPONENT_VULNERABILITY.suspension
      );
      c.wheels[i] = deal(
        'Wheels',
        c.wheels[i],
        baseDamage * 0.65 * mat.mechanicalMult * COMPONENT_VULNERABILITY.wheels
      );
    }
    c.brakes = deal(
      'Brakes',
      c.brakes,
      baseDamage * 0.45 * mat.mechanicalMult * COMPONENT_VULNERABILITY.brakes
    );
    c.transmission = deal(
      'Transmission',
      c.transmission,
      baseDamage * 0.52 * mat.mechanicalMult * COMPONENT_VULNERABILITY.transmission
    );
    c.engine = deal(
      'Engine',
      c.engine,
      baseDamage * 0.36 * mat.mechanicalMult * COMPONENT_VULNERABILITY.engine
    );
    c.radiator = deal(
      'Radiator',
      c.radiator,
      baseDamage * 0.3 * mat.mechanicalMult * COMPONENT_VULNERABILITY.radiator
    );
  }

  syncAggregateDamage(d);

  // Sort impacted components by damage dealt (deduplicated) for crisp HUD alert feedback
  hits.sort((a, b) => b.amount - a.amount);
  const affectedLabels: string[] = [];
  for (let i = 0; i < hits.length && affectedLabels.length < 2; i++) {
    if (!affectedLabels.includes(hits[i].label)) {
      affectedLabels.push(hits[i].label);
    }
  }

  return {
    severity,
    overallDrop: Math.max(0, prevOverall - d.overall),
    affectedLabels,
  };
}

/**
 * Steps continuous engine/radiator thermal simulation & transmission slip telemetry.
 * Damaged radiators cause coolant temperature to climb under load -> overheating (>108°C),
 * reducing power output and emitting radiator steam!
 */
export function stepDamageThermals(
  d: DamageState,
  dt: number,
  throttle: number,
  rpmRatio: number,
  speedMs: number,
  turboPsi: number
): void {
  const c = d.components;
  const radHealth = c.radiator / 100;
  const engHealth = c.engine / 100;

  // Healthy radiator holds ~88-96°C even at full desert throttle; damaged radiator climbs up to 132°C
  const loadHeat =
    (0.28 + throttle * 0.95 + Math.max(0, rpmRatio - 0.35) * 0.75 + (turboPsi / 22) * 0.45) *
    (1 + (1 - engHealth) * 0.55);
  const airflowCool = 0.72 + Math.min(1.1, speedMs / 22) * 0.55;
  const coolingEfficiency = (0.16 + radHealth * 0.84) * airflowCool;

  const targetTemp =
    radHealth >= 0.92 && engHealth >= 0.85
      ? 88 + throttle * 6.5
      : Math.min(134, 86 + (loadHeat / Math.max(0.18, coolingEfficiency)) * 22);

  // Heating rises faster when pushing a busted radiator; cooling settles gently when coasting
  const rate = targetTemp > d.coolantTempC ? 0.24 + (1 - radHealth) * 0.42 : 0.16 + radHealth * 0.22;
  d.coolantTempC += (targetTemp - d.coolantTempC) * (1 - Math.exp(-rate * dt));
  d.coolantTempC = Math.max(78, Math.min(134, d.coolantTempC));
  d.overheating = d.coolantTempC >= 108;

  // Prolonged boiling (> 122°C under heavy load) slowly wears the engine block
  if (d.coolantTempC > 122 && throttle > 0.35 && c.engine > 8) {
    const heatWear = ((d.coolantTempC - 122) / 12) * 0.75 * dt;
    c.engine = Math.max(8, c.engine - heatWear);
    syncAggregateDamage(d);
  }

  // Transmission slip index (0 when >=75% healthy, climbs steeply below 75%)
  d.transmissionSlip = c.transmission < 75 ? Math.min(1, Math.pow((75 - c.transmission) / 75, 1.15)) : 0;
}

/**
 * Translates current 12-component damage & thermal state into physical mechanical effects:
 * - Engine power reduction + overheating power derating
 * - Per-corner suspension instability (reduced spring/damper + asymmetric sag)
 * - Per-wheel reduced tire grip + flat-tire drag + steering pull
 * - Brake degradation + directional pull
 * - Transmission shift lag, gear slip torque drop & erratic shift timing
 */
export function computeMechanicalDamageEffects(
  d: DamageState,
  simTimeSec = 0
): MechanicalDamageEffects {
  const c = d.components;
  const engH = c.engine / 100;
  const brkH = c.brakes / 100;
  const transH = c.transmission / 100;

  // 1. Engine Power Reduction + Overheating Thermal Derating
  const overheatExcess = Math.max(0, (d.coolantTempC - 106) / 26); // 0 at 106°C -> 1 at 132°C
  const overheatDerate = 1 - Math.min(0.42, overheatExcess * 0.42);
  const enginePowerFactor = Math.max(0.24, (0.42 + 0.58 * engH) * overheatDerate);

  // 2. Brake Degradation
  const brakeEffectiveness = 0.34 + 0.66 * brkH;
  const frontLeftDmg = (100 - c.wheels[0]) * 0.6 + (100 - c.suspension[0]) * 0.4;
  const frontRightDmg = (100 - c.wheels[1]) * 0.6 + (100 - c.suspension[1]) * 0.4;
  const brakePullBias = Math.max(-1, Math.min(1, (frontLeftDmg - frontRightDmg) / 100));

  // 3. Per-Corner Wheel Grip, Drag & Steering Alignment Pull
  const wheelGripFactor: [number, number, number, number] = [1, 1, 1, 1];
  const wheelDragAdd: [number, number, number, number] = [0, 0, 0, 0];
  const suspSpringFactor: [number, number, number, number] = [1, 1, 1, 1];
  const suspDamperFactor: [number, number, number, number] = [1, 1, 1, 1];
  const suspSagM: [number, number, number, number] = [0, 0, 0, 0];

  for (let i = 0; i < 4; i++) {
    const wh = c.wheels[i] / 100;
    const sh = c.suspension[i] / 100;
    wheelGripFactor[i] = 0.46 + 0.54 * wh;
    wheelDragAdd[i] = (1 - wh) * (1 - wh) * 0.085; // Damaged/deflated tire drags noticeably
    suspSpringFactor[i] = 0.54 + 0.46 * sh;
    // Blown dampers lose damping faster than spring rate -> genuine off-road pogo/instability!
    suspDamperFactor[i] = 0.28 + 0.72 * sh;
    suspSagM[i] = (1 - sh) * 0.085;
  }

  // Pulling toward the more damaged front side (positive steer = left, negative = right)
  const steerPullRad = Math.max(-0.085, Math.min(0.085, ((frontLeftDmg - frontRightDmg) / 100) * 0.075));

  // 4. Transmission Problems (slow engagement, clutch slip & periodic torque dropout pulses)
  const transDmg = 1 - transH;
  const shiftCooldownMult = 1 + transDmg * 2.1;
  const slipPulse =
    d.transmissionSlip > 0.12
      ? Math.max(0, Math.sin(simTimeSec * 9.5) * Math.sin(simTimeSec * 3.7)) * d.transmissionSlip * 0.32
      : 0;
  const transmissionTorqueMult = Math.max(0.42, 1 - d.transmissionSlip * 0.36 - slipPulse);
  const transmissionShiftJitterRpm = d.transmissionSlip * 550;

  return {
    enginePowerFactor,
    brakeEffectiveness,
    brakePullBias,
    steerPullRad,
    wheelGripFactor,
    wheelDragAdd,
    suspSpringFactor,
    suspDamperFactor,
    suspSagM,
    shiftCooldownMult,
    transmissionTorqueMult,
    transmissionShiftJitterRpm,
  };
}
