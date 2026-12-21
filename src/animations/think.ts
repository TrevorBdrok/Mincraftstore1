import { smoothstep, type AnimationDefinition } from './types';

export const thinkAnimation: AnimationDefinition = {
  name: 'think',
  description: 'Задумчивый наклон головы и рука у подбородка',
  defaultDuration: 2.5,
  apply: (actor, progress, localTime) => {
    let env = 1;
    if (progress < 0.2) env = smoothstep(progress / 0.2);
    else if (progress > 0.85) env = 1 - smoothstep((progress - 0.85) / 0.15);

    const drift = Math.sin(localTime * 1.6) * 0.04;

    actor.headPivot.rotation.z = (0.24 + drift) * env;
    actor.headPivot.rotation.x += (0.14 + drift * 0.5) * env;
    actor.headPivot.rotation.y += (-0.15) * env;

    // Bring left hand up near chin
    actor.leftArmPivot.rotation.x = -1.48 * env;
    actor.leftArmPivot.rotation.z = -0.34 * env;

    if (progress >= 1) {
      actor.headPivot.rotation.z = 0;
      actor.leftArmPivot.rotation.z = 0;
      actor.leftArmPivot.rotation.x = actor.isSeated ? -0.45 : 0;
    }
  },
};
