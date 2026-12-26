import type { MomentMood } from './types';

export interface MoodLightProfile {
  /** RGB tint multipliers applied to actors, held items, and mood fog */
  rgb: [number, number, number];
  /** Subtle overall brightness multiplier (0.5..1.25) */
  exposure: number;
  /** Fog tint hex (mixed subtly with scene base fog) */
  fogHex: number;
  /** Fog mix weight (0..0.45) */
  fogMix: number;
}

/**
 * Tasteful, subtle cinematic lighting multipliers per story mood.
 * Keeps Minecraft voxel lighting readable while giving tension/fear cool contrast
 * and warmth/reveal a gentle amber glow.
 */
export const MOOD_LIGHT_PROFILES: Record<MomentMood, MoodLightProfile> = {
  calm: { rgb: [1.0, 1.0, 1.0], exposure: 1.0, fogHex: 0x1b2230, fogMix: 0.0 },
  warmth: { rgb: [1.14, 1.03, 0.84], exposure: 1.04, fogHex: 0x3b2c1d, fogMix: 0.22 },
  comedy: { rgb: [1.08, 1.07, 0.94], exposure: 1.08, fogHex: 0x2f332c, fogMix: 0.08 },
  tension: { rgb: [0.68, 0.80, 1.12], exposure: 0.86, fogHex: 0x121c2d, fogMix: 0.30 },
  fear: { rgb: [0.58, 0.72, 1.12], exposure: 0.78, fogHex: 0x0d1324, fogMix: 0.36 },
  sadness: { rgb: [0.66, 0.78, 1.08], exposure: 0.84, fogHex: 0x141b29, fogMix: 0.28 },
  tragedy: { rgb: [0.60, 0.70, 1.06], exposure: 0.80, fogHex: 0x0f1522, fogMix: 0.34 },
  emotion: { rgb: [0.84, 0.86, 0.98], exposure: 0.94, fogHex: 0x181f2c, fogMix: 0.16 },
  reveal: { rgb: [1.1, 1.0, 0.88], exposure: 1.04, fogHex: 0x2d241c, fogMix: 0.16 },
  action: { rgb: [0.96, 0.96, 1.02], exposure: 1.0, fogHex: 0x181d28, fogMix: 0.1 },
  transition: { rgb: [0.96, 0.96, 0.98], exposure: 0.98, fogHex: 0x171c26, fogMix: 0.06 },
};

export function getMoodLightProfile(mood: MomentMood | undefined): MoodLightProfile {
  if (!mood) return MOOD_LIGHT_PROFILES.calm;
  return MOOD_LIGHT_PROFILES[mood] ?? MOOD_LIGHT_PROFILES.calm;
}

export function applyMoodToLightSample(
  sample: { r: number; g: number; b: number; sky: number; block: number },
  mood: MomentMood | undefined
): { r: number; g: number; b: number; sky: number; block: number } {
  const p = getMoodLightProfile(mood);
  const clamp = (v: number) => Math.max(0.08, Math.min(1.0, v));
  const clampLvl = (v: number) => Math.max(0, Math.min(15, v));
  return {
    r: clamp(sample.r * p.rgb[0] * p.exposure),
    g: clamp(sample.g * p.rgb[1] * p.exposure),
    b: clamp(sample.b * p.rgb[2] * p.exposure),
    sky: clampLvl(sample.sky * p.exposure),
    block: clampLvl(sample.block * p.exposure),
  };
}
