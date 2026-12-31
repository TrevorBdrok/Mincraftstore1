import type { MomentMood, ShotSizePreset } from './types';

export interface EmotionShotRule {
  label: string;
  preferredShots: ShotSizePreset[];
  preferredAngles: string[];
  preferredHeight: string;
  preferredCameraMotion: string[];
  note: string;
}

export interface ToneConflictRule {
  mood: MomentMood;
  emotions: string[];
  severity: 'high' | 'warn';
  message: string;
  suggestions: string[];
}

export interface LightingMoodRule {
  maxLuminance: number;
  minLuminance: number;
  preferredTone: 'cool_or_red' | 'cool' | 'warm' | 'warm_or_neutral' | 'any';
  note: string;
}

export type CameraMotionKind = 'push_in' | 'pull_out' | 'pan' | 'drift' | 'none';

export interface MoodCameraMotionRule {
  defaultMotion: CameraMotionKind;
  driftAmount: number;
  pushInSpeed: number;
  pullOutSpeed: number;
  panSpeed: number;
}

export interface CoverageRules {
  maxShotDurationSec: number;
  minShotDurationSec: number;
}

export interface RhythmRules {
  beatDurationSec: [number, number];
  minShotsPer30s: number;
  maxShotsPer30s: number;
  maxHeadHeightPct: number;
  maxBackAreaPct: number;
  wideIntroMaxSec: number;
  walkActorHeightRangePct: [number, number];
  minActionAreaPct: number;
}

export interface DirectionRulesConfig {
  version: number;
  description?: string;
  emotionShotRules: Record<string, EmotionShotRule>;
  toneConflictMatrix: ToneConflictRule[];
  lightingMoodRules: Record<string, LightingMoodRule>;
  dramaRequirements: {
    highDramaThreshold: number;
    minHoldDurationSec: number;
    preferredShots: ShotSizePreset[];
    preferredAngles: string[];
  };
  coverageRules: CoverageRules;
  rhythmRules?: RhythmRules;
  cameraMotionByMood: Record<MomentMood, MoodCameraMotionRule>;
}

