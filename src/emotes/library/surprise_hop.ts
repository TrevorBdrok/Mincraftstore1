import type { EmoteDefinition } from '../types';

export const EMOTE_SURPRISE_HOP: EmoteDefinition = {
  id: 'surprise_hop',
  label: 'Удивление (отскок)',
  description: 'Резкий отскок назад с поднятыми ладонями и головой',
  defaultDuration: 1.4,
  expression: 'surprised',
  normalized: true,
  keyframes: [
    { t: 0, bodyY: 0, bodyZ: 0, bones: { body: { x: 0 }, rightArm: { x: 0 }, leftArm: { x: 0 } } },
    { t: 0.22, easing: 'easeOut', bodyY: 0.18, bodyZ: -0.22, bones: { body: { x: -0.14 }, head: { x: -0.18 }, rightArm: { x: -1.65, z: -0.45 }, leftArm: { x: -1.65, z: 0.45 }, rightElbow: { x: -0.6 }, leftElbow: { x: -0.6 } } },
    { t: 0.55, easing: 'easeInOut', bodyY: 0, bodyZ: -0.24, bones: { body: { x: -0.06 }, head: { x: -0.08 }, rightArm: { x: -1.4, z: -0.35 }, leftArm: { x: -1.4, z: 0.35 }, rightElbow: { x: -0.5 }, leftElbow: { x: -0.5 } } },
    { t: 1, easing: 'easeInOut', bodyY: 0, bodyZ: 0, bones: { body: { x: 0 }, head: { x: 0 }, rightArm: { x: 0, z: 0 }, leftArm: { x: 0, z: 0 }, rightElbow: { x: 0 }, leftElbow: { x: 0 } } },
  ],
};
