import type { CheckpointInfo, LandmarkInfo, PlaygroundId, SurfaceType } from './types';
import {
  CITY_EW_STREETS,
  CITY_GROUND_Y,
  CITY_NS_AVENUES,
  CITY_SEAWALL_X,
  CITY_WATER_Y,
  buildCityBuildingObstacles,
} from './cityWorld';

export const WORLD_HALF_SIZE = 320;
export const PLAYABLE_RADIUS = 275;

export const GATE_PYLON_HALF_SPAN = 5.2;

export interface StaticObstacle {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  kind: 'boulder' | 'palm' | 'tent' | 'pillar' | 'tower' | 'gate_pylon';
}

let activePlayground: PlaygroundId = 'desert_oasis';

export function getActivePlayground(): PlaygroundId {
  return activePlayground;
}

export const LANDMARKS: LandmarkInfo[] = [
  { id: 'camp', name: 'Bedouin Base Camp', x: 0, z: 22, type: 'camp' },
  { id: 'big_red', name: 'Al Badayer Big Red Dune', x: -12, z: -115, type: 'dune' },
  { id: 'oasis', name: 'Al Qudra Oasis', x: 122, z: -48, type: 'oasis' },
  { id: 'canyon', name: 'Fossil Rock Canyon', x: -135, z: -55, type: 'canyon' },
  { id: 'tower', name: 'Noor Solar Tower', x: 96, z: 128, type: 'tower' },
  { id: 'highway', name: 'Sheikh Zayed Desert Hwy', x: 58, z: -12, type: 'highway' },
  { id: 'mountain_pass', name: 'Hajar Mountain Pass', x: -152, z: 114, type: 'mountain' },
  { id: 'summit_climb', name: 'Jebel Summit Climb', x: -182, z: 162, type: 'mountain' },
];

export const REPAIR_BAY = {
  x: 18,
  z: 22,
  radius: 10.5,
};

export const OASIS_CENTER = {
  x: 122,
  z: -48,
  radiusX: 34,
  radiusZ: 24,
  waterY: -1.4,
};

export const GLACIER_LAKE_CENTER = {
  x: 68,
  z: -48,
  radiusX: 72,
  radiusZ: 58,
  iceY: -1.2,
};

export const JEBEL_SUMMIT = {
  x: -182,
  z: 162,
  elevation: 40.0,
};

// Stratified UAE Desert Sandstone Mesa Formations (rendered AND solid-collided)
export const MESA_FORMATIONS: readonly [number, number, number, number, number][] = [
  // [x, z, radiusX, height, radiusZ] - placed outside driving lanes & checkpoints
  [-195, -95, 22, 16, 15],
  [-188, -18, 18, 13, 14],
  [-112, -145, 20, 14, 13],
  [182, -135, 19, 13, 14],
  [205, 45, 24, 16, 16],
  [-228, 172, 20, 15, 15],
  [34, 210, 26, 17, 15],
];

// Sweeping 2-lane paved Dubai Desert Highway (clear of spawn, Oasis, Solar Tower & all 8 gates)
export const HIGHWAY_SPLINE: readonly [number, number][] = [
  [-30, 210],
  [8, 165],
  [36, 108],
  [50, 48],
  [58, -12],
  [62, -78],
  [68, -142],
  [84, -208],
];

// Winding gravel Mountain Road climbing smoothly from SW dunes into the Hajar Mountain Pass
export const MOUNTAIN_ROAD_SPLINE: readonly [number, number, number][] = [
  [-34, 24, 3.0],
  [-66, 52, 5.4],
  [-98, 74, 8.6],
  [-126, 98, 12.2],
  [-152, 114, 15.6],
  [-172, 130, 18.8],
];

// Technical narrow rocky "Most Difficult Climb Road" with steep 22-28 deg switchbacks up to Jebel Peak
export const CLIMB_ROAD_WAYPOINTS: readonly [number, number, number][] = [
  [-172, 130, 18.8],
  [-202, 140, 23.6],
  [-208, 162, 28.4],
  [-182, 178, 32.8],
  [-164, 166, 36.2],
  [-178, 156, 38.6],
  [-182, 162, 40.0],
];

// Pure Highway Playground: central 4-lane expressway spine + sweeping banked outer ring
export const PURE_HWY_SPINE: readonly [number, number][] = [
  [0, 200],
  [0, 95],
  [0, 8],
  [0, -90],
  [0, -195],
];

export const PURE_HWY_LOOP: readonly [number, number][] = [
  [0, -195],
  [92, -182],
  [165, -122],
  [188, -10],
  [162, 112],
  [88, 182],
  [0, 200],
  [-92, 182],
  [-165, 112],
  [-188, -10],
  [-162, -122],
  [-88, -182],
  [0, -195],
];

// Mud & Highway Playground: S-curve asphalt highway flanked by deep mud flats
export const MUD_HWY_SPINE: readonly [number, number][] = [
  [-135, 210],
  [-72, 132],
  [-24, 58],
  [0, 8],
  [18, -58],
  [68, -135],
  [135, -210],
];

// Mountain Top Hill Climb Playground: steep continuous switchback mountain road to a 49m summit
export const HILL_CLIMB_SPLINE: readonly [number, number, number][] = [
  [0, 42, 3.2],
  [0, 8, 3.6],
  [-18, -32, 6.2],
  [44, -68, 11.4],
  [-58, -108, 17.8],
  [66, -142, 24.8],
  [-72, -172, 32.2],
  [36, -206, 40.2],
  [-26, -196, 46.2],
  [0, -162, 49.5],
];

// Glacier & Ice Mountain Playground: alpine pass + frozen glacier crossing loop
export const ICE_PASS_SPLINE: readonly [number, number, number][] = [
  [0, 48, 2.2],
  [0, 8, 2.2],
  [-14, -46, 2.2],
  [22, -92, -0.4],
  [78, -82, -1.0],
  [104, -22, -0.8],
  [54, 18, 0.8],
  [0, 8, 2.2],
];

export interface HighwayLampPlacement {
  x: number;
  z: number;
  yaw: number;
  side: number;
}

export function computeHighwayLampPlacements(pg: PlaygroundId): HighwayLampPlacement[] {
  const placements: HighwayLampPlacement[] = [];
  const addSplineLamps = (
    pts: readonly [number, number][],
    lateralOffset: number,
    fracs: number[]
  ) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const segDx = bx - ax;
      const segDz = bz - az;
      const segLen = Math.hypot(segDx, segDz) || 1;
      const rightX = -segDz / segLen;
      const rightZ = segDx / segLen;
      const roadYaw = Math.atan2(-segDx, -segDz);
      const side = i % 2 === 0 ? 1 : -1;
      for (const frac of fracs) {
        placements.push({
          x: ax + segDx * frac + rightX * side * lateralOffset,
          z: az + segDz * frac + rightZ * side * lateralOffset,
          yaw: roadYaw,
          side,
        });
      }
    }
  };

  if (pg === 'pure_highway') {
    addSplineLamps(PURE_HWY_SPINE, 11.4, [0.28, 0.78]);
    addSplineLamps(PURE_HWY_LOOP, 11.4, [0.35, 0.78]);
  } else if (pg === 'mud_highway') {
    addSplineLamps(MUD_HWY_SPINE, 9.2, [0.22, 0.72]);
  } else if (pg === 'desert_oasis') {
    addSplineLamps(HIGHWAY_SPLINE, 9.0, [0.22, 0.72]);
  }

  return placements;
}

