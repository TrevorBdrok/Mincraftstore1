import * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import { getObjectAabb, getObjectById } from '../rooms/queries';
import type { ScenePassport } from '../rooms/types';
import type { CompiledTimeline } from '../scenario-runner/types';
import type { PartWorldState, StoryPartFile } from '../story/storyTypes';
import type { SolidCollider } from '../world/types';

export type BodyToolId =
  | 'gaze'
  | 'intersections'
  | 'contacts'
  | 'jerks'
  | 'dead_pauses'
  | 'continuity';

export interface BodyToolIssue {
  tool: BodyToolId;
  severity: 'error' | 'warn';
  timeSec: number;
  actorId?: string;
  message: string;
}

export interface BodyToolReport {
  id: BodyToolId;
  label: string;
  score: number; // 0..1
  /** Capped at max 3 items for concise Level 1 context */
  topIssues: BodyToolIssue[];
  /** Complete issue list for Level 2 on demand */
  allIssues: BodyToolIssue[];
}

export interface BodyDiagnosticsBundle {
  overallScore: number;
  tools: Record<BodyToolId, BodyToolReport>;
  ordered: BodyToolReport[];
}

export interface BodySampleFrame {
  timeSec: number;
  cameraPos: [number, number, number];
  lookAtTargets: Record<string, string | null>;
  actors: Record<
    string,
    {
      visible: boolean;
      isSeated: boolean;
      seatId?: string | null;
      pos: [number, number, number];
      footY: number;
      bodyYaw: number;
      headYaw: number;
      headPitch: number;
      headWorldPos: [number, number, number];
      headForward: [number, number, number];
      rightPalmPos: [number, number, number];
      leftPalmPos: [number, number, number];
      heldRightDistM?: number;
      heldLeftDistM?: number;
      poseSignature: number[];
    }
  >;
}

const TOOL_LABELS: Record<BodyToolId, string> = {
  gaze: 'Взгляд',
  intersections: 'Пересечения',
  contacts: 'Контакты',
  jerks: 'Рывки',
  dead_pauses: 'Мёртвые паузы',
  continuity: 'Непрерывность',
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function makeReport(id: BodyToolId, allIssues: BodyToolIssue[], penaltyPerErr = 0.22, penaltyPerWarn = 0.08): BodyToolReport {
  const errCount = allIssues.filter((i) => i.severity === 'error').length;
  const warnCount = allIssues.filter((i) => i.severity === 'warn').length;
  const score = clamp01(1 - errCount * penaltyPerErr - warnCount * penaltyPerWarn);
  const sorted = [...allIssues].sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1;
    return a.timeSec - b.timeSec;
  });
  return {
    id,
    label: TOOL_LABELS[id],
    score: Number(score.toFixed(2)),
    topIssues: sorted.slice(0, 3),
    allIssues: sorted,
  };
}

function angleBetween(a: [number, number, number], b: [number, number, number]): number {
  const la = Math.hypot(a[0], a[1], a[2]) || 1;
  const lb = Math.hypot(b[0], b[1], b[2]) || 1;
  const dot = Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb)));
  return Math.acos(dot);
}

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpQ = new THREE.Quaternion();

