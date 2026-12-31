import { findProp } from './propCatalog';
import type { CatalogMountKind, CatalogPropEntry } from './types';
import type { BlockData, RoomMapData } from '../world/types';

export interface ScenePropAuditIssue {
  propId: string;
  blockType: string;
  catalogId: string | null;
  kind: 'floating' | 'furniture_overlap' | 'not_visible' | 'missing_in_catalog' | 'bad_mount';
  severity: 'warn' | 'error';
  message: string;
  currentPos: [number, number, number];
  suggestedPos?: [number, number, number];
  suggestedMount?: CatalogMountKind;
}

export interface ScenePropAuditEntry {
  propId: string;
  blockType: string;
  catalogEntry: CatalogPropEntry | null;
  position: [number, number, number];
  supportedBy: string | null;
  mountKind: CatalogMountKind | 'unknown';
  floating: boolean;
  overlappingWith: string | null;
  suggestedPos?: [number, number, number];
  ok: boolean;
}

export interface ScenePropAuditReport {
  mapId: string;
  checkedCount: number;
  okCount: number;
  issueCount: number;
  entries: ScenePropAuditEntry[];
  issues: ScenePropAuditIssue[];
}

const STRUCTURAL_TYPES = new Set([
  'oak_planks',
  'stone',
  'stone_brick',
  'cobblestone',
  'dirt',
  'grass_block',
  'oak_log',
  'plaster_wall',
  'ceiling_tile',
  'glass',
  'window_frame',
  'rug',
  'door',
  'step_block',
]);

interface SupportFootprint {
  halfX: number;
  height: number;
  halfZ: number;
}

const SUPPORT_FOOTPRINT_BY_TYPE: Record<string, SupportFootprint> = {
  desk: { halfX: 1.42, height: 0.9, halfZ: 0.55 },
  table: { halfX: 1.42, height: 0.9, halfZ: 0.55 },
  chair: { halfX: 0.35, height: 0.45, halfZ: 0.35 },
  crate: { halfX: 0.5, height: 0.9, halfZ: 0.5 },
  bed: { halfX: 0.6, height: 0.55, halfZ: 1.0 },
  bookshelf: { halfX: 0.5, height: 1.0, halfZ: 0.42 },
  step_block: { halfX: 0.55, height: 0.5, halfZ: 0.55 },
  oak_planks: { halfX: 0.55, height: 1.0, halfZ: 0.55 },
  stone: { halfX: 0.55, height: 1.0, halfZ: 0.55 },
  stone_brick: { halfX: 0.55, height: 1.0, halfZ: 0.55 },
  cobblestone: { halfX: 0.55, height: 1.0, halfZ: 0.55 },
  plaster_wall: { halfX: 0.55, height: 1.0, halfZ: 0.55 },
};

function isNearWall(b: BlockData, map: RoomMapData): boolean {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  return (
    Math.abs(b.x - minX) <= 0.65 ||
    Math.abs(b.x - maxX) <= 0.65 ||
    Math.abs(b.z - minZ) <= 0.65 ||
    Math.abs(b.z - maxZ) <= 0.65
  );
}

function isNearCeiling(b: BlockData, map: RoomMapData): boolean {
  return Math.abs(b.y - map.bounds.maxY) <= 0.75;
}

function findSupportSurface(
  b: BlockData,
  allBlocks: BlockData[],
  map: RoomMapData
): { label: string; y: number; mountKind: CatalogMountKind } | null {
  // Floor (within 0.12 of floor plane)
  if (Math.abs(b.y - map.bounds.minY) <= 0.12 || Math.abs(b.y) <= 0.12) {
    return { label: 'floor', y: map.bounds.minY, mountKind: 'floor_rest' };
  }

  // Supporting block underneath within real footprint
  let best: { label: string; y: number; mountKind: CatalogMountKind } | null = null;
  let bestDist = Infinity;
  for (const other of allBlocks) {
    if (other === b) continue;
    const fp = SUPPORT_FOOTPRINT_BY_TYPE[other.type];
    if (!fp) continue;
    const topY = other.y + fp.height;
    const dx = Math.abs(b.x - other.x);
    const dz = Math.abs(b.z - other.z);
    if (dx <= fp.halfX && dz <= fp.halfZ) {
      const dist = Math.abs(b.y - topY);
      if (dist <= 0.25 && dist < bestDist) {
        bestDist = dist;
        best = {
          label: other.id || other.type,
          y: Number(topY.toFixed(3)),
          mountKind: other.type === 'desk' || other.type === 'table' ? 'table_rest' : 'floor_rest',
        };
      }
    }
  }
  if (best) return best;

  // Adjacent structural wall / exterior peek corridor wall
  for (const other of allBlocks) {
    if (other === b) continue;
    if (other.type !== 'plaster_wall' && other.type !== 'stone_brick' && other.type !== 'oak_planks') continue;
    if (Math.abs(b.y - other.y) <= 0.75 && Math.hypot(b.x - other.x, b.z - other.z) <= 1.1) {
      return { label: other.id || other.type, y: b.y, mountKind: 'wall_mount' };
    }
  }

  // Wall mount within room bounds
  if (isNearWall(b, map)) {
    return { label: 'wall', y: b.y, mountKind: 'wall_mount' };
  }

  // Ceiling hang
  if (isNearCeiling(b, map)) {
    return { label: 'ceiling', y: map.bounds.maxY - 0.3, mountKind: 'hang' };
  }

  return null;
}

