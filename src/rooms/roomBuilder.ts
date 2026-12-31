import type { BlockData, RoomBounds, RoomMapData, SeatDef, SolidCollider } from '../world/types';
import type {
  CameraAnchor,
  RoomBuildSpec,
  RoomCommandAddObject,
  SceneObjectEntry,
  SceneObjectKind,
  SceneObjectTag,
  ScenePassport,
  SceneZone,
  WalkableGrid,
} from './types';
import { buildCollidersFromPassport, validateScenePassport } from './validator';

interface FurnitureTemplate {
  blockType: string;
  size: [number, number, number];
  defaultTags: SceneObjectTag[];
  defaultImportance: number;
  solid: boolean;
  mounted?: boolean;
}

/**
 * Cubic furniture templates used by the command-based Room Builder.
 * Every object placed through a template automatically fills its ScenePassport metadata.
 */
export const FURNITURE_TEMPLATES: Record<SceneObjectKind, FurnitureTemplate> = {
  chair_sit: {
    blockType: 'chair',
    size: [0.64, 1.05, 0.64],
    defaultTags: ['sit'],
    defaultImportance: 0.45,
    solid: true,
  },
  chair_eat: {
    blockType: 'chair',
    size: [0.64, 1.05, 0.64],
    defaultTags: ['sit', 'eat'],
    defaultImportance: 0.55,
    solid: true,
  },
  table: {
    blockType: 'desk',
    size: [2.75, 0.9, 0.96],
    defaultTags: ['eat', 'work'],
    defaultImportance: 0.7,
    solid: true,
  },
  bed: {
    blockType: 'bed',
    size: [1.0, 0.62, 1.95],
    defaultTags: ['sleep'],
    defaultImportance: 0.65,
    solid: true,
  },
  shelf: {
    blockType: 'bookshelf',
    size: [0.96, 1.0, 0.42],
    defaultTags: ['store', 'read'],
    defaultImportance: 0.35,
    solid: true,
  },
  door: {
    blockType: 'door',
    size: [1.0, 2.0, 0.24],
    defaultTags: ['enter'],
    defaultImportance: 0.6,
    solid: false,
    mounted: true,
  },
  window: {
    blockType: 'glass',
    size: [1.0, 1.0, 0.2],
    defaultTags: ['light'],
    defaultImportance: 0.4,
    solid: false,
    mounted: true,
  },
  lamp: {
    blockType: 'lamp',
    size: [0.35, 0.46, 0.35],
    defaultTags: ['light'],
    defaultImportance: 0.45,
    solid: false,
    mounted: true,
  },
  crate: {
    blockType: 'crate',
    size: [0.88, 0.88, 0.88],
    defaultTags: ['store'],
    defaultImportance: 0.3,
    solid: true,
  },
  food: {
    blockType: 'bread',
    size: [0.46, 0.24, 0.28],
    defaultTags: ['eat', 'important'],
    defaultImportance: 0.95,
    solid: false,
    mounted: true,
  },
  tool: {
    blockType: 'mug',
    size: [0.24, 0.26, 0.24],
    defaultTags: ['work'],
    defaultImportance: 0.6,
    solid: false,
    mounted: true,
  },
  weapon: {
    blockType: 'crate',
    size: [0.4, 0.9, 0.2],
    defaultTags: ['work'],
    defaultImportance: 0.75,
    solid: false,
    mounted: true,
  },
  decor: {
    blockType: 'mug',
    size: [0.24, 0.26, 0.24],
    defaultTags: [],
    defaultImportance: 0.2,
    solid: false,
    mounted: true,
  },
};

function degToRad(deg = 0): number {
  return (deg * Math.PI) / 180;
}

function forwardFromYaw(yaw: number): [number, number] {
  return [Math.sin(yaw), Math.cos(yaw)];
}

function buildZoneWalkableGrid(
  zone: { minX: number; maxX: number; minZ: number; maxZ: number },
  colliders: SolidCollider[],
  step = 0.5
): WalkableGrid {
  const cols = Math.max(1, Math.floor((zone.maxX - zone.minX) / step) + 1);
  const rows = Math.max(1, Math.floor((zone.maxZ - zone.minZ) / step) + 1);
  const cells: string[] = [];

  for (let r = 0; r < rows; r++) {
    const z = zone.minZ + r * step;
    let line = '';
    for (let c = 0; c < cols; c++) {
      const x = zone.minX + c * step;
      let blocked = false;
      for (const col of colliders) {
        if (x + 0.2 > col.minX && x - 0.2 < col.maxX && z + 0.2 > col.minZ && z - 0.2 < col.maxZ) {
          blocked = true;
          break;
        }
      }
      line += blocked ? '#' : '.';
    }
    cells.push(line);
  }

  return {
    step,
    originX: zone.minX,
    originZ: zone.minZ,
    cols,
    rows,
    cells,
  };
}

