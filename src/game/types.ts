export type VehicleId =
  | 'land_cruiser'
  | 'nissan_patrol'
  | 'mahindra_thar'
  | 'scorpio_s11'
  | 'scorpio_n'
  | 'toyota_fortuner'
  | 'maruti_swift'
  | 'bentley_continental'
  | 'bugatti_chiron';

export type VehicleCategory = 'suv' | 'hatchback' | 'hypercar' | 'luxury_gt';

export type WheelStyleId =
  | 'desert_beadlock'
  | 'split_spoke'
  | 'deep_dish_rally'
  | 'heavy_steel';

export type WheelFinishId =
  | 'satin_black'
  | 'machined_alloy'
  | 'desert_bronze'
  | 'gunmetal';

export type DrivetrainMode = '4H' | '4L' | '2WD';
export type TransmissionMode = 'auto' | 'manual';
export type GearRatioPreset = 'short' | 'balanced' | 'tall';
export type TireCompoundId = 'all_terrain' | 'mud_terrain' | 'sand_paddle' | 'rock_crawler';

export type WeatherMode =
  | 'clear_sun'
  | 'shamal_sandstorm'
  | 'desert_sunset'
  | 'arabian_night'
  | 'monsoon_rain'
  | 'mixed_playground';

export type PlaygroundId =
  | 'metro_city'
  | 'desert_oasis'
  | 'pure_highway'
  | 'mud_highway'
  | 'mountain_climb'
  | 'ice_mountain';

export interface PlaygroundSpec {
  id: PlaygroundId;
  name: string;
  shortName: string;
  desc: string;
  defaultWeather: WeatherMode;
}

export const PLAYGROUND_SPECS: Record<PlaygroundId, PlaygroundSpec> = {
  metro_city: {
    id: 'metro_city',
    name: 'Metro Horizon City',
    shortName: 'Metro Horizon',
    desc: 'Golden coastal boulevard with palm-lined skyline, turquoise yacht marina & mountain backdrop',
    defaultWeather: 'desert_sunset',
  },
  desert_oasis: {
    id: 'desert_oasis',
    name: 'Dubai Red Dunes & Oasis',
    shortName: 'Dubai Dunes',
    desc: 'Classic Al Badayer dunes, desert highway & Jebel climb',
    defaultWeather: 'clear_sun',
  },
  pure_highway: {
    id: 'pure_highway',
    name: 'Pure Desert Expressway',
    shortName: 'Pure Highway',
    desc: 'High-speed multi-lane asphalt loop & sweeping banked expressway',
    defaultWeather: 'clear_sun',
  },
  mud_highway: {
    id: 'mud_highway',
    name: 'Mud Flats & Highway',
    shortName: 'Mud & Hwy',
    desc: 'Tarmac spine flanked by deep boggy mud basins & slick off-road trails',
    defaultWeather: 'monsoon_rain',
  },
  mountain_climb: {
    id: 'mountain_climb',
    name: 'Mountain Top Hill Climb',
    shortName: 'Hill Climb',
    desc: 'High-elevation granite ridges, steep switchbacks & summit peak',
    defaultWeather: 'desert_sunset',
  },
  ice_mountain: {
    id: 'ice_mountain',
    name: 'Glacier & Ice Mountain',
    shortName: 'Ice Peak',
    desc: 'Snow-capped alpine peaks, frozen glacier basin & slick ice roads',
    defaultWeather: 'mixed_playground',
  },
};

export const PLAYGROUND_ORDER: PlaygroundId[] = [
  'metro_city',
  'pure_highway',
  'mud_highway',
  'mountain_climb',
  'ice_mountain',
  'desert_oasis',
];

export type GraphicsPreset = 'low' | 'high' | 'ultra';

export type HeadlightMode = 'auto' | 'on' | 'off';

export type TurnSignalMode = 'off' | 'left' | 'right' | 'hazard';

export type WiperMode = 'off' | 'auto' | 'on';

export type LevelId =
  | 'mc_1_bayfront_sprint'
  | 'mc_2_harbor_circuit'
  | 'mc_3_skyline_boulevard'
  | 'mc_4_oasis_plaza_drift'
  | 'mc_5_midnight_downtown'
  | 'mc_6_monsoon_embankment'
  | 'mc_7_marina_championship'
  | 'ph_1_expressway_run'
  | 'ph_2_east_ring_sprint'
  | 'ph_3_west_loop_challenge'
  | 'ph_4_twilight_oval'
  | 'ph_5_sandstorm_freeway'
  | 'ph_6_midnight_superhighway'
  | 'ph_7_apex_expressway_gp'
  | 'mh_1_tarmac_bog_sprint'
  | 'mh_2_south_mire_circuit'
  | 'mh_3_flooded_flats'
  | 'mh_4_highway_crossover'
  | 'mh_5_night_monsoon_raid'
  | 'mh_6_deep_swamp_trial'
  | 'mh_7_mud_king_enduro'
  | 'hl_1_foothills_ascent'
  | 'hl_2_granite_switchbacks'
  | 'hl_3_ridge_traverse'
  | 'hl_4_sunset_summit_run'
  | 'hl_5_storm_hairpins'
  | 'hl_6_starlight_beacon'
  | 'hl_7_alpine_king_gp'
  | 'im_1_snowbound_pass'
  | 'im_2_glacier_lake_loop'
  | 'im_3_mirror_ice_sprint'
  | 'im_4_alpine_pine_trail'
  | 'im_5_blizzard_crossing'
  | 'im_6_aurora_night_lap'
  | 'im_7_arctic_summit_gp'
  | 'l1_badayer_circuit'
  | 'l2_highway_sprint'
  | 'l3_oasis_endurance'
  | 'l4_fossil_canyon'
  | 'l5_hajar_pass'
  | 'l6_jebel_climb'
  | 'l7_dubai_championship';

export interface GraphicsSettings {
  preset: GraphicsPreset;
  postProcessing: boolean;
  adaptiveResolution: boolean;
  dayNightCycle: boolean;
  timeOfDayHours: number; // 0..24 continuous desert clock
  headlightMode: HeadlightMode;
}

export type CameraMode = 'chase' | 'close_chase' | 'hood' | 'cockpit' | 'garage';

export type AiDifficulty = 'casual' | 'pro' | 'dakar';

