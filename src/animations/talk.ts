import type { AnimationDefinition } from './types';

export const talkAnimation: AnimationDefinition = {
  name: 'talk',
  description: 'Речь: рот открывается/закрывается каждые ~0.15 с, кивки головы и жест рукой',
  defaultDuration: 3.5,
  apply: (actor, progress, localTime) => {
    if (progress <= 0 || progress >= 1) {
      // Return to neutral or keep previous smile if ended
      if (actor.activeExpression === 'talk') {
        actor.setExpression('neutral', false);
      }
      return;
    }

    // Alternate mouth open/closed roughly every 0.15s with natural brief sentence pause
    const beatIndex = Math.floor(localTime / 0.15);
    const pauseWindow = Math.sin(localTime * 1.9) < -0.78;
    const isMouthOpen = !pauseWindow && beatIndex % 2 === 0;
    actor.setExpression('talk', isMouthOpen);

    // Expressive head nods & small side turns while speaking
    actor.headPivot.rotation.x += Math.sin(localTime * 3.8) * 0.06;
    actor.headPivot.rotation.y += Math.sin(localTime * 2.1) * 0.085;

    // Expressive left hand gesture (keeps right hand free for mug)
    actor.leftArmPivot.rotation.x += -0.3 - Math.sin(localTime * 3.0) * 0.16;
    actor.leftArmPivot.rotation.z = 0.14 + Math.cos(localTime * 2.4) * 0.05;
  },
};
