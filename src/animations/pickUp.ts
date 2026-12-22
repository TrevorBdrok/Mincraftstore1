import type * as THREE from 'three';
import { gripStore } from '../props/gripStore';
import {
  CHARACTER_SLOT_IDS,
  type ArmPoseSpec,
  type CharacterSlotId,
  type GripProfile,
  type PropHand,
} from '../props/gripTypes';
import { ITEM_DEFINITIONS } from '../props/itemDefinitions';
import type { MinecraftActor } from '../actors/types';
import type { AnimationContext, AnimationDefinition } from './types';

function applyArmPose(actor: MinecraftActor, right: ArmPoseSpec, left: ArmPoseSpec): void {
  actor.rightArmPivot.rotation.set(right.shoulderX, right.shoulderY, right.shoulderZ);
  actor.rightElbowPivot.rotation.set(right.elbowX, 0, 0);
  actor.leftArmPivot.rotation.set(left.shoulderX, left.shoulderY, left.shoulderZ);
  actor.leftElbowPivot.rotation.set(left.elbowX, 0, 0);
}

/**
 * Removes any stale item meshes inside a slot group that do not match the expected itemId.
 * Guarantees a slot can NEVER visually hold two items simultaneously.
 */
export function enforceSingleMeshInSlot(
  actor: MinecraftActor,
  slotId: CharacterSlotId,
  expectedItemId: string | null,
  ctx?: Pick<AnimationContext, 'props'>
): void {
  const slotObj = actor.slots[slotId];
  const toRemove: THREE.Object3D[] = [];
  for (const child of slotObj.children) {
    // Keep cubic grip markers attached to hand slots
    if (child === actor.rightGripMarker || child === actor.leftGripMarker) continue;
    const childItemId = (child.userData?.itemId as string | undefined) ?? child.name.replace(/^item_/, '');
    if (!expectedItemId || childItemId !== expectedItemId) {
      toRemove.push(child);
    }
  }
  for (const stale of toRemove) {
    slotObj.remove(stale);
    const staleId = (stale.userData?.itemId as string | undefined) ?? stale.name;
    const prop = ctx?.props.get(staleId);
    if (prop && prop.mesh === stale && prop.mesh.parent !== prop.homeParent) {
      prop.homeParent.add(prop.mesh);
      prop.mesh.visible = false;
    }
  }
}

export function syncPrimaryHeldPointer(actor: MinecraftActor): void {
  const r = actor.slotState.right_hand;
  const l = actor.slotState.left_hand;
  if (r) {
    actor.holdingPropId = r.itemId;
    actor.holdingPropHand = l?.occupiedByBothFrom === 'right_hand' ? 'both' : 'right';
    actor.holdingPropState = 'held';
    actor.activeGripProfileName = r.profileName ?? null;
  } else if (l && !l.occupiedByBothFrom) {
    actor.holdingPropId = l.itemId;
    actor.holdingPropHand = 'left';
    actor.holdingPropState = 'held';
    actor.activeGripProfileName = l.profileName ?? null;
  } else {
    actor.holdingPropId = null;
    actor.holdingPropState = actor.stowedPropId ? 'stowed' : 'none';
    actor.activeGripProfileName = null;
  }
}

export function clearItemFromSlots(
  actor: MinecraftActor,
  itemId: string,
  ctx?: Pick<AnimationContext, 'props'>
): { freedRight: boolean; freedLeft: boolean } {
  let freedRight = false;
  let freedLeft = false;

  for (const slotId of CHARACTER_SLOT_IDS) {
    const entry = actor.slotState[slotId];
    if (entry && entry.itemId === itemId) {
      actor.slotState[slotId] = null;
      enforceSingleMeshInSlot(actor, slotId, null, ctx);
      if (slotId === 'right_hand') freedRight = true;
      if (slotId === 'left_hand') freedLeft = true;
    }
  }

  // Also scrub any orphaned mesh reference matching itemId from any slot
  for (const slotId of CHARACTER_SLOT_IDS) {
    if (actor.slotState[slotId] === null) {
      enforceSingleMeshInSlot(actor, slotId, null, ctx);
    }
  }

  if (freedRight) {
    actor.rightArmPivot.rotation.set(0, 0, 0);
    actor.rightElbowPivot.rotation.set(0, 0, 0);
  }
  if (freedLeft) {
    actor.leftArmPivot.rotation.set(0, 0, 0);
    actor.leftElbowPivot.rotation.set(0, 0, 0);
  }
  if (actor.stowedPropId === itemId) {
    actor.stowedPropId = null;
    actor.stowedSlot = null;
  }

  syncPrimaryHeldPointer(actor);
  return { freedRight, freedLeft };
}

