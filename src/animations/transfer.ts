import type { PropHand } from '../props/gripTypes';
import { ITEM_DEFINITIONS } from '../props/itemDefinitions';
import { attachItemToActorHand, clearItemFromSlots } from './pickUp';
import type { AnimationDefinition } from './types';

/**
 * Game-style Minecraft transfer: validates target slot BEFORE clearing source slot so no mesh is ever orphaned.
 */
export const transferAnimation: AnimationDefinition = {
  name: 'transfer',
  description: 'Мгновенно перекладывает предмет между руками (right / left / both)',
  defaultDuration: 0.45,
  argsHint: '{"item": "sword", "to": "left", "grip": "idle_down"}',
  apply: (actor, progress, _localTime, _duration, args, ctx) => {
    const itemId =
      typeof args?.item === 'string'
        ? args.item
        : actor.holdingPropId ?? actor.stowedPropId ?? 'mug';

    const targetHand: PropHand =
      args?.to === 'left' || args?.to === 'both' || args?.to === 'right'
        ? args.to
        : actor.holdingPropHand === 'right'
          ? 'left'
          : 'right';

    const profileName =
      typeof args?.grip === 'string'
        ? args.grip
        : typeof args?.profile === 'string'
          ? args.profile
          : undefined;

    if (progress <= 0.05) return;

    const def = ITEM_DEFINITIONS[itemId];
    if (def?.hands === 'both_only' && targetHand !== 'both') {
      actor.slotWarnings.push(
        `нельзя переложить «${def.label}» (${itemId}) в одну руку (hands: both_only)`
      );
      return;
    }

    // Validate destination slot BEFORE clearing source slot!
    if (targetHand === 'both') {
      const rOcc = actor.slotState.right_hand;
      const lOcc = actor.slotState.left_hand;
      if ((rOcc && rOcc.itemId !== itemId) || (lOcc && lOcc.itemId !== itemId)) {
        const occName = rOcc && rOcc.itemId !== itemId ? rOcc.itemId : lOcc!.itemId;
        actor.slotWarnings.push(`слот занят: ${occName}`);
        return;
      }
    } else {
      const destSlot = targetHand === 'left' ? 'left_hand' : 'right_hand';
      const occ = actor.slotState[destSlot];
      if (occ && occ.itemId !== itemId) {
        actor.slotWarnings.push(`слот занят: ${occ.itemId}`);
        return;
      }
    }

    const existingCount =
      actor.slotState.right_hand?.itemId === itemId
        ? actor.slotState.right_hand.count
        : actor.slotState.left_hand?.itemId === itemId
          ? actor.slotState.left_hand.count
          : 1;

    clearItemFromSlots(actor, itemId, ctx);
    attachItemToActorHand(actor, itemId, targetHand, ctx, { profileName, count: existingCount });
  },
};
