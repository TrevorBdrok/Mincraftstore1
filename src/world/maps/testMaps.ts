import type { BlockData, RoomMapData } from '../types';
import { ROOM_01 } from './room01';
import { SHOWCASE_ROOM } from './showcaseMap';
import { DIRECTOR_TEST_ROOM_MAP } from '../../rooms/builtInPassports';
import {
  STATION_BALCONY,
  STATION_CORRIDOR,
  STATION_DINING,
  STATION_WORKSHOP,
} from './stationMaps';

/**
 * T3 Map: Room with a half-block / 0.5m raised cubic step platform for step_up / step_down jumps.
 */
function buildStepRoom(): RoomMapData {
  const blocks: BlockData[] = [];
  for (let x = 0; x <= 7; x++) {
    for (let z = 0; z <= 6; z++) {
      blocks.push({ type: 'oak_planks', x, y: -0.5, z });
      blocks.push({ type: 'ceiling_tile', x, y: 4.5, z });
    }
  }
  for (let x = 0; x <= 7; x++) {
    for (let y = 0; y < 4; y++) {
      if (x >= 2 && x <= 4 && (y === 1 || y === 2)) {
        blocks.push({ type: 'glass', x, y: y + 0.5, z: -0.5, id: x === 3 && y === 1 ? 'window' : undefined });
      } else {
        blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x, y: y + 0.5, z: -0.5 });
      }
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x, y: y + 0.5, z: 6.5 });
    }
  }
  for (let z = 0; z <= 6; z++) {
    for (let y = 0; y < 4; y++) {
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: -0.5, y: y + 0.5, z });
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: 7.5, y: y + 0.5, z });
    }
  }
  // Raised cubic step platform (height 0.5m at x = 2..4, z = 2..3)
  for (let x = 2; x <= 4; x++) {
    for (let z = 2; z <= 3; z++) {
      blocks.push({ type: 'step_block', x, y: 0.5, z });
    }
  }
  blocks.push({ type: 'cool_lamp', x: 3.5, y: 3.9, z: 3.0, id: 'lamp', lightLevel: 14, lightColor: 'cool' });

  return {
    id: 'step_room',
    name: 'Зал со ступенькой (T3)',
    bounds: { minX: 0.55, maxX: 6.45, minY: 0.55, maxY: 3.45, minZ: 0.55, maxZ: 5.45 },
    spawnPoint: { x: 3.0, y: 0, z: 4.5, rotationY: Math.PI },
    chairTarget: { x: 3.0, seatY: 0.5, z: 2.0, facingRotationY: Math.PI },
    defaultWideCamera: {
      position: { x: 6.2, y: 2.4, z: 5.4 },
      lookAt: { x: 3.0, y: 0.85, z: 2.7 },
    },
    colliders: [
      { id: 'wall_back', label: 'Задняя стена', minX: -1, maxX: 8, minZ: -1, maxZ: 0.0 },
      { id: 'wall_front', label: 'Передняя стена', minX: -1, maxX: 8, minZ: 6.0, maxZ: 7.0 },
      { id: 'wall_left', label: 'Левая стена', minX: -1, maxX: 0.0, minZ: -1, maxZ: 7 },
      { id: 'wall_right', label: 'Правая стена', minX: 7.0, maxX: 8.0, minZ: -1, maxZ: 7 },
    ],
    walkableSurfaceY: (x, z) => (x >= 1.5 && x <= 4.5 && z >= 1.5 && z <= 3.5 ? 0.5 : 0),
    hasOpenSky: true,
    blocks,
  };
}

/**
 * L2 Map: Enclosed dark stone corridor illuminated strictly by flickering wall torches (no sky).
 */
