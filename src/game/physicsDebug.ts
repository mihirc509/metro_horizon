import * as THREE from 'three';
import type { EmissionDebugPoint } from './desertParticles';
import type { DebugColliderShape } from './destructibles';
import { STATIC_OBSTACLES, terrainHeightFast } from './terrain';
import { VEHICLE_SPECS, type VehicleId, type VehiclePhysicsState } from './types';

export interface DebugWorldContext {
  vehicleId: VehicleId;
  windX: number;
  windZ: number;
  wheelEmitters: readonly EmissionDebugPoint[];
  burstEmitters: readonly EmissionDebugPoint[];
  destructibleColliders: readonly DebugColliderShape[];
}

export interface PhysicsDebugVisualizer {
  group: THREE.Group;
  visible: boolean;
  setVisible: (show: boolean) => void;
  update: (state: VehiclePhysicsState, ctx?: DebugWorldContext) => void;
  dispose: () => void;
}

const _quat = new THREE.Quaternion();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _wFwd = new THREE.Vector3();
const _wRight = new THREE.Vector3();
const _cornerA = new THREE.Vector3();
const _cornerB = new THREE.Vector3();

// Pre-allocated unit cube corners for OBB wireframe rendering
const OBB_CORNERS: [number, number, number][] = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, -1, 1],
  [-1, -1, 1],
  [-1, 1, -1],
  [1, 1, -1],
  [1, 1, 1],
  [-1, 1, 1],
];
const OBB_EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

/**
 * Zero-GC 3D Debug Mode Visualizer displaying:
 *  1. Terrain Contact Info: 4 suspension rays, contact patches, normal load, longitudinal/lateral tire force vectors, CG crosshair
 *  2. Collision Shapes: vehicle OBB wireframe box + nearby STATIC_OBSTACLES cylinders + breakable wooden barriers + bouncing stones
 *  3. Particle Emission Points & Wind Vector: live 4-wheel emitter nodes + velocity streaks + recent impact/landing burst nodes + 3D wind arrow
 */
