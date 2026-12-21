import { smoothstep, type AnimationDefinition } from './types';

export const drinkAnimation: AnimationDefinition = {
  name: 'drink',
  description: 'Подносит кружку ко рту и делает глоток',
  defaultDuration: 2.6,
  apply: (actor, progress) => {
    // Smooth raise -> hold/sip -> lower envelope
    let envelope = 0;
    if (progress < 0.3) {
      envelope = smoothstep(progress / 0.3);
    } else if (progress < 0.72) {
      envelope = 1;
    } else {
      envelope = 1 - smoothstep((progress - 0.72) / 0.28);
    }

    const baseArmX = actor.holdingPropId ? -0.78 : -0.45;
    actor.rightArmPivot.rotation.x = baseArmX + (-1.95 - baseArmX) * envelope;
    actor.rightArmPivot.rotation.z = 0.28 * envelope;
    actor.headPivot.rotation.x = -0.26 * envelope;

    // Slight gentle sip wobble during hold phase
    if (progress >= 0.3 && progress <= 0.72) {
      const sipWave = Math.sin(((progress - 0.3) / 0.42) * Math.PI * 2) * 0.06;
      actor.headPivot.rotation.x += sipWave;
      actor.rightArmPivot.rotation.x += sipWave;
    }

    if (progress >= 1) {
      actor.rightArmPivot.rotation.x = baseArmX;
      actor.rightArmPivot.rotation.z = actor.holdingPropId ? -0.08 : 0;
    }
  },
};
