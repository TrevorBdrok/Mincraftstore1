import * as THREE from 'three';
import { smoothstep, type AnimationDefinition } from './types';

const _headWorld = new THREE.Vector3();

export const lookAtAnimation: AnimationDefinition = {
  name: 'look_at',
  description: 'Поворачивает голову на цель (объект, актёр или x/y/z)',
  defaultDuration: 1.4,
  argsHint: '{"target": "window"}',
  apply: (actor, progress, _localTime, _duration, args, ctx) => {
    const targetVec = ctx.resolveTarget(args?.target ?? args);
    if (!targetVec) return;

    const t = smoothstep(Math.min(1, progress * 1.4));

    actor.headPivot.getWorldPosition(_headWorld);
    const dx = targetVec.x - _headWorld.x;
    const dy = targetVec.y - _headWorld.y;
    const dz = targetVec.z - _headWorld.z;

    const worldYaw = Math.atan2(dx, dz);
    let relYaw = worldYaw - actor.root.rotation.y;
    while (relYaw > Math.PI) relYaw -= Math.PI * 2;
    while (relYaw < -Math.PI) relYaw += Math.PI * 2;

    const clampedYaw = THREE.MathUtils.clamp(relYaw, -1.15, 1.15);
    const horizDist = Math.max(0.2, Math.hypot(dx, dz));
    const targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horizDist), -0.55, 0.55);

    actor.headPivot.rotation.y = THREE.MathUtils.lerp(actor.headPivot.rotation.y, clampedYaw, t);
    actor.headPivot.rotation.x = THREE.MathUtils.lerp(actor.headPivot.rotation.x, targetPitch, t);
  },
};
