import { DEFAULT_GRIPS_DATABASE } from './defaultGrips';
import {
  cloneGripProfile,
  mirrorGripProfileToLeft,
  type GripProfile,
  type GripsDatabase,
  type PropHand,
} from './gripTypes';
import { ITEM_DEFINITIONS } from './itemDefinitions';

type GripListener = () => void;

const STORAGE_KEY = 'minecraft_story_player_grips_v1';

function cloneDatabase(db: GripsDatabase): GripsDatabase {
  const out: GripsDatabase = {};
  for (const [itemId, list] of Object.entries(db)) {
    out[itemId] = list.map(cloneGripProfile);
  }
  return out;
}

function parseGripsObject(raw: string): { db: GripsDatabase; count: number } | { error: string } {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'Ожидался JSON-объект вида { itemId: [профили] }.' };
    }

    const next: GripsDatabase = cloneDatabase(DEFAULT_GRIPS_DATABASE);
    let count = 0;

    for (const [itemId, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(val)) continue;
      const valid = val.filter(
        (p): p is GripProfile =>
          Boolean(p) &&
          typeof p === 'object' &&
          typeof (p as GripProfile).name === 'string' &&
          Array.isArray((p as GripProfile).offset) &&
          Array.isArray((p as GripProfile).rotation) &&
          Boolean((p as GripProfile).armPose)
      );
      if (valid.length > 0) {
        next[itemId] = valid.map(cloneGripProfile);
        count += valid.length;
      }
    }

    if (count === 0) {
      return { error: 'В файле не найдено корректных профилей хвата.' };
    }

    return { db: next, count };
  } catch {
    return { error: 'Ошибка синтаксиса JSON в файле grips.json.' };
  }
}

class GripStore {
  private db: GripsDatabase = cloneDatabase(DEFAULT_GRIPS_DATABASE);
  private listeners = new Set<GripListener>();
  private version = 0;
  private hasSavedLocalEdits = false;
  private lastSavedAt: number | null = null;

  constructor() {
    this.loadFromLocalStorage();
  }

