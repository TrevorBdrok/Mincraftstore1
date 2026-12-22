import type { EmoteDefinition } from '../types';

export const EMOTE_FACEPALM: EmoteDefinition = {
  id: 'facepalm',
  label: 'Facepalm',
  description: 'Прикрывает лицо ладонью с обречённым наклоном головы',
  defaultDuration: 2.0,
  expression: 'sad',
  normalized: true,
  keyframes: [
    { t: 0, bones: { head: { x: 0 }, rightArm: { x: 0, z: 0 }, rightElbow: { x: 0 } } },
    { t: 0.28, easing: 'easeOut', bones: { head: { x: 0.34 }, rightArm: { x: -1.78, z: 0.22 }, rightElbow: { x: -1.22 } } },
    { t: 0.72, easing: 'easeInOut', bones: { head: { x: 0.4, z: -0.08 }, rightArm: { x: -1.78, z: 0.22 }, rightElbow: { x: -1.26 } } },
    { t: 1, easing: 'easeInOut', bones: { head: { x: 0 }, rightArm: { x: 0, z: 0 }, rightElbow: { x: 0 } } },
  ],
};
