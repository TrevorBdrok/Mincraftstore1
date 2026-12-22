import * as THREE from 'three';
import { smoothstep, type AnimationDefinition } from './types';

/**
 * Turns the actor in place by a signed angle in degrees (45, 90, 135, 180, 270, 360, positive or negative).
 */
export const turnAnimation: AnimationDefinition = {
  name: 'turn',
  description: 'Поворот на месте на заданный угол (45/90/135/180/270/360°) в любую сторону',
  defaultDuration: 0.9,
  argsHint: '{"angle": 90}',
  apply: (actor, progress, _localTime, _duration, args) => {
    const angleDeg = typeof args?.angle === 'number' ? args.angle : 90;
    const startYaw = actor.root.rotation.y;
    const t = progress >= 1 ? 1 : smoothstep(progress);

    actor.root.rotation.y = startYaw + THREE.MathUtils.degToRad(angleDeg) * t;
    actor.isMoving = false;
    actor.stanceFoot = null;

    // Subtle stepping weight shift while turning in place
    if (progress > 0 && progress < 1) {
      const w = Math.sin(t * Math.PI * 2) * 0.16;
      actor.rightLegPivot.rotation.x = w;
      actor.leftLegPivot.rotation.x = -w;
    } else {
      actor.rightLegPivot.rotation.x = 0;
      actor.leftLegPivot.rotation.x = 0;
    }
  },
};