export type ImpactMaterial = 'rock' | 'metal' | 'wood' | 'vehicle' | 'ground';

export type EngineSoundProfile =
  | 'v8_rumble'
  | 'twin_turbo_v6'
  | 'amg_crackle'
  | 'straight_pipe';

export type MusicTrackId = 'dubai_mirage' | 'dune_basher' | 'oasis_twilight';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'free_roam' | 'race';

export type SurfaceType =
  | 'soft_sand'
  | 'compacted_sand'
  | 'gravel'
  | 'rock'
  | 'wet_sand'
  | 'asphalt'
  | 'mud'
  | 'ice'
  | 'snow';

export const VEHICLE_ORDER: VehicleId[] = [
  'land_cruiser',
  'nissan_patrol',
  'mahindra_thar',
  'scorpio_s11',
  'scorpio_n',
  'toyota_fortuner',
  'maruti_swift',
  'bentley_continental',
  'bugatti_chiron',
];

export const TIRE_COMPOUNDS: {
  id: TireCompoundId;
  name: string;
  desc: string;
}[] = [
  { id: 'all_terrain', name: 'All-Terrain Pro', desc: 'Balanced highway, gravel & dune control' },
  { id: 'sand_paddle', name: 'Desert Sand Paddle', desc: 'Maximum soft-sand flotation & dune thrust' },
  { id: 'rock_crawler', name: 'Extreme Rock Crawler', desc: 'Sticky sidewall lugs for steep summit climbs' },
  { id: 'mud_terrain', name: 'Mud-Terrain X', desc: 'High wet-sand, mud & snow evacuation' },
];

export const WHEEL_STYLES: { id: WheelStyleId; name: string; desc: string }[] = [
  { id: 'desert_beadlock', name: 'Desert Beadlock', desc: '12-bolt sand beadlock ring' },
  { id: 'split_spoke', name: 'Forged Split-Spoke', desc: 'Twin-5 forged alloy spokes' },
  { id: 'deep_dish_rally', name: 'Rally Deep-Dish', desc: 'Reinforced raid turbine dish' },
  { id: 'heavy_steel', name: 'Heavy-Duty Steel', desc: 'Expedition stamped steelie' },
];

export const WHEEL_FINISHES: { id: WheelFinishId; name: string; hex: string }[] = [
  { id: 'satin_black', name: 'Satin Black', hex: '#222529' },
  { id: 'machined_alloy', name: 'Machined Alloy', hex: '#cfd6de' },
  { id: 'desert_bronze', name: 'Desert Bronze', hex: '#9e7c4f' },
  { id: 'gunmetal', name: 'Titanium Gunmetal', hex: '#4f565f' },
];

export interface RaceRacerSummary {
  id: string;
  name: string;
  vehicleId: VehicleId;
  isPlayer: boolean;
  position: number; // 1..7
  gateIndex: number;
  speedKmh: number;
  x: number;
  z: number;
  yaw: number;
  finishSec: number | null;
  gapMeters: number; // positive = player ahead of this racer
}

export interface RaceHudState {
  active: boolean;
  countdownSec: number; // > 0 during 3-2-1 launch, 0 when racing
  elapsedSec: number;
  playerPosition: number; // 1..7
  totalRacers: number; // 7 (Player + 6 AI)
  podiumQualified: boolean; // Top 3 unlocks next level
  playerGateIndex: number;
  aiGateIndex: number;
  totalGates: number;
  currentLap: number;
  totalLaps: number;
  trackLengthKm: number;
  aiVehicleId: VehicleId;
  aiName: string;
  aiX: number;
  aiZ: number;
  aiYaw: number;
  aiSpeedKmh: number;
  gapMeters: number; // positive = player ahead, negative = AI ahead
  winner: 'player' | 'ai' | null;
  playerFinishSec: number | null;
  aiFinishSec: number | null;
  aiDifficulty: AiDifficulty;
  bestRaceTimeSec: number | null;
  racers: RaceRacerSummary[];
}

export type DamageComponentId =
  | 'frontBumper'
  | 'rearBumper'
  | 'doors'
  | 'hood'
  | 'windshield'
  | 'headlights'
  | 'wheels'
  | 'suspension'
  | 'engine'
  | 'transmission'
  | 'radiator'
  | 'brakes';

export interface DamageAlert {
  zone: 'front' | 'rear' | 'left' | 'right' | 'bottom';
  deltaPct: number;
  label: string;
  components?: string[];
  material?: ImpactMaterial;
  timestamp: number;
}

export interface DamageComponents {
  frontBumper: number; // 0..100
  rearBumper: number; // 0..100
  doors: number; // 0..100 (average of leftDoor & rightDoor)
  leftDoor: number; // 0..100
  rightDoor: number; // 0..100
  hood: number; // 0..100
  windshield: number; // 0..100
  headlights: number; // 0..100 (average of leftHeadlight & rightHeadlight)
  leftHeadlight: number; // 0..100
  rightHeadlight: number; // 0..100
  wheels: [number, number, number, number]; // FL, FR, RL, RR (0..100)
  suspension: [number, number, number, number]; // FL, FR, RL, RR (0..100)
  engine: number; // 0..100
  transmission: number; // 0..100
  radiator: number; // 0..100
  brakes: number; // 0..100
}

export interface DamageDentMap {
  front: number; // 0..1
  rear: number; // 0..1
  left: number; // 0..1
  right: number; // 0..1
  hood: number; // 0..1
}

export interface VehicleTuning {
  // Engine & Drivetrain tuning
  engineStage: 1 | 2 | 3;
  enginePower: number; // 0.75 to 1.5 multiplier
  turboBoost: number; // 0 to 1
  drivetrain: DrivetrainMode;
  gearRatio: GearRatioPreset;
  centerDiffLocked: boolean; // Mechanical center differential lock
  // Suspension & Chassis tuning
  suspensionStage: 1 | 2 | 3;
  rideHeight: number; // -0.10 to +0.28 meters
  springStiffness: number; // 0.7 to 1.5 multiplier
  damperRebound: number; // 0.7 to 1.5 multiplier
  antiRollStiffness: number; // 0.5 to 1.6 multiplier
  cgHeightOffset: number; // -0.12 to +0.18 meters relative to stock CG
  tireCompound: TireCompoundId;
  tirePressurePsi: number; // 14 (soft sand) to 36 (hardpack)
  // Paint & Wheel customization
  paintHex: string;
  wheelStyle: WheelStyleId;
  wheelFinish: WheelFinishId;
}

