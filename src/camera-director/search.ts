import * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import { evaluateCameraPose, type CameraEvalContext } from './metrics';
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
 * Generates ~72-84 camera candidates around the focus center, discards safety === 0,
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
} {
  const { actors, props, bounds, focusInput } = ctx;
  const requestedShot = focusInput.shot ?? 'medium';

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
  const radii = [rMin, (rMin + rMax) * 0.5, rMax];
  const heightOffsets =
    requestedShot === 'close_up'
      ? [0.18, 0.38]
      : requestedShot === 'wide'
        ? [0.45, 1.05]
        : [0.18, 0.55];
  const fovs = fovsForShot(requestedShot);
  // 12 angles around focus × 2 radii × 2 heights × 2 fovs = ~96 candidates max (72–84 effective)
  const angleCount = 10;

  const scored: Array<{ evalRes: CameraFrameEvaluation; pos: THREE.Vector3; fov: number }> = [];
  let testedCount = 0;
  let rejectedSafetyCount = 0;

  const candidateRadii = radii.slice(0, 2);
  for (let ai = 0; ai < angleCount; ai++) {
    const yaw = baseYaw + (ai / angleCount) * Math.PI * 2;
    const sx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    for (const r of candidateRadii) {
      for (const hOff of heightOffsets) {
        const px = THREE.MathUtils.clamp(center.x + sx * r, bounds.minX + 0.1, bounds.maxX - 0.1);
        const pz = THREE.MathUtils.clamp(center.z + cz * r, bounds.minZ + 0.1, bounds.maxZ - 0.1);
        const py = THREE.MathUtils.clamp(center.y + hOff, Math.max(0.45, bounds.minY), bounds.maxY - 0.1);
        const pos = new THREE.Vector3(px, py, pz);
        for (const fov of fovs) {
          testedCount++;
          const evalRes = evaluateCameraPose(pos, lookAt, fov, aspect, ctx);
          if (evalRes.metrics.safety === 0) {
            rejectedSafetyCount++;
            continue;
          }
          scored.push({ evalRes, pos, fov });
        }
      }
    }
  }

  scored.sort((a, b) => b.evalRes.score - a.evalRes.score);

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

  // Fallback if everything was rejected by safety
  const fallback =
    scored[0]?.evalRes ??
    evaluateCameraPose(
      new THREE.Vector3(bounds.maxX - 0.6, Math.min(bounds.maxY - 0.4, 2.2), bounds.maxZ - 0.6),
      lookAt,
      48,
      aspect,
      ctx
    );

  return {
    best: fallback,
    alternatives: distinct,
    testedCount,
    rejectedSafetyCount,
  };
}
