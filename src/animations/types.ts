import type * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import type { WorldPropHandle } from '../world/types';

export interface AnimationContext {
  elapsedTime: number;
  props: Map<string, WorldPropHandle>;
  resolveTarget: (target: unknown) => THREE.Vector3 | null;
  chairTarget: { x: number; seatY: number; z: number; facingRotationY: number };
}

export interface AnimationDefinition {
  /** Action name as written in JSON scenario */
  name: string;
  /** Short Russian description for UI reference */
  description: string;
  /** Default duration in seconds if not specified in step */
  defaultDuration: number;
  /** Hint for JSON arguments shown in reference panel */
  argsHint?: string;
  /**
   * Deterministic evaluation function called for every started step up to current time `T`.
   * @param actor Target character rig
   * @param progress Normalized progress 0..1 (1 when step already finished before current time)
   * @param localTime Seconds elapsed since step started (clamped to duration)
   * @param duration Total step duration in seconds
   * @param args Optional JSON args object
   * @param ctx World context (props, target resolver, chair coordinates)
   */
  apply: (
    actor: MinecraftActor,
    progress: number,
    localTime: number,
    duration: number,
    args: Record<string, unknown> | undefined,
    ctx: AnimationContext
  ) => void;
}

export function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
