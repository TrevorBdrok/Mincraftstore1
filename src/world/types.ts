import type * as THREE from 'three';

export type BuiltInBlockType =
  | 'oak_planks'
  | 'stone_brick'
  | 'plaster_wall'
  | 'ceiling_tile'
  | 'glass'
  | 'window_frame'
  | 'desk'
  | 'chair'
  | 'mug'
  | 'lamp'
  | 'bookshelf'
  | 'rug';

export type BlockType = BuiltInBlockType | (string & {});

export interface BlockData {
  /** Block type key registered in BLOCK_BUILDERS */
  type: BlockType;
  /** World X coordinate (grid units, 1 unit = 1 Minecraft block) */
  x: number;
  /** World Y coordinate */
  y: number;
  /** World Z coordinate */
  z: number;
  /** Optional unique ID for targeting by actions (e.g. "mug", "chair_1", "window") */
  id?: string;
  /** Optional Y rotation in degrees (0, 90, 180, 270) */
  rotation?: number;
  /** Optional visual variant label */
  variant?: string;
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

export interface RoomMapData {
  id: string;
  name: string;
  bounds: RoomBounds;
  spawnPoint: { x: number; y: number; z: number; rotationY: number };
  chairTarget: { x: number; seatY: number; z: number; facingRotationY: number };
  defaultWideCamera: {
    position: { x: number; y: number; z: number };
    lookAt: { x: number; y: number; z: number };
  };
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

export interface WorldBuildResult {
  group: THREE.Group;
  props: Map<string, WorldPropHandle>;
  anchors: Map<string, THREE.Vector3>;
  bounds: RoomBounds;
  chairTarget: RoomMapData['chairTarget'];
  spawnPoint: RoomMapData['spawnPoint'];
  defaultWideCamera: RoomMapData['defaultWideCamera'];
  warnings: string[];
  updateTimeOfDay: (timeOfDay: TimeOfDay) => void;
  updateAtmosphere: (elapsed: number) => void;
  applyTexturePack: (pack: TexturePack) => void;
  dispose: () => void;
}
