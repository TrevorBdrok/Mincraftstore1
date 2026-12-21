import * as THREE from 'three';
import { BLOCK_BUILDERS, type BlockMaterialSet } from './blockRegistry';
import type { RoomMapData, TexturePack, TimeOfDay, WorldBuildResult, WorldPropHandle } from './types';

interface LightingPreset {
  bg: number;
  skyTop: string;
  skyBottom: string;
  moonColor: string;
  moonPosY: number;
  starsOpacity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  windowLightColor: number;
  windowLightIntensity: number;
  lampLightIntensity: number;
  fillIntensity: number;
}

const LIGHTING_PRESETS: Record<TimeOfDay, LightingPreset> = {
  night: {
    bg: 0x0b1020,
    skyTop: '#080c18',
    skyBottom: '#1c2b4a',
    moonColor: '#eef4ff',
    moonPosY: 2.8,
    starsOpacity: 0.95,
    hemiSky: 0x4b6a9c,
    hemiGround: 0x2b2016,
    hemiIntensity: 0.55,
    windowLightColor: 0x7ea6e0,
    windowLightIntensity: 1.45,
    lampLightIntensity: 4.8,
    fillIntensity: 0.35,
  },
  day: {
    bg: 0x7cb5eb,
    skyTop: '#4c94e0',
    skyBottom: '#b8dcf7',
    moonColor: '#fff6b0',
    moonPosY: 3.3,
    starsOpacity: 0.0,
    hemiSky: 0xdbeeff,
    hemiGround: 0x7d654d,
    hemiIntensity: 1.05,
    windowLightColor: 0xfff1d4,
    windowLightIntensity: 2.4,
    lampLightIntensity: 1.1,
    fillIntensity: 0.65,
  },
  sunset: {
    bg: 0x3b2338,
    skyTop: '#2c2247',
    skyBottom: '#e07b42',
    moonColor: '#ffd485',
    moonPosY: 1.65,
    starsOpacity: 0.25,
    hemiSky: 0xd98a6c,
    hemiGround: 0x3d281c,
    hemiIntensity: 0.78,
    windowLightColor: 0xff9f68,
    windowLightIntensity: 2.1,
    lampLightIntensity: 3.4,
    fillIntensity: 0.45,
  },
  dawn: {
    bg: 0x2c3654,
    skyTop: '#222d4d',
    skyBottom: '#d198a3',
    moonColor: '#ffe3bd',
    moonPosY: 1.8,
    starsOpacity: 0.35,
    hemiSky: 0xaab7e0,
    hemiGround: 0x403028,
    hemiIntensity: 0.72,
    windowLightColor: 0xf0c2c9,
    windowLightIntensity: 1.8,
    lampLightIntensity: 2.8,
    fillIntensity: 0.4,
  },
};

