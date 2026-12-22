import type { EmoteDefinition } from '../types';

export const EMOTE_SHRUG: EmoteDefinition = {
  id: 'shrug',
  label: 'Пожатие плечами',
  description: 'Разводит согнутые руки в стороны и наклоняет голову',
  defaultDuration: 1.8,
  expression: 'neutral',
  normalized: true,
  keyframes: [
    { t: 0, bones: { head: { z: 0 }, rightArm: { x: 0, z: 0 }, leftArm: { x: 0, z: 0 } } },
    { t: 0.3, easing: 'easeOut', bodyY: 0.04, bones: { head: { z: 0.14 }, rightArm: { x: -0.65, z: -0.62 }, leftArm: { x: -0.65, z: 0.62 }, rightElbow: { x: -0.95 }, leftElbow: { x: -0.95 } } },
    { t: 0.72, easing: 'easeInOut', bodyY: 0.04, bones: { head: { z: 0.14 }, rightArm: { x: -0.65, z: -0.62 }, leftArm: { x: -0.65, z: 0.62 }, rightElbow: { x: -0.95 }, leftElbow: { x: -0.95 } } },
    { t: 1, easing: 'easeInOut', bodyY: 0, bones: { head: { z: 0 }, rightArm: { x: 0, z: 0 }, leftArm: { x: 0, z: 0 }, rightElbow: { x: 0 }, leftElbow: { x: 0 } } },
  ],
};