function computeInteractionForObject(
  cmd: RoomCommandAddObject,
  rotRad: number,
  bounds: RoomBounds
): SceneObjectEntry['interaction'] {
  const y = cmd.y ?? 0;
  const [fx, fz] = forwardFromYaw(rotRad);

  if (cmd.kind === 'chair_sit' || cmd.kind === 'chair_eat') {
    const exitDist = cmd.kind === 'chair_eat' ? -0.82 : 0.78;
    const ex = Math.min(bounds.maxX - 0.15, Math.max(bounds.minX + 0.15, cmd.x + fx * exitDist));
    const ez = Math.min(bounds.maxZ - 0.15, Math.max(bounds.minZ + 0.15, cmd.z + fz * exitDist));
    return {
      seat: {
        sitPos: [Number(cmd.x.toFixed(2)), 0.5, Number(cmd.z.toFixed(2))],
        lookYaw: Number(rotRad.toFixed(3)),
        exitPos: [Number(ex.toFixed(2)), 0, Number(ez.toFixed(2))],
        tableId: cmd.tableId,
      },
      use_from: [Number(ex.toFixed(2)), 0, Number(ez.toFixed(2))],
    };
  }

  if (cmd.kind === 'door') {
    // Door sits on wall; door_in steps 0.85m into room, door_out 0.65m outside
    const inX = Math.min(bounds.maxX - 0.2, Math.max(bounds.minX + 0.2, cmd.x - fx * 0.95));
    const inZ = Math.min(bounds.maxZ - 0.2, Math.max(bounds.minZ + 0.2, cmd.z - fz * 0.95));
    const outX = cmd.x + fx * 0.55;
    const outZ = cmd.z + fz * 0.55;
    return {
      door_in: [Number(inX.toFixed(2)), 0, Number(inZ.toFixed(2))],
      door_out: [Number(outX.toFixed(2)), 0, Number(outZ.toFixed(2))],
      use_from: [Number(inX.toFixed(2)), 0, Number(inZ.toFixed(2))],
    };
  }

  if (cmd.kind === 'table' || cmd.kind === 'bed' || cmd.kind === 'shelf' || cmd.kind === 'crate') {
    const ux = Math.min(bounds.maxX - 0.2, Math.max(bounds.minX + 0.2, cmd.x + fx * 0.85));
    const uz = Math.min(bounds.maxZ - 0.2, Math.max(bounds.minZ + 0.2, cmd.z + fz * 0.85));
    return { use_from: [Number(ux.toFixed(2)), y, Number(uz.toFixed(2))] };
  }

  if (cmd.kind === 'food' || cmd.kind === 'tool' || cmd.kind === 'weapon') {
    return {
      use_from: [
        Number(cmd.x.toFixed(2)),
        0,
        Number(Math.min(bounds.maxZ - 0.25, cmd.z + 1.85).toFixed(2)),
      ],
    };
  }

  return undefined;
}

/**
 * Builds a strictly cubic RoomMapData AND its matching ScenePassport from declarative commands.
 */