export const INITIAL_CHECKPOINTS: Omit<CheckpointInfo, 'collected'>[] = [
  { id: 0, name: 'Desert Launch Gate', x: 0, z: -42, radius: 9.5 },
  { id: 1, name: 'Big Red Crest', x: -14, z: -118, radius: 10.5 },
  { id: 2, name: 'North Skyline Ridge', x: 42, z: -182, radius: 10.5 },
  { id: 3, name: 'Al Qudra Palms', x: 102, z: -76, radius: 10.0 },
  { id: 4, name: 'Oasis Shore Run', x: 158, z: -22, radius: 10.0 },
  { id: 5, name: 'Solar Park Sprint', x: 96, z: 98, radius: 10.5 },
  { id: 6, name: 'South Crescent Bowl', x: -58, z: 132, radius: 10.5 },
  { id: 7, name: 'Fossil Rock Arch', x: -132, z: -52, radius: 10.5 },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export interface SplineSample2D {
  dist: number;
  signedLateral: number;
  arcDist: number;
  normalizedT: number;
}

function samplePolyline2D(x: number, z: number, pts: readonly [number, number][]): SplineSample2D {
  let bestDist = Infinity;
  let bestSignedLat = 0;
  let bestArc = 0;
  let totalLen = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const segLen = Math.hypot(abx, abz) || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (segLen * segLen)));
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dx = x - px;
    const dz = z - pz;
    const d = Math.hypot(dx, dz);
    if (d < bestDist) {
      bestDist = d;
      // Right-hand perpendicular relative to segment forward (abx, abz)
      const rightX = -abz / segLen;
      const rightZ = abx / segLen;
      bestSignedLat = dx * rightX + dz * rightZ;
      bestArc = totalLen + segLen * t;
    }
    totalLen += segLen;
  }

  return {
    dist: bestDist,
    signedLateral: bestSignedLat,
    arcDist: bestArc,
    normalizedT: totalLen > 0 ? bestArc / totalLen : 0,
  };
}

function sampleElevatedPolyline(
  x: number,
  z: number,
  pts: readonly [number, number, number][]
): { dist: number; elevation: number; tNorm: number; arcDist: number } {
  let bestDist = Infinity;
  let bestElev = pts[0][2];
  let bestArc = 0;
  let totalLen = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az, ay] = pts[i];
    const [bx, bz, by] = pts[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const segLen = Math.hypot(abx, abz) || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (segLen * segLen)));
    const px = ax + abx * t;
    const pz = az + abz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestDist) {
      bestDist = d;
      const smoothT = t * t * (3 - 2 * t);
      bestElev = ay + (by - ay) * smoothT;
      bestArc = totalLen + segLen * t;
    }
    totalLen += segLen;
  }

  return {
    dist: bestDist,
    elevation: bestElev,
    tNorm: totalLen > 0 ? bestArc / totalLen : 0,
    arcDist: bestArc,
  };
}

export function sampleHighwayInfo(x: number, z: number): SplineSample2D {
  if (activePlayground === 'pure_highway') {
    const spine = samplePolyline2D(x, z, PURE_HWY_SPINE);
    const loop = samplePolyline2D(x, z, PURE_HWY_LOOP);
    return spine.dist <= loop.dist ? spine : loop;
  }
  if (activePlayground === 'mud_highway') {
    return samplePolyline2D(x, z, MUD_HWY_SPINE);
  }
  return samplePolyline2D(x, z, HIGHWAY_SPLINE);
}

export function distanceToHighway(x: number, z: number): number {
  return sampleHighwayInfo(x, z).dist;
}

export function distanceToMountainRoad(x: number, z: number): number {
  if (activePlayground === 'mountain_climb') {
    return sampleElevatedPolyline(x, z, HILL_CLIMB_SPLINE).dist;
  }
  if (activePlayground === 'ice_mountain') {
    return sampleElevatedPolyline(x, z, ICE_PASS_SPLINE).dist;
  }
  return sampleElevatedPolyline(x, z, MOUNTAIN_ROAD_SPLINE).dist;
}

export function distanceToClimbRoad(x: number, z: number): number {
  if (activePlayground === 'mountain_climb') {
    const s = sampleElevatedPolyline(x, z, HILL_CLIMB_SPLINE);
    return s.tNorm > 0.35 ? s.dist : 999;
  }
  return sampleElevatedPolyline(x, z, CLIMB_ROAD_WAYPOINTS).dist;
}

export interface PlaygroundRoadSample {
  hwyWeight: number;
  gravelWeight: number;
  climbWeight: number;
  hwyLat: number;
  hwyArc: number;
}

export function samplePlaygroundRoadInfo(x: number, z: number): PlaygroundRoadSample {
  if (activePlayground === 'pure_highway') {
    const hwy = sampleHighwayInfo(x, z);
    const hwyWeight = 1 - smoothstep(8.2, 10.6, hwy.dist);
    const gravelWeight =
      (1 - smoothstep(10.0, 14.5, hwy.dist)) * smoothstep(7.8, 10.2, hwy.dist);
    return {
      hwyWeight,
      gravelWeight,
      climbWeight: 0,
      hwyLat: hwy.signedLateral,
      hwyArc: hwy.arcDist,
    };
  }
  if (activePlayground === 'mud_highway') {
    const hwy = samplePolyline2D(x, z, MUD_HWY_SPINE);
    const hwyWeight = 1 - smoothstep(6.2, 8.2, hwy.dist);
    const gravelWeight =
      (1 - smoothstep(7.8, 11.4, hwy.dist)) * smoothstep(5.8, 8.0, hwy.dist);
    return {
      hwyWeight,
      gravelWeight,
      climbWeight: 0,
      hwyLat: hwy.signedLateral,
      hwyArc: hwy.arcDist,
    };
  }
  if (activePlayground === 'mountain_climb') {
    const climb = sampleElevatedPolyline(x, z, HILL_CLIMB_SPLINE);
    const gravelWeight = (1 - smoothstep(5.2, 8.8, climb.dist)) * (climb.tNorm <= 0.4 ? 1 : 0.45);
    const climbWeight = (1 - smoothstep(4.2, 7.6, climb.dist)) * (climb.tNorm > 0.4 ? 1 : 0.25);
    return {
      hwyWeight: 0,
      gravelWeight,
      climbWeight,
      hwyLat: 0,
      hwyArc: climb.arcDist,
    };
  }
  if (activePlayground === 'ice_mountain') {
    const iceRoad = sampleElevatedPolyline(x, z, ICE_PASS_SPLINE);
    const gravelWeight = 1 - smoothstep(5.4, 9.2, iceRoad.dist);
    return {
      hwyWeight: 0,
      gravelWeight,
      climbWeight: 0,
      hwyLat: 0,
      hwyArc: iceRoad.arcDist,
    };
  }
  // Default: desert_oasis
  const hwy = samplePolyline2D(x, z, HIGHWAY_SPLINE);
  const mtnRoad = sampleElevatedPolyline(x, z, MOUNTAIN_ROAD_SPLINE);
  const climbRoad = sampleElevatedPolyline(x, z, CLIMB_ROAD_WAYPOINTS);
  const hwyWeight = 1 - smoothstep(5.6, 7.4, hwy.dist);
  const mtnGravel = 1 - smoothstep(4.2, 8.2, mtnRoad.dist);
  const hwyShoulder = (1 - smoothstep(6.6, 10.6, hwy.dist)) * smoothstep(5.2, 7.2, hwy.dist);
  const climbWeight = 1 - smoothstep(3.8, 6.4, climbRoad.dist);
  return {
    hwyWeight,
    gravelWeight: Math.max(mtnGravel, hwyShoulder),
    climbWeight,
    hwyLat: hwy.signedLateral,
    hwyArc: hwy.arcDist,
  };
}

