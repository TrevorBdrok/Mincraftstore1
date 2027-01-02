import { verifyCatalogModel, type ModelVerificationResult } from './modelVerifier';
import {
  MAX_BOXES_PER_MODULE,
  type AssetLibraryFile,
  type AssetModulePart,
  type LibraryAssetEntry,
  type LibrarySearchFilters,
  type LibrarySearchMatch,
} from './libraryTypes';
import type { CatalogBoxPart, CatalogPropEntry } from './types';

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9_\s-]/gi, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strips trailing numeric/new/copy suffixes like ship_1, ship_new, ship_v2 to block duplicate IDs. */
export function canonicalStem(id: string): string {
  return id
    .toLowerCase()
    .trim()
    .replace(/(?:_|\b)(new|copy|clone|alt|tmp|temp|test|v\d+|\d+)$/gi, '')
    .replace(/_+$/g, '');
}

export function isDuplicateAssetId(candidateId: string, existingAssets: LibraryAssetEntry[], allowVariantOfId?: string | null): {
  duplicate: boolean;
  conflictId?: string;
  reason?: string;
} {
  const clean = candidateId.toLowerCase().trim();
  const candStem = canonicalStem(clean);
  for (const a of existingAssets) {
    if (allowVariantOfId && a.id === allowVariantOfId) continue;
    if (a.id.toLowerCase() === clean) {
      return {
        duplicate: true,
        conflictId: a.id,
        reason: `Ассет с ID «${a.id}» уже существует — используйте его или задайте новый ID с parent.`,
      };
    }
    const existStem = canonicalStem(a.id);
    if (
      candStem &&
      existStem &&
      candStem === existStem &&
      /(?:_\d+|_new|_copy|_v\d+)$/i.test(clean) &&
      !allowVariantOfId
    ) {
      return {
        duplicate: true,
        conflictId: a.id,
        reason: `Запрещён дубль «${candidateId}» рядом с «${a.id}». Переиспользуйте «${a.id}» или создайте вариант с явным parent.`,
      };
    }
  }
  return { duplicate: false };
}

export function propToLibraryAsset(prop: CatalogPropEntry): LibraryAssetEntry {
  const maxDim = Math.max(...prop.dimensionsBlocks);
  const size =
    maxDim < 0.25 ? 'tiny' : maxDim < 0.65 ? 'small' : maxDim < 1.25 ? 'medium' : 'large';
  const isSciFi = prop.id === 'tablet' || /терминал|станц|лазер/i.test(`${prop.name_ru} ${prop.description ?? ''}`);
  const isMedieval = /sword|torch|bread|shield|lantern|book|scroll/i.test(prop.id);
  const hasWallMount = prop.mounts.some((m) => m.kind === 'wall_mount' || m.kind === 'hang');
  const isFloor = prop.mounts.some((m) => m.kind === 'floor_rest');

  return {
    id: prop.id,
    name_ru: prop.name_ru,
    name_en: prop.name_en,
    kind: 'prop',
    synonyms: prop.synonyms,
    description: prop.description ?? prop.name_ru,
    tags: {
      standard: {
        type: prop.category,
        era_style: isSciFi ? 'sci_fi' : isMedieval ? 'medieval' : 'universal',
        size,
        mood: prop.mood_tags,
        placement: isFloor ? 'inside' : hasWallMount ? 'both' : 'both',
        holdable: prop.actions.includes('hold'),
        emissive: Boolean(prop.light && prop.light.level > 0) || prop.boxes.some((b) => Boolean(b.emissive)),
      },
      free: [prop.distinctType, ...prop.actions],
    },
    parent: null,
    params: {
      boxCount: prop.boxes.length,
      hands: prop.hands,
      lightLevel: prop.light?.level ?? 0,
    },
    dimensionsBlocks: prop.dimensionsBlocks,
    boxes: prop.boxes,
    status: 'verified',
    usageHistory: [],
    sourceProp: prop,
    mountPoints: prop.mounts.map((m) => ({ kind: m.kind, offset: m.offset })),
  };
}

