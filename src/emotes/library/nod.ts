import type { EmoteDefinition } from '../types';

export const EMOTE_NOD: EmoteDefinition = {
  id: 'nod',
  label: 'Кивок',
  description: 'Два мягких кивка головой вниз-вверх',
  defaultDuration: 1.4,
  expression: 'smile',
  normalized: true,
  keyframes: [
    { t: 0, bones: { head: { x: 0 } } },
    { t: 0.25, easing: 'easeInOut', bones: { head: { x: 0.34 } } },
    { t: 0.5, easing: 'easeInOut', bones: { head: { x: -0.06 } } },
    { t: 0.75, easing: 'easeInOut', bones: { head: { x: 0.32 } } },
    { t: 1, easing: 'easeInOut', bones: { head: { x: 0 } } },
  ],
};
