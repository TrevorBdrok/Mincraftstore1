import type { BlockData, RoomMapData } from '../types';

export interface ShowcaseRackSpot {
  itemId: string;
  x: number;
  y: number;
  z: number;
  rotationY?: number;
}

/**
 * Exact display positions along the showcase gallery rack for all 17 cubic items.
 */
export const SHOWCASE_RACK_SPOTS: ShowcaseRackSpot[] = [
  // Row 1 (main counter: weapons, tools, consumables, devices)
  { itemId: 'sword', x: 1.4, y: 0.96, z: 1.05 },
  { itemId: 'greatsword', x: 2.15, y: 1.05, z: 1.05 },
  { itemId: 'mug', x: 2.9, y: 0.86, z: 1.05 },
  { itemId: 'bread', x: 3.65, y: 0.86, z: 1.05 },
  { itemId: 'wrench', x: 4.4, y: 0.94, z: 1.05 },
  { itemId: 'shovel', x: 5.15, y: 1.05, z: 1.05 },
  { itemId: 'tablet', x: 5.9, y: 0.88, z: 1.05 },
  { itemId: 'blaster', x: 6.65, y: 0.92, z: 1.05 },
  { itemId: 'staff', x: 7.4, y: 1.05, z: 1.05 },

  // Heavy both_only section (right side of gallery floor/pedestals)
  { itemId: 'crate', x: 8.6, y: 0.5, z: 1.05 },
  { itemId: 'large_crate', x: 9.45, y: 0.5, z: 1.05 },
  { itemId: 'barrel', x: 10.3, y: 0.5, z: 1.05 },

  // Stackable items pedestal (front-left counter)
  { itemId: 'dye_red', x: 1.6, y: 0.86, z: 4.65 },
  { itemId: 'dye_blue', x: 2.35, y: 0.86, z: 4.65 },
  { itemId: 'gold_ingot', x: 3.1, y: 0.86, z: 4.65 },
  { itemId: 'coin', x: 3.85, y: 0.86, z: 4.65 },
  { itemId: 'potion', x: 4.6, y: 0.86, z: 4.65 },
];

/**
 * Daylight gallery map displaying every item on a clean cubic rack.
 */
function buildShowcaseRoom(): RoomMapData {
  const blocks: BlockData[] = [];

  for (let x = 0; x <= 11; x++) {
    for (let z = 0; z <= 6; z++) {
      blocks.push({ type: 'oak_planks', x, y: -0.5, z });
      blocks.push({ type: 'ceiling_tile', x, y: 4.5, z });
    }
  }

  for (let x = 0; x <= 11; x++) {
    for (let y = 0; y < 4; y++) {
      if (x >= 2 && x <= 9 && (y === 1 || y === 2)) {
        blocks.push({ type: 'glass', x, y: y + 0.5, z: -0.5 });
      } else {
        blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x, y: y + 0.5, z: -0.5 });
      }
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x, y: y + 0.5, z: 6.5 });
    }
  }

  for (let z = 0; z <= 6; z++) {
    for (let y = 0; y < 4; y++) {
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: -0.5, y: y + 0.5, z });
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: 11.5, y: y + 0.5, z });
    }
  }

  // Main long display rack counter along back wall (x = 1..7)
  for (let x = 1; x <= 7; x++) {
    blocks.push({ type: 'step_block', x, y: 0.5, z: 1.05 });
  }
  // Low pedestals for heavy both_only containers (x = 8..10)
  for (let x = 8; x <= 10; x++) {
    blocks.push({ type: 'stone_brick', x, y: 0.25, z: 1.05 });
  }
  // Stackable items pedestal (front-left)
  for (let x = 1; x <= 5; x++) {
    blocks.push({ type: 'step_block', x, y: 0.5, z: 4.65 });
  }

  // Even bright ceiling lights
  blocks.push({ type: 'cool_lamp', x: 3, y: 3.9, z: 2.6, lightLevel: 15, lightColor: 'cool' });
  blocks.push({ type: 'cool_lamp', x: 8, y: 3.9, z: 2.6, lightLevel: 15, lightColor: 'cool' });

  return {
    id: 'showcase_room',
    name: 'Витрина предметов',
    bounds: { minX: 0.6, maxX: 10.4, minY: 0.55, maxY: 3.45, minZ: 0.6, maxZ: 5.4 },
    spawnPoint: { x: 4.6, y: 0, z: 2.8, rotationY: 0 },
    chairTarget: { x: 4.6, seatY: 0.5, z: 2.8, facingRotationY: 0 },
    defaultWideCamera: {
      position: { x: 9.2, y: 2.6, z: 5.1 },
      lookAt: { x: 4.6, y: 0.95, z: 1.8 },
    },
    colliders: [
      { id: 'wall_back', label: 'Задняя стена', minX: -1, maxX: 12, minZ: -1, maxZ: 0.0 },
      { id: 'wall_front', label: 'Передняя стена', minX: -1, maxX: 12, minZ: 6.0, maxZ: 7.0 },
      { id: 'wall_left', label: 'Левая стена', minX: -1, maxX: 0.0, minZ: -1, maxZ: 7 },
      { id: 'wall_right', label: 'Правая стена', minX: 11.0, maxX: 12.0, minZ: -1, maxZ: 7 },
      { id: 'rack_main', label: 'Стойка витрины', minX: 0.5, maxX: 10.9, minZ: 0.55, maxZ: 1.55 },
      { id: 'rack_stack', label: 'Столик стопок', minX: 0.5, maxX: 5.5, minZ: 4.15, maxZ: 5.15 },
    ],
    hasOpenSky: true,
    blocks,
  };
}

export const SHOWCASE_ROOM = buildShowcaseRoom();
