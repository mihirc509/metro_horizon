import * as THREE from 'three';
import {
  GATE_PYLON_HALF_SPAN,
  INITIAL_CHECKPOINTS,
  OASIS_CENTER,
  terrainHeightFast,
} from './terrain';
import type { ImpactMaterial } from './types';

// ============================================================================
// Pooled & Instanced Interactive Destruction System (Zero Heavy Physics Bodies)
//  1. Smaller Bouncing Desert Stones (~68 instanced cobbles that kick/bounce/spin)
//  2. Breakable Wooden Rally Barriers (18 roadside timber barricades -> pooled flying planks)
//  3. Breakaway Race Gate Elements (16 striped breakaway gate wing-flags flanking all 8 gates,
//     while keeping the existing steel pylons solid & intact for gate collision physics!)
// ============================================================================

export interface BouncingStoneState {
  id: number;
  initX: number;
  initZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  radius: number;
  moving: boolean;
  hitCooldown: number;
}

export interface WoodenBarrierState {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  halfWidth: number;
  height: number;
  broken: boolean;
}

export interface BreakawayGateWingState {
  id: string;
  gateId: number;
  side: 'left' | 'right';
  x: number;
  y: number;
  z: number;
  radius: number;
  broken: boolean;
}

export interface FlyingPlankState {
  active: boolean;
  isGateShard: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  sx: number;
  sy: number;
  sz: number;
  age: number;
  maxAge: number;
}

export interface DestructibleHitEvent {
  kind: 'stone' | 'barrier' | 'gate_wing';
  material: ImpactMaterial;
  x: number;
  y: number;
  z: number;
  severity: number; // 0..1
  speedScrubFactor: number; // e.g. 0.94 for wooden barrier
}

export interface DebugColliderShape {
  kind: 'barrier' | 'stone' | 'gate_wing';
  x: number;
  y: number;
  z: number;
  radius: number;
  halfWidth: number;
  height: number;
  yaw: number;
}

export interface DestructiblesStats {
  intactBarriers: number;
  totalBarriers: number;
  intactGateWings: number;
  totalGateWings: number;
  movingStones: number;
  totalStones: number;
  activePlanks: number;
}

// ============================================================================
// Pure-Logic Simulation Core (Unit-Testable in Node without WebGL!)
// ============================================================================

const MAX_FLYING_PLANKS = 96;

/**
 * Deterministic layout of 18 breakable wooden trail barriers along desert rally shoulders,
 * camp edges, and dune turns (strictly clear of direct spawn lane x=0, z=8..-42 and gate centers!).
 */
const BARRIER_LAYOUT: [number, number, number][] = [
  // [x, z, yawRad]
  [-11.5, -18, 0.12],
  [11.5, -26, -0.15],
  [-12.0, -52, 0.22],
  [11.8, -68, -0.18],
  [-24.0, -96, 0.45],
  [18.0, -104, -0.35],
  [28.0, -158, 0.55],
  [56.0, -174, -0.4],
  [88.0, -86, 0.65],
  [116.0, -70, -0.5],
  [146.0, -34, 0.8],
  [168.0, -8, 1.35],
  [112.0, 74, 0.3],
  [82.0, 108, -0.25],
  [-42.0, 126, 0.5],
  [-74.0, 118, -0.45],
  [-118.0, -44, 0.35],
  [24.0, 34, 0.15], // Near camp/repair approach shoulder
];

