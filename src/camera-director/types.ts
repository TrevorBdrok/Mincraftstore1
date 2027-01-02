import type { IdPassResult } from './idPass';

export type MomentMood =
  | 'calm'
  | 'emotion'
  | 'tension'
  | 'sadness'
  | 'tragedy'
  | 'warmth'
  | 'comedy'
  | 'reveal'
  | 'fear'
  | 'action'
  | 'transition';

export type ShotSizePreset = 'close_up' | 'medium' | 'wide';
export type ExtendedShotTag = ShotSizePreset | 'extreme_close';

export type MetricKey =
  | 'visibility'
  | 'occlusion'
  | 'shotSize'
  | 'composition'
  | 'angle'
  | 'symmetry'
  | 'depth'
  | 'safety'
  | 'continuity';

export interface CameraMetrics {
  visibility: number;
  occlusion: number;
  shotSize: number;
  composition: number;
  angle: number;
  symmetry: number;
  depth: number;
  safety: number;
  continuity: number;
}

export interface CameraThresholds {
  minTwoActorVisibility: number;
  minSingleActorVisibility: number;
  headroomMin: number;
  headroomMax: number;
  minWallDistance: number;
  minFloorClearance: number;
  minShotHoldSec: number;
  minAngleDeltaDeg: number;
  goodScore: number;
  warnScore: number;
  shotSizeRanges: Record<ShotSizePreset, [number, number]>;
}

export interface CameraWeightsConfig {
  version: number;
  thresholds: CameraThresholds;
  moodWeights: Record<MomentMood, Record<MetricKey, number>>;
}

export interface CameraFocusInput {
  /** Primary actor ID (first actor or prop) */
  primary?: string;
  /** All actor IDs or prop target names that should stay visible */
  focus: string[];
  /** Important objects/actors declared by the scenario step */
  important?: string[];
  mood: MomentMood;
  /** Dramatic intensity 0..1 */
  drama?: number;
  shot?: ShotSizePreset;
}

export interface ImportantObjectEval {
  id: string;
  label: string;
  kind: 'actor' | 'prop';
  importance: number;
  visible: boolean;
  screenAreaPct: number;
  occluded: boolean;
  blockedBy?: string;
  tiny: boolean;
  score: number;
}

export interface ToneConflict {
  actorId: string;
  mood: MomentMood;
  actorEmotion: string;
  severity: 'high' | 'warn';
  message: string;
  suggestions: string[];
}

export interface LightingMoodEval {
  score: number;
  luminance: number;
  tone: 'warm' | 'cool' | 'red' | 'neutral';
  expectedTone: string;
  ok: boolean;
  note?: string;
}

export interface DramaEval {
  drama: number;
  sufficient: boolean;
  score: number;
  missing: string[];
}

export interface SuggestedActorMark {
  actorId: string;
  actorLabel: string;
  markId: string;
  prevMarkId?: string;
  position: [number, number, number];
  lookYaw: number;
}

export interface DirectorIssue {
  code:
    | 'important_hidden'
    | 'important_occluded'
    | 'important_tiny'
    | 'tone_conflict'
    | 'emotion_plan_mismatch'
    | 'lighting_mismatch'
    | 'context_missing'
    | 'drama_underplayed'
    | 'framing'
    | 'shot_too_long'
    | 'blocking_mark_suggested'
    | 'back_to_camera_blocking'
    | 'void_detected'
    | 'too_dark'
    | 'object_too_large'
    | 'back_too_large'
    | 'foreground_violation'
    | 'too_close_to_head'
    | 'reaction_face_hidden'
    | 'camera_looking_outside'
    | 'action_unreadable'
    | 'head_too_tall'
    | 'rhythm_violation'
    | 'wide_intro_too_long'
    | 'walk_framing'
    | 'empty_frame'
    | 'black_frame'
    | 'wall_only_frame';
  severity: 'error' | 'warn';
  stepIndex: number;
  timeSec: number;
  message: string;
  fixHint: string;
  anchorId?: string;
  suggestedEmote?: string;
  suggestedMark?: SuggestedActorMark;
}

