import type { EmoteDefinition } from '../types';

export const EMOTE_IDLE_BREATHE: EmoteDefinition = {
  id: 'idle_breathe',
  label: 'Ожидание',
  description: 'Спокойное дыхание и лёгкое покачивание плеч',
  defaultDuration: 2.8,
  loop: true,
  expression: 'neutral',
  normalized: true,
  keyframes: [
    { t: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { z: -0.05 }, leftArm: { z: 0.05 } } },
    { t: 0.5, easing: 'easeInOut', bodyY: 0.02, bones: { body: { x: 0.02 }, head: { x: 0.03 }, rightArm: { z: -0.09 }, leftArm: { z: 0.09 } } },
    { t: 1, easing: 'easeInOut', bodyY: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { z: -0.05 }, leftArm: { z: 0.05 } } },
  ],
};
