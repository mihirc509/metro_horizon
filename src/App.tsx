import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';
import { Analytics } from '@vercel/analytics/react';
import { GarageDrawer } from './components/GarageDrawer';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { WeatherAudioDrawer } from './components/WeatherAudioDrawer';
import { WORLD_VISUALS, preloadWorldVisuals } from './components/worldVisuals';
import {
  FREE_STARTER_VEHICLE,
  INITIAL_CREDITS,
  STARTER_WORLD,
  VEHICLE_PRICES,
  WORLD_PRICES,
  createInitialOwnedUpgrades,
  hasOwnedUpgrade,
  isWorldUnlocked,
  type OwnedUpgradesMap,
} from './game/economy';
import {
  notifyCrazyGamesGameplayStart,
  notifyCrazyGamesGameplayStop,
  notifyCrazyGamesHappytime,
  notifyCrazyGamesLoadingStart,
  notifyCrazyGamesLoadingStop,
  subscribeCrazyGamesMuteAudio,
} from './game/crazygamesSdk';
import { OffroadGameEngine, type GameOverReason } from './game/engine';
import {
  ALL_STAGES,
  STAGES_BY_WORLD,
  areAllWorldStagesCompleted,
  getCompletedCountForWorld,
  getHighestUnlockedStageForWorld,
  getLevelById,
  getLevelIndex,
  getNextLevel,
  getNextWorld,
  getPreviousWorld,
  getStagesForWorld,
  isLevelUnlocked,
} from './game/levels';
import { createHealthyDamage } from './game/physics';
import { DEFAULT_WEATHER_TIME_HOURS } from './game/rendering';
import {
  PLAYGROUND_ORDER,
  PLAYGROUND_SPECS,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
  type AiDifficulty,
  type AudioSettings,
  type CameraMode,
  type GameMode,
  type GamePhase,
  type GraphicsSettings,
  type HudSnapshot,
  type LevelId,
  type PlaygroundId,
  type TransmissionMode,
  type TurnSignalMode,
  type VehicleId,
  type VehicleTuning,
  type WeatherMode,
} from './game/types';

const STORAGE_KEY = 'red_dunes_dubai_4x4_v2';
const LEGACY_STORAGE_KEY = 'red_dunes_dubai_4x4_v1';

export type ActiveDrawer = 'none' | 'garage' | 'worlds' | 'weather' | 'audio';

interface SavedConfig {
  vehicleId: VehicleId;
  tunings: Record<VehicleId, VehicleTuning>;
  audio: AudioSettings;
  weather: WeatherMode;
  graphics: GraphicsSettings;
  aiDifficulty: AiDifficulty;
  transmissionMode: TransmissionMode;
  bestRaceTimeSec: number | null;
  credits: number;
  unlockedVehicles: VehicleId[];
  unlockedWorlds: PlaygroundId[];
  ownedUpgrades: OwnedUpgradesMap;
  completedLevels: LevelId[];
  selectedLevelId: LevelId;
}

function cameraLabel(mode: CameraMode): string {
  switch (mode) {
    case 'chase':
      return 'Chase View';
    case 'close_chase':
      return 'Close Chase';
    case 'hood':
      return 'Hood View';
    case 'cockpit':
      return 'Cockpit View';
    case 'garage':
      return 'Garage Orbit';
  }
}

function buildDefaultTunings(): Record<VehicleId, VehicleTuning> {
  const map = {} as Record<VehicleId, VehicleTuning>;
  for (const id of VEHICLE_ORDER) {
    map[id] = { ...VEHICLE_SPECS[id].defaultTuning };
  }
  return map;
}

function buildDefaultAudio(): AudioSettings {
  return {
    muted: false,
    engineProfile: VEHICLE_SPECS.land_cruiser.defaultSoundProfile,
    exhaustTone: 0.45,
    turboFlutter: true,
    engineVolume: 0.78,
    exhaustVolume: 0.74,
    turboVolume: 0.72,
    environmentVolume: 0.72,
    tireVolume: 0.7,
    musicPlaying: true,
    musicTrack: 'dubai_mirage',
    musicVolume: 0.52,
    uiVolume: 0.75,
    effectsVolume: 0.75,
    sfxVolume: 0.75,
  };
}

