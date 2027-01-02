import type { FaceExpression } from './types';
import type { PropHand } from '../props/gripTypes';

export type ManualInteractionMode = 'none' | 'walk_to' | 'look_at';

export interface ActorSummary {
  id: string;
  displayName: string;
  color: string;
  position: [number, number, number];
  rotationY: number;
  posture: 'stand' | 'sit';
  expression: FaceExpression;
  heldItemId: string | null;
  heldHand: PropHand | null;
  activeEmoteId: string | null;
  lookTarget: string | null;
  skinThumbUrl: string | null;
  hasManualOverride: boolean;
}

export interface RecordedManualStep {
  time: number;
  actor: string;
  action: string;
  args: Record<string, unknown>;
}

export type ManualActorCommand =
  | { type: 'walk_to'; x: number; y: number; z: number }
  | { type: 'look_at'; target: string | [number, number, number] }
  | { type: 'sit' }
  | { type: 'stand' }
  | { type: 'jump' }
  | { type: 'turn'; deltaDeg: number }
  | { type: 'emote'; emoteId: string; mirror: boolean; speed?: number }
  | { type: 'expression'; expression: FaceExpression }
  | { type: 'hold_prop'; itemId: string; hand: PropHand }
  | { type: 'clear_prop' };

const KNOWN_ACTOR_COLORS: Record<string, string> = {
  mark: '#f59e0b',
  anna: '#38bdf8',
  oldman: '#a78bfa',
  elder: '#a78bfa',
  igor: '#34d399',
  guard: '#fb7185',
  boy: '#facc15',
  kid: '#facc15',
  mira: '#f472b6',
};

const FALLBACK_COLORS = [
  '#f59e0b',
  '#38bdf8',
  '#a78bfa',
  '#34d399',
  '#fb7185',
  '#22d3ee',
  '#facc15',
  '#c084fc',
  '#4ade80',
];

export function getActorColor(id: string, index = 0): string {
  const key = id.toLowerCase();
  if (KNOWN_ACTOR_COLORS[key]) return KNOWN_ACTOR_COLORS[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return FALLBACK_COLORS[(hash + index) % FALLBACK_COLORS.length];
}

export const FACE_EXPRESSION_LABELS: Record<FaceExpression, string> = {
  neutral: 'Спокойно',
  smile: 'Улыбка',
  angry: 'Злость',
  sad: 'Грусть',
  surprised: 'Удивление',
  scared: 'Испуг',
  shy: 'Смущение',
  sleepy: 'Сонный',
  talk: 'Разговор',
};

export const FACE_EXPRESSION_LIST: FaceExpression[] = [
  'neutral',
  'smile',
  'angry',
  'sad',
  'surprised',
  'scared',
  'shy',
  'sleepy',
  'talk',
];
