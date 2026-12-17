import * as THREE from 'three';
import type { VehicleId, VehicleSpec } from './types';

export interface ExtraLowerBodyConfig {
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

export interface ExtraHollowCabinConfig {
  frontBaseZ: number;
  frontRoofZ: number;
  rearBaseZ: number;
  rearRoofZ: number;
  beltY: number;
  roofY: number;
  baseWidth: number;
  roofWidth: number;
  pillarZList: number[];
  roofMat: THREE.Material;
  pillarMat: THREE.Material;
  glassMat: THREE.Material;
  interiorTrimMat: THREE.Material;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
}

export interface ExtraCockpitConfig {
  layout: 'suv' | 'bus' | 'truck';
  cabinWidth: number;
  floorY: number;
  dashY: number;
  dashZ: number;
  driverX: number;
  seatZ: number;
  roofY: number;
  accentHex: number;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
}

export interface ExtraVehicleBuildContext {
  spec: VehicleSpec;
  bodyGroup: THREE.Group;
  axleHalfZ: number;
  archR: number;
  paintMaterial: THREE.MeshPhysicalMaterial;
  matteTrimMat: THREE.MeshStandardMaterial;
  glossBlackMat: THREE.MeshPhysicalMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  skidPlateMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  drlMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  amberMat: THREE.MeshStandardMaterial;
  plateGeo: THREE.BufferGeometry;
  plateMat: THREE.Material;
  revLightGeo: THREE.BufferGeometry;
  headlightMeshes: THREE.Mesh[];
  taillightMeshes: THREE.Mesh[];
  brakeLightMeshes: THREE.Mesh[];
  reverseLightMeshes: THREE.Mesh[];
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  buildHollowLowerBody: (
    cfg: ExtraLowerBodyConfig,
    totalWidth: number,
    bevelThickness: number,
    bevelSize: number,
    paintMat: THREE.Material,
    darkMat: THREE.Material,
    trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
  ) => THREE.Group;
  buildHollowCabin: (cfg: ExtraHollowCabinConfig) => THREE.Group;
  buildCockpitInterior: (cfg: ExtraCockpitConfig) => {
    group: THREE.Group;
    steeringWheel: THREE.Object3D;
  };
  addCurvedFenderFlares: (
    bodyHalfW: number,
    flareMat: THREE.Material,
    tubeRadius?: number,
    archCenterY?: number
  ) => void;
  addMirrorsAndHandles: (
    bodyHalfW: number,
    mirrorY: number,
    mirrorZ: number,
    isDark?: boolean
  ) => void;
  addHighMountBrakeLight: (y: number, z: number, width?: number) => void;
  addRearSpareTire: (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    radius?: number,
    hardCover?: boolean
  ) => void;
}

export interface ExtraVehicleBuildResult {
  frontBumper: THREE.Object3D;
  rearBumper: THREE.Object3D;
  hoodPanel: THREE.Object3D;
  steeringWheel: THREE.Object3D;
}

export function isExtraVehicleId(id: VehicleId): boolean {
  return (
    id === 'mahindra_thar' ||
    id === 'scorpio_s11' ||
    id === 'scorpio_n' ||
    id === 'toyota_fortuner' ||
    id === 'maruti_swift' ||
    id === 'bugatti_chiron' ||
    id === 'bentley_continental'
  );
}

/**
 * Builds sculpted, signature 3D studio PBR models for the 7 expanded fleet icons:
 * Mahindra Thar LX 4x4, Scorpio Classic S11, Scorpio-N Z8L, Toyota Fortuner Legender,
 * Maruti Suzuki Swift Sport, Bugatti Chiron Super Sport, and Bentley Continental GT Speed.
 */
export function buildExtraVehicleModel(
  vehicleId: VehicleId,
  ctx: ExtraVehicleBuildContext
): ExtraVehicleBuildResult | null {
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
  } = ctx;

