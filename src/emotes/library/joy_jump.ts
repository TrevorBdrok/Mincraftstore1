import type { EmoteDefinition } from '../types';

export const EMOTE_JOY_JUMP: EmoteDefinition = {
  id: 'joy_jump',
  label: 'Радость (прыжок)',
  description: 'Короткий радостный прыжок с вскинутыми вверх руками',
  defaultDuration: 1.5,
  expression: 'smile',
  normalized: true,
  keyframes: [
    { t: 0, bodyY: 0, bones: { rightArm: { x: 0 }, leftArm: { x: 0 }, head: { x: 0 } } },
    { t: 0.18, easing: 'easeIn', bodyY: -0.06, bones: { body: { x: 0.12 }, rightArm: { x: 0.35 }, leftArm: { x: 0.35 }, rightLeg: { x: -0.25 }, leftLeg: { x: -0.25 } } },
    { t: 0.5, easing: 'easeOut', bodyY: 0.38, bones: { body: { x: -0.06 }, head: { x: -0.14 }, rightArm: { x: -2.6, z: -0.35 }, leftArm: { x: -2.6, z: 0.35 }, rightLeg: { x: 0.18 }, leftLeg: { x: -0.18 } } },
    { t: 0.82, easing: 'easeIn', bodyY: 0, bones: { body: { x: 0.08 }, rightArm: { x: -1.1, z: -0.2 }, leftArm: { x: -1.1, z: 0.2 }, rightLeg: { x: 0 }, leftLeg: { x: 0 } } },
    { t: 1, easing: 'easeOut', bodyY: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0, z: 0 }, leftArm: { x: 0, z: 0 } } },
  ],
};
