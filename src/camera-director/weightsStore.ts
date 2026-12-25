import type { CameraWeightsConfig, MomentMood } from './types';

export const DEFAULT_CAMERA_WEIGHTS: CameraWeightsConfig = {
  version: 1,
  thresholds: {
    minTwoActorVisibility: 0.8,
    minSingleActorVisibility: 0.85,
    headroomMin: 0.06,
    headroomMax: 0.12,
    minWallDistance: 0.5,
    minFloorClearance: 0.35,
    minShotHoldSec: 2.0,
    minAngleDeltaDeg: 30,
    goodScore: 0.75,
    warnScore: 0.5,
    shotSizeRanges: {
      close_up: [0.35, 0.6],
      medium: [0.12, 0.25],
      wide: [0.04, 0.1],
    },
  },
  moodWeights: {
    calm: {
      visibility: 0.16,
      occlusion: 0.15,
      shotSize: 0.12,
      composition: 0.12,
      angle: 0.08,
      symmetry: 0.14,
      depth: 0.07,
      safety: 0.09,
      continuity: 0.07,
    },
    emotion: {
      visibility: 0.18,
      occlusion: 0.16,
      shotSize: 0.15,
      composition: 0.13,
      angle: 0.17,
      symmetry: 0.04,
      depth: 0.04,
      safety: 0.07,
      continuity: 0.06,
    },
    tension: {
      visibility: 0.12,
      occlusion: 0.14,
      shotSize: 0.11,
      composition: 0.12,
      angle: 0.18,
      symmetry: 0.09,
      depth: 0.09,
      safety: 0.08,
      continuity: 0.07,
    },
    reveal: {
      visibility: 0.16,
      occlusion: 0.18,
      shotSize: 0.12,
      composition: 0.12,
      angle: 0.15,
      symmetry: 0.07,
      depth: 0.08,
      safety: 0.06,
      continuity: 0.06,
    },
    action: {
      visibility: 0.17,
      occlusion: 0.15,
      shotSize: 0.1,
      composition: 0.13,
      angle: 0.15,
      symmetry: 0.04,
      depth: 0.1,
      safety: 0.09,
      continuity: 0.07,
    },
    comedy: {
      visibility: 0.19,
      occlusion: 0.16,
      shotSize: 0.12,
      composition: 0.14,
      angle: 0.13,
      symmetry: 0.07,
      depth: 0.05,
      safety: 0.08,
      continuity: 0.06,
    },
    transition: {
      visibility: 0.12,
      occlusion: 0.14,
      shotSize: 0.11,
      composition: 0.12,
      angle: 0.09,
      symmetry: 0.1,
      depth: 0.13,
      safety: 0.1,
      continuity: 0.09,
    },
    sadness: {
      visibility: 0.18,
      occlusion: 0.17,
      shotSize: 0.16,
      composition: 0.12,
      angle: 0.17,
      symmetry: 0.04,
      depth: 0.04,
      safety: 0.06,
      continuity: 0.06,
    },
    tragedy: {
      visibility: 0.17,
      occlusion: 0.18,
      shotSize: 0.17,
      composition: 0.12,
      angle: 0.18,
      symmetry: 0.04,
      depth: 0.03,
      safety: 0.06,
      continuity: 0.05,
    },
    warmth: {
      visibility: 0.16,
      occlusion: 0.15,
      shotSize: 0.13,
      composition: 0.13,
      angle: 0.1,
      symmetry: 0.11,
      depth: 0.07,
      safety: 0.08,
      continuity: 0.07,
    },
    fear: {
      visibility: 0.15,
      occlusion: 0.17,
      shotSize: 0.14,
      composition: 0.11,
      angle: 0.18,
      symmetry: 0.05,
      depth: 0.07,
      safety: 0.07,
      continuity: 0.06,
    },
  },
};

const ALL_MOODS: MomentMood[] = [
  'calm',
  'emotion',
  'tension',
  'sadness',
  'tragedy',
  'warmth',
  'comedy',
  'reveal',
  'fear',
  'action',
  'transition',
];

function cloneDefault(): CameraWeightsConfig {
  return JSON.parse(JSON.stringify(DEFAULT_CAMERA_WEIGHTS)) as CameraWeightsConfig;
}

class CameraWeightsStore {
  private config: CameraWeightsConfig = cloneDefault();
  private loaded = false;

  public get(): CameraWeightsConfig {
    return this.config;
  }

  public async load(): Promise<CameraWeightsConfig> {
    if (this.loaded) return this.config;
    try {
      const resp = await fetch('/camera-weights.json', { cache: 'no-store' });
      if (resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (!ct.includes('text/html')) {
          const parsed = (await resp.json()) as Partial<CameraWeightsConfig>;
          this.applyPartial(parsed);
        }
      }
    } catch {
      // Keep hardcoded defaults
    }
    this.loaded = true;
    return this.config;
  }

  public applyPartial(parsed: Partial<CameraWeightsConfig>): void {
    const base = cloneDefault();
    if (parsed.thresholds) {
      base.thresholds = {
        ...base.thresholds,
        ...parsed.thresholds,
        shotSizeRanges: {
          ...base.thresholds.shotSizeRanges,
          ...(parsed.thresholds.shotSizeRanges ?? {}),
        },
      };
    }
    if (parsed.moodWeights) {
      for (const mood of ALL_MOODS) {
        if (parsed.moodWeights[mood]) {
          base.moodWeights[mood] = {
            ...base.moodWeights[mood],
            ...parsed.moodWeights[mood],
          };
        }
      }
    }
    this.config = base;
  }

  public importJson(jsonText: string): { ok: boolean; error?: string } {
    try {
      const parsed = JSON.parse(jsonText) as Partial<CameraWeightsConfig>;
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: 'Ожидался JSON-объект конфигурации весов.' };
      }
      this.applyPartial(parsed);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Ошибка разбора JSON',
      };
    }
  }

  public exportJson(): string {
    return JSON.stringify(this.config, null, 2);
  }

  public reset(): void {
    this.config = cloneDefault();
  }
}

export const cameraWeightsStore = new CameraWeightsStore();
