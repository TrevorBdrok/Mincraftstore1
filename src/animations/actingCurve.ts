/**
 * Shared acting curve utilities implementing:
 * - acting_gain (default 1.3) to amplify gestures/poses for clear silent storytelling
 * - anticipation (замах) before primary beat
 * - overshoot (перелёт) past peak pose
 * - readable pose hold (0.3–0.5s) before easing out
 */

export const DEFAULT_ACTING_GAIN = 1.3;

export interface ActingCurveOptions {
  /** Fraction of duration (or clamped to seconds) spent in anticipation dip */
  anticipationFrac?: number;
  /** Magnitude of reverse anticipation dip (positive number, e.g. 0.14) */
  anticipationAmp?: number;
  /** Fraction at end of ramp-in to overshoot past 1.0 */
  overshootAmp?: number;
  /** Target hold duration in seconds (clamped 0.3–0.5s when step is long enough) */
  holdSec?: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smooth(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * Computes a pose envelope curve with:
 * 1) Anticipation dip (< 0)
 * 2) Fast drive into overshoot (> 1)
 * 3) Hold plateau (1.0 for ~0.3–0.5s or proportional when duration is short)
 * 4) Smooth settle back to 0
 */
export function computeActingEnvelope(
  progress: number,
  durationSec: number,
  opts?: ActingCurveOptions
): number {
  const p = clamp01(progress);
  const dur = Math.max(0.25, durationSec);
  const antAmp = opts?.anticipationAmp ?? 0.15;
  const overAmp = opts?.overshootAmp ?? 0.16;

  // Anticipation lasts ~10–14% of step (capped to 0.25s)
  const antDur = Math.min(0.25, Math.max(0.06, dur * (opts?.anticipationFrac ?? 0.12)));
  const antEnd = antDur / dur;

  // Attack + overshoot lasts ~14% of step
  const atkDur = Math.min(0.32, Math.max(0.08, dur * 0.16));
  const atkEnd = Math.min(0.52, antEnd + atkDur / dur);

  // Settle out lasts ~22% (capped to 0.45s)
  const settleDur = Math.min(0.45, Math.max(0.1, dur * 0.22));
  const settleStart = Math.max(atkEnd + 0.05, 1 - settleDur / dur);

  // Ensure a readable pose hold (0.3–0.5s when step permits)
  const desiredHold = Math.min(0.5, Math.max(0.3, opts?.holdSec ?? 0.38));
  const overEnd = Math.min(
    Math.max(atkEnd + 0.04, settleStart - Math.min(desiredHold / dur, 0.35)),
    atkEnd + Math.min(0.18, 0.14 / dur)
  );

  if (p < antEnd) {
    const k = p / Math.max(1e-4, antEnd);
    return -antAmp * Math.sin(k * Math.PI);
  }
  if (p < atkEnd) {
    const k = (p - antEnd) / Math.max(1e-4, atkEnd - antEnd);
    // Accelerate into peak overshoot
    return smooth(k) * (1 + overAmp);
  }
  if (p < overEnd) {
    const k = (p - atkEnd) / Math.max(1e-4, overEnd - atkEnd);
    return 1 + overAmp * (1 - smooth(k));
  }
  if (p < settleStart) {
    // Readable hold at full pose
    return 1.0;
  }
  const k = (p - settleStart) / Math.max(1e-4, 1 - settleStart);
  return 1 - smooth(k);
}

/**
 * Scales a signed rotation/offset value by actingGain while capping extreme values
 * so joints never flip unnaturally.
 */
export function scaleActing(value: number, actingGain = DEFAULT_ACTING_GAIN, maxAbs = 2.9): number {
  const g = Number.isFinite(actingGain) ? Math.max(0.5, Math.min(2.2, actingGain)) : DEFAULT_ACTING_GAIN;
  const scaled = value * g;
  return Math.max(-maxAbs, Math.min(maxAbs, scaled));
}

/**
 * Computes a deterministic double-take curve (look -> crisp pause -> recoil + wider turn/nod).
 * Returns normalized values:
 * - headYaw: signed turn multiplier (-1..1)
 * - headPitch: signed nod/tilt multiplier
 * - recoil: 0..1 body pull-back
 */
export function sampleDoubleTake(progress: number): {
  headYaw: number;
  headPitch: number;
  recoil: number;
} {
  const p = clamp01(progress);
  if (p < 0.18) {
    // Initial glance toward stimulus
    const k = smooth(p / 0.18);
    return { headYaw: k * 0.52, headPitch: -k * 0.05, recoil: 0 };
  }
  if (p < 0.34) {
    // Look briefly away (before brain registers!)
    const k = smooth((p - 0.18) / 0.16);
    return { headYaw: 0.52 * (1 - k) - 0.18 * k, headPitch: 0.04 * k, recoil: 0 };
  }
  if (p < 0.44) {
    // Beat / freeze anticipation
    return { headYaw: -0.18, headPitch: 0.05, recoil: 0.06 };
  }
  if (p < 0.56) {
    // Snap back with overshoot + sharp recoil
    const k = smooth((p - 0.44) / 0.12);
    return {
      headYaw: -0.18 + (1.14 + 0.18) * k,
      headPitch: 0.05 - 0.24 * k,
      recoil: 0.06 + 1.08 * k,
    };
  }
  if (p < 0.80) {
    // Hold double-take + subtle micro-nod
    const k = (p - 0.56) / 0.24;
    const settle = smooth(Math.min(1, k * 2.5));
    const nod = Math.sin(k * Math.PI * 2) * 0.07;
    return {
      headYaw: 1.14 - 0.14 * settle,
      headPitch: -0.19 + 0.05 * settle + nod,
      recoil: 1.14 - 0.18 * settle,
    };
  }
  // Ease out cleanly
  const k = smooth((p - 0.80) / 0.20);
  return {
    headYaw: 1.0 * (1 - k),
    headPitch: -0.14 * (1 - k),
    recoil: 0.96 * (1 - k),
  };
}
