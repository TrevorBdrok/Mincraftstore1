import type { EmoteDefinition } from '../types';

export const EMOTE_BECKON: EmoteDefinition = {
  id: 'beckon',
  label: 'Приглашение жестом',
  description: 'Манит правой рукой к себе («иди сюда / за мной»)',
  defaultDuration: 1.8,
  expression: 'smile',
  normalized: true,
  keyframes: [
    { t: 0, bones: { rightArm: { x: 0 }, rightElbow: { x: 0 } } },
    { t: 0.25, easing: 'easeOut', bones: { rightArm: { x: -1.35, z: -0.1 }, rightElbow: { x: -0.25 } } },
    { t: 0.48, easing: 'easeInOut', bones: { rightArm: { x: -1.35, z: -0.1 }, rightElbow: { x: -1.15 } } },
    { t: 0.7, easing: 'easeInOut', bones: { rightArm: { x: -1.35, z: -0.1 }, rightElbow: { x: -0.25 } } },
    { t: 0.88, easing: 'easeInOut', bones: { rightArm: { x: -1.2, z: -0.1 }, rightElbow: { x: -0.95 } } },
    { t: 1, easing: 'easeInOut', bones: { rightArm: { x: 0, z: 0 }, rightElbow: { x: 0 } } },
  ],
};
