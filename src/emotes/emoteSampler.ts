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

function getLastKeyValue(
  keyframes: EmoteKeyframe[],
  bone: EmoteBone,
  endIdx: number
): BonePoseEuler | undefined {
  for (let i = endIdx; i >= 0; i--) {
    const p = keyframes[i].bones[bone];
    if (p) return p;
  }
  return undefined;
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
  let alpha = 0;

  if (t <= kfs[0].t) {
    a = kfs[0];
    b = kfs[0];
  } else if (t >= kfs[kfs.length - 1].t) {
    a = kfs[kfs.length - 1];
    b = kfs[kfs.length - 1];
  } else {
    for (let i = 0; i < kfs.length - 1; i++) {
      if (t >= kfs[i].t && t <= kfs[i + 1].t) {
        a = kfs[i];
        b = kfs[i + 1];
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

  result.bodyX = lerpNum(a.bodyX ?? 0, b.bodyX ?? 0, alpha) * returnScale * flip;
  result.bodyY = lerpNum(a.bodyY ?? 0, b.bodyY ?? 0, alpha) * returnScale;
  result.bodyZ = lerpNum(a.bodyZ ?? 0, b.bodyZ ?? 0, alpha) * returnScale;
  result.turn = lerpNum(a.turn ?? 0, b.turn ?? 0, alpha) * returnScale * flip;

  const idxA = kfs.indexOf(a);
  const idxB = kfs.indexOf(b);

  for (const bone of ALL_EMOTE_BONES) {
    const poseA = a.bones[bone] ?? getLastKeyValue(kfs, bone, Math.max(0, idxA));
    const poseB = b.bones[bone] ?? getLastKeyValue(kfs, bone, Math.max(0, idxB));
    // Leave unkeyed bones (especially elbows when omitted in Emotecraft) untouched!
    if (!poseA && !poseB) continue;

    const targetBone = mirror ? mirrorBoneName(bone) : bone;
    result.bones[targetBone] = {
      x: lerpNum(poseA?.x ?? 0, poseB?.x ?? 0, alpha) * returnScale,
      y: lerpNum(poseA?.y ?? 0, poseB?.y ?? 0, alpha) * returnScale * flip,
      z: lerpNum(poseA?.z ?? 0, poseB?.z ?? 0, alpha) * returnScale * flip,
      posX: lerpNum(poseA?.posX ?? 0, poseB?.posX ?? 0, alpha) * returnScale * flip,
      posY: lerpNum(poseA?.posY ?? 0, poseB?.posY ?? 0, alpha) * returnScale,
      posZ: lerpNum(poseA?.posZ ?? 0, poseB?.posZ ?? 0, alpha) * returnScale,
    };
  }

  return result;
}