export interface VehicleStatsSnapshot {
  powerHp: number;
  torqueNm: number;
  topSpeedKmh: number;
  weightKg: number;
  clearanceCm: number;
  offroadScore: number; // 0..100
  climbScore: number; // 0..100
  handlingScore: number; // 0..100
}

export interface VehicleCameraOffsets {
  chaseDist: number;
  chaseHeight: number;
  closeDist: number;
  closeHeight: number;
  hoodPos: [number, number, number]; // local x, y, z relative to chassis root
  cockpitPos: [number, number, number]; // driver eye local x, y, z relative to chassis root
  garageDist: number;
}

export interface VehicleSpec {
  id: VehicleId;
  category: VehicleCategory;
  name: string;
  shortName: string;
  subtitle: string;
  engineLabel: string;
  basePowerKw: number;
  baseMassKg: number;
  cgHeight: number; // Meters above wheel hub baseline
  bodyLength: number; // Overall bumper-to-bumper length (m)
  bodyWidth: number; // Overall body width (m)
  bodyHeight: number; // Roof height above sill (m)
  maxSteerRad: number;
  steerResponse: number; // Higher = sharper steering turn-in
  wheelbase: number;
  trackWidth: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelInertia: number; // kg*m^2 per wheel assembly
  baseRestLength: number; // Suspension full droop length (m)
  baseStiffness: number; // Legacy normalized stiffness index
  baseDamping: number; // Legacy normalized damping index
  springRateNPerM: number; // True physical spring stiffness per corner (N/m)
  damperBumpNsPerM: number; // Compression damping per corner (N*s/m)
  damperReboundNsPerM: number; // Rebound damping per corner (N*s/m)
  antiRollNPerM: number; // Sway bar stiffness across axle (N/m)
  axleLsdLock: number; // 0..1 limited-slip axle locking bias
  idleRpm: number;
  maxRpm: number;
  shiftUpRpm: number;
  shiftDownRpm: number;
  torqueCurve: [number, number][]; // [rpm, torqueNm]
  caliperHex: number;
  cameraOffsets: VehicleCameraOffsets;
  defaultSoundProfile: EngineSoundProfile;
  paintOptions: { name: string; hex: string }[];
  defaultTuning: VehicleTuning;
}

export interface DamageState {
  front: number; // 0 (destroyed) to 100 (intact)
  rear: number;
  left: number;
  right: number;
  engine: number;
  suspension: number;
  tires: number;
  overall: number;
  components: DamageComponents;
  coolantTempC: number; // 88°C normal operating temp; >= 108°C overheating
  overheating: boolean;
  transmissionSlip: number; // 0..1 mechanical gear slip severity
  scratchLevel: number; // 0..1 accumulated exterior scuffs/scratches
  dentMap: DamageDentMap;
}

export interface WheelTelemetry {
  id: 'FL' | 'FR' | 'RL' | 'RR';
  localX: number;
  localY: number; // Hardpoint Y relative to chassis origin
  localZ: number;
  suspensionLength: number; // Current raycast strut length (m)
  compression: number; // 0 (full droop) to 1 (full bump)
  compressionVelocity: number; // m/s (+ compressing, - rebounding)
  contact: boolean;
  worldY: number; // Hub world Y
  rayOriginX: number;
  rayOriginY: number;
  rayOriginZ: number;
  rayEndX: number;
  rayEndY: number;
  rayEndZ: number;
  contactX: number;
  contactY: number;
  contactZ: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  springForceN: number;
  damperForceN: number;
  normalForceN: number;
  longitudinalForceN: number;
  lateralForceN: number;
  driveTorqueNm: number;
  angularVelocity: number; // rad/s
  wheelRpm: number;
  spinAngle: number;
  steerAngle: number;
  slipRatio: number; // True longitudinal slip ratio (-1.5..1.5)
  slipAngleRad: number; // True lateral slip angle (rad)
  surface: SurfaceType;
}

export interface WheelHudTelemetry {
  id: 'FL' | 'FR' | 'RL' | 'RR';
  contact: boolean;
  compressionPct: number;
  normalLoadKn: number;
  slipPct: number;
  slipAngleDeg: number;
  wheelRpm: number;
  surface: SurfaceType;
}

export interface VehiclePoseSnapshot {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  wheelSuspensionLen: [number, number, number, number];
  wheelCompression: [number, number, number, number];
  wheelSteerAngle: [number, number, number, number];
  wheelSpinAngle: [number, number, number, number];
}

export interface VehiclePhysicsState {
  // World position of chassis reference origin
  x: number;
  y: number;
  z: number;
  // World linear velocity of CG (m/s)
  vx: number;
  vy: number;
  vz: number;
  // Full 3D unit orientation quaternion (eliminates gimbal lock & supports full 360° rollovers)
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  // World angular velocity (rad/s)
  wx: number;
  wy: number;
  wz: number;
  // Derived Euler angles & body rates (for HUD, cameras, AI compatibility)
  yaw: number;
  pitch: number;
  roll: number;
  yawRate: number;
  pitchRate: number;
  rollRate: number;
  // Center of Gravity world coordinates
  cgWorldX: number;
  cgWorldY: number;
  cgWorldZ: number;
  // Steering & powertrain state
  steerAngle: number;
  speedKmh: number;
  forwardSpeed: number;
  rpm: number;
  engineTorqueNm: number;
  gear: number; // -1 = R, 1..6 = forward
  shiftCooldown: number;
  turboPsi: number; // 0..24
  throttle: number;
  brake: number;
  handbrake: boolean;
  centerDiffLocked: boolean;
  // Chassis & airborne state
  groundedWheels: number;
  airTime: number;
  isDrifting: boolean;
  isRolledOver: boolean;
  rolloverTimer: number;
  rolloverProgress: number; // 0..1 auto-recovery charge
  weightTransferLongG: number;
  weightTransferLatG: number;
  surface: SurfaceType;
  wheels: [WheelTelemetry, WheelTelemetry, WheelTelemetry, WheelTelemetry];
  damage: DamageState;
  lastImpactSeverity: number;
  lastImpactZone: 'front' | 'rear' | 'left' | 'right' | 'bottom' | null;
  lastImpactMaterial: ImpactMaterial | null;
  lastDamagedComponents: string[];
  dirtLevel: number; // 0 (clean) to 1 (desert sand-dusted rockers)
  inRepairZone: boolean;
  fuelPct: number; // 0..100
  boostPct: number; // 0..100
  boostActive: boolean;
  tireTractionPct: number; // 0..100 live effective tire grip
}

