import type { EmoteDefinition } from '../types';

export const EMOTE_HUG: EmoteDefinition = {
  id: 'hug',
  label: 'Объятие',
  description: 'Раскрывает обе руки и сводит их в объятии вперёд (для пары актёров)',
  defaultDuration: 2.6,
  expression: 'smile',
  normalized: true,
  keyframes: [
    { t: 0, bones: { rightArm: { x: 0, y: 0, z: 0 }, leftArm: { x: 0, y: 0, z: 0 } } },
    { t: 0.25, easing: 'easeOut', bones: { rightArm: { x: -1.35, y: -0.35, z: -0.55 }, leftArm: { x: -1.35, y: 0.35, z: 0.55 }, rightElbow: { x: -0.25 }, leftElbow: { x: -0.25 } } },
    { t: 0.55, easing: 'easeInOut', bodyZ: 0.08, bones: { body: { x: 0.08 }, head: { x: 0.12, z: 0.12 }, rightArm: { x: -1.25, y: 0.48, z: 0.32 }, leftArm: { x: -1.25, y: -0.48, z: -0.32 }, rightElbow: { x: -0.75 }, leftElbow: { x: -0.75 } } },
    { t: 0.82, easing: 'easeInOut', bodyZ: 0.08, bones: { body: { x: 0.08 }, head: { x: 0.12, z: 0.12 }, rightArm: { x: -1.25, y: 0.48, z: 0.32 }, leftArm: { x: -1.25, y: -0.48, z: -0.32 }, rightElbow: { x: -0.75 }, leftElbow: { x: -0.75 } } },
    { t: 1, easing: 'easeInOut', bodyZ: 0, bones: { body: { x: 0 }, head: { x: 0, z: 0 }, rightArm: { x: 0, y: 0, z: 0 }, leftArm: { x: 0, y: 0, z: 0 }, rightElbow: { x: 0 }, leftElbow: { x: 0 } } },
  ],
};