export function applyGripProfileToActor(
  actor: MinecraftActor,
  itemId: string,
  profile: GripProfile,
  ctx: Pick<AnimationContext, 'ensureItemProp' | 'props' | 'setItemStackCount'>,
  stackCount = 1
) {
  const prop = ctx.ensureItemProp(itemId) ?? ctx.props.get(itemId);
  if (!prop) return null;

  const targetSlotId: CharacterSlotId = profile.hand === 'left' ? 'left_hand' : 'right_hand';
  const slot = actor.slots[targetSlotId];

  // Evict any foreign item mesh before attaching
  enforceSingleMeshInSlot(actor, targetSlotId, itemId, ctx);
  if (profile.hand === 'both') {
    enforceSingleMeshInSlot(actor, 'left_hand', null, ctx);
  }

  // Ensure mesh isn't sitting inside another slot simultaneously
  for (const sId of CHARACTER_SLOT_IDS) {
    if (sId !== targetSlotId) {
      const other = actor.slots[sId];
      if (prop.mesh.parent === other) {
        other.remove(prop.mesh);
      }
    }
  }

  if (prop.mesh.parent !== slot) {
    slot.add(prop.mesh);
  }

  prop.mesh.position.set(profile.offset[0], profile.offset[1], profile.offset[2]);
  prop.mesh.rotation.set(profile.rotation[0], profile.rotation[1], profile.rotation[2]);
  prop.mesh.scale.copy(prop.homeScale);
  prop.mesh.visible = true;
  ctx.setItemStackCount?.(itemId, stackCount);

  if (profile.hand === 'right') {
    actor.rightArmPivot.rotation.set(
      profile.armPose.right.shoulderX,
      profile.armPose.right.shoulderY,
      profile.armPose.right.shoulderZ
    );
    actor.rightElbowPivot.rotation.set(profile.armPose.right.elbowX, 0, 0);
    if (!actor.slotState.left_hand) {
      actor.leftArmPivot.rotation.set(
        profile.armPose.left.shoulderX,
        profile.armPose.left.shoulderY,
        profile.armPose.left.shoulderZ
      );
      actor.leftElbowPivot.rotation.set(profile.armPose.left.elbowX, 0, 0);
    }
  } else if (profile.hand === 'left') {
    actor.leftArmPivot.rotation.set(
      profile.armPose.left.shoulderX,
      profile.armPose.left.shoulderY,
      profile.armPose.left.shoulderZ
    );
    actor.leftElbowPivot.rotation.set(profile.armPose.left.elbowX, 0, 0);
    if (!actor.slotState.right_hand) {
      actor.rightArmPivot.rotation.set(
        profile.armPose.right.shoulderX,
        profile.armPose.right.shoulderY,
        profile.armPose.right.shoulderZ
      );
      actor.rightElbowPivot.rotation.set(profile.armPose.right.elbowX, 0, 0);
    }
  } else {
    applyArmPose(actor, profile.armPose.right, profile.armPose.left);
  }

  return prop;
}

