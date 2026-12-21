import { drinkAnimation } from './drink';
import { idleAnimation } from './idle';
import { lookAtAnimation } from './lookAt';
import { pickUpAnimation } from './pickUp';
import { sitAnimation } from './sit';
import { standAnimation } from './stand';
import { talkAnimation } from './talk';
import { thinkAnimation } from './think';
import type { AnimationDefinition } from './types';
import { walkToAnimation } from './walkTo';

/**
 * Central registry of all character animations.
 * To add a new action:
 * 1. Create a file in src/animations/myAction.ts exporting an AnimationDefinition.
 * 2. Import and register it in the ANIMATIONS object below.
 */
export const ANIMATIONS: Record<string, AnimationDefinition> = {
  idle: idleAnimation,
  walk_to: walkToAnimation,
  sit: sitAnimation,
  stand: standAnimation,
  look_at: lookAtAnimation,
  pick_up: pickUpAnimation,
  drink: drinkAnimation,
  talk: talkAnimation,
  think: thinkAnimation,
};

export const ANIMATION_LIST: AnimationDefinition[] = Object.values(ANIMATIONS);

export type { AnimationContext, AnimationDefinition } from './types';
