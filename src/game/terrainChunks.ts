import * as THREE from 'three';
import {
  GLACIER_LAKE_CENTER,
  OASIS_CENTER,
  WORLD_HALF_SIZE,
  distanceToClimbRoad,
  distanceToDesertTrack,
  distanceToMountainRoad,
  getActivePlayground,
  sampleHighwayInfo,
  samplePlaygroundRoadInfo,
  terrainHeightAt,
  terrainNormalAt,
} from './terrain';

const sandDunesImg = '/src/assets/images/sand_dunes_albedo_1796743132394.jpg';
const sandstoneRockImg = '/src/assets/images/sandstone_rock_albedo_1796743129873.jpg';
import type { PlaygroundId, SurfaceType } from './types';

function playgroundToShaderMode(id: PlaygroundId): number {
  switch (id) {
    case 'pure_highway':
      return 1;
    case 'mud_highway':
      return 2;
    case 'mountain_climb':
      return 3;
    case 'ice_mountain':
      return 4;
    case 'metro_city':
      return 5;
    default:
      return 0;
  }
}

// ============================================================================
// Pure-Logic Terrain Chunk Streaming, 3-Tier LOD & Localized Sand Deformation
// (Zero DOM dependencies in pure functions so node:test can verify directly)
// ============================================================================

export const CHUNK_GRID_COUNT = 8; // 8x8 = 64 chunks across 640m x 640m Dubai map
export const CHUNK_SIZE = (WORLD_HALF_SIZE * 2) / CHUNK_GRID_COUNT; // 80m x 80m per chunk
export const CHUNK_LOD_SEGMENTS: readonly [number, number, number] = [32, 16, 8];
export const CHUNK_SKIRT_DROP = 2.0; // Perimeter skirt eliminates cracks across LOD transitions

export type TerrainLodTier = 0 | 1 | 2 | -1; // -1 = streamed out (unloaded)

export interface TerrainChunkStats {
  totalChunks: number;
  activeChunks: number;
  lod0Count: number;
  lod1Count: number;
  lod2Count: number;
  streamedOutCount: number;
  deformedTexels: number;
  maxRutDepthCm: number;
}

/**
 * Pure hysteresis-stabilized 3-tier LOD selector based on distance from player to chunk center.
 *  - LOD 0 (32x32, 2.5m grid): <= 118m (exit 132m) — high-res dunes & vertex tire ruts
 *  - LOD 1 (16x16, 5.0m grid): <= 228m (exit 246m) — medium-res vista dunes
 *  - LOD 2 (8x8, 10.0m grid):  <= 380m (exit 415m) — distant silhouette dunes
 *  - -1 (streamed out):        > 415m
 */
export function computeChunkLod(distM: number, currentLod: TerrainLodTier = -1): TerrainLodTier {
  if (currentLod === 0) {
    if (distM <= 132) return 0;
  } else if (distM <= 118) {
    return 0;
  }

  if (currentLod === 1) {
    if (distM <= 246) return 1;
  } else if (distM <= 228) {
    return 1;
  }

  if (currentLod === 2) {
    if (distM <= 415) return 2;
  } else if (distM <= 380) {
    return 2;
  }

  return -1;
}

export interface ChunkBiomeWeights {
  compacted: number;
  gravel: number;
  rock: number;
  wetSand: number;
}

/**
 * Smooth continuous biome weights for multi-layer PBR terrain blending.
 * Soft red dune sand is the remaining weight: 1 - clamp(compacted + gravel + rock + wetSand).
 */