export function attachItemToActorHand(
  actor: MinecraftActor,
  itemId: string,
  hand: PropHand,
  ctx: AnimationContext,
  opts?: { profileName?: string; count?: number; bypassSlotChecks?: boolean }
) {
  const def = ITEM_DEFINITIONS[itemId];
  const requestedCount = Math.max(1, Math.floor(opts?.count ?? 1));
  const maxAllowedStack = def?.stackable ? Math.max(1, def.maxStack ?? 1) : 1;

  if (!opts?.bypassSlotChecks) {
    // 1. Validate hands rule (both_only cannot be picked up with one hand!)
    if (def?.hands === 'both_only' && hand !== 'both') {
      actor.slotWarnings.push(
        `нельзя взять «${def.label}» (${itemId}) одной рукой (hands: both_only)`
      );
      return null;
    }

    // 2. Validate slot occupancy (no silent doubling/replacement!)
    if (hand === 'both') {
      const rOcc = actor.slotState.right_hand;
      const lOcc = actor.slotState.left_hand;
      const rBlocking = rOcc && rOcc.itemId !== itemId;
      const lBlocking = lOcc && lOcc.itemId !== itemId;
      if (rBlocking || lBlocking) {
        const occName = rBlocking ? rOcc!.itemId : lOcc!.itemId;
        actor.slotWarnings.push(`слот занят: ${occName}`);
        return null;
      }
    } else {
      const slotId = hand === 'left' ? 'left_hand' : 'right_hand';
      const existing = actor.slotState[slotId];
      if (existing) {
        if (existing.itemId === itemId && def?.stackable && !existing.occupiedByBothFrom) {
          const nextCount = Math.min(maxAllowedStack, Math.max(existing.count, requestedCount));
          const profile = gripStore.getProfile(itemId, opts?.profileName ?? existing.profileName, hand);
          profile.hand = hand;
          actor.slotState[slotId] = { itemId, count: nextCount, profileName: profile.name };
          syncPrimaryHeldPointer(actor);
          return applyGripProfileToActor(actor, itemId, profile, ctx, nextCount);
        }
        actor.slotWarnings.push(`слот занят: ${existing.itemId}`);
        return null;
      }
    }
  }

  // If item was previously placed on a surface, remove it from placedProps
  actor.placedProps.delete(itemId);

  // If item was previously stowed, free that stow slot cleanly
  for (const s of ['back', 'belt_left', 'belt_right'] as const) {
    if (actor.slotState[s]?.itemId === itemId) {
      actor.slotState[s] = null;
      enforceSingleMeshInSlot(actor, s, null, ctx);
      if (actor.stowedPropId === itemId) {
        actor.stowedPropId = null;
        actor.stowedSlot = null;
      }
    }
  }

  const profile = gripStore.getProfile(itemId, opts?.profileName, hand);
  profile.hand = hand;
  const finalCount = Math.min(maxAllowedStack, requestedCount);

  if (hand === 'right') {
    actor.slotState.right_hand = { itemId, count: finalCount, profileName: profile.name };
  } else if (hand === 'left') {
    actor.slotState.left_hand = { itemId, count: finalCount, profileName: profile.name };
  } else {
    actor.slotState.right_hand = { itemId, count: finalCount, profileName: profile.name };
    actor.slotState.left_hand = {
      itemId,
      count: finalCount,
      profileName: profile.name,
      occupiedByBothFrom: 'right_hand',
    };
  }

  syncPrimaryHeldPointer(actor);
  return applyGripProfileToActor(actor, itemId, profile, ctx, finalCount);
}

/**
 * Game-style instant Minecraft pick_up enforcing 5-slot occupancy, hands rules, stackable fanning, and grip profiles.
 */
export const pickUpAnimation: AnimationDefinition = {
  name: 'pick_up',
  description: 'Берёт предмет в руку/обе руки с проверкой слотов, hands и профиля хвата',
  defaultDuration: 0.65,
  argsHint: '{"item": "sword", "hand": "right|left|both", "grip": "idle_down", "count": 1}',
  apply: (actor, progress, _localTime, _duration, args, ctx) => {
    const itemId =
      typeof args?.item === 'string'
        ? args.item
        : typeof args?.target === 'string'
          ? args.target
          : 'mug';
    const def = ITEM_DEFINITIONS[itemId];
    const hand: PropHand =
      args?.hand === 'left' || args?.hand === 'both' || args?.hand === 'right'
        ? args.hand
        : def?.defaultHand ?? 'right';
    const profileName =
      typeof args?.grip === 'string'
        ? args.grip
        : typeof args?.profile === 'string'
          ? args.profile
          : undefined;
    const count = typeof args?.count === 'number' && Number.isFinite(args.count) ? args.count : 1;

    if (progress <= 0.05) return;
    attachItemToActorHand(actor, itemId, hand, ctx, { profileName, count });
  },
};