function createDeterministicStones(): BouncingStoneState[] {
  const stones: BouncingStoneState[] = [];
  let seed = 4291;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Curated near-trail cobbles right along the opening run & rally route for immediate tactile feedback
  const curated: [number, number, number][] = [
    [-4.8, -10, 0.32],
    [5.2, -14, 0.29],
    [-6.2, -24, 0.34],
    [4.4, -30, 0.27],
    [-5.5, -52, 0.35],
    [6.8, -58, 0.31],
    [-8.4, -76, 0.36],
    [7.2, -84, 0.3],
    [-124, -48, 0.35],
    [-138, -58, 0.34],
    [98, 112, 0.31],
    [142, -32, 0.29],
  ];

  let id = 0;
  for (const [sx, sz, rad] of curated) {
    const sy = terrainHeightFast(sx, sz) + rad * 0.72;
    stones.push({
      id: id++,
      initX: sx,
      initZ: sz,
      x: sx,
      y: sy,
      z: sz,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: rand() * Math.PI,
      ry: rand() * Math.PI,
      rz: rand() * Math.PI,
      vrx: 0,
      vry: 0,
      radius: rad,
      moving: false,
      hitCooldown: 0,
    });
  }

  // Scatter 56 additional desert cobbles across dunes, canyon apron & solar road
  for (let i = 0; i < 56; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 26 + rand() * 195;
    const sx = Math.cos(angle) * dist;
    const sz = Math.sin(angle) * dist;

    // Keep clear of spawn pad & deep oasis lake
    if (Math.hypot(sx, sz - 8) < 15) continue;
    const oasisNorm = Math.hypot(
      (sx - OASIS_CENTER.x) / OASIS_CENTER.radiusX,
      (sz - OASIS_CENTER.z) / OASIS_CENTER.radiusZ
    );
    if (oasisNorm < 1.02) continue;

    const rad = 0.22 + rand() * 0.17;
    const sy = terrainHeightFast(sx, sz) + rad * 0.72;
    stones.push({
      id: id++,
      initX: sx,
      initZ: sz,
      x: sx,
      y: sy,
      z: sz,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: rand() * Math.PI,
      ry: rand() * Math.PI,
      rz: rand() * Math.PI,
      vrx: 0,
      vry: 0,
      radius: rad,
      moving: false,
      hitCooldown: 0,
    });
  }

  return stones;
}

export class DestructiblesSimulation {
  public readonly stones: BouncingStoneState[];
  public readonly barriers: WoodenBarrierState[];
  public readonly gateWings: BreakawayGateWingState[];
  public readonly planks: FlyingPlankState[];
  private plankCursor = 0;

  constructor() {
    this.stones = createDeterministicStones();
    this.barriers = BARRIER_LAYOUT.map(([x, z, yaw], i) => ({
      id: `wood_barrier_${i}`,
      x,
      y: terrainHeightFast(x, z),
      z,
      yaw,
      halfWidth: 2.05,
      height: 1.15,
      broken: false,
    }));

    // Breakaway striped chevron wings placed just outside each gate's solid steel pylons (±6.65m)
    // so clipping the outer wing snaps it away dramatically without altering solid steel pylon physics!
    this.gateWings = [];
    for (const cp of INITIAL_CHECKPOINTS) {
      const lx = cp.x - (GATE_PYLON_HALF_SPAN + 1.45);
      const rx = cp.x + (GATE_PYLON_HALF_SPAN + 1.45);
      this.gateWings.push({
        id: `gate_${cp.id}_wing_left`,
        gateId: cp.id,
        side: 'left',
        x: lx,
        y: terrainHeightFast(lx, cp.z),
        z: cp.z,
        radius: 1.15,
        broken: false,
      });
      this.gateWings.push({
        id: `gate_${cp.id}_wing_right`,
        gateId: cp.id,
        side: 'right',
        x: rx,
        y: terrainHeightFast(rx, cp.z),
        z: cp.z,
        radius: 1.15,
        broken: false,
      });
    }

    this.planks = Array.from({ length: MAX_FLYING_PLANKS }, () => ({
      active: false,
      isGateShard: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      sx: 1.2,
      sy: 0.16,
      sz: 0.1,
      age: 0,
      maxAge: 3.5,
    }));
  }

  public reset(): void {
    for (const s of this.stones) {
      s.x = s.initX;
      s.z = s.initZ;
      s.y = terrainHeightFast(s.x, s.z) + s.radius * 0.72;
      s.vx = 0;
      s.vy = 0;
      s.vz = 0;
      s.vrx = 0;
      s.vry = 0;
      s.moving = false;
      s.hitCooldown = 0;
    }
    for (const b of this.barriers) {
      b.broken = false;
    }
    for (const g of this.gateWings) {
      g.broken = false;
    }
    for (const p of this.planks) {
      p.active = false;
      p.y = -999;
    }
  }