export interface InputState {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) to +1 (left)
  handbrake: boolean;
  boost: boolean;
}

export interface AudioSettings {
  muted: boolean;
  engineProfile: EngineSoundProfile;
  exhaustTone: number; // 0 (deep) to 1 (raspy)
  turboFlutter: boolean;
  engineVolume: number; // 0..1
  exhaustVolume: number; // 0..1
  turboVolume: number; // 0..1
  environmentVolume: number; // 0..1
  tireVolume: number; // 0..1
  musicPlaying: boolean;
  musicTrack: MusicTrackId;
  musicVolume: number; // 0..1
  uiVolume: number; // 0..1
  effectsVolume: number; // 0..1 legacy sync alias
  sfxVolume: number; // 0..1 legacy aggregate alias
}

export interface LandmarkInfo {
  id: string;
  name: string;
  x: number;
  z: number;
  type: 'camp' | 'oasis' | 'canyon' | 'dune' | 'tower' | 'mountain' | 'highway';
}

export interface CheckpointInfo {
  id: number;
  name: string;
  x: number;
  z: number;
  radius: number;
  collected: boolean;
}

export interface EnvironmentDebugTelemetry {
  activeChunks: number;
  totalChunks: number;
  lod0: number;
  lod1: number;
  lod2: number;
  deformedTexels: number;
  maxRutDepthCm: number;
  windSpeedMs: number;
  windHeadingDeg: number;
  activeDustClouds: number;
  activeFineSand: number;
  activeDebris: number;
  intactBarriers: number;
  totalBarriers: number;
  movingStones: number;
}

export interface FreeRoamRevenueSnapshot {
  sessionEarnedCr: number;
  distanceEarnedCr: number;
  driftEarnedCr: number;
  airEarnedCr: number;
  speedEarnedCr: number;
  comboMultiplier: number;
  activeActivity: 'drift' | 'air' | 'speed' | null;
  recentEvent: {
    label: string;
    amount: number;
    category: 'drive' | 'drift' | 'air' | 'speed';
  } | null;
}

