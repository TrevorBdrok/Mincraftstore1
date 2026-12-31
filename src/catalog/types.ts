import type { ItemCategory, ItemHandsRule, PropHand } from '../props/gripTypes';
import type { ItemBoxPart, ItemOrientationSpec, ItemStackOffset, PropUseMode } from '../props/itemDefinitions';

export type CatalogCategory =
  | 'light'
  | 'tool'
  | 'food'
  | 'weapon'
  | 'furniture'
  | 'container'
  | 'decor'
  | 'document';

export type CatalogMountKind = 'floor_rest' | 'table_rest' | 'wall_mount' | 'hang' | 'hand_only';

export type CatalogAction = 'hold' | 'use' | 'place_on' | 'hang' | 'sit' | 'store' | 'read';

export type CatalogMoodTag = 'warm' | 'cold' | 'danger' | 'cozy' | 'industrial' | 'mystery' | 'magic' | 'neutral';

export interface CatalogLightSpec {
  color: string;
  level: number; // 0..15 Minecraft-style
  flicker?: 'none' | 'subtle' | 'emergency';
}

export interface CatalogMountPoint {
  kind: CatalogMountKind;
  /** Local attachment point on the prop (meters), e.g. bottom-center [0,0,0] for table_rest or top [0,h,0] for hang */
  offset: [number, number, number];
  /** Outward surface normal the prop attaches against */
  normal: [number, number, number];
}

export interface CatalogGripSpec {
  /** Local point on the prop that aligns with the primary hand palm (meters) */
  anchor: [number, number, number];
  pos: [number, number, number];
  rot: [number, number, number];
  handSpacing?: number;
}

export interface CatalogBoxPart extends ItemBoxPart {
  /** Optional vanilla/pack texture hint (e.g. "oak_planks", "iron", "glass") */
  texture?: string;
}

export interface CatalogPropEntry {
  id: string;
  name_ru: string;
  name_en: string;
  synonyms: string[];
  category: CatalogCategory;
  /** Explicit silhouette/archetype tag preventing confusion (e.g. "glass_lantern_lamp" !== "wooden_stick_torch") */
  distinctType: string;
  /** Short Russian visual description */
  description?: string;
  /** Physical bounding dimensions in blocks [width, height, depth] (1 block = 1m = 16px) */
  dimensionsBlocks: [number, number, number];
  /** Strictly cubic model primitives (<= 64 boxes) */
  boxes: CatalogBoxPart[];
  /** Explicit one-hand and two-hand grip specs */
  gripPoints: {
    oneHand: CatalogGripSpec;
    twoHand?: CatalogGripSpec;
    leftHand?: CatalogGripSpec;
  };
  /** Valid mounting/support points */
  mounts: CatalogMountPoint[];
  /** Light emission spec (null for non-light props) */
  light: CatalogLightSpec | null;
  /** Allowed interactions */
  actions: CatalogAction[];
  /** Emotional/mood tags */
  mood_tags: CatalogMoodTag[];

  // Compatibility fields bridging directly into ItemDefinition / grip system
  legacyCategory?: ItemCategory;
  hands: ItemHandsRule;
  defaultHand: PropHand;
  supportedHands: PropHand[];
  defaultGripProfile: string;
  stowSlot: 'back' | 'belt_left' | 'belt_right';
  uses: PropUseMode[];
  maxBites?: number;
  stackable?: boolean;
  maxStack?: number;
  stackOffsets?: ItemStackOffset[];
  orientationCheck: ItemOrientationSpec;
  stowTransform: {
    pos: [number, number, number];
    rot: [number, number, number];
  };
  /** Set true for models created via Gemini generator */
  generated?: boolean;
  createdAt?: string;
}

export interface PropCatalogFile {
  version: number;
  updatedAt: string;
  maxBoxes: number;
  maxPixelsPerAxis: number;
  props: CatalogPropEntry[];
}

export type PropMatchKind = 'exact' | 'synonym' | 'semantic' | 'not_in_catalog';

export interface FindPropResult {
  found: boolean;
  matchKind: PropMatchKind;
  query: string;
  prop: CatalogPropEntry | null;
  score: number;
  /** Standardized missing-model request when found === false */
  missingRequest?: string;
  reason?: string;
}

export const CATALOG_CATEGORY_LABELS: Record<CatalogCategory, string> = {
  light: 'Свет',
  tool: 'Инструменты',
  food: 'Еда и напитки',
  weapon: 'Оружие',
  furniture: 'Мебель',
  container: 'Контейнеры',
  decor: 'Декор',
  document: 'Документы',
};

export const CATALOG_MAX_BOXES = 64;
export const CATALOG_MAX_PIXELS_PER_AXIS = 16;
