import { clearItemFromSlots } from './pickUp';
import type { AnimationDefinition } from './types';

/**
 * Minecraft-style instant put_down: frees all hand/stow slots holding the item and returns it cleanly to surface.
 */
export const putDownAnimation: AnimationDefinition = {
  name: 'put_down',
  description: 'Мгновенно ставит предмет из руки на поверхность и освобождает слот',
  defaultDuration: 0.6,
  argsHint: '{"item": "mug", "x": 3.4, "y": 0.9, "z": 0.95}',
  apply: (actor, progress, _localTime, _duration, args, ctx) => {
    const itemId =
      typeof args?.item === 'string'
        ? args.item
        : typeof args?.target === 'string'
          ? args.target
          : actor.holdingPropId ?? 'mug';

    const prop = ctx.props.get(itemId);
    if (!prop || progress <= 0.02) return;

    if (prop.mesh.parent !== prop.homeParent) {
      prop.homeParent.add(prop.mesh);
    }

    if (typeof args?.x === 'number' && typeof args?.y === 'number' && typeof args?.z === 'number') {
      prop.mesh.position.set(args.x, args.y, args.z);
    } else if (args?.surface === 'floor') {
      prop.mesh.position.set(
        actor.root.position.x + Math.sin(actor.root.rotation.y) * 0.55,
        actor.baseFloorY,
        actor.root.position.z + Math.cos(actor.root.rotation.y) * 0.55
      );
    } else {
      prop.mesh.position.copy(prop.homePosition);
    }

    prop.mesh.rotation.copy(prop.homeRotation);
    prop.mesh.scale.copy(prop.homeScale);
    prop.mesh.visible = true;
    ctx.setItemStackCount?.(itemId, 1);
    actor.placedProps.set(itemId, prop.mesh.position.clone());

    clearItemFromSlots(actor, itemId, ctx);
  },
};
