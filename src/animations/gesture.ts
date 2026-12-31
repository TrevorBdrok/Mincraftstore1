import {
  DEFAULT_ACTING_GAIN,
  computeActingEnvelope,
  sampleDoubleTake,
  scaleActing,
} from './actingCurve';
import type { AnimationDefinition } from './types';

type GestureType = 'nod' | 'shake_head' | 'point' | 'wave' | 'shrug' | 'double_take';

/**
 * Character gestures with acting_gain (default 1.3), anticipation, overshoot,
 * readable 0.3–0.5s pose hold, and double_take reaction.
 */
export const gestureAnimation: AnimationDefinition = {
  name: 'gesture',
  description: 'Жесты: кивок, отрицание, указание рукой, взмах, пожатие плечами, двойной взгляд (double_take)',
  defaultDuration: 1.8,
  argsHint: '{"type": "nod|shake_head|point|wave|shrug|double_take"}',
  apply: (actor, progress, localTime, duration, args, ctx) => {
    const type: GestureType =
      args?.type === 'shake_head' ||
      args?.type === 'point' ||
      args?.type === 'wave' ||
      args?.type === 'shrug' ||
      args?.type === 'double_take'
        ? args.type
        : 'nod';

    const gain =
      typeof args?.acting_gain === 'number'
        ? args.acting_gain
        : ctx.actingGain ?? DEFAULT_ACTING_GAIN;

    const env = computeActingEnvelope(progress, duration, {
      anticipationFrac: 0.12,
      anticipationAmp: 0.14,
      overshootAmp: 0.16,
      holdSec: 0.4,
    });

    if (type === 'double_take') {
      const dt = sampleDoubleTake(progress);
      actor.headPivot.rotation.y = scaleActing(dt.headYaw * 0.62, gain, 1.15);
      actor.headPivot.rotation.x = scaleActing(dt.headPitch, gain, 0.55);
      actor.bodyPivot.rotation.x = scaleActing(-dt.recoil * 0.12, gain, 0.35);
      actor.rightArmPivot.rotation.x = scaleActing(-dt.recoil * 0.38, gain, 1.4);
      actor.leftArmPivot.rotation.x = scaleActing(-dt.recoil * 0.34, gain, 1.4);
      if (progress >= 0.44 && progress < 0.88) {
        actor.setExpression('surprised', false);
      }
    } else if (type === 'nod') {
      actor.headPivot.rotation.x = scaleActing(Math.sin(localTime * 7.0) * 0.28 * env, gain, 0.65);
      actor.headPivot.rotation.y = 0;
    } else if (type === 'shake_head') {
      actor.headPivot.rotation.y = scaleActing(Math.sin(localTime * 8.0) * 0.36 * env, gain, 0.85);
      actor.headPivot.rotation.x = 0;
    } else if (type === 'point') {
      actor.rightArmPivot.rotation.x = scaleActing(-1.52 * env, gain, 2.2);
      actor.rightArmPivot.rotation.z = scaleActing(-0.08 * env, gain, 0.5);
      actor.headPivot.rotation.x = scaleActing(-0.08 * env, gain, 0.35);
      actor.bodyPivot.rotation.x = scaleActing(0.06 * env, gain, 0.22);
    } else if (type === 'wave') {
      actor.rightArmPivot.rotation.x = scaleActing(-2.35 * env, gain, 2.85);
      actor.rightArmPivot.rotation.z = scaleActing((-0.32 + Math.sin(localTime * 11) * 0.34) * env, gain, 1.15);
      actor.headPivot.rotation.z = scaleActing(Math.sin(localTime * 4) * 0.08 * env, gain, 0.25);
    } else if (type === 'shrug') {
      actor.rightArmPivot.rotation.x = scaleActing(-0.58 * env, gain, 1.25);
      actor.rightArmPivot.rotation.z = scaleActing(-0.46 * env, gain, 1.05);
      actor.leftArmPivot.rotation.x = scaleActing(-0.58 * env, gain, 1.25);
      actor.leftArmPivot.rotation.z = scaleActing(0.46 * env, gain, 1.05);
      actor.headPivot.rotation.z = scaleActing(0.15 * env, gain, 0.38);
      actor.headPivot.rotation.x = scaleActing(-0.08 * env, gain, 0.32);
    }

    if (progress >= 1) {
      actor.headPivot.rotation.set(0, 0, 0);
      actor.bodyPivot.rotation.x = 0;
      if (!actor.holdingPropId || actor.holdingPropHand === 'left') {
        actor.rightArmPivot.rotation.set(0, 0, 0);
      }
      if (!actor.holdingPropId || actor.holdingPropHand === 'right') {
        actor.leftArmPivot.rotation.set(0, 0, 0);
      }
    }
  },
};