export function computeTerrainBiomeWeights(
  x: number,
  z: number,
  h: number,
  normalY: number
): ChunkBiomeWeights {
  const smoothstep = (e0: number, e1: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const pg = getActivePlayground();

  if (pg === 'metro_city') {
    return { compacted: 0, gravel: 0, rock: 0, wetSand: 0 };
  }

  if (pg === 'pure_highway') {
    const road = samplePlaygroundRoadInfo(x, z);
    const slopeFactor = smoothstep(0.2, 0.45, 1 - normalY);
    const rock = Math.min(1, Math.max(smoothstep(12, 22, h) * 0.75, slopeFactor * 0.8));
    const gravel = Math.min(1, road.gravelWeight) * (1 - rock * 0.5);
    const compacted = Math.max(0.32, (1 - rock) * (1 - gravel) * 0.72);
    return { compacted, gravel, rock, wetSand: 0 };
  }

  if (pg === 'mud_highway') {
    const road = samplePlaygroundRoadInfo(x, z);
    const pitWave = Math.sin(x * 0.042 - z * 0.036);
    const mudByHeight = 1 - smoothstep(1.0, 2.35, h);
    const mudByWave = smoothstep(0.22, -0.35, pitWave);
    const wetSand = Math.min(1, Math.max(mudByHeight, mudByWave * 0.82)) * (1 - road.hwyWeight);
    const slopeFactor = smoothstep(0.24, 0.46, 1 - normalY);
    const rock = Math.min(1, slopeFactor * 0.82) * (1 - wetSand * 0.7);
    const gravel = Math.min(1, Math.max(road.gravelWeight, smoothstep(2.3, 3.8, h) * 0.55)) * (1 - wetSand);
    const compacted = Math.max(0, (1 - wetSand) * (1 - gravel) * (1 - rock) * 0.55);
    return { compacted, gravel, rock, wetSand };
  }

  if (pg === 'mountain_climb') {
    const road = samplePlaygroundRoadInfo(x, z);
    const slopeFactor = smoothstep(0.16, 0.38, 1 - normalY);
    const rock = Math.min(
      1,
      Math.max(road.climbWeight, smoothstep(9.0, 21.0, h), slopeFactor * 0.9)
    );
    const gravel = Math.min(1, Math.max(road.gravelWeight, (1 - rock) * 0.68));
    const compacted = Math.max(0, (1 - rock) * (1 - gravel) * 0.45);
    return { compacted, gravel, rock, wetSand: 0 };
  }

  if (pg === 'ice_mountain') {
    const iceNorm = Math.hypot(
      (x - GLACIER_LAKE_CENTER.x) / GLACIER_LAKE_CENTER.radiusX,
      (z - GLACIER_LAKE_CENTER.z) / GLACIER_LAKE_CENTER.radiusZ
    );
    const wetSand =
      (1 - smoothstep(0.86, 1.22, iceNorm)) *
      (1 - smoothstep(GLACIER_LAKE_CENTER.iceY + 0.35, GLACIER_LAKE_CENTER.iceY + 1.4, h));
    const slopeFactor = smoothstep(0.22, 0.44, 1 - normalY);
    const rock = Math.min(1, Math.max(smoothstep(22.0, 34.0, h), slopeFactor * 0.94)) * (1 - wetSand);
    const road = samplePlaygroundRoadInfo(x, z);
    const gravel = Math.min(1, road.gravelWeight * 0.35) * (1 - wetSand);
    return { compacted: 0, gravel, rock, wetSand };
  }

  // Wet oasis shoreline & lakebed
  const oasisNorm = Math.hypot(
    (x - OASIS_CENTER.x) / OASIS_CENTER.radiusX,
    (z - OASIS_CENTER.z) / OASIS_CENTER.radiusZ
  );
  const wetSand =
    (1 - smoothstep(0.95, 1.38, oasisNorm)) * (1 - smoothstep(OASIS_CENTER.waterY + 0.1, OASIS_CENTER.waterY + 1.45, h));

  // Fossil Rock Canyon + Hajar Mountain Massif + Technical Summit Climb Road
  const distCanyon = Math.hypot(x + 135, z + 55);
  const canyonRock = 1 - smoothstep(26, 58, distCanyon);
  const climbDist = distanceToClimbRoad(x, z);
  const climbRock = 1 - smoothstep(4.2, 6.8, climbDist);
  const mountainElevRock = smoothstep(13.5, 24.0, h);
  const slopeFactor = smoothstep(0.18, 0.42, 1 - normalY);
  const rock = Math.min(1, Math.max(canyonRock, climbRock, mountainElevRock * 0.85, slopeFactor * 0.85));

  // Desert rally tracks, Highway compacted shoulders & Mountain Pass gravel road
  const trackDist = distanceToDesertTrack(x, z);
  const mountainDist = distanceToMountainRoad(x, z);
  const hwy = sampleHighwayInfo(x, z);
  const distCamp = Math.hypot(x - 8, z - 16);
  const distTower = Math.hypot(x - 96, z - 128);
  const compacted = Math.max(
    1 - smoothstep(5.5, 9.5, trackDist),
    1 - smoothstep(18, 30, distCamp)
  ) * (1 - wetSand) * (1 - rock * 0.7);

  const trackShoulderGravel =
    smoothstep(5.5, 8.2, trackDist) * (1 - smoothstep(10.5, 15.5, trackDist));
  const mountainGravel = (1 - smoothstep(4.6, 7.6, mountainDist)) * (1 - climbRock * 0.8);
  const highwayShoulderGravel = smoothstep(6.2, 7.2, hwy.dist) * (1 - smoothstep(9.0, 12.2, hwy.dist));
  const canyonApronGravel = smoothstep(34, 48, distCanyon) * (1 - smoothstep(62, 82, distCanyon));
  const towerGravel = 1 - smoothstep(24, 38, distTower);
  const gravel = Math.min(
    1,
    Math.max(trackShoulderGravel, mountainGravel, highwayShoulderGravel, canyonApronGravel, towerGravel) * (1 - wetSand)
  );

  return { compacted, gravel, rock, wetSand };
}

// ============================================================================
// Localized Sliding-Window Sand Deformation Grid (96x96 = 48m x 48m @ 0.5m/texel)
// ============================================================================

export const DEFORM_GRID_SIZE = 96;
export const DEFORM_WORLD_SPAN = 48; // meters
export const DEFORM_TEXEL_SIZE = DEFORM_WORLD_SPAN / DEFORM_GRID_SIZE; // 0.5m per texel
export const MAX_RUT_DEPTH_M = 0.15;

export class LocalizedSandDeformer {
  public readonly data: Uint8Array;
  public originX = 0; // World-snapped center X (multiples of DEFORM_TEXEL_SIZE)
  public originZ = 0; // World-snapped center Z
  public dirty = true;
  public activeTexels = 0;
  public maxRutDepthCm = 0;

  private readonly scratch: Uint8Array;

  constructor(initialX = 0, initialZ = 8) {
    this.data = new Uint8Array(DEFORM_GRID_SIZE * DEFORM_GRID_SIZE * 4);
    this.scratch = new Uint8Array(DEFORM_GRID_SIZE * DEFORM_GRID_SIZE * 4);
    this.originX = Math.round(initialX / DEFORM_TEXEL_SIZE) * DEFORM_TEXEL_SIZE;
    this.originZ = Math.round(initialZ / DEFORM_TEXEL_SIZE) * DEFORM_TEXEL_SIZE;
  }

  public reset(centerX = 0, centerZ = 8): void {
    this.data.fill(0);
    this.originX = Math.round(centerX / DEFORM_TEXEL_SIZE) * DEFORM_TEXEL_SIZE;
    this.originZ = Math.round(centerZ / DEFORM_TEXEL_SIZE) * DEFORM_TEXEL_SIZE;
    this.activeTexels = 0;
    this.maxRutDepthCm = 0;
    this.dirty = true;
  }

  /**
   * Re-centers the 48m x 48m deformation window around the player when they travel > 6m,
   * shifting existing tire ruts seamlessly in integer texel steps (zero allocation).
   */
  public recenter(playerX: number, playerZ: number): boolean {
    const snapX = Math.round(playerX / DEFORM_TEXEL_SIZE) * DEFORM_TEXEL_SIZE;
    const snapZ = Math.round(playerZ / DEFORM_TEXEL_SIZE) * DEFORM_TEXEL_SIZE;
    const dxTex = Math.round((snapX - this.originX) / DEFORM_TEXEL_SIZE);
    const dzTex = Math.round((snapZ - this.originZ) / DEFORM_TEXEL_SIZE);

    if (Math.abs(dxTex) < 12 && Math.abs(dzTex) < 12) {
      return false;
    }

    const N = DEFORM_GRID_SIZE;
    this.scratch.fill(0);
    let active = 0;
    let maxR = 0;

    for (let z = 0; z < N; z++) {
      const srcZ = z + dzTex;
      if (srcZ < 0 || srcZ >= N) continue;
      for (let x = 0; x < N; x++) {
        const srcX = x + dxTex;
        if (srcX < 0 || srcX >= N) continue;
        const srcIdx = (srcZ * N + srcX) * 4;
        const dstIdx = (z * N + x) * 4;
        const r = this.data[srcIdx];
        const g = this.data[srcIdx + 1];
        const b = this.data[srcIdx + 2];
        this.scratch[dstIdx] = r;
        this.scratch[dstIdx + 1] = g;
        this.scratch[dstIdx + 2] = b;
        this.scratch[dstIdx + 3] = 255;
        if (r > 6) {
          active++;
          if (r > maxR) maxR = r;
        }
      }
    }

    this.data.set(this.scratch);
    this.originX = snapX;
    this.originZ = snapZ;
    this.activeTexels = active;
    this.maxRutDepthCm = Number(((maxR / 255) * MAX_RUT_DEPTH_M * 100).toFixed(1));
    this.dirty = true;
    return true;
  }

  /**
   * Stamps a localized tire rut depression (R channel) + raised lateral sand berm (G channel)
   * + churned sand darkening intensity (B channel) at world coordinates (wx, wz).
   */
  public stampWheelRut(
    wx: number,
    wz: number,
    wheelWidthM: number,
    normalForceN: number,
    slipMagnitude: number,
    surface: SurfaceType
  ): number {
    // Sand, mud, snow & gravel deform visibly; solid canyon rock, ice & asphalt highway do not deform
    const softness =
      surface === 'mud'
        ? 1.05
        : surface === 'soft_sand'
          ? 1.0
          : surface === 'snow'
            ? 0.95
            : surface === 'wet_sand'
              ? 0.92
              : surface === 'compacted_sand'
                ? 0.42
                : surface === 'gravel'
                  ? 0.28
                  : 0;
    if (softness <= 0 || normalForceN < 600) return 0;

    const halfSpan = DEFORM_WORLD_SPAN * 0.5;
    const fx = (wx - (this.originX - halfSpan)) / DEFORM_TEXEL_SIZE;
    const fz = (wz - (this.originZ - halfSpan)) / DEFORM_TEXEL_SIZE;
    const cx = Math.floor(fx);
    const cz = Math.floor(fz);
    if (cx < 2 || cx >= DEFORM_GRID_SIZE - 2 || cz < 2 || cz >= DEFORM_GRID_SIZE - 2) {
      return 0;
    }

    const loadFactor = Math.min(1.35, normalForceN / 6800);
    const slipBoost = 1 + Math.min(0.95, slipMagnitude * 0.85);
    const targetDepthNorm = Math.min(1, 0.34 * softness * loadFactor * slipBoost);
    const targetByte = Math.round(targetDepthNorm * 255);
    const radiusTex = Math.max(1, Math.min(2, Math.ceil((wheelWidthM * 0.7) / DEFORM_TEXEL_SIZE)));
    const N = DEFORM_GRID_SIZE;

    let maxWritten = 0;
    for (let dz = -radiusTex - 1; dz <= radiusTex + 1; dz++) {
      const gz = cz + dz;
      if (gz < 0 || gz >= N) continue;
      for (let dx = -radiusTex - 1; dx <= radiusTex + 1; dx++) {
        const gx = cx + dx;
        if (gx < 0 || gx >= N) continue;
        const dist = Math.hypot(dx, dz);
        const idx = (gz * N + gx) * 4;

        if (dist <= radiusTex) {
          // Center tire channel depression
          const falloff = 1 - dist / (radiusTex + 0.65);
          const rutVal = Math.round(targetByte * falloff);
          const prev = this.data[idx];
          if (rutVal > prev) {
            if (prev <= 6 && rutVal > 6) this.activeTexels++;
            this.data[idx] = rutVal;
            this.data[idx + 2] = Math.min(255, Math.max(this.data[idx + 2], Math.round(rutVal * 1.15)));
            this.data[idx + 3] = 255;
            this.dirty = true;
            if (rutVal > maxWritten) maxWritten = rutVal;
          }
        } else if (dist <= radiusTex + 1.35 && softness >= 0.4) {
          // Raised outer displaced sand berm shoulder
          const bermVal = Math.min(255, Math.round(targetByte * 0.42));
          if (bermVal > this.data[idx + 1]) {
            this.data[idx + 1] = bermVal;
            this.data[idx + 3] = 255;
            this.dirty = true;
          }
        }
      }
    }

    const depthCm = Number(((maxWritten / 255) * MAX_RUT_DEPTH_M * 100).toFixed(1));
    if (depthCm > this.maxRutDepthCm) {
      this.maxRutDepthCm = depthCm;
    }
    return (maxWritten / 255) * MAX_RUT_DEPTH_M;
  }

  /**
   * Samples current localized rut depression depth in meters at (wx, wz).
   */
  public sampleDepthAt(wx: number, wz: number): number {
    const halfSpan = DEFORM_WORLD_SPAN * 0.5;
    const gx = Math.floor((wx - (this.originX - halfSpan)) / DEFORM_TEXEL_SIZE);
    const gz = Math.floor((wz - (this.originZ - halfSpan)) / DEFORM_TEXEL_SIZE);
    if (gx < 0 || gx >= DEFORM_GRID_SIZE || gz < 0 || gz >= DEFORM_GRID_SIZE) {
      return 0;
    }
    const r = this.data[(gz * DEFORM_GRID_SIZE + gx) * 4];
    return (r / 255) * MAX_RUT_DEPTH_M;
  }
}

// ============================================================================
// Procedural Multi-Layer Desert PBR Maps (Wind Ripples + Desert Gravel)
// ============================================================================

function sampleSandRippleHeight(u: number, v: number, x: number, y: number): number {
  const warp = Math.sin(v * 2.0 + u) * 0.55 + Math.cos(v * 4.0 - u * 2.0) * 0.22;
  const primary = Math.sin(u * 14.0 + v * 4.0 + warp * 2.15) * 0.5 + 0.5;
  const sharpPrimary = Math.pow(primary, 1.38);
  const cross = Math.sin(u * 28.0 - v * 10.0 + warp * 1.4) * 0.5 + 0.5;
  const grainHash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  const grain = (grainHash - Math.floor(grainHash)) * 0.14;
  return sharpPrimary * 0.74 + cross * 0.14 + grain;
}

function createSandNormalMapTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 512;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      heights[y * size + x] = sampleSandRippleHeight(u, v, x, y);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const strength = 3.2;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hU = heights[ym * size + x];
      const hD = heights[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      d[idx] = Math.min(255, Math.max(0, Math.round((dx * invLen * 0.5 + 0.5) * 255)));
      d[idx + 1] = Math.min(255, Math.max(0, Math.round((dy * invLen * 0.5 + 0.5) * 255)));
      d[idx + 2] = Math.min(255, Math.max(0, Math.round((dz * invLen * 0.5 + 0.5) * 255)));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function createSandRoughnessTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const h = sampleSandRippleHeight(u, v, x, y);
      // Wind-polished ripple crests slightly smoother (0.76), troughs matte (0.96)
      const rough = Math.min(0.98, Math.max(0.72, 0.96 - h * 0.22));
      const val = Math.round(rough * 255);
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function createDesertGravelTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#a48f74';
  ctx.fillRect(0, 0, size, size);

  // Deterministic scattered desert pebbles & compacted grit
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1650; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rx = 1.1 + rand() * 3.1;
    const ry = rx * (0.62 + rand() * 0.5);
    const shade = Math.floor(115 + rand() * 88);
    const r = Math.min(255, shade + 18);
    const g = Math.min(255, shade + 4);
    const b = Math.max(0, shade - 14);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    // Wrap-around stamps at borders for seamless tiling
    if (px < 5) {
      ctx.beginPath();
      ctx.ellipse(px + size, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (py < 5) {
      ctx.beginPath();
      ctx.ellipse(px, py + size, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

// ============================================================================
// Chunk Geometry Builder with Perimeter Skirt (Eliminates LOD Seam Cracks)
// ============================================================================

function buildTerrainChunkGeometry(
  chunkX: number,
  chunkZ: number,
  segments: number
): THREE.BufferGeometry {
  const startX = -WORLD_HALF_SIZE + chunkX * CHUNK_SIZE;
  const startZ = -WORLD_HALF_SIZE + chunkZ * CHUNK_SIZE;
  const step = CHUNK_SIZE / segments;

  const gridCols = segments + 1;
  const mainVertCount = gridCols * gridCols;
  // 4 skirt strips along North (row=0), South (row=segments), West (col=0), East (col=segments)
  const skirtVertCount = gridCols * 4;
  const totalVerts = mainVertCount + skirtVertCount;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const biomes = new Float32Array(totalVerts * 4); // x=compacted, y=gravel, z=rock, w=wetSand
  const roadInfos = new Float32Array(totalVerts * 2); // x=signedLateral to highway, y=arcDist

  for (let rz = 0; rz <= segments; rz++) {
    const wz = startZ + rz * step;
    for (let cx = 0; cx <= segments; cx++) {
      const wx = startX + cx * step;
      const idx = rz * gridCols + cx;
      const h = terrainHeightAt(wx, wz);
      const n = terrainNormalAt(wx, wz);
      const b = computeTerrainBiomeWeights(wx, wz, h, n.ny);
      const road = samplePlaygroundRoadInfo(wx, wz);

      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = h;
      positions[idx * 3 + 2] = wz;

      normals[idx * 3] = n.nx;
      normals[idx * 3 + 1] = n.ny;
      normals[idx * 3 + 2] = n.nz;

      // World-space UV scaling so texture scale is 100% seamless across every chunk & LOD!
      uvs[idx * 2] = wx * 0.045;
      uvs[idx * 2 + 1] = wz * 0.045;

      biomes[idx * 4] = b.compacted;
      biomes[idx * 4 + 1] = b.gravel;
      biomes[idx * 4 + 2] = b.rock;
      biomes[idx * 4 + 3] = b.wetSand;

      roadInfos[idx * 2] = road.hwyWeight > 0.004 ? road.hwyLat : 999.0;
      roadInfos[idx * 2 + 1] = road.hwyArc;
    }
  }

  // Helper to copy a main perimeter vertex into a dropped skirt vertex
  let skirtCursor = mainVertCount;
  const copySkirtVert = (srcIdx: number): number => {
    const dst = skirtCursor++;
    positions[dst * 3] = positions[srcIdx * 3];
    positions[dst * 3 + 1] = positions[srcIdx * 3 + 1] - CHUNK_SKIRT_DROP;
    positions[dst * 3 + 2] = positions[srcIdx * 3 + 2];

    normals[dst * 3] = normals[srcIdx * 3];
    normals[dst * 3 + 1] = normals[srcIdx * 3 + 1];
    normals[dst * 3 + 2] = normals[srcIdx * 3 + 2];

    uvs[dst * 2] = uvs[srcIdx * 2];
    uvs[dst * 2 + 1] = uvs[srcIdx * 2 + 1];

    biomes[dst * 4] = biomes[srcIdx * 4];
    biomes[dst * 4 + 1] = biomes[srcIdx * 4 + 1];
    biomes[dst * 4 + 2] = biomes[srcIdx * 4 + 2];
    biomes[dst * 4 + 3] = biomes[srcIdx * 4 + 3];

    roadInfos[dst * 2] = roadInfos[srcIdx * 2];
    roadInfos[dst * 2 + 1] = roadInfos[srcIdx * 2 + 1];
    return dst;
  };

  const northSkirtStart = skirtCursor;
  for (let cx = 0; cx <= segments; cx++) copySkirtVert(cx);

  const southSkirtStart = skirtCursor;
  for (let cx = 0; cx <= segments; cx++) copySkirtVert(segments * gridCols + cx);

  const westSkirtStart = skirtCursor;
  for (let rz = 0; rz <= segments; rz++) copySkirtVert(rz * gridCols);

  const eastSkirtStart = skirtCursor;
  for (let rz = 0; rz <= segments; rz++) copySkirtVert(rz * gridCols + segments);

  // Build index buffer (main surface + 4 downward skirts)
  const mainQuads = segments * segments;
  const skirtQuads = segments * 4;
  const indices = new Uint32Array((mainQuads + skirtQuads) * 6);
  let iPtr = 0;

  for (let rz = 0; rz < segments; rz++) {
    for (let cx = 0; cx < segments; cx++) {
      const a = rz * gridCols + cx;
      const b = a + 1;
      const c = (rz + 1) * gridCols + cx;
      const d = c + 1;
      indices[iPtr++] = a;
      indices[iPtr++] = c;
      indices[iPtr++] = b;
      indices[iPtr++] = b;
      indices[iPtr++] = c;
      indices[iPtr++] = d;
    }
  }

  // North skirt (outward facing -Z)
  for (let cx = 0; cx < segments; cx++) {
    const t0 = cx;
    const t1 = cx + 1;
    const s0 = northSkirtStart + cx;
    const s1 = northSkirtStart + cx + 1;
    indices[iPtr++] = t0;
    indices[iPtr++] = t1;
    indices[iPtr++] = s0;
    indices[iPtr++] = t1;
    indices[iPtr++] = s1;
    indices[iPtr++] = s0;
  }
  // South skirt (outward facing +Z)
  for (let cx = 0; cx < segments; cx++) {
    const t0 = segments * gridCols + cx;
    const t1 = t0 + 1;
    const s0 = southSkirtStart + cx;
    const s1 = southSkirtStart + cx + 1;
    indices[iPtr++] = t0;
    indices[iPtr++] = s0;
    indices[iPtr++] = t1;
    indices[iPtr++] = t1;
    indices[iPtr++] = s0;
    indices[iPtr++] = s1;
  }
  // West skirt (outward facing -X)
  for (let rz = 0; rz < segments; rz++) {
    const t0 = rz * gridCols;
    const t1 = (rz + 1) * gridCols;
    const s0 = westSkirtStart + rz;
    const s1 = westSkirtStart + rz + 1;
    indices[iPtr++] = t0;
    indices[iPtr++] = s0;
    indices[iPtr++] = t1;
    indices[iPtr++] = t1;
    indices[iPtr++] = s0;
    indices[iPtr++] = s1;
  }
  // East skirt (outward facing +X)
  for (let rz = 0; rz < segments; rz++) {
    const t0 = rz * gridCols + segments;
    const t1 = (rz + 1) * gridCols + segments;
    const s0 = eastSkirtStart + rz;
    const s1 = eastSkirtStart + rz + 1;
    indices[iPtr++] = t0;
    indices[iPtr++] = t1;
    indices[iPtr++] = s0;
    indices[iPtr++] = t1;
    indices[iPtr++] = s1;
    indices[iPtr++] = s0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aBiome', new THREE.BufferAttribute(biomes, 4));
  geo.setAttribute('aRoadInfo', new THREE.BufferAttribute(roadInfos, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

// ============================================================================
// TerrainChunkManager: Streaming 8x8 Grid + 3-Tier LOD + Multi-Layer PBR + Deform
// ============================================================================

interface ChunkSlot {
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  currentLod: TerrainLodTier;
  mesh: THREE.Mesh;
  geometries: [THREE.BufferGeometry | null, THREE.BufferGeometry | null, THREE.BufferGeometry | null];
}

export interface TerrainChunkManager {
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  rockTexture: THREE.Texture;
  deformer: LocalizedSandDeformer;
  stats: TerrainChunkStats;
  update: (playerX: number, playerZ: number) => void;
  setWeatherUniforms: (
    rainWetness: number,
    nightFactor: number,
    sunDirX: number,
    sunDirY: number,
    sunDirZ: number
  ) => void;
  setQuality: (anisotropy: number, lodScale: number) => void;
  stampWheelRut: (
    wx: number,
    wz: number,
    wheelWidthM: number,
    normalForceN: number,
    slipMagnitude: number,
    surface: SurfaceType
  ) => void;
  resetDeformation: (x?: number, z?: number) => void;
  rebuildForPlayground: (playerX?: number, playerZ?: number) => void;
  dispose: () => void;
}

export function createTerrainChunkManager(renderer: THREE.WebGLRenderer): TerrainChunkManager {
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();

  const sandTex = loader.load(sandDunesImg);
  sandTex.wrapS = THREE.RepeatWrapping;
  sandTex.wrapT = THREE.RepeatWrapping;
  sandTex.colorSpace = THREE.SRGBColorSpace;
  sandTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const rockTex = loader.load(sandstoneRockImg);
  rockTex.wrapS = THREE.RepeatWrapping;
  rockTex.wrapT = THREE.RepeatWrapping;
  rockTex.colorSpace = THREE.SRGBColorSpace;
  rockTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const gravelTex = createDesertGravelTexture(renderer);
  const sandNormalTex = createSandNormalMapTexture(renderer);
  const sandRoughTex = createSandRoughnessTexture(renderer);

  // Localized sliding-window deformation map (96x96 RGBA DataTexture)
  const deformer = new LocalizedSandDeformer(0, 8);
  const deformTex = new THREE.DataTexture(
    deformer.data,
    DEFORM_GRID_SIZE,
    DEFORM_GRID_SIZE,
    THREE.RGBAFormat
  );
  deformTex.minFilter = THREE.LinearFilter;
  deformTex.magFilter = THREE.LinearFilter;
  deformTex.wrapS = THREE.ClampToEdgeWrapping;
  deformTex.wrapT = THREE.ClampToEdgeWrapping;
  deformTex.needsUpdate = true;

  const shaderUniforms = {
    uRockMap: { value: rockTex },
    uGravelMap: { value: gravelTex },
    uDeformMap: { value: deformTex },
    uDeformOrigin: { value: new THREE.Vector2(deformer.originX, deformer.originZ) },
    uDeformSpan: { value: DEFORM_WORLD_SPAN },
    uMaxRutDepth: { value: MAX_RUT_DEPTH_M },
    uRainWetness: { value: 0.0 },
    uNightFactor: { value: 0.0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, -0.52).normalize() },
    uPlaygroundMode: { value: playgroundToShaderMode(getActivePlayground()) },
  };

  // Multi-layer PBR Dubai Desert & Multi-Playground Material with Tangent-Space Normals, Roughness Variation,
  // Height/Slope/Biome Blending, Cavity/Rut AO, Rain Wetness Sheen & Vertex Tire Deformation
  const material = new THREE.MeshStandardMaterial({
    map: sandTex,
    normalMap: sandNormalTex,
    normalScale: new THREE.Vector2(0.78, 0.78),
    roughnessMap: sandRoughTex,
    roughness: 0.92,
    metalness: 0.03,
    envMapIntensity: 0.88,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRockMap = shaderUniforms.uRockMap;
    shader.uniforms.uGravelMap = shaderUniforms.uGravelMap;
    shader.uniforms.uDeformMap = shaderUniforms.uDeformMap;
    shader.uniforms.uDeformOrigin = shaderUniforms.uDeformOrigin;
    shader.uniforms.uDeformSpan = shaderUniforms.uDeformSpan;
    shader.uniforms.uMaxRutDepth = shaderUniforms.uMaxRutDepth;
    shader.uniforms.uRainWetness = shaderUniforms.uRainWetness;
    shader.uniforms.uNightFactor = shaderUniforms.uNightFactor;
    shader.uniforms.uSunDir = shaderUniforms.uSunDir;
    shader.uniforms.uPlaygroundMode = shaderUniforms.uPlaygroundMode;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aBiome;
        attribute vec2 aRoadInfo;
        uniform sampler2D uDeformMap;
        uniform vec2 uDeformOrigin;
        uniform float uDeformSpan;
        uniform float uMaxRutDepth;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying vec4 vBiome;
        varying vec2 vRoadInfo;
        varying vec2 vDeformUV;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 deformUV = (position.xz - (uDeformOrigin - vec2(uDeformSpan * 0.5))) / uDeformSpan;
        vDeformUV = deformUV;
        if (deformUV.x > 0.02 && deformUV.x < 0.98 && deformUV.y > 0.02 && deformUV.y < 0.98) {
          vec4 defSample = texture2D(uDeformMap, deformUV);
          float rutDrop = defSample.r * uMaxRutDepth;
          float bermLift = defSample.g * (uMaxRutDepth * 0.28);
          transformed.y += bermLift - rutDrop;
        }
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * normal);
        vBiome = aBiome;
        vRoadInfo = aRoadInfo;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uRockMap;
        uniform sampler2D uGravelMap;
        uniform sampler2D uDeformMap;
        uniform float uRainWetness;
        uniform float uNightFactor;
        uniform vec3 uSunDir;
        uniform float uPlaygroundMode;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying vec4 vBiome;
        varying vec2 vRoadInfo;
        varying vec2 vDeformUV;`
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          // Anti-tiling dual-scale surface albedo
          vec2 sandUvNear = vWorldPos.xz * 0.055;
          vec2 sandUvFar = vWorldPos.xz * 0.014 + vec2(0.37, 0.19);
          vec3 sandNear = texture2D(map, sandUvNear).rgb;
          vec3 sandFar = texture2D(map, sandUvFar).rgb;
          vec3 baseSand = mix(sandNear, sandFar, 0.42);
          float lumaDetail = dot(baseSand, vec3(0.333));

          float heightGrad = clamp((vWorldPos.y + 2.0) / 26.0, 0.0, 1.0);
          float slope = clamp(1.0 - vWorldNorm.y, 0.0, 1.0);
          vec3 troughTint = vec3(0.84, 0.56, 0.36);
          vec3 crestTint = vec3(1.05, 0.73, 0.49);
          vec3 softSandCol = baseSand * mix(troughTint, crestTint, heightGrad) * 1.18;

          float windBand = sin(vWorldPos.x * 0.72 + vWorldPos.z * 0.34 + sin(vWorldPos.z * 0.18) * 2.2) * 0.5 + 0.5;
          softSandCol *= (0.94 + windBand * 0.11);

          vec3 compactedCol = mix(baseSand * vec3(0.95, 0.78, 0.56), vec3(0.76, 0.62, 0.45), 0.34);
          vec3 gravelSample = texture2D(uGravelMap, vWorldPos.xz * 0.16).rgb;
          vec3 gravelCol = mix(gravelSample * vec3(0.98, 0.9, 0.8), compactedCol, 0.2);

          vec2 rockUv = vec2(vWorldPos.x * 0.09 + vWorldPos.z * 0.05, vWorldPos.y * 0.14);
          vec3 rockSample = texture2D(uRockMap, rockUv).rgb;
          float strata = sin(vWorldPos.y * 2.4 + vWorldPos.x * 0.12) * 0.09;
          vec3 rockCol = rockSample * vec3(0.94, 0.74, 0.56) * (0.96 + strata);
          vec3 wetCol = baseSand * vec3(0.42, 0.34, 0.25);

          // Playground-specific biome palette overrides
          if (uPlaygroundMode > 0.5 && uPlaygroundMode < 1.5) {
            // Pure Highway: manicured dry desert-grass embankments & warm shoulders
            softSandCol = mix(vec3(0.54, 0.50, 0.34), vec3(0.66, 0.58, 0.40), lumaDetail);
            compactedCol = mix(vec3(0.48, 0.45, 0.34), gravelSample * vec3(0.78, 0.74, 0.64), 0.55);
          } else if (uPlaygroundMode >= 1.5 && uPlaygroundMode < 2.5) {
            // Mud & Highway: saturated bog earth, muddy gravel shoulders & dark chocolate mud flats
            softSandCol = vec3(0.24, 0.17, 0.11) * (0.76 + lumaDetail * 0.48);
            compactedCol = vec3(0.30, 0.22, 0.15) * (0.80 + lumaDetail * 0.42);
            gravelCol = gravelSample * vec3(0.34, 0.26, 0.19);
            wetCol = vec3(0.13, 0.09, 0.06) * (0.82 + sin(vWorldPos.x * 0.4 + vWorldPos.z * 0.35) * 0.14);
            rockCol = rockSample * vec3(0.46, 0.40, 0.34);
          } else if (uPlaygroundMode >= 2.5 && uPlaygroundMode < 3.5) {
            // Mountain Top Hill Climb: alpine granite ridges, olive moss & highland scree
            softSandCol = mix(vec3(0.38, 0.41, 0.27), vec3(0.54, 0.47, 0.36), smoothstep(0.1, 0.7, heightGrad)) * (0.78 + lumaDetail * 0.48);
            compactedCol = vec3(0.48, 0.44, 0.38) * (0.82 + lumaDetail * 0.38);
            gravelCol = gravelSample * vec3(0.76, 0.76, 0.74);
            rockCol = rockSample * vec3(0.62, 0.62, 0.65) * (0.94 + strata);
          } else if (uPlaygroundMode >= 3.5 && uPlaygroundMode < 4.5) {
            // Ice Mountain: sunlit powder snow & deep blue glacier basin
            float snowGrain = 0.90 + lumaDetail * 0.16 + windBand * 0.04;
            softSandCol = vec3(0.86, 0.91, 0.97) * snowGrain;
            compactedCol = softSandCol * 0.95;
            gravelCol = mix(gravelSample * vec3(0.68, 0.73, 0.78), softSandCol, 0.42);
            rockCol = rockSample * vec3(0.46, 0.50, 0.56) * (0.94 + strata);
            wetCol = mix(vec3(0.46, 0.72, 0.90), vec3(0.74, 0.90, 0.98), windBand * 0.55);
          }

          vec3 blended = softSandCol;
          float asphaltMask = 0.0;

          if (uPlaygroundMode >= 4.5) {
            // Metro Horizon City: 4-lane asphalt boulevards, warm golden markings, limestone marina promenade,
            // emerald palm plaza grass, turquoise seabed & coastal sandstone-slate mountain ridges!
            float dxW = abs(vWorldPos.x + 96.0);
            float dxC = abs(vWorldPos.x);
            float dxE = abs(vWorldPos.x - 96.0);
            float minNs = min(dxC, min(dxW, dxE));
            float nsHalf = (dxC <= dxW && dxC <= dxE) ? 9.4 : 8.4;

            float dz0 = abs(vWorldPos.z + 180.0);
            float dz1 = abs(vWorldPos.z + 90.0);
            float dz2 = abs(vWorldPos.z);
            float dz3 = abs(vWorldPos.z - 90.0);
            float dz4 = abs(vWorldPos.z - 160.0);
            float minEw = min(dz0, min(dz1, min(dz2, min(dz3, dz4))));
            float ewHalf = 8.4;

            float inNsRange = step(-242.0, vWorldPos.z) * step(vWorldPos.z, 188.0);
            float inEwRange = step(-114.0, vWorldPos.x) * step(vWorldPos.x, 110.0);
            float nsRoad = (1.0 - smoothstep(nsHalf - 0.25, nsHalf + 0.25, minNs)) * inNsRange;
            float ewRoad = (1.0 - smoothstep(ewHalf - 0.25, ewHalf + 0.25, minEw)) * inEwRange;
            asphaltMask = max(nsRoad, ewRoad);

            // Sidewalk concrete apron around all avenues & downtown blocks
            float nsWalk = (1.0 - smoothstep(nsHalf + 4.4, nsHalf + 5.2, minNs)) * inNsRange;
            float ewWalk = (1.0 - smoothstep(ewHalf + 4.4, ewHalf + 5.2, minEw)) * inEwRange;
            float inDowntown = step(-112.0, vWorldPos.x) * step(vWorldPos.x, 114.0) * step(-242.0, vWorldPos.z) * step(vWorldPos.z, 188.0);
            float inCentralPark = step(-78.0, vWorldPos.x) * step(vWorldPos.x, -18.0) * step(-74.0, vWorldPos.z) * step(vWorldPos.z, -16.0);

            // Lush emerald urban palm park & coastal foothills scrub
            float grassVar = 0.88 + sin(vWorldPos.x * 0.17) * cos(vWorldPos.z * 0.17) * 0.08 + lumaDetail * 0.10;
            vec3 parkGrass = vec3(0.16, 0.36, 0.18) * grassVar;

            // Tiled warm sandstone-grey architectural sidewalk & marina boardwalk
            float tileGridX = smoothstep(0.92, 0.98, abs(sin(vWorldPos.x * 1.57)));
            float tileGridZ = smoothstep(0.92, 0.98, abs(sin(vWorldPos.z * 1.57)));
            vec3 sidewalkCol = vec3(0.36, 0.35, 0.34) * (1.0 - max(tileGridX, tileGridZ) * 0.09);
            float promenadeMask = smoothstep(104.0, 106.5, vWorldPos.x) * (1.0 - smoothstep(113.5, 115.0, vWorldPos.x));
            vec3 boardwalkCol = vec3(0.58, 0.50, 0.41) * (1.0 - max(tileGridX, tileGridZ) * 0.11);
            sidewalkCol = mix(sidewalkCol, boardwalkCol, promenadeMask);

            float curbEdge = max(
              smoothstep(nsHalf - 0.1, nsHalf + 0.15, minNs) * (1.0 - smoothstep(nsHalf + 0.25, nsHalf + 0.55, minNs)) * inNsRange,
              smoothstep(ewHalf - 0.1, ewHalf + 0.15, minEw) * (1.0 - smoothstep(ewHalf + 0.25, ewHalf + 0.55, minEw)) * inEwRange
            );
            sidewalkCol = mix(sidewalkCol, vec3(0.68, 0.62, 0.54), curbEdge * 0.65);

            float pavedPlot = max(max(nsWalk, ewWalk), inDowntown * (1.0 - inCentralPark));
            blended = mix(parkGrass, sidewalkCol, pavedPlot);

            // Surrounding & across-the-bay coastal mountains: lush foothill scrub -> warm sandstone & granite peaks
            float mtnHeightMask = smoothstep(3.0, 14.0, vWorldPos.y);
            float mtnSlopeMask = smoothstep(0.14, 0.42, slope);
            float mtnBlend = clamp(max(mtnHeightMask, mtnSlopeMask * smoothstep(2.1, 4.5, vWorldPos.y)), 0.0, 1.0);
            if (mtnBlend > 0.01) {
              vec3 coastalRock = mix(
                rockSample * vec3(0.76, 0.60, 0.47),
                rockSample * vec3(0.54, 0.49, 0.46),
                smoothstep(18.0, 52.0, vWorldPos.y)
              ) * (0.94 + strata * 1.15);
              vec3 sunRidgeDust = vec3(0.66, 0.54, 0.42) * (0.85 + lumaDetail * 0.25);
              vec3 mtnCol = mix(coastalRock, sunRidgeDust, clamp((1.0 - mtnSlopeMask) * smoothstep(10.0, 32.0, vWorldPos.y) * 0.45, 0.0, 0.55));
              blended = mix(blended, mtnCol, mtnBlend);
            }

            // Shallow turquoise sandy seabed east of seawall (where elevation is below shore)
            if (vWorldPos.x > 114.0 && vWorldPos.y < 1.2) {
              float bayMask = smoothstep(114.0, 117.0, vWorldPos.x) * (1.0 - smoothstep(0.2, 1.2, vWorldPos.y));
              blended = mix(blended, vec3(0.06, 0.30, 0.36), bayMask);
            }

            if (asphaltMask > 0.01) {
              float fineGrain = 0.5 + 0.25 * sin(vWorldPos.x * 23.0 + vWorldPos.z * 19.0) + 0.25 * cos(vWorldPos.x * 37.0 - vWorldPos.z * 31.0);
              vec3 cityAsphalt = vec3(0.044, 0.049, 0.060) + vec3(0.011) * fineGrain;

              // Intersection suppression so lane stripes stop cleanly at crosswalks
              float isIntersection = nsRoad * ewRoad;
              float nearCrossX = smoothstep(8.8, 9.2, minNs) * (1.0 - smoothstep(12.2, 12.6, minNs)) * ewRoad;
              float nearCrossZ = smoothstep(8.8, 9.2, minEw) * (1.0 - smoothstep(12.2, 12.6, minEw)) * nsRoad;

              // Crisp zebra crosswalk bars at every 4-way intersection
              float zebraNs = step(0.48, fract(vWorldPos.x * 0.55)) * nearCrossZ * (1.0 - smoothstep(nsHalf - 1.2, nsHalf - 0.6, minNs));
              float zebraEw = step(0.48, fract(vWorldPos.z * 0.55)) * nearCrossX * (1.0 - smoothstep(ewHalf - 1.2, ewHalf - 0.6, minEw));
              cityAsphalt = mix(cityAsphalt, vec3(0.92, 0.93, 0.94), max(zebraNs, zebraEw) * 0.85);

              // Double warm golden centerlines, outer coastal amber road lines & dashed white lane dividers
              float openNs = nsRoad * (1.0 - smoothstep(11.8, 13.5, minEw) < 0.5 ? 1.0 : 0.0);
              float openEw = ewRoad * (1.0 - smoothstep(11.8, 13.5, minNs) < 0.5 ? 1.0 : 0.0);
              if (isIntersection < 0.2) {
                float dblYellowNs = (1.0 - smoothstep(0.08, 0.16, abs(minNs - 0.24))) * openNs;
                float dblYellowEw = (1.0 - smoothstep(0.08, 0.16, abs(minEw - 0.24))) * openEw;
                float outerGoldNs = (1.0 - smoothstep(0.08, 0.15, abs(minNs - (nsHalf - 0.35)))) * openNs;
                float outerGoldEw = (1.0 - smoothstep(0.08, 0.15, abs(minEw - (ewHalf - 0.35)))) * openEw;
                cityAsphalt = mix(cityAsphalt, vec3(0.98, 0.76, 0.22), max(max(dblYellowNs, dblYellowEw), max(outerGoldNs, outerGoldEw) * 0.8) * 0.95);

                float laneDashZ = step(mod(vWorldPos.z, 10.0), 4.4);
                float laneNs = (1.0 - smoothstep(0.08, 0.15, abs(minNs - nsHalf * 0.5))) * laneDashZ * openNs;
                float laneDashX = step(mod(vWorldPos.x, 10.0), 4.4);
                float laneEw = (1.0 - smoothstep(0.08, 0.15, abs(minEw - ewHalf * 0.5))) * laneDashX * openEw;
                cityAsphalt = mix(cityAsphalt, vec3(0.92, 0.94, 0.96), max(laneNs, laneEw) * 0.90);
              }

              blended = mix(blended, cityAsphalt, asphaltMask);
            }

            if (uRainWetness > 0.01) {
              blended = mix(blended, blended * vec3(0.68, 0.70, 0.74), uRainWetness * 0.52);
            }
            diffuseColor.rgb = blended;
          } else {
            blended = mix(blended, compactedCol, clamp(vBiome.x, 0.0, 1.0));
            blended = mix(blended, gravelCol, clamp(vBiome.y, 0.0, 1.0));
            float rockWeight = clamp(max(vBiome.z, smoothstep(0.22, 0.48, slope)), 0.0, 1.0);
            if (uPlaygroundMode >= 3.5) {
              // Keep glacier snow & ice slopes cleaner unless steep granite cliffs
              rockWeight = clamp(max(vBiome.z, smoothstep(0.28, 0.56, slope)) * (1.0 - vBiome.w), 0.0, 1.0);
            }
            blended = mix(blended, rockCol, rockWeight);
            blended = mix(blended, wetCol, clamp(vBiome.w, 0.0, 1.0));

            // Asphalt Highway Layer (4-lane Pure Highway = ±8.8m; 2-lane Desert/Mud Hwy = ±6.4m)
            bool isPureHwy = uPlaygroundMode > 0.5 && uPlaygroundMode < 1.5;
            float roadEdgeInner = isPureHwy ? 8.55 : 6.15;
            float roadEdgeOuter = isPureHwy ? 9.15 : 6.65;
            float absLat = abs(vRoadInfo.x);
            asphaltMask = 1.0 - smoothstep(roadEdgeInner, roadEdgeOuter, absLat);
            if (asphaltMask > 0.01) {
              float grain = fract(sin(dot(floor(vWorldPos.xz * 5.0), vec2(12.9898, 78.233))) * 43758.5453);
              vec3 asphaltCol = vec3(0.11, 0.12, 0.135) + vec3(0.032) * grain;
              float edgeDust = smoothstep(roadEdgeInner - 1.9, roadEdgeInner, absLat);
              vec3 edgeTint = (uPlaygroundMode >= 1.5 && uPlaygroundMode < 2.5) ? vec3(0.20, 0.15, 0.11) : vec3(0.32, 0.24, 0.18);
              asphaltCol = mix(asphaltCol, edgeTint, edgeDust * (isPureHwy ? 0.16 : 0.34));
              float whiteEdge = smoothstep(roadEdgeInner - 0.65, roadEdgeInner - 0.55, absLat) * (1.0 - smoothstep(roadEdgeInner - 0.35, roadEdgeInner - 0.25, absLat));
              asphaltCol = mix(asphaltCol, vec3(0.90, 0.90, 0.88), whiteEdge * 0.92);
              if (isPureHwy) {
                float dblYellow = (1.0 - smoothstep(0.08, 0.14, abs(absLat - 0.22)));
                asphaltCol = mix(asphaltCol, vec3(0.96, 0.74, 0.16), dblYellow * 0.94);
                float laneDash = step(mod(vRoadInfo.y, 12.0), 5.2);
                float innerLane = (1.0 - smoothstep(0.08, 0.14, abs(absLat - 4.2))) * laneDash;
                asphaltCol = mix(asphaltCol, vec3(0.90, 0.90, 0.88), innerLane * 0.88);
              } else {
                float dashMask = step(mod(vRoadInfo.y, 13.0), 6.2);
                float centerLine = (1.0 - smoothstep(0.11, 0.19, absLat)) * dashMask;
                asphaltCol = mix(asphaltCol, vec3(0.95, 0.72, 0.16), centerLine * 0.94);
              }
              blended = mix(blended, asphaltCol, asphaltMask);
            }

            float troughAo = mix(0.84, 1.0, smoothstep(0.0, 0.35, heightGrad));
            float creviceAo = 1.0 - rockWeight * smoothstep(0.25, 0.65, slope) * 0.16;
            float rutAo = 1.0;

            if (asphaltMask < 0.35 && vDeformUV.x > 0.02 && vDeformUV.x < 0.98 && vDeformUV.y > 0.02 && vDeformUV.y < 0.98) {
              vec4 defFrag = texture2D(uDeformMap, vDeformUV);
              float rutDarken = clamp(defFrag.b * 0.48 + defFrag.r * 0.34, 0.0, 0.52);
              float bermLighten = defFrag.g * 0.12;
              blended = blended * (1.0 - rutDarken + bermLighten);
              rutAo = 1.0 - defFrag.r * 0.22;
            }

            blended *= (mix(troughAo, 1.0, asphaltMask) * mix(creviceAo, 1.0, asphaltMask) * rutAo);

            if (uRainWetness > 0.01) {
              float rainDarken = uRainWetness * (1.0 - vBiome.w * 0.6);
              blended = mix(blended, blended * vec3(0.60, 0.54, 0.48), rainDarken * 0.68);
            }

            float sunSparkleGate = max(0.0, uSunDir.y) * (1.0 - uNightFactor) * (1.0 - uRainWetness) * (1.0 - asphaltMask);
            float sparkle = fract(sin(dot(floor(vWorldPos.xz * 7.5), vec2(12.9898, 78.233))) * 43758.5453);
            float sparkleMask = step(0.987, sparkle) * (1.0 - vBiome.w) * (1.0 - rockWeight) * sunSparkleGate;
            blended += (uPlaygroundMode >= 3.5 ? vec3(0.22, 0.26, 0.30) : vec3(0.18, 0.14, 0.10)) * sparkleMask;

            diffuseColor.rgb = blended;
          }
        #endif`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float nRoadEdge = (uPlaygroundMode > 0.5 && uPlaygroundMode < 1.5) ? 8.85 : 6.4;
          float nAsphaltMask = 1.0 - smoothstep(nRoadEdge - 0.35, nRoadEdge + 0.35, abs(vRoadInfo.x));
          float rippleStrength = 1.0;
          if (uPlaygroundMode >= 4.5) {
            rippleStrength = 0.03;
          } else if (uPlaygroundMode > 0.5 && uPlaygroundMode < 1.5) {
            rippleStrength = 0.34;
          } else if (uPlaygroundMode >= 1.5 && uPlaygroundMode < 2.5) {
            rippleStrength = mix(0.26, 0.12, clamp(vBiome.w, 0.0, 1.0));
          } else if (uPlaygroundMode >= 2.5 && uPlaygroundMode < 3.5) {
            rippleStrength = mix(0.32, 0.48, clamp(vBiome.z, 0.0, 1.0));
          } else if (uPlaygroundMode >= 3.5) {
            rippleStrength = mix(0.16, 0.04, clamp(vBiome.w, 0.0, 1.0));
          } else {
            rippleStrength = mix(1.0, 0.35, clamp(vBiome.y + vBiome.z * 0.6, 0.0, 1.0));
          }
          rippleStrength = mix(rippleStrength, 0.04, nAsphaltMask);
          normal = normalize(mix(vNormal, normal, rippleStrength));
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uPlaygroundMode >= 4.5) {
          float cityPuddle = smoothstep(0.3, 0.85, sin(vWorldPos.x * 0.12) * cos(vWorldPos.z * 0.12));
          roughnessFactor = mix(0.74, 0.24 - cityPuddle * 0.06, uRainWetness);
        } else {
          float hwyEdgeR = (uPlaygroundMode > 0.5 && uPlaygroundMode < 1.5) ? 8.85 : 6.4;
          float hwyMaskR = 1.0 - smoothstep(hwyEdgeR - 0.25, hwyEdgeR + 0.25, abs(vRoadInfo.x));
          float puddleWave = smoothstep(0.35, 0.85, sin(vWorldPos.x * 0.14) * cos(vWorldPos.z * 0.14));
          float wetSmooth = vBiome.w * (uPlaygroundMode >= 3.5 ? 0.72 : 0.36);
          float rainGloss = uRainWetness * (0.34 - vBiome.z * 0.08) + uRainWetness * puddleWave * 0.10;
          float minTerrainRough = (uPlaygroundMode >= 3.5) ? 0.16 : (uPlaygroundMode >= 1.5 && uPlaygroundMode < 2.5) ? 0.36 : 0.26;
          float baseRough = clamp(roughnessFactor - wetSmooth - rainGloss + vBiome.z * 0.06, minTerrainRough, 0.98);
          float hwyRough = mix(0.68, 0.28, uRainWetness);
          roughnessFactor = mix(baseRough, hwyRough, hwyMaskR);
        }`
      );
  };
  material.customProgramCacheKey = () => 'dubai_multilayer_pbr_deform_v7';

  // Initialize 8x8 chunk slots (geometries built lazily per-LOD on first stream-in!)
  const slots: ChunkSlot[] = [];
  const placeholderGeo = new THREE.BufferGeometry();

  for (let cz = 0; cz < CHUNK_GRID_COUNT; cz++) {
    for (let cx = 0; cx < CHUNK_GRID_COUNT; cx++) {
      const centerX = -WORLD_HALF_SIZE + (cx + 0.5) * CHUNK_SIZE;
      const centerZ = -WORLD_HALF_SIZE + (cz + 0.5) * CHUNK_SIZE;
      const mesh = new THREE.Mesh(placeholderGeo, material);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.visible = false;
      group.add(mesh);

      slots.push({
        cx,
        cz,
        centerX,
        centerZ,
        currentLod: -1,
        mesh,
        geometries: [null, null, null],
      });
    }
  }

  const stats: TerrainChunkStats = {
    totalChunks: slots.length,
    activeChunks: 0,
    lod0Count: 0,
    lod1Count: 0,
    lod2Count: 0,
    streamedOutCount: slots.length,
    deformedTexels: 0,
    maxRutDepthCm: 0,
  };

  let lastStreamX = Number.NaN;
  let lastStreamZ = Number.NaN;
  let lodScale = 1.0;

  const update = (playerX: number, playerZ: number): void => {
    // 1. Update localized deformation window & GPU upload if dirty
    deformer.recenter(playerX, playerZ);
    if (deformer.dirty) {
      shaderUniforms.uDeformOrigin.value.set(deformer.originX, deformer.originZ);
      deformTex.needsUpdate = true;
      deformer.dirty = false;
    }
    stats.deformedTexels = deformer.activeTexels;
    stats.maxRutDepthCm = deformer.maxRutDepthCm;

    // 2. Throttle chunk streaming evaluation to every >= 4m player movement
    if (
      Number.isFinite(lastStreamX) &&
      Math.hypot(playerX - lastStreamX, playerZ - lastStreamZ) < 4.0
    ) {
      return;
    }
    lastStreamX = playerX;
    lastStreamZ = playerZ;

    let lod0 = 0;
    let lod1 = 0;
    let lod2 = 0;
    let out = 0;

    const invLodScale = 1 / Math.max(0.5, lodScale);

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const dist = Math.hypot(slot.centerX - playerX, slot.centerZ - playerZ);
      const nextLod = computeChunkLod(dist * invLodScale, slot.currentLod);

      if (nextLod !== slot.currentLod) {
        slot.currentLod = nextLod;
        if (nextLod === -1) {
          slot.mesh.visible = false;
        } else {
          let geo = slot.geometries[nextLod];
          if (!geo) {
            geo = buildTerrainChunkGeometry(slot.cx, slot.cz, CHUNK_LOD_SEGMENTS[nextLod]);
            slot.geometries[nextLod] = geo;
          }
          slot.mesh.geometry = geo;
          slot.mesh.visible = true;
        }
      }

      if (slot.currentLod === 0) lod0++;
      else if (slot.currentLod === 1) lod1++;
      else if (slot.currentLod === 2) lod2++;
      else out++;
    }

    stats.lod0Count = lod0;
    stats.lod1Count = lod1;
    stats.lod2Count = lod2;
    stats.activeChunks = lod0 + lod1 + lod2;
    stats.streamedOutCount = out;
  };

  // Initial stream around spawn (0, 8)
  update(0, 8);

  return {
    group,
    material,
    rockTexture: rockTex,
    deformer,
    stats,
    update,
    setWeatherUniforms(rainWetness, nightFactor, sunDirX, sunDirY, sunDirZ) {
      shaderUniforms.uRainWetness.value = rainWetness;
      shaderUniforms.uNightFactor.value = nightFactor;
      shaderUniforms.uSunDir.value.set(sunDirX, sunDirY, sunDirZ).normalize();
    },
    setQuality(anisotropy, nextLodScale) {
      const clampedAniso = Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy());
      sandTex.anisotropy = clampedAniso;
      rockTex.anisotropy = clampedAniso;
      gravelTex.anisotropy = clampedAniso;
      sandNormalTex.anisotropy = clampedAniso;
      sandRoughTex.anisotropy = clampedAniso;
      if (sandTex.image) sandTex.needsUpdate = true;
      if (rockTex.image) rockTex.needsUpdate = true;
      if (gravelTex.image) gravelTex.needsUpdate = true;
      if (sandNormalTex.image) sandNormalTex.needsUpdate = true;
      if (sandRoughTex.image) sandRoughTex.needsUpdate = true;
      lodScale = Math.max(0.65, Math.min(1.4, nextLodScale));
      // Force chunk LOD re-evaluation on next update
      const prevX = Number.isFinite(lastStreamX) ? lastStreamX : 0;
      const prevZ = Number.isFinite(lastStreamZ) ? lastStreamZ : 8;
      lastStreamX = Number.NaN;
      lastStreamZ = Number.NaN;
      update(prevX, prevZ);
    },
    stampWheelRut(wx, wz, wheelWidthM, normalForceN, slipMagnitude, surface) {
      deformer.stampWheelRut(wx, wz, wheelWidthM, normalForceN, slipMagnitude, surface);
    },
    resetDeformation(x = 0, z = 8) {
      deformer.reset(x, z);
      shaderUniforms.uDeformOrigin.value.set(deformer.originX, deformer.originZ);
      deformTex.needsUpdate = true;
      deformer.dirty = false;
      stats.deformedTexels = 0;
      stats.maxRutDepthCm = 0;
    },
    rebuildForPlayground(playerX = 0, playerZ = 8) {
      shaderUniforms.uPlaygroundMode.value = playgroundToShaderMode(getActivePlayground());
      for (const slot of slots) {
        slot.currentLod = -1;
        slot.mesh.visible = false;
        slot.mesh.geometry = placeholderGeo;
        for (let l = 0; l < 3; l++) {
          if (slot.geometries[l]) {
            slot.geometries[l]!.dispose();
            slot.geometries[l] = null;
          }
        }
      }
      deformer.reset(playerX, playerZ);
      shaderUniforms.uDeformOrigin.value.set(deformer.originX, deformer.originZ);
      deformTex.needsUpdate = true;
      deformer.dirty = false;
      stats.deformedTexels = 0;
      stats.maxRutDepthCm = 0;
      lastStreamX = Number.NaN;
      lastStreamZ = Number.NaN;
      update(playerX, playerZ);
    },
    dispose() {
      placeholderGeo.dispose();
      for (const slot of slots) {
        for (const g of slot.geometries) {
          if (g) g.dispose();
        }
      }
      material.dispose();
      sandTex.dispose();
      rockTex.dispose();
      gravelTex.dispose();
      sandNormalTex.dispose();
      sandRoughTex.dispose();
      deformTex.dispose();
    },
  };
}
