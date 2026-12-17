import type {
  AiDifficulty,
  LevelId,
  TireCompoundId,
  VehicleId,
  WeatherMode,
} from './types';

export interface LevelGate {
  id: number;
  name: string;
  x: number;
  z: number;
  radius: number;
  /** True when aligned to one of the 8 permanent steel pylon archways */
  isArchway?: boolean;
}

export interface LevelDefinition {
  id: LevelId;
  number: number;
  name: string;
  region: string;
  description: string;
  terrainSummary: string;
  laps: number;
  trackLengthKm: number;
  weather: WeatherMode;
  aiDifficulty: AiDifficulty;
  aiVehicleId: VehicleId;
  recommendedEngineStage: 1 | 2 | 3;
  recommendedSuspensionStage: 1 | 2 | 3;
  recommendedTire: TireCompoundId;
  winRewardCredits: number;
  lossConsolationCredits: number;
  gateRewardCredits: number;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  gates: LevelGate[];
}

export function computeLoopDistanceMeters(gates: readonly LevelGate[]): number {
  if (gates.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < gates.length; i++) {
    const a = gates[i];
    const b = gates[(i + 1) % gates.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

export function computeTrackLengthKm(gates: readonly LevelGate[], laps: number): number {
  const meters = computeLoopDistanceMeters(gates) * Math.max(1, laps);
  return Number((meters / 1000).toFixed(1));
}

const RAW_LEVEL_SPECS: Omit<LevelDefinition, 'trackLengthKm'>[] = [
  {
    id: 'l1_badayer_circuit',
    number: 1,
    name: 'Al Badayer Red Dunes',
    region: 'Central & Outer Dune Basin',
    description: 'Master sweeping soft-sand bowls, crest jumps, and desert rally gates.',
    terrainSummary: 'Soft & Compacted Sand',
    laps: 1,
    winRewardCredits: 6500,
    lossConsolationCredits: 1800,
    gateRewardCredits: 160,
    weather: 'clear_sun',
    aiDifficulty: 'casual',
    aiVehicleId: 'land_cruiser',
    recommendedEngineStage: 1,
    recommendedSuspensionStage: 1,
    recommendedTire: 'all_terrain',
    spawnX: 0,
    spawnZ: 8,
    spawnYaw: 0,
    gates: [
      { id: 0, name: 'Desert Launch Gate', x: 0, z: -42, radius: 10.5, isArchway: true },
      { id: 1, name: 'Big Red Crest', x: -14, z: -118, radius: 11.5, isArchway: true },
      { id: 2, name: 'North Badayer Bowl', x: -92, z: -222, radius: 12.5 },
      { id: 3, name: 'North Skyline Ridge', x: 42, z: -182, radius: 11.5, isArchway: true },
      { id: 4, name: 'East Horizon Sands', x: 184, z: -158, radius: 12.5 },
      { id: 5, name: 'Oasis Shore Run', x: 158, z: -22, radius: 11.5, isArchway: true },
      { id: 6, name: 'Southeast Flats', x: 178, z: 138, radius: 12.5 },
      { id: 7, name: 'Solar Park Sprint', x: 96, z: 98, radius: 11.5, isArchway: true },
      { id: 8, name: 'South Crescent Bowl', x: -58, z: 132, radius: 11.5, isArchway: true },
      { id: 9, name: 'Fossil Rock Arch', x: -132, z: -52, radius: 11.5, isArchway: true },
    ],
  },
  {
    id: 'l2_highway_sprint',
    number: 2,
    name: 'Sheikh Zayed Highway Rally',
    region: 'East Asphalt & Solar Corridor',
    description: 'High-speed tarmac blasts linked to fast desert sweepers across the outer dunes.',
    terrainSummary: 'Paved Highway & Fast Hardpack',
    laps: 1,
    winRewardCredits: 9500,
    lossConsolationCredits: 2400,
    gateRewardCredits: 190,
    weather: 'desert_sunset',
    aiDifficulty: 'pro',
    aiVehicleId: 'toyota_fortuner',
    recommendedEngineStage: 2,
    recommendedSuspensionStage: 1,
    recommendedTire: 'all_terrain',
    spawnX: 46,
    spawnZ: 64,
    spawnYaw: -0.14,
    gates: [
      { id: 0, name: 'Highway Entry Gate', x: 54, z: 16, radius: 11.5 },
      { id: 1, name: 'East Tollway Straight', x: 61, z: -64, radius: 11.5 },
      { id: 2, name: 'North Overpass', x: 82, z: -206, radius: 12.5 },
      { id: 3, name: 'Skyline Perimeter', x: 192, z: -156, radius: 12.5 },
      { id: 4, name: 'East Dune Sweeper', x: 222, z: 14, radius: 12.5 },
      { id: 5, name: 'Solar Outer Loop', x: 186, z: 158, radius: 12.5 },
      { id: 6, name: 'South Highway Loop', x: -24, z: 214, radius: 12.5 },
      { id: 7, name: 'Midway Interchange', x: 26, z: 126, radius: 11.5 },
    ],
  },
  {
    id: 'l3_oasis_endurance',
    number: 3,
    name: 'Al Qudra Oasis Endurance',
    region: 'Monsoon Lagoons & Outer Flats',
    description: 'Navigate flooded wet-sand lagoon shores, slick gravel spits, and wide perimeter sweepers.',
    terrainSummary: 'Wet Sand & Flooded Gravel',
    laps: 1,
    winRewardCredits: 13000,
    lossConsolationCredits: 3200,
    gateRewardCredits: 220,
    weather: 'monsoon_rain',
    aiDifficulty: 'pro',
    aiVehicleId: 'scorpio_n',
    recommendedEngineStage: 2,
    recommendedSuspensionStage: 2,
    recommendedTire: 'mud_terrain',
    spawnX: 66,
    spawnZ: -38,
    spawnYaw: -0.95,
    gates: [
      { id: 0, name: 'Lagoon Causeway', x: 96, z: -60, radius: 11.5 },
      { id: 1, name: 'North Palm Spit', x: 128, z: -112, radius: 12.0 },
      { id: 2, name: 'Northeast Basin', x: 204, z: -146, radius: 12.5 },
      { id: 3, name: 'East Mirage Flats', x: 226, z: 28, radius: 12.5 },
      { id: 4, name: 'Southeast Salt Pan', x: 162, z: 152, radius: 12.5 },
      { id: 5, name: 'Solar Mirror Edge', x: 96, z: 98, radius: 11.5, isArchway: true },
      { id: 6, name: 'Camp Water Trail', x: 22, z: 54, radius: 12.0 },
      { id: 7, name: 'North Dune Bank', x: 16, z: -162, radius: 12.5 },
    ],
  },
  {
    id: 'l4_fossil_canyon',
    number: 4,
    name: 'Fossil Rock Canyon Raid',
    region: 'West Sandstone Gorge & Badlands',
    description: 'Thread rocky sandstone outcrops, dust bowls, and blinding Shamal sandstorm gusts.',
    terrainSummary: 'Sandstone Rock & Deep Sand',
    laps: 1,
    winRewardCredits: 16500,
    lossConsolationCredits: 4000,
    gateRewardCredits: 260,
    weather: 'shamal_sandstorm',
    aiDifficulty: 'pro',
    aiVehicleId: 'mahindra_thar',
    recommendedEngineStage: 2,
    recommendedSuspensionStage: 2,
    recommendedTire: 'sand_paddle',
    spawnX: -92,
    spawnZ: -20,
    spawnYaw: 0.72,
    gates: [
      { id: 0, name: 'Fossil Rock Arch', x: -132, z: -52, radius: 11.5, isArchway: true },
      { id: 1, name: 'Northwest Escarpment', x: -204, z: -158, radius: 13.0 },
      { id: 2, name: 'North Rim Crest', x: -108, z: -214, radius: 12.5 },
      { id: 3, name: 'Big Red West Face', x: -14, z: -118, radius: 11.5, isArchway: true },
      { id: 4, name: 'Central Basin', x: 12, z: 20, radius: 12.0 },
      { id: 5, name: 'South Gravel Wash', x: -64, z: 146, radius: 12.5 },
      { id: 6, name: 'Hajar Canyon Gate', x: -188, z: 92, radius: 12.5 },
      { id: 7, name: 'West Badlands', x: -216, z: -32, radius: 12.5 },
    ],
  },
  {
    id: 'l5_hajar_pass',
    number: 5,
    name: 'Hajar Mountain Pass',
    region: 'Southwest Alpine Foothills',
    description: 'Attack steep winding gravel switchbacks up Hajar Pass before fast canyon descents.',
    terrainSummary: 'Mountain Gravel & Loose Shale',
    laps: 1,
    winRewardCredits: 21000,
    lossConsolationCredits: 5200,
    gateRewardCredits: 300,
    weather: 'desert_sunset',
    aiDifficulty: 'dakar',
    aiVehicleId: 'nissan_patrol',
    recommendedEngineStage: 3,
    recommendedSuspensionStage: 2,
    recommendedTire: 'rock_crawler',
    spawnX: -48,
    spawnZ: 38,
    spawnYaw: 0.85,
    gates: [
      { id: 0, name: 'Foothill Ascent', x: -86, z: 66, radius: 12.0 },
      { id: 1, name: 'Lower Switchback', x: -128, z: 98, radius: 12.0 },
      { id: 2, name: 'Hajar Saddle Gate', x: -172, z: 130, radius: 12.0 },
      { id: 3, name: 'West Canyon Shelf', x: -222, z: -18, radius: 12.5 },
      { id: 4, name: 'North Rock Ridge', x: -186, z: -172, radius: 12.5 },
      { id: 5, name: 'Northeast Bowl', x: 24, z: -136, radius: 12.5 },
      { id: 6, name: 'Camp Highway Edge', x: 46, z: 48, radius: 12.5 },
      { id: 7, name: 'South Crescent Bowl', x: -58, z: 132, radius: 11.5, isArchway: true },
    ],
  },
  {
    id: 'l6_jebel_climb',
    number: 6,
    name: 'Jebel Summit Extreme Climb',
    region: "Devil's Spine & 40m Summit Peak",
    description: 'Conquer 28-degree rock switchbacks under starlit skies up to Jebel Peak.',
    terrainSummary: 'Extreme 28° Rock Climb',
    laps: 1,
    winRewardCredits: 27000,
    lossConsolationCredits: 6800,
    gateRewardCredits: 360,
    weather: 'arabian_night',
    aiDifficulty: 'dakar',
    aiVehicleId: 'bentley_continental',
    recommendedEngineStage: 3,
    recommendedSuspensionStage: 3,
    recommendedTire: 'rock_crawler',
    spawnX: -128,
    spawnZ: 100,
    spawnYaw: 0.85,
    gates: [
      { id: 0, name: 'Hajar Trailhead', x: -172, z: 130, radius: 12.0 },
      { id: 1, name: 'Devil Spine Turn 1', x: -206, z: 158, radius: 12.5 },
      { id: 2, name: 'Jebel Peak 40m', x: -182, z: 162, radius: 13.0 },
      { id: 3, name: 'East Ridge Descent', x: -64, z: 196, radius: 12.5 },
      { id: 4, name: 'South Highway Turn', x: 74, z: 168, radius: 12.5 },
      { id: 5, name: 'Central Crossing', x: 36, z: -38, radius: 12.5 },
      { id: 6, name: 'West Gorge Run', x: -146, z: -112, radius: 12.5 },
      { id: 7, name: 'Base Approach', x: -88, z: 68, radius: 12.5 },
    ],
  },
  {
    id: 'l7_dubai_championship',
    number: 7,
    name: 'Grand Dubai Marathon',
    region: 'Full Emirate Endurance Tour',
    description: 'The ultimate 19+ km marathon across Highway, Big Red, Oasis, Canyon & Jebel Peak.',
    terrainSummary: 'All Biomes · Endurance Championship',
    laps: 1,
    winRewardCredits: 40000,
    lossConsolationCredits: 9500,
    gateRewardCredits: 450,
    weather: 'clear_sun',
    aiDifficulty: 'dakar',
    aiVehicleId: 'bugatti_chiron',
    recommendedEngineStage: 3,
    recommendedSuspensionStage: 3,
    recommendedTire: 'sand_paddle',
    spawnX: -3,
    spawnZ: 12,
    spawnYaw: 0,
    gates: [
      { id: 0, name: 'Desert Launch Gate', x: 0, z: -42, radius: 11.5, isArchway: true },
      { id: 1, name: 'North Skyline Ridge', x: 42, z: -182, radius: 12.0, isArchway: true },
      { id: 2, name: 'Northeast Dunes', x: 196, z: -148, radius: 12.5 },
      { id: 3, name: 'Oasis Shore Run', x: 158, z: -22, radius: 12.0, isArchway: true },
      { id: 4, name: 'Solar Park Sprint', x: 96, z: 98, radius: 12.0, isArchway: true },
      { id: 5, name: 'South Highway', x: -12, z: 208, radius: 12.5 },
      { id: 6, name: 'Hajar Ascent', x: -148, z: 112, radius: 12.5 },
      { id: 7, name: 'Jebel Peak Summit', x: -182, z: 162, radius: 13.0 },
      { id: 8, name: 'Fossil Rock Arch', x: -132, z: -52, radius: 12.0, isArchway: true },
      { id: 9, name: 'Northwest Plateau', x: -156, z: -194, radius: 12.5 },
    ],
  },
];

export const LEVELS: LevelDefinition[] = RAW_LEVEL_SPECS.map((spec) => ({
  ...spec,
  trackLengthKm: computeTrackLengthKm(spec.gates, spec.laps),
}));

export const LEVEL_BY_ID: Record<LevelId, LevelDefinition> = LEVELS.reduce(
  (acc, lvl) => {
    acc[lvl.id] = lvl;
    return acc;
  },
  {} as Record<LevelId, LevelDefinition>
);

export function getLevelById(id: LevelId): LevelDefinition {
  return LEVEL_BY_ID[id] ?? LEVELS[0];
}

export function getLevelIndex(id: LevelId): number {
  const idx = LEVELS.findIndex((l) => l.id === id);
  return idx >= 0 ? idx : 0;
}

export function isLevelUnlocked(levelId: LevelId, completedLevels: readonly LevelId[]): boolean {
  const idx = getLevelIndex(levelId);
  if (idx <= 0) return true;
  const prevLevel = LEVELS[idx - 1];
  return completedLevels.includes(prevLevel.id);
}

export function getHighestUnlockedLevelIndex(completedLevels: readonly LevelId[]): number {
  let highest = 0;
  for (let i = 1; i < LEVELS.length; i++) {
    if (completedLevels.includes(LEVELS[i - 1].id)) {
      highest = i;
    } else {
      break;
    }
  }
  return highest;
}

export function getNextLevel(currentId: LevelId): LevelDefinition | null {
  const idx = getLevelIndex(currentId);
  if (idx + 1 < LEVELS.length) {
    return LEVELS[idx + 1];
  }
  return null;
}
