import type { BlockData, RoomMapData } from '../types';

/**
 * Station Dining Hall ("Столовая станции") for "Последняя буханка".
 * Strictly cubic Minecraft geometry. Features:
 * - Wide cold morning window (back wall, z = -0.5)
 * - Long dining table ("desk") with bread/mug area
 * - Chair ("chair") + side stool ("seat_2")
 * - Warm corner hanging lamp ("lamp_corner") that flickers/gets repaired in Act 1
 * - Overhead cool station lamp ("lamp")
 * - Hinged wooden corridor door ("door") on right wall (x = 7.92)
 */
function buildStationDining(): RoomMapData {
  const blocks: BlockData[] = [];
  for (let x = 0; x <= 8; x++) {
    for (let z = 0; z <= 6; z++) {
      blocks.push({ type: 'stone_brick', x, y: -0.5, z });
      blocks.push({ type: 'ceiling_tile', x, y: 4.5, z });
    }
  }
  // Clean wooden floor inlay instead of heavy red carpet
  for (let x = 1; x <= 7; x++) {
    for (let z = 1; z <= 5; z++) {
      blocks.push({ type: 'oak_planks', x, y: -0.495, z });
    }
  }
  // Back wall with wide station window (x = 2..5)
  for (let x = 0; x <= 8; x++) {
    for (let y = 0; y < 4; y++) {
      if (x >= 2 && x <= 5 && (y === 1 || y === 2)) {
        blocks.push({
          type: 'glass',
          x,
          y: y + 0.5,
          z: -0.5,
          id: x === 3 && y === 1 ? 'window' : undefined,
        });
      } else {
        blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x, y: y + 0.5, z: -0.5 });
      }
      // Full front wall (keeps two_shot/over_shoulder shots enclosed with zero sky leaks)
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x, y: y + 0.5, z: 6.5 });
    }
  }
  // Left wall with shelves
  for (let z = 0; z <= 6; z++) {
    for (let y = 0; y < 4; y++) {
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: -0.5, y: y + 0.5, z });
      // Right wall with doorway opening at z = 3, y = 0..1
      if (z === 3 && (y === 0 || y === 1)) {
        continue;
      }
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: 8.5, y: y + 0.5, z });
    }
  }

  // Enclosed corridor alcove behind doorway (ceiling flush at y=2.5 seals any sky sliver!)
  for (let x = 9; x <= 10; x++) {
    for (let z = 2; z <= 4; z++) {
      blocks.push({ type: 'cobblestone', x, y: -0.5, z });
      blocks.push({ type: 'stone_brick', x, y: 2.5, z });
    }
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'stone_brick', x, y: y + 0.5, z: 1.5 });
      blocks.push({ type: 'stone_brick', x, y: y + 0.5, z: 4.5 });
    }
  }
  for (let z = 1; z <= 5; z++) {
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'stone_brick', x: 10.5, y: y + 0.5, z });
    }
  }
  blocks.push({
    type: 'cool_lamp',
    x: 9.5,
    y: 1.9,
    z: 3.0,
    id: 'corridor_peek_lamp',
    lightLevel: 8,
    lightColor: 'cool',
    flicker: 'none',
  });

  // Props & furniture
  blocks.push({ type: 'window_frame', x: 3.5, y: 0.96, z: -0.4, variant: 'sill' });
  blocks.push({ type: 'bookshelf', x: 0.6, y: 0.5, z: 0.4, id: 'shelf_1' });
  blocks.push({ type: 'bookshelf', x: 0.6, y: 1.5, z: 0.4 });
  blocks.push({ type: 'bookshelf', x: 1.6, y: 0.5, z: 0.4, id: 'shelf_2' });

  // Dining table (using cubic desk builder)
  blocks.push({ type: 'desk', x: 4.0, y: 0, z: 2.2, id: 'desk' });
  blocks.push({ type: 'chair', x: 3.2, y: 0, z: 3.2, id: 'chair', rotation: 180 });
  blocks.push({ type: 'chair', x: 4.9, y: 0, z: 3.2, id: 'seat_2', rotation: 180 });

  // Hinged door to station corridor
  blocks.push({ type: 'door', x: 7.94, y: 0, z: 3.0, id: 'door', rotation: -90 });

  // Station lighting: cool ceiling lamp + warm table lamp + flickering corner lamp
  blocks.push({
    type: 'cool_lamp',
    x: 4.0,
    y: 3.9,
    z: 2.5,
    id: 'lamp',
    lightLevel: 12,
    lightColor: 'cool',
    flicker: 'none',
  });
  blocks.push({
    type: 'lamp',
    x: 5.0,
    y: 0.9,
    z: 2.0,
    id: 'table_lamp',
    lightLevel: 11,
    lightColor: 'warm',
    flicker: 'subtle',
  });
  blocks.push({
    type: 'wall_lamp',
    x: 1.2,
    y: 1.48,
    z: 0.24,
    id: 'lamp_corner',
    lightLevel: 6,
    lightColor: 'warm',
    flicker: 'emergency',
  });

  // Static mug on the dining table
  blocks.push({ type: 'mug', x: 3.25, y: 0.9, z: 2.05, id: 'mug' });

  return {
    id: 'station_dining',
    name: 'Столовая станции',
    bounds: { minX: 0.45, maxX: 7.55, minY: 0.55, maxY: 3.55, minZ: 0.45, maxZ: 5.8 },
    spawnPoint: { x: 4.0, y: 0, z: 4.2, rotationY: Math.PI },
    chairTarget: { x: 3.2, seatY: 0.5, z: 3.2, facingRotationY: Math.PI },
    seats: {
      chair: {
        id: 'chair',
        label: 'Стул у стола (лев.)',
        seatPosition: { x: 3.2, y: 0.5, z: 3.2 },
        seatRotationY: Math.PI,
        exitPosition: { x: 3.2, y: 0, z: 4.15 },
        exitRotationY: Math.PI,
      },
      seat_2: {
        id: 'seat_2',
        label: 'Стул у стола (прав.)',
        seatPosition: { x: 4.9, y: 0.5, z: 3.2 },
        seatRotationY: Math.PI,
        exitPosition: { x: 4.9, y: 0, z: 4.15 },
        exitRotationY: Math.PI,
      },
    },
    defaultWideCamera: {
      position: { x: 6.25, y: 2.02, z: 5.05 },
      lookAt: { x: 3.15, y: 1.24, z: 2.75 },
    },
    colliders: [
      { id: 'wall_back', label: 'Северная стена', minX: -1, maxX: 9, minZ: -1, maxZ: 0.0, maxY: 4.0 },
      { id: 'wall_front', label: 'Южная стена', minX: -1, maxX: 9, minZ: 6.0, maxZ: 7.0, maxY: 4.0 },
      { id: 'wall_left', label: 'Западная стена', minX: -1, maxX: 0.0, minZ: -1, maxZ: 7, maxY: 4.0 },
      { id: 'wall_right', label: 'Восточная стена', minX: 8.0, maxX: 9.0, minZ: -1, maxZ: 7, maxY: 4.0 },
      { id: 'desk', label: 'Стол столовой', minX: 2.62, maxX: 5.38, minZ: 1.72, maxZ: 2.68, maxY: 0.9, ignoreWhenSeated: true },
    ],
    hasOpenSky: true,
    blocks,
  };
}

