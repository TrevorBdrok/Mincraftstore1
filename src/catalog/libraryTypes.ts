import type { CatalogBoxPart, CatalogPropEntry } from './types';

export type AssetKind =
  | 'prop'
  | 'vehicle'
  | 'location_template'
  | 'background'
  | 'clothing'
  | 'effect';

export type AssetStatus = 'draft' | 'verified' | 'deprecated';

export type AssetEraStyle = 'sci_fi' | 'medieval' | 'modern' | 'fantasy' | 'universal';
export type AssetSizeClass = 'tiny' | 'small' | 'medium' | 'large' | 'huge';
export type AssetPlacement = 'inside' | 'outside' | 'both';

export interface AssetStandardTags {
  type: string;
  era_style: AssetEraStyle;
  size: AssetSizeClass;
  mood: string[];
  placement: AssetPlacement;
  holdable: boolean;
  emissive: boolean;
}

export interface AssetParentRef {
  id: string;
  changes: string;
}

export interface AssetUsageEntry {
  part: string;
  scene: string;
  with?: string[];
}

export interface AssetModulePart {
  id: string;
  role:
    | 'hull'
    | 'cabin'
    | 'engine'
    | 'wheel'
    | 'window'
    | 'door'
    | 'roof'
    | 'trunk'
    | 'canopy'
    | 'walls'
    | 'frame'
    | 'core'
    | 'accent'
    | 'custom';
  position: [number, number, number];
  rotationY?: number;
  /** Strictly cubic boxes (max 64 boxes per module) */
  boxes: CatalogBoxPart[];
}

export interface LibraryAssetEntry {
  id: string;
  name_ru: string;
  name_en: string;
  kind: AssetKind;
  synonyms: string[];
  description: string;
  tags: {
    standard: AssetStandardTags;
    free: string[];
  };
  parent: AssetParentRef | null;
  params: Record<string, string | number | boolean | number[]>;
  dimensionsBlocks: [number, number, number];
  /** Direct boxes for simple assets (<= 64). Composite assets use `modules`. */
  boxes?: CatalogBoxPart[];
  /** Composite modular parts; each module <= 64 cubes and verified separately */
  modules?: AssetModulePart[];
  /** Optional generated preview data URL */
  thumbnail?: string;
  status: AssetStatus;
  usageHistory: AssetUsageEntry[];
  /** Why created from scratch (required if parent is null and generated via AI) */
  createdReason?: string;
  /** Links back to raw prop catalog entry when kind === 'prop' */
  sourceProp?: CatalogPropEntry;
  mountPoints?: Array<{ kind: string; offset: [number, number, number] }>;
}

export interface AssetLibraryFile {
  version: number;
  updatedAt: string;
  maxBoxesPerModule: number;
  assets: LibraryAssetEntry[];
}

export interface LibrarySearchFilters {
  kind?: AssetKind | 'all';
  era_style?: AssetEraStyle | 'all';
  placement?: AssetPlacement | 'all';
  status?: AssetStatus | 'all';
  tag?: string;
  holdableOnly?: boolean;
  emissiveOnly?: boolean;
}

export interface LibrarySearchMatch {
  asset: LibraryAssetEntry;
  score: number;
  reasons: string[];
}

export const ASSET_KIND_LABELS: Record<AssetKind, string> = {
  prop: 'Предмет',
  vehicle: 'Транспорт',
  location_template: 'Шаблон локации',
  background: 'Фоновый элемент',
  clothing: 'Одежда / скин',
  effect: 'Эффект',
};

export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
  draft: 'черновик',
  verified: 'проверен',
  deprecated: 'устарел',
};

export const ASSET_ERA_LABELS: Record<AssetEraStyle, string> = {
  sci_fi: 'Космос / Sci-Fi',
  medieval: 'Средневековье',
  modern: 'Современность',
  fantasy: 'Фэнтези',
  universal: 'Универсальный',
};

export const MAX_BOXES_PER_MODULE = 64;