export function captureBodySampleFrame(
  timeSec: number,
  cameraPos: [number, number, number],
  actors: Map<string, MinecraftActor>,
  lookAtTargets: Record<string, string | null>
): BodySampleFrame {
  const snap: BodySampleFrame['actors'] = {};

  for (const [id, actor] of actors.entries()) {
    actor.root.updateMatrixWorld(true);
    actor.headPivot.getWorldPosition(_tmpV1);
    actor.headPivot.getWorldQuaternion(_tmpQ);
    _tmpV2.set(0, 0, 1).applyQuaternion(_tmpQ).normalize();

    const pR = new THREE.Vector3(0, -0.28, 0.08);
    actor.rightElbowPivot.localToWorld(pR);
    const pL = new THREE.Vector3(0, -0.28, 0.08);
    actor.leftElbowPivot.localToWorld(pL);

    let heldRightDistM: number | undefined;
    if (actor.handSlot.children.length > 0) {
      const slotW = new THREE.Vector3();
      const childW = new THREE.Vector3();
      actor.handSlot.getWorldPosition(slotW);
      actor.handSlot.children[0].getWorldPosition(childW);
      heldRightDistM = Number(slotW.distanceTo(childW).toFixed(3));
    }

    let heldLeftDistM: number | undefined;
    if (actor.leftHandSlot.children.length > 0) {
      const slotW = new THREE.Vector3();
      const childW = new THREE.Vector3();
      actor.leftHandSlot.getWorldPosition(slotW);
      actor.leftHandSlot.children[0].getWorldPosition(childW);
      heldLeftDistM = Number(slotW.distanceTo(childW).toFixed(3));
    }

    snap[id] = {
      visible: actor.root.visible,
      isSeated: actor.isSeated,
      seatId: actor.isSeated ? actor.lastSitStandEvent?.seatId ?? null : null,
      pos: [actor.root.position.x, actor.root.position.y, actor.root.position.z],
      footY: actor.root.position.y,
      bodyYaw: actor.root.rotation.y + actor.bodyPivot.rotation.y,
      headYaw: actor.headPivot.rotation.y,
      headPitch: actor.headPivot.rotation.x,
      headWorldPos: [_tmpV1.x, _tmpV1.y, _tmpV1.z],
      headForward: [_tmpV2.x, _tmpV2.y, _tmpV2.z],
      rightPalmPos: [pR.x, pR.y, pR.z],
      leftPalmPos: [pL.x, pL.y, pL.z],
      heldRightDistM,
      heldLeftDistM,
      poseSignature: [
        actor.bodyPivot.rotation.x,
        actor.bodyPivot.rotation.y,
        actor.headPivot.rotation.x,
        actor.headPivot.rotation.y,
        actor.rightArmPivot.rotation.x,
        actor.rightArmPivot.rotation.z,
        actor.leftArmPivot.rotation.x,
        actor.leftArmPivot.rotation.z,
      ],
    };
  }

  return { timeSec, cameraPos, lookAtTargets, actors: snap };
}

/**
 * Evaluates all 5 per-timeline eye & body diagnostic tools on sampled frames.
 */
