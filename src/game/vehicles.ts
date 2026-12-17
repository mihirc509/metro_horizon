import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  VEHICLE_SPECS,
  type DamageState,
  type DrivetrainMode,
  type TurnSignalMode,
  type VehicleId,
  type VehiclePhysicsState,
  type VehiclePoseSnapshot,
  type WheelFinishId,
  type WheelStyleId,
} from './types';
import {
  buildCustomWheelUnit,
  disposeSharedWheelTextures,
  type CustomWheelUnit,
} from './vehicleWheels';
import { buildExtraVehicleModel, isExtraVehicleId } from './vehicleModelsExtra';
import {
  buildLandCruiser300GrSportModel,
  buildNissanPatrolV8Model,
  disposeSharedSignatureTextures,
} from './vehicleModelsSignature';

export interface VehicleCabinTelemetry {
  turnSignal?: TurnSignalMode;
  indicatorBlinkOn?: boolean;
  wipersActive?: boolean;
  wiperAngle?: number;
  hornActive?: boolean;
  headlightsOn?: boolean;
  isCockpitView?: boolean;
  fuelPct?: number;
  drivetrain?: DrivetrainMode;
  timeOfDayHours?: number;
  nextGateArrowDeg?: number;
}

export interface CockpitDisplayHandle {
  update: (
    state: VehiclePhysicsState,
    cabin: VehicleCabinTelemetry,
    elapsedSec: number
  ) => void;
  dispose: () => void;
}

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paintMaterial: THREE.MeshPhysicalMaterial;
  basePaintColor: THREE.Color;
  basePaintRoughness: number;
  baseClearcoat: number;
  lowerTrimMaterial: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  frontBumper: THREE.Object3D;
  rearBumper: THREE.Object3D;
  hoodPanel: THREE.Object3D;
  frontBumperRestPos: THREE.Vector3;
  rearBumperRestPos: THREE.Vector3;
  hoodRestPos: THREE.Vector3;
  steeringWheel: THREE.Object3D;
  driverHead: THREE.Object3D | null;
  driverTorsoGroup: THREE.Object3D | null;
  driverSteeringHands: THREE.Object3D | null;
  wiperPivots: THREE.Object3D[];
  cockpitDisplay: CockpitDisplayHandle | null;
  headlightMeshes: THREE.Mesh[];
  leftHeadlightMat: THREE.MeshStandardMaterial;
  rightHeadlightMat: THREE.MeshStandardMaterial;
  taillightMeshes: THREE.Mesh[];
  brakeLightMeshes: THREE.Mesh[];
  reverseLightMeshes: THREE.Mesh[];
  leftIndicatorMat: THREE.MeshStandardMaterial;
  rightIndicatorMat: THREE.MeshStandardMaterial;
  headlightBeams: [THREE.SpotLight, THREE.SpotLight];
  headlightTargets: [THREE.Object3D, THREE.Object3D];
  windshieldCrackMat: THREE.MeshBasicMaterial | null;
  dentOverlayMats: {
    front: THREE.MeshStandardMaterial;
    rear: THREE.MeshStandardMaterial;
    left: THREE.MeshStandardMaterial;
    right: THREE.MeshStandardMaterial;
    hood: THREE.MeshStandardMaterial;
  };
  wheelAssemblies: CustomWheelUnit[];
  wheelStyle: WheelStyleId;
  wheelFinish: WheelFinishId;
  whipFlag?: THREE.Object3D;
  contactShadow: THREE.Mesh;
  dispose: () => void;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedPlateTex: THREE.CanvasTexture | null = null;
let sharedWindshieldCrackTex: THREE.CanvasTexture | null = null;
let sharedScratchDentTex: THREE.CanvasTexture | null = null;

export function disposeSharedVehicleTextures(): void {
  sharedShadowTex?.dispose();
  sharedPlateTex?.dispose();
  sharedWindshieldCrackTex?.dispose();
  sharedScratchDentTex?.dispose();
  sharedShadowTex = null;
  sharedPlateTex = null;
  sharedWindshieldCrackTex = null;
  sharedScratchDentTex = null;
  disposeSharedWheelTextures();
  disposeSharedSignatureTextures();
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, 'rgba(14, 8, 3, 0.78)');
  grad.addColorStop(0.62, 'rgba(14, 8, 3, 0.36)');
  grad.addColorStop(1, 'rgba(14, 8, 3, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLicensePlateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5f2eb';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(10, 10, 58, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HRZ', 39, 33);
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 30px monospace';
  ctx.fillText('2026', 162, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWindshieldCrackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);

  const drawSpiderweb = (cx: number, cy: number, radius: number, spokes: number) => {
    // Frosted impact core
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius * 0.24);
    grad.addColorStop(0, 'rgba(248, 252, 255, 0.92)');
    grad.addColorStop(0.5, 'rgba(215, 232, 248, 0.45)');
    grad.addColorStop(1, 'rgba(215, 232, 248, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // Jagged radial stress cracks
    for (let i = 0; i < spokes; i++) {
      const baseAngle = (i / spokes) * Math.PI * 2 + Math.sin(i * 3.1) * 0.16;
      const len = radius * (0.45 + ((i * 37) % 10) * 0.065);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(240, 248, 255, 0.9)' : 'rgba(180, 206, 230, 0.72)';
      ctx.lineWidth = i % 3 === 0 ? 2.1 : 1.25;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      let x = cx;
      let y = cy;
      const segs = 5;
      for (let s = 1; s <= segs; s++) {
        const jitter = Math.sin(i * 5.7 + s * 2.9) * 0.18;
        const r = (len / segs) * s;
        x = cx + Math.cos(baseAngle + jitter) * r;
        y = cy + Math.sin(baseAngle + jitter) * r;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Concentric shatter rings
    ctx.strokeStyle = 'rgba(232, 244, 255, 0.65)';
    ctx.lineWidth = 1.2;
    for (const frac of [0.16, 0.34, 0.56]) {
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a = (i / spokes) * Math.PI * 2;
        const r = radius * frac * (0.86 + Math.sin(i * 4.3 + frac * 10) * 0.16);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  };

  drawSpiderweb(175, 138, 128, 16);
  drawSpiderweb(358, 108, 86, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createScratchDentTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Dark crumpled dent shading pockets
  const dents: [number, number, number, number][] = [
    [72, 62, 54, 28],
    [168, 54, 62, 32],
    [122, 84, 44, 22],
  ];
  for (const [dx, dy, rx, ry] of dents) {
    const grad = ctx.createRadialGradient(dx, dy, 4, dx, dy, rx);
    grad.addColorStop(0, 'rgba(18, 14, 12, 0.72)');
    grad.addColorStop(0.55, 'rgba(42, 32, 24, 0.38)');
    grad.addColorStop(1, 'rgba(42, 32, 24, 0)');
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Bare-metal impact scrapes & fine diagonal paint scratches
  for (let i = 0; i < 34; i++) {
    const sx = 16 + ((i * 53) % 210);
    const sy = 18 + ((i * 29) % 88);
    const len = 24 + ((i * 19) % 58);
    const ang = -0.32 + Math.sin(i * 2.1) * 0.28;
    ctx.strokeStyle =
      i % 3 === 0
        ? 'rgba(210, 216, 224, 0.85)'
        : i % 3 === 1
          ? 'rgba(24, 22, 20, 0.72)'
          : 'rgba(164, 122, 76, 0.55)';
    ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mergeStaticGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    if (!ng.getAttribute('normal')) ng.computeVertexNormals();
    if (ng.getAttribute('uv')) ng.deleteAttribute('uv');
    g.dispose();
    return ng;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    throw new Error('Failed to merge static geometries');
  }
  return merged;
}

/**
 * Creates a side-profile 2D shape for the lower chassis body with curved wheel-arch cutouts.
 * Shape +X maps to -Z (vehicle forward) after rotateY(+Math.PI / 2), so +X is Front and -X is Rear.
 */
interface LowerBodyShapeConfig {
  rearX: number;
  frontX: number;
  sillY: number;
  beltY: number;
  hoodFrontY: number;
  noseTipY: number;
  rearAxleX: number;
  frontAxleX: number;
  archRadius: number;
  archCenterY: number;
  hoodStartX: number;
}

function createLowerBodyShape(cfg: LowerBodyShapeConfig): THREE.Shape {
  const {
    rearX,
    frontX,
    sillY,
    beltY,
    hoodFrontY,
    noseTipY,
    rearAxleX,
    frontAxleX,
    archRadius,
    archCenterY,
    hoodStartX,
  } = cfg;

  const s = new THREE.Shape();
  s.moveTo(rearX, sillY + 0.14);
  s.lineTo(rearAxleX - archRadius, sillY + 0.04);
  // Rear wheel arch cutout
  s.absarc(rearAxleX, archCenterY, archRadius, Math.PI * 0.96, Math.PI * 0.04, true);
  s.lineTo(frontAxleX - archRadius, sillY);
  // Front wheel arch cutout
  s.absarc(frontAxleX, archCenterY, archRadius, Math.PI * 0.96, Math.PI * 0.04, true);
  // Front bumper chin & nose
  s.lineTo(frontX - 0.08, sillY + 0.08);
  s.lineTo(frontX, noseTipY);
  s.quadraticCurveTo(frontX - 0.04, hoodFrontY, frontX - 0.24, hoodFrontY);
  s.lineTo(hoodStartX, beltY);
  s.lineTo(rearX + 0.06, beltY);
  s.quadraticCurveTo(rearX, beltY, rearX, beltY - 0.08);
  s.closePath();
  return s;
}

function extrudeSideProfile(
  shape: THREE.Shape,
  width: number,
  bevelThickness = 0.06,
  bevelSize = 0.045,
  bevelSegments = 3
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 14,
  });
  geo.translate(0, 0, -width * 0.5);
  // rotateY(+PI/2) maps shape +X -> -Z (front) and shape -X -> +Z (rear)
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a TRUE HOLLOW LOWER CHASSIS BODY:
 * - Sculpted left & right beveled body flanks (leaving the cabin cavity completely open!)
 * - Solid painted front engine-bay bulkhead & rear tailgate wall
 * - Dark underbody floor pan & 4 inner wheel-well liners (zero daylight gaps underneath!)
 */
function buildHollowLowerBody(
  cfg: LowerBodyShapeConfig,
  totalWidth: number,
  bevelThickness: number,
  bevelSize: number,
  paintMat: THREE.Material,
  darkMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const g = new THREE.Group();
  const shape = createLowerBodyShape(cfg);
  const flankDepth = 0.14;
  const flankBevelT = Math.min(bevelThickness + 0.018, 0.058);
  const flankGeo = trackGeo(extrudeSideProfile(shape, flankDepth, flankBevelT, bevelSize + 0.008, 4));
  const halfOuter = totalWidth * 0.5;
  const flankCenterX = halfOuter - flankDepth * 0.5;

  for (const side of [-1, 1]) {
    const flank = new THREE.Mesh(flankGeo, paintMat);
    flank.position.x = side * flankCenterX;
    flank.castShadow = true;
    flank.receiveShadow = true;
    g.add(flank);
  }

  // Sculpted 2026 aerodynamic lower rocker side-skirts + upper door shoulder crease between wheel arches
  const skirtSpan = Math.max(0.6, cfg.frontAxleX - cfg.rearAxleX - cfg.archRadius * 1.92);
  const skirtMidZ = -((cfg.frontAxleX + cfg.rearAxleX) * 0.5);
  const skirtBladeGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.095, skirtSpan));
  const creaseGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.048, skirtSpan + 0.28));
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtBladeGeo, darkMat);
    skirt.position.set(side * (halfOuter + 0.02), cfg.sillY + 0.035, skirtMidZ);
    skirt.castShadow = true;
    g.add(skirt);

    const crease = new THREE.Mesh(creaseGeo, paintMat);
    crease.position.set(side * (halfOuter + 0.012), cfg.beltY - 0.14, skirtMidZ);
    g.add(crease);
  }

  const innerWidth = Math.max(0.4, totalWidth - flankDepth * 2 - 0.04);

  // Front engine bay / radiator bulkhead (z from -frontX to -hoodStartX)
  const frontZMin = -cfg.frontX + 0.05;
  const frontZMax = -cfg.hoodStartX + 0.02;
  const engineLen = Math.max(0.22, frontZMax - frontZMin);
  const engineH = Math.max(0.25, cfg.hoodFrontY - cfg.sillY - 0.08);
  const engineBay = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(innerWidth + 0.08, engineH, engineLen)),
    paintMat
  );
  engineBay.position.set(0, cfg.sillY + 0.08 + engineH * 0.5, (frontZMin + frontZMax) * 0.5);
  engineBay.castShadow = true;
  engineBay.receiveShadow = true;
  g.add(engineBay);

  // Rear tailgate bulkhead (at z = -rearX)
  const rearBulkH = Math.max(0.3, cfg.beltY - cfg.sillY - 0.1);
  const rearBulk = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(innerWidth + 0.12, rearBulkH, 0.18)),
    paintMat
  );
  rearBulk.position.set(0, cfg.sillY + 0.1 + rearBulkH * 0.5, -cfg.rearX - 0.1);
  rearBulk.castShadow = true;
  rearBulk.receiveShadow = true;
  g.add(rearBulk);

  // Dark underbody floor pan closing the bottom of the cabin cleanly
  const floorLen = cfg.frontX - cfg.rearX - 0.36;
  const floorMidZ = -(cfg.frontX + cfg.rearX) * 0.5;
  const floorPan = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(innerWidth + 0.12, 0.09, floorLen)),
    darkMat
  );
  floorPan.position.set(0, cfg.sillY + 0.055, floorMidZ);
  g.add(floorPan);

  // Dark inner wheel-well liners behind all 4 wheel arches so no daylight shines through arches
  const wellH = Math.min(cfg.beltY - cfg.sillY - 0.14, cfg.archRadius * 0.96);
  const wellGeo = trackGeo(new THREE.BoxGeometry(0.34, wellH, cfg.archRadius * 1.76));
  for (const side of [-1, 1]) {
    for (const axleX of [cfg.rearAxleX, cfg.frontAxleX]) {
      const liner = new THREE.Mesh(wellGeo, darkMat);
      liner.position.set(
        side * (halfOuter - 0.24),
        cfg.archCenterY + wellH * 0.52,
        -axleX
      );
      g.add(liner);
    }
  }

  return g;
}

