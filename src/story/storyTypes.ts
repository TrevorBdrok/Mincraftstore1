import type { ScenarioData } from '../scenario-runner/types';
import type { TimeOfDay } from '../world/types';

export interface StoryActorState {
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  seated?: boolean;
  seatId?: string | null;
  expression?: string;
  slots?: Record<string, string | null>;
}

export interface StoryLightingState {
  time_of_day?: TimeOfDay;
  lamps?: Record<string, number>;
}

export interface PartWorldState {
  map: string;
  actors: Record<string, StoryActorState>;
  surfaces?: Record<string, string>;
  lighting?: StoryLightingState;
  doors?: Record<string, number>;
}

export interface StoryPartFile extends ScenarioData {
  part: number;
  act?: number;
  title: string;
  durationSec: number;
  silent?: boolean;
  summary?: string;
  start_state: PartWorldState;
  end_state: PartWorldState;
}

export interface StoryPartIndexEntry {
  part: number;
  act: number;
  title: string;
  durationSec: number;
  location: string;
}

export interface StoryBibleCharacter {
  id: string;
  name: string;
  role: string;
  scale: number;
  armor?: boolean;
  skin: string;
}

export interface StoryBible {
  id: string;
  title: string;
  silent: boolean;
  totalParts: number;
  targetPartDurationSec: number;
  characters: StoryBibleCharacter[];
  locations: Array<{ id: string; name: string }>;
  items: string[];
  allowedActions: string[];
  soundCueTags: string[];
  acts: Array<{ act: number; title: string; parts: [number, number] }>;
  partsIndex: StoryPartIndexEntry[];
}

export type PartStatus =
  | 'missing'    // нет данных
  | 'assembled'  // собрана
  | 'verified'   // проверена
  | 'issues'     // есть проблемы
  | 'recorded';  // записана

export const PART_STATUS_LABELS: Record<PartStatus, string> = {
  missing: 'нет данных',
  assembled: 'собрана',
  verified: 'проверена',
  issues: 'есть проблемы',
  recorded: 'записана',
};

export interface StateMismatch {
  fromPart: number;
  toPart: number;
  field: string;
  expected: string;
  actual: string;
}

export interface PartCheckResult {
  part: number;
  status: PartStatus;
  errorCount: number;
  warnings: string[];
  continuityMismatches: StateMismatch[];
  silentViolations: string[];
  durationSec: number;
  soundCueCount: number;
}
