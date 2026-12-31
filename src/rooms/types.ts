import type { RoomBounds, TimeOfDay } from '../world/types';

export type SceneObjectKind =
  | 'chair_sit'
  | 'chair_eat'
  | 'table'
  | 'bed'
  | 'door'
  | 'window'
  | 'lamp'
  | 'shelf'
  | 'crate'
  | 'food'
  | 'tool'
  | 'weapon'
  | 'decor';

export type SceneObjectTag =
  | 'sit'
  | 'eat'
  | 'sleep'
  | 'work'
  | 'enter'
  | 'light'
  | 'read'
  | 'store'
  | 'important';

export type CameraAnchorRole =
  | 'wide'
  | 'medium'
  | 'door'
  | 'corner'
  | 'table_close'
  | 'close_up'
  | 'custom';

export interface SeatInteractionPoint {
  sitPos: [number, number, number];
  lookYaw: number;
  exitPos: [number, number, number];
  tableId?: string;
}

export interface SceneObjectInteraction {
  seat?: SeatInteractionPoint;
  use_from?: [number, number, number];
  door_in?: [number, number, number];
  door_out?: [number, number, number];
}

export interface SceneObjectEntry {
  id: string;
  kind: SceneObjectKind;
  label?: string;
  tags: SceneObjectTag[];
  position: [number, number, number];
  size: [number, number, number];
  rotationY: number;
  defaultImportance: number;
  /** True if this object blocks actor movement (tables, shelves, crates, closed walls) */
  solid?: boolean;
  /** True if mounted on a surface (table/shelf) or wall/ceiling */
  mounted?: boolean;
  lightLevel?: number;
  lightColor?: 'warm' | 'cool' | 'red';
  interaction?: SceneObjectInteraction;
}

export interface WalkableGrid {
  step: number;
  originX: number;
  originZ: number;
  cols: number;
  rows: number;
  /** '.' = walkable, '#' = blocked */
  cells: string[];
}

export interface SceneZone {
  id: string;
  name: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  walkableGrid?: WalkableGrid;
}

export interface CameraAnchor {
  id: string;
  zoneId: string;
  role: CameraAnchorRole;
  label: string;
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  targets?: string[];
}

export interface SceneActorMark {
  id: string;
  zoneId: string;
  label: string;
  position: [number, number, number];
  lookYaw: number;
  /** Area/object this mark sits near (e.g. table, door, window, lamp) */
  near?: string;
  /** Camera anchor IDs with a clean sightline to this mark */
  visibleFromAnchors: string[];
}

export interface ScenePassport {
  version: number;
  roomId: string;
  name: string;
  timeOfDay?: TimeOfDay;
  bounds: RoomBounds;
  spawnPoint: [number, number, number];
  objects: SceneObjectEntry[];
  zones: SceneZone[];
  cameraAnchors: CameraAnchor[];
  marks?: SceneActorMark[];
  generatedAt?: string;
}

export interface PassportValidationIssue {
  code:
    | 'unreachable_object'
    | 'blocked_chair_exit'
    | 'blocked_door_passage'
    | 'missing_light'
    | 'object_overlap'
    | 'anchor_inside_block'
    | 'anchor_out_of_bounds'
    | 'anchor_occluded'
    | 'room_not_enclosed'
    | 'anchor_looks_outside';
  severity: 'error' | 'warn';
  objectId?: string;
  anchorId?: string;
  message: string;
  fixHint?: string;
}

export interface PassportValidationResult {
  valid: boolean;
  errors: PassportValidationIssue[];
  warnings: PassportValidationIssue[];
}

export interface RoomCommandAddObject {
  cmd: 'add_object';
  id: string;
  kind: SceneObjectKind;
  label?: string;
  x: number;
  y?: number;
  z: number;
  rotationDeg?: number;
  tableId?: string;
  tags?: SceneObjectTag[];
  defaultImportance?: number;
  lightLevel?: number;
  lightColor?: 'warm' | 'cool' | 'red';
  size?: [number, number, number];
  mounted?: boolean;
}

export interface RoomCommandAddZone {
  cmd: 'add_zone';
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomCommandAddAnchor {
  cmd: 'add_anchor';
  id: string;
  zoneId: string;
  role: CameraAnchorRole;
  label: string;
  position: [number, number, number];
  lookAt: [number, number, number];
  fov?: number;
  targets?: string[];
}

export interface RoomCommandSetLighting {
  cmd: 'set_lighting';
  timeOfDay: TimeOfDay;
  hasOpenSky?: boolean;
}

export type RoomBuildCommand =
  | RoomCommandAddObject
  | RoomCommandAddZone
  | RoomCommandAddAnchor
  | RoomCommandSetLighting;

export interface RoomBuildSpec {
  roomId: string;
  name: string;
  width: number;
  depth: number;
  height?: number;
  spawnPoint: { x: number; y: number; z: number; rotationY: number };
  windowWall?: { wall: 'north'; xStart: number; xEnd: number };
  timeOfDay?: TimeOfDay;
  hasOpenSky?: boolean;
  commands: RoomBuildCommand[];
}

export const OBJECT_KIND_LABELS: Record<SceneObjectKind, string> = {
  chair_sit: 'Стул (сидеть)',
  chair_eat: 'Стул (у стола)',
  table: 'Стол',
  bed: 'Кровать',
  door: 'Дверь',
  window: 'Окно',
  lamp: 'Лампа',
  shelf: 'Полка',
  crate: 'Ящик',
  food: 'Еда',
  tool: 'Инструмент',
  weapon: 'Оружие',
  decor: 'Декор',
};
