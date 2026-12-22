import { smoothstep, type AnimationDefinition } from './types';

type GestureType = 'nod' | 'shake_head' | 'point' | 'wave' | 'shrug';

/**
 * Character gestures for T9: nod, shake_head, point, wave, shrug.
 */
export const gestureAnimation: AnimationDefinition = {
  name: 'gesture',
  description: 'Жесты: кивок, отрицание, указание рукой, взмах, пожатие плечами',
  defaultDuration: 1.8,
  argsHint: '{"type": "nod|shake_head|point|wave|shrug"}',
  apply: (actor, progress, localTime, _duration, args) => {
    const type: GestureType =
      args?.type === 'shake_head' ||
      args?.type === 'point' ||
      args?.type === 'wave' ||
      args?.type === 'shrug'
        ? args.type
        : 'nod';

    const env =
      progress < 0.2
        ? smoothstep(progress / 0.2)
        : progress > 0.8
          ? smoothstep((1 - progress) / 0.2)
          : 1;

    if (type === 'nod') {
      actor.headPivot.rotation.x = Math.sin(localTime * 7.0) * 0.28 * env;
      actor.headPivot.rotation.y = 0;
    } else if (type === 'shake_head') {
      actor.headPivot.rotation.y = Math.sin(localTime * 8.0) * 0.38 * env;
      actor.headPivot.rotation.x = 0;
    } else if (type === 'point') {
      actor.rightArmPivot.rotation.x = -1.52 * env;
      actor.rightArmPivot.rotation.z = -0.06 * env;
      actor.headPivot.rotation.x = -0.08 * env;
    } else if (type === 'wave') {
      actor.rightArmPivot.rotation.x = -2.55 * env;
      actor.rightArmPivot.rotation.z = (-0.35 + Math.sin(localTime * 11) * 0.32) * env;
      actor.headPivot.rotation.z = Math.sin(localTime * 4) * 0.06 * env;
    } else if (type === 'shrug') {
      actor.rightArmPivot.rotation.x = -0.55 * env;
      actor.rightArmPivot.rotation.z = -0.45 * env;
      actor.leftArmPivot.rotation.x = -0.55 * env;
      actor.leftArmPivot.rotation.z = 0.45 * env;
      actor.headPivot.rotation.z = 0.14 * env;
      actor.headPivot.rotation.x = -0.08 * env;
    }

    if (progress >= 1) {
      actor.headPivot.rotation.set(0, 0, 0);
      if (!actor.holdingPropId || actor.holdingPropHand === 'left') {
        actor.rightArmPivot.rotation.set(0, 0, 0);
      }
      if (!actor.holdingPropId || actor.holdingPropHand === 'right') {
        actor.leftArmPivot.rotation.set(0, 0, 0);
      }
    }
  },
};