function loadSavedConfig(): SavedConfig {
  const defaultTunings = buildDefaultTunings();
  const defaultAudio = buildDefaultAudio();
  const defaultOwned = createInitialOwnedUpgrades();
  const starterStage = STAGES_BY_WORLD[STARTER_WORLD][0].id;
  const defaults: SavedConfig = {
    vehicleId: FREE_STARTER_VEHICLE,
    tunings: defaultTunings,
    audio: defaultAudio,
    weather: 'desert_sunset',
    graphics: {
      preset: 'high',
      postProcessing: true,
      adaptiveResolution: true,
      dayNightCycle: false,
      timeOfDayHours: DEFAULT_WEATHER_TIME_HOURS.desert_sunset,
      headlightMode: 'auto',
    },
    aiDifficulty: 'pro',
    transmissionMode: 'auto',
    bestRaceTimeSec: null,
    credits: INITIAL_CREDITS,
    unlockedVehicles: [FREE_STARTER_VEHICLE],
    unlockedWorlds: [STARTER_WORLD],
    ownedUpgrades: defaultOwned,
    completedLevels: [],
    selectedLevelId: starterStage,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedConfig>;
    const validDiff: AiDifficulty =
      parsed.aiDifficulty === 'casual' ||
      parsed.aiDifficulty === 'pro' ||
      parsed.aiDifficulty === 'dakar'
        ? parsed.aiDifficulty
        : defaults.aiDifficulty;

    const mergedTunings = buildDefaultTunings();
    for (const id of VEHICLE_ORDER) {
      if (parsed.tunings?.[id]) {
        mergedTunings[id] = { ...defaultTunings[id], ...parsed.tunings[id] };
      }
    }
    if (
      mergedTunings.land_cruiser.paintHex.toLowerCase() === '#f1ede6' &&
      mergedTunings.land_cruiser.wheelFinish === 'gunmetal'
    ) {
      mergedTunings.land_cruiser.paintHex = defaultTunings.land_cruiser.paintHex;
      mergedTunings.land_cruiser.wheelFinish = defaultTunings.land_cruiser.wheelFinish;
    }
    // Upgrade legacy default Apex 300 street wheel setup to off-road beadlock stance
    if (
      mergedTunings.land_cruiser.wheelStyle === 'split_spoke' &&
      mergedTunings.land_cruiser.paintHex.toLowerCase() === '#c4ccd6'
    ) {
      mergedTunings.land_cruiser.wheelStyle = defaultTunings.land_cruiser.wheelStyle;
      mergedTunings.land_cruiser.rideHeight = defaultTunings.land_cruiser.rideHeight;
    }
    if (
      mergedTunings.nissan_patrol.paintHex.toLowerCase() === '#ebe7de' &&
      mergedTunings.nissan_patrol.wheelStyle === 'desert_beadlock'
    ) {
      mergedTunings.nissan_patrol.paintHex = defaultTunings.nissan_patrol.paintHex;
      mergedTunings.nissan_patrol.wheelStyle = defaultTunings.nissan_patrol.wheelStyle;
    }

    const parsedWeather = parsed.weather ?? defaults.weather;
    const parsedHeadlight =
      parsed.graphics?.headlightMode === 'auto' ||
      parsed.graphics?.headlightMode === 'on' ||
      parsed.graphics?.headlightMode === 'off'
        ? parsed.graphics.headlightMode
        : defaults.graphics.headlightMode;

    const rawAudio = parsed.audio ?? ({} as Partial<AudioSettings>);
    const effectsVol =
      typeof rawAudio.uiVolume === 'number'
        ? rawAudio.uiVolume
        : typeof rawAudio.effectsVolume === 'number'
          ? rawAudio.effectsVolume
          : typeof rawAudio.sfxVolume === 'number'
            ? rawAudio.sfxVolume
            : defaultAudio.uiVolume;

    const unlockedList: VehicleId[] = Array.isArray(parsed.unlockedVehicles)
      ? Array.from(
          new Set<VehicleId>([
            FREE_STARTER_VEHICLE,
            ...parsed.unlockedVehicles.filter((v): v is VehicleId => v in VEHICLE_SPECS),
          ])
        )
      : [FREE_STARTER_VEHICLE];

    const completedList: LevelId[] = Array.isArray(parsed.completedLevels)
      ? Array.from(
          new Set<LevelId>(
            parsed.completedLevels.filter((id): id is LevelId =>
              ALL_STAGES.some((lvl) => lvl.id === id)
            )
          )
        )
      : [];

    const savedWorlds: PlaygroundId[] = Array.isArray(parsed.unlockedWorlds)
      ? parsed.unlockedWorlds.filter((w): w is PlaygroundId => PLAYGROUND_ORDER.includes(w))
      : [];
    const unlockedWorldsList = Array.from(new Set<PlaygroundId>([STARTER_WORLD, ...savedWorlds]));
    for (const pg of PLAYGROUND_ORDER) {
      if (isWorldUnlocked(pg, unlockedWorldsList, completedList) && !unlockedWorldsList.includes(pg)) {
        unlockedWorldsList.push(pg);
      }
    }

    const candidateLevel =
      parsed.selectedLevelId && ALL_STAGES.some((l) => l.id === parsed.selectedLevelId)
        ? parsed.selectedLevelId
        : starterStage;
    const candidateWorld = getLevelById(candidateLevel).playgroundId;
    const selectedLevelId =
      isWorldUnlocked(candidateWorld, unlockedWorldsList, completedList) &&
      isLevelUnlocked(candidateLevel, completedList)
        ? candidateLevel
        : getHighestUnlockedStageForWorld(STARTER_WORLD, completedList).id;

    const candidateVehicle =
      parsed.vehicleId && unlockedList.includes(parsed.vehicleId)
        ? parsed.vehicleId
        : FREE_STARTER_VEHICLE;

    const mergedOwned: OwnedUpgradesMap = { ...defaultOwned };
    if (parsed.ownedUpgrades) {
      for (const id of VEHICLE_ORDER) {
        if (Array.isArray(parsed.ownedUpgrades[id])) {
          mergedOwned[id] = Array.from(
            new Set([...defaultOwned[id], ...parsed.ownedUpgrades[id]])
          );
        }
      }
    }

    return {
      vehicleId: candidateVehicle,
      tunings: mergedTunings,
      audio: {
        ...defaultAudio,
        ...rawAudio,
        turboVolume:
          typeof rawAudio.turboVolume === 'number'
            ? rawAudio.turboVolume
            : defaultAudio.turboVolume,
        tireVolume:
          typeof rawAudio.tireVolume === 'number'
            ? rawAudio.tireVolume
            : defaultAudio.tireVolume,
        uiVolume: effectsVol,
        effectsVolume: effectsVol,
        sfxVolume: effectsVol,
      },
      weather: parsedWeather,
      graphics: {
        preset: 'high',
        postProcessing: true,
        adaptiveResolution: true,
        dayNightCycle:
          typeof parsed.graphics?.dayNightCycle === 'boolean'
            ? parsed.graphics.dayNightCycle
            : defaults.graphics.dayNightCycle,
        timeOfDayHours:
          typeof parsed.graphics?.timeOfDayHours === 'number' &&
          Number.isFinite(parsed.graphics.timeOfDayHours)
            ? parsed.graphics.timeOfDayHours
            : DEFAULT_WEATHER_TIME_HOURS[parsedWeather],
        headlightMode: parsedHeadlight,
      },
      aiDifficulty: validDiff,
      transmissionMode: parsed.transmissionMode === 'manual' ? 'manual' : 'auto',
      bestRaceTimeSec:
        typeof parsed.bestRaceTimeSec === 'number' && Number.isFinite(parsed.bestRaceTimeSec)
          ? parsed.bestRaceTimeSec
          : null,
      credits:
        typeof parsed.credits === 'number' && Number.isFinite(parsed.credits)
          ? Math.max(0, Math.round(parsed.credits))
          : INITIAL_CREDITS,
      unlockedVehicles: unlockedList,
      unlockedWorlds: unlockedWorldsList,
      ownedUpgrades: mergedOwned,
      completedLevels: completedList,
      selectedLevelId,
    };
  } catch {
    return defaults;
  }
}