export function createPhysicsDebugVisualizer(): PhysicsDebugVisualizer {
  const group = new THREE.Group();
  group.visible = false;
  group.renderOrder = 45;

  // Generous pooled line segment buffer (covers vehicle rays/forces/OBB + wind + ~28 nearby colliders)
  const MAX_SEGMENTS = 480;
  const positions = new Float32Array(MAX_SEGMENTS * 2 * 3);
  const colors = new Float32Array(MAX_SEGMENTS * 2 * 3);

  const lineGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  lineGeo.setAttribute('position', posAttr);
  lineGeo.setAttribute('color', colAttr);

  const lineMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.94,
    depthTest: false,
    depthWrite: false,
  });

  const lines = new THREE.LineSegments(lineGeo, lineMat);
  lines.frustumCulled = false;
  lines.renderOrder = 45;
  group.add(lines);

  // 4 terrain contact markers + 1 CG sphere marker + 4 wheel particle emitter markers + 6 burst markers
  const markerGeo = new THREE.SphereGeometry(0.095, 10, 8);
  const contactMats = Array.from({ length: 4 }, () =>
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.95,
    })
  );
  const contactMarkers = contactMats.map((m) => {
    const mesh = new THREE.Mesh(markerGeo, m);
    mesh.renderOrder = 46;
    group.add(mesh);
    return mesh;
  });

  const emitterMats = Array.from({ length: 4 }, () =>
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.92,
    })
  );
  const emitterMarkers = emitterMats.map((m) => {
    const mesh = new THREE.Mesh(markerGeo, m);
    mesh.renderOrder = 47;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  });

  const burstMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.9,
  });
  const burstMarkers = Array.from({ length: 6 }, () => {
    const mesh = new THREE.Mesh(markerGeo, burstMat);
    mesh.renderOrder = 47;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  });

  const cgMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    depthTest: false,
    depthWrite: false,
  });
  const cgMarker = new THREE.Mesh(markerGeo, cgMat);
  cgMarker.scale.setScalar(1.3);
  cgMarker.renderOrder = 47;
  group.add(cgMarker);

  let seg = 0;

  const pushSegment = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    r: number,
    g: number,
    b: number
  ) => {
    if (seg >= MAX_SEGMENTS) return;
    const v = seg * 6;
    positions[v] = ax;
    positions[v + 1] = ay;
    positions[v + 2] = az;
    positions[v + 3] = bx;
    positions[v + 4] = by;
    positions[v + 5] = bz;
    colors[v] = r;
    colors[v + 1] = g;
    colors[v + 2] = b;
    colors[v + 3] = r;
    colors[v + 4] = g;
    colors[v + 5] = b;
    seg++;
  };

  const pushCylinderWire = (
    cx: number,
    baseY: number,
    cz: number,
    radius: number,
    height: number,
    r: number,
    g: number,
    b: number,
    sides = 8
  ) => {
    const topY = baseY + height;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * radius;
      const z0 = cz + Math.sin(a0) * radius;
      const x1 = cx + Math.cos(a1) * radius;
      const z1 = cz + Math.sin(a1) * radius;
      // Bottom ring
      pushSegment(x0, baseY + 0.08, z0, x1, baseY + 0.08, z1, r, g, b);
      // Top ring
      pushSegment(x0, topY, z0, x1, topY, z1, r, g, b);
      // 4 vertical struts
      if (i % 2 === 0) {
        pushSegment(x0, baseY + 0.08, z0, x0, topY, z0, r, g, b);
      }
    }
  };

  const pushBoxWire = (
    cx: number,
    baseY: number,
    cz: number,
    halfW: number,
    height: number,
    halfD: number,
    yaw: number,
    r: number,
    g: number,
    b: number
  ) => {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const toWorld = (lx: number, ly: number, lz: number, out: THREE.Vector3) => {
      out.set(cx + lx * cosY + lz * sinY, baseY + ly, cz - lx * sinY + lz * cosY);
    };
    for (let e = 0; e < OBB_EDGES.length; e++) {
      const [ia, ib] = OBB_EDGES[e];
      const ca = OBB_CORNERS[ia];
      const cb = OBB_CORNERS[ib];
      toWorld(ca[0] * halfW, (ca[1] * 0.5 + 0.5) * height, ca[2] * halfD, _cornerA);
      toWorld(cb[0] * halfW, (cb[1] * 0.5 + 0.5) * height, cb[2] * halfD, _cornerB);
      pushSegment(_cornerA.x, _cornerA.y, _cornerA.z, _cornerB.x, _cornerB.y, _cornerB.z, r, g, b);
    }
  };

  const viz: PhysicsDebugVisualizer = {
    group,
    visible: false,
    setVisible(show: boolean) {
      viz.visible = show;
      group.visible = show;
    },
    update(state: VehiclePhysicsState, ctx?: DebugWorldContext) {
      if (!viz.visible) return;

      seg = 0;
      _quat.set(state.qx, state.qy, state.qz, state.qw);
      _fwd.set(0, 0, -1).applyQuaternion(_quat);
      _right.set(1, 0, 0).applyQuaternion(_quat);
      _up.set(0, 1, 0).applyQuaternion(_quat);

      // ----------------------------------------------------------------------
      // 1. TERRAIN CONTACT INFO: Suspension Rays, Surface Normals & Tire Forces
      // ----------------------------------------------------------------------
      for (let i = 0; i < 4; i++) {
        const w = state.wheels[i];
        const marker = contactMarkers[i];
        const mat = contactMats[i];

        if (w.contact) {
          const r = w.compression > 0.78 ? 1.0 : 0.12;
          const g = w.compression > 0.78 ? 0.58 : 0.95;
          const b = w.compression > 0.78 ? 0.12 : 0.58;
          pushSegment(w.rayOriginX, w.rayOriginY, w.rayOriginZ, w.contactX, w.contactY, w.contactZ, r, g, b);
          mat.color.setRGB(r, g, b);
          marker.position.set(w.contactX, w.contactY, w.contactZ);
          marker.visible = true;
        } else {
          pushSegment(w.rayOriginX, w.rayOriginY, w.rayOriginZ, w.rayEndX, w.rayEndY, w.rayEndZ, 0.96, 0.25, 0.25);
          mat.color.setHex(0xf87171);
          marker.position.set(w.rayEndX, w.rayEndY, w.rayEndZ);
          marker.visible = true;
        }

        // Normal Load Vector (Gold)
        const normScale = w.contact ? Math.min(2.2, w.normalForceN / 7500) : 0;
        if (normScale > 0.02) {
          pushSegment(
            w.contactX,
            w.contactY,
            w.contactZ,
            w.contactX + w.normalX * normScale,
            w.contactY + w.normalY * normScale,
            w.contactZ + w.normalZ * normScale,
            0.98,
            0.76,
            0.16
          );
        }

        const cosS = Math.cos(w.steerAngle);
        const sinS = Math.sin(w.steerAngle);
        _wFwd.copy(_fwd).multiplyScalar(cosS).addScaledVector(_right, -sinS);
        _norm.set(w.normalX, w.normalY, w.normalZ);
        _wFwd.addScaledVector(_norm, -_wFwd.dot(_norm)).normalize();
        _wRight.crossVectors(_wFwd, _norm).normalize();

        // Longitudinal Traction Vector (Sky Blue)
        const longScale = w.contact ? Math.max(-2.2, Math.min(2.2, w.longitudinalForceN / 4200)) : 0;
        if (Math.abs(longScale) > 0.02) {
          pushSegment(
            w.contactX,
            w.contactY + 0.06,
            w.contactZ,
            w.contactX + _wFwd.x * longScale,
            w.contactY + 0.06 + _wFwd.y * longScale,
            w.contactZ + _wFwd.z * longScale,
            0.22,
            0.74,
            0.98
          );
        }

        // Lateral Cornering Vector (Magenta)
        const latScale = w.contact ? Math.max(-2.2, Math.min(2.2, w.lateralForceN / 4200)) : 0;
        if (Math.abs(latScale) > 0.02) {
          pushSegment(
            w.contactX,
            w.contactY + 0.06,
            w.contactZ,
            w.contactX + _wRight.x * latScale,
            w.contactY + 0.06 + _wRight.y * latScale,
            w.contactZ + _wRight.z * latScale,
            0.96,
            0.35,
            0.84
          );
        }
      }

      // CG Crosshair (Amber)
      const cx = state.cgWorldX;
      const cy = state.cgWorldY;
      const cz = state.cgWorldZ;
      const arm = 0.42;
      pushSegment(cx - arm, cy, cz, cx + arm, cy, cz, 1.0, 0.82, 0.25);
      pushSegment(cx, cy - arm, cz, cx, cy + arm, cz, 1.0, 0.82, 0.25);
      pushSegment(cx, cy, cz - arm, cx, cy, cz + arm, 1.0, 0.82, 0.25);
      cgMarker.position.set(cx, cy, cz);

      // ----------------------------------------------------------------------
      // 2. COLLISION SHAPES: Vehicle OBB + Static Obstacles + Destructibles
      // ----------------------------------------------------------------------
      if (ctx) {
        const spec = VEHICLE_SPECS[ctx.vehicleId];
        const halfW = spec.bodyWidth * 0.5;
        const halfL = spec.bodyLength * 0.5;
        const halfH = spec.bodyHeight * 0.46;
        const obbCenterY = halfH + 0.22;

        // Vehicle 3D OBB Wireframe (Cyan)
        for (let e = 0; e < OBB_EDGES.length; e++) {
          const [ia, ib] = OBB_EDGES[e];
          const ca = OBB_CORNERS[ia];
          const cb = OBB_CORNERS[ib];
          _cornerA.set(ca[0] * halfW, obbCenterY + ca[1] * halfH, ca[2] * halfL).applyQuaternion(_quat);
          _cornerB.set(cb[0] * halfW, obbCenterY + cb[1] * halfH, cb[2] * halfL).applyQuaternion(_quat);
          pushSegment(
            state.x + _cornerA.x,
            state.y + _cornerA.y,
            state.z + _cornerA.z,
            state.x + _cornerB.x,
            state.y + _cornerB.y,
            state.z + _cornerB.z,
            0.16,
            0.92,
            0.95
          );
        }

        // Nearby Static Obstacles (Boulders, Gate Pylons, Repair Pillars, Tents, Palms) within 46m
        const STATIC_RANGE_SQ = 46 * 46;
        let drawnStatic = 0;
        for (let i = 0; i < STATIC_OBSTACLES.length && drawnStatic < 10; i++) {
          const obs = STATIC_OBSTACLES[i];
          const dx = obs.x - state.x;
          const dz = obs.z - state.z;
          if (dx * dx + dz * dz > STATIC_RANGE_SQ) continue;
          drawnStatic++;
          const gy = terrainHeightFast(obs.x, obs.z);
          // Gate pylons/pillars in bright Crimson-Red, boulders/tents/palms in Vivid Orange
          const isMetal = obs.kind === 'gate_pylon' || obs.kind === 'pillar';
          pushCylinderWire(
            obs.x,
            gy,
            obs.z,
            obs.radius,
            Math.min(obs.height, 6.0),
            isMetal ? 1.0 : 0.98,
            isMetal ? 0.28 : 0.55,
            isMetal ? 0.28 : 0.14,
            8
          );
        }

        // Nearby Destructible Colliders (Wooden Barriers in Yellow, Gate Wings in Gold, Bouncing Stones in Lime)
        let drawnDestr = 0;
        for (let i = 0; i < ctx.destructibleColliders.length && drawnDestr < 12; i++) {
          const dc = ctx.destructibleColliders[i];
          drawnDestr++;
          if (dc.kind === 'barrier') {
            pushBoxWire(dc.x, dc.y, dc.z, dc.halfWidth, dc.height, 0.38, dc.yaw, 0.98, 0.88, 0.22);
          } else if (dc.kind === 'gate_wing') {
            pushCylinderWire(dc.x, dc.y, dc.z, dc.radius, dc.height, 0.98, 0.72, 0.18, 6);
          } else {
            pushCylinderWire(dc.x, dc.y, dc.z, dc.radius, dc.height, 0.52, 0.96, 0.36, 6);
          }
        }

        // --------------------------------------------------------------------
        // 3. PARTICLE EMISSION POINTS & LIVE 3D WIND VECTOR
        // --------------------------------------------------------------------
        for (let i = 0; i < 4; i++) {
          const em = ctx.wheelEmitters[i];
          const m = emitterMarkers[i];
          if (em && em.active && em.intensity > 0.02) {
            m.visible = true;
            m.position.set(em.x, em.y, em.z);
            const sc = 0.85 + em.intensity * 1.15;
            m.scale.setScalar(sc);
            emitterMats[i].color.setHex(em.intensity > 0.55 ? 0xf59e0b : 0x38bdf8);
            // Emission velocity direction vector
            pushSegment(
              em.x,
              em.y,
              em.z,
              em.x + em.vx * 0.22,
              em.y + Math.max(0.35, em.vy * 0.22),
              em.z + em.vz * 0.22,
              0.36,
              0.84,
              1.0
            );
          } else {
            m.visible = false;
          }
        }

        for (let i = 0; i < burstMarkers.length; i++) {
          const bp = ctx.burstEmitters[i];
          const bm = burstMarkers[i];
          if (bp && bp.active && bp.intensity > 0.04) {
            bm.visible = true;
            bm.position.set(bp.x, bp.y, bp.z);
            bm.scale.setScalar(1.1 + bp.intensity * 1.6);
            pushSegment(bp.x, bp.y, bp.z, bp.x, bp.y + 1.4 * bp.intensity, bp.z, 1.0, 0.52, 0.12);
          } else {
            bm.visible = false;
          }
        }

        // 3D Wind Direction Arrow hovering cleanly above the vehicle roof
        const windMag = Math.hypot(ctx.windX, ctx.windZ);
        if (windMag > 0.2) {
          const wy = state.y + spec.bodyHeight + 1.35;
          const wnx = ctx.windX / windMag;
          const wnz = ctx.windZ / windMag;
          const arrowLen = Math.min(3.4, 0.8 + windMag * 0.14);
          const tipX = state.x + wnx * arrowLen;
          const tipZ = state.z + wnz * arrowLen;
          // Main shaft
          pushSegment(state.x - wnx * 0.5, wy, state.z - wnz * 0.5, tipX, wy, tipZ, 0.45, 0.92, 1.0);
          // Arrowhead barbs
          const perpX = -wnz;
          const perpZ = wnx;
          pushSegment(tipX, wy, tipZ, tipX - wnx * 0.55 + perpX * 0.35, wy, tipZ - wnz * 0.55 + perpZ * 0.35, 0.45, 0.92, 1.0);
          pushSegment(tipX, wy, tipZ, tipX - wnx * 0.55 - perpX * 0.35, wy, tipZ - wnz * 0.55 - perpZ * 0.35, 0.45, 0.92, 1.0);
        }
      } else {
        for (const m of emitterMarkers) m.visible = false;
        for (const bm of burstMarkers) bm.visible = false;
      }

      lineGeo.setDrawRange(0, seg * 2);
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    },
    dispose() {
      lineGeo.dispose();
      lineMat.dispose();
      markerGeo.dispose();
      contactMats.forEach((m) => m.dispose());
      emitterMats.forEach((m) => m.dispose());
      burstMat.dispose();
      cgMat.dispose();
    },
  };

  return viz;
}