export interface HudSnapshot {
  gameMode: GameMode;
  playground: PlaygroundId;
  levelId: LevelId;
  levelNumber: number;
  levelName: string;
  trackLengthKm: number;
  currentLap: number;
  totalLaps: number;
  credits: number;
  repairCost: number;
  speedKmh: number;
  rpm: number;
  engineTorqueNm: number;
  gear: number;
  transmissionMode: TransmissionMode;
  turboPsi: number;
  boostPct: number;
  boostActive: boolean;
  fuelPct: number;
  tireTractionPct: number;
  suspensionHealthPct: number;
  drivetrain: DrivetrainMode;
  centerDiffLocked: boolean;
  surface: SurfaceType;
  damage: DamageState;
  lastDamageAlert: DamageAlert | null;
  x: number;
  z: number;
  yaw: number;
  pitchDeg: number;
  rollDeg: number;
  distanceKm: number;
  topSpeedKmh: number;
  driftScore: number;
  bestAirTime: number;
  checkpointsCollected: number;
  checkpointsTotal: number;
  nearestLandmark: string;
  nextGateIndex: number;
  nextGateName: string;
  nextGateDistanceM: number;
  nextGateArrowDeg: number; // 0 = straight ahead, +90 = right, -90 = left
  allGatesClearedFreeRoam: boolean;
  inRepairZone: boolean;
  isDrifting: boolean;
  isRolledOver: boolean;
  rolloverProgress: number;
  airTime: number;
  weather: WeatherMode;
  timeOfDayHours: number;
  dayNightCycle: boolean;
  headlightMode: HeadlightMode;
  headlightsOn: boolean;
  hornActive: boolean;
  wipersMode: WiperMode;
  wipersActive: boolean;
  turnSignal: TurnSignalMode;
  indicatorBlinkOn: boolean;
  graphicsPreset: GraphicsPreset;
  renderScalePct: number;
  postProcessingActive: boolean;
  vehicleId: VehicleId;
  cameraMode: CameraMode;
  physicsDebug: boolean;
  wheels: [WheelHudTelemetry, WheelHudTelemetry, WheelHudTelemetry, WheelHudTelemetry];
  checkpointStates: boolean[];
  race: RaceHudState;
  freeRoam: FreeRoamRevenueSnapshot;
  envDebug?: EnvironmentDebugTelemetry;
}

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  land_cruiser: {
    id: 'land_cruiser',
    category: 'suv',
    name: 'Apex Cruiser 300',
    shortName: 'Apex 300',
    subtitle: 'Sport Off-Road Armor & Heritage Mesh Grille',
    engineLabel: '3.5L Twin-Turbo V6 · 409 HP · 650 Nm',
    basePowerKw: 305,
    baseMassKg: 2580,
    cgHeight: 0.28,
    bodyLength: 4.98,
    bodyWidth: 1.98,
    bodyHeight: 1.64,
    maxSteerRad: 0.56,
    steerResponse: 8.6,
    wheelbase: 2.88,
    trackWidth: 1.82,
    wheelRadius: 0.5,
    wheelWidth: 0.38,
    wheelInertia: 2.1,
    baseRestLength: 0.6,
    baseStiffness: 34,
    baseDamping: 6.2,
    springRateNPerM: 42500,
    damperBumpNsPerM: 4600,
    damperReboundNsPerM: 6100,
    antiRollNPerM: 18500,
    axleLsdLock: 0.58,
    idleRpm: 800,
    maxRpm: 6500,
    shiftUpRpm: 5850,
    shiftDownRpm: 2350,
    torqueCurve: [
      [800, 340],
      [1500, 520],
      [2200, 650],
      [3600, 650],
      [4800, 625],
      [5800, 540],
      [6500, 445],
    ],
    caliperHex: 0xb91c1c,
    cameraOffsets: {
      chaseDist: 8.5,
      chaseHeight: 2.75,
      closeDist: 5.7,
      closeHeight: 1.98,
      hoodPos: [0, 1.4, -0.78],
      cockpitPos: [-0.39, 1.33, 0.14],
      garageDist: 7.2,
    },
    defaultSoundProfile: 'twin_turbo_v6',
    paintOptions: [
      { name: 'Liquid Silver', hex: '#c4ccd6' },
      { name: 'Pearl White', hex: '#f1ede6' },
      { name: 'Obsidian Black', hex: '#1d2024' },
      { name: 'Crimson Red', hex: '#8f251e' },
    ],
    defaultTuning: {
      engineStage: 1,
      enginePower: 1.05,
      turboBoost: 0.65,
      drivetrain: '4H',
      gearRatio: 'balanced',
      centerDiffLocked: true,
      suspensionStage: 1,
      rideHeight: 0.13,
      springStiffness: 1.0,
      damperRebound: 1.05,
      antiRollStiffness: 1.05,
      cgHeightOffset: 0.0,
      tireCompound: 'all_terrain',
      tirePressurePsi: 18,
      paintHex: '#c4ccd6',
      wheelStyle: 'desert_beadlock',
      wheelFinish: 'satin_black',
    },
  },
  mahindra_thar: {
    id: 'mahindra_thar',
    category: 'suv',
    name: 'Kalahari Trail 4x4',
    shortName: 'Kalahari 4x4',
    subtitle: 'Short-Wheelbase Iconic 4x4 Trail Off-Roader',
    engineLabel: '2.0L Turbo I4 · 248 HP · 440 Nm',
    basePowerKw: 185,
    baseMassKg: 1820,
    cgHeight: 0.28,
    bodyLength: 4.18,
    bodyWidth: 1.88,
    bodyHeight: 1.76,
    maxSteerRad: 0.61,
    steerResponse: 10.4,
    wheelbase: 2.48,
    trackWidth: 1.76,
    wheelRadius: 0.47,
    wheelWidth: 0.35,
    wheelInertia: 1.85,
    baseRestLength: 0.62,
    baseStiffness: 32,
    baseDamping: 5.9,
    springRateNPerM: 32500,
    damperBumpNsPerM: 3750,
    damperReboundNsPerM: 5000,
    antiRollNPerM: 15800,
    axleLsdLock: 0.84,
    idleRpm: 800,
    maxRpm: 6200,
    shiftUpRpm: 5650,
    shiftDownRpm: 2200,
    torqueCurve: [
      [800, 260],
      [1500, 385],
      [2400, 440],
      [3800, 440],
      [4900, 405],
      [5700, 350],
      [6200, 295],
    ],
    caliperHex: 0xdc2626,
    cameraOffsets: {
      chaseDist: 7.9,
      chaseHeight: 2.6,
      closeDist: 5.3,
      closeHeight: 1.9,
      hoodPos: [0, 1.34, -0.58],
      cockpitPos: [-0.36, 1.32, 0.16],
      garageDist: 6.7,
    },
    defaultSoundProfile: 'v8_rumble',
    paintOptions: [
      { name: 'Stealth Black', hex: '#1a1d21' },
      { name: 'Red Rage', hex: '#b5201a' },
      { name: 'Deep Forest', hex: '#263b2d' },
      { name: 'Everest White', hex: '#eeeae0' },
    ],
    defaultTuning: {
      engineStage: 1,
      enginePower: 1.08,
      turboBoost: 0.68,
      drivetrain: '4H',
      gearRatio: 'short',
      centerDiffLocked: true,
      suspensionStage: 1,
      rideHeight: 0.1,
      springStiffness: 1.0,
      damperRebound: 1.04,
      antiRollStiffness: 1.02,
      cgHeightOffset: 0.0,
      tireCompound: 'rock_crawler',
      tirePressurePsi: 18,
      paintHex: '#1a1d21',
      wheelStyle: 'desert_beadlock',
      wheelFinish: 'satin_black',
    },
  },
  scorpio_s11: {
    id: 'scorpio_s11',
    category: 'suv',
    name: 'Stinger Classic S11',
    shortName: 'Stinger S11',
    subtitle: 'Commanding Tall-Stance Street & Highway SUV',
    engineLabel: '2.2L Turbo Diesel · 295 HP · 520 Nm',
    basePowerKw: 220,
    baseMassKg: 2120,
    cgHeight: 0.3,
    bodyLength: 4.52,
    bodyWidth: 1.88,
    bodyHeight: 1.86,
    maxSteerRad: 0.58,
    steerResponse: 9.2,
    wheelbase: 2.68,
    trackWidth: 1.76,
    wheelRadius: 0.46,
    wheelWidth: 0.34,
    wheelInertia: 1.95,
    baseRestLength: 0.58,
    baseStiffness: 34,
    baseDamping: 6.2,
    springRateNPerM: 37500,
    damperBumpNsPerM: 4300,
    damperReboundNsPerM: 5700,
    antiRollNPerM: 18800,
    axleLsdLock: 0.62,
    idleRpm: 780,
    maxRpm: 5800,
    shiftUpRpm: 5250,
    shiftDownRpm: 2050,
    torqueCurve: [
      [780, 310],
      [1400, 455],
      [2200, 520],
      [3400, 515],
      [4400, 465],
      [5300, 395],
      [5800, 330],
    ],
    caliperHex: 0xb91c1c,
    cameraOffsets: {
      chaseDist: 8.3,
      chaseHeight: 2.75,
      closeDist: 5.5,
      closeHeight: 2.02,
      hoodPos: [0, 1.4, -0.68],
      cockpitPos: [-0.37, 1.38, 0.14],
      garageDist: 7.0,
    },
    defaultSoundProfile: 'v8_rumble',
    paintOptions: [
      { name: 'Napoli Black', hex: '#14161a' },
      { name: 'Pearl White', hex: '#f2f0ea' },
      { name: 'Galaxy Grey', hex: '#535a63' },
      { name: 'Molten Red', hex: '#9e1f1c' },
    ],
    defaultTuning: {
      engineStage: 1,
      enginePower: 1.08,
      turboBoost: 0.65,
      drivetrain: '4H',
      gearRatio: 'balanced',
      centerDiffLocked: true,
      suspensionStage: 1,
      rideHeight: 0.08,
      springStiffness: 1.04,
      damperRebound: 1.06,
      antiRollStiffness: 1.12,
      cgHeightOffset: 0.0,
      tireCompound: 'all_terrain',
      tirePressurePsi: 22,
      paintHex: '#14161a',
      wheelStyle: 'split_spoke',
      wheelFinish: 'machined_alloy',
    },
  },
  scorpio_n: {
    id: 'scorpio_n',
    category: 'suv',
    name: 'Stinger X-Line AWD',
    shortName: 'Stinger X-Line',
    subtitle: 'Modern 4x4 Flagship SUV with Sculpted Presence',
    engineLabel: '2.2L Turbo AWD · 355 HP · 580 Nm',
    basePowerKw: 265,
    baseMassKg: 2240,
    cgHeight: 0.27,
    bodyLength: 4.72,
    bodyWidth: 1.96,
    bodyHeight: 1.78,
    maxSteerRad: 0.57,
    steerResponse: 9.6,
    wheelbase: 2.76,
    trackWidth: 1.82,
    wheelRadius: 0.48,
    wheelWidth: 0.36,
    wheelInertia: 2.05,
    baseRestLength: 0.58,
    baseStiffness: 35,
    baseDamping: 6.4,
    springRateNPerM: 40500,
    damperBumpNsPerM: 4550,
    damperReboundNsPerM: 6050,
    antiRollNPerM: 20500,
    axleLsdLock: 0.72,
    idleRpm: 790,
    maxRpm: 6300,
    shiftUpRpm: 5700,
    shiftDownRpm: 2250,
    torqueCurve: [
      [790, 340],
      [1500, 495],
      [2400, 580],
      [3800, 580],
      [4900, 535],
      [5800, 455],
      [6300, 385],
    ],
    caliperHex: 0xd97706,
    cameraOffsets: {
      chaseDist: 8.4,
      chaseHeight: 2.72,
      closeDist: 5.6,
      closeHeight: 1.98,
      hoodPos: [0, 1.36, -0.74],
      cockpitPos: [-0.38, 1.34, 0.14],
      garageDist: 7.1,
    },
    defaultSoundProfile: 'twin_turbo_v6',
    paintOptions: [
      { name: 'Deep Forest', hex: '#1c3027' },
      { name: 'Dazzling Silver', hex: '#b7bec7' },
      { name: 'Napoli Black', hex: '#16181d' },
      { name: 'Grand Canyon', hex: '#8f4a24' },
    ],
    defaultTuning: {
      engineStage: 1,
      enginePower: 1.1,
      turboBoost: 0.72,
      drivetrain: '4H',
      gearRatio: 'balanced',
      centerDiffLocked: true,
      suspensionStage: 1,
      rideHeight: 0.08,
      springStiffness: 1.06,
      damperRebound: 1.08,
      antiRollStiffness: 1.14,
      cgHeightOffset: 0.0,
      tireCompound: 'all_terrain',
      tirePressurePsi: 22,
      paintHex: '#1c3027',
      wheelStyle: 'split_spoke',
      wheelFinish: 'machined_alloy',
    },
  },
  toyota_fortuner: {
    id: 'toyota_fortuner',
    category: 'suv',
    name: 'Vanguard Legender',
    shortName: 'Vanguard GT',
    subtitle: 'Executive 4x4 Flagship with Sharp Sport Aero',
    engineLabel: '2.8L Turbo Diesel · 395 HP · 635 Nm',
    basePowerKw: 295,
    baseMassKg: 2320,
    cgHeight: 0.27,
    bodyLength: 4.84,
    bodyWidth: 1.92,
    bodyHeight: 1.74,
    maxSteerRad: 0.57,
    steerResponse: 9.7,
    wheelbase: 2.78,
    trackWidth: 1.8,
    wheelRadius: 0.48,
    wheelWidth: 0.35,
    wheelInertia: 2.08,
    baseRestLength: 0.58,
    baseStiffness: 36,
    baseDamping: 6.5,
    springRateNPerM: 42000,
    damperBumpNsPerM: 4700,
    damperReboundNsPerM: 6200,
    antiRollNPerM: 21200,
    axleLsdLock: 0.7,
    idleRpm: 780,
    maxRpm: 6400,
    shiftUpRpm: 5800,
    shiftDownRpm: 2300,
    torqueCurve: [
      [780, 360],
      [1500, 535],
      [2400, 635],
      [3800, 635],
      [5000, 585],
      [5900, 505],
      [6400, 425],
    ],
    caliperHex: 0xef4444,
    cameraOffsets: {
      chaseDist: 8.5,
      chaseHeight: 2.7,
      closeDist: 5.7,
      closeHeight: 1.96,
      hoodPos: [0, 1.35, -0.76],
      cockpitPos: [-0.38, 1.32, 0.14],
      garageDist: 7.2,
    },
    defaultSoundProfile: 'twin_turbo_v6',
    paintOptions: [
      { name: 'Platinum Pearl', hex: '#f4f2ec' },
      { name: 'Attitude Black', hex: '#15171c' },
      { name: 'Phantom Brown', hex: '#4a3c35' },
      { name: 'Crystal Silver', hex: '#c9cfd6' },
    ],
    defaultTuning: {
      engineStage: 1,
      enginePower: 1.1,
      turboBoost: 0.74,
      drivetrain: '4H',
      gearRatio: 'balanced',
      centerDiffLocked: true,
      suspensionStage: 1,
      rideHeight: 0.07,
      springStiffness: 1.08,
      damperRebound: 1.08,
      antiRollStiffness: 1.15,
      cgHeightOffset: 0.0,
      tireCompound: 'all_terrain',
      tirePressurePsi: 23,
      paintHex: '#f4f2ec',
      wheelStyle: 'split_spoke',
      wheelFinish: 'gunmetal',
    },
  },
  maruti_swift: {
    id: 'maruti_swift',
    category: 'hatchback',
    name: 'Sprint RS Turbo',
    shortName: 'Sprint RS',
    subtitle: 'Featherweight Pocket Rocket Urban Hatchback',
    engineLabel: '1.4L Turbo I4 · 255 HP · 360 Nm',
    basePowerKw: 190,
    baseMassKg: 1120,
    cgHeight: 0.2,
    bodyLength: 3.92,
    bodyWidth: 1.76,
    bodyHeight: 1.42,
    maxSteerRad: 0.62,
    steerResponse: 12.4,
    wheelbase: 2.48,
    trackWidth: 1.66,
    wheelRadius: 0.35,
    wheelWidth: 0.25,
    wheelInertia: 1.18,
    baseRestLength: 0.44,
    baseStiffness: 34,
    baseDamping: 6.2,
    springRateNPerM: 28500,
    damperBumpNsPerM: 3250,
    damperReboundNsPerM: 4300,
    antiRollNPerM: 17500,
    axleLsdLock: 0.55,
    idleRpm: 880,
    maxRpm: 7200,
    shiftUpRpm: 6650,
    shiftDownRpm: 2700,
    torqueCurve: [
      [880, 195],
      [1800, 310],
      [2800, 360],
      [4600, 365],
      [5800, 335],
      [6700, 285],
      [7200, 240],
    ],
    caliperHex: 0xdc2626,
    cameraOffsets: {
      chaseDist: 7.2,
      chaseHeight: 2.25,
      closeDist: 4.8,
      closeHeight: 1.68,
      hoodPos: [0, 1.12, -0.58],
      cockpitPos: [-0.34, 1.09, 0.12],
      garageDist: 6.1,
    },
    defaultSoundProfile: 'twin_turbo_v6',
    paintOptions: [
      { name: 'Solid Fire Red', hex: '#c9221d' },
      { name: 'Arctic White', hex: '#f2f1ec' },
      { name: 'Champion Yellow', hex: '#e0b319' },
      { name: 'Midnight Blue', hex: '#1c386e' },
    ],
    defaultTuning: {
      engineStage: 1,
      enginePower: 1.08,
      turboBoost: 0.75,
      drivetrain: '4H',
      gearRatio: 'short',
      centerDiffLocked: false,
      suspensionStage: 1,
      rideHeight: 0.0,
      springStiffness: 1.12,
      damperRebound: 1.1,
      antiRollStiffness: 1.22,
      cgHeightOffset: -0.02,
      tireCompound: 'all_terrain',
      tirePressurePsi: 28,
      paintHex: '#c9221d',
      wheelStyle: 'split_spoke',
      wheelFinish: 'satin_black',
    },
  },
  bugatti_chiron: {
    id: 'bugatti_chiron',
    category: 'hypercar',
    name: 'Veloce W16 Hyper',
    shortName: 'Veloce W16',
    subtitle: 'Quad-Turbo W16 Apex Hypercar & Active Aero Wing',
    engineLabel: '8.0L Quad-Turbo W16 · 1578 HP · 1600 Nm',
    basePowerKw: 1160,
    baseMassKg: 1995,
    cgHeight: 0.16,
    bodyLength: 4.58,
    bodyWidth: 2.08,
    bodyHeight: 1.18,
    maxSteerRad: 0.56,
    steerResponse: 13.2,
    wheelbase: 2.72,
    trackWidth: 1.94,
    wheelRadius: 0.38,
    wheelWidth: 0.34,
    wheelInertia: 1.65,
    baseRestLength: 0.42,
    baseStiffness: 46,
    baseDamping: 8.2,
    springRateNPerM: 64000,
    damperBumpNsPerM: 6800,
    damperReboundNsPerM: 8800,
    antiRollNPerM: 36000,
    axleLsdLock: 0.88,
    idleRpm: 920,
    maxRpm: 7400,
    shiftUpRpm: 6950,
    shiftDownRpm: 2900,
    torqueCurve: [
      [920, 780],
      [1800, 1280],
      [2600, 1600],
      [4800, 1600],
      [6200, 1520],
      [7000, 1340],
      [7400, 1180],
    ],
    caliperHex: 0x0284c7,
    cameraOffsets: {
      chaseDist: 7.7,
      chaseHeight: 2.15,
      closeDist: 5.2,
      closeHeight: 1.56,
      hoodPos: [0, 0.96, -0.78],
      cockpitPos: [-0.36, 0.94, 0.12],
      garageDist: 6.6,
    },
    defaultSoundProfile: 'amg_crackle',
    paintOptions: [
      { name: 'French Racing Blue', hex: '#1856c9' },
      { name: 'Nocturne Black', hex: '#16181e' },
      { name: 'Glacier White', hex: '#edf0f5' },
      { name: 'Italian Red', hex: '#b81820' },
    ],
    defaultTuning: {
      engineStage: 1,
      enginePower: 1.16,
      turboBoost: 0.96,
      drivetrain: '4H',
      gearRatio: 'tall',
      centerDiffLocked: true,
      suspensionStage: 2,
      rideHeight: -0.02,
      springStiffness: 1.24,
      damperRebound: 1.2,
      antiRollStiffness: 1.35,
      cgHeightOffset: -0.04,
      tireCompound: 'all_terrain',
      tirePressurePsi: 30,
      paintHex: '#1856c9',
      wheelStyle: 'split_spoke',
      wheelFinish: 'machined_alloy',
    },
  },
  bentley_continental: {
    id: 'bentley_continental',
    category: 'luxury_gt',
    name: 'Monarch GT W12',
    shortName: 'Monarch GT',
    subtitle: 'Handcrafted W12 Grand Tourer Coupe',
    engineLabel: '6.0L Twin-Turbo W12 · 659 HP · 900 Nm',
    basePowerKw: 495,
    baseMassKg: 2180,
    cgHeight: 0.19,
    bodyLength: 4.86,
    bodyWidth: 2.0,
    bodyHeight: 1.32,
    maxSteerRad: 0.56,
    steerResponse: 11.4,
    wheelbase: 2.86,
    trackWidth: 1.86,
    wheelRadius: 0.39,
    wheelWidth: 0.31,
    wheelInertia: 1.72,
    baseRestLength: 0.44,
    baseStiffness: 42,
    baseDamping: 7.6,
    springRateNPerM: 56000,
    damperBumpNsPerM: 6000,
    damperReboundNsPerM: 7900,
    antiRollNPerM: 29500,
    axleLsdLock: 0.76,
    idleRpm: 760,
    maxRpm: 6800,
    shiftUpRpm: 6300,
    shiftDownRpm: 2400,
    torqueCurve: [
      [760, 480],
      [1500, 760],
      [2200, 900],
      [4400, 900],
      [5600, 825],
      [6400, 710],
      [6800, 610],
    ],
    caliperHex: 0xd97706,
    cameraOffsets: {
      chaseDist: 8.1,
      chaseHeight: 2.28,
      closeDist: 5.5,
      closeHeight: 1.66,
      hoodPos: [0, 1.04, -0.82],
      cockpitPos: [-0.37, 1.01, 0.16],
      garageDist: 6.9,
    },
    defaultSoundProfile: 'v8_rumble',
    paintOptions: [
      { name: 'British Racing Green', hex: '#133827' },
      { name: 'Onyx Black', hex: '#15171c' },
      { name: 'Glacier Silver', hex: '#d5dae0' },
      { name: 'Royal Burgundy', hex: '#5c1624' },
    ],
    defaultTuning: {
      engineStage: 1,
      enginePower: 1.12,
      turboBoost: 0.85,
      drivetrain: '4H',
      gearRatio: 'tall',
      centerDiffLocked: true,
      suspensionStage: 2,
      rideHeight: 0.0,
      springStiffness: 1.18,
      damperRebound: 1.16,
      antiRollStiffness: 1.28,
      cgHeightOffset: -0.03,
      tireCompound: 'all_terrain',
      tirePressurePsi: 29,
      paintHex: '#133827',
      wheelStyle: 'split_spoke',
      wheelFinish: 'machined_alloy',
    },
  },
  nissan_patrol: {
    id: 'nissan_patrol',
    category: 'suv',
    name: 'Horizon Armada V8',
    shortName: 'Armada V8',
    subtitle: 'Full-Size V8 Flagship with V-Chrome & Luxury Trim',
    engineLabel: '5.6L V8 Platinum · 428 HP · 720 Nm',
    basePowerKw: 345,
    baseMassKg: 2680,
    cgHeight: 0.31,
    bodyLength: 5.17,
    bodyWidth: 2.0,
    bodyHeight: 1.76,
    maxSteerRad: 0.58,
    steerResponse: 8.1,
    wheelbase: 3.04,
    trackWidth: 1.88,
    wheelRadius: 0.5,
    wheelWidth: 0.38,
    wheelInertia: 2.35,
    baseRestLength: 0.66,
    baseStiffness: 32,
    baseDamping: 5.8,
    springRateNPerM: 40500,
    damperBumpNsPerM: 4400,
    damperReboundNsPerM: 5800,
    antiRollNPerM: 16200,
    axleLsdLock: 0.66,
    idleRpm: 780,
    maxRpm: 6700,
    shiftUpRpm: 6150,
    shiftDownRpm: 2500,
    torqueCurve: [
      [780, 390],
      [1600, 560],
      [2800, 680],
      [4200, 725],
      [5400, 695],
      [6200, 610],
      [6700, 515],
    ],
    caliperHex: 0xd97706,
    cameraOffsets: {
      chaseDist: 8.8,
      chaseHeight: 2.85,
      closeDist: 6.0,
      closeHeight: 2.08,
      hoodPos: [0, 1.4, -0.78],
      cockpitPos: [-0.41, 1.36, 0.14],
      garageDist: 7.5,
    },
    defaultSoundProfile: 'v8_rumble',
    paintOptions: [
      { name: 'Ice Silver', hex: '#aeb9c6' },
      { name: 'Dubai Pearl', hex: '#ebe7de' },
      { name: 'Midnight Navy', hex: '#1e2c42' },
      { name: 'Obsidian Black', hex: '#1b1e24' },
    ],
    defaultTuning: {
      engineStage: 1,
      enginePower: 1.12,
      turboBoost: 0.55,
      drivetrain: '4H',
      gearRatio: 'short',
      centerDiffLocked: true,
      suspensionStage: 1,
      rideHeight: 0.12,
      springStiffness: 0.96,
      damperRebound: 1.0,
      antiRollStiffness: 0.95,
      cgHeightOffset: 0.0,
      tireCompound: 'sand_paddle',
      tirePressurePsi: 16,
      paintHex: '#aeb9c6',
      wheelStyle: 'split_spoke',
      wheelFinish: 'machined_alloy',
    },
  },
};