export function evaluateBodyDiagnostics(
  frames: BodySampleFrame[],
  colliders: SolidCollider[],
  passport: ScenePassport | null,
  _timeline?: CompiledTimeline
): BodyDiagnosticsBundle {
  const gazeIssues: BodyToolIssue[] = [];
  const interIssues: BodyToolIssue[] = [];
  const contactIssues: BodyToolIssue[] = [];
  const jerkIssues: BodyToolIssue[] = [];
  const pauseIssues: BodyToolIssue[] = [];

  const seenKey = new Set<string>();
  const once = (list: BodyToolIssue[], key: string, item: BodyToolIssue) => {
    if (seenKey.has(key)) return;
    seenKey.add(key);
    list.push(item);
  };

  // Track stillness duration per actor for dead_pauses
  const stillSince: Record<string, { startT: number; sig: number[]; pos: [number, number, number]; reported: boolean }> = {};

  for (let fi = 0; fi < frames.length; fi++) {
    const f = frames[fi];
    const actorIds = Object.keys(f.actors);

    for (const id of actorIds) {
      const a = f.actors[id];
      if (!a.visible) continue;

      // 1. GAZE
      const toCam: [number, number, number] = [
        f.cameraPos[0] - a.headWorldPos[0],
        f.cameraPos[1] - a.headWorldPos[1],
        f.cameraPos[2] - a.headWorldPos[2],
      ];
      const camDist = Math.hypot(...toCam);
      const targetId = f.lookAtTargets[id];

      if (!targetId && camDist > 0.8 && camDist < 5.2) {
        const angCam = angleBetween(a.headForward, toCam);
        if (angCam < 0.28) {
          once(gazeIssues, `gaze_cam_${id}_${Math.floor(f.timeSec / 4)}`, {
            tool: 'gaze',
            severity: 'warn',
            timeSec: f.timeSec,
            actorId: id,
            message: `${f.timeSec.toFixed(1)}с ${id}: смотрит прямо в камеру (${Math.round((angCam * 180) / Math.PI)}°) без указанной цели`,
          });
        }
      } else if (targetId) {
        let tgtPos: [number, number, number] | null = null;
        if (f.actors[targetId]?.visible) {
          tgtPos = f.actors[targetId].headWorldPos;
        } else if (passport) {
          const obj = getObjectById(passport, targetId);
          if (obj) tgtPos = [obj.position[0], obj.position[1] + obj.size[1] * 0.65, obj.position[2]];
        }
        if (tgtPos) {
          const dir: [number, number, number] = [
            tgtPos[0] - a.headWorldPos[0],
            tgtPos[1] - a.headWorldPos[1],
            tgtPos[2] - a.headWorldPos[2],
          ];
          const angErr = angleBetween(a.headForward, dir);
          if (angErr > 0.72) {
            once(gazeIssues, `gaze_miss_${id}_${targetId}_${Math.floor(f.timeSec / 3)}`, {
              tool: 'gaze',
              severity: 'warn',
              timeSec: f.timeSec,
              actorId: id,
              message: `${f.timeSec.toFixed(1)}с ${id}: должен смотреть на «${targetId}», отклонение ${Math.round((angErr * 180) / Math.PI)}°`,
            });
          }
        }
      }

      // 2. INTERSECTIONS (actor vs actor, palm vs furniture collider)
      for (const otherId of actorIds) {
        if (otherId <= id) continue;
        const b = f.actors[otherId];
        if (!b.visible) continue;
        const horiz = Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
        if (horiz < 0.44 && Math.abs(a.pos[1] - b.pos[1]) < 1.2) {
          once(interIssues, `int_aa_${id}_${otherId}_${Math.floor(f.timeSec / 2)}`, {
            tool: 'intersections',
            severity: 'error',
            timeSec: f.timeSec,
            actorId: id,
            message: `${f.timeSec.toFixed(1)}с ${id} ↔ ${otherId}: пересечение тел (${(horiz * 100).toFixed(0)} см)`,
          });
        }
      }

      for (const c of colliders) {
        if (a.isSeated && c.ignoreWhenSeated) continue;
        const cMaxY = c.maxY ?? (/desk|table/.test(c.id) ? 0.9 : 2.0);
        const hands: Array<[string, [number, number, number]]> = [
          ['правая кисть', a.rightPalmPos],
          ['левая кисть', a.leftPalmPos],
        ];
        for (const [hLabel, hp] of hands) {
          const insideX = hp[0] > c.minX + 0.04 && hp[0] < c.maxX - 0.04;
          const insideZ = hp[2] > c.minZ + 0.04 && hp[2] < c.maxZ - 0.04;
          const insideY = hp[1] > 0.05 && hp[1] < cMaxY - 0.04;
          if (insideX && insideZ && insideY) {
            once(interIssues, `int_hc_${id}_${c.id}_${hLabel}_${Math.floor(f.timeSec / 3)}`, {
              tool: 'intersections',
              severity: 'warn',
              timeSec: f.timeSec,
              actorId: id,
              message: `${f.timeSec.toFixed(1)}с ${id}: ${hLabel} внутри «${c.label || c.id}»`,
            });
          }
        }
      }

      // 3. CONTACTS (feet on floor, seat alignment, held item gap)
      if (!a.isSeated && Math.abs(a.footY) > 0.12) {
        once(contactIssues, `cnt_floor_${id}_${Math.floor(f.timeSec / 3)}`, {
          tool: 'contacts',
          severity: 'warn',
          timeSec: f.timeSec,
          actorId: id,
          message: `${f.timeSec.toFixed(1)}с ${id}: стопы не на полу (y=${a.footY.toFixed(2)} м)`,
        });
      }
      if (a.isSeated && a.seatId && passport) {
        const seatObj = getObjectById(passport, a.seatId);
        const sitPos = seatObj?.interaction?.seat?.sitPos;
        if (sitPos) {
          const d = Math.hypot(a.pos[0] - sitPos[0], a.pos[2] - sitPos[2]);
          if (d > 0.25) {
            once(contactIssues, `cnt_seat_${id}_${Math.floor(f.timeSec / 4)}`, {
              tool: 'contacts',
              severity: 'warn',
              timeSec: f.timeSec,
              actorId: id,
              message: `${f.timeSec.toFixed(1)}с ${id}: сидит в стороне от seat-точки «${a.seatId}» (${(d * 100).toFixed(0)} см)`,
            });
          }
        }
      }
      if (a.heldRightDistM !== undefined && a.heldRightDistM > 0.26) {
        once(contactIssues, `cnt_rh_${id}`, {
          tool: 'contacts',
          severity: 'warn',
          timeSec: f.timeSec,
          actorId: id,
          message: `${f.timeSec.toFixed(1)}с ${id}: предмет в правой руке смещён (${(a.heldRightDistM * 100).toFixed(0)} см)`,
        });
      }
      if (a.heldLeftDistM !== undefined && a.heldLeftDistM > 0.26) {
        once(contactIssues, `cnt_lh_${id}`, {
          tool: 'contacts',
          severity: 'warn',
          timeSec: f.timeSec,
          actorId: id,
          message: `${f.timeSec.toFixed(1)}с ${id}: предмет в левой руке смещён (${(a.heldLeftDistM * 100).toFixed(0)} см)`,
        });
      }

      // 4. JERKS (vs previous sample)
      if (fi > 0) {
        const prev = frames[fi - 1].actors[id];
        if (prev && prev.visible) {
          const dt = Math.max(0.05, f.timeSec - frames[fi - 1].timeSec);
          const posJump = Math.hypot(a.pos[0] - prev.pos[0], a.pos[2] - prev.pos[2]);
          const maxAngJump = Math.max(
            ...a.poseSignature.map((v, k) => Math.abs(v - prev.poseSignature[k]))
          );
          if (posJump > 1.25 && dt <= 0.65) {
            once(jerkIssues, `jrk_p_${id}_${Math.floor(f.timeSec / 2)}`, {
              tool: 'jerks',
              severity: 'warn',
              timeSec: f.timeSec,
              actorId: id,
              message: `${f.timeSec.toFixed(1)}с ${id}: резкий скачок позиции (${posJump.toFixed(2)} м за ${dt.toFixed(2)}с)`,
            });
          } else if (maxAngJump > 2.0 && dt <= 0.4) {
            once(jerkIssues, `jrk_a_${id}_${Math.floor(f.timeSec / 2)}`, {
              tool: 'jerks',
              severity: 'warn',
              timeSec: f.timeSec,
              actorId: id,
              message: `${f.timeSec.toFixed(1)}с ${id}: резкий рывок кости (${Math.round((maxAngJump * 180) / Math.PI)}° за ${dt.toFixed(2)}с)`,
            });
          }
        }
      }

      // 5. DEAD PAUSES (>3.0s motionless)
      const tracker = stillSince[id];
      if (!tracker) {
        stillSince[id] = { startT: f.timeSec, sig: a.poseSignature, pos: a.pos, reported: false };
      } else {
        const pDiff = Math.hypot(a.pos[0] - tracker.pos[0], a.pos[2] - tracker.pos[2]);
        const sDiff = Math.max(...a.poseSignature.map((v, k) => Math.abs(v - tracker.sig[k])));
        if (pDiff < 0.025 && sDiff < 0.012) {
          if (!tracker.reported && f.timeSec - tracker.startT >= 3.0) {
            tracker.reported = true;
            pauseIssues.push({
              tool: 'dead_pauses',
              severity: 'warn',
              timeSec: tracker.startT,
              actorId: id,
              message: `${tracker.startT.toFixed(1)}–${f.timeSec.toFixed(1)}с ${id}: замирание без дыхания/реакции (>3с)`,
            });
          }
        } else {
          stillSince[id] = { startT: f.timeSec, sig: a.poseSignature, pos: a.pos, reported: false };
        }
      }
    }
  }

  // Also check tabletop food/props sitting flush on table surface if passport present
  if (passport) {
    for (const obj of passport.objects) {
      if (obj.kind === 'food' || obj.kind === 'tool') {
        const aabb = getObjectAabb(obj);
        if (obj.mounted && aabb.minY > 0.05 && Math.abs(aabb.minY - 0.9) > 0.08) {
          contactIssues.push({
            tool: 'contacts',
            severity: 'warn',
            timeSec: 0,
            message: `Предмет «${obj.id}» висит/утоплен (minY=${aabb.minY.toFixed(2)} м, ожидается ~0.90 м)`,
          });
        }
      }
    }
  }

  const tools: Record<BodyToolId, BodyToolReport> = {
    gaze: makeReport('gaze', gazeIssues, 0.2, 0.08),
    intersections: makeReport('intersections', interIssues, 0.28, 0.09),
    contacts: makeReport('contacts', contactIssues, 0.25, 0.08),
    jerks: makeReport('jerks', jerkIssues, 0.22, 0.1),
    dead_pauses: makeReport('dead_pauses', pauseIssues, 0.15, 0.12),
    continuity: makeReport('continuity', [], 0.25, 0.1),
  };

  const ordered = [
    tools.gaze,
    tools.intersections,
    tools.contacts,
    tools.jerks,
    tools.dead_pauses,
    tools.continuity,
  ];
  const overallScore = Number(
    (ordered.reduce((sum, t) => sum + t.score, 0) / ordered.length).toFixed(2)
  );
  return { overallScore, tools, ordered };
}

