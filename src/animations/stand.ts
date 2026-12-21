import { smoothstep, type AnimationDefinition } from './types';

export const standAnimation: AnimationDefinition = {
  name: 'stand',
  description: 'Встаёт со стула',
  defaultDuration: 1.0,
  apply: (actor, progress) => {
    const t = smoothstep(progress);
    const inv = 1 - t;

    // Transition smoothly out of seated pose
    actor.bodyPivot.position.y = -0.055 * inv;
    actor.bodyPivot.rotation.x = Math.sin(progress * Math.PI) * 0.14;

    actor.rightLegPivot.rotation.x = (-Math.PI / 2 + 0.08) * inv;
    actor.leftLegPivot.rotation.x = (-Math.PI / 2 + 0.08) * inv;
    actor.rightLegPivot.rotation.z = -0.08 * inv;
    actor.leftLegPivot.rotation.z = 0.08 * inv;

    if (!actor.holdingPropId) {
      actor.rightArmPivot.rotation.x = -0.45 * inv;
    }
    actor.leftArmPivot.rotation.x = -0.45 * inv;

    if (progress >= 0.5) {
      actor.isSeated = false;
    }
    if (progress >= 1) {
      actor.bodyPivot.position.y = 0;
      actor.bodyPivot.rotation.x = 0;
      actor.rightLegPivot.rotation.set(0, 0, 0);
      actor.leftLegPivot.rotation.set(0, 0, 0);
    }
  },
};
