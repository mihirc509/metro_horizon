import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { StaticObstacle } from './terrain';

/**
 * Metro Horizon City — Spatial Street Grid Constants (Shared by Terrain, Shader, Colliders & 3D World)
 *
 * All main avenues are wide 4-lane asphalt corridors:
 * - N-S Avenues: x = -96 (Crest Foothills Ave), x = 0 (Metro Horizon Blvd), x = 96 (Bayfront Palm Walk)
 * - E-W Streets: z = -180 (North Skyline), z = -90 (Downtown Cross), z = 0 (Plaza Blvd),
 *                z = 90 (Harbor Way), z = 160 (Metro Loop)
 * - East of x = 114: Turquoise Marina Bay, Luxury Yachts, Piers & Cable-Stayed Harbor Bridge
 * - Perimeter & Across-the-Bay: Dramatic Coastal Mountain Ranges & Palm Foothills
 */
export const CITY_NS_AVENUES = [-96, 0, 96] as const;
export const CITY_EW_STREETS = [-180, -90, 0, 90, 160] as const;
export const CITY_GROUND_Y = 1.8;
export const CITY_WATER_Y = -0.35;
export const CITY_SEAWALL_X = 115;

export interface CityBuildingSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  style: 'glass_tower' | 'warm_midrise' | 'tech_podium' | 'twisted_tower' | 'tapered_spire';
  accentHex: number;
  hasSpire?: boolean;
  hasHelipad?: boolean;
}

function seededRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Deterministic architectural city block layout placed strictly inside block setbacks
 * (>= 18m from every avenue centerline -> zero buildings ever encroach onto streets or sidewalks!).
 */
export const CITY_BUILDINGS: CityBuildingSpec[] = (() => {
  const list: CityBuildingSpec[] = [];
  const accentPalette = [0xf59e0b, 0x38bdf8, 0xfbbf24, 0x22d3ee, 0xfb923c, 0x34d399];

  const xBlocks = [
    { minX: -76, maxX: -20, label: 'W' },
    { minX: 20, maxX: 76, label: 'E' },
  ];
  const zBands = [
    { minZ: -232, maxZ: -198, tallBias: 1.42 },
    { minZ: -162, maxZ: -108, tallBias: 1.32 },
    { minZ: -72, maxZ: -18, tallBias: 1.18 },
    { minZ: 18, maxZ: 72, tallBias: 0.96 },
    { minZ: 108, maxZ: 142, tallBias: 0.85 },
  ];

  let idx = 0;
  for (let zb = 0; zb < zBands.length; zb++) {
    const band = zBands[zb];
    const bandCenterZ = (band.minZ + band.maxZ) * 0.5;
    const bandSpanZ = band.maxZ - band.minZ;

    for (let xb = 0; xb < xBlocks.length; xb++) {
      const blk = xBlocks[xb];
      // Leave Palm Oasis Plaza open on West block z in [-72..-18]
      if (xb === 0 && zb === 2) continue;

      const subCentersX = [blk.minX + 14, blk.maxX - 14];
      for (let s = 0; s < subCentersX.length; s++) {
        const r1 = seededRand(idx * 3.1 + 11);
        const r2 = seededRand(idx * 5.7 + 23);
        const r3 = seededRand(idx * 7.3 + 41);

        const w = 18 + r1 * 6.0;
        const d = Math.min(bandSpanZ - 6, 18 + r2 * 9.5);

        // Hero signature Metro Horizon skyline towers: twisted helical towers & tapered spires
        let style: CityBuildingSpec['style'];
        if (
          (xb === 1 && s === 1 && (zb === 1 || zb === 2)) ||
          (xb === 0 && zb === 1 && s === 1)
        ) {
          style = 'twisted_tower';
        } else if (
          (zb === 0 && (s === 0 || xb === 1)) ||
          (zb === 1 && xb === 1 && s === 0)
        ) {
          style = 'tapered_spire';
        } else {
          style = r3 > 0.45 ? 'glass_tower' : r3 > 0.16 ? 'warm_midrise' : 'tech_podium';
        }

        const baseH =
          style === 'tapered_spire'
            ? 62 + r1 * 28
            : style === 'twisted_tower'
              ? 56 + r2 * 22
              : style === 'glass_tower'
                ? 36 + r1 * 42
                : style === 'warm_midrise'
                  ? 20 + r2 * 20
                  : 14 + r1 * 16;
        const height = Math.round(baseH * band.tallBias);

        list.push({
          id: `city_bldg_${idx}`,
          x: subCentersX[s],
          z: bandCenterZ + (r2 - 0.5) * Math.max(0, bandSpanZ - d - 6),
          width: w,
          depth: d,
          height,
          style,
          accentHex: accentPalette[idx % accentPalette.length],
          hasSpire: style === 'tapered_spire' || (style === 'glass_tower' && height > 58),
          hasHelipad: style === 'glass_tower' && height >= 42 && height <= 58 && idx % 3 === 0,
        });
        idx++;
      }
    }
  }

  // West Skyline Framing Towers beyond Crest Foothills Ave (x = -132..-150)
  for (let i = 0; i < 8; i++) {
    const z = -195 + i * 52;
    const r = seededRand(i * 11.3 + 91);
    const height = 26 + Math.round(r * 38);
    list.push({
      id: `city_west_${i}`,
      x: -135 - (i % 2) * 12,
      z,
      width: 21,
      depth: 21,
      height,
      style: i === 2 ? 'twisted_tower' : i % 2 === 0 ? 'glass_tower' : 'warm_midrise',
      accentHex: accentPalette[(i + 2) % accentPalette.length],
      hasSpire: height > 52,
    });
  }

  return list;
})();

