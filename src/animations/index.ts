import { doorAnimation } from './door';
import { drinkAnimation } from './drink';
import { emoteAnimation } from './emote';
import { expressionAnimation } from './expression';
import { gestureAnimation } from './gesture';
import { idleAnimation } from './idle';
import { jumpAnimation } from './jump';
import { lightShiftAnimation } from './lightShift';
import { lookAtAnimation } from './lookAt';
import { pickUpAnimation } from './pickUp';
import { putDownAnimation } from './putDown';
import { sitAnimation } from './sit';
import { soundCueAnimation } from './soundCue';
import { standAnimation } from './stand';
import { stowAnimation } from './stow';
import { talkAnimation } from './talk';
import { thinkAnimation } from './think';
import { transferAnimation } from './transfer';
import { turnAnimation } from './turn';
import type { AnimationDefinition } from './types';
import { useAnimation } from './use';
import { walkToAnimation } from './walkTo';

/**
 * Central registry of all character animations.
 */
export const ANIMATIONS: Record<string, AnimationDefinition> = {
  idle: idleAnimation,
  walk_to: walkToAnimation,
  turn: turnAnimation,
  jump: jumpAnimation,
  sit: sitAnimation,
  stand: standAnimation,
  look_at: lookAtAnimation,
  pick_up: pickUpAnimation,
  put_down: putDownAnimation,
  transfer: transferAnimation,
  stow: stowAnimation,
  use: useAnimation,
  drink: drinkAnimation,
  talk: talkAnimation,
  think: thinkAnimation,
  gesture: gestureAnimation,
  expression: expressionAnimation,
  emote: emoteAnimation,
  door: doorAnimation,
  light_shift: lightShiftAnimation,
  sound_cue: soundCueAnimation,
};

export const ANIMATION_LIST: AnimationDefinition[] = Object.values(ANIMATIONS);

export type { AnimationContext, AnimationDefinition } from './types';
