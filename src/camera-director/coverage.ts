import type { CameraCommand } from '../camera/cameraController';
import type { CompiledTimeline, TimelineCameraCue } from '../scenario-runner/types';
import { directionRulesStore, type CameraMotionKind } from './directionRulesStore';
import type { MomentMood, ShotSizePreset } from './types';

const COVERAGE_CYCLE: ShotSizePreset[] = ['wide', 'medium', 'close_up', 'medium'];

function pickMotionForCue(
  mood: MomentMood,
  hasWalkingActor: boolean,
  explicitMode: string
): { motion: CameraMotionKind; strength: number } {
  const rules = directionRulesStore.get().cameraMotionByMood;
  const mp = rules[mood] ?? rules.calm;
  if (explicitMode === 'pull_out') return { motion: 'pull_out', strength: mp.pullOutSpeed };
  if (explicitMode === 'pan') return { motion: 'pan', strength: mp.panSpeed };
  if (hasWalkingActor) return { motion: 'pan', strength: mp.panSpeed };
  if (mp.defaultMotion === 'push_in') return { motion: 'push_in', strength: mp.pushInSpeed };
  if (mp.defaultMotion === 'pull_out') return { motion: 'pull_out', strength: mp.pullOutSpeed };
  if (mp.defaultMotion === 'pan') return { motion: 'pan', strength: mp.panSpeed };
  if (mp.defaultMotion === 'drift') return { motion: 'drift', strength: mp.driftAmount };
  return { motion: 'none', strength: 0 };
}

/**
 * Enforces automatic shot coverage on a compiled timeline:
 * - No single shot holds longer than coverageRules.maxShotDurationSec (default 8s).
 * - Split beats respect coverageRules.minShotDurationSec (default 2s).
 * - Cycles establishing (wide) -> medium -> close_up/reaction -> return (medium/wide).
 * - Assigns subtle mood-driven in-shot camera motion (push_in / pull_out / pan / drift).
 */
export function applyAutoCoverageToTimeline(timeline: CompiledTimeline): TimelineCameraCue[] {
  const rules = directionRulesStore.get().coverageRules;
  const maxDur = Math.max(4, rules.maxShotDurationSec || 8);
  const minDur = Math.max(1.5, Math.min(maxDur * 0.5, rules.minShotDurationSec || 2));
  const totalDur = Math.max(0.5, timeline.duration || 0);

  if (!timeline.cameraCues || timeline.cameraCues.length === 0) {
    return [];
  }

  const out: TimelineCameraCue[] = [];
  const cues = timeline.cameraCues;

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    const start = cue.startTime;
    const end = i + 1 < cues.length ? cues[i + 1].startTime : Math.max(start + 0.5, totalDur);
    const span = Math.max(0.2, end - start);

    const activeActions = timeline.actions.filter(
      (a) => a.startTime < end && a.startTime + Math.max(0.1, a.duration) > start
    );
    const hasWalk = activeActions.some((a) => a.action === 'walk_to' || a.action === 'run');
    const primaryActor =
      cue.command.actor ??
      cue.command.focus?.find((id) => timeline.actorIds.includes(id)) ??
      activeActions.find((a) => timeline.actorIds.includes(a.actor))?.actor ??
      timeline.actorIds[0] ??
      'mark';
    const mood: MomentMood = cue.mood ?? cue.command.mood ?? 'calm';

    if (span <= maxDur + 0.05) {
      const m = pickMotionForCue(mood, hasWalk, cue.command.mode);
      const cmd: CameraCommand = {
        ...cue.command,
        duration: cue.command.duration ?? Number(span.toFixed(2)),
        motion: cue.command.motion ?? m.motion,
        motionStrength: cue.command.motionStrength ?? m.strength,
      };
      out.push({ ...cue, command: cmd });
      continue;
    }

    // Split overly long cue into balanced beats between minDur and maxDur
    const segCount = Math.max(2, Math.ceil(span / Math.max(minDur, maxDur - 1.0)));
    const segDur = span / segCount;

    for (let s = 0; s < segCount; s++) {
      const segStart = start + s * segDur;
      const segEnd = s === segCount - 1 ? end : segStart + segDur;
      const segLen = Math.max(minDur, segEnd - segStart);
      const segActions = timeline.actions.filter(
        (a) => a.startTime < segEnd && a.startTime + Math.max(0.1, a.duration) > segStart
      );
      const segWalk = segActions.some((a) => a.action === 'walk_to' || a.action === 'run');
      const segActor =
        segActions.find((a) => timeline.actorIds.includes(a.actor))?.actor ?? primaryActor;
      const segMood: MomentMood = segActions.find((a) => a.mood)?.mood ?? mood;
      const segDrama: number | undefined =
        segActions.reduce<number | undefined>((max, a) => (typeof a.drama === 'number' ? Math.max(max ?? 0, a.drama) : max), undefined) ??
        cue.drama;
      const segPrimaryAction =
        segActions.find((a) => Array.isArray(a.important) && a.important.length > 0) ?? segActions[0];
      const segStepIndex = segPrimaryAction?.stepIndex ?? cue.stepIndex;
      const segActionImportant = segPrimaryAction?.important?.filter(
        (id) => timeline.actorIds.includes(id) || id === 'bread' || id === 'mug' || id === 'wrench' || id === 'door' || id === 'door_east'
      );
      const segImportant =
        segActionImportant && segActionImportant.length > 0
          ? segActionImportant
          : [segActor];
      const segMotion = pickMotionForCue(segMood, segWalk, s === 0 ? cue.command.mode : 'auto');

      if (s === 0) {
        out.push({
          ...cue,
          stepIndex: segStepIndex,
          startTime: Number(segStart.toFixed(2)),
          mood: segMood,
          drama: segDrama,
          important: segActionImportant && segActionImportant.length > 0 ? segActionImportant : cue.important,
          command: {
            ...cue.command,
            actor: cue.command.actor ?? segActor,
            important: segActionImportant && segActionImportant.length > 0 ? segActionImportant : cue.command.important,
            mood: segMood,
            drama: segDrama,
            duration: Number(segLen.toFixed(2)),
            motion: cue.command.motion ?? segMotion.motion,
            motionStrength: cue.command.motionStrength ?? segMotion.strength,
          },
        });
      } else {
        let shotPreset: ShotSizePreset = COVERAGE_CYCLE[s % COVERAGE_CYCLE.length];
        if ((segDrama ?? 0) >= 0.72 && shotPreset === 'wide') shotPreset = 'medium';
        if (['tension', 'fear', 'sadness', 'tragedy', 'conflict'].includes(segMood) && shotPreset === 'wide') {
          shotPreset = 'medium';
        }
        const focusSet = new Set<string>(segImportant);
        if (focusSet.size === 0) focusSet.add(segActor);
        const actor2 = segImportant.find((id) => id !== segActor && timeline.actorIds.includes(id));
        out.push({
          stepIndex: segStepIndex,
          startTime: Number(segStart.toFixed(2)),
          mood: segMood,
          drama: segDrama,
          important: segImportant,
          command: {
            mode: 'auto',
            actor: segActor,
            actor2,
            focus: Array.from(focusSet),
            important: segImportant,
            mood: segMood,
            drama: segDrama,
            shot: shotPreset,
            duration: Number(segLen.toFixed(2)),
            motion: segMotion.motion,
            motionStrength: segMotion.strength,
            autoCoverage: true,
          },
        });
      }
    }
  }

  return out;
}
