import type { CameraCommand } from '../camera/cameraController';
import type { TimeOfDay } from '../world/types';

export type CameraStepValue =
  | 'wide'
  | 'follow'
  | 'close_up'
  | {
      mode?: 'wide' | 'follow' | 'close_up' | 'static';
      actor?: string;
      x?: number;
      y?: number;
      z?: number;
      look_at?: unknown;
      fov?: number;
    };

export interface ScenarioStep {
  /** Optional explicit start time in seconds relative to scene start */
  t?: number;
  /** Run simultaneously with the previous step instead of advancing the cursor */
  parallel?: boolean;
  /** Target actor ID (e.g. "mark") */
  actor?: string;
  /** Action name from src/animations registry */
  action?: string;
  /** Arguments passed to the animation function */
  args?: Record<string, unknown>;
  /** Camera preset or static camera config */
  camera?: CameraStepValue;
  /** Optional look target shortcut for static camera */
  look_at?: unknown;
  /** Subtitle text shown at bottom of viewport */
  subtitle?: string;
  /** If true, styled as narrator voice-over */
  narrator?: boolean;
  /** Step duration in seconds */
  duration?: number;
}

export interface ScenarioScene {
  id: string;
  map?: string;
  time_of_day?: TimeOfDay;
  steps: ScenarioStep[];
}

export interface ScenarioData {
  chapter?: number;
  title?: string;
  scenes: ScenarioScene[];
}

export interface TimelineAction {
  stepIndex: number;
  sceneId: string;
  actor: string;
  action: string;
  args?: Record<string, unknown>;
  startTime: number;
  duration: number;
}

export interface TimelineSubtitle {
  stepIndex: number;
  text: string;
  speaker?: string;
  narrator: boolean;
  startTime: number;
  endTime: number;
}

export interface TimelineCameraCue {
  stepIndex: number;
  startTime: number;
  command: CameraCommand;
}

export interface TimelineSceneCue {
  id: string;
  map: string;
  timeOfDay: TimeOfDay;
  startTime: number;
  endTime: number;
}

export interface ScenarioWarning {
  id: string;
  stepIndex?: number;
  kind: 'missing_animation' | 'parse_error' | 'invalid_step' | 'missing_block';
  message: string;
}

export interface CompiledTimeline {
  chapter?: number;
  title: string;
  duration: number;
  actorIds: string[];
  scenes: TimelineSceneCue[];
  actions: TimelineAction[];
  subtitles: TimelineSubtitle[];
  cameraCues: TimelineCameraCue[];
  warnings: ScenarioWarning[];
}
