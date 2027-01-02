import { ANIMATIONS } from '../animations';
import type { CameraCommand } from '../camera/cameraController';
import { applyAutoCoverageToTimeline } from '../camera-director/coverage';
import { emoteLibraryStore, emoteRegistry } from '../emotes';
import type { TimeOfDay } from '../world/types';
import type {
  CameraStepValue,
  CompiledTimeline,
  ScenarioData,
  ScenarioStep,
  ScenarioWarning,
  TimelineAction,
  TimelineCameraCue,
  TimelineFxEvent,
  TimelineSceneCue,
  TimelineSoundCue,
  TimelineSubtitle,
} from './types';
import { DEFAULT_ACTING_GAIN } from '../animations/actingCurve';
import { findProp } from '../catalog/propCatalog';

function normalizeCameraCommand(value: CameraStepValue, fallbackLookAt?: unknown): CameraCommand {
  if (typeof value === 'string') {
    return { mode: value };
  }
  const mode = value.mode ?? (typeof value.x === 'number' ? 'static' : value.focus ? 'auto' : 'wide');
  return {
    mode,
    actor: value.actor,
    actor2: value.actor2,
    focus: Array.isArray(value.focus) ? value.focus.filter((f): f is string => typeof f === 'string') : undefined,
    important: Array.isArray(value.important) ? value.important.filter((f): f is string => typeof f === 'string') : undefined,
    mood: value.mood,
    drama: typeof value.drama === 'number' && Number.isFinite(value.drama) ? Math.max(0, Math.min(1, value.drama)) : undefined,
    shot: value.shot === 'extreme_close' ? 'close_up' : value.shot,
    delay: value.delay,
    duration: value.duration,
    x: value.x,
    y: value.y,
    z: value.z,
    fromX: value.from?.[0],
    fromY: value.from?.[1],
    fromZ: value.from?.[2],
    toX: value.to?.[0],
    toY: value.to?.[1],
    toZ: value.to?.[2],
    panYawStart: typeof value.pan_from_deg === 'number' ? (value.pan_from_deg * Math.PI) / 180 : undefined,
    panYawEnd: typeof value.pan_to_deg === 'number' ? (value.pan_to_deg * Math.PI) / 180 : undefined,
    lookAt: value.look_at ?? fallbackLookAt,
    fov: value.fov,
  };
}

function getDefaultDuration(step: ScenarioStep): number {
  if (typeof step.duration === 'number' && Number.isFinite(step.duration) && step.duration >= 0) {
    return step.duration;
  }
  if (step.action && ANIMATIONS[step.action]) {
    return ANIMATIONS[step.action].defaultDuration;
  }
  if (step.subtitle) {
    // Estimate reading time when duration is omitted
    return Math.max(2.2, Math.min(6.0, step.subtitle.length * 0.08));
  }
  if (step.camera) {
    return 0;
  }
  return 1.5;
}

/**
 * Parses and compiles raw JSON text into a deterministic playback timeline.
 * Unknown actions never crash playback: they emit "нужна анимация: <имя>" warnings and are skipped.
 */
