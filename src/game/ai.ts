import { terrainNormalFast, type StaticObstacle } from './terrain';
import type {
  AiDifficulty,
  CheckpointInfo,
  InputState,
  RaceRacerSummary,
  VehicleId,
  VehiclePhysicsState,
} from './types';

export interface DirectionGuidance {
  distanceM: number;
  worldBearingRad: number; // Matches engine yaw convention (yaw = 0 faces -Z)
  relativeAngleRad: number; // >0 = target is left, <0 = target is right, 0 = dead ahead
  hudArrowDeg: number; // CSS rotate degrees (0 = up, +90 = right, -90 = left)
}

export interface AiDifficultyProfile {
  label: string;
  desc: string;
  baseThrottle: number;
  boostThresholdKmh: number;
  enginePowerMult: number;
  avoidanceStrength: number;
}

export const AI_DIFFICULTY_PROFILES: Record<AiDifficulty, AiDifficultyProfile> = {
  casual: {
    label: 'Casual',
    desc: 'Relaxed desert cruise pace',
    baseThrottle: 0.78,
    boostThresholdKmh: 44,
    enginePowerMult: 0.94,
    avoidanceStrength: 1.5,
  },
  pro: {
    label: 'Pro Rally',
    desc: 'Balanced head-to-head challenge',
    baseThrottle: 0.92,
    boostThresholdKmh: 68,
    enginePowerMult: 1.07,
    avoidanceStrength: 1.75,
  },
  dakar: {
    label: 'Apex Legend',
    desc: 'Aggressive pro-tier AI pace',
    baseThrottle: 1.0,
    boostThresholdKmh: 92,
    enginePowerMult: 1.2,
    avoidanceStrength: 2.0,
  },
};

export function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Computes exact 3D world bearing and HUD arrow rotation from an SUV to a target gate.
 */
export function computeTargetDirection(
  x: number,
  z: number,
  yaw: number,
  targetX: number,
  targetZ: number
): DirectionGuidance {
  const dx = targetX - x;
  const dz = targetZ - z;
  const distanceM = Math.hypot(dx, dz);
  // Forward vector for yaw is (-sin(yaw), -cos(yaw)), so bearing to (dx, dz) is atan2(-dx, -dz)
  const worldBearingRad = Math.atan2(-dx, -dz);
  const relativeAngleRad = normalizeAngle(worldBearingRad - yaw);
  const hudArrowDeg = (-relativeAngleRad * 180) / Math.PI;
  return { distanceM, worldBearingRad, relativeAngleRad, hudArrowDeg };
}

/**
 * Picks a distinctive iconic rival SUV different from the player's selection.
 */
export function pickAiRivalVehicle(playerVehicle: VehicleId): {
  vehicleId: VehicleId;
  paintHex: string;
  driverName: string;
} {
  if (playerVehicle === 'land_cruiser') {
    return { vehicleId: 'nissan_patrol', paintHex: '#1e2c42', driverName: 'AI · Armada V8' };
  }
  if (playerVehicle === 'nissan_patrol') {
    return { vehicleId: 'land_cruiser', paintHex: '#8f251e', driverName: 'AI · Apex 300' };
  }
  if (playerVehicle === 'toyota_fortuner') {
    return { vehicleId: 'scorpio_n', paintHex: '#1c3027', driverName: 'AI · Stinger X-Line' };
  }
  if (playerVehicle === 'bugatti_chiron') {
    return { vehicleId: 'bentley_continental', paintHex: '#133827', driverName: 'AI · Monarch GT' };
  }
  return { vehicleId: 'toyota_fortuner', paintHex: '#f4f2ec', driverName: 'AI · Vanguard GT' };
}

export interface AiRivalSpec {
  vehicleId: VehicleId;
  paintHex: string;
  driverName: string;
  speedBias: number;
}