function findNearestValidMount(
  b: BlockData,
  entry: CatalogPropEntry | null,
  allBlocks: BlockData[],
  map: RoomMapData
): { pos: [number, number, number]; mount: CatalogMountKind } {
  const allowedMounts = new Set<CatalogMountKind>(
    entry?.mounts.map((m) => m.kind) ?? ['table_rest', 'floor_rest']
  );

  let best: { pos: [number, number, number]; mount: CatalogMountKind; dist: number } | null = null;

  // Candidate tables/desks
  if (allowedMounts.has('table_rest')) {
    for (const other of allBlocks) {
      if (other.type !== 'desk' && other.type !== 'table' && other.type !== 'crate') continue;
      const topY = other.y + (SUPPORT_FOOTPRINT_BY_TYPE[other.type]?.height ?? 0.9);
      const dist = Math.hypot(b.x - other.x, b.y - topY, b.z - other.z);
      if (!best || dist < best.dist) {
        best = { pos: [other.x, Number(topY.toFixed(3)), other.z], mount: 'table_rest', dist };
      }
    }
  }

  // Candidate wall mount
  if (allowedMounts.has('wall_mount')) {
    const candidates: Array<[number, number, number]> = [
      [map.bounds.minX + 0.24, Math.max(1.2, Math.min(2.2, b.y)), b.z],
      [map.bounds.maxX - 0.24, Math.max(1.2, Math.min(2.2, b.y)), b.z],
      [b.x, Math.max(1.2, Math.min(2.2, b.y)), map.bounds.minZ + 0.24],
      [b.x, Math.max(1.2, Math.min(2.2, b.y)), map.bounds.maxZ - 0.24],
    ];
    for (const c of candidates) {
      const dist = Math.hypot(b.x - c[0], b.y - c[1], b.z - c[2]);
      if (!best || dist < best.dist) {
        best = { pos: c, mount: 'wall_mount', dist };
      }
    }
  }

  // Candidate floor rest
  if (allowedMounts.has('floor_rest') || !best) {
    const clampedX = Math.max(map.bounds.minX + 0.5, Math.min(map.bounds.maxX - 0.5, b.x));
    const clampedZ = Math.max(map.bounds.minZ + 0.5, Math.min(map.bounds.maxZ - 0.5, b.z));
    const floorPos: [number, number, number] = [clampedX, map.bounds.minY, clampedZ];
    const dist = Math.hypot(b.x - floorPos[0], b.y - floorPos[1], b.z - floorPos[2]);
    if (!best || dist < best.dist) {
      best = { pos: floorPos, mount: 'floor_rest', dist };
    }
  }

  return { pos: best.pos, mount: best.mount };
}

function checkOverlapWithFurniture(
  b: BlockData,
  entry: CatalogPropEntry | null,
  allBlocks: BlockData[]
): { blockerId: string; pushOutPos?: [number, number, number] } | null {
  const halfW = (entry?.dimensionsBlocks[0] ?? 0.35) * 0.45;
  const height = entry?.dimensionsBlocks[1] ?? 0.4;
  const halfD = (entry?.dimensionsBlocks[2] ?? 0.35) * 0.45;

  for (const other of allBlocks) {
    if (other === b) continue;
    if (STRUCTURAL_TYPES.has(other.type)) continue;
    if (other.type === b.type && other.x === b.x && other.y === b.y && other.z === b.z) continue;

    const fp = SUPPORT_FOOTPRINT_BY_TYPE[other.type];
    if (!fp) continue;
    // Skip if resting ON TOP of this surface (allow small 0.04m wall/shelf tolerance)
    if (b.y >= other.y + fp.height - 0.16) continue;
    if (b.y + height <= other.y + 0.05) continue;

    const overlapX = Math.abs(b.x - other.x) < halfW + fp.halfX * 0.85;
    const overlapZ = Math.abs(b.z - other.z) < halfD + fp.halfZ * 0.85;
    if (overlapX && overlapZ) {
      return {
        blockerId: other.id || other.type,
        pushOutPos: [b.x, Number((other.y + fp.height).toFixed(3)), b.z],
      };
    }
  }
  return null;
}

/**
 * Audits all non-structural props placed in a room map for:
 * - catalog presence (no silent missing/substituted types),
 * - surface support (not floating),
 * - furniture intersection (no interpenetration),
 * - optional ID-pass visibility threshold for important props.
 */