function initialHud(
  vehicleId: VehicleId,
  weather: WeatherMode,
  graphics: GraphicsSettings,
  gameMode: GameMode,
  aiDifficulty: AiDifficulty,
  bestRaceTimeSec: number | null,
  levelId: LevelId,
  credits: number
): HudSnapshot {
  const defaultTuning = VEHICLE_SPECS[vehicleId].defaultTuning;
  const lvl = getLevelById(levelId);
  const totalStageGates = lvl.gates.length * (gameMode === 'race' ? lvl.laps : 1);
  return {
    gameMode,
    playground: lvl.playgroundId,
    levelId: lvl.id,
    levelNumber: lvl.number,
    levelName: lvl.name,
    trackLengthKm: lvl.trackLengthKm,
    currentLap: 1,
    totalLaps: gameMode === 'race' ? lvl.laps : 1,
    credits,
    repairCost: 0,
    speedKmh: 0,
    rpm: 850,
    gear: 1,
    transmissionMode: 'auto',
    turboPsi: 0,
    boostPct: 100,
    boostActive: false,
    fuelPct: 100,
    tireTractionPct: 96,
    suspensionHealthPct: 100,
    engineTorqueNm: 0,
    drivetrain: defaultTuning.drivetrain,
    centerDiffLocked: defaultTuning.centerDiffLocked,
    surface: 'asphalt',
    damage: createHealthyDamage(),
    lastDamageAlert: null,
    x: lvl.spawnX,
    z: lvl.spawnZ,
    yaw: lvl.spawnYaw,
    pitchDeg: 0,
    rollDeg: 0,
    isRolledOver: false,
    rolloverProgress: 0,
    physicsDebug: false,
    wheels: [
      { id: 'FL', contact: true, compressionPct: 22, normalLoadKn: 6.4, slipPct: 0, slipAngleDeg: 0, wheelRpm: 0, surface: 'asphalt' },
      { id: 'FR', contact: true, compressionPct: 22, normalLoadKn: 6.4, slipPct: 0, slipAngleDeg: 0, wheelRpm: 0, surface: 'asphalt' },
      { id: 'RL', contact: true, compressionPct: 22, normalLoadKn: 6.4, slipPct: 0, slipAngleDeg: 0, wheelRpm: 0, surface: 'asphalt' },
      { id: 'RR', contact: true, compressionPct: 22, normalLoadKn: 6.4, slipPct: 0, slipAngleDeg: 0, wheelRpm: 0, surface: 'asphalt' },
    ],
    distanceKm: 0,
    topSpeedKmh: 0,
    driftScore: 0,
    bestAirTime: 0,
    checkpointsCollected: 0,
    checkpointsTotal: totalStageGates,
    nearestLandmark: PLAYGROUND_SPECS[lvl.playgroundId].shortName,
    nextGateIndex: 0,
    nextGateName: lvl.gates[0].name,
    nextGateDistanceM: 54,
    nextGateArrowDeg: 0,
    allGatesClearedFreeRoam: false,
    inRepairZone: false,
    isDrifting: false,
    airTime: 0,
    weather,
    timeOfDayHours: graphics.timeOfDayHours,
    dayNightCycle: graphics.dayNightCycle,
    headlightMode: graphics.headlightMode,
    headlightsOn: weather === 'arabian_night' || graphics.headlightMode === 'on',
    hornActive: false,
    wipersMode: 'auto',
    wipersActive: weather === 'monsoon_rain',
    turnSignal: 'off',
    indicatorBlinkOn: false,
    graphicsPreset: graphics.preset,
    renderScalePct: 100,
    postProcessingActive: graphics.postProcessing,
    vehicleId,
    cameraMode: 'chase',
    checkpointStates: lvl.gates.map(() => false),
    race: {
      active: gameMode === 'race',
      countdownSec: 0,
      elapsedSec: 0,
      playerPosition: 1,
      totalRacers: 7,
      podiumQualified: true,
      playerGateIndex: 0,
      aiGateIndex: 0,
      totalGates: totalStageGates,
      currentLap: 1,
      totalLaps: lvl.laps,
      trackLengthKm: lvl.trackLengthKm,
      aiVehicleId: lvl.aiVehicleId,
      aiName: `AI · ${VEHICLE_SPECS[lvl.aiVehicleId].shortName}`,
      aiX: lvl.spawnX + 3.0,
      aiZ: lvl.spawnZ + 3.0,
      aiYaw: lvl.spawnYaw,
      aiSpeedKmh: 0,
      gapMeters: 0,
      winner: null,
      playerFinishSec: null,
      aiFinishSec: null,
      aiDifficulty,
      bestRaceTimeSec,
      racers: [],
    },
    freeRoam: {
      sessionEarnedCr: 0,
      distanceEarnedCr: 0,
      driftEarnedCr: 0,
      airEarnedCr: 0,
      speedEarnedCr: 0,
      comboMultiplier: 1,
      activeActivity: null,
      recentEvent: null,
    },
  };
}

