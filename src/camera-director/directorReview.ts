import { buildThreeLevelReport, type ThreeLevelItem, type ThreeLevelReport } from '../diagnostics/threeLevelReport';
import { findBestCameraAnchor } from '../rooms/queries';
import type { ScenePassport } from '../rooms/types';
import type { ScenarioData, ScenarioStep } from '../scenario-runner/types';
import { directorLogStore } from './directorLog';
import { directionRulesStore } from './directionRulesStore';
import type { DirectorIssue, StoryCameraReport, ToneConflict } from './types';

export type DirectorPartStatus = 'ready' | 'needs_fix' | 'needs_human';

export interface DirectorReviewResult {
  partTitle: string;
  status: DirectorPartStatus;
  statusLabel: string;
  overallScore: number;
  errorCount: number;
  warnCount: number;
  toneHighConflicts: ToneConflict[];
  toneWarnings: ToneConflict[];
  issues: DirectorIssue[];
  stepScores: Array<{ stepIndex: number; timeSec: number; score: number; mood: string }>;
  threeLevelReport: ThreeLevelReport<unknown>;
  cameraReport: StoryCameraReport;
  reason?: string;
}

export interface DirectorAutoFixResult {
  attempts: number;
  status: DirectorPartStatus;
  finalPart: ScenarioData;
  finalReview: DirectorReviewResult;
  changesLog: string[];
  chosenVariantLabel: string;
  selectionReason: string;
  reason?: string;
}

function statusLabelFor(s: DirectorPartStatus): string {
  if (s === 'ready') return 'готова';
  if (s === 'needs_human') return 'нужен человек';
  return 'требует правок';
}

/**
 * Evaluates a StoryCameraReport produced by StoryPlayerEngine into a formal DirectorReviewResult.
 * A part receives status "ready" ("готова") ONLY if:
 * - errorCount === 0
 * - no high-severity tone conflicts
 * - overallScore >= 0.80
 * - no single step has score < 0.50
 */