/**
 * Creates a single outward-facing 4-corner quad geometry (CCW winding v0 -> v1 -> v2 -> v3)
 * so sloped trapezoidal windshields and side windows sit 100% flush inside cabin pillars.
 */
function makeGlassQuadGeo(
  v0: THREE.Vector3,
  v1: THREE.Vector3,
  v2: THREE.Vector3,
  v3: THREE.Vector3
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    v0.x, v0.y, v0.z,
    v1.x, v1.y, v1.z,
    v2.x, v2.y, v2.z,
    v0.x, v0.y, v0.z,
    v2.x, v2.y, v2.z,
    v3.x, v3.y, v3.z,
  ]);
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    1, 1,
    0, 0,
    1, 1,
    0, 1,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

interface HollowCabinConfig {
  frontBaseZ: number; // Windshield bottom Z (negative = front)
  frontRoofZ: number; // Windshield top Z
  rearBaseZ: number; // Rear glass bottom Z (positive = rear)
  rearRoofZ: number; // Rear glass top Z
  beltY: number;
  roofY: number;
  baseWidth: number;
  roofWidth: number;
  pillarZList: number[]; // Intermediate B/C/D pillar Z positions
  roofMat: THREE.Material;
  pillarMat: THREE.Material;
  glassMat: THREE.Material;
  interiorTrimMat: THREE.Material;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
}

/**
 * Builds a TRUE HOLLOW GLASSHOUSE (sculpted A/B/C/D pillars + beveled roof + headliner + transparent
 * tinted physical glass panes) so the interior is visible from outside AND First-Person Cockpit Camera
 * has a 100% unobstructed view through the windshield!
 */
