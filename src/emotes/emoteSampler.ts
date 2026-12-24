import type { BonePoseEuler, EmoteBone, EmoteDefinition, EmoteEasing, EmoteKeyframe } from './types';

export const ALL_EMOTE_BONES: EmoteBone[] = [
  'body',
  'head',
  'rightArm',
  'leftArm',
  'rightElbow',
  'leftElbow',
  'rightLeg',
  'leftLeg',
];

export function applyEmoteEasing(t: number, easing: EmoteEasing = 'easeInOut'): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  switch (easing) {
    case 'linear':
      return c;
    case 'constant':
      return c < 1 ? 0 : 1;
    case 'easeIn':
      return c * c;
    case 'easeOut':
      return 1 - (1 - c) * (1 - c);
    case 'easeInSine':
      return 1 - Math.cos((c * Math.PI) / 2);
    case 'easeOutSine':
      return Math.sin((c * Math.PI) / 2);
    case 'easeInOutSine':
      return -(Math.cos(Math.PI * c) - 1) / 2;
    case 'easeInCubic':
      return c * c * c;
    case 'easeOutCubic':
      return 1 - Math.pow(1 - c, 3);
    case 'easeInOutCubic':
      return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
    case 'easeInBack': {
      const k = 1.70158;
      return (k + 1) * c * c * c - k * c * c;
    }
    case 'easeOutBack': {
      const k = 1.70158;
      return 1 + (k + 1) * Math.pow(c - 1, 3) + k * Math.pow(c - 1, 2);
    }
    case 'easeInOutBack': {
      const k = 1.70158 * 1.525;
      return c < 0.5
        ? (Math.pow(2 * c, 2) * ((k + 1) * 2 * c - k)) / 2
        : (Math.pow(2 * c - 2, 2) * ((k + 1) * (c * 2 - 2) + k) + 2) / 2;
    }
    case 'easeOutBounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (c < 1 / d1) return n1 * c * c;
      if (c < 2 / d1) return n1 * (c - 1.5 / d1) * (c - 1.5 / d1) + 0.75;
      if (c < 2.5 / d1) return n1 * (c - 2.25 / d1) * (c - 2.25 / d1) + 0.9375;
      return n1 * (c - 2.625 / d1) * (c - 2.625 / d1) + 0.984375;
    }
    case 'easeInOut':
    default:
      return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
  }
}

export function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function mirrorBoneName(bone: EmoteBone): EmoteBone {
  switch (bone) {
    case 'rightArm':
      return 'leftArm';
    case 'leftArm':
      return 'rightArm';
    case 'rightElbow':
      return 'leftElbow';
    case 'leftElbow':
      return 'rightElbow';
    case 'rightLeg':
      return 'leftLeg';
    case 'leftLeg':
      return 'rightLeg';
    default:
      return bone;
  }
}

export interface SampledBonePose {
  x: number;
  y: number;
  z: number;
  posX: number;
  posY: number;
  posZ: number;
}

export interface SampledEmotePose {
  bodyX: number;
  bodyY: number;
  bodyZ: number;
  turn: number;
  bones: Partial<Record<EmoteBone, SampledBonePose>>;
}

function getLastBoneChannel(
  keyframes: EmoteKeyframe[],
  bone: EmoteBone,
  channel: keyof BonePoseEuler,
  endIdx: number
): number | undefined {
  for (let i = endIdx; i >= 0; i--) {
    const val = keyframes[i].bones[bone]?.[channel];
    if (val !== undefined) return val;
  }
  return undefined;
}

function getLastBodyChannel(
  keyframes: EmoteKeyframe[],
  channel: 'bodyX' | 'bodyY' | 'bodyZ' | 'turn',
  endIdx: number
): number {
  for (let i = endIdx; i >= 0; i--) {
    const val = keyframes[i][channel];
    if (val !== undefined) return val;
  }
  return 0;
}

function boneEverKeyed(keyframes: EmoteKeyframe[], bone: EmoteBone): boolean {
  for (let i = 0; i < keyframes.length; i++) {
    if (keyframes[i].bones[bone]) return true;
  }
  return false;
}

/**
 * Evaluates an emote at normalized progress tNorm in [0, 1], with optional returnTick fade back to idle
 * and optional mirror (swap left<->right limbs, negate yaw/roll & X offsets).
 */
