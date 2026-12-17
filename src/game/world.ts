import * as THREE from 'three';
import {
  createDesertParticleSystem,
  type DesertParticleSystem,
  type SolidDebrisKind,
} from './desertParticles';
import {
  createDestructibleWorldSystem,
  type DestructibleWorldSystem,
} from './destructibles';
import {
  CLIMB_ROAD_WAYPOINTS,
  GATE_PYLON_HALF_SPAN,
  GLACIER_LAKE_CENTER,
  HIGHWAY_SPLINE,
  HILL_CLIMB_SPLINE,
  ICE_PASS_SPLINE,
  INITIAL_CHECKPOINTS,
  JEBEL_SUMMIT,
  MESA_FORMATIONS,
  MUD_HWY_SPINE,
  OASIS_CENTER,
  PURE_HWY_LOOP,
  PURE_HWY_SPINE,
  REPAIR_BAY,
  STATIC_OBSTACLES,
  computeHighwayLampPlacements,
  distanceToClimbRoad,
  distanceToDesertTrack,
  distanceToHighway,
  distanceToMountainRoad,
  getActivePlayground,
  terrainHeightAt,
} from './terrain';
import {
  createTerrainChunkManager,
  type TerrainChunkManager,
} from './terrainChunks';
import { createTireTrackSystem, type TireTrackSystem } from './tireTracks';
import { GRAPHICS_PRESET_CONFIGS } from './rendering';
import { createMetroCityWorld } from './cityWorld';
import type { GraphicsPreset, PlaygroundId } from './types';

export interface DubaiWorld {
  group: THREE.Group;
  terrainMaterial: THREE.MeshStandardMaterial;
  terrainChunks: TerrainChunkManager;
  particleSystem: DesertParticleSystem;
  destructibles: DestructibleWorldSystem;
  waterMesh: THREE.Mesh;
  skylineWindowMat: THREE.MeshStandardMaterial;
  lanternMat: THREE.MeshStandardMaterial;
  checkpointRings: THREE.Mesh[];
  checkpointBeams: THREE.Mesh[];
  guidanceArrow: THREE.Group;
  repairBeacon: THREE.Mesh;
  tireTracks: TireTrackSystem;
  emitParticle: (
    kind: 'sand' | 'smoke' | 'spark' | 'water' | 'rock' | 'weather_sand' | 'weather_rain',
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    scale: number,
    life: number
  ) => void;
  emitDustCloud: (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    startSize: number,
    endSize: number,
    life: number,
    hexColor: number,
    maxAlpha: number
  ) => void;
  updateWorld: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    weatherSandIntensity: number,
    weatherRainIntensity: number,
    nightFactor: number,
    checkpointCollected: boolean[],
    activeTargetGateIndex?: number,
    windX?: number,
    windZ?: number,
    sunDirX?: number,
    sunDirY?: number,
    sunDirZ?: number,
    skyHorizonHex?: number,
    sunColorHex?: number,
    stageTargetPos?: { x: number; z: number } | null
  ) => void;
  setStageCheckpoints: (
    gates: readonly { x: number; z: number; isArchway?: boolean }[],
    gatesVisible?: boolean
  ) => void;
  rebuildForPlayground: (id: PlaygroundId, playerX?: number, playerZ?: number) => void;
  setGraphicsQuality: (preset: GraphicsPreset) => void;
  dispose: () => void;
}



function createRockBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    const strata = Math.sin(y * 0.42) * 42 + Math.cos(y * 1.15) * 18;
    for (let x = 0; x < 128; x++) {
      const crack = Math.sin(x * 0.22 + y * 0.07) * 20;
      const v = Math.max(0, Math.min(255, Math.round(128 + strata + crack)));
      const idx = (y * 128 + x) * 4;
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createBedouinTentTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e7dcc8';
  ctx.fillRect(0, 0, 256, 256);
  const bands = [
    { y: 24, h: 18, c: '#8b261d' },
    { y: 46, h: 8, c: '#1f1a17' },
    { y: 112, h: 24, c: '#8b261d' },
    { y: 140, h: 10, c: '#1f1a17' },
    { y: 204, h: 18, c: '#8b261d' },
  ];
  for (const b of bands) {
    ctx.fillStyle = b.c;
    ctx.fillRect(0, b.y, 256, b.h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}



/**
 * Creates a faceted, horizontally stratified angular sandstone boulder geometry
 * that looks like genuine UAE Hatta/Fossil Rock formations instead of round balls.
 */
function createStratifiedRockGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const strata = Math.sin(y * 6.5 + seed) * 0.09;
    const ridge = Math.cos(x * 3.1 + z * 2.7 + seed * 1.7) * 0.14;
    const chip = Math.sin((x - z) * 4.4 + y * 2.2) * 0.07;
    const scale = 0.88 + strata + ridge + chip;
    const yScaled = y < -0.25 ? y * 0.72 : y * (0.94 + ridge * 0.25);
    pos.setXYZ(i, x * scale, yScaled, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

const _dummyObj = new THREE.Object3D();

export function buildDubaiDesertWorld(renderer: THREE.WebGLRenderer): DubaiWorld {
  const group = new THREE.Group();

  const disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  } = { geometries: [], materials: [], textures: [] };

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposables.textures.push(t);
    return t;
  };

  // 1. Streaming 8x8 Chunked 3-Tier LOD Dubai Terrain with Multi-Layer PBR & Localized Tire Deformation
  const terrainChunks = createTerrainChunkManager(renderer);
  const terrainMaterial = terrainChunks.material;
  const rockAlbedo = terrainChunks.rockTexture;
  group.add(terrainChunks.group);

  // 1b. Persistent Desert Sand Tire-Track Ribbons
  const tireTracks = createTireTrackSystem();
  group.add(tireTracks.mesh);

  // 1c. Pooled & Instanced Destructibles (Bouncing Stones, Breakable Wooden Barriers, Breakaway Gate Wings)
  const destructibles = createDestructibleWorldSystem(rockAlbedo);
  group.add(destructibles.group);

  // 1d. Physics-Driven Pooled Desert Particle System (Dust Clouds, Fine Airborne Sand, Clods, Rock Debris, Sparks)
  const particleSystem = createDesertParticleSystem();
  group.add(particleSystem.group);

  // 1e. Horizon Bay Metro City 3D World (44 skyscrapers, harbor bay + cable bridge, park plaza, streetlamps & traffic gantries)
  const metroCity = createMetroCityWorld(renderer);
  metroCity.group.visible = getActivePlayground() === 'metro_city';
  group.add(metroCity.group);

  // 2. Al Qudra Oasis Turquoise Lagoon (Fresnel Sky/Sun Reflection + Animated Ripple Shimmer + Shoreline Foam)
  const waterGeo = trackGeo(new THREE.CircleGeometry(1, 40));
  waterGeo.rotateX(-Math.PI / 2);
  const waterUniforms = {
    uTime: { value: 0.0 },
    uSkyHorizonColor: { value: new THREE.Color(0xf2d1a0) },
    uSunColor: { value: new THREE.Color(0xfff1d4) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, -0.52).normalize() },
    uNightFactor: { value: 0.0 },
  };
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b8f8c,
      roughness: 0.09,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.9,
    })
  );
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uSkyHorizonColor = waterUniforms.uSkyHorizonColor;
    shader.uniforms.uSunColor = waterUniforms.uSunColor;
    shader.uniforms.uSunDir = waterUniforms.uSunDir;
    shader.uniforms.uNightFactor = waterUniforms.uNightFactor;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vWaterUv;
        varying vec3 vWaterWorldPos;`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vWaterUv = uv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSkyHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uNightFactor;
        varying vec2 vWaterUv;
        varying vec3 vWaterWorldPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 wc = vWaterUv - vec2(0.5);
        float wDist = length(wc) * 2.0;
        float rippleA = sin(wDist * 26.0 - uTime * 2.8 + atan(wc.y, wc.x) * 3.0);
        float rippleB = sin((wc.x * 22.0 + wc.y * 18.0) + uTime * 2.1);
        float shimmer = (rippleA * 0.5 + rippleB * 0.5) * 0.075;
        vec3 deepCol = mix(vec3(0.04, 0.34, 0.39), vec3(0.02, 0.09, 0.16), uNightFactor * 0.8);
        vec3 shallowCol = mix(vec3(0.22, 0.66, 0.62), vec3(0.06, 0.22, 0.28), uNightFactor * 0.78);
        vec3 waterCol = mix(deepCol, shallowCol, smoothstep(0.32, 0.92, wDist)) + vec3(shimmer);

        // Schlick Fresnel sky reflection + solar/lunar specular glitter
        vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
        vec3 rippleN = normalize(vec3(rippleA * 0.055, 1.0, rippleB * 0.055));
        float ndotv = clamp(dot(rippleN, viewDirW), 0.0, 1.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.0);
        waterCol = mix(waterCol, uSkyHorizonColor * 0.92, clamp(fresnel * 0.72, 0.0, 0.78));

        vec3 halfVec = normalize(normalize(uSunDir) + viewDirW);
        float sunGlint = pow(max(dot(rippleN, halfVec), 0.0), 72.0) * (1.0 - uNightFactor * 0.65);
        waterCol += uSunColor * sunGlint * 1.15;

        float shoreFoam = smoothstep(0.84, 0.98, wDist) * (0.65 + 0.35 * sin(wDist * 40.0 - uTime * 3.2));
        diffuseColor.rgb = mix(waterCol, mix(vec3(0.84, 0.88, 0.85), uSkyHorizonColor, 0.3), shoreFoam * 0.42);`
      );
  };
  waterMat.customProgramCacheKey = () => 'red-dunes-oasis-water-v4';

  const desertOasisGroup = new THREE.Group();
  group.add(desertOasisGroup);

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(OASIS_CENTER.x, OASIS_CENTER.waterY, OASIS_CENTER.z);
  waterMesh.scale.set(OASIS_CENTER.radiusX * 0.96, 1, OASIS_CENTER.radiusZ * 0.96);
  waterMesh.receiveShadow = true;
  desertOasisGroup.add(waterMesh);

  // Mirror-gloss frozen glacier ice sheet for Ice Mountain playground
  const glacierGeo = trackGeo(new THREE.CircleGeometry(1, 48));
  glacierGeo.rotateX(-Math.PI / 2);
  const glacierMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xcbe8f8,
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const glacierMesh = new THREE.Mesh(glacierGeo, glacierMat);
  glacierMesh.position.set(GLACIER_LAKE_CENTER.x, GLACIER_LAKE_CENTER.iceY + 0.04, GLACIER_LAKE_CENTER.z);
  glacierMesh.scale.set(GLACIER_LAKE_CENTER.radiusX * 0.98, 1, GLACIER_LAKE_CENTER.radiusZ * 0.98);
  glacierMesh.receiveShadow = true;
  glacierMesh.visible = false;
  group.add(glacierMesh);

  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.85 }));
  const jetty = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.5, 0.25, 2.8)), woodMat);
  jetty.position.set(
    OASIS_CENTER.x - OASIS_CENTER.radiusX * 0.88,
    OASIS_CENTER.waterY + 0.45,
    OASIS_CENTER.z
  );
  jetty.castShadow = true;
  jetty.receiveShadow = true;
  desertOasisGroup.add(jetty);

  // 3. Distant Iconic Dubai Skyline Horizon (Burj Khalifa + Architectural Glass Towers)
  const skylineGroup = new THREE.Group();
  skylineGroup.position.set(0, 2, -405);

  const facadeCanvas = document.createElement('canvas');
  facadeCanvas.width = 128;
  facadeCanvas.height = 256;
  const fctx = facadeCanvas.getContext('2d')!;
  fctx.fillStyle = '#475c73';
  fctx.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 8) {
    fctx.fillStyle = y % 16 === 0 ? '#7896b3' : '#58718c';
    fctx.fillRect(0, y, 128, 5);
  }
  for (let x = 0; x < 128; x += 16) {
    fctx.fillStyle = '#36495e';
    fctx.fillRect(x, 0, 2, 256);
  }
  const facadeTex = trackTex(new THREE.CanvasTexture(facadeCanvas));
  facadeTex.colorSpace = THREE.SRGBColorSpace;
  facadeTex.wrapS = THREE.RepeatWrapping;
  facadeTex.wrapT = THREE.RepeatWrapping;
  facadeTex.repeat.set(1, 4);

  const glassTowerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd9e6,
      map: facadeTex,
      roughness: 0.22,
      metalness: 0.78,
      envMapIntensity: 1.35,
    })
  );
  const skylineWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe6f0,
      map: facadeTex,
      emissive: 0xffd28a,
      emissiveIntensity: 0.14,
      roughness: 0.18,
      metalness: 0.8,
      envMapIntensity: 1.4,
    })
  );

  const burjTiers: [number, number, number][] = [
    [9.5, 24, 12],
    [7.4, 28, 36],
    [5.4, 30, 62],
    [3.5, 28, 88],
    [1.9, 26, 112],
    [0.55, 28, 136],
  ];
  for (const [r, h, y] of burjTiers) {
    const tier = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(r * 0.74, r, h, 6)),
      skylineWindowMat
    );
    tier.position.set(-10, y, 0);
    skylineGroup.add(tier);
  }

  const towerSpecs: [number, number, number, number, 'flat' | 'slant' | 'step'][] = [
    [-128, 42, 13, 12, 'flat'],
    [-102, 58, 12, -8, 'step'],
    [-76, 48, 14, 6, 'flat'],
    [-52, 68, 12, -14, 'slant'],
    [-34, 52, 11, 8, 'flat'],
    [18, 66, 12, -10, 'slant'],
    [38, 54, 13, 5, 'step'],
    [60, 72, 13, -16, 'slant'],
    [84, 46, 14, 4, 'flat'],
    [110, 56, 12, -8, 'step'],
    [136, 40, 13, 12, 'flat'],
  ];
  for (const [tx, th, tw, tz, style] of towerSpecs) {
    const mat = style === 'flat' ? glassTowerMat : skylineWindowMat;
    const tower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tw, th, tw * 0.82)), mat);
    tower.position.set(tx, th * 0.5, tz);
    skylineGroup.add(tower);
    if (style === 'step') {
      const cap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(tw * 0.62, th * 0.16, tw * 0.58)),
        mat
      );
      cap.position.set(tx, th + th * 0.08, tz);
      skylineGroup.add(cap);
    } else if (style === 'slant') {
      const wedge = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(tw * 0.12, tw * 0.62, th * 0.18, 4)),
        mat
      );
      wedge.rotation.y = Math.PI / 4;
      wedge.position.set(tx, th + th * 0.09, tz);
      skylineGroup.add(wedge);
    }
  }
  group.add(skylineGroup);

  // 4. Instanced Stratified Sandstone Boulders Matching Every Collider 1-to-1 (3 draw calls total!)
  // Reuses shared sandstone albedo texture loaded by terrainChunks (zero duplicate texture loads!)

  const rockBump = trackTex(createRockBumpTexture());
  // White base color so per-instance sandstone tinting via setColorAt multiplies accurately
  const instancedRockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rockAlbedo,
      bumpMap: rockBump,
      bumpScale: 0.34,
      roughness: 0.9,
      metalness: 0.03,
    })
  );
  const archRockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4e4d6,
      map: rockAlbedo,
      bumpMap: rockBump,
      bumpScale: 0.34,
      roughness: 0.9,
      metalness: 0.03,
    })
  );

  const rockVariants = [
    trackGeo(createStratifiedRockGeometry(1.1)),
    trackGeo(createStratifiedRockGeometry(2.7)),
    trackGeo(createStratifiedRockGeometry(4.3)),
  ];

  interface RockInstanceData {
    matrix: THREE.Matrix4;
    colorHex: number;
    hueJitter: number;
  }
  const boulderCap = 90;
  const rockColor = new THREE.Color();
  const boulderInstMeshes = [0, 1, 2].map((v) => {
    const inst = new THREE.InstancedMesh(rockVariants[v], instancedRockMat, boulderCap);
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.count = 0;
    group.add(inst);
    return inst;
  });

  const populateBoulders = () => {
    const pg = getActivePlayground();
    if (pg === 'metro_city') {
      for (let v = 0; v < 3; v++) {
        boulderInstMeshes[v].count = 0;
        boulderInstMeshes[v].visible = false;
      }
      return;
    }
    for (let v = 0; v < 3; v++) {
      boulderInstMeshes[v].visible = true;
    }
    const variantBuckets: RockInstanceData[][] = [[], [], []];
    const boulderObstacles = STATIC_OBSTACLES.filter(
      (o) => o.kind === 'boulder' && !o.id.startsWith('mesa_')
    );
    const rockTintA = pg === 'ice_mountain' ? 0xcfdce8 : pg === 'mountain_climb' ? 0xb8aca0 : 0xf4e4d6;
    const rockTintB = pg === 'ice_mountain' ? 0x9eb4c8 : pg === 'mountain_climb' ? 0x94887c : 0xc29c82;
    const rockTintC = pg === 'ice_mountain' ? 0x8ea4b8 : pg === 'mountain_climb' ? 0x857a70 : 0xb78f75;

    boulderObstacles.forEach((obs, boulderIdx) => {
      const baseY = terrainHeightAt(obs.x, obs.z) - 0.32;
      const yawSeed = (obs.x * 0.37 + obs.z * 0.21) % (Math.PI * 2);
      const v0 = boulderIdx % 3;
      const v1 = (boulderIdx + 1) % 3;
      const v2 = (boulderIdx + 2) % 3;
      const jitter = ((boulderIdx % 5) - 2) * 0.012;

      // Visual mesh radii stay inside collider radius (obsR = obs.radius * 1.08) so zero pass-through ever occurs
      _dummyObj.position.set(obs.x, baseY + obs.height * 0.36, obs.z);
      _dummyObj.rotation.set(0.08, yawSeed, -0.06);
      _dummyObj.scale.set(obs.radius * 0.90, obs.height * 0.64, obs.radius * 0.88);
      _dummyObj.updateMatrix();
      variantBuckets[v0].push({
        matrix: _dummyObj.matrix.clone(),
        colorHex: rockTintA,
        hueJitter: jitter,
      });

      _dummyObj.position.set(
        obs.x + Math.cos(yawSeed) * obs.radius * 0.24,
        baseY + obs.height * 0.22,
        obs.z + Math.sin(yawSeed) * obs.radius * 0.24
      );
      _dummyObj.rotation.set(-0.1, yawSeed + 1.4, 0.12);
      _dummyObj.scale.set(obs.radius * 0.50, obs.height * 0.38, obs.radius * 0.48);
      _dummyObj.updateMatrix();
      variantBuckets[v1].push({
        matrix: _dummyObj.matrix.clone(),
        colorHex: rockTintB,
        hueJitter: jitter,
      });

      _dummyObj.position.set(
        obs.x - Math.cos(yawSeed) * obs.radius * 0.26,
        baseY + obs.height * 0.14,
        obs.z - Math.sin(yawSeed) * obs.radius * 0.24
      );
      _dummyObj.rotation.set(0.15, yawSeed + 2.5, 0);
      _dummyObj.scale.set(obs.radius * 0.40, obs.height * 0.26, obs.radius * 0.38);
      _dummyObj.updateMatrix();
      variantBuckets[v2].push({
        matrix: _dummyObj.matrix.clone(),
        colorHex: rockTintC,
        hueJitter: jitter,
      });
    });

    for (let v = 0; v < 3; v++) {
      const inst = boulderInstMeshes[v];
      const list = variantBuckets[v];
      const n = Math.min(boulderCap, list.length);
      inst.count = n;
      for (let i = 0; i < n; i++) {
        inst.setMatrixAt(i, list[i].matrix);
        rockColor.setHex(list[i].colorHex).offsetHSL(0, 0, list[i].hueJitter);
        inst.setColorAt(i, rockColor);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
    }
  };
  populateBoulders();

  // Dramatic Fossil Rock Natural Sandstone Arch spanning over checkpoint #7 at (-132, -52)
  const archBaseY = terrainHeightAt(-132, -52);
  const archSpan = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(27, 4.2, 5.4)), archRockMat);
  archSpan.position.set(-132, archBaseY + 9.2, -52);
  archSpan.rotation.z = 0.04;
  archSpan.castShadow = true;
  archSpan.receiveShadow = true;
  desertOasisGroup.add(archSpan);

  // 4b. Stratified UAE Desert Sandstone Mesa Formations (rendered AND solid-collided via MESA_FORMATIONS)
  const mesaInst = new THREE.InstancedMesh(rockVariants[0], instancedRockMat, MESA_FORMATIONS.length * 2);
  mesaInst.castShadow = true;
  mesaInst.receiveShadow = true;
  MESA_FORMATIONS.forEach(([mx, mz, rx, h, rz], idx) => {
    const gy = terrainHeightAt(mx, mz) - 1.2;
    _dummyObj.position.set(mx, gy + h * 0.4, mz);
    _dummyObj.rotation.set(0.03, idx * 1.15, -0.02);
    _dummyObj.scale.set(rx * 0.94, h * 0.72, rz * 0.94);
    _dummyObj.updateMatrix();
    mesaInst.setMatrixAt(idx * 2, _dummyObj.matrix);
    rockColor.setHex(0xd6a67c).offsetHSL(0, 0, ((idx % 3) - 1) * 0.03);
    mesaInst.setColorAt(idx * 2, rockColor);

    // Upper terraced sandstone cap rock
    _dummyObj.position.set(mx + rx * 0.12, gy + h * 0.78, mz - rz * 0.08);
    _dummyObj.rotation.set(-0.02, idx * 1.15 + 0.6, 0.03);
    _dummyObj.scale.set(rx * 0.62, h * 0.36, rz * 0.58);
    _dummyObj.updateMatrix();
    mesaInst.setMatrixAt(idx * 2 + 1, _dummyObj.matrix);
    rockColor.setHex(0xc48f68).offsetHSL(0, 0, ((idx % 4) - 1.5) * 0.025);
    mesaInst.setColorAt(idx * 2 + 1, rockColor);
  });
  mesaInst.instanceMatrix.needsUpdate = true;
  if (mesaInst.instanceColor) mesaInst.instanceColor.needsUpdate = true;
  mesaInst.computeBoundingSphere();
  desertOasisGroup.add(mesaInst);

  // 4c. Rich Multi-Species Instanced Desert Vegetation:
  //     (1) Arabian Ghaf / Acacia Desert Shrubs (woody stems + multi-lobe olive canopies)
  //     (2) Dry Golden Dune Grass Tufts along gravel shoulders & dune troughs
  //     (3) Al Qudra Oasis Shoreline Reeds
  const shrubStemGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.12, 0.65, 5));
  shrubStemGeo.translate(0, 0.32, 0);
  const shrubStemMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.94 }));
  const bushGeo = trackGeo(new THREE.DodecahedronGeometry(0.68, 0));
  const bushMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }));

  const shrubPositions: [number, number, number][] = [];
  for (let i = 0; i < 145; i++) {
    const angle = i * 2.39996;
    const dist = 20 + ((i * 29) % 218);
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    // Keep spawn, track centerline, highway, mountain/climb roads, and oasis lagoon clear
    if (Math.hypot(bx, bz - 10) < 16) continue;
    if (distanceToDesertTrack(bx, bz) < 6.8) continue;
    if (distanceToHighway(bx, bz) < 9.5) continue;
    if (distanceToMountainRoad(bx, bz) < 7.2) continue;
    if (distanceToClimbRoad(bx, bz) < 6.2) continue;
    const oasisNorm = Math.hypot(
      (bx - OASIS_CENTER.x) / OASIS_CENTER.radiusX,
      (bz - OASIS_CENTER.z) / OASIS_CENTER.radiusZ
    );
    if (oasisNorm < 1.04) continue;
    shrubPositions.push([bx, bz, 0.68 + (i % 5) * 0.2]);
  }

  const shrubStemInst = new THREE.InstancedMesh(shrubStemGeo, shrubStemMat, shrubPositions.length);
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, shrubPositions.length * 2);
  const grassBladeGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.72, 4));
  grassBladeGeo.translate(0, 0.34, 0);
  const grassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }));
  const grassClusters: [number, number, number][] = [];
  for (let i = 0; i < 165; i++) {
    const ang = i * 1.883;
    const dist = 14 + ((i * 19) % 195);
    const gx = Math.cos(ang) * dist;
    const gz = Math.sin(ang) * dist;
    if (Math.hypot(gx, gz - 8) < 12) continue;
    if (distanceToHighway(gx, gz) < 8.4) continue;
    if (distanceToClimbRoad(gx, gz) < 5.2) continue;
    const oasisNorm = Math.hypot(
      (gx - OASIS_CENTER.x) / OASIS_CENTER.radiusX,
      (gz - OASIS_CENTER.z) / OASIS_CENTER.radiusZ
    );
    if (oasisNorm < 0.96) continue;
    grassClusters.push([gx, gz, 0.75 + (i % 4) * 0.22]);
  }
  const grassInst = new THREE.InstancedMesh(grassBladeGeo, grassMat, grassClusters.length * 3);
  group.add(shrubStemInst, bushInst, grassInst);

  const bushColor = new THREE.Color();
  const grassCol = new THREE.Color();
  const populateVegetation = () => {
    const pg = getActivePlayground();
    const vegVisible = pg === 'desert_oasis' || pg === 'mud_highway';
    shrubStemInst.visible = vegVisible;
    bushInst.visible = vegVisible;
    grassInst.visible = vegVisible;
    if (!vegVisible) return;

    shrubPositions.forEach(([bx, bz, s], i) => {
      if (distanceToHighway(bx, bz) < 10.5) {
        _dummyObj.position.set(bx, -50, bz);
        _dummyObj.scale.set(0.001, 0.001, 0.001);
        _dummyObj.updateMatrix();
        shrubStemInst.setMatrixAt(i, _dummyObj.matrix);
        bushInst.setMatrixAt(i * 2, _dummyObj.matrix);
        bushInst.setMatrixAt(i * 2 + 1, _dummyObj.matrix);
        return;
      }
      const by = terrainHeightAt(bx, bz);
      _dummyObj.position.set(bx, by - 0.05, bz);
      _dummyObj.rotation.set(0.08 * Math.sin(i), i * 1.1, 0.08 * Math.cos(i));
      _dummyObj.scale.set(s, s, s);
      _dummyObj.updateMatrix();
      shrubStemInst.setMatrixAt(i, _dummyObj.matrix);

      _dummyObj.position.set(bx, by + s * 0.56, bz);
      _dummyObj.rotation.set(0, i * 1.3, 0);
      _dummyObj.scale.set(s * 1.45, s * 0.65, s * 1.3);
      _dummyObj.updateMatrix();
      bushInst.setMatrixAt(i * 2, _dummyObj.matrix);
      bushColor
        .setHex(pg === 'mud_highway' ? 0x3b5c2d : 0x5e6b38)
        .offsetHSL(((i % 3) - 1) * 0.02, -0.04, ((i % 4) - 1.5) * 0.03);
      bushInst.setColorAt(i * 2, bushColor);

      _dummyObj.position.set(bx + Math.cos(i) * s * 0.48, by + s * 0.42, bz + Math.sin(i) * s * 0.48);
      _dummyObj.rotation.set(0.1, i * 2.1, -0.1);
      _dummyObj.scale.set(s * 0.95, s * 0.52, s * 0.9);
      _dummyObj.updateMatrix();
      bushInst.setMatrixAt(i * 2 + 1, _dummyObj.matrix);
      bushColor
        .setHex(pg === 'mud_highway' ? 0x4c6e37 : 0x727c44)
        .offsetHSL(0, -0.03, ((i % 3) - 1) * 0.025);
      bushInst.setColorAt(i * 2 + 1, bushColor);
    });
    shrubStemInst.instanceMatrix.needsUpdate = true;
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    shrubStemInst.computeBoundingSphere();
    bushInst.computeBoundingSphere();

    grassClusters.forEach(([gx, gz, sc], idx) => {
      if (distanceToHighway(gx, gz) < 9.5) {
        _dummyObj.position.set(gx, -50, gz);
        _dummyObj.scale.set(0.001, 0.001, 0.001);
        _dummyObj.updateMatrix();
        for (let b = 0; b < 3; b++) grassInst.setMatrixAt(idx * 3 + b, _dummyObj.matrix);
        return;
      }
      const gy = terrainHeightAt(gx, gz) - 0.05;
      for (let b = 0; b < 3; b++) {
        const ba = idx * 0.7 + (b * Math.PI * 2) / 3;
        _dummyObj.position.set(gx + Math.cos(ba) * 0.18, gy, gz + Math.sin(ba) * 0.18);
        _dummyObj.rotation.set(Math.sin(ba) * 0.35, ba, Math.cos(ba) * 0.35);
        _dummyObj.scale.set(sc * 0.9, sc * (0.85 + b * 0.15), sc * 0.9);
        _dummyObj.updateMatrix();
        grassInst.setMatrixAt(idx * 3 + b, _dummyObj.matrix);
        grassCol
          .setHex(pg === 'mud_highway' ? (b === 0 ? 0x5c7538 : 0x738842) : b === 0 ? 0x9c8b4e : 0xb59c5c)
          .offsetHSL(0, 0, ((idx % 5) - 2) * 0.02);
        grassInst.setColorAt(idx * 3 + b, grassCol);
      }
    });
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    grassInst.computeBoundingSphere();
  };
  populateVegetation();

  // Al Qudra Oasis Shoreline Reeds (64 tall lakeside marsh tufts)
  const reedCount = 64;
  const reedInst = new THREE.InstancedMesh(grassBladeGeo, grassMat, reedCount);
  for (let i = 0; i < reedCount; i++) {
    const ang = (i / reedCount) * Math.PI * 2 + 0.07;
    if (ang > 2.65 && ang < 3.45) continue; // Keep jetty opening clear
    const ring = 0.94 + (i % 3) * 0.05;
    const rx = OASIS_CENTER.x + Math.cos(ang) * OASIS_CENTER.radiusX * ring;
    const rz = OASIS_CENTER.z + Math.sin(ang) * OASIS_CENTER.radiusZ * ring;
    const ry = Math.max(OASIS_CENTER.waterY - 0.25, terrainHeightAt(rx, rz) - 0.08);
    _dummyObj.position.set(rx, ry, rz);
    _dummyObj.rotation.set(Math.sin(i) * 0.18, i * 0.8, Math.cos(i) * 0.18);
    _dummyObj.scale.set(1.2, 2.2 + (i % 3) * 0.45, 1.2);
    _dummyObj.updateMatrix();
    reedInst.setMatrixAt(i, _dummyObj.matrix);
    grassCol.setHex(0x47733a).offsetHSL(0, 0, ((i % 4) - 1.5) * 0.03);
    reedInst.setColorAt(i, grassCol);
  }
  reedInst.instanceMatrix.needsUpdate = true;
  if (reedInst.instanceColor) reedInst.instanceColor.needsUpdate = true;
  reedInst.computeBoundingSphere();
  desertOasisGroup.add(reedInst);

  const postGeo = trackGeo(new THREE.BoxGeometry(0.18, 1.45, 0.18));
  const postMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.88 }));
  const refGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.18, 0.22));
  const reflectorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.2 })
  );
  const trailPosts: [number, number][] = [
    [-9, -6],
    [9, -6],
    [-9, -22],
    [9, -22],
    [-11, -56],
    [11, -56],
    [-16, -78],
    [8, -78],
  ];
  const postInst = new THREE.InstancedMesh(postGeo, postMat, trailPosts.length);
  const refInst = new THREE.InstancedMesh(refGeo, reflectorMat, trailPosts.length);
  trailPosts.forEach(([px, pz], idx) => {
    const py = terrainHeightAt(px, pz);
    _dummyObj.rotation.set(0, 0, 0);
    _dummyObj.scale.set(1, 1, 1);
    _dummyObj.position.set(px, py + 0.68, pz);
    _dummyObj.updateMatrix();
    postInst.setMatrixAt(idx, _dummyObj.matrix);

    _dummyObj.position.set(px, py + 1.25, pz);
    _dummyObj.updateMatrix();
    refInst.setMatrixAt(idx, _dummyObj.matrix);
  });
  postInst.instanceMatrix.needsUpdate = true;
  refInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  refInst.computeBoundingSphere();
  desertOasisGroup.add(postInst, refInst);

  // 4d. Sheikh Zayed Desert Highway Solar Streetlamps + Edge Bollards (along HIGHWAY_SPLINE shoulders)
  const lampPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.72 })
  );
  const highwayLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: 0xffc864,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    })
  );
  const lampPoleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 7.6, 8));
  const lampArmGeo = trackGeo(new THREE.BoxGeometry(2.1, 0.12, 0.14));
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.14, 0.34));

  const hwyCap = 48;
  const hwyPoleInst = new THREE.InstancedMesh(lampPoleGeo, lampPoleMat, hwyCap);
  const hwyArmInst = new THREE.InstancedMesh(lampArmGeo, lampPoleMat, hwyCap);
  const hwyHeadInst = new THREE.InstancedMesh(lampHeadGeo, highwayLampMat, hwyCap);
  hwyPoleInst.castShadow = true;
  group.add(hwyPoleInst, hwyArmInst, hwyHeadInst);

  const populateHighways = () => {
    const pg = getActivePlayground();
    const hwyLampPlacements = computeHighwayLampPlacements(pg);

    const n = Math.min(hwyCap, hwyLampPlacements.length);
    hwyPoleInst.count = n;
    hwyArmInst.count = n;
    hwyHeadInst.count = n;
    hwyPoleInst.visible = n > 0;
    hwyArmInst.visible = n > 0;
    hwyHeadInst.visible = n > 0;

    for (let idx = 0; idx < n; idx++) {
      const lp = hwyLampPlacements[idx];
      const gy = terrainHeightAt(lp.x, lp.z);
      _dummyObj.position.set(lp.x, gy + 3.7, lp.z);
      _dummyObj.rotation.set(0, lp.yaw, 0);
      _dummyObj.scale.set(1, 1, 1);
      _dummyObj.updateMatrix();
      hwyPoleInst.setMatrixAt(idx, _dummyObj.matrix);

      const inwardX = Math.cos(lp.yaw) * (-lp.side);
      const inwardZ = -Math.sin(lp.yaw) * (-lp.side);
      _dummyObj.position.set(lp.x + inwardX * 0.95, gy + 7.45, lp.z + inwardZ * 0.95);
      _dummyObj.rotation.set(0, lp.yaw, 0);
      _dummyObj.updateMatrix();
      hwyArmInst.setMatrixAt(idx, _dummyObj.matrix);

      _dummyObj.position.set(lp.x + inwardX * 1.75, gy + 7.36, lp.z + inwardZ * 1.75);
      _dummyObj.rotation.set(0, lp.yaw, 0);
      _dummyObj.updateMatrix();
      hwyHeadInst.setMatrixAt(idx, _dummyObj.matrix);
    }
    hwyPoleInst.instanceMatrix.needsUpdate = true;
    hwyArmInst.instanceMatrix.needsUpdate = true;
    hwyHeadInst.instanceMatrix.needsUpdate = true;
    hwyPoleInst.computeBoundingSphere();
    hwyArmInst.computeBoundingSphere();
    hwyHeadInst.computeBoundingSphere();
  };
  populateHighways();

  // 4e. Devil's Spine Technical Climb Road Hazard Chevrons & Jebel Summit Beacon
  const climbBeaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    })
  );
  const climbCap = 16;
  const climbPostInst = new THREE.InstancedMesh(postGeo, postMat, climbCap);
  const climbLightInst = new THREE.InstancedMesh(refGeo, climbBeaconMat, climbCap);
  group.add(climbPostInst, climbLightInst);

  const populateClimbBeacons = () => {
    const pg = getActivePlayground();
    const spline =
      pg === 'mountain_climb'
        ? HILL_CLIMB_SPLINE
        : pg === 'ice_mountain'
          ? ICE_PASS_SPLINE
          : pg === 'desert_oasis'
            ? CLIMB_ROAD_WAYPOINTS
            : null;
    if (!spline) {
      climbPostInst.count = 0;
      climbLightInst.count = 0;
      climbPostInst.visible = false;
      climbLightInst.visible = false;
      return;
    }
    const climbMarkers: [number, number][] = [];
    for (let i = 0; i < spline.length - 1; i++) {
      const [ax, az] = spline[i];
      const [bx, bz] = spline[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const rx = -dz / len;
      const rz = dx / len;
      const side = i % 2 === 0 ? 1 : -1;
      climbMarkers.push([ax + dx * 0.5 + rx * side * 5.6, az + dz * 0.5 + rz * side * 5.6]);
    }
    const n = Math.min(climbCap, climbMarkers.length);
    climbPostInst.count = n;
    climbLightInst.count = n;
    climbPostInst.visible = n > 0;
    climbLightInst.visible = n > 0;
    for (let idx = 0; idx < n; idx++) {
      const [cx, cz] = climbMarkers[idx];
      const cy = terrainHeightAt(cx, cz);
      _dummyObj.rotation.set(0, 0, 0);
      _dummyObj.scale.set(1, 1.15, 1);
      _dummyObj.position.set(cx, cy + 0.72, cz);
      _dummyObj.updateMatrix();
      climbPostInst.setMatrixAt(idx, _dummyObj.matrix);

      _dummyObj.scale.set(1.15, 1.15, 1.15);
      _dummyObj.position.set(cx, cy + 1.42, cz);
      _dummyObj.updateMatrix();
      climbLightInst.setMatrixAt(idx, _dummyObj.matrix);
    }
    climbPostInst.instanceMatrix.needsUpdate = true;
    climbLightInst.instanceMatrix.needsUpdate = true;
    climbPostInst.computeBoundingSphere();
    climbLightInst.computeBoundingSphere();
  };
  populateClimbBeacons();

  // Jebel Summit Peak Monument & Beacon Mast at (-182, 40m, 162)
  const summitY = terrainHeightAt(JEBEL_SUMMIT.x, JEBEL_SUMMIT.z);
  const summitGroup = new THREE.Group();
  summitGroup.position.set(JEBEL_SUMMIT.x + 5.2, summitY, JEBEL_SUMMIT.z - 2.0);
  const summitPlinth = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.1, 1.5, 1.2, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x574c41, roughness: 0.9 }))
  );
  summitPlinth.position.y = 0.5;
  const summitMast = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.1, 0.16, 7.2, 8)),
    lampPoleMat
  );
  summitMast.position.y = 4.2;
  const summitBeacon = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.42, 12, 12)),
    climbBeaconMat
  );
  summitBeacon.position.y = 7.9;
  summitGroup.add(summitPlinth, summitMast, summitBeacon);
  group.add(summitGroup);

  // 5. Instanced Multi-Part Date Palm Trees around Al Qudra Oasis
  const palmObstacles = STATIC_OBSTACLES.filter((o) => o.kind === 'palm');
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4c32, roughness: 0.92 }));
  const frondMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, side: THREE.DoubleSide })
  );
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.38, 7.6, 7));
  trunkGeo.translate(0, 3.8, 0);
  const frondGeo = trackGeo(new THREE.ConeGeometry(2.6, 1.4, 7));
  frondGeo.scale(1, 0.55, 1);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmObstacles.length);
  const crownInst = new THREE.InstancedMesh(frondGeo, frondMat, palmObstacles.length * 2);
  trunkInst.castShadow = true;
  crownInst.castShadow = true;

  const palmColor = new THREE.Color();
  palmObstacles.forEach((p, idx) => {
    const gy = terrainHeightAt(p.x, p.z);
    const scale = 0.85 + ((idx * 37) % 100) / 300;
    const tiltX = Math.sin(idx * 2.1) * 0.14;
    const tiltZ = Math.cos(idx * 1.7) * 0.14;

    _dummyObj.position.set(p.x, gy - 0.3, p.z);
    _dummyObj.rotation.set(tiltX, idx * 0.9, tiltZ);
    _dummyObj.scale.set(scale, scale, scale);
    _dummyObj.updateMatrix();
    trunkInst.setMatrixAt(idx, _dummyObj.matrix);

    for (let layer = 0; layer < 2; layer++) {
      _dummyObj.position.set(
        p.x + Math.sin(tiltZ) * -7.0 * scale,
        gy + (7.1 + layer * 0.7) * scale,
        p.z + Math.sin(tiltX) * 7.0 * scale
      );
      _dummyObj.rotation.set(tiltX * 0.5, idx * 1.1 + layer * 0.8, tiltZ * 0.5);
      const cs = scale * (layer === 0 ? 1.18 : 0.82);
      _dummyObj.scale.set(cs, cs, cs);
      _dummyObj.updateMatrix();
      crownInst.setMatrixAt(idx * 2 + layer, _dummyObj.matrix);
      palmColor
        .setHex(layer === 0 ? 0x3b6e35 : 0x4d823f)
        .offsetHSL(0, 0, ((idx % 5) - 2) * 0.025);
      crownInst.setColorAt(idx * 2 + layer, palmColor);
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  desertOasisGroup.add(trunkInst, crownInst);

  // 6. Bedouin Desert Base Camp (Woven Majlis Tents + Warm Lanterns + Glowing Repair Bay)
  const tentTex = trackTex(createBedouinTentTexture());
  const tentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: tentTex, roughness: 0.86 })
  );
  const lanternMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd27d,
      emissive: 0xffa73b,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    })
  );

  for (const obs of STATIC_OBSTACLES.filter((o) => o.kind === 'tent')) {
    const gy = terrainHeightAt(obs.x, obs.z);
    const tentGroup = new THREE.Group();
    tentGroup.position.set(obs.x, gy, obs.z);
    const roof = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(obs.radius * 1.15, obs.height * 0.7, 4)),
      tentMat
    );
    roof.position.y = obs.height * 0.78;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    const base = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(obs.radius * 1.45, obs.height * 0.48, obs.radius * 1.45)),
      tentMat
    );
    base.position.y = obs.height * 0.24;
    base.castShadow = true;
    const lantern = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 10, 10)), lanternMat);
    lantern.position.set(obs.radius * 0.85, 2.2, 0);
    tentGroup.add(roof, base, lantern);
    desertOasisGroup.add(tentGroup);
  }

  // Bedouin Camp Field Repair Bay Archway at REPAIR_BAY (18, 22)
  const repairY = terrainHeightAt(REPAIR_BAY.x, REPAIR_BAY.z);
  const repairGroup = new THREE.Group();
  repairGroup.position.set(REPAIR_BAY.x, repairY, REPAIR_BAY.z);
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b3835, roughness: 0.5, metalness: 0.7 })
  );
  const repairGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    })
  );
  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.65, 5.4, 0.65));
  const pLeft = new THREE.Mesh(pillarGeo, steelMat);
  pLeft.position.set(-4.6, 2.7, 0);
  pLeft.castShadow = true;
  const pRight = new THREE.Mesh(pillarGeo, steelMat);
  pRight.position.set(4.6, 2.7, 0);
  pRight.castShadow = true;
  const crossBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.2, 0.75, 0.9)), steelMat);
  crossBeam.position.set(0, 5.4, 0);
  const repairBeacon = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.8, 0.26, 0.96)),
    repairGlowMat
  );
  repairBeacon.position.set(0, 5.4, 0);
  const repairPad = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(4.2, 5.0, 28)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  repairPad.rotation.x = -Math.PI / 2;
  repairPad.position.y = 0.08;
  repairGroup.add(pLeft, pRight, crossBeam, repairBeacon, repairPad);
  group.add(repairGroup);

  // 7. Noor Dubai Solar Power Tower (Tall landmark in the SE desert)
  const solarY = terrainHeightAt(96, 128);
  const solarGroup = new THREE.Group();
  solarGroup.position.set(96, solarY, 128);
  const towerShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.3, 3.8, 34, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe6dfd5, roughness: 0.65, metalness: 0.15 }))
  );
  towerShaft.position.y = 17;
  towerShaft.castShadow = true;
  const solarCore = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.6, 2.6, 6.2, 12)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xffc642,
        emissiveIntensity: 2.2,
        roughness: 0.2,
      })
    )
  );
  solarCore.position.y = 35.5;
  solarGroup.add(towerShaft, solarCore);
  desertOasisGroup.add(solarGroup);

  // 8. 8 Rally Waypoint Checkpoint Arch Gates with Solid Collidable Steel Pylons (±GATE_PYLON_HALF_SPAN)
  const checkpointGroups: THREE.Group[] = [];
  const checkpointRings: THREE.Mesh[] = [];
  const checkpointBeams: THREE.Mesh[] = [];
  const ringGeo = trackGeo(new THREE.TorusGeometry(2.3, 0.2, 10, 24));
  const beamGeo = trackGeo(new THREE.CylinderGeometry(0.32, 1.35, 26, 12, 1, true));
  const gatePylonGeo = trackGeo(new THREE.BoxGeometry(0.76, 5.5, 0.76));
  const gateBaseGeo = trackGeo(new THREE.BoxGeometry(1.08, 1.15, 1.08));
  const gateCrossGeo = trackGeo(new THREE.BoxGeometry(GATE_PYLON_HALF_SPAN * 2 + 1.1, 0.72, 0.56));
  const gateAccentGeo = trackGeo(new THREE.BoxGeometry(GATE_PYLON_HALF_SPAN * 2 - 0.6, 0.22, 0.62));
  const gateBannerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 0.55, metalness: 0.45 })
  );
  const gateHazardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      roughness: 0.42,
      metalness: 0.25,
    })
  );

  INITIAL_CHECKPOINTS.forEach((cp) => {
    const gy = terrainHeightAt(cp.x, cp.z);
    const cpGroup = new THREE.Group();
    cpGroup.position.set(cp.x, gy, cp.z);

    const leftPost = new THREE.Mesh(gatePylonGeo, gateBannerMat);
    leftPost.position.set(-GATE_PYLON_HALF_SPAN, 2.75, 0);
    leftPost.castShadow = true;
    const leftBase = new THREE.Mesh(gateBaseGeo, gateHazardMat);
    leftBase.position.set(-GATE_PYLON_HALF_SPAN, 0.55, 0);
    leftBase.castShadow = true;

    const rightPost = new THREE.Mesh(gatePylonGeo, gateBannerMat);
    rightPost.position.set(GATE_PYLON_HALF_SPAN, 2.75, 0);
    rightPost.castShadow = true;
    const rightBase = new THREE.Mesh(gateBaseGeo, gateHazardMat);
    rightBase.position.set(GATE_PYLON_HALF_SPAN, 0.55, 0);
    rightBase.castShadow = true;

    const topBar = new THREE.Mesh(gateCrossGeo, gateBannerMat);
    topBar.position.set(0, 5.5, 0);
    topBar.castShadow = true;

    const topAccent = new THREE.Mesh(gateAccentGeo, gateHazardMat);
    topAccent.position.set(0, 5.5, 0);

    const ringMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.6,
        roughness: 0.25,
      })
    );
    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 7.9;
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 14;

    cpGroup.add(leftPost, leftBase, rightPost, rightBase, topBar, topAccent, ring, beam);
    group.add(cpGroup);
    checkpointGroups.push(cpGroup);
    checkpointRings.push(ring);
    checkpointBeams.push(beam);
  });

  // 8a. Dynamic Stage Waypoint Ring + Beam Pool for custom routes across Levels 1–7
  const MAX_STAGE_BEACONS = 14;
  const stageBeacons: {
    group: THREE.Group;
    ring: THREE.Mesh;
    beam: THREE.Mesh;
    x: number;
    z: number;
    active: boolean;
  }[] = [];
  for (let s = 0; s < MAX_STAGE_BEACONS; s++) {
    const sg = new THREE.Group();
    sg.visible = false;
    const sRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.4,
        roughness: 0.24,
      })
    );
    const sBeamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const sRing = new THREE.Mesh(ringGeo, sRingMat);
    sRing.position.y = 7.9;
    const sBeam = new THREE.Mesh(beamGeo, sBeamMat);
    sBeam.position.y = 14;
    sg.add(sRing, sBeam);
    group.add(sg);
    stageBeacons.push({ group: sg, ring: sRing, beam: sBeam, x: 0, z: 0, active: false });
  }

  // Sync initial visibility to active playground (so launching in Metro City shows ZERO desert props/stones/barriers!)
  const initPg = getActivePlayground();
  metroCity.group.visible = initPg === 'metro_city';
  destructibles.group.visible = initPg === 'desert_oasis';
  desertOasisGroup.visible = initPg === 'desert_oasis';
  skylineGroup.visible =
    initPg === 'desert_oasis' || initPg === 'pure_highway' || initPg === 'mud_highway';
  glacierMesh.visible = initPg === 'ice_mountain';
  summitGroup.visible = initPg === 'desert_oasis' || initPg === 'mountain_climb';
  repairGroup.visible = initPg !== 'metro_city';
  for (let i = 0; i < checkpointGroups.length; i++) {
    checkpointGroups[i].visible = initPg === 'desert_oasis';
  }

  let stageGatesVisible = true;

  const setStageCheckpoints: DubaiWorld['setStageCheckpoints'] = (gates, gatesVisible = true) => {
    stageGatesVisible = gatesVisible;
    const isDesert = getActivePlayground() === 'desert_oasis';
    for (let i = 0; i < checkpointGroups.length; i++) {
      checkpointGroups[i].visible = isDesert && stageGatesVisible;
    }
    for (let i = 0; i < stageBeacons.length; i++) {
      const slot = stageBeacons[i];
      if (i < gates.length) {
        const g = gates[i];
        slot.x = g.x;
        slot.z = g.z;
        slot.active = stageGatesVisible;
        slot.group.position.set(g.x, terrainHeightAt(g.x, g.z), g.z);
        // Hide duplicate mesh if permanent archway already stands at exact same coordinate on desert_oasis
        const overlapsArch =
          isDesert &&
          INITIAL_CHECKPOINTS.some((cp) => Math.hypot(cp.x - g.x, cp.z - g.z) < 2.5);
        slot.group.visible = stageGatesVisible && !overlapsArch;
      } else {
        slot.active = false;
        slot.group.visible = false;
      }
    }
  };

  // 8b. Sculpted 3D Floating Directional Guidance Arrow (hovers above SUV pointing cleanly along -Z at yaw=0)
  const guidanceArrow = new THREE.Group();
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 1.05);
  arrowShape.lineTo(0.72, 0.08);
  arrowShape.lineTo(0.28, 0.22);
  arrowShape.lineTo(0.28, -0.78);
  arrowShape.lineTo(0, -0.52);
  arrowShape.lineTo(-0.28, -0.78);
  arrowShape.lineTo(-0.28, 0.22);
  arrowShape.lineTo(-0.72, 0.08);
  arrowShape.closePath();

  const arrowGeo = trackGeo(
    new THREE.ExtrudeGeometry(arrowShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 2,
    })
  );
  arrowGeo.translate(0, 0, -0.07);
  arrowGeo.rotateX(-Math.PI / 2);

  const arrowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
      roughness: 0.25,
      metalness: 0.45,
      transparent: true,
      opacity: 0.78,
    })
  );
  const arrowOutlineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c120b,
      roughness: 0.6,
      metalness: 0.35,
      transparent: true,
      opacity: 0.68,
    })
  );
  const arrowCore = new THREE.Mesh(arrowGeo, arrowMat);
  const arrowBase = new THREE.Mesh(arrowGeo, arrowOutlineMat);
  arrowBase.scale.set(1.12, 0.85, 1.12);
  arrowBase.position.y = -0.05;
  guidanceArrow.add(arrowBase, arrowCore);
  guidanceArrow.visible = false;
  group.add(guidanceArrow);

  // Delegate emitters cleanly into the upgraded pooled DesertParticleSystem
  const emitDustCloud: DubaiWorld['emitDustCloud'] = (
    x,
    y,
    z,
    vx,
    vy,
    vz,
    startSize,
    endSize,
    life,
    hexColor,
    maxAlpha
  ) => {
    particleSystem.emitDustCloud(x, y, z, vx, vy, vz, startSize, endSize, life, hexColor, maxAlpha);
  };

  const emitParticle: DubaiWorld['emitParticle'] = (kind, x, y, z, vx, vy, vz, scale, life) => {
    if (kind === 'smoke') {
      particleSystem.emitDustCloud(x, y, z, vx, vy, vz, scale * 1.4, scale * 4.2, life, 0x35312e, 0.58);
      return;
    }
    if (kind === 'weather_sand') {
      particleSystem.emitFineSand(x, y, z, vx, vy, vz, scale, life, 0xebb176, 0.68);
      return;
    }
    const mapped: SolidDebrisKind =
      kind === 'spark'
        ? 'spark'
        : kind === 'rock'
          ? 'rock_debris'
          : kind === 'water'
            ? 'water'
            : kind === 'weather_rain'
              ? 'rain'
              : 'sand_clod';
    particleSystem.emitDebris(mapped, x, y, z, vx, vy, vz, scale, life);
  };

  const updateWorld: DubaiWorld['updateWorld'] = (
    dt,
    elapsed,
    playerX,
    playerY,
    playerZ,
    weatherSandIntensity,
    weatherRainIntensity,
    nightFactor,
    checkpointCollected,
    activeTargetGateIndex = -1,
    windX = 4.2,
    windZ = 2.6,
    sunDirX = 0.45,
    sunDirY = 0.72,
    sunDirZ = -0.52,
    skyHorizonHex = 0xf2d1a0,
    sunColorHex = 0xfff1d4,
    stageTargetPos = null
  ) => {
    // 1. Stream 8x8 Terrain Chunks, Update 3-Tier LODs, Sync PBR Weather Uniforms & Upload Deformation
    terrainChunks.setWeatherUniforms(weatherRainIntensity, nightFactor, sunDirX, sunDirY, sunDirZ);
    terrainChunks.update(playerX, playerZ);

    // 2. Step Destructible Bouncing Stones & Flying Wooden Barrier Planks
    destructibles.stepAndSync(dt);

    // 3. Step Wind-Advected Dust Clouds, Fine Airborne Sand, Debris & Weather Particles
    particleSystem.update(
      dt,
      playerX,
      playerY,
      playerZ,
      weatherSandIntensity,
      weatherRainIntensity,
      windX,
      windZ
    );

    // 3b. Subtle Alpine Snowflakes on Ice Peak playground
    if (getActivePlayground() === 'ice_mountain' && Math.random() < 0.72) {
      particleSystem.emitFineSand(
        playerX + (Math.random() - 0.5) * 34,
        playerY + 5.5 + Math.random() * 5.0,
        playerZ + (Math.random() - 0.5) * 34,
        windX * 0.25 + (Math.random() - 0.5) * 1.6,
        -1.3 - Math.random() * 1.1,
        windZ * 0.25 + (Math.random() - 0.5) * 1.6,
        0.18 + Math.random() * 0.14,
        2.8,
        0xeaf4fc,
        0.55
      );
    }

    // 4. Sync oasis water Fresnel reflections + ripple clock & fade persistent tire marks
    waterUniforms.uTime.value = elapsed;
    waterUniforms.uSkyHorizonColor.value.setHex(skyHorizonHex);
    waterUniforms.uSunColor.value.setHex(sunColorHex);
    waterUniforms.uSunDir.value.set(sunDirX, sunDirY, sunDirZ).normalize();
    waterUniforms.uNightFactor.value = nightFactor;
    tireTracks.update(dt);

    // 5. Animate skyline, highway streetlights, Bedouin lanterns & Metro City windows/streetlamps at dusk/night
    skylineWindowMat.emissiveIntensity = 0.08 + nightFactor * 1.45;
    lanternMat.emissiveIntensity = 0.9 + nightFactor * 2.2;
    highwayLampMat.emissiveIntensity = 0.3 + nightFactor * 2.6;
    if (getActivePlayground() === 'metro_city') {
      const sunsetFactor = Math.max(0, Math.min(1, (0.38 - sunDirY) * 2.2));
      metroCity.updateLighting(nightFactor, sunsetFactor, elapsed);
    }

    // 6. Gentle oasis water surface heave
    waterMesh.position.y = OASIS_CENTER.waterY + Math.sin(elapsed * 1.8) * 0.035;

    // 7. Animate checkpoint rings (highlight active next gate dramatically)
    for (let i = 0; i < checkpointRings.length; i++) {
      const ring = checkpointRings[i];
      const beam = checkpointBeams[i];
      const cp = INITIAL_CHECKPOINTS[i];
      const done = checkpointCollected[i] === true;
      const isTarget =
        (stageTargetPos ? Math.hypot(cp.x - stageTargetPos.x, cp.z - stageTargetPos.z) < 2.5 : i === activeTargetGateIndex) &&
        !done;
      ring.rotation.y = elapsed * (isTarget ? 2.6 : done ? 0.6 : 1.4) + i;
      const rMat = ring.material as THREE.MeshStandardMaterial;
      const bMat = beam.material as THREE.MeshBasicMaterial;
      if (done) {
        rMat.color.setHex(0x10b981);
        rMat.emissive.setHex(0x10b981);
        rMat.emissiveIntensity = 0.85;
        bMat.color.setHex(0x10b981);
        bMat.opacity = 0.035;
        ring.scale.setScalar(0.88);
      } else if (isTarget) {
        const pulse = 1.15 + Math.sin(elapsed * 5.2) * 0.1;
        ring.scale.setScalar(pulse);
        rMat.color.setHex(0xfde047);
        rMat.emissive.setHex(0xf59e0b);
        rMat.emissiveIntensity = 2.4 + Math.sin(elapsed * 5.2) * 0.5;
        bMat.color.setHex(0xfbbf24);
        bMat.opacity = 0.28;
      } else {
        ring.scale.setScalar(0.95);
        rMat.color.setHex(0xf59e0b);
        rMat.emissive.setHex(0xf59e0b);
        rMat.emissiveIntensity = 1.0;
        bMat.color.setHex(0xf59e0b);
        bMat.opacity = 0.06;
      }
    }

    for (let i = 0; i < stageBeacons.length; i++) {
      const slot = stageBeacons[i];
      if (!slot.active || !slot.group.visible) continue;
      const isTarget =
        (stageTargetPos && Math.hypot(slot.x - stageTargetPos.x, slot.z - stageTargetPos.z) < 2.5) ||
        i === activeTargetGateIndex;
      slot.ring.rotation.y = elapsed * (isTarget ? 2.6 : 1.3) + i;
      const rMat = slot.ring.material as THREE.MeshStandardMaterial;
      const bMat = slot.beam.material as THREE.MeshBasicMaterial;
      if (isTarget) {
        const pulse = 1.18 + Math.sin(elapsed * 5.2) * 0.12;
        slot.ring.scale.setScalar(pulse);
        rMat.color.setHex(0xfde047);
        rMat.emissive.setHex(0xf59e0b);
        rMat.emissiveIntensity = 2.6;
        bMat.color.setHex(0xfbbf24);
        bMat.opacity = 0.3;
      } else {
        slot.ring.scale.setScalar(0.92);
        rMat.color.setHex(0xf59e0b);
        rMat.emissive.setHex(0xf59e0b);
        rMat.emissiveIntensity = 0.9;
        bMat.color.setHex(0xf59e0b);
        bMat.opacity = 0.06;
      }
    }
  };

  const rebuildForPlayground: DubaiWorld['rebuildForPlayground'] = (id, playerX = 0, playerZ = 8) => {
    terrainChunks.rebuildForPlayground(playerX, playerZ);
    tireTracks.clear();
    destructibles.reset();
    destructibles.group.visible = id === 'desert_oasis';

    metroCity.group.visible = id === 'metro_city';
    desertOasisGroup.visible = id === 'desert_oasis';
    skylineGroup.visible = id === 'desert_oasis' || id === 'pure_highway' || id === 'mud_highway';
    glacierMesh.visible = id === 'ice_mountain';
    repairGroup.visible = id !== 'metro_city';

    if (id === 'mountain_climb') {
      const peakPt = HILL_CLIMB_SPLINE[HILL_CLIMB_SPLINE.length - 1];
      summitGroup.position.set(peakPt[0], terrainHeightAt(peakPt[0], peakPt[1]), peakPt[1]);
      summitGroup.visible = true;
    } else if (id === 'desert_oasis') {
      summitGroup.position.set(
        JEBEL_SUMMIT.x + 5.2,
        terrainHeightAt(JEBEL_SUMMIT.x, JEBEL_SUMMIT.z),
        JEBEL_SUMMIT.z - 2.0
      );
      summitGroup.visible = true;
    } else {
      summitGroup.visible = false;
    }

    repairGroup.position.set(REPAIR_BAY.x, terrainHeightAt(REPAIR_BAY.x, REPAIR_BAY.z), REPAIR_BAY.z);
    for (let i = 0; i < INITIAL_CHECKPOINTS.length; i++) {
      const cp = INITIAL_CHECKPOINTS[i];
      const cpGroup = checkpointGroups[i];
      if (cpGroup) {
        cpGroup.visible = id === 'desert_oasis' && stageGatesVisible;
        cpGroup.position.set(cp.x, terrainHeightAt(cp.x, cp.z), cp.z);
      }
    }
    for (const slot of stageBeacons) {
      if (slot.active) {
        slot.group.position.set(slot.x, terrainHeightAt(slot.x, slot.z), slot.z);
      }
    }

    populateBoulders();
    populateVegetation();
    populateHighways();
    populateClimbBeacons();
  };

  const setGraphicsQuality: DubaiWorld['setGraphicsQuality'] = (preset) => {
    const cfg = GRAPHICS_PRESET_CONFIGS[preset];
    terrainChunks.setQuality(cfg.anisotropy, cfg.terrainLodScale);
    const maxAniso = Math.min(cfg.anisotropy, renderer.capabilities.getMaxAnisotropy());
    rockBump.anisotropy = maxAniso;
    tentTex.anisotropy = maxAniso;
    rockBump.needsUpdate = true;
    tentTex.needsUpdate = true;
    waterMat.envMapIntensity = 1.15 * cfg.envIntensityMultiplier;
    glacierMat.envMapIntensity = 1.35 * cfg.envIntensityMultiplier;
    glassTowerMat.envMapIntensity = 1.15 * cfg.envIntensityMultiplier;
    skylineWindowMat.envMapIntensity = 1.2 * cfg.envIntensityMultiplier;
  };

  const dispose = () => {
    terrainChunks.dispose();
    particleSystem.dispose();
    destructibles.dispose();
    tireTracks.dispose();
    metroCity.dispose();
    disposables.geometries.forEach((g) => g.dispose());
    disposables.materials.forEach((m) => m.dispose());
    disposables.textures.forEach((t) => t.dispose());
  };

  return {
    group,
    terrainMaterial,
    terrainChunks,
    particleSystem,
    destructibles,
    waterMesh,
    skylineWindowMat,
    lanternMat,
    checkpointRings,
    checkpointBeams,
    guidanceArrow,
    repairBeacon,
    tireTracks,
    emitParticle,
    emitDustCloud,
    updateWorld,
    setStageCheckpoints,
    rebuildForPlayground,
    setGraphicsQuality,
    dispose,
  };
}
