import * as THREE from 'three';
import { flattenAssetBoxes } from '../catalog/assetLibrary';
import type { LibraryAssetEntry } from '../catalog/libraryTypes';
import type { LocationTemplateDef } from './locationTemplates';
import type { SceneThemeDef, WeatherKind } from './themes';
import type { TimeOfDay } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TreadmillHandle {
  group: THREE.Group;
  update: (timeSec: number) => void;
  dispose: () => void;
  stats: {
    scrollingCount: number;
    crowdCount: number;
    weatherParticles: number;
    safeCorridorHalfWidth: number;
  };
}

function buildCubicAssetMeshGroup(asset: LibraryAssetEntry): THREE.Group {
  const g = new THREE.Group();
  g.name = `asset_${asset.id}`;
  const boxes = flattenAssetBoxes(asset);
  for (const b of boxes) {
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
    const mat = b.emissive
      ? new THREE.MeshBasicMaterial({ color: b.color })
      : new THREE.MeshLambertMaterial({ color: b.color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, b.y, b.z);
    g.add(mesh);
  }
  return g;
}

/**
 * Builds a strictly cubic treadmill environment:
 * - Vehicle sits stationary at origin
 * - Background assets (stars/pylons OR trees/houses/posts) scroll past along travelDirection
 * - Camera corridor (`safeCorridorHalfWidth`) is strictly kept clear
 * - Includes cubic Minecraft sky (sun/moon/clouds), weather (rain/snow/ash), and background crowd
 */
export function buildTreadmillEnvironment(params: {
  template: LocationTemplateDef;
  theme: SceneThemeDef;
  libraryById: Map<string, LibraryAssetEntry>;
  timeOfDay?: TimeOfDay;
  weather?: WeatherKind;
  density?: number;
  crowdCount?: number;
  seed?: number;
}): TreadmillHandle {
  const { template, theme, libraryById } = params;
  const timeOfDay = params.timeOfDay ?? theme.defaultTime;
  const weather = params.weather ?? theme.defaultWeather;
  const density = Math.max(0.2, Math.min(2.5, params.density ?? theme.treadmill.density));
  const crowdCount = Math.max(0, Math.min(12, params.crowdCount ?? 0));
  const rng = mulberry32(params.seed ?? 1337);

  const group = new THREE.Group();
  group.name = `treadmill_${template.id}_${theme.id}`;

  const disposables: Array<{ dispose: () => void }> = [];
  const trackDisposable = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // 1. Lights tuned to theme & time of day
  const isNight = timeOfDay === 'night';
  const ambient = new THREE.AmbientLight(theme.palette.ambientHex, isNight ? theme.palette.ambientIntensity * 0.65 : theme.palette.ambientIntensity);
  const sun = new THREE.DirectionalLight(theme.palette.sunColorHex, isNight ? theme.palette.sunIntensity * 0.45 : theme.palette.sunIntensity);
  sun.position.set(8, isNight ? 9 : 14, 10);
  group.add(ambient, sun);

  // 2. Stationary hero transport from library
  const transportAsset = libraryById.get(theme.assets.transport);
  if (transportAsset) {
    const tGroup = buildCubicAssetMeshGroup(transportAsset);
    tGroup.position.set(0, 0, 0);
    group.add(tGroup);
  }

  // 3. Road/ground plane (for medieval path or open_area)
  if (theme.treadmill.hasFloorTrack) {
    const groundGeo = trackDisposable(new THREE.BoxGeometry(56, 0.2, 64));
    const groundMat = trackDisposable(new THREE.MeshLambertMaterial({ color: theme.palette.groundHex }));
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.1, 0);
    group.add(ground);

    const laneGeo = trackDisposable(new THREE.BoxGeometry(4.4, 0.22, 64));
    const laneMat = trackDisposable(new THREE.MeshLambertMaterial({ color: theme.palette.laneHex }));
    const lane = new THREE.Mesh(laneGeo, laneMat);
    lane.position.set(0, -0.09, 0);
    group.add(lane);
  }

  // 4. Cubic Minecraft Sky (sun / moon + drifting cubic clouds)
  const skyGroup = new THREE.Group();
  skyGroup.userData.isSkyBackdrop = true;
  const bodyGeo = trackDisposable(new THREE.BoxGeometry(2.6, 2.6, 0.35));
  const bodyColor = isNight ? '#e2e8f0' : timeOfDay === 'dawn' || timeOfDay === 'sunset' ? '#fdba74' : '#fef08a';
  const bodyMat = trackDisposable(new THREE.MeshBasicMaterial({ color: bodyColor }));
  const celestial = new THREE.Mesh(bodyGeo, bodyMat);
  celestial.position.set(isNight ? -9 : 8, isNight ? 11 : 10, -26);
  skyGroup.add(celestial);

  const cloudItems: Array<{ mesh: THREE.Mesh; baseX: number; speed: number }> = [];
  if (theme.id !== 'space_station') {
    const cloudGeo = trackDisposable(new THREE.BoxGeometry(4.2, 0.65, 2.2));
    const cloudMat = trackDisposable(new THREE.MeshBasicMaterial({ color: theme.palette.cloudHex, transparent: true, opacity: 0.78 }));
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      const bx = (rng() - 0.5) * 34;
      m.position.set(bx, 8.5 + rng() * 2.5, -18 - rng() * 8);
      skyGroup.add(m);
      cloudItems.push({ mesh: m, baseX: bx, speed: 0.4 + rng() * 0.6 });
    }
  }
  group.add(skyGroup);

  // 5. Scrolling treadmill background elements (strictly outside safeCorridorHalfWidth!)
  const safeHalf = Math.max(theme.treadmill.safeCorridorHalfWidth, Math.abs(template.cameraClearZone.maxX));
  const spanZ = theme.treadmill.spawnDistanceZ * 2;
  const targetCount = Math.round(18 * density);
  const scrollers: Array<{ obj: THREE.Object3D; startZ: number; speedMult: number }> = [];

  for (let i = 0; i < targetCount; i++) {
    const poolId = theme.assets.backgroundPool[i % theme.assets.backgroundPool.length];
    const asset = libraryById.get(poolId);
    if (!asset) continue;
    const obj = buildCubicAssetMeshGroup(asset);
    const side = i % 2 === 0 ? -1 : 1;
    const isStar = poolId === 'bg_star_cluster';
    const x = side * (safeHalf + 1.2 + rng() * (theme.treadmill.sideSpreadX - safeHalf));
    const y = isStar ? 1.5 + rng() * 7.5 : 0;
    const z = -theme.treadmill.spawnDistanceZ + rng() * spanZ;
    obj.position.set(x, y, z);
    group.add(obj);
    scrollers.push({ obj, startZ: z, speedMult: isStar ? 1.45 : 1.0 });
  }

  // 6. Background villagers (cubic silhouettes outside camera corridor)
  const crowdGroup = new THREE.Group();
  for (let i = 0; i < crowdCount; i++) {
    const fig = new THREE.Group();
    const shirt = theme.crowd.shirtColors[i % theme.crowd.shirtColors.length];
    const body = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.46, 0.72, 0.24)),
      trackDisposable(new THREE.MeshLambertMaterial({ color: shirt }))
    );
    body.position.y = 0.96;
    const head = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.42, 0.42, 0.42)),
      trackDisposable(new THREE.MeshLambertMaterial({ color: theme.crowd.skinColor }))
    );
    head.position.y = 1.55;
    const legs = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.42, 0.6, 0.22)),
      trackDisposable(new THREE.MeshLambertMaterial({ color: theme.crowd.cloakColors[i % theme.crowd.cloakColors.length] }))
    );
    legs.position.y = 0.3;
    fig.add(legs, body, head);
    const side = i % 2 === 0 ? -1 : 1;
    fig.position.set(side * (safeHalf + 1.5 + (i % 3) * 1.1), 0, -4 + (i % 5) * 2.2);
    crowdGroup.add(fig);
  }
  group.add(crowdGroup);

  // 7. Weather particles (cubic rain / snow / ash)
  const weatherItems: Array<{ mesh: THREE.Mesh; x: number; z: number; phase: number; speed: number }> = [];
  const weatherCount = weather === 'clear' ? 0 : weather === 'rain' ? 48 : 36;
  if (weatherCount > 0) {
    const wGeo =
      weather === 'rain'
        ? trackDisposable(new THREE.BoxGeometry(0.04, 0.48, 0.04))
        : trackDisposable(new THREE.BoxGeometry(0.12, 0.12, 0.12));
    const wColor = weather === 'rain' ? '#93c5fd' : weather === 'snow' ? '#f8fafc' : '#78716c';
    const wMat = trackDisposable(new THREE.MeshBasicMaterial({ color: wColor, transparent: true, opacity: 0.78 }));
    for (let i = 0; i < weatherCount; i++) {
      const m = new THREE.Mesh(wGeo, wMat);
      const x = (rng() - 0.5) * 16;
      const z = (rng() - 0.5) * 16;
      m.position.set(x, rng() * 8, z);
      group.add(m);
      weatherItems.push({
        mesh: m,
        x,
        z,
        phase: rng() * 8,
        speed: weather === 'rain' ? 9.5 : weather === 'snow' ? 2.2 : 1.6,
      });
    }
  }

  const update = (timeSec: number) => {
    const dirZ = template.travelDirection ? template.travelDirection[2] : -1;
    for (const sc of scrollers) {
      const travel = timeSec * theme.treadmill.speed * sc.speedMult * dirZ;
      let z = sc.startZ + travel;
      // Wrap seamlessly into [-spawnDistanceZ, +spawnDistanceZ]
      z = ((((z + theme.treadmill.spawnDistanceZ) % spanZ) + spanZ) % spanZ) - theme.treadmill.spawnDistanceZ;
      sc.obj.position.z = z;
    }
    for (const cl of cloudItems) {
      cl.mesh.position.x = ((((cl.baseX + timeSec * cl.speed + 20) % 40) + 40) % 40) - 20;
    }
    for (const wp of weatherItems) {
      const y = 8 - (((timeSec * wp.speed + wp.phase) % 8 + 8) % 8);
      wp.mesh.position.set(wp.x + (weather === 'snow' ? Math.sin(timeSec + wp.phase) * 0.45 : 0), y, wp.z);
    }
  };

  update(0);

  return {
    group,
    update,
    stats: {
      scrollingCount: scrollers.length,
      crowdCount,
      weatherParticles: weatherCount,
      safeCorridorHalfWidth: safeHalf,
    },
    dispose: () => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      for (const d of disposables) d.dispose();
    },
  };
}