function buildDarkCorridor(): RoomMapData {
  const blocks: BlockData[] = [];
  for (let x = 0; x <= 9; x++) {
    for (let z = 0; z <= 3; z++) {
      blocks.push({ type: 'cobblestone', x, y: -0.5, z });
      blocks.push({ type: 'stone_brick', x, y: 3.5, z });
    }
  }
  for (let x = 0; x <= 9; x++) {
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'stone_brick', x, y: y + 0.5, z: -0.5 });
      blocks.push({ type: 'stone_brick', x, y: y + 0.5, z: 3.5 });
    }
  }
  for (let z = 0; z <= 3; z++) {
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'stone_brick', x: -0.5, y: y + 0.5, z });
      blocks.push({ type: 'stone_brick', x: 9.5, y: y + 0.5, z });
    }
  }
  // Wall torches along corridor spaced 3 blocks apart
  blocks.push({ type: 'torch', x: 1.5, y: 1.4, z: 0.25, lightLevel: 13, lightColor: 'warm', flicker: 'subtle' });
  blocks.push({ type: 'torch', x: 4.5, y: 1.4, z: 2.75, lightLevel: 13, lightColor: 'warm', flicker: 'subtle' });
  blocks.push({ type: 'torch', x: 7.5, y: 1.4, z: 0.25, lightLevel: 13, lightColor: 'warm', flicker: 'subtle' });
  blocks.push({ type: 'door', x: 8.92, y: 0, z: 1.5, id: 'door', rotation: -90 });

  return {
    id: 'dark_corridor',
    name: 'Тёмный коридор с факелами (L2)',
    bounds: { minX: 0.55, maxX: 8.45, minY: 0.55, maxY: 2.65, minZ: 0.45, maxZ: 2.55 },
    spawnPoint: { x: 1.5, y: 0, z: 1.5, rotationY: Math.PI / 2 },
    chairTarget: { x: 4.5, seatY: 0.5, z: 1.5, facingRotationY: Math.PI / 2 },
    defaultWideCamera: {
      position: { x: 0.9, y: 1.9, z: 2.35 },
      lookAt: { x: 6.5, y: 1.2, z: 1.4 },
    },
    colliders: [
      { id: 'wall_back', label: 'Стена коридора (N)', minX: -1, maxX: 10, minZ: -1, maxZ: 0.0 },
      { id: 'wall_front', label: 'Стена коридора (S)', minX: -1, maxX: 10, minZ: 3.0, maxZ: 4.0 },
      { id: 'wall_left', label: 'Стена коридора (W)', minX: -1, maxX: 0.0, minZ: -1, maxZ: 4 },
      { id: 'wall_right', label: 'Стена коридора (E)', minX: 9.0, maxX: 10.0, minZ: -1, maxZ: 4 },
    ],
    hasOpenSky: false,
    blocks,
  };
}

/**
 * L3 Map: Sealed industrial chamber with blinking red emergency lights.
 */
function buildEmergencyRoom(): RoomMapData {
  const blocks: BlockData[] = [];
  for (let x = 0; x <= 7; x++) {
    for (let z = 0; z <= 5; z++) {
      blocks.push({ type: 'stone', x, y: -0.5, z });
      blocks.push({ type: 'stone_brick', x, y: 3.5, z });
    }
  }
  for (let x = 0; x <= 7; x++) {
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'stone_brick', x, y: y + 0.5, z: -0.5 });
      blocks.push({ type: 'stone_brick', x, y: y + 0.5, z: 5.5 });
    }
  }
  for (let z = 0; z <= 5; z++) {
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'stone_brick', x: -0.5, y: y + 0.5, z });
      blocks.push({ type: 'stone_brick', x: 7.5, y: y + 0.5, z });
    }
  }
  // Blinking red emergency ceiling lamps
  blocks.push({ type: 'red_lamp', x: 2, y: 2.9, z: 2.5, lightLevel: 14, lightColor: 'red', flicker: 'emergency' });
  blocks.push({ type: 'red_lamp', x: 5.5, y: 2.9, z: 2.5, lightLevel: 14, lightColor: 'red', flicker: 'emergency' });
  blocks.push({ type: 'desk', x: 3.5, y: 0, z: 1.0, id: 'desk' });
  blocks.push({ type: 'door', x: 6.92, y: 0, z: 3.5, id: 'door', rotation: -90 });

  return {
    id: 'emergency_room',
    name: 'Аварийный отсек (L3)',
    bounds: { minX: 0.55, maxX: 6.45, minY: 0.55, maxY: 2.65, minZ: 0.55, maxZ: 4.45 },
    spawnPoint: { x: 3.5, y: 0, z: 3.2, rotationY: Math.PI },
    chairTarget: { x: 3.5, seatY: 0.5, z: 2.1, facingRotationY: Math.PI },
    defaultWideCamera: {
      position: { x: 6.2, y: 2.1, z: 4.4 },
      lookAt: { x: 3.0, y: 1.1, z: 1.8 },
    },
    colliders: [
      { id: 'wall_back', label: 'Переборка (N)', minX: -1, maxX: 8, minZ: -1, maxZ: 0.0 },
      { id: 'wall_front', label: 'Переборка (S)', minX: -1, maxX: 8, minZ: 5.0, maxZ: 6.0 },
      { id: 'wall_left', label: 'Переборка (W)', minX: -1, maxX: 0.0, minZ: -1, maxZ: 6 },
      { id: 'wall_right', label: 'Переборка (E)', minX: 7.0, maxX: 8.0, minZ: -1, maxZ: 6 },
      { id: 'desk', label: 'Пульт', minX: 2.12, maxX: 4.88, minZ: 0.52, maxZ: 1.48, ignoreWhenSeated: true },
    ],
    hasOpenSky: false,
    blocks,
  };
}

