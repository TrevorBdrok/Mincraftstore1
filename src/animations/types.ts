import type * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import type { RoomBounds, SeatDef, SolidCollider, WorldPropHandle } from '../world/types';

export interface AnimationContext {
  elapsedTime: number;
  props: Map<string, WorldPropHandle>;
  resolveTarget: (target: unknown) => THREE.Vector3 | null;
  chairTarget: { x: number; seatY: number; z: number; facingRotationY: number };
  seats: Record<string, SeatDef>;
  colliders: SolidCollider[];
  bounds: RoomBounds;
  walkableSurfaceY?: (x: number, z: number) => number;
  ensureItemProp: (itemId: string) => WorldPropHandle | null;
  setBreadBites: (itemId: string, bites: number) => void;
  setItemStackCount?: (itemId: string, count: number) => void;
  setDoorState?: (doorId: string, openAmount: number) => void;
  setLightShift?: (
    targetId: string,
    x: number,
    y: number,
    z: number,
    level: number,
    color?: string
  ) => void;
  /** Acting amplitude multiplier (default 1.3) */
  actingGain?: number;
  /** Optional trigger for deterministic cubic particles from inside animations */
  triggerFx?: (
    kind: 'sparks' | 'steam' | 'crumbs' | 'dust' | 'smoke',
    x: number,
    y: number,
    z: number
  ) => void;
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
