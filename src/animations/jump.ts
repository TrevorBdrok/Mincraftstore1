import * as THREE from 'three';
import { smoothstep, type AnimationDefinition } from './types';

type JumpMode = 'place' | 'forward' | 'backward' | 'left' | 'right' | 'step_up' | 'step_down';

/**
 * Minecraft-style cubic jump animation (in place, directional, or up/down a 0.5m step).
 */
export const jumpAnimation: AnimationDefinition = {
  name: 'jump',
  description: 'Прыжок на месте, вперёд/назад/влево/вправо, на ступеньку или вниз',
  defaultDuration: 0.75,
  argsHint: '{"mode": "place|forward|backward|left|right|step_up|step_down", "distance": 0.9}',
  apply: (actor, progress, _localTime, _duration, args, ctx) => {
    const mode: JumpMode =
      args?.mode === 'forward' ||
      args?.mode === 'backward' ||
      args?.mode === 'left' ||
      args?.mode === 'right' ||
      args?.mode === 'step_up' ||
      args?.mode === 'step_down'
        ? args.mode
        : 'place';

    const dist =
      typeof args?.distance === 'number'
        ? args.distance
        : mode === 'place'
          ? 0
          : mode === 'step_up' || mode === 'step_down'
            ? 1.0
            : 0.85;
    const peakHeight = typeof args?.height === 'number' ? args.height : 0.95;

    const startX = actor.root.position.x;
    const startY = actor.root.position.y;
    const startZ = actor.root.position.z;
    const yaw = actor.root.rotation.y;

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    let dx = 0;
    let dz = 0;
    if (mode === 'forward' || mode === 'step_up' || mode === 'step_down') {
      dx = fwdX * dist;
      dz = fwdZ * dist;
    } else if (mode === 'backward') {
      dx = -fwdX * dist;
      dz = -fwdZ * dist;
    } else if (mode === 'right') {
      dx = rightX * dist;
      dz = rightZ * dist;
    } else if (mode === 'left') {
      dx = -rightX * dist;
      dz = -rightZ * dist;
    }

    const endX = startX + dx;
    const endZ = startZ + dz;
    const endY =
      typeof args?.targetY === 'number'
        ? args.targetY
        : mode === 'step_up'
          ? startY + 0.5
          : mode === 'step_down'
            ? Math.max(0, startY - 0.5)
            : ctx.walkableSurfaceY
              ? ctx.walkableSurfaceY(endX, endZ)
              : startY;

    const t = progress >= 1 ? 1 : smoothstep(progress);
    const baseArcY = THREE.MathUtils.lerp(startY, endY, t);
    const jumpArc = 4 * t * (1 - t) * peakHeight;

    actor.root.position.set(
      THREE.MathUtils.lerp(startX, endX, t),
      progress >= 1 ? endY : baseArcY + jumpArc,
      THREE.MathUtils.lerp(startZ, endZ, t)
    );
    actor.baseFloorY = endY;
    actor.isMoving = false;
    actor.stanceFoot = null;

    if (progress > 0 && progress < 1) {
      const air = Math.sin(t * Math.PI);
      actor.rightLegPivot.rotation.x = -0.35 * air;
      actor.leftLegPivot.rotation.x = 0.28 * air;
      if (!actor.holdingPropId || actor.holdingPropHand === 'left') {
        actor.rightArmPivot.rotation.x = -0.7 * air;
      }
      if (!actor.holdingPropId || actor.holdingPropHand === 'right') {
        actor.leftArmPivot.rotation.x = -0.7 * air;
      }
    } else {
      actor.rightLegPivot.rotation.set(0, 0, 0);
      actor.leftLegPivot.rotation.set(0, 0, 0);
      if (!actor.holdingPropId || actor.holdingPropHand === 'left') {
        actor.rightArmPivot.rotation.set(0, 0, 0);
      }
      if (!actor.holdingPropId || actor.holdingPropHand === 'right') {
        actor.leftArmPivot.rotation.set(0, 0, 0);
      }
    }
  },
};
