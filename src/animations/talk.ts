import type { AnimationDefinition } from './types';

export const talkAnimation: AnimationDefinition = {
  name: 'talk',
  description: 'Речь: движение рта с паузами, кивки головы и жест рукой',
  defaultDuration: 3.5,
  apply: (actor, progress, localTime) => {
    if (progress >= 1 || progress <= 0) {
      actor.mouthMesh.visible = false;
      actor.mouthMesh.scale.y = 0.05;
      return;
    }

    // Natural syllable cadence with brief speech pauses
    const phraseEnvelope = Math.max(0, Math.sin(localTime * 1.45) + 0.55);
    const syllable = Math.abs(Math.sin(localTime * 13.5)) * (0.45 + 0.55 * Math.sin(localTime * 5.2));
    const open = phraseEnvelope > 0.25 ? Math.min(1, syllable * 1.25) : 0;

    actor.mouthMesh.visible = open > 0.14;
    actor.mouthMesh.scale.y = Math.max(0.08, open);

    // Subtle expressive head nods and turns while speaking
    actor.headPivot.rotation.x += Math.sin(localTime * 3.8) * 0.065;
    actor.headPivot.rotation.y += Math.sin(localTime * 2.1) * 0.09;

    // Expressive left hand gesture (keeps right hand free for mug)
    actor.leftArmPivot.rotation.x += -0.32 - Math.sin(localTime * 3.1) * 0.18;
    actor.leftArmPivot.rotation.z = 0.14 + Math.cos(localTime * 2.4) * 0.06;
  },
};