const AI_ROSTER_CANDIDATES: {
  vehicleId: VehicleId;
  paintHex: string;
  driverName: string;
}[] = [
  { vehicleId: 'scorpio_n', paintHex: '#1c3027', driverName: 'Vikram · Stinger X-Line' },
  { vehicleId: 'toyota_fortuner', paintHex: '#f4f2ec', driverName: 'Arjun · Vanguard GT' },
  { vehicleId: 'mahindra_thar', paintHex: '#b5201a', driverName: 'Kabir · Kalahari 4x4' },
  { vehicleId: 'bentley_continental', paintHex: '#133827', driverName: 'Elena · Monarch GT' },
  { vehicleId: 'scorpio_s11', paintHex: '#14161a', driverName: 'Rohan · Stinger S11' },
  { vehicleId: 'maruti_swift', paintHex: '#c9221d', driverName: 'Meera · Sprint RS' },
  { vehicleId: 'nissan_patrol', paintHex: '#1e3a5f', driverName: 'Zayd · Armada V8' },
  { vehicleId: 'bugatti_chiron', paintHex: '#1856c9', driverName: 'Tariq · Veloce W16' },
  { vehicleId: 'land_cruiser', paintHex: '#8f251e', driverName: 'Nadia · Apex 300' },
];

/**
 * Selects a 6-AI starting pack with distinct vehicles, liveries, and competitive pace spread.
 */
export function pickAiRivalGrid(
  playerVehicle: VehicleId,
  primaryAiVehicle?: VehicleId
): AiRivalSpec[] {
  const chosen: AiRivalSpec[] = [];
  const usedIds = new Set<VehicleId>();
  const speedBiases = [1.03, 1.0, 0.98, 0.96, 0.94, 0.92];

  if (primaryAiVehicle && primaryAiVehicle !== playerVehicle) {
    const match = AI_ROSTER_CANDIDATES.find((c) => c.vehicleId === primaryAiVehicle);
    if (match) {
      usedIds.add(match.vehicleId);
      chosen.push({ ...match, speedBias: speedBiases[0] });
    }
  }

  for (const cand of AI_ROSTER_CANDIDATES) {
    if (chosen.length >= 6) break;
    if (cand.vehicleId === playerVehicle || usedIds.has(cand.vehicleId)) continue;
    usedIds.add(cand.vehicleId);
    chosen.push({ ...cand, speedBias: speedBiases[chosen.length] ?? 0.95 });
  }

  return chosen.slice(0, 6);
}

/**
 * Computes live 1st/2nd race standings and signed distance gap between Player and Computer AI.
 */
export function computeRaceStandings(
  playerGateIndex: number,
  playerX: number,
  playerZ: number,
  aiGateIndex: number,
  aiX: number,
  aiZ: number,
  checkpoints: readonly Pick<CheckpointInfo, 'x' | 'z'>[],
  totalLaps = 1
): { playerPosition: 1 | 2; gapMeters: number } {
  const loopCount = Math.max(1, checkpoints.length);
  const totalStages = loopCount * Math.max(1, totalLaps);
  const pClamped = Math.min(totalStages - 1, Math.max(0, playerGateIndex)) % loopCount;
  const aClamped = Math.min(totalStages - 1, Math.max(0, aiGateIndex)) % loopCount;

  const pDistToNext = Math.hypot(checkpoints[pClamped].x - playerX, checkpoints[pClamped].z - playerZ);
  const aDistToNext = Math.hypot(checkpoints[aClamped].x - aiX, checkpoints[aClamped].z - aiZ);

  const remainingFrom = (gateIdx: number, distToCurrent: number): number => {
    if (gateIdx >= totalStages) return 0;
    let rem = distToCurrent;
    for (let i = gateIdx; i < totalStages - 1; i++) {
      const a = checkpoints[i % loopCount];
      const b = checkpoints[(i + 1) % loopCount];
      rem += Math.hypot(b.x - a.x, b.z - a.z);
    }
    return rem;
  };

  const pRem = remainingFrom(playerGateIndex, pDistToNext);
  const aRem = remainingFrom(aiGateIndex, aDistToNext);
  const gapMeters = Math.round(aRem - pRem); // positive = player ahead

  if (playerGateIndex > aiGateIndex) {
    return { playerPosition: 1, gapMeters: Math.max(1, gapMeters) };
  }
  if (aiGateIndex > playerGateIndex) {
    return { playerPosition: 2, gapMeters: Math.min(-1, gapMeters) };
  }
  return {
    playerPosition: pDistToNext <= aDistToNext ? 1 : 2,
    gapMeters,
  };
}

