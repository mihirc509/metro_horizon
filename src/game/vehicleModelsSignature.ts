import * as THREE from 'three';
import type { ExtraVehicleBuildContext, ExtraVehicleBuildResult } from './vehicleModelsExtra';

let sharedLc300GrilleTex: THREE.CanvasTexture | null = null;
let sharedLc300PlateTex: THREE.CanvasTexture | null = null;
let sharedGrBadgeTex: THREE.CanvasTexture | null = null;
let sharedPatrolGrilleTex: THREE.CanvasTexture | null = null;
let sharedPatrolPlateTex: THREE.CanvasTexture | null = null;
let sharedV8BadgeTex: THREE.CanvasTexture | null = null;

export function disposeSharedSignatureTextures(): void {
  sharedLc300GrilleTex?.dispose();
  sharedLc300PlateTex?.dispose();
  sharedGrBadgeTex?.dispose();
  sharedPatrolGrilleTex?.dispose();
  sharedPatrolPlateTex?.dispose();
  sharedV8BadgeTex?.dispose();
  sharedLc300GrilleTex = null;
  sharedLc300PlateTex = null;
  sharedGrBadgeTex = null;
  sharedPatrolGrilleTex = null;
  sharedPatrolPlateTex = null;
  sharedV8BadgeTex = null;
}

function drawHoneycombMesh(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hexR: number,
  strokeStyle: string,
  lineWidth: number
): void {
  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, width, height);

  const dx = hexR * 1.75;
  const dy = hexR * 1.5;
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;

  for (let row = -1; row * dy < height + hexR * 2; row++) {
    const offsetX = row % 2 === 0 ? 0 : dx * 0.5;
    for (let col = -1; col * dx < width + hexR * 2; col++) {
      const cx = col * dx + offsetX;
      const cy = row * dy;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i + Math.PI / 6;
        const px = cx + Math.cos(ang) * hexR;
        const py = cy + Math.sin(ang) * hexR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
}

/**
 * Procedural LC300 GR Sport hexagonal honeycomb grille with metallic silver crossbar,
 * crisp bold white TOYOTA heritage lettering, radar sensor bezel & lower-right red GR badge.
 */
function createLc300GrilleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  drawHoneycombMesh(ctx, 512, 256, 13, '#313742', 3.4);

  // Horizontal metallic silver wing crossbars flanking TOYOTA heritage badge
  const barGrad = ctx.createLinearGradient(0, 86, 0, 144);
  barGrad.addColorStop(0, '#dde4ec');
  barGrad.addColorStop(0.5, '#a8b2be');
  barGrad.addColorStop(1, '#68717d');
  ctx.fillStyle = barGrad;
  ctx.fillRect(8, 95, 108, 38);
  ctx.fillRect(396, 95, 108, 38);

  // Dark backing pod behind TOYOTA letters
  ctx.fillStyle = '#0c0f14';
  ctx.fillRect(114, 86, 284, 56);
  ctx.strokeStyle = '#3f4754';
  ctx.lineWidth = 3;
  ctx.strokeRect(114, 86, 284, 56);

  // Crisp bold APEX lettering centered across the grille
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 44px "Arial Black", "Helvetica Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A P E X', 256, 116);

  // Gloss-black radar sensor housing centered below heritage lettering
  ctx.fillStyle = '#11151c';
  ctx.strokeStyle = '#3e4652';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(220, 152, 72, 48, 8);
  ctx.fill();
  ctx.stroke();

  // Red & White RS Sport badge on lower-right side of grille (viewer's right)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(354, 150, 30, 26);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(384, 150, 34, 26);
  ctx.strokeStyle = '#d1d5db';
  ctx.lineWidth = 2;
  ctx.strokeRect(354, 150, 64, 26);
  ctx.fillStyle = '#111827';
  ctx.font = '900 18px sans-serif';
  ctx.fillText('R', 369, 164);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('S', 401, 164);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Original black Euro-style license plate reading "HRZ 300".
 */
function createLc300PlateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c0e12';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#d4dce6';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 250, 58);

  // Small metallic crest on left
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(24, 32, 10, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 31px "Arial", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HRZ 300', 142, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp white & red RS Sport front fender emblem.
 */
function createGrBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(4, 8, 56, 48);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(60, 8, 64, 48);
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 8, 120, 48);

  ctx.fillStyle = '#111827';
  ctx.font = '900 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('R', 32, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('S', 92, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Nissan Patrol Y62 V-Motion honeycomb grille with twin gleaming horizontal bars
 * and large metallic circular NISSAN center emblem matching Image 2.
 */
function createPatrolGrilleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  drawHoneycombMesh(ctx, 512, 320, 14, '#3a424f', 3.8);

  // Twin bright horizontal metallic crossbars behind the circular NISSAN badge
  for (const barY of [112, 188]) {
    const g = ctx.createLinearGradient(0, barY, 0, barY + 20);
    g.addColorStop(0, '#eef2f6');
    g.addColorStop(0.45, '#98a3b2');
    g.addColorStop(1, '#262c35');
    ctx.fillStyle = g;
    ctx.fillRect(14, barY, 484, 18);
  }

  // Iconic Circular Chrome NISSAN Emblem right in the center
  const cx = 256;
  const cy = 158;
  ctx.fillStyle = '#0e1117';
  ctx.beginPath();
  ctx.arc(cx, cy, 68, 0, Math.PI * 2);
  ctx.fill();

  const ringGrad = ctx.createLinearGradient(cx - 60, cy - 60, cx + 60, cy + 60);
  ringGrad.addColorStop(0, '#ffffff');
  ringGrad.addColorStop(0.42, '#c5cfdb');
  ringGrad.addColorStop(0.75, '#f8fafc');
  ringGrad.addColorStop(1, '#64748b');
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Horizontal HORIZON nameplate bar across the chrome ring
  ctx.fillStyle = ringGrad;
  ctx.fillRect(cx - 78, cy - 17, 156, 34);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(cx - 78, cy - 17, 156, 34);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 22px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HORIZON', cx, cy + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Original white Euro-style license plate reading "HRZ 560" with blue left band.
 */
function createPatrolPlateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(4, 4, 26, 56);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 31px "Arial", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HRZ 560', 142, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp gleaming metallic V8 fender emblem matching Image 2.
 */