export interface CityLampPlacement {
  id: string;
  x: number;
  z: number;
  rotY: number;
}

export interface CityPalmPlacement {
  id: string;
  x: number;
  z: number;
  scale: number;
  rotY: number;
}

export interface CityPolePlacement {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
}

export const CITY_STREET_LAMPS: readonly CityLampPlacement[] = (() => {
  const list: CityLampPlacement[] = [];
  let idx = 0;
  for (const ax of CITY_NS_AVENUES) {
    const offset = ax === 0 ? 11.2 : 10.2;
    for (let z = -215; z <= 175; z += 26) {
      if (CITY_EW_STREETS.some((sz) => Math.abs(z - sz) < 13)) continue;
      list.push({ id: `city_lamp_${idx++}`, x: ax - offset, z, rotY: 0 });
      list.push({ id: `city_lamp_${idx++}`, x: ax + offset, z, rotY: Math.PI });
    }
  }
  return list;
})();

export const CITY_GANTRY_POLES: readonly CityPolePlacement[] = (() => {
  const list: CityPolePlacement[] = [];
  let idx = 0;
  for (const ix of CITY_NS_AVENUES) {
    for (const iz of [-180, -90, 0, 90]) {
      list.push({ id: `city_gantry_pole_${idx++}`, x: ix - 9.6, z: iz - 11.2, radius: 0.42, height: 6.8 });
      list.push({ id: `city_gantry_pole_${idx++}`, x: ix + 9.6, z: iz - 11.2, radius: 0.42, height: 6.8 });
    }
  }
  return list;
})();

export const CITY_PROMENADE_BOLLARDS: readonly CityPolePlacement[] = (() => {
  const list: CityPolePlacement[] = [];
  for (let i = 0; i < 22; i++) {
    list.push({
      id: `city_bollard_${i}`,
      x: CITY_SEAWALL_X - 1.4,
      z: -220 + i * 20,
      radius: 0.32,
      height: 1.3,
    });
  }
  return list;
})();

export const CITY_PALM_TREES: readonly CityPalmPlacement[] = (() => {
  const list: CityPalmPlacement[] = [];
  let idx = 0;
  for (const ax of CITY_NS_AVENUES) {
    const offset = ax === 0 ? 12.6 : 11.4;
    for (let z = -212; z <= 168; z += 18) {
      if (CITY_EW_STREETS.some((sz) => Math.abs(z - sz) < 14.5)) continue;
      list.push({
        id: `city_palm_${idx++}`,
        x: ax - offset,
        z: z + 7,
        scale: 0.95 + seededRand(z * 1.7 + ax) * 0.42,
        rotY: seededRand(z * 3.1 + ax) * Math.PI * 2,
      });
      list.push({
        id: `city_palm_${idx++}`,
        x: ax + offset,
        z: z + 7,
        scale: 0.95 + seededRand(z * 2.3 + ax) * 0.42,
        rotY: seededRand(z * 4.7 + ax) * Math.PI * 2,
      });
    }
  }
  // Waterfront Marina Promenade Palms overlooking the turquoise bay & yachts
  for (let z = -225; z <= 170; z += 22) {
    if (CITY_EW_STREETS.some((sz) => Math.abs(z - sz) < 12)) continue;
    list.push({
      id: `city_palm_${idx++}`,
      x: CITY_SEAWALL_X - 3.0,
      z,
      scale: 1.15 + seededRand(z * 5.9) * 0.35,
      rotY: seededRand(z * 7.1) * Math.PI * 2,
    });
  }
  // Palm Oasis Plaza ring
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const rad = 16.5 + (i % 2) * 5.5;
    list.push({
      id: `city_palm_${idx++}`,
      x: -48 + Math.cos(angle) * rad,
      z: -45 + Math.sin(angle) * rad,
      scale: 1.08 + (i % 3) * 0.18,
      rotY: angle + 0.6,
    });
  }
  return list;
})();

/**
 * Generates solid static obstacle colliders for every city building, palm tree,
 * street light pole, gantry leg, and seawall bollard so vehicles never pass through them.
 */
export function buildCityBuildingObstacles(): StaticObstacle[] {
  const obs: StaticObstacle[] = [];
  for (const b of CITY_BUILDINGS) {
    const halfW = b.width * 0.5;
    const halfD = b.depth * 0.5;
    if (Math.abs(b.width - b.depth) > 6) {
      const majorX = b.width >= b.depth;
      const r = Math.min(halfW, halfD) * 0.98;
      const offset = Math.max(0, Math.max(halfW, halfD) - r);
      obs.push({
        id: `${b.id}_a`,
        x: b.x + (majorX ? -offset : 0),
        z: b.z + (majorX ? 0 : -offset),
        radius: r,
        height: b.height,
        kind: 'boulder',
      });
      obs.push({
        id: `${b.id}_b`,
        x: b.x + (majorX ? offset : 0),
        z: b.z + (majorX ? 0 : offset),
        radius: r,
        height: b.height,
        kind: 'boulder',
      });
    } else {
      obs.push({
        id: b.id,
        x: b.x,
        z: b.z,
        radius: Math.max(halfW, halfD) * 0.94,
        height: b.height,
        kind: 'boulder',
      });
    }
  }

  for (const p of CITY_PALM_TREES) {
    obs.push({
      id: p.id,
      x: p.x,
      z: p.z,
      radius: Math.max(0.46, 0.44 * p.scale),
      height: 7.2 * p.scale,
      kind: 'palm',
    });
  }

  for (const l of CITY_STREET_LAMPS) {
    obs.push({
      id: l.id,
      x: l.x,
      z: l.z,
      radius: 0.38,
      height: 7.6,
      kind: 'pillar',
    });
  }

  for (const gp of CITY_GANTRY_POLES) {
    obs.push({
      id: gp.id,
      x: gp.x,
      z: gp.z,
      radius: gp.radius,
      height: gp.height,
      kind: 'pillar',
    });
  }

  for (const bl of CITY_PROMENADE_BOLLARDS) {
    obs.push({
      id: bl.id,
      x: bl.x,
      z: bl.z,
      radius: bl.radius,
      height: bl.height,
      kind: 'pillar',
    });
  }

  return obs;
}

