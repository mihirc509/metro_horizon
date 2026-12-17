import * as THREE from 'three';
import {
  AI_DIFFICULTY_PROFILES,
  computeAiDriverInput,
  computeMultiCarRaceStandings,
  computeTargetDirection,
  createAiMemory,
  pickAiRivalGrid,
  type AiControllerMemory,
  type MultiRacerEntry,
} from './ai';
import { DesertAudioEngine } from './audio';
import { cloneDamageState } from './damage';
import { computeWheelDustEmission } from './desertParticles';
import type { DebugColliderShape, DestructibleHitEvent } from './destructibles';
import { computeRepairCost, isGameplaySimulationActive } from './economy';
import {
  buildFreeRoamRevenueSnapshot,
  createFreeRoamRevenueState,
  stepFreeRoamRevenue,
  type FreeRoamRevenueState,
} from './freeroamEconomy';
import {
  computeTrackLengthKm,
  getLevelById,
  getStagesForWorld,
  type LevelDefinition,
  type LevelGate,
} from './levels';
import {
  PHYSICS_FIXED_DT,
  applyCollisionDamage,
  captureVehiclePose,
  copyVehiclePose,
  createVehicleState,
  interpolateVehiclePose,
  recoverVehicle,
  repairVehicle,
  requestManualShift,
  resolveVehicleToVehicleCollision,
  stepVehiclePhysics,
} from './physics';
import {
  createPhysicsDebugVisualizer,
  type PhysicsDebugVisualizer,
} from './physicsDebug';
import {
  createPostProcessingPipeline,
  type PostProcessingPipeline,
} from './postProcessing';
import {
  AdaptiveResolutionController,
  GRAPHICS_PRESET_CONFIGS,
  createDesertHdrEnvironmentBank,
  type DesertHdrEnvironmentBank,
} from './rendering';
import {
  GATE_PYLON_HALF_SPAN,
  STATIC_OBSTACLES,
  didCrossGateArchway,
  findNearestLandmarkName,
  getActivePlayground,
  setActivePlayground,
  terrainHeightFast,
} from './terrain';
import {
  VEHICLE_SPECS,
  type AiDifficulty,
  type AudioSettings,
  type CameraMode,
  type DamageAlert,
  type GameMode,
  type GamePhase,
  type GraphicsSettings,
  type HeadlightMode,
  type HudSnapshot,
  type ImpactMaterial,
  type InputState,
  type LevelId,
  type PlaygroundId,
  type TransmissionMode,
  type TurnSignalMode,
  type VehicleId,
  type VehiclePhysicsState,
  type VehiclePoseSnapshot,
  type VehicleTuning,
  type WeatherMode,
  type WheelHudTelemetry,
  type WiperMode,
} from './types';
import {
  buildVehicleRig,
  disposeSharedVehicleTextures,
  syncVehicleRig,
  type VehicleCabinTelemetry,
  type VehicleRig,
} from './vehicles';
import { createWeatherController, type WeatherController } from './weather';
import { buildDubaiDesertWorld, type DubaiWorld } from './world';

export type GameOverReason = 'breakdown' | 'all_checkpoints' | 'race_win' | 'race_loss';

interface AiRacerSlot {
  id: string;
  vehicleId: VehicleId;
  driverName: string;
  speedBias: number;
  tuning: VehicleTuning;
  state: VehiclePhysicsState;
  prevPose: VehiclePoseSnapshot;
  currPose: VehiclePoseSnapshot;
  interpPose: VehiclePoseSnapshot;
  rig: VehicleRig;
  markerMesh: THREE.Mesh;
  memory: AiControllerMemory;
  gateIndex: number;
  finishSec: number | null;
  dustAccum: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameOver: (reason: GameOverReason, snapshot: HudSnapshot) => void;
  onToast: (message: string) => void;
  onWeatherChange?: (mode: WeatherMode) => void;
  onAwardCredits?: (amount: number, reason: string) => void;
  onSpendCredits?: (amount: number, reason: string) => boolean;
  onLevelCompleted?: (levelId: LevelId, elapsedSec: number) => void;
}

const FIXED_DT = PHYSICS_FIXED_DT; // 120Hz deterministic physics timestep
const MAX_SUBSTEPS = 8;

const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();
const _camLocal = new THREE.Vector3();
const _camLookLocal = new THREE.Vector3();
const _camUpVec = new THREE.Vector3();
const _worldUpVec = new THREE.Vector3(0, 1, 0);
const _rigQuat = new THREE.Quaternion();
const _rigPos = new THREE.Vector3();
const _arrowLocal = new THREE.Vector3();
const _aeroVec = new THREE.Vector3();
const AERO_STREAK_COUNT = 26;