function buildHollowCabin(cfg: HollowCabinConfig): THREE.Group {
  const g = new THREE.Group();
  const {
    frontBaseZ,
    frontRoofZ,
    rearBaseZ,
    rearRoofZ,
    beltY,
    roofY,
    baseWidth,
    roofWidth,
    pillarZList,
    roofMat,
    pillarMat,
    glassMat,
    interiorTrimMat,
    trackGeo,
  } = cfg;

  const h = roofY - beltY;
  const roofLen = rearRoofZ - frontRoofZ;
  const roofCenterZ = (frontRoofZ + rearRoofZ) * 0.5;
  const halfBaseW = baseWidth * 0.5;
  const halfRoofW = roofWidth * 0.5;

  // Sculpted beveled roof cap
  const roofShape = new THREE.Shape();
  const rw = halfRoofW - 0.04;
  const rl = roofLen * 0.5 - 0.04;
  roofShape.moveTo(-rw, -rl);
  roofShape.lineTo(rw, -rl);
  roofShape.lineTo(rw, rl);
  roofShape.lineTo(-rw, rl);
  roofShape.closePath();

  const roofGeo = trackGeo(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.038,
      bevelSize: 0.048,
      bevelSegments: 3,
    })
  );
  roofGeo.rotateX(Math.PI / 2);
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.position.set(0, roofY + 0.03, roofCenterZ);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  g.add(roofMesh);

  // 2026 Panoramic Glass Moonroof Panel + Sculpted Aerodynamic Rear Roof Spoiler + Shark-Fin Antenna
  if (roofLen > 0.9) {
    const moonroof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(roofWidth * 0.72, 0.022, roofLen * 0.62)),
      pillarMat
    );
    moonroof.position.set(0, roofY + 0.052, roofCenterZ - roofLen * 0.04);
    g.add(moonroof);

    // Sleek sculpted aerodynamic rear roof wing spoiler
    const spoilerWing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(roofWidth * 0.96, 0.052, 0.24)),
      roofMat
    );
    spoilerWing.position.set(0, roofY + 0.015, rearRoofZ + 0.11);
    spoilerWing.rotation.x = 0.14;
    spoilerWing.castShadow = true;
    g.add(spoilerWing);

    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.045, 0.095, 0.26)),
        pillarMat
      );
      endplate.position.set(side * (halfRoofW - 0.025), roofY - 0.01, rearRoofZ + 0.11);
      g.add(endplate);
    }

    // Shark-fin roof antenna
    const fin = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.048, 0.16, 4)),
      pillarMat
    );
    fin.scale.set(0.55, 1.0, 2.2);
    fin.rotation.x = -0.35;
    fin.position.set(0, roofY + 0.105, rearRoofZ - 0.28);
    g.add(fin);
  }

  // Dark headliner underside + front/rear roof headers
  const headliner = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roofWidth - 0.1, 0.03, roofLen - 0.08)),
    interiorTrimMat
  );
  headliner.position.set(0, roofY - 0.045, roofCenterZ);
  g.add(headliner);

  const frontHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roofWidth - 0.04, 0.07, 0.08)),
    pillarMat
  );
  frontHeader.position.set(0, roofY - 0.02, frontRoofZ + 0.02);
  g.add(frontHeader);

  const rearHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roofWidth - 0.04, 0.07, 0.08)),
    pillarMat
  );
  rearHeader.position.set(0, roofY - 0.02, rearRoofZ - 0.02);
  g.add(rearHeader);

  // Helper to place a structural pillar connecting bottom point -> top point
  const addPillar = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    thicknessX: number,
    thicknessZ: number,
    mat: THREE.Material
  ) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(thicknessX, len + 0.04, thicknessZ)),
      mat
    );
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    g.add(mesh);
  };

  for (const side of [-1, 1]) {
    // A-pillar (front windshield frame)
    addPillar(
      new THREE.Vector3(side * (halfBaseW - 0.05), beltY, frontBaseZ),
      new THREE.Vector3(side * (halfRoofW - 0.05), roofY - 0.02, frontRoofZ),
      0.082,
      0.095,
      pillarMat
    );
    // Rearmost D/C pillar
    addPillar(
      new THREE.Vector3(side * (halfBaseW - 0.05), beltY, rearBaseZ),
      new THREE.Vector3(side * (halfRoofW - 0.05), roofY - 0.02, rearRoofZ),
      0.095,
      0.13,
      pillarMat
    );
    // Intermediate structural B/C/window pillars
    for (const pz of pillarZList) {
      addPillar(
        new THREE.Vector3(side * (halfBaseW - 0.045), beltY, pz),
        new THREE.Vector3(side * (halfRoofW - 0.045), roofY - 0.02, pz),
        0.075,
        0.1,
        pillarMat
      );
    }

    // Upper cant rail along side roofline
    const cantRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.075, roofLen + 0.06)),
      pillarMat
    );
    cantRail.position.set(side * (halfRoofW - 0.04), roofY - 0.02, roofCenterZ);
    g.add(cantRail);

    // Lower beltline window sill molding
    const sillLen = rearBaseZ - frontBaseZ;
    const sillMidZ = (frontBaseZ + rearBaseZ) * 0.5;
    const beltMolding = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, 0.045, sillLen)),
      interiorTrimMat
    );
    beltMolding.position.set(side * (halfBaseW - 0.03), beltY + 0.01, sillMidZ);
    g.add(beltMolding);

    // Exact Trapezoidal Side Glass Pane matching A-to-D pillar slope (zero overhang!)
    const pBL = new THREE.Vector3(side * (halfBaseW - 0.036), beltY + 0.015, frontBaseZ + 0.03);
    const pBR = new THREE.Vector3(side * (halfBaseW - 0.036), beltY + 0.015, rearBaseZ - 0.03);
    const pTR = new THREE.Vector3(side * (halfRoofW - 0.036), roofY - 0.025, rearRoofZ - 0.03);
    const pTL = new THREE.Vector3(side * (halfRoofW - 0.036), roofY - 0.025, frontRoofZ + 0.03);
    const sideGlassGeo = trackGeo(
      side > 0 ? makeGlassQuadGeo(pBR, pBL, pTL, pTR) : makeGlassQuadGeo(pBL, pBR, pTR, pTL)
    );
    g.add(new THREE.Mesh(sideGlassGeo, glassMat));
  }

  // Exact Trapezoidal Front Windshield Pane (outward normal -Z -> glossy outside, clear from Cockpit!)
  const wsBL = new THREE.Vector3(-(halfBaseW - 0.045), beltY + 0.015, frontBaseZ + 0.008);
  const wsBR = new THREE.Vector3(halfBaseW - 0.045, beltY + 0.015, frontBaseZ + 0.008);
  const wsTR = new THREE.Vector3(halfRoofW - 0.045, roofY - 0.025, frontRoofZ + 0.008);
  const wsTL = new THREE.Vector3(-(halfRoofW - 0.045), roofY - 0.025, frontRoofZ + 0.008);
  const wsGeo = trackGeo(makeGlassQuadGeo(wsBR, wsBL, wsTL, wsTR));
  g.add(new THREE.Mesh(wsGeo, glassMat));

  // Flush spiderweb crack overlay on the exact windshield plane (visible from exterior & cockpit!)
  if (!sharedWindshieldCrackTex) sharedWindshieldCrackTex = createWindshieldCrackTexture();
  const crackMat = new THREE.MeshBasicMaterial({
    map: sharedWindshieldCrackTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });
  const crackMesh = new THREE.Mesh(wsGeo, crackMat);
  crackMesh.name = 'Windshield_Crack_Overlay';
  crackMesh.visible = false;
  g.add(crackMesh);

  // Exact Trapezoidal Rear Window Pane (outward normal +Z)
  const rwBL = new THREE.Vector3(-(halfBaseW - 0.045), beltY + 0.015, rearBaseZ - 0.008);
  const rwBR = new THREE.Vector3(halfBaseW - 0.045, beltY + 0.015, rearBaseZ - 0.008);
  const rwTR = new THREE.Vector3(halfRoofW - 0.045, roofY - 0.025, rearRoofZ - 0.008);
  const rwTL = new THREE.Vector3(-(halfRoofW - 0.045), roofY - 0.025, rearRoofZ - 0.008);
  g.add(new THREE.Mesh(trackGeo(makeGlassQuadGeo(rwBL, rwBR, rwTR, rwTL)), glassMat));

  // Twin Articulated Windshield Wipers mounted flush along bottom windshield cowl slope
  const slopeDy = Math.max(0.18, roofY - beltY - 0.04);
  const slopeDz = frontRoofZ - frontBaseZ;
  const slopeTiltX = Math.atan2(slopeDz, slopeDy); // tilts wiper arms back along windshield glass
  const bladeLen = Math.min(0.62, Math.max(0.38, halfBaseW * 0.62));
  const armMat = pillarMat;
  for (const wx of [-halfBaseW * 0.44, halfBaseW * 0.08]) {
    const cowlMount = new THREE.Group();
    cowlMount.position.set(wx, beltY + 0.035, frontBaseZ - 0.02);
    cowlMount.rotation.x = -slopeTiltX;

    const pivot = new THREE.Group();
    pivot.name = 'Wiper_Arm_Pivot';
    pivot.rotation.z = -1.25; // Rest tucked nearly horizontal along bottom cowl

    const stem = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.024, bladeLen * 0.56, 0.022)),
      armMat
    );
    stem.position.set(0, bladeLen * 0.28, 0);
    const blade = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, bladeLen * 0.66, 0.028)),
      interiorTrimMat
    );
    blade.position.set(0.045, bladeLen * 0.68, 0.006);
    blade.rotation.z = -0.18;

    pivot.add(stem, blade);
    cowlMount.add(pivot);
    g.add(cowlMount);
  }

  return g;
}

interface CockpitConfig {
  layout: 'suv' | 'bus' | 'truck';
  cabinWidth: number;
  floorY: number;
  dashY: number; // Top of dashboard cowl
  dashZ: number; // Front edge of dash near windshield base
  driverX: number; // Left-hand drive X coordinate
  seatZ: number; // Driver seat cushion Z (must be behind cockpitPos Z!)
  roofY: number;
  accentHex: number;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
}

function drawDynamicClusterCanvas(
  ctx: CanvasRenderingContext2D,
  speedKmh: number,
  rpm: number,
  gear: number,
  fuelPct: number,
  tempC: number,
  drivetrain: DrivetrainMode,
  centerDiffLocked: boolean,
  turnSignal: TurnSignalMode,
  blinkOn: boolean,
  wipersActive: boolean,
  lightsOn: boolean,
  hornActive: boolean
): void {
  ctx.fillStyle = '#080c12';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 152);

  const drawGauge = (
    cx: number,
    cy: number,
    r: number,
    frac: number,
    accent: string,
    label: string,
    valStr: string
  ) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 10;
    ctx.stroke();

    const clamped = Math.max(0.02, Math.min(1, frac));
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * (0.75 + clamped * 1.5));
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(valStr, cx, cy + 7);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(label, cx, cy + 28);
  };

  drawGauge(
    98,
    86,
    54,
    rpm / 7000,
    rpm > 5800 ? '#ef4444' : '#f59e0b',
    'RPM x1000',
    (rpm / 1000).toFixed(1)
  );
  drawGauge(
    414,
    86,
    54,
    speedKmh / 180,
    '#38bdf8',
    'KM/H',
    String(Math.round(speedKmh)).padStart(3, '0')
  );

  // Center Multi-Info Driver Screen
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(178, 18, 156, 124);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2;
  ctx.strokeRect(178, 18, 156, 124);

  // Left & Right Turn Indicator Arrows on Cluster
  const leftLit = blinkOn && (turnSignal === 'left' || turnSignal === 'hazard');
  const rightLit = blinkOn && (turnSignal === 'right' || turnSignal === 'hazard');
  ctx.fillStyle = leftLit ? '#22c55e' : '#1e293b';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('◀', 186, 40);
  ctx.fillStyle = rightLit ? '#22c55e' : '#1e293b';
  ctx.textAlign = 'right';
  ctx.fillText('▶', 326, 40);

  // Active Gear Big Badge
  ctx.fillStyle = gear === -1 ? '#f87171' : '#fbbf24';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(gear === -1 ? 'R' : `D${gear}`, 256, 46);

  // Drivetrain & Diff Lock
  ctx.fillStyle = centerDiffLocked ? '#22c55e' : '#e2e8f0';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`${drivetrain}${centerDiffLocked ? ' · DIFF LOCK' : ''}`, 256, 68);

  // Fuel & Coolant Temp
  ctx.fillStyle = tempC > 106 ? '#ef4444' : '#38bdf8';
  ctx.fillText(`FUEL ${Math.round(fuelPct)}% · ${Math.round(tempC)}°C`, 256, 90);

  // Lights / Wipers / Horn telltales
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = lightsOn ? '#38bdf8' : '#475569';
  ctx.textAlign = 'left';
  ctx.fillText('LIGHTS', 186, 126);
  ctx.fillStyle = wipersActive ? '#34d399' : '#475569';
  ctx.textAlign = 'center';
  ctx.fillText(hornActive ? 'HORN!' : 'WIPER', 256, 126);
  ctx.fillStyle = hornActive ? '#fbbf24' : '#475569';
  ctx.textAlign = 'right';
  ctx.fillText(leftLit || rightLit ? 'SIG ON' : 'READY', 326, 126);
}