export interface MultiRacerEntry {
  id: string;
  name: string;
  vehicleId: VehicleId;
  isPlayer: boolean;
  gateIndex: number;
  x: number;
  z: number;
  yaw: number;
  speedKmh: number;
  finishSec: number | null;
}

/**
 * Computes live 1st..7th multi-car race standings across the Player + 6 AI rivals.
 */
export function computeMultiCarRaceStandings(
  entries: readonly MultiRacerEntry[],
  checkpoints: readonly Pick<CheckpointInfo, 'x' | 'z'>[],
  totalLaps = 1
): {
  playerPosition: number;
  gapMeters: number;
  racers: RaceRacerSummary[];
} {
  const loopCount = Math.max(1, checkpoints.length);
  const totalStages = loopCount * Math.max(1, totalLaps);

  const remainingFor = (gateIdx: number, x: number, z: number): number => {
    if (gateIdx >= totalStages) return 0;
    const cpIdx = Math.min(totalStages - 1, Math.max(0, gateIdx)) % loopCount;
    let rem = Math.hypot(checkpoints[cpIdx].x - x, checkpoints[cpIdx].z - z);
    for (let i = gateIdx; i < totalStages - 1; i++) {
      const a = checkpoints[i % loopCount];
      const b = checkpoints[(i + 1) % loopCount];
      rem += Math.hypot(b.x - a.x, b.z - a.z);
    }
    return rem;
  };

  const enriched = entries.map((e) => ({
    entry: e,
    remaining: remainingFor(e.gateIndex, e.x, e.z),
  }));

  const playerItem = enriched.find((item) => item.entry.isPlayer) ?? enriched[0];
  const playerRem = playerItem ? playerItem.remaining : 0;

  enriched.sort((a, b) => {
    const aFin = a.entry.finishSec;
    const bFin = b.entry.finishSec;
    if (aFin !== null && bFin !== null) return aFin - bFin;
    if (aFin !== null) return -1;
    if (bFin !== null) return 1;
    if (a.entry.gateIndex !== b.entry.gateIndex) {
      return b.entry.gateIndex - a.entry.gateIndex;
    }
    return a.remaining - b.remaining;
  });

  const racers: RaceRacerSummary[] = enriched.map((item, idx) => ({
    id: item.entry.id,
    name: item.entry.name,
    vehicleId: item.entry.vehicleId,
    isPlayer: item.entry.isPlayer,
    position: idx + 1,
    gateIndex: item.entry.gateIndex,
    speedKmh: Math.round(item.entry.speedKmh),
    x: item.entry.x,
    z: item.entry.z,
    yaw: item.entry.yaw,
    finishSec: item.entry.finishSec,
    gapMeters: Math.round(item.remaining - playerRem),
  }));

  const playerPos = racers.find((r) => r.isPlayer)?.position ?? 1;
  let gapMeters = 0;
  if (racers.length > 1) {
    if (playerPos === 1) {
      gapMeters = Math.max(1, racers[1].gapMeters);
    } else {
      gapMeters = Math.min(-1, racers[0].gapMeters);
    }
  }

  return {
    playerPosition: playerPos,
    gapMeters,
    racers,
  };
}

/**
 * Computes an aligned gate-approach aimpoint so the AI threads cleanly BETWEEN
 * the ±5.2m steel gate pylons rather than cutting diagonally across a post.
 */
