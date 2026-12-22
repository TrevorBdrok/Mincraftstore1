import type { EmoteDefinition } from '../types';

export const EMOTE_FEAR_TREMBLE: EmoteDefinition = {
  id: 'fear_tremble',
  label: 'Страх (дрожь)',
  description: 'Сжимается, поднимает защитные руки и мелко дрожит',
  defaultDuration: 2.0,
  loop: true,
  expression: 'scared',
  normalized: true,
  keyframes: [
    { t: 0, bodyY: -0.04, bones: { body: { x: 0.12, z: -0.04 }, head: { x: 0.1, y: -0.08 }, rightArm: { x: -1.15, z: 0.3 }, leftArm: { x: -1.15, z: -0.3 }, rightElbow: { x: -1.2 }, leftElbow: { x: -1.2 } } },
    { t: 0.25, bodyY: -0.05, bones: { body: { x: 0.14, z: 0.04 }, head: { x: 0.12, y: 0.08 }, rightArm: { x: -1.2, z: 0.34 }, leftArm: { x: -1.2, z: -0.34 }, rightElbow: { x: -1.25 }, leftElbow: { x: -1.25 } } },
    { t: 0.5, bodyY: -0.04, bones: { body: { x: 0.12, z: -0.04 }, head: { x: 0.1, y: -0.07 }, rightArm: { x: -1.15, z: 0.3 }, leftArm: { x: -1.15, z: -0.3 }, rightElbow: { x: -1.2 }, leftElbow: { x: -1.2 } } },
    { t: 0.75, bodyY: -0.05, bones: { body: { x: 0.14, z: 0.04 }, head: { x: 0.12, y: 0.07 }, rightArm: { x: -1.2, z: 0.34 }, leftArm: { x: -1.2, z: -0.34 }, rightElbow: { x: -1.25 }, leftElbow: { x: -1.25 } } },
    { t: 1, bodyY: -0.04, bones: { body: { x: 0.12, z: 0 }, head: { x: 0.1, y: 0 }, rightArm: { x: -1.15, z: 0.3 }, leftArm: { x: -1.15, z: -0.3 }, rightElbow: { x: -1.2 }, leftElbow: { x: -1.2 } } },
  ],
};
