import { emoteRegistry } from './index';
import { importEmoteFromJson } from './importEmote';
import { verifyEmote } from './verifyEmote';
import type {
  EmoteDefinition,
  EmoteIndexEntry,
  EmoteIndexFile,
  EmoteVerificationReport,
} from './types';

class EmoteLibraryStore {
  private index: EmoteIndexFile | null = null;
  private loaded = false;
  private allowMemeInStory = false;
  private reports = new Map<string, EmoteVerificationReport>();
  private listeners = new Set<() => void>();

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }

  public getIndex(): EmoteIndexFile | null {
    return this.index;
  }

  public getEntry(id: string): EmoteIndexEntry | undefined {
    return this.index?.emotes.find((e) => e.id === id);
  }

  public getReport(id: string): EmoteVerificationReport | undefined {
    return this.reports.get(id);
  }

  public isMemeAllowedInStory(): boolean {
    return this.allowMemeInStory;
  }

  public setAllowMemeInStory(allow: boolean): void {
    this.allowMemeInStory = allow;
    this.emit();
  }

  /**
   * Checks whether an emote is permitted for story scenarios:
   * - must exist in emote_index.json with verified=true
   * - category="meme" blocked unless allowMemeInStory is true
   */
  public canUseInStory(name: string): { ok: boolean; reason?: string } {
    const entry = this.getEntry(name);
    if (!entry) {
      return { ok: false, reason: `нужна эмоция: ${name} (отсутствует в emote_index.json)` };
    }
    if (entry.category === 'meme' && !this.allowMemeInStory) {
      return { ok: false, reason: `нужна эмоция: ${name} (категория meme отключена для сюжета)` };
    }
    if (!entry.verified) {
      return { ok: false, reason: `нужна эмоция: ${name} (не прошла проверку verified=true)` };
    }
    return { ok: true };
  }

  public async loadIndex(): Promise<EmoteIndexFile | null> {
    if (this.loaded && this.index) return this.index;
    try {
      const resp = await fetch('/emotes/emote_index.json', { cache: 'no-store' });
      if (!resp.ok) return null;
      const ct = resp.headers.get('content-type') || '';
      if (ct.includes('text/html')) return null;
      const data = (await resp.json()) as EmoteIndexFile;
      if (data && Array.isArray(data.emotes)) {
        this.index = data;
        this.loaded = true;
        this.emit();
        return data;
      }
    } catch {
      // keep null
    }
    return null;
  }

  /** Lazy-loads a single emote JSON from public/emotes/ and registers it into emoteRegistry. */
  public async ensureEmoteLoaded(id: string): Promise<EmoteDefinition | null> {
    const existing = emoteRegistry.get(id);
    if (existing) return existing;

    const entry = this.getEntry(id);
    const filename = entry?.file ?? `${id}.json`;
    try {
      const resp = await fetch(`/emotes/${filename}`, { cache: 'no-store' });
      if (!resp.ok) return null;
      const text = await resp.text();
      const res = importEmoteFromJson(text, id);
      if (!res.emote) return null;
      if (entry) {
        res.emote.label = entry.label || res.emote.label;
        res.emote.category = entry.category;
        res.emote.mood = entry.mood;
        res.emote.description = entry.when_to_use || res.emote.description;
      }
      emoteRegistry.register(res.emote);
      return res.emote;
    } catch {
      return null;
    }
  }

  public async verifyAllFromIndex(): Promise<{
    verifiedCount: number;
    failedCount: number;
    errorCount: number;
  }> {
    if (!this.index) await this.loadIndex();
    if (!this.index) return { verifiedCount: 0, failedCount: 0, errorCount: 0 };

    let verifiedCount = 0;
    let failedCount = 0;
    let errorCount = 0;

    for (const entry of this.index.emotes) {
      const def = await this.ensureEmoteLoaded(entry.id);
      if (!def) {
        entry.problems = ['Не удалось загрузить или импортировать JSON файл'];
        entry.verified = false;
        failedCount++;
        continue;
      }
      const report = verifyEmote(def);
      this.reports.set(entry.id, report);
      entry.duration_s = report.durationSec;
      entry.loop = report.loop;
      entry.needs_free_hands = report.needsFreeHands;
      entry.changes_position = report.changesPosition;
      entry.problems = report.problems;
      // Meme dances remain unverified for story until explicitly allowed/curated
      if (entry.category === 'meme') {
        entry.verified = false;
      } else {
        entry.verified = report.ok;
      }
      if (report.ok) verifiedCount++;
      else errorCount++;
    }

    this.index = {
      ...this.index,
      generated_at: new Date().toISOString(),
      emotes: [...this.index.emotes],
    };
    this.emit();
    return { verifiedCount, failedCount, errorCount };
  }

  public registerCustomEmoteJson(rawJson: string, fileLabel?: string): {
    entry?: EmoteIndexEntry;
    report?: EmoteVerificationReport;
    error?: string;
  } {
    const res = importEmoteFromJson(rawJson, fileLabel?.replace(/\.json$/i, ''));
    if (!res.emote) return { error: res.error || 'Ошибка импорта JSON.' };
    const def = res.emote;
    emoteRegistry.register(def);
    const report = verifyEmote(def);
    this.reports.set(def.id, report);

    const entry: EmoteIndexEntry = {
      id: def.id,
      file: fileLabel || `${def.id}.json`,
      label: def.label,
      category: def.category ?? 'gesture',
      mood: def.mood ?? ['calm'],
      when_to_use: def.description || 'Импортированная пользовательская эмоция.',
      needs_free_hands: report.needsFreeHands,
      loop: report.loop,
      duration_s: report.durationSec,
      changes_position: report.changesPosition,
      problems: report.problems,
      verified: report.ok,
      rating: report.ok ? 4 : 2,
      license: 'CC0 / Custom',
    };

    if (!this.index) {
      this.index = { version: 1, generated_at: new Date().toISOString(), emotes: [entry] };
    } else {
      const idx = this.index.emotes.findIndex((e) => e.id === entry.id);
      if (idx >= 0) this.index.emotes[idx] = entry;
      else this.index.emotes.unshift(entry);
      this.index.generated_at = new Date().toISOString();
    }
    this.emit();
    return { entry, report };
  }

  public exportIndexJson(): string {
    return JSON.stringify(
      this.index ?? { version: 1, generated_at: new Date().toISOString(), emotes: [] },
      null,
      2
    );
  }

  public downloadIndexJson(): void {
    const blob = new Blob([this.exportIndexJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'emote_index.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export const emoteLibraryStore = new EmoteLibraryStore();