/** Flattens a composite modular asset's cubes into world-local space for rendering & silhouette checks. */
export function flattenAssetBoxes(asset: LibraryAssetEntry): CatalogBoxPart[] {
  if (!asset.modules || asset.modules.length === 0) {
    return asset.boxes ?? [];
  }
  const out: CatalogBoxPart[] = [];
  for (const mod of asset.modules) {
    const [mx, my, mz] = mod.position;
    for (const b of mod.boxes) {
      out.push({
        ...b,
        x: b.x + mx,
        y: b.y + my,
        z: b.z + mz,
      });
    }
  }
  return out;
}

export function countAssetBoxes(asset: LibraryAssetEntry): number {
  if (asset.modules && asset.modules.length > 0) {
    return asset.modules.reduce((acc, m) => acc + m.boxes.length, 0);
  }
  return asset.boxes?.length ?? 0;
}

export function searchLibraryAssets(
  assets: LibraryAssetEntry[],
  query: string,
  filters?: LibrarySearchFilters
): LibrarySearchMatch[] {
  const qNorm = norm(query);
  const qTokens = qNorm ? qNorm.split(' ').filter((t) => t.length >= 2) : [];

  const matches: LibrarySearchMatch[] = [];
  for (const asset of assets) {
    if (filters?.kind && filters.kind !== 'all' && asset.kind !== filters.kind) continue;
    if (filters?.era_style && filters.era_style !== 'all' && asset.tags.standard.era_style !== filters.era_style) continue;
    if (filters?.placement && filters.placement !== 'all' && asset.tags.standard.placement !== filters.placement) continue;
    if (filters?.status && filters.status !== 'all' && asset.status !== filters.status) continue;
    if (filters?.holdableOnly && !asset.tags.standard.holdable) continue;
    if (filters?.emissiveOnly && !asset.tags.standard.emissive) continue;
    if (filters?.tag && filters.tag.trim()) {
      const tagN = norm(filters.tag);
      const allTags = [
        asset.tags.standard.type,
        asset.tags.standard.era_style,
        asset.tags.standard.size,
        asset.tags.standard.placement,
        ...asset.tags.standard.mood,
        ...asset.tags.free,
      ].map(norm);
      if (!allTags.some((t) => t.includes(tagN))) continue;
    }

    if (!qNorm) {
      matches.push({ asset, score: 1, reasons: [] });
      continue;
    }

    let score = 0;
    const reasons: string[] = [];
    const idN = norm(asset.id);
    const ruN = norm(asset.name_ru);
    const enN = norm(asset.name_en);
    const synsN = asset.synonyms.map(norm);
    const tagsN = [
      asset.tags.standard.type,
      asset.tags.standard.era_style,
      ...asset.tags.standard.mood,
      ...asset.tags.free,
    ].map(norm);

    if (idN === qNorm || ruN === qNorm || enN === qNorm) {
      score += 1.0;
      reasons.push('точное название');
    } else if (synsN.some((s) => s === qNorm)) {
      score += 0.92;
      reasons.push('синоним');
    } else if (idN.includes(qNorm) || ruN.includes(qNorm) || enN.includes(qNorm)) {
      score += 0.72;
      reasons.push('совпадение в названии');
    }

    if (qTokens.length > 0) {
      const haystack = `${idN} ${ruN} ${enN} ${synsN.join(' ')} ${norm(asset.description)} ${tagsN.join(' ')}`;
      let tokenHits = 0;
      for (const t of qTokens) {
        if (haystack.includes(t)) tokenHits++;
        else if (t.length >= 4 && haystack.includes(t.slice(0, Math.min(5, t.length)))) tokenHits += 0.7;
      }
      const frac = tokenHits / qTokens.length;
      if (frac > 0) {
        score = Math.max(score, frac * 0.85);
        if (tagsN.some((tg) => qTokens.some((qt) => tg.includes(qt)))) {
          reasons.push('совпадение по тегам');
        } else if (reasons.length === 0) {
          reasons.push('смысловое совпадение');
        }
      }
    }

    if (score >= 0.35) {
      matches.push({ asset, score: Number(Math.min(1, score).toFixed(3)), reasons });
    }
  }

  matches.sort((a, b) => b.score - a.score || a.asset.name_ru.localeCompare(b.asset.name_ru));
  return matches;
}

