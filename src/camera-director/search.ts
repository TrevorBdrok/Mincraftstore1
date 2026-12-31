import * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import { evaluateCameraPose, type CameraEvalContext } from './metrics';
import { segmentIntersectsAabb } from './rayHelper';
import type { CameraCandidateSuggestion, CameraFrameEvaluation, ShotSizePreset } from './types';

function radiusRangeForShot(shot: ShotSizePreset): [number, number] {
  switch (shot) {
    case 'close_up':
      return [1.45, 2.35];
    case 'wide':
      return [3.4, 5.4];
    case 'medium':
    default:
      return [2.2, 3.6];
  }
}

function fovsForShot(shot: ShotSizePreset): number[] {
  switch (shot) {
    case 'close_up':
      return [28, 36];
    case 'wide':
      return [48, 58];
    case 'medium':
    default:
      return [38, 46];
  }
}

function describeCandidate(evalRes: CameraFrameEvaluation, pos: THREE.Vector3, focusCenter: THREE.Vector3): string {
  const relH = pos.y - focusCenter.y;
  const heightTag =
    relH > 0.75 ? 'сверху' : relH < 0.15 ? 'снизу' : 'на уровне глаз';
  return `${evalRes.detectedShot}, ${evalRes.angleLabel}, ${heightTag}, FOV ${evalRes.fov}`;
}

function formatScenarioCameraJson(
  pos: [number, number, number],
  lookAt: [number, number, number],
  fov: number
): string {
  return JSON.stringify({
    camera: {
      mode: 'static',
      x: pos[0],
      y: pos[1],
      z: pos[2],
      look_at: lookAt,
      fov,
    },
  });
}

/**
 * Generates ~80 camera candidates around the focus center, raycasts from each candidate to
 * important objects (penalizing occlusion by actors or furniture), discards safety === 0,
 * scores each with weighted mood metrics, and returns the best + top 3 distinct alternatives.
 */
