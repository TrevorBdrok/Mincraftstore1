import { lerpAngle, smoothstep, type AnimationDefinition } from './types';

export const walkToAnimation: AnimationDefinition = {
  name: 'walk_to',
  description: 'Идёт к точке (x, z) с взмахами рук и ног',
  defaultDuration: 3.0,
  argsHint: '{"x": 3, "z": 2}',
  apply: (actor, progress, localTime, _duration, args) => {
    const targetX = typeof args?.x === 'number' ? args.x : actor.root.position.x;
    const targetZ = typeof args?.z === 'number' ? args.z : actor.root.position.z;

    const startX = actor.root.position.x;
    const startZ = actor.root.position.z;
    const dx = targetX - startX;
    const dz = targetZ - startZ;
    const dist = Math.hypot(dx, dz);

    const eased = smoothstep(progress);

    // Automatically stand up before walking if seated
    if (actor.isSeated && progress > 0) {
      actor.isSeated = false;
      actor.bodyPivot.position.y = 0;
      actor.rightLegPivot.rotation.x = 0;
      actor.leftLegPivot.rotation.x = 0;
    }

    actor.root.position.x = startX + dx * eased;
    actor.root.position.z = startZ + dz * eased;

    if (dist > 0.02) {
      const targetYaw = Math.atan2(dx, dz);
      actor.root.rotation.y = lerpAngle(actor.root.rotation.y, targetYaw, Math.min(1, progress * 3.5));
    }

    if (progress < 1 && dist > 0.05) {
      actor.isMoving = true;
      const swingSpeed = 7.8;
      const phase = localTime * swingSpeed;
      const amp = Math.sin(progress * Math.PI) * 0.72 + 0.16;
      const swing = Math.sin(phase) * amp;

      actor.rightLegPivot.rotation.x = swing;
      actor.leftLegPivot.rotation.x = -swing;

      // Keep held prop steady while walking
      if (!actor.holdingPropId) {
        actor.rightArmPivot.rotation.x = -swing * 0.85;
      } else {
        actor.rightArmPivot.rotation.x = -0.65;
      }
      actor.leftArmPivot.rotation.x = swing * 0.85;

      // Gentle vertical bob per step
      actor.bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.045;
    } else if (progress >= 1) {
      actor.isMoving = false;
      actor.rightLegPivot.rotation.x = 0;
      actor.leftLegPivot.rotation.x = 0;
      actor.leftArmPivot.rotation.x = 0;
      if (!actor.holdingPropId) {
        actor.rightArmPivot.rotation.x = 0;
      }
      actor.bodyPivot.position.y = 0;
    }
  },
};