export default function App() {
  const initialConfigRef = useRef<SavedConfig>(loadSavedConfig());
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OffroadGameEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const openedDrawerFromTitleRef = useRef(false);

  const bestRaceTimeRef = useRef<number | null>(initialConfigRef.current.bestRaceTimeSec);
  const creditsRef = useRef<number>(initialConfigRef.current.credits);
  const unlockedVehiclesRef = useRef<VehicleId[]>(initialConfigRef.current.unlockedVehicles);
  const unlockedWorldsRef = useRef<PlaygroundId[]>(initialConfigRef.current.unlockedWorlds);
  const completedLevelsRef = useRef<LevelId[]>(initialConfigRef.current.completedLevels);
  const runEarnedCreditsRef = useRef<number>(0);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [hasActiveRun, setHasActiveRun] = useState(false);
  const [gameMode, setGameMode] = useState<GameMode>('race');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>(
    initialConfigRef.current.aiDifficulty
  );
  const [transmissionMode, setTransmissionMode] = useState<TransmissionMode>(
    initialConfigRef.current.transmissionMode
  );
  const [bestRaceTimeSec, setBestRaceTimeSec] = useState<number | null>(
    initialConfigRef.current.bestRaceTimeSec
  );
  const [isNewBest, setIsNewBest] = useState(false);
  const [gameOverReason, setGameOverReason] = useState<GameOverReason>('breakdown');
  const [lastRunEarnedCredits, setLastRunEarnedCredits] = useState(0);
  const [newlyUnlockedLevelId, setNewlyUnlockedLevelId] = useState<LevelId | null>(null);
  const [newlyUnlockedWorldId, setNewlyUnlockedWorldId] = useState<PlaygroundId | null>(null);

  const [credits, setCredits] = useState<number>(initialConfigRef.current.credits);
  const [unlockedVehicles, setUnlockedVehicles] = useState<VehicleId[]>(
    initialConfigRef.current.unlockedVehicles
  );
  const [unlockedWorlds, setUnlockedWorlds] = useState<PlaygroundId[]>(
    initialConfigRef.current.unlockedWorlds
  );
  const [ownedUpgrades, setOwnedUpgrades] = useState<OwnedUpgradesMap>(
    initialConfigRef.current.ownedUpgrades
  );
  const [completedLevels, setCompletedLevels] = useState<LevelId[]>(
    initialConfigRef.current.completedLevels
  );
  const [selectedLevelId, setSelectedLevelId] = useState<LevelId>(
    initialConfigRef.current.selectedLevelId
  );

  const [vehicleId, setVehicleId] = useState<VehicleId>(initialConfigRef.current.vehicleId);
  const [previewVehicleId, setPreviewVehicleId] = useState<VehicleId>(
    initialConfigRef.current.vehicleId
  );
  const [tunings, setTunings] = useState<Record<VehicleId, VehicleTuning>>(
    initialConfigRef.current.tunings
  );
  const [playground, setPlayground] = useState<PlaygroundId>(
    getLevelById(initialConfigRef.current.selectedLevelId).playgroundId
  );
  const [weather, setWeather] = useState<WeatherMode>(initialConfigRef.current.weather);
  const [graphics, setGraphics] = useState<GraphicsSettings>(initialConfigRef.current.graphics);
  const [autoWeather, setAutoWeather] = useState(false);
  const [audio, setAudio] = useState<AudioSettings>(initialConfigRef.current.audio);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [isPortraitBlocked, setIsPortraitBlocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() =>
    initialHud(
      initialConfigRef.current.vehicleId,
      initialConfigRef.current.weather,
      initialConfigRef.current.graphics,
      'race',
      initialConfigRef.current.aiDifficulty,
      initialConfigRef.current.bestRaceTimeSec,
      initialConfigRef.current.selectedLevelId,
      initialConfigRef.current.credits
    )
  );

  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    const syncOrientation = () => {
      const coarse =
        typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches ||
          'ontouchstart' in window ||
          navigator.maxTouchPoints > 0);
      setIsTouchDevice(coarse);
      const isPortrait = window.innerHeight > window.innerWidth;
      setIsPortraitBlocked((coarse || window.innerWidth <= 600) && isPortrait);
    };
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncOrientation();
    syncFullscreen();
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const requestFullscreenAndLandscape = useCallback(() => {
    try {
      const docEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (!document.fullscreenElement) {
        if (docEl.requestFullscreen) {
          docEl.requestFullscreen().catch(() => {});
        } else if (docEl.webkitRequestFullscreen) {
          Promise.resolve(docEl.webkitRequestFullscreen()).catch(() => {});
        }
      }
    } catch {
      // Fullscreen unsupported or blocked
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      orientation?.lock?.('landscape').catch(() => {});
    } catch {
      // Orientation lock unsupported on this browser
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
      }
    } else {
      requestFullscreenAndLandscape();
    }
  }, [requestFullscreenAndLandscape]);

  const requestMobileLandscape = useCallback(() => {
    if (!isTouchDevice) return;
    requestFullscreenAndLandscape();
  }, [isTouchDevice, requestFullscreenAndLandscape]);

  useEffect(() => {
    engineRef.current?.setMenuOpen(isPortraitBlocked || activeDrawer !== 'none');
  }, [isPortraitBlocked, activeDrawer]);

  useEffect(() => {
    const inActiveGameplay = phase === 'playing' && activeDrawer === 'none' && !isPortraitBlocked;
    if (inActiveGameplay) {
      notifyCrazyGamesGameplayStart();
    } else {
      notifyCrazyGamesGameplayStop();
    }
    return () => {
      if (inActiveGameplay) {
        notifyCrazyGamesGameplayStop();
      }
    };
  }, [phase, activeDrawer, isPortraitBlocked]);

  useEffect(() => {
    return subscribeCrazyGamesMuteAudio((sdkMuted) => {
      setAudio((prev) => {
        if (prev.muted === sdkMuted) return prev;
        const next = { ...prev, muted: sdkMuted };
        engineRef.current?.setAudioSettings(next);
        return next;
      });
    });
  }, []);

  useEffect(() => {
    bestRaceTimeRef.current = bestRaceTimeSec;
  }, [bestRaceTimeSec]);

  useEffect(() => {
    creditsRef.current = credits;
    engineRef.current?.setCredits(credits);
  }, [credits]);

  useEffect(() => {
    unlockedVehiclesRef.current = unlockedVehicles;
  }, [unlockedVehicles]);

  useEffect(() => {
    unlockedWorldsRef.current = unlockedWorlds;
  }, [unlockedWorlds]);

  useEffect(() => {
    completedLevelsRef.current = completedLevels;
  }, [completedLevels]);

  useEffect(() => {
    try {
      const payload: SavedConfig = {
        vehicleId,
        tunings,
        audio,
        weather,
        graphics,
        aiDifficulty,
        transmissionMode,
        bestRaceTimeSec,
        credits,
        unlockedVehicles,
        unlockedWorlds,
        ownedUpgrades,
        completedLevels,
        selectedLevelId,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    vehicleId,
    tunings,
    audio,
    weather,
    graphics,
    aiDifficulty,
    transmissionMode,
    bestRaceTimeSec,
    credits,
    unlockedVehicles,
    unlockedWorlds,
    ownedUpgrades,
    completedLevels,
    selectedLevelId,
  ]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const awardCredits = useCallback((amount: number) => {
    const clean = Math.max(0, Math.round(amount));
    if (clean <= 0) return;
    creditsRef.current += clean;
    runEarnedCreditsRef.current += clean;
    setCredits(creditsRef.current);
    engineRef.current?.setCredits(creditsRef.current);
  }, []);

  const trySpendCredits = useCallback((amount: number): boolean => {
    const clean = Math.max(0, Math.round(amount));
    if (creditsRef.current < clean) {
      return false;
    }
    creditsRef.current -= clean;
    setCredits(creditsRef.current);
    engineRef.current?.setCredits(creditsRef.current);
    return true;
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const cfg = initialConfigRef.current;
    notifyCrazyGamesLoadingStart();
    const engine = new OffroadGameEngine(
      container,
      cfg.vehicleId,
      cfg.tunings[cfg.vehicleId],
      cfg.audio,
      {
        onHudUpdate: (snap) => setHud(snap),
        onAwardCredits: (amount) => {
          awardCredits(amount);
        },
        onSpendCredits: (amount) => trySpendCredits(amount),
        onLevelCompleted: (lvlId) => {
          const prev = completedLevelsRef.current;
          if (!prev.includes(lvlId)) {
            const nextCompleted = [...prev, lvlId];
            completedLevelsRef.current = nextCompleted;
            setCompletedLevels(nextCompleted);
            const completedLvl = getLevelById(lvlId);
            const nextLvl = getNextLevel(lvlId);
            setNewlyUnlockedLevelId(nextLvl ? nextLvl.id : null);

            if (areAllWorldStagesCompleted(completedLvl.playgroundId, nextCompleted)) {
              const nextWorld = getNextWorld(completedLvl.playgroundId);
              if (nextWorld && !unlockedWorldsRef.current.includes(nextWorld)) {
                const nextWorlds = [...unlockedWorldsRef.current, nextWorld];
                unlockedWorldsRef.current = nextWorlds;
                setUnlockedWorlds(nextWorlds);
                setNewlyUnlockedWorldId(nextWorld);
                showToast(`Unlocked World: ${PLAYGROUND_SPECS[nextWorld].shortName}!`);
              }
            }
          } else {
            setNewlyUnlockedLevelId(null);
            setNewlyUnlockedWorldId(null);
          }
        },
        onGameOver: (reason, snap) => {
          let beatBest = false;
          if (reason === 'race_win') {
            notifyCrazyGamesHappytime();
          }
          if (reason === 'race_win' && snap.race.playerFinishSec !== null) {
            const prevBest = bestRaceTimeRef.current;
            if (prevBest === null || snap.race.playerFinishSec < prevBest) {
              const rounded = Number(snap.race.playerFinishSec.toFixed(1));
              bestRaceTimeRef.current = rounded;
              setBestRaceTimeSec(rounded);
              engine.setBestRaceTime(rounded);
              beatBest = true;
            }
          }
          setLastRunEarnedCredits(runEarnedCreditsRef.current);
          setIsNewBest(beatBest);
          setHud(snap);
          setGameOverReason(reason);
          setActiveDrawer('none');
          setPhase('gameover');
        },
        onToast: showToast,
        onWeatherChange: (nextMode) => setWeather(nextMode),
      },
      cfg.graphics,
      cfg.selectedLevelId,
      cfg.credits
    );
    engine.setWeather(cfg.weather);
    engine.setAiDifficulty(cfg.aiDifficulty);
    engine.setTransmissionMode(cfg.transmissionMode, true);
    engine.setBestRaceTime(cfg.bestRaceTimeSec);
    engineRef.current = engine;
    notifyCrazyGamesLoadingStop();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const requestedMode: GameMode = params.get('mode') === 'free_roam' ? 'free_roam' : 'race';
      runEarnedCreditsRef.current = 0;
      document.body.dataset.state = 'playing';
      setGameMode(requestedMode);
      setHasActiveRun(true);
      engine.startSession(requestedMode);
      setPhase('playing');
    }

    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [awardCredits, showToast, trySpendCredits]);

  useEffect(() => {
    preloadWorldVisuals();
  }, []);

  const ensureOwnedVehicleEquipped = useCallback(() => {
    if (!unlockedVehiclesRef.current.includes(previewVehicleId)) {
      const fallback = vehicleId;
      setPreviewVehicleId(fallback);
      engineRef.current?.setVehicle(fallback, tunings[fallback]);
    }
  }, [previewVehicleId, tunings, vehicleId]);

  const startInMode = useCallback(
    (modeToStart: GameMode) => {
      requestMobileLandscape();
      ensureOwnedVehicleEquipped();
      openedDrawerFromTitleRef.current = false;
      runEarnedCreditsRef.current = 0;
      setLastRunEarnedCredits(0);
      setNewlyUnlockedLevelId(null);
      setNewlyUnlockedWorldId(null);
      setIsNewBest(false);
      setGameMode(modeToStart);
      setHasActiveRun(true);
      document.body.dataset.state = 'playing';
      setPhase('playing');
      setActiveDrawer('none');
      engineRef.current?.setMenuOpen(false);
      engineRef.current?.setGaragePreview(false);
      engineRef.current?.startSession(modeToStart);
    },
    [ensureOwnedVehicleEquipped, requestMobileLandscape]
  );

  const handleContinue = useCallback(() => {
    requestMobileLandscape();
    ensureOwnedVehicleEquipped();
    openedDrawerFromTitleRef.current = false;
    setIsNewBest(false);
    setActiveDrawer('none');
    document.body.dataset.state = 'playing';
    setPhase('playing');
    engineRef.current?.setMenuOpen(false);
    engineRef.current?.setGaragePreview(false);
    if (hasActiveRun) {
      engineRef.current?.unlockAudio();
      engineRef.current?.setPhase('playing');
    } else {
      runEarnedCreditsRef.current = 0;
      setLastRunEarnedCredits(0);
      setNewlyUnlockedLevelId(null);
      setHasActiveRun(true);
      engineRef.current?.startSession(gameMode);
    }
  }, [ensureOwnedVehicleEquipped, hasActiveRun, gameMode, requestMobileLandscape]);

  const handleOpenDrawerFromTitle = useCallback(
    (drawer: Exclude<ActiveDrawer, 'none'>) => {
      requestMobileLandscape();
      openedDrawerFromTitleRef.current = true;
      setActiveDrawer(drawer);
      engineRef.current?.unlockAudio();
      engineRef.current?.setMenuOpen(true);
      engineRef.current?.setGaragePreview(drawer === 'garage');
    },
    [requestMobileLandscape]
  );

  const handleSelectDifficulty = useCallback((nextDiff: AiDifficulty) => {
    setAiDifficulty(nextDiff);
    engineRef.current?.setAiDifficulty(nextDiff);
  }, []);

  const handleSelectTransmission = useCallback((mode: TransmissionMode) => {
    setTransmissionMode(mode);
    engineRef.current?.setTransmissionMode(mode);
  }, []);

  const handleToggleTransmission = useCallback(() => {
    const next = engineRef.current?.toggleTransmissionMode();
    if (next) setTransmissionMode(next);
  }, []);

  const handleShiftGear = useCallback((dir: 'up' | 'down') => {
    engineRef.current?.shiftGear(dir);
    setTransmissionMode('manual');
  }, []);

  const handleSelectLevel = useCallback(
    (levelId: LevelId) => {
      const lvl = getLevelById(levelId);
      if (!isWorldUnlocked(lvl.playgroundId, unlockedWorldsRef.current, completedLevelsRef.current)) {
        const price = WORLD_PRICES[lvl.playgroundId];
        engineRef.current?.playUiSound('click');
        showToast(
          `Unlock ${PLAYGROUND_SPECS[lvl.playgroundId].shortName} (${price.toLocaleString()} CR or clear previous world) first!`
        );
        return;
      }
      if (!isLevelUnlocked(levelId, completedLevelsRef.current)) {
        const worldStages = getStagesForWorld(lvl.playgroundId);
        const idx = getLevelIndex(levelId);
        const prev = worldStages[Math.max(0, idx - 1)];
        engineRef.current?.playUiSound('click');
        showToast(`Complete Stage ${prev.number} (${prev.name}) first to unlock!`);
        return;
      }
      setSelectedLevelId(levelId);
      setPlayground(lvl.playgroundId);
      setWeather(lvl.weather);
      setAiDifficulty(lvl.aiDifficulty);
      engineRef.current?.playUiSound('click');
      engineRef.current?.setLevel(levelId, true);
      showToast(`${PLAYGROUND_SPECS[lvl.playgroundId].shortName} · S${lvl.number}: ${lvl.name}`);
    },
    [showToast]
  );

  const handleBuyVehicle = useCallback(
    (id: VehicleId): boolean => {
      const spec = VEHICLE_SPECS[id];
      const price = VEHICLE_PRICES[id];
      if (unlockedVehiclesRef.current.includes(id)) {
        setVehicleId(id);
        setPreviewVehicleId(id);
        engineRef.current?.setVehicle(id, tunings[id]);
        return true;
      }
      if (!trySpendCredits(price)) {
        engineRef.current?.playUiSound('click');
        showToast(`Need ${price.toLocaleString()} CR to unlock ${spec.shortName}`);
        return false;
      }
      const nextUnlocked = [...unlockedVehiclesRef.current, id];
      unlockedVehiclesRef.current = nextUnlocked;
      setUnlockedVehicles(nextUnlocked);
      setVehicleId(id);
      setPreviewVehicleId(id);
      engineRef.current?.setVehicle(id, tunings[id]);
      const nextAudio: AudioSettings = {
        ...audio,
        engineProfile: spec.defaultSoundProfile,
      };
      setAudio(nextAudio);
      engineRef.current?.setAudioSettings(nextAudio);
      engineRef.current?.playUiSound('purchase');
      showToast(`Unlocked & equipped ${spec.name}!`);
      return true;
    },
    [audio, showToast, trySpendCredits, tunings]
  );

  const handleSelectVehicle = useCallback(
    (id: VehicleId) => {
      setPreviewVehicleId(id);
      engineRef.current?.setVehicle(id, tunings[id]);
      const nextAudio: AudioSettings = {
        ...audio,
        engineProfile: VEHICLE_SPECS[id].defaultSoundProfile,
      };
      setAudio(nextAudio);
      engineRef.current?.setAudioSettings(nextAudio);

      if (unlockedVehiclesRef.current.includes(id)) {
        setVehicleId(id);
      } else {
        showToast(
          `${VEHICLE_SPECS[id].shortName} locked · ${VEHICLE_PRICES[id].toLocaleString()} CR to unlock`
        );
      }
    },
    [tunings, audio, showToast]
  );

  const handlePurchaseUpgrade = useCallback(
    (
      targetVehicleId: VehicleId,
      items: { key: string; cost: number; label: string }[],
      tuningPatch: Partial<VehicleTuning>
    ): boolean => {
      if (!unlockedVehiclesRef.current.includes(targetVehicleId)) {
        showToast(`Buy ${VEHICLE_SPECS[targetVehicleId].shortName} before buying upgrades!`);
        return false;
      }
      const toBuy = items.filter(
        (it) => it.cost > 0 && !hasOwnedUpgrade(ownedUpgrades, targetVehicleId, it.key, it.cost)
      );
      const totalCost = toBuy.reduce((acc, it) => acc + it.cost, 0);
      if (totalCost > 0) {
        if (!trySpendCredits(totalCost)) {
          engineRef.current?.playUiSound('click');
          showToast(`Need ${totalCost.toLocaleString()} CR for upgrade`);
          return false;
        }
        setOwnedUpgrades((prev) => ({
          ...prev,
          [targetVehicleId]: Array.from(
            new Set([...(prev[targetVehicleId] ?? []), ...toBuy.map((i) => i.key)])
          ),
        }));
        engineRef.current?.playUiSound('purchase');
        showToast(
          `Installed ${toBuy.map((i) => i.label).join(' + ')} (-${totalCost.toLocaleString()} CR)`
        );
      }
      const nextTuning: VehicleTuning = { ...tunings[targetVehicleId], ...tuningPatch };
      setTunings((prev) => ({ ...prev, [targetVehicleId]: nextTuning }));
      engineRef.current?.setTuning(nextTuning);
      return true;
    },
    [ownedUpgrades, showToast, trySpendCredits, tunings]
  );

  const handleUpdateTuning = useCallback(
    (next: VehicleTuning) => {
      setTunings((prev) => ({ ...prev, [previewVehicleId]: next }));
      engineRef.current?.setTuning(next);
    },
    [previewVehicleId]
  );

  const handleResetTuning = useCallback(() => {
    const def = { ...VEHICLE_SPECS[previewVehicleId].defaultTuning };
    setTunings((prev) => ({ ...prev, [previewVehicleId]: def }));
    engineRef.current?.setTuning(def);
    showToast(`${VEHICLE_SPECS[previewVehicleId].shortName} reset to factory setup`);
  }, [previewVehicleId, showToast]);

  const handleSelectWeather = useCallback((w: WeatherMode) => {
    setWeather(w);
    setAutoWeather(false);
    engineRef.current?.setAutoWeather(false);
    engineRef.current?.setWeather(w);
  }, []);

  const handleSelectPlayground = useCallback(
    (id: PlaygroundId) => {
      if (!isWorldUnlocked(id, unlockedWorldsRef.current, completedLevelsRef.current)) {
        const prevWorld = getPreviousWorld(id);
        const prevDone = prevWorld ? getCompletedCountForWorld(prevWorld, completedLevelsRef.current) : 0;
        const price = WORLD_PRICES[id];
        engineRef.current?.playUiSound('click');
        showToast(
          prevWorld
            ? `${PLAYGROUND_SPECS[id].shortName} locked · ${price.toLocaleString()} CR or clear ${PLAYGROUND_SPECS[prevWorld].shortName} (${prevDone}/7)`
            : `${PLAYGROUND_SPECS[id].shortName} locked · ${price.toLocaleString()} CR`
        );
        return;
      }
      const nextStage = getHighestUnlockedStageForWorld(id, completedLevelsRef.current);
      setPlayground(id);
      setSelectedLevelId(nextStage.id);
      const spec = PLAYGROUND_SPECS[id];
      setWeather(spec.defaultWeather);
      setAutoWeather(false);
      engineRef.current?.playUiSound('click');
      engineRef.current?.setAutoWeather(false);
      engineRef.current?.setPlayground(id, true, nextStage.id);
      showToast(`World: ${spec.name} · Stage ${nextStage.number}`);
    },
    [showToast]
  );

  const handleBuyWorld = useCallback(
    (id: PlaygroundId): boolean => {
      if (isWorldUnlocked(id, unlockedWorldsRef.current, completedLevelsRef.current)) {
        handleSelectPlayground(id);
        return true;
      }
      const price = WORLD_PRICES[id];
      const spec = PLAYGROUND_SPECS[id];
      if (!trySpendCredits(price)) {
        const prevWorld = getPreviousWorld(id);
        const prevDone = prevWorld ? getCompletedCountForWorld(prevWorld, completedLevelsRef.current) : 0;
        engineRef.current?.playUiSound('click');
        showToast(
          prevWorld
            ? `Need ${price.toLocaleString()} CR or finish ${PLAYGROUND_SPECS[prevWorld].shortName} (${prevDone}/7)`
            : `Need ${price.toLocaleString()} CR to unlock ${spec.shortName}`
        );
        return false;
      }
      const nextWorlds = Array.from(new Set<PlaygroundId>([...unlockedWorldsRef.current, id]));
      unlockedWorldsRef.current = nextWorlds;
      setUnlockedWorlds(nextWorlds);
      const nextStage = getHighestUnlockedStageForWorld(id, completedLevelsRef.current);
      setPlayground(id);
      setSelectedLevelId(nextStage.id);
      setWeather(spec.defaultWeather);
      setAutoWeather(false);
      engineRef.current?.playUiSound('purchase');
      engineRef.current?.setAutoWeather(false);
      engineRef.current?.setPlayground(id, true, nextStage.id);
      showToast(`Unlocked ${spec.shortName}!`);
      return true;
    },
    [handleSelectPlayground, showToast, trySpendCredits]
  );

  const handleToggleAutoWeather = useCallback((enabled: boolean) => {
    setAutoWeather(enabled);
    engineRef.current?.setAutoWeather(enabled);
  }, []);

  const handleUpdateAudio = useCallback((next: AudioSettings) => {
    const synced: AudioSettings = {
      ...next,
      effectsVolume: next.uiVolume,
      sfxVolume: next.uiVolume,
    };
    setAudio(synced);
    engineRef.current?.unlockAudio();
    engineRef.current?.setAudioSettings(synced);
  }, []);

  const handleUpdateGraphics = useCallback((next: GraphicsSettings) => {
    setGraphics(next);
    engineRef.current?.setGraphicsSettings(next);
  }, []);

  const handleToggleDrawer = useCallback(
    (drawer: Exclude<ActiveDrawer, 'none'>) => {
      openedDrawerFromTitleRef.current = false;
      setActiveDrawer((prev) => {
        const next = prev === drawer ? 'none' : drawer;
        if (next === 'none') {
          ensureOwnedVehicleEquipped();
        }
        engineRef.current?.setMenuOpen(next !== 'none');
        engineRef.current?.setGaragePreview(next === 'garage');
        return next;
      });
    },
    [ensureOwnedVehicleEquipped]
  );

  const handleCloseDrawer = useCallback(() => {
    ensureOwnedVehicleEquipped();
    setActiveDrawer('none');
    engineRef.current?.setMenuOpen(false);
    engineRef.current?.setGaragePreview(false);
    if (openedDrawerFromTitleRef.current) {
      openedDrawerFromTitleRef.current = false;
      setPhase('title');
      engineRef.current?.setPhase('title');
    }
  }, [ensureOwnedVehicleEquipped]);

  const handlePause = useCallback(() => {
    openedDrawerFromTitleRef.current = false;
    setActiveDrawer('none');
    engineRef.current?.setMenuOpen(false);
    engineRef.current?.setGaragePreview(false);
    setPhase('paused');
    engineRef.current?.setPhase('paused');
  }, []);

  const handleResume = useCallback(() => {
    requestMobileLandscape();
    engineRef.current?.setMenuOpen(false);
    setPhase('playing');
    engineRef.current?.setPhase('playing');
  }, [requestMobileLandscape]);

  const handleRepairNow = useCallback(() => {
    engineRef.current?.repairNow();
  }, []);

  const handleRepairAndContinue = useCallback(() => {
    const repaired = engineRef.current?.repairNow() ?? false;
    if (repaired) {
      engineRef.current?.setMenuOpen(false);
      setPhase('playing');
      engineRef.current?.setPhase('playing');
    }
  }, []);

  const handleRestart = useCallback(() => {
    ensureOwnedVehicleEquipped();
    runEarnedCreditsRef.current = 0;
    setLastRunEarnedCredits(0);
    setNewlyUnlockedLevelId(null);
    setNewlyUnlockedWorldId(null);
    setIsNewBest(false);
    setActiveDrawer('none');
    setHasActiveRun(true);
    engineRef.current?.setMenuOpen(false);
    engineRef.current?.setGaragePreview(false);
    setPhase('playing');
    engineRef.current?.startSession(gameMode);
  }, [ensureOwnedVehicleEquipped, gameMode]);

  const handleAdvanceNextLevel = useCallback(() => {
    const nextLvl = getNextLevel(selectedLevelId);
    if (!nextLvl || !isLevelUnlocked(nextLvl.id, completedLevelsRef.current)) return;
    setSelectedLevelId(nextLvl.id);
    setPlayground(nextLvl.playgroundId);
    setWeather(nextLvl.weather);
    setAiDifficulty(nextLvl.aiDifficulty);
    engineRef.current?.setLevel(nextLvl.id, true);
    runEarnedCreditsRef.current = 0;
    setLastRunEarnedCredits(0);
    setNewlyUnlockedLevelId(null);
    setNewlyUnlockedWorldId(null);
    setIsNewBest(false);
    setActiveDrawer('none');
    setHasActiveRun(true);
    engineRef.current?.setMenuOpen(false);
    setPhase('playing');
    engineRef.current?.startSession('race');
  }, [selectedLevelId]);

  const handleEnterNextWorld = useCallback((worldId: PlaygroundId) => {
    if (!isWorldUnlocked(worldId, unlockedWorldsRef.current, completedLevelsRef.current)) return;
    const stage = getHighestUnlockedStageForWorld(worldId, completedLevelsRef.current);
    setPlayground(worldId);
    setSelectedLevelId(stage.id);
    setWeather(stage.weather);
    setAiDifficulty(stage.aiDifficulty);
    setAutoWeather(false);
    engineRef.current?.setAutoWeather(false);
    engineRef.current?.setPlayground(worldId, true, stage.id);
    runEarnedCreditsRef.current = 0;
    setLastRunEarnedCredits(0);
    setNewlyUnlockedLevelId(null);
    setNewlyUnlockedWorldId(null);
    setIsNewBest(false);
    setActiveDrawer('none');
    setGameMode('race');
    setHasActiveRun(true);
    engineRef.current?.setMenuOpen(false);
    setPhase('playing');
    engineRef.current?.startSession('race');
  }, []);

  const handleSwitchMode = useCallback(
    (nextMode: GameMode) => {
      ensureOwnedVehicleEquipped();
      runEarnedCreditsRef.current = 0;
      setLastRunEarnedCredits(0);
      setIsNewBest(false);
      setActiveDrawer('none');
      setGameMode(nextMode);
      setHasActiveRun(true);
      engineRef.current?.setMenuOpen(false);
      setPhase('playing');
      engineRef.current?.startSession(nextMode);
    },
    [ensureOwnedVehicleEquipped]
  );

  const handleReturnTitle = useCallback(() => {
    ensureOwnedVehicleEquipped();
    openedDrawerFromTitleRef.current = false;
    setActiveDrawer('none');
    engineRef.current?.setMenuOpen(false);
    engineRef.current?.setGaragePreview(false);
    setPhase('title');
    engineRef.current?.setPhase('title');
  }, [ensureOwnedVehicleEquipped]);

  const handleToggleCenterDiff = useCallback(() => {
    const current = tunings[vehicleId];
    const nextLocked = !current.centerDiffLocked;
    const nextTuning: VehicleTuning = {
      ...current,
      centerDiffLocked: nextLocked,
      drivetrain: nextLocked && current.drivetrain === '2WD' ? '4H' : current.drivetrain,
    };
    setTunings((prev) => ({ ...prev, [vehicleId]: nextTuning }));
    engineRef.current?.setTuning(nextTuning);
    showToast(
      nextLocked
        ? `Center Diff LOCKED (${nextTuning.drivetrain} 50/50)`
        : `Center Diff OPEN (${nextTuning.drivetrain})`
    );
  }, [tunings, vehicleId, showToast]);

  const handleRecoverRollover = useCallback(() => {
    engineRef.current?.recoverRolloverNow();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleContinue();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (activeDrawer !== 'none') {
          handleCloseDrawer();
        } else if (phase === 'playing') {
          handlePause();
        } else if (phase === 'paused') {
          handleResume();
        }
        return;
      }

      if (phase !== 'playing') return;

      if (e.code === 'KeyG') {
        e.preventDefault();
        handleToggleDrawer('garage');
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        handleToggleDrawer('worlds');
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        const mode = engineRef.current?.cycleCameraMode();
        if (mode) {
          showToast(`Camera: ${cameraLabel(mode)}`);
        }
      } else if (e.code === 'KeyL') {
        e.preventDefault();
        handleToggleCenterDiff();
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        handleRepairNow();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        handleUpdateAudio({ ...audio, muted: !audio.muted });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    activeDrawer,
    audio,
    handleContinue,
    handleCloseDrawer,
    handlePause,
    handleResume,
    handleToggleDrawer,
    handleToggleCenterDiff,
    handleRepairNow,
    handleUpdateAudio,
    showToast,
  ]);

  const activeLevel = getLevelById(selectedLevelId);
  const nextUnlockedLevel = getNextLevel(selectedLevelId);
  const nextLevelUnlockedFlag =
    nextUnlockedLevel !== null && isLevelUnlocked(nextUnlockedLevel.id, completedLevels);
  const candidateNextWorld = getNextWorld(activeLevel.playgroundId);
  const nextWorldUnlockedId =
    candidateNextWorld && isWorldUnlocked(candidateNextWorld, unlockedWorlds, completedLevels)
      ? candidateNextWorld
      : null;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e1014]">
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {isPortraitBlocked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rotate to Landscape"
          data-testid="portrait-blocker"
          className="fixed inset-0 z-[100] bg-[#090c12]/98 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center select-none"
        >
          <div className="w-20 h-20 rounded-2xl bg-[#f59e0b]/15 border border-[#f59e0b]/45 flex items-center justify-center mb-5 shadow-2xl">
            <div className="relative flex items-center justify-center">
              <Smartphone className="w-10 h-10 text-[#fbbf24] -rotate-90 transition-transform" />
              <RotateCw className="w-5 h-5 text-[#f8fafc] absolute -top-2 -right-2" />
            </div>
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#f8fafc] tracking-tight">
            Rotate to Landscape
          </h2>
          <p className="mt-2 max-w-[280px] text-sm text-[#cbd5e1]">
            Play in fullscreen landscape mode for the best view and touch controls.
          </p>
          <button
            type="button"
            onClick={requestFullscreenAndLandscape}
            className="mt-6 px-6 py-3 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#090c12] font-display font-extrabold text-sm flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
            Enter Fullscreen Landscape
          </button>
        </div>
      )}

      {phase === 'title' && activeDrawer === 'none' && (
        <TitleOverlay
          selectedVehicle={vehicleId}
          credits={credits}
          unlockedWorlds={unlockedWorlds}
          selectedLevelId={selectedLevelId}
          completedLevels={completedLevels}
          playground={playground}
          hasActiveRun={hasActiveRun}
          isFullscreen={isFullscreen}
          activeMode={gameMode}
          aiDifficulty={aiDifficulty}
          transmissionMode={transmissionMode}
          bestRaceTimeSec={bestRaceTimeSec}
          toastMessage={toastMessage}
          onContinue={handleContinue}
          onSelectMode={(m) => {
            setGameMode(m);
            engineRef.current?.setGameMode(m);
          }}
          onStartFreeRoam={() => startInMode('free_roam')}
          onStartRace={() => startInMode('race')}
          onOpenGarage={() => handleOpenDrawerFromTitle('garage')}
          onOpenWorldsWeather={() => handleOpenDrawerFromTitle('weather')}
          onOpenAudio={() => handleOpenDrawerFromTitle('audio')}
          onToggleFullscreen={toggleFullscreen}
          onSelectLevel={handleSelectLevel}
          onSelectPlayground={handleSelectPlayground}
          onBuyWorld={handleBuyWorld}
          onSelectDifficulty={handleSelectDifficulty}
          onSelectTransmission={handleSelectTransmission}
        />
      )}

      {phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={audio.muted}
          isTouchDevice={isTouchDevice}
          isFullscreen={isFullscreen}
          activeDrawer={activeDrawer}
          toastMessage={toastMessage}
          onToggleDrawer={handleToggleDrawer}
          onToggleFullscreen={toggleFullscreen}
          onRecoverRollover={handleRecoverRollover}
          onRepair={handleRepairNow}
          onHorn={(active) => engineRef.current?.setHorn(active)}
          onCycleWipers={() => engineRef.current?.cycleWiperMode()}
          onSetTurnSignal={(sig: TurnSignalMode) =>
            engineRef.current?.setTurnSignal(hud.turnSignal === sig ? 'off' : sig)
          }
          onCycleHeadlights={() => engineRef.current?.cycleHeadlightMode()}
          onCycleCamera={() => {
            const mode = engineRef.current?.cycleCameraMode();
            if (mode) {
              showToast(`Camera: ${cameraLabel(mode)}`);
            }
          }}
          onToggleTransmission={handleToggleTransmission}
          onShiftGear={handleShiftGear}
          onPause={handlePause}
          onToggleMute={() => handleUpdateAudio({ ...audio, muted: !audio.muted })}
          onTouchControl={(field, val) => {
            engineRef.current?.unlockAudio();
            engineRef.current?.setTouchInput({ [field]: val });
          }}
        />
      )}

      {(phase === 'title' || phase === 'playing') && activeDrawer === 'garage' && (
        <GarageDrawer
          vehicleId={previewVehicleId}
          tuning={tunings[previewVehicleId]}
          damage={hud.damage}
          fuelPct={hud.fuelPct}
          credits={credits}
          isUnlocked={unlockedVehicles.includes(previewVehicleId)}
          unlockedVehicles={unlockedVehicles}
          ownedUpgrades={ownedUpgrades}
          activeLevel={activeLevel}
          cameraMode={hud.cameraMode}
          onSelectVehicle={handleSelectVehicle}
          onBuyVehicle={handleBuyVehicle}
          onPurchaseUpgrade={(items, patch) =>
            handlePurchaseUpgrade(previewVehicleId, items, patch)
          }
          onUpdateTuning={handleUpdateTuning}
          onSetCameraPreset={(preset) => engineRef.current?.setGarageCameraPreset(preset)}
          onResetTuning={handleResetTuning}
          onRepair={handleRepairNow}
          onClose={handleCloseDrawer}
        />
      )}

      {(phase === 'title' || phase === 'playing') &&
        (activeDrawer === 'worlds' ||
          activeDrawer === 'weather' ||
          activeDrawer === 'audio') && (
          <WeatherAudioDrawer
            mode={activeDrawer}
            gameMode={gameMode}
            playground={playground}
            credits={credits}
            unlockedWorlds={unlockedWorlds}
            completedLevels={completedLevels}
            selectedLevelId={selectedLevelId}
            weather={weather}
            autoWeather={autoWeather}
            audio={audio}
            graphics={graphics}
            liveTimeOfDayHours={hud.timeOfDayHours}
            headlightsOn={hud.headlightsOn}
            onSelectMode={(nextMode) => {
              setGameMode(nextMode);
              engineRef.current?.setGameMode(nextMode);
              showToast(
                nextMode === 'race'
                  ? `7-Car Race · ${PLAYGROUND_SPECS[playground].shortName}`
                  : `Free Roam · ${PLAYGROUND_SPECS[playground].shortName}`
              );
            }}
            onSelectPlayground={handleSelectPlayground}
            onBuyWorld={handleBuyWorld}
            onSelectLevel={handleSelectLevel}
            onSelectWeather={handleSelectWeather}
            onToggleAutoWeather={handleToggleAutoWeather}
            onUpdateAudio={handleUpdateAudio}
            onUpdateGraphics={handleUpdateGraphics}
            onSwitchTab={(tab) => setActiveDrawer(tab)}
            onClose={handleCloseDrawer}
          />
        )}

      {/* Keep all 6 world thumbnails decoded in DOM across drawer mounts/unmounts */}
      <div className="hidden" aria-hidden="true">
        {PLAYGROUND_ORDER.map((pg) => (
          <img key={pg} src={WORLD_VISUALS[pg].image} alt="" decoding="async" />
        ))}
      </div>

      {(phase === 'paused' || phase === 'gameover') && (
        <StatusModal
          mode={phase === 'paused' ? 'paused' : gameOverReason}
          hud={hud}
          isNewBest={isNewBest}
          earnedCredits={lastRunEarnedCredits}
          nextLevel={nextLevelUnlockedFlag ? nextUnlockedLevel : null}
          newlyUnlockedLevelId={newlyUnlockedLevelId}
          nextWorldId={nextWorldUnlockedId}
          newlyUnlockedWorldId={newlyUnlockedWorldId}
          onResume={handleResume}
          onRepairAndContinue={handleRepairAndContinue}
          onRestart={handleRestart}
          onNextLevel={handleAdvanceNextLevel}
          onEnterNextWorld={handleEnterNextWorld}
          onSwitchMode={handleSwitchMode}
          onOpenGarage={() => {
            setPhase('playing');
            engineRef.current?.setPhase('playing');
            handleToggleDrawer('garage');
          }}
          onOpenWorlds={() => {
            setPhase('playing');
            engineRef.current?.setPhase('playing');
            handleToggleDrawer('worlds');
          }}
          onOpenAudio={() => {
            setPhase('playing');
            engineRef.current?.setPhase('playing');
            handleToggleDrawer('audio');
          }}
          onReturnTitle={handleReturnTitle}
        />
      )}
      <Analytics />
    </div>
  );
}
