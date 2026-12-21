import type { BlockData, RoomMapData } from '../types';

function generateRoom01Blocks(): BlockData[] {
  const blocks: BlockData[] = [];

  // Floor: X = 0..7, Z = 0..6, surface at y = 0.0 (block center y = -0.5)
  for (let x = 0; x <= 7; x++) {
    for (let z = 0; z <= 6; z++) {
      blocks.push({ type: 'oak_planks', x, y: -0.5, z });
    }
  }

  // Ceiling: y = 4.5 (clear interior height = 4 blocks: y = 0..4)
  for (let x = 0; x <= 7; x++) {
    for (let z = 0; z <= 6; z++) {
      blocks.push({ type: 'ceiling_tile', x, y: 4.5, z });
    }
  }

  // Back wall (z = -0.5 so interior face is at z = 0) with a window at x = 2,3,4, y = 1.5..2.5
  for (let x = 0; x <= 7; x++) {
    for (let y = 0; y < 4; y++) {
      const isWindow = x >= 2 && x <= 4 && (y === 1 || y === 2);
      if (isWindow) {
        blocks.push({
          type: 'glass',
          x,
          y: y + 0.5,
          z: -0.5,
          id: x === 3 && y === 1 ? 'window' : undefined,
        });
      } else {
        const wallType = y === 0 ? 'stone_brick' : 'plaster_wall';
        blocks.push({ type: wallType, x, y: y + 0.5, z: -0.5 });
      }
    }
  }

  // Window frame trim on interior edge
  blocks.push({ type: 'window_frame', x: 3, y: 1.0, z: 0.02, variant: 'sill' });

  // Left wall (x = -0.5 so interior face is at x = 0)
  for (let z = 0; z <= 6; z++) {
    for (let y = 0; y < 4; y++) {
      if ((z === 2 || z === 3) && y === 1) {
        blocks.push({ type: 'bookshelf', x: 0.0, y: y + 0.5, z, id: z === 2 ? 'bookshelf' : undefined });
        // Keep backing wall behind bookshelf flush
        blocks.push({ type: 'plaster_wall', x: -0.5, y: y + 0.5, z });
      } else {
        blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: -0.5, y: y + 0.5, z });
      }
    }
  }

  // Right wall (x = 7.5 so interior face is at x = 7)
  for (let z = 0; z <= 6; z++) {
    for (let y = 0; y < 4; y++) {
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: 7.5, y: y + 0.5, z });
    }
  }

  // Front wall (z = 6.5 so interior face is at z = 6)
  for (let x = 0; x <= 7; x++) {
    for (let y = 0; y < 4; y++) {
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x, y: y + 0.5, z: 6.5 });
    }
  }

  // Decorative woven rug under the center zone
  for (let x = 2; x <= 4; x++) {
    for (let z = 2; z <= 4; z++) {
      blocks.push({ type: 'rug', x, y: 0.015, z });
    }
  }

  // Desk along the window wall (top surface at y = 0.90)
  blocks.push({ type: 'desk', x: 3, y: 0, z: 1.0, id: 'desk' });

  // Chair directly in front of the desk (seat surface at y = 0.50, facing -Z toward desk)
  blocks.push({ type: 'chair', x: 3, y: 0, z: 2.0, id: 'chair', rotation: 180 });

  // Ceramic mug resting on top of the desk (y = 0.90)
  blocks.push({ type: 'mug', x: 3.45, y: 0.9, z: 0.95, id: 'mug' });

  // Cozy desk lantern resting on the left corner of the desk (y = 0.90)
  blocks.push({ type: 'lamp', x: 2.05, y: 0.9, z: 0.95, id: 'lamp' });

  return blocks;
}

export const ROOM_01: RoomMapData = {
  id: 'room_01',
  name: 'Комната пилота (room_01)',
  bounds: {
    minX: 0.55,
    maxX: 6.45,
    minY: 0.55,
    maxY: 3.45,
    minZ: 0.55,
    maxZ: 5.45,
  },
  spawnPoint: { x: 5.3, y: 0, z: 3.9, rotationY: -Math.PI * 0.72 },
  chairTarget: { x: 3.0, seatY: 0.5, z: 2.0, facingRotationY: Math.PI },
  defaultWideCamera: {
    position: { x: 6.1, y: 2.55, z: 5.15 },
    lookAt: { x: 2.85, y: 1.15, z: 1.2 },
  },
  blocks: generateRoom01Blocks(),
};

export const BUILT_IN_MAPS: Record<string, RoomMapData> = {
  room_01: ROOM_01,
};

/**
 * Validates and parses a custom map JSON file.
 */
export function parseMapJson(jsonText: string): { map?: RoomMapData; error?: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || !Array.isArray(parsed.blocks)) {
      return { error: 'В JSON карты отсутствует массив "blocks".' };
    }
    const base = ROOM_01;
    const blocks: BlockData[] = [];
    for (const raw of parsed.blocks) {
      if (
        raw &&
        typeof raw.type === 'string' &&
        typeof raw.x === 'number' &&
        typeof raw.y === 'number' &&
        typeof raw.z === 'number'
      ) {
        blocks.push({
          type: raw.type,
          x: raw.x,
          y: raw.y,
          z: raw.z,
          id: typeof raw.id === 'string' ? raw.id : undefined,
          rotation: typeof raw.rotation === 'number' ? raw.rotation : undefined,
          variant: typeof raw.variant === 'string' ? raw.variant : undefined,
        });
      }
    }
    return {
      map: {
        id: typeof parsed.id === 'string' ? parsed.id : 'custom_map',
        name: typeof parsed.name === 'string' ? parsed.name : 'Пользовательская карта',
        bounds: parsed.bounds ?? base.bounds,
        spawnPoint: parsed.spawnPoint ?? base.spawnPoint,
        chairTarget: parsed.chairTarget ?? base.chairTarget,
        defaultWideCamera: parsed.defaultWideCamera ?? base.defaultWideCamera,
        blocks,
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Ошибка разбора JSON карты.' };
  }
}