/**
 * Deterministic multi-playground heightfield:
 * - 'desert_oasis': Original Dubai dunes, Big Red, Oasis, Fossil Canyon, Hwy, Hajar & Jebel Climb
 * - 'pure_highway': High-speed 4-lane expressway loop & central spine over gentle undulating terrain
 * - 'mud_highway': Central highway spine flanked by sunken boggy mud pools & off-road berms
 * - 'mountain_climb': Alpine massif with dramatic 50m peaks & winding switchback hill-climb road
 * - 'ice_mountain': Snow-capped mountain peaks & wide flat frozen glacier lake basin
 */
export function terrainHeightAt(x: number, z: number): number {
  if (activePlayground === 'metro_city') {
    // Ridged coastal mountain noise for dramatic amphitheater & across-the-bay horizon peaks
    const ridgeA = 1 - Math.abs(Math.sin(x * 0.019 + z * 0.014));
    const ridgeB = 1 - Math.abs(Math.cos(x * 0.036 - z * 0.029));
    const crags = Math.sin(x * 0.078 + z * 0.064) * 2.8;
    const mountainProfile = 18 + ridgeA * ridgeA * 40 + ridgeB * 18 + crags;

    // Across-the-bay eastern coastal mountain headland rising out of the turquoise bay
    if (x > CITY_SEAWALL_X - 1.5) {
      const bayDrop = smoothstep(CITY_SEAWALL_X - 1.5, CITY_SEAWALL_X + 6.5, x);
      const seaFloor = CITY_GROUND_Y * (1 - bayDrop) + (CITY_WATER_Y - 1.8) * bayDrop;
      if (x > 246) {
        const farShore = smoothstep(246, 308, x);
        const bayPeak = 14 + ridgeA * 38 + ridgeB * 16 + crags;
        return seaFloor * (1 - farShore) + bayPeak * farShore;
      }
      return seaFloor;
    }

    // Mountain amphitheater rising cleanly outside downtown street & tower setbacks
    const westMask = x < -156 ? smoothstep(-156, -242, x) : 0;
    const northMask = z < -246 ? smoothstep(-246, -308, z) : 0;
    const southMask = z > 202 ? smoothstep(202, 272, z) : 0;
    const mtnMask = Math.max(westMask, northMask, southMask);
    if (mtnMask > 0.001) {
      const foothill = smoothstep(0, 0.35, mtnMask) * 6.5;
      const summitLift = mtnMask * mtnMask * mountainProfile;
      return CITY_GROUND_Y + foothill + summitLift;
    }
    return CITY_GROUND_Y;
  }

  if (activePlayground === 'pure_highway') {
    const rolling =
      2.2 +
      Math.sin(x * 0.018 + z * 0.014) * 1.6 +
      Math.cos(x * 0.031 - z * 0.025) * 0.9;
    let h = rolling;
    const hwy = sampleHighwayInfo(x, z);
    if (hwy.dist < 22) {
      const mask = 1 - smoothstep(9.2, 22, hwy.dist);
      const bankedTarget = 2.4 + Math.sin(z * 0.012) * 1.1;
      h = h * (1 - mask) + bankedTarget * mask;
    }
    const radial = Math.hypot(x, z);
    if (radial > PLAYABLE_RADIUS - 25) {
      const rim = smoothstep(PLAYABLE_RADIUS - 25, WORLD_HALF_SIZE, radial);
      h += rim * rim * 28;
    }
    return h;
  }

  if (activePlayground === 'mud_highway') {
    const basin =
      Math.sin(x * 0.025) * Math.cos(z * 0.023) * 2.1 +
      Math.sin(x * 0.065 + z * 0.052) * 0.85 +
      Math.cos(x * 0.14 - z * 0.11) * 0.24;
    let h = 0.65 + basin;
    // Deep muddy potholes & waterlogged channels on both sides of the spine
    const pitWave = Math.sin(x * 0.042 - z * 0.036);
    if (pitWave < -0.15) {
      h -= Math.min(1.4, (-pitWave - 0.15) * 1.65);
    }
    // Raised asphalt highway embankment passing cleanly through (0, 8)
    const spine = samplePolyline2D(x, z, MUD_HWY_SPINE);
    if (spine.dist < 16) {
      const mask = 1 - smoothstep(6.8, 16, spine.dist);
      const roadY = 2.35 + Math.sin(z * 0.014) * 0.65;
      h = h * (1 - mask) + roadY * mask;
    }
    const radial = Math.hypot(x, z);
    if (radial > PLAYABLE_RADIUS - 25) {
      const rim = smoothstep(PLAYABLE_RADIUS - 25, WORLD_HALF_SIZE, radial);
      h += rim * rim * 30;
    }
    return h;
  }

  if (activePlayground === 'mountain_climb') {
    const ridge1 = (1 - Math.abs(Math.sin(x * 0.021 + z * 0.015))) * 14.5;
    const ridge2 = (1 - Math.abs(Math.cos(x * 0.037 - z * 0.029))) * 6.8;
    const crags = Math.sin(x * 0.09 + z * 0.08) * 1.85;
    // Dramatic ascending elevation toward the north summit (-162 Z)
    const northSlope = smoothstep(70, -190, z) * 26.0;
    const eastPeak = (1 - smoothstep(14, 125, Math.hypot(x - 145, z + 95))) * 32.0;
    const westPeak = (1 - smoothstep(14, 130, Math.hypot(x + 150, z + 115))) * 35.0;
    let h = 2.5 + ridge1 + ridge2 + crags + northSlope + eastPeak + westPeak;

    // Flatten spawn apron at (0, 8) & Repair Bay (18, 22)
    const campBlend = smoothstep(14, 38, Math.hypot((x - 8) * 0.85, (z - 14) * 0.85));
    h = h * campBlend + 3.4 * (1 - campBlend);

    // Grade steep continuous winding hill-climb road right into the mountains
    const climb = sampleElevatedPolyline(x, z, HILL_CLIMB_SPLINE);
    if (climb.dist < 14.5) {
      const mask = 1 - smoothstep(5.4, 14.5, climb.dist);
      const rockStep = Math.sin(x * 0.72 + z * 0.68) * 0.09 * (climb.tNorm > 0.45 ? 1 : 0);
      h = h * (1 - mask) + (climb.elevation + rockStep) * mask;
    }

    const radial = Math.hypot(x, z);
    if (radial > PLAYABLE_RADIUS - 25) {
      const rim = smoothstep(PLAYABLE_RADIUS - 25, WORLD_HALF_SIZE, radial);
      h += rim * rim * 38;
    }
    return h;
  }

  if (activePlayground === 'ice_mountain') {
    const alpineRidge =
      (1 - Math.abs(Math.sin(x * 0.019 - z * 0.016))) * 12.5 +
      Math.cos(x * 0.042 + z * 0.036) * 4.2 +
      Math.sin(x * 0.11 - z * 0.09) * 0.9;
    const nwPeak = (1 - smoothstep(15, 135, Math.hypot(x + 165, z + 145))) * 38.0;
    const nePeak = (1 - smoothstep(15, 130, Math.hypot(x - 165, z + 160))) * 34.0;
    const swPeak = (1 - smoothstep(15, 125, Math.hypot(x + 175, z - 125))) * 30.0;
    let h = 2.0 + alpineRidge + nwPeak + nePeak + swPeak;

    // Flatten spawn apron at (0, 8)
    const campBlend = smoothstep(14, 38, Math.hypot((x - 6) * 0.85, (z - 12) * 0.85));
    h = h * campBlend + 2.2 * (1 - campBlend);

    // Carve broad flat frozen glacier lake basin
    const iceNorm = Math.hypot(
      (x - GLACIER_LAKE_CENTER.x) / GLACIER_LAKE_CENTER.radiusX,
      (z - GLACIER_LAKE_CENTER.z) / GLACIER_LAKE_CENTER.radiusZ
    );
    if (iceNorm < 1.5) {
      const basinMask = 1 - smoothstep(0.78, 1.5, iceNorm);
      h = h * (1 - basinMask) + GLACIER_LAKE_CENTER.iceY * basinMask;
    }

    // Grade snow/ice alpine loop connecting spawn and frozen glacier lake
    const icePass = sampleElevatedPolyline(x, z, ICE_PASS_SPLINE);
    if (icePass.dist < 13.5) {
      const mask = 1 - smoothstep(5.4, 13.5, icePass.dist);
      h = h * (1 - mask) + icePass.elevation * mask;
    }

    const radial = Math.hypot(x, z);
    if (radial > PLAYABLE_RADIUS - 25) {
      const rim = smoothstep(PLAYABLE_RADIUS - 25, WORLD_HALF_SIZE, radial);
      h += rim * rim * 36;
    }
    return h;
  }

  // Default: 'desert_oasis' (preserves original Dubai desert dunes + landmarks + tracks)
  const warpX = x + Math.sin(z * 0.015) * 18;
  const warpZ = z + Math.cos(x * 0.013) * 16;

  // Big Red signature megadune around (-12, -115)
  const distBigRed = Math.hypot((x + 12) * 0.9, (z + 115) * 1.15);
  const bigRedFactor = 1 - smoothstep(10, 78, distBigRed);
  const openDuneMask = smoothstep(14, 34, Math.hypot(x, z + 26));
  const ridgeMask = openDuneMask * (1 - bigRedFactor * 0.85);

  // Primary sweeping dunes + wind-sharpened barchan ridge silhouettes
  const phase1 = warpX * 0.022 + warpZ * 0.016;
  const wave1 = Math.sin(phase1) * 5.2 + Math.sin(phase1 * 2.0 - 0.55) * 0.48 * ridgeMask;
  const ridgeRaw = 1 - Math.abs(Math.sin(warpZ * 0.024 - warpX * 0.012));
  const ridge1 = Math.pow(ridgeRaw, 1.0 + 0.24 * ridgeMask) * 4.4;
  const wave2 = Math.cos(x * 0.047 - z * 0.039) * 1.95;
  const windCrest = (1 - Math.abs(Math.sin(warpX * 0.031 + warpZ * 0.027))) * 0.65 * ridgeMask;
  const microRipple = Math.sin(x * 0.14 + z * 0.09) * 0.22;

  let h = wave1 + ridge1 + wave2 + windCrest + microRipple + bigRedFactor * 21.0;

  // North Skyline vantage ridge around (42, -182)
  const distNorthRidge = Math.hypot(x - 42, z + 182);
  const northRidgeFactor = 1 - smoothstep(12, 65, distNorthRidge);
  h += northRidgeFactor * 9.5;

  // South Crescent Bowl dune jump around (-58, 132)
  const distSouthBowl = Math.hypot(x + 58, z - 132);
  const southFactor = 1 - smoothstep(15, 72, distSouthBowl);
  h += southFactor * 8.2;

  // Hajar Mountain Massif (South-West summit peak ~40m) + Twin West-South Ridge + North-West Granite Peak
  const dMainPeak = Math.hypot((x - JEBEL_SUMMIT.x) * 0.92, (z - JEBEL_SUMMIT.z) * 0.92);
  if (dMainPeak < 115) {
    const peakEnvelope = 1 - smoothstep(8, 115, dMainPeak);
    const crag =
      (1 - Math.abs(Math.sin(x * 0.055 + z * 0.042))) * 4.2 +
      Math.cos(x * 0.13 - z * 0.11) * 1.35;
    h += peakEnvelope * (34.5 + crag * 0.72);
  }
  const dSecPeak = Math.hypot(x + 225, z - 110);
  if (dSecPeak < 85) {
    const env2 = 1 - smoothstep(10, 85, dSecPeak);
    h += env2 * (26.0 + (1 - Math.abs(Math.sin(x * 0.07 - z * 0.05))) * 3.8);
  }
  const dNorthPeak = Math.hypot(x + 195, z + 175);
  if (dNorthPeak < 92) {
    const env3 = 1 - smoothstep(10, 92, dNorthPeak);
    h += env3 * (28.5 + (1 - Math.abs(Math.cos(x * 0.06 + z * 0.06))) * 4.2);
  }

  // Flatten Spawn & Bedouin Base Camp area around (4, 10)
  const distCamp = Math.hypot((x - 6) * 0.85, (z - 12) * 0.85);
  const campBlend = smoothstep(14, 42, distCamp);
  h = h * campBlend + 2.2 * (1 - campBlend);

  // Carve Al Qudra Oasis basin around (122, -48)
  const oasisNorm = Math.hypot(
    (x - OASIS_CENTER.x) / OASIS_CENTER.radiusX,
    (z - OASIS_CENTER.z) / OASIS_CENTER.radiusZ
  );
  if (oasisNorm < 1.85) {
    const basinFactor = 1 - smoothstep(0.55, 1.85, oasisNorm);
    const targetBasinY = oasisNorm < 0.88 ? -2.45 : -0.6;
    h = h * (1 - basinFactor) + targetBasinY * basinFactor;
  }

  // Fossil Rock Canyon rugged plateau & central pass around (-135, -55)
  const distCanyon = Math.hypot(x + 135, z + 55);
  if (distCanyon < 70) {
    const canyonInfluence = 1 - smoothstep(22, 70, distCanyon);
    const passDist = Math.abs((x + 135) * 0.65 - (z + 55) * 0.76);
    const canyonWall = smoothstep(11, 32, passDist) * 8.5;
    const rockyNoise = Math.sin(x * 0.16) * Math.cos(z * 0.17) * 0.9;
    h = h * (1 - canyonInfluence * 0.6) + (2.5 + canyonWall + rockyNoise) * canyonInfluence * 0.6;
  }

  // Solar Tower flat service pad around (96, 128)
  const distTower = Math.hypot(x - 96, z - 128);
  const towerBlend = smoothstep(16, 40, distTower);
  h = h * towerBlend + 3.0 * (1 - towerBlend);

  // Grade smooth banked Paved Desert Highway corridor
  const hwy = samplePolyline2D(x, z, HIGHWAY_SPLINE);
  if (hwy.dist < 17.5) {
    const hwyMask = 1 - smoothstep(6.8, 17.5, hwy.dist);
    const hwyTargetY = 2.1 + Math.sin(z * 0.015) * 1.15;
    h = h * (1 - hwyMask) + hwyTargetY * hwyMask;
  }

  // Grade winding gravel Mountain Pass Road into foothills
  const mtnRoad = sampleElevatedPolyline(x, z, MOUNTAIN_ROAD_SPLINE);
  if (mtnRoad.dist < 13.5) {
    const mtnMask = 1 - smoothstep(4.8, 13.5, mtnRoad.dist);
    h = h * (1 - mtnMask) + mtnRoad.elevation * mtnMask;
  }

  // Grade steep technical Rocky Climb Road ("Devil's Spine Summit Climb") with subtle crawler ledges
  const climbRoad = sampleElevatedPolyline(x, z, CLIMB_ROAD_WAYPOINTS);
  if (climbRoad.dist < 11.2) {
    const climbMask = 1 - smoothstep(3.9, 11.2, climbRoad.dist);
    const crawlerStep = Math.sin(x * 0.85 + z * 0.75) * 0.14;
    h = h * (1 - climbMask) + (climbRoad.elevation + crawlerStep) * climbMask;
  }

  // Natural megadune & cliff perimeter ring beyond PLAYABLE_RADIUS
  const radial = Math.hypot(x, z);
  if (radial > PLAYABLE_RADIUS - 25) {
    const rim = smoothstep(PLAYABLE_RADIUS - 25, WORLD_HALF_SIZE, radial);
    h += rim * rim * 34;
  }

  return h;
}

