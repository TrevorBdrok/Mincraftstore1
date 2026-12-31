import { gripStore } from '../props/gripStore';
import { ITEM_DEFINITIONS, type PropHand, type PropUseMode } from '../props/itemDefinitions';
import { DEFAULT_ACTING_GAIN, computeActingEnvelope, scaleActing } from './actingCurve';
import { smoothstep, type AnimationDefinition } from './types';

/**
 * Unified data-driven item use animation:
 * - drink: raise mug to face and sip
 * - eat: raise bread to mouth and bite (bread shrinks in cubic slices with each bite!)
 * - swing: sword / greatsword / wrench / staff slash arc
 * - aim: blaster / staff aim straight forward
 * - inspect: bring tablet / item up to examine
 */
export const useAnimation: AnimationDefinition = {
  name: 'use',
  description: 'Использование предмета: drink, eat (хлеб уменьшается), swing, aim, inspect',
  defaultDuration: 1.8,
  argsHint: '{"item": "bread", "mode": "eat|drink|swing|aim|inspect", "hand": "right|left|both"}',
  apply: (actor, progress, localTime, duration, args, ctx) => {
    const itemId =
      typeof args?.item === 'string' ? args.item : actor.holdingPropId ?? 'mug';
    const def = ITEM_DEFINITIONS[itemId];
    const mode: PropUseMode =
      args?.mode === 'drink' ||
      args?.mode === 'eat' ||
      args?.mode === 'swing' ||
      args?.mode === 'aim' ||
      args?.mode === 'inspect'
        ? args.mode
        : def?.uses[0] ?? 'inspect';

    const hand: PropHand =
      args?.hand === 'left' || args?.hand === 'both' || args?.hand === 'right'
        ? args.hand
        : actor.holdingPropId === itemId
          ? actor.holdingPropHand
          : def?.defaultHand ?? 'right';

    const gain =
      typeof args?.acting_gain === 'number'
        ? args.acting_gain
        : ctx.actingGain ?? DEFAULT_ACTING_GAIN;

    const primaryArm = hand === 'left' ? actor.leftArmPivot : actor.rightArmPivot;
    const zSign = hand === 'left' ? -1 : 1;

    const env = computeActingEnvelope(progress, duration, {
      anticipationFrac: 0.12,
      anticipationAmp: 0.12,
      overshootAmp: 0.14,
      holdSec: 0.36,
    });

    if (mode === 'drink') {
      primaryArm.rotation.x = -0.78 + scaleActing((-1.92 + 0.78) * env, Math.min(1.25, gain), 2.55);
      primaryArm.rotation.z = scaleActing(0.26 * zSign * env, gain, 0.75);
      actor.headPivot.rotation.x = scaleActing(-0.24 * env, gain, 0.55);
    } else if (mode === 'eat') {
      // Rhythmic bite motion + shrink bread slice by slice (1 bite per ~0.4s)
      const biteWave = Math.sin(localTime * 11) * 0.09 * Math.max(0, env);
      primaryArm.rotation.x = -0.78 + (-1.88 + 0.78) * Math.max(-0.2, env) + biteWave;
      primaryArm.rotation.z = 0.24 * zSign * Math.max(-0.2, env);
      actor.headPivot.rotation.x = scaleActing(-0.14 * env + biteWave * 0.8, gain, 0.48);

      if (def?.maxBites) {
        const bitesNow = Math.min(def.maxBites, Math.floor(progress * def.maxBites + 0.15));
        actor.breadBites = Math.max(actor.breadBites, bitesNow);
        ctx.setBreadBites(itemId, actor.breadBites);
      }
      if (progress < 0.92 && progress > 0.12) {
        const mouthOpen = Math.floor(localTime / 0.15) % 2 === 0;
        actor.setExpression('talk', mouthOpen);
      } else {
        actor.setExpression('neutral', false);
      }
    } else if (mode === 'swing') {
      // Repeated crisp anticipation -> slash -> hold beat for longer repair/swing actions
      const cycle = duration > 2.2 ? (localTime % 1.45) / 1.45 : progress;
      if (cycle < 0.30) {
        const w = smoothstep(cycle / 0.30);
        primaryArm.rotation.x = -0.78 - scaleActing(1.25 * w, gain, 1.85);
        primaryArm.rotation.z = -scaleActing(0.28 * zSign * w, gain, 0.65);
        actor.bodyPivot.rotation.x = -0.06 * w;
        if (hand === 'both') {
          actor.leftArmPivot.rotation.x = -0.92 - 1.2 * w;
        }
      } else if (cycle < 0.60) {
        const s = smoothstep((cycle - 0.30) / 0.30);
        primaryArm.rotation.x = -2.18 + scaleActing(1.92 * s, gain, 2.35);
        primaryArm.rotation.z = (-0.30 + 0.62 * s) * zSign;
        actor.bodyPivot.rotation.x = -0.06 + 0.18 * s;
        if (hand === 'both') {
          actor.leftArmPivot.rotation.x = -2.12 + 1.85 * s;
        }
      } else if (cycle < 0.78) {
        // Hold follow-through pose briefly for readability
        primaryArm.rotation.x = -0.26;
        primaryArm.rotation.z = 0.32 * zSign;
        actor.bodyPivot.rotation.x = 0.10;
      } else {
        const r = smoothstep((cycle - 0.78) / 0.22);
        primaryArm.rotation.x = -0.26 + (-0.78 + 0.26) * r;
        primaryArm.rotation.z = (0.32 - 0.40 * r) * zSign;
        actor.bodyPivot.rotation.x = 0.10 * (1 - r);
        if (hand === 'both') {
          actor.leftArmPivot.rotation.x = -0.27 + (-0.92 + 0.27) * r;
        }
      }
    } else if (mode === 'aim') {
      primaryArm.rotation.x = -0.78 + (-1.56 + 0.78) * env;
      primaryArm.rotation.z = 0.04 * zSign * env;
      if (hand === 'both') {
        actor.leftArmPivot.rotation.x = -0.92 + (-1.54 + 0.92) * env;
        actor.leftArmPivot.rotation.y = -0.35 * env;
      }
      actor.headPivot.rotation.x = -0.06 * env;
    } else {
      // inspect (e.g. looking at tablet/wrench)
      primaryArm.rotation.x = -0.78 + scaleActing((-1.32 + 0.78) * env, Math.min(1.25, gain), 1.8);
      primaryArm.rotation.z = scaleActing(0.24 * zSign * env, gain, 0.7);
      actor.headPivot.rotation.x = scaleActing(0.24 * env, gain, 0.55);
    }

    if (progress >= 1) {
      actor.headPivot.rotation.x = 0;
      actor.bodyPivot.rotation.x = 0;
      const profile = gripStore.getProfile(
        itemId,
        actor.activeGripProfileName ?? undefined,
        hand
      );
      if (hand === 'right' || hand === 'both') {
        actor.rightArmPivot.rotation.set(
          profile.armPose.right.shoulderX,
          profile.armPose.right.shoulderY,
          profile.armPose.right.shoulderZ
        );
        actor.rightElbowPivot.rotation.set(profile.armPose.right.elbowX, 0, 0);
      }
      if (hand === 'left' || hand === 'both') {
        actor.leftArmPivot.rotation.set(
          profile.armPose.left.shoulderX,
          profile.armPose.left.shoulderY,
          profile.armPose.left.shoulderZ
        );
        actor.leftElbowPivot.rotation.set(profile.armPose.left.elbowX, 0, 0);
      }
    }
  },
};
