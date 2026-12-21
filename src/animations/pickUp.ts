import * as THREE from 'three';
import { smoothstep, type AnimationDefinition } from './types';

export const pickUpAnimation: AnimationDefinition = {
  name: 'pick_up',
  description: 'Берёт предмет со стола в правую руку',
  defaultDuration: 1.2,
  argsHint: '{"item": "mug"}',
  apply: (actor, progress, _localTime, _duration, args, ctx) => {
    const itemId =
      typeof args?.item === 'string'
        ? args.item
        : typeof args?.target === 'string'
          ? args.target
          : 'mug';

    const prop = ctx.props.get(itemId);
    const reachCurve = Math.sin(Math.min(1, progress) * Math.PI);

    // Reach arm forward toward desk
    actor.rightArmPivot.rotation.x = THREE.MathUtils.lerp(-0.55, -1.35, reachCurve);
    actor.rightArmPivot.rotation.z = -0.18 * reachCurve;
    actor.headPivot.rotation.x = 0.24 * reachCurve;

    if (prop && progress >= 0.45) {
      if (prop.mesh.parent !== actor.handSlot) {
        actor.handSlot.add(prop.mesh);
      }
      prop.mesh.position.set(0.02, -0.08, 0.04);
      prop.mesh.rotation.set(Math.PI * 0.48, 0, 0);
      prop.mesh.scale.copy(prop.homeScale);
      actor.holdingPropId = itemId;
    }

    if (progress >= 1) {
      actor.rightArmPivot.rotation.x = -0.78;
      actor.rightArmPivot.rotation.z = -0.08;
      actor.headPivot.rotation.x = 0;
    }
  },
};
