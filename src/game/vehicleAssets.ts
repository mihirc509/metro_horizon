import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { VehicleCategory, VehicleId } from './types';

export interface VehicleGlbNodeMap {
  body: string;
  wheelFL: string;
  wheelFR: string;
  wheelRL: string;
  wheelRR: string;
  steeringWheel: string;
  brakeLights: string;
  reverseLights: string;
  headlights: string;
}

export interface VehicleAssetManifestEntry {
  id: VehicleId;
  displayName: string;
  category: VehicleCategory;
  glbPath: string;
  license: string;
  attribution: string;
  /**
   * Set to true once a licensed .glb matching the node contract is placed at glbPath.
   * When false, the runtime uses the high-detail sculpted studio PBR rig without issuing 404 fetches.
   */
  glbAvailable: boolean;
  targetLengthM: number;
  targetWidthM: number;
  targetHeightM: number;
  nodeMap: VehicleGlbNodeMap;
}

const STANDARD_NODE_MAP: VehicleGlbNodeMap = {
  body: 'Chassis_Body',
  wheelFL: 'Wheel_FL',
  wheelFR: 'Wheel_FR',
  wheelRL: 'Wheel_RL',
  wheelRR: 'Wheel_RR',
  steeringWheel: 'Interior_SteeringWheel',
  brakeLights: 'Light_Brake',
  reverseLights: 'Light_Reverse',
  headlights: 'Light_Head',
};

/**
 * Manifest for drop-in licensed GLB/GLTF automotive models.
 * Keeps gameplay 100% unblocked and zero-404 while supporting immediate GLB activation
 * whenever licensed studio .glb files are placed under /public/models/vehicles/.
 */
export const VEHICLE_ASSET_MANIFEST: Record<VehicleId, VehicleAssetManifestEntry> = {
  land_cruiser: {
    id: 'land_cruiser',
    displayName: 'Apex Cruiser 300',
    category: 'suv',
    glbPath: '/models/vehicles/apex_cruiser_300.glb',
    license: 'Original Procedural Studio Mesh',
    attribution: 'Original Sculpted PBR Mesh',
    glbAvailable: false,
    targetLengthM: 4.98,
    targetWidthM: 1.98,
    targetHeightM: 1.94,
    nodeMap: STANDARD_NODE_MAP,
  },
  nissan_patrol: {
    id: 'nissan_patrol',
    displayName: 'Horizon Armada V8',
    category: 'suv',
    glbPath: '/models/vehicles/horizon_armada_v8.glb',
    license: 'Original Procedural Studio Mesh',
    attribution: 'Original Sculpted PBR Mesh',
    glbAvailable: false,
    targetLengthM: 5.17,
    targetWidthM: 2.0,
    targetHeightM: 1.96,
    nodeMap: STANDARD_NODE_MAP,
  },
  mahindra_thar: {
    id: 'mahindra_thar',
    displayName: 'Kalahari Trail 4x4',
    category: 'suv',
    glbPath: '/models/vehicles/kalahari_trail_4x4.glb',
    license: 'Original Procedural Studio Mesh',
    attribution: 'Original Sculpted PBR Mesh',
    glbAvailable: false,
    targetLengthM: 4.18,
    targetWidthM: 1.88,
    targetHeightM: 1.86,
    nodeMap: STANDARD_NODE_MAP,
  },
  scorpio_s11: {
    id: 'scorpio_s11',
    displayName: 'Stinger Classic S11',
    category: 'suv',
    glbPath: '/models/vehicles/stinger_classic_s11.glb',
    license: 'Original Procedural Studio Mesh',
    attribution: 'Original Sculpted PBR Mesh',
    glbAvailable: false,
    targetLengthM: 4.52,
    targetWidthM: 1.88,
    targetHeightM: 1.94,
    nodeMap: STANDARD_NODE_MAP,
  },
  scorpio_n: {
    id: 'scorpio_n',
    displayName: 'Stinger X-Line AWD',
    category: 'suv',
    glbPath: '/models/vehicles/stinger_xline_awd.glb',
    license: 'Original Procedural Studio Mesh',
    attribution: 'Original Sculpted PBR Mesh',
    glbAvailable: false,
    targetLengthM: 4.72,
    targetWidthM: 1.96,
    targetHeightM: 1.88,
    nodeMap: STANDARD_NODE_MAP,
  },
  toyota_fortuner: {
    id: 'toyota_fortuner',
    displayName: 'Vanguard Legender',
    category: 'suv',
    glbPath: '/models/vehicles/vanguard_legender.glb',
    license: 'Original Procedural Studio Mesh',
    attribution: 'Original Sculpted PBR Mesh',
    glbAvailable: false,
    targetLengthM: 4.84,
    targetWidthM: 1.92,
    targetHeightM: 1.85,
    nodeMap: STANDARD_NODE_MAP,
  },
  maruti_swift: {
    id: 'maruti_swift',
    displayName: 'Sprint RS Turbo',
    category: 'hatchback',
    glbPath: '/models/vehicles/sprint_rs_turbo.glb',
    license: 'Original Procedural Studio Mesh',
    attribution: 'Original Sculpted PBR Mesh',
    glbAvailable: false,
    targetLengthM: 3.92,
    targetWidthM: 1.76,
    targetHeightM: 1.5,
    nodeMap: STANDARD_NODE_MAP,
  },
  bentley_continental: {
    id: 'bentley_continental',
    displayName: 'Monarch GT W12',
    category: 'luxury_gt',
    glbPath: '/models/vehicles/monarch_gt_w12.glb',
    license: 'Original Procedural Studio Mesh',
    attribution: 'Original Sculpted PBR Mesh',
    glbAvailable: false,
    targetLengthM: 4.86,
    targetWidthM: 2.0,
    targetHeightM: 1.4,
    nodeMap: STANDARD_NODE_MAP,
  },
  bugatti_chiron: {
    id: 'bugatti_chiron',
    displayName: 'Veloce W16 Hyper',
    category: 'hypercar',
    glbPath: '/models/vehicles/veloce_w16_hyper.glb',
    license: 'Original Procedural Studio Mesh',
    attribution: 'Original Sculpted PBR Mesh',
    glbAvailable: false,
    targetLengthM: 4.58,
    targetWidthM: 2.08,
    targetHeightM: 1.22,
    nodeMap: STANDARD_NODE_MAP,
  },
};