export function terrainNormalAt(x: number, z: number): { nx: number; ny: number; nz: number } {
  const eps = 0.65;
  const hL = terrainHeightAt(x - eps, z);
  const hR = terrainHeightAt(x + eps, z);
  const hD = terrainHeightAt(x, z - eps);
  const hU = terrainHeightAt(x, z + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}

// ============================================================================
// Precomputed 384x384 Bilinear Height & Normal Lookup Cache (~10x faster physics queries)
// ============================================================================
const CACHE_GRID = 384;
const CACHE_SPAN = WORLD_HALF_SIZE * 2;
const CACHE_CELL = CACHE_SPAN / CACHE_GRID;
let cachedHeights: Float32Array | null = null;
let cachedNormals: Float32Array | null = null;

function ensureTerrainCache(): void {
  if (cachedHeights && cachedNormals) return;
  const count = (CACHE_GRID + 1) * (CACHE_GRID + 1);
  const heights = new Float32Array(count);
  const normals = new Float32Array(count * 3);

  for (let gz = 0; gz <= CACHE_GRID; gz++) {
    const z = -WORLD_HALF_SIZE + gz * CACHE_CELL;
    for (let gx = 0; gx <= CACHE_GRID; gx++) {
      const x = -WORLD_HALF_SIZE + gx * CACHE_CELL;
      const idx = gz * (CACHE_GRID + 1) + gx;
      heights[idx] = terrainHeightAt(x, z);
    }
  }

  for (let gz = 0; gz <= CACHE_GRID; gz++) {
    const zPrev = Math.max(0, gz - 1);
    const zNext = Math.min(CACHE_GRID, gz + 1);
    const dzSpan = (zNext - zPrev) * CACHE_CELL;
    for (let gx = 0; gx <= CACHE_GRID; gx++) {
      const xPrev = Math.max(0, gx - 1);
      const xNext = Math.min(CACHE_GRID, gx + 1);
      const dxSpan = (xNext - xPrev) * CACHE_CELL;

      const hL = heights[gz * (CACHE_GRID + 1) + xPrev];
      const hR = heights[gz * (CACHE_GRID + 1) + xNext];
      const hD = heights[zPrev * (CACHE_GRID + 1) + gx];
      const hU = heights[zNext * (CACHE_GRID + 1) + gx];

      const nx = (hL - hR) / dxSpan;
      const ny = 1.0;
      const nz = (hD - hU) / dzSpan;
      const len = Math.hypot(nx, ny, nz) || 1;
      const nIdx = (gz * (CACHE_GRID + 1) + gx) * 3;
      normals[nIdx] = nx / len;
      normals[nIdx + 1] = ny / len;
      normals[nIdx + 2] = nz / len;
    }
  }

  cachedHeights = heights;
  cachedNormals = normals;
}

/**
 * Fast bilinear heightfield query backed by the deterministic analytical heightfield.
 */
export function terrainHeightFast(x: number, z: number): number {
  ensureTerrainCache();
  const heights = cachedHeights!;
  const fx = Math.max(0, Math.min(CACHE_GRID - 0.0001, (x + WORLD_HALF_SIZE) / CACHE_CELL));
  const fz = Math.max(0, Math.min(CACHE_GRID - 0.0001, (z + WORLD_HALF_SIZE) / CACHE_CELL));
  const gx = Math.floor(fx);
  const gz = Math.floor(fz);
  const tx = fx - gx;
  const tz = fz - gz;
  const row0 = gz * (CACHE_GRID + 1) + gx;
  const row1 = row0 + (CACHE_GRID + 1);

  const h00 = heights[row0];
  const h10 = heights[row0 + 1];
  const h01 = heights[row1];
  const h11 = heights[row1 + 1];

  const hx0 = h00 + (h10 - h00) * tx;
  const hx1 = h01 + (h11 - h01) * tx;
  return hx0 + (hx1 - hx0) * tz;
}

/**
 * Fast bilinear surface normal query backed by the deterministic heightfield.
 */
export function terrainNormalFast(x: number, z: number): { nx: number; ny: number; nz: number } {
  ensureTerrainCache();
  const normals = cachedNormals!;
  const fx = Math.max(0, Math.min(CACHE_GRID - 0.0001, (x + WORLD_HALF_SIZE) / CACHE_CELL));
  const fz = Math.max(0, Math.min(CACHE_GRID - 0.0001, (z + WORLD_HALF_SIZE) / CACHE_CELL));
  const gx = Math.floor(fx);
  const gz = Math.floor(fz);
  const tx = fx - gx;
  const tz = fz - gz;

  const i00 = (gz * (CACHE_GRID + 1) + gx) * 3;
  const i10 = i00 + 3;
  const i01 = i00 + (CACHE_GRID + 1) * 3;
  const i11 = i01 + 3;

  const w00 = (1 - tx) * (1 - tz);
  const w10 = tx * (1 - tz);
  const w01 = (1 - tx) * tz;
  const w11 = tx * tz;

  const nx = normals[i00] * w00 + normals[i10] * w10 + normals[i01] * w01 + normals[i11] * w11;
  const ny = normals[i00 + 1] * w00 + normals[i10 + 1] * w10 + normals[i01 + 1] * w01 + normals[i11 + 1] * w11;
  const nz = normals[i00 + 2] * w00 + normals[i10 + 2] * w10 + normals[i01 + 2] * w01 + normals[i11 + 2] * w11;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}

/**
 * True rally gate archway crossing detector:
 * Returns true ONLY if the SUV passes cleanly BETWEEN the left/right steel pylons
 * (±GATE_PYLON_HALF_SPAN), preventing players or AI from bypassing outside the gate posts.
 */
export function didCrossGateArchway(
  prevX: number,
  prevZ: number,
  curX: number,
  curZ: number,
  gateX: number,
  gateZ: number,
  halfSpan = GATE_PYLON_HALF_SPAN
): boolean {
  const effectiveSpan = halfSpan + 0.4;
  // Direct corridor capture if SUV center is right under the archway beam (0.65m beam depth)
  if (Math.abs(curX - gateX) <= effectiveSpan && Math.abs(curZ - gateZ) <= 0.65) {
    return true;
  }
  // Continuous segment intersection against z = gateZ plane (handles high-speed frames)
  const dPrev = prevZ - gateZ;
  const dCur = curZ - gateZ;
  if ((dPrev <= 0 && dCur >= 0) || (dPrev >= 0 && dCur <= 0)) {
    const denom = curZ - prevZ;
    const t = Math.abs(denom) > 0.0001 ? (gateZ - prevZ) / denom : 0.5;
    if (t >= 0 && t <= 1) {
      const crossX = prevX + (curX - prevX) * t;
      if (Math.abs(crossX - gateX) <= effectiveSpan) {
        return true;
      }
    }
  }
  return false;
}

export function distanceToDesertTrack(x: number, z: number): number {
  const waypoints: [number, number][] = [
    [0, 12],
    [0, -42],
    [-12, -100],
    [45, -105],
    [95, -72],
    [155, -20],
    [102, 85],
    [20, 62],
    [0, 12],
  ];
  let best = Infinity;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [ax, az] = waypoints[i];
    const [bx, bz] = waypoints[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq));
    const px = ax + abx * t;
    const pz = az + abz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) best = d;
  }
  return best;
}