interface AeroStreakSlot {
  x: number;
  y: number;
  z: number;
  len: number;
  speedMul: number;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function wrapAngleDiff(target: number, current: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function zoneLabel(zone: DamageAlert['zone']): string {
  switch (zone) {
    case 'front':
      return 'FRONT IMPACT';
    case 'rear':
      return 'REAR IMPACT';
    case 'left':
      return 'LEFT FLANK HIT';
    case 'right':
      return 'RIGHT FLANK HIT';
    case 'bottom':
      return 'HARD LANDING';
  }
}

function pointToSegmentDist2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function passedLevelGate(
  prevX: number,
  prevZ: number,
  curX: number,
  curZ: number,
  gate: LevelGate,
  margin = 0
): boolean {
  if (gate.isArchway) {
    const halfSpan = GATE_PYLON_HALF_SPAN + margin;
    if (didCrossGateArchway(prevX, prevZ, curX, curZ, gate.x, gate.z, halfSpan)) {
      return true;
    }
    return pointToSegmentDist2D(gate.x, gate.z, prevX, prevZ, curX, curZ) <= halfSpan - 0.15;
  }
  return pointToSegmentDist2D(gate.x, gate.z, prevX, prevZ, curX, curZ) <= gate.radius + margin;
}

export class OffroadGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hdrBank: DesertHdrEnvironmentBank;
  private postPipeline: PostProcessingPipeline;
  private adaptiveRes: AdaptiveResolutionController;
  private graphics: GraphicsSettings;
  private isSoftwareGl: boolean;
  private world: DubaiWorld;
  private weather: WeatherController;
  private audio: DesertAudioEngine;
  private vehicleRig: VehicleRig;
  private callbacks: EngineCallbacks;

  private phase: GamePhase = 'title';
  private gameMode: GameMode = 'race';
  private aiDifficulty: AiDifficulty = 'pro';
  private bestRaceTimeSec: number | null = null;
  private vehicleId: VehicleId;
  private tuning: VehicleTuning;
  private state: VehiclePhysicsState;
  private prevPlayerPose: VehiclePoseSnapshot;
  private currPlayerPose: VehiclePoseSnapshot;
  private interpPlayerPose: VehiclePoseSnapshot;
  private cameraMode: CameraMode = 'chase';
  private garagePreview = false;
  private menuOpen = false;
  private physicsDebugViz: PhysicsDebugVisualizer;

  // 6 Computer AI Rival Slots + Marker Geometry
  private aiSlots: AiRacerSlot[] = [];
  private aiMarkerGeo = new THREE.OctahedronGeometry(0.2, 0);
  private aiMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });

  // Race & Playground state
  private playgroundId: PlaygroundId = getActivePlayground();
  private raceCountdownSec = 0;
  private lastCountdownBeep = 0;
  private raceElapsedSec = 0;
  private playerGateIndex = 0;
  private raceWinner: 'player' | 'ai' | null = null;
  private playerFinishSec: number | null = null;
  private goAnnounced = false;

  // Level, Economy & Cabin Controls state
  private activeLevel: LevelDefinition = getStagesForWorld('metro_city')[0];
  private credits = 2500;
  private hornActive = false;
  private wipersMode: WiperMode = 'auto';
  private wiperPhase = 0;
  private wiperAngle = -1.25;
  private lastWiperHalfCycle = 0;
  private turnSignal: TurnSignalMode = 'off';
  private indicatorTimer = 0;
  private indicatorBlinkOn = false;
  private currentEngineLoad = 0;
  private transmissionMode: TransmissionMode = 'auto';

  // Guidance arrow smoothing & live damage alert
  private smoothArrowYaw = 0;
  private lastDamageAlert: DamageAlert | null = null;
  private lastRacePos = 1;
  private prevAirTime = 0;
  private camLatSway = 0;
  private boostExhaustAccum = 0;
  private aeroLines: THREE.LineSegments;
  private aeroMat: THREE.LineBasicMaterial;
  private aeroGeo: THREE.BufferGeometry;
  private aeroPositions: Float32Array;
  private aeroSlots: AeroStreakSlot[] = [];

  // Exploration & progression metrics
  private checkpointCollected: boolean[] = getStagesForWorld('metro_city')[0].gates.map(() => false);
  private distanceMeters = 0;
  private topSpeedKmh = 0;
  private driftScore = 0;
  private bestAirTime = 0;
  private freeRoamRevenue: FreeRoamRevenueState = createFreeRoamRevenueState();
  private prevX = 0;
  private prevZ = 8;

  // Juice: hitstop, camera trauma shake, smooth chase yaw lag, orbit angles
  private hitstopTimer = 0;
  private cameraTrauma = 0;
  private chaseHeading = 0;
  private orbitYaw = 0.72;
  private orbitPitch = 0.24;
  private isDraggingOrbit = false;
  private garageAutoRotate = true;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private titlePointerX = 0;
  private titlePointerY = 0;

  // Input state
  private keysHeld = new Set<string>();
  private touchInput: Partial<InputState> = {};

  // Loop & fixed-timestep accumulator
  private frameId = 0;
  private destroyed = false;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private simAccum = 0;
  private hudEmitAccum = 0;
  private wheelDustAccums: [number, number, number, number] = [0, 0, 0, 0];
  private wheelFineAccums: [number, number, number, number] = [0, 0, 0, 0];
  private wheelClodAccums: [number, number, number, number] = [0, 0, 0, 0];
  private wheelRockAccums: [number, number, number, number] = [0, 0, 0, 0];
  private prevForwardSpeed = 0;
  private smoothedAccelMps2 = 0;
  private smokeParticleAccum = 0;
  private steamParticleAccum = 0;
  private destructibleHitBuf: DestructibleHitEvent[] = [];
  private debugColliderBuf: DebugColliderShape[] = [];
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialVehicle: VehicleId,
    initialTuning: VehicleTuning,
    initialAudio: AudioSettings,
    callbacks: EngineCallbacks,
    initialGraphics?: GraphicsSettings,
    initialLevelId: LevelId = 'mc_1_bayfront_sprint',
    initialCredits = 2500
  ) {
    this.container = container;
    this.vehicleId = initialVehicle;
    this.tuning = { ...initialTuning };
    this.callbacks = callbacks;
    this.activeLevel = getLevelById(initialLevelId);
    this.credits = initialCredits;
    this.checkpointCollected = this.activeLevel.gates.map(() => false);
    this.isSoftwareGl = detectSoftwareGl();
    this.graphics = initialGraphics
      ? { ...initialGraphics }
      : {
          preset: 'high',
          postProcessing: true,
          adaptiveResolution: true,
          dayNightCycle: false,
          timeOfDayHours: 14.25,
          headlightMode: 'auto',
        };
    this.adaptiveRes = new AdaptiveResolutionController(
      this.graphics.preset,
      this.graphics.adaptiveResolution
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    const initPr = this.adaptiveRes.getEffectivePixelRatio(
      window.devicePixelRatio || 1,
      this.isSoftwareGl
    );
    this.renderer.setPixelRatio(initPr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(240, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.25, 620);

    // Procedural HDR PMREM desert environment bank for true PBR specular reflections across all weather/time moods
    this.hdrBank = createDesertHdrEnvironmentBank(this.renderer);
    this.scene.environment = this.hdrBank.getTexture('sunny');
    this.scene.environmentIntensity = 1.05;

    // Initialize into the selected stage's world (Metro Horizon by default)
    const startWorld = this.activeLevel.playgroundId;
    setActivePlayground(startWorld);
    this.playgroundId = startWorld;

    this.world = buildDubaiDesertWorld(this.renderer);
    this.world.setStageCheckpoints(this.getActiveGates(), this.gameMode === 'race');
    this.scene.add(this.world.group);

    this.weather = createWeatherController(this.scene, this.isSoftwareGl);
    this.weather.setDayNightCycle(this.graphics.dayNightCycle);
    this.weather.setTimeOfDay(this.graphics.timeOfDayHours);
    this.weather.setHeadlightMode(this.graphics.headlightMode);
    this.weather.applyGraphicsPreset(this.graphics.preset, this.renderer, this.isSoftwareGl);
    this.world.setGraphicsQuality(this.graphics.preset);

    this.postPipeline = createPostProcessingPipeline(
      this.renderer,
      this.scene,
      this.camera,
      w,
      h,
      initPr,
      this.isSoftwareGl,
      this.graphics.preset,
      this.graphics.postProcessing
    );

    this.audio = new DesertAudioEngine(initialAudio);

    // Player Vehicle & Pose Interpolation Buffers (spawn cleanly at active stage start)
    this.state = createVehicleState(
      this.vehicleId,
      this.tuning,
      this.activeLevel.spawnX,
      this.activeLevel.spawnZ,
      this.activeLevel.spawnYaw
    );
    this.prevPlayerPose = captureVehiclePose(this.state);
    this.currPlayerPose = captureVehiclePose(this.state);
    this.interpPlayerPose = captureVehiclePose(this.state);
    this.chaseHeading = this.state.yaw;
    this.prevX = this.state.x;
    this.prevZ = this.state.z;
    this.vehicleRig = buildVehicleRig(
      this.vehicleId,
      this.tuning.paintHex,
      this.isSoftwareGl,
      this.tuning.wheelStyle,
      this.tuning.wheelFinish
    );
    this.scene.add(this.vehicleRig.root);
    syncVehicleRig(this.vehicleRig, this.state, this.vehicleId, this.tuning.rideHeight, 0.2, 0);

    // 3D Physics Debug Suspension Ray & Tire Force Visualizer
    this.physicsDebugViz = createPhysicsDebugVisualizer();
    this.scene.add(this.physicsDebugViz.group);

    // Pooled 3D Speed Aero Wind Streaks (high-speed airflow past bodywork & windshield)
    this.aeroPositions = new Float32Array(AERO_STREAK_COUNT * 6);
    for (let i = 0; i < AERO_STREAK_COUNT; i++) {
      this.aeroSlots.push({
        x: (Math.random() - 0.5) * 3.8,
        y: 0.4 + Math.random() * 1.45,
        z: -5.5 + Math.random() * 9.0,
        len: 0.9 + Math.random() * 1.6,
        speedMul: 0.85 + Math.random() * 0.45,
      });
    }
    this.aeroGeo = new THREE.BufferGeometry();
    this.aeroGeo.setAttribute('position', new THREE.BufferAttribute(this.aeroPositions, 3));
    this.aeroMat = new THREE.LineBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.aeroLines = new THREE.LineSegments(this.aeroGeo, this.aeroMat);
    this.aeroLines.frustumCulled = false;
    this.aeroLines.visible = false;
    this.scene.add(this.aeroLines);

    // Build 6 Computer AI Rivals Pack (hidden until Race starts)
    this.aiDifficulty = this.activeLevel.aiDifficulty;
    this.rebuildAiRivalsForPlayer(false);

    // Initial Title showcase camera (anchored directly relative to spawn pose)
    const initTitleAngle = this.playgroundId === 'metro_city' ? 0.36 : 2.38;
    const initTitleDist = VEHICLE_SPECS[this.vehicleId].cameraOffsets.garageDist * 0.96;
    this.camera.position.set(
      this.state.x + Math.sin(initTitleAngle) * initTitleDist,
      this.state.y + 1.38,
      this.state.z + Math.cos(initTitleAngle) * initTitleDist
    );
    _currentLookAt.set(
      this.state.x + (this.playgroundId === 'metro_city' ? -0.45 : -1.35),
      this.state.y + 0.58,
      this.state.z + (this.playgroundId === 'metro_city' ? -4.5 : 0.5)
    );
    this.camera.lookAt(_currentLookAt);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTimeMs = performance.now();
    this.emitHudSnapshot();
    this.tick();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
    ) {
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (this.phase === 'playing') e.preventDefault();
    }
    if (e.code === 'KeyR' && this.phase === 'playing' && !this.garagePreview) {
      if (this.state.isRolledOver) {
        this.recoverRolloverNow();
      } else {
        this.resetRun(this.gameMode === 'race');
      }
      return;
    }
    if (this.phase === 'playing' && !this.garagePreview && !e.repeat) {
      if (e.code === 'KeyH') {
        this.setHorn(true);
      } else if (e.code === 'KeyK') {
        this.cycleWiperMode();
      } else if (e.code === 'KeyQ') {
        this.setTurnSignal(this.turnSignal === 'left' ? 'off' : 'left');
      } else if (e.code === 'KeyE') {
        this.setTurnSignal(this.turnSignal === 'right' ? 'off' : 'right');
      } else if (e.code === 'KeyX') {
        this.setTurnSignal(this.turnSignal === 'hazard' ? 'off' : 'hazard');
      } else if (e.code === 'KeyN') {
        this.cycleHeadlightMode();
      } else if (e.code === 'KeyT') {
        this.toggleTransmissionMode();
      } else if (
        e.code === 'KeyU' ||
        e.code === 'BracketRight' ||
        e.code === 'Period' ||
        e.code === 'NumpadAdd'
      ) {
        this.shiftGear('up');
      } else if (
        e.code === 'KeyJ' ||
        e.code === 'BracketLeft' ||
        e.code === 'Comma' ||
        e.code === 'NumpadSubtract'
      ) {
        this.shiftGear('down');
      }
    }
    this.keysHeld.add(e.code);
    this.audio.unlock();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
    if (e.code === 'KeyH') {
      this.setHorn(false);
    }
  };

  private onWindowBlur = (): void => {
    this.keysHeld.clear();
    this.touchInput = {};
    this.isDraggingOrbit = false;
    this.setHorn(false);
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.touchInput = {};
      this.setHorn(false);
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.cameraMode === 'garage' || this.garagePreview) {
      this.isDraggingOrbit = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.phase === 'title') {
      const rect = this.container.getBoundingClientRect();
      this.titlePointerX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      this.titlePointerY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    }
    if (this.isDraggingOrbit) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.orbitYaw -= dx * 0.0065;
      this.orbitPitch = Math.max(0.08, Math.min(1.05, this.orbitPitch + dy * 0.005));
    }
  };

  private onPointerUp = (): void => {
    this.isDraggingOrbit = false;
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize(): void {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = this.adaptiveRes.getEffectivePixelRatio(
      window.devicePixelRatio || 1,
      this.isSoftwareGl
    );
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.postPipeline.setSize(w, h, pr);
    this.renderNow(false, false);
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public setAiDifficulty(diff: AiDifficulty): void {
    this.aiDifficulty = diff;
    const baseMult = AI_DIFFICULTY_PROFILES[diff].enginePowerMult;
    for (const slot of this.aiSlots) {
      slot.tuning.enginePower = baseMult * slot.speedBias;
    }
    this.emitHudSnapshot();
  }

  public setPlayground(id: PlaygroundId, applyDefaultWeather = true, levelId?: LevelId): void {
    const candidate = levelId ? getLevelById(levelId) : getStagesForWorld(id)[0];
    this.activeLevel = candidate.playgroundId === id ? candidate : getStagesForWorld(id)[0];
    this.playgroundId = id;
    const changed = setActivePlayground(id);
    if (changed) {
      this.world.rebuildForPlayground(id, this.activeLevel.spawnX, this.activeLevel.spawnZ);
    }
    const activeGates = this.getActiveGates();
    this.checkpointCollected = activeGates.map(() => false);
    this.aiDifficulty = this.activeLevel.aiDifficulty;
    this.world.setStageCheckpoints(activeGates, this.gameMode === 'race');
    if (applyDefaultWeather) {
      this.weather.setMode(this.activeLevel.weather, !this.graphics.dayNightCycle);
      this.graphics.timeOfDayHours = this.weather.timeOfDayHours;
    }
    this.resetRun(true);
    this.renderNow(true, true);
  }

  public setBestRaceTime(sec: number | null): void {
    this.bestRaceTimeSec = sec;
    this.emitHudSnapshot();
  }

  public setCredits(amount: number): void {
    this.credits = Math.max(0, Math.round(amount));
    this.emitHudSnapshot();
  }

  public setTransmissionMode(mode: TransmissionMode, silent = false): void {
    this.transmissionMode = mode;
    if (mode === 'auto' && this.state.gear === 0) {
      this.state.gear = 1;
    }
    if (!silent) {
      this.audio.unlock();
      this.audio.playUiClick();
      this.callbacks.onToast(
        mode === 'manual' ? 'Manual Transmission · [U/J] or [+/-] to Shift' : 'Automatic Transmission'
      );
    }
    this.emitHudSnapshot();
  }

  public toggleTransmissionMode(): TransmissionMode {
    const next: TransmissionMode = this.transmissionMode === 'auto' ? 'manual' : 'auto';
    this.setTransmissionMode(next, false);
    return next;
  }

  public shiftGear(direction: 'up' | 'down'): boolean {
    this.audio.unlock();
    if (this.transmissionMode === 'auto') {
      this.transmissionMode = 'manual';
      this.callbacks.onToast('Manual Mode Engaged · [U/J] to Shift');
    }
    const prevGear = this.state.gear;
    const shifted = requestManualShift(this.state, direction, this.vehicleId);
    if (shifted) {
      this.audio.playGearShift(this.state.gear > prevGear);
      this.emitHudSnapshot();
      return true;
    }
    if (direction === 'down' && this.state.gear === 0 && this.state.forwardSpeed > 2.8) {
      this.callbacks.onToast('Slow below 10 km/h before Reverse');
    } else if (direction === 'up' && this.state.gear <= 0 && this.state.forwardSpeed < -2.8) {
      this.callbacks.onToast('Stop before shifting into 1st');
    }
    return false;
  }

  public setLevel(levelId: LevelId, applyLevelWeather = false): void {
    const nextLevel = getLevelById(levelId);
    if (nextLevel.playgroundId !== this.playgroundId) {
      this.setPlayground(nextLevel.playgroundId, applyLevelWeather, nextLevel.id);
      return;
    }
    this.activeLevel = nextLevel;
    const activeGates = this.getActiveGates();
    this.world.setStageCheckpoints(activeGates, this.gameMode === 'race');
    this.checkpointCollected = activeGates.map(() => false);
    this.aiDifficulty = this.activeLevel.aiDifficulty;
    if (applyLevelWeather) {
      this.weather.setMode(this.activeLevel.weather, !this.graphics.dayNightCycle);
      this.graphics.timeOfDayHours = this.weather.timeOfDayHours;
    }
    if (this.phase === 'title' || this.phase === 'playing') {
      this.resetRun(true);
    } else {
      this.emitHudSnapshot();
    }
    this.renderNow(true, applyLevelWeather);
  }

  public setHorn(active: boolean): void {
    if (this.hornActive === active) return;
    this.hornActive = active;
    if (active) this.audio.unlock();
    this.audio.setHorn(active, this.vehicleId);
    this.emitHudSnapshot();
  }

  public cycleWiperMode(): WiperMode {
    const order: WiperMode[] = ['off', 'auto', 'on'];
    const next = order[(order.indexOf(this.wipersMode) + 1) % order.length];
    this.setWiperMode(next);
    return next;
  }

  public setWiperMode(mode: WiperMode): void {
    this.wipersMode = mode;
    this.audio.unlock();
    this.audio.playUiClick();
    const label = mode === 'auto' ? 'AUTO (Rain Sensor)' : mode === 'on' ? 'ON' : 'OFF';
    this.callbacks.onToast(`Wipers: ${label}`);
    this.emitHudSnapshot();
  }

  public setTurnSignal(mode: TurnSignalMode): void {
    this.turnSignal = mode;
    this.indicatorTimer = 0;
    this.indicatorBlinkOn = mode !== 'off';
    this.audio.unlock();
    if (mode !== 'off') {
      this.audio.playIndicatorTick(true);
    } else {
      this.audio.playUiClick();
    }
    const label =
      mode === 'left'
        ? 'LEFT INDICATOR'
        : mode === 'right'
          ? 'RIGHT INDICATOR'
          : mode === 'hazard'
            ? 'HAZARD LIGHTS'
            : 'SIGNALS OFF';
    this.callbacks.onToast(label);
    this.emitHudSnapshot();
  }

  public cycleHeadlightMode(): HeadlightMode {
    const order: HeadlightMode[] = ['auto', 'on', 'off'];
    const next = order[(order.indexOf(this.graphics.headlightMode) + 1) % order.length];
    this.setHeadlightMode(next);
    this.audio.playUiClick();
    this.callbacks.onToast(`Headlights: ${next.toUpperCase()}`);
    return next;
  }

  public playUiSound(kind: 'click' | 'purchase' | 'unlock'): void {
    this.audio.unlock();
    if (kind === 'purchase') this.audio.playPurchaseChime();
    else if (kind === 'unlock') this.audio.playLevelUnlockFanfare();
    else this.audio.playUiClick();
  }

  private disposeAiSlots(): void {
    for (const slot of this.aiSlots) {
      slot.rig.root.remove(slot.markerMesh);
      this.scene.remove(slot.rig.root);
      slot.rig.dispose();
    }
    this.aiSlots.length = 0;
  }

  private setAiSlotsVisible(visible: boolean): void {
    const show = visible && !this.garagePreview;
    for (const slot of this.aiSlots) {
      slot.rig.root.visible = show;
    }
  }

  private rebuildAiRivalsForPlayer(visible: boolean): void {
    this.disposeAiSlots();
    const pack = pickAiRivalGrid(this.vehicleId, this.activeLevel.aiVehicleId);
    const diffProfile = AI_DIFFICULTY_PROFILES[this.aiDifficulty];
    const lvl = this.activeLevel;
    const baseSpawnX = lvl.spawnX;
    const baseSpawnZ = lvl.spawnZ;
    const baseSpawnYaw = lvl.spawnYaw;
    const fwdX = -Math.sin(baseSpawnYaw);
    const fwdZ = -Math.cos(baseSpawnYaw);
    const rightX = Math.cos(baseSpawnYaw);
    const rightZ = -Math.sin(baseSpawnYaw);

    // Clean two-wide staggered starting grid centered opposite player's -2.5m left slot
    // Guarantees >= 5.0m lateral clearance and >= 11.2m longitudinal clearance (zero fender overlap or lens block)
    const gridOffsets: [number, number][] = [
      [2.5, 0.0],
      [-2.5, 11.2],
      [2.5, 11.2],
      [-2.5, 19.6],
      [2.5, 19.6],
      [2.5, 28.0],
    ];

    pack.forEach((rival, idx) => {
      const [lat, back] = gridOffsets[idx] ?? [2.6, 7.2 * (idx + 1)];
      const sx = baseSpawnX + rightX * lat - fwdX * back;
      const sz = baseSpawnZ + rightZ * lat - fwdZ * back;
      const tuning: VehicleTuning = {
        ...VEHICLE_SPECS[rival.vehicleId].defaultTuning,
        paintHex: rival.paintHex,
        enginePower: diffProfile.enginePowerMult * rival.speedBias,
      };
      const st = createVehicleState(rival.vehicleId, tuning, sx, sz, baseSpawnYaw);
      const rig = buildVehicleRig(
        rival.vehicleId,
        tuning.paintHex,
        this.isSoftwareGl,
        tuning.wheelStyle,
        tuning.wheelFinish
      );
      const markerMesh = new THREE.Mesh(this.aiMarkerGeo, this.aiMarkerMat);
      markerMesh.position.set(0, VEHICLE_SPECS[rival.vehicleId].bodyHeight + 1.05, 0);
      rig.root.add(markerMesh);
      rig.root.visible = visible && !this.garagePreview;
      this.scene.add(rig.root);
      syncVehicleRig(rig, st, rival.vehicleId, tuning.rideHeight, this.weather.headlightStrength, this.elapsedSec);

      this.aiSlots.push({
        id: `ai_${idx}`,
        vehicleId: rival.vehicleId,
        driverName: rival.driverName,
        speedBias: rival.speedBias,
        tuning,
        state: st,
        prevPose: captureVehiclePose(st),
        currPose: captureVehiclePose(st),
        interpPose: captureVehiclePose(st),
        rig,
        markerMesh,
        memory: createAiMemory(),
        gateIndex: 0,
        finishSec: null,
        dustAccum: 0,
      });
    });
  }

  public setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    this.world.setStageCheckpoints(this.getActiveGates(), mode === 'race');
    if (mode === 'free_roam') {
      this.world.guidanceArrow.visible = false;
    }
    if (isGameplaySimulationActive(this.phase, this.garagePreview, this.menuOpen)) {
      this.resetRun(true);
      this.renderNow(true, false);
    } else {
      this.setAiSlotsVisible(false);
      this.emitHudSnapshot();
      this.renderNow(false, false);
    }
  }

  public startSession(mode: GameMode): void {
    this.gameMode = mode;
    this.garagePreview = false;
    this.menuOpen = false;
    this.phase = 'playing';
    this.keysHeld.clear();
    this.touchInput = {};
    this.audio.unlock();
    this.audio.setPaused(false);
    this.world.setStageCheckpoints(this.getActiveGates(), mode === 'race');
    if (mode === 'free_roam') {
      this.world.guidanceArrow.visible = false;
    }
    this.resetRun(true);
    this.renderNow(true, false);
  }

  public setPhase(next: GamePhase): void {
    const prev = this.phase;
    this.phase = next;
    this.keysHeld.clear();
    this.touchInput = {};
    this.audio.setPaused(next === 'paused');

    if (next === 'playing' && prev === 'title') {
      this.audio.unlock();
      this.garagePreview = false;
      this.menuOpen = false;
      this.chaseHeading = this.state.yaw;
    }
    if (next === 'title') {
      this.garagePreview = false;
      this.setAiSlotsVisible(false);
      this.world.guidanceArrow.visible = false;
    }
    this.renderNow(next === 'title' || (next === 'playing' && prev === 'title'), false);
  }

  public setMenuOpen(open: boolean): void {
    this.menuOpen = open;
    if (open) {
      this.keysHeld.clear();
      this.touchInput = {};
    }
  }

  public setGaragePreview(active: boolean): void {
    this.garagePreview = active;
    if (active) {
      this.garageAutoRotate = true;
      this.orbitYaw = 2.48;
      this.orbitPitch = 0.24;
      this.cameraMode = 'garage';
      this.keysHeld.clear();
      this.touchInput = {};
      this.setAiSlotsVisible(false);
    } else {
      if (this.cameraMode === 'garage') {
        this.cameraMode = 'chase';
      }
      this.setAiSlotsVisible(this.phase === 'playing' && this.gameMode === 'race');
    }
    this.renderNow(true, false);
  }

  public setVehicle(id: VehicleId, tuning: VehicleTuning): void {
    this.vehicleId = id;
    this.tuning = { ...tuning };

    const keepX = this.state.x;
    const keepZ = this.state.z;
    const keepYaw = this.state.yaw;
    const keepDamage = cloneDamageState(this.state.damage, false);

    this.scene.remove(this.vehicleRig.root);
    this.vehicleRig.dispose();

    this.vehicleRig = buildVehicleRig(
      id,
      tuning.paintHex,
      this.isSoftwareGl,
      tuning.wheelStyle,
      tuning.wheelFinish
    );
    this.scene.add(this.vehicleRig.root);

    this.state = createVehicleState(id, tuning, keepX, keepZ, keepYaw);
    this.state.damage = keepDamage;
    copyVehiclePose(this.state, this.prevPlayerPose);
    copyVehiclePose(this.state, this.currPlayerPose);
    syncVehicleRig(
      this.vehicleRig,
      this.state,
      this.vehicleId,
      this.tuning.rideHeight,
      this.weather.headlightStrength,
      this.elapsedSec
    );

    const showRivals = this.gameMode === 'race' && this.phase === 'playing';
    this.rebuildAiRivalsForPlayer(showRivals);
    this.emitHudSnapshot();
    this.renderNow(true, false);
  }

  public setTuning(tuning: VehicleTuning): void {
    const prevPaint = this.tuning.paintHex;
    const prevRide = this.tuning.rideHeight;
    const prevWheelStyle = this.tuning.wheelStyle;
    const prevWheelFinish = this.tuning.wheelFinish;
    this.tuning = { ...tuning };

    // Live 3D wheel style/finish rebuild while keeping exact chassis pose & physics state
    if (tuning.wheelStyle !== prevWheelStyle || tuning.wheelFinish !== prevWheelFinish) {
      this.scene.remove(this.vehicleRig.root);
      this.vehicleRig.dispose();
      this.vehicleRig = buildVehicleRig(
        this.vehicleId,
        tuning.paintHex,
        this.isSoftwareGl,
        tuning.wheelStyle,
        tuning.wheelFinish
      );
      this.scene.add(this.vehicleRig.root);
      syncVehicleRig(
        this.vehicleRig,
        this.state,
        this.vehicleId,
        this.tuning.rideHeight,
        this.weather.headlightStrength,
        this.elapsedSec
      );
    } else if (tuning.paintHex !== prevPaint) {
      this.vehicleRig.basePaintColor.set(tuning.paintHex);
      this.vehicleRig.paintMaterial.color.set(tuning.paintHex);
      const nextRough = 0.15;
      const nextClear = this.isSoftwareGl ? 0.0 : 1.0;
      this.vehicleRig.basePaintRoughness = nextRough;
      this.vehicleRig.baseClearcoat = nextClear;
      this.vehicleRig.paintMaterial.roughness = nextRough;
      this.vehicleRig.paintMaterial.clearcoat = nextClear;
      this.vehicleRig.paintMaterial.needsUpdate = true;
    }

    if (Math.abs(tuning.rideHeight - prevRide) > 0.001) {
      const groundY = terrainHeightFast(this.state.x, this.state.z);
      const spec = VEHICLE_SPECS[this.vehicleId];
      const restLen = Math.max(0.4, spec.baseRestLength + tuning.rideHeight);
      if (this.state.speedKmh < 3) {
        this.state.y = groundY + spec.wheelRadius + restLen * 0.72;
        for (const w of this.state.wheels) {
          w.suspensionLength = restLen * 0.78;
        }
        copyVehiclePose(this.state, this.prevPlayerPose);
        copyVehiclePose(this.state, this.currPlayerPose);
        syncVehicleRig(
          this.vehicleRig,
          this.state,
          this.vehicleId,
          this.tuning.rideHeight,
          this.weather.headlightStrength,
          this.elapsedSec
        );
      }
    }
    this.emitHudSnapshot();
    this.renderNow(false, false);
  }

  public setWeather(mode: WeatherMode): void {
    this.weather.setMode(mode, !this.graphics.dayNightCycle);
    this.graphics.timeOfDayHours = this.weather.timeOfDayHours;
    this.emitHudSnapshot();
    this.renderNow(false, true);
  }

  public setAutoWeather(enabled: boolean): void {
    this.weather.setAutoCycle(enabled);
  }

  public setGraphicsSettings(next: GraphicsSettings): void {
    const presetChanged = next.preset !== this.graphics.preset;
    const adaptiveChanged = next.adaptiveResolution !== this.graphics.adaptiveResolution;
    const timeChanged = Math.abs(next.timeOfDayHours - this.graphics.timeOfDayHours) > 0.01;
    this.graphics = { ...next };

    if (presetChanged) {
      this.adaptiveRes.setPreset(next.preset);
      this.weather.applyGraphicsPreset(next.preset, this.renderer, this.isSoftwareGl);
      this.world.setGraphicsQuality(next.preset);
    }
    if (adaptiveChanged) {
      this.adaptiveRes.setEnabled(next.adaptiveResolution);
    }

    this.weather.setDayNightCycle(next.dayNightCycle);
    if (timeChanged) {
      this.weather.setTimeOfDay(next.timeOfDayHours);
    }
    this.weather.setHeadlightMode(next.headlightMode);

    this.postPipeline.applyPreset(next.preset, next.postProcessing);
    const pr = this.adaptiveRes.getEffectivePixelRatio(
      window.devicePixelRatio || 1,
      this.isSoftwareGl
    );
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.postPipeline.setSize(w, h, pr);

    // Sync vehicle clearcoat/reflection intensity with selected graphics preset
    const envMult = GRAPHICS_PRESET_CONFIGS[next.preset].envIntensityMultiplier;
    this.vehicleRig.paintMaterial.envMapIntensity = 1.05 * envMult;
    for (const slot of this.aiSlots) {
      slot.rig.paintMaterial.envMapIntensity = 1.05 * envMult;
    }

    this.emitHudSnapshot();
  }

  public setDayNightCycle(enabled: boolean): void {
    this.graphics.dayNightCycle = enabled;
    this.weather.setDayNightCycle(enabled);
    this.emitHudSnapshot();
  }

  public setTimeOfDay(hours: number): void {
    this.graphics.timeOfDayHours = ((hours % 24) + 24) % 24;
    this.weather.setTimeOfDay(this.graphics.timeOfDayHours);
    this.emitHudSnapshot();
    this.renderNow(false, true);
  }

  public setHeadlightMode(mode: HeadlightMode): void {
    this.graphics.headlightMode = mode;
    this.weather.setHeadlightMode(mode);
    this.emitHudSnapshot();
    this.renderNow(false, true);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.emitHudSnapshot();
    this.renderNow(true, false);
  }

  public setGarageCameraPreset(preset: 'hero' | 'front' | 'side' | 'rear' | 'cockpit'): void {
    if (preset === 'cockpit') {
      this.cameraMode = 'cockpit';
      this.garageAutoRotate = false;
    } else {
      this.cameraMode = 'garage';
      if (preset === 'hero') {
        this.orbitYaw = this.state.yaw + 0.72;
        this.orbitPitch = 0.24;
        this.garageAutoRotate = true;
      } else if (preset === 'front') {
        this.orbitYaw = this.state.yaw + Math.PI;
        this.orbitPitch = 0.16;
        this.garageAutoRotate = false;
      } else if (preset === 'side') {
        this.orbitYaw = this.state.yaw + Math.PI * 0.5;
        this.orbitPitch = 0.14;
        this.garageAutoRotate = false;
      } else if (preset === 'rear') {
        this.orbitYaw = this.state.yaw;
        this.orbitPitch = 0.2;
        this.garageAutoRotate = false;
      }
    }
    this.emitHudSnapshot();
    this.renderNow(true, false);
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'close_chase', 'hood', 'cockpit', 'garage'];
    const idx = order.indexOf(this.cameraMode);
    const next = order[(idx + 1) % order.length];
    this.cameraMode = next;
    this.emitHudSnapshot();
    this.renderNow(true, false);
    return next;
  }

  public setAudioSettings(settings: AudioSettings): void {
    this.audio.updateSettings(settings);
  }

  public setTouchInput(partial: Partial<InputState>): void {
    this.touchInput = { ...this.touchInput, ...partial };
  }

  public setPhysicsDebug(enabled: boolean): void {
    this.physicsDebugViz.setVisible(enabled);
    if (enabled) {
      this.updatePhysicsDebugOverlay();
    }
    this.emitHudSnapshot();
  }

  private updatePhysicsDebugOverlay(): void {
    this.debugColliderBuf.length = 0;
    this.world.destructibles.sim.collectNearbyDebugColliders(
      this.state.x,
      this.state.z,
      48,
      this.debugColliderBuf
    );
    this.physicsDebugViz.update(this.state, {
      vehicleId: this.vehicleId,
      windX: this.weather.windX,
      windZ: this.weather.windZ,
      wheelEmitters: this.world.particleSystem.wheelEmissionPoints,
      burstEmitters: this.world.particleSystem.burstEmissionPoints,
      destructibleColliders: this.debugColliderBuf,
    });
  }

  public togglePhysicsDebug(): boolean {
    const next = !this.physicsDebugViz.visible;
    this.setPhysicsDebug(next);
    return next;
  }

  public recoverRolloverNow(): void {
    recoverVehicle(this.state, this.vehicleId, this.tuning);
    copyVehiclePose(this.state, this.prevPlayerPose);
    copyVehiclePose(this.state, this.currPlayerPose);
    this.callbacks.onToast('Vehicle recovered upright');
    this.emitHudSnapshot();
  }

  public repairNow(): boolean {
    const cost = computeRepairCost(this.state.damage, this.state.fuelPct);
    if (cost <= 0) {
      this.callbacks.onToast('Vehicle already at 100% integrity & fuel');
      return true;
    }
    const paid = this.callbacks.onSpendCredits
      ? this.callbacks.onSpendCredits(cost, 'Repair & Refuel')
      : true;
    if (!paid) {
      this.callbacks.onToast(`Need ${cost.toLocaleString()} CR to repair & refuel`);
      return false;
    }
    repairVehicle(this.state);
    this.lastDamageAlert = null;
    this.audio.playRepairChime();
    this.callbacks.onToast(`Repaired & refueled (-${cost.toLocaleString()} CR)`);
    this.emitHudSnapshot();
    return true;
  }

  public resetRun(resetCheckpoints = false): void {
    const isRace = this.gameMode === 'race' && this.phase !== 'title';
    const lvl = this.activeLevel;
    const activeGates = this.getActiveGates();
    const spawnYaw = lvl.spawnYaw;
    const rightX = Math.cos(spawnYaw);
    const rightZ = -Math.sin(spawnYaw);
    const baseAnchorX = lvl.spawnX;
    const baseAnchorZ = lvl.spawnZ;
    const spawnX = isRace ? baseAnchorX - rightX * 2.5 : baseAnchorX;
    const spawnZ = isRace ? baseAnchorZ - rightZ * 2.5 : baseAnchorZ;

    this.state = createVehicleState(this.vehicleId, this.tuning, spawnX, spawnZ, spawnYaw);
    this.chaseHeading = this.state.yaw;
    this.smoothArrowYaw = 0;
    this.prevX = this.state.x;
    this.prevZ = this.state.z;
    this.hitstopTimer = 0;
    this.cameraTrauma = 0;
    this.prevAirTime = 0;
    this.camLatSway = 0;
    this.lastRacePos = 1;
    this.simAccum = 0;
    this.lastDamageAlert = null;
    this.hornActive = false;
    this.audio.setHorn(false, this.vehicleId);
    this.world.setStageCheckpoints(activeGates, this.gameMode === 'race');

    if (resetCheckpoints || isRace) {
      this.world.tireTracks.clear();
      this.world.destructibles.reset();
      this.world.terrainChunks.resetDeformation(spawnX, spawnZ);
      this.checkpointCollected = activeGates.map(() => false);
      this.distanceMeters = 0;
      this.topSpeedKmh = 0;
      this.driftScore = 0;
      this.bestAirTime = 0;
      this.freeRoamRevenue = createFreeRoamRevenueState();
      this.playerGateIndex = 0;
      this.raceElapsedSec = 0;
      this.raceWinner = null;
      this.playerFinishSec = null;
      this.goAnnounced = false;
    }

    if (isRace) {
      this.rebuildAiRivalsForPlayer(true);
      this.raceCountdownSec = 1.8;
      this.lastCountdownBeep = Math.ceil(this.raceCountdownSec);
    } else {
      this.setAiSlotsVisible(false);
      this.world.guidanceArrow.visible = false;
      this.raceCountdownSec = 0;
      this.lastCountdownBeep = 0;
    }

    copyVehiclePose(this.state, this.prevPlayerPose);
    copyVehiclePose(this.state, this.currPlayerPose);
    syncVehicleRig(
      this.vehicleRig,
      this.state,
      this.vehicleId,
      this.tuning.rideHeight,
      this.weather.headlightStrength,
      this.elapsedSec,
      undefined,
      this.buildCabinTelemetry()
    );

    if (this.phase === 'playing' && !this.garagePreview && this.cameraMode === 'chase') {
      const camCfg = VEHICLE_SPECS[this.vehicleId].cameraOffsets;
      const fwdX = -Math.sin(this.state.yaw);
      const fwdZ = -Math.cos(this.state.yaw);
      const camY = Math.max(
        terrainHeightFast(this.state.x - fwdX * camCfg.chaseDist, this.state.z - fwdZ * camCfg.chaseDist) +
          1.35,
        this.state.y + camCfg.chaseHeight
      );
      this.camera.position.set(
        this.state.x - fwdX * camCfg.chaseDist,
        camY,
        this.state.z - fwdZ * camCfg.chaseDist
      );
      const activeCat = VEHICLE_SPECS[this.vehicleId].category;
      const isLowCam =
        activeCat === 'hatchback' || activeCat === 'hypercar' || activeCat === 'luxury_gt';
      _currentLookAt.set(
        this.state.x + fwdX * 6.8,
        this.state.y + (isLowCam ? 0.82 : 1.15),
        this.state.z + fwdZ * 6.8
      );
      this.camera.up.copy(_worldUpVec);
      this.camera.lookAt(_currentLookAt);
    }

    this.emitHudSnapshot();
  }

  private readInput(): InputState {
    if (!isGameplaySimulationActive(this.phase, this.garagePreview, this.menuOpen)) {
      return { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };
    }
    const k = this.keysHeld;
    const keyThrottle = k.has('KeyW') || k.has('ArrowUp') ? 1 : 0;
    const keyBrake = k.has('KeyS') || k.has('ArrowDown') ? 1 : 0;
    const keyLeft = k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0;
    const keyRight = k.has('KeyD') || k.has('ArrowRight') ? 1 : 0;
    const keyHandbrake = k.has('Space');
    const keyBoost = k.has('ShiftLeft') || k.has('ShiftRight');

    if (this.gameMode === 'race' && this.raceCountdownSec > 0) {
      return { throttle: 0, brake: 0, steer: 0, handbrake: true, boost: false };
    }

    return {
      throttle: Math.max(keyThrottle, this.touchInput.throttle ?? 0),
      brake: Math.max(keyBrake, this.touchInput.brake ?? 0),
      steer: Math.max(-1, Math.min(1, keyLeft - keyRight + (this.touchInput.steer ?? 0))),
      handbrake: keyHandbrake || Boolean(this.touchInput.handbrake),
      boost: keyBoost || Boolean(this.touchInput.boost),
    };
  }

  private getActiveGates(): LevelGate[] {
    return this.activeLevel.gates;
  }

  private getTotalStageGates(): number {
    if (this.gameMode === 'free_roam') return 0;
    const gates = this.getActiveGates();
    return gates.length * Math.max(1, this.activeLevel.laps);
  }

  /**
   * Returns active target gate index within `this.getActiveGates()`, or -1 in Free Roam (gates hidden).
   */
  private getActiveTargetGateIndex(): number {
    if (this.gameMode === 'free_roam') {
      return -1;
    }
    const gates = this.getActiveGates();
    const total = gates.length * Math.max(1, this.activeLevel.laps);
    const clamped = Math.min(total - 1, Math.max(0, this.playerGateIndex));
    return clamped % gates.length;
  }

  private buildCabinTelemetry(arrowDeg = 0): VehicleCabinTelemetry {
    const wipersActive =
      this.wipersMode === 'on' ||
      (this.wipersMode === 'auto' && this.weather.rainIntensity > 0.14);
    return {
      turnSignal: this.turnSignal,
      indicatorBlinkOn: this.indicatorBlinkOn,
      wipersActive,
      wiperAngle: this.wiperAngle,
      hornActive: this.hornActive,
      headlightsOn: this.weather.headlightStrength > 0.35,
      isCockpitView: this.cameraMode === 'cockpit' && this.phase === 'playing',
      fuelPct: this.state.fuelPct,
      drivetrain: this.tuning.drivetrain,
      timeOfDayHours: this.weather.timeOfDayHours,
      nextGateArrowDeg: arrowDeg,
    };
  }

  private emitImpactSparksAndDust(
    ix: number,
    iy: number,
    iz: number,
    severity: number,
    material: ImpactMaterial = 'rock'
  ): void {
    this.world.particleSystem.emitCollisionBurst(
      ix,
      iy,
      iz,
      severity,
      material,
      this.weather.windX,
      this.weather.windZ
    );
  }

  private triggerImpactJuice(
    severity: number,
    zone: DamageAlert['zone'] | null,
    impactPoint: { x: number; y: number; z: number } | null,
    prevOverall: number,
    material: ImpactMaterial = 'rock',
    damagedComponents?: string[]
  ): void {
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.34 + severity * 0.58);
    if (severity > 0.3) {
      this.hitstopTimer = 0.04;
    }
    this.audio.playImpact(severity, material);

    const drop = Math.max(1, Math.round(prevOverall - this.state.damage.overall));
    const comps =
      damagedComponents && damagedComponents.length > 0
        ? damagedComponents
        : this.state.lastDamagedComponents;
    if (zone) {
      this.lastDamageAlert = {
        zone,
        deltaPct: drop,
        label: zoneLabel(zone),
        components: comps.length > 0 ? [...comps] : undefined,
        material,
        timestamp: Date.now(),
      };
    }

    const ix = impactPoint ? impactPoint.x : this.state.x;
    const iy = impactPoint ? impactPoint.y : this.state.y + 0.45;
    const iz = impactPoint ? impactPoint.z : this.state.z;
    this.emitImpactSparksAndDust(ix, iy, iz, severity, material);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  /**
   * Executes one deterministic 60Hz physics & race substep so vehicle dynamics,
   * jumps, and gate crossings behave identically across 30Hz, 60Hz, and 144Hz monitors.
   */
  private stepSimulationFixed(stepDt: number, input: InputState): void {
    const simActive = isGameplaySimulationActive(this.phase, this.garagePreview, this.menuOpen);
    if (simActive && this.gameMode === 'race' && this.raceCountdownSec <= 0) {
      this.raceElapsedSec += stepDt;
    }

    const prevPlayerX = this.state.x;
    const prevPlayerZ = this.state.z;
    const prevOverall = this.state.damage.overall;
    const prevGear = this.state.gear;

    const gates = this.getActiveGates();
    const totalStageGates = gates.length * Math.max(1, this.activeLevel.laps);

    this.currentEngineLoad = Math.min(
      1,
      Math.max(0, input.throttle * 0.72 + (1 - Math.min(1, this.state.speedKmh / 140)) * 0.28 * input.throttle)
    );

    const events = stepVehiclePhysics(
      this.state,
      this.vehicleId,
      this.tuning,
      input,
      stepDt,
      this.weather.rainIntensity,
      this.weather.sandStormIntensity,
      this.weather.windX,
      this.weather.windZ,
      false, // Repair & refuel MUST be paid in credits, never automatic free repair!
      this.transmissionMode
    );

    if (events.gearChanged && simActive) {
      this.audio.playGearShift(this.state.gear > prevGear);
    }

    // Medium dune-hop landing feedback (adds tactile suspension thud even below hard-crash threshold)
    if (this.prevAirTime > 0.25 && this.state.airTime === 0 && simActive) {
      const hopIntensity = Math.min(0.65, this.prevAirTime * 0.55);
      this.cameraTrauma = Math.min(1, this.cameraTrauma + hopIntensity * 0.34);
      if (events.landedHard <= 0.12) {
        this.audio.playImpact(hopIntensity * 0.38, 'ground');
        this.world.particleSystem.emitLandingDust(
          this.state.x,
          this.state.y - 0.3,
          this.state.z,
          hopIntensity,
          this.state.surface,
          this.weather.windX,
          this.weather.windZ
        );
      }
    }
    this.prevAirTime = this.state.airTime;

    // Step 6 Computer AI Rivals in 7-Car Race Pack with parallel racing lines
    const aiLaneOffsets = [2.4, -2.4, 1.4, -1.4, 2.8, -2.8];
    if (simActive && this.gameMode === 'race') {
      for (let i = 0; i < this.aiSlots.length; i++) {
        const slot = this.aiSlots[i];
        const aiPrevX = slot.state.x;
        const aiPrevZ = slot.state.z;
        const aiTargetGate =
          gates[Math.min(totalStageGates - 1, Math.max(0, slot.gateIndex)) % gates.length];
        const peerPositions: { x: number; z: number }[] = [];
        for (let j = 0; j < this.aiSlots.length; j++) {
          if (j !== i) {
            peerPositions.push({ x: this.aiSlots[j].state.x, z: this.aiSlots[j].state.z });
          }
        }
        const aiInput = computeAiDriverInput(
          slot.state,
          aiTargetGate.x,
          aiTargetGate.z,
          STATIC_OBSTACLES,
          this.state,
          slot.memory,
          stepDt,
          this.raceCountdownSec <= 0,
          this.aiDifficulty,
          peerPositions,
          aiLaneOffsets[i] ?? 0
        );
        const aiEvents = stepVehiclePhysics(
          slot.state,
          slot.vehicleId,
          slot.tuning,
          aiInput,
          stepDt,
          this.weather.rainIntensity,
          this.weather.sandStormIntensity,
          this.weather.windX,
          this.weather.windZ,
          true
        );

        if (aiEvents.impactSeverity > 0.08 && aiEvents.impactPoint) {
          this.emitImpactSparksAndDust(
            aiEvents.impactPoint.x,
            aiEvents.impactPoint.y,
            aiEvents.impactPoint.z,
            aiEvents.impactSeverity * 0.75
          );
        }

        if (this.raceCountdownSec > 0) {
          slot.state.vx = 0;
          slot.state.vz = 0;
          slot.state.speedKmh = 0;
          slot.state.gear = 1;
        }

        const carHit = resolveVehicleToVehicleCollision(
          this.state,
          slot.state,
          this.vehicleId,
          slot.vehicleId
        );
        if (carHit.collided && carHit.severity > 0.04) {
          this.triggerImpactJuice(
            carHit.severity,
            carHit.playerZone,
            carHit.impactPoint,
            prevOverall,
            'vehicle'
          );
        }

        if (slot.gateIndex < totalStageGates) {
          const cp = gates[slot.gateIndex % gates.length];
          if (passedLevelGate(aiPrevX, aiPrevZ, slot.state.x, slot.state.z, cp, 0.5)) {
            slot.gateIndex++;
            if (slot.gateIndex >= totalStageGates && slot.finishSec === null) {
              slot.finishSec = this.raceElapsedSec;
            }
          }
        }
      }

      // Pairwise AI-vs-AI OBB collisions
      for (let i = 0; i < this.aiSlots.length; i++) {
        for (let j = i + 1; j < this.aiSlots.length; j++) {
          resolveVehicleToVehicleCollision(
            this.aiSlots[i].state,
            this.aiSlots[j].state,
            this.aiSlots[i].vehicleId,
            this.aiSlots[j].vehicleId
          );
        }
      }

      if (this.raceCountdownSec > 0) {
        this.state.vx = 0;
        this.state.vz = 0;
        this.state.speedKmh = 0;
        this.state.gear = 1;
      }
    }

    // Destructible world props interaction (Dubai desert barriers, stones & gate wings)
    if (this.phase === 'playing' && !this.garagePreview && this.playgroundId === 'desert_oasis') {
      const playerRadius = VEHICLE_SPECS[this.vehicleId].bodyWidth * 0.62;
      this.destructibleHitBuf.length = 0;
      this.world.destructibles.sim.checkVehicleHits(
        this.state.x,
        this.state.y,
        this.state.z,
        this.state.vx,
        this.state.vz,
        playerRadius,
        this.destructibleHitBuf
      );
      for (let h = 0; h < this.destructibleHitBuf.length; h++) {
        const hit = this.destructibleHitBuf[h];
        this.state.vx *= hit.speedScrubFactor;
        this.state.vz *= hit.speedScrubFactor;
        this.cameraTrauma = Math.min(1, this.cameraTrauma + hit.severity * 0.42);
        this.audio.playImpact(hit.severity * 0.72, hit.material);
        this.emitImpactSparksAndDust(hit.x, hit.y, hit.z, hit.severity, hit.material);

        // Wooden barriers & breakaway gate wings scuff/dent the front bumper, hood & headlights mildly
        if (hit.kind === 'barrier' || hit.kind === 'gate_wing') {
          const preOverallDestr = this.state.damage.overall;
          const spec = VEHICLE_SPECS[this.vehicleId];
          const dmgSev = applyCollisionDamage(
            this.state,
            'front',
            2.8 + hit.severity * 6.0,
            hit.material,
            {
              localPoint: { x: 0, y: 0.48, z: -spec.bodyLength * 0.48 },
              impulseNs: spec.baseMassKg * (1.8 + hit.severity * 3.8),
              vehicleId: this.vehicleId,
            }
          );
          if (dmgSev > 0.04) {
            this.lastDamageAlert = {
              zone: 'front',
              deltaPct: Math.max(1, Math.round(preOverallDestr - this.state.damage.overall)),
              label: hit.kind === 'gate_wing' ? 'GATE WING HIT' : 'BARRIER IMPACT',
              components:
                this.state.lastDamagedComponents.length > 0
                  ? [...this.state.lastDamagedComponents]
                  : undefined,
              material: hit.material,
              timestamp: Date.now(),
            };
          }
        }
      }

      if (this.gameMode === 'race') {
        for (const slot of this.aiSlots) {
          if (!slot.rig.root.visible) continue;
          const aiRadius = VEHICLE_SPECS[slot.vehicleId].bodyWidth * 0.62;
          this.destructibleHitBuf.length = 0;
          this.world.destructibles.sim.checkVehicleHits(
            slot.state.x,
            slot.state.y,
            slot.state.z,
            slot.state.vx,
            slot.state.vz,
            aiRadius,
            this.destructibleHitBuf
          );
          for (let h = 0; h < this.destructibleHitBuf.length; h++) {
            const hit = this.destructibleHitBuf[h];
            slot.state.vx *= hit.speedScrubFactor;
            slot.state.vz *= hit.speedScrubFactor;
            this.emitImpactSparksAndDust(hit.x, hit.y, hit.z, hit.severity * 0.7, hit.material);
          }
        }
      }
    }

    // Static obstacle (stone / gate pylon / palm / tent / pillar) collision feedback
    if (events.impactSeverity > 0.04) {
      this.triggerImpactJuice(
        events.impactSeverity,
        events.impactZone,
        events.impactPoint,
        prevOverall,
        events.impactMaterial ?? 'rock',
        events.damagedComponents
      );
    }

    if (this.phase === 'playing' && this.state.damage.overall <= 0) {
      this.phase = 'gameover';
      this.callbacks.onGameOver('breakdown', this.buildSnapshot());
      return;
    }

    // Dune jump hard-landing radial dust shockwave (clouds + fine sand + ballistic sand clods)
    if (events.landedHard > 0.12) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + events.landedHard * 0.38);
      if (events.landedHard > 0.32) {
        this.audio.playImpact(events.landedHard * 0.55, 'ground');
      }
      this.world.particleSystem.emitLandingDust(
        this.state.x,
        this.state.y - 0.3,
        this.state.z,
        events.landedHard,
        this.state.surface,
        this.weather.windX,
        this.weather.windZ
      );
    }

    if (events.turboBlowOff) {
      this.audio.playTurboBlowOff();
    }
    if (events.recoveredRollover) {
      this.callbacks.onToast('Auto-Recovery · Vehicle uprighted');
    }
    if (events.repaired) {
      this.lastDamageAlert = null;
      this.audio.playRepairChime();
      this.callbacks.onToast('Bedouin Camp Repair Bay · 100% Integrity');
    }

    // Player metrics & multi-lap stage gate progression (strictly disabled in title/attract or menu states)
    if (isGameplaySimulationActive(this.phase, this.garagePreview, this.menuOpen)) {
      const stepDist = Math.hypot(this.state.x - this.prevX, this.state.z - this.prevZ);
      if (stepDist < 12) this.distanceMeters += stepDist;
      this.prevX = this.state.x;
      this.prevZ = this.state.z;

      if (this.state.speedKmh > this.topSpeedKmh) this.topSpeedKmh = this.state.speedKmh;
      if (this.state.airTime > this.bestAirTime) this.bestAirTime = this.state.airTime;
      if (this.state.isDrifting) {
        this.driftScore += this.state.speedKmh * stepDt * 1.8;
      }

      if (this.gameMode === 'race') {
        if (this.playerGateIndex < totalStageGates) {
          const gateIdxInLoop = this.playerGateIndex % gates.length;
          const cp = gates[gateIdxInLoop];
          if (passedLevelGate(prevPlayerX, prevPlayerZ, this.state.x, this.state.z, cp, 0.25)) {
            this.checkpointCollected[gateIdxInLoop] = true;
            this.playerGateIndex++;
            this.audio.playCheckpointChime();
            this.callbacks.onAwardCredits?.(
              this.activeLevel.gateRewardCredits,
              `Gate ${cp.name}`
            );

            if (this.playerGateIndex >= totalStageGates) {
              if (this.playerFinishSec === null) {
                this.playerFinishSec = this.raceElapsedSec;
                const finishedAheadCount = this.aiSlots.filter((s) => s.finishSec !== null).length;
                const playerRank = 1 + finishedAheadCount;
                this.phase = 'gameover';

                if (playerRank <= 3) {
                  this.raceWinner = 'player';
                  const podiumMult = playerRank === 1 ? 1.0 : playerRank === 2 ? 0.7 : 0.5;
                  const prize = Math.round(this.activeLevel.winRewardCredits * podiumMult);
                  this.callbacks.onAwardCredits?.(
                    prize,
                    `${this.activeLevel.name} P${playerRank} Podium`
                  );
                  this.callbacks.onLevelCompleted?.(this.activeLevel.id, this.raceElapsedSec);
                  this.audio.playLevelUnlockFanfare();
                  this.callbacks.onGameOver('race_win', this.buildSnapshot());
                } else {
                  this.raceWinner = 'ai';
                  this.callbacks.onAwardCredits?.(
                    this.activeLevel.lossConsolationCredits,
                    `${this.activeLevel.name} P${playerRank} Consolation`
                  );
                  this.callbacks.onGameOver('race_loss', this.buildSnapshot());
                }
                return;
              }
            } else {
              const nextLoopIdx = this.playerGateIndex % gates.length;
              if (nextLoopIdx === 0) {
                this.checkpointCollected = gates.map(() => false);
              }
              const nextCp = gates[nextLoopIdx];
              const currentLap = Math.floor(this.playerGateIndex / gates.length) + 1;
              this.callbacks.onToast(
                `Lap ${currentLap}/${this.activeLevel.laps} · +${this.activeLevel.gateRewardCredits} CR · Next: ${nextCp.name}`
              );
            }
          }
        }
      } else {
        const revOut = stepFreeRoamRevenue(this.freeRoamRevenue, {
          dt: stepDt,
          stepDistMeters: stepDist < 12 ? stepDist : 0,
          speedKmh: this.state.speedKmh,
          isDrifting: this.state.isDrifting,
          airTimeSec: this.state.airTime,
          groundedWheels: this.state.groundedWheels,
          nowMs: Date.now(),
        });
        if (revOut.awardedCredits > 0) {
          const highlight = revOut.events.find((e) => e.category !== 'drive') ?? revOut.events[0];
          this.callbacks.onAwardCredits?.(revOut.awardedCredits, highlight?.label ?? 'Free Roam');
          if (
            revOut.events.some(
              (e) => e.category === 'air' || (e.category === 'speed' && e.amount >= 100)
            )
          ) {
            this.audio.playCheckpointChime();
          }
        }
      }
    }
  }

  private sampleVehicleTireTracks(
    state: VehiclePhysicsState,
    channelOffset: number,
    vId: VehicleId = this.vehicleId
  ): void {
    const sinY = Math.sin(state.yaw);
    const cosY = Math.cos(state.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    const spec = VEHICLE_SPECS[vId];
    for (let i = 0; i < 4; i++) {
      const w = state.wheels[i];
      const wx = state.x + rightX * w.localX + fwdX * -w.localZ;
      const wz = state.z + rightZ * w.localX + fwdZ * -w.localZ;
      const wy = terrainHeightFast(wx, wz);
      const movingOnGround = w.contact && state.speedKmh > 2.0;
      this.world.tireTracks.addWheelSample(
        channelOffset + i,
        wx,
        wy,
        wz,
        rightX,
        rightZ,
        movingOnGround,
        w.slipRatio,
        w.surface,
        this.weather.rainIntensity
      );
      // Localized sand rut depression + displaced berm stamping on soft/wet/compacted sand
      if (movingOnGround) {
        const slipMag = Math.abs(w.slipRatio) + Math.abs(w.slipAngleRad) * 0.85;
        this.world.terrainChunks.stampWheelRut(
          wx,
          wz,
          spec.wheelWidth,
          w.normalForceN,
          slipMag,
          w.surface
        );
      }
    }
  }

  private tick = (): void => {
    if (this.destroyed) return;

    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedSec += dt;

    // 0. Adaptive Resolution Tracking (hardware GPU only)
    if (!this.isSoftwareGl && this.adaptiveRes.recordFrame(rawDt * 1000)) {
      const w = Math.max(320, this.container.clientWidth || window.innerWidth);
      const h = Math.max(240, this.container.clientHeight || window.innerHeight);
      const pr = this.adaptiveRes.getEffectivePixelRatio(
        window.devicePixelRatio || 1,
        this.isSoftwareGl
      );
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h, false);
      this.postPipeline.setSize(w, h, pr);
    }

    // 1. Update Weather, Dynamic Day/Night Cycle, HDR IBL & Lighting
    const prevWeatherMode = this.weather.currentMode;
    const weatherDt = Math.min(Math.max(rawDt, 0.001), 0.35);
    const activeWeather = this.weather.update(
      weatherDt,
      this.state.x,
      this.state.z,
      this.renderer,
      this.scene,
      this.hdrBank,
      this.world.terrainMaterial
    );
    this.graphics.timeOfDayHours = this.weather.timeOfDayHours;
    if (this.weather.lightningTriggered && this.phase === 'playing') {
      this.audio.playThunder(0.85);
    }
    if (activeWeather !== prevWeatherMode && this.callbacks.onWeatherChange) {
      this.callbacks.onWeatherChange(activeWeather);
    }

    // 2. Fixed-Timestep Simulation Step (paused during attract/title or open menu drawers)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    } else if (isGameplaySimulationActive(this.phase, this.garagePreview, this.menuOpen)) {
      if (this.gameMode === 'race') {
        if (this.raceCountdownSec > 0) {
          const countdownDt = Math.min(Math.max(rawDt, 0.001), 0.25);
          this.raceCountdownSec = Math.max(0, this.raceCountdownSec - countdownDt);
          const ceilNum = Math.ceil(this.raceCountdownSec);
          if (ceilNum > 0 && ceilNum < this.lastCountdownBeep) {
            this.lastCountdownBeep = ceilNum;
            this.audio.playCountdownBeep(false);
          }
          if (this.raceCountdownSec === 0 && !this.goAnnounced) {
            this.goAnnounced = true;
            this.audio.playCountdownBeep(true);
            this.callbacks.onToast('GO! Follow the gold arrow to Gate 1!');
          }
        }
      }

      const input = this.readInput();
      this.simAccum = Math.min(this.simAccum + dt, FIXED_DT * MAX_SUBSTEPS);
      while (this.simAccum >= FIXED_DT) {
        copyVehiclePose(this.state, this.prevPlayerPose);
        for (const slot of this.aiSlots) {
          if (slot.rig.root.visible) copyVehiclePose(slot.state, slot.prevPose);
        }
        this.simAccum -= FIXED_DT;
        this.stepSimulationFixed(FIXED_DT, input);
        copyVehiclePose(this.state, this.currPlayerPose);
        for (const slot of this.aiSlots) {
          if (slot.rig.root.visible) copyVehiclePose(slot.state, slot.currPose);
        }
        if ((this.phase as GamePhase) === 'gameover') break;
      }
    }

    // Update Cabin Wiper Oscillation & Blinking Turn Indicators
    const wipersActive =
      this.wipersMode === 'on' ||
      (this.wipersMode === 'auto' && this.weather.rainIntensity > 0.14);
    if (wipersActive && (this.phase === 'playing' || this.garagePreview)) {
      this.wiperPhase += dt * 4.4;
      const halfCycle = Math.floor(this.wiperPhase / Math.PI);
      if (halfCycle !== this.lastWiperHalfCycle) {
        this.lastWiperHalfCycle = halfCycle;
        if (this.phase === 'playing' && !this.garagePreview) {
          this.audio.playWiperSwish();
        }
      }
      const sweep01 = 0.5 - 0.5 * Math.cos(this.wiperPhase);
      this.wiperAngle = -1.25 + sweep01 * 1.5;
    } else {
      this.wiperAngle += (-1.25 - this.wiperAngle) * Math.min(1, dt * 8);
    }

    if (this.turnSignal !== 'off') {
      this.indicatorTimer += dt;
      if (this.indicatorTimer >= 0.48) {
        this.indicatorTimer -= 0.48;
        this.indicatorBlinkOn = !this.indicatorBlinkOn;
        if (this.phase === 'playing') {
          this.audio.playIndicatorTick(this.indicatorBlinkOn);
        }
      }
    } else {
      this.indicatorTimer = 0;
      this.indicatorBlinkOn = false;
    }

    // 3. Interpolated Rendering for 3D Player SUV, AI Rival SUV & 3D Suspension Ray Debug Overlay
    const activeGates = this.getActiveGates();
    const activeGateIdx = this.getActiveTargetGateIndex();
    const targetGate = activeGateIdx >= 0 ? activeGates[activeGateIdx] : activeGates[0];
    const targetDir = computeTargetDirection(
      this.state.x,
      this.state.z,
      this.state.yaw,
      targetGate.x,
      targetGate.z
    );

    const interpAlpha = Math.max(0, Math.min(1, this.simAccum / FIXED_DT));
    interpolateVehiclePose(
      this.prevPlayerPose,
      this.currPlayerPose,
      interpAlpha,
      this.interpPlayerPose
    );
    syncVehicleRig(
      this.vehicleRig,
      this.state,
      this.vehicleId,
      this.tuning.rideHeight,
      this.weather.headlightStrength,
      this.elapsedSec,
      this.interpPlayerPose,
      this.buildCabinTelemetry(targetDir.hudArrowDeg)
    );

    if (this.physicsDebugViz.visible) {
      this.updatePhysicsDebugOverlay();
    }

    for (const slot of this.aiSlots) {
      if (!slot.rig.root.visible) continue;
      interpolateVehiclePose(slot.prevPose, slot.currPose, interpAlpha, slot.interpPose);
      syncVehicleRig(
        slot.rig,
        slot.state,
        slot.vehicleId,
        slot.tuning.rideHeight,
        this.weather.headlightStrength,
        this.elapsedSec,
        slot.interpPose
      );
      const camDx = slot.interpPose.x - this.camera.position.x;
      const camDz = slot.interpPose.z - this.camera.position.z;
      const camDistSq = camDx * camDx + camDz * camDz;
      slot.markerMesh.visible = camDistSq > 14 * 14;
      if (slot.markerMesh.visible) {
        slot.markerMesh.rotation.y = this.elapsedSec * 2.8;
        slot.markerMesh.position.y =
          VEHICLE_SPECS[slot.vehicleId].bodyHeight + 0.85 + Math.sin(this.elapsedSec * 4.5) * 0.12;
      }
    }

    // Position & orient the 3D Floating Directional Guidance Arrow (Race mode only, visible in ALL driving views including Cockpit!)
    const showArrow =
      this.gameMode === 'race' &&
      activeGateIdx >= 0 &&
      this.phase === 'playing' &&
      !this.garagePreview;
    this.world.guidanceArrow.visible = showArrow;
    if (showArrow && targetGate) {
      const diff = wrapAngleDiff(targetDir.worldBearingRad, this.smoothArrowYaw);
      this.smoothArrowYaw += diff * (1 - Math.exp(-10 * dt));
      const bob = Math.sin(this.elapsedSec * 4.2) * 0.05;
      const spec = VEHICLE_SPECS[this.vehicleId];
      if (this.cameraMode === 'cockpit' || this.cameraMode === 'hood') {
        _rigPos.copy(this.vehicleRig.root.position);
        _rigQuat.copy(this.vehicleRig.root.quaternion);
        const hudHoverY = Math.min(
          spec.bodyHeight + 0.35,
          spec.cameraOffsets.hoodPos[1] + 0.44
        );
        _arrowLocal
          .set(0, hudHoverY + bob * 0.5, -(spec.bodyLength * 0.5 + 1.45))
          .applyQuaternion(_rigQuat);
        this.world.guidanceArrow.position.copy(_rigPos).add(_arrowLocal);
        this.world.guidanceArrow.scale.setScalar(0.36);
        this.world.guidanceArrow.rotation.order = 'YXZ';
        this.world.guidanceArrow.rotation.set(0.22, this.smoothArrowYaw, 0);
      } else {
        const arrowRoofLift = spec.bodyHeight + 1.12;
        this.world.guidanceArrow.position.set(
          this.state.x,
          this.state.y + arrowRoofLift + bob,
          this.state.z
        );
        this.world.guidanceArrow.scale.setScalar(0.56);
        this.world.guidanceArrow.rotation.order = 'YXZ';
        this.world.guidanceArrow.rotation.set(0.28, this.smoothArrowYaw, 0);
      }
    }

    // Update High-Speed 3D Aero Airflow Streaks (visible in exterior and cockpit driving cameras)
    const speedKmh = this.state.speedKmh;
    const showAero =
      this.phase === 'playing' &&
      !this.garagePreview &&
      this.cameraMode !== 'garage' &&
      speedKmh > 62;
    this.aeroLines.visible = showAero;
    if (showAero) {
      const normSpeed = Math.min(1, (speedKmh - 62) / 115);
      const boostFactor = this.state.boostActive ? 1.45 : 1.0;
      this.aeroMat.opacity = Math.min(0.62, normSpeed * 0.42 * boostFactor);
      this.aeroMat.color.setHex(this.state.boostActive ? 0xfbbf24 : 0xe0f2fe);

      _rigPos.copy(this.vehicleRig.root.position);
      _rigQuat.copy(this.vehicleRig.root.quaternion);
      const streamVel = (18 + speedKmh * 0.24) * boostFactor;

      for (let i = 0; i < AERO_STREAK_COUNT; i++) {
        const slot = this.aeroSlots[i];
        slot.z += streamVel * slot.speedMul * dt;
        if (slot.z > 4.2) {
          slot.z = -5.4 - Math.random() * 2.0;
          const sideSign = i % 2 === 0 ? -1 : 1;
          slot.x = sideSign * (0.95 + Math.random() * 1.45);
          slot.y = 0.25 + Math.random() * 1.35;
        }
        const streakLen = slot.len * (0.65 + normSpeed * 1.15) * boostFactor;
        const baseIdx = i * 6;

        _aeroVec.set(slot.x, slot.y, slot.z).applyQuaternion(_rigQuat).add(_rigPos);
        this.aeroPositions[baseIdx] = _aeroVec.x;
        this.aeroPositions[baseIdx + 1] = _aeroVec.y;
        this.aeroPositions[baseIdx + 2] = _aeroVec.z;

        _aeroVec.set(slot.x, slot.y, slot.z + streakLen).applyQuaternion(_rigQuat).add(_rigPos);
        this.aeroPositions[baseIdx + 3] = _aeroVec.x;
        this.aeroPositions[baseIdx + 4] = _aeroVec.y;
        this.aeroPositions[baseIdx + 5] = _aeroVec.z;
      }
      (this.aeroGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.phase === 'playing' && !this.garagePreview) {
      this.sampleVehicleTireTracks(this.state, 0, this.vehicleId);
      this.emitVehicleParticles(dt);
      if (this.gameMode === 'race') {
        for (let i = 0; i < this.aiSlots.length; i++) {
          const slot = this.aiSlots[i];
          if (!slot.rig.root.visible) continue;
          this.sampleVehicleTireTracks(slot.state, 4 + i * 4, slot.vehicleId);
          this.emitAiDustParticles(slot, dt);
        }
      }
    }

    // 4. Update World Chunks/LOD, Destructibles, Active Gate Highlight, Tire Tracks, Wind-Advected Dust & Weather
    this.world.updateWorld(
      dt,
      this.elapsedSec,
      this.state.x,
      this.state.y,
      this.state.z,
      this.weather.sandStormIntensity,
      this.weather.rainIntensity,
      this.weather.nightFactor,
      this.checkpointCollected,
      activeGateIdx,
      this.weather.windX,
      this.weather.windZ,
      this.weather.sunDirX,
      this.weather.sunDirY,
      this.weather.sunDirZ,
      this.weather.atmosphere.skyHorizonHex,
      this.weather.atmosphere.sunColorHex,
      activeGateIdx >= 0 ? { x: targetGate.x, z: targetGate.z } : null
    );

    // 5. Update Procedural Audio Synth (vehicle profile, gear, engine load, surface friction, wind, weather)
    this.audio.updateTelemetry(
      this.state.rpm,
      this.state.throttle,
      this.state.turboPsi,
      this.state.speedKmh,
      this.state.isDrifting,
      this.weather.sandStormIntensity,
      this.weather.rainIntensity,
      isGameplaySimulationActive(this.phase, this.garagePreview, this.menuOpen),
      dt,
      this.weather.nightFactor,
      this.weather.windSpeed,
      this.vehicleId,
      this.state.gear,
      this.currentEngineLoad,
      this.state.surface
    );

    // 6. Camera Rig Update
    this.updateCamera(dt);

    // 7. Render Frame (Optimized Post-Processing Composer or Direct Fallback)
    this.postPipeline.updateAtmosphere(
      this.weather.atmosphere,
      this.weather.lightningFlash,
      this.camera
    );
    this.postPipeline.render(this.scene, this.camera);

    // 8. Throttled HUD Telemetry (~10Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.095) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private emitAiDustParticles(slot: AiRacerSlot, dt: number): void {
    const aiState = slot.state;
    const speed = aiState.speedKmh;
    if (aiState.groundedWheels <= 0 || speed < 5) return;
    const sinY = Math.sin(aiState.yaw);
    const cosY = Math.cos(aiState.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    slot.dustAccum += Math.min(20, speed * 0.34) * dt;
    let emitted = 0;
    while (slot.dustAccum >= 1 && emitted < 2) {
      slot.dustAccum -= 1;
      emitted++;
      const w = aiState.wheels[Math.random() < 0.5 ? 2 : 3];
      if (!w.contact) continue;
      const wx = aiState.x + rightX * w.localX + fwdX * -w.localZ;
      const wz = aiState.z + rightZ * w.localX + fwdZ * -w.localZ;
      const tint =
        aiState.surface === 'wet_sand'
          ? 0xc8eaee
          : aiState.surface === 'mud'
            ? 0x4f3d2f
            : aiState.surface === 'snow' || aiState.surface === 'ice'
              ? 0xe8f1f8
              : 0xebb176;
      this.world.emitDustCloud(
        wx - fwdX * 0.3,
        w.worldY - 0.1,
        wz - fwdZ * 0.3,
        -fwdX * (2.5 + speed * 0.06) + (Math.random() - 0.5) * 1.4,
        1.1 + Math.random() * 1.5,
        -fwdZ * (2.5 + speed * 0.06) + (Math.random() - 0.5) * 1.4,
        1.2,
        4.0,
        1.1,
        tint,
        0.48
      );
    }
    if (slot.dustAccum > 3) slot.dustAccum = 3;
  }

  private emitVehicleParticles(dt: number): void {
    const spec = VEHICLE_SPECS[this.vehicleId];
    const sinY = Math.sin(this.state.yaw);
    const cosY = Math.cos(this.state.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    // Smooth longitudinal acceleration estimate (m/s^2) for launch & braking dust surges
    const instAccel = (this.state.forwardSpeed - this.prevForwardSpeed) / Math.max(0.005, dt);
    this.prevForwardSpeed = this.state.forwardSpeed;
    this.smoothedAccelMps2 += (instAccel - this.smoothedAccelMps2) * (1 - Math.exp(-8 * dt));

    const speed = this.state.speedKmh;
    const windX = this.weather.windX;
    const windZ = this.weather.windZ;

    if (this.state.surface === 'wet_sand' && this.state.groundedWheels > 0 && speed > 14) {
      this.audio.playWaterSplash(Math.min(1, speed / 75));
    }

    // Physics-driven per-wheel emission across ALL 4 WHEELS independently!
    for (let i = 0; i < 4; i++) {
      const w = this.state.wheels[i];
      const wheelLinearSpeedMs = Math.abs(w.angularVelocity) * spec.wheelRadius;
      const emission = computeWheelDustEmission({
        contact: w.contact,
        wheelLinearSpeedMs,
        slipRatio: w.slipRatio,
        slipAngleRad: w.slipAngleRad,
        accelerationMps2: this.smoothedAccelMps2,
        surface: w.surface,
        vehicleSpeedKmh: speed,
        isDrifting: this.state.isDrifting,
        handbrake: this.state.handbrake,
        windX,
        windZ,
        rainIntensity: this.weather.rainIntensity,
      });

      const sideSign = w.localX < 0 ? -1 : 1;
      const kickSpeed =
        1.8 +
        Math.min(8.5, wheelLinearSpeedMs * 0.34) +
        emission.driftDustIntensity * 3.0;
      const lateralSpray =
        sideSign * (0.7 + emission.driftDustIntensity * 3.2) +
        Math.sin(w.slipAngleRad) * 2.2;

      const emitX = w.contactX - fwdX * 0.28;
      const emitY = w.contactY + 0.14;
      const emitZ = w.contactZ - fwdZ * 0.28;
      const baseVx = -fwdX * kickSpeed + rightX * lateralSpray + emission.windCarryX;
      const baseVy = 1.0 + emission.driftDustIntensity * 1.15 + Math.min(1.4, speed * 0.015);
      const baseVz = -fwdZ * kickSpeed + rightZ * lateralSpray + emission.windCarryZ;

      const normIntensity = Math.min(
        1,
        (emission.dustCloudRate + emission.fineSandRate * 0.4) / 36
      );
      this.world.particleSystem.recordWheelEmitter(
        i,
        emitX,
        emitY,
        emitZ,
        baseVx,
        baseVy,
        baseVz,
        normIntensity,
        w.contact && normIntensity > 0.03
      );

      if (!w.contact) continue;

      const densityMult = GRAPHICS_PRESET_CONFIGS[this.graphics.preset].particleDensityMultiplier;

      // 1. Large billowing dust clouds + drifting rooster-tail curtains
      this.wheelDustAccums[i] += emission.dustCloudRate * densityMult * dt;
      let clouds = 0;
      while (this.wheelDustAccums[i] >= 1 && clouds < 3) {
        this.wheelDustAccums[i] -= 1;
        clouds++;
        this.world.particleSystem.emitDustCloud(
          emitX + (Math.random() - 0.5) * 0.36,
          emitY + Math.random() * 0.18,
          emitZ + (Math.random() - 0.5) * 0.36,
          baseVx + (Math.random() - 0.5) * 1.4,
          baseVy + Math.random() * 1.45,
          baseVz + (Math.random() - 0.5) * 1.4,
          emission.cloudStartSize,
          emission.cloudEndSize,
          1.05 + Math.random() * 0.65,
          emission.tintHex,
          emission.cloudAlpha
        );
      }
      if (this.wheelDustAccums[i] > 3) this.wheelDustAccums[i] = 3;

      // 2. Fine airborne sand grains drifting downwind
      this.wheelFineAccums[i] += emission.fineSandRate * densityMult * dt;
      let fines = 0;
      while (this.wheelFineAccums[i] >= 1 && fines < 4) {
        this.wheelFineAccums[i] -= 1;
        fines++;
        this.world.particleSystem.emitFineSand(
          emitX + (Math.random() - 0.5) * 0.4,
          emitY + Math.random() * 0.25,
          emitZ + (Math.random() - 0.5) * 0.4,
          baseVx * 0.9 + windX * 0.35 + (Math.random() - 0.5) * 2.1,
          0.9 + Math.random() * 2.1 + emission.driftDustIntensity * 0.9,
          baseVz * 0.9 + windZ * 0.35 + (Math.random() - 0.5) * 2.1,
          0.22 + Math.random() * 0.24,
          0.75 + Math.random() * 0.65,
          emission.tintHex,
          0.72
        );
      }
      if (this.wheelFineAccums[i] > 4) this.wheelFineAccums[i] = 4;

      // 3. Ballistic flying sand clods / water droplets
      this.wheelClodAccums[i] += emission.sandClodRate * densityMult * dt;
      let clods = 0;
      while (this.wheelClodAccums[i] >= 1 && clods < 2) {
        this.wheelClodAccums[i] -= 1;
        clods++;
        const isWet = w.surface === 'wet_sand';
        this.world.particleSystem.emitDebris(
          isWet ? 'water' : 'sand_clod',
          emitX + (Math.random() - 0.5) * 0.26,
          emitY + 0.08,
          emitZ + (Math.random() - 0.5) * 0.26,
          -fwdX * (3.0 + Math.random() * 3.8) + rightX * lateralSpray * 0.45 + (Math.random() - 0.5) * 2.0,
          (isWet ? 3.2 : 2.3) + Math.random() * 2.8,
          -fwdZ * (3.0 + Math.random() * 3.8) + rightZ * lateralSpray * 0.45 + (Math.random() - 0.5) * 2.0,
          0.32 + Math.random() * 0.28,
          0.55 + Math.random() * 0.3
        );
      }
      if (this.wheelClodAccums[i] > 2) this.wheelClodAccums[i] = 2;

      // 4. Angular rock debris chips on gravel & canyon sandstone
      this.wheelRockAccums[i] += emission.rockDebrisRate * dt;
      let rocks = 0;
      while (this.wheelRockAccums[i] >= 1 && rocks < 2) {
        this.wheelRockAccums[i] -= 1;
        rocks++;
        this.world.particleSystem.emitDebris(
          'rock_debris',
          emitX + (Math.random() - 0.5) * 0.26,
          emitY + 0.08,
          emitZ + (Math.random() - 0.5) * 0.26,
          -fwdX * (3.6 + Math.random() * 4.5) + rightX * lateralSpray * 0.5 + (Math.random() - 0.5) * 2.4,
          2.6 + Math.random() * 3.4,
          -fwdZ * (3.6 + Math.random() * 4.5) + rightZ * lateralSpray * 0.5 + (Math.random() - 0.5) * 2.4,
          0.34 + Math.random() * 0.32,
          0.6 + Math.random() * 0.32
        );
      }
      if (this.wheelRockAccums[i] > 2) this.wheelRockAccums[i] = 2;
    }

    const noseDist = spec.bodyLength * 0.36;

    // Dark engine smoke when engine block is heavily damaged
    if (this.state.damage.components.engine < 55) {
      const smokeRate = ((55 - this.state.damage.components.engine) / 55) * 14;
      this.smokeParticleAccum += smokeRate * dt;
      while (this.smokeParticleAccum >= 1) {
        this.smokeParticleAccum -= 1;
        this.world.emitDustCloud(
          this.state.x + fwdX * noseDist + (Math.random() - 0.5) * 0.45,
          this.state.y + 1.05,
          this.state.z + fwdZ * noseDist + (Math.random() - 0.5) * 0.45,
          this.state.vx * 0.25 + windX * 0.25 + (Math.random() - 0.5) * 0.8,
          2.0 + Math.random() * 1.2,
          this.state.vz * 0.25 + windZ * 0.25 + (Math.random() - 0.5) * 0.8,
          0.95,
          3.4,
          1.35,
          0x2d2927,
          0.62
        );
      }
    }

    // Bright white-gray radiator steam hiss when coolant overheats or radiator core is ruptured
    if (this.state.damage.overheating || this.state.damage.components.radiator < 58) {
      const radSeverity = Math.max(
        this.state.damage.overheating ? (this.state.damage.coolantTempC - 104) / 28 : 0,
        (58 - this.state.damage.components.radiator) / 58
      );
      const steamRate = Math.min(18, 4 + radSeverity * 14);
      this.steamParticleAccum += steamRate * dt;
      while (this.steamParticleAccum >= 1) {
        this.steamParticleAccum -= 1;
        this.world.emitDustCloud(
          this.state.x + fwdX * (noseDist + 0.32) + (Math.random() - 0.5) * 0.52,
          this.state.y + 0.92,
          this.state.z + fwdZ * (noseDist + 0.32) + (Math.random() - 0.5) * 0.52,
          this.state.vx * 0.3 + windX * 0.3 + (Math.random() - 0.5) * 0.9,
          2.6 + Math.random() * 1.5,
          this.state.vz * 0.3 + windZ * 0.3 + (Math.random() - 0.5) * 0.9,
          0.75,
          2.8,
          1.15,
          0xe2e8f0,
          0.52
        );
      }
    }

    // Tactile amber exhaust boost plume when turbo boost is actively surging
    if (this.state.boostActive && this.phase === 'playing') {
      this.boostExhaustAccum += 26 * dt;
      while (this.boostExhaustAccum >= 1) {
        this.boostExhaustAccum -= 1;
        const tailDist = spec.bodyLength * 0.48;
        this.world.emitDustCloud(
          this.state.x - fwdX * tailDist + rightX * (spec.bodyWidth * 0.22),
          this.state.y + 0.34,
          this.state.z - fwdZ * tailDist + rightZ * (spec.bodyWidth * 0.22),
          -fwdX * (9.5 + speed * 0.08) + (Math.random() - 0.5) * 0.9,
          0.35 + Math.random() * 0.45,
          -fwdZ * (9.5 + speed * 0.08) + (Math.random() - 0.5) * 0.9,
          0.32,
          1.15,
          0.36,
          0xf59e0b,
          0.52
        );
      }
    } else {
      this.boostExhaustAccum = 0;
    }
  }

  private renderNow(snapCamera = false, snapWeather = false): void {
    if (this.destroyed) return;
    this.weather.update(
      0.016,
      this.state.x,
      this.state.z,
      this.renderer,
      this.scene,
      this.hdrBank,
      this.world.terrainMaterial,
      snapWeather
    );
    this.graphics.timeOfDayHours = this.weather.timeOfDayHours;

    const activeGates = this.getActiveGates();
    const activeGateIdx = this.getActiveTargetGateIndex();
    const targetGate = activeGateIdx >= 0 ? activeGates[activeGateIdx] : activeGates[0];
    const targetDir = computeTargetDirection(
      this.state.x,
      this.state.z,
      this.state.yaw,
      targetGate.x,
      targetGate.z
    );

    copyVehiclePose(this.state, this.currPlayerPose);
    syncVehicleRig(
      this.vehicleRig,
      this.state,
      this.vehicleId,
      this.tuning.rideHeight,
      this.weather.headlightStrength,
      this.elapsedSec,
      this.currPlayerPose,
      this.buildCabinTelemetry(targetDir.hudArrowDeg)
    );

    for (const slot of this.aiSlots) {
      if (!slot.rig.root.visible) continue;
      copyVehiclePose(slot.state, slot.currPose);
      syncVehicleRig(
        slot.rig,
        slot.state,
        slot.vehicleId,
        slot.tuning.rideHeight,
        this.weather.headlightStrength,
        this.elapsedSec,
        slot.currPose
      );
    }

    this.world.updateWorld(
      0.016,
      this.elapsedSec,
      this.state.x,
      this.state.y,
      this.state.z,
      this.weather.sandStormIntensity,
      this.weather.rainIntensity,
      this.weather.nightFactor,
      this.checkpointCollected,
      activeGateIdx,
      this.weather.windX,
      this.weather.windZ,
      this.weather.sunDirX,
      this.weather.sunDirY,
      this.weather.sunDirZ,
      this.weather.atmosphere.skyHorizonHex,
      this.weather.atmosphere.sunColorHex,
      activeGateIdx >= 0 ? { x: targetGate.x, z: targetGate.z } : null
    );

    if (snapCamera) {
      this.chaseHeading = this.state.yaw;
      this.camLatSway = 0;
    }
    this.updateCamera(0.016, snapCamera);

    this.postPipeline.updateAtmosphere(
      this.weather.atmosphere,
      this.weather.lightningFlash,
      this.camera
    );
    this.postPipeline.render(this.scene, this.camera);
  }

  private updateCamera(dt: number, snap = false): void {
    const spec = VEHICLE_SPECS[this.vehicleId];
    const camCfg = spec.cameraOffsets;
    const sinY = Math.sin(this.state.yaw);
    const cosY = Math.cos(this.state.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;

    // Rendered chassis pose (already interpolated by syncVehicleRig!) for rock-solid mounted cameras
    _rigPos.copy(this.vehicleRig.root.position);
    _rigQuat.copy(this.vehicleRig.root.quaternion);
    const bodyYOff = this.vehicleRig.bodyGroup.position.y;

    let targetFov = 56;
    let targetNear = 0.25;
    let rigidAttach = false;

    const isHeavyRig = false;
    const isLowCar =
      spec.category === 'hatchback' ||
      spec.category === 'hypercar' ||
      spec.category === 'luxury_gt';

    if (this.garagePreview || this.cameraMode === 'garage') {
      // 5. Garage Inspection Camera (auto-rotates gently when in Hero mode, pauses on manual drag or angle snap)
      if (!snap && this.garagePreview && this.garageAutoRotate && !this.isDraggingOrbit && this.cameraMode === 'garage') {
        this.orbitYaw += dt * 0.22;
      }
      const isTallRig = spec.bodyHeight > 1.9;
      const dist = this.garagePreview
        ? camCfg.garageDist * (isTallRig ? 1.44 : 1.3)
        : camCfg.garageDist;
      const centerLift = this.garagePreview
        ? isHeavyRig
          ? -1.05
          : isLowCar
            ? -0.95
            : isTallRig
              ? -1.45
              : -1.25
        : isHeavyRig
          ? 0.88
          : isLowCar
            ? 0.28
            : 0.45;
      _desiredCamPos.set(
        this.state.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * dist,
        this.state.y +
          (isHeavyRig
            ? 1.72
            : isLowCar
              ? this.garagePreview
                ? 0.88
                : 0.72
              : this.garagePreview
                ? 1.15
                : 0.96) +
          Math.sin(this.orbitPitch) * dist * 0.52,
        this.state.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * dist
      );
      const camGroundY = terrainHeightFast(_desiredCamPos.x, _desiredCamPos.z);
      if (_desiredCamPos.y < camGroundY + 0.85) {
        _desiredCamPos.y = camGroundY + 0.85;
      }
      _desiredLookAt.set(this.state.x, this.state.y + centerLift, this.state.z);
      this.camera.up.copy(_worldUpVec);
    } else if (this.phase === 'title') {
      const orbitDrift = Math.sin(this.elapsedSec * 0.24) * 0.12 + this.titlePointerX * 0.14;
      const isMarinaTitle = this.playgroundId === 'metro_city';
      const angle = (isMarinaTitle ? 0.36 : 2.38) + orbitDrift;
      const dist = camCfg.garageDist * (isMarinaTitle ? 0.96 : 1.02);
      const hOff = isLowCar ? 0.92 : isMarinaTitle ? 1.38 : 1.24;
      _desiredCamPos.set(
        this.state.x + Math.sin(angle) * dist,
        this.state.y + hOff - this.titlePointerY * 0.28,
        this.state.z + Math.cos(angle) * dist
      );
      const lookLeftShift = isMarinaTitle ? -0.45 : -1.35;
      _desiredLookAt.set(
        this.state.x + lookLeftShift,
        this.state.y + (isLowCar ? 0.22 : isMarinaTitle ? 0.58 : 0.36),
        this.state.z + (isMarinaTitle ? -4.5 : 0.55)
      );
      this.camera.up.copy(_worldUpVec);
    } else if (this.cameraMode === 'cockpit') {
      // 4. First-Person Cockpit Camera (driver's eye framing steering wheel, gloved hands, digital dash, hood & road)
      const [cx, cy, cz] = camCfg.cockpitPos;
      const eyeY = cy + bodyYOff - 0.07;
      _camLocal.set(cx, eyeY, cz + 0.1).applyQuaternion(_rigQuat);
      _desiredCamPos.copy(_rigPos).add(_camLocal);

      _camLookLocal.set(cx * 0.16, eyeY - 1.55, cz - 22.0).applyQuaternion(_rigQuat);
      _desiredLookAt.copy(_rigPos).add(_camLookLocal);

      // Blend vehicle up with world up for natural head stabilization while tracking full rollovers
      _camUpVec.set(0, 1, 0).applyQuaternion(_rigQuat);
      if (_camUpVec.y > 0.35) {
        _camUpVec.lerp(_worldUpVec, 0.35).normalize();
      }
      this.camera.up.copy(_camUpVec);

      targetFov = 78 + Math.min(8, this.state.speedKmh * 0.06) + (this.state.boostActive ? 3.5 : 0);
      targetNear = 0.08;
      rigidAttach = true;
    } else if (this.cameraMode === 'hood') {
      // 3. Hood Camera (rigidly mounted on hood looking forward over fenders & desert trail)
      const [hx, hy, hz] = camCfg.hoodPos;
      const mountY = hy + bodyYOff;
      _camLocal.set(hx, mountY, hz).applyQuaternion(_rigQuat);
      _desiredCamPos.copy(_rigPos).add(_camLocal);

      _camLookLocal.set(hx, mountY - 0.45, hz - 24.0).applyQuaternion(_rigQuat);
      _desiredLookAt.copy(_rigPos).add(_camLookLocal);

      _camUpVec.set(0, 1, 0).applyQuaternion(_rigQuat);
      if (_camUpVec.y > 0.35) {
        _camUpVec.lerp(_worldUpVec, 0.45).normalize();
      }
      this.camera.up.copy(_camUpVec);

      targetFov = 64 + Math.min(10, this.state.speedKmh * 0.08);
      targetNear = 0.14;
      rigidAttach = true;
    } else if (this.cameraMode === 'close_chase') {
      // 2. Close Chase Camera (tight, low-slung dramatic off-road follow cam with corner sway & boost surge)
      const headingLagRate = this.state.isDrifting ? 4.2 : 6.8;
      const yawDiff = wrapAngleDiff(this.state.yaw, this.chaseHeading);
      this.chaseHeading += yawDiff * (1 - Math.exp(-headingLagRate * dt));

      const cFwdX = -Math.sin(this.chaseHeading);
      const cFwdZ = -Math.cos(this.chaseHeading);
      const cRightX = Math.cos(this.chaseHeading);
      const cRightZ = -Math.sin(this.chaseHeading);

      const targetSway = Math.max(-0.55, Math.min(0.55, -this.state.yawRate * 0.36));
      this.camLatSway += (targetSway - this.camLatSway) * (1 - Math.exp(-6.5 * dt));

      const boostPull = this.state.boostActive ? 0.52 : 0;
      const speedPull = Math.min(1.5, this.state.speedKmh * 0.014) + boostPull;
      const closeDist = camCfg.closeDist + speedPull;
      const closeHeight = camCfg.closeHeight + speedPull * 0.12;

      _desiredCamPos.set(
        this.state.x - cFwdX * closeDist + cRightX * this.camLatSway,
        this.state.y + closeHeight,
        this.state.z - cFwdZ * closeDist + cRightZ * this.camLatSway
      );
      const camGroundY = terrainHeightFast(_desiredCamPos.x, _desiredCamPos.z);
      if (_desiredCamPos.y < camGroundY + 1.15) {
        _desiredCamPos.y = camGroundY + 1.15;
      }

      _desiredLookAt.set(
        this.state.x + fwdX * 5.6,
        this.state.y + (isLowCar ? 0.72 : isHeavyRig ? 1.75 : 1.05),
        this.state.z + fwdZ * 5.6
      );
      this.camera.up.copy(_worldUpVec);
      targetFov = 60 + Math.min(12, this.state.speedKmh * 0.09) + (this.state.boostActive ? 4.8 : 0);
    } else {
      // 1. Third-Person Chase Camera (auto-scaled per vehicle size with corner sway & boost surge)
      const headingLagRate = this.state.isDrifting ? 3.2 : 5.4;
      const yawDiff = wrapAngleDiff(this.state.yaw, this.chaseHeading);
      this.chaseHeading += yawDiff * (1 - Math.exp(-headingLagRate * dt));

      const cFwdX = -Math.sin(this.chaseHeading);
      const cFwdZ = -Math.cos(this.chaseHeading);
      const cRightX = Math.cos(this.chaseHeading);
      const cRightZ = -Math.sin(this.chaseHeading);

      const targetSway = Math.max(-0.72, Math.min(0.72, -this.state.yawRate * 0.45));
      this.camLatSway += (targetSway - this.camLatSway) * (1 - Math.exp(-5.8 * dt));

      const boostPull = this.state.boostActive ? 0.65 : 0;
      const speedPull = Math.min(2.4, this.state.speedKmh * 0.021) + boostPull;
      const chaseDist = camCfg.chaseDist + speedPull;
      const chaseHeight = camCfg.chaseHeight + speedPull * 0.18;

      _desiredCamPos.set(
        this.state.x - cFwdX * chaseDist + cRightX * this.camLatSway,
        this.state.y + chaseHeight,
        this.state.z - cFwdZ * chaseDist + cRightZ * this.camLatSway
      );

      const camGroundY = terrainHeightFast(_desiredCamPos.x, _desiredCamPos.z);
      if (_desiredCamPos.y < camGroundY + 1.35) {
        _desiredCamPos.y = camGroundY + 1.35;
      }

      _desiredLookAt.set(
        this.state.x + fwdX * 6.8,
        this.state.y + (isLowCar ? 0.82 : isHeavyRig ? 1.95 : 1.15),
        this.state.z + fwdZ * 6.8
      );
      this.camera.up.copy(_worldUpVec);
      targetFov = 56 + Math.min(14, this.state.speedKmh * 0.095) + (this.state.boostActive ? 4.8 : 0);
    }

    if (rigidAttach || snap) {
      this.camera.position.copy(_desiredCamPos);
      _currentLookAt.copy(_desiredLookAt);
    } else {
      const posDamp =
        this.phase === 'title' ? 4.5 : this.cameraMode === 'close_chase' ? 12.0 : 8.5;
      const lookDamp = this.cameraMode === 'close_chase' ? 14.5 : 11.5;
      this.camera.position.lerp(_desiredCamPos, 1 - Math.exp(-posDamp * dt));
      _currentLookAt.lerp(_desiredLookAt, 1 - Math.exp(-lookDamp * dt));
    }

    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
    const shake = this.cameraTrauma * this.cameraTrauma;
    if (shake > 0.001) {
      const shakeScale = rigidAttach ? 0.22 : 1.0;
      this.camera.position.x += (Math.random() - 0.5) * shake * 0.72 * shakeScale;
      this.camera.position.y += (Math.random() - 0.5) * shake * 0.52 * shakeScale;
      this.camera.position.z += (Math.random() - 0.5) * shake * 0.72 * shakeScale;
    }

    this.camera.lookAt(_currentLookAt);

    let projDirty = false;
    if (snap && Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      projDirty = true;
    } else if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
      projDirty = true;
    }
    if (Math.abs(this.camera.near - targetNear) > 0.005) {
      this.camera.near = targetNear;
      projDirty = true;
    }
    if (projDirty) {
      this.camera.updateProjectionMatrix();
    }
  }

  private buildSnapshot(): HudSnapshot {
    const gates = this.getActiveGates();
    const totalStageGates = this.getTotalStageGates();
    const activeGateIdx = this.getActiveTargetGateIndex();
    const allGatesClearedFreeRoam = this.gameMode === 'free_roam' && activeGateIdx === -1;
    const targetGate = activeGateIdx >= 0 ? gates[activeGateIdx] : gates[0];
    const dir = computeTargetDirection(
      this.state.x,
      this.state.z,
      this.state.yaw,
      targetGate.x,
      targetGate.z
    );
    const racerEntries: MultiRacerEntry[] = [
      {
        id: 'player',
        name: `You · ${VEHICLE_SPECS[this.vehicleId].shortName}`,
        vehicleId: this.vehicleId,
        isPlayer: true,
        gateIndex: this.playerGateIndex,
        x: this.state.x,
        z: this.state.z,
        yaw: this.state.yaw,
        speedKmh: this.state.speedKmh,
        finishSec: this.playerFinishSec,
      },
      ...this.aiSlots.map((slot) => ({
        id: slot.id,
        name: slot.driverName,
        vehicleId: slot.vehicleId,
        isPlayer: false,
        gateIndex: slot.gateIndex,
        x: slot.state.x,
        z: slot.state.z,
        yaw: slot.state.yaw,
        speedKmh: slot.state.speedKmh,
        finishSec: slot.finishSec,
      })),
    ];
    const standings = computeMultiCarRaceStandings(
      racerEntries,
      gates,
      this.activeLevel.laps
    );
    if (
      this.phase === 'playing' &&
      this.gameMode === 'race' &&
      this.raceElapsedSec > 2.2 &&
      this.lastRacePos >= 4 &&
      standings.playerPosition <= 3
    ) {
      this.callbacks.onToast(`P${standings.playerPosition} · Podium Qualifying Zone!`);
    }
    this.lastRacePos = standings.playerPosition;
    const leadAiSummary =
      standings.racers.find((r) => !r.isPlayer) ?? standings.racers[0];

    const activeAlert =
      this.lastDamageAlert && Date.now() - this.lastDamageAlert.timestamp < 2800
        ? this.lastDamageAlert
        : null;

    const wheelsHud = this.state.wheels.map((w): WheelHudTelemetry => ({
      id: w.id,
      contact: w.contact,
      compressionPct: Math.round(w.compression * 100),
      normalLoadKn: Number((w.normalForceN / 1000).toFixed(1)),
      slipPct: Math.round(Math.abs(w.slipRatio) * 100),
      slipAngleDeg: Math.round((w.slipAngleRad * 180) / Math.PI),
      wheelRpm: Math.round(Math.abs(w.wheelRpm)),
      surface: w.surface,
    })) as [WheelHudTelemetry, WheelHudTelemetry, WheelHudTelemetry, WheelHudTelemetry];

    const c = this.state.damage.components;
    const suspensionHealthPct = Math.round(
      (c.suspension[0] + c.suspension[1] + c.suspension[2] + c.suspension[3]) * 0.25
    );
    const totalLaps = this.gameMode === 'race' ? this.activeLevel.laps : 1;
    const currentLap =
      this.gameMode === 'race'
        ? Math.min(totalLaps, Math.floor(this.playerGateIndex / gates.length) + 1)
        : 1;
    const trackLengthKm =
      this.gameMode === 'race'
        ? this.activeLevel.trackLengthKm
        : computeTrackLengthKm(gates, totalLaps);
    const wipersActive =
      this.wipersMode === 'on' ||
      (this.wipersMode === 'auto' && this.weather.rainIntensity > 0.14);

    return {
      gameMode: this.gameMode,
      playground: this.playgroundId,
      levelId: this.activeLevel.id,
      levelNumber: this.activeLevel.number,
      levelName: this.activeLevel.name,
      trackLengthKm,
      currentLap,
      totalLaps,
      credits: this.credits,
      repairCost: computeRepairCost(this.state.damage, this.state.fuelPct),
      speedKmh: Math.round(this.state.speedKmh),
      rpm: Math.round(this.state.rpm),
      engineTorqueNm: Math.round(this.state.engineTorqueNm),
      gear: this.state.gear,
      transmissionMode: this.transmissionMode,
      turboPsi: Math.round(this.state.turboPsi),
      boostPct: Math.round(this.state.boostPct),
      boostActive: this.state.boostActive,
      fuelPct: Math.round(this.state.fuelPct),
      tireTractionPct: Math.round(this.state.tireTractionPct),
      suspensionHealthPct,
      drivetrain: this.tuning.drivetrain,
      centerDiffLocked: this.state.centerDiffLocked,
      surface: this.state.surface,
      damage: cloneDamageState(this.state.damage, true),
      lastDamageAlert: activeAlert,
      x: this.state.x,
      z: this.state.z,
      yaw: this.state.yaw,
      pitchDeg: Math.round((this.state.pitch * 180) / Math.PI),
      rollDeg: Math.round((this.state.roll * 180) / Math.PI),
      distanceKm: Number((this.distanceMeters / 1000).toFixed(2)),
      topSpeedKmh: Math.round(this.topSpeedKmh),
      driftScore: Math.round(this.driftScore),
      bestAirTime: Number(this.bestAirTime.toFixed(1)),
      checkpointsCollected:
        this.gameMode === 'race'
          ? this.playerGateIndex
          : 0,
      checkpointsTotal: totalStageGates,
      nearestLandmark: findNearestLandmarkName(this.state.x, this.state.z),
      nextGateIndex: Math.max(0, activeGateIdx),
      nextGateName: targetGate.name,
      nextGateDistanceM: Math.round(dir.distanceM),
      nextGateArrowDeg: Math.round(dir.hudArrowDeg),
      allGatesClearedFreeRoam,
      inRepairZone: this.state.inRepairZone,
      isDrifting: this.state.isDrifting,
      isRolledOver: this.state.isRolledOver,
      rolloverProgress: Number(this.state.rolloverProgress.toFixed(2)),
      airTime: Number(this.state.airTime.toFixed(1)),
      weather: this.weather.currentMode,
      timeOfDayHours: Number(this.weather.timeOfDayHours.toFixed(2)),
      dayNightCycle: this.weather.dayNightCycle,
      headlightMode: this.graphics.headlightMode,
      headlightsOn: this.weather.headlightStrength > 0.35,
      hornActive: this.hornActive,
      wipersMode: this.wipersMode,
      wipersActive,
      turnSignal: this.turnSignal,
      indicatorBlinkOn: this.indicatorBlinkOn,
      graphicsPreset: this.graphics.preset,
      renderScalePct: Math.round(this.adaptiveRes.currentScale * 100),
      postProcessingActive: this.postPipeline.isUsingComposer,
      vehicleId: this.vehicleId,
      cameraMode: this.cameraMode,
      physicsDebug: this.physicsDebugViz.visible,
      wheels: wheelsHud,
      checkpointStates: [...this.checkpointCollected],
      race: {
        active: this.gameMode === 'race',
        countdownSec: Number(this.raceCountdownSec.toFixed(1)),
        elapsedSec: Number(this.raceElapsedSec.toFixed(1)),
        playerPosition: standings.playerPosition,
        totalRacers: standings.racers.length,
        podiumQualified: standings.playerPosition <= 3,
        playerGateIndex: this.playerGateIndex,
        aiGateIndex: leadAiSummary ? leadAiSummary.gateIndex : 0,
        totalGates: totalStageGates,
        currentLap,
        totalLaps,
        trackLengthKm,
        aiVehicleId: leadAiSummary ? leadAiSummary.vehicleId : 'nissan_patrol',
        aiName: leadAiSummary ? leadAiSummary.name : 'AI · Armada V8',
        aiX: leadAiSummary ? leadAiSummary.x : 0,
        aiZ: leadAiSummary ? leadAiSummary.z : 0,
        aiYaw: leadAiSummary ? leadAiSummary.yaw : 0,
        aiSpeedKmh: leadAiSummary ? leadAiSummary.speedKmh : 0,
        gapMeters: standings.gapMeters,
        winner: this.raceWinner,
        playerFinishSec: this.playerFinishSec,
        aiFinishSec: leadAiSummary ? leadAiSummary.finishSec : null,
        aiDifficulty: this.aiDifficulty,
        bestRaceTimeSec: this.bestRaceTimeSec,
        racers: standings.racers,
      },
      freeRoam: buildFreeRoamRevenueSnapshot(
        this.freeRoamRevenue,
        Date.now(),
        this.state.isDrifting,
        this.state.airTime,
        this.state.speedKmh
      ),
      envDebug: this.physicsDebugViz.visible
        ? (() => {
            const cStats = this.world.terrainChunks.stats;
            const pStats = this.world.particleSystem.stats;
            const dStats = this.world.destructibles.sim.getStats();
            return {
              activeChunks: cStats.activeChunks,
              totalChunks: cStats.totalChunks,
              lod0: cStats.lod0Count,
              lod1: cStats.lod1Count,
              lod2: cStats.lod2Count,
              deformedTexels: cStats.deformedTexels,
              maxRutDepthCm: cStats.maxRutDepthCm,
              windSpeedMs: Number(this.weather.windSpeed.toFixed(1)),
              windHeadingDeg: Math.round(((this.weather.windAngleRad * 180) / Math.PI + 360) % 360),
              activeDustClouds: pStats.activeDustClouds,
              activeFineSand: pStats.activeFineSand,
              activeDebris: pStats.activeDebris,
              intactBarriers: dStats.intactBarriers,
              totalBarriers: dStats.totalBarriers,
              movingStones: dStats.movingStones,
            };
          })()
        : undefined,
    };
  }

  private emitHudSnapshot(): void {
    this.callbacks.onHudUpdate(this.buildSnapshot());
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.vehicleRig.dispose();
    this.disposeAiSlots();
    this.physicsDebugViz.dispose();
    this.aeroGeo.dispose();
    this.aeroMat.dispose();
    this.aiMarkerGeo.dispose();
    this.aiMarkerMat.dispose();
    this.postPipeline.dispose();
    this.hdrBank.dispose();
    disposeSharedVehicleTextures();
    this.world.dispose();
    this.weather.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
