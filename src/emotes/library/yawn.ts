import type { EmoteDefinition } from '../types';

export const EMOTE_YAWN: EmoteDefinition = {
  id: 'yawn',
  label: 'Зевок',
  description: 'Откидывает голову, прикрывает рот рукой и устало опускает плечи',
  defaultDuration: 2.4,
  expression: 'sleepy',
  normalized: true,
  keyframes: [
    { t: 0, bones: { head: { x: 0 }, rightArm: { x: 0, z: 0 }, rightElbow: { x: 0 }, leftArm: { x: 0 } } },
    { t: 0.3, easing: 'easeOut', bodyY: 0.03, bones: { head: { x: -0.22 }, rightArm: { x: -1.45, z: 0.25 }, rightElbow: { x: -1.1 }, leftArm: { x: -0.15, z: 0.1 } } },
    { t: 0.65, easing: 'easeInOut', bodyY: 0.04, bones: { head: { x: -0.28 }, rightArm: { x: -1.5, z: 0.28 }, rightElbow: { x: -1.18 }, leftArm: { x: -0.12, z: 0.12 } } },
    { t: 1, easing: 'easeInOut', bodyY: 0, bones: { head: { x: 0.05 }, rightArm: { x: 0, z: 0 }, rightElbow: { x: 0 }, leftArm: { x: 0 } } },
  ],
};
