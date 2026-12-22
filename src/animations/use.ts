import { gripStore } from '../props/gripStore';
import { ITEM_DEFINITIONS, type PropHand, type PropUseMode } from '../props/itemDefinitions';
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
  apply: (actor, progress, localTime, _duration, args, ctx) => {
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

    const primaryArm = hand === 'left' ? actor.leftArmPivot : actor.rightArmPivot;
    const zSign = hand === 'left' ? -1 : 1;

    const env =
      progress < 0.25
        ? smoothstep(progress / 0.25)
        : progress > 0.78
          ? smoothstep((1 - progress) / 0.22)
          : 1;

    if (mode === 'drink') {
      primaryArm.rotation.x = -0.78 + (-1.92 + 0.78) * env;
      primaryArm.rotation.z = 0.26 * zSign * env;
      actor.headPivot.rotation.x = -0.24 * env;
    } else if (mode === 'eat') {
      // Rhythmic bite motion + shrink bread slice by slice (1 bite per ~0.4s)
      const biteWave = Math.sin(localTime * 11) * 0.08 * env;
      primaryArm.rotation.x = -0.78 + (-1.88 + 0.78) * env + biteWave;
      primaryArm.rotation.z = 0.24 * zSign * env;
      actor.headPivot.rotation.x = -0.14 * env + biteWave * 0.8;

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
      // Fast windup -> crisp Minecraft slash -> return
      if (progress < 0.3) {
        const w = smoothstep(progress / 0.3);
        primaryArm.rotation.x = -0.78 - 1.35 * w;
        primaryArm.rotation.z = -0.25 * zSign * w;
        if (hand === 'both') {
          actor.leftArmPivot.rotation.x = -0.92 - 1.2 * w;
        }
      } else if (progress < 0.62) {
        const s = smoothstep((progress - 0.3) / 0.32);
        primaryArm.rotation.x = -2.13 + 1.85 * s;
        primaryArm.rotation.z = (-0.25 + 0.55 * s) * zSign;
        if (hand === 'both') {
          actor.leftArmPivot.rotation.x = -2.12 + 1.85 * s;
        }
      } else {
        const r = smoothstep((progress - 0.62) / 0.38);
        primaryArm.rotation.x = -0.28 + (-0.78 + 0.28) * r;
        primaryArm.rotation.z = (0.3 - 0.38 * r) * zSign;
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
      primaryArm.rotation.x = -0.78 + (-1.28 + 0.78) * env;
      primaryArm.rotation.z = 0.22 * zSign * env;
      actor.headPivot.rotation.x = 0.22 * env;
    }

    if (progress >= 1) {
      actor.headPivot.rotation.x = 0;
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