export interface LoadedGlbVehicle {
  scene: THREE.Group;
  wheels: (THREE.Object3D | null)[];
  steeringWheel: THREE.Object3D | null;
  paintMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

const gltfLoader = new GLTFLoader();
const glbCache = new Map<string, THREE.Group>();

/**
 * Loads a properly licensed GLB/GLTF vehicle asset when available in the manifest
 * or provided via a custom URL/Blob, auto-scaling to physical dimensions and mapping wheel nodes.
 */
export async function loadVehicleGlbAsset(
  vehicleId: VehicleId,
  overrideUrl?: string
): Promise<LoadedGlbVehicle | null> {
  const entry = VEHICLE_ASSET_MANIFEST[vehicleId];
  const url = overrideUrl ?? (entry.glbAvailable ? entry.glbPath : null);
  if (!url) return null;

  try {
    let template = glbCache.get(url);
    if (!template) {
      const gltf = await gltfLoader.loadAsync(url);
      template = gltf.scene;
      glbCache.set(url, template);
    }

    const cloned = template.clone(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = box.getSize(new THREE.Vector3());
    if (size.z > 0.1) {
      const scale = entry.targetLengthM / size.z;
      cloned.scale.setScalar(scale);
    }

    const paintMaterials: THREE.MeshStandardMaterial[] = [];
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.envMapIntensity = 1.15;
            if (/paint|body|carpaint/i.test(m.name)) {
              paintMaterials.push(m);
            }
          }
        }
      }
    });

    const nm = entry.nodeMap;
    const wheels = [
      cloned.getObjectByName(nm.wheelFL) ?? null,
      cloned.getObjectByName(nm.wheelFR) ?? null,
      cloned.getObjectByName(nm.wheelRL) ?? null,
      cloned.getObjectByName(nm.wheelRR) ?? null,
    ];
    const steeringWheel = cloned.getObjectByName(nm.steeringWheel) ?? null;

    return {
      scene: cloned,
      wheels,
      steeringWheel,
      paintMaterials,
      dispose: () => {
        cloned.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.geometry?.dispose();
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => m.dispose());
          }
        });
      },
    };
  } catch {
    return null;
  }
}
