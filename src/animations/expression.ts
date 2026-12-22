import type { FaceExpression } from '../actors/types';
import type { AnimationDefinition } from './types';

const VALID_EXPRESSIONS = new Set<FaceExpression>([
  'neutral',
  'smile',
  'angry',
  'sad',
  'surprised',
  'scared',
  'shy',
  'sleepy',
  'talk',
]);

export const expressionAnimation: AnimationDefinition = {
  name: 'expression',
  description: 'Меняет выражение лица (neutral, smile, angry, sad, surprised, scared, shy, sleepy, talk)',
  defaultDuration: 0.4,
  argsHint: '{"type": "smile|sad|scared|shy|sleepy"}',
  apply: (actor, _progress, localTime, _duration, args) => {
    const raw = typeof args?.type === 'string' ? args.type.toLowerCase() : 'neutral';
    const expr: FaceExpression = VALID_EXPRESSIONS.has(raw as FaceExpression)
      ? (raw as FaceExpression)
      : 'neutral';

    const talkOpen = expr === 'talk' ? Math.floor(localTime / 0.15) % 2 === 0 : false;
    actor.setExpression(expr, talkOpen);
  },
};
