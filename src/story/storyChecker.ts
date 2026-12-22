import { compileScenarioFromJson } from '../scenario-runner/compileScenario';
import type { StateMismatch, StoryPartFile } from './storyTypes';

const POS_EPS = 0.08;
const ROT_EPS = 0.12;
const NUM_EPS = 0.15;

/**
 * Compares end_state of part N with start_state of part N+1 and reports exact mismatches.
 */
export function comparePartStates(prev: StoryPartFile, next: StoryPartFile): StateMismatch[] {
  const out: StateMismatch[] = [];
  const a = prev.end_state;
  const b = next.start_state;
  const fromPart = prev.part;
  const toPart = next.part;

  if (a.map !== b.map) {
    out.push({
      fromPart,
      toPart,
      field: 'map',
      expected: a.map,
      actual: b.map,
    });
  }

  // Actors position, rotation, seated, and slots
  const actorIds = new Set([...Object.keys(a.actors ?? {}), ...Object.keys(b.actors ?? {})]);
  for (const id of actorIds) {
    const aa = a.actors?.[id];
    const bb = b.actors?.[id];
    if (!aa && bb) {
      out.push({
        fromPart,
        toPart,
        field: `actors.${id}`,
        expected: 'отсутствует',
        actual: `(${bb.x}, ${bb.y}, ${bb.z})`,
      });
      continue;
    }
    if (aa && !bb) {
      out.push({
        fromPart,
        toPart,
        field: `actors.${id}`,
        expected: `(${aa.x}, ${aa.y}, ${aa.z})`,
        actual: 'отсутствует',
      });
      continue;
    }
    if (!aa || !bb) continue;

    if (
      Math.abs(aa.x - bb.x) > POS_EPS ||
      Math.abs(aa.y - bb.y) > POS_EPS ||
      Math.abs(aa.z - bb.z) > POS_EPS
    ) {
      out.push({
        fromPart,
        toPart,
        field: `actors.${id}.pos`,
        expected: `(${aa.x.toFixed(2)}, ${aa.y.toFixed(2)}, ${aa.z.toFixed(2)})`,
        actual: `(${bb.x.toFixed(2)}, ${bb.y.toFixed(2)}, ${bb.z.toFixed(2)})`,
      });
    }

    if (
      typeof aa.rotationY === 'number' &&
      typeof bb.rotationY === 'number' &&
      Math.abs(aa.rotationY - bb.rotationY) > ROT_EPS
    ) {
      out.push({
        fromPart,
        toPart,
        field: `actors.${id}.rotationY`,
        expected: aa.rotationY.toFixed(2),
        actual: bb.rotationY.toFixed(2),
      });
    }

    if (Boolean(aa.seated) !== Boolean(bb.seated)) {
      out.push({
        fromPart,
        toPart,
        field: `actors.${id}.seated`,
        expected: String(Boolean(aa.seated)),
        actual: String(Boolean(bb.seated)),
      });
    }

    const slotKeys = new Set([
      ...Object.keys(aa.slots ?? {}),
      ...Object.keys(bb.slots ?? {}),
    ]);
    for (const sk of slotKeys) {
      const sv1 = aa.slots?.[sk] ?? null;
      const sv2 = bb.slots?.[sk] ?? null;
      if (sv1 !== sv2) {
        out.push({
          fromPart,
          toPart,
          field: `actors.${id}.slots.${sk}`,
          expected: sv1 ?? 'пусто',
          actual: sv2 ?? 'пусто',
        });
      }
    }
  }

  // Surface items
  const surfaceKeys = new Set([
    ...Object.keys(a.surfaces ?? {}),
    ...Object.keys(b.surfaces ?? {}),
  ]);
  for (const k of surfaceKeys) {
    const v1 = a.surfaces?.[k] ?? 'нет';
    const v2 = b.surfaces?.[k] ?? 'нет';
    if (v1 !== v2) {
      out.push({
        fromPart,
        toPart,
        field: `surfaces.${k}`,
        expected: v1,
        actual: v2,
      });
    }
  }

  // Lighting
  if (a.lighting?.time_of_day !== b.lighting?.time_of_day) {
    out.push({
      fromPart,
      toPart,
      field: 'lighting.time_of_day',
      expected: a.lighting?.time_of_day ?? 'не задано',
      actual: b.lighting?.time_of_day ?? 'не задано',
    });
  }
  const lampKeys = new Set([
    ...Object.keys(a.lighting?.lamps ?? {}),
    ...Object.keys(b.lighting?.lamps ?? {}),
  ]);
  for (const lk of lampKeys) {
    const l1 = a.lighting?.lamps?.[lk] ?? -1;
    const l2 = b.lighting?.lamps?.[lk] ?? -1;
    if (Math.abs(l1 - l2) > NUM_EPS) {
      out.push({
        fromPart,
        toPart,
        field: `lighting.lamps.${lk}`,
        expected: String(l1),
        actual: String(l2),
      });
    }
  }

  // Doors
  const doorKeys = new Set([...Object.keys(a.doors ?? {}), ...Object.keys(b.doors ?? {})]);
  for (const dk of doorKeys) {
    const d1 = a.doors?.[dk] ?? 0;
    const d2 = b.doors?.[dk] ?? 0;
    if (Math.abs(d1 - d2) > NUM_EPS) {
      out.push({
        fromPart,
        toPart,
        field: `doors.${dk}`,
        expected: d1.toFixed(2),
        actual: d2.toFixed(2),
      });
    }
  }

  return out;
}

/**
 * Checks silent-story constraints: zero "talk" actions and zero non-empty subtitles.
 */
export function checkSilentRules(part: StoryPartFile): string[] {
  const violations: string[] = [];
  for (const scene of part.scenes ?? []) {
    scene.steps?.forEach((step, idx) => {
      if (step.action === 'talk') {
        violations.push(`Сцена ${scene.id}, шаг #${idx + 1}: запрещённое действие "talk" в немой истории.`);
      }
      if (typeof step.subtitle === 'string' && step.subtitle.trim().length > 0) {
        violations.push(`Сцена ${scene.id}, шаг #${idx + 1}: запрещённые субтитры "${step.subtitle.slice(0, 32)}".`);
      }
    });
  }
  return violations;
}

/**
 * Compiles one part JSON and returns compile warnings, silent-rule violations, and duration.
 */
export function checkSinglePartStatic(part: StoryPartFile): {
  warnings: string[];
  silentViolations: string[];
  durationSec: number;
  soundCueCount: number;
} {
  const tl = compileScenarioFromJson(JSON.stringify(part));
  const warnings = tl.warnings.map((w) => w.message);
  const silentViolations = part.silent !== false ? checkSilentRules(part) : [];
  return {
    warnings,
    silentViolations,
    durationSec: tl.duration,
    soundCueCount: tl.soundCues?.length ?? 0,
  };
}
