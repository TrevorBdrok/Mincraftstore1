import { BUILT_IN_PASSPORTS } from './builtInPassports';
import { validateScenePassport } from './validator';
import type { PassportValidationResult, ScenePassport } from './types';

class PassportStore {
  private passports = new Map<string, ScenePassport>(Object.entries(BUILT_IN_PASSPORTS));
  private listeners = new Set<() => void>();

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  public get(roomId: string): ScenePassport | null {
    return this.passports.get(roomId) ?? null;
  }

  public set(passport: ScenePassport): void {
    this.passports.set(passport.roomId, passport);
    this.emit();
  }

  public async load(roomId: string): Promise<ScenePassport | null> {
    try {
      const resp = await fetch(`/rooms/${roomId}.scene.json`, { cache: 'no-store' });
      if (resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (!ct.includes('text/html')) {
          const parsed = (await resp.json()) as ScenePassport;
          if (parsed && parsed.roomId && Array.isArray(parsed.objects)) {
            this.passports.set(parsed.roomId, parsed);
            this.emit();
            return parsed;
          }
        }
      }
    } catch {
      // fall back to built-in passport
    }
    return this.passports.get(roomId) ?? null;
  }

  public validate(roomId: string): PassportValidationResult | null {
    const p = this.get(roomId);
    return p ? validateScenePassport(p) : null;
  }

  public exportJson(roomId: string): string {
    const p = this.get(roomId);
    return p ? JSON.stringify(p, null, 2) : '{}';
  }
}

export const passportStore = new PassportStore();
