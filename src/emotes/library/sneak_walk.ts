import type { EmoteDefinition } from '../types';

export const EMOTE_SNEAK_WALK: EmoteDefinition = {
  id: 'sneak_walk',
  label: 'Крадущаяся ходьба',
  description: 'Приседает корпусом, осторожно оглядывается и тихо переступает',
  defaultDuration: 2.2,
  loop: true,
  expression: 'shy',
  normalized: true,
  keyframes: [
    { t: 0, bodyY: -0.14, bones: { body: { x: 0.34 }, head: { x: -0.26, y: -0.22 }, rightArm: { x: -0.55, z: -0.12 }, leftArm: { x: -0.4, z: 0.12 }, rightLeg: { x: 0.28 }, leftLeg: { x: -0.28 } } },
    { t: 0.5, easing: 'easeInOut', bodyY: -0.16, bones: { body: { x: 0.36 }, head: { x: -0.24, y: 0.22 }, rightArm: { x: -0.4, z: -0.12 }, leftArm: { x: -0.55, z: 0.12 }, rightLeg: { x: -0.28 }, leftLeg: { x: 0.28 } } },
    { t: 1, easing: 'easeInOut', bodyY: -0.14, bones: { body: { x: 0.34 }, head: { x: -0.26, y: -0.22 }, rightArm: { x: -0.55, z: -0.12 }, leftArm: { x: -0.4, z: 0.12 }, rightLeg: { x: 0.28 }, leftLeg: { x: -0.28 } } },
  ],
};
