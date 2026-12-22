import type { EmoteDefinition } from '../types';

export const EMOTE_STRETCH: EmoteDefinition = {
  id: 'stretch',
  label: 'Потягивание',
  description: 'Поднимает обе руки высоко вверх и вытягивает спину',
  defaultDuration: 2.6,
  expression: 'sleepy',
  normalized: true,
  keyframes: [
    { t: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0, z: 0 }, leftArm: { x: 0, z: 0 } } },
    { t: 0.35, easing: 'easeOut', bodyY: 0.04, bones: { body: { x: -0.12 }, head: { x: -0.2 }, rightArm: { x: -2.75, z: -0.25 }, leftArm: { x: -2.75, z: 0.25 }, rightElbow: { x: -0.2 }, leftElbow: { x: -0.2 } } },
    { t: 0.72, easing: 'easeInOut', bodyY: 0.05, bones: { body: { x: -0.16, z: 0.06 }, head: { x: -0.24 }, rightArm: { x: -2.85, z: -0.35 }, leftArm: { x: -2.85, z: 0.35 }, rightElbow: { x: -0.15 }, leftElbow: { x: -0.15 } } },
    { t: 1, easing: 'easeInOut', bodyY: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0, z: 0 }, leftArm: { x: 0, z: 0 }, rightElbow: { x: 0 }, leftElbow: { x: 0 } } },
  ],
};
