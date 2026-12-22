import type { FaceExpression } from '../actors/types';

export type EmoteBone =
  | 'body'
  | 'head'
  | 'rightArm'
  | 'leftArm'
  | 'rightElbow'
  | 'leftElbow'
  | 'rightLeg'
  | 'leftLeg';

export type EmoteEasing =
  | 'linear'
  | 'constant'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'easeInSine'
  | 'easeOutSine'
  | 'easeInOutSine'
  | 'easeInCubic'
  | 'easeOutCubic'
  | 'easeInOutCubic'
  | 'easeInBack'
  | 'easeOutBack'
  | 'easeInOutBack'
  | 'easeOutBounce';

export type EmoteCategory =
  | 'greeting'
  | 'shy'
  | 'anger'
  | 'joy'
  | 'fear'
  | 'sadness'
  | 'thinking'
  | 'gesture'
  | 'sit'
  | 'lie'
  | 'movement'
  | 'meme';

export const EMOTE_CATEGORIES: EmoteCategory[] = [
  'greeting',
  'shy',
  'anger',
  'joy',
  'fear',
  'sadness',
  'thinking',
  'gesture',
  'sit',
  'lie',
  'movement',
  'meme',
];

export const EMOTE_CATEGORY_LABELS: Record<EmoteCategory, string> = {
  greeting: 'Приветствие',
  shy: 'Смущение',
  anger: 'Злость',
  joy: 'Радость',
  fear: 'Страх',
  sadness: 'Грусть',
  thinking: 'Раздумье',
  gesture: 'Жест',
  sit: 'Сидение',
  lie: 'Лежание',
  movement: 'Движение',
  meme: 'Мем (запрещено в сюжете)',
};

export interface BonePoseEuler {
  x?: number;
  y?: number;
  z?: number;
  /** Optional local position offset in meters (converted from Emotecraft px when imported) */
  posX?: number;
  posY?: number;
  posZ?: number;
}

export interface EmoteKeyframe {
  /** Normalized time 0..1 (or seconds when normalized=false) */
  t: number;
  /** Raw Emotecraft tick (20 ticks = 1 second), when imported */
  tick?: number;
  easing?: EmoteEasing;
  /** Optional whole-body yaw turn in radians (Emotecraft `turn` field) */
  turn?: number;
  /** Optional vertical body offset in meters (e.g. jump, bow, crouch) */
  bodyY?: number;
  /** Optional forward/back body offset in meters (e.g. surprise hop back) */
  bodyZ?: number;
  /** Optional side body offset in meters */
  bodyX?: number;
  /** Bone rotations in radians (and optional local position offsets) */
  bones: Partial<Record<EmoteBone, BonePoseEuler>>;
}

export interface EmoteDefinition {
  id: string;
  label: string;
  description: string;
  defaultDuration: number;
  loop?: boolean;
  /** Optional suggested face expression played automatically with the emote */
  expression?: FaceExpression;
  /** If true, keyframes use normalized time 0..1 (standard). Otherwise seconds. */
  normalized?: boolean;
  /** Original Emotecraft timing metadata (20 ticks = 1 second) */
  beginTick?: number;
  endTick?: number;
  returnTick?: number;
  stopTick?: number;
  sourceFormat?: 'native' | 'emotecraft';
  /** True when the source explicitly provides elbow keyframes */
  hasElbowData?: boolean;
  /** Optional category marker */
  category?: EmoteCategory;
  /** Optional mood tags */
  mood?: string[];
  keyframes: EmoteKeyframe[];
}

export interface EmoteIndexEntry {
  id: string;
  file: string;
  label: string;
  category: EmoteCategory;
  mood: string[];
  when_to_use: string;
  needs_free_hands: boolean;
  loop: boolean;
  duration_s: number;
  changes_position: boolean;
  problems: string[];
  verified: boolean;
  rating: 1 | 2 | 3 | 4 | 5;
  author?: string;
  license?: string;
}

export interface EmoteIndexFile {
  version: number;
  generated_at: string;
  note?: string;
  emotes: EmoteIndexEntry[];
}

export interface EmoteVerificationIssue {
  timeSec: number;
  severity: 'warn' | 'error';
  code:
    | 'arm_clip_torso'
    | 'head_clip_torso'
    | 'foot_slide'
    | 'extreme_angle'
    | 'slot_conflict'
    | 'post_pose_drift'
    | 'floor_penetration';
  message: string;
}

export interface EmoteVerificationReport {
  id: string;
  ok: boolean;
  durationSec: number;
  loop: boolean;
  needsFreeHands: boolean;
  changesPosition: boolean;
  positionShiftKind: 'none' | 'sit' | 'lie' | 'jump' | 'move';
  maxFootSlideM: number;
  maxArmClipDepthM: number;
  maxAngleRad: number;
  endPoseDeviationRad: number;
  endBodyOffsetM: number;
  issues: EmoteVerificationIssue[];
  problems: string[];
}