export function buildRoomFromCommands(spec: RoomBuildSpec): {
  map: RoomMapData;
  passport: ScenePassport;
  validation: ReturnType<typeof validateScenePassport>;
} {
  const width = spec.width;
  const depth = spec.depth;
  const height = spec.height ?? 4;
  let timeOfDay = spec.timeOfDay ?? 'dawn';
  let hasOpenSky = spec.hasOpenSky ?? true;

  const bounds: RoomBounds = {
    minX: 0.45,
    maxX: width - 0.45,
    minY: 0.55,
    maxY: height - 0.45,
    minZ: 0.45,
    maxZ: depth - 0.45,
  };

  const blocks: BlockData[] = [];
  const objects: SceneObjectEntry[] = [];
  const zones: SceneZone[] = [];
  const cameraAnchors: CameraAnchor[] = [];
  const seats: Record<string, SeatDef> = {};
  const colliders: SolidCollider[] = [];

  // Floor & ceiling
  for (let x = 0; x <= width; x++) {
    for (let z = 0; z <= depth; z++) {
      blocks.push({ type: 'stone_brick', x, y: -0.5, z });
      blocks.push({ type: 'ceiling_tile', x, y: height + 0.5, z });
    }
  }
  for (let x = 1; x < width; x++) {
    for (let z = 1; z < depth; z++) {
      blocks.push({ type: 'oak_planks', x, y: -0.495, z });
    }
  }

  // Track doorway openings on right wall so wall blocks leave clear door frame
  const doorOpenings: Array<{ x: number; z: number }> = [];
  for (const c of spec.commands) {
    if (c.cmd === 'add_object' && c.kind === 'door') {
      doorOpenings.push({ x: c.x, z: c.z });
    }
  }

  // Outer walls
  const ww = spec.windowWall;
  for (let x = 0; x <= width; x++) {
    for (let y = 0; y < height; y++) {
      const isWin = ww && x >= ww.xStart && x <= ww.xEnd && (y === 1 || y === 2);
      if (isWin) {
        blocks.push({
          type: 'glass',
          x,
          y: y + 0.5,
          z: -0.5,
          id: x === ww.xStart + 1 && y === 1 ? 'window' : undefined,
        });
      } else {
        blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x, y: y + 0.5, z: -0.5 });
      }
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x, y: y + 0.5, z: depth + 0.5 });
    }
  }
  if (ww) {
    blocks.push({
      type: 'window_frame',
      x: (ww.xStart + ww.xEnd) * 0.5,
      y: 0.96,
      z: -0.4,
      variant: 'sill',
    });
  }

  for (let z = 0; z <= depth; z++) {
    for (let y = 0; y < height; y++) {
      blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: -0.5, y: y + 0.5, z });
      const nearDoor = doorOpenings.some((d) => d.x >= width - 0.5 && Math.abs(d.z - z) < 0.6);
      if (!(nearDoor && (y === 0 || y === 1))) {
        blocks.push({ type: y === 0 ? 'stone_brick' : 'plaster_wall', x: width + 0.5, y: y + 0.5, z });
      }
    }
  }

  // Enclosed corridor alcove behind east doorway so sky never leaks
  for (const d of doorOpenings) {
    if (d.x >= width - 0.5) {
      const dz = Math.round(d.z);
      for (let cx = width + 1; cx <= width + 2; cx++) {
        for (let cz = dz - 1; cz <= dz + 1; cz++) {
          blocks.push({ type: 'stone_brick', x: cx, y: -0.5, z: cz });
          blocks.push({ type: 'ceiling_tile', x: cx, y: 2.5, z: cz });
        }
      }
      for (let y = 0; y < 3; y++) {
        for (let cz = dz - 1; cz <= dz + 1; cz++) {
          blocks.push({ type: 'stone_brick', x: width + 2.5, y: y + 0.5, z: cz });
        }
        for (let cx = width + 1; cx <= width + 2; cx++) {
          blocks.push({ type: 'stone_brick', x: cx, y: y + 0.5, z: dz - 1.5 });
          blocks.push({ type: 'stone_brick', x: cx, y: y + 0.5, z: dz + 1.5 });
        }
      }
    }
  }

  // Process declarative commands
  for (const c of spec.commands) {
    if (c.cmd === 'set_lighting') {
      timeOfDay = c.timeOfDay;
      if (typeof c.hasOpenSky === 'boolean') hasOpenSky = c.hasOpenSky;
      continue;
    }

    if (c.cmd === 'add_object') {
      const tpl = FURNITURE_TEMPLATES[c.kind];
      const y = c.y ?? 0;
      const rotDeg = c.rotationDeg ?? 0;
      const rotRad = degToRad(rotDeg);
      const size = c.size ?? tpl.size;
      const tags = Array.from(new Set([...tpl.defaultTags, ...(c.tags ?? [])]));
      const mounted = c.mounted ?? tpl.mounted ?? false;

      blocks.push({
        type: tpl.blockType,
        x: c.x,
        y,
        z: c.z,
        id: c.id,
        rotation: rotDeg,
        lightLevel: c.lightLevel,
        lightColor: c.lightColor,
      });

      const interaction = computeInteractionForObject(c, rotRad, bounds);
      const entry: SceneObjectEntry = {
        id: c.id,
        kind: c.kind,
        label: c.label || c.id,
        tags,
        position: [c.x, y, c.z],
        size,
        rotationY: Number(rotRad.toFixed(3)),
        defaultImportance: c.defaultImportance ?? tpl.defaultImportance,
        solid: tpl.solid,
        mounted,
        lightLevel: c.lightLevel,
        lightColor: c.lightColor,
        interaction,
      };
      objects.push(entry);

      if (tpl.solid && c.kind !== 'chair_sit' && c.kind !== 'chair_eat') {
        const sx = size[0] * Math.abs(Math.cos(rotRad)) + size[2] * Math.abs(Math.sin(rotRad));
        const sz = size[0] * Math.abs(Math.sin(rotRad)) + size[2] * Math.abs(Math.cos(rotRad));
        colliders.push({
          id: c.id,
          label: c.label || c.id,
          minX: c.x - sx * 0.5,
          maxX: c.x + sx * 0.5,
          minZ: c.z - sz * 0.5,
          maxZ: c.z + sz * 0.5,
          maxY: y + size[1],
          ignoreWhenSeated: c.kind === 'table',
        });
      }

      if ((c.kind === 'chair_sit' || c.kind === 'chair_eat') && interaction?.seat) {
        seats[c.id] = {
          id: c.id,
          label: c.label || c.id,
          seatPosition: {
            x: interaction.seat.sitPos[0],
            y: interaction.seat.sitPos[1],
            z: interaction.seat.sitPos[2],
          },
          seatRotationY: interaction.seat.lookYaw,
          exitPosition: {
            x: interaction.seat.exitPos[0],
            y: interaction.seat.exitPos[1],
            z: interaction.seat.exitPos[2],
          },
          exitRotationY: interaction.seat.lookYaw,
        };
      }
      continue;
    }

    if (c.cmd === 'add_zone') {
      zones.push({
        id: c.id,
        name: c.name,
        bounds: { minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ },
      });
      continue;
    }

    if (c.cmd === 'add_anchor') {
      cameraAnchors.push({
        id: c.id,
        zoneId: c.zoneId,
        role: c.role,
        label: c.label,
        position: c.position,
        lookAt: c.lookAt,
        fov: c.fov ?? 48,
        targets: c.targets,
      });
    }
  }

  // Register window object if windowWall was built
  if (ww && !objects.some((o) => o.kind === 'window')) {
    objects.push({
      id: 'window',
      kind: 'window',
      label: 'Окно',
      tags: ['light'],
      position: [(ww.xStart + ww.xEnd) * 0.5, 1.0, -0.5],
      size: [ww.xEnd - ww.xStart + 1, 2.0, 0.2],
      rotationY: 0,
      defaultImportance: 0.4,
      solid: false,
      mounted: true,
    });
  }

  // Auto-generate walkable grid per zone
  const passportCols = buildCollidersFromPassport({
    version: 1,
    roomId: spec.roomId,
    name: spec.name,
    bounds,
    spawnPoint: [spec.spawnPoint.x, spec.spawnPoint.y, spec.spawnPoint.z],
    objects,
    zones,
    cameraAnchors,
  });
  for (const z of zones) {
    z.walkableGrid = buildZoneWalkableGrid(z.bounds, passportCols, 0.5);
  }

  const firstSeat = Object.values(seats)[0];
  const wideAnchor = cameraAnchors.find((a) => a.role === 'wide') ?? cameraAnchors[0];

  const map: RoomMapData = {
    id: spec.roomId,
    name: spec.name,
    bounds,
    spawnPoint: spec.spawnPoint,
    chairTarget: firstSeat
      ? {
          x: firstSeat.seatPosition.x,
          seatY: firstSeat.seatPosition.y,
          z: firstSeat.seatPosition.z,
          facingRotationY: firstSeat.seatRotationY,
        }
      : { x: spec.spawnPoint.x, seatY: 0.5, z: spec.spawnPoint.z, facingRotationY: spec.spawnPoint.rotationY },
    seats,
    defaultWideCamera: wideAnchor
      ? {
          position: { x: wideAnchor.position[0], y: wideAnchor.position[1], z: wideAnchor.position[2] },
          lookAt: { x: wideAnchor.lookAt[0], y: wideAnchor.lookAt[1], z: wideAnchor.lookAt[2] },
        }
      : {
          position: { x: width - 1.5, y: 2.1, z: depth - 0.9 },
          lookAt: { x: width * 0.45, y: 1.15, z: depth * 0.45 },
        },
    colliders,
    hasOpenSky,
    blocks,
  };

  const passport: ScenePassport = {
    version: 1,
    roomId: spec.roomId,
    name: spec.name,
    timeOfDay,
    bounds,
    spawnPoint: [spec.spawnPoint.x, spec.spawnPoint.y, spec.spawnPoint.z],
    objects,
    zones,
    cameraAnchors,
    generatedAt: new Date().toISOString(),
  };

  const validation = validateScenePassport(passport);
  return { map, passport, validation };
}
