import type { AnimationDefinition } from './types';

/**
 * Game-style Minecraft sit: instant teleport to the seat's defined seatPosition & rotation
 * with a brief 2-3 frame fade blink (no awkward flying transition).
 */
export const sitAnimation: AnimationDefinition = {
  name: 'sit',
  description: 'Мгновенно переносит персонажа в точку сидения стула/кровати (с коротким миганием)',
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

    // Instant game-style placement
    actor.root.position.set(seat.seatPosition.x, 0, seat.seatPosition.z);
    actor.root.rotation.set(0, seat.seatRotationY, 0);

    // Lower hips so thighs rest cleanly on cushion (seatY = 0.50 -> offset -0.055)
    actor.bodyPivot.position.set(0, -0.055, 0);
    actor.bodyPivot.rotation.set(0, 0, 0);

    actor.rightLegPivot.rotation.set(-Math.PI / 2 + 0.08, 0, -0.08);
    actor.leftLegPivot.rotation.set(-Math.PI / 2 + 0.08, 0, 0.08);
    actor.rightLegPivot.position.y = 12 * 0.05625;
    actor.leftLegPivot.position.y = 12 * 0.05625;

    if (!actor.holdingPropId) {
      actor.rightArmPivot.rotation.set(-0.45, 0, 0);
      actor.leftArmPivot.rotation.set(-0.45, 0, 0);
    } else if (actor.holdingPropHand === 'right') {
      actor.leftArmPivot.rotation.set(-0.45, 0, 0);
    } else if (actor.holdingPropHand === 'left') {
      actor.rightArmPivot.rotation.set(-0.45, 0, 0);
    }

    actor.isSeated = true;
    actor.isMoving = false;
    actor.stanceFoot = null;
    actor.lastSitStandEvent = { kind: 'sit', seatId: seat.id };

    // 2–3 frame fade blink at teleport instant (~0.09s)
    if (localTime < 0.09 && progress < 1) {
      actor.blinkAlpha = 1 - localTime / 0.09;
    }
  },
};