export const WEATHER_LABELS: Record<WeatherMode, { name: string; desc: string }> = {
  clear_sun: { name: 'Sunny', desc: 'Crisp sky & sunlit horizon' },
  desert_sunset: { name: 'Golden Sunset', desc: 'Low amber sun & glowing skyline' },
  shamal_sandstorm: { name: 'Sandstorm', desc: 'Shamal gusts, low visibility & haze' },
  arabian_night: { name: 'Night', desc: 'Starlit sky & full LED beams' },
  monsoon_rain: { name: 'Rain', desc: 'Heavy squall, slick roads & thunder' },
  mixed_playground: {
    name: 'Mixed Sun & Rain',
    desc: 'Dynamic shifting sunlight, golden rays & passing rain squalls',
  },
};

export const GRAPHICS_PRESET_LABELS: Record<
  GraphicsPreset,
  { name: string; desc: string }
> = {
  low: { name: 'LOW', desc: 'Fast frame pacing · Smooth performance' },
  high: { name: 'HIGH', desc: 'Crisp reflections · Balanced lighting & shadows' },
  ultra: { name: 'ULTRA', desc: 'Maximum detail · Full cinematic lighting' },
};

export const MUSIC_TRACKS: { id: MusicTrackId; title: string; subtitle: string; bpm: number }[] = [
  { id: 'dubai_mirage', title: 'Horizon Mirage', subtitle: 'Desert Oud & Sunset Chill', bpm: 94 },
  { id: 'dune_basher', title: 'Apex Runner', subtitle: 'High-Tempo Street & Rally Groove', bpm: 124 },
  { id: 'oasis_twilight', title: 'Oasis Twilight', subtitle: 'Ambient Horizon Pads', bpm: 78 },
];

export const ENGINE_SOUND_PROFILES: { id: EngineSoundProfile; label: string; desc: string }[] = [
  { id: 'v8_rumble', label: 'V8 Rumble', desc: 'Deep cross-plane muscular burble' },
  { id: 'twin_turbo_v6', label: 'Twin-Turbo V6', desc: 'Crisp spool whine & BOV flutter' },
  { id: 'amg_crackle', label: 'V8 Sport Crackle', desc: 'Snarling sport exhaust with overrun pops' },
  { id: 'straight_pipe', label: 'Straight-Pipe', desc: 'Raw open-header race roar' },
];
