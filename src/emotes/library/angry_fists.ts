import type { EmoteDefinition } from '../types';

export const EMOTE_ANGRY_FISTS: EmoteDefinition = {
  id: 'angry_fists',
  label: 'Злость (кулаки)',
  description: 'Сжимает кулаки, наклоняется вперёд и резко трясёт плечами',
  defaultDuration: 1.9,
  expression: 'angry',
  normalized: true,
  keyframes: [
    { t: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0 }, leftArm: { x: 0 } } },
    { t: 0.22, easing: 'easeOut', bodyY: -0.03, bones: { body: { x: 0.16 }, head: { x: -0.1 }, rightArm: { x: -0.65, z: -0.28 }, leftArm: { x: -0.65, z: 0.28 }, rightElbow: { x: -1.1 }, leftElbow: { x: -1.1 } } },
    { t: 0.45, easing: 'easeInOut', bodyY: -0.04, bones: { body: { x: 0.2, z: -0.04 }, head: { x: -0.08 }, rightArm: { x: -0.85, z: -0.35 }, leftArm: { x: -0.85, z: 0.35 }, rightElbow: { x: -1.25 }, leftElbow: { x: -1.25 } } },
    { t: 0.68, easing: 'easeInOut', bodyY: -0.04, bones: { body: { x: 0.2, z: 0.04 }, head: { x: -0.08 }, rightArm: { x: -0.75, z: -0.3 }, leftArm: { x: -0.75, z: 0.3 }, rightElbow: { x: -1.15 }, leftElbow: { x: -1.15 } } },
    { t: 1, easing: 'easeInOut', bodyY: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0, z: 0 }, leftArm: { x: 0, z: 0 }, rightElbow: { x: 0 }, leftElbow: { x: 0 } } },
  ],
};