export interface TerrainRaycastHit {
  hit: boolean;
  distance: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  surface: SurfaceType;
}

/**
 * True 3D per-wheel ground raycast against the desert heightfield.
 * Marches along the suspension strut vector (ox,oy,oz) + t*(dx,dy,dz) and uses
 * bisection refinement to locate the exact terrain intersection within <1mm.
 */
export function raycastTerrain(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  sinkage = 0
): TerrainRaycastHit {
  // Reject rays pointing upward (e.g. vehicle inverted on roof)
  if (dy > -0.08) {
    const ex = ox + dx * maxDist;
    const ey = oy + dy * maxDist;
    const ez = oz + dz * maxDist;
    return {
      hit: false,
      distance: maxDist,
      x: ex,
      y: ey,
      z: ez,
      nx: 0,
      ny: 1,
      nz: 0,
      surface: surfaceTypeAt(ex, ez),
    };
  }

  const hStart = terrainHeightFast(ox, oz) - sinkage;
  if (oy <= hStart) {
    // Hardpoint already at or below terrain surface (extreme bottom-out)
    const norm = terrainNormalFast(ox, oz);
    return {
      hit: true,
      distance: 0,
      x: ox,
      y: hStart,
      z: oz,
      nx: norm.nx,
      ny: norm.ny,
      nz: norm.nz,
      surface: surfaceTypeAt(ox, oz),
    };
  }

  const steps = 8;
  const stepDist = maxDist / steps;
  let prevT = 0;
  let found = false;
  let hitT = maxDist;

  for (let s = 1; s <= steps; s++) {
    const t = s * stepDist;
    const rx = ox + dx * t;
    const ry = oy + dy * t;
    const rz = oz + dz * t;
    const gh = terrainHeightFast(rx, rz) - sinkage;
    if (ry <= gh) {
      // Bisection refinement between prevT and t (6 iterations -> ~0.3mm precision)
      let lo = prevT;
      let hi = t;
      for (let b = 0; b < 6; b++) {
        const mid = (lo + hi) * 0.5;
        const mx = ox + dx * mid;
        const my = oy + dy * mid;
        const mz = oz + dz * mid;
        if (my <= terrainHeightFast(mx, mz) - sinkage) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      hitT = hi;
      found = true;
      break;
    }
    prevT = t;
  }

  if (!found) {
    const ex = ox + dx * maxDist;
    const ey = oy + dy * maxDist;
    const ez = oz + dz * maxDist;
    return {
      hit: false,
      distance: maxDist,
      x: ex,
      y: ey,
      z: ez,
      nx: 0,
      ny: 1,
      nz: 0,
      surface: surfaceTypeAt(ex, ez),
    };
  }

  const hx = ox + dx * hitT;
  const hz = oz + dz * hitT;
  const hy = terrainHeightFast(hx, hz) - sinkage;
  const norm = terrainNormalFast(hx, hz);
  return {
    hit: true,
    distance: hitT,
    x: hx,
    y: hy,
    z: hz,
    nx: norm.nx,
    ny: norm.ny,
    nz: norm.nz,
    surface: surfaceTypeAt(hx, hz),
  };
}

export function surfaceTypeAt(x: number, z: number): SurfaceType {
  if (activePlayground === 'metro_city') {
    if (x > CITY_SEAWALL_X) return 'wet_sand';
    let minNs = Infinity;
    for (let i = 0; i < CITY_NS_AVENUES.length; i++) {
      const d = Math.abs(x - CITY_NS_AVENUES[i]);
      if (d < minNs) minNs = d;
    }
    let minEw = Infinity;
    for (let i = 0; i < CITY_EW_STREETS.length; i++) {
      const d = Math.abs(z - CITY_EW_STREETS[i]);
      if (d < minEw) minEw = d;
    }
    const nsHalf = Math.abs(x) < 20 ? 9.6 : 8.6;
    const onStreet =
      (minNs <= nsHalf && z >= -240 && z <= 185) ||
      (minEw <= 8.6 && x >= -114 && x <= 112);
    if (onStreet) return 'asphalt';
    // Sidewalks & concrete plazas have high paved traction, Central Park lawn is compacted earth
    const inPark = x > -78 && x < -18 && z > -74 && z < -16;
    if (inPark || x < -120) return 'compacted_sand';
    return 'asphalt';
  }

  const h = terrainHeightFast(x, z);

  if (activePlayground === 'pure_highway') {
    const hwyDist = distanceToHighway(x, z);
    if (hwyDist <= 9.2) return 'asphalt';
    if (hwyDist <= 13.5) return 'gravel';
    return h > 6.5 ? 'rock' : 'compacted_sand';
  }

  if (activePlayground === 'mud_highway') {
    const hwyDist = distanceToHighway(x, z);
    if (hwyDist <= 6.8) return 'asphalt';
    if (hwyDist <= 10.2) return 'gravel';
    const pitWave = Math.sin(x * 0.042 - z * 0.036);
    if (h < 1.35 || pitWave < 0.1) return 'mud';
    return h > 3.2 ? 'gravel' : 'mud';
  }

  if (activePlayground === 'mountain_climb') {
    const mtnRoad = sampleElevatedPolyline(x, z, HILL_CLIMB_SPLINE);
    if (mtnRoad.dist <= 5.4) {
      return mtnRoad.tNorm > 0.4 ? 'rock' : 'gravel';
    }
    return h > 9.5 ? 'rock' : 'gravel';
  }

  if (activePlayground === 'ice_mountain') {
    const iceNorm = Math.hypot(
      (x - GLACIER_LAKE_CENTER.x) / GLACIER_LAKE_CENTER.radiusX,
      (z - GLACIER_LAKE_CENTER.z) / GLACIER_LAKE_CENTER.radiusZ
    );
    if (iceNorm < 1.05 && h <= GLACIER_LAKE_CENTER.iceY + 0.55) {
      return 'ice';
    }
    const iceRoad = sampleElevatedPolyline(x, z, ICE_PASS_SPLINE);
    if (iceRoad.dist <= 5.4) {
      return iceNorm < 1.15 ? 'ice' : 'snow';
    }
    return h > 22.0 ? 'rock' : 'snow';
  }

  const hwyDist = distanceToHighway(x, z);
  if (hwyDist <= 6.35) {
    return 'asphalt';
  }
  if (hwyDist <= 9.6) {
    return 'gravel';
  }

  const climbDist = distanceToClimbRoad(x, z);
  if (climbDist <= 4.8) {
    return 'rock';
  }

  const mtnRoadDist = distanceToMountainRoad(x, z);
  if (mtnRoadDist <= 5.2) {
    return 'gravel';
  }

  const dSummit = Math.hypot(x - JEBEL_SUMMIT.x, z - JEBEL_SUMMIT.z);
  const dNorthPeak = Math.hypot(x + 195, z + 175);
  if ((dSummit < 85 || dNorthPeak < 75) && h > 16.5) {
    return 'rock';
  }

  const oasisNorm = Math.hypot(
    (x - OASIS_CENTER.x) / OASIS_CENTER.radiusX,
    (z - OASIS_CENTER.z) / OASIS_CENTER.radiusZ
  );
  if (oasisNorm < 1.18 && h <= OASIS_CENTER.waterY + 0.65) {
    return 'wet_sand';
  }

  const distCanyon = Math.hypot(x + 135, z + 55);
  if (distCanyon < 44) {
    return 'rock';
  }
  if (distCanyon < 72) {
    return 'gravel';
  }

  const distTower = Math.hypot(x - 96, z - 128);
  if (distTower < 34) {
    return 'gravel';
  }

  const distCamp = Math.hypot(x - 8, z - 16);
  const trackDist = distanceToDesertTrack(x, z);
  if (distCamp < 26 || trackDist < 7.5) {
    return 'compacted_sand';
  }
  if (trackDist < 12.0) {
    return 'gravel';
  }

  return 'soft_sand';
}

export function isInRepairZone(x: number, z: number): boolean {
  return Math.hypot(x - REPAIR_BAY.x, z - REPAIR_BAY.z) <= REPAIR_BAY.radius;
}

const CITY_LANDMARKS: { name: string; x: number; z: number }[] = [
  { name: 'Metro Horizon Blvd', x: 0, z: 0 },
  { name: 'Metro Horizon Tower District', x: 0, z: -150 },
  { name: 'Palm Oasis Plaza', x: -48, z: -45 },
  { name: 'Marina Yacht Harbor', x: 118, z: -45 },
  { name: 'Marina Bay Cable Bridge', x: 112, z: 60 },
  { name: 'Crest Foothills Ave', x: -96, z: 45 },
  { name: 'Coastal Boulevard South', x: 0, z: 115 },
];

export function findNearestLandmarkName(x: number, z: number): string {
  if (activePlayground === 'metro_city') {
    let best = CITY_LANDMARKS[0];
    let bestDist = Infinity;
    for (const lm of CITY_LANDMARKS) {
      const d = Math.hypot(x - lm.x, z - lm.z);
      if (d < bestDist) {
        bestDist = d;
        best = lm;
      }
    }
    return best.name;
  }
  let nearest = LANDMARKS[0];
  let bestDist = Infinity;
  for (const lm of LANDMARKS) {
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < bestDist) {
      bestDist = d;
      nearest = lm;
    }
  }
  if (bestDist < 95) return nearest.name;
  return 'Al Badayer Red Dunes';
}

