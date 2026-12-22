import type { AnimationDefinition } from './types';

/**
 * Placeholder sound cue marker for silent story authoring (real audio added in a later pass).
 */
export const soundCueAnimation: AnimationDefinition = {
  name: 'sound_cue',
  description: 'Заготовка звукового события (метка для последующей озвучки)',
  defaultDuration: 0.4,
  argsHint: '{ id: "door_creak" | "footstep" | ..., label?: string }',
  apply() {
    // Intentionally silent no-op: placeholder marker only
  },
};