export function sampleEmotePose(
  def: EmoteDefinition,
  tNorm: number,
  options?: { mirror?: boolean; speed?: number }
): SampledEmotePose {
  const kfs = def.keyframes;
  const result: SampledEmotePose = { bodyX: 0, bodyY: 0, bodyZ: 0, turn: 0, bones: {} };
  if (kfs.length === 0) return result;

  const t = Math.max(0, Math.min(1, tNorm));

  let a = kfs[0];
  let b = kfs[kfs.length - 1];
  let idxA = 0;
  let idxB = kfs.length - 1;
  let alpha = 0;

  if (t <= kfs[0].t) {
    a = kfs[0];
    b = kfs[0];
    idxA = 0;
    idxB = 0;
  } else if (t >= kfs[kfs.length - 1].t) {
    a = kfs[kfs.length - 1];
    b = kfs[kfs.length - 1];
    idxA = kfs.length - 1;
    idxB = kfs.length - 1;
  } else {
    for (let i = 0; i < kfs.length - 1; i++) {
      if (t >= kfs[i].t && t <= kfs[i + 1].t) {
        a = kfs[i];
        b = kfs[i + 1];
        idxA = i;
        idxB = i + 1;
        const span = Math.max(0.0001, b.t - a.t);
        alpha = applyEmoteEasing((t - a.t) / span, b.easing ?? 'easeInOut');
        break;
      }
    }
  }

  // Smooth fade back to neutral starting at returnTick (only for non-looping Emotecraft emotes)
  let returnScale = 1;
  if (
    !def.loop &&
    typeof def.returnTick === 'number' &&
    typeof def.endTick === 'number' &&
    def.endTick > def.returnTick
  ) {
    const returnStart = Math.max(0, Math.min(0.98, def.returnTick / Math.max(1, def.endTick)));
    if (t > returnStart && returnStart > 0.01) {
      const k = (t - returnStart) / Math.max(0.01, 1 - returnStart);
      returnScale = 1 - applyEmoteEasing(k, 'easeInOut');
    }
  }

  const mirror = Boolean(options?.mirror);
  const flip = mirror ? -1 : 1;

  result.bodyX =
    lerpNum(a.bodyX ?? getLastBodyChannel(kfs, 'bodyX', idxA), b.bodyX ?? getLastBodyChannel(kfs, 'bodyX', idxB), alpha) *
    returnScale *
    flip;
  result.bodyY =
    lerpNum(a.bodyY ?? getLastBodyChannel(kfs, 'bodyY', idxA), b.bodyY ?? getLastBodyChannel(kfs, 'bodyY', idxB), alpha) *
    returnScale;
  result.bodyZ =
    lerpNum(a.bodyZ ?? getLastBodyChannel(kfs, 'bodyZ', idxA), b.bodyZ ?? getLastBodyChannel(kfs, 'bodyZ', idxB), alpha) *
    returnScale;
  result.turn =
    lerpNum(a.turn ?? getLastBodyChannel(kfs, 'turn', idxA), b.turn ?? getLastBodyChannel(kfs, 'turn', idxB), alpha) *
    returnScale *
    flip;

  for (const bone of ALL_EMOTE_BONES) {
    // Leave unkeyed bones (especially elbows when omitted in Emotecraft) untouched!
    if (!boneEverKeyed(kfs, bone)) continue;

    const ax = a.bones[bone]?.x ?? getLastBoneChannel(kfs, bone, 'x', idxA) ?? 0;
    const bx = b.bones[bone]?.x ?? getLastBoneChannel(kfs, bone, 'x', idxB) ?? 0;
    const ay = a.bones[bone]?.y ?? getLastBoneChannel(kfs, bone, 'y', idxA) ?? 0;
    const by = b.bones[bone]?.y ?? getLastBoneChannel(kfs, bone, 'y', idxB) ?? 0;
    const az = a.bones[bone]?.z ?? getLastBoneChannel(kfs, bone, 'z', idxA) ?? 0;
    const bz = b.bones[bone]?.z ?? getLastBoneChannel(kfs, bone, 'z', idxB) ?? 0;
    const apx = a.bones[bone]?.posX ?? getLastBoneChannel(kfs, bone, 'posX', idxA) ?? 0;
    const bpx = b.bones[bone]?.posX ?? getLastBoneChannel(kfs, bone, 'posX', idxB) ?? 0;
    const apy = a.bones[bone]?.posY ?? getLastBoneChannel(kfs, bone, 'posY', idxA) ?? 0;
    const bpy = b.bones[bone]?.posY ?? getLastBoneChannel(kfs, bone, 'posY', idxB) ?? 0;
    const apz = a.bones[bone]?.posZ ?? getLastBoneChannel(kfs, bone, 'posZ', idxA) ?? 0;
    const bpz = b.bones[bone]?.posZ ?? getLastBoneChannel(kfs, bone, 'posZ', idxB) ?? 0;

    const targetBone = mirror ? mirrorBoneName(bone) : bone;
    result.bones[targetBone] = {
      x: lerpNum(ax, bx, alpha) * returnScale,
      y: lerpNum(ay, by, alpha) * returnScale * flip,
      z: lerpNum(az, bz, alpha) * returnScale * flip,
      posX: lerpNum(apx, bpx, alpha) * returnScale * flip,
      posY: lerpNum(apy, bpy, alpha) * returnScale,
      posZ: lerpNum(apz, bpz, alpha) * returnScale,
    };
  }

  return result;
}