function createV8BadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 64);
  ctx.font = '900 48px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#1e293b';
  ctx.strokeText('V8', 64, 34);
  const grad = ctx.createLinearGradient(0, 6, 0, 58);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#e2e8f0');
  grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillText('V8', 64, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Helper to create a curved horizontal slab (bumper / hood / roof / fender nose) in XZ plane
 * with genuinely rounded front and rear corners so SUV noses never look like square bricks!
 */
function createCurvedPlanGeo(
  width: number,
  length: number,
  height: number,
  frontCornerR: number,
  rearCornerR: number,
  noseTaper: number,
  bevelSize: number,
  bevelThickness: number,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const fhw = Math.max(0.15, hw - noseTaper);
  const fr = Math.min(frontCornerR, fhw * 0.85, hl * 0.85);
  const rr = Math.min(rearCornerR, hw * 0.85, hl * 0.85);

  // Shape is drawn in XY, then rotated -Math.PI/2 around X so shape +Y maps to -Z (front)
  const s = new THREE.Shape();
  s.moveTo(-hw + rr, -hl);
  s.lineTo(hw - rr, -hl);
  s.quadraticCurveTo(hw, -hl, hw, -hl + rr);
  s.lineTo(hw, hl - fr * 1.45);
  s.quadraticCurveTo(hw, hl - fr * 0.25, fhw, hl - fr * 0.12);
  s.quadraticCurveTo(fhw - fr * 0.35, hl, fhw - fr, hl);
  s.lineTo(-(fhw - fr), hl);
  s.quadraticCurveTo(-(fhw - fr * 0.35), hl, -fhw, hl - fr * 0.12);
  s.quadraticCurveTo(-hw, hl - fr * 0.25, -hw, hl - fr * 1.45);
  s.lineTo(-hw, -hl + rr);
  s.quadraticCurveTo(-hw, -hl, -hw + rr, -hl);
  s.closePath();

  const coreH = Math.max(0.015, height - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: coreH,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelThickness,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -coreH * 0.5, 0);
  geo.computeVertexNormals();
  return trackGeo(geo);
}

/**
 * Helper to place a sleek 3D trim segment connecting two 3D points (chrome window surrounds & kick-ups).
 */
function addTrimSegment(
  parent: THREE.Object3D,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  thicknessX: number,
  thicknessY: number,
  mat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): void {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  if (len < 0.001) return;
  const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
  const mesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(thicknessX, len + thicknessY * 0.65, thicknessY)),
    mat
  );
  mesh.position.copy(mid);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
}

/**
 * Outward-facing quad geometry for flush raked windshields & side privacy glass.
 */
function makeQuadGeo(
  v0: THREE.Vector3,
  v1: THREE.Vector3,
  v2: THREE.Vector3,
  v3: THREE.Vector3,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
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
  return trackGeo(geo);
}

/**
 * Sculpted bespoke SUV glasshouse with raked windshield, curved beveled roof cap (no generic spoiler endplates!),
 * flush dark privacy glass, and proper body-colored A/D pillars + gloss-black B/C pillars.
 */
function buildSculptedSignatureCabin(params: {
  frontBaseZ: number;
  frontRoofZ: number;
  rearBaseZ: number;
  rearRoofZ: number;
  beltY: number;
  roofY: number;
  baseWidth: number;
  roofWidth: number;
  pillarZList: number[];
  paintMat: THREE.Material;
  pillarMat: THREE.Material;
  glassMat: THREE.Material;
  interiorTrimMat: THREE.Material;
  dPillarBodyColored: boolean;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
}): THREE.Group {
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
    paintMat,
    pillarMat,
    glassMat,
    interiorTrimMat,
    dPillarBodyColored,
    trackGeo,
  } = params;

  const roofLen = rearRoofZ - frontRoofZ;
  const roofCenterZ = (frontRoofZ + rearRoofZ) * 0.5;
  const halfBaseW = baseWidth * 0.5;
  const halfRoofW = roofWidth * 0.5;

  // Smoothly crowned curved roof cap
  const roofCap = new THREE.Mesh(
    createCurvedPlanGeo(
      roofWidth,
      roofLen,
      0.095,
      0.16,
      0.16,
      0.04,
      0.042,
      0.032,
      trackGeo
    ),
    paintMat
  );
  roofCap.position.set(0, roofY + 0.015, roofCenterZ);
  roofCap.castShadow = true;
  roofCap.receiveShadow = true;
  g.add(roofCap);

  // Dark headliner & interior front/rear headers
  const headliner = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roofWidth - 0.14, 0.028, roofLen - 0.12)),
    interiorTrimMat
  );
  headliner.position.set(0, roofY - 0.04, roofCenterZ);
  g.add(headliner);

  const frontHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roofWidth - 0.12, 0.055, 0.075)),
    pillarMat
  );
  frontHeader.position.set(0, roofY - 0.02, frontRoofZ + 0.03);
  g.add(frontHeader);

  const rearHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roofWidth - 0.12, 0.055, 0.075)),
    pillarMat
  );
  rearHeader.position.set(0, roofY - 0.02, rearRoofZ - 0.03);
  g.add(rearHeader);

  const addPillar = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    tx: number,
    tz: number,
    mat: THREE.Material
  ) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(tx, len + 0.04, tz)),
      mat
    );
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    g.add(mesh);
  };

  for (const side of [-1, 1]) {
    // Sleek A-pillar (painted outer shell over gloss-black inner frame)
    addPillar(
      new THREE.Vector3(side * (halfBaseW - 0.05), beltY, frontBaseZ),
      new THREE.Vector3(side * (halfRoofW - 0.05), roofY - 0.015, frontRoofZ),
      0.072,
      0.085,
      paintMat
    );
    // Sculpted rear D-pillar (body-colored outer sail panel like real LC300 & Patrol!)
    addPillar(
      new THREE.Vector3(side * (halfBaseW - 0.055), beltY, rearBaseZ),
      new THREE.Vector3(side * (halfRoofW - 0.055), roofY - 0.015, rearRoofZ),
      0.088,
      0.16,
      dPillarBodyColored ? paintMat : pillarMat
    );
    // Gloss-black blackout B & C pillars
    for (const pz of pillarZList) {
      addPillar(
        new THREE.Vector3(side * (halfBaseW - 0.042), beltY, pz),
        new THREE.Vector3(side * (halfRoofW - 0.042), roofY - 0.015, pz),
        0.055,
        0.095,
        pillarMat
      );
    }

    // Upper body-colored roof cant rail
    const cantRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.075, 0.068, roofLen + 0.04)),
      paintMat
    );
    cantRail.position.set(side * (halfRoofW - 0.045), roofY - 0.015, roofCenterZ);
    g.add(cantRail);

    // Flush trapezoidal side privacy glass pane
    const pBL = new THREE.Vector3(side * (halfBaseW - 0.036), beltY + 0.01, frontBaseZ + 0.035);
    const pBR = new THREE.Vector3(side * (halfBaseW - 0.036), beltY + 0.01, rearBaseZ - 0.055);
    const pTR = new THREE.Vector3(side * (halfRoofW - 0.036), roofY - 0.025, rearRoofZ - 0.055);
    const pTL = new THREE.Vector3(side * (halfRoofW - 0.036), roofY - 0.025, frontRoofZ + 0.035);
    const sideGlassGeo =
      side > 0
        ? makeQuadGeo(pBR, pBL, pTL, pTR, trackGeo)
        : makeQuadGeo(pBL, pBR, pTR, pTL, trackGeo);
    g.add(new THREE.Mesh(sideGlassGeo, glassMat));
  }

  // Raked front windshield glass
  const wsBL = new THREE.Vector3(-(halfBaseW - 0.048), beltY + 0.01, frontBaseZ + 0.01);
  const wsBR = new THREE.Vector3(halfBaseW - 0.048, beltY + 0.01, frontBaseZ + 0.01);
  const wsTR = new THREE.Vector3(halfRoofW - 0.048, roofY - 0.025, frontRoofZ + 0.01);
  const wsTL = new THREE.Vector3(-(halfRoofW - 0.048), roofY - 0.025, frontRoofZ + 0.01);
  g.add(new THREE.Mesh(makeQuadGeo(wsBR, wsBL, wsTL, wsTR, trackGeo), glassMat));

  // Rear tailgate window glass
  const rwBL = new THREE.Vector3(-(halfBaseW - 0.06), beltY + 0.015, rearBaseZ - 0.01);
  const rwBR = new THREE.Vector3(halfBaseW - 0.06, beltY + 0.015, rearBaseZ - 0.01);
  const rwTR = new THREE.Vector3(halfRoofW - 0.06, roofY - 0.025, rearRoofZ - 0.01);
  const rwTL = new THREE.Vector3(-(halfRoofW - 0.06), roofY - 0.025, rearRoofZ - 0.01);
  g.add(new THREE.Mesh(makeQuadGeo(rwBL, rwBR, rwTR, rwTL, trackGeo), glassMat));

  return g;
}

