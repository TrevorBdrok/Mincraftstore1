import { smoothstep, type AnimationDefinition } from './types';

/**
 * Smoothly shifts voxel light source intensity and optional color over time (e.g. flickering/repairing a lamp).
 */
export const lightShiftAnimation: AnimationDefinition = {
  name: 'light_shift',
  description: 'Плавно меняет яркость и цвет источника блочного света',
  defaultDuration: 1.5,
  argsHint: '{ id?: "lamp", x: number, y: number, z: number, fromLevel: number, toLevel: number, color?: string, flicker?: boolean }',
  apply(_actor, progress, localTime, _duration, args, ctx) {
    if (!ctx.setLightShift) return;
    const x = typeof args?.x === 'number' ? args.x : 3;
    const y = typeof args?.y === 'number' ? args.y : 3;
    const z = typeof args?.z === 'number' ? args.z : 3;
    const targetId = typeof args?.id === 'string' ? args.id : `${x}_${y}_${z}`;
    const fromLevel = typeof args?.fromLevel === 'number' ? args.fromLevel : 14;
    const toLevel = typeof args?.toLevel === 'number' ? args.toLevel : 6;
    const color = typeof args?.color === 'string' ? args.color : undefined;
    const k = smoothstep(progress);
    let level = fromLevel + (toLevel - fromLevel) * k;

    // Optional faulty lamp flicker while repairing / warming up
    if (args?.flicker === true && progress < 0.99) {
      const buzz = Math.sin(localTime * 31.0) * Math.cos(localTime * 19.0);
      if (buzz > 0.35) level *= 0.25;
      else if (buzz < -0.5) level *= 0.65;
    }

    ctx.setLightShift(targetId, x, y, z, Math.max(0, Math.min(15, level)), color);
  },
};
