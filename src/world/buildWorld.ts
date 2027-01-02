import * as THREE from 'three';
import { createCanvas2D, type AnyCtx2D } from '../utils/canvasCompat';
import { BLOCK_BUILDERS, type BlockMaterialSet } from './blockRegistry';
import { VoxelLightingEngine } from './lighting';
import type {
  LightColorPreset,
  RoomMapData,
  SeatDef,
  TexturePack,
  TimeOfDay,
  WorldBuildResult,
  WorldPropHandle,
} from './types';

interface SkyVisualPreset {
  bg: number;
  skyTop: string;
  skyBottom: string;
  moonColor: string;
  moonPosY: number;
  starsOpacity: number;
}

const SKY_VISUALS: Record<TimeOfDay, SkyVisualPreset> = {
  night: {
    bg: 0x0b1020,
    skyTop: '#080c18',
    skyBottom: '#1c2b4a',
    moonColor: '#eef4ff',
    moonPosY: 2.8,
    starsOpacity: 0.95,
  },
  day: {
    bg: 0x7cb5eb,
    skyTop: '#4c94e0',
    skyBottom: '#b8dcf7',
    moonColor: '#fff6b0',
    moonPosY: 3.3,
    starsOpacity: 0.0,
  },
  sunset: {
    bg: 0x3b2338,
    skyTop: '#2c2247',
    skyBottom: '#e07b42',
    moonColor: '#ffd485',
    moonPosY: 1.65,
    starsOpacity: 0.25,
  },
  dawn: {
    bg: 0x2c3654,
    skyTop: '#222d4d',
    skyBottom: '#d198a3',
    moonColor: '#ffe3bd',
    moonPosY: 1.8,
    starsOpacity: 0.35,
  },
};

