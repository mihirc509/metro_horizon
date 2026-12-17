import * as THREE from 'three';
import type { SurfaceType } from './types';

interface ChannelPrev {
  valid: boolean;
  x: number;
  y: number;
  z: number;
  rightX: number;
  rightZ: number;
}

interface TrackSegmentMeta {
  active: boolean;
  age: number;
  life: number;
  baseAlpha: number;
}

export interface TireTrackSystem {
  mesh: THREE.Mesh;
  addWheelSample: (
    channelIdx: number,
    x: number,
    y: number,
    z: number,
    rightX: number,
    rightZ: number,
    contact: boolean,
    slipRatio: number,
    surface: SurfaceType,
    rainWetness: number
  ) => void;
  update: (dt: number) => void;
  clear: () => void;
  dispose: () => void;
}

const MAX_CHANNELS = 28; // 4 player wheels + 24 AI rival wheels (6 opponents)
const MAX_SEGMENTS = 1400; // Persistent ring buffer of terrain-conforming tire rut segments (5600 verts < 65535)
const MIN_STEP_SQ = 0.5 * 0.5; // Commit new quad every ~0.50m of wheel travel
const MAX_STEP_SQ = 3.5 * 3.5; // Break ribbon on teleport or long jump gap
const HALF_WIDTH = 0.25;
const GROUND_LIFT = 0.048;

const _trackColor = new THREE.Color();

/**
 * Zero-GC persistent desert sand tire-track ribbon system using a single indexed
 * BufferGeometry with per-vertex alpha fade and polygonOffset anti-z-fighting.
 */