function createBuildingFacadeTexture(
  variant: 'glass' | 'warm' | 'tech',
  anisotropy: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d')!;

  const cEmissive = document.createElement('canvas');
  cEmissive.width = w;
  cEmissive.height = h;
  const eCtx = cEmissive.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  if (variant === 'glass') {
    // Sunset-kissed coastal glass: deep azure crown warming into sunlit amber-bronze lower tiers
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e4260');
    grad.addColorStop(0.55, '#2a4a5e');
    grad.addColorStop(1, '#3d454d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (variant === 'warm') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#e0d3bd');
    grad.addColorStop(1, '#c2b29a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#27313d';
    ctx.fillRect(0, 0, w, h);
  }

  const cols = variant === 'glass' ? 8 : 6;
  const rows = variant === 'glass' ? 24 : 18;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle =
      variant === 'glass' ? '#132434' : variant === 'warm' ? '#ae9e88' : '#1b222c';
    ctx.fillRect(0, r * cellH, w, Math.max(3, cellH * 0.24));

    for (let c = 0; c < cols; c++) {
      const seed = r * 31 + c * 17 + (variant === 'glass' ? 3 : variant === 'warm' ? 7 : 13);
      const rnd = seededRand(seed);
      const wx = c * cellW + 3;
      const wy = r * cellH + cellH * 0.28;
      const ww = cellW - 6;
      const wh = cellH * 0.64;

      if (variant === 'glass') {
        ctx.fillStyle =
          rnd > 0.65 ? '#6da0c4' : rnd > 0.35 ? '#4c789c' : rnd > 0.15 ? '#c6935a' : '#2b4964';
      } else if (variant === 'warm') {
        ctx.fillStyle = rnd > 0.55 ? '#6d8294' : '#3a4c5e';
      } else {
        ctx.fillStyle = rnd > 0.5 ? '#4c6d89' : '#2a3d4f';
      }
      ctx.fillRect(wx, wy, ww, wh);

      // Sunlit golden-sky window sheen
      ctx.fillStyle = rnd > 0.5 ? 'rgba(255, 224, 178, 0.24)' : 'rgba(210, 238, 255, 0.18)';
      ctx.fillRect(wx + 1, wy + 1, ww * 0.5, wh * 0.36);

      // Glowing luxury interior lights (predominantly warm golden & cyan waterfront reflections)
      if (rnd > 0.38) {
        const warm = rnd > 0.52;
        eCtx.fillStyle = warm ? '#ffd48a' : '#a7e8ff';
        eCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }

  ctx.fillStyle =
    variant === 'glass' ? '#192a3b' : variant === 'warm' ? '#cbbca5' : '#181f28';
  for (let c = 0; c <= cols; c++) {
    ctx.fillRect(c * cellW - 1.5, 0, 3, h);
  }

  const map = new THREE.CanvasTexture(cColor);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const emissiveMap = new THREE.CanvasTexture(cEmissive);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = anisotropy;

  return { map, emissiveMap };
}

/**
 * Builds a single merged feathery tropical palm crown (10 arched segmented palm fronds)
 * so 100+ boulevard & waterfront palms render in a single crisp draw call.
 */
function createPalmCrownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 10;
  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.14;
    const tierLift = i % 2 === 0 ? 0.32 : 0.12;
    const segs = [
      { len: 1.05, w: 0.36, pitch: 0.32 + tierLift, dist: 0.55, yOff: 0.18 },
      { len: 1.15, w: 0.44, pitch: -0.14 + tierLift * 0.5, dist: 1.52, yOff: 0.38 },
      { len: 1.05, w: 0.24, pitch: -0.68, dist: 2.38, yOff: 0.02 },
    ];
    for (const s of segs) {
      const blade = new THREE.ConeGeometry(s.w, s.len, 4);
      blade.scale(1.0, 1.0, 0.22);
      blade.rotateX(Math.PI * 0.5 - s.pitch);
      blade.translate(0, s.yOff, s.dist);
      blade.rotateY(yaw);
      parts.push(blade);
    }
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * Builds a gracefully curved tropical palm trunk geometry.
 */
function createPalmTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const segCount = 5;
  const totalH = 6.2;
  const segH = totalH / segCount;
  for (let i = 0; i < segCount; i++) {
    const t0 = i / segCount;
    const t1 = (i + 1) / segCount;
    const rBot = 0.28 - t0 * 0.11;
    const rTop = 0.28 - t1 * 0.11;
    const seg = new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 7);
    const curveX = Math.pow(t0 + 0.1, 1.6) * 0.55;
    seg.rotateZ(-0.08 * t0);
    seg.translate(curveX, (i + 0.5) * segH, 0);
    parts.push(seg);
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * Builds a sleek sculpted white luxury motor yacht hull geometry.
 */
function createYachtHullGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 7.6);
  shape.quadraticCurveTo(2.0, 4.2, 2.25, 0.5);
  shape.lineTo(2.15, -6.8);
  shape.lineTo(-2.15, -6.8);
  shape.lineTo(-2.25, 0.5);
  shape.quadraticCurveTo(-2.0, 4.2, 0, 7.6);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.55,
    bevelEnabled: true,
    bevelThickness: 0.28,
    bevelSize: 0.22,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.45, 0);
  return geo;
}

