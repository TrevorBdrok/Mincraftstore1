import type { CameraMetrics, CameraWeightsConfig, MetricKey, MomentMood, ShotSizePreset } from './types';

export type ReferenceLabel = 'good' | 'bad';
export type ReferenceReason = 'перекрыто' | 'слишком близко' | 'пустота' | 'тёмно' | 'скучно';

export const REFERENCE_REASONS: ReferenceReason[] = [
  'перекрыто',
  'слишком близко',
  'пустота',
  'тёмно',
  'скучно',
];

export interface ReferenceFrameEntry {
  id: string;
  part: number;
  timeSec: number;
  label: ReferenceLabel;
  reason?: ReferenceReason;
  note?: string;
  shot: ShotSizePreset;
  mood: MomentMood;
  angleLabel: string;
  cameraPos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  metrics: CameraMetrics;
  idPassSummary?: {
    voidPct?: number;
    meanLuminance?: number;
    foregroundActorAreaPct?: number;
    largestBackActorAreaPct?: number;
    maxOccludedFrac?: number;
  };
  createdAt: string;
}

export interface WeightCalibrationResult {
  weights: Partial<Record<MetricKey, number>>;
  bias: number;
  accuracyPct: number;
  goodCount: number;
  badCount: number;
  topSeparators: Array<{ metric: MetricKey; delta: number; learnedWeight: number }>;
  note: string;
}

const STORAGE_KEY = 'minecraft_story_references_v1';
const METRIC_KEYS: MetricKey[] = [
  'visibility',
  'occlusion',
  'shotSize',
  'composition',
  'angle',
  'symmetry',
  'depth',
  'safety',
  'continuity',
];

class ReferencesStore {
  private entries: ReferenceFrameEntry[] = [];
  private loaded = false;

  public list(): ReferenceFrameEntry[] {
    return [...this.entries];
  }

  public async load(): Promise<ReferenceFrameEntry[]> {
    if (this.loaded) return this.list();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.entries = parsed;
          this.loaded = true;
          return this.list();
        }
      }
    } catch {
      // fall through to fetch seed file
    }

    try {
      const resp = await fetch('/references.json', { cache: 'no-store' });
      if (resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (!ct.includes('text/html')) {
          const parsed = await resp.json();
          if (Array.isArray(parsed)) {
            this.entries = parsed as ReferenceFrameEntry[];
            this.save();
          }
        }
      }
    } catch {
      // keep empty
    }
    this.loaded = true;
    return this.list();
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // ignore quota errors
    }
  }

  public add(entry: Omit<ReferenceFrameEntry, 'id' | 'createdAt'>): ReferenceFrameEntry {
    const item: ReferenceFrameEntry = {
      ...entry,
      id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    this.entries = [item, ...this.entries];
    this.save();
    return item;
  }

  public remove(id: string): void {
    this.entries = this.entries.filter((e) => e.id !== id);
    this.save();
  }

  public clear(): void {
    this.entries = [];
    this.save();
  }

  public exportJson(): string {
    return JSON.stringify(this.entries, null, 2);
  }

  public importJson(text: string): { ok: boolean; error?: string } {
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) return { ok: false, error: 'Ожидался JSON-массив эталонов.' };
      this.entries = parsed as ReferenceFrameEntry[];
      this.save();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Ошибка разбора JSON' };
    }
  }
}

export const referencesStore = new ReferencesStore();

/**
 * Simple L2-regularized logistic regression over the 9 CameraMetrics features
 * to discover which weights best separate 'good' (1) vs 'bad' (0) reference frames.
 * When only 'bad' frames exist, ranks metrics by how strongly low values correlate with defects.
 */
