import { areAllWorldStagesCompleted, getPreviousWorld, type LevelDefinition } from './levels';
import {
  PLAYGROUND_ORDER,
  type DamageState,
  type GamePhase,
  type GearRatioPreset,
  type LevelId,
  type PlaygroundId,
  type TireCompoundId,
  type VehicleId,
  type VehicleTuning,
  type WheelFinishId,
  type WheelStyleId,
} from './types';

export const INITIAL_CREDITS = 2500;
export const FREE_STARTER_VEHICLE: VehicleId = 'land_cruiser';
export const STARTER_WORLD: PlaygroundId = PLAYGROUND_ORDER[0];

export const WORLD_PRICES: Record<PlaygroundId, number> = {
  metro_city: 0, // First city unlocked from start
  pure_highway: 6500,
  mud_highway: 12000,
  mountain_climb: 18500,
  ice_mountain: 26000,
  desert_oasis: 35000,
};

export function isWorldUnlocked(
  worldId: PlaygroundId,
  unlockedWorlds: readonly PlaygroundId[],
  completedLevels: readonly LevelId[]
): boolean {
  if (worldId === STARTER_WORLD) return true;
  if (unlockedWorlds.includes(worldId)) return true;
  const prev = getPreviousWorld(worldId);
  if (prev && areAllWorldStagesCompleted(prev, completedLevels)) {
    return true;
  }
  return false;
}

export const VEHICLE_PRICES: Record<VehicleId, number> = {
  land_cruiser: 0, // Free starter vehicle
  maruti_swift: 2000,
  nissan_patrol: 2200,
  mahindra_thar: 4500,
  scorpio_s11: 7500,
  scorpio_n: 10500,
  toyota_fortuner: 14500,
  bentley_continental: 42000,
  bugatti_chiron: 75000,
};

export function formatVehiclePrice(price: number): string {
  return Math.max(0, Math.round(price)).toLocaleString('en-US');
}

export function isGameplaySimulationActive(
  phase: GamePhase,
  garagePreview: boolean,
  menuOpen: boolean
): boolean {
  return phase === 'playing' && !garagePreview && !menuOpen;
}

export const ENGINE_STAGE_PRICES: Record<1 | 2 | 3, number> = {
  1: 0,
  2: 2400,
  3: 5600,
};

export const SUSPENSION_STAGE_PRICES: Record<1 | 2 | 3, number> = {
  1: 0,
  2: 2100,
  3: 4800,
};

export const TIRE_COMPOUND_PRICES: Record<TireCompoundId, number> = {
  all_terrain: 0,
  sand_paddle: 1400,
  rock_crawler: 1800,
  mud_terrain: 1600,
};

export const GEAR_RATIO_PRICES: Record<GearRatioPreset, number> = {
  balanced: 0,
  short: 950,
  tall: 950,
};

export const WHEEL_STYLE_PRICES: Record<WheelStyleId, number> = {
  split_spoke: 0,
  heavy_steel: 0,
  desert_beadlock: 1250,
  deep_dish_rally: 1500,
};

export const WHEEL_FINISH_PRICES: Record<WheelFinishId, number> = {
  satin_black: 0,
  machined_alloy: 600,
  gunmetal: 600,
  desert_bronze: 850,
};

export const CUSTOM_PAINT_PRICE = 500;

export type OwnedUpgradesMap = Record<VehicleId, string[]>;

export function createInitialOwnedUpgrades(): OwnedUpgradesMap {
  return {
    land_cruiser: [
      'engine:1',
      'susp:1',
      'tire:all_terrain',
      'gear:balanced',
      'wstyle:split_spoke',
      'wfinish:satin_black',
      'paint:#c4ccd6',
    ],
    mahindra_thar: ['engine:1', 'susp:1', 'tire:rock_crawler', 'gear:short', 'wstyle:desert_beadlock', 'wfinish:satin_black', 'paint:#1a1d21'],
    scorpio_s11: ['engine:1', 'susp:1', 'tire:all_terrain', 'gear:balanced', 'wstyle:split_spoke', 'wfinish:machined_alloy', 'paint:#14161a'],
    scorpio_n: ['engine:1', 'susp:1', 'tire:all_terrain', 'gear:balanced', 'wstyle:split_spoke', 'wfinish:machined_alloy', 'paint:#1c3027'],
    toyota_fortuner: ['engine:1', 'susp:1', 'tire:all_terrain', 'gear:balanced', 'wstyle:split_spoke', 'wfinish:gunmetal', 'paint:#f4f2ec'],
    maruti_swift: ['engine:1', 'susp:1', 'tire:all_terrain', 'gear:short', 'wstyle:split_spoke', 'wfinish:satin_black', 'paint:#c9221d'],
    bugatti_chiron: ['engine:1', 'susp:2', 'tire:all_terrain', 'gear:tall', 'wstyle:split_spoke', 'wfinish:machined_alloy', 'paint:#1856c9'],
    bentley_continental: ['engine:1', 'susp:2', 'tire:all_terrain', 'gear:tall', 'wstyle:split_spoke', 'wfinish:machined_alloy', 'paint:#133827'],
    nissan_patrol: ['engine:1', 'susp:1', 'tire:sand_paddle', 'gear:short', 'wstyle:split_spoke', 'wfinish:machined_alloy', 'paint:#aeb9c6'],
  };
}