/**
 * Builds a dramatic sculpted 3D coastal mountain amphitheater & across-the-bay horizon peaks
 * using procedural ridged noise + elevation-based sandstone/slate vertex colors.
 */
function createDistantMountainRangeMesh(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): THREE.Mesh {
  const geo = trackGeo(new THREE.PlaneGeometry(980, 960, 118, 116));
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cLow = new THREE.Color(0x3b5b36);
  const cMid = new THREE.Color(0x9b7352);
  const cRock = new THREE.Color(0x6e5f58);
  const cPeak = new THREE.Color(0xb89674);
  const tmp = new THREE.Color();

  const smoothstep = (e0: number, e1: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    const ridge1 = 1 - Math.abs(Math.sin(x * 0.014 + z * 0.011));
    const ridge2 = 1 - Math.abs(Math.cos(x * 0.027 - z * 0.022));
    const crags = Math.sin(x * 0.058 + z * 0.049) * 3.8;
    const rawMtn = 24 + ridge1 * ridge1 * 62 + ridge2 * 26 + crags;

    // Mask out downtown city basin & inner turquoise marina cove so only perimeter & far-bay rise
    const northRing = z < -275 ? smoothstep(-275, -365, z) : 0;
    const westRing = x < -215 ? smoothstep(-215, -335, x) : 0;
    const southRing = z > 250 ? smoothstep(250, 355, z) : 0;
    const farBayRing = x > 280 ? smoothstep(280, 375, x) : 0;

    // Keep immediate central marina bay vista open out to x=280, then frame with coastal peaks
    const eastBayCarve = x > 110 && x < 280 && z > -275 && z < 250 ? 1 : 0;
    const mtnMask = eastBayCarve ? 0 : Math.max(northRing, westRing, southRing, farBayRing);

    const h = mtnMask > 0.001 ? -1.5 + mtnMask * rawMtn : -8.5;
    pos.setY(i, h);

    if (h < 10) {
      tmp.copy(cLow).lerp(cMid, smoothstep(0, 10, h));
    } else if (h < 42) {
      tmp.copy(cMid).lerp(cRock, smoothstep(10, 42, h));
    } else {
      tmp.copy(cRock).lerp(cPeak, smoothstep(42, 86, h));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.03,
      flatShading: true,
    })
  );

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(35, 0, -25);
  mesh.receiveShadow = true;
  return mesh;
}

export interface MetroCityWorldHandle {
  group: THREE.Group;
  updateLighting: (nightFactor: number, sunsetFactor: number, elapsedSec: number) => void;
  dispose: () => void;
}

/**
 * Builds the complete 3D Metro Horizon City architecture: golden-lit glass & twisted/tapered
 * skyscrapers, coastal mountain amphitheater, turquoise yacht marina + 7 luxury yachts + piers,
 * cable-stayed bay bridge, feathery tropical palm boulevards, and warm coastal streetlamps.
 */
