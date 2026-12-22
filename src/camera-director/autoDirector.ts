import type { CameraCommand } from '../camera/cameraController';
import { inferShotFromContext, type CameraEvalContext } from './metrics';
import { searchBestCameras } from './search';
import type { MomentMood, ShotSizePreset } from './types';

/**
 * Resolves a `{ mode: 'auto', focus, mood, shot }` camera cue into a concrete static shot
 * selected by the mathematical camera-director candidate search.
 * Explicit non-auto cameras are returned unchanged.
 */
export function resolveAutoDirectorCommand(
  cmd: CameraCommand,
  ctx: Omit<CameraEvalContext, 'focusInput'>,
  aspect = 16 / 9
): CameraCommand {
  if (cmd.mode !== 'auto') return cmd;

  const mood: MomentMood = cmd.mood ?? 'calm';
  const focus =
    cmd.focus && cmd.focus.length > 0
      ? cmd.focus
      : cmd.actor2
        ? [cmd.actor ?? 'mark', cmd.actor2]
        : [cmd.actor ?? Array.from(ctx.actors.keys())[0] ?? 'mark'];
  const shot: ShotSizePreset = cmd.shot ?? inferShotFromContext(undefined, mood);

  const { best } = searchBestCameras(
    {
      ...ctx,
      focusInput: {
        primary: focus[0],
        focus,
        mood,
        shot,
      },
    },
    aspect
  );

  return {
    ...cmd,
    mode: 'static',
    x: best.cameraPos[0],
    y: best.cameraPos[1],
    z: best.cameraPos[2],
    lookAt: best.lookAt,
    fov: best.fov,
    resolvedByDirector: true,
    focus,
    mood,
    shot,
  };
}