  private loadFromLocalStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = parseGripsObject(raw);
      if ('db' in parsed) {
        this.db = parsed.db;
        this.hasSavedLocalEdits = true;
      }
    } catch {
      // Ignore storage access errors (private browsing / disabled storage)
    }
  }

  private persistToLocalStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.db));
      this.hasSavedLocalEdits = true;
      this.lastSavedAt = Date.now();
    } catch {
      // Ignore quota / access errors
    }
  }

  private clearLocalStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    this.hasSavedLocalEdits = false;
    this.lastSavedAt = null;
  }

  public hasLocalEdits(): boolean {
    return this.hasSavedLocalEdits;
  }

  public getLastSavedAt(): number | null {
    return this.lastSavedAt;
  }

  public subscribe(listener: GripListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getVersion(): number {
    return this.version;
  }

  private emit(): void {
    this.version++;
    for (const l of this.listeners) l();
  }

  public getAll(): GripsDatabase {
    return cloneDatabase(this.db);
  }

  public getProfilesForItem(itemId: string): GripProfile[] {
    const list = this.db[itemId];
    return list ? list.map(cloneGripProfile) : [];
  }

  public getProfile(itemId: string, profileName?: string, hand?: PropHand): GripProfile {
    const list = this.db[itemId] ?? [];
    if (profileName) {
      const exact = list.find((p) => p.name === profileName);
      if (exact) return cloneGripProfile(exact);
    }

    if (hand) {
      const exactHand = list.find((p) => p.hand === hand);
      if (exactHand) return cloneGripProfile(exactHand);
      if (hand === 'left') {
        const rightBase = list.find((p) => p.hand === 'right');
        if (rightBase) return mirrorGripProfileToLeft(rightBase, `${rightBase.name}_left`);
      }
      if (hand === 'right') {
        const leftBase = list.find((p) => p.hand === 'left');
        if (leftBase) {
          const mirrored = mirrorGripProfileToLeft(leftBase, `${leftBase.name}_right`);
          mirrored.hand = 'right';
          return mirrored;
        }
      }
    }

    const def = ITEM_DEFINITIONS[itemId];
    if (def?.defaultGripProfile) {
      const byDefault = list.find((p) => p.name === def.defaultGripProfile);
      if (byDefault) return cloneGripProfile(byDefault);
    }

    if (list.length > 0) return cloneGripProfile(list[0]);

    return {
      name: 'idle_down',
      mode: 'idle_down',
      hand: hand ?? def?.defaultHand ?? 'right',
      description: 'Обычное ношение вдоль тела',
      diff: 'Базовый профиль по умолчанию',
      offset: [0, 0, 0.02],
      rotation: [1.15, 0, 0],
      armPose: {
        right: { shoulderX: -0.35, shoulderY: 0, shoulderZ: -0.06, elbowX: -0.95 },
        left: { shoulderX: -0.06, shoulderY: 0, shoulderZ: 0.06, elbowX: -0.1 },
      },
      itemAnchor: [0, 0, 0],
    };
  }

  public upsertProfile(itemId: string, profile: GripProfile): void {
    const list = this.db[itemId] ? [...this.db[itemId]] : [];
    const idx = list.findIndex((p) => p.name === profile.name);
    if (idx >= 0) {
      list[idx] = cloneGripProfile(profile);
    } else {
      list.push(cloneGripProfile(profile));
    }
    this.db[itemId] = list;
    this.persistToLocalStorage();
    this.emit();
  }

  public resetItemProfile(itemId: string, profileName: string): GripProfile | null {
    const factory = DEFAULT_GRIPS_DATABASE[itemId]?.find((p) => p.name === profileName);
    if (!factory) return null;
    this.upsertProfile(itemId, factory);
    return cloneGripProfile(factory);
  }

  public resetAll(): void {
    this.db = cloneDatabase(DEFAULT_GRIPS_DATABASE);
    this.clearLocalStorage();
    this.emit();
  }

  public copyProfileToCategory(sourceItemId: string, profile: GripProfile): string[] {
    const sourceDef = ITEM_DEFINITIONS[sourceItemId];
    if (!sourceDef) return [];
    const updated: string[] = [];

    for (const def of Object.values(ITEM_DEFINITIONS)) {
      if (def.id === sourceItemId || def.category !== sourceDef.category) continue;
      if (profile.hand === 'both' && def.hands === 'one') continue;
      if (profile.hand !== 'both' && def.hands === 'both_only') continue;

      const copy = cloneGripProfile(profile);
      const list = this.db[def.id] ? [...this.db[def.id]] : [];
      const idx = list.findIndex((p) => p.name === copy.name);
      if (idx >= 0) {
        list[idx] = copy;
      } else {
        list.push(copy);
      }
      this.db[def.id] = list;
      updated.push(def.id);
    }
    if (updated.length > 0) {
      this.persistToLocalStorage();
      this.emit();
    }
    return updated;
  }

  public exportJsonString(): string {
    return JSON.stringify(this.db, null, 2);
  }

  public importFromJson(raw: string): { ok: boolean; count: number; error?: string } {
    const parsed = parseGripsObject(raw);
    if ('error' in parsed) {
      return { ok: false, count: 0, error: parsed.error };
    }
    this.db = parsed.db;
    this.persistToLocalStorage();
    this.emit();
    return { ok: true, count: parsed.count };
  }

  public async loadFromPublicGripsJson(): Promise<boolean> {
    // Do not overwrite edits the user already saved in this browser.
    if (this.hasSavedLocalEdits) return true;
    try {
      const res = await fetch('/grips.json', { cache: 'no-store' });
      if (!res.ok) return false;
      const text = await res.text();
      const parsed = parseGripsObject(text);
      if ('error' in parsed) return false;
      this.db = parsed.db;
      this.emit();
      return true;
    } catch {
      return false;
    }
  }
}

export const gripStore = new GripStore();

export function downloadGripsJson(): void {
  const blob = new Blob([gripStore.exportJsonString()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'grips.json';
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
    URL.revokeObjectURL(url);
  }, 15_000);
}