export const DEFAULT_DIRECTION_RULES: DirectionRulesConfig = {
  version: 1,
  emotionShotRules: {
    sadness: {
      label: 'Грусть / слёзы / подавленность',
      preferredShots: ['close_up', 'medium'],
      preferredAngles: ['спереди', '3/4'],
      preferredHeight: 'eye_or_slightly_high',
      preferredCameraMotion: ['static', 'slow_push'],
      note: 'Крупный или средне-крупный план спереди/3/4, спокойная камера',
    },
    fear: {
      label: 'Страх / ужас / тревога',
      preferredShots: ['close_up', 'medium'],
      preferredAngles: ['спереди', '3/4', 'профиль'],
      preferredHeight: 'slightly_high',
      preferredCameraMotion: ['static', 'pull_out'],
      note: 'Крупный или средне-крупный план, чуть сверху',
    },
    shy: {
      label: 'Стыд / смущение / неловкость',
      preferredShots: ['close_up', 'medium'],
      preferredAngles: ['спереди', '3/4'],
      preferredHeight: 'eye_or_slightly_high',
      preferredCameraMotion: ['static'],
      note: 'Крупный или средне-крупный план спереди или 3/4, спокойная камера',
    },
    anger: {
      label: 'Злость / гнев / ярость',
      preferredShots: ['close_up', 'medium'],
      preferredAngles: ['спереди', '3/4'],
      preferredHeight: 'slightly_low',
      preferredCameraMotion: ['static', 'push_in'],
      note: 'Чуть снизу и ближе к лицу',
    },
    joy: {
      label: 'Радость / смех / веселье',
      preferredShots: ['wide', 'medium'],
      preferredAngles: ['спереди', '3/4'],
      preferredHeight: 'eye',
      preferredCameraMotion: ['static', 'pan'],
      note: 'Общий или средний план, светлее',
    },
    tension: {
      label: 'Напряжение / осторожность',
      preferredShots: ['medium', 'close_up'],
      preferredAngles: ['профиль', '3/4'],
      preferredHeight: 'eye_or_low',
      preferredCameraMotion: ['static', 'pan', 'over_shoulder'],
      note: 'Профиль или 3/4 с безопасным отступом, без затылка на полкадра',
    },
    reveal: {
      label: 'Раскрытие / находка',
      preferredShots: ['wide', 'medium'],
      preferredAngles: ['3/4', 'спереди'],
      preferredHeight: 'eye',
      preferredCameraMotion: ['pull_out', 'pan'],
      note: 'Отъезд камеры, раскрывающий предмет и контекст',
    },
    calm: {
      label: 'Спокойствие / раздумье',
      preferredShots: ['wide', 'medium'],
      preferredAngles: ['спереди', '3/4'],
      preferredHeight: 'eye',
      preferredCameraMotion: ['static'],
      note: 'Общий симметричный план',
    },
  },
  toneConflictMatrix: [
    {
      mood: 'tragedy',
      emotions: ['joy', 'smile', 'laugh'],
      severity: 'high',
      message: 'Смех/улыбка в трагичный момент',
      suggestions: ['sad', 'shy', 'sad_slump', 'shame_bow'],
    },
    {
      mood: 'tragedy',
      emotions: ['comedy', 'meme'],
      severity: 'high',
      message: 'Комедийная/мемная эмоция в трагичный момент',
      suggestions: ['sad', 'fear', 'sad_slump'],
    },
    {
      mood: 'comedy',
      emotions: ['sadness', 'tears', 'sad', 'grief'],
      severity: 'warn',
      message: 'Грусть/слёзы в комедийный момент',
      suggestions: ['smile', 'surprised', 'shrug'],
    },
    {
      mood: 'warmth',
      emotions: ['angry', 'anger'],
      severity: 'warn',
      message: 'Злость в тёплый момент',
      suggestions: ['smile', 'neutral', 'nod'],
    },
    {
      mood: 'fear',
      emotions: ['joy', 'smile', 'laugh'],
      severity: 'warn',
      message: 'Улыбка/смех в момент страха',
      suggestions: ['scared', 'shy', 'fear_tremble'],
    },
    {
      mood: 'sadness',
      emotions: ['joy', 'smile', 'laugh'],
      severity: 'warn',
      message: 'Улыбка/смех в грустный момент',
      suggestions: ['sad', 'shy', 'relief_sigh'],
    },
  ],
  lightingMoodRules: {
    tragedy: { maxLuminance: 0.62, minLuminance: 0.04, preferredTone: 'cool_or_red', note: 'Темнее и холоднее или красный акцент' },
    fear: { maxLuminance: 0.58, minLuminance: 0.04, preferredTone: 'cool_or_red', note: 'Темнее и холоднее или красный свет' },
    tension: { maxLuminance: 0.68, minLuminance: 0.05, preferredTone: 'cool_or_red', note: 'Контрастнее, прохладнее или красный акцент' },
    sadness: { maxLuminance: 0.72, minLuminance: 0.05, preferredTone: 'cool', note: 'Приглушённый холодный свет' },
    warmth: { maxLuminance: 1.0, minLuminance: 0.25, preferredTone: 'warm', note: 'Тёплый, уютный свет' },
    comedy: { maxLuminance: 1.0, minLuminance: 0.35, preferredTone: 'warm_or_neutral', note: 'Светлее, ровный тёплый/дневной свет' },
    calm: { maxLuminance: 0.95, minLuminance: 0.15, preferredTone: 'any', note: 'Ровный спокойный свет' },
    reveal: { maxLuminance: 0.98, minLuminance: 0.18, preferredTone: 'warm_or_neutral', note: 'Достаточно света для чтения объекта' },
    emotion: { maxLuminance: 0.9, minLuminance: 0.12, preferredTone: 'any', note: 'Читаемое лицо без пересвета' },
    action: { maxLuminance: 1.0, minLuminance: 0.15, preferredTone: 'any', note: 'Хорошая читаемость движения' },
    transition: { maxLuminance: 0.95, minLuminance: 0.12, preferredTone: 'any', note: 'Нейтральный переходный свет' },
  },
  dramaRequirements: {
    highDramaThreshold: 0.7,
    minHoldDurationSec: 2.5,
    preferredShots: ['close_up', 'medium'],
    preferredAngles: ['спереди', '3/4', 'профиль'],
  },
  coverageRules: {
    maxShotDurationSec: 8,
    minShotDurationSec: 2,
  },
  rhythmRules: {
    beatDurationSec: [3, 6],
    minShotsPer30s: 5,
    maxShotsPer30s: 9,
    maxHeadHeightPct: 0.6,
    maxBackAreaPct: 0.3,
    wideIntroMaxSec: 4,
    walkActorHeightRangePct: [0.2, 0.35],
    minActionAreaPct: 0.08,
  },
  cameraMotionByMood: {
    calm: { defaultMotion: 'drift', driftAmount: 0.055, pushInSpeed: 0.08, pullOutSpeed: 0.14, panSpeed: 0.12 },
    warmth: { defaultMotion: 'drift', driftAmount: 0.05, pushInSpeed: 0.09, pullOutSpeed: 0.14, panSpeed: 0.12 },
    emotion: { defaultMotion: 'push_in', driftAmount: 0.04, pushInSpeed: 0.14, pullOutSpeed: 0.14, panSpeed: 0.12 },
    sadness: { defaultMotion: 'push_in', driftAmount: 0.04, pushInSpeed: 0.12, pullOutSpeed: 0.13, panSpeed: 0.1 },
    tragedy: { defaultMotion: 'push_in', driftAmount: 0.03, pushInSpeed: 0.11, pullOutSpeed: 0.12, panSpeed: 0.09 },
    tension: { defaultMotion: 'push_in', driftAmount: 0.06, pushInSpeed: 0.15, pullOutSpeed: 0.16, panSpeed: 0.18 },
    fear: { defaultMotion: 'pull_out', driftAmount: 0.075, pushInSpeed: 0.16, pullOutSpeed: 0.2, panSpeed: 0.2 },
    reveal: { defaultMotion: 'pull_out', driftAmount: 0.04, pushInSpeed: 0.12, pullOutSpeed: 0.22, panSpeed: 0.16 },
    comedy: { defaultMotion: 'pan', driftAmount: 0.065, pushInSpeed: 0.12, pullOutSpeed: 0.18, panSpeed: 0.22 },
    action: { defaultMotion: 'pan', driftAmount: 0.085, pushInSpeed: 0.18, pullOutSpeed: 0.2, panSpeed: 0.25 },
    transition: { defaultMotion: 'drift', driftAmount: 0.05, pushInSpeed: 0.1, pullOutSpeed: 0.16, panSpeed: 0.14 },
  },
};

