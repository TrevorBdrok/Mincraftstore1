import catalogSeed from '../../public/catalog/props.json';
import { ITEM_DEFINITIONS, type ItemDefinition } from '../props/itemDefinitions';
import { findPropInList } from './findProp';
import type { CatalogPropEntry, FindPropResult, PropCatalogFile } from './types';

function toItemDefinition(entry: CatalogPropEntry): ItemDefinition {
  const one = entry.gripPoints.oneHand;
  const left = entry.gripPoints.leftHand ?? one;
  const two = entry.gripPoints.twoHand ?? one;
  return {
    id: entry.id,
    label: entry.name_ru,
    category: entry.legacyCategory ?? 'device',
    hands: entry.hands,
    defaultHand: entry.defaultHand,
    supportedHands: entry.supportedHands,
    defaultGripProfile: entry.defaultGripProfile,
    stowSlot: entry.stowSlot,
    uses: entry.uses,
    maxBites: entry.maxBites,
    stackable: entry.stackable,
    maxStack: entry.maxStack,
    stackOffsets: entry.stackOffsets,
    orientationCheck: entry.orientationCheck,
    boxes: entry.boxes.map((b) => ({
      w: b.w,
      h: b.h,
      d: b.d,
      x: b.x,
      y: b.y,
      z: b.z,
      color: b.color,
      emissive: b.emissive,
      biteMin: b.biteMin,
    })),
    grips: {
      right: { pos: one.pos, rot: one.rot },
      left: { pos: left.pos, rot: left.rot },
      both: { pos: two.pos, rot: two.rot },
    },
    stowTransform: entry.stowTransform,
  };
}

class PropCatalogStore {
  private file: PropCatalogFile = catalogSeed as unknown as PropCatalogFile;
  private loadedFromServer = false;
  private listeners = new Set<() => void>();

  constructor() {
    this.syncIntoItemDefinitions();
  }

  private syncIntoItemDefinitions(): void {
    for (const prop of this.file.props) {
      // Keep original handcrafted item definitions if already present, unless generated/new
      if (!ITEM_DEFINITIONS[prop.id] || prop.generated) {
        ITEM_DEFINITIONS[prop.id] = toItemDefinition(prop);
      }
    }
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  public getProps(): CatalogPropEntry[] {
    return this.file.props;
  }

  public getFile(): PropCatalogFile {
    return this.file;
  }

  public getById(id: string): CatalogPropEntry | null {
    return this.file.props.find((p) => p.id === id) ?? null;
  }

  /** Strict lookup: exact -> synonym -> safe semantic -> not_in_catalog */
  public findProp(name: string): FindPropResult {
    return findPropInList(name, this.file.props);
  }

  public async loadFromServer(force = false): Promise<PropCatalogFile> {
    if (this.loadedFromServer && !force) return this.file;
    try {
      const res = await fetch('/api/catalog', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as PropCatalogFile;
        if (Array.isArray(data.props)) {
          this.file = data;
          this.loadedFromServer = true;
          this.syncIntoItemDefinitions();
          this.emit();
          return this.file;
        }
      }
    } catch {
      // Fallback to static /catalog/props.json
    }
    try {
      const res = await fetch('/catalog/props.json', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as PropCatalogFile;
        if (Array.isArray(data.props)) {
          this.file = data;
          this.loadedFromServer = true;
          this.syncIntoItemDefinitions();
          this.emit();
        }
      }
    } catch {
      // Keep bundled seed
    }
    return this.file;
  }

  public upsertLocal(entry: CatalogPropEntry): void {
    const idx = this.file.props.findIndex((p) => p.id === entry.id);
    const nextProps = [...this.file.props];
    if (idx >= 0) nextProps[idx] = entry;
    else nextProps.push(entry);
    this.file = {
      ...this.file,
      updatedAt: new Date().toISOString(),
      props: nextProps,
    };
    this.syncIntoItemDefinitions();
    this.emit();
  }

  public async saveToCatalog(entry: CatalogPropEntry): Promise<{ ok: boolean; error?: string; persisted: boolean }> {
    this.upsertLocal(entry);
    try {
      const res = await fetch('/api/catalog/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prop: entry }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; catalog?: PropCatalogFile };
      if (!res.ok || !json.ok) {
        return { ok: false, persisted: false, error: json.error || `HTTP ${res.status}` };
      }
      if (json.catalog && Array.isArray(json.catalog.props)) {
        this.file = json.catalog;
        this.syncIntoItemDefinitions();
        this.emit();
      }
      return { ok: true, persisted: true };
    } catch (err) {
      return {
        ok: true,
        persisted: false,
        error: err instanceof Error ? err.message : 'Сервер недоступен — сохранено локально в сессии',
      };
    }
  }
}

export const propCatalog = new PropCatalogStore();

export function findProp(name: string): FindPropResult {
  return propCatalog.findProp(name);
}