export function createTireTrackSystem(): TireTrackSystem {
  const vertexCount = MAX_SEGMENTS * 4;
  const indexCount = MAX_SEGMENTS * 6;

  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const alphas = new Float32Array(vertexCount);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = new Uint16Array(indexCount);

  for (let i = 0; i < MAX_SEGMENTS; i++) {
    const v = i * 4;
    const idx = i * 6;
    indices[idx] = v;
    indices[idx + 1] = v + 1;
    indices[idx + 2] = v + 2;
    indices[idx + 3] = v + 2;
    indices[idx + 4] = v + 1;
    indices[idx + 5] = v + 3;

    // U across tire width [0..1] for soft feathered edges & tread rib texture in shader
    uvs[(v + 0) * 2] = 0;
    uvs[(v + 0) * 2 + 1] = 0;
    uvs[(v + 1) * 2] = 1;
    uvs[(v + 1) * 2 + 1] = 0;
    uvs[(v + 2) * 2] = 0;
    uvs[(v + 2) * 2 + 1] = 1;
    uvs[(v + 3) * 2] = 1;
    uvs[(v + 3) * 2 + 1] = 1;

    // Push unused vertices far below terrain
    for (let k = 0; k < 4; k++) {
      positions[(v + k) * 3 + 1] = -999;
      alphas[v + k] = 0;
    }
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colorAttr = new THREE.BufferAttribute(colors, 3);
  const alphaAttr = new THREE.BufferAttribute(alphas, 1);
  const uvAttr = new THREE.BufferAttribute(uvs, 2);

  posAttr.setUsage(THREE.DynamicDrawUsage);
  colorAttr.setUsage(THREE.DynamicDrawUsage);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);

  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('aColor', colorAttr);
  geometry.setAttribute('aAlpha', alphaAttr);
  geometry.setAttribute('uv', uvAttr);
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: `
      attribute vec3 aColor;
      attribute float aAlpha;
      varying vec3 vColor;
      varying float vAlpha;
      varying vec2 vUv;
      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      varying vec2 vUv;
      void main() {
        if (vAlpha <= 0.004) discard;
        // Soft lateral edge feather + subtle dual-block offroad tread lugs
        float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float lug = 0.78 + 0.22 * sin(vUv.y * 18.84955);
        float centerGroove = 1.0 - 0.16 * exp(-pow((vUv.x - 0.5) * 9.0, 2.0));
        float alpha = vAlpha * edge * lug * centerGroove;
        if (alpha <= 0.006) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  const channels: ChannelPrev[] = Array.from({ length: MAX_CHANNELS }, () => ({
    valid: false,
    x: 0,
    y: 0,
    z: 0,
    rightX: 1,
    rightZ: 0,
  }));

  const segments: TrackSegmentMeta[] = Array.from({ length: MAX_SEGMENTS }, () => ({
    active: false,
    age: 0,
    life: 16,
    baseAlpha: 0,
  }));

  let cursor = 0;
  let activeCount = 0;
  let dirtyGeometry = false;
  let dirtyAlpha = false;

  const addWheelSample: TireTrackSystem['addWheelSample'] = (
    channelIdx,
    x,
    y,
    z,
    rightX,
    rightZ,
    contact,
    slipRatio,
    surface,
    rainWetness
  ) => {
    if (channelIdx < 0 || channelIdx >= MAX_CHANNELS) return;
    const prev = channels[channelIdx];

    if (!contact) {
      prev.valid = false;
      return;
    }

    if (!prev.valid) {
      prev.valid = true;
      prev.x = x;
      prev.y = y;
      prev.z = z;
      prev.rightX = rightX;
      prev.rightZ = rightZ;
      return;
    }

    const dx = x - prev.x;
    const dz = z - prev.z;
    const distSq = dx * dx + dz * dz;

    if (distSq > MAX_STEP_SQ) {
      // Break ribbon cleanly across teleport or air gap
      prev.x = x;
      prev.y = y;
      prev.z = z;
      prev.rightX = rightX;
      prev.rightZ = rightZ;
      return;
    }

    if (distSq < MIN_STEP_SQ) return;

    // Pick realistic surface-specific rut shade
    let baseAlpha = 0.48 + Math.min(0.28, Math.abs(slipRatio) * 0.35);
    if (surface === 'asphalt') {
      const slipMag = Math.abs(slipRatio);
      if (slipMag < 0.18) {
        prev.x = x;
        prev.y = y;
        prev.z = z;
        prev.rightX = rightX;
        prev.rightZ = rightZ;
        return;
      }
      _trackColor.setHex(0x1b1d20);
      baseAlpha = Math.min(0.68, slipMag * 0.55);
    } else if (surface === 'wet_sand') {
      _trackColor.setHex(0x284b49);
      baseAlpha = 0.38 + Math.min(0.2, Math.abs(slipRatio) * 0.25);
    } else if (surface === 'mud') {
      _trackColor.setHex(0x3a2515);
      baseAlpha = 0.7 + Math.min(0.24, Math.abs(slipRatio) * 0.28);
    } else if (surface === 'snow') {
      _trackColor.setHex(0x9fb5cc);
      baseAlpha = 0.46 + Math.min(0.24, Math.abs(slipRatio) * 0.25);
    } else if (surface === 'ice') {
      _trackColor.setHex(0xcbe6f7);
      baseAlpha = 0.24 + Math.min(0.25, Math.abs(slipRatio) * 0.3);
    } else if (surface === 'rock') {
      _trackColor.setHex(0x3a2e28);
      baseAlpha = 0.22 + Math.min(0.24, Math.abs(slipRatio) * 0.3);
    } else if (surface === 'gravel') {
      _trackColor.setHex(rainWetness > 0.3 ? 0x453b31 : 0x6f5e4d);
      baseAlpha = 0.42 + Math.min(0.26, Math.abs(slipRatio) * 0.28);
    } else if (surface === 'compacted_sand') {
      _trackColor.setHex(rainWetness > 0.3 ? 0x3b2a1c : 0x624630);
      baseAlpha = 0.44 + Math.min(0.24, Math.abs(slipRatio) * 0.25);
    } else {
      // Deep red-orange UAE sand dunes: crisp shadowed tire ruts!
      _trackColor.setHex(rainWetness > 0.3 ? 0x4b2a18 : 0x7c4524);
      baseAlpha = 0.56 + Math.min(0.28, Math.abs(slipRatio) * 0.3);
    }

    const slot = cursor;
    cursor = (cursor + 1) % MAX_SEGMENTS;
    const meta = segments[slot];
    if (!meta.active) activeCount++;
    meta.active = true;
    meta.age = 0;
    meta.life = surface === 'wet_sand' ? 14.0 : 32.0;
    meta.baseAlpha = baseAlpha;

    const v = slot * 4;
    const py = prev.y + GROUND_LIFT;
    const cy = y + GROUND_LIFT;

    // Vertex 0: prev left
    positions[(v + 0) * 3] = prev.x - prev.rightX * HALF_WIDTH;
    positions[(v + 0) * 3 + 1] = py;
    positions[(v + 0) * 3 + 2] = prev.z - prev.rightZ * HALF_WIDTH;
    // Vertex 1: prev right
    positions[(v + 1) * 3] = prev.x + prev.rightX * HALF_WIDTH;
    positions[(v + 1) * 3 + 1] = py;
    positions[(v + 1) * 3 + 2] = prev.z + prev.rightZ * HALF_WIDTH;
    // Vertex 2: curr left
    positions[(v + 2) * 3] = x - rightX * HALF_WIDTH;
    positions[(v + 2) * 3 + 1] = cy;
    positions[(v + 2) * 3 + 2] = z - rightZ * HALF_WIDTH;
    // Vertex 3: curr right
    positions[(v + 3) * 3] = x + rightX * HALF_WIDTH;
    positions[(v + 3) * 3 + 1] = cy;
    positions[(v + 3) * 3 + 2] = z + rightZ * HALF_WIDTH;

    for (let k = 0; k < 4; k++) {
      colors[(v + k) * 3] = _trackColor.r;
      colors[(v + k) * 3 + 1] = _trackColor.g;
      colors[(v + k) * 3 + 2] = _trackColor.b;
      alphas[v + k] = baseAlpha;
    }

    prev.x = x;
    prev.y = y;
    prev.z = z;
    prev.rightX = rightX;
    prev.rightZ = rightZ;

    dirtyGeometry = true;
    dirtyAlpha = true;
  };

  const update: TireTrackSystem['update'] = (dt) => {
    if (activeCount === 0 && !dirtyGeometry && !dirtyAlpha) return;

    let anyUpdated = dirtyAlpha;
    for (let i = 0; i < MAX_SEGMENTS; i++) {
      const m = segments[i];
      if (!m.active) continue;
      m.age += dt;
      const v = i * 4;
      if (m.age >= m.life) {
        m.active = false;
        activeCount = Math.max(0, activeCount - 1);
        for (let k = 0; k < 4; k++) {
          alphas[v + k] = 0;
          positions[(v + k) * 3 + 1] = -999;
        }
        dirtyGeometry = true;
        anyUpdated = true;
      } else {
        const fade = Math.max(0, 1 - m.age / m.life);
        const a = m.baseAlpha * fade * fade;
        alphas[v] = a;
        alphas[v + 1] = a;
        alphas[v + 2] = a;
        alphas[v + 3] = a;
        anyUpdated = true;
      }
    }

    if (dirtyGeometry) {
      posAttr.needsUpdate = true;
      colorAttr.needsUpdate = true;
      dirtyGeometry = false;
    }
    if (anyUpdated) {
      alphaAttr.needsUpdate = true;
      dirtyAlpha = false;
    }
  };

  const clear = () => {
    for (let c = 0; c < MAX_CHANNELS; c++) {
      channels[c].valid = false;
    }
    for (let i = 0; i < MAX_SEGMENTS; i++) {
      segments[i].active = false;
      const v = i * 4;
      for (let k = 0; k < 4; k++) {
        positions[(v + k) * 3 + 1] = -999;
        alphas[v + k] = 0;
      }
    }
    activeCount = 0;
    cursor = 0;
    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    dirtyGeometry = false;
    dirtyAlpha = false;
  };

  const dispose = () => {
    geometry.dispose();
    material.dispose();
  };

  return {
    mesh,
    addWheelSample,
    update,
    clear,
    dispose,
  };
}
