import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { VehicleId, WheelFinishId, WheelStyleId } from './types';

export interface WheelDisposables {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

export interface CustomWheelUnit {
  pivot: THREE.Group; // Steers & moves vertically with physics suspension
  spinGroup: THREE.Group; // Rotates forward/back with physics wheel angular velocity
  strut: THREE.Mesh; // Telescoping coilover damper visual
}

let sharedTreadTex: THREE.CanvasTexture | null = null;
let sharedRotorTex: THREE.CanvasTexture | null = null;

export function disposeSharedWheelTextures(): void {
  sharedTreadTex?.dispose();
  sharedRotorTex?.dispose();
  sharedTreadTex = null;
  sharedRotorTex = null;
}

function createTireTreadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#242424';
  ctx.fillRect(0, 0, 256, 128);

  // Aggressive all-terrain staggered desert/mud chevron tread blocks
  ctx.fillStyle = '#e6e6e6';
  for (let x = 0; x < 256; x += 16) {
    // Outer shoulder lugs
    ctx.fillRect(x + 1, 4, 11, 26);
    ctx.fillRect(x + 3, 98, 11, 26);
    // Center interlocking chevrons
    ctx.beginPath();
    ctx.moveTo(x + 2, 36);
    ctx.lineTo(x + 13, 44);
    ctx.lineTo(x + 13, 62);
    ctx.lineTo(x + 2, 54);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + 14, 68);
    ctx.lineTo(x + 3, 76);
    ctx.lineTo(x + 3, 92);
    ctx.lineTo(x + 14, 84);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 1);
  return tex;
}

function createBrakeRotorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8b929a';
  ctx.fillRect(0, 0, 128, 128);

  // Radial brushed steel grooves
  for (let r = 22; r < 60; r += 3) {
    ctx.strokeStyle = r % 6 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(30,34,38,0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(64, 64, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cross-drilled cooling holes & ventilated slots
  ctx.fillStyle = '#1f2328';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const dist = 34 + k * 8.5;
      const aa = a + k * 0.1;
      ctx.beginPath();
      ctx.arc(64 + Math.cos(aa) * dist, 64 + Math.sin(aa) * dist, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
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
    throw new Error('Failed to merge wheel geometries');
  }
  return merged;
}

function getFinishParams(finish: WheelFinishId): {
  color: number;
  roughness: number;
  metalness: number;
} {
  switch (finish) {
    case 'machined_alloy':
      return { color: 0xd0d7df, roughness: 0.22, metalness: 0.88 };
    case 'desert_bronze':
      return { color: 0xa4804f, roughness: 0.3, metalness: 0.78 };
    case 'gunmetal':
      return { color: 0x4c545e, roughness: 0.28, metalness: 0.82 };
    case 'satin_black':
    default:
      return { color: 0x202428, roughness: 0.36, metalness: 0.65 };
  }
}

/**
 * Builds a studio-grade articulated wheel assembly with:
 * - Rounded-shoulder all-terrain tire (LatheGeometry) + tread bump map + sidewall lugs
 * - Selectable 3D alloy rim style (Desert Beadlock, Forged Split-Spoke, Dakar Deep-Dish, Heavy-Duty Steel)
 * - Selectable alloy finish (Satin Black, Machined Alloy, Desert Bronze, Titanium Gunmetal)
 * - Spinning cross-drilled brake rotor + stationary multi-piston painted brake caliper
 * - Telescoping coilover shock strut & lower control arm link
 */
export function buildCustomWheelUnit(
  radius: number,
  width: number,
  wheelStyle: WheelStyleId,
  wheelFinish: WheelFinishId,
  caliperHex: number,
  sideSign: -1 | 1,
  disposables: WheelDisposables,
  vehicleId?: VehicleId
): CustomWheelUnit {
  if (!sharedTreadTex) sharedTreadTex = createTireTreadTexture();
  if (!sharedRotorTex) sharedRotorTex = createBrakeRotorTexture();

  const pivot = new THREE.Group();
  const spinGroup = new THREE.Group();
  pivot.add(spinGroup);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.materials.push(m);
    return m;
  };

  // 1. Rounded-shoulder all-terrain tire via LatheGeometry
  const hw = width * 0.5;
  const rRim = radius * 0.56;
  const rBulge = radius * 0.8;
  const rShoulder = radius * 0.965;
  const tirePts = [
    new THREE.Vector2(rRim, -hw * 0.82),
    new THREE.Vector2(rBulge, -hw * 1.03),
    new THREE.Vector2(rShoulder, -hw * 0.88),
    new THREE.Vector2(radius, -hw * 0.7),
    new THREE.Vector2(radius, hw * 0.7),
    new THREE.Vector2(rShoulder, hw * 0.88),
    new THREE.Vector2(rBulge, hw * 1.03),
    new THREE.Vector2(rRim, hw * 0.82),
  ];
  const tireGeo = trackGeo(new THREE.LatheGeometry(tirePts, 28));
  tireGeo.rotateZ(Math.PI / 2);

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2023,
      roughness: 0.88,
      metalness: 0.04,
      bumpMap: sharedTreadTex,
      bumpScale: 0.048,
      envMapIntensity: 0.45,
    })
  );
  const tireMesh = new THREE.Mesh(tireGeo, tireMat);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  spinGroup.add(tireMesh);

  // Aggressive molded outer sidewall traction lugs (merged into 1 draw call)
  const lugParts: THREE.BufferGeometry[] = [];
  const lugCount = 16;
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const lug = new THREE.BoxGeometry(0.036, 0.046, 0.072);
    lug.rotateX(a);
    lug.translate(
      sideSign * (hw * 0.84),
      Math.cos(a) * (radius * 0.93),
      Math.sin(a) * (radius * 0.93)
    );
    lugParts.push(lug);
  }
  const lugsMesh = new THREE.Mesh(trackGeo(mergeStaticGeos(lugParts)), tireMat);
  spinGroup.add(lugsMesh);

  // 2. Alloy Rim Finish & Accent Materials
  const fp = getFinishParams(wheelFinish);
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: fp.color,
      roughness: fp.roughness,
      metalness: fp.metalness,
      envMapIntensity: 1.25,
    })
  );
  const machinedAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: wheelFinish === 'satin_black' ? 0xcbd2da : 0xe4e8ee,
      roughness: 0.2,
      metalness: 0.92,
      envMapIntensity: 1.35,
    })
  );
  const darkHubMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x141619,
      roughness: 0.45,
      metalness: 0.65,
    })
  );

  // Outer rim barrel & deep inner drum
  const barrelGeo = trackGeo(
    new THREE.CylinderGeometry(rRim * 1.03, rRim * 1.03, width * 0.82, 24, 1, true)
  );
  barrelGeo.rotateZ(Math.PI / 2);
  const barrelMesh = new THREE.Mesh(barrelGeo, rimMat);
  spinGroup.add(barrelMesh);

  const rimLipGeo = trackGeo(new THREE.TorusGeometry(rRim * 1.0, 0.024, 10, 26));
  rimLipGeo.rotateY(Math.PI / 2);
  const rimLip = new THREE.Mesh(rimLipGeo, rimMat);
  rimLip.position.x = sideSign * (hw * 0.78);
  spinGroup.add(rimLip);

  const faceX = sideSign * (hw * 0.6);
  const spokeParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  if (wheelStyle === 'desert_beadlock') {
    // 6-spoke heavy desert star + outer contrast machined beadlock ring with 12 bolts
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spoke = new THREE.BoxGeometry(0.044, rRim * 1.88, 0.068);
      spoke.rotateX(a);
      spoke.translate(faceX, 0, 0);
      spokeParts.push(spoke);
    }
    const lockRing = new THREE.TorusGeometry(rRim * 0.95, 0.028, 8, 24);
    lockRing.rotateY(Math.PI / 2);
    lockRing.translate(sideSign * (hw * 0.81), 0, 0);
    accentParts.push(lockRing);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const bolt = new THREE.CylinderGeometry(0.011, 0.011, 0.026, 6);
      bolt.rotateZ(Math.PI / 2);
      bolt.translate(
        sideSign * (hw * 0.84),
        Math.cos(a) * (rRim * 0.95),
        Math.sin(a) * (rRim * 0.95)
      );
      accentParts.push(bolt);
    }
  } else if (wheelStyle === 'split_spoke' && vehicleId === 'land_cruiser') {
    // Authentic Toyota LC300 GR Sport 6-spoke sculpted gloss-black alloy (no bright outer silver lip!)
    for (let i = 0; i < 6; i++) {
      const baseA = (i / 6) * Math.PI * 2;
      const mainSpoke = new THREE.BoxGeometry(0.052, rRim * 0.96, 0.058);
      mainSpoke.translate(0, rRim * 0.48, 0);
      mainSpoke.rotateX(baseA);
      mainSpoke.translate(faceX + sideSign * 0.012, 0, 0);
      spokeParts.push(mainSpoke);

      // Sculpted Y-branch flare near outer rim barrel
      for (const branchOff of [-0.14, 0.14]) {
        const branch = new THREE.BoxGeometry(0.044, rRim * 0.44, 0.036);
        branch.translate(0, rRim * 0.72, 0);
        branch.rotateX(baseA + branchOff);
        branch.translate(faceX + sideSign * 0.014, 0, 0);
        spokeParts.push(branch);
      }
    }
    // Crisp silver Toyota center cap emblem ring matching Image 1
    const centerEmblemRing = new THREE.TorusGeometry(rRim * 0.16, 0.014, 8, 20);
    centerEmblemRing.rotateY(Math.PI / 2);
    centerEmblemRing.translate(sideSign * (hw * 0.8), 0, 0);
    accentParts.push(centerEmblemRing);
  } else if (wheelStyle === 'split_spoke' && vehicleId === 'nissan_patrol') {
    // Authentic Nissan Patrol V8 Platinum 16-spoke radiating machined-face luxury alloy (matching Image 2!)
    const pocketBack = new THREE.CylinderGeometry(rRim * 0.9, rRim * 0.9, 0.03, 24);
    pocketBack.rotateZ(Math.PI / 2);
    pocketBack.translate(sideSign * (hw * 0.42), 0, 0);
    const pocketMesh = new THREE.Mesh(trackGeo(pocketBack), darkHubMat);
    spinGroup.add(pocketMesh);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const spoke = new THREE.BoxGeometry(0.034, rRim * 0.94, 0.024);
      spoke.translate(0, rRim * 0.47, 0);
      spoke.rotateX(a);
      spoke.translate(faceX + sideSign * 0.016, 0, 0);
      if (i % 2 === 0) accentParts.push(spoke);
      else spokeParts.push(spoke);
    }
    const outerMachinedRing = new THREE.TorusGeometry(rRim * 0.99, 0.016, 8, 28);
    outerMachinedRing.rotateY(Math.PI / 2);
    outerMachinedRing.translate(sideSign * (hw * 0.81), 0, 0);
    accentParts.push(outerMachinedRing);

    const nissanCenterRing = new THREE.TorusGeometry(rRim * 0.17, 0.014, 8, 20);
    nissanCenterRing.rotateY(Math.PI / 2);
    nissanCenterRing.translate(sideSign * (hw * 0.81), 0, 0);
    accentParts.push(nissanCenterRing);
  } else if (wheelStyle === 'split_spoke') {
    // Forged Twin-5 Y-spoke luxury performance alloy
    for (let i = 0; i < 5; i++) {
      const baseA = (i / 5) * Math.PI * 2;
      for (const offset of [-0.15, 0.15]) {
        const a = baseA + offset;
        const spoke = new THREE.BoxGeometry(0.038, rRim * 0.92, 0.036);
        spoke.translate(0, rRim * 0.46, 0);
        spoke.rotateX(a);
        spoke.translate(faceX + sideSign * 0.01, 0, 0);
        spokeParts.push(spoke);
      }
    }
    // Machined center accent ring
    const innerRing = new THREE.TorusGeometry(rRim * 0.99, 0.014, 8, 24);
    innerRing.rotateY(Math.PI / 2);
    innerRing.translate(sideSign * (hw * 0.8), 0, 0);
    accentParts.push(innerRing);
  } else if (wheelStyle === 'deep_dish_rally') {
    // Reinforced Dakar turbo-fan recessed aero dish with 8 cooling ribs
    const dishBack = new THREE.CylinderGeometry(rRim * 0.84, rRim * 0.84, 0.04, 24);
    dishBack.rotateZ(Math.PI / 2);
    dishBack.translate(sideSign * (hw * 0.34), 0, 0);
    spokeParts.push(dishBack);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = new THREE.BoxGeometry(0.08, rRim * 0.48, 0.042);
      rib.translate(0, rRim * 0.62, 0);
      rib.rotateX(a);
      rib.translate(sideSign * (hw * 0.56), 0, 0);
      spokeParts.push(rib);
    }
    const deepLip = new THREE.TorusGeometry(rRim * 0.98, 0.032, 10, 26);
    deepLip.rotateY(Math.PI / 2);
    deepLip.translate(sideSign * (hw * 0.82), 0, 0);
    accentParts.push(deepLip);
  } else {
    // Heavy-Duty Stamped Expedition Steelie with raised center dome & 8 lug perimeter ring
    const steelPlate = new THREE.CylinderGeometry(rRim * 0.94, rRim * 0.94, 0.045, 22);
    steelPlate.rotateZ(Math.PI / 2);
    steelPlate.translate(sideSign * (hw * 0.52), 0, 0);
    spokeParts.push(steelPlate);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ventBoss = new THREE.TorusGeometry(rRim * 0.13, 0.014, 6, 12);
      ventBoss.rotateY(Math.PI / 2);
      ventBoss.translate(
        sideSign * (hw * 0.57),
        Math.cos(a) * (rRim * 0.62),
        Math.sin(a) * (rRim * 0.62)
      );
      accentParts.push(ventBoss);
    }
  }

  // Center hub cap + 6 lug nuts
  const hubCap = new THREE.CylinderGeometry(rRim * 0.27, rRim * 0.3, 0.075, 14);
  hubCap.rotateZ(Math.PI / 2);
  hubCap.translate(sideSign * (hw * 0.68), 0, 0);
  spokeParts.push(hubCap);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lug = new THREE.CylinderGeometry(0.014, 0.014, 0.035, 6);
    lug.rotateZ(Math.PI / 2);
    lug.translate(
      sideSign * (hw * 0.66),
      Math.cos(a) * (rRim * 0.21),
      Math.sin(a) * (rRim * 0.21)
    );
    accentParts.push(lug);
  }

  spinGroup.add(new THREE.Mesh(trackGeo(mergeStaticGeos(spokeParts)), rimMat));
  if (accentParts.length > 0) {
    spinGroup.add(new THREE.Mesh(trackGeo(mergeStaticGeos(accentParts)), machinedAccentMat));
  }

  // Dark center emblem cap
  const emblemCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(rRim * 0.13, rRim * 0.13, 0.025, 14)).rotateZ(Math.PI / 2),
    darkHubMat
  );
  emblemCap.position.x = sideSign * (hw * 0.77);
  spinGroup.add(emblemCap);

  // 3. Spinning Cross-Drilled Steel Brake Rotor (inside rim!)
  const rotorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbec5cd,
      map: sharedRotorTex,
      roughness: 0.32,
      metalness: 0.88,
      envMapIntensity: 1.1,
    })
  );
  const rotorGeo = trackGeo(new THREE.CylinderGeometry(rRim * 0.76, rRim * 0.76, 0.032, 22));
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
  rotorMesh.position.x = sideSign * (hw * 0.14);
  spinGroup.add(rotorMesh);

  // 4. Non-Spinning Multi-Piston Painted Brake Caliper (mounted on pivot, NOT spinGroup!)
  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: caliperHex,
      roughness: 0.26,
      metalness: 0.48,
      envMapIntensity: 1.1,
    })
  );
  const caliper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.088, rRim * 0.44, rRim * 0.34)),
    caliperMat
  );
  caliper.position.set(sideSign * (hw * 0.17), rRim * 0.16, -rRim * 0.56);
  pivot.add(caliper);

  // 5. Telescoping Off-Road Coilover Strut & Lower Control Arm
  const strutMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.32,
      metalness: 0.78,
    })
  );
  const strut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.044, 0.056, 0.62, 10)), strutMat);
  strut.position.set(-sideSign * (hw * 0.92), 0.31, 0);
  pivot.add(strut);

  const armMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x24282e,
      roughness: 0.55,
      metalness: 0.62,
    })
  );
  const controlArm = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.42, 0.06, 0.12)),
    armMat
  );
  controlArm.position.set(-sideSign * (hw * 1.12), -0.02, 0);
  pivot.add(controlArm);

  return { pivot, spinGroup, strut };
}
