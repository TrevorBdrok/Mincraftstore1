import * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import { emoteLibraryStore } from '../emotes/emoteLibraryStore';
import { findBestCameraAnchor, getObjectAabb, getObjectById, isObjectVisibleFromPoint } from '../rooms/queries';
import type { SceneActorMark, ScenePassport } from '../rooms/types';
import type { SolidCollider, VoxelLightSample, WorldPropHandle } from '../world/types';
import { directionRulesStore } from './directionRulesStore';
import type { IdPassResult } from './idPass';
import { pointToSegmentDistXZ } from './rayHelper';
import type {
  CameraFrameEvaluation,
  DirectionEvaluation,
  DirectorIssue,
  DramaEval,
  ImportantObjectEval,
  LightingMoodEval,
  MomentMood,
  ProjectedBox2D,
  ToneConflict,
} from './types';

function actorLabelRu(id: string): string {
  switch (id) {
    case 'mark': return 'Марк';
    case 'oldman': return 'Старик';
    case 'girl': return 'Девочка';
    case 'brother': return 'Брат';
    case 'guard': return 'Охранник';
    default: return id;
  }
}

function findNearestMark(marks: SceneActorMark[], pos: [number, number, number]): SceneActorMark | null {
  let best: SceneActorMark | null = null;
  let bestD = Infinity;
  for (const m of marks) {
    const d = Math.hypot(m.position[0] - pos[0], m.position[2] - pos[2]);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

function findBestNonBlockingMark(
  passport: ScenePassport,
  camPos: [number, number, number],
  targetPos: [number, number, number],
  currentActorPos: [number, number, number],
  actorId: string,
  allActors: MinecraftActor[]
): { mark: SceneActorMark; prevMarkId?: string } | null {
  const marks = passport.marks;
  if (!marks || marks.length === 0) return null;
  const prev = findNearestMark(marks, currentActorPos);
  const candidates = marks
    .filter((m) => m.id !== prev?.id)
    .map((m) => {
      const rayDist = pointToSegmentDistXZ(m.position[0], m.position[2], camPos[0], camPos[2], targetPos[0], targetPos[2]);
      const moveDist = Math.hypot(m.position[0] - currentActorPos[0], m.position[2] - currentActorPos[2]);
      const tooCloseToOther = allActors.some(
        (a) => a.id !== actorId && Math.hypot(a.root.position.x - m.position[0], a.root.position.z - m.position[2]) < 0.72
      );
      const anchorBonus = m.visibleFromAnchors.length > 0 ? 0.25 : 0;
      return { m, rayDist, moveDist, tooCloseToOther, score: (tooCloseToOther ? -10 : 0) + rayDist * 1.4 - moveDist * 0.28 + anchorBonus };
    })
    .filter((x) => !x.tooCloseToOther && x.rayDist >= 0.7);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return { mark: candidates[0].m, prevMarkId: prev?.id };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function projectBoxAreaPct(cam: THREE.PerspectiveCamera, minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): { visible: boolean; areaPct: number; clipped: number } {
  const corners = [
    new THREE.Vector3(minX, minY, minZ),
    new THREE.Vector3(maxX, minY, minZ),
    new THREE.Vector3(minX, maxY, minZ),
    new THREE.Vector3(maxX, maxY, minZ),
    new THREE.Vector3(minX, minY, maxZ),
    new THREE.Vector3(maxX, minY, maxZ),
    new THREE.Vector3(minX, maxY, maxZ),
    new THREE.Vector3(maxX, maxY, maxZ),
  ];

  let sMinX = Infinity;
  let sMaxX = -Infinity;
  let sMinY = Infinity;
  let sMaxY = -Infinity;
  let anyInFront = false;

  for (const c of corners) {
    c.project(cam);
    if (c.z >= -1 && c.z <= 1) anyInFront = true;
    const sx = (c.x + 1) * 0.5;
    const sy = (1 - c.y) * 0.5;
    if (sx < sMinX) sMinX = sx;
    if (sx > sMaxX) sMaxX = sx;
    if (sy < sMinY) sMinY = sy;
    if (sy > sMaxY) sMaxY = sy;
  }

  if (!anyInFront) return { visible: false, areaPct: 0, clipped: 0 };

  const totalW = Math.max(0, sMaxX - sMinX);
  const totalH = Math.max(0, sMaxY - sMinY);
  const totalArea = totalW * totalH;

  const cxMin = Math.max(0, sMinX);
  const cyMin = Math.max(0, sMinY);
  const cxMax = Math.min(1, sMaxX);
  const cyMax = Math.min(1, sMaxY);
  const clipW = Math.max(0, cxMax - cxMin);
  const clipH = Math.max(0, cyMax - cyMin);
  const clipArea = clipW * clipH;

  return {
    visible: clipArea > 0.0005,
    areaPct: clipArea,
    clipped: totalArea > 1e-6 ? clamp01(clipArea / totalArea) : 0,
  };
}

/**
 * Resolves a canonical emotion bucket for an actor from:
 * 1) Current face expression (`actor.activeExpression`)
 * 2) Active emote metadata in `emote_index.json` (`category` and `mood` tags)
 */
export function resolveActorEmotionBucket(
  actor: MinecraftActor,
  activeEmoteId?: string | null
): string {
  const expr = actor.activeExpression;
  const entry = activeEmoteId ? emoteLibraryStore.getEntry(activeEmoteId) : undefined;
  const tags: string[] = [];
  if (entry) {
    tags.push(entry.category);
    for (const m of entry.mood || []) tags.push(m.toLowerCase());
  }

  // Facial expression takes strong priority
  if (expr === 'sad') return 'sadness';
  if (expr === 'scared') return 'fear';
  if (expr === 'shy') return 'shy';
  if (expr === 'angry') return 'anger';
  if (expr === 'smile') return 'joy';

  // Fallback to emote_index.json category & mood markers
  if (entry) {
    if (entry.category === 'meme') return 'meme';
    if (entry.category === 'sadness') return 'sadness';
    if (entry.category === 'fear') return 'fear';
    if (entry.category === 'shy') return 'shy';
    if (entry.category === 'anger') return 'anger';
    if (entry.category === 'joy') return 'joy';
    if (tags.some((t) => ['грусть', 'подавленность', 'поражение', 'слёзы', 'печаль'].includes(t))) return 'sadness';
    if (tags.some((t) => ['страх', 'ужас', 'тревога', 'шок'].includes(t))) return 'fear';
    if (tags.some((t) => ['смущение', 'неловкость', 'стыд'].includes(t))) return 'shy';
    if (tags.some((t) => ['злость', 'гнев', 'ярость'].includes(t))) return 'anger';
    if (tags.some((t) => ['радость', 'веселье', 'юмор', 'шутка', 'смех', 'танец', 'праздник'].includes(t))) return 'joy';
    if (tags.some((t) => ['спокойствие', 'покой', 'уют'].includes(t))) return 'calm';
  }

  if (expr === 'surprised') return 'fear';
  if (expr === 'sleepy') return 'calm';
  return 'neutral';
}

export function classifyLightSample(sample: VoxelLightSample | null): {
  luminance: number;
  tone: 'warm' | 'cool' | 'red' | 'neutral';
} {
  if (!sample) return { luminance: 0.5, tone: 'neutral' };
  // Combine sky + block level and RGB ratio
  const lum = clamp01(Math.max(sample.sky / 15, sample.block / 15) * 0.65 + (0.299 * sample.r + 0.587 * sample.g + 0.114 * sample.b) * 0.35);
  const { r, g, b } = sample;
  if (r > g * 1.45 && r > b * 1.6 && r > 0.25) return { luminance: lum, tone: 'red' };
  if (b > r * 1.12 && b > 0.15) return { luminance: lum, tone: 'cool' };
  if (r > b * 1.18 && r > 0.18) return { luminance: lum, tone: 'warm' };
  return { luminance: lum, tone: 'neutral' };
}

function mapMoodToRuleKey(mood: MomentMood, primaryEmotion: string): string {
  if (primaryEmotion && primaryEmotion !== 'neutral' && primaryEmotion !== 'meme') {
    if (['sadness', 'fear', 'shy', 'anger', 'joy'].includes(primaryEmotion)) return primaryEmotion;
  }
  switch (mood) {
    case 'tragedy':
    case 'sadness':
    case 'emotion':
      return 'sadness';
    case 'fear':
      return 'fear';
    case 'tension':
      return 'tension';
    case 'reveal':
      return 'reveal';
    case 'comedy':
      return 'joy';
    case 'warmth':
    case 'calm':
    case 'transition':
    case 'action':
    default:
      return 'calm';
  }
}

export interface DirectionEvalInput {
  frameEval: CameraFrameEvaluation;
  stepIndex: number;
  timeSec: number;
  durationSec: number;
  cameraMode?: string;
  mood: MomentMood;
  drama: number;
  importantIds: string[];
  actors: Map<string, MinecraftActor>;
  props: Map<string, WorldPropHandle>;
  colliders: SolidCollider[];
  passport: ScenePassport | null;
  activeEmotesByActor: Record<string, string | null>;
  lightSample: VoxelLightSample | null;
  allCandidatesOccluded?: boolean;
  occludedBlocker?: { objectId: string; blockedBy: string; byActor: boolean } | null;
  idPass?: IdPassResult | null;
  roomBounds?: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number } | null;
  hasOpenSky?: boolean;
  /** Active non-idle action names occurring at midTime */
  activeActionNames?: string[];
  /** Whether this shot is the opening shot of a scene */
  isSceneIntro?: boolean;
  /** Actors explicitly participating in this step */
  stepActorIds?: string[];
  /** Explicit fade transition marker (suppresses black_frame check) */
  fade?: 'in' | 'out';
  /** Explicit shot marker including extreme_close (suppresses head > 60% check) */
  shotTag?: string;
}

export function evaluateDirectionForFrame(input: DirectionEvalInput): DirectionEvaluation {
  const {
    frameEval,
    stepIndex,
    timeSec,
    durationSec,
    cameraMode,
    mood,
    drama,
    importantIds,
    actors,
    props,
    colliders,
    passport,
    activeEmotesByActor,
    lightSample,
    allCandidatesOccluded = false,
    occludedBlocker = null,
    idPass = null,
    roomBounds = null,
    hasOpenSky = false,
    activeActionNames = [],
    isSceneIntro = false,
    stepActorIds = [],
    fade,
    shotTag,
  } = input;

  const rules = directionRulesStore.get();
  const issues: DirectorIssue[] = [];

  const cam = new THREE.PerspectiveCamera(frameEval.fov, 16 / 9, 0.1, 60);
  cam.position.set(...frameEval.cameraPos);
  cam.lookAt(new THREE.Vector3(...frameEval.lookAt));
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  // 1. Important objects visibility & occlusion
  const importantObjects: ImportantObjectEval[] = [];
  const allActors = Array.from(actors.values()).filter((a) => a.root.visible);

  for (const id of importantIds) {
    const actor = actors.get(id);
    if (actor && actor.root.visible) {
      const box = frameEval.boxes.find((b) => b.id === id && b.kind === 'actor');
      const idm = idPass?.objects[id];
      const areaPct = idm
        ? idm.areaPct
        : box
          ? Math.max(0, (Math.min(1, box.maxX) - Math.max(0, box.minX)) * (Math.min(1, box.maxY) - Math.max(0, box.minY)))
          : 0;
      const occluded = idm ? idm.occludedFrac >= 0.35 : Boolean(box?.occludedHead && box?.occludedChest);
      const visible = idm ? idm.areaPct > 0.004 : Boolean(box?.inFront && box.visibility > 0.25);
      const tiny = areaPct < 0.015;
      const visRatio = idm ? Math.max(0, 1 - idm.occludedFrac) : (box?.visibility ?? 0);
      const score = !visible ? 0 : occluded ? 0.25 : clamp01(visRatio * (tiny ? 0.7 : 1));
      importantObjects.push({
        id,
        label: box?.label || id,
        kind: 'actor',
        importance: 1,
        visible,
        screenAreaPct: Number((areaPct * 100).toFixed(1)),
        occluded,
        blockedBy: occluded ? idm?.blockedBy : undefined,
        tiny,
        score: Number(score.toFixed(2)),
      });
      if (!visible) {
        const anchor = passport ? findBestCameraAnchor(passport, undefined, ['medium', 'wide'], id, true) : null;
        issues.push({
          code: 'important_hidden',
          severity: 'error',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: важный персонаж «${box?.label || id}» не виден в кадре`,
          fixHint: anchor ? `Поставьте камеру в якорь «${anchor.id}» (${anchor.label})` : `Сдвиньте камеру, чтобы включить «${id}»`,
          anchorId: anchor?.id,
        });
      } else if (occluded && idm && idm.occludedFrac >= 0.35) {
        const anchor = passport ? findBestCameraAnchor(passport, undefined, ['medium', 'corner', 'wide'], id, true) : null;
        issues.push({
          code: 'important_occluded',
          severity: 'error',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: «${box?.label || id}» закрыт на ${Math.round(idm.occludedFrac * 100)}% (${idm.blockedBy || 'препятствие'})`,
          fixHint: anchor ? `Поставьте камеру в якорь ${anchor.id}` : `Смените ракурс, чтобы открыть «${id}»`,
          anchorId: anchor?.id,
        });
      }
      continue;
    }

    // Object/prop from passport or world props
    const pObj = passport ? getObjectById(passport, id) : undefined;
    const wProp = props.get(id);
    if (!pObj && !wProp) continue;

    // Static light fixtures (lamps) are evaluated strictly as lighting, NEVER as blocking important objects
    if (pObj && pObj.kind === 'lamp') continue;

    const HERO_KINDS = new Set(['food', 'weapon', 'tool']);
    const FURNITURE_KINDS = new Set(['table', 'chair_sit', 'chair_eat', 'bed', 'shelf', 'window', 'decor']);
    const isHero = !pObj || HERO_KINDS.has(pObj.kind) || pObj.defaultImportance >= 0.8;
    const isFurniture = Boolean(pObj && FURNITURE_KINDS.has(pObj.kind) && !isHero);

    let minX = 0, minY = 0, minZ = 0, maxX = 0, maxY = 0, maxZ = 0;
    let label = id;
    let importance = 0.9;
    let occluded = false;
    let blockedBy: string | undefined;
    let occludedByActor = false;
    const propIdm = idPass?.objects[id];

    if (pObj) {
      const aabb = getObjectAabb(pObj);
      minX = aabb.minX; minY = aabb.minY; minZ = aabb.minZ;
      maxX = aabb.maxX; maxY = aabb.maxY; maxZ = aabb.maxZ;
      label = pObj.label || id;
      importance = pObj.defaultImportance;
      if (propIdm) {
        if (propIdm.occludedFrac >= 0.35) {
          occluded = true;
          blockedBy = propIdm.blockedBy;
          occludedByActor = Boolean(propIdm.blockedByActor);
        }
      } else {
        const visRes = isObjectVisibleFromPoint(passport!, frameEval.cameraPos, id, colliders, allActors);
        if (!visRes.visible) {
          occluded = true;
          blockedBy = visRes.blockedBy;
          occludedByActor = Boolean(visRes.byActor);
        }
      }
    } else if (wProp) {
      const pos = wProp.homePosition;
      minX = pos.x - 0.24; maxX = pos.x + 0.24;
      minY = pos.y; maxY = pos.y + 0.28;
      minZ = pos.z - 0.24; maxZ = pos.z + 0.24;
      if (propIdm && propIdm.occludedFrac >= 0.35) {
        occluded = true;
        blockedBy = propIdm.blockedBy;
        occludedByActor = Boolean(propIdm.blockedByActor);
      }
    }

    const blockedByFurniture =
      Boolean(blockedBy && passport && getObjectById(passport, blockedBy)) &&
      (() => {
        const blocker = passport && blockedBy ? getObjectById(passport, blockedBy) : undefined;
        return Boolean(blocker && FURNITURE_KINDS.has(blocker.kind));
      })();

    // Seated actors or their own chairs naturally overlap background tables/chairs
    const isBenignFurnitureOcclusion = isFurniture && occluded && (occludedByActor || blockedByFurniture);
    const effectiveOccluded = isBenignFurnitureOcclusion ? false : occluded;

    const proj = projectBoxAreaPct(cam, minX, minY, minZ, maxX, maxY, maxZ);
    const idAreaPct = propIdm ? propIdm.areaPct : proj.areaPct;
    const isVisible = propIdm ? (propIdm.areaPct > 0.001 || (propIdm.unoccludedAreaPct > 0.003 && occluded)) : proj.visible;
    const tiny = isVisible && !effectiveOccluded && idAreaPct < 0.004;
    const score = !isVisible ? 0 : effectiveOccluded ? 0.15 : tiny ? 0.55 : clamp01(0.45 + (propIdm ? 1 - propIdm.occludedFrac : proj.clipped) * 0.55);
    importantObjects.push({
      id,
      label,
      kind: 'prop',
      importance,
      visible: isVisible,
      screenAreaPct: Number((idAreaPct * 100).toFixed(2)),
      occluded: effectiveOccluded,
      blockedBy: effectiveOccluded ? blockedBy : undefined,
      tiny,
      score: Number(score.toFixed(2)),
    });

    if (!proj.visible) {
      const anchor = passport ? findBestCameraAnchor(passport, undefined, ['table_close', 'medium', 'wide'], id, true) : null;
      issues.push({
        code: 'important_hidden',
        severity: isHero ? 'error' : 'warn',
        stepIndex,
        timeSec,
        message: isHero
          ? `шаг ${stepIndex}: важный предмет «${label}» (${id}) не виден`
          : `шаг ${stepIndex}: объект сцены «${label}» (${id}) вне кадра`,
        fixHint: anchor ? `Поставьте камеру в якорь ${anchor.id}` : `Перенаправьте камеру на «${id}»`,
        anchorId: anchor?.id,
      });
    } else if (effectiveOccluded) {
      const anchor = passport ? findBestCameraAnchor(passport, undefined, ['table_close', 'corner', 'medium'], id, true) : null;
      issues.push({
        code: 'important_occluded',
        severity: isHero ? 'error' : 'warn',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: «${label}» (${id}) заслонён (${blockedBy || 'препятствие'})`,
        fixHint: anchor ? `Поставьте камеру в якорь ${anchor.id} или сдвиньте актёра` : `Смените ракурс, чтобы убрать перекрытие «${id}»`,
        anchorId: anchor?.id,
      });

      // Suggest alternative blocking mark when an actor occludes the important object
      const blockerActor = blockedBy ? actors.get(blockedBy) : undefined;
      if (passport && blockerActor && (isHero || allCandidatesOccluded)) {
        const tgtCenter: [number, number, number] = [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5];
        const suggestion = findBestNonBlockingMark(
          passport,
          frameEval.cameraPos,
          tgtCenter,
          [blockerActor.root.position.x, blockerActor.root.position.y, blockerActor.root.position.z],
          blockerActor.id,
          allActors
        );
        if (suggestion) {
          const aName = actorLabelRu(blockerActor.id);
          const fromTxt = suggestion.prevMarkId ? ` вместо ${suggestion.prevMarkId}` : '';
          issues.push({
            code: 'blocking_mark_suggested',
            severity: allCandidatesOccluded ? 'error' : 'warn',
            stepIndex,
            timeSec,
            message: `шаг ${stepIndex}: ${aName} на метке ${suggestion.mark.id}${fromTxt}`,
            fixHint: `Переставить ${aName} на метку «${suggestion.mark.label}» (${suggestion.mark.id}), чтобы открыть «${label}»`,
            suggestedMark: {
              actorId: blockerActor.id,
              actorLabel: aName,
              markId: suggestion.mark.id,
              prevMarkId: suggestion.prevMarkId,
              position: suggestion.mark.position,
              lookYaw: suggestion.mark.lookYaw,
            },
          });
        }
      }
    } else if (tiny) {
      const anchor = passport ? findBestCameraAnchor(passport, undefined, ['table_close', 'close_up'], id, true) : null;
      issues.push({
        code: 'important_tiny',
        severity: 'warn',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: важный предмет «${label}» слишком мелкий (${(proj.areaPct * 100).toFixed(2)}% кадра)`,
        fixHint: anchor ? `Подойдите ближе (якорь ${anchor.id})` : `Уменьшите FOV или приблизьте камеру к «${id}»`,
        anchorId: anchor?.id,
      });
    }
  }

  // Also emit mark suggestion when all camera search candidates were occluded by an actor
  if (allCandidatesOccluded && occludedBlocker?.byActor && passport) {
    const alreadySuggested = issues.some((i) => i.code === 'blocking_mark_suggested');
    const blockerActor = actors.get(occludedBlocker.blockedBy);
    if (!alreadySuggested && blockerActor) {
      const pObj = getObjectById(passport, occludedBlocker.objectId);
      const tgtCenter: [number, number, number] = pObj
        ? [pObj.position[0], pObj.position[1] + pObj.size[1] * 0.5, pObj.position[2]]
        : [frameEval.lookAt[0], frameEval.lookAt[1], frameEval.lookAt[2]];
      const suggestion = findBestNonBlockingMark(
        passport,
        frameEval.cameraPos,
        tgtCenter,
        [blockerActor.root.position.x, blockerActor.root.position.y, blockerActor.root.position.z],
        blockerActor.id,
        allActors
      );
      if (suggestion) {
        const aName = actorLabelRu(blockerActor.id);
        const fromTxt = suggestion.prevMarkId ? ` вместо ${suggestion.prevMarkId}` : '';
        issues.push({
          code: 'blocking_mark_suggested',
          severity: 'error',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: ${aName} на метке ${suggestion.mark.id}${fromTxt}`,
          fixHint: `Все ракурсы камеры перекрыты: сдвинуть ${aName} на «${suggestion.mark.label}»`,
          suggestedMark: {
            actorId: blockerActor.id,
            actorLabel: aName,
            markId: suggestion.mark.id,
            prevMarkId: suggestion.prevMarkId,
            position: suggestion.mark.position,
            lookYaw: suggestion.mark.lookYaw,
          },
        });
      }
    }
  }

  // 1b. Pixel-exact ID-pass checks (void, luminance, single object too large, table blocked by actor, back-of-head, foreground, head distance, reaction face visibility)
  if (idPass) {
    // Check 1: Empty frame (no step actor visible >= 2% area for > 0.5s)
    const stepActorCandidates = stepActorIds.filter((aid) => actors.has(aid));
    const checkActors = stepActorCandidates.length > 0 ? stepActorCandidates : Array.from(actors.keys()).filter((aid) => actors.get(aid)?.root.visible);
    if (checkActors.length > 0 && durationSec > 0.5) {
      const anyActorVisible2Pct = checkActors.some((aid) => (idPass.objects[aid]?.areaPct ?? 0) >= 0.02);
      if (!anyActorVisible2Pct) {
        issues.push({
          code: 'empty_frame',
          severity: 'error',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: пустой кадр — ни один актёр шага (${checkActors.join(', ')}) не виден ≥ 2% площади (${durationSec.toFixed(1)} с)`,
          fixHint: 'Направьте камеру на актёра шага или расширьте план (medium/wide)',
        });
      }
    }

    // Check 2: Black frame (mean luminance < 0.06 for > 0.3s outside explicit {"fade":"in|out"})
    if (!fade && durationSec > 0.3 && idPass.mainStats.meanLuminance < 0.06) {
      issues.push({
        code: 'black_frame',
        severity: 'error',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: чёрный кадр (яркость ${(idPass.mainStats.meanLuminance * 100).toFixed(1)}% < 6%, ${durationSec.toFixed(1)} с) без {"fade":"in|out"}`,
        fixHint: 'Добавьте свет в сцену или явно пометьте переход {"fade":"in"} / {"fade":"out"}',
      });
    }

    // Check 5a: Black void / missing wall (> 3% of frame)
    if (idPass.mainStats.voidPct > 0.03) {
      issues.push({
        code: 'void_detected',
        severity: 'error',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: в кадре пустота/дыра за стеной (${(idPass.mainStats.voidPct * 100).toFixed(1)}% > 3%)`,
        fixHint: 'Закройте стены/потолок комнаты или разверните камеру внутрь',
      });
    }

    // Check 5b: Camera switched onto bare wall without actors
    if (idPass.mainStats.wallOnlyFrame && durationSec > 0.3) {
      issues.push({
        code: 'wall_only_frame',
        severity: 'error',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: камера смотрит на стену/пол (${(idPass.mainStats.worldPct * 100).toFixed(0)}%) без актёров`,
        fixHint: 'Переставьте камеру в якорь с прямой видимостью актёров',
      });
    }

    // Check 4 (pixel-exact from ID-pass): head height > 60% without {"shot":"extreme_close"}
    if (shotTag !== 'extreme_close' && idPass.maxHeadHeightActorId && idPass.maxHeadHeightPct > 0.60) {
      const hName = actorLabelRu(idPass.maxHeadHeightActorId);
      issues.push({
        code: 'head_too_tall',
        severity: 'error',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: голова «${hName}» (ID-проход) занимает ${Math.round(idPass.maxHeadHeightPct * 100)}% высоты кадра (> 60%) без {"shot":"extreme_close"}`,
        fixHint: 'Отодвиньте камеру назад или явно укажите {"shot":"extreme_close"} в шаге',
      });
    }

    // Check dark frame warning (dim but not fully black)
    if (idPass.mainStats.meanLuminance >= 0.06 && idPass.mainStats.meanLuminance < 0.14) {
      issues.push({
        code: 'too_dark',
        severity: 'warn',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: кадр слишком тёмный (яркость ${(idPass.mainStats.meanLuminance * 100).toFixed(0)}%)`,
        fixHint: 'Добавьте источник света или поднимите яркость лампы',
      });
    }

    // Single object > 40% of frame (warn unless intentional primary close_up)
    const primaryActorIdForSize = frameEval.boxes.find((b) => b.isPrimary && b.kind === 'actor')?.id;
    const isPrimaryCloseUp =
      (frameEval.requestedShot === 'close_up' || cameraMode === 'close_up' || cameraMode === 'reaction') &&
      idPass.mainStats.maxSingleObjectId === primaryActorIdForSize;
    if (idPass.mainStats.maxSingleObjectPct > 0.4 && !isPrimaryCloseUp) {
      issues.push({
        code: 'object_too_large',
        severity: 'warn',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: «${idPass.mainStats.maxSingleObjectId}» занимает ${(idPass.mainStats.maxSingleObjectPct * 100).toFixed(0)}% кадра (> 40%)`,
        fixHint: 'Отодвиньте камеру назад или выберите план wide/medium',
      });
    }

    // Explicit key desk/table occlusion by an actor even if desk is NOT listed in important[]
    for (const keyPropId of ['desk', 'table_01', 'bread', 'bread_01']) {
      if (importantIds.includes(keyPropId)) continue;
      const kp = idPass.objects[keyPropId];
      if (kp && kp.blockedByActor && kp.blockedBy && kp.occludedFrac >= 0.30 && kp.unoccludedAreaPct >= 0.015) {
        const blockerName = actorLabelRu(kp.blockedBy);
        const anchor = passport ? findBestCameraAnchor(passport, undefined, ['table_close', 'corner', 'wide'], keyPropId, true) : null;
        issues.push({
          code: 'important_occluded',
          severity: 'error',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: ${blockerName} закрывает «${keyPropId}» на ${Math.round(kp.occludedFrac * 100)}%`,
          fixHint: anchor ? `Переставьте камеру в якорь ${anchor.id} или сдвиньте ${blockerName}` : `Сдвиньте ${blockerName} или смените ракурс`,
          anchorId: anchor?.id,
        });
      }
    }

    // Forbid back/back-of-head of ANY actor > 30% of frame for > 1.0s
    if (idPass.largestBackActorId && idPass.largestBackActorAreaPct > 0.30 && durationSec > 1.0) {
      const aName = actorLabelRu(idPass.largestBackActorId);
      const anchor = passport ? findBestCameraAnchor(passport, undefined, ['medium', 'wide'], undefined, false) : null;
      issues.push({
        code: 'back_too_large',
        severity: 'error',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: спина/затылок «${aName}» занимает ${(idPass.largestBackActorAreaPct * 100).toFixed(0)}% кадра (> 30%, ${durationSec.toFixed(1)} с)`,
        fixHint: anchor ? `Отодвиньте камеру в якорь ${anchor.id} или смените ракурс на 3/4/профиль` : 'Отодвиньте камеру назад и снимите в профиль или 3/4',
        anchorId: anchor?.id,
      });
    }

    // Over-shoulder foreground actor rules: <= 25% area, centroid in outer third (<=0.35 or >=0.65), not covering target face
    if (cameraMode === 'over_shoulder' && idPass.foregroundActorId) {
      const fgArea = idPass.foregroundActorAreaPct;
      const fgX = idPass.foregroundActorCenterX;
      const fgName = actorLabelRu(idPass.foregroundActorId);
      if (fgArea > 0.25) {
        issues.push({
          code: 'foreground_violation',
          severity: 'error',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: передний план «${fgName}» в over_shoulder занимает ${(fgArea * 100).toFixed(0)}% (> 25%)`,
          fixHint: 'Отодвиньте камеру минимум на 0.8 м от головы актёра переднего плана',
        });
      } else if (fgX > 0.35 && fgX < 0.65) {
        issues.push({
          code: 'foreground_violation',
          severity: 'warn',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: передний план «${fgName}» не в крайней трети (x=${fgX.toFixed(2)})`,
          fixHint: 'Сместите камеру вбок, чтобы плечо осталось в левой или правой трети',
        });
      }
      // Check if foreground actor blocks primary target's face
      const targetId = frameEval.boxes.find((b) => b.isPrimary && b.kind === 'actor')?.id;
      if (targetId && targetId !== idPass.foregroundActorId) {
        const tm = idPass.objects[targetId];
        if (tm && tm.blockedBy === idPass.foregroundActorId && tm.headOccludedFrac > 0.25) {
          issues.push({
            code: 'foreground_violation',
            severity: 'error',
            stepIndex,
            timeSec,
            message: `шаг ${stepIndex}: передний план «${fgName}» закрывает лицо «${actorLabelRu(targetId)}»`,
            fixHint: 'Сместите камеру вбок, чтобы открыть лицо собеседника',
          });
        }
      }
    }

    // Reaction / close_up: target actor face visibility >= 70%
    if (cameraMode === 'reaction' || cameraMode === 'close_up' || frameEval.requestedShot === 'close_up') {
      const targetId = frameEval.boxes.find((b) => b.isPrimary && b.kind === 'actor')?.id;
      const tm = targetId ? idPass.objects[targetId] : undefined;
      if (targetId && (!tm || tm.headAreaPct <= 0.002 || 1 - tm.headOccludedFrac < 0.70)) {
        const visPct = tm && tm.headAreaPct > 0.002 ? Math.round((1 - tm.headOccludedFrac) * 100) : 0;
        issues.push({
          code: 'reaction_face_hidden',
          severity: 'error',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: лицо «${actorLabelRu(targetId)}» в ${cameraMode || frameEval.requestedShot} видно на ${visPct}% (< 70%)`,
          fixHint: 'Разверните камеру к лицу актёра (спереди или 3/4)',
        });
      }
    }
  }

  // Min camera-to-any-actor-head distance >= 0.8 blocks
  for (const actor of allActors) {
    const s = actor.root.scale.y || 1;
    const hd = Math.hypot(
      frameEval.cameraPos[0] - actor.root.position.x,
      frameEval.cameraPos[1] - (actor.root.position.y + 1.56 * s),
      frameEval.cameraPos[2] - actor.root.position.z
    );
    if (hd < 0.8) {
      issues.push({
        code: 'too_close_to_head',
        severity: 'error',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: камера слишком близко к голове «${actorLabelRu(actor.id)}» (${hd.toFixed(2)} м < 0.80 м)`,
        fixHint: 'Отодвиньте камеру минимум на 0.8 м от головы каждого персонажа',
      });
    }
  }

  // Forbid camera looking outside closed room bounds
  if (roomBounds && !hasOpenSky) {
    const [lx, , lz] = frameEval.lookAt;
    if (
      lx < roomBounds.minX - 1.2 ||
      lx > roomBounds.maxX + 1.2 ||
      lz < roomBounds.minZ - 1.2 ||
      lz > roomBounds.maxZ + 1.2
    ) {
      issues.push({
        code: 'camera_looking_outside',
        severity: 'error',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: камера направлена за пределы закрытой комнаты (${lx.toFixed(1)}, ${lz.toFixed(1)})`,
        fixHint: 'Направьте lookAt внутрь границ комнаты',
      });
    }
  }

  // Rule: shot duration cap (max 8s per direction-rules.json)
  const maxShotSec = rules.coverageRules?.maxShotDurationSec ?? 8;
  if (durationSec > maxShotSec + 0.1) {
    issues.push({
      code: 'shot_too_long',
      severity: 'warn',
      stepIndex,
      timeSec,
      message: `шаг ${stepIndex}: план длится ${durationSec.toFixed(1)} с (> ${maxShotSec} с)`,
      fixHint: 'Разбейте план покрытием: общий → средний → крупный → возврат',
    });
  }

  // Rule: rhythm & coverage rules (head height <= 60%, wide intro <= 4s, walk framing 20-35%, action readability >= 8%)
  const rr = rules.rhythmRules;
  if (rr) {
    // Max head height in frame <= 60% (unless explicit {"shot":"extreme_close"} and not already flagged by ID-pass)
    const alreadyHeadError = issues.some((i) => i.code === 'head_too_tall');
    if (shotTag !== 'extreme_close' && !alreadyHeadError) {
      for (const box of frameEval.boxes) {
        if (box.kind !== 'actor' || !box.inFront || !box.headVisible || box.visibility < 0.15) continue;
        if (idPass && (idPass.objects[box.id]?.areaPct ?? 0) < 0.02) continue;
        if (box.headHeightPct > rr.maxHeadHeightPct) {
          issues.push({
            code: 'head_too_tall',
            severity: 'error',
            stepIndex,
            timeSec,
            message: `шаг ${stepIndex}: голова «${box.label}» занимает ${Math.round(box.headHeightPct * 100)}% высоты кадра (> ${Math.round(rr.maxHeadHeightPct * 100)}%)`,
            fixHint: 'Отодвиньте камеру назад (минимум 0.8 м от головы) или выберите средний план',
          });
        }
      }
    }

    // Wide shot rule: only 2–4s at start of scene
    if (frameEval.detectedShot === 'wide' && isSceneIntro && durationSec > rr.wideIntroMaxSec + 0.25) {
      issues.push({
        code: 'wide_intro_too_long',
        severity: 'warn',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: общий план в начале сцены длится ${durationSec.toFixed(1)} с (> ${rr.wideIntroMaxSec} с)`,
        fixHint: `Сократите общий план до 2–${rr.wideIntroMaxSec} с и перейдите на средний (3/4)`,
      });
    }

    // Walk framing: actor height should be 20–35% of frame height
    const isWalking = activeActionNames.includes('walk_to') || activeActionNames.includes('walk');
    if (isWalking) {
      const pBox = frameEval.boxes.find((b) => b.isPrimary && b.kind === 'actor') ?? frameEval.boxes.find((b) => b.kind === 'actor');
      if (pBox && pBox.inFront) {
        const heightPct = Math.max(0, Math.min(1, pBox.maxY) - Math.max(0, pBox.minY));
        const [minH, maxH] = rr.walkActorHeightRangePct;
        if (heightPct < minH - 0.04 || heightPct > maxH + 0.14) {
          issues.push({
            code: 'walk_framing',
            severity: 'warn',
            stepIndex,
            timeSec,
            message: `шаг ${stepIndex}: при ходьбе «${pBox.label}» занимает ${Math.round(heightPct * 100)}% высоты (норма ${Math.round(minH * 100)}–${Math.round(maxH * 100)}%)`,
            fixHint: 'Поставьте камеру дальше/ближе, чтобы идущий персонаж занимал 20–35% высоты кадра',
          });
        }
      }
    }

    // Action readability: during non-idle actions, acting actor/prop must occupy >= 8% of frame
    const nonIdleActions = activeActionNames.filter(
      (n) => !['idle', 'sound_cue', 'expression', 'door', 'light_shift'].includes(n)
    );
    if (nonIdleActions.length > 0 && idPass) {
      const primaryActor = frameEval.boxes.find((b) => b.isPrimary && b.kind === 'actor')?.id;
      const candidateIds = Array.from(new Set([...(primaryActor ? [primaryActor] : []), ...importantIds]));
      let maxVisibleArea = 0;
      for (const cid of candidateIds) {
        const m = idPass.objects[cid];
        if (m && m.areaPct > maxVisibleArea) maxVisibleArea = m.areaPct;
      }
      if (maxVisibleArea > 0 && maxVisibleArea < rr.minActionAreaPct) {
        issues.push({
          code: 'action_unreadable',
          severity: 'warn',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: действие (${nonIdleActions[0]}) мелкое — ${(maxVisibleArea * 100).toFixed(1)}% кадра (< ${Math.round(rr.minActionAreaPct * 100)}%)`,
          fixHint: 'Укрупните план (переведите на medium/close_up), чтобы действие читалось',
        });
      }
    }
  }

  // Rule: no foreground actor standing with back to camera blocking table/prop for > 2s without reason
  if (durationSec > 2.0 && passport) {
    const tableOrHero = passport.objects.filter(
      (o) => o.kind === 'table' || importantIds.includes(o.id)
    );
    for (const box of frameEval.boxes) {
      if (box.kind !== 'actor' || !box.inFront || box.angleLabel !== 'сзади') continue;
      const actor = actors.get(box.id);
      if (!actor) continue;
      const camToActor = Math.hypot(
        actor.root.position.x - frameEval.cameraPos[0],
        actor.root.position.z - frameEval.cameraPos[2]
      );
      for (const obj of tableOrHero) {
        if (obj.kind === 'lamp') continue;
        const camToObj = Math.hypot(
          obj.position[0] - frameEval.cameraPos[0],
          obj.position[2] - frameEval.cameraPos[2]
        );
        if (camToActor >= camToObj - 0.15) continue;
        const dLine = pointToSegmentDistXZ(
          actor.root.position.x,
          actor.root.position.z,
          frameEval.cameraPos[0],
          frameEval.cameraPos[2],
          obj.position[0],
          obj.position[2]
        );
        if (dLine < 0.72) {
          const suggestion = findBestNonBlockingMark(
            passport,
            frameEval.cameraPos,
            obj.position,
            [actor.root.position.x, actor.root.position.y, actor.root.position.z],
            actor.id,
            allActors
          );
          const aName = actorLabelRu(actor.id);
          issues.push({
            code: 'back_to_camera_blocking',
            severity: importantIds.includes(obj.id) ? 'error' : 'warn',
            stepIndex,
            timeSec,
            message: suggestion
              ? `шаг ${stepIndex}: ${aName} спиной закрывает «${obj.label || obj.id}» (${durationSec.toFixed(1)} с) — метка ${suggestion.mark.id}${suggestion.prevMarkId ? ` вместо ${suggestion.prevMarkId}` : ''}`
              : `шаг ${stepIndex}: ${aName} спиной на переднем плане закрывает «${obj.label || obj.id}» (${durationSec.toFixed(1)} с)`,
            fixHint: suggestion
              ? `Переставить ${aName} на метку «${suggestion.mark.label}» или сменить сторону камеры`
              : `Переставьте камеру или поверните ${aName} боком/в 3/4`,
            suggestedMark: suggestion
              ? {
                  actorId: actor.id,
                  actorLabel: aName,
                  markId: suggestion.mark.id,
                  prevMarkId: suggestion.prevMarkId,
                  position: suggestion.mark.position,
                  lookYaw: suggestion.mark.lookYaw,
                }
              : undefined,
          });
          break;
        }
      }
    }
  }

  // 2. Context check (spatial relationships: seated actor + chair/table or multiple objects in frame)
  let contextScore = 0.85;
  let contextNote: string | undefined;
  const visibleBoxes: ProjectedBox2D[] = frameEval.boxes.filter((b) => b.inFront && b.visibility > 0.25);
  const seatedActors = allActors.filter((a) => a.isSeated);
  if (seatedActors.length > 0 && passport) {
    const tables = passport.objects.filter((o) => o.kind === 'table' || o.kind === 'chair_eat' || o.kind === 'chair_sit');
    let anyAnchorInView = false;
    for (const t of tables) {
      const b = getObjectAabb(t);
      const p = projectBoxAreaPct(cam, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ);
      if (p.visible && p.areaPct > 0.01) {
        anyAnchorInView = true;
        break;
      }
    }
    if (!anyAnchorInView) {
      contextScore = 0.45;
      contextNote = 'Сидящий персонаж снят без контекста (стула или стола не видно)';
      issues.push({
        code: 'context_missing',
        severity: 'warn',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: ${contextNote}`,
        fixHint: 'Чуть отъедьте камерой или включите стол/стул в кадр',
      });
    }
  } else if (visibleBoxes.length === 1 && importantIds.length > 1) {
    contextScore = 0.55;
    contextNote = 'В кадре только лицо без второго важного элемента';
  }

  // 3. Detect actor emotions & check Tone Conflict matrix
  const detectedEmotions: Record<string, string> = {};
  const toneConflicts: ToneConflict[] = [];
  for (const actor of allActors) {
    const emo = resolveActorEmotionBucket(actor, activeEmotesByActor[actor.id] ?? null);
    detectedEmotions[actor.id] = emo;

    for (const rule of rules.toneConflictMatrix) {
      if (rule.mood !== mood) continue;
      if (rule.emotions.includes(emo)) {
        const conflict: ToneConflict = {
          actorId: actor.id,
          mood,
          actorEmotion: emo,
          severity: rule.severity,
          message: rule.message,
          suggestions: rule.suggestions,
        };
        toneConflicts.push(conflict);
        issues.push({
          code: 'tone_conflict',
          severity: rule.severity === 'high' ? 'error' : 'warn',
          stepIndex,
          timeSec,
          message: `шаг ${stepIndex}: ${rule.message} (${actor.id}: ${emo})`,
          fixHint: `Замените на ${rule.suggestions.slice(0, 2).join('/')}`,
          suggestedEmote: rule.suggestions[0],
        });
      }
    }
  }

  // 4. Emotion ↔ Shot Plan rule check
  const primaryActorId = frameEval.boxes.find((b) => b.isPrimary && b.kind === 'actor')?.id ?? allActors[0]?.id;
  const primaryEmotion = primaryActorId ? detectedEmotions[primaryActorId] || 'neutral' : 'neutral';
  const ruleKey = mapMoodToRuleKey(mood, primaryEmotion);
  const shotRule = rules.emotionShotRules[ruleKey];
  let emotionPlanScore = 0.85;
  let emotionPlanNote: string | undefined;

  if (shotRule) {
    let pts = 0;
    let total = 0;
    // Shot size check
    total++;
    const sizeMatch =
      shotRule.preferredShots.includes(frameEval.detectedShot) ||
      shotRule.preferredShots.includes(frameEval.requestedShot);
    if (sizeMatch) pts += 1;

    // Angle check
    total++;
    const angleMatch = shotRule.preferredAngles.includes(frameEval.angleLabel);
    if (angleMatch) pts += 1;
    else if (frameEval.angleLabel === 'объект' || frameEval.angleLabel === '—') pts += 0.5;

    // Height check for anger / sadness / fear
    if (shotRule.preferredHeight === 'slightly_low' && primaryActorId) {
      const a = actors.get(primaryActorId);
      if (a) {
        total++;
        pts += frameEval.cameraPos[1] <= a.root.position.y + 1.5 ? 1 : 0.4;
      }
    }
    if (ruleKey === 'reveal' && cameraMode) {
      total++;
      pts += cameraMode === 'pull_out' || cameraMode === 'pan' ? 1 : 0.55;
    }

    emotionPlanScore = total > 0 ? clamp01(pts / total) : 0.85;
    if (emotionPlanScore < 0.65) {
      emotionPlanNote = `Для «${shotRule.label}» лучше: ${shotRule.note}`;
      issues.push({
        code: 'emotion_plan_mismatch',
        severity: 'warn',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: план не совпадает с эмоцией (${frameEval.detectedShot}/${frameEval.angleLabel})`,
        fixHint: emotionPlanNote,
      });
    }
  }

  // 5. Lighting vs mood check
  const lightRule = rules.lightingMoodRules[mood] ?? rules.lightingMoodRules.calm;
  const classified = classifyLightSample(lightSample);
  let lightScore = 0.9;
  let lightOk = true;
  let lightNote: string | undefined;

  if (lightRule) {
    const lumOk = classified.luminance >= lightRule.minLuminance && classified.luminance <= lightRule.maxLuminance;
    let toneOk = true;
    if (lightRule.preferredTone === 'cool_or_red') {
      toneOk = classified.tone === 'cool' || classified.tone === 'red' || classified.luminance < 0.42;
    } else if (lightRule.preferredTone === 'cool') {
      toneOk = classified.tone === 'cool' || classified.tone === 'neutral';
    } else if (lightRule.preferredTone === 'warm') {
      toneOk = classified.tone === 'warm';
    } else if (lightRule.preferredTone === 'warm_or_neutral') {
      toneOk = classified.tone === 'warm' || classified.tone === 'neutral';
    }

    lightOk = lumOk && toneOk;
    if (!lumOk) lightScore -= 0.35;
    if (!toneOk) lightScore -= 0.3;
    lightScore = clamp01(lightScore);
    if (!lightOk) {
      lightNote = `Свет (${classified.tone}, ${(classified.luminance * 100).toFixed(0)}%) не подходит к mood «${mood}»: ${lightRule.note}`;
      issues.push({
        code: 'lighting_mismatch',
        severity: 'warn',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: свет не соответствует «${mood}»`,
        fixHint: lightRule.note,
      });
    }
  }

  const lighting: LightingMoodEval = {
    score: Number(lightScore.toFixed(2)),
    luminance: Number(classified.luminance.toFixed(2)),
    tone: classified.tone,
    expectedTone: lightRule?.preferredTone ?? 'any',
    ok: lightOk,
    note: lightNote,
  };

  // 6. Dramatic intensity check
  const missing: string[] = [];
  const dReq = rules.dramaRequirements;
  let dramaScore = 1.0;
  if (drama >= dReq.highDramaThreshold) {
    if (!dReq.preferredShots.includes(frameEval.detectedShot)) {
      missing.push('нужен более крупный план (close_up/medium)');
      dramaScore -= 0.3;
    }
    if (!dReq.preferredAngles.includes(frameEval.angleLabel)) {
      missing.push('нужно лучше показать лицо (спереди/3/4)');
      dramaScore -= 0.3;
    }
    if (durationSec < dReq.minHoldDurationSec) {
      missing.push(`нужна пауза ≥ ${dReq.minHoldDurationSec} с (сейчас ${durationSec.toFixed(1)} с)`);
      dramaScore -= 0.25;
    }
    if (missing.length > 0) {
      issues.push({
        code: 'drama_underplayed',
        severity: 'warn',
        stepIndex,
        timeSec,
        message: `шаг ${stepIndex}: драма ${drama.toFixed(1)} не поддержана камерой (${missing.join(', ')})`,
        fixHint: 'Приблизьте план на лицо и увеличьте паузу',
      });
    }
  }

  const dramaEval: DramaEval = {
    drama,
    sufficient: missing.length === 0,
    score: Number(clamp01(dramaScore).toFixed(2)),
    missing,
  };

  return {
    importantObjects,
    contextScore: Number(contextScore.toFixed(2)),
    contextNote,
    emotionPlanScore: Number(emotionPlanScore.toFixed(2)),
    emotionPlanNote,
    detectedEmotions,
    toneConflicts,
    lighting,
    drama: dramaEval,
    issues,
    idPass: idPass ?? undefined,
  };
}