export function compileScenarioFromJson(jsonText: string): CompiledTimeline {
  const warnings: ScenarioWarning[] = [];

  let data: ScenarioData;
  try {
    data = JSON.parse(jsonText) as ScenarioData;
  } catch (err) {
    return {
      title: 'Ошибка JSON',
      duration: 0,
      actorIds: ['mark'],
      scenes: [],
      actions: [],
      subtitles: [],
      cameraCues: [{ stepIndex: 0, startTime: 0, command: { mode: 'wide' } }],
      warnings: [
        {
          id: 'parse_error',
          kind: 'parse_error',
          message: `Ошибка синтаксиса JSON: ${err instanceof Error ? err.message : 'неверный формат'}`,
        },
      ],
    };
  }

  if (!data || !Array.isArray(data.scenes) || data.scenes.length === 0) {
    return {
      title: data?.title || 'Пустой сценарий',
      chapter: data?.chapter,
      duration: 0,
      actorIds: ['mark'],
      scenes: [],
      actions: [],
      subtitles: [],
      cameraCues: [{ stepIndex: 0, startTime: 0, command: { mode: 'wide' } }],
      warnings: [
        {
          id: 'no_scenes',
          kind: 'invalid_step',
          message: 'В сценарии отсутствует непустой массив "scenes".',
        },
      ],
    };
  }

  const scenes: TimelineSceneCue[] = [];
  const actions: TimelineAction[] = [];
  const subtitles: TimelineSubtitle[] = [];
  const soundCues: TimelineSoundCue[] = [];
  const fxEvents: TimelineFxEvent[] = [];
  const cameraCues: TimelineCameraCue[] = [];
  const locationDirectives: NonNullable<CompiledTimeline['locationDirectives']> = [];
  const actorSet = new Set<string>();
  const scenarioActingGain =
    typeof data.acting_gain === 'number' && Number.isFinite(data.acting_gain)
      ? Math.max(0.5, Math.min(2.2, data.acting_gain))
      : DEFAULT_ACTING_GAIN;

  let globalTime = 0;
  let globalStepIndex = 0;

  // Validate start_state surface props and actor slot items against the strict catalog
  const seenMissingProps = new Set<string>();
  const checkCatalogProp = (rawName: string, stepIndex?: number, contextDesc?: string) => {
    const trimmed = rawName.trim();
    if (!trimmed) return;
    const found = findProp(trimmed);
    if (!found.found) {
      const key = `${stepIndex ?? 0}:${trimmed.toLowerCase()}`;
      if (seenMissingProps.has(key)) return;
      seenMissingProps.add(key);
      warnings.push({
        id: `missing_prop_${stepIndex ?? 0}_${trimmed}`,
        stepIndex,
        kind: 'missing_prop',
        message: `${found.missingRequest || `нужна модель: ${trimmed}`}${contextDesc ? ` (${contextDesc})` : ''}`,
      });
    }
  };

  if (data.start_state?.surfaces) {
    for (const [propKey, surfaceId] of Object.entries(data.start_state.surfaces)) {
      checkCatalogProp(propKey, 0, `поверхность ${surfaceId}`);
    }
  }
  if (data.start_state?.actors) {
    for (const [actorId, actorState] of Object.entries(data.start_state.actors)) {
      const slots = (actorState as unknown as { slots?: Record<string, string | null> })?.slots;
      if (!slots) continue;
      for (const [slotId, itemName] of Object.entries(slots)) {
        if (typeof itemName === 'string' && itemName.trim()) {
          checkCatalogProp(itemName, 0, `слот ${actorId}.${slotId}`);
        }
      }
    }
  }

  for (const scene of data.scenes) {
    const sceneStart = globalTime;
    const sceneId = scene.id || `scene_${scenes.length + 1}`;
    const mapId = scene.map || 'room_01';
    const timeOfDay: TimeOfDay =
      scene.time_of_day === 'day' ||
      scene.time_of_day === 'sunset' ||
      scene.time_of_day === 'dawn' ||
      scene.time_of_day === 'night'
        ? scene.time_of_day
        : 'night';

    let cursor = 0;
    let lastStepStart = 0;
    let sceneMaxEnd = 0;

    const steps = Array.isArray(scene.steps) ? scene.steps : [];

    for (const step of steps) {
      globalStepIndex += 1;
      const idx = globalStepIndex;

      if (!step || typeof step !== 'object') {
        warnings.push({
          id: `invalid_${idx}`,
          stepIndex: idx,
          kind: 'invalid_step',
          message: `Шаг #${idx} пропущен: ожидался объект.`,
        });
        continue;
      }

      const startLocal =
        typeof step.t === 'number' && Number.isFinite(step.t) && step.t >= 0
          ? step.t
          : step.parallel
            ? lastStepStart
            : cursor;

      const stepDuration = getDefaultDuration(step);
      const stepStartAbs = sceneStart + startLocal;

      const stepImportant = Array.isArray(step.important)
        ? step.important.filter((x): x is string => typeof x === 'string')
        : undefined;
      const stepMood = step.mood;
      const stepDrama =
        typeof step.drama === 'number' && Number.isFinite(step.drama)
          ? Math.max(0, Math.min(1, step.drama))
          : undefined;

      // Handle camera cue
      if (step.camera) {
        const normCam = normalizeCameraCommand(step.camera, step.look_at);
        if (stepImportant && !normCam.important) normCam.important = stepImportant;
        if (stepMood && !normCam.mood) normCam.mood = stepMood;
        if (stepDrama !== undefined && normCam.drama === undefined) normCam.drama = stepDrama;
        const rawCamShot = typeof step.camera === 'object' ? step.camera.shot : undefined;
        const rawCamFade = typeof step.camera === 'object' ? step.camera.fade : undefined;
        const cueShotTag = step.shot ?? rawCamShot;
        const cueFade = step.fade ?? rawCamFade;
        cameraCues.push({
          stepIndex: idx,
          startTime: stepStartAbs,
          command: normCam,
          important: normCam.important ?? stepImportant,
          mood: normCam.mood ?? stepMood,
          drama: normCam.drama ?? stepDrama,
          fade: cueFade,
          shotTag: cueShotTag,
        });
      }

      // Handle actor action
      if (step.action) {
        const actorId = step.actor || 'mark';
        actorSet.add(actorId);

        const def = ANIMATIONS[step.action];
        if (!def) {
          warnings.push({
            id: `missing_anim_${idx}_${step.action}`,
            stepIndex: idx,
            kind: 'missing_animation',
            message: `нужна анимация: ${step.action}`,
          });
          // Skip unknown animation step cleanly without crashing
          // Still show subtitle if attached to the step so story context isn't lost
          if (step.subtitle) {
            subtitles.push({
              stepIndex: idx,
              text: step.subtitle,
              speaker: step.narrator ? undefined : actorId,
              narrator: Boolean(step.narrator),
              startTime: stepStartAbs,
              endTime: stepStartAbs + stepDuration,
            });
          }
          if (!step.parallel && typeof step.t !== 'number') {
            lastStepStart = startLocal;
          }
          continue;
        }

        if (step.action === 'emote') {
          const reqName =
            typeof step.args?.name === 'string'
              ? step.args.name
              : typeof step.args?.id === 'string'
                ? step.args.id
                : '';
          const idxLoaded = emoteLibraryStore.getIndex() !== null;
          if (reqName && idxLoaded) {
            const check = emoteLibraryStore.canUseInStory(reqName);
            if (!check.ok && !emoteRegistry.get(reqName)) {
              warnings.push({
                id: `missing_emote_${idx}_${reqName}`,
                stepIndex: idx,
                kind: 'missing_animation',
                message: check.reason || `нужна эмоция: ${reqName}`,
              });
            } else if (!check.ok) {
              const entry = emoteLibraryStore.getEntry(reqName);
              if (entry && (entry.category === 'meme' || !entry.verified)) {
                warnings.push({
                  id: `unverified_emote_${idx}_${reqName}`,
                  stepIndex: idx,
                  kind: 'missing_animation',
                  message: check.reason || `нужна эмоция: ${reqName}`,
                });
              }
            }
          } else if (reqName && !emoteRegistry.get(reqName)) {
            warnings.push({
              id: `missing_emote_${idx}_${reqName}`,
              stepIndex: idx,
              kind: 'missing_animation',
              message: `нужна эмоция: ${reqName}`,
            });
          }
        }

        if (
          step.args &&
          typeof step.args.item === 'string' &&
          (step.action === 'pick_up' ||
            step.action === 'use' ||
            step.action === 'put_down' ||
            step.action === 'place_on' ||
            step.action === 'stow' ||
            step.action === 'give')
        ) {
          checkCatalogProp(step.args.item, idx, `${actorId}: ${step.action}`);
        }

        actions.push({
          stepIndex: idx,
          sceneId,
          actor: actorId,
          action: step.action,
          args: step.args,
          startTime: stepStartAbs,
          duration: stepDuration,
          actingGain:
            typeof step.acting_gain === 'number' && Number.isFinite(step.acting_gain)
              ? Math.max(0.5, Math.min(2.2, step.acting_gain))
              : scenarioActingGain,
          important: stepImportant,
          mood: stepMood,
          drama: stepDrama,
        });
      } else if (step.actor) {
        actorSet.add(step.actor);
      }

      // Handle placeholder sound cue / sfx / music markers (exported in report.json)
      if (step.sound_cue) {
        if (typeof step.sound_cue === 'string') {
          soundCues.push({ stepIndex: idx, kind: 'sound_cue', id: step.sound_cue, time: stepStartAbs });
        } else {
          soundCues.push({
            stepIndex: idx,
            kind: 'sound_cue',
            id: step.sound_cue.id,
            label: step.sound_cue.label,
            volume: step.sound_cue.volume,
            time: stepStartAbs,
          });
        }
      }
      if (step.sfx) {
        if (typeof step.sfx === 'string') {
          soundCues.push({ stepIndex: idx, kind: 'sfx', id: step.sfx, time: stepStartAbs });
        } else {
          soundCues.push({
            stepIndex: idx,
            kind: 'sfx',
            id: step.sfx.id,
            label: step.sfx.label,
            volume: step.sfx.volume,
            time: stepStartAbs,
          });
        }
      }
      if (step.music) {
        if (typeof step.music === 'string') {
          soundCues.push({ stepIndex: idx, kind: 'music', id: step.music, time: stepStartAbs });
        } else {
          soundCues.push({
            stepIndex: idx,
            kind: 'music',
            id: step.music.id,
            label: step.music.label,
            volume: step.music.volume,
            time: stepStartAbs,
          });
        }
      }

      // Handle explicit cubic particle FX events
      if (step.fx) {
        const fxDur = Math.max(0.6, stepDuration || 1.5);
        if (typeof step.fx === 'string') {
          fxEvents.push({
            stepIndex: idx,
            kind: step.fx,
            actor: step.actor,
            startTime: stepStartAbs,
            endTime: stepStartAbs + fxDur,
          });
        } else {
          fxEvents.push({
            stepIndex: idx,
            kind: step.fx.kind,
            actor: step.actor,
            target: step.fx.target,
            intensity: step.fx.intensity,
            startTime: stepStartAbs,
            endTime: stepStartAbs + fxDur,
          });
        }
      }

      // Handle subtitle
      if (step.subtitle && step.subtitle.trim().length > 0) {
        subtitles.push({
          stepIndex: idx,
          text: step.subtitle.trim(),
          speaker: step.narrator ? undefined : step.actor,
          narrator: Boolean(step.narrator),
          startTime: stepStartAbs,
          endTime: stepStartAbs + (stepDuration > 0 ? stepDuration : 2.5),
        });
      }

      const endLocal = startLocal + stepDuration;
      if (endLocal > sceneMaxEnd) sceneMaxEnd = endLocal;

      lastStepStart = startLocal;
      if (!step.parallel) {
        cursor = Math.max(cursor, endLocal);
      }
    }

    const sceneSpawn = [...(scene.spawn ?? [])];
    let sceneLoc = scene.location;
    let sceneBg = scene.background;
    let sceneCrowd = scene.crowd;
    for (const st of scene.steps) {
      if (st?.location && !sceneLoc) sceneLoc = st.location;
      if (st?.spawn) sceneSpawn.push(...st.spawn);
      if (st?.background && !sceneBg) sceneBg = st.background;
      if (st?.crowd && !sceneCrowd) sceneCrowd = st.crowd;
    }
    if (sceneLoc) {
      locationDirectives.push({
        sceneId,
        template: sceneLoc.template,
        theme: sceneLoc.theme,
        time: sceneLoc.time ?? timeOfDay,
        weather: sceneLoc.weather,
        spawn: sceneSpawn,
        background: sceneBg,
        crowd: sceneCrowd,
      });
    }

    const sceneDuration = Math.max(sceneMaxEnd, cursor, 1.0);
    scenes.push({
      id: sceneId,
      map: mapId,
      timeOfDay,
      startTime: sceneStart,
      endTime: sceneStart + sceneDuration,
    });
    globalTime += sceneDuration;
  }

  if (cameraCues.length === 0) {
    cameraCues.push({ stepIndex: 0, startTime: 0, command: { mode: 'wide' } });
  } else {
    cameraCues.sort((a, b) => a.startTime - b.startTime);
  }

  actions.sort((a, b) => a.startTime - b.startTime || a.stepIndex - b.stepIndex);
  subtitles.sort((a, b) => a.startTime - b.startTime);

  if (actorSet.size === 0) {
    actorSet.add('mark');
  }

  const compiled: CompiledTimeline = {
    chapter: data.chapter,
    title: data.title || 'Без названия',
    duration: Math.max(globalTime, 0.1),
    actingGain: scenarioActingGain,
    actorIds: Array.from(actorSet),
    scenes,
    actions,
    subtitles,
    soundCues,
    fxEvents,
    cameraCues,
    warnings,
    initialActors: data.start_state?.actors,
    initialSurfaces: data.start_state?.surfaces,
    locationDirectives,
  };
  compiled.cameraCues = applyAutoCoverageToTimeline(compiled);
  return compiled;
}
