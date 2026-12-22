import type { EmoteDefinition } from '../types';

export const EMOTE_SHAME_BOW: EmoteDefinition = {
  id: 'shame_bow',
  label: 'Стыд',
  description: 'Виновато опускает голову и прячет руки перед собой',
  defaultDuration: 2.4,
  expression: 'shy',
  normalized: true,
  keyframes: [
    { t: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0 }, leftArm: { x: 0 } } },
    { t: 0.35, easing: 'easeInOut', bodyY: -0.04, bones: { body: { x: 0.18 }, head: { x: 0.52, y: -0.15 }, rightArm: { x: -0.45, z: 0.28 }, leftArm: { x: -0.45, z: -0.28 }, rightElbow: { x: -0.85 }, leftElbow: { x: -0.85 } } },
    { t: 0.8, easing: 'easeInOut', bodyY: -0.04, bones: { body: { x: 0.18 }, head: { x: 0.55, y: 0.12 }, rightArm: { x: -0.45, z: 0.28 }, leftArm: { x: -0.45, z: -0.28 }, rightElbow: { x: -0.85 }, leftElbow: { x: -0.85 } } },
    { t: 1, easing: 'easeInOut', bodyY: -0.02, bones: { body: { x: 0.1 }, head: { x: 0.35 }, rightArm: { x: 0 }, leftArm: { x: 0 }, rightElbow: { x: 0 }, leftElbow: { x: 0 } } },
  ],
};