  private spawnPlank(
    isGateShard: boolean,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    sx: number,
    sy: number,
    sz: number
  ): void {
    const p = this.planks[this.plankCursor];
    this.plankCursor = (this.plankCursor + 1) % MAX_FLYING_PLANKS;
    p.active = true;
    p.isGateShard = isGateShard;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.rx = Math.random() * Math.PI;
    p.ry = Math.random() * Math.PI;
    p.rz = Math.random() * Math.PI;
    p.vrx = (Math.random() - 0.5) * 12;
    p.vry = (Math.random() - 0.5) * 12;
    p.vrz = (Math.random() - 0.5) * 10;
    p.sx = sx;
    p.sy = sy;
    p.sz = sz;
    p.age = 0;
    p.maxAge = 3.8 + Math.random() * 1.4;
  }

  /**
   * Checks a moving vehicle's footprint against bouncing stones, wooden barriers,
   * and breakaway race gate wings. Returns all triggered hit events (zero heavy physics).
   */
  public checkVehicleHits(
    vxPos: number,
    vyPos: number,
    vzPos: number,
    velX: number,
    velZ: number,
    vehicleRadius: number,
    outEvents: DestructibleHitEvent[]
  ): void {
    const speed = Math.hypot(velX, velZ);
    if (speed < 1.2) return;
    const dirX = velX / speed;
    const dirZ = velZ / speed;

    // 1. Bouncing Desert Stones
    for (let i = 0; i < this.stones.length; i++) {
      const s = this.stones[i];
      if (s.hitCooldown > 0) continue;
      const dx = s.x - vxPos;
      const dz = s.z - vzPos;
      const hitDist = vehicleRadius + s.radius;
      if (dx * dx + dz * dz > hitDist * hitDist) continue;
      if (vyPos - s.y > 2.0) continue; // Airborne jump clears cobbles

      const d = Math.hypot(dx, dz) || 0.001;
      const nx = dx / d;
      const nz = dz / d;
      const launchSpd = Math.min(24, speed * 1.15 + 3.8);
      s.vx = (nx * 0.55 + dirX * 0.65) * launchSpd + (Math.random() - 0.5) * 2.5;
      s.vz = (nz * 0.55 + dirZ * 0.65) * launchSpd + (Math.random() - 0.5) * 2.5;
      s.vy = 2.4 + Math.min(5.5, speed * 0.24) + Math.random() * 1.4;
      s.vrx = (Math.random() - 0.5) * 16;
      s.vry = (Math.random() - 0.5) * 16;
      s.moving = true;
      s.hitCooldown = 0.28;

      outEvents.push({
        kind: 'stone',
        material: 'rock',
        x: s.x,
        y: s.y + 0.15,
        z: s.z,
        severity: Math.min(0.45, speed / 34),
        speedScrubFactor: 0.992,
      });
    }

    // 2. Breakable Wooden Barriers
    for (let i = 0; i < this.barriers.length; i++) {
      const b = this.barriers[i];
      if (b.broken) continue;
      const dx = vxPos - b.x;
      const dz = vzPos - b.z;
      const checkR = vehicleRadius + b.halfWidth;
      if (dx * dx + dz * dz > checkR * checkR) continue;
      if (vyPos - b.y > b.height + 1.4) continue;

      // Project into barrier local frame for accurate bar hit detection
      const cosY = Math.cos(b.yaw);
      const sinY = Math.sin(b.yaw);
      const localX = dx * cosY - dz * sinY;
      const localZ = dx * sinY + dz * cosY;
      if (Math.abs(localX) > b.halfWidth + vehicleRadius * 0.72) continue;
      if (Math.abs(localZ) > 0.45 + vehicleRadius * 0.78) continue;

      b.broken = true;
      // Shatter into 6 pooled flying timber planks & posts!
      const scatterBase = Math.min(18, speed * 0.95 + 3.5);
      for (let k = 0; k < 6; k++) {
        const lateral = ((k - 2.5) / 2.5) * b.halfWidth * 0.85;
        const px = b.x + cosY * lateral;
        const pz = b.z - sinY * lateral;
        const py = b.y + 0.35 + (k % 3) * 0.3;
        const spreadX = (Math.random() - 0.5) * 5.2;
        const spreadZ = (Math.random() - 0.5) * 5.2;
        const isPost = k < 2;
        this.spawnPlank(
          false,
          px,
          py,
          pz,
          dirX * scatterBase + spreadX,
          2.6 + Math.min(5.2, speed * 0.22) + Math.random() * 2.2,
          dirZ * scatterBase + spreadZ,
          isPost ? 0.16 : 1.35,
          isPost ? 1.05 : 0.2,
          isPost ? 0.16 : 0.09
        );
      }

      outEvents.push({
        kind: 'barrier',
        material: 'wood',
        x: b.x,
        y: b.y + 0.7,
        z: b.z,
        severity: Math.min(0.68, 0.24 + speed / 36),
        speedScrubFactor: 0.92,
      });
    }

    // 3. Breakaway Race Gate Chevron Wings (flanking outside the solid steel pylons)
    for (let i = 0; i < this.gateWings.length; i++) {
      const g = this.gateWings[i];
      if (g.broken) continue;
      const dx = vxPos - g.x;
      const dz = vzPos - g.z;
      const hitR = vehicleRadius + g.radius;
      if (dx * dx + dz * dz > hitR * hitR) continue;
      if (vyPos - g.y > 4.2) continue;

      g.broken = true;
      const scatterBase = Math.min(20, speed * 1.05 + 4.0);
      for (let k = 0; k < 5; k++) {
        this.spawnPlank(
          true,
          g.x + (Math.random() - 0.5) * 0.6,
          g.y + 0.8 + k * 0.45,
          g.z + (Math.random() - 0.5) * 0.4,
          dirX * scatterBase + (Math.random() - 0.5) * 6.0,
          3.0 + Math.min(5.5, speed * 0.25) + Math.random() * 2.4,
          dirZ * scatterBase + (Math.random() - 0.5) * 6.0,
          0.95,
          0.26,
          0.08
        );
      }

      outEvents.push({
        kind: 'gate_wing',
        material: 'metal',
        x: g.x,
        y: g.y + 1.2,
        z: g.z,
        severity: Math.min(0.62, 0.22 + speed / 38),
        speedScrubFactor: 0.95,
      });
    }
  }

