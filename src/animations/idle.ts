import type { AnimationDefinition } from './types';

export const idleAnimation: AnimationDefinition = {
  name: 'idle',
  description: 'Спокойное стояние / дыхание и редкое моргание',
  defaultDuration: 2.0,
  apply: (actor, progress, localTime, _duration, _args, ctx) => {
    const t = ctx.elapsedTime + localTime * 0.05;
    const breath = Math.sin(t * 2.1);

    // Subtle breathing motion on torso/arms
    actor.bodyPivot.position.y += breath * 0.008;
    if (progress < 1) {
      actor.headPivot.rotation.x += breath * 0.025;
      actor.rightArmPivot.rotation.z = -0.04 - breath * 0.02;
      actor.leftArmPivot.rotation.z = 0.04 + breath * 0.02;
    }

    // Periodic gentle blink
    const blinkCycle = t % 4.3;
    const isBlinking = blinkCycle > 4.16 && blinkCycle < 4.28;
    actor.leftEyeBlink.visible = isBlinking;
    actor.rightEyeBlink.visible = isBlinking;
  },
};
