import { ACTOR_LEG_LENGTH } from '../actors/createMinecraftActor';
import type { AnimationDefinition } from './types';

/**
 * Game-style Minecraft stand: instant teleport to the seat's defined exitPosition
 * (guaranteed clear block in front of chair/bed, never inside furniture).
 */
export const standAnimation: AnimationDefinition = {
  name: 'stand',
  description: 'Мгновенно переносит персонажа в безопасную точку выхода перед стулом',
  defaultDuration: 0.45,
  argsHint: '{"seat": "chair"}',
  apply: (actor, progress, localTime, _duration, args, ctx) => {
    const seatId = typeof args?.seat === 'string' ? args.seat : 'chair';
    const seat = ctx.seats[seatId] ?? Object.values(ctx.seats)[0] ?? {
      id: 'chair',
      label: 'Стул',
      seatPosition: { x: ctx.chairTarget.x, y: ctx.chairTarget.seatY, z: ctx.chairTarget.z },
      seatRotationY: ctx.chairTarget.facingRotationY,
      exitPosition: { x: ctx.chairTarget.x, y: 0, z: ctx.chairTarget.z + 0.9 },
      exitRotationY: ctx.chairTarget.facingRotationY,
    };

    actor.root.position.set(seat.exitPosition.x, seat.exitPosition.y, seat.exitPosition.z);
    actor.root.rotation.set(0, seat.exitRotationY, 0);
    actor.baseFloorY = seat.exitPosition.y;

    actor.bodyPivot.position.set(0, 0, 0);
    actor.bodyPivot.rotation.set(0, 0, 0);
    actor.rightLegPivot.rotation.set(0, 0, 0);
    actor.leftLegPivot.rotation.set(0, 0, 0);
    actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH;
    actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH;

    if (!actor.holdingPropId) {
      actor.rightArmPivot.rotation.set(0, 0, 0);
      actor.leftArmPivot.rotation.set(0, 0, 0);
    } else if (actor.holdingPropHand === 'right') {
      actor.leftArmPivot.rotation.set(0, 0, 0);
    } else if (actor.holdingPropHand === 'left') {
      actor.rightArmPivot.rotation.set(0, 0, 0);
    }

    actor.isSeated = false;
    actor.isMoving = false;
    actor.stanceFoot = null;
    actor.lastSitStandEvent = { kind: 'stand', seatId: seat.id };

    if (localTime < 0.09 && progress < 1) {
      actor.blinkAlpha = 1 - localTime / 0.09;
    }
  },
};
