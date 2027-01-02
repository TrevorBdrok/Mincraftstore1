import type { DirectorIssue } from './types';

export interface FrameChecksSummary {
  empty_frame: number;
  black_frame: number;
  back_too_large: number;
  head_too_tall: number;
  void_or_wall_frame: number;
  total: number;
}

export function summarizeFrameChecks(issues: DirectorIssue[]): FrameChecksSummary {
  let empty_frame = 0;
  let black_frame = 0;
  let back_too_large = 0;
  let head_too_tall = 0;
  let void_or_wall_frame = 0;

  for (const iss of issues) {
    if (iss.severity !== 'error') continue;
    if (iss.code === 'empty_frame') empty_frame++;
    else if (iss.code === 'black_frame') black_frame++;
    else if (iss.code === 'back_too_large') back_too_large++;
    else if (iss.code === 'head_too_tall') head_too_tall++;
    else if (iss.code === 'void_detected' || iss.code === 'wall_only_frame' || iss.code === 'camera_looking_outside') {
      void_or_wall_frame++;
    }
  }

  return {
    empty_frame,
    black_frame,
    back_too_large,
    head_too_tall,
    void_or_wall_frame,
    total: empty_frame + black_frame + back_too_large + head_too_tall + void_or_wall_frame,
  };
}
