export type MomentMood =
  | 'calm'
  | 'emotion'
  | 'tension'
  | 'reveal'
  | 'action'
  | 'comedy'
  | 'transition';

export type ShotSizePreset = 'close_up' | 'medium' | 'wide';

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
  mood: MomentMood;
  shot?: ShotSizePreset;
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
}

export interface StoryCameraReport {
  title: string;
  generatedAt: string;
  averageScore: number;
  grade: 'good' | 'warn' | 'bad';
  shotCount: number;
  weakestShots: CameraShotReportEntry[];
  shots: CameraShotReportEntry[];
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
  reveal: 'Открытие',
  action: 'Действие',
  comedy: 'Комедия',
  transition: 'Переход',
};
