import type { EmoteDefinition } from '../types';

export const EMOTE_SHAKE_HEAD: EmoteDefinition = {
  id: 'shake_head',
  label: 'Отрицание',
  description: 'Качает головой из стороны в сторону',
  defaultDuration: 1.5,
  expression: 'neutral',
  normalized: true,
  keyframes: [
    { t: 0, bones: { head: { y: 0 } } },
    { t: 0.2, easing: 'easeInOut', bones: { head: { y: 0.42 } } },
    { t: 0.45, easing: 'easeInOut', bones: { head: { y: -0.42 } } },
    { t: 0.7, easing: 'easeInOut', bones: { head: { y: 0.35 } } },
    { t: 1, easing: 'easeInOut', bones: { head: { y: 0 } } },
  ],
};