export function hasOwnedUpgrade(
  ownedMap: OwnedUpgradesMap,
  vehicleId: VehicleId,
  upgradeKey: string,
  baseCost: number
): boolean {
  if (baseCost <= 0) return true;
  const list = ownedMap[vehicleId] ?? [];
  return list.includes(upgradeKey);
}

/**
 * Calculates paid Repair & Refuel cost (NEVER free in gameplay).
 * Returns 0 only when the vehicle is already at 100% integrity and >= 99% fuel.
 */
export function computeRepairCost(damage: DamageState, fuelPct: number): number {
  const integrityDamage = Math.max(0, 100 - damage.overall);
  const c = damage.components;
  const criticalWear =
    Math.max(0, 100 - c.engine) * 0.45 +
    Math.max(0, 100 - c.transmission) * 0.35 +
    Math.max(0, 100 - c.radiator) * 0.25 +
    Math.max(0, 100 - c.windshield) * 0.2;
  const fuelMissing = Math.max(0, 100 - fuelPct);

  if (integrityDamage < 0.8 && fuelMissing < 1.2 && !damage.overheating) {
    return 0;
  }

  const rawCost =
    integrityDamage * 26 +
    criticalWear * 14 +
    fuelMissing * 6 +
    (damage.overheating ? 180 : 0);

  return Math.max(120, Math.round(rawCost / 10) * 10);
}

export interface EngineUpgradeRecommendation {
  title: string;
  headline: string;
  rationale: string;
  targetEngineStage: 1 | 2 | 3;
  recommendedGearRatio: GearRatioPreset;
  cost: number;
  alreadyInstalled: boolean;
  canAfford: boolean;
  powerGainPct: number;
}

export function getEngineUpgradeRecommendation(
  level: LevelDefinition,
  vehicleId: VehicleId,
  tuning: VehicleTuning,
  ownedMap: OwnedUpgradesMap,
  credits: number
): EngineUpgradeRecommendation {
  const targetStage: 1 | 2 | 3 =
    level.recommendedEngineStage > tuning.engineStage
      ? level.recommendedEngineStage
      : tuning.engineStage < 3
        ? ((tuning.engineStage + 1) as 2 | 3)
        : 3;

  const isHighwayOrCityStage =
    level.id === 'l2_highway_sprint' ||
    level.playgroundId === 'pure_highway' ||
    level.playgroundId === 'metro_city';
  const isClimbStage =
    level.id === 'l5_hajar_pass' ||
    level.id === 'l6_jebel_climb' ||
    level.playgroundId === 'mountain_climb';

  const gearPreset: GearRatioPreset = isHighwayOrCityStage
    ? 'tall'
    : isClimbStage
      ? 'short'
      : 'balanced';

  const stageCost = ENGINE_STAGE_PRICES[targetStage];
  const stageOwned = hasOwnedUpgrade(ownedMap, vehicleId, `engine:${targetStage}`, stageCost);
  const gearCost = GEAR_RATIO_PRICES[gearPreset];
  const gearOwned = hasOwnedUpgrade(ownedMap, vehicleId, `gear:${gearPreset}`, gearCost);

  const engineInstallCost = stageOwned ? 0 : stageCost;
  const gearInstallCost = gearOwned ? 0 : gearCost;
  const totalCost = engineInstallCost + gearInstallCost;
  const alreadyInstalled = tuning.engineStage >= targetStage && tuning.gearRatio === gearPreset;

  const stageLabel =
    targetStage === 3
      ? 'Stage 3 Rally Forged Internals + Twin-Scroll Boost'
      : targetStage === 2
        ? 'Stage 2 Sport Intercooler & ECU Tune'
        : 'Stage 1 Stock Tune';

  const gearLabel =
    gearPreset === 'short'
      ? 'Short Crawl Ratios'
      : gearPreset === 'tall'
        ? 'Tall Desert Sprint Ratios'
        : 'Balanced All-Round Ratios';

  const rationale = isClimbStage
    ? `Steep rocky climbs on ${level.name} demand extra low-end torque and ${gearLabel}.`
    : isHighwayOrCityStage
      ? `Long fast straights on ${level.name} reward higher boost & ${gearLabel}.`
      : `${level.name} (${level.trackLengthKm} km) pulls hard through rough terrain — boost power keeps momentum.`;

  const powerGainPct = targetStage === 3 ? 32 : targetStage === 2 ? 16 : 0;

  return {
    title: 'Recommended Paid Powertrain Package',
    headline: `${stageLabel} · ${gearLabel}`,
    rationale,
    targetEngineStage: targetStage,
    recommendedGearRatio: gearPreset,
    cost: alreadyInstalled ? 0 : totalCost,
    alreadyInstalled,
    canAfford: credits >= (alreadyInstalled ? 0 : totalCost),
    powerGainPct,
  };
}