function drawDynamicNavCanvas(
  ctx: CanvasRenderingContext2D,
  speedKmh: number,
  arrowDeg: number,
  timeOfDayHours: number,
  lightsOn: boolean,
  wipersActive: boolean
): void {
  ctx.fillStyle = '#0f1722';
  ctx.fillRect(0, 0, 256, 160);

  ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(128 + (i % 2) * 14, 86, 30 + i * 24, 16 + i * 13, 0.22, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Live rotated navigation chevron pointing toward active gate
  ctx.save();
  ctx.translate(128, 86);
  ctx.rotate((arrowDeg * Math.PI) / 180);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(14, 14);
  ctx.lineTo(0, 6);
  ctx.lineTo(-14, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const hh = Math.floor(timeOfDayHours) % 24;
  const mm = Math.floor((timeOfDayHours % 1) * 60);
  const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DUBAI NAV', 12, 22);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(timeStr, 244, 22);

  // Bottom status bar
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(0, 134, 256, 26);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.round(speedKmh)} KM/H`, 12, 151);
  ctx.fillStyle = lightsOn ? '#fde047' : '#64748b';
  ctx.textAlign = 'center';
  ctx.fillText(lightsOn ? 'BEAMS ON' : 'DAY', 142, 151);
  ctx.fillStyle = wipersActive ? '#34d399' : '#64748b';
  ctx.textAlign = 'right';
  ctx.fillText(wipersActive ? 'WIPERS' : 'CLR', 244, 151);
}

/**
 * Builds a complete, realistic 3D Cockpit Interior:
 * - Sculpted multi-tier dashboard, LIVE dynamic digital gauge cluster & GPS screen
 * - Center console tunnel, gear lever & 4x4 transfer selector, interior rearview mirror
 * - Articulated 3-spoke steering wheel wired to steering input
 * - Seated 3D Desert Rally Driver (helmeted head, racing suit, shoulders, arms & gloved hands turning with wheel)
 * - Bolstered driver & passenger seats (+ multi-row passenger seats on Safari Bus & roll cage on Dakar Truck)
 */
function buildCockpitInterior(cfg: CockpitConfig): {
  group: THREE.Group;
  steeringWheel: THREE.Object3D;
  cockpitDisplay: CockpitDisplayHandle;
} {
  const {
    layout,
    cabinWidth,
    floorY,
    dashY,
    dashZ,
    driverX,
    seatZ,
    roofY,
    accentHex,
    trackGeo,
    trackMat,
  } = cfg;

  const group = new THREE.Group();

  // Dynamic per-rig digital gauge & infotainment textures
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 512;
  clusterCanvas.height = 160;
  const clusterCtx = clusterCanvas.getContext('2d')!;
  drawDynamicClusterCanvas(clusterCtx, 0, 820, 1, 100, 88, '4H', true, 'off', false, false, false, false);
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;

  const navCanvas = document.createElement('canvas');
  navCanvas.width = 256;
  navCanvas.height = 160;
  const navCtx = navCanvas.getContext('2d')!;
  drawDynamicNavCanvas(navCtx, 0, 0, 14.2, false, false);
  const navTex = new THREE.CanvasTexture(navCanvas);
  navTex.colorSpace = THREE.SRGBColorSpace;

  const dashLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.72, metalness: 0.08 })
  );
  const seatLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: layout === 'bus' ? 0x6b4f35 : 0x24262b,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const seatBolsterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.74, metalness: 0.08 })
  );
  const satinMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.3, metalness: 0.85 })
  );
  const accentStitchMat = trackMat(
    new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45, metalness: 0.25 })
  );
  const clusterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: clusterTex,
      emissiveMap: clusterTex,
      emissive: 0xffffff,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    })
  );
  const navScreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: navTex,
      emissiveMap: navTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      roughness: 0.18,
    })
  );

  // Interior floor pan & door inner panels
  const floorLen = layout === 'bus' ? 7.2 : layout === 'truck' ? 2.0 : 2.35;
  const floorCenterZ = layout === 'bus' ? 0.15 : layout === 'truck' ? dashZ + 0.95 : seatZ + 0.35;
  const floorMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(cabinWidth - 0.08, 0.05, floorLen)),
    seatBolsterMat
  );
  floorMesh.position.set(0, floorY, floorCenterZ);
  group.add(floorMesh);

  // Main Sculpted Dashboard Deck
  const dashWidth = cabinWidth - 0.1;
  const dashDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dashWidth, 0.26, 0.44)),
    dashLeatherMat
  );
  dashDeck.position.set(0, dashY - 0.14, dashZ + 0.2);
  group.add(dashDeck);

  // Upper glare shield cowl over gauges
  const gaugeHood = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.1, 0.28)),
    dashLeatherMat
  );
  gaugeHood.position.set(driverX, dashY + 0.08, dashZ + 0.24);
  group.add(gaugeHood);

  // Backlit Digital Instrument Cluster facing driver (+Z)
  const clusterFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.46, 0.155)), clusterMat);
  clusterFace.position.set(driverX, dashY + 0.01, dashZ + 0.425);
  clusterFace.rotation.x = -0.14;
  group.add(clusterFace);

  // Center Infotainment Touchscreen (facing +Z, slightly angled toward driver)
  const navBezel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.34, 0.21, 0.04)),
    seatBolsterMat
  );
  navBezel.position.set(-0.02, dashY + 0.075, dashZ + 0.36);
  navBezel.rotation.set(-0.12, -0.16, 0);
  const navScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.3, 0.175)), navScreenMat);
  navScreen.position.set(-0.024, dashY + 0.075, dashZ + 0.382);
  navScreen.rotation.set(-0.12, -0.16, 0);
  group.add(navBezel, navScreen);

  // Brushed aluminum AC vent trim strip across dashboard
  const trimStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(dashWidth - 0.14, 0.025, 0.03)),
    satinMetalMat
  );
  trimStrip.position.set(0, dashY - 0.11, dashZ + 0.42);
  group.add(trimStrip);

  // Center Console Tunnel + Gear Shifter + 4x4 Selector
  const consoleLen = layout === 'bus' ? 0.65 : 1.05;
  const consoleBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.34, consoleLen)),
    dashLeatherMat
  );
  consoleBox.position.set(0, floorY + 0.18, dashZ + 0.42 + consoleLen * 0.46);
  group.add(consoleBox);

  const shifter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.02, 0.2, 8)), satinMetalMat);
  shifter.position.set(-0.04, floorY + 0.42, dashZ + 0.62);
  shifter.rotation.x = 0.14;
  const shiftKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 10, 8)), accentStitchMat);
  shiftKnob.position.set(-0.04, floorY + 0.52, dashZ + 0.64);
  const transferLever = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.012, 0.015, 0.14, 8)),
    satinMetalMat
  );
  transferLever.position.set(0.06, floorY + 0.39, dashZ + 0.68);
  group.add(shifter, shiftKnob, transferLever);

  // Slim Interior Rearview Mirror tucked neatly at the top windshield header
  const mirrorGroup = new THREE.Group();
  mirrorGroup.name = 'Interior_Rearview_Mirror';
  const mirrorArm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.06, 6)), seatBolsterMat);
  mirrorArm.position.set(0, roofY + 0.03, dashZ + 0.24);
  const mirrorBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.038, 0.024)), seatBolsterMat);
  mirrorBody.position.set(0, roofY - 0.005, dashZ + 0.26);
  mirrorGroup.add(mirrorArm, mirrorBody);
  group.add(mirrorGroup);

  // Articulated 3-Spoke Steering Wheel & Angled Steering Column
  const column = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.056, 0.28, 10)), seatBolsterMat);
  column.position.set(driverX, dashY - 0.09, dashZ + 0.44);
  column.rotation.x = Math.PI / 2 - 0.34;
  group.add(column);

  const steeringMount = new THREE.Group();
  steeringMount.position.set(driverX, dashY - 0.05, dashZ + 0.54);
  steeringMount.rotation.x = -0.34;

  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'Interior_SteeringWheel';
  const wheelRadius = layout === 'suv' ? 0.175 : 0.215;

  const swRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(wheelRadius, 0.022, 10, 26)),
    dashLeatherMat
  );
  const tdcStripe = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.028, 0.048, 0.048)),
    accentStitchMat
  );
  tdcStripe.position.set(0, wheelRadius, 0);

  const swHub = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.065, 0.072, 0.045, 14)).rotateX(Math.PI / 2),
    seatBolsterMat
  );
  const swEmblem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.052, 12)).rotateX(Math.PI / 2),
    satinMetalMat
  );
  const swSpokeL = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wheelRadius * 1.85, 0.036, 0.024)),
    satinMetalMat
  );
  const swSpokeB = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.044, wheelRadius * 0.92, 0.024)),
    satinMetalMat
  );
  swSpokeB.position.y = -wheelRadius * 0.46;

  steeringWheel.add(swRim, tdcStripe, swHub, swEmblem, swSpokeL, swSpokeB);
  steeringMount.add(steeringWheel);
  group.add(steeringMount);

  // Seated Articulated Human Driver (Natural proportions, sculpted head/face/hair/sunglasses, jacket, trousers & articulated arms/gloves)
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd89d7c, roughness: 0.56, metalness: 0.04 })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d1815, roughness: 0.68, metalness: 0.08 })
  );
  const jacketMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.72, metalness: 0.08 })
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.74, metalness: 0.04 })
  );
  const trousersMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.8, metalness: 0.05 })
  );
  const shadesMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.08, metalness: 0.88 })
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b1917, roughness: 0.76, metalness: 0.08 })
  );

  const driverBody = new THREE.Group();
  const seatScale = layout === 'suv' ? 0.96 : 1.04;
  driverBody.position.set(driverX, floorY + 0.24, seatZ + 0.04);

  // Pelvis & Seated Thighs extending naturally toward pedals
  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.3 * seatScale, 0.12, 0.24)),
    trousersMat
  );
  pelvis.position.set(0, 0.05, 0.04);
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068 * seatScale, 0.058 * seatScale, 0.36, 10)).rotateX(
        Math.PI / 2 - 0.16
      ),
      trousersMat
    );
    thigh.position.set(side * 0.085 * seatScale, 0.045, -0.15);
    driverBody.add(thigh);
  }

  const driverTorsoGroup = new THREE.Group();
  driverTorsoGroup.name = 'Driver_Torso_Group';
  // Move thighs and pelvis into driverTorsoGroup cleanly via torso group reparenting
  driverBody.children.slice().forEach((child) => driverTorsoGroup.add(child));
  driverBody.add(driverTorsoGroup);

  // Tailored Upper Torso + Open Jacket Collar & Chest Trim
  const torso = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.165 * seatScale, 0.14 * seatScale, 0.44, 12)),
    jacketMat
  );
  torso.scale.set(1.12, 1.0, 0.66);
  torso.position.set(0, 0.3, 0.075);
  torso.rotation.x = 0.15;

  const collarShirt = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.062, 0.072, 0.12, 10)),
    shirtMat
  );
  collarShirt.position.set(0, 0.49, 0.045);
  collarShirt.rotation.x = 0.15;

  const chestZipper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.022, 0.32, 0.02)),
    accentStitchMat
  );
  chestZipper.position.set(0, 0.29, -0.02);
  chestZipper.rotation.x = 0.15;

  // Rounded Shoulder Caps + Articulated Upper Arms angling toward steering wheel
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.068 * seatScale, 12, 10)),
      jacketMat
    );
    shoulder.position.set(side * 0.195 * seatScale, 0.47, 0.055);

    const upperArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.052 * seatScale, 0.045 * seatScale, 0.27, 10)),
      jacketMat
    );
    upperArm.position.set(side * 0.205 * seatScale, 0.36, -0.02);
    upperArm.rotation.set(-0.62, 0, side * 0.14);

    const elbow = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.046 * seatScale, 10, 8)),
      jacketMat
    );
    elbow.position.set(side * 0.215 * seatScale, 0.26, -0.095);
    driverTorsoGroup.add(shoulder, upperArm, elbow);
  }

  // Sculpted Human Head (automatically hidden ONLY in first-person cockpit view so camera never clips!)
  const driverHead = new THREE.Group();
  driverHead.name = 'Driver_Helmet_Head';
  driverHead.position.set(0, 0.64, 0.065);

  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.046, 0.054, 0.1, 12)),
    skinMat
  );
  neck.position.set(0, -0.085, 0.01);

  const cranium = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.104, 18, 16)),
    skinMat
  );
  cranium.scale.set(0.86, 1.04, 0.96);

  const jaw = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.072, 14, 12)),
    skinMat
  );
  jaw.scale.set(0.82, 0.85, 0.92);
  jaw.position.set(0, -0.048, -0.022);

  const nose = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.022, 0.036, 0.03)),
    skinMat
  );
  nose.position.set(0, -0.008, -0.098);
  nose.rotation.x = 0.2;

  const earGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 8));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.45, 1.15, 0.8);
    ear.position.set(side * 0.09, -0.005, 0.0);
    driverHead.add(ear);
  }

  // Sculpted Styled Hair Cap + Sideburns
  const hairTop = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.108, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    hairMat
  );
  hairTop.scale.set(0.89, 1.05, 1.0);
  hairTop.position.set(0, 0.014, 0.014);
  hairTop.rotation.x = 0.24;

  const hairBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.15, 0.095, 0.07)),
    hairMat
  );
  hairBack.position.set(0, -0.025, 0.068);

  // Sleek Sport Sunglasses
  const lensGeo = trackGeo(new THREE.BoxGeometry(0.066, 0.032, 0.022));
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(lensGeo, shadesMat);
    lens.position.set(side * 0.038, 0.012, -0.092);
    lens.rotation.y = side * -0.14;
    driverHead.add(lens);
  }
  const shadesBridge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.145, 0.01, 0.018)),
    satinMetalMat
  );
  shadesBridge.position.set(0, 0.024, -0.094);

  driverHead.add(neck, cranium, jaw, nose, hairTop, hairBack, shadesBridge);
  driverTorsoGroup.add(pelvis, torso, collarShirt, chestZipper);
  driverBody.add(driverHead);

  // Articulated Forearms & Gloved Hands mounted inside steeringMount so hands turn naturally at 9-and-3
  const driverSteeringHands = new THREE.Group();
  driverSteeringHands.name = 'Driver_Arms_Steer_Group';

  const armTargetZ = Math.max(0.24, seatZ - dashZ - 0.44);
  for (const side of [-1, 1]) {
    const handX = side * (wheelRadius * 0.96);
    const palm = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.032, 10, 8)),
      gloveMat
    );
    palm.scale.set(0.88, 1.15, 1.18);
    palm.position.set(handX, 0.01, 0.012);

    const thumb = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.016, 8, 6)),
      gloveMat
    );
    thumb.position.set(handX - side * 0.018, 0.028, -0.008);

    const wrist = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.06, 8)).rotateX(Math.PI / 2),
      skinMat
    );
    wrist.position.set(handX * 1.02, -0.002, 0.048);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.042, armTargetZ, 10)).rotateX(Math.PI / 2),
      jacketMat
    );
    forearm.position.set(handX * 1.1, -0.055, armTargetZ * 0.54 + 0.04);
    forearm.rotation.set(-0.22, side * 0.14, 0);
    driverSteeringHands.add(palm, thumb, wrist, forearm);
  }
  steeringMount.add(driverSteeringHands);
  group.add(driverBody);

  // Reusable Contoured Bucket Seat Builder
  const addBucketSeat = (sx: number, sz: number, scale = 1.0) => {
    const seat = new THREE.Group();
    seat.position.set(sx, floorY + 0.06, sz);

    const cushion = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.48 * scale, 0.14 * scale, 0.5 * scale)),
      seatLeatherMat
    );
    cushion.position.set(0, 0.14 * scale, 0);

    const bolsterGeo = trackGeo(new THREE.BoxGeometry(0.09 * scale, 0.18 * scale, 0.5 * scale));
    const bolL = new THREE.Mesh(bolsterGeo, seatBolsterMat);
    bolL.position.set(-0.23 * scale, 0.17 * scale, 0);
    const bolR = bolL.clone();
    bolR.position.x = 0.23 * scale;

    const backrest = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46 * scale, 0.62 * scale, 0.13 * scale)),
      seatLeatherMat
    );
    backrest.position.set(0, 0.48 * scale, 0.22 * scale);
    backrest.rotation.x = 0.16;

    const sideBackGeo = trackGeo(new THREE.BoxGeometry(0.085 * scale, 0.56 * scale, 0.16 * scale));
    const sbL = new THREE.Mesh(sideBackGeo, seatBolsterMat);
    sbL.position.set(-0.22 * scale, 0.46 * scale, 0.19 * scale);
    sbL.rotation.x = 0.16;
    const sbR = sbL.clone();
    sbR.position.x = 0.22 * scale;

    const headrest = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24 * scale, 0.18 * scale, 0.11 * scale)),
      seatBolsterMat
    );
    headrest.position.set(0, 0.88 * scale, 0.27 * scale);

    seat.add(cushion, bolL, bolR, backrest, sbL, sbR, headrest);
    group.add(seat);
  };

  addBucketSeat(driverX, seatZ, seatScale);
  addBucketSeat(-driverX, seatZ, seatScale);

  if (layout === 'suv') {
    const benchBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cabinWidth - 0.34, 0.16, 0.52)),
      seatLeatherMat
    );
    benchBase.position.set(0, floorY + 0.2, seatZ + 0.92);
    const benchBack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cabinWidth - 0.34, 0.56, 0.15)),
      seatLeatherMat
    );
    benchBack.position.set(0, floorY + 0.52, seatZ + 1.15);
    benchBack.rotation.x = 0.14;
    group.add(benchBase, benchBack);
  } else if (layout === 'bus') {
    const seatGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.52, 0.12));
    const baseGeo = trackGeo(new THREE.BoxGeometry(0.44, 0.14, 0.44));
    for (let row = 0; row < 6; row++) {
      const rz = -1.65 + row * 0.92;
      for (const sx of [-0.82, -0.34, 0.34, 0.82]) {
        const b = new THREE.Mesh(baseGeo, seatLeatherMat);
        b.position.set(sx, floorY + 0.26, rz);
        const bk = new THREE.Mesh(seatGeo, seatLeatherMat);
        bk.position.set(sx, floorY + 0.58, rz + 0.18);
        bk.rotation.x = 0.12;
        group.add(b, bk);
      }
    }
  } else if (layout === 'truck') {
    addBucketSeat(0, seatZ + 0.08, 0.95);
  }

  let lastDrawSec = -1;
  const cockpitDisplay: CockpitDisplayHandle = {
    update: (state, cabin, elapsedSec) => {
      if (elapsedSec - lastDrawSec < 0.095) return;
      lastDrawSec = elapsedSec;
      drawDynamicClusterCanvas(
        clusterCtx,
        state.speedKmh,
        state.rpm,
        state.gear,
        cabin.fuelPct ?? state.fuelPct,
        state.damage.coolantTempC,
        cabin.drivetrain ?? '4H',
        state.centerDiffLocked,
        cabin.turnSignal ?? 'off',
        cabin.indicatorBlinkOn ?? false,
        cabin.wipersActive ?? false,
        cabin.headlightsOn ?? false,
        cabin.hornActive ?? false
      );
      clusterTex.needsUpdate = true;

      drawDynamicNavCanvas(
        navCtx,
        state.speedKmh,
        cabin.nextGateArrowDeg ?? 0,
        cabin.timeOfDayHours ?? 14.2,
        cabin.headlightsOn ?? false,
        cabin.wipersActive ?? false
      );
      navTex.needsUpdate = true;
    },
    dispose: () => {
      clusterTex.dispose();
      navTex.dispose();
    },
  };
  group.userData.cockpitDisplay = cockpitDisplay;

  return { group, steeringWheel, cockpitDisplay };
}

const _cleanTrimColor = new THREE.Color(0x1b1d20);
const _dustyTrimColor = new THREE.Color(0x8d6e4e);
const _dustyPaintColor = new THREE.Color(0xb68b5a);
const _hlHealthyColor = new THREE.Color(0xffffff);
const _hlBrokenColor = new THREE.Color(0x2b2f36);

export function buildVehicleRig(
  vehicleId: VehicleId,
  paintHex: string,
  isSoftwareGl = false,
  wheelStyle?: WheelStyleId,
  wheelFinish?: WheelFinishId
): VehicleRig {
  const spec = VEHICLE_SPECS[vehicleId];
  const resolvedWheelStyle = wheelStyle ?? spec.defaultTuning.wheelStyle;
  const resolvedWheelFinish = wheelFinish ?? spec.defaultTuning.wheelFinish;

  const disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] } = {
    geometries: [],
    materials: [],
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.materials.push(m);
    return m;
  };

  const isHeavyRig = false;
  const isLowCar =
    spec.category === 'hatchback' ||
    spec.category === 'hypercar' ||
    spec.category === 'luxury_gt';

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'Chassis_Body';
  // Planted athletic 2026 stance: wheel arches sit snugly over tires with crisp suspension clearance
  bodyGroup.position.y = isLowCar ? -0.34 : -0.45;
  root.add(bodyGroup);

  const isSignatureSilver =
    (vehicleId === 'land_cruiser' && paintHex.toLowerCase() === '#c4ccd6') ||
    (vehicleId === 'nissan_patrol' && paintHex.toLowerCase() === '#aeb9c6');
  const paintMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(isSignatureSilver ? (vehicleId === 'land_cruiser' ? '#b3bfce' : '#9aa9bc') : paintHex),
      metalness: isSignatureSilver ? 0.72 : 0.56,
      roughness: isSignatureSilver ? 0.19 : 0.15,
      clearcoat: isSoftwareGl ? 0.0 : 1.0,
      clearcoatRoughness: 0.055,
      envMapIntensity: isSoftwareGl ? (isSignatureSilver ? 1.15 : 0.85) : 1.65,
    })
  );

  const matteTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.68,
      metalness: 0.2,
      envMapIntensity: 0.72,
    })
  );
  const glossBlackMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b0d12,
      roughness: 0.11,
      metalness: 0.34,
      clearcoat: isSoftwareGl ? 0.0 : 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.5,
    })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xedf2f7,
      roughness: 0.11,
      metalness: 0.98,
      envMapIntensity: 1.65,
    })
  );
  const skidPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb8c0ca,
      roughness: 0.28,
      metalness: 0.86,
      envMapIntensity: 1.25,
    })
  );
  // Deep dark-tinted luxury privacy glass (FrontSide + depthWrite:false -> rich reflective exterior & 100% clear cockpit view!)
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x050b14,
      roughness: 0.04,
      metalness: 0.36,
      clearcoat: isSoftwareGl ? 0.0 : 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      envMapIntensity: 1.9,
      side: THREE.FrontSide,
    })
  );
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff4d6,
      emissiveIntensity: 1.75,
      roughness: 0.1,
    })
  );
  const drlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.95,
      roughness: 0.12,
    })
  );
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0xef4444,
      emissiveIntensity: 1.55,
      roughness: 0.18,
    })
  );
  const brakeLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xff1e1e,
      emissiveIntensity: 0.25,
      roughness: 0.18,
    })
  );
  const reverseLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
      roughness: 0.16,
    })
  );
  const amberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.0,
      roughness: 0.24,
    })
  );

  if (!sharedPlateTex) sharedPlateTex = createLicensePlateTexture();
  const plateMat = trackMat(new THREE.MeshStandardMaterial({ map: sharedPlateTex, roughness: 0.42 }));
  const plateGeo = trackGeo(new THREE.PlaneGeometry(0.52, 0.135));
  const revLightGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.075, 0.08));

  const headlightMeshes: THREE.Mesh[] = [];
  const taillightMeshes: THREE.Mesh[] = [];
  const brakeLightMeshes: THREE.Mesh[] = [];
  const reverseLightMeshes: THREE.Mesh[] = [];
  let frontBumper: THREE.Object3D = new THREE.Group();
  let rearBumper: THREE.Object3D = new THREE.Group();
  let hoodPanel: THREE.Object3D = new THREE.Group();
  let steeringWheel: THREE.Object3D = new THREE.Group();
  let whipFlag: THREE.Object3D | undefined;

  const axleHalfZ = spec.wheelbase * 0.5;
  const halfBodyW = spec.bodyWidth * 0.5;
  const archR = spec.wheelRadius + 0.13;

  // Heavy-duty ladder frame chassis rails & differentials underneath (SUVs / heavy rigs only)
  if (!isLowCar) {
    const railSpan = spec.bodyLength * 0.78;
    const railGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.17, railSpan));
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, matteTrimMat);
      rail.position.set(sx * (halfBodyW * 0.46), 0.04, 0);
      bodyGroup.add(rail);
    }
    const axleGeo = trackGeo(
      new THREE.CylinderGeometry(0.06, 0.06, spec.trackWidth - 0.34, 10)
    ).rotateZ(Math.PI / 2);
    const diffGeo = trackGeo(new THREE.SphereGeometry(0.145, 12, 10));
    for (const az of [-axleHalfZ, axleHalfZ]) {
      const axle = new THREE.Mesh(axleGeo, matteTrimMat);
      axle.position.set(0, -0.1, az);
      const diff = new THREE.Mesh(diffGeo, matteTrimMat);
      diff.position.set(0.08, -0.1, az);
      bodyGroup.add(axle, diff);
    }
  } else {
    // Flat aerodynamic carbon undertray for sporty hatchback, hypercar & luxury GT
    const tray = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.bodyWidth * 0.86, 0.05, spec.bodyLength * 0.82)),
      matteTrimMat
    );
    tray.position.set(0, 0.04, 0);
    bodyGroup.add(tray);
  }

  // Helper: curved wheel-arch fender flares
  const addCurvedFenderFlares = (
    bodyHalfW: number,
    flareMat: THREE.Material,
    tubeRadius = 0.072,
    archCenterY = 0.02
  ) => {
    const flareGeo = trackGeo(new THREE.TorusGeometry(archR + 0.02, tubeRadius, 8, 22, Math.PI * 0.92));
    flareGeo.rotateY(Math.PI / 2);
    for (const side of [-1, 1]) {
      for (const az of [-axleHalfZ, axleHalfZ]) {
        const flare = new THREE.Mesh(flareGeo, flareMat);
        flare.position.set(side * (bodyHalfW + 0.015), archCenterY, az);
        flare.rotation.x = 0.04;
        bodyGroup.add(flare);
      }
    }
  };

  // Helper: sleek 2026 aerodynamic wing mirrors with LED strips & flush door handles
  const addMirrorsAndHandles = (
    bodyHalfW: number,
    mirrorY: number,
    mirrorZ: number,
    isDark = false
  ) => {
    const stalkGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.042, 0.065));
    const headGeo = trackGeo(new THREE.BoxGeometry(0.19, 0.115, 0.14));
    const mirrorLedGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.022, 0.03));
    const handleGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.034, 0.19));
    const handleMat = isDark ? glossBlackMat : chromeMat;
    for (const side of [-1, 1]) {
      const stalk = new THREE.Mesh(stalkGeo, glossBlackMat);
      stalk.position.set(side * (bodyHalfW + 0.05), mirrorY, mirrorZ);
      const mirror = new THREE.Mesh(headGeo, isDark ? glossBlackMat : paintMaterial);
      mirror.position.set(side * (bodyHalfW + 0.14), mirrorY + 0.035, mirrorZ + 0.02);
      const mirrorLed = new THREE.Mesh(mirrorLedGeo, drlMat);
      mirrorLed.position.set(side * (bodyHalfW + 0.15), mirrorY + 0.035, mirrorZ - 0.052);
      bodyGroup.add(stalk, mirror, mirrorLed);

      for (const hz of [-0.14, 0.84]) {
        const h = new THREE.Mesh(handleGeo, handleMat);
        h.position.set(side * (bodyHalfW + 0.018), mirrorY - 0.13, hz);
        bodyGroup.add(h);
      }
    }
  };

  // Helper: Center 3rd High-Mount Brake Light Strip
  const addHighMountBrakeLight = (y: number, z: number, width = 0.42) => {
    const housing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.06, 0.055, 0.06)),
      glossBlackMat
    );
    housing.position.set(0, y, z);
    const led = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width, 0.032, 0.07)),
      brakeLightMat
    );
    led.position.set(0, y, z + 0.01);
    bodyGroup.add(housing, led);
    brakeLightMeshes.push(led);
  };

  // Helper: Rear-mounted off-road spare wheel matching vehicle wheel size
  const addRearSpareTire = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    radius = 0.38,
    hardCover = false
  ) => {
    if (hardCover) {
      const cover = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(radius + 0.04, radius + 0.04, 0.25, 24)).rotateX(Math.PI / 2),
        paintMaterial
      );
      cover.position.set(x, y, z);
      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(radius + 0.04, 0.038, 10, 26)),
        chromeMat
      );
      ring.position.set(x, y, z + 0.11);
      parent.add(cover, ring);
    } else {
      const tire = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(radius * 0.78, radius * 0.34, 12, 24)),
        matteTrimMat
      );
      tire.position.set(x, y, z);
      const rim = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.2, 16)).rotateX(Math.PI / 2),
        chromeMat
      );
      rim.position.set(x, y, z);
      parent.add(tire, rim);
    }
  };

  // =========================================================================
  // VEHICLE-SPECIFIC SCULPTED STUDIO PBR MODELS (ALL 16 FLEET VEHICLES)
  // =========================================================================
  const buildCtx = {
    spec,
    bodyGroup,
    axleHalfZ,
    archR,
    paintMaterial,
    matteTrimMat,
    glossBlackMat,
    chromeMat,
    skidPlateMat,
    glassMat,
    headlightMat,
    drlMat,
    taillightMat,
    brakeLightMat,
    reverseLightMat,
    amberMat,
    plateGeo,
    plateMat,
    revLightGeo,
    headlightMeshes,
    taillightMeshes,
    brakeLightMeshes,
    reverseLightMeshes,
    trackGeo,
    trackMat,
    buildHollowLowerBody,
    buildHollowCabin,
    buildCockpitInterior,
    addCurvedFenderFlares,
    addMirrorsAndHandles,
    addHighMountBrakeLight,
    addRearSpareTire,
  };

  const extraResult = isExtraVehicleId(vehicleId)
    ? buildExtraVehicleModel(vehicleId, buildCtx)
    : vehicleId === 'land_cruiser'
      ? buildLandCruiser300GrSportModel(buildCtx)
      : vehicleId === 'nissan_patrol'
        ? buildNissanPatrolV8Model(buildCtx)
        : null;

  if (extraResult) {
    frontBumper = extraResult.frontBumper;
    rearBumper = extraResult.rearBumper;
    hoodPanel = extraResult.hoodPanel;
    steeringWheel = extraResult.steeringWheel;
  }

  // Split headlight materials independently into Left vs Right so individual lamps crack/flicker/die on impact!
  const leftHeadlightMat = trackMat(headlightMat.clone());
  const rightHeadlightMat = trackMat(headlightMat.clone());
  let avgFrontZ = -(spec.bodyLength * 0.47);
  let avgFrontY = isLowCar ? 0.62 : isHeavyRig ? 0.96 : 0.82;
  if (headlightMeshes.length > 0) {
    let fzSum = 0;
    let fySum = 0;
    for (let i = 0; i < headlightMeshes.length; i++) {
      const hm = headlightMeshes[i];
      hm.material = hm.position.x < 0 ? leftHeadlightMat : rightHeadlightMat;
      fzSum += hm.position.z;
      fySum += hm.position.y;
    }
    avgFrontZ = fzSum / headlightMeshes.length;
    avgFrontY = fySum / headlightMeshes.length;
  }

  let avgRearZ = spec.bodyLength * 0.47;
  let avgRearY = isLowCar ? 0.64 : isHeavyRig ? 0.96 : 0.82;
  if (taillightMeshes.length > 0) {
    let rzSum = 0;
    let rySum = 0;
    for (let i = 0; i < taillightMeshes.length; i++) {
      rzSum += taillightMeshes[i].position.z;
      rySum += taillightMeshes[i].position.y;
    }
    avgRearZ = rzSum / taillightMeshes.length;
    avgRearY = rySum / taillightMeshes.length;
  }


  // Visible Front Corner, Side Repeater & Rear Amber Turn Signal Indicators across ALL 9 vehicles!
  const leftIndicatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x92400e,
      emissive: 0xffa600,
      emissiveIntensity: 0.12,
      roughness: 0.2,
    })
  );
  const rightIndicatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x92400e,
      emissive: 0xffa600,
      emissiveIntensity: 0.12,
      roughness: 0.2,
    })
  );
  const cornerIndGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.068, 0.12));
  const sideIndGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.048, 0.19));
  for (const side of [-1, 1] as const) {
    const mat = side < 0 ? leftIndicatorMat : rightIndicatorMat;
    const indX = side * (halfBodyW - 0.13);

    const frontInd = new THREE.Mesh(cornerIndGeo, mat);
    frontInd.position.set(indX, avgFrontY - 0.085, avgFrontZ + 0.01);

    const sideInd = new THREE.Mesh(sideIndGeo, mat);
    sideInd.position.set(
      side * (halfBodyW + 0.018),
      isLowCar ? 0.68 : isHeavyRig ? 1.24 : 0.96,
      !isHeavyRig ? -0.64 : -spec.bodyLength * 0.34
    );

    const rearInd = new THREE.Mesh(cornerIndGeo, mat);
    rearInd.position.set(indX, avgRearY - 0.085, avgRearZ + 0.012);

    bodyGroup.add(frontInd, sideInd, rearInd);
  }

  // Gather wipers, seated driver head/hands & live dashboard display handle
  const wiperPivots: THREE.Object3D[] = [];
  let cockpitDisplay: CockpitDisplayHandle | null = null;
  bodyGroup.traverse((obj) => {
    if (obj.name === 'Wiper_Arm_Pivot') wiperPivots.push(obj);
    if (obj.userData?.cockpitDisplay) {
      cockpitDisplay = obj.userData.cockpitDisplay as CockpitDisplayHandle;
    }
  });
  const driverHead = bodyGroup.getObjectByName('Driver_Helmet_Head') ?? null;
  const driverTorsoGroup = bodyGroup.getObjectByName('Driver_Torso_Group') ?? null;
  const driverSteeringHands = bodyGroup.getObjectByName('Driver_Arms_Steer_Group') ?? null;

  // Locate windshield crack overlay generated inside buildHollowCabin and register material for clean disposal
  const crackObj = bodyGroup.getObjectByName('Windshield_Crack_Overlay') as THREE.Mesh | undefined;
  const windshieldCrackMat = crackObj ? (crackObj.material as THREE.MeshBasicMaterial) : null;
  if (windshieldCrackMat) trackMat(windshieldCrackMat);

  // Scratches & Dents Decal Overlays mounted on Front Bumper, Rear Bumper, Hood, Left Door & Right Door
  if (!sharedScratchDentTex) sharedScratchDentTex = createScratchDentTexture();
  const makeDentMat = () =>
    trackMat(
      new THREE.MeshStandardMaterial({
        map: sharedScratchDentTex,
        transparent: true,
        opacity: 0,
        roughness: 0.72,
        metalness: 0.35,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
  const dentOverlayMats = {
    front: makeDentMat(),
    rear: makeDentMat(),
    left: makeDentMat(),
    right: makeDentMat(),
    hood: makeDentMat(),
  };

  const frontDent = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(spec.bodyWidth * 0.76, 0.3)),
    dentOverlayMats.front
  );
  frontDent.position.set(0, 0.02, -0.155);
  frontDent.rotation.y = Math.PI;
  frontBumper.add(frontDent);

  const rearDent = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(spec.bodyWidth * 0.74, 0.26)),
    dentOverlayMats.rear
  );
  rearDent.position.set(0, 0.02, 0.145);
  rearBumper.add(rearDent);

  const hoodDent = new THREE.Mesh(
    trackGeo(
      new THREE.PlaneGeometry(
        spec.bodyWidth * 0.62,
        !isHeavyRig ? Math.min(1.22, spec.bodyLength * 0.24) : 0.44
      )
    ),
    dentOverlayMats.hood
  );
  if (!isHeavyRig) {
    hoodDent.position.set(0, 0.055, 0);
    hoodDent.rotation.x = -Math.PI / 2;
  } else {
    hoodDent.position.set(0, 0, -0.065);
    hoodDent.rotation.y = Math.PI;
  }
  hoodPanel.add(hoodDent);

  const doorOverlayGeo = trackGeo(
    new THREE.PlaneGeometry(Math.min(2.6, spec.bodyLength * 0.42), isLowCar ? 0.36 : 0.5)
  );
  const doorOverlayX = spec.bodyWidth * 0.5 + 0.015;
  const doorOverlayY = isLowCar ? 0.46 : isHeavyRig ? 0.88 : 0.66;
  const leftDoorDent = new THREE.Mesh(doorOverlayGeo, dentOverlayMats.left);
  leftDoorDent.position.set(-doorOverlayX, doorOverlayY, 0.12);
  leftDoorDent.rotation.y = -Math.PI / 2;
  bodyGroup.add(leftDoorDent);

  const rightDoorDent = new THREE.Mesh(doorOverlayGeo, dentOverlayMats.right);
  rightDoorDent.position.set(doorOverlayX, doorOverlayY, 0.12);
  rightDoorDent.rotation.y = Math.PI / 2;
  bodyGroup.add(rightDoorDent);

  const frontBumperRestPos = frontBumper.position.clone();
  const rearBumperRestPos = rearBumper.position.clone();
  const hoodRestPos = hoodPanel.position.clone();

  // Forward SpotLight beams for Sunset / Sandstorm / Desert Night visibility (disabled in daylight!)
  const beamZ = -(spec.bodyLength * 0.48);
  const beamX = spec.bodyWidth * 0.36;
  const beamY = isLowCar ? 0.64 : isHeavyRig ? 1.05 : 0.85;
  const makeBeam = (side: number): [THREE.SpotLight, THREE.Object3D] => {
    const light = new THREE.SpotLight(0xfff5dd, 0, 80, Math.PI / 4.2, 0.55, 1.3);
    light.position.set(side * beamX, beamY, beamZ);
    light.visible = false;
    const target = new THREE.Object3D();
    target.position.set(side * 1.3, -1.8, beamZ - 28);
    bodyGroup.add(light);
    bodyGroup.add(target);
    light.target = target;
    return [light, target];
  };
  const [hlL, tgtL] = makeBeam(-1);
  const [hlR, tgtR] = makeBeam(1);

  // 4 Articulated Custom Studio Off-Road Wheel Assemblies (FL=-1, FR=+1, RL=-1, RR=+1)
  const sideSigns: (-1 | 1)[] = [-1, 1, -1, 1];
  const wheelAssemblies = sideSigns.map((sideSign) => {
    const unit = buildCustomWheelUnit(
      spec.wheelRadius,
      spec.wheelWidth,
      resolvedWheelStyle,
      resolvedWheelFinish,
      spec.caliperHex,
      sideSign,
      disposables,
      vehicleId
    );
    root.add(unit.pivot);
    return unit;
  });

  // Grounded contact shadow disc sized accurately to vehicle dimensions
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    })
  );
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(spec.bodyWidth * 1.62, spec.bodyLength * 1.18)),
    shadowMat
  );
  contactShadow.rotation.x = -Math.PI / 2;
  root.add(contactShadow);

  const dispose = () => {
    cockpitDisplay?.dispose();
    disposables.geometries.forEach((g) => g.dispose());
    disposables.materials.forEach((m) => m.dispose());
  };

  return {
    root,
    bodyGroup,
    paintMaterial,
    basePaintColor: paintMaterial.color.clone(),
    basePaintRoughness: paintMaterial.roughness,
    baseClearcoat: paintMaterial.clearcoat,
    lowerTrimMaterial: matteTrimMat,
    glassMat,
    frontBumper,
    rearBumper,
    hoodPanel,
    frontBumperRestPos,
    rearBumperRestPos,
    hoodRestPos,
    steeringWheel,
    driverHead,
    driverTorsoGroup,
    driverSteeringHands,
    wiperPivots,
    cockpitDisplay,
    headlightMeshes,
    leftHeadlightMat,
    rightHeadlightMat,
    taillightMeshes,
    brakeLightMeshes,
    reverseLightMeshes,
    leftIndicatorMat,
    rightIndicatorMat,
    headlightBeams: [hlL, hlR],
    headlightTargets: [tgtL, tgtR],
    windshieldCrackMat,
    dentOverlayMats,
    wheelAssemblies,
    wheelStyle: resolvedWheelStyle,
    wheelFinish: resolvedWheelFinish,
    whipFlag,
    contactShadow,
    dispose,
  };
}

/**
 * Syncs the 3D composite vehicle rig, articulating wheels, coilover struts,
 * steering wheel, seated driver arms, windshield wipers, dynamic cabin screens,
 * turn indicators, headlights/brake/reverse lights, and real-time damage deformation.
 */
export function syncVehicleRig(
  rig: VehicleRig,
  state: VehiclePhysicsState,
  vehicleId: VehicleId,
  rideHeightOffset: number,
  headlightStrength: number,
  elapsedSec: number,
  pose?: VehiclePoseSnapshot,
  cabin?: VehicleCabinTelemetry
): void {
  const spec = VEHICLE_SPECS[vehicleId];
  const restLen = Math.max(0.4, spec.baseRestLength + rideHeightOffset);
  const comps = state.damage.components;

  if (pose) {
    rig.root.position.set(pose.x, pose.y, pose.z);
    rig.root.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw);
  } else {
    rig.root.position.set(state.x, state.y, state.z);
    rig.root.quaternion.set(state.qx, state.qy, state.qz, state.qw);
  }

  let avgSuspLen = 0;
  for (let i = 0; i < 4; i++) {
    const w = state.wheels[i];
    const asm = rig.wheelAssemblies[i];
    const suspLen = pose ? pose.wheelSuspensionLen[i] : w.suspensionLength;
    const comp = pose ? pose.wheelCompression[i] : w.compression;
    const steerAng = pose ? pose.wheelSteerAngle[i] : w.steerAngle;
    const spinAng = pose ? pose.wheelSpinAngle[i] : w.spinAngle;
    avgSuspLen += suspLen;

    const sideSign = i % 2 === 0 ? -1 : 1;
    const wheelDmg = Math.max(0, (100 - comps.wheels[i]) / 100);
    const suspDmg = Math.max(0, (100 - comps.suspension[i]) / 100);
    const flatSquat = comps.wheels[i] < 65 ? (65 - comps.wheels[i]) / 65 : 0;

    const bentCamber = sideSign * (suspDmg * 0.14 + wheelDmg * 0.08);
    const rimWobble = wheelDmg > 0.15 ? wheelDmg * Math.sin(spinAng + i * 1.7) * 0.11 : 0;
    const toeOffset = sideSign * (wheelDmg * 0.085 + suspDmg * 0.045);

    asm.pivot.position.set(w.localX, -suspLen - flatSquat * 0.045, w.localZ);
    asm.pivot.rotation.y = steerAng + toeOffset;
    asm.pivot.rotation.z = bentCamber + rimWobble;
    asm.spinGroup.rotation.x = -spinAng;
    asm.spinGroup.scale.set(1 + flatSquat * 0.08, 1 - flatSquat * 0.1, 1 - flatSquat * 0.1);
    asm.strut.scale.y = Math.max(0.48, Math.min(1.28, (suspLen / Math.max(0.35, restLen)) * 1.12));
    void comp;
  }
  avgSuspLen *= 0.25;

  // Articulated interior steering wheel & driver hands rotate proportionally to front steering angle
  const wheelTurn = state.steerAngle * 3.8;
  rig.steeringWheel.rotation.z = wheelTurn;
  if (rig.driverSteeringHands) {
    rig.driverSteeringHands.rotation.z = wheelTurn * 0.65;
  }
  const isCockpitView = cabin?.isCockpitView ?? false;
  rig.glassMat.opacity = isCockpitView ? 0.12 : 0.85;
  if (rig.driverHead) {
    rig.driverHead.visible = !isCockpitView;
  }
  if (rig.driverTorsoGroup) {
    rig.driverTorsoGroup.visible = !isCockpitView;
  }

  // Windshield Wipers oscillation (sweep smoothly from -1.25 rad parked to +0.25 rad apex)
  const wiperAngle = cabin?.wiperAngle ?? -1.25;
  for (let i = 0; i < rig.wiperPivots.length; i++) {
    rig.wiperPivots[i].rotation.z = wiperAngle;
  }

  // Dirty & scratched body panels
  const dirt = Math.max(0, Math.min(1, state.dirtLevel));
  const scratch = Math.max(0, Math.min(1, state.damage.scratchLevel));
  rig.lowerTrimMaterial.color.copy(_cleanTrimColor).lerp(_dustyTrimColor, Math.min(1, dirt * 0.65 + scratch * 0.22));
  rig.paintMaterial.color.copy(rig.basePaintColor).lerp(_dustyPaintColor, Math.min(0.48, dirt * 0.34 + scratch * 0.12));
  rig.paintMaterial.roughness = Math.min(0.92, rig.basePaintRoughness + dirt * 0.3 + scratch * 0.28);
  rig.paintMaterial.clearcoat = Math.max(0, rig.baseClearcoat * (1 - dirt * 0.55 - scratch * 0.6));

  rig.contactShadow.position.set(0, -(avgSuspLen + spec.wheelRadius - 0.04), 0);
  const uprightFade = state.isRolledOver ? 0.15 : 1.0;
  const airFade = Math.max(0.1, (0.6 - state.airTime * 0.45) * uprightFade);
  (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = airFade;

  const evalLamp = (health: number, freqA: number, freqB: number): number => {
    if (health < 22) return 0;
    if (health < 58) {
      const flicker = Math.sin(elapsedSec * freqA) * Math.sin(elapsedSec * freqB) > 0.32 ? 0.15 : 0.85;
      return flicker * (0.35 + (health / 58) * 0.55);
    }
    return 0.6 + (health / 100) * 0.4;
  };
  const leftLampFactor = evalLamp(comps.leftHeadlight, 37.0, 13.7);
  const rightLampFactor = evalLamp(comps.rightHeadlight, 29.3, 17.1);
  const lampFactors = [leftLampFactor, rightLampFactor];
  const lampMats = [rig.leftHeadlightMat, rig.rightHeadlightMat];

  const beamsOn = headlightStrength > 0.25;
  for (let b = 0; b < 2; b++) {
    const f = lampFactors[b];
    const beam = rig.headlightBeams[b];
    beam.visible = beamsOn && f > 0.05;
    beam.intensity = beamsOn ? headlightStrength * 52 * f : 0;

    const lMat = lampMats[b];
    lMat.emissiveIntensity = (1.4 + headlightStrength * 2.2) * f;
    lMat.color.copy(f <= 0.05 ? _hlBrokenColor : _hlHealthyColor);
  }

  const braking = state.brake > 0.08 || state.handbrake;
  const tlMat = rig.taillightMeshes[0]?.material as THREE.MeshStandardMaterial | undefined;
  if (tlMat) {
    tlMat.emissiveIntensity = braking ? 2.6 : 0.75 + headlightStrength * 1.1;
  }

  const brkMat = rig.brakeLightMeshes[0]?.material as THREE.MeshStandardMaterial | undefined;
  if (brkMat) {
    brkMat.emissiveIntensity = braking ? 4.4 : 0.2 + headlightStrength * 0.35;
  }

  const revMat = rig.reverseLightMeshes[0]?.material as THREE.MeshStandardMaterial | undefined;
  if (revMat) {
    revMat.emissiveIntensity = state.gear === -1 ? 3.8 : 0.0;
  }

  // Visible Exterior Amber Turn Signal Indicators (Front corners, Side fenders, Rear corners)
  const sigMode = cabin?.turnSignal ?? 'off';
  const blinkOn = cabin?.indicatorBlinkOn ?? false;
  const leftSigOn = blinkOn && (sigMode === 'left' || sigMode === 'hazard');
  const rightSigOn = blinkOn && (sigMode === 'right' || sigMode === 'hazard');
  rig.leftIndicatorMat.emissiveIntensity = leftSigOn ? 4.4 : 0.12;
  rig.leftIndicatorMat.color.setHex(leftSigOn ? 0xfbbf24 : 0x92400e);
  rig.rightIndicatorMat.emissiveIntensity = rightSigOn ? 4.4 : 0.12;
  rig.rightIndicatorMat.color.setHex(rightSigOn ? 0xfbbf24 : 0x92400e);

  // Live Interior Gauge Cluster & GPS Display refresh
  if (rig.cockpitDisplay && cabin) {
    rig.cockpitDisplay.update(state, cabin, elapsedSec);
  }

  if (rig.whipFlag) {
    const bendBack = Math.min(0.78, state.speedKmh * 0.0068) + Math.sin(elapsedSec * 7.2) * 0.05;
    const bendSide = -state.yawRate * 0.28 + Math.cos(elapsedSec * 5.2) * 0.04;
    rig.whipFlag.rotation.set(bendBack, 0, bendSide);
  }

  applyVisualDamageDeformation(rig, state.damage, state.speedKmh, elapsedSec);
}

function applyVisualDamageDeformation(
  rig: VehicleRig,
  damage: DamageState,
  speedKmh: number,
  elapsedSec: number
): void {
  const c = damage.components;
  const fbDmg = Math.max(0, (100 - c.frontBumper) / 100);
  const rbDmg = Math.max(0, (100 - c.rearBumper) / 100);
  const hoodDmg = Math.max(0, (100 - c.hood) / 100);
  const wsDmg = Math.max(0, (100 - c.windshield) / 100);
  const frontAsym = (c.rightHeadlight - c.leftHeadlight) / 100;
  const sideBias = (c.rightDoor - c.leftDoor) / 100;
  const tiltSign = frontAsym !== 0 ? Math.sign(frontAsym) : sideBias >= 0 ? 1 : -1;

  // Bent / drooping / crumpled front bumper
  rig.frontBumper.position.set(
    rig.frontBumperRestPos.x + tiltSign * fbDmg * 0.03,
    rig.frontBumperRestPos.y - fbDmg * 0.085,
    rig.frontBumperRestPos.z + fbDmg * 0.075
  );
  rig.frontBumper.rotation.z = fbDmg * 0.16 * tiltSign;
  rig.frontBumper.rotation.x = fbDmg * 0.14;
  rig.frontBumper.rotation.y = fbDmg * 0.06 * tiltSign;

  // Bent / popped / fluttering hood panel
  const hoodFlutter =
    hoodDmg > 0.35 && speedKmh > 18
      ? Math.sin(elapsedSec * (14 + speedKmh * 0.22)) * hoodDmg * Math.min(0.055, speedKmh * 0.0007)
      : 0;
  rig.hoodPanel.position.set(
    rig.hoodRestPos.x,
    rig.hoodRestPos.y + hoodDmg * 0.05,
    rig.hoodRestPos.z + hoodDmg * 0.03
  );
  rig.hoodPanel.rotation.x = -(hoodDmg * 0.21 + hoodFlutter);
  rig.hoodPanel.rotation.z = hoodDmg * 0.06 * tiltSign;

  // Bent / sagging rear bumper
  rig.rearBumper.position.set(
    rig.rearBumperRestPos.x,
    rig.rearBumperRestPos.y - rbDmg * 0.07,
    rig.rearBumperRestPos.z - rbDmg * 0.065
  );
  rig.rearBumper.rotation.z = -rbDmg * 0.14 * (sideBias >= 0 ? 1 : -1);
  rig.rearBumper.rotation.x = -rbDmg * 0.09;

  // Cracked windshield overlay (visible from exterior & first-person cockpit)
  if (rig.windshieldCrackMat) {
    const crackOpacity = wsDmg > 0.06 ? Math.min(0.92, wsDmg * 1.15) : 0;
    rig.windshieldCrackMat.opacity = crackOpacity;
    const crackObj = rig.bodyGroup.getObjectByName('Windshield_Crack_Overlay');
    if (crackObj) crackObj.visible = crackOpacity > 0.01;
  }

  // Localized panel scratch & dent overlays
  const scratchBoost = damage.scratchLevel * 0.22;
  const setDent = (mat: THREE.MeshStandardMaterial, dentVal: number) => {
    const op = dentVal > 0.04 ? Math.min(0.9, dentVal * 0.85 + scratchBoost) : 0;
    mat.opacity = op;
    mat.visible = op > 0.01;
  };
  setDent(rig.dentOverlayMats.front, damage.dentMap.front);
  setDent(rig.dentOverlayMats.rear, damage.dentMap.rear);
  setDent(rig.dentOverlayMats.left, damage.dentMap.left);
  setDent(rig.dentOverlayMats.right, damage.dentMap.right);
  setDent(rig.dentOverlayMats.hood, damage.dentMap.hood);
}
