import { ITEM_DEFINITIONS, type PropStowSlot } from '../props/itemDefinitions';
import { clearItemFromSlots, enforceSingleMeshInSlot } from './pickUp';
import type { AnimationDefinition } from './types';

/**
 * Game-style Minecraft stow: validates target slot BEFORE freeing hand slot so no mesh is ever orphaned.
 */
export const stowAnimation: AnimationDefinition = {
  name: 'stow',
  description: 'Убирает предмет за спину (back) или на пояс (belt_left / belt_right)',
  defaultDuration: 0.45,
  argsHint: '{"item": "sword", "slot": "back|belt_left|belt_right"}',
  apply: (actor, progress, _localTime, _duration, args, ctx) => {
    const itemId =
      typeof args?.item === 'string' ? args.item : actor.holdingPropId ?? 'sword';
    const def = ITEM_DEFINITIONS[itemId];

    let slotId: 'back' | 'belt_left' | 'belt_right';
    const rawSlot = args?.slot as PropStowSlot | undefined;
    if (rawSlot === 'back' || rawSlot === 'belt_left' || rawSlot === 'belt_right') {
      slotId = rawSlot;
    } else if (rawSlot === 'belt') {
      slotId = def?.stowSlot === 'belt_right' ? 'belt_right' : 'belt_left';
    } else {
      slotId = def?.stowSlot ?? 'back';
    }

    if (progress <= 0.05) return;

    // Validate target stow slot FIRST before detaching from hand!
    const occupied = actor.slotState[slotId];
    if (occupied && occupied.itemId !== itemId) {
      actor.slotWarnings.push(`слот занят: ${occupied.itemId}`);
      return;
    }

    const prop = ctx.ensureItemProp(itemId) ?? ctx.props.get(itemId);
    if (!prop) return;

    const existingCount =
      actor.slotState.right_hand?.itemId === itemId
        ? actor.slotState.right_hand.count
        : actor.slotState.left_hand?.itemId === itemId
          ? actor.slotState.left_hand.count
          : 1;

    clearItemFromSlots(actor, itemId, ctx);
    actor.placedProps.delete(itemId);

    const slotObj = actor.slots[slotId];
    enforceSingleMeshInSlot(actor, slotId, itemId, ctx);
    if (prop.mesh.parent !== slotObj) {
      slotObj.add(prop.mesh);
    }

    const tr = def?.stowTransform ?? { pos: [0, 0, 0], rot: [0, 0, 0] };
    prop.mesh.position.set(tr.pos[0], tr.pos[1], tr.pos[2]);
    prop.mesh.rotation.set(tr.rot[0], tr.rot[1], tr.rot[2]);
    prop.mesh.scale.copy(prop.homeScale);
    prop.mesh.visible = true;
    ctx.setItemStackCount?.(itemId, existingCount);

    actor.slotState[slotId] = { itemId, count: existingCount };
    actor.stowedPropId = itemId;
    actor.stowedSlot = slotId;
  },
};