  public step(dt: number): void {
    // 1. Step bouncing stones with gravity, terrain bounce & rolling friction
    for (let i = 0; i < this.stones.length; i++) {
      const s = this.stones[i];
      if (s.hitCooldown > 0) s.hitCooldown = Math.max(0, s.hitCooldown - dt);
      if (!s.moving) continue;

      s.vy -= 18.5 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.rx += s.vrx * dt;
      s.ry += s.vry * dt;

      const groundY = terrainHeightFast(s.x, s.z) + s.radius * 0.72;
      if (s.y <= groundY) {
        s.y = groundY;
        if (s.vy < -1.4) {
          s.vy = -s.vy * 0.46; // Desert sand restitution bounce
          s.vx *= 0.74;
          s.vz *= 0.74;
          s.vrx *= 0.7;
          s.vry *= 0.7;
        } else {
          s.vy = 0;
          const damp = Math.exp(-4.5 * dt);
          s.vx *= damp;
          s.vz *= damp;
          s.vrx *= damp;
          s.vry *= damp;
          if (Math.hypot(s.vx, s.vz) < 0.16) {
            s.vx = 0;
            s.vz = 0;
            s.vrx = 0;
            s.vry = 0;
            s.moving = false;
          }
        }
      }
    }

    // 2. Step pooled flying wooden planks & breakaway gate shards
    for (let i = 0; i < this.planks.length; i++) {
      const p = this.planks[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.y = -999;
        continue;
      }
      p.vy -= 17.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      const groundY = terrainHeightFast(p.x, p.z) + 0.12;
      if (p.y < groundY) {
        p.y = groundY;
        if (p.vy < -1.5) {
          p.vy = -p.vy * 0.34;
          p.vx *= 0.65;
          p.vz *= 0.65;
          p.vrx *= 0.6;
          p.vry *= 0.6;
          p.vrz *= 0.6;
        } else {
          p.vy = 0;
          const damp = Math.exp(-6.0 * dt);
          p.vx *= damp;
          p.vz *= damp;
          p.vrx *= damp;
          p.vry *= damp;
          p.vrz *= damp;
        }
      }
    }
  }

