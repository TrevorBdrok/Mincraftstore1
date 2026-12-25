import type { CameraCommand } from '../camera/cameraController';
import type { MomentMood, ShotSizePreset } from '../camera-director/types';
import type { TimeOfDay } from '../world/types';

export type CameraStepValue =
  | 'wide'
  | 'follow'
  | 'close_up'
  | 'over_shoulder'
  | 'two_shot'
  | 'reaction'
  | 'pull_out'
  | 'pan'
  | 'auto'
  | {
      mode?:
        | 'wide'
        | 'follow'
        | 'close_up'
        | 'static'
        | 'over_shoulder'
        | 'two_shot'
        | 'reaction'
        | 'pull_out'
        | 'pan'
        | 'auto';
      actor?: string;
      actor2?: string;
      focus?: string[];
      important?: string[];
      mood?: MomentMood;
      drama?: number;
      shot?: ShotSizePreset;
      delay?: number;
      duration?: number;
      x?: number;
      y?: number;
      z?: number;
      from?: [number, number, number];
      to?: [number, number, number];
      pan_from_deg?: number;
      pan_to_deg?: number;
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
  /** Placeholder sound cue marker (audio playback added later) */
  sound_cue?: string | { id: string; label?: string; volume?: number };
  /** Step duration in seconds */
  duration?: number;
  /** Important actors/objects that must stay visible & readable on this step */
  important?: string[];
  /** Dramatic mood for this step (overrides camera mood if omitted there) */
  mood?: MomentMood;
  /** Dramatic intensity 0..1 */
  drama?: number;
}

export interface ScenarioScene {
  id: string;
  map?: string;
  time_of_day?: TimeOfDay;
  steps: ScenarioStep[];
}

export interface InitialActorState {
  x: number;
  y?: number;
  z: number;
  rotationY?: number;
  seated?: boolean;
  seatId?: string | null;
}

export interface ScenarioData {
  chapter?: number;
  title?: string;
  start_state?: {
    actors?: Record<string, InitialActorState>;
    surfaces?: Record<string, string>;
  };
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
  important?: string[];
  mood?: MomentMood;
  drama?: number;
}

export interface TimelineSubtitle {
  stepIndex: number;
  text: string;
  speaker?: string;
  narrator: boolean;
  startTime: number;
  endTime: number;
}

export interface TimelineSoundCue {
  stepIndex: number;
  id: string;
  label?: string;
  volume?: number;
  time: number;
}

export interface TimelineCameraCue {
  stepIndex: number;
  startTime: number;
  command: CameraCommand;
  important?: string[];
  mood?: MomentMood;
  drama?: number;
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
  soundCues?: TimelineSoundCue[];
  cameraCues: TimelineCameraCue[];
  warnings: ScenarioWarning[];
  initialActors?: Record<string, InitialActorState>;
  initialSurfaces?: Record<string, string>;
}