export function createMetroCityWorld(renderer: THREE.WebGLRenderer): MetroCityWorldHandle {
  const group = new THREE.Group();
  group.name = 'Marina_Crest_World';
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const disposables: {
    geos: THREE.BufferGeometry[];
    mats: THREE.Material[];
    texs: THREE.Texture[];
  } = { geos: [], mats: [], texs: [] };

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.mats.push(m);
    return m;
  };

  // Facade procedural textures (shared across all towers)
  const glassTex = createBuildingFacadeTexture('glass', aniso);
  const warmTex = createBuildingFacadeTexture('warm', aniso);
  const techTex = createBuildingFacadeTexture('tech', aniso);
  disposables.texs.push(
    glassTex.map,
    glassTex.emissiveMap,
    warmTex.map,
    warmTex.emissiveMap,
    techTex.map,
    techTex.emissiveMap
  );

  const glassTowerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: glassTex.map,
      emissiveMap: glassTex.emissiveMap,
      emissive: new THREE.Color(0xffdfa8),
      emissiveIntensity: 0.42,
      roughness: 0.34,
      metalness: 0.36,
      envMapIntensity: 0.92,
    })
  );
  const warmMidriseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: warmTex.map,
      emissiveMap: warmTex.emissiveMap,
      emissive: new THREE.Color(0xffdba0),
      emissiveIntensity: 0.28,
      roughness: 0.56,
      metalness: 0.16,
      envMapIntensity: 0.9,
    })
  );
  const techPodiumMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: techTex.map,
      emissiveMap: techTex.emissiveMap,
      emissive: new THREE.Color(0xe0f2fe),
      emissiveIntensity: 0.34,
      roughness: 0.28,
      metalness: 0.46,
      envMapIntensity: 1.15,
    })
  );
  const lobbyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a202c,
      emissive: 0xffcf88,
      emissiveIntensity: 0.38,
      roughness: 0.22,
      metalness: 0.48,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa89f94,
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a459,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.28,
      roughness: 0.25,
      metalness: 0.82,
    })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262d38,
      roughness: 0.4,
      metalness: 0.72,
    })
  );
  const whiteBridgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.34,
      metalness: 0.26,
    })
  );

  // ============================================================================
  // 0. Distant 3D Coastal Mountain Backdrop & Far-Bay Headlands
  // ============================================================================
  const mountainBackdrop = createDistantMountainRangeMesh(trackGeo, trackMat);
  group.add(mountainBackdrop);

  // ============================================================================
  // 1. Multi-Part Architectural Skyline (Twisted Helical Towers, Tapered Spires & Towers)
  // ============================================================================
  const crownMats: THREE.MeshStandardMaterial[] = [];
  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const spireGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.62, 1, 8));
  const helipadGeo = trackGeo(new THREE.CylinderGeometry(5.2, 5.4, 0.35, 18));

  for (const b of CITY_BUILDINGS) {
    const bGroup = new THREE.Group();
    bGroup.position.set(b.x, CITY_GROUND_Y, b.z);

    const facadeMat =
      b.style === 'warm_midrise'
        ? warmMidriseMat
        : b.style === 'tech_podium'
          ? techPodiumMat
          : glassTowerMat;

    // Ground-floor glowing waterfront lobby podium
    const podiumH = 4.8;
    const podium = new THREE.Mesh(unitBox, lobbyMat);
    podium.scale.set(b.width * 1.02, podiumH, b.depth * 1.02);
    podium.position.y = podiumH * 0.5;
    podium.castShadow = true;
    podium.receiveShadow = true;
    bGroup.add(podium);

    // Warm gold/sandstone cornice collar
    const band = new THREE.Mesh(unitBox, b.style === 'twisted_tower' || b.style === 'tapered_spire' ? goldTrimMat : concreteMat);
    band.scale.set(b.width * 1.04, 0.6, b.depth * 1.04);
    band.position.y = podiumH + 0.25;
    bGroup.add(band);

    const shaftH = Math.max(8, b.height - podiumH);

    if (b.style === 'twisted_tower') {
      // Iconic helical twisted skyscraper (9 rotated & subtly tapered architectural tiers)
      const tierCount = 9;
      const tierH = shaftH / tierCount;
      const tierW = Math.min(b.width, b.depth) * 0.94;
      for (let t = 0; t < tierCount; t++) {
        const frac = t / (tierCount - 1);
        const taper = 1 - frac * 0.16;
        const tier = new THREE.Mesh(unitBox, glassTowerMat);
        tier.scale.set(tierW * taper, tierH * 1.02, tierW * taper);
        tier.position.y = podiumH + (t + 0.5) * tierH;
        tier.rotation.y = frac * (Math.PI * 0.45); // Graceful 81-degree architectural twist
        tier.castShadow = true;
        tier.receiveShadow = true;
        bGroup.add(tier);

        if (t % 2 === 1) {
          const trim = new THREE.Mesh(unitBox, goldTrimMat);
          trim.scale.set(tierW * taper * 1.03, 0.32, tierW * taper * 1.03);
          trim.position.y = podiumH + (t + 1) * tierH;
          trim.rotation.y = tier.rotation.y;
          bGroup.add(trim);
        }
      }

      const crown = new THREE.Mesh(unitBox, lobbyMat);
      crown.scale.set(tierW * 0.78, 1.8, tierW * 0.78);
      crown.position.y = b.height + 0.9;
      crown.rotation.y = Math.PI * 0.45;
      bGroup.add(crown);

      const crownRim = new THREE.Mesh(unitBox, goldTrimMat);
      crownRim.scale.set(tierW * 0.82, 0.35, tierW * 0.82);
      crownRim.position.y = b.height + 1.85;
      crownRim.rotation.y = Math.PI * 0.45;
      bGroup.add(crownRim);
    } else if (b.style === 'tapered_spire') {
      // Luxury 3-tier tapered Marina Supertower with golden vertical ribs & soaring spire
      const tiers = [
        { hFrac: 0.48, wScale: 1.0 },
        { hFrac: 0.32, wScale: 0.76 },
        { hFrac: 0.2, wScale: 0.52 },
      ];
      let curY = podiumH;
      for (const tr of tiers) {
        const h = shaftH * tr.hFrac;
        const seg = new THREE.Mesh(unitBox, glassTowerMat);
        seg.scale.set(b.width * tr.wScale, h, b.depth * tr.wScale);
        seg.position.y = curY + h * 0.5;
        seg.castShadow = true;
        seg.receiveShadow = true;
        bGroup.add(seg);

        const collar = new THREE.Mesh(unitBox, goldTrimMat);
        collar.scale.set(b.width * tr.wScale * 1.03, 0.48, b.depth * tr.wScale * 1.03);
        collar.position.y = curY + h;
        bGroup.add(collar);
        curY += h;
      }

      const crownMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: b.accentHex,
          emissiveIntensity: 1.25,
          roughness: 0.18,
        })
      );
      crownMats.push(crownMat);
      const spireBase = new THREE.Mesh(unitBox, crownMat);
      spireBase.scale.set(b.width * 0.28, 3.2, b.depth * 0.28);
      spireBase.position.y = b.height + 1.6;
      bGroup.add(spireBase);

      const spireH = 20 + (b.height % 10);
      const spire = new THREE.Mesh(spireGeo, goldTrimMat);
      spire.scale.set(1.25, spireH, 1.25);
      spire.position.y = b.height + 3.0 + spireH * 0.5;
      bGroup.add(spire);
    } else {
      // Standard architectural shaft
      const shaft = new THREE.Mesh(unitBox, facadeMat);
      shaft.scale.set(b.width, shaftH, b.depth);
      shaft.position.y = podiumH + shaftH * 0.5;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      bGroup.add(shaft);

      if (b.height > 28) {
        const upperH = Math.min(12, b.height * 0.2);
        const upper = new THREE.Mesh(unitBox, facadeMat);
        upper.scale.set(b.width * 0.74, upperH, b.depth * 0.74);
        upper.position.y = b.height + upperH * 0.5;
        upper.castShadow = true;
        bGroup.add(upper);

        const crownMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: b.accentHex,
            emissive: b.accentHex,
            emissiveIntensity: 0.95,
            roughness: 0.2,
          })
        );
        crownMats.push(crownMat);
        const crown = new THREE.Mesh(unitBox, crownMat);
        crown.scale.set(b.width * 0.76, 0.58, b.depth * 0.76);
        crown.position.y = b.height + upperH + 0.28;
        bGroup.add(crown);

        if (b.hasSpire) {
          const spireH = 14 + (b.height % 10);
          const spire = new THREE.Mesh(spireGeo, darkSteelMat);
          spire.scale.set(1, spireH, 1);
          spire.position.y = b.height + upperH + spireH * 0.5;
          bGroup.add(spire);
        } else if (b.hasHelipad) {
          const pad = new THREE.Mesh(helipadGeo, concreteMat);
          pad.position.y = b.height + upperH + 0.5;
          bGroup.add(pad);
        }
      } else {
        const parapet = new THREE.Mesh(unitBox, concreteMat);
        parapet.scale.set(b.width * 1.02, 0.65, b.depth * 1.02);
        parapet.position.y = b.height + 0.32;
        bGroup.add(parapet);

        const hvac = new THREE.Mesh(unitBox, darkSteelMat);
        hvac.scale.set(b.width * 0.34, 2.2, b.depth * 0.34);
        hvac.position.set(b.width * 0.12, b.height + 1.1, -b.depth * 0.1);
        bGroup.add(hvac);
      }
    }

    group.add(bGroup);
  }

  // ============================================================================
  // 2. Palm Oasis Plaza Fountain (West Block x = -48, z = -45)
  // ============================================================================
  const parkGroup = new THREE.Group();
  parkGroup.position.set(-48, CITY_GROUND_Y, -45);
  const plazaRing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(11.5, 12.2, 0.45, 24)),
    concreteMat
  );
  plazaRing.position.y = 0.22;
  const fountainWaterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x14b8a6,
      roughness: 0.1,
      metalness: 0.16,
      clearcoat: 0.95,
      envMapIntensity: 1.45,
    })
  );
  const fountainPool = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(8.2, 8.2, 0.35, 24)),
    fountainWaterMat
  );
  fountainPool.position.y = 0.36;
  const sculpture = new THREE.Mesh(
    trackGeo(new THREE.TorusKnotGeometry(2.4, 0.52, 48, 10)),
    goldTrimMat
  );
  sculpture.position.y = 3.8;
  parkGroup.add(plazaRing, fountainPool, sculpture);
  group.add(parkGroup);

  // ============================================================================
  // 3. Turquoise Coastal Marina Bay, Seawall Promenade, Finger Piers & Luxury Yachts
  // ============================================================================
  const oceanMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e9aa7,
      emissive: 0x0a6c74,
      emissiveIntensity: 0.44,
      roughness: 0.28,
      metalness: 0.1,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.55,
    })
  );
  const oceanMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(460, 820)), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(CITY_SEAWALL_X + 218, CITY_WATER_Y, -15);
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);

  // Shallow turquoise coastal shimmer shelf hugging the seawall marina
  const shallowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.38,
    })
  );
  const shallowShelf = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(54, 580)), shallowMat);
  shallowShelf.rotation.x = -Math.PI / 2;
  shallowShelf.position.set(CITY_SEAWALL_X + 27, CITY_WATER_Y + 0.03, -15);
  group.add(shallowShelf);

  // Sandstone Seawall Promenade Barrier + Sleek Guardrail along x = 114.5
  const seawall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 3.2, 540)), concreteMat);
  seawall.position.set(CITY_SEAWALL_X, CITY_GROUND_Y - 1.1, -20);
  seawall.receiveShadow = true;
  const promenadeRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.95, 520)),
    goldTrimMat
  );
  promenadeRail.position.set(CITY_SEAWALL_X - 0.85, CITY_GROUND_Y + 0.5, -20);
  group.add(seawall, promenadeRail);

  // Marina Timber/Stone Finger Piers & Warm Amber Bollards (Instanced)
  const pierZList = [-195, -145, -95, -22, 36];
  const pierDeckGeo = trackGeo(new THREE.BoxGeometry(24, 0.55, 3.4));
  const pierDeckMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2a886, roughness: 0.78, metalness: 0.04 })
  );
  const pierInst = new THREE.InstancedMesh(pierDeckGeo, pierDeckMat, pierZList.length);
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 1.15, 8));
  const bollardGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xffb347,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  const bollardCount = pierZList.length * 2 + CITY_PROMENADE_BOLLARDS.length;
  const bollardInst = new THREE.InstancedMesh(bollardGeo, bollardGlowMat, bollardCount);
  const dummy = new THREE.Object3D();

  let bIdx = 0;
  for (let i = 0; i < pierZList.length; i++) {
    const pz = pierZList[i];
    dummy.position.set(CITY_SEAWALL_X + 12.5, CITY_WATER_Y + 0.45, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pierInst.setMatrixAt(i, dummy.matrix);

    for (const bx of [CITY_SEAWALL_X + 10, CITY_SEAWALL_X + 23]) {
      dummy.position.set(bx, CITY_WATER_Y + 1.15, pz + 1.3);
      dummy.updateMatrix();
      bollardInst.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  for (let i = 0; i < CITY_PROMENADE_BOLLARDS.length; i++) {
    const bl = CITY_PROMENADE_BOLLARDS[i];
    dummy.position.set(bl.x, CITY_GROUND_Y + 0.55, bl.z);
    dummy.updateMatrix();
    bollardInst.setMatrixAt(bIdx++, dummy.matrix);
  }
  pierInst.computeBoundingSphere();
  bollardInst.computeBoundingSphere();
  group.add(pierInst, bollardInst);

  // 7 Luxury White Motor Yachts moored along Metro Horizon Cove & cruising in the turquoise bay
  const yachtHullGeo = trackGeo(createYachtHullGeometry());
  const yachtWhiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.18,
      metalness: 0.12,
      clearcoat: 0.9,
      envMapIntensity: 1.35,
    })
  );
  const yachtGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.72,
    })
  );
  const yachtStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0c4a6e,
      roughness: 0.28,
      metalness: 0.42,
    })
  );
  const yachtCabinGeo = trackGeo(new THREE.BoxGeometry(3.2, 1.35, 7.8));
  const yachtBridgeGeo = trackGeo(new THREE.BoxGeometry(2.5, 1.05, 4.4));
  const yachtStripeGeo = trackGeo(new THREE.BoxGeometry(4.45, 0.28, 12.2));
  const yachtArchGeo = trackGeo(new THREE.TorusGeometry(1.15, 0.12, 6, 12, Math.PI));

  const yachtSpecs: { x: number; z: number; yaw: number; scale: number; phase: number }[] = [
    { x: 132, z: -187, yaw: Math.PI * 0.5, scale: 1.08, phase: 0.2 },
    { x: 136, z: -153, yaw: Math.PI * 0.5, scale: 1.18, phase: 1.4 },
    { x: 132, z: -137, yaw: -Math.PI * 0.5, scale: 0.96, phase: 2.3 },
    { x: 135, z: -87, yaw: Math.PI * 0.5, scale: 1.24, phase: 3.1 },
    { x: 132, z: -30, yaw: Math.PI * 0.5, scale: 1.05, phase: 4.0 },
    { x: 136, z: 28, yaw: Math.PI * 0.5, scale: 1.15, phase: 5.2 },
    { x: 155, z: -65, yaw: 0.22, scale: 1.38, phase: 2.7 },
    { x: 205, z: -120, yaw: -0.35, scale: 1.42, phase: 0.9 },
  ];

  const yachtNodes: { root: THREE.Group; phase: number }[] = [];
  for (const ys of yachtSpecs) {
    const yg = new THREE.Group();
    yg.position.set(ys.x, CITY_WATER_Y + 0.12, ys.z);
    yg.rotation.y = ys.yaw;
    yg.scale.setScalar(ys.scale);

    const hull = new THREE.Mesh(yachtHullGeo, yachtWhiteMat);
    const stripe = new THREE.Mesh(yachtStripeGeo, yachtStripeMat);
    stripe.position.set(0, 0.65, -0.4);
    const cabin = new THREE.Mesh(yachtCabinGeo, yachtGlassMat);
    cabin.position.set(0, 1.75, -0.6);
    const bridge = new THREE.Mesh(yachtBridgeGeo, yachtWhiteMat);
    bridge.position.set(0, 2.75, -0.9);
    const arch = new THREE.Mesh(yachtArchGeo, yachtWhiteMat);
    arch.position.set(0, 3.25, -1.6);

    yg.add(hull, stripe, cabin, bridge, arch);
    group.add(yg);
    yachtNodes.push({ root: yg, phase: ys.phase });
  }

  // Iconic Cable-Stayed Harbor Bridge spanning across Metro Horizon Bay (x = 174)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(174, CITY_WATER_Y, -40);
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12, 1.8, 440)), whiteBridgeMat);
  deck.position.y = 14;
  bridgeGroup.add(deck);

  for (const pz of [-95, 65]) {
    const pylonL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 74, 3.2)), whiteBridgeMat);
    pylonL.position.set(-5.2, 37, pz);
    const pylonR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 74, 3.2)), whiteBridgeMat);
    pylonR.position.set(5.2, 37, pz);
    const crossBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.5, 2.8, 3.2)), whiteBridgeMat);
    crossBeam.position.set(0, 57, pz);
    bridgeGroup.add(pylonL, pylonR, crossBeam);

    for (const dir of [-1, 1]) {
      for (let c = 1; c <= 4; c++) {
        const spanZ = c * 18;
        const dropY = 55 - c * 4.5 - 14;
        const cableLen = Math.hypot(spanZ, dropY);
        const cable = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.14, 0.14, cableLen, 5)),
          whiteBridgeMat
        );
        cable.position.set(0, 14 + dropY * 0.5, pz + dir * spanZ * 0.5);
        cable.rotation.x = dir * Math.atan2(spanZ, dropY);
        bridgeGroup.add(cable);
      }
    }
  }
  group.add(bridgeGroup);

  // ============================================================================
  // 4. Instanced City Streetscape: Warm Amber Streetlamps, Gantries & Feathery Palm Trees
  // ============================================================================
  const lampPositions = CITY_STREET_LAMPS;

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 7.6, 7));
  const armGeo = trackGeo(new THREE.BoxGeometry(2.1, 0.12, 0.16));
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.9, 0.16, 0.34));
  const lampGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: 0xffb84d,
      emissiveIntensity: 0.95,
      roughness: 0.15,
    })
  );

  const poleInst = new THREE.InstancedMesh(poleGeo, darkSteelMat, lampPositions.length);
  const armInst = new THREE.InstancedMesh(armGeo, darkSteelMat, lampPositions.length);
  const headInst = new THREE.InstancedMesh(lampHeadGeo, lampGlowMat, lampPositions.length);

  for (let i = 0; i < lampPositions.length; i++) {
    const lp = lampPositions[i];
    dummy.position.set(lp.x, CITY_GROUND_Y + 3.8, lp.z);
    dummy.rotation.set(0, lp.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    const armDir = lp.rotY === 0 ? 1 : -1;
    dummy.position.set(lp.x + armDir * 0.95, CITY_GROUND_Y + 7.55, lp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    armInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.x + armDir * 1.75, CITY_GROUND_Y + 7.42, lp.z);
    dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.computeBoundingSphere();
  armInst.computeBoundingSphere();
  headInst.computeBoundingSphere();
  group.add(poleInst, armInst, headInst);

  // Overhead Traffic Signal Gantries at key 4-way intersections
  const greenSignalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x22c55e,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    })
  );
  const gantrySpanGeo = trackGeo(new THREE.BoxGeometry(19.5, 0.34, 0.34));
  const gantryLegGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 6.8, 8));
  const signalBoxGeo = trackGeo(new THREE.BoxGeometry(0.45, 1.05, 0.36));
  const signalLensGeo = trackGeo(new THREE.CircleGeometry(0.14, 10));

  for (const ix of CITY_NS_AVENUES) {
    for (const iz of [-180, -90, 0, 90]) {
      const g = new THREE.Group();
      g.position.set(ix, CITY_GROUND_Y, iz - 11.2);
      const legL = new THREE.Mesh(gantryLegGeo, darkSteelMat);
      legL.position.set(-9.6, 3.4, 0);
      const legR = new THREE.Mesh(gantryLegGeo, darkSteelMat);
      legR.position.set(9.6, 3.4, 0);
      const beam = new THREE.Mesh(gantrySpanGeo, darkSteelMat);
      beam.position.set(0, 6.65, 0);
      g.add(legL, legR, beam);

      for (const sx of [-4.2, 4.2]) {
        const box = new THREE.Mesh(signalBoxGeo, darkSteelMat);
        box.position.set(sx, 6.1, 0.2);
        const lens = new THREE.Mesh(signalLensGeo, greenSignalMat);
        lens.position.set(sx, 5.82, 0.4);
        g.add(box, lens);
      }
      group.add(g);
    }
  }

  // Feathery Tropical Coastal Palm Trees along Boulevards, Seawall Promenade & Palm Oasis Plaza
  const palmPositions = CITY_PALM_TREES;

  const palmTrunkGeo = trackGeo(createPalmTrunkGeometry());
  const palmCrownGeo = trackGeo(createPalmCrownGeometry());
  const palmTrunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6e5138, roughness: 0.92, metalness: 0.02 })
  );
  const palmFrondMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f7d40,
      roughness: 0.68,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  const trunkInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmPositions.length);
  const crownInst = new THREE.InstancedMesh(palmCrownGeo, palmFrondMat, palmPositions.length);
  const tintColor = new THREE.Color();

  for (let i = 0; i < palmPositions.length; i++) {
    const tp = palmPositions[i];
    dummy.position.set(tp.x, CITY_GROUND_Y, tp.z);
    dummy.rotation.set(0, tp.rotY, 0);
    dummy.scale.set(tp.scale, tp.scale, tp.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    // Offset frond crown to match subtle curved top of palm trunk
    const crownLeanX = Math.cos(tp.rotY) * 0.55 * tp.scale;
    const crownLeanZ = -Math.sin(tp.rotY) * 0.55 * tp.scale;
    dummy.position.set(tp.x + crownLeanX, CITY_GROUND_Y + 6.0 * tp.scale, tp.z + crownLeanZ);
    dummy.rotation.set(0, tp.rotY + 0.3, 0);
    dummy.scale.set(tp.scale * 1.12, tp.scale, tp.scale * 1.12);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);

    tintColor.setHSL(0.31 + (seededRand(i * 4.7) - 0.5) * 0.06, 0.54, 0.34 + seededRand(i * 9.1) * 0.12);
    crownInst.setColorAt(i, tintColor);
  }
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  group.add(trunkInst, crownInst);

  const updateLighting: MetroCityWorldHandle['updateLighting'] = (
    nightFactor,
    sunsetFactor,
    elapsedSec
  ) => {
    const windowGlow = 0.28 + sunsetFactor * 0.62 + nightFactor * 1.35;
    glassTowerMat.emissiveIntensity = windowGlow;
    warmMidriseMat.emissiveIntensity = windowGlow * 0.85;
    techPodiumMat.emissiveIntensity = windowGlow * 0.96;
    lobbyMat.emissiveIntensity = 0.26 + sunsetFactor * 0.45 + nightFactor * 1.0;
    lampGlowMat.emissiveIntensity = 0.55 + sunsetFactor * 1.15 + nightFactor * 2.8;
    bollardGlowMat.emissiveIntensity = 0.75 + sunsetFactor * 1.15 + nightFactor * 2.2;
    for (let i = 0; i < crownMats.length; i++) {
      crownMats[i].emissiveIntensity = 0.7 + sunsetFactor * 0.9 + nightFactor * 2.1;
    }
    sculpture.rotation.y = elapsedSec * 0.32;

    // Gentle harbor wave heave & roll on moored luxury yachts
    for (let i = 0; i < yachtNodes.length; i++) {
      const yn = yachtNodes[i];
      yn.root.position.y = CITY_WATER_Y + 0.12 + Math.sin(elapsedSec * 1.45 + yn.phase) * 0.09;
      yn.root.rotation.z = Math.sin(elapsedSec * 1.15 + yn.phase * 1.3) * 0.024;
      yn.root.rotation.x = Math.cos(elapsedSec * 0.95 + yn.phase) * 0.015;
    }

    oceanMat.color.setHex(nightFactor > 0.55 ? 0x05253a : sunsetFactor > 0.28 ? 0x0e9aa7 : 0x0ea5b7);
    oceanMat.emissiveIntensity = nightFactor > 0.55 ? 0.14 : 0.44;
    shallowMat.opacity = nightFactor > 0.55 ? 0.1 : 0.36;
  };

  const dispose = () => {
    for (const g of disposables.geos) g.dispose();
    for (const m of disposables.mats) m.dispose();
    for (const t of disposables.texs) t.dispose();
  };

  return { group, updateLighting, dispose };
}