  public getStats(): DestructiblesStats {
    let intactBarriers = 0;
    for (const b of this.barriers) if (!b.broken) intactBarriers++;
    let intactGateWings = 0;
    for (const g of this.gateWings) if (!g.broken) intactGateWings++;
    let movingStones = 0;
    for (const s of this.stones) if (s.moving) movingStones++;
    let activePlanks = 0;
    for (const p of this.planks) if (p.active) activePlanks++;
    return {
      intactBarriers,
      totalBarriers: this.barriers.length,
      intactGateWings,
      totalGateWings: this.gateWings.length,
      movingStones,
      totalStones: this.stones.length,
      activePlanks,
    };
  }

  public collectNearbyDebugColliders(
    px: number,
    pz: number,
    radiusM: number,
    out: DebugColliderShape[]
  ): void {
    const r2 = radiusM * radiusM;
    for (const b of this.barriers) {
      if (b.broken) continue;
      const dx = b.x - px;
      const dz = b.z - pz;
      if (dx * dx + dz * dz <= r2) {
        out.push({
          kind: 'barrier',
          x: b.x,
          y: b.y,
          z: b.z,
          radius: b.halfWidth,
          halfWidth: b.halfWidth,
          height: b.height,
          yaw: b.yaw,
        });
      }
    }
    for (const g of this.gateWings) {
      if (g.broken) continue;
      const dx = g.x - px;
      const dz = g.z - pz;
      if (dx * dx + dz * dz <= r2) {
        out.push({
          kind: 'gate_wing',
          x: g.x,
          y: g.y,
          z: g.z,
          radius: g.radius,
          halfWidth: g.radius,
          height: 2.6,
          yaw: 0,
        });
      }
    }
    for (const s of this.stones) {
      const dx = s.x - px;
      const dz = s.z - pz;
      if (dx * dx + dz * dz <= r2 * 0.55) {
        out.push({
          kind: 'stone',
          x: s.x,
          y: s.y - s.radius * 0.72,
          z: s.z,
          radius: s.radius,
          halfWidth: s.radius,
          height: s.radius * 2,
          yaw: 0,
        });
      }
    }
  }
}

// ============================================================================
// Three.js Instanced Renderer Wrapper for DestructiblesSimulation
// ============================================================================

export interface DestructibleWorldSystem {
  group: THREE.Group;
  sim: DestructiblesSimulation;
  stepAndSync: (dt: number) => void;
  reset: () => void;
  dispose: () => void;
}

function createHazardStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#efe5d6';
  ctx.fillRect(0, 0, 256, 64);

  // Diagonal crimson rally hazard stripes on weathered desert timber
  ctx.fillStyle = '#b93822';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 4, 64);
    ctx.lineTo(x - 20, 64);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle wood grain & desert dust grime
  ctx.fillStyle = 'rgba(72, 46, 26, 0.16)';
  for (let y = 0; y < 64; y += 6) {
    ctx.fillRect(0, y, 256, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

const _dDummy = new THREE.Object3D();
const _dCol = new THREE.Color();

export function createDestructibleWorldSystem(
  rockTexture: THREE.Texture
): DestructibleWorldSystem {
  const group = new THREE.Group();
  const sim = new DestructiblesSimulation();

  // 1. Instanced Bouncing Desert Stones
  const stoneGeo = new THREE.DodecahedronGeometry(1.0, 1);
  // Subtle deterministic organic rock facet variation
  const sPos = stoneGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const vx = sPos.getX(i);
    const vy = sPos.getY(i);
    const vz = sPos.getZ(i);
    const n = 0.88 + Math.sin(vx * 5.2 + vz * 4.1) * 0.14 + Math.cos(vy * 6.0) * 0.08;
    sPos.setXYZ(i, vx * n, vy * n * 0.78, vz * n);
  }
  stoneGeo.computeVertexNormals();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: rockTexture,
    color: 0xc99c72,
    roughness: 0.92,
    metalness: 0.02,
  });
  const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, sim.stones.length);
  stoneInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  stoneInst.castShadow = true;
  stoneInst.receiveShadow = true;
  for (let i = 0; i < sim.stones.length; i++) {
    const shade = 0.85 + (i % 5) * 0.06;
    stoneInst.setColorAt(i, _dCol.setRGB(shade, shade * 0.94, shade * 0.88));
  }
  if (stoneInst.instanceColor) stoneInst.instanceColor.needsUpdate = true;
  group.add(stoneInst);

  // 2. Instanced Intact Breakable Wooden Barriers (2 posts + 2 striped rails per barrier)
  const hazardTex = createHazardStripeTexture();
  const postGeo = new THREE.BoxGeometry(0.16, 1.15, 0.16);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x6e4a2d,
    roughness: 0.9,
  });
  const barrierPostsInst = new THREE.InstancedMesh(postGeo, postMat, sim.barriers.length * 2);
  barrierPostsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  barrierPostsInst.castShadow = true;
  barrierPostsInst.receiveShadow = true;
  group.add(barrierPostsInst);

  const railGeo = new THREE.BoxGeometry(4.1, 0.24, 0.09);
  const railMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.82,
  });
  const barrierRailsInst = new THREE.InstancedMesh(railGeo, railMat, sim.barriers.length * 2);
  barrierRailsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  barrierRailsInst.castShadow = true;
  barrierRailsInst.receiveShadow = true;
  group.add(barrierRailsInst);

  // 3. Instanced Breakaway Race Gate Chevron Wings (flanking all 8 checkpoints)
  const wingPostGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.5, 6);
  const wingPostMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e26,
    roughness: 0.85,
  });
  const wingPostsInst = new THREE.InstancedMesh(wingPostGeo, wingPostMat, sim.gateWings.length);
  wingPostsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wingPostsInst.castShadow = true;
  group.add(wingPostsInst);

  const wingBoardGeo = new THREE.BoxGeometry(1.7, 0.62, 0.08);
  const wingBoardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    color: 0xffd27d,
    roughness: 0.65,
  });
  const wingBoardsInst = new THREE.InstancedMesh(wingBoardGeo, wingBoardMat, sim.gateWings.length * 2);
  wingBoardsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wingBoardsInst.castShadow = true;
  group.add(wingBoardsInst);

  // 4. Pooled Flying Shattered Planks & Gate Shards (96 instances)
  const plankGeo = new THREE.BoxGeometry(1, 1, 1);
  const plankMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.82,
  });
  const plankInst = new THREE.InstancedMesh(plankGeo, plankMat, MAX_FLYING_PLANKS);
  plankInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  plankInst.frustumCulled = false;
  plankInst.castShadow = true;
  group.add(plankInst);

  const syncAllMatrices = () => {
    // Stones
    for (let i = 0; i < sim.stones.length; i++) {
      const s = sim.stones[i];
      _dDummy.position.set(s.x, s.y, s.z);
      _dDummy.rotation.set(s.rx, s.ry, s.rz);
      _dDummy.scale.setScalar(s.radius);
      _dDummy.updateMatrix();
      stoneInst.setMatrixAt(i, _dDummy.matrix);
    }
    stoneInst.instanceMatrix.needsUpdate = true;

    // Intact wooden barriers
    for (let i = 0; i < sim.barriers.length; i++) {
      const b = sim.barriers[i];
      if (b.broken) {
        _dDummy.position.set(0, -999, 0);
        _dDummy.scale.setScalar(0.0001);
        _dDummy.updateMatrix();
        barrierPostsInst.setMatrixAt(i * 2, _dDummy.matrix);
        barrierPostsInst.setMatrixAt(i * 2 + 1, _dDummy.matrix);
        barrierRailsInst.setMatrixAt(i * 2, _dDummy.matrix);
        barrierRailsInst.setMatrixAt(i * 2 + 1, _dDummy.matrix);
        continue;
      }
      const cosY = Math.cos(b.yaw);
      const sinY = Math.sin(b.yaw);
      const postSpan = b.halfWidth - 0.35;

      // Left & Right timber posts
      _dDummy.scale.set(1, 1, 1);
      _dDummy.rotation.set(0, b.yaw, 0);
      _dDummy.position.set(b.x - cosY * postSpan, b.y + 0.56, b.z + sinY * postSpan);
      _dDummy.updateMatrix();
      barrierPostsInst.setMatrixAt(i * 2, _dDummy.matrix);

      _dDummy.position.set(b.x + cosY * postSpan, b.y + 0.56, b.z - sinY * postSpan);
      _dDummy.updateMatrix();
      barrierPostsInst.setMatrixAt(i * 2 + 1, _dDummy.matrix);

      // Upper & Lower striped horizontal timber rails
      _dDummy.position.set(b.x, b.y + 0.92, b.z);
      _dDummy.updateMatrix();
      barrierRailsInst.setMatrixAt(i * 2, _dDummy.matrix);

      _dDummy.position.set(b.x, b.y + 0.46, b.z);
      _dDummy.updateMatrix();
      barrierRailsInst.setMatrixAt(i * 2 + 1, _dDummy.matrix);
    }
    barrierPostsInst.instanceMatrix.needsUpdate = true;
    barrierRailsInst.instanceMatrix.needsUpdate = true;

    // Breakaway gate chevron wings
    for (let i = 0; i < sim.gateWings.length; i++) {
      const g = sim.gateWings[i];
      if (g.broken) {
        _dDummy.position.set(0, -999, 0);
        _dDummy.scale.setScalar(0.0001);
        _dDummy.updateMatrix();
        wingPostsInst.setMatrixAt(i, _dDummy.matrix);
        wingBoardsInst.setMatrixAt(i * 2, _dDummy.matrix);
        wingBoardsInst.setMatrixAt(i * 2 + 1, _dDummy.matrix);
        continue;
      }
      const tilt = g.side === 'left' ? 0.24 : -0.24;
      _dDummy.scale.set(1, 1, 1);
      _dDummy.rotation.set(0, tilt, 0);
      _dDummy.position.set(g.x, g.y + 1.25, g.z);
      _dDummy.updateMatrix();
      wingPostsInst.setMatrixAt(i, _dDummy.matrix);

      _dDummy.position.set(g.x, g.y + 1.9, g.z);
      _dDummy.updateMatrix();
      wingBoardsInst.setMatrixAt(i * 2, _dDummy.matrix);

      _dDummy.position.set(g.x, g.y + 1.1, g.z);
      _dDummy.updateMatrix();
      wingBoardsInst.setMatrixAt(i * 2 + 1, _dDummy.matrix);
    }
    wingPostsInst.instanceMatrix.needsUpdate = true;
    wingBoardsInst.instanceMatrix.needsUpdate = true;

    // Pooled flying planks
    for (let i = 0; i < sim.planks.length; i++) {
      const p = sim.planks[i];
      if (!p.active) {
        _dDummy.position.set(0, -999, 0);
        _dDummy.scale.setScalar(0.0001);
        _dDummy.updateMatrix();
        plankInst.setMatrixAt(i, _dDummy.matrix);
        continue;
      }
      const fade = p.age > p.maxAge - 0.7 ? Math.max(0.01, (p.maxAge - p.age) / 0.7) : 1;
      _dDummy.position.set(p.x, p.y, p.z);
      _dDummy.rotation.set(p.rx, p.ry, p.rz);
      _dDummy.scale.set(p.sx * fade, p.sy * fade, p.sz * fade);
      _dDummy.updateMatrix();
      plankInst.setMatrixAt(i, _dDummy.matrix);
      plankInst.setColorAt(i, _dCol.setHex(p.isGateShard ? 0xffcb66 : 0xf0ddc4));
    }
    plankInst.instanceMatrix.needsUpdate = true;
    if (plankInst.instanceColor) plankInst.instanceColor.needsUpdate = true;
  };

  syncAllMatrices();

  return {
    group,
    sim,
    stepAndSync(dt: number) {
      sim.step(dt);
      syncAllMatrices();
    },
    reset() {
      sim.reset();
      syncAllMatrices();
    },
    dispose() {
      stoneGeo.dispose();
      stoneMat.dispose();
      postGeo.dispose();
      postMat.dispose();
      railGeo.dispose();
      railMat.dispose();
      wingPostGeo.dispose();
      wingPostMat.dispose();
      wingBoardGeo.dispose();
      wingBoardMat.dispose();
      plankGeo.dispose();
      plankMat.dispose();
      hazardTex.dispose();
    },
  };
}