/**
 * L4 Map: Mixed window sky light + warm desk lamp + cool ceiling accent.
 */
function buildWindowLampRoom(): RoomMapData {
  const base = ROOM_01.blocks.map((b) => ({ ...b }));
  base.push({ type: 'cool_lamp', x: 5.6, y: 3.88, z: 3.6, lightLevel: 12, lightColor: 'cool', flicker: 'none' });
  return {
    ...ROOM_01,
    id: 'window_lamp_room',
    name: 'Окно + лампа + холодный свет (L4)',
    blocks: base,
  };
}

/**
 * Defect-test room: intentionally missing north wall (z = -0.5) so ID-pass must detect black void.
 */
function buildVoidTestRoom(): RoomMapData {
  const blocks: BlockData[] = [];
  for (let x = 0; x <= 6; x++) {
    for (let z = 0; z <= 5; z++) {
      blocks.push({ type: 'stone', x, y: -0.5, z });
      blocks.push({ type: 'ceiling_tile', x, y: 3.5, z });
    }
  }
  for (let x = 0; x <= 6; x++) {
    for (let y = 0; y < 3; y++) {
      // North wall (z = -0.5) intentionally omitted!
      blocks.push({ type: 'stone_brick', x, y: y + 0.5, z: 5.5 });
    }
  }
  for (let z = 0; z <= 5; z++) {
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'stone_brick', x: -0.5, y: y + 0.5, z });
      blocks.push({ type: 'stone_brick', x: 6.5, y: y + 0.5, z });
    }
  }
  blocks.push({ type: 'cool_lamp', x: 3.0, y: 2.9, z: 2.5, id: 'lamp', lightLevel: 13, lightColor: 'cool', flicker: 'none' });
  return {
    id: 'void_test_room',
    name: 'Тест дыры в стене (void)',
    bounds: { minX: 0.5, maxX: 5.5, minY: 0.55, maxY: 2.75, minZ: 0.5, maxZ: 4.5 },
    spawnPoint: { x: 3.0, y: 0, z: 2.6, rotationY: Math.PI },
    chairTarget: { x: 3.0, seatY: 0.5, z: 2.6, facingRotationY: Math.PI },
    defaultWideCamera: {
      position: { x: 3.0, y: 1.8, z: 4.2 },
      lookAt: { x: 3.0, y: 1.3, z: 0.6 },
    },
    colliders: [
      { id: 'wall_front', label: 'Южная стена', minX: -1, maxX: 7, minZ: 5.0, maxZ: 6.0, maxY: 3.0 },
      { id: 'wall_left', label: 'Западная стена', minX: -1, maxX: 0.0, minZ: -1, maxZ: 6, maxY: 3.0 },
      { id: 'wall_right', label: 'Восточная стена', minX: 6.0, maxX: 7.0, minZ: -1, maxZ: 6, maxY: 3.0 },
    ],
    hasOpenSky: false,
    blocks,
  };
}

export const STEP_ROOM = buildStepRoom();
export const DARK_CORRIDOR = buildDarkCorridor();
export const EMERGENCY_ROOM = buildEmergencyRoom();
export const WINDOW_LAMP_ROOM = buildWindowLampRoom();
export const VOID_TEST_ROOM = buildVoidTestRoom();

export const BUILT_IN_MAPS: Record<string, RoomMapData> = {
  room_01: ROOM_01,
  step_room: STEP_ROOM,
  dark_corridor: DARK_CORRIDOR,
  emergency_room: EMERGENCY_ROOM,
  window_lamp_room: WINDOW_LAMP_ROOM,
  showcase_room: SHOWCASE_ROOM,
  station_dining: STATION_DINING,
  station_corridor: STATION_CORRIDOR,
  station_workshop: STATION_WORKSHOP,
  station_balcony: STATION_BALCONY,
  director_test_room: DIRECTOR_TEST_ROOM_MAP,
  void_test_room: VOID_TEST_ROOM,
};