/**
 * Station Corridor ("Коридор станции") connecting Dining, Workshop, and Balcony.
 */
function buildStationCorridor(): RoomMapData {
  const blocks: BlockData[] = [];
  for (let x = 0; x <= 9; x++) {
    for (let z = 0; z <= 4; z++) {
      blocks.push({ type: 'cobblestone', x, y: -0.5, z });
      blocks.push({ type: 'stone_brick', x, y: 3.5, z });
    }
  }
  for (let x = 0; x <= 9; x++) {
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'stone_brick', x, y: y + 0.5, z: -0.5 });
      blocks.push({ type: 'stone_brick', x, y: y + 0.5, z: 4.5 });
    }
  }
  for (let z = 0; z <= 4; z++) {
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'stone_brick', x: -0.5, y: y + 0.5, z });
      blocks.push({ type: 'stone_brick', x: 9.5, y: y + 0.5, z });
    }
  }
  blocks.push({ type: 'door', x: 0.08, y: 0, z: 2.0, id: 'door', rotation: 90 });
  blocks.push({ type: 'door', x: 8.92, y: 0, z: 2.0, id: 'door_east', rotation: -90 });
  blocks.push({ type: 'cool_lamp', x: 2.5, y: 2.9, z: 2.0, id: 'lamp_w', lightLevel: 11, lightColor: 'cool', flicker: 'subtle' });
  blocks.push({ type: 'cool_lamp', x: 6.5, y: 2.9, z: 2.0, id: 'lamp_e', lightLevel: 10, lightColor: 'cool', flicker: 'none' });
  blocks.push({ type: 'torch', x: 4.5, y: 1.5, z: 0.25, id: 'torch_mid', lightLevel: 10, lightColor: 'warm', flicker: 'subtle' });

  return {
    id: 'station_corridor',
    name: 'Коридор станции',
    bounds: { minX: 0.55, maxX: 8.45, minY: 0.55, maxY: 2.75, minZ: 0.45, maxZ: 3.65 },
    spawnPoint: { x: 1.8, y: 0, z: 2.0, rotationY: Math.PI / 2 },
    chairTarget: { x: 4.5, seatY: 0.5, z: 2.0, facingRotationY: Math.PI / 2 },
    defaultWideCamera: {
      position: { x: 1.1, y: 1.95, z: 3.3 },
      lookAt: { x: 6.5, y: 1.15, z: 1.8 },
    },
    colliders: [
      { id: 'wall_back', label: 'Стена (N)', minX: -1, maxX: 10, minZ: -1, maxZ: 0.0, maxY: 3.0 },
      { id: 'wall_front', label: 'Стена (S)', minX: -1, maxX: 10, minZ: 4.0, maxZ: 5.0, maxY: 3.0 },
      { id: 'wall_left', label: 'Стена (W)', minX: -1, maxX: 0.0, minZ: -1, maxZ: 5, maxY: 3.0 },
      { id: 'wall_right', label: 'Стена (E)', minX: 9.0, maxX: 10.0, minZ: -1, maxZ: 5, maxY: 3.0 },
    ],
    hasOpenSky: false,
    blocks,
  };
}