/**
 * Builds the photo-faithful 3D Studio PBR model for:
 * 1. Toyota Land Cruiser 300 GR Sport (matching user Image 1)
 */
export function buildLandCruiser300GrSportModel(
  ctx: ExtraVehicleBuildContext
): ExtraVehicleBuildResult {
  const {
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
    plateGeo,
    revLightGeo,
    headlightMeshes,
    taillightMeshes,
    brakeLightMeshes,
    reverseLightMeshes,
    trackGeo,
    trackMat,
    buildHollowLowerBody,
    buildCockpitInterior,
    addHighMountBrakeLight,
    addRearSpareTire,
    amberMat,
  } = ctx;

  if (!sharedLc300GrilleTex) sharedLc300GrilleTex = createLc300GrilleTexture();
  if (!sharedLc300PlateTex) sharedLc300PlateTex = createLc300PlateTexture();
  if (!sharedGrBadgeTex) sharedGrBadgeTex = createGrBadgeTexture();

  // Matte dark charcoal off-road lower bumper & wheel arch cladding (contrasts sharply with Liquid Silver!)
  const charcoalArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x24282e,
      roughness: 0.76,
      metalness: 0.14,
      envMapIntensity: 0.55,
    })
  );
  const grilleFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sharedLc300GrilleTex,
      roughness: 0.38,
      metalness: 0.35,
      envMapIntensity: 0.9,
    })
  );
  const lcPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sharedLc300PlateTex,
      roughness: 0.3,
      metalness: 0.22,
    })
  );
  const grBadgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sharedGrBadgeTex,
      roughness: 0.25,
      metalness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Planted realistic SUV proportions (hub rests around y=-0.07 in bodyGroup -> tight arch fitment!)
  const archCenterY = -0.07;
  const tightArchR = Math.max(0.54, archR - 0.045);

  // 1. Sculpted Hollow Lower Body with planted sill & tight wheel-well cutouts
  bodyGroup.add(
    buildHollowLowerBody(
      {
        rearX: -2.36,
        frontX: 2.28,
        sillY: 0.04,
        beltY: 0.88,
        hoodFrontY: 0.83,
        noseTipY: 0.48,
        rearAxleX: -axleHalfZ,
        frontAxleX: axleHalfZ,
        archRadius: tightArchR,
        archCenterY,
        hoodStartX: 0.78,
      },
      1.92,
      0.068,
      0.046,
      paintMaterial,
      charcoalArmorMat,
      trackGeo
    )
  );

  // Smoothly beveled front upper nose fairing (sits cleanly behind grille & headlamps, eliminating square corners!)
  const upperNoseWrap = new THREE.Mesh(
    createCurvedPlanGeo(1.94, 0.62, 0.36, 0.26, 0.08, 0.08, 0.04, 0.035, trackGeo),
    paintMaterial
  );
  upperNoseWrap.position.set(0, 0.65, -1.97);
  upperNoseWrap.castShadow = true;
  upperNoseWrap.receiveShadow = true;
  bodyGroup.add(upperNoseWrap);

  // Sculpted contoured upper fender shoulders & sleek lower door character crease
  for (const side of [-1, 1]) {
    for (const az of [-axleHalfZ, axleHalfZ]) {
      const shoulder = new THREE.Mesh(
        createCurvedPlanGeo(0.11, 1.08, 0.2, 0.12, 0.12, 0.02, 0.025, 0.022, trackGeo),
        paintMaterial
      );
      shoulder.position.set(side * 0.945, 0.66, az);
      shoulder.castShadow = true;
      bodyGroup.add(shoulder);
    }
    // Deep horizontal door beltline contour strip
    const doorSculpt = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.055, 0.07, 1.68)),
      paintMaterial
    );
    doorSculpt.position.set(side * 0.968, 0.44, 0.02);
    bodyGroup.add(doorSculpt);
  }

  // 2. Sculpted LC300 Glasshouse (raked windshield, body-colored D-pillar sail, flush dark privacy glass!)
  bodyGroup.add(
    buildSculptedSignatureCabin({
      frontBaseZ: -0.78,
      frontRoofZ: -0.26,
      rearBaseZ: 2.28,
      rearRoofZ: 1.98,
      beltY: 0.88,
      roofY: 1.58,
      baseWidth: 1.84,
      roofWidth: 1.54,
      pillarZList: [0.22, 1.18],
      paintMat: paintMaterial,
      pillarMat: glossBlackMat,
      glassMat,
      interiorTrimMat: matteTrimMat,
      dPillarBodyColored: true,
      trackGeo,
    })
  );

  // Iconic LC300 Chrome Window Surround with upward rear quarter kick-up (Image 1 match!)
  for (const side of [-1, 1]) {
    const bx = side * 0.92;
    const rx = side * 0.775;
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(bx, 0.895, -0.74),
      new THREE.Vector3(bx, 0.895, 1.48),
      0.026,
      0.032,
      chromeMat,
      trackGeo
    );
    // Signature LC300 rear quarter upward kick!
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(bx, 0.895, 1.48),
      new THREE.Vector3(bx - side * 0.04, 1.07, 2.18),
      0.026,
      0.034,
      chromeMat,
      trackGeo
    );
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(bx - side * 0.04, 1.07, 2.18),
      new THREE.Vector3(rx, 1.55, 1.94),
      0.026,
      0.034,
      chromeMat,
      trackGeo
    );
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(rx, 1.55, 1.94),
      new THREE.Vector3(rx, 1.55, -0.26),
      0.026,
      0.032,
      chromeMat,
      trackGeo
    );
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(rx, 1.55, -0.26),
      new THREE.Vector3(bx, 0.895, -0.74),
      0.026,
      0.032,
      chromeMat,
      trackGeo
    );

    // Raised Gloss-Black Longitudinal Roof Rails on sleek angled end stanchions
    const railBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.056, 0.042, 1.96)),
      glossBlackMat
    );
    railBar.position.set(side * 0.65, 1.685, 0.86);
    railBar.castShadow = true;
    bodyGroup.add(railBar);

    for (const fz of [-0.06, 0.86, 1.78]) {
      const foot = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.062, 0.082, 0.14)),
        glossBlackMat
      );
      foot.position.set(side * 0.65, 1.635, fz);
      bodyGroup.add(foot);
    }
  }

  // Heavy-Duty Expedition Roof Rack Basket + Crossbars + Orange Recovery Traction Boards + Wide Roof LED Lightbar
  const recoveryBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.48,
      metalness: 0.1,
    })
  );
  const rackPerimeterSideGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.055, 1.88));
  for (const side of [-1, 1]) {
    const sideRail = new THREE.Mesh(rackPerimeterSideGeo, charcoalArmorMat);
    sideRail.position.set(side * 0.61, 1.745, 0.88);
    sideRail.castShadow = true;
    bodyGroup.add(sideRail);

    // Side-mounted orange off-road recovery traction boards
    const board = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.036, 0.14, 0.92)),
      recoveryBoardMat
    );
    board.position.set(side * 0.648, 1.76, 1.04);
    board.rotation.z = side * -0.14;
    bodyGroup.add(board);
  }
  const rackCrossGeo = trackGeo(new THREE.BoxGeometry(1.26, 0.034, 0.06));
  for (const cz of [-0.02, 0.44, 0.92, 1.38, 1.8]) {
    const bar = new THREE.Mesh(rackCrossGeo, charcoalArmorMat);
    bar.position.set(0, 1.73, cz);
    bodyGroup.add(bar);
  }
  // Curved Wide Off-Road Roof LED Light Bar
  const roofLightHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.16, 0.068, 0.09)),
    glossBlackMat
  );
  roofLightHousing.position.set(0, 1.785, -0.05);
  const roofLightBeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.08, 0.042, 0.025)),
    drlMat
  );
  roofLightBeam.position.set(0, 1.785, -0.098);
  bodyGroup.add(roofLightHousing, roofLightBeam);

  // Raised 4x4 A-Pillar Desert Air-Intake Snorkel (Right Side)
  const snorkelBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.085, 0.1, 0.72)),
    charcoalArmorMat
  );
  snorkelBody.position.set(0.975, 0.84, -1.16);
  const snorkelPillar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.08, 0.72, 0.095)),
    charcoalArmorMat
  );
  snorkelPillar.position.set(0.895, 1.24, -0.58);
  snorkelPillar.rotation.x = -0.58;
  snorkelPillar.rotation.z = 0.19;
  const snorkelRamHead = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.11, 0.135, 0.16)),
    charcoalArmorMat
  );
  snorkelRamHead.position.set(0.82, 1.62, -0.34);
  const snorkelIntakeGrille = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.09, 0.095, 0.02)),
    glossBlackMat
  );
  snorkelIntakeGrille.position.set(0.82, 1.62, -0.422);
  bodyGroup.add(snorkelBody, snorkelPillar, snorkelRamHead, snorkelIntakeGrille);

  // Tinted sunroof + body-colored shark-fin antenna + clean body-colored rear roof spoiler
  const sunroofPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.98, 0.022, 0.78)),
    glossBlackMat
  );
  sunroofPanel.position.set(0, 1.635, 0.2);
  const sharkFin = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.044, 0.135, 4)),
    paintMaterial
  );
  sharkFin.scale.set(0.55, 1.0, 2.0);
  sharkFin.rotation.x = -0.35;
  sharkFin.position.set(0, 1.685, 1.64);
  const rearSpoiler = new THREE.Mesh(
    createCurvedPlanGeo(1.56, 0.24, 0.065, 0.04, 0.08, 0.0, 0.02, 0.015, trackGeo),
    paintMaterial
  );
  rearSpoiler.position.set(0, 1.59, 2.05);
  bodyGroup.add(sunroofPanel, sharkFin, rearSpoiler);
  addHighMountBrakeLight(1.58, 2.17, 0.44);

  // 3. Detailed Cockpit Interior with Driver
  const cockpit = buildCockpitInterior({
    layout: 'suv',
    cabinWidth: 1.66,
    floorY: 0.16,
    dashY: 0.78,
    dashZ: -0.76,
    driverX: -0.39,
    seatZ: 0.28,
    roofY: 1.54,
    accentHex: 0xdc2626,
    trackGeo,
    trackMat,
  });
  bodyGroup.add(cockpit.group);

  // 4. Sculpted Curved LC300 Twin-Power-Dome Hood + Flush Matte-Black Hood Bug Deflector!
  const hoodPanel = new THREE.Group();
  hoodPanel.position.set(0, 0.855, -1.56);

  const hoodMain = new THREE.Mesh(
    createCurvedPlanGeo(1.84, 1.58, 0.095, 0.24, 0.06, 0.07, 0.032, 0.026, trackGeo),
    paintMaterial
  );
  hoodMain.rotation.x = 0.038;
  hoodMain.castShadow = true;
  hoodMain.receiveShadow = true;

  // Signature LC300 twin raised outer power domes framing the central recessed hood trough
  for (const side of [-1, 1]) {
    const dome = new THREE.Mesh(
      createCurvedPlanGeo(0.54, 1.44, 0.072, 0.18, 0.06, 0.04, 0.028, 0.024, trackGeo),
      paintMaterial
    );
    dome.position.set(side * 0.56, 0.042, 0.01);
    dome.rotation.x = 0.038;
    dome.castShadow = true;
    hoodPanel.add(dome);
  }

  // Sleek, flush curved Matte-Black Hood Bug Deflector hugging the exact leading edge of the hood!
  const bugDeflector = new THREE.Mesh(
    createCurvedPlanGeo(1.86, 0.22, 0.048, 0.22, 0.04, 0.06, 0.018, 0.014, trackGeo),
    glossBlackMat
  );
  bugDeflector.position.set(0, 0.022, -0.74);
  bugDeflector.rotation.x = 0.14;
  hoodPanel.add(hoodMain, bugDeflector);
  bodyGroup.add(hoodPanel);

  // 5. Iconic LC300 GR Sport Curved Front Fascia: Charcoal Off-Road Bumper + Honeycomb TOYOTA Grille + 3-Slat Vents!
  const frontBumper = new THREE.Group();
  frontBumper.position.set(0, 0.34, -2.35);

  // Smoothly curved Matte-Charcoal Lower Off-Road Bumper Apron wrapping cleanly into front wheel arches
  const bumperMain = new THREE.Mesh(
    createCurvedPlanGeo(1.98, 0.36, 0.32, 0.28, 0.06, 0.09, 0.035, 0.032, trackGeo),
    charcoalArmorMat
  );
  bumperMain.position.set(0, -0.04, 0.1);
  bumperMain.castShadow = true;

  // Dark recessed center lower chin + satin silver off-road skid bevel
  const skidChin = new THREE.Mesh(
    createCurvedPlanGeo(1.22, 0.24, 0.11, 0.12, 0.04, 0.04, 0.02, 0.018, trackGeo),
    skidPlateMat
  );
  skidChin.position.set(0, -0.17, -0.02);
  skidChin.rotation.x = 0.26;

  // Sculpted Metallic Silver-Grey Outer Grille U-Surround Frame (proud of upperNoseWrap!)
  const grilleSurround = new THREE.Mesh(
    createCurvedPlanGeo(1.26, 0.14, 0.48, 0.08, 0.04, 0.03, 0.02, 0.02, trackGeo),
    skidPlateMat
  );
  grilleSurround.position.set(0, 0.29, -0.04);

  const grilleHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.14, 0.42, 0.12)),
    glossBlackMat
  );
  grilleHousing.position.set(0, 0.29, -0.075);

  // High-res Honeycomb Mesh + crisp bold TOYOTA + red/white GR badge plane facing forward (-Z)
  const grilleFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.12, 0.4)),
    grilleFaceMat
  );
  grilleFace.position.set(0, 0.29, -0.142);
  grilleFace.rotation.y = Math.PI;

  // Flanking 3-Slat Horizontal Black Air-Intake Louvers (angled smoothly to match curved nose!) + Square Corner Fog Pockets
  for (const side of [-1, 1]) {
    const intakeGroup = new THREE.Group();
    intakeGroup.position.set(side * 0.72, 0.19, -0.105);
    intakeGroup.rotation.y = side * -0.16;

    const intakeWell = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.28, 0.08)),
      glossBlackMat
    );
    intakeGroup.add(intakeWell);

    for (let s = 0; s < 3; s++) {
      const fin = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.26, 0.028, 0.1)),
        charcoalArmorMat
      );
      fin.position.set(0, -0.085 + s * 0.082, -0.018);
      intakeGroup.add(fin);
    }
    frontBumper.add(intakeGroup);

    // Recessed square lower corner fog housing tucked neatly into curved bumper cheek
    const fogGroup = new THREE.Group();
    fogGroup.position.set(side * 0.74, -0.05, -0.115);
    fogGroup.rotation.y = side * -0.22;
    const fogPocket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.105, 0.075)),
      glossBlackMat
    );
    const fogLens = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.06, 0.085)),
      headlightMat
    );
    fogGroup.add(fogPocket, fogLens);
    frontBumper.add(fogGroup);
  }

  // Front black Euro plate "M3DS TL1" centered cleanly proud of lower charcoal bumper
  const frontPlate = new THREE.Mesh(plateGeo, lcPlateMat);
  frontPlate.position.set(0, -0.04, -0.155);
  frontPlate.rotation.y = Math.PI;

  // Heavy-Duty Off-Road Steel Winch Bull-Bar + Skid Bash Plate + Twin Rally Fog Pods + Orange Recovery Shackles
  const bullBarLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.16, 0.095, 0.14)),
    charcoalArmorMat
  );
  bullBarLower.position.set(0, 0.04, -0.2);
  const bullBarTopHoops = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.045, 0.055)),
    charcoalArmorMat
  );
  bullBarTopHoops.position.set(0, 0.31, -0.22);
  for (const side of [-1, 1]) {
    const upright = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.055, 0.28, 0.065)),
      charcoalArmorMat
    );
    upright.position.set(side * 0.43, 0.175, -0.21);

    // Twin round off-road rally LED pods
    const podHousing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.085, 0.075, 0.08, 16)).rotateX(Math.PI / 2),
      glossBlackMat
    );
    podHousing.position.set(side * 0.23, 0.145, -0.21);
    const podLens = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 16)).rotateX(Math.PI / 2),
      headlightMat
    );
    podLens.position.set(side * 0.23, 0.145, -0.252);

    // Twin vivid amber recovery D-ring tow shackles
    const shackleMount = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, 0.075, 0.08)),
      charcoalArmorMat
    );
    shackleMount.position.set(side * 0.46, -0.1, -0.17);
    const shackleRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.042, 0.015, 8, 16)),
      amberMat
    );
    shackleRing.position.set(side * 0.46, -0.12, -0.215);
    shackleRing.rotation.x = 0.25;
    frontBumper.add(upright, podHousing, podLens, shackleMount, shackleRing);
  }
  const winchFairlead = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.075, 0.05)),
    skidPlateMat
  );
  winchFairlead.position.set(0, 0.04, -0.275);
  const winchSlot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.2, 0.026, 0.056)),
    glossBlackMat
  );
  winchSlot.position.set(0, 0.04, -0.278);

  frontBumper.add(
    bumperMain,
    skidChin,
    grilleSurround,
    grilleHousing,
    grilleFace,
    frontPlate,
    bullBarLower,
    bullBarTopHoops,
    winchFairlead,
    winchSlot
  );
  bodyGroup.add(frontBumper);

  // 6. Sleek Wrap-Around Smoked LC300 Matrix LED Headlamps + Razor-Sharp L-Shaped White DRLs
  for (const side of [-1, 1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.75, 0.74, -2.41);
    hlGroup.rotation.y = side * -0.18;

    const hlHousing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.42, 0.13, 0.14)),
      glossBlackMat
    );
    const hlInner = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.125, 0.052, 0.146)),
      headlightMat
    );
    hlInner.position.set(side * -0.08, 0.012, -0.006);
    const hlOuter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.125, 0.052, 0.146)),
      headlightMat
    );
    hlOuter.position.set(side * 0.08, 0.012, -0.006);

    // Sleek L-shaped white DRL blade tracing lower edge & kicking up outer fender corner
    const drlBottom = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.39, 0.024, 0.15)),
      drlMat
    );
    drlBottom.position.set(0, -0.048, -0.008);
    const drlOuter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.03, 0.11, 0.15)),
      drlMat
    );
    drlOuter.position.set(side * 0.195, -0.005, -0.008);

    // Side fender wrap-around smoked lens return
    const hlSideWrap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.12, 0.24)),
      glossBlackMat
    );
    hlSideWrap.position.set(side * 0.19, 0.0, 0.11);

    hlGroup.add(hlHousing, hlInner, hlOuter, drlBottom, drlOuter, hlSideWrap);
    bodyGroup.add(hlGroup);
    headlightMeshes.push(hlInner, hlOuter);
  }

  // 7. Chunky Matte-Charcoal Wheel Arch Cladding + Running Boards + Sculpted Silver Mirrors & Red/White GR Fender Badges
  const flareGeo = trackGeo(
    new THREE.TorusGeometry(tightArchR + 0.02, 0.076, 10, 24, Math.PI * 0.96)
  );
  flareGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const az of [-axleHalfZ, axleHalfZ]) {
      const flare = new THREE.Mesh(flareGeo, charcoalArmorMat);
      flare.position.set(side * 0.97, archCenterY, az);
      bodyGroup.add(flare);
    }

    // Matte-black side running board sitting cleanly at sill level
    const step = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.058, 1.88)),
      charcoalArmorMat
    );
    step.position.set(side * 0.99, 0.045, 0.02);
    bodyGroup.add(step);

    // Sculpted silver mirror cap on dark lower stem + LED strip
    const stalk = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.13, 0.042, 0.065)),
      charcoalArmorMat
    );
    stalk.position.set(side * 0.99, 0.89, -0.58);
    const mirrorCap = new THREE.Mesh(
      createCurvedPlanGeo(0.2, 0.145, 0.115, 0.05, 0.04, 0.02, 0.018, 0.018, trackGeo),
      paintMaterial
    );
    mirrorCap.position.set(side * 1.09, 0.935, -0.56);
    const mirrorBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.185, 0.032, 0.13)),
      charcoalArmorMat
    );
    mirrorBase.position.set(side * 1.09, 0.875, -0.56);
    const mirrorLed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.018, 0.028)),
      drlMat
    );
    mirrorLed.position.set(side * 1.1, 0.925, -0.635);
    bodyGroup.add(stalk, mirrorCap, mirrorBase, mirrorLed);

    // Sleek silver/chrome door handles
    for (const hz of [-0.08, 0.86]) {
      const handle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.034, 0.036, 0.185)),
        chromeMat
      );
      handle.position.set(side * 0.985, 0.77, hz);
      bodyGroup.add(handle);
    }

    // Crisp red/white GR Sport fender badge right behind front wheel arch (Image 1 match!)
    const grFender = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.145, 0.072)),
      grBadgeMat
    );
    grFender.position.set(side * 1.032, 0.76, -0.78);
    grFender.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    bodyGroup.add(grFender);
  }

  // 8. Authentic LC300 Rear End: Split Horizontal LED Tail Lamps + Curved Charcoal Rear Bumper
  const rearBumper = new THREE.Group();
  rearBumper.position.set(0, 0.31, 2.34);
  const rBar = new THREE.Mesh(
    createCurvedPlanGeo(1.98, 0.38, 0.3, 0.06, 0.24, 0.0, 0.032, 0.028, trackGeo),
    charcoalArmorMat
  );
  rBar.position.set(0, 0, -0.06);
  const rSkid = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.36, 0.11, 0.12)),
    skidPlateMat
  );
  rSkid.position.set(0, -0.09, 0.09);
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.24, 10)).rotateX(
    Math.PI / 2
  );
  const ex = new THREE.Mesh(exhaustGeo, chromeMat);
  ex.position.set(0.68, -0.1, 0.08);
  rearBumper.add(rBar, rSkid, ex);
  bodyGroup.add(rearBumper);

  const tailgateBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.06, 0.075)),
    skidPlateMat
  );
  tailgateBar.position.set(0, 0.77, 2.37);
  bodyGroup.add(tailgateBar);

  for (const side of [-1, 1]) {
    const tlHousing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.5, 0.21, 0.11)),
      glossBlackMat
    );
    tlHousing.position.set(side * 0.71, 0.79, 2.36);
    const tlUpper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.064, 0.12)),
      taillightMat
    );
    tlUpper.position.set(side * 0.71, 0.84, 2.372);
    const brkLower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.076, 0.125)),
      brakeLightMat
    );
    brkLower.position.set(side * 0.8, 0.74, 2.374);
    const rev = new THREE.Mesh(revLightGeo, reverseLightMat);
    rev.position.set(side * 0.56, 0.74, 2.374);
    bodyGroup.add(tlHousing, tlUpper, brkLower, rev);
    taillightMeshes.push(tlUpper);
    brakeLightMeshes.push(brkLower);
    reverseLightMeshes.push(rev);
  }
  for (const side of [-1, 1]) {
    const rearShackle = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.04, 0.014, 8, 14)),
      amberMat
    );
    rearShackle.position.set(side * 0.48, -0.09, 0.14);
    rearBumper.add(rearShackle);
  }
  const rearPlate = new THREE.Mesh(plateGeo, lcPlateMat);
  rearPlate.position.set(-0.52, 0.56, 2.41);
  bodyGroup.add(rearPlate);

  // Full-size Off-Road Tailgate Spare Tire & Steel Carrier
  const spareCarrier = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.18)),
    charcoalArmorMat
  );
  spareCarrier.position.set(0.16, 0.82, 2.42);
  bodyGroup.add(spareCarrier);
  addRearSpareTire(bodyGroup, 0.16, 0.84, 2.57, 0.37, false);

  return {
    frontBumper,
    rearBumper,
    hoodPanel,
    steeringWheel: cockpit.steeringWheel,
  };
}

