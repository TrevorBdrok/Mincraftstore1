import { lerpAngle, smoothstep, type AnimationDefinition } from './types';

export const sitAnimation: AnimationDefinition = {
  name: 'sit',
  description: 'Садится на стул',
  defaultDuration: 1.2,
  apply: (actor, progress, _localTime, _duration, _args, ctx) => {
    const t = smoothstep(progress);
    const chair = ctx.chairTarget;

    // Move smoothly onto the chair seat center and turn to face the desk
    actor.root.position.x = actor.root.position.x + (chair.x - actor.root.position.x) * t;
    actor.root.position.z = actor.root.position.z + (chair.z - actor.root.position.z) * t;
    actor.root.rotation.y = lerpAngle(actor.root.rotation.y, chair.facingRotationY, t);

    // Lower torso so thighs rest cleanly on chair cushion (seatY = 0.50)
    // Hip pivot is at 12 * PX = 0.675, thigh half-depth = 2 * PX = 0.1125 -> offset = seatY + 0.1125 - 0.675 = -0.0625
    const seatDrop = -0.055;
    actor.bodyPivot.position.y = seatDrop * t;

    // Slight forward lean while lowering, then upright
    actor.bodyPivot.rotation.x = Math.sin(progress * Math.PI) * 0.16;

    // Legs bent forward horizontally (-90 deg)
    actor.rightLegPivot.rotation.x = (-Math.PI / 2 + 0.08) * t;
    actor.leftLegPivot.rotation.x = (-Math.PI / 2 + 0.08) * t;
    actor.rightLegPivot.rotation.z = -0.08 * t;
    actor.leftLegPivot.rotation.z = 0.08 * t;

    // Resting arms forward over lap/desk unless holding a prop
    if (!actor.holdingPropId) {
      actor.rightArmPivot.rotation.x = -0.45 * t;
    }
    actor.leftArmPivot.rotation.x = -0.45 * t;

    actor.isSeated = progress >= 0.5;
  },
};