/**
 * Tool 6: Checks cross-part state continuity between end_state of part N and start_state of part N+1.
 */
export function evaluateCrossPartContinuity(
  prevPart: StoryPartFile,
  nextPart: StoryPartFile
): BodyToolReport {
  const issues: BodyToolIssue[] = [];
  const endState: PartWorldState | undefined = prevPart.end_state;
  const startState: PartWorldState | undefined = nextPart.start_state;

  if (!endState || !startState) {
    return makeReport('continuity', [
      {
        tool: 'continuity',
        severity: 'warn',
        timeSec: 0,
        message: `Часть ${prevPart.part}→${nextPart.part}: отсутствует end_state или start_state`,
      },
    ]);
  }

  const sameMap = endState.map === startState.map;
  if (sameMap) {
    const prevTod = endState.lighting?.time_of_day;
    const nextTod = startState.lighting?.time_of_day;
    if (prevTod && nextTod && prevTod !== nextTod) {
      issues.push({
        tool: 'continuity',
        severity: 'warn',
        timeSec: 0,
        message: `Свет сменился на стыке ${prevPart.part}→${nextPart.part}: ${prevTod} → ${nextTod}`,
      });
    }

    for (const [id, nextActor] of Object.entries(startState.actors ?? {})) {
      const prevActor = endState.actors?.[id];
      if (!prevActor) continue;
      const d = Math.hypot(nextActor.x - prevActor.x, nextActor.z - prevActor.z);
      if (d > 0.25) {
        issues.push({
          tool: 'continuity',
          severity: 'error',
          timeSec: 0,
          actorId: id,
          message: `${id} сдвинулся на стыке ${prevPart.part}→${nextPart.part} на ${d.toFixed(2)} м`,
        });
      }
      const prevSlots = prevActor.slots ?? {};
      const nextSlots = nextActor.slots ?? {};
      for (const slotKey of new Set([...Object.keys(prevSlots), ...Object.keys(nextSlots)])) {
        const a = prevSlots[slotKey] ?? null;
        const b = nextSlots[slotKey] ?? null;
        if (a !== b) {
          issues.push({
            tool: 'continuity',
            severity: 'error',
            timeSec: 0,
            actorId: id,
            message: `${id}.${slotKey} не совпадает (${prevPart.part}→${nextPart.part}): ${a ?? 'пусто'} → ${b ?? 'пусто'}`,
          });
        }
      }
    }

    const prevSurf = endState.surfaces ?? {};
    const nextSurf = startState.surfaces ?? {};
    for (const k of new Set([...Object.keys(prevSurf), ...Object.keys(nextSurf)])) {
      if (prevSurf[k] !== nextSurf[k]) {
        issues.push({
          tool: 'continuity',
          severity: 'error',
          timeSec: 0,
          message: `Предмет «${k}» на стыке ${prevPart.part}→${nextPart.part}: ${prevSurf[k] ?? 'нет'} → ${nextSurf[k] ?? 'нет'}`,
        });
      }
    }

    const prevLamps = endState.lighting?.lamps ?? {};
    const nextLamps = startState.lighting?.lamps ?? {};
    for (const [lid, lv] of Object.entries(prevLamps)) {
      if (nextLamps[lid] !== undefined && nextLamps[lid] !== lv) {
        issues.push({
          tool: 'continuity',
          severity: 'warn',
          timeSec: 0,
          message: `Лампа «${lid}» на стыке ${prevPart.part}→${nextPart.part}: ${lv} → ${nextLamps[lid]}`,
        });
      }
    }
  }

  return makeReport('continuity', issues, 0.25, 0.08);
}