export function getAssetFamilyTree(
  assetId: string,
  allAssets: LibraryAssetEntry[]
): { root: LibraryAssetEntry | null; ancestors: LibraryAssetEntry[]; children: LibraryAssetEntry[] } {
  const byId = new Map(allAssets.map((a) => [a.id, a]));
  const current = byId.get(assetId) ?? null;
  if (!current) return { root: null, ancestors: [], children: [] };

  const ancestors: LibraryAssetEntry[] = [];
  const visited = new Set<string>([current.id]);
  let cursor = current;
  while (cursor.parent?.id && !visited.has(cursor.parent.id)) {
    const p = byId.get(cursor.parent.id);
    if (!p) break;
    visited.add(p.id);
    ancestors.unshift(p);
    cursor = p;
  }
  const children = allAssets.filter((a) => a.parent?.id === assetId);
  return { root: ancestors[0] ?? current, ancestors, children };
}

export interface ModularVerificationReport {
  ok: boolean;
  overallScore: number;
  totalBoxes: number;
  moduleResults: Array<{
    moduleId: string;
    role: string;
    boxCount: number;
    ok: boolean;
    issues: string[];
  }>;
  compositeCheck: ModelVerificationResult | null;
  issues: string[];
}

function makeTempCatalogProp(
  id: string,
  nameRu: string,
  dims: [number, number, number],
  boxes: CatalogBoxPart[],
  isLarge: boolean
): CatalogPropEntry {
  return {
    id,
    name_ru: nameRu,
    name_en: id,
    synonyms: [],
    category: isLarge ? 'furniture' : 'decor',
    distinctType: id,
    dimensionsBlocks: dims,
    boxes: boxes.slice(0, MAX_BOXES_PER_MODULE),
    gripPoints: { oneHand: { anchor: [0, 0, 0], pos: [0, 0, 0.1], rot: [0, 0, 0] } },
    mounts: [{ kind: 'floor_rest', offset: [0, -dims[1] / 2, 0], normal: [0, 1, 0] }],
    light: null,
    actions: ['place_on'],
    mood_tags: ['neutral'],
    hands: isLarge ? 'both_only' : 'either',
    defaultHand: 'right',
    supportedHands: ['both'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'back',
    uses: ['inspect'],
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    stowTransform: { pos: [0, 0, 0], rot: [0, 0, 0] },
  };
}

/** Verifies each module separately (<= 64 cubes) and checks the combined silhouette when WebGL is available. */
export function verifyLibraryAsset(asset: LibraryAssetEntry): ModularVerificationReport {
  const issues: string[] = [];
  const moduleResults: ModularVerificationReport['moduleResults'] = [];
  const totalBoxes = countAssetBoxes(asset);

  if (asset.modules && asset.modules.length > 0) {
    for (const mod of asset.modules) {
      const mIssues: string[] = [];
      if (mod.boxes.length === 0) mIssues.push(`Модуль «${mod.id}» пуст.`);
      if (mod.boxes.length > MAX_BOXES_PER_MODULE) {
        mIssues.push(`Модуль «${mod.id}» превышает лимит ${MAX_BOXES_PER_MODULE} кубов (${mod.boxes.length}).`);
      }
      moduleResults.push({
        moduleId: mod.id,
        role: mod.role,
        boxCount: mod.boxes.length,
        ok: mIssues.length === 0,
        issues: mIssues,
      });
      issues.push(...mIssues);
    }
  } else {
    const bCount = asset.boxes?.length ?? 0;
    if (bCount > MAX_BOXES_PER_MODULE) {
      issues.push(`Модель «${asset.id}» содержит ${bCount} кубов (> ${MAX_BOXES_PER_MODULE}). Разбейте на modules.`);
    }
  }

  let compositeCheck: ModelVerificationResult | null = null;
  const flatBoxes = flattenAssetBoxes(asset);
  if (flatBoxes.length > 0 && typeof document !== 'undefined') {
    const sampled = flatBoxes.slice(0, MAX_BOXES_PER_MODULE);
    const tempProp = makeTempCatalogProp(
      asset.id,
      asset.name_ru,
      asset.dimensionsBlocks,
      sampled,
      asset.kind === 'vehicle' || asset.kind === 'background' || asset.kind === 'location_template'
    );
    compositeCheck = verifyCatalogModel(tempProp, asset.dimensionsBlocks);
    if (!compositeCheck.ok && asset.kind === 'prop') {
      issues.push(...compositeCheck.issues);
    }
  }

  const passedMods = moduleResults.length > 0 ? moduleResults.filter((m) => m.ok).length / moduleResults.length : 1;
  const overallScore = compositeCheck
    ? Number(((passedMods + compositeCheck.score) * 0.5).toFixed(2))
    : Number(passedMods.toFixed(2));

  return {
    ok: issues.length === 0,
    overallScore,
    totalBoxes,
    moduleResults,
    compositeCheck,
    issues,
  };
}

class AssetLibraryStore {
  private file: AssetLibraryFile | null = null;
  private merged: LibraryAssetEntry[] = [];
  private listeners = new Set<() => void>();

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  public getAssets(): LibraryAssetEntry[] {
    return this.merged;
  }

  public getRawAssets(): LibraryAssetEntry[] {
    return this.file?.assets ?? [];
  }

  public getById(id: string): LibraryAssetEntry | undefined {
    return this.merged.find((a) => a.id === id);
  }

  public async load(props: CatalogPropEntry[] = []): Promise<LibraryAssetEntry[]> {
    try {
      const resp = await fetch('/api/library', { cache: 'no-store' });
      if (resp.ok) {
        this.file = (await resp.json()) as AssetLibraryFile;
      } else {
        const fb = await fetch('/catalog/library.json', { cache: 'no-store' });
        if (fb.ok) this.file = (await fb.json()) as AssetLibraryFile;
      }
    } catch {
      // keep existing
    }
    this.rebuildMerged(props);
    return this.merged;
  }

  public rebuildMerged(props: CatalogPropEntry[]): void {
    const byId = new Map<string, LibraryAssetEntry>();
    for (const p of props) {
      byId.set(p.id, propToLibraryAsset(p));
    }
    for (const a of this.file?.assets ?? []) {
      byId.set(a.id, a);
    }
    this.merged = Array.from(byId.values());
    this.emit();
  }

  public upsertLocal(asset: LibraryAssetEntry): void {
    if (!this.file) {
      this.file = {
        version: 1,
        updatedAt: new Date().toISOString(),
        maxBoxesPerModule: MAX_BOXES_PER_MODULE,
        assets: [asset],
      };
    } else {
      const idx = this.file.assets.findIndex((a) => a.id === asset.id);
      if (idx >= 0) this.file.assets[idx] = asset;
      else this.file.assets.push(asset);
    }
    const midx = this.merged.findIndex((a) => a.id === asset.id);
    if (midx >= 0) this.merged[midx] = asset;
    else this.merged.push(asset);
    this.emit();
  }

  public getStats(): { total: number; byKind: Record<string, number>; verified: number; modular: number } {
    const byKind: Record<string, number> = {};
    let verified = 0;
    let modular = 0;
    for (const a of this.merged) {
      byKind[a.kind] = (byKind[a.kind] ?? 0) + 1;
      if (a.status === 'verified') verified++;
      if (a.modules && a.modules.length > 0) modular++;
    }
    return { total: this.merged.length, byKind, verified, modular };
  }
}

export const assetLibrary = new AssetLibraryStore();
export type { AssetModulePart };