/**
 * Builds the photo-faithful 3D Studio PBR model for:
 * 2. Nissan Patrol V8 Platinum Y62 Facelift (matching user Image 2)
 */
export function buildNissanPatrolV8Model(
  ctx: ExtraVehicleBuildContext
): ExtraVehicleBuildResult {
  const {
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
    revLightGeo,
    headlightMeshes,
    taillightMeshes,
    brakeLightMeshes,
    reverseLightMeshes,
    trackGeo,
    trackMat,
    buildHollowLowerBody,
    buildCockpitInterior,
    addHighMountBrakeLight,
  } = ctx;

  if (!sharedPatrolGrilleTex) sharedPatrolGrilleTex = createPatrolGrilleTexture();
  if (!sharedPatrolPlateTex) sharedPatrolPlateTex = createPatrolPlateTexture();
  if (!sharedV8BadgeTex) sharedV8BadgeTex = createV8BadgeTexture();

  const patrolGrilleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sharedPatrolGrilleTex,
      roughness: 0.3,
      metalness: 0.45,
      envMapIntensity: 1.2,
    })
  );
  const patrolPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sharedPatrolPlateTex,
      roughness: 0.32,
      metalness: 0.18,
    })
  );
  const v8BadgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sharedV8BadgeTex,
      transparent: true,
      roughness: 0.15,
      metalness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const vividAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.15,
    })
  );

  // Planted luxury SUV fitment: wheels fill smooth body-colored arches cleanly (exact Image 2 stance!)
  const archCenterY = -0.07;
  const tightArchR = Math.max(0.55, archR - 0.045);

  // 1. Commanding Rounded Y62 Full-Size Luxury Body (smooth full body-colored flanks & fenders!)
  bodyGroup.add(
    buildHollowLowerBody(
      {
        rearX: -2.44,
        frontX: 2.38,
        sillY: 0.05,
        beltY: 0.92,
        hoodFrontY: 0.88,
        noseTipY: 0.52,
        rearAxleX: -axleHalfZ,
        frontAxleX: axleHalfZ,
        archRadius: tightArchR,
        archCenterY,
        hoodStartX: 0.82,
      },
      1.96,
      0.074,
      0.052,
      paintMaterial,
      matteTrimMat,
      trackGeo
    )
  );

  // Smooth curved upper nose fascia & rounded Y62 front fender crowns (sits cleanly behind V-Motion grille!)
  const upperNoseWrap = new THREE.Mesh(
    createCurvedPlanGeo(1.98, 0.66, 0.38, 0.32, 0.08, 0.12, 0.045, 0.04, trackGeo),
    paintMaterial
  );
  upperNoseWrap.position.set(0, 0.69, -2.02);
  upperNoseWrap.castShadow = true;
  upperNoseWrap.receiveShadow = true;
  bodyGroup.add(upperNoseWrap);

  // Smooth rounded body-colored wheel arch lips (sleek luxury SUV finish, NOT matte plastic!)
  const luxuryFlareGeo = trackGeo(
    new THREE.TorusGeometry(tightArchR + 0.015, 0.058, 10, 24, Math.PI * 0.95)
  );
  luxuryFlareGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const az of [-axleHalfZ, axleHalfZ]) {
      const flare = new THREE.Mesh(luxuryFlareGeo, paintMaterial);
      flare.position.set(side * 0.985, archCenterY, az);
      bodyGroup.add(flare);

      // Gentle luxury rounded haunch swelling above the wheel arches (signature Y62 curves!)
      const haunch = new THREE.Mesh(
        createCurvedPlanGeo(0.095, 1.12, 0.24, 0.18, 0.18, 0.02, 0.032, 0.028, trackGeo),
        paintMaterial
      );
      haunch.position.set(side * 0.965, 0.66, az);
      bodyGroup.add(haunch);
    }
  }

  // 2. Stately Long Y62 Luxury Glasshouse (raked windshield, body-colored D-pillar, flush privacy glass!)
  bodyGroup.add(
    buildSculptedSignatureCabin({
      frontBaseZ: -0.82,
      frontRoofZ: -0.28,
      rearBaseZ: 2.38,
      rearRoofZ: 2.08,
      beltY: 0.92,
      roofY: 1.65,
      baseWidth: 1.88,
      roofWidth: 1.58,
      pillarZList: [0.24, 1.24],
      paintMat: paintMaterial,
      pillarMat: glossBlackMat,
      glassMat,
      interiorTrimMat: matteTrimMat,
      dPillarBodyColored: true,
      trackGeo,
    })
  );

  // Iconic Patrol Y62 Full Perimeter Gleaming Chrome Window Surround + Sweeping D-Pillar Kick + Flush Satin-Silver Roof Rails!
  for (const side of [-1, 1]) {
    const bx = side * 0.945;
    const rx = side * 0.795;
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(bx, 0.935, -0.78),
      new THREE.Vector3(bx, 0.935, 1.58),
      0.028,
      0.034,
      chromeMat,
      trackGeo
    );
    // Signature sweeping upward rear quarter window chrome trim!
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(bx, 0.935, 1.58),
      new THREE.Vector3(bx - side * 0.04, 1.12, 2.28),
      0.028,
      0.036,
      chromeMat,
      trackGeo
    );
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(bx - side * 0.04, 1.12, 2.28),
      new THREE.Vector3(rx, 1.62, 2.04),
      0.028,
      0.036,
      chromeMat,
      trackGeo
    );
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(rx, 1.62, 2.04),
      new THREE.Vector3(rx, 1.62, -0.28),
      0.028,
      0.034,
      chromeMat,
      trackGeo
    );
    addTrimSegment(
      bodyGroup,
      new THREE.Vector3(rx, 1.62, -0.28),
      new THREE.Vector3(bx, 0.935, -0.78),
      0.028,
      0.034,
      chromeMat,
      trackGeo
    );

    // Flush Satin-Silver / Chrome Longitudinal Roof Rails hugging roof smoothly (exact Image 2 match!)
    const flushRail = new THREE.Mesh(
      createCurvedPlanGeo(0.068, 2.12, 0.056, 0.04, 0.04, 0.0, 0.015, 0.015, trackGeo),
      skidPlateMat
    );
    flushRail.position.set(side * 0.67, 1.705, 0.9);
    flushRail.castShadow = true;
    bodyGroup.add(flushRail);
  }

  // Body-colored shark-fin antenna + sleek integrated curved rear roof spoiler
  const sharkFin = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.042, 0.125, 4)),
    paintMaterial
  );
  sharkFin.scale.set(0.55, 1.0, 2.0);
  sharkFin.rotation.x = -0.35;
  sharkFin.position.set(0, 1.74, 1.72);
  const roofSpoiler = new THREE.Mesh(
    createCurvedPlanGeo(1.62, 0.25, 0.068, 0.04, 0.08, 0.0, 0.022, 0.016, trackGeo),
    paintMaterial
  );
  roofSpoiler.position.set(0, 1.66, 2.15);
  bodyGroup.add(sharkFin, roofSpoiler);
  addHighMountBrakeLight(1.65, 2.27, 0.44);

  // 3. Detailed Luxury Cockpit Interior with Driver
  const cockpit = buildCockpitInterior({
    layout: 'suv',
    cabinWidth: 1.7,
    floorY: 0.18,
    dashY: 0.82,
    dashZ: -0.78,
    driverX: -0.4,
    seatZ: 0.26,
    roofY: 1.62,
    accentHex: 0xd97706,
    trackGeo,
    trackMat,
  });
  bodyGroup.add(cockpit.group);

  // 4. Sculpted Rounded Y62 Luxury Power Hood (gently tapering nose + raised smooth central dome!)
  const hoodPanel = new THREE.Group();
  hoodPanel.position.set(0, 0.905, -1.64);
  const hoodMain = new THREE.Mesh(
    createCurvedPlanGeo(1.88, 1.64, 0.095, 0.3, 0.06, 0.11, 0.036, 0.03, trackGeo),
    paintMaterial
  );
  hoodMain.rotation.x = 0.042;
  hoodMain.castShadow = true;
  hoodMain.receiveShadow = true;

  const centerDome = new THREE.Mesh(
    createCurvedPlanGeo(1.04, 1.48, 0.064, 0.2, 0.06, 0.06, 0.03, 0.024, trackGeo),
    paintMaterial
  );
  centerDome.position.set(0, 0.044, -0.02);
  centerDome.rotation.x = 0.042;
  centerDome.castShadow = true;
  hoodPanel.add(hoodMain, centerDome);
  bodyGroup.add(hoodPanel);

  // 5. Iconic Patrol Y62 Facelift Front Fascia: Curved Luxury Bumper + Massive Chrome V-Motion Grille + NISSAN Badge + Chrome L-Trim!
  const frontBumper = new THREE.Group();
  frontBumper.position.set(0, 0.37, -2.44);

  // Smoothly curved full body-colored luxury front bumper wrapping into rounded fenders
  const bumperMain = new THREE.Mesh(
    createCurvedPlanGeo(2.02, 0.38, 0.36, 0.34, 0.06, 0.12, 0.042, 0.036, trackGeo),
    paintMaterial
  );
  bumperMain.position.set(0, -0.02, 0.11);
  bumperMain.castShadow = true;

  // Gloss-black lower center air dam grille
  const lowerAirDam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.13, 0.09)),
    glossBlackMat
  );
  lowerAirDam.position.set(0, -0.145, -0.14);

  // Massive Honeycomb V-Motion Grille Core + High-Contrast NISSAN Emblem Face (raked slightly back & proud of nose!)
  const grilleAssembly = new THREE.Group();
  grilleAssembly.position.set(0, 0.33, -0.095);
  grilleAssembly.rotation.x = -0.07;

  const grilleCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.06, 0.56, 0.11)),
    glossBlackMat
  );
  const grilleFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.02, 0.52)),
    patrolGrilleMat
  );
  grilleFace.position.set(0, 0, -0.062);
  grilleFace.rotation.y = Math.PI;

  // Iconic Thick 3D Gleaming Chrome V-Motion Surround Pillars (bold trapezoidal V-sculpture!)
  const vLeft = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.125, 0.6, 0.14)),
    chromeMat
  );
  vLeft.position.set(-0.5, 0, -0.025);
  vLeft.rotation.z = -0.23;

  const vRight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.125, 0.6, 0.14)),
    chromeMat
  );
  vRight.position.set(0.5, 0, -0.025);
  vRight.rotation.z = 0.23;

  const vBottom = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.88, 0.105, 0.145)),
    chromeMat
  );
  vBottom.position.set(0, -0.27, -0.025);

  const vTopLip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.16, 0.046, 0.14)),
    chromeMat
  );
  vTopLip.position.set(0, 0.285, -0.02);

  grilleAssembly.add(grilleCore, grilleFace, vLeft, vRight, vBottom, vTopLip);

  // Flanking 4-Slat Black Corner Air-Intake Louvers + Bold Gleaming Chrome L-Shaped Lower Bumper Garnish!
  for (const side of [-1, 1]) {
    const cornerGroup = new THREE.Group();
    cornerGroup.position.set(side * 0.74, -0.02, -0.125);
    cornerGroup.rotation.y = side * -0.24;

    const ventRecess = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.22, 0.07)),
      glossBlackMat
    );
    ventRecess.position.set(0.0, 0.08, 0);
    cornerGroup.add(ventRecess);

    for (let s = 0; s < 4; s++) {
      const slat = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.26, 0.022, 0.086)),
        matteTrimMat
      );
      slat.position.set(0, 0.005 + s * 0.048, -0.012);
      cornerGroup.add(slat);
    }

    // Gleaming Thick Chrome L-Shaped Lower Bumper Trim wrapping around corner fog pocket!
    const chromeLowerHoriz = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.072, 0.105)),
      chromeMat
    );
    chromeLowerHoriz.position.set(side * -0.04, -0.115, -0.018);
    const chromeLowerVert = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.07, 0.19, 0.105)),
      chromeMat
    );
    chromeLowerVert.position.set(side * 0.16, -0.055, -0.012);
    const fogLens = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.052, 0.092)),
      headlightMat
    );
    fogLens.position.set(side * 0.01, -0.08, -0.028);

    cornerGroup.add(chromeLowerHoriz, chromeLowerVert, fogLens);
    frontBumper.add(cornerGroup);
  }

  // White Euro Front Plate "3D SQUIR" with blue EU strip centered right beneath V-Motion chrome chin
  const frontPlate = new THREE.Mesh(plateGeo, patrolPlateMat);
  frontPlate.position.set(0, -0.015, -0.168);
  frontPlate.rotation.y = Math.PI;

  frontBumper.add(bumperMain, lowerAirDam, grilleAssembly, frontPlate);
  bodyGroup.add(frontBumper);

  // 6. Iconic Y62 Facelift Wrap-Around C-Clamp Dual-Tier LED Headlamps + Vivid Amber Upper-Outer Corners!
  for (const side of [-1, 1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.74, 0.77, -2.47);
    hlGroup.rotation.y = side * -0.22;

    const hlBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, 0.24, 0.14)),
      glossBlackMat
    );

    // Dual-tier stacked LED projector modules inside the C-clamp
    const hlTopProj = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.062, 0.148)),
      headlightMat
    );
    hlTopProj.position.set(0, 0.036, -0.01);
    const hlBotProj = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.062, 0.148)),
      headlightMat
    );
    hlBotProj.position.set(0, -0.044, -0.01);

    // Crisp White C-Clamp LED DRL Signature wrapping top, inner vertical & bottom edges
    const cTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.43, 0.028, 0.155)), drlMat);
    cTop.position.set(0, 0.102, -0.012);
    const cBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.43, 0.028, 0.155)), drlMat);
    cBot.position.set(0, -0.104, -0.012);
    const cInnerVert = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.038, 0.23, 0.155)),
      drlMat
    );
    cInnerVert.position.set(side * -0.195, 0, -0.012);

    // Unmistakable Glowing Amber Upper-Outer Corner Marker Lens wrapping onto fender side (exact Image 2 match!)
    const amberCorner = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.056, 0.24)),
      vividAmberMat
    );
    amberCorner.position.set(side * 0.18, 0.088, 0.06);

    // Smoked wrap-around side fender return
    const hlWrap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.09, 0.22, 0.28)),
      glossBlackMat
    );
    hlWrap.position.set(side * 0.195, -0.005, 0.13);

    hlGroup.add(hlBox, hlTopProj, hlBotProj, cTop, cBot, cInnerVert, amberCorner, hlWrap);
    bodyGroup.add(hlGroup);
    headlightMeshes.push(hlTopProj, hlBotProj);
    void amberMat;
  }

  // 7. Prominent Angled Chrome Side Fender Vent (2 Horizontal Black Slots), Gleaming V8 Badge, Full Chrome Mirrors, Chrome Handles & Chrome-Trimmed Running Boards
  for (const side of [-1, 1]) {
    // Signature Angled Chrome Side Fender Vent prominently mounted on upper front fender (exact Image 2 match!)
    const ventGroup = new THREE.Group();
    ventGroup.position.set(side * 1.032, 0.78, -1.02);
    ventGroup.rotation.x = -0.08;
    const chromeBezel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.048, 0.115, 0.38)),
      chromeMat
    );
    const ventDark = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.056, 0.072, 0.31)),
      glossBlackMat
    );
    const centerChromeBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.062, 0.018, 0.3)),
      chromeMat
    );
    ventGroup.add(chromeBezel, ventDark, centerChromeBar);
    bodyGroup.add(ventGroup);

    // Crisp Metallic "V8" Fender Emblem right below & behind the chrome fender vent!
    const v8Badge = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.175, 0.088)),
      v8BadgeMat
    );
    v8Badge.position.set(side * 1.052, 0.65, -0.82);
    v8Badge.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    bodyGroup.add(v8Badge);

    // Full Chrome Luxury Wing Mirrors (sculpted curved housing matching Image 2!)
    const stalk = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.045, 0.07)),
      matteTrimMat
    );
    stalk.position.set(side * 1.01, 0.93, -0.58);
    const chromeMirror = new THREE.Mesh(
      createCurvedPlanGeo(0.22, 0.155, 0.13, 0.055, 0.045, 0.02, 0.02, 0.02, trackGeo),
      chromeMat
    );
    chromeMirror.position.set(side * 1.12, 0.975, -0.56);
    const mirrorLed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.16, 0.022, 0.03)),
      drlMat
    );
    mirrorLed.position.set(side * 1.13, 0.97, -0.642);
    bodyGroup.add(stalk, chromeMirror, mirrorLed);

    // Chrome Luxury Door Handles
    for (const hz of [-0.08, 0.92]) {
      const handle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.038, 0.04, 0.2)),
        chromeMat
      );
      handle.position.set(side * 1.012, 0.79, hz);
      bodyGroup.add(handle);
    }

    // Dark Luxury Running Board with Gleaming Chrome Outer Accent Strip at sill height
    const stepBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.2, 0.062, 1.98)),
      matteTrimMat
    );
    stepBoard.position.set(side * 1.01, 0.055, 0.02);
    const stepChromeStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, 0.03, 1.94)),
      chromeMat
    );
    stepChromeStrip.position.set(side * 1.105, 0.055, 0.02);
    bodyGroup.add(stepBoard, stepChromeStrip);
  }

  // 8. Clean Y62 Platinum Rear End (Curved Body-Colored Bumper + Chrome Tailgate Bridge + C-Shaped Ruby Taillights)
  const rearBumper = new THREE.Group();
  rearBumper.position.set(0, 0.35, 2.42);
  const rBar = new THREE.Mesh(
    createCurvedPlanGeo(2.02, 0.4, 0.34, 0.06, 0.28, 0.0, 0.036, 0.032, trackGeo),
    paintMaterial
  );
  rBar.position.set(0, 0, -0.06);
  const rChromeTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.72, 0.048, 0.1)),
    chromeMat
  );
  rChromeTrim.position.set(0, -0.11, 0.1);
  const rStepPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.34, 0.038, 0.16)),
    matteTrimMat
  );
  rStepPad.position.set(0, 0.165, 0.05);
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 10)).rotateX(
    Math.PI / 2
  );
  for (const side of [-1, 1]) {
    const ex = new THREE.Mesh(exhaustGeo, chromeMat);
    ex.position.set(side * 0.72, -0.13, 0.08);
    rearBumper.add(ex);
  }
  rearBumper.add(rBar, rChromeTrim, rStepPad);
  bodyGroup.add(rearBumper);

  // Gleaming Chrome Tailgate Bridge Bar connecting C-shaped ruby LED tail lamps
  const rearChromeBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.34, 0.072, 0.085)),
    chromeMat
  );
  rearChromeBar.position.set(0, 0.85, 2.43);
  bodyGroup.add(rearChromeBar);

  for (const side of [-1, 1]) {
    const tlHousing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.25, 0.11)),
      glossBlackMat
    );
    tlHousing.position.set(side * 0.77, 0.84, 2.42);
    const tlTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.42, 0.07, 0.12)),
      taillightMat
    );
    tlTop.position.set(side * 0.77, 0.91, 2.43);
    const brkBot = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.4, 0.076, 0.12)),
      brakeLightMat
    );
    brkBot.position.set(side * 0.77, 0.77, 2.43);
    const rev = new THREE.Mesh(revLightGeo, reverseLightMat);
    rev.position.set(side * 0.68, 0.84, 2.432);
    bodyGroup.add(tlHousing, tlTop, brkBot, rev);
    taillightMeshes.push(tlTop);
    brakeLightMeshes.push(brkBot);
    reverseLightMeshes.push(rev);
  }

  const rearPlate = new THREE.Mesh(plateGeo, patrolPlateMat);
  rearPlate.position.set(0, 0.65, 2.47);
  bodyGroup.add(rearPlate);

  return {
    frontBumper,
    rearBumper,
    hoodPanel,
    steeringWheel: cockpit.steeringWheel,
  };
}