export interface DirectionEvaluation {
  importantObjects: ImportantObjectEval[];
  contextScore: number;
  contextNote?: string;
  emotionPlanScore: number;
  emotionPlanNote?: string;
  detectedEmotions: Record<string, string>;
  toneConflicts: ToneConflict[];
  lighting: LightingMoodEval;
  drama: DramaEval;
  issues: DirectorIssue[];
  idPass?: IdPassResult;
}

export interface ProjectedBox2D {
  id: string;
  label: string;
  kind: 'actor' | 'prop';
  /** Normalized screen coords 0..1 */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  visibility: number;
  headVisible: boolean;
  torsoVisible: boolean;
  headHeightPct: number;
  headroomPct: number;
  leadRoomScore: number;
  angleLabel: 'спереди' | '3/4' | 'профиль' | 'сзади' | 'объект';
  occludedHead: boolean;
  occludedChest: boolean;
  inFront: boolean;
  isPrimary: boolean;
}

export interface PreviousShotState {
  cameraPos: [number, number, number];
  lookAt: [number, number, number];
  shotSize?: ShotSizePreset;
  holdDurationSec: number;
  actorAxisSideSign?: number;
  actorIds?: string[];
  /** Previous cue index so same-shot updates don't penalize cut rules */
  cueIndex?: number;
}

export interface CameraCandidateSuggestion {
  rank: number;
  score: number;
  description: string;
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  scenarioJson: string;
  metrics: CameraMetrics;
}

export interface CameraFrameEvaluation {
  score: number;
  grade: 'good' | 'warn' | 'bad';
  mood: MomentMood;
  requestedShot: ShotSizePreset;
  detectedShot: ShotSizePreset;
  cameraPos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  metrics: CameraMetrics;
  reasons: string[];
  boxes: ProjectedBox2D[];
  symmetryAxisScreenX: number | null;
  symmetryAxisLabel: string | null;
  angleLabel: string;
  direction?: DirectionEvaluation;
  idPass?: IdPassResult;
}

export interface CameraShotReportEntry {
  cueIndex: number;
  stepIndex: number;
  startTime: number;
  endTime: number;
  durationSec: number;
  mode: string;
  autoDirected: boolean;
  mood: MomentMood;
  shot: ShotSizePreset;
  focus: string[];
  score: number;
  grade: 'good' | 'warn' | 'bad';
  metrics: CameraMetrics;
  reasons: string[];
  startScore: number;
  midScore: number;
  endScore: number;
  alternatives: CameraCandidateSuggestion[];
  currentCameraJson: string;
  direction?: DirectionEvaluation;
}

export interface StoryCameraReport {
  title: string;
  generatedAt: string;
  averageScore: number;
  grade: 'good' | 'warn' | 'bad';
  shotCount: number;
  weakestShots: CameraShotReportEntry[];
  shots: CameraShotReportEntry[];
  bodyDiagnostics?: import('./bodyDiagnostics').BodyDiagnosticsBundle;
}

export interface CameraOverlayOptions {
  enabled: boolean;
  showBoxes: boolean;
  showThirds: boolean;
  showSymmetry: boolean;
  showMetrics: boolean;
}

export const METRIC_LABELS: Record<MetricKey, string> = {
  visibility: 'Видимость',
  occlusion: 'Перекрытие',
  shotSize: 'Размер плана',
  composition: 'Композиция',
  angle: 'Ракурс',
  symmetry: 'Симметрия',
  depth: 'Глубина',
  safety: 'Безопасность',
  continuity: 'Монтаж / 180°',
};

export const MOOD_LABELS: Record<MomentMood, string> = {
  calm: 'Спокойный',
  emotion: 'Эмоция',
  tension: 'Напряжение',
  sadness: 'Грусть',
  tragedy: 'Трагедия',
  warmth: 'Тепло',
  comedy: 'Комедия',
  reveal: 'Открытие',
  fear: 'Страх',
  action: 'Действие',
  transition: 'Переход',
};
