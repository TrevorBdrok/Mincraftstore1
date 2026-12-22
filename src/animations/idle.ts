import type { AnimationDefinition } from './types';

export const idleAnimation: AnimationDefinition = {
  name: 'idle',
  description: 'Спокойное стояние с едва заметным дыханием',
  defaultDuration: 2.0,
  apply: (actor, progress, localTime, _duration, _args, ctx) => {
    const t = ctx.elapsedTime + localTime * 0.04;
    const breath = Math.sin(t * 2.0);

    // Subtle chest/torso breathing motion
    actor.bodyPivot.position.y += breath * 0.009;
    if (progress < 1) {
      actor.headPivot.rotation.x += breath * 0.022;
      if (!actor.holdingPropId) {
        actor.rightArmPivot.rotation.z = -0.04 - breath * 0.018;
      }
      actor.leftArmPivot.rotation.z = 0.04 + breath * 0.018;
    }
  },
};
