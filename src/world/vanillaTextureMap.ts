/**
 * Mapping table: Vanilla Minecraft texture filenames (1.13+ and legacy 1.4.2)
 * -> Engine block texture keys (including per-face top / side / bottom slots).
 *
 * To add support for a new vanilla file, just add a line here!
 */
export const VANILLA_TO_ENGINE_MAP: Record<string, string[]> = {
  // Planks / wood
  oak_planks: ['oak_planks', 'desk'],
  planks_oak: ['oak_planks', 'desk'],
  spruce_planks: ['chair', 'window_frame'],
  planks_spruce: ['chair', 'window_frame'],
  birch_planks: ['ceiling_tile'],
  planks_birch: ['ceiling_tile'],
  dark_oak_planks: ['window_frame'],
  planks_big_oak: ['window_frame'],
  door_wood_upper: ['door_top'],
  door_wood_lower: ['door_bottom'],
  oak_door_top: ['door_top'],
  oak_door_bottom: ['door_bottom'],

  // Logs (multi-face support: side vs top/bottom)
  oak_log: ['oak_log_side'],
  log_oak: ['oak_log_side'],
  oak_log_top: ['oak_log_top'],
  log_oak_top: ['oak_log_top'],

  // Stone / walls
  stone: ['stone'],
  stone_bricks: ['stone_brick'],
  stonebrick: ['stone_brick'],
  cobblestone: ['cobblestone'],
  sandstone: ['plaster_wall'],
  sandstone_normal: ['plaster_wall'],
  smooth_sandstone: ['plaster_wall'],
  dirt: ['dirt'],

  // Grass (multi-face: top / side / bottom)
  grass_block_top: ['grass_block_top'],
  grass_top: ['grass_block_top'],
  grass_block_side: ['grass_block_side'],
  grass_side: ['grass_block_side'],

  // Glass & furniture
  glass: ['glass'],
  bookshelf: ['bookshelf'],
  red_wool: ['rug'],
  wool_colored_red: ['rug'],
  blue_wool: ['chair_cushion'],
  wool_colored_blue: ['chair_cushion'],
  glowstone: ['lamp_core'],
  iron_block: ['lamp_frame'],
  white_terracotta: ['mug'],
  hardened_clay_stained_white: ['mug'],
};

/**
 * Tile coordinates (column, row) in a classic 16x16 Minecraft 1.4.2 terrain.png atlas (256x256).
 * Used when loading legacy resource packs such as FinlandPack-16x16-142-V142.
 */
export interface AtlasTileCoord {
  col: number;
  row: number;
  tintHex?: string;
}

export const TERRAIN_ATLAS_MAP: Record<string, AtlasTileCoord> = {
  grass_block_top: { col: 0, row: 0 },
  stone: { col: 1, row: 0 },
  dirt: { col: 2, row: 0 },
  grass_block_side: { col: 3, row: 0 },
  oak_planks: { col: 4, row: 0 },
  ceiling_tile: { col: 6, row: 13 }, // birch planks
  cobblestone: { col: 0, row: 1 },
  oak_log_side: { col: 4, row: 1 },
  oak_log_top: { col: 5, row: 1 },
  bookshelf: { col: 3, row: 2 },
  glass: { col: 1, row: 3 },
  stone_brick: { col: 6, row: 3 },
  plaster_wall: { col: 0, row: 11 }, // sandstone wall
  desk: { col: 6, row: 12 }, // spruce planks for rich dark desk contrast
  chair: { col: 4, row: 0 },
  chair_cushion: { col: 1, row: 11 }, // blue wool
  window_frame: { col: 4, row: 1 }, // dark oak log bark
  rug: { col: 1, row: 8 }, // red spiral wool in FinlandPack
  door_top: { col: 1, row: 5 },
  door_bottom: { col: 1, row: 6 },
};

/**
 * Multi-face texture definitions for blocks whose top / side / bottom use different textures.
 * Each entry maps Three.js BoxGeometry material indices:
 * [0:+X, 1:-X, 2:+Y(top), 3:-Y(bottom), 4:+Z, 5:-Z]
 */
export interface BlockFaceTextureKeys {
  top: string;
  side: string;
  bottom: string;
}

export const MULTI_FACE_BLOCKS: Record<string, BlockFaceTextureKeys> = {
  grass_block: {
    top: 'grass_block_top',
    side: 'grass_block_side',
    bottom: 'dirt',
  },
  oak_log: {
    top: 'oak_log_top',
    side: 'oak_log_side',
    bottom: 'oak_log_top',
  },
};
