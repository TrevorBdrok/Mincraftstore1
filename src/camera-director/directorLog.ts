import type { DirectorIssue } from './types';

export interface DirectorLogEntry {
  code: string;
  sampleMessage: string;
  count: number;
  lastSeenAt: string;
  lastPartTitle?: string;
}

export interface DirectorLogFile {
  version: number;
  updatedAt: string;
  totalReviews: number;
  entries: DirectorLogEntry[];
}

const STORAGE_KEY = 'minecraft_story_director_log_v1';

class DirectorLogStore {
  private log: DirectorLogFile = {
    version: 1,
    updatedAt: new Date().toISOString(),
    totalReviews: 0,
    entries: [],
  };

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as DirectorLogFile;
      if (parsed && Array.isArray(parsed.entries)) {
        this.log = parsed;
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveToStorage(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.log));
    } catch {
      // ignore storage errors
    }
  }

  public recordReview(partTitle: string, issues: DirectorIssue[]): void {
    const now = new Date().toISOString();
    this.log.totalReviews += 1;
    this.log.updatedAt = now;

    for (const issue of issues) {
      const normalizedKey = `${issue.code}`;
      const existing = this.log.entries.find((e) => e.code === normalizedKey);
      if (existing) {
        existing.count += 1;
        existing.lastSeenAt = now;
        existing.lastPartTitle = partTitle;
        if (!existing.sampleMessage) existing.sampleMessage = issue.message;
      } else {
        this.log.entries.push({
          code: normalizedKey,
          sampleMessage: issue.message.replace(/^шаг\s+\d+:\s*/i, ''),
          count: 1,
          lastSeenAt: now,
          lastPartTitle: partTitle,
        });
      }
    }

    this.log.entries.sort((a, b) => b.count - a.count);
    this.saveToStorage();
  }

  public getLog(): DirectorLogFile {
    return this.log;
  }

  public getTopMistakes(limit = 5): DirectorLogEntry[] {
    return [...this.log.entries].sort((a, b) => b.count - a.count).slice(0, limit);
  }

  public formatNotesSection(limit = 5): string {
    const top = this.getTopMistakes(limit);
    if (top.length === 0) {
      return '## Чего избегать в следующих частях (director_log.json)\n- Повторяющихся ошибок пока не зафиксировано.\n';
    }
    const lines = [
      '## Чего избегать в следующих частях (director_log.json)',
      ...top.map((e, i) => `${i + 1}. **${e.code}** (×${e.count}): ${e.sampleMessage}`),
    ];
    return lines.join('\n') + '\n';
  }

  public exportJson(): string {
    return JSON.stringify(this.log, null, 2);
  }

  public clear(): void {
    this.log = {
      version: 1,
      updatedAt: new Date().toISOString(),
      totalReviews: 0,
      entries: [],
    };
    this.saveToStorage();
  }
}

export const directorLogStore = new DirectorLogStore();
