import type * as THREE from 'three';

export type BuiltInBlockType =
  | 'oak_planks'
  | 'stone'
  | 'stone_brick'
  | 'cobblestone'
  | 'dirt'
  | 'grass_block'
  | 'oak_log'
  | 'plaster_wall'
  | 'ceiling_tile'
  | 'glass'
  | 'window_frame'
  | 'desk'
  | 'chair'
  | 'mug'
  | 'lamp'
  | 'wall_lamp'
  | 'torch'
  | 'glowstone'
  | 'red_lamp'
  | 'cool_lamp'
  | 'bed'
  | 'bookshelf'
  | 'rug'
  | 'door'
  | 'step_block';

export type BlockType = BuiltInBlockType | (string & {});

export type LightColorPreset = 'warm' | 'cool' | 'red';

export type LightFlickerMode = 'none' | 'subtle' | 'emergency';

export interface BlockData {
  /** Block type key registered in BLOCK_BUILDERS */
  type: BlockType;
  /** World X coordinate (grid units, 1 unit = 1 Minecraft block) */
  x: number;
  /** World Y coordinate */
  y: number;
  /** World Z coordinate */
  z: number;
  /** Optional unique ID for targeting by actions (e.g. "mug", "chair", "window", "door") */
  id?: string;
  /** Optional Y rotation in degrees (0, 90, 180, 270) */
  rotation?: number;
  /** Optional visual variant label */
  variant?: string;
  /** Optional block light emission override (0-15) */
  lightLevel?: number;
  /** Optional light color preset or hex string */
  lightColor?: LightColorPreset | string;
  /** Optional flicker mode for dynamic lights */
  flicker?: LightFlickerMode | boolean;
}

export type TimeOfDay = 'day' | 'sunset' | 'night' | 'dawn';

export interface RoomBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface SolidCollider {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** If true, collider is ignored when the actor is seated (e.g. tucked under desk apron) */
  ignoreWhenSeated?: boolean;
  /** Optional height of collider top in world units (default 2.0) */
  maxY?: number;
}

export interface SeatDef {
  id: string;
  label: string;
  seatPosition: { x: number; y: number; z: number };
  seatRotationY: number;
  exitPosition: { x: number; y: number; z: number };
  exitRotationY: number;
}

export interface RoomMapData {
  id: string;
  name: string;
  bounds: RoomBounds;
  spawnPoint: { x: number; y: number; z: number; rotationY: number };
  chairTarget: { x: number; seatY: number; z: number; facingRotationY: number };
  seats?: Record<string, SeatDef>;
  defaultWideCamera: {
    position: { x: number; y: number; z: number };
    lookAt: { x: number; y: number; z: number };
  };
  colliders?: SolidCollider[];
  /** Floor heights for step-up/step-down jumps (optional lookup by rounded x,z) */
  walkableSurfaceY?: (x: number, z: number) => number;
  /** Whether the map has open sky outside windows (default true) */
  hasOpenSky?: boolean;
  blocks: BlockData[];
}

export interface TexturePackInfo {
  id: string;
  name: string;
  isCustom?: boolean;
}

export interface TexturePack extends TexturePackInfo {
  textures: Record<string, THREE.Texture>;
  dispose: () => void;
}

export interface WorldPropHandle {
  id: string;
  type: BlockType;
  mesh: THREE.Object3D;
  homeParent: THREE.Object3D;
  homePosition: THREE.Vector3;
  homeRotation: THREE.Euler;
  homeScale: THREE.Vector3;
}

export interface VoxelLightSample {
  sky: number;
  block: number;
  r: number;
  g: number;
  b: number;
}

export interface WorldBuildResult {
  group: THREE.Group;
  props: Map<string, WorldPropHandle>;
  anchors: Map<string, THREE.Vector3>;
  colliders: SolidCollider[];
  seats: Record<string, SeatDef>;
  bounds: RoomBounds;
  chairTarget: RoomMapData['chairTarget'];
  spawnPoint: RoomMapData['spawnPoint'];
  defaultWideCamera: RoomMapData['defaultWideCamera'];
  warnings: string[];
  updateTimeOfDay: (timeOfDay: TimeOfDay) => void;
  updateAtmosphere: (elapsed: number) => void;
  applyTexturePack: (pack: TexturePack) => void;
  sampleLightAt: (x: number, y: number, z: number) => VoxelLightSample;
  recomputeLighting: () => void;
  getLightStats: () => {
    sourceCount: number;
    maxBlockLight: number;
    maxSkyLight: number;
    activeFlickers: number;
  };
  setBlockLightLevel: (x: number, y: number, z: number, level: number, color?: LightColorPreset | string) => void;
  setDoorState: (doorId: string, openAmount: number) => void;
  getDoorState: (doorId: string) => number;
  dispose: () => void;
}