export function searchBestCameras(
  ctx: CameraEvalContext,
  aspect = 16 / 9
): {
  best: CameraFrameEvaluation;
  alternatives: CameraCandidateSuggestion[];
  testedCount: number;
  rejectedSafetyCount: number;
  allCandidatesOccluded: boolean;
  occludedBlocker: { objectId: string; blockedBy: string; byActor: boolean } | null;
} {
  const { actors, props, colliders, bounds, focusInput } = ctx;
  const requestedShot = focusInput.shot ?? 'medium';

  const importantList = Array.from(new Set([...(focusInput.important ?? []), ...focusInput.focus]));
  const targetCenters: Array<{ id: string; pt: [number, number, number] }> = [];
  for (const id of importantList) {
    const a = actors.get(id);
    if (a && a.root.visible) {
      const s = a.root.scale.y || 1;
      targetCenters.push({ id, pt: [a.root.position.x, a.root.position.y + 1.15 * s, a.root.position.z] });
      continue;
    }
    const prop = props.get(id);
    if (prop) {
      targetCenters.push({ id, pt: [prop.homePosition.x, prop.homePosition.y + 0.14, prop.homePosition.z] });
    }
  }

  const checkCandidateOcclusion = (
    camPos: THREE.Vector3
  ): { occludedCount: number; blocker: { objectId: string; blockedBy: string; byActor: boolean } | null } => {
    const from: [number, number, number] = [camPos.x, camPos.y, camPos.z];
    let occludedCount = 0;
    let firstBlocker: { objectId: string; blockedBy: string; byActor: boolean } | null = null;

    for (const tgt of targetCenters) {
      let bestT = 1;
      let hitBy: string | null = null;
      let byActor = false;

      // Check other actors
      for (const [aid, actor] of actors.entries()) {
        if (!actor.root.visible || aid === tgt.id) continue;
        const s = actor.root.scale.y || 1;
        const box = {
          minX: actor.root.position.x - 0.3 * s,
          maxX: actor.root.position.x + 0.3 * s,
          minY: actor.root.position.y,
          maxY: actor.root.position.y + 1.78 * s,
          minZ: actor.root.position.z - 0.24 * s,
          maxZ: actor.root.position.z + 0.24 * s,
        };
        const hit = segmentIntersectsAabb(from, tgt.pt, box);
        if (hit.hit && hit.t > 0.02 && hit.t < 0.94 && hit.t < bestT) {
          bestT = hit.t;
          hitBy = aid;
          byActor = true;
        }
      }

      // Check solid furniture/walls
      for (const col of colliders) {
        if (col.id === tgt.id) continue;
        const colMaxY = col.maxY ?? (col.id.includes('desk') || col.id.includes('table') ? 0.9 : 2.0);
        // Don't let tabletop directly under a target prop self-occlude it
        if (col.id.includes('desk') || col.id.includes('table')) {
          if (tgt.pt[1] >= colMaxY - 0.08 && tgt.pt[0] >= col.minX && tgt.pt[0] <= col.maxX && tgt.pt[2] >= col.minZ && tgt.pt[2] <= col.maxZ) {
            continue;
          }
        }
        const hit = segmentIntersectsAabb(from, tgt.pt, {
          minX: col.minX,
          maxX: col.maxX,
          minY: 0,
          maxY: colMaxY,
          minZ: col.minZ,
          maxZ: col.maxZ,
        });
        if (hit.hit && hit.t > 0.02 && hit.t < 0.94 && hit.t < bestT) {
          bestT = hit.t;
          hitBy = col.id;
          byActor = false;
        }
      }

      if (hitBy) {
        occludedCount++;
        if (!firstBlocker) firstBlocker = { objectId: tgt.id, blockedBy: hitBy, byActor };
      }
    }

    return { occludedCount, blocker: firstBlocker };
  };

  const focusPoints: THREE.Vector3[] = [];
  let baseYaw = Math.PI;
  let hasActor = false;

  for (const id of focusInput.focus) {
    const a = actors.get(id);
    if (a && a.root.visible) {
      const s = a.root.scale.y || 1;
      focusPoints.push(new THREE.Vector3(a.root.position.x, a.root.position.y + 1.15 * s, a.root.position.z));
      if (!hasActor) {
        baseYaw = a.root.rotation.y;
        hasActor = true;
      }
      continue;
    }
    const prop = props.get(id);
    if (prop) focusPoints.push(prop.homePosition.clone());
  }

  if (focusPoints.length === 0) {
    const first = Array.from(actors.values()).find((a) => a.root.visible);
    if (first) {
      const s = first.root.scale.y || 1;
      focusPoints.push(new THREE.Vector3(first.root.position.x, first.root.position.y + 1.15 * s, first.root.position.z));
      baseYaw = first.root.rotation.y;
    } else {
      focusPoints.push(
        new THREE.Vector3(
          (bounds.minX + bounds.maxX) * 0.5,
          1.15,
          (bounds.minZ + bounds.maxZ) * 0.5
        )
      );
    }
  }

  const center = new THREE.Vector3();
  for (const p of focusPoints) center.add(p);
  center.divideScalar(focusPoints.length);

  // Subtle vertical framing offset so head sits comfortably with headroom
  const lookAt = center.clone();
  if (requestedShot === 'close_up') lookAt.y += 0.28;
  else if (requestedShot === 'medium') lookAt.y += 0.1;

  const [rMin, rMax] = radiusRangeForShot(requestedShot);
  const candidateRadii = [rMin, rMax];
  const heightOffsets =
    requestedShot === 'close_up'
      ? [0.18, 0.42]
      : requestedShot === 'wide'
        ? [0.48, 1.08]
        : [0.22, 0.62];
  const fovs = fovsForShot(requestedShot);
  // 10 angles × 2 radii × 2 heights × 2 fovs = 80 candidates
  const angleCount = 10;

  const scored: Array<{
    evalRes: CameraFrameEvaluation;
    pos: THREE.Vector3;
    fov: number;
    occludedCount: number;
    blocker: { objectId: string; blockedBy: string; byActor: boolean } | null;
    rankScore: number;
  }> = [];
  let testedCount = 0;
  let rejectedSafetyCount = 0;
  let unoccludedCandidateCount = 0;
  let fallbackBlocker: { objectId: string; blockedBy: string; byActor: boolean } | null = null;

  for (let ai = 0; ai < angleCount; ai++) {
    const yaw = baseYaw + (ai / angleCount) * Math.PI * 2;
    const sx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    for (const r of candidateRadii) {
      for (const hOff of heightOffsets) {
        const px = THREE.MathUtils.clamp(center.x + sx * r, bounds.minX + 0.5, bounds.maxX - 0.5);
        const pz = THREE.MathUtils.clamp(center.z + cz * r, bounds.minZ + 0.5, bounds.maxZ - 0.5);
        const py = THREE.MathUtils.clamp(center.y + hOff, Math.max(0.5, bounds.minY), bounds.maxY - 0.15);
        const pos = new THREE.Vector3(px, py, pz);

        // Hard filter: min camera distance >= 0.8m from any visible actor head
        let tooCloseToHead = false;
        let backOfHeadPenalty = 0;
        const _fwdCheck = new THREE.Vector3();
        const _toCam = new THREE.Vector3();
        for (const a of actors.values()) {
          if (!a.root.visible) continue;
          const s = a.root.scale.y || 1;
          const headDist = Math.hypot(
            pos.x - a.root.position.x,
            pos.y - (a.root.position.y + 1.56 * s),
            pos.z - a.root.position.z
          );
          if (headDist < 0.8) {
            tooCloseToHead = true;
            break;
          }
          a.getForwardWorldDirection(_fwdCheck);
          _toCam.copy(pos).sub(a.root.position).setY(0);
          if (_toCam.lengthSq() > 1e-4) _toCam.normalize();
          const dotBack = _fwdCheck.x * _toCam.x + _fwdCheck.z * _toCam.z;
          if (dotBack < -0.35 && headDist < 1.55) {
            backOfHeadPenalty += 0.35;
          }
        }
        if (tooCloseToHead) {
          rejectedSafetyCount += fovs.length;
          continue;
        }

        const occ = checkCandidateOcclusion(pos);
        for (const fov of fovs) {
          testedCount++;
          const evalRes = evaluateCameraPose(pos, lookAt, fov, aspect, ctx);
          if (evalRes.metrics.safety === 0) {
            rejectedSafetyCount++;
            continue;
          }
          if (occ.occludedCount === 0) unoccludedCandidateCount++;
          else if (!fallbackBlocker && occ.blocker) fallbackBlocker = occ.blocker;
          const rankScore = evalRes.score - occ.occludedCount * 0.22 - backOfHeadPenalty;
          scored.push({ evalRes, pos, fov, occludedCount: occ.occludedCount, blocker: occ.blocker, rankScore });
        }
      }
    }
  }

  scored.sort((a, b) => b.rankScore - a.rankScore);

  // Pick top 3 spatially distinct alternatives (>= 0.85m apart)
  const distinct: CameraCandidateSuggestion[] = [];
  for (const item of scored) {
    const tooClose = distinct.some((d) => {
      const dist = Math.hypot(
        d.position[0] - item.evalRes.cameraPos[0],
        d.position[1] - item.evalRes.cameraPos[1],
        d.position[2] - item.evalRes.cameraPos[2]
      );
      return dist < 0.85;
    });
    if (tooClose) continue;
    distinct.push({
      rank: distinct.length + 1,
      score: item.evalRes.score,
      description: describeCandidate(item.evalRes, item.pos, center),
      position: item.evalRes.cameraPos,
      lookAt: item.evalRes.lookAt,
      fov: item.evalRes.fov,
      scenarioJson: formatScenarioCameraJson(
        item.evalRes.cameraPos,
        item.evalRes.lookAt,
        item.evalRes.fov
      ),
      metrics: item.evalRes.metrics,
    });
    if (distinct.length >= 3) break;
  }

  const fallback =
    scored[0]?.evalRes ??
    evaluateCameraPose(
      new THREE.Vector3(bounds.maxX - 0.6, Math.min(bounds.maxY - 0.4, 2.2), bounds.maxZ - 0.6),
      lookAt,
      48,
      aspect,
      ctx
    );

  const allCandidatesOccluded = scored.length > 0 && unoccludedCandidateCount === 0;

  return {
    best: fallback,
    alternatives: distinct,
    testedCount,
    rejectedSafetyCount,
    allCandidatesOccluded,
    occludedBlocker: allCandidatesOccluded ? fallbackBlocker : null,
  };
}