function createSkyBackdropTexture(preset: LightingPreset): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const grad = ctx.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, preset.skyTop);
  grad.addColorStop(1, preset.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 96);

  // Pixel stars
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

  // Blocky Minecraft moon / sun
  const celY = Math.round((4.2 - preset.moonPosY) * 16);
  ctx.fillStyle = preset.moonColor;
  ctx.fillRect(54, celY, 16, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(50, celY - 4, 24, 24);

  // Distant voxel mountain/hill silhouette
  ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
  for (let x = 0; x < 128; x += 8) {
    const ridge = 72 + Math.round(Math.sin(x * 0.14) * 6 + Math.cos(x * 0.08) * 5);
    ctx.fillRect(x, ridge, 8, 96 - ridge);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Assembles the Three.js room from block data, lighting rig, sky backdrop, and prop handles.
 */
export function buildWorld(
  mapData: RoomMapData,
  initialPack: TexturePack,
  scene: THREE.Scene,
  isSoftwareGl: boolean
): WorldBuildResult {
  const group = new THREE.Group();
  group.name = `world_${mapData.id}`;

  const warnings: string[] = [];
  const props = new Map<string, WorldPropHandle>();
  const anchors = new Map<string, THREE.Vector3>();
  const materialMap = new Map<string, THREE.MeshStandardMaterial>();
  const emissiveMaterials: { key: string; mat: THREE.MeshStandardMaterial }[] = [];
  let glassMat: THREE.MeshStandardMaterial | null = null;
  let currentPack = initialPack;

  const getFallbackTexture = (key: string): THREE.Texture | null => {
    return currentPack.textures[key] ?? currentPack.textures.stone_brick ?? null;
  };

  const mats: BlockMaterialSet = {
    getMaterial: (key, options) => {
      const cacheKey = options ? `${key}_${JSON.stringify(options)}` : key;
      const existing = materialMap.get(cacheKey);
      if (existing) return existing;

      const mat = new THREE.MeshStandardMaterial({
        map: getFallbackTexture(key) ?? undefined,
        roughness: key === 'mug' || key === 'mug_coffee' ? 0.35 : 0.86,
        metalness: key === 'lamp_frame' ? 0.6 : 0.04,
        ...options,
      });
      mat.userData.textureKey = key;
      materialMap.set(cacheKey, mat);
      return mat;
    },
    getEmissiveMaterial: (key, color, intensity) => {
      const mat = new THREE.MeshStandardMaterial({
        map: getFallbackTexture(key) ?? undefined,
        color: 0xffffff,
        emissive: new THREE.Color(color),
        emissiveIntensity: intensity,
        roughness: 0.4,
      });
      mat.userData.textureKey = key;
      emissiveMaterials.push({ key, mat });
      return mat;
    },
    getGlassMaterial: () => {
      if (glassMat) return glassMat;
      glassMat = new THREE.MeshStandardMaterial({
        map: getFallbackTexture('glass') ?? undefined,
        transparent: true,
        opacity: 0.9,
        alphaTest: 0.08,
        roughness: 0.15,
        metalness: 0.1,
        depthWrite: false,
      });
      return glassMat;
    },
  };

  // Track unique unknown block types to avoid spam
  const unknownBlockTypes = new Set<string>();

  let lampWorldPos = new THREE.Vector3(2.05, 1.15, 0.95);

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

    if (block.type === 'lamp') {
      lampWorldPos = new THREE.Vector3(block.x, block.y + 0.25, block.z + 0.08);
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

  // Ensure standard anchor aliases exist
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
    anchors.set('door', new THREE.Vector3(5.6, 1.2, 5.5));
  }

  // Sky backdrop plane outside the window (z = -2.2)
  let skyTexture = createSkyBackdropTexture(LIGHTING_PRESETS.night);
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 7),
    new THREE.MeshBasicMaterial({ map: skyTexture })
  );
  skyPlane.position.set(3.2, 2.2, -2.4);
  group.add(skyPlane);

  // Subtle exterior voxel silhouette frame outside window
  const groundOutside = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.5, 4),
    new THREE.MeshStandardMaterial({ color: 0x16202a, roughness: 0.95 })
  );
  groundOutside.position.set(3.5, -0.5, -2.5);
  group.add(groundOutside);

  // Lighting rig (balanced warm lantern vs cool window light)
  const hemiLight = new THREE.HemisphereLight(0x4b6a9c, 0x2b2016, 0.55);
  group.add(hemiLight);

  // Window key light casting soft shadows inside the room
  const windowLight = new THREE.DirectionalLight(0x7ea6e0, 1.45);
  windowLight.position.set(3.2, 3.2, -3.5);
  windowLight.target.position.set(3.2, 0.8, 2.5);
  if (!isSoftwareGl) {
    windowLight.castShadow = true;
    windowLight.shadow.mapSize.set(1024, 1024);
    windowLight.shadow.camera.near = 0.5;
    windowLight.shadow.camera.far = 14;
    windowLight.shadow.camera.left = -5;
    windowLight.shadow.camera.right = 5;
    windowLight.shadow.camera.top = 5;
    windowLight.shadow.camera.bottom = -4;
    windowLight.shadow.bias = -0.0008;
    windowLight.shadow.normalBias = 0.025;
  }
  group.add(windowLight);
  group.add(windowLight.target);

  // Warm lantern point light on the desk (primary cozy accent)
  const lampLight = new THREE.PointLight(0xffb454, 4.8, 9.5, 1.5);
  lampLight.position.copy(lampWorldPos);
  if (!isSoftwareGl) {
    lampLight.castShadow = true;
    lampLight.shadow.mapSize.set(512, 512);
    lampLight.shadow.bias = -0.002;
  }
  group.add(lampLight);

  // Gentle cool rim/fill from the room interior behind the wide camera
  const fillLight = new THREE.DirectionalLight(0x88a4cc, 0.35);
  fillLight.position.set(6.5, 3.0, 5.5);
  group.add(fillLight);

  let baseLampIntensity = LIGHTING_PRESETS.night.lampLightIntensity;

  const updateTimeOfDay = (timeOfDay: TimeOfDay) => {
    const preset = LIGHTING_PRESETS[timeOfDay] ?? LIGHTING_PRESETS.night;
    scene.background = new THREE.Color(preset.bg);
    scene.fog = new THREE.Fog(preset.bg, 10, 26);

    hemiLight.color.setHex(preset.hemiSky);
    hemiLight.groundColor.setHex(preset.hemiGround);
    hemiLight.intensity = preset.hemiIntensity;

    windowLight.color.setHex(preset.windowLightColor);
    windowLight.intensity = preset.windowLightIntensity;

    baseLampIntensity = preset.lampLightIntensity;
    lampLight.intensity = baseLampIntensity;
    fillLight.intensity = preset.fillIntensity;

    const oldSky = skyTexture;
    skyTexture = createSkyBackdropTexture(preset);
    const skyMat = skyPlane.material as THREE.MeshBasicMaterial;
    skyMat.map = skyTexture;
    skyMat.needsUpdate = true;
    oldSky.dispose();

    for (const item of emissiveMaterials) {
      item.mat.emissiveIntensity = timeOfDay === 'day' ? 0.55 : 2.2;
    }
  };

  const updateAtmosphere = (elapsed: number) => {
    // Subtle cozy lantern flicker
    const flicker =
      Math.sin(elapsed * 5.2) * 0.04 + Math.sin(elapsed * 11.7) * 0.02 + Math.cos(elapsed * 2.3) * 0.025;
    lampLight.intensity = Math.max(0.2, baseLampIntensity * (1 + flicker));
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
    for (const item of emissiveMaterials) item.mat.dispose();
    if (glassMat) glassMat.dispose();
    (skyPlane.material as THREE.Material).dispose();
    skyTexture.dispose();
    (groundOutside.material as THREE.Material).dispose();
  };

  updateTimeOfDay('night');
  scene.add(group);

  return {
    group,
    props,
    anchors,
    bounds: mapData.bounds,
    chairTarget: mapData.chairTarget,
    spawnPoint: mapData.spawnPoint,
    defaultWideCamera: mapData.defaultWideCamera,
    warnings,
    updateTimeOfDay,
    updateAtmosphere,
    applyTexturePack,
    dispose,
  };
}
