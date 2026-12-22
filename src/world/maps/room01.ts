import type { BlockData, RoomMapData, SeatDef, SolidCollider } from '../types';

function generateRoom01Blocks(): BlockData[] {
  const blocks: BlockData[] = [];

  // Floor: X = 0..7, Z = 0..6, surface at y = 0.0
  for (let x = 0; x <= 7; x++) {
    for (let z = 0; z <= 6; z++) {
      blocks.push({ type: 'oak_planks', x, y: -0.5, z });
    }
  }

  // Ceiling: y = 4.5
  for (let x = 0; x <= 7; x++) {
    for (let z = 0; z <= 6; z++) {
      blocks.push({ type: 'ceiling_tile', x, y: 4.5, z });
    }
  }

  // Back wall (z = -0.5) with window at x = 2..4, y = 1..2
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

  // Corner structural oak log pillars
  for (let y = 0; y < 4; y++) {
    blocks.push({ type: 'oak_log', x: 0, y: y + 0.5, z: 0 });
    blocks.push({ type: 'oak_log', x: 7, y: y + 0.5, z: 0 });
  }

  blocks.push({ type: 'window_frame', x: 3, y: 1.0, z: 0.02, variant: 'sill' });

  // Left wall (x = -0.5) + bookshelf
  for (let z = 0; z <= 6; z++) {
    for (let y = 0; y < 4; y++) {
      if ((z === 2 || z === 3) && y === 1) {
        blocks.push({ type: 'bookshelf', x: 0.0, y: y + 0.5, z, id: z === 2 ? 'bookshelf' : undefined });
        blocks.push({ type: 'plaster_wall', x: -0.5, y: y + 0.5, z });
      } else {
        blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: -0.5, y: y + 0.5, z });
      }
    }
  }

  // Right wall (x = 7.5)
  for (let z = 0; z <= 6; z++) {
    for (let y = 0; y < 4; y++) {
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: 7.5, y: y + 0.5, z });
    }
  }

  // Wooden door flush on right wall (z = 4.1), facing -X into the room
  blocks.push({ type: 'door', x: 6.92, y: 0, z: 4.1, id: 'door', rotation: -90 });

  // Front wall (z = 6.5)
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
  blocks.push({ type: 'chair', x: 3, y: 0, z: 2.05, id: 'chair', rotation: 180 });

  // Ceramic mug resting on top of the desk (y = 0.90)
  blocks.push({ type: 'mug', x: 3.45, y: 0.9, z: 0.95, id: 'mug' });

  // Cozy desk lantern resting on the left corner of the desk (y = 0.90)
  blocks.push({
    type: 'lamp',
    x: 2.05,
    y: 0.9,
    z: 0.95,
    id: 'lamp',
    lightLevel: 14,
    lightColor: 'warm',
    flicker: 'subtle',
  });

  // Subtle exterior grass blocks visible outside the window
  for (let x = 1; x <= 5; x++) {
    blocks.push({ type: 'grass_block', x, y: 0.1, z: -1.6 });
  }

  return blocks;
}

export const ROOM_01_COLLIDERS: SolidCollider[] = [
  { id: 'wall_back', label: 'Задняя стена', minX: -1, maxX: 8, minZ: -1, maxZ: 0.0 },
  { id: 'wall_front', label: 'Передняя стена', minX: -1, maxX: 8, minZ: 6.0, maxZ: 7.0 },
  { id: 'wall_left', label: 'Левая стена', minX: -1, maxX: 0.0, minZ: -1, maxZ: 7 },
  { id: 'wall_right', label: 'Правая стена', minX: 7.0, maxX: 8.0, minZ: -1, maxZ: 7 },
  { id: 'desk', label: 'Стол', minX: 1.62, maxX: 4.38, minZ: 0.52, maxZ: 1.48, ignoreWhenSeated: true },
  { id: 'chair', label: 'Стул', minX: 2.68, maxX: 3.32, minZ: 1.72, maxZ: 2.38, ignoreWhenSeated: true },
  { id: 'bookshelf', label: 'Книжная полка', minX: -0.2, maxX: 0.25, minZ: 1.5, maxZ: 3.5 },
];

export const ROOM_01_SEATS: Record<string, SeatDef> = {
  chair: {
    id: 'chair',
    label: 'Стул у стола',
    seatPosition: { x: 3.0, y: 0.5, z: 2.05 },
    seatRotationY: Math.PI,
    exitPosition: { x: 3.0, y: 0.0, z: 2.95 },
    exitRotationY: Math.PI,
  },
};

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
  spawnPoint: { x: 5.2, y: 0, z: 3.25, rotationY: -Math.PI * 0.72 },
  chairTarget: { x: 3.0, seatY: 0.5, z: 2.05, facingRotationY: Math.PI },
  seats: ROOM_01_SEATS,
  defaultWideCamera: {
    position: { x: 0.9, y: 1.85, z: 5.35 },
    lookAt: { x: 4.15, y: 0.98, z: 2.35 },
  },
  colliders: ROOM_01_COLLIDERS,
  hasOpenSky: true,
  blocks: generateRoom01Blocks(),
};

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
          lightLevel: typeof raw.lightLevel === 'number' ? raw.lightLevel : undefined,
          lightColor: typeof raw.lightColor === 'string' ? raw.lightColor : undefined,
          flicker: raw.flicker,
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
        seats: parsed.seats ?? base.seats,
        defaultWideCamera: parsed.defaultWideCamera ?? base.defaultWideCamera,
        colliders: Array.isArray(parsed.colliders) ? parsed.colliders : base.colliders,
        hasOpenSky: parsed.hasOpenSky !== false,
        blocks,
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Ошибка разбора JSON карты.' };
  }
}