export function buildDirectorReviewFromCameraReport(
  cameraReport: StoryCameraReport,
  recordInLog = true
): DirectorReviewResult {
  const issues: DirectorIssue[] = [];
  const toneHighConflicts: ToneConflict[] = [];
  const toneWarnings: ToneConflict[] = [];
  const stepScores: DirectorReviewResult['stepScores'] = [];

  for (const shot of cameraReport.shots) {
    stepScores.push({
      stepIndex: shot.stepIndex,
      timeSec: shot.startTime,
      score: shot.score,
      mood: shot.mood,
    });

    if (shot.direction) {
      for (const tc of shot.direction.toneConflicts) {
        if (tc.severity === 'high') toneHighConflicts.push(tc);
        else toneWarnings.push(tc);
      }
      for (const di of shot.direction.issues) {
        issues.push(di);
      }
    }

    // Surface critical framing reasons (< 0.50) as director errors
    if (shot.score < 0.5 && shot.reasons.length > 0) {
      issues.push({
        code: 'framing',
        severity: 'error',
        stepIndex: shot.stepIndex,
        timeSec: shot.startTime,
        message: `шаг ${shot.stepIndex}: низкая оценка кадра (${Math.round(shot.score * 100)}%) — ${shot.reasons[0]}`,
        fixHint: shot.alternatives[0]
          ? `Переставьте камеру: ${shot.alternatives[0].description}`
          : 'Выберите лучший ракурс из альтернатив',
      });
    }
  }

  // Sequence-level rhythm check: 5–9 shots per 30s
  const rr = directionRulesStore.get().rhythmRules;
  if (rr && cameraReport.shots.length > 0) {
    const lastEnd = cameraReport.shots[cameraReport.shots.length - 1].endTime;
    const totalDur = Math.max(5, lastEnd);
    if (totalDur >= 20) {
      const scaledMin = Math.max(1, Math.round((rr.minShotsPer30s * totalDur) / 30));
      const scaledMax = Math.max(scaledMin, Math.round((rr.maxShotsPer30s * totalDur) / 30));
      if (cameraReport.shots.length < scaledMin || cameraReport.shots.length > scaledMax) {
        issues.push({
          code: 'rhythm_violation',
          severity: 'warn',
          stepIndex: 1,
          timeSec: 0,
          message: `ритм: ${cameraReport.shots.length} планов на ${totalDur.toFixed(0)} с (норма ${scaledMin}–${scaledMax})`,
          fixHint: `Стройте часть из битов по ${rr.beatDurationSec[0]}–${rr.beatDurationSec[1]} с (setup → action → reaction)`,
        });
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warn').length;
  const overallScore = cameraReport.averageScore;
  const minStepScore = stepScores.length > 0 ? Math.min(...stepScores.map((s) => s.score)) : overallScore;

  const isReady =
    errorCount === 0 &&
    toneHighConflicts.length === 0 &&
    overallScore >= 0.8 &&
    minStepScore >= 0.5;
  const status: DirectorPartStatus = isReady ? 'ready' : 'needs_fix';

  const items: ThreeLevelItem[] = issues.map((i) => ({
    timeSec: i.timeSec,
    severity: i.severity,
    code: i.code,
    message: i.fixHint ? `${i.message}; ${i.fixHint}` : i.message,
  }));

  const threeLevelReport = buildThreeLevelReport(cameraReport.title || 'director', items, {
    status: statusLabelFor(status),
    overallScore,
    minStepScore,
    errorCount,
    warnCount,
    toneHighConflicts,
    toneWarnings,
    issues,
  });

  if (recordInLog && issues.length > 0) {
    directorLogStore.recordReview(cameraReport.title, issues);
  }

  const reasonParts: string[] = [];
  if (toneHighConflicts.length > 0) {
    reasonParts.push(`конфликт тона: ${toneHighConflicts[0].message}`);
  }
  if (errorCount > 0) {
    reasonParts.push(`ошибок: ${errorCount}`);
  }
  if (minStepScore < 0.5) {
    reasonParts.push(`слабый шаг ${Math.round(minStepScore * 100)}% < 50%`);
  }
  if (overallScore < 0.8) {
    reasonParts.push(`общий балл ${Math.round(overallScore * 100)}% < 80%`);
  }

  return {
    partTitle: cameraReport.title,
    status,
    statusLabel: statusLabelFor(status),
    overallScore,
    errorCount,
    warnCount,
    toneHighConflicts,
    toneWarnings,
    issues,
    stepScores,
    threeLevelReport,
    cameraReport,
    reason: reasonParts.length > 0 ? reasonParts.join('; ') : undefined,
  };
}

function findStepByGlobalIndex(part: ScenarioData, targetStepIndex: number): ScenarioStep | null {
  let idx = 0;
  for (const scene of part.scenes) {
    for (const step of scene.steps) {
      idx += 1;
      if (idx === targetStepIndex) return step;
    }
  }
  return null;
}

function altKey(stepIndex: number, pos: [number, number, number]): string {
  return `${stepIndex}:alt:${pos.map((v) => v.toFixed(2)).join(',')}`;
}

function applyOneAutoFixPass(
  part: ScenarioData,
  review: DirectorReviewResult,
  passport: ScenePassport | null,
  attempt: number,
  triedAnchors: Set<string>
): string[] {
  const changes: string[] = [];
  const handledSteps = new Set<number>();

  // 1. Fix tone conflicts by swapping facial expression / emote
  for (const issue of review.issues) {
    if (issue.code !== 'tone_conflict' || !issue.suggestedEmote) continue;
    const step = findStepByGlobalIndex(part, issue.stepIndex);
    if (step) {
      if (step.action === 'expression') {
        step.args = { ...(step.args ?? {}), type: issue.suggestedEmote };
        changes.push(`Попытка ${attempt}: шаг ${issue.stepIndex} — выражение заменено на «${issue.suggestedEmote}»`);
        continue;
      }
      if (step.action === 'emote') {
        step.args = { ...(step.args ?? {}), expression: issue.suggestedEmote, id: 'sad_slump', name: undefined };
        changes.push(`Попытка ${attempt}: шаг ${issue.stepIndex} — эмоция заменена на «${issue.suggestedEmote}»`);
        continue;
      }
    }
    for (const scene of part.scenes) {
      for (const s of scene.steps) {
        if (s.action === 'expression' && ['smile', 'laugh'].includes(String(s.args?.type || ''))) {
          s.args = { ...(s.args ?? {}), type: issue.suggestedEmote };
          changes.push(`Попытка ${attempt}: выражение «smile/laugh» заменено на «${issue.suggestedEmote}»`);
        } else if (s.action === 'emote' && ['smile', 'laugh'].includes(String(s.args?.expression || ''))) {
          s.args = { ...(s.args ?? {}), expression: issue.suggestedEmote, id: 'sad_slump', name: undefined };
          changes.push(`Попытка ${attempt}: эмоция заменена на «${issue.suggestedEmote}»`);
        }
      }
    }
  }

  // 1b. Apply blocking mark suggestions (moving an actor off camera→object sightline)
  for (const issue of review.issues) {
    if (
      (issue.code !== 'blocking_mark_suggested' && issue.code !== 'back_to_camera_blocking') ||
      !issue.suggestedMark
    ) {
      continue;
    }
    const sm = issue.suggestedMark;
    const mKey = `${issue.stepIndex}:mark:${sm.actorId}:${sm.markId}`;
    if (triedAnchors.has(mKey)) continue;
    triedAnchors.add(mKey);

    const step = findStepByGlobalIndex(part, issue.stepIndex);
    const startActor = part.start_state?.actors?.[sm.actorId];
    if (step && step.actor === sm.actorId && (step.action === 'walk_to' || step.action === 'turn')) {
      step.args = {
        ...(step.args ?? {}),
        x: sm.position[0],
        z: sm.position[2],
        rotationY: sm.lookYaw,
      };
      changes.push(
        `Попытка ${attempt}: шаг ${issue.stepIndex} — ${sm.actorLabel} на метке ${sm.markId}${sm.prevMarkId ? ` вместо ${sm.prevMarkId}` : ''}`
      );
      handledSteps.add(issue.stepIndex);
      continue;
    }
    if (startActor && !startActor.seated) {
      startActor.x = sm.position[0];
      startActor.y = sm.position[1];
      startActor.z = sm.position[2];
      startActor.rotationY = sm.lookYaw;
      changes.push(
        `Попытка ${attempt}: шаг ${issue.stepIndex} — ${sm.actorLabel} переставлен на метку ${sm.markId}${sm.prevMarkId ? ` вместо ${sm.prevMarkId}` : ''}`
      );
      handledSteps.add(issue.stepIndex);
      continue;
    }
    // Insert a quick walk_to right before or update target coordinates in step if appropriate
    if (step && step.camera && typeof step.camera === 'object') {
      const targetScene = part.scenes.find((sc) => sc.steps.includes(step));
      if (targetScene) {
        const sIdx = targetScene.steps.indexOf(step);
        if (sIdx >= 0) {
          targetScene.steps.splice(sIdx, 0, {
            t: Math.max(0, (typeof step.t === 'number' ? step.t : issue.timeSec) - 0.1),
            parallel: true,
            actor: sm.actorId,
            action: 'turn',
            args: { x: sm.position[0], z: sm.position[2], angleDeg: (sm.lookYaw * 180) / Math.PI },
            duration: 0.4,
          });
          changes.push(
            `Попытка ${attempt}: шаг ${issue.stepIndex} — ${sm.actorLabel} развёрнут на метке ${sm.markId}`
          );
          handledSteps.add(issue.stepIndex);
        }
      }
    }
  }

  // 2. Fix occluded / hidden important objects or poor framing using verified target-matching anchors or untried alternatives
  const priorityIssues = [...review.issues].sort((a, b) => {
    const rank = (c: string, sev: string) =>
      sev === 'error'
        ? c === 'void_detected' || c === 'important_occluded' || c === 'important_hidden' || c === 'back_too_large' || c === 'too_close_to_head'
          ? 0
          : 1
        : 2;
    return rank(a.code, a.severity) - rank(b.code, b.severity);
  });

  const fixableCamCodes = new Set([
    'important_hidden',
    'important_occluded',
    'important_tiny',
    'framing',
    'void_detected',
    'back_too_large',
    'too_close_to_head',
    'foreground_violation',
    'reaction_face_hidden',
    'camera_looking_outside',
    'head_too_tall',
    'action_unreadable',
    'wide_intro_too_long',
    'walk_framing',
  ]);
  for (const issue of priorityIssues) {
    if (handledSteps.has(issue.stepIndex)) continue;
    if (!fixableCamCodes.has(issue.code)) continue;
    if (
      issue.severity !== 'error' &&
      issue.code !== 'framing' &&
      issue.code !== 'action_unreadable' &&
      issue.code !== 'walk_framing' &&
      issue.code !== 'wide_intro_too_long'
    ) {
      continue;
    }

    const step = findStepByGlobalIndex(part, issue.stepIndex);
    const shot = review.cameraReport.shots.find((s) => s.stepIndex === issue.stepIndex);
    if (!step || !step.camera || typeof step.camera === 'string') continue;

    let applied = false;
    if (passport && issue.anchorId) {
      const aKey = `${issue.stepIndex}:anchor:${issue.anchorId}`;
      const anchor = passport.cameraAnchors.find((a) => a.id === issue.anchorId);
      if (anchor && !triedAnchors.has(aKey)) {
        triedAnchors.add(aKey);
        step.camera = {
          ...step.camera,
          mode: 'static',
          x: anchor.position[0],
          y: anchor.position[1],
          z: anchor.position[2],
          look_at: anchor.lookAt,
          fov: anchor.fov,
        };
        changes.push(`Попытка ${attempt}: шаг ${issue.stepIndex} — камера переведена в якорь «${anchor.id}»`);
        applied = true;
      }
    }

    if (!applied && shot && shot.alternatives.length > 0) {
      const alt = shot.alternatives.find((a) => !triedAnchors.has(altKey(issue.stepIndex, a.position)));
      if (alt) {
        triedAnchors.add(altKey(issue.stepIndex, alt.position));
        step.camera = {
          ...step.camera,
          mode: 'static',
          x: alt.position[0],
          y: alt.position[1],
          z: alt.position[2],
          look_at: alt.lookAt,
          fov: alt.fov,
        };
        changes.push(`Попытка ${attempt}: шаг ${issue.stepIndex} — камера заменена на альтернативу #${alt.rank} (${Math.round(alt.score * 100)}%)`);
        applied = true;
      }
    }

    if (!applied && passport && issue.severity === 'error') {
      const fallback = findBestCameraAnchor(passport, undefined, ['table_close', 'corner', 'wide'], undefined, false);
      const fKey = fallback ? `${issue.stepIndex}:anchor:${fallback.id}` : '';
      if (fallback && !triedAnchors.has(fKey)) {
        triedAnchors.add(fKey);
        step.camera = {
          ...step.camera,
          mode: 'static',
          x: fallback.position[0],
          y: fallback.position[1],
          z: fallback.position[2],
          look_at: fallback.lookAt,
          fov: fallback.fov,
        };
        changes.push(`Попытка ${attempt}: шаг ${issue.stepIndex} — резервный якорь «${fallback.id}»`);
        applied = true;
      }
    }

    if (applied) handledSteps.add(issue.stepIndex);
  }

  // 3. Gently improve emotion_plan_mismatch steps when no higher-priority error handled them
  for (const issue of review.issues) {
    if (handledSteps.has(issue.stepIndex)) continue;
    if (issue.code !== 'emotion_plan_mismatch') continue;

    const step = findStepByGlobalIndex(part, issue.stepIndex);
    const shot = review.cameraReport.shots.find((s) => s.stepIndex === issue.stepIndex);
    if (!step || !step.camera || typeof step.camera === 'string' || !shot || shot.alternatives.length === 0) continue;

    const alt = shot.alternatives.find(
      (a) => !triedAnchors.has(altKey(issue.stepIndex, a.position)) && a.score >= Math.max(0.72, shot.score + 0.03)
    );
    if (alt) {
      triedAnchors.add(altKey(issue.stepIndex, alt.position));
      step.camera = {
        ...step.camera,
        mode: 'static',
        x: alt.position[0],
        y: alt.position[1],
        z: alt.position[2],
        look_at: alt.lookAt,
        fov: alt.fov,
      };
      changes.push(`Попытка ${attempt}: шаг ${issue.stepIndex} — план под эмоцию улучшен (альтернатива #${alt.rank}, ${Math.round(alt.score * 100)}%)`);
      handledSteps.add(issue.stepIndex);
    }
  }

  return changes;
}

function isBetterReview(cand: DirectorReviewResult, best: DirectorReviewResult): boolean {
  if (cand.status === 'ready' && best.status !== 'ready') return true;
  if (cand.status !== 'ready' && best.status === 'ready') return false;
  if (cand.toneHighConflicts.length !== best.toneHighConflicts.length) {
    return cand.toneHighConflicts.length < best.toneHighConflicts.length;
  }
  if (cand.errorCount !== best.errorCount) {
    return cand.errorCount < best.errorCount;
  }
  if (cand.overallScore > best.overallScore + 0.002) return true;
  if (Math.abs(cand.overallScore - best.overallScore) <= 0.002 && cand.warnCount < best.warnCount) return true;
  return false;
}

/**
 * Runs director.review() up to maxAttempts (default 3) with deterministic auto-fixes.
 * Always returns the BEST variant including the original — never a worse final attempt.
 */
export function runDirectorAutoFixLoop(
  initialPart: ScenarioData,
  evaluatePartFn: (part: ScenarioData) => StoryCameraReport,
  passport: ScenePassport | null,
  maxAttempts = 3
): DirectorAutoFixResult {
  let working: ScenarioData = JSON.parse(JSON.stringify(initialPart)) as ScenarioData;
  const changesLog: string[] = [];
  const triedAnchors = new Set<string>();
  const initialReview = buildDirectorReviewFromCameraReport(evaluatePartFn(working), true);
  let lastReview = initialReview;

  if (initialReview.status === 'ready') {
    return {
      attempts: 1,
      status: 'ready',
      finalPart: working,
      finalReview: initialReview,
      changesLog: ['Проверка с 1-й попытки: всё чисто, статус «готова».'],
      chosenVariantLabel: 'исходный',
      selectionReason: `Исходный вариант уже проходит все критерии (${Math.round(initialReview.overallScore * 100)}%, 0 ошибок).`,
    };
  }

  let bestWorking: ScenarioData = JSON.parse(JSON.stringify(working)) as ScenarioData;
  let bestReview = initialReview;
  let bestLabel = 'исходный';
  let bestReason = `Сохранили исходный вариант (${Math.round(initialReview.overallScore * 100)}%, ошибок: ${initialReview.errorCount}), так как попытки не дали лучшего результата.`;
  let attemptsDone = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    attemptsDone = attempt;
    const candidate: ScenarioData = JSON.parse(JSON.stringify(working)) as ScenarioData;
    const changes = applyOneAutoFixPass(candidate, lastReview, passport, attempt, triedAnchors);
    changesLog.push(...changes);
    if (changes.length === 0) break;

    const candidateReview = buildDirectorReviewFromCameraReport(evaluatePartFn(candidate), false);
    const improved = isBetterReview(candidateReview, bestReview);

    working = candidate;
    lastReview = candidateReview;

    if (improved) {
      bestWorking = JSON.parse(JSON.stringify(candidate)) as ScenarioData;
      bestReview = candidateReview;
      bestLabel = `попытка ${attempt}`;
      bestReason = `Выбрана попытка ${attempt}: ${Math.round(candidateReview.overallScore * 100)}% (было ${Math.round(initialReview.overallScore * 100)}%), ошибок: ${candidateReview.errorCount} (было ${initialReview.errorCount}), предупр.: ${candidateReview.warnCount}.`;
    }

    if (candidateReview.status === 'ready') {
      return {
        attempts: attempt,
        status: 'ready',
        finalPart: candidate,
        finalReview: candidateReview,
        changesLog,
        chosenVariantLabel: `попытка ${attempt}`,
        selectionReason: bestReason,
      };
    }
  }

  const finalReason = bestReview.reason || 'Не удалось достичь статуса «готова» за 3 попытки';
  const finalReview: DirectorReviewResult = {
    ...bestReview,
    status: 'needs_human',
    statusLabel: 'требует правок',
    reason: finalReason,
  };
  return {
    attempts: attemptsDone || maxAttempts,
    status: 'needs_human',
    finalPart: bestWorking,
    finalReview,
    changesLog,
    chosenVariantLabel: bestLabel,
    selectionReason: bestReason,
    reason: finalReason,
  };
}

export const director = {
  review: buildDirectorReviewFromCameraReport,
  autoFixAndReview: runDirectorAutoFixLoop,
};
