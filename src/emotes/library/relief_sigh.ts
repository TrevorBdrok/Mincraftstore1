import type { EmoteDefinition } from '../types';

export const EMOTE_RELIEF_SIGH: EmoteDefinition = {
  id: 'relief_sigh',
  label: 'Облегчённый вздох',
  description: 'Приподнимает плечи на вдохе и мягко опускает на длинном выдохе',
  defaultDuration: 2.4,
  expression: 'smile',
  normalized: true,
  keyframes: [
    { t: 0, bodyY: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { z: 0 }, leftArm: { z: 0 } } },
    { t: 0.32, easing: 'easeOut', bodyY: 0.05, bones: { body: { x: -0.06 }, head: { x: -0.16 }, rightArm: { x: -0.2, z: -0.18 }, leftArm: { x: -0.2, z: 0.18 } } },
    { t: 0.85, easing: 'easeInOut', bodyY: -0.04, bones: { body: { x: 0.1 }, head: { x: 0.16 }, rightArm: { x: 0, z: -0.05 }, leftArm: { x: 0, z: 0.05 } } },
    { t: 1, easing: 'easeInOut', bodyY: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { z: 0 }, leftArm: { z: 0 } } },
  ],
};