  // =========================================================================
  // 1. MAHINDRA THAR LX 4x4 (Short-Wheelbase 6-Slot Grille, Round LEDs, Hardtop, Rear Spare)
  // =========================================================================
  if (vehicleId === 'mahindra_thar') {
    bodyGroup.add(
      buildHollowLowerBody(
        {
          rearX: -1.96,
          frontX: 1.98,
          sillY: 0.14,
          beltY: 0.94,
          hoodFrontY: 0.94,
          noseTipY: 0.62,
          rearAxleX: -axleHalfZ,
          frontAxleX: axleHalfZ,
          archRadius: archR,
          archCenterY: 0.04,
          hoodStartX: 0.62,
        },
        1.78,
        0.048,
        0.036,
        paintMaterial,
        matteTrimMat,
        trackGeo
      )
    );

    // Upright boxy removable matte-black hardtop glasshouse
    bodyGroup.add(
      buildHollowCabin({
        frontBaseZ: -0.62,
        frontRoofZ: -0.44,
        rearBaseZ: 1.9,
        rearRoofZ: 1.84,
        beltY: 0.94,
        roofY: 1.72,
        baseWidth: 1.74,
        roofWidth: 1.66,
        pillarZList: [0.46],
        roofMat: matteTrimMat,
        pillarMat: matteTrimMat,
        glassMat,
        interiorTrimMat: matteTrimMat,
        trackGeo,
      })
    );

    const cockpit = buildCockpitInterior({
      layout: 'suv',
      cabinWidth: 1.56,
      floorY: 0.25,
      dashY: 0.86,
      dashZ: -0.6,
      driverX: -0.36,
      seatZ: 0.28,
      roofY: 1.7,
      accentHex: 0xdc2626,
      trackGeo,
      trackMat,
    });
    bodyGroup.add(cockpit.group);

    // Classic flat Thar hood with exposed black side latches & center power bulge
    const hoodPanel = new THREE.Group();
    hoodPanel.position.set(0, 0.96, -1.28);
    const hoodBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.42, 0.075, 1.32)),
      paintMaterial
    );
    const hoodBulge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.68, 0.045, 1.18)),
      paintMaterial
    );
    hoodBulge.position.set(0, 0.048, 0.02);
    hoodPanel.add(hoodBase, hoodBulge);
    for (const side of [-1, 1]) {
      const latch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.06, 0.14)), matteTrimMat);
      latch.position.set(side * 0.72, -0.01, -0.42);
      hoodPanel.add(latch);
    }
    bodyGroup.add(hoodPanel);

    // Iconic Thar 6-slot vertical slatted front grille & rugged steel off-road bumper
    const frontBumper = new THREE.Group();
    frontBumper.position.set(0, 0.44, -2.02);
    const bumperBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.94, 0.28, 0.26)),
      matteTrimMat
    );
    const silverSkid = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.06, 0.18, 0.34)),
      skidPlateMat
    );
    silverSkid.position.set(0, -0.15, 0.08);
    silverSkid.rotation.x = 0.42;

    // 6-slot vertical front grille panel
    const grilleFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.38, 0.48, 0.1)),
      matteTrimMat
    );
    grilleFrame.position.set(0, 0.34, 0.03);
    frontBumper.add(bumperBar, silverSkid, grilleFrame);
    const slotGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.36, 0.12));
    for (let i = 0; i < 6; i++) {
      const sx = -0.35 + i * 0.14;
      const slot = new THREE.Mesh(slotGeo, glossBlackMat);
      slot.position.set(sx, 0.34, 0.01);
      const trimBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.34, 0.125)), chromeMat);
      trimBar.position.set(sx + 0.045, 0.34, 0.008);
      frontBumper.add(slot, trimBar);
    }

    const towRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.45 }));
    for (const side of [-1, 1]) {
      const fog = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.08, 12)).rotateX(Math.PI / 2), headlightMat);
      fog.position.set(side * 0.72, 0.0, -0.11);
      const hook = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.052, 0.018, 8, 12)), towRedMat);
      hook.position.set(side * 0.42, -0.14, -0.11);
      frontBumper.add(fog, hook);
    }
    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, -0.02, -0.135);
    frontPlate.rotation.y = Math.PI;
    frontBumper.add(frontPlate);
    bodyGroup.add(frontBumper);

    // Iconic round Thar LED headlamps with circular DRL halo rings + fender DRL strips
    const hlHousingGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.09, 18)).rotateX(Math.PI / 2);
    const hlBeamGeo = trackGeo(new THREE.CylinderGeometry(0.112, 0.112, 0.105, 16)).rotateX(Math.PI / 2);
    const hlHaloGeo = trackGeo(new THREE.TorusGeometry(0.122, 0.016, 8, 22));
    for (const side of [-1, 1]) {
      const housing = new THREE.Mesh(hlHousingGeo, glossBlackMat);
      housing.position.set(side * 0.56, 0.8, -1.99);
      const beam = new THREE.Mesh(hlBeamGeo, headlightMat);
      beam.position.set(side * 0.56, 0.8, -2.01);
      const halo = new THREE.Mesh(hlHaloGeo, drlMat);
      halo.position.set(side * 0.56, 0.8, -2.05);
      // Square fender-top amber/white DRL strip
      const fenderLed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.04, 0.14)), drlMat);
      fenderLed.position.set(side * 0.84, 0.72, -1.86);
      bodyGroup.add(housing, beam, halo, fenderLed);
      headlightMeshes.push(beam);
    }

    // Chunky rectangular matte-black Thar fenders + rugged rock slider steps
    for (const side of [-1, 1]) {
      const frontFender = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.08, 0.96)), matteTrimMat);
      frontFender.position.set(side * 0.93, 0.68, -axleHalfZ);
      const rearFender = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.08, 0.96)), matteTrimMat);
      rearFender.position.set(side * 0.93, 0.68, axleHalfZ);
      const sideStep = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.065, 1.46)), matteTrimMat);
      sideStep.position.set(side * 0.94, 0.16, 0.0);
      bodyGroup.add(frontFender, rearFender, sideStep);
    }
    addCurvedFenderFlares(0.9, matteTrimMat, 0.082, 0.04);
    addMirrorsAndHandles(0.89, 0.96, -0.5, true);

    // Rear bumper + exposed full-size tailgate spare tire + classic rectangular Thar LED tail lamps
    const rearBumper = new THREE.Group();
    rearBumper.position.set(0, 0.4, 2.02);
    const rBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.26, 0.22)), matteTrimMat);
    const rPlate = new THREE.Mesh(plateGeo, plateMat);
    rPlate.position.set(-0.42, 0.02, 0.115);
    rearBumper.add(rBar, rPlate);
    bodyGroup.add(rearBumper);

    addRearSpareTire(bodyGroup, 0.08, 0.86, 2.08, 0.41, false);
    addHighMountBrakeLight(1.68, 1.92, 0.36);

    for (const side of [-1, 1]) {
      const tlHousing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.32, 0.12)), matteTrimMat);
      tlHousing.position.set(side * 0.84, 0.72, 1.98);
      const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.26, 0.135)), taillightMat);
      tl.position.set(side * 0.84, 0.73, 1.99);
      const brk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.12, 0.14)), brakeLightMat);
      brk.position.set(side * 0.84, 0.66, 1.995);
      const rev = new THREE.Mesh(revLightGeo, reverseLightMat);
      rev.scale.set(0.6, 0.8, 1);
      rev.position.set(side * 0.84, 0.56, 1.995);
      bodyGroup.add(tlHousing, tl, brk, rev);
      taillightMeshes.push(tl);
      brakeLightMeshes.push(brk);
      reverseLightMeshes.push(rev);
    }

    return { frontBumper, rearBumper, hoodPanel, steeringWheel: cockpit.steeringWheel };
  }

  // =========================================================================
  // 2. MAHINDRA SCORPIO CLASSIC S11 (Tall Muscular Stance, Hood Scoop, Toothy Grille, D-Pillar Tower Lights)
  // =========================================================================
  if (vehicleId === 'scorpio_s11') {
    bodyGroup.add(
      buildHollowLowerBody(
        {
          rearX: -2.18,
          frontX: 2.2,
          sillY: 0.14,
          beltY: 0.96,
          hoodFrontY: 0.94,
          noseTipY: 0.6,
          rearAxleX: -axleHalfZ,
          frontAxleX: axleHalfZ,
          archRadius: archR,
          archCenterY: 0.02,
          hoodStartX: 0.74,
        },
        1.82,
        0.056,
        0.04,
        paintMaterial,
        matteTrimMat,
        trackGeo
      )
    );

    // Tall commanding Scorpio S11 glasshouse
    bodyGroup.add(
      buildHollowCabin({
        frontBaseZ: -0.74,
        frontRoofZ: -0.4,
        rearBaseZ: 2.12,
        rearRoofZ: 1.96,
        beltY: 0.96,
        roofY: 1.82,
        baseWidth: 1.78,
        roofWidth: 1.56,
        pillarZList: [0.16, 1.16],
        roofMat: paintMaterial,
        pillarMat: glossBlackMat,
        glassMat,
        interiorTrimMat: matteTrimMat,
        trackGeo,
      })
    );

    const cockpit = buildCockpitInterior({
      layout: 'suv',
      cabinWidth: 1.62,
      floorY: 0.26,
      dashY: 0.88,
      dashZ: -0.72,
      driverX: -0.37,
      seatZ: 0.24,
      roofY: 1.78,
      accentHex: 0xef4444,
      trackGeo,
      trackMat,
    });
    bodyGroup.add(cockpit.group);

    // Signature Scorpio S11 bonnet with iconic center air scoop!
    const hoodPanel = new THREE.Group();
    hoodPanel.position.set(0, 0.97, -1.44);
    const hoodBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.66, 0.08, 1.38)),
      paintMaterial
    );
    const scoopBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.095, 0.62)),
      paintMaterial
    );
    scoopBody.position.set(0, 0.075, -0.04);
    const scoopMouth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.058, 0.08)),
      glossBlackMat
    );
    scoopMouth.position.set(0, 0.075, -0.34);
    hoodPanel.add(hoodBase, scoopBody, scoopMouth);
    bodyGroup.add(hoodPanel);

    // Bold 6-slot vertical chrome-toothed Scorpio Classic grille + aggressive bumper
    const frontBumper = new THREE.Group();
    frontBumper.position.set(0, 0.44, -2.23);
    const bumperMain = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.88, 0.34, 0.26)),
      paintMaterial
    );
    const lowerChin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.76, 0.12, 0.28)),
      matteTrimMat
    );
    lowerChin.position.set(0, -0.17, -0.02);
    const grilleBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.12, 0.38, 0.11)),
      glossBlackMat
    );
    grilleBox.position.set(0, 0.36, 0.01);
    frontBumper.add(bumperMain, lowerChin, grilleBox);

    // 6 iconic chrome vertical tooth slats
    const toothGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.3, 0.13));
    for (let i = 0; i < 6; i++) {
      const tx = -0.375 + i * 0.15;
      const tooth = new THREE.Mesh(toothGeo, chromeMat);
      tooth.position.set(tx, 0.36, -0.01);
      frontBumper.add(tooth);
    }
    for (const side of [-1, 1]) {
      const fogPod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.11, 0.1)), glossBlackMat);
      fogPod.position.set(side * 0.68, -0.02, -0.11);
      const fogLed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.042, 0.11)), drlMat);
      fogLed.position.set(side * 0.68, -0.02, -0.12);
      frontBumper.add(fogPod, fogLed);
    }
    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, -0.04, -0.138);
    frontPlate.rotation.y = Math.PI;
    frontBumper.add(frontPlate);
    bodyGroup.add(frontBumper);

    // Sharp projector headlamps with eyebrow DRL
    for (const side of [-1, 1]) {
      const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.17, 0.13)), glossBlackMat);
      housing.position.set(side * 0.72, 0.82, -2.21);
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.09, 0.14)), headlightMat);
      beam.position.set(side * 0.72, 0.82, -2.22);
      const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.026, 0.145)), drlMat);
      brow.position.set(side * 0.72, 0.89, -2.225);
      bodyGroup.add(housing, beam, brow);
      headlightMeshes.push(beam);
    }

    // Scorpio S11 thick side body cladding, footsteps & roof rails
    for (const side of [-1, 1]) {
      const clad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.24, 1.72)), matteTrimMat);
      clad.position.set(side * 0.92, 0.34, 0.02);
      const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.19, 0.055, 1.82)), glossBlackMat);
      step.position.set(side * 0.94, 0.13, 0.02);
      const roofRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.065, 1.95)), matteTrimMat);
      roofRail.position.set(side * 0.68, 1.87, 0.84);
      bodyGroup.add(clad, step, roofRail);
    }
    addCurvedFenderFlares(0.92, matteTrimMat, 0.072);
    addMirrorsAndHandles(0.91, 0.99, -0.62, false);

    // Rear bumper + iconic full-height vertical D-Pillar Scorpio tower tail lamps!
    const rearBumper = new THREE.Group();
    rearBumper.position.set(0, 0.4, 2.21);
    const rBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.88, 0.3, 0.24)), matteTrimMat);
    const footPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.12, 0.05, 0.26)), skidPlateMat);
    footPad.position.set(0, 0.14, 0.04);
    rearBumper.add(rBar, footPad);
    bodyGroup.add(rearBumper);

    addHighMountBrakeLight(1.8, 2.02, 0.44);

    // Iconic Scorpio vertical D-pillar tower taillights!
    for (const side of [-1, 1]) {
      const lowerPod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.38, 0.12)), glossBlackMat);
      lowerPod.position.set(side * 0.78, 0.82, 2.18);
      const tlLower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.34, 0.135)), taillightMat);
      tlLower.position.set(side * 0.78, 0.82, 2.19);
      // Tall upper D-pillar red reflective LED column (tilts inward flush along D-pillar)
      const dPillarLight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.66, 0.095)), taillightMat);
      dPillarLight.position.set(side * 0.75, 1.36, 2.04);
      dPillarLight.rotation.x = -0.18;
      const brk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.14, 0.14)), brakeLightMat);
      brk.position.set(side * 0.78, 0.9, 2.195);
      const rev = new THREE.Mesh(revLightGeo, reverseLightMat);
      rev.scale.set(0.7, 0.9, 1);
      rev.position.set(side * 0.78, 0.68, 2.195);
      bodyGroup.add(lowerPod, tlLower, dPillarLight, brk, rev);
      taillightMeshes.push(tlLower, dPillarLight);
      brakeLightMeshes.push(brk);
      reverseLightMeshes.push(rev);
    }
    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.position.set(0, 0.76, 2.23);
    bodyGroup.add(rearPlate);

    return { frontBumper, rearBumper, hoodPanel, steeringWheel: cockpit.steeringWheel };
  }

  // =========================================================================
  // 3. MAHINDRA SCORPIO-N Z8L (Modern Big Daddy SUV: 6 Chrome Slats, C-Shape DRL Fangs, Rising Beltline)
  // =========================================================================
  if (vehicleId === 'scorpio_n') {
    bodyGroup.add(
      buildHollowLowerBody(
        {
          rearX: -2.28,
          frontX: 2.3,
          sillY: 0.12,
          beltY: 0.95,
          hoodFrontY: 0.92,
          noseTipY: 0.58,
          rearAxleX: -axleHalfZ,
          frontAxleX: axleHalfZ,
          archRadius: archR,
          archCenterY: 0.02,
          hoodStartX: 0.78,
        },
        1.88,
        0.062,
        0.044,
        paintMaterial,
        matteTrimMat,
        trackGeo
      )
    );

    bodyGroup.add(
      buildHollowCabin({
        frontBaseZ: -0.78,
        frontRoofZ: -0.4,
        rearBaseZ: 2.22,
        rearRoofZ: 1.98,
        beltY: 0.95,
        roofY: 1.74,
        baseWidth: 1.84,
        roofWidth: 1.58,
        pillarZList: [0.18, 1.16],
        roofMat: paintMaterial,
        pillarMat: glossBlackMat,
        glassMat,
        interiorTrimMat: matteTrimMat,
        trackGeo,
      })
    );

    const cockpit = buildCockpitInterior({
      layout: 'suv',
      cabinWidth: 1.66,
      floorY: 0.25,
      dashY: 0.86,
      dashZ: -0.76,
      driverX: -0.38,
      seatZ: 0.24,
      roofY: 1.7,
      accentHex: 0xd97706,
      trackGeo,
      trackMat,
    });
    bodyGroup.add(cockpit.group);

    // Sculpted dual-power-dome Scorpio-N hood
    const hoodPanel = new THREE.Group();
    hoodPanel.position.set(0, 0.95, -1.52);
    const hoodBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.74, 0.075, 1.44)),
      paintMaterial
    );
    const creaseL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.052, 1.32)), paintMaterial);
    creaseL.position.set(-0.44, 0.046, -0.02);
    const creaseR = creaseL.clone();
    creaseR.position.x = 0.44;
    hoodPanel.add(hoodBase, creaseL, creaseR);
    bodyGroup.add(hoodPanel);

    // Scorpio-N Twin-Peaks 6-slat chrome grille + C-shaped bumper DRL fangs + silver skid plate
    const frontBumper = new THREE.Group();
    frontBumper.position.set(0, 0.43, -2.32);
    const bumperMain = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.94, 0.34, 0.26)),
      paintMaterial
    );
    const silverSkid = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.24, 0.16, 0.32)),
      skidPlateMat
    );
    silverSkid.position.set(0, -0.17, 0.06);
    silverSkid.rotation.x = 0.38;
    const grilleBg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.2, 0.4, 0.1)),
      glossBlackMat
    );
    grilleBg.position.set(0, 0.36, 0.01);
    const topChromeBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.52, 0.036, 0.13)),
      chromeMat
    );
    topChromeBar.position.set(0, 0.54, -0.01);
    const twinPeaksEmblem = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.09, 0.14)),
      chromeMat
    );
    twinPeaksEmblem.position.set(0, 0.36, -0.02);
    frontBumper.add(bumperMain, silverSkid, grilleBg, topChromeBar, twinPeaksEmblem);

    const slatGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.32, 0.125));
    for (const sx of [-0.46, -0.32, -0.18, 0.18, 0.32, 0.46]) {
      const slat = new THREE.Mesh(slatGeo, chromeMat);
      slat.position.set(sx, 0.36, -0.008);
      frontBumper.add(slat);
    }

    // Iconic Scorpio-N C-shaped LED DRL fangs around the front fog pods!
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.2, 0.1)), glossBlackMat);
      pod.position.set(side * 0.74, 0.04, -0.1);
      const fangVert = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.18, 0.12)), drlMat);
      fangVert.position.set(side * 0.83, 0.04, -0.115);
      const fangTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.032, 0.12)), drlMat);
      fangTop.position.set(side * 0.74, 0.12, -0.115);
      const fangBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.032, 0.12)), drlMat);
      fangBot.position.set(side * 0.74, -0.04, -0.115);
      frontBumper.add(pod, fangVert, fangTop, fangBot);
    }
    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, -0.04, -0.135);
    frontPlate.rotation.y = Math.PI;
    frontBumper.add(frontPlate);
    bodyGroup.add(frontBumper);

    // Twin-pod LED projector headlamps
    for (const side of [-1, 1]) {
      const hlBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.14, 0.12)), glossBlackMat);
      hlBox.position.set(side * 0.76, 0.83, -2.31);
      const pod1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.07, 0.135)), headlightMat);
      pod1.position.set(side * 0.68, 0.83, -2.32);
      const pod2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.07, 0.135)), headlightMat);
      pod2.position.set(side * 0.86, 0.83, -2.32);
      bodyGroup.add(hlBox, pod1, pod2);
      headlightMeshes.push(pod1, pod2);
    }

    // Iconic Scorpio-N Scorpion-Tail rising chrome window beltline trim + roof rails
    for (const side of [-1, 1]) {
      const beltChrome = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.04, 2.05)), chromeMat);
      beltChrome.position.set(side * 0.94, 0.96, 0.25);
      const stingUp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.44, 0.06)), chromeMat);
      stingUp.position.set(side * 0.92, 1.18, 1.34);
      stingUp.rotation.x = -0.35;
      const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.05, 2.02)), skidPlateMat);
      rail.position.set(side * 0.68, 1.79, 0.82);
      bodyGroup.add(beltChrome, stingUp, rail);
    }
    addCurvedFenderFlares(0.95, matteTrimMat, 0.068);
    addMirrorsAndHandles(0.95, 0.98, -0.64, false);

    // Rear bumper + stacked vertical metallic-red Scorpio-N LED tail blades
    const rearBumper = new THREE.Group();
    rearBumper.position.set(0, 0.4, 2.31);
    const rBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.94, 0.28, 0.24)), matteTrimMat);
    const rSkid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.14, 0.16)), skidPlateMat);
    rSkid.position.set(0, -0.09, 0.09);
    rearBumper.add(rBar, rSkid);
    bodyGroup.add(rearBumper);

    addHighMountBrakeLight(1.73, 2.1, 0.46);
    for (const side of [-1, 1]) {
      const tlMain = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.36, 0.12)), taillightMat);
      tlMain.position.set(side * 0.8, 0.86, 2.28);
      const tlUpper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.56, 0.09)), taillightMat);
      tlUpper.position.set(side * 0.77, 1.32, 2.11);
      tlUpper.rotation.x = -0.27;
      const brk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.09, 0.13)), brakeLightMat);
      brk.position.set(side * 0.72, 0.84, 2.29);
      const rev = new THREE.Mesh(revLightGeo, reverseLightMat);
      rev.position.set(side * 0.56, 0.74, 2.29);
      bodyGroup.add(tlMain, tlUpper, brk, rev);
      taillightMeshes.push(tlMain, tlUpper);
      brakeLightMeshes.push(brk);
      reverseLightMeshes.push(rev);
    }
    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.position.set(0, 0.72, 2.33);
    bodyGroup.add(rearPlate);

    return { frontBumper, rearBumper, hoodPanel, steeringWheel: cockpit.steeringWheel };
  }

  // =========================================================================
  // 4. TOYOTA FORTUNER LEGENDER (Split Trapezoidal Grille, Quad LEDs, Dual-Tone Black Floating Roof)
  // =========================================================================
  if (vehicleId === 'toyota_fortuner') {
    bodyGroup.add(
      buildHollowLowerBody(
        {
          rearX: -2.34,
          frontX: 2.36,
          sillY: 0.12,
          beltY: 0.94,
          hoodFrontY: 0.89,
          noseTipY: 0.54,
          rearAxleX: -axleHalfZ,
          frontAxleX: axleHalfZ,
          archRadius: archR,
          archCenterY: 0.02,
          hoodStartX: 0.82,
        },
        1.86,
        0.065,
        0.046,
        paintMaterial,
        matteTrimMat,
        trackGeo
      )
    );

    // Signature Legender dual-tone contrasting gloss-black floating roof!
    bodyGroup.add(
      buildHollowCabin({
        frontBaseZ: -0.82,
        frontRoofZ: -0.4,
        rearBaseZ: 2.26,
        rearRoofZ: 1.92,
        beltY: 0.94,
        roofY: 1.68,
        baseWidth: 1.82,
        roofWidth: 1.54,
        pillarZList: [0.16, 1.18],
        roofMat: glossBlackMat,
        pillarMat: glossBlackMat,
        glassMat,
        interiorTrimMat: matteTrimMat,
        trackGeo,
      })
    );

    const cockpit = buildCockpitInterior({
      layout: 'suv',
      cabinWidth: 1.64,
      floorY: 0.24,
      dashY: 0.85,
      dashZ: -0.78,
      driverX: -0.38,
      seatZ: 0.24,
      roofY: 1.64,
      accentHex: 0xef4444,
      trackGeo,
      trackMat,
    });
    bodyGroup.add(cockpit.group);

    // Sculpted athletic Fortuner hood
    const hoodPanel = new THREE.Group();
    hoodPanel.position.set(0, 0.93, -1.58);
    const hoodBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.72, 0.072, 1.48)),
      paintMaterial
    );
    const centerDome = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.92, 0.048, 1.38)),
      paintMaterial
    );
    centerDome.position.set(0, 0.046, -0.02);
    hoodPanel.add(hoodBase, centerDome);
    bodyGroup.add(hoodPanel);

    // Aggressive Legender split upper/lower gloss-black trapezoidal mesh grille + sporty chin
    const frontBumper = new THREE.Group();
    frontBumper.position.set(0, 0.42, -2.38);
    const bumperBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.9, 0.34, 0.26)),
      paintMaterial
    );
    const lowerTrap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.42, 0.24, 0.14)),
      glossBlackMat
    );
    lowerTrap.position.set(0, -0.04, -0.09);
    const upperGrille = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.16, 0.22, 0.12)),
      glossBlackMat
    );
    upperGrille.position.set(0, 0.34, -0.04);
    const chromeWing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.48, 0.032, 0.135)),
      chromeMat
    );
    chromeWing.position.set(0, 0.44, -0.05);
    const chinSilver = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.56, 0.065, 0.3)),
      skidPlateMat
    );
    chinSilver.position.set(0, -0.18, -0.05);
    frontBumper.add(bumperBase, lowerTrap, upperGrille, chromeWing, chinSilver);

    for (const side of [-1, 1]) {
      const bezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.12)), glossBlackMat);
      bezel.position.set(side * 0.78, 0.02, -0.09);
      const seqTurn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.032, 0.135)), amberMat);
      seqTurn.position.set(side * 0.78, -0.08, -0.105);
      frontBumper.add(bezel, seqTurn);
    }
    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, -0.02, -0.165);
    frontPlate.rotation.y = Math.PI;
    frontBumper.add(frontPlate);
    bodyGroup.add(frontBumper);

    // Sharp Legender Quad-LED Headlamps with Waterfall L-DRLs
    for (const side of [-1, 1]) {
      const hlBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.115, 0.12)), glossBlackMat);
      hlBox.position.set(side * 0.72, 0.82, -2.37);
      hlBox.rotation.y = -side * 0.14;
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.055, 0.13)), headlightMat);
      beam.position.set(side * 0.72, 0.83, -2.38);
      beam.rotation.y = -side * 0.14;
      const waterfallDrl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.026, 0.135)), drlMat);
      waterfallDrl.position.set(side * 0.72, 0.77, -2.385);
      waterfallDrl.rotation.y = -side * 0.14;
      bodyGroup.add(hlBox, beam, waterfallDrl);
      headlightMeshes.push(beam);
    }

    // Swooping Fortuner chrome window beltline trim + black flush roof rails
    for (const side of [-1, 1]) {
      const beltLine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.038, 2.38)), chromeMat);
      beltLine.position.set(side * 0.92, 0.95, 0.42);
      const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.055, 1.86)), glossBlackMat);
      step.position.set(side * 0.95, 0.12, 0.02);
      bodyGroup.add(beltLine, step);
    }
    addCurvedFenderFlares(0.93, glossBlackMat, 0.064);
    addMirrorsAndHandles(0.93, 0.96, -0.68, true);

    // Sleek Fortuner Legender Rear Tailgate + Smoked Dual-Blade LEDs
    const rearBumper = new THREE.Group();
    rearBumper.position.set(0, 0.39, 2.36);
    const rBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.3, 0.24)), paintMaterial);
    const rDiff = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 0.13, 0.14)), glossBlackMat);
    rDiff.position.set(0, -0.1, 0.09);
    rearBumper.add(rBar, rDiff);
    bodyGroup.add(rearBumper);

    addHighMountBrakeLight(1.66, 2.1, 0.48);
    const rearGarnish = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 0.12, 0.08)), glossBlackMat);
    rearGarnish.position.set(0, 0.88, 2.35);
    bodyGroup.add(rearGarnish);

    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.062, 0.12)), taillightMat);
      tl.position.set(side * 0.66, 0.91, 2.365);
      const brk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.055, 0.125)), brakeLightMat);
      brk.position.set(side * 0.72, 0.84, 2.37);
      const rev = new THREE.Mesh(revLightGeo, reverseLightMat);
      rev.position.set(side * 0.48, 0.84, 2.37);
      bodyGroup.add(tl, brk, rev);
      taillightMeshes.push(tl);
      brakeLightMeshes.push(brk);
      reverseLightMeshes.push(rev);
    }
    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.position.set(0, 0.68, 2.38);
    bodyGroup.add(rearPlate);

    return { frontBumper, rearBumper, hoodPanel, steeringWheel: cockpit.steeringWheel };
  }

  // =========================================================================
  // 5. MARUTI SUZUKI SWIFT SPORT (Compact Hot Hatchback, Hex Honeycomb Grille, Floating Roof, C-Taillights)
  // =========================================================================
  if (vehicleId === 'maruti_swift') {
    bodyGroup.add(
      buildHollowLowerBody(
        {
          rearX: -1.86,
          frontX: 1.9,
          sillY: 0.08,
          beltY: 0.78,
          hoodFrontY: 0.72,
          noseTipY: 0.42,
          rearAxleX: -axleHalfZ,
          frontAxleX: axleHalfZ,
          archRadius: archR,
          archCenterY: 0.01,
          hoodStartX: 0.7,
        },
        1.7,
        0.065,
        0.048,
        paintMaterial,
        glossBlackMat,
        trackGeo
      )
    );

    // Compact sporty hatchback floating-roof glasshouse (blacked-out A/B/C pillars)
    bodyGroup.add(
      buildHollowCabin({
        frontBaseZ: -0.7,
        frontRoofZ: -0.26,
        rearBaseZ: 1.78,
        rearRoofZ: 1.44,
        beltY: 0.78,
        roofY: 1.38,
        baseWidth: 1.66,
        roofWidth: 1.38,
        pillarZList: [0.32],
        roofMat: paintMaterial,
        pillarMat: glossBlackMat,
        glassMat,
        interiorTrimMat: matteTrimMat,
        trackGeo,
      })
    );

    const cockpit = buildCockpitInterior({
      layout: 'suv',
      cabinWidth: 1.48,
      floorY: 0.16,
      dashY: 0.7,
      dashZ: -0.66,
      driverX: -0.34,
      seatZ: 0.2,
      roofY: 1.36,
      accentHex: 0xef4444,
      trackGeo,
      trackMat,
    });
    bodyGroup.add(cockpit.group);

    // Sloped compact Swift clamshell hood
    const hoodPanel = new THREE.Group();
    hoodPanel.position.set(0, 0.76, -1.28);
    const hoodBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.56, 0.065, 1.18)),
      paintMaterial
    );
    hoodBase.rotation.x = 0.065;
    hoodPanel.add(hoodBase);
    bodyGroup.add(hoodPanel);

    // Signature Swift wide hexagonal honeycomb front grille + Sport red front lip pinstripe
    const frontBumper = new THREE.Group();
    frontBumper.position.set(0, 0.34, -1.94);
    const bumperMain = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.74, 0.3, 0.24)),
      paintMaterial
    );
    const hexGrille = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.06, 0.3, 0.11)),
      glossBlackMat
    );
    hexGrille.position.set(0, 0.1, -0.09);
    const sportStripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.52, 0.028, 0.28)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.24, metalness: 0.35 }))
    );
    sportStripe.position.set(0, -0.145, -0.04);
    const frontLip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.76, 0.052, 0.28)),
      glossBlackMat
    );
    frontLip.position.set(0, -0.17, -0.04);
    frontBumper.add(bumperMain, hexGrille, sportStripe, frontLip);

    for (const side of [-1, 1]) {
      const fogPod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.13, 0.1)), glossBlackMat);
      fogPod.position.set(side * 0.66, -0.01, -0.1);
      const fogLamp = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.08, 12)).rotateX(Math.PI / 2), headlightMat);
      fogLamp.position.set(side * 0.66, -0.01, -0.12);
      frontBumper.add(fogPod, fogLamp);
    }
    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.scale.set(0.88, 0.88, 1);
    frontPlate.position.set(0, -0.02, -0.15);
    frontPlate.rotation.y = Math.PI;
    frontBumper.add(frontPlate);
    bodyGroup.add(frontBumper);

    // Swept-back Swift teardrop LED projector headlights
    for (const side of [-1, 1]) {
      const hlBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.14, 0.22)), glossBlackMat);
      hlBox.position.set(side * 0.66, 0.65, -1.84);
      hlBox.rotation.y = -side * 0.28;
      hlBox.rotation.x = 0.14;
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.075, 0.22)), headlightMat);
      beam.position.set(side * 0.66, 0.65, -1.86);
      beam.rotation.y = -side * 0.28;
      const drl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.026, 0.22)), drlMat);
      drl.position.set(side * 0.66, 0.59, -1.86);
      drl.rotation.y = -side * 0.28;
      bodyGroup.add(hlBox, beam, drl);
      headlightMeshes.push(beam);
    }

    addCurvedFenderFlares(0.84, paintMaterial, 0.044, 0.01);
    addMirrorsAndHandles(0.84, 0.82, -0.52, true);

    // Sporty hatchback rear bumper + twin chrome sport exhausts + C-shaped ruby LED taillights
    const rearBumper = new THREE.Group();
    rearBumper.position.set(0, 0.3, 1.88);
    const rBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.26, 0.22)), paintMaterial);
    const rDiff = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.15, 0.14)), glossBlackMat);
    rDiff.position.set(0, -0.08, 0.08);
    const exGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.055, 0.18, 12)).rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const ex = new THREE.Mesh(exGeo, chromeMat);
      ex.position.set(side * 0.56, -0.09, 0.1);
      rearBumper.add(ex);
    }
    rearBumper.add(rBar, rDiff);
    bodyGroup.add(rearBumper);

    addHighMountBrakeLight(1.36, 1.56, 0.38);
    for (const side of [-1, 1]) {
      const tlHousing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.22, 0.12)), glossBlackMat);
      tlHousing.position.set(side * 0.66, 0.72, 1.85);
      const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.17, 0.135)), taillightMat);
      tl.position.set(side * 0.66, 0.72, 1.86);
      const brk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.075, 0.14)), brakeLightMat);
      brk.position.set(side * 0.66, 0.76, 1.865);
      const rev = new THREE.Mesh(revLightGeo, reverseLightMat);
      rev.scale.set(0.75, 0.75, 1);
      rev.position.set(side * 0.66, 0.65, 1.865);
      bodyGroup.add(tlHousing, tl, brk, rev);
      taillightMeshes.push(tl);
      brakeLightMeshes.push(brk);
      reverseLightMeshes.push(rev);
    }
    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.scale.set(0.88, 0.88, 1);
    rearPlate.position.set(0, 0.34, 2.01);
    bodyGroup.add(rearPlate);

    return { frontBumper, rearBumper, hoodPanel, steeringWheel: cockpit.steeringWheel };
  }

  // =========================================================================
  // 6. BUGATTI CHIRON SUPER SPORT (Horseshoe Grille, Swept C-Line Side Ducts, Low Canopy, Active Wing, Laser Lightbar)
  // =========================================================================
  if (vehicleId === 'bugatti_chiron') {
    const carbonMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x101319,
        roughness: 0.22,
        metalness: 0.45,
        clearcoat: 0.8,
        envMapIntensity: 1.45,
      })
    );

    // Razor-low, ultra-wide sculpted mid-engine hypercar lower hull
    bodyGroup.add(
      buildHollowLowerBody(
        {
          rearX: -2.24,
          frontX: 2.24,
          sillY: 0.04,
          beltY: 0.68,
          hoodFrontY: 0.56,
          noseTipY: 0.28,
          rearAxleX: -axleHalfZ,
          frontAxleX: axleHalfZ,
          archRadius: archR,
          archCenterY: 0.01,
          hoodStartX: 0.96,
        },
        2.02,
        0.072,
        0.052,
        paintMaterial,
        carbonMat,
        trackGeo
      )
    );

    // Sleek low fighter-jet teardrop canopy (mid-engine fastback)
    bodyGroup.add(
      buildHollowCabin({
        frontBaseZ: -0.96,
        frontRoofZ: -0.22,
        rearBaseZ: 1.48,
        rearRoofZ: 0.72,
        beltY: 0.68,
        roofY: 1.15,
        baseWidth: 1.76,
        roofWidth: 1.24,
        pillarZList: [0.36],
        roofMat: carbonMat,
        pillarMat: carbonMat,
        glassMat,
        interiorTrimMat: matteTrimMat,
        trackGeo,
      })
    );

    const cockpit = buildCockpitInterior({
      layout: 'suv',
      cabinWidth: 1.54,
      floorY: 0.09,
      dashY: 0.58,
      dashZ: -0.84,
      driverX: -0.36,
      seatZ: 0.22,
      roofY: 1.13,
      accentHex: 0x0284c7,
      trackGeo,
      trackMat,
    });
    bodyGroup.add(cockpit.group);

    // Sculpted low front aero bonnet with center Bugatti spine crease
    const hoodPanel = new THREE.Group();
    hoodPanel.position.set(0, 0.62, -1.58);
    const hoodBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.78, 0.055, 1.26)),
      paintMaterial
    );
    hoodBase.rotation.x = 0.14;
    const spine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.035, 1.24)), chromeMat);
    spine.position.set(0, 0.032, 0);
    spine.rotation.x = 0.14;
    hoodPanel.add(hoodBase, spine);
    bodyGroup.add(hoodPanel);

    // Exposed carbon W16 mid-engine deck + iconic dorsal center spine fin
    const engineDeck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.88, 0.22, 1.28)),
      carbonMat
    );
    engineDeck.position.set(0, 0.72, 1.52);
    const dorsalFin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.045, 0.18, 1.56)),
      chromeMat
    );
    dorsalFin.position.set(0, 0.92, 1.18);
    dorsalFin.rotation.x = -0.18;
    bodyGroup.add(engineDeck, dorsalFin);

    // ICONIC BUGATTI SWEPT CHROME C-LINE SIDE AIR-DUCT ARCS!
    const cArcGeo = trackGeo(new THREE.TorusGeometry(0.46, 0.038, 10, 26, Math.PI * 1.18));
    cArcGeo.rotateY(Math.PI / 2);
    for (const side of [-1, 1]) {
      const cArc = new THREE.Mesh(cArcGeo, chromeMat);
      cArc.position.set(side * 1.025, 0.62, 0.36);
      cArc.rotation.x = -Math.PI * 0.56;
      const intakeScoop = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.14, 0.44, 0.62)),
        carbonMat
      );
      intakeScoop.position.set(side * 0.99, 0.54, 0.62);
      // Carbon rear fender quarter wrap (two-tone Chiron signature!)
      const rearHaunch = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.18, 0.46, 1.48)),
        carbonMat
      );
      rearHaunch.position.set(side * 0.98, 0.5, 1.42);
      bodyGroup.add(cArc, intakeScoop, rearHaunch);
    }

    // ICONIC BUGATTI HORSESHOE FRONT GRILLE + Twin Carbon Aero Intakes + Splitter
    const frontBumper = new THREE.Group();
    frontBumper.position.set(0, 0.28, -2.28);
    const splitter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.08, 0.055, 0.36)),
      carbonMat
    );
    splitter.position.set(0, -0.16, -0.06);
    const bumperBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.02, 0.26, 0.24)),
      paintMaterial
    );
    // Center Horseshoe chrome arch + dark mesh core
    const horseshoeRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.24, 0.032, 10, 22, Math.PI * 1.35)),
      chromeMat
    );
    horseshoeRing.position.set(0, 0.05, -0.13);
    horseshoeRing.rotation.z = -Math.PI * 0.175;
    const horseshoeCore = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.22, 0.2, 0.09, 18)).rotateX(Math.PI / 2),
      carbonMat
    );
    horseshoeCore.position.set(0, 0.04, -0.1);
    const bugattiBadge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 0.06, 0.04)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.22, metalness: 0.4 }))
    );
    bugattiBadge.position.set(0, 0.24, -0.14);
    frontBumper.add(splitter, bumperBody, horseshoeRing, horseshoeCore, bugattiBadge);

    for (const side of [-1, 1]) {
      const airIntake = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.62, 0.2, 0.12)),
        carbonMat
      );
      airIntake.position.set(side * 0.66, -0.02, -0.11);
      frontBumper.add(airIntake);
    }
    bodyGroup.add(frontBumper);

    // Piercing Chiron Quad-LED Rectangular Eye Headlamps
    for (const side of [-1, 1]) {
      const hlTray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.085, 0.14)), carbonMat);
      hlTray.position.set(side * 0.72, 0.56, -2.22);
      hlTray.rotation.y = -side * 0.16;
      bodyGroup.add(hlTray);
      for (let k = 0; k < 4; k++) {
        const quadEye = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.082, 0.048, 0.15)),
          headlightMat
        );
        quadEye.position.set(side * (0.56 + k * 0.105), 0.56, -2.235);
        bodyGroup.add(quadEye);
        if (k === 1) headlightMeshes.push(quadEye);
      }
    }

    // Elevated Active Hydraulic Rear Aero Wing
    const wingBlade = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.88, 0.05, 0.34)),
      carbonMat
    );
    wingBlade.position.set(0, 1.06, 2.08);
    wingBlade.rotation.x = 0.12;
    wingBlade.castShadow = true;
    bodyGroup.add(wingBlade);
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.28, 0.16)), chromeMat);
      strut.position.set(side * 0.54, 0.91, 2.02);
      const endPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.14, 0.38)), paintMaterial);
      endPlate.position.set(side * 0.94, 1.05, 2.08);
      bodyGroup.add(strut, endPlate);
    }

    addMirrorsAndHandles(0.98, 0.72, -0.54, true);

    // Massive Carbon Rear Diffuser + Quad Center Titanium Exhausts + Full-Width Laser LED Tailbar
    const rearBumper = new THREE.Group();
    rearBumper.position.set(0, 0.28, 2.26);
    const rearCavity = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.96, 0.44, 0.2)),
      carbonMat
    );
    rearCavity.position.set(0, 0.12, 0);
    const diffuser = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.84, 0.18, 0.28)),
      carbonMat
    );
    diffuser.position.set(0, -0.12, 0.06);
    rearBumper.add(rearCavity, diffuser);

    const exGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.06, 0.2, 14)).rotateX(Math.PI / 2);
    for (const exX of [-0.24, -0.1, 0.1, 0.24]) {
      const tip = new THREE.Mesh(exGeo, chromeMat);
      tip.position.set(exX, -0.05, 0.14);
      rearBumper.add(tip);
    }
    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.scale.set(0.85, 0.85, 1);
    rearPlate.position.set(0, 0.16, 0.115);
    rearBumper.add(rearPlate);
    bodyGroup.add(rearBumper);

    // Signature Chiron razor-thin continuous 1.8m full-width laser red LED tailbar!
    const laserBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.88, 0.042, 0.1)),
      taillightMat
    );
    laserBar.position.set(0, 0.68, 2.27);
    const brkBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.76, 0.028, 0.11)),
      brakeLightMat
    );
    brkBar.position.set(0, 0.64, 2.275);
    const revCenter = new THREE.Mesh(revLightGeo, reverseLightMat);
    revCenter.position.set(0, 0.56, 2.275);
    bodyGroup.add(laserBar, brkBar, revCenter);
    taillightMeshes.push(laserBar);
    brakeLightMeshes.push(brkBar);
    reverseLightMeshes.push(revCenter);
    addHighMountBrakeLight(0.95, 1.84, 0.34);

    return { frontBumper, rearBumper, hoodPanel, steeringWheel: cockpit.steeringWheel };
  }

  // =========================================================================
  // 7. BENTLEY CONTINENTAL GT SPEED (Wide Chrome Matrix Grille, Twin Circular Jewel LEDs, Fastback Coupe, Oval Exhausts)
  // =========================================================================
  if (vehicleId === 'bentley_continental') {
    bodyGroup.add(
      buildHollowLowerBody(
        {
          rearX: -2.36,
          frontX: 2.38,
          sillY: 0.07,
          beltY: 0.76,
          hoodFrontY: 0.72,
          noseTipY: 0.44,
          rearAxleX: -axleHalfZ,
          frontAxleX: axleHalfZ,
          archRadius: archR,
          archCenterY: 0.01,
          hoodStartX: 0.94,
        },
        1.94,
        0.072,
        0.052,
        paintMaterial,
        glossBlackMat,
        trackGeo
      )
    );

    // Sweeping British 2-door fastback coupe roofline
    bodyGroup.add(
      buildHollowCabin({
        frontBaseZ: -0.94,
        frontRoofZ: -0.26,
        rearBaseZ: 1.98,
        rearRoofZ: 1.18,
        beltY: 0.76,
        roofY: 1.29,
        baseWidth: 1.82,
        roofWidth: 1.4,
        pillarZList: [0.44],
        roofMat: paintMaterial,
        pillarMat: chromeMat,
        glassMat,
        interiorTrimMat: matteTrimMat,
        trackGeo,
      })
    );

    const cockpit = buildCockpitInterior({
      layout: 'suv',
      cabinWidth: 1.62,
      floorY: 0.14,
      dashY: 0.66,
      dashZ: -0.84,
      driverX: -0.37,
      seatZ: 0.26,
      roofY: 1.26,
      accentHex: 0xd97706,
      trackGeo,
      trackMat,
    });
    bodyGroup.add(cockpit.group);

    // Long aristocratic Bentley sculpted bonnet + chrome Flying-B badge
    const hoodPanel = new THREE.Group();
    hoodPanel.position.set(0, 0.77, -1.64);
    const hoodBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.76, 0.072, 1.44)),
      paintMaterial
    );
    hoodBase.rotation.x = 0.04;
    const powerV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.042, 1.36)), paintMaterial);
    powerV.position.set(0, 0.042, 0.0);
    const flyingB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.048, 0.08)), chromeMat);
    flyingB.position.set(0, 0.052, -0.68);
    hoodPanel.add(hoodBase, powerV, flyingB);
    bodyGroup.add(hoodPanel);

    // Iconic wide upright Bentley chrome diamond-matrix grille + chrome lower mesh intakes
    const frontBumper = new THREE.Group();
    frontBumper.position.set(0, 0.36, -2.41);
    const bumperMain = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.96, 0.3, 0.24)),
      paintMaterial
    );
    const grilleBezel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.94, 0.42, 0.12)),
      chromeMat
    );
    grilleBezel.position.set(0, 0.2, -0.06);
    const grilleMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.84, 0.34, 0.13)),
      glossBlackMat
    );
    grilleMesh.position.set(0, 0.2, -0.065);
    // Fine chrome matrix vertical/horizontal bars
    for (let i = -3; i <= 3; i++) {
      const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.33, 0.14)), chromeMat);
      bar.position.set(i * 0.11, 0.2, -0.07);
      frontBumper.add(bar);
    }
    const lowerChromeLip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.88, 0.042, 0.26)),
      chromeMat
    );
    lowerChromeLip.position.set(0, -0.14, -0.04);
    frontBumper.add(bumperMain, grilleBezel, grilleMesh, lowerChromeLip);

    for (const side of [-1, 1]) {
      const sideVent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.1)), glossBlackMat);
      sideVent.position.set(side * 0.72, -0.02, -0.1);
      frontBumper.add(sideVent);
    }
    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, -0.04, -0.135);
    frontPlate.rotation.y = Math.PI;
    frontBumper.add(frontPlate);
    bodyGroup.add(frontBumper);

    // ICONIC BENTLEY QUAD CIRCULAR CUT-CRYSTAL LED JEWEL HEADLAMPS (Large outer + Smaller inner pair!)
    const outerRingGeo = trackGeo(new THREE.TorusGeometry(0.115, 0.018, 10, 22));
    const outerCoreGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 18)).rotateX(Math.PI / 2);
    const innerRingGeo = trackGeo(new THREE.TorusGeometry(0.078, 0.014, 10, 20));
    const innerCoreGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.08, 16)).rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const oRing = new THREE.Mesh(outerRingGeo, drlMat);
      oRing.position.set(side * 0.78, 0.66, -2.39);
      const oCore = new THREE.Mesh(outerCoreGeo, headlightMat);
      oCore.position.set(side * 0.78, 0.66, -2.36);

      const iRing = new THREE.Mesh(innerRingGeo, drlMat);
      iRing.position.set(side * 0.56, 0.64, -2.4);
      const iCore = new THREE.Mesh(innerCoreGeo, headlightMat);
      iCore.position.set(side * 0.56, 0.64, -2.37);

      bodyGroup.add(oRing, oCore, iRing, iCore);
      headlightMeshes.push(oCore, iCore);
    }

    // Gleaming chrome lower side spears + sculpted muscular rear haunches
    for (const side of [-1, 1]) {
      const spear = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.044, 2.38)), chromeMat);
      spear.position.set(side * 0.985, 0.24, 0.02);
      const haunch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.34, 1.32)), paintMaterial);
      haunch.position.set(side * 0.96, 0.62, 1.38);
      bodyGroup.add(spear, haunch);
    }
    addMirrorsAndHandles(0.96, 0.8, -0.58, false);

    // Bentley rear trunk deck + signature elliptical ruby oval LED taillights + twin large oval chrome exhausts
    const rearBumper = new THREE.Group();
    rearBumper.position.set(0, 0.32, 2.4);
    const rBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.94, 0.28, 0.24)), paintMaterial);
    const rValance = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 0.13, 0.16)), glossBlackMat);
    rValance.position.set(0, -0.09, 0.08);
    // Iconic Bentley large twin oval chrome exhaust tips!
    const ovalExGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.2, 16)).rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const ex = new THREE.Mesh(ovalExGeo, chromeMat);
      ex.scale.set(1.65, 0.82, 1);
      ex.position.set(side * 0.62, -0.09, 0.12);
      rearBumper.add(ex);
    }
    rearBumper.add(rBar, rValance);
    bodyGroup.add(rearBumper);

    // Signature Bentley elliptical oval LED taillights framed in chrome rings!
    const ovalBezelGeo = trackGeo(new THREE.TorusGeometry(0.125, 0.02, 10, 22));
    const ovalLensGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 18)).rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const bezel = new THREE.Mesh(ovalBezelGeo, chromeMat);
      bezel.scale.set(1.85, 0.72, 1);
      bezel.position.set(side * 0.66, 0.7, 2.39);
      const lens = new THREE.Mesh(ovalLensGeo, taillightMat);
      lens.scale.set(1.85, 0.72, 1);
      lens.position.set(side * 0.66, 0.7, 2.36);
      const brk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.06, 0.08)), brakeLightMat);
      brk.position.set(side * 0.66, 0.7, 2.395);
      const rev = new THREE.Mesh(revLightGeo, reverseLightMat);
      rev.scale.set(0.8, 0.75, 1);
      rev.position.set(side * 0.42, 0.68, 2.395);
      bodyGroup.add(bezel, lens, brk, rev);
      taillightMeshes.push(lens);
      brakeLightMeshes.push(brk);
      reverseLightMeshes.push(rev);
    }
    addHighMountBrakeLight(1.24, 1.48, 0.44);
    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.position.set(0, 0.36, 2.53);
    bodyGroup.add(rearPlate);

    return { frontBumper, rearBumper, hoodPanel, steeringWheel: cockpit.steeringWheel };
  }

  return null;
}