function cloneRules(): DirectionRulesConfig {
  return JSON.parse(JSON.stringify(DEFAULT_DIRECTION_RULES)) as DirectionRulesConfig;
}

class DirectionRulesStore {
  private rules: DirectionRulesConfig = cloneRules();
  private loaded = false;

  public get(): DirectionRulesConfig {
    return this.rules;
  }

  public async load(): Promise<DirectionRulesConfig> {
    if (this.loaded) return this.rules;
    try {
      const resp = await fetch('/direction-rules.json', { cache: 'no-store' });
      if (resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (!ct.includes('text/html')) {
          const parsed = (await resp.json()) as Partial<DirectionRulesConfig>;
          if (parsed && typeof parsed === 'object') {
            this.rules = {
              ...cloneRules(),
              ...parsed,
              emotionShotRules: {
                ...DEFAULT_DIRECTION_RULES.emotionShotRules,
                ...(parsed.emotionShotRules ?? {}),
              },
              lightingMoodRules: {
                ...DEFAULT_DIRECTION_RULES.lightingMoodRules,
                ...(parsed.lightingMoodRules ?? {}),
              },
              toneConflictMatrix: Array.isArray(parsed.toneConflictMatrix)
                ? parsed.toneConflictMatrix
                : cloneRules().toneConflictMatrix,
              dramaRequirements: {
                ...DEFAULT_DIRECTION_RULES.dramaRequirements,
                ...(parsed.dramaRequirements ?? {}),
              },
              coverageRules: {
                ...DEFAULT_DIRECTION_RULES.coverageRules,
                ...(parsed.coverageRules ?? {}),
              },
              rhythmRules: {
                ...DEFAULT_DIRECTION_RULES.rhythmRules!,
                ...(parsed.rhythmRules ?? {}),
              },
              cameraMotionByMood: {
                ...DEFAULT_DIRECTION_RULES.cameraMotionByMood,
                ...(parsed.cameraMotionByMood ?? {}),
              },
            };
          }
        }
      }
    } catch {
      // keep defaults
    }
    this.loaded = true;
    return this.rules;
  }

  public importJson(text: string): { ok: boolean; error?: string } {
    try {
      const parsed = JSON.parse(text) as Partial<DirectionRulesConfig>;
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: 'Ожидался JSON-объект direction-rules.json' };
      }
      this.rules = {
        ...cloneRules(),
        ...parsed,
        emotionShotRules: {
          ...DEFAULT_DIRECTION_RULES.emotionShotRules,
          ...(parsed.emotionShotRules ?? {}),
        },
        lightingMoodRules: {
          ...DEFAULT_DIRECTION_RULES.lightingMoodRules,
          ...(parsed.lightingMoodRules ?? {}),
        },
        toneConflictMatrix: Array.isArray(parsed.toneConflictMatrix)
          ? parsed.toneConflictMatrix
          : cloneRules().toneConflictMatrix,
        dramaRequirements: {
          ...DEFAULT_DIRECTION_RULES.dramaRequirements,
          ...(parsed.dramaRequirements ?? {}),
        },
        coverageRules: {
          ...DEFAULT_DIRECTION_RULES.coverageRules,
          ...(parsed.coverageRules ?? {}),
        },
        rhythmRules: {
          ...DEFAULT_DIRECTION_RULES.rhythmRules!,
          ...(parsed.rhythmRules ?? {}),
        },
        cameraMotionByMood: {
          ...DEFAULT_DIRECTION_RULES.cameraMotionByMood,
          ...(parsed.cameraMotionByMood ?? {}),
        },
      };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Ошибка JSON' };
    }
  }

  public exportJson(): string {
    return JSON.stringify(this.rules, null, 2);
  }

  public reset(): void {
    this.rules = cloneRules();
  }
}

export const directionRulesStore = new DirectionRulesStore();
