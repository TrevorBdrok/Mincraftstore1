import { EMOTE_ANGRY_FISTS } from './library/angry_fists';
import { EMOTE_ARMS_CROSSED } from './library/arms_crossed';
import { EMOTE_BECKON } from './library/beckon';
import { EMOTE_BOW } from './library/bow';
import { EMOTE_FACEPALM } from './library/facepalm';
import { EMOTE_FEAR_TREMBLE } from './library/fear_tremble';
import { EMOTE_HUG } from './library/hug';
import { EMOTE_IDLE_BREATHE } from './library/idle_breathe';
import { EMOTE_JOY_JUMP } from './library/joy_jump';
import { EMOTE_NOD } from './library/nod';
import { EMOTE_POINT } from './library/point';
import { EMOTE_RELIEF_SIGH } from './library/relief_sigh';
import { EMOTE_SAD_SLUMP } from './library/sad_slump';
import { EMOTE_SHAKE_HEAD } from './library/shake_head';
import { EMOTE_SHAME_BOW } from './library/shame_bow';
import { EMOTE_SHRUG } from './library/shrug';
import { EMOTE_SNEAK_WALK } from './library/sneak_walk';
import { EMOTE_STRETCH } from './library/stretch';
import { EMOTE_SURPRISE_HOP } from './library/surprise_hop';
import { EMOTE_THINK_SCRATCH } from './library/think_scratch';
import { EMOTE_YAWN } from './library/yawn';
import type { EmoteDefinition } from './types';

const BUILT_IN_EMOTES: EmoteDefinition[] = [
  EMOTE_IDLE_BREATHE,
  EMOTE_YAWN,
  EMOTE_STRETCH,
  EMOTE_JOY_JUMP,
  EMOTE_SURPRISE_HOP,
  EMOTE_FEAR_TREMBLE,
  EMOTE_SAD_SLUMP,
  EMOTE_THINK_SCRATCH,
  EMOTE_SHAME_BOW,
  EMOTE_ANGRY_FISTS,
  EMOTE_FACEPALM,
  EMOTE_SHRUG,
  EMOTE_NOD,
  EMOTE_SHAKE_HEAD,
  EMOTE_POINT,
  EMOTE_BECKON,
  EMOTE_ARMS_CROSSED,
  EMOTE_SNEAK_WALK,
  EMOTE_RELIEF_SIGH,
  EMOTE_BOW,
  EMOTE_HUG,
];

class EmoteRegistry {
  private map = new Map<string, EmoteDefinition>();

  constructor() {
    for (const e of BUILT_IN_EMOTES) {
      this.map.set(e.id, e);
    }
  }

  public get(id: string): EmoteDefinition | undefined {
    return this.map.get(id);
  }

  public list(): EmoteDefinition[] {
    return Array.from(this.map.values());
  }

  public register(emote: EmoteDefinition): void {
    this.map.set(emote.id, emote);
  }
}

export const emoteRegistry = new EmoteRegistry();
export { BUILT_IN_EMOTES };
export {
  EMOTE_CATEGORIES,
  EMOTE_CATEGORY_LABELS,
  type BonePoseEuler,
  type EmoteBone,
  type EmoteCategory,
  type EmoteDefinition,
  type EmoteEasing,
  type EmoteIndexEntry,
  type EmoteIndexFile,
  type EmoteKeyframe,
  type EmoteVerificationIssue,
  type EmoteVerificationReport,
} from './types';
export { importEmoteFromJson, parseEmotecraftEasing, EMOTECRAFT_TICKS_PER_SEC } from './importEmote';
export { applyEmoteEasing, sampleEmotePose, mirrorBoneName } from './emoteSampler';
export { verifyEmote } from './verifyEmote';
export { emoteLibraryStore } from './emoteLibraryStore';