export function computeAlignedGateTarget(
  aiX: number,
  aiZ: number,
  gateX: number,
  gateZ: number
): { aimX: number; aimZ: number } {
  const dx = gateX - aiX;
  const dz = gateZ - aiZ;
  const dist = Math.hypot(dx, dz);

  // If approaching from a sharp lateral angle (> 14m away), aim at a corridor entry point
  // 10m in front of the gate along the Z axis so the SUV squares up straight through the archway!
  if (dist > 15 && Math.abs(dx) > Math.abs(dz) * 1.15) {
    const approachSide = aiZ >= gateZ ? 1 : -1;
    return {
      aimX: gateX,
      aimZ: gateZ + approachSide * 11,
    };
  }
  return { aimX: gateX, aimZ: gateZ };
}

export interface AiControllerMemory {
  stuckTimer: number;
  reverseTimer: number;
  reverseSteerDir: number;
}

export function createAiMemory(): AiControllerMemory {
  return { stuckTimer: 0, reverseTimer: 0, reverseSteerDir: 1 };
}

/**
 * Red Dunes 2.0 offroad desert rally AI steering, gate-corridor alignment,
 * dune-crest speed anticipation, obstacle avoidance, and unstuck recovery controller.
 */
export function computeAiDriverInput(
  aiState: VehiclePhysicsState,
  targetX: number,
  targetZ: number,
  obstacles: StaticObstacle[],
  playerState: VehiclePhysicsState | null,
  memory: AiControllerMemory,
  dt: number,
  raceStarted: boolean,
  difficulty: AiDifficulty = 'pro',
  otherVehicles?: readonly { x: number; z: number }[],
  laneOffsetM = 0
): InputState {
  if (!raceStarted) {
    return { throttle: 0, brake: 0, steer: 0, handbrake: true, boost: false };
  }

  const profile = AI_DIFFICULTY_PROFILES[difficulty];

  // Track whether AI is stuck against a boulder or gate pylon
  if (aiState.speedKmh < 5.5) {
    memory.stuckTimer += dt;
    if (memory.stuckTimer > 1.25 && memory.reverseTimer <= 0) {
      memory.reverseTimer = 1.0;
      memory.stuckTimer = 0;
      memory.reverseSteerDir = memory.reverseSteerDir > 0 ? -1 : 1;
    }
  } else {
    memory.stuckTimer = Math.max(0, memory.stuckTimer - dt * 2.5);
  }

  if (memory.reverseTimer > 0) {
    memory.reverseTimer = Math.max(0, memory.reverseTimer - dt);
    return {
      throttle: 0,
      brake: 0.9,
      steer: memory.reverseSteerDir * 0.85,
      handbrake: false,
      boost: false,
    };
  }

  const fwdX = -Math.sin(aiState.yaw);
  const fwdZ = -Math.cos(aiState.yaw);
  const rightX = Math.cos(aiState.yaw);
  const rightZ = -Math.sin(aiState.yaw);

  // Align cleanly with gate archway center + per-slot racing lane inside ±5.2m pylons
  const { aimX, aimZ } = computeAlignedGateTarget(aiState.x, aiState.z, targetX, targetZ);
  const baseDx = aimX - aiState.x;
  const baseDz = aimZ - aiState.z;
  const baseDist = Math.hypot(baseDx, baseDz) || 1;
  // Blend racing-line lateral offset only while > 14m out so final entry stays cleanly inside pylons
  const laneBlend = Math.min(1, Math.max(0, (baseDist - 12) / 20));
  const perpX = -baseDz / baseDist;
  const perpZ = baseDx / baseDist;
  const shiftedAimX = aimX + perpX * laneOffsetM * laneBlend;
  const shiftedAimZ = aimZ + perpZ * laneOffsetM * laneBlend;

  const toGateX = shiftedAimX - aiState.x;
  const toGateZ = shiftedAimZ - aiState.z;
  const distToGate = Math.hypot(toGateX, toGateZ) || 1;
  let desiredX = toGateX / distToGate;
  let desiredZ = toGateZ / distToGate;

  // Obstacle avoidance look-ahead (boulders, palms, tents, repair pillars & gate pylons)
  const lookAhead = Math.min(22, 9.5 + aiState.speedKmh * 0.15);
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const ox = obs.x - aiState.x;
    const oz = obs.z - aiState.z;
    const dist = Math.hypot(ox, oz);
    const avoidRange = obs.radius + 4.2;
    if (dist > lookAhead + obs.radius || dist < 0.01) continue;

    const alongFwd = ox * fwdX + oz * fwdZ;
    if (alongFwd < -1.5) continue;

    const lateral = ox * rightX + oz * rightZ;
    if (Math.abs(lateral) < avoidRange) {
      const urgency =
        (1 - Math.min(1, dist / (lookAhead + obs.radius))) * (1.28 - Math.abs(lateral) / avoidRange);
      const pushDir = lateral >= 0 ? -1 : 1;
      const kindMult = obs.kind === 'gate_pylon' || obs.kind === 'pillar' ? 1.25 : 1.0;
      desiredX += rightX * pushDir * urgency * profile.avoidanceStrength * kindMult;
      desiredZ += rightZ * pushDir * urgency * profile.avoidanceStrength * kindMult;
    }
  }

  // Fair side-by-side overtaking clearance around Player & peer AI vehicles
  if (playerState) {
    const px = playerState.x - aiState.x;
    const pz = playerState.z - aiState.z;
    const pDist = Math.hypot(px, pz);
    if (pDist < 7.5 && pDist > 0.1) {
      const along = px * fwdX + pz * fwdZ;
      if (along > 0.5) {
        const lat = px * rightX + pz * rightZ;
        const passDir = lat >= 0 ? -1 : 1;
        desiredX += rightX * passDir * 0.45;
        desiredZ += rightZ * passDir * 0.45;
      }
    }
  }

  if (otherVehicles) {
    for (let i = 0; i < otherVehicles.length; i++) {
      const ov = otherVehicles[i];
      const ox = ov.x - aiState.x;
      const oz = ov.z - aiState.z;
      const oDist = Math.hypot(ox, oz);
      if (oDist < 6.8 && oDist > 0.1) {
        const along = ox * fwdX + oz * fwdZ;
        if (along > 0.2) {
          const lat = ox * rightX + oz * rightZ;
          const passDir = lat >= 0 ? -1 : 1;
          desiredX += rightX * passDir * 0.42;
          desiredZ += rightZ * passDir * 0.42;
        }
      }
    }
  }

  const desiredYaw = Math.atan2(-desiredX, -desiredZ);
  const yawError = normalizeAngle(desiredYaw - aiState.yaw);
  const steer = Math.max(-1, Math.min(1, yawError * 2.0 - aiState.yawRate * 0.18));
  const absErr = Math.abs(yawError);

  // Dune crest slope look-ahead: lift slightly before steep blind drop-offs to stay planted
  const aheadNorm = terrainNormalFast(aiState.x + fwdX * 12, aiState.z + fwdZ * 12);
  const steepDropAhead = aheadNorm.ny < 0.86 && aiState.speedKmh > 78;

  let throttle = profile.baseThrottle;
  let brake = 0;
  let handbrake = false;
  let boost = false;

  if (absErr > 1.35 && aiState.speedKmh > 24) {
    throttle = 0.25;
    brake = 0.65;
    handbrake = aiState.speedKmh > 40;
  } else if (absErr > 0.72 && aiState.speedKmh > 46) {
    throttle = 0.52;
    brake = 0.28;
  } else if (absErr > 0.36) {
    throttle = profile.baseThrottle * 0.84;
  } else if (steepDropAhead) {
    throttle = profile.baseThrottle * 0.68;
  } else if (distToGate > 42 && aiState.speedKmh < profile.boostThresholdKmh + 18) {
    throttle = Math.min(1, profile.baseThrottle + 0.06);
    boost = aiState.speedKmh < profile.boostThresholdKmh;
  }

  return { throttle, brake, steer, handbrake, boost };
}