/**
 * Deterministic static obstacle colliders shared 1-to-1 between 3D world rendering and rigid-body stone collision physics.
 * Includes visible trailside sandstone rocks right ahead in the desert vista (clear of spawn line) + rock crawl boulders + canyon outcrops.
 */
export function buildStaticObstacles(): StaticObstacle[] {
  if (activePlayground === 'metro_city') {
    return buildCityBuildingObstacles();
  }
  const obstacles: StaticObstacle[] = [];

  // 1. Visible Near-Trail Desert Sandstone Stones & Outcrops (clear of direct spawn path x=0, z=8..-42, immediately encounterable!)
  const nearTrailStones: [number, number, number, number][] = [
    [-14, -14, 2.3, 2.2],
    [15, -18, 2.6, 2.5],
    [-16, -34, 2.8, 3.0],
    [16, -38, 2.2, 2.0],
    [-22, -56, 3.1, 3.4],
    [14, -62, 2.5, 2.6],
    [-26, -82, 3.4, 3.8],
    [22, -88, 2.9, 3.1],
    [-34, -22, 3.2, 3.6],
    [32, -16, 2.8, 2.9],
    [28, -54, 3.3, 3.5],
    [-28, 4, 2.7, 2.8],
    [34, 14, 3.0, 3.2],
    [8, -74, 2.0, 1.9], // Rock hazard right on the dune flank past Gate 1
    [-18, -96, 2.4, 2.3],
    [19, -112, 3.0, 3.3],
  ];
  nearTrailStones.forEach(([x, z, radius, height], idx) => {
    obstacles.push({ id: `trail_stone_${idx}`, x, z, radius, height, kind: 'boulder' });
  });

  // 2. Fossil Rock Canyon boulders & arch pillars
  const canyonRocks: [number, number, number, number][] = [
    [-148, -68, 4.4, 7.5],
    [-118, -36, 4.6, 8.2],
    [-156, -42, 3.8, 6.0],
    [-116, -72, 3.6, 5.4],
    [-162, -74, 5.2, 8.8],
    [-104, -50, 3.2, 4.5],
    [-142, -24, 3.4, 5.0],
    [-124, -84, 3.9, 6.2],
    [-128, -62, 2.4, 2.4],
    [-136, -42, 2.3, 2.2],
    // Archway twin pillars framing checkpoint #7 at (-132, -52)
    [-144, -52, 3.1, 10.0],
    [-120, -52, 3.1, 10.0],
  ];
  canyonRocks.forEach(([x, z, radius, height], idx) => {
    obstacles.push({ id: `canyon_rock_${idx}`, x, z, radius, height, kind: 'boulder' });
  });

  // 3. Open Desert Sandstone Boulders across dunes & oasis approach
  const desertBoulders: [number, number, number, number][] = [
    [-48, -58, 3.1, 3.8],
    [54, -46, 2.9, 3.4],
    [-76, 48, 3.5, 4.4],
    [66, 46, 3.1, 3.8],
    [-38, -162, 3.8, 5.2],
    [138, 62, 3.4, 4.2],
    [-98, 106, 3.8, 5.0],
    [16, 146, 3.1, 4.0],
    [176, -86, 4.0, 5.6],
    [-168, 42, 3.9, 5.2],
    [68, -92, 3.0, 3.5],
    [-64, -124, 3.2, 3.9],
    [32, -148, 2.9, 3.2],
    [-82, -16, 3.1, 3.6],
    [82, 12, 2.8, 3.1],
    [-44, 86, 3.2, 3.8],
    [52, 108, 3.4, 4.1],
  ];
  desertBoulders.forEach(([x, z, radius, height], idx) => {
    obstacles.push({ id: `desert_boulder_${idx}`, x, z, radius, height, kind: 'boulder' });
  });

  // 4. Oasis perimeter palm trunks
  const palmCount = 26;
  for (let i = 0; i < palmCount; i++) {
    const angle = (i / palmCount) * Math.PI * 2 + 0.15;
    if (angle > 2.5 && angle < 3.6) continue;
    const ring = i % 2 === 0 ? 1.16 : 1.38;
    const px = OASIS_CENTER.x + Math.cos(angle) * OASIS_CENTER.radiusX * ring;
    const pz = OASIS_CENTER.z + Math.sin(angle) * OASIS_CENTER.radiusZ * ring;
    obstacles.push({ id: `oasis_palm_${i}`, x: px, z: pz, radius: 0.72, height: 8.5, kind: 'palm' });
  }

  // 5. Bedouin Camp majlis tents
  obstacles.push({ id: 'camp_tent_1', x: -16, z: 24, radius: 4.5, height: 4.2, kind: 'tent' });
  obstacles.push({ id: 'camp_tent_2', x: -24, z: 10, radius: 4.0, height: 3.8, kind: 'tent' });

  // 6. Noor Solar Tower central receiver column
  obstacles.push({ id: 'solar_tower', x: 96, z: 128, radius: 4.2, height: 36, kind: 'tower' });

  // 7. Solid Steel Gate Pylons on BOTH sides of all 8 rally checkpoint gates (center remains cleanly driveable!)
  INITIAL_CHECKPOINTS.forEach((cp) => {
    obstacles.push({
      id: `gate_${cp.id}_pylon_left`,
      x: cp.x - GATE_PYLON_HALF_SPAN,
      z: cp.z,
      radius: 0.62,
      height: 5.6,
      kind: 'gate_pylon',
    });
    obstacles.push({
      id: `gate_${cp.id}_pylon_right`,
      x: cp.x + GATE_PYLON_HALF_SPAN,
      z: cp.z,
      radius: 0.62,
      height: 5.6,
      kind: 'gate_pylon',
    });
  });

  // 8. Bedouin Camp Repair Bay Steel Archway Pillars (center drive-through remains wide open)
  obstacles.push({
    id: 'repair_bay_pillar_left',
    x: REPAIR_BAY.x - 4.6,
    z: REPAIR_BAY.z,
    radius: 0.45,
    height: 5.4,
    kind: 'pillar',
  });
  obstacles.push({
    id: 'repair_bay_pillar_right',
    x: REPAIR_BAY.x + 4.6,
    z: REPAIR_BAY.z,
    radius: 0.45,
    height: 5.4,
    kind: 'pillar',
  });

  // 9. Hajar Mountain & Summit Climb Rock-Outcrop Framing (strictly clear of road centerlines)
  const mountainRocks: [number, number, number, number][] = [
    [-162, 146, 3.2, 4.8],
    [-195, 126, 3.4, 5.2],
    [-218, 150, 3.8, 6.0],
    [-194, 188, 3.6, 5.8],
    [-156, 174, 3.1, 4.5],
    [-186, -158, 4.2, 6.8],
    [-204, -182, 4.5, 7.2],
  ];
  mountainRocks.forEach(([x, z, radius, height], idx) => {
    obstacles.push({ id: `mountain_rock_${idx}`, x, z, radius, height, kind: 'boulder' });
  });

  // 10. Stratified Sandstone Mesa Formations (only in Dubai Desert playground; prevents driving through mesas)
  if (activePlayground === 'desert_oasis') {
    MESA_FORMATIONS.forEach(([mx, mz, rx, h, rz], idx) => {
      obstacles.push({
        id: `mesa_${idx}`,
        x: mx,
        z: mz,
        radius: Math.min(rx, rz) * 0.82,
        height: h,
        kind: 'boulder',
      });
    });
  }

  // 11. Solid Highway Solar Streetlamp Poles across Pure Highway, Mud & Highway, and Dubai Desert Hwy
  const hwyLamps = computeHighwayLampPlacements(activePlayground);
  hwyLamps.forEach((lp, idx) => {
    obstacles.push({
      id: `hwy_lamp_${activePlayground}_${idx}`,
      x: lp.x,
      z: lp.z,
      radius: 0.38,
      height: 7.6,
      kind: 'pillar',
    });
  });

  // Ensure no boulder overlaps the active playground road corridors or spawn area
  return obstacles.filter((obs) => {
    if (activePlayground !== 'desert_oasis') {
      if (obs.kind === 'palm' || obs.kind === 'tent' || obs.kind === 'tower') {
        return false;
      }
      if (obs.kind === 'boulder') {
        // Keep spawn area, highway spine/loop, hill-climb road, and ice road completely clear
        if (Math.hypot(obs.x, obs.z - 8) < 18 + obs.radius) return false;
        if (
          (activePlayground === 'pure_highway' || activePlayground === 'mud_highway') &&
          distanceToHighway(obs.x, obs.z) <= 13.5 + obs.radius
        ) {
          return false;
        }
        if (
          (activePlayground === 'mountain_climb' || activePlayground === 'ice_mountain') &&
          distanceToMountainRoad(obs.x, obs.z) <= 10.5 + obs.radius
        ) {
          return false;
        }
        // Keep only non-mesa obstacles in alternate playgrounds so mesas don't float out of context
        if (obs.id.startsWith('mesa_')) return false;
      }
      return true;
    }

    if (obs.kind !== 'boulder') return true;
    return (
      distanceToHighway(obs.x, obs.z) > 9.5 + obs.radius &&
      distanceToMountainRoad(obs.x, obs.z) > 7.5 + obs.radius &&
      distanceToClimbRoad(obs.x, obs.z) > 6.2 + obs.radius
    );
  });
}

