import type { EmoteDefinition } from '../types';

export const EMOTE_SAD_SLUMP: EmoteDefinition = {
  id: 'sad_slump',
  label: 'Грусть',
  description: 'Плечи и голова тяжело опускаются вниз',
  defaultDuration: 2.8,
  expression: 'sad',
  normalized: true,
  keyframes: [
    { t: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0 }, leftArm: { x: 0 } } },
    { t: 0.35, easing: 'easeInOut', bodyY: -0.04, bones: { body: { x: 0.16 }, head: { x: 0.38 }, rightArm: { x: -0.1, z: 0.12 }, leftArm: { x: -0.1, z: -0.12 }, rightElbow: { x: -0.18 }, leftElbow: { x: -0.18 } } },
    { t: 0.78, easing: 'easeInOut', bodyY: -0.05, bones: { body: { x: 0.18 }, head: { x: 0.42 }, rightArm: { x: -0.08, z: 0.12 }, leftArm: { x: -0.08, z: -0.12 } } },
    { t: 1, easing: 'easeInOut', bodyY: -0.02, bones: { body: { x: 0.08 }, head: { x: 0.2 }, rightArm: { x: 0, z: 0.04 }, leftArm: { x: 0, z: -0.04 } } },
  ],
};
