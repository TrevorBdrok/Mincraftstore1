import type { EmoteDefinition } from '../types';

export const EMOTE_BOW: EmoteDefinition = {
  id: 'bow',
  label: 'Поклон',
  description: 'Глубокий уважительный или виноватый поклон вперёд',
  defaultDuration: 2.2,
  expression: 'shy',
  normalized: true,
  keyframes: [
    { t: 0, bodyY: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0 }, leftArm: { x: 0 } } },
    { t: 0.35, easing: 'easeInOut', bodyY: -0.08, bones: { body: { x: 0.62 }, head: { x: 0.25 }, rightArm: { x: -0.32, z: 0.14 }, leftArm: { x: -0.32, z: -0.14 } } },
    { t: 0.72, easing: 'easeInOut', bodyY: -0.08, bones: { body: { x: 0.62 }, head: { x: 0.25 }, rightArm: { x: -0.32, z: 0.14 }, leftArm: { x: -0.32, z: -0.14 } } },
    { t: 1, easing: 'easeInOut', bodyY: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0, z: 0 }, leftArm: { x: 0, z: 0 } } },
  ],
};