export function auditSceneProps(
  map: RoomMapData,
  options?: {
    idPassVisibility?: Record<string, number>;
    minVisibilityPct?: number;
  }
): ScenePropAuditReport {
  const entries: ScenePropAuditEntry[] = [];
  const issues: ScenePropAuditIssue[] = [];
  const minVis = options?.minVisibilityPct ?? 0.004;

  const propBlocks = map.blocks.filter((b) => !STRUCTURAL_TYPES.has(b.type));

  for (const b of propBlocks) {
    const propId = b.id || `${b.type}_${Math.round(b.x * 10)}_${Math.round(b.z * 10)}`;
    const lookup = findProp(b.type);
    const catalogEntry = lookup.found ? lookup.prop : null;
    const currentPos: [number, number, number] = [b.x, b.y, b.z];

    const support = findSupportSurface(b, map.blocks, map);
    const overlap = checkOverlapWithFurniture(b, catalogEntry, map.blocks);
    const isFloating = support === null;

    let suggestedPos: [number, number, number] | undefined;
    let suggestedMount: CatalogMountKind | undefined;

    if (!lookup.found) {
      issues.push({
        propId,
        blockType: b.type,
        catalogId: null,
        kind: 'missing_in_catalog',
        severity: 'error',
        message: lookup.missingRequest || `нужна модель: ${b.type}`,
        currentPos,
      });
    }

    if (isFloating) {
      const snapped = findNearestValidMount(b, catalogEntry, map.blocks, map);
      suggestedPos = snapped.pos;
      suggestedMount = snapped.mount;
      issues.push({
        propId,
        blockType: b.type,
        catalogId: catalogEntry?.id ?? null,
        kind: 'floating',
        severity: 'error',
        message: `Предмет «${catalogEntry?.name_ru || propId}» висит в воздухе (y=${b.y.toFixed(2)}). Рекомендуется сместить к опоре ${snapped.mount} [${snapped.pos.join(', ')}].`,
        currentPos,
        suggestedPos,
        suggestedMount,
      });
    }

    if (overlap) {
      const snapped = overlap.pushOutPos ?? findNearestValidMount(b, catalogEntry, map.blocks, map).pos;
      suggestedPos = snapped;
      issues.push({
        propId,
        blockType: b.type,
        catalogId: catalogEntry?.id ?? null,
        kind: 'furniture_overlap',
        severity: 'warn',
        message: `Предмет «${catalogEntry?.name_ru || propId}» пересекается с мебелью «${overlap.blockerId}». Рекомендуется поднять/сместить на [${snapped.join(', ')}].`,
        currentPos,
        suggestedPos,
      });
    }

    if (options?.idPassVisibility && propId in options.idPassVisibility) {
      const area = options.idPassVisibility[propId] ?? 0;
      if (area < minVis) {
        issues.push({
          propId,
          blockType: b.type,
          catalogId: catalogEntry?.id ?? null,
          kind: 'not_visible',
          severity: 'warn',
          message: `Предмет «${catalogEntry?.name_ru || propId}» почти не виден в кадре (площадь ID-прохода ${(area * 100).toFixed(2)}% < ${(minVis * 100).toFixed(2)}%).`,
          currentPos,
        });
      }
    }

    const ok = !isFloating && !overlap && lookup.found;
    entries.push({
      propId,
      blockType: b.type,
      catalogEntry,
      position: currentPos,
      supportedBy: support?.label ?? null,
      mountKind: support?.mountKind ?? 'unknown',
      floating: isFloating,
      overlappingWith: overlap?.blockerId ?? null,
      suggestedPos,
      ok,
    });
  }

  return {
    mapId: map.id,
    checkedCount: entries.length,
    okCount: entries.filter((e) => e.ok).length,
    issueCount: issues.length,
    entries,
    issues,
  };
}

/**
 * Returns a copy of the room map with floating/intersecting props shifted to their nearest valid mount point.
 */
export function snapFloatingPropsToMounts(map: RoomMapData): { map: RoomMapData; moved: Array<{ propId: string; from: [number, number, number]; to: [number, number, number] }> } {
  const audit = auditSceneProps(map);
  const fixes = new Map<string, [number, number, number]>();
  for (const issue of audit.issues) {
    if ((issue.kind === 'floating' || issue.kind === 'furniture_overlap') && issue.suggestedPos) {
      fixes.set(issue.propId, issue.suggestedPos);
    }
  }
  if (fixes.size === 0) return { map, moved: [] };

  const moved: Array<{ propId: string; from: [number, number, number]; to: [number, number, number] }> = [];
  const nextBlocks = map.blocks.map((b) => {
    const propId = b.id || `${b.type}_${Math.round(b.x * 10)}_${Math.round(b.z * 10)}`;
    const target = fixes.get(propId);
    if (!target) return b;
    moved.push({ propId, from: [b.x, b.y, b.z], to: target });
    return { ...b, x: target[0], y: target[1], z: target[2] };
  });

  return {
    map: { ...map, blocks: nextBlocks },
    moved,
  };
}
