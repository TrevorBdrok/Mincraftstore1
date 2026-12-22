import type { EmoteDefinition } from '../types';

export const EMOTE_THINK_SCRATCH: EmoteDefinition = {
  id: 'think_scratch',
  label: 'Раздумье (чешет затылок)',
  description: 'Задумчиво наклоняет голову и чешет затылок правой рукой',
  defaultDuration: 2.4,
  expression: 'neutral',
  normalized: true,
  keyframes: [
    { t: 0, bones: { head: { x: 0, z: 0 }, rightArm: { x: 0, z: 0 }, rightElbow: { x: 0 } } },
    { t: 0.25, easing: 'easeOut', bones: { head: { x: 0.1, z: 0.14 }, rightArm: { x: -2.35, z: -0.25 }, rightElbow: { x: -1.35 } } },
    { t: 0.45, easing: 'easeInOut', bones: { head: { x: 0.12, z: 0.16 }, rightArm: { x: -2.42, z: -0.32 }, rightElbow: { x: -1.18 } } },
    { t: 0.65, easing: 'easeInOut', bones: { head: { x: 0.1, z: 0.14 }, rightArm: { x: -2.35, z: -0.25 }, rightElbow: { x: -1.4 } } },
    { t: 1, easing: 'easeInOut', bones: { head: { x: 0, z: 0 }, rightArm: { x: 0, z: 0 }, rightElbow: { x: 0 } } },
  ],
};