/**
 * Station Workshop ("Мастерская станции") with workbench, shelves, crates, and warm task light.
 */
function buildStationWorkshop(): RoomMapData {
  const blocks: BlockData[] = [];
  for (let x = 0; x <= 7; x++) {
    for (let z = 0; z <= 5; z++) {
      blocks.push({ type: 'stone', x, y: -0.5, z });
      blocks.push({ type: 'ceiling_tile', x, y: 4.5, z });
    }
  }
  for (let x = 0; x <= 7; x++) {
    for (let y = 0; y < 4; y++) {
      blocks.push({ type: y === 0 ? 'cobblestone' : 'stone_brick', x, y: y + 0.5, z: -0.5 });
      blocks.push({ type: y === 0 ? 'cobblestone' : 'stone_brick', x, y: y + 0.5, z: 5.5 });
    }
  }
  for (let z = 0; z <= 5; z++) {
    for (let y = 0; y < 4; y++) {
      blocks.push({ type: y === 0 ? 'cobblestone' : 'stone_brick', x: -0.5, y: y + 0.5, z });
      blocks.push({ type: y === 0 ? 'cobblestone' : 'stone_brick', x: 7.5, y: y + 0.5, z });
    }
  }
  blocks.push({ type: 'desk', x: 3.5, y: 0, z: 1.3, id: 'desk' });
  blocks.push({ type: 'chair', x: 3.5, y: 0, z: 2.4, id: 'chair', rotation: 180 });
  blocks.push({ type: 'bookshelf', x: 0.7, y: 0.5, z: 0.4 });
  blocks.push({ type: 'bookshelf', x: 0.7, y: 1.5, z: 0.4 });
  blocks.push({ type: 'lamp', x: 4.4, y: 0.9, z: 1.2, id: 'lamp_bench', lightLevel: 14, lightColor: 'warm', flicker: 'none' });
  blocks.push({ type: 'cool_lamp', x: 2.5, y: 3.9, z: 2.8, id: 'lamp', lightLevel: 10, lightColor: 'cool', flicker: 'subtle' });
  blocks.push({ type: 'door', x: 6.92, y: 0, z: 3.0, id: 'door', rotation: -90 });

  return {
    id: 'station_workshop',
    name: 'Мастерская станции',
    bounds: { minX: 0.5, maxX: 6.5, minY: 0.55, maxY: 3.5, minZ: 0.5, maxZ: 4.7 },
    spawnPoint: { x: 2.8, y: 0, z: 3.4, rotationY: Math.PI },
    chairTarget: { x: 3.5, seatY: 0.5, z: 2.4, facingRotationY: Math.PI },
    defaultWideCamera: {
      position: { x: 6.1, y: 2.4, z: 4.55 },
      lookAt: { x: 3.2, y: 1.0, z: 1.6 },
    },
    colliders: [
      { id: 'wall_back', label: 'Стена (N)', minX: -1, maxX: 8, minZ: -1, maxZ: 0.0, maxY: 4.0 },
      { id: 'wall_front', label: 'Стена (S)', minX: -1, maxX: 8, minZ: 5.0, maxZ: 6.0, maxY: 4.0 },
      { id: 'wall_left', label: 'Стена (W)', minX: -1, maxX: 0.0, minZ: -1, maxZ: 6, maxY: 4.0 },
      { id: 'wall_right', label: 'Стена (E)', minX: 7.0, maxX: 8.0, minZ: -1, maxZ: 6, maxY: 4.0 },
      { id: 'desk', label: 'Верстак', minX: 2.12, maxX: 4.88, minZ: 0.82, maxZ: 1.78, maxY: 0.9, ignoreWhenSeated: true },
    ],
    hasOpenSky: false,
    blocks,
  };
}

