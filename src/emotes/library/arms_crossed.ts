import type { EmoteDefinition } from '../types';

export const EMOTE_ARMS_CROSSED: EmoteDefinition = {
  id: 'arms_crossed',
  label: 'Скрещённые руки',
  description: 'Складывает руки на груди в настороженной или строгой позе',
  defaultDuration: 2.6,
  expression: 'neutral',
  normalized: true,
  keyframes: [
    { t: 0, bones: { rightArm: { x: 0 }, leftArm: { x: 0 } } },
    { t: 0.22, easing: 'easeOut', bones: { rightArm: { x: -0.95, y: 0.48, z: 0.28 }, leftArm: { x: -0.95, y: -0.48, z: -0.28 }, rightElbow: { x: -1.05 }, leftElbow: { x: -1.05 } } },
    { t: 0.82, easing: 'easeInOut', bones: { rightArm: { x: -0.95, y: 0.48, z: 0.28 }, leftArm: { x: -0.95, y: -0.48, z: -0.28 }, rightElbow: { x: -1.05 }, leftElbow: { x: -1.05 } } },
    { t: 1, easing: 'easeInOut', bones: { rightArm: { x: 0, y: 0, z: 0 }, leftArm: { x: 0, y: 0, z: 0 }, rightElbow: { x: 0 }, leftElbow: { x: 0 } } },
  ],
};