function createSkyBackdropTexture(preset: SkyVisualPreset): THREE.CanvasTexture {
  const canvas = createCanvas2D(128, 96);
  const ctx = canvas.getContext('2d') as AnyCtx2D;
  ctx.imageSmoothingEnabled = false;

  const grad = ctx.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, preset.skyTop);
  grad.addColorStop(1, preset.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 96);

  if (preset.starsOpacity > 0) {
    ctx.fillStyle = `rgba(255,255,255,${preset.starsOpacity})`;
    let s = 4219;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
    for (let i = 0; i < 42; i++) {
      const sx = Math.floor(rng() * 126);
      const sy = Math.floor(rng() * 64);
      const size = rng() > 0.85 ? 2 : 1;
      ctx.fillRect(sx, sy, size, size);
    }
  }

  const celY = Math.round((4.2 - preset.moonPosY) * 16);
  ctx.fillStyle = preset.moonColor;
  ctx.fillRect(54, celY, 16, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(50, celY - 4, 24, 24);

  ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
  for (let x = 0; x < 128; x += 8) {
    const ridge = 72 + Math.round(Math.sin(x * 0.14) * 6 + Math.cos(x * 0.08) * 5);
    ctx.fillRect(x, ridge, 8, 96 - ridge);
  }

  const tex = new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Assembles a pure Minecraft-lit voxel world (flood-fill block/sky light + vertex AO, ZERO real shadows).
 */
export function buildWorld(
  mapData: RoomMapData,
  initialPack: TexturePack,
  scene: THREE.Scene,
  _isSoftwareGl: boolean
): WorldBuildResult {
  const group = new THREE.Group();
  group.name = `world_${mapData.id}`;

  const warnings: string[] = [];
  const props = new Map<string, WorldPropHandle>();
  const anchors = new Map<string, THREE.Vector3>();
  const materialMap = new Map<string, THREE.MeshBasicMaterial>();
  const flatColorMaterials = new Map<string, THREE.MeshBasicMaterial>();
  const emissiveMaterials: { key: string; mat: THREE.MeshBasicMaterial }[] = [];
  let glassMat: THREE.MeshBasicMaterial | null = null;
  let currentPack = initialPack;

  const getFallbackTexture = (key: string): THREE.Texture | null => {
    return currentPack.textures[key] ?? currentPack.textures.stone_brick ?? null;
  };

  const mats: BlockMaterialSet = {
    getMaterial: (key, options) => {
      const cacheKey = options ? `${key}_${JSON.stringify(options)}` : key;
      const existing = materialMap.get(cacheKey);
      if (existing) return existing;

      const mat = new THREE.MeshBasicMaterial({
        map: getFallbackTexture(key) ?? undefined,
        vertexColors: true,
        ...options,
      });
      mat.userData.textureKey = key;
      materialMap.set(cacheKey, mat);
      return mat;
    },
    getEmissiveMaterial: (key, color) => {
      const mat = new THREE.MeshBasicMaterial({
        map: getFallbackTexture(key) ?? undefined,
        color: new THREE.Color(color),
        vertexColors: true,
      });
      mat.userData.textureKey = key;
      emissiveMaterials.push({ key, mat });
      return mat;
    },
    getFlatColorMaterial: (color, vertexColors = true) => {
      const cacheKey = `${color}_${vertexColors}`;
      const existing = flatColorMaterials.get(cacheKey);
      if (existing) return existing;
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color),
        vertexColors,
      });
      flatColorMaterials.set(cacheKey, mat);
      return mat;
    },
    getGlassMaterial: () => {
      if (glassMat) return glassMat;
      glassMat = new THREE.MeshBasicMaterial({
        map: getFallbackTexture('glass') ?? undefined,
        transparent: true,
        opacity: 0.72,
        alphaTest: 0.08,
        depthWrite: false,
      });
      return glassMat;
    },
    getDoorMaterial: (key) => {
      const existing = materialMap.get(key);
      if (existing) return existing;
      const mat = new THREE.MeshBasicMaterial({
        map: getFallbackTexture(key) ?? undefined,
        transparent: true,
        alphaTest: 0.2,
        vertexColors: true,
      });
      mat.userData.textureKey = key;
      materialMap.set(key, mat);
      return mat;
    },
  };

  const lighting = new VoxelLightingEngine(mapData.blocks, mapData.hasOpenSky !== false);

  const unknownBlockTypes = new Set<string>();
  const staticBlockMeshes: Array<{ mesh: THREE.Mesh; x: number; y: number; z: number; isEmissive: boolean }> = [];

  for (const block of mapData.blocks) {
    const builder = BLOCK_BUILDERS[block.type];
    if (!builder) {
      if (!unknownBlockTypes.has(block.type)) {
        unknownBlockTypes.add(block.type);
        warnings.push(`Неизвестный тип блока: ${block.type}`);
      }
      continue;
    }

    const obj = builder(block, mats);
    obj.position.set(block.x, block.y, block.z);
    if (block.rotation) {
      obj.rotation.y = THREE.MathUtils.degToRad(block.rotation);
    }
    if (block.id) {
      obj.name = block.id;
    }

    group.add(obj);

    // Register meshes for vertex-color Minecraft lighting + AO (skip dynamic pickups like mug)
    const isMovableProp = block.type === 'mug';
    if (!isMovableProp) {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh && !child.userData.skipVertexColor) {
          staticBlockMeshes.push({
            mesh: child,
            x: block.x,
            y: block.y,
            z: block.z,
            isEmissive: Boolean(child.userData.isEmissive),
          });
        }
      });
    }

    if (block.id) {
      anchors.set(block.id, new THREE.Vector3(block.x, block.y + 0.2, block.z));
      props.set(block.id, {
        id: block.id,
        type: block.type,
        mesh: obj,
        homeParent: group,
        homePosition: obj.position.clone(),
        homeRotation: obj.rotation.clone(),
        homeScale: obj.scale.clone(),
      });
    }
  }

  // Standard anchor aliases
  if (!anchors.has('window')) {
    anchors.set('window', new THREE.Vector3(3, 2.0, 0));
  }
  if (!anchors.has('desk')) {
    anchors.set('desk', new THREE.Vector3(3, 0.95, 1.0));
  }
  if (!anchors.has('chair')) {
    anchors.set('chair', new THREE.Vector3(3, 0.55, 2.0));
  }
  if (!anchors.has('door')) {
    anchors.set('door', new THREE.Vector3(6.9, 1.0, 4.1));
  }

  // Sky backdrop plane outside the window (only for maps with open sky)
  let skyTexture = createSkyBackdropTexture(SKY_VISUALS.night);
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 8),
    new THREE.MeshBasicMaterial({ map: skyTexture })
  );
  skyPlane.position.set(3.2, 2.2, -2.6);
  skyPlane.userData.isSkyBackdrop = true;
  skyPlane.visible = mapData.hasOpenSky !== false;
  group.add(skyPlane);

  // Exterior ground box outside window
  const groundOutside = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.5, 4),
    new THREE.MeshBasicMaterial({ color: 0x1a261c })
  );
  groundOutside.position.set(3.5, -0.5, -2.6);
  groundOutside.visible = mapData.hasOpenSky !== false;
  group.add(groundOutside);

  scene.add(group);
  group.updateMatrixWorld(true);

  for (const item of staticBlockMeshes) {
    lighting.registerMesh(item.mesh, item.x, item.y, item.z, item.isEmissive);
  }

  // Build default seat dictionary if map didn't specify one explicitly
  const seats: Record<string, SeatDef> = mapData.seats ?? {
    chair: {
      id: 'chair',
      label: 'Стул',
      seatPosition: { x: mapData.chairTarget.x, y: mapData.chairTarget.seatY, z: mapData.chairTarget.z },
      seatRotationY: mapData.chairTarget.facingRotationY,
      exitPosition: {
        x: mapData.chairTarget.x,
        y: 0,
        z: mapData.chairTarget.z + 0.9,
      },
      exitRotationY: mapData.chairTarget.facingRotationY,
    },
  };

  const updateTimeOfDay = (timeOfDay: TimeOfDay) => {
    const preset = SKY_VISUALS[timeOfDay] ?? SKY_VISUALS.night;
    scene.background = new THREE.Color(
      mapData.hasOpenSky === false ? 0x050609 : preset.bg
    );
    scene.fog = new THREE.Fog(
      mapData.hasOpenSky === false ? 0x050609 : preset.bg,
      11,
      28
    );

    lighting.setTimeOfDay(timeOfDay);
    lighting.recompute();
    lighting.applyToAllMeshes();

    const oldSky = skyTexture;
    skyTexture = createSkyBackdropTexture(preset);
    const skyMat = skyPlane.material as THREE.MeshBasicMaterial;
    skyMat.map = skyTexture;
    skyMat.needsUpdate = true;
    oldSky.dispose();

    const groundMat = groundOutside.material as THREE.MeshBasicMaterial;
    groundMat.color.setHex(
      timeOfDay === 'day' ? 0x4b7d3b : timeOfDay === 'sunset' ? 0x4c4128 : 0x18211b
    );
  };

  const updateAtmosphere = (elapsed: number) => {
    lighting.updateFlicker(elapsed);
  };

  const applyTexturePack = (pack: TexturePack) => {
    currentPack = pack;
    for (const mat of materialMap.values()) {
      const key = mat.userData.textureKey as string | undefined;
      if (key) {
        mat.map = getFallbackTexture(key);
        mat.needsUpdate = true;
      }
    }
    if (glassMat) {
      glassMat.map = getFallbackTexture('glass');
      glassMat.needsUpdate = true;
    }
    for (const item of emissiveMaterials) {
      item.mat.map = getFallbackTexture(item.key);
      item.mat.needsUpdate = true;
    }
  };

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    for (const mat of materialMap.values()) mat.dispose();
    for (const mat of flatColorMaterials.values()) mat.dispose();
    for (const item of emissiveMaterials) item.mat.dispose();
    if (glassMat) glassMat.dispose();
    (skyPlane.material as THREE.Material).dispose();
    skyTexture.dispose();
    (groundOutside.material as THREE.Material).dispose();
  };

  updateTimeOfDay('night');

  const doorStates = new Map<string, number>();

  const setDoorState = (doorId: string, openAmount: number) => {
    const clamped = Math.max(0, Math.min(1, openAmount));
    doorStates.set(doorId, clamped);
    const prop = props.get(doorId);
    if (!prop) return;
    const hinge = prop.mesh.userData.doorHinge as THREE.Object3D | undefined;
    if (hinge) {
      hinge.rotation.y = -clamped * (Math.PI * 0.48);
    }
  };

  const getDoorState = (doorId: string): number => doorStates.get(doorId) ?? 0;

  return {
    group,
    props,
    anchors,
    colliders: mapData.colliders ?? [],
    seats,
    bounds: mapData.bounds,
    chairTarget: mapData.chairTarget,
    spawnPoint: mapData.spawnPoint,
    defaultWideCamera: mapData.defaultWideCamera,
    warnings,
    updateTimeOfDay,
    updateAtmosphere,
    applyTexturePack,
    sampleLightAt: (x, y, z) => lighting.sampleLightAt(x, y, z),
    recomputeLighting: () => {
      lighting.recompute();
      lighting.applyToAllMeshes();
    },
    getLightStats: () => lighting.getStats(),
    setBlockLightLevel: (x, y, z, level, color?: LightColorPreset | string) =>
      lighting.setBlockLightLevel(x, y, z, level, color),
    setDoorState,
    getDoorState,
    dispose,
  };
}