export const STATIC_OBSTACLES: StaticObstacle[] = buildStaticObstacles();

export function setActivePlayground(id: PlaygroundId): boolean {
  if (activePlayground === id) return false;
  activePlayground = id;
  cachedHeights = null;
  cachedNormals = null;
  const nextObs = buildStaticObstacles();
  STATIC_OBSTACLES.splice(0, STATIC_OBSTACLES.length, ...nextObs);
  return true;
}

export interface PlaygroundGatePoint {
  id: number;
  name: string;
  x: number;
  z: number;
  radius: number;
  isArchway?: boolean;
}

const PLAYGROUND_FREE_ROAM_GATES: Record<Exclude<PlaygroundId, 'desert_oasis'>, PlaygroundGatePoint[]> = {
  metro_city: [
    { id: 0, name: 'Bayfront Palm Walk', x: 96, z: -45, radius: 11.5 },
    { id: 1, name: 'Yacht Harbor Corner', x: 96, z: -178, radius: 12.0 },
    { id: 2, name: 'Skyline Plaza North', x: 0, z: -178, radius: 12.0 },
    { id: 3, name: 'Metro Horizon Straight', x: 0, z: -76, radius: 11.5 },
    { id: 4, name: 'Palm Park Chicane', x: -96, z: -88, radius: 12.0 },
    { id: 5, name: 'Crest Foothills Blvd', x: -96, z: 90, radius: 12.0 },
    { id: 6, name: 'South Harbor Crossing', x: 0, z: 90, radius: 11.5 },
    { id: 7, name: 'Marina Bay Turn', x: 96, z: 90, radius: 12.0 },
  ],
  pure_highway: [
    { id: 0, name: 'Expressway Straight', x: 0, z: -68, radius: 11.5 },
    { id: 1, name: 'North Interchange', x: 0, z: -182, radius: 12.0 },
    { id: 2, name: 'East Banked Sweeper', x: 148, z: -126, radius: 12.5 },
    { id: 3, name: 'Outer East Straight', x: 184, z: 18, radius: 12.5 },
    { id: 4, name: 'South Boulevard', x: 102, z: 174, radius: 12.5 },
    { id: 5, name: 'West Loop Apex', x: -92, z: 182, radius: 12.5 },
    { id: 6, name: 'West Highway Run', x: -186, z: -10, radius: 12.5 },
    { id: 7, name: 'Northwest Return Ramp', x: -96, z: -172, radius: 12.0 },
  ],
  mud_highway: [
    { id: 0, name: 'Highway Sprint', x: 18, z: -58, radius: 11.5 },
    { id: 1, name: 'North Bog Exit', x: 68, z: -135, radius: 12.0 },
    { id: 2, name: 'Northeast Overpass', x: 125, z: -185, radius: 12.5 },
    { id: 3, name: 'West Mud Crossing', x: -42, z: -110, radius: 12.5 },
    { id: 4, name: 'Deep Mire Basin', x: -98, z: 22, radius: 12.5 },
    { id: 5, name: 'South Highway Join', x: -72, z: 132, radius: 12.0 },
    { id: 6, name: 'East Flooded Flats', x: 72, z: 92, radius: 12.5 },
    { id: 7, name: 'Home Tarmac Entry', x: 24, z: 34, radius: 11.5 },
  ],
  mountain_climb: [
    { id: 0, name: 'Base Trailhead', x: -18, z: -32, radius: 11.5 },
    { id: 1, name: 'Lower Switchback', x: 44, z: -68, radius: 12.0 },
    { id: 2, name: 'Granite Hairpin', x: -58, z: -108, radius: 12.0 },
    { id: 3, name: 'Mid-Ridge Ascent', x: 66, z: -142, radius: 12.0 },
    { id: 4, name: 'Highland Shelf', x: -72, z: -172, radius: 12.5 },
    { id: 5, name: 'Upper Alpine Pass', x: 36, z: -206, radius: 12.5 },
    { id: 6, name: 'Final Summit Ridge', x: -26, z: -196, radius: 12.5 },
    { id: 7, name: 'Peak 49m Beacon', x: 0, z: -162, radius: 13.0 },
  ],
  ice_mountain: [
    { id: 0, name: 'Snowbound Gate', x: -14, z: -46, radius: 11.5 },
    { id: 1, name: 'North Glacier Entry', x: 22, z: -92, radius: 12.0 },
    { id: 2, name: 'Mirror Ice Sheet', x: 78, z: -82, radius: 12.5 },
    { id: 3, name: 'East Glacier Apex', x: 104, z: -22, radius: 12.5 },
    { id: 4, name: 'Frozen Shore', x: 54, z: 18, radius: 12.0 },
    { id: 5, name: 'Powder Bowl Run', x: -44, z: 62, radius: 12.5 },
    { id: 6, name: 'West Pine Ridge', x: -92, z: -16, radius: 12.5 },
    { id: 7, name: 'Base Camp Approach', x: -36, z: 28, radius: 12.0 },
  ],
};

export function getPlaygroundFreeRoamGates(id: PlaygroundId): PlaygroundGatePoint[] | null {
  if (id === 'desert_oasis') return null;
  return PLAYGROUND_FREE_ROAM_GATES[id];
}
