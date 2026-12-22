import type { EmoteDefinition } from '../types';

export const EMOTE_POINT: EmoteDefinition = {
  id: 'point',
  label: 'Указание',
  description: 'Прямо вытягивает правую руку, указывая вперёд',
  defaultDuration: 1.8,
  expression: 'neutral',
  normalized: true,
  keyframes: [
    { t: 0, bones: { rightArm: { x: 0 }, head: { x: 0 } } },
    { t: 0.28, easing: 'easeOut', bones: { body: { y: -0.1 }, head: { x: -0.05 }, rightArm: { x: -1.52, y: 0, z: -0.05 }, rightElbow: { x: -0.05 } } },
    { t: 0.76, easing: 'easeInOut', bones: { body: { y: -0.1 }, head: { x: -0.05 }, rightArm: { x: -1.52, y: 0, z: -0.05 }, rightElbow: { x: -0.05 } } },
    { t: 1, easing: 'easeInOut', bones: { body: { y: 0 }, head: { x: 0 }, rightArm: { x: 0, z: 0 }, rightElbow: { x: 0 } } },
  ],
};