/**
 * Station Balcony ("Балкон с окном") overlooking cold morning horizon.
 */
function buildStationBalcony(): RoomMapData {
  const blocks: BlockData[] = [];
  for (let x = 0; x <= 7; x++) {
    for (let z = 0; z <= 4; z++) {
      blocks.push({ type: 'stone_brick', x, y: -0.5, z });
    }
  }
  // Low cubic railing on far edge
  for (let x = 0; x <= 7; x++) {
    blocks.push({ type: 'stone_brick', x, y: 0.5, z: -0.45 });
  }
  // Back wall behind characters with large window & door
  for (let z = 0; z <= 4; z++) {
    for (let y = 0; y < 3; y++) {
      blocks.push({ type: 'plaster_wall', x: -0.5, y: y + 0.5, z });
      blocks.push({ type: 'plaster_wall', x: 7.5, y: y + 0.5, z });
    }
  }
  blocks.push({ type: 'door', x: 6.92, y: 0, z: 2.5, id: 'door', rotation: -90 });
  blocks.push({ type: 'lamp', x: 1.2, y: 1.1, z: 0.2, id: 'lamp', lightLevel: 12, lightColor: 'warm', flicker: 'subtle' });

  return {
    id: 'station_balcony',
    name: 'Балкон с окном',
    bounds: { minX: 0.5, maxX: 6.5, minY: 0.55, maxY: 3.4, minZ: 0.4, maxZ: 4.2 },
    spawnPoint: { x: 3.4, y: 0, z: 2.4, rotationY: Math.PI },
    chairTarget: { x: 2.4, seatY: 0.5, z: 2.0, facingRotationY: Math.PI },
    defaultWideCamera: {
      position: { x: 6.2, y: 2.15, z: 4.05 },
      lookAt: { x: 3.0, y: 1.05, z: 1.2 },
    },
    colliders: [
      { id: 'railing', label: 'Перила', minX: -1, maxX: 8, minZ: -1, maxZ: 0.05, maxY: 1.0 },
      { id: 'wall_left', label: 'Стена (W)', minX: -1, maxX: 0.0, minZ: -1, maxZ: 5, maxY: 3.0 },
      { id: 'wall_right', label: 'Стена (E)', minX: 7.0, maxX: 8.0, minZ: -1, maxZ: 5, maxY: 3.0 },
    ],
    hasOpenSky: true,
    blocks,
  };
}

export const STATION_DINING = buildStationDining();
export const STATION_CORRIDOR = buildStationCorridor();
export const STATION_WORKSHOP = buildStationWorkshop();
export const STATION_BALCONY = buildStationBalcony();