export function calibrateWeightsFromReferences(
  refs: ReferenceFrameEntry[],
  baseWeights: CameraWeightsConfig
): WeightCalibrationResult {
  const good = refs.filter((r) => r.label === 'good');
  const bad = refs.filter((r) => r.label === 'bad');

  if (refs.length === 0) {
    return {
      weights: { ...baseWeights.moodWeights.calm },
      bias: 0,
      accuracyPct: 0,
      goodCount: 0,
      badCount: 0,
      topSeparators: [],
      note: 'Нет эталонов. Пометьте кадры «Хорошо» или «Плохо».',
    };
  }

  // Fallback heuristic when one class is missing (e.g., all initial seeded references are 'bad')
  if (good.length === 0 || bad.length === 0) {
    const sample = bad.length > 0 ? bad : good;
    const rawScores: Record<MetricKey, number> = {} as Record<MetricKey, number>;
    const topSeparators: WeightCalibrationResult['topSeparators'] = [];
    let sum = 0;

    for (const k of METRIC_KEYS) {
      const mean = sample.reduce((acc, r) => acc + (r.metrics[k] ?? 0.5), 0) / sample.length;
      const base = baseWeights.moodWeights.calm[k] ?? 0.11;
      // For 'bad' samples, metrics with lower average values deserve higher penalty weight
      const severity = bad.length > 0 ? Math.max(0.05, 1.1 - mean) : Math.max(0.05, mean);
      const w = base * (0.65 + severity * 0.9);
      rawScores[k] = w;
      sum += w;
      topSeparators.push({
        metric: k,
        delta: Number((bad.length > 0 ? 1 - mean : mean).toFixed(3)),
        learnedWeight: w,
      });
    }

    const norm: Partial<Record<MetricKey, number>> = {};
    for (const k of METRIC_KEYS) {
      norm[k] = Number((rawScores[k] / Math.max(1e-6, sum)).toFixed(3));
    }
    topSeparators.forEach((t) => {
      t.learnedWeight = norm[t.metric] ?? t.learnedWeight;
    });
    topSeparators.sort((a, b) => b.delta - a.delta);

    return {
      weights: norm,
      bias: 0,
      accuracyPct: 100,
      goodCount: good.length,
      badCount: bad.length,
      topSeparators: topSeparators.slice(0, 5),
      note:
        good.length === 0
          ? 'Добавьте эталоны «Хорошо», чтобы запустить полную логистическую регрессию (сейчас усилены метрики с низкими баллами на «Плохо» кадрах).'
          : 'Добавьте эталоны «Плохо» для разделения классов.',
    };
  }

  // Binary logistic regression via gradient descent
  const w: number[] = METRIC_KEYS.map((k) => baseWeights.moodWeights.calm[k] ?? 0.1);
  let bias = -0.5;
  const lr = 0.25;
  const reg = 0.04;
  const epochs = 320;

  for (let ep = 0; ep < epochs; ep++) {
    const gradW = new Array(METRIC_KEYS.length).fill(0);
    let gradB = 0;

    for (const r of refs) {
      const y = r.label === 'good' ? 1 : 0;
      let z = bias;
      for (let i = 0; i < METRIC_KEYS.length; i++) {
        z += w[i] * (r.metrics[METRIC_KEYS[i]] ?? 0.5);
      }
      const p = 1 / (1 + Math.exp(-Math.max(-18, Math.min(18, z))));
      const err = p - y;
      for (let i = 0; i < METRIC_KEYS.length; i++) {
        gradW[i] += err * (r.metrics[METRIC_KEYS[i]] ?? 0.5);
      }
      gradB += err;
    }

    for (let i = 0; i < METRIC_KEYS.length; i++) {
      w[i] = Math.max(0.01, w[i] - (lr / refs.length) * (gradW[i] + reg * w[i]));
    }
    bias -= (lr / refs.length) * gradB;
  }

  // Evaluate accuracy
  let correct = 0;
  for (const r of refs) {
    let z = bias;
    for (let i = 0; i < METRIC_KEYS.length; i++) {
      z += w[i] * (r.metrics[METRIC_KEYS[i]] ?? 0.5);
    }
    const predGood = 1 / (1 + Math.exp(-z)) >= 0.5;
    if (predGood === (r.label === 'good')) correct++;
  }

  const wSum = w.reduce((a, b) => a + b, 0) || 1;
  const norm: Partial<Record<MetricKey, number>> = {};
  const seps: WeightCalibrationResult['topSeparators'] = [];
  for (let i = 0; i < METRIC_KEYS.length; i++) {
    const k = METRIC_KEYS[i];
    const nw = Number((w[i] / wSum).toFixed(3));
    norm[k] = nw;
    const meanGood = good.reduce((a, r) => a + (r.metrics[k] ?? 0.5), 0) / good.length;
    const meanBad = bad.reduce((a, r) => a + (r.metrics[k] ?? 0.5), 0) / bad.length;
    seps.push({
      metric: k,
      delta: Number((meanGood - meanBad).toFixed(3)),
      learnedWeight: nw,
    });
  }
  seps.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  return {
    weights: norm,
    bias: Number(bias.toFixed(3)),
    accuracyPct: Math.round((correct / refs.length) * 100),
    goodCount: good.length,
    badCount: bad.length,
    topSeparators: seps.slice(0, 5),
    note: `Логистическая регрессия разделила ${correct}/${refs.length} эталонов (${Math.round((correct / refs.length) * 100)}%).`,
  };
}
