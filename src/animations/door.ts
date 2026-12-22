import { smoothstep, type AnimationDefinition } from './types';

/**
 * Smoothly opens or closes a cubic hinged door registered on the map.
 */
export const doorAnimation: AnimationDefinition = {
  name: 'door',
  description: 'Плавно открывает или закрывает кубическую дверь на петле',
  defaultDuration: 1.0,
  argsHint: '{ id?: "door", state?: "open" | "closed", from?: number, to?: number }',
  apply(_actor, progress, _localTime, _duration, args, ctx) {
    if (!ctx.setDoorState) return;
    const doorId = typeof args?.id === 'string' ? args.id : 'door';
    const state = typeof args?.state === 'string' ? args.state : 'open';
    const fromVal =
      typeof args?.from === 'number' ? args.from : state === 'open' ? 0 : 1;
    const toVal =
      typeof args?.to === 'number' ? args.to : state === 'open' ? 1 : 0;
    const k = smoothstep(progress);
    const amount = fromVal + (toVal - fromVal) * k;
    ctx.setDoorState(doorId, Math.max(0, Math.min(1, amount)));
  },
};
