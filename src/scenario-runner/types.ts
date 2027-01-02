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
      shot?: ShotSizePreset | 'extreme_close';
      fade?: 'in' | 'out';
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
  /** Explicit SFX placeholder marker with timing */
  sfx?: string | { id: string; label?: string; volume?: number };
  /** Explicit music placeholder marker with timing */
  music?: string | { id: string; label?: string; volume?: number };
  /** Optional cubic particle FX emitter triggered on this step */
  fx?:
    | 'sparks'
    | 'steam'
    | 'crumbs'
    | 'dust'
    | 'smoke'
    | {
        kind: 'sparks' | 'steam' | 'crumbs' | 'dust' | 'smoke';
        target?: string | [number, number, number];
        intensity?: number;
      };
  /** Gesture/pose acting amplitude multiplier (default 1.3) */
  acting_gain?: number;
  /** Step duration in seconds */
  duration?: number;
  /** Important actors/objects that must stay visible & readable on this step */
  important?: string[];
  /** Dramatic mood for this step (overrides camera mood if omitted there) */
  mood?: MomentMood;
  /** Dramatic intensity 0..1 */
  drama?: number;
  /** Explicit fade transition marker (suppresses black_frame check) */
  fade?: 'in' | 'out';
  /** Explicit shot override including extreme_close (suppresses >60% head check) */
  shot?: ShotSizePreset | 'extreme_close';
  /** Explicit marker when a character intentionally changes appearance from bible.json */
  appearance_override?: string;
  /** Optional explicit location template directive: location(template, theme, time, weather) */
  location?: {
    template: string;
    theme: string;
    time?: TimeOfDay;
    weather?: 'clear' | 'rain' | 'snow' | 'ash';
  };
  /** Optional asset spawn directive into a template slot */
  spawn?: Array<{ asset: string; slot: string }>;
  /** Optional treadmill background directive */
  background?: { theme: string; density?: number };
  /** Optional background crowd directive */
  crowd?: { theme: string; count: number };
}

export interface ScenarioScene {
  id: string;
  map?: string;
  time_of_day?: TimeOfDay;
  location?: {
    template: string;
    theme: string;
    time?: TimeOfDay;
    weather?: 'clear' | 'rain' | 'snow' | 'ash';
  };
  spawn?: Array<{ asset: string; slot: string }>;
  background?: { theme: string; density?: number };
  crowd?: { theme: string; count: number };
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
  acting_gain?: number;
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
  actingGain?: number;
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
  kind?: 'sound_cue' | 'sfx' | 'music';
  label?: string;
  volume?: number;
  time: number;
}

export interface TimelineFxEvent {
  stepIndex: number;
  kind: 'sparks' | 'steam' | 'crumbs' | 'dust' | 'smoke';
  actor?: string;
  target?: string | [number, number, number];
  intensity?: number;
  startTime: number;
  endTime: number;
}

export interface TimelineCameraCue {
  stepIndex: number;
  startTime: number;
  command: CameraCommand;
  important?: string[];
  mood?: MomentMood;
  drama?: number;
  fade?: 'in' | 'out';
  shotTag?: ShotSizePreset | 'extreme_close';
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
  kind: 'missing_animation' | 'missing_prop' | 'parse_error' | 'invalid_step' | 'missing_block';
  message: string;
}

export interface CompiledTimeline {
  chapter?: number;
  title: string;
  duration: number;
  actingGain?: number;
  actorIds: string[];
  scenes: TimelineSceneCue[];
  actions: TimelineAction[];
  subtitles: TimelineSubtitle[];
  soundCues?: TimelineSoundCue[];
  fxEvents?: TimelineFxEvent[];
  cameraCues: TimelineCameraCue[];
  warnings: ScenarioWarning[];
  initialActors?: Record<string, InitialActorState>;
  initialSurfaces?: Record<string, string>;
  /** Compiled directives from location/spawn/background/crowd commands */
  locationDirectives?: Array<{
    sceneId: string;
    template: string;
    theme: string;
    time?: TimeOfDay;
    weather?: 'clear' | 'rain' | 'snow' | 'ash';
    spawn: Array<{ asset: string; slot: string }>;
    background?: { theme: string; density?: number };
    crowd?: { theme: string; count: number };
  }>;
}
