import * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import type { RoomBounds, SolidCollider, WorldPropHandle } from '../world/types';
import {
  type CameraFocusInput,
  type CameraFrameEvaluation,
  type CameraMetrics,
  type CameraWeightsConfig,
  type MetricKey,
  type MomentMood,
  type PreviousShotState,
  type ProjectedBox2D,
  type ShotSizePreset,
} from './types';

export interface CameraEvalContext {
  actors: Map<string, MinecraftActor>;
  props: Map<string, WorldPropHandle>;
  colliders: SolidCollider[];
  bounds: RoomBounds;
  weights: CameraWeightsConfig;
  focusInput: CameraFocusInput;
  previousShot?: PreviousShotState | null;
}

const _p = new THREE.Vector3();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _camToActor = new THREE.Vector3();
const _lookDir = new THREE.Vector3();

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function actorScaleOf(actor: MinecraftActor): number {
  return actor.root.scale.y || 1;
}

function actorNameRu(id: string): string {
  switch (id) {
    case 'mark':
      return 'Марк';
    case 'oldman':
      return 'Старик';
    case 'girl':
      return 'Девочка';
    case 'brother':
      return 'Брат';
    case 'guard':
      return 'Охранник';
    default:
      return id;
  }
}

/** Ray-AABB slab intersection test. Returns t in [0, maxDist] or null if no hit. */
function rayHitsAabb(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  box: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }
): boolean {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-6) {
    if (ox < box.minX || ox > box.maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ox) * inv;
    let t2 = (box.maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dy) < 1e-6) {
    if (oy < box.minY || oy > box.maxY) return false;
  } else {
    const inv = 1 / dy;
    let t1 = (box.minY - oy) * inv;
    let t2 = (box.maxY - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (oz < box.minZ || oz > box.maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - oz) * inv;
    let t2 = (box.maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return tmin > 0.04 && tmin < maxDist - 0.14;
}

function getActorAabb(actor: MinecraftActor) {
  const s = actorScaleOf(actor);
  const pos = actor.root.position;
  const hw = 0.32 * s;
  const h = 1.85 * s;
  return {
    minX: pos.x - hw,
    maxX: pos.x + hw,
    minY: pos.y,
    maxY: pos.y + h,
    minZ: pos.z - hw,
    maxZ: pos.z + hw,
  };
}

function isSegmentOccluded(
  origin: THREE.Vector3,
  target: THREE.Vector3,
  colliders: SolidCollider[],
  otherActors: MinecraftActor[]
): { blocked: boolean; byActor: boolean } {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.2) return { blocked: false, byActor: false };
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;

  for (const col of colliders) {
    if (
      rayHitsAabb(origin.x, origin.y, origin.z, nx, ny, nz, dist, {
        minX: col.minX,
        maxX: col.maxX,
        minY: 0,
        maxY: col.maxY ?? 2.0,
        minZ: col.minZ,
        maxZ: col.maxZ,
      })
    ) {
      return { blocked: true, byActor: false };
    }
  }

  for (const other of otherActors) {
    if (!other.root.visible) continue;
    if (rayHitsAabb(origin.x, origin.y, origin.z, nx, ny, nz, dist, getActorAabb(other))) {
      return { blocked: true, byActor: true };
    }
  }

  return { blocked: false, byActor: false };
}

function projectPoint(cam: THREE.PerspectiveCamera, pt: THREE.Vector3): {
  x: number;
  y: number;
  inFront: boolean;
  zNdc: number;
} {
  _p.copy(pt).project(cam);
  const inFront = _p.z >= -1 && _p.z <= 1;
  return {
    x: (_p.x + 1) * 0.5,
    y: (1 - _p.y) * 0.5,
    inFront,
    zNdc: _p.z,
  };
}

function projectAabb(
  cam: THREE.PerspectiveCamera,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number
) {
  let sxMin = Infinity;
  let syMin = Infinity;
  let sxMax = -Infinity;
  let syMax = -Infinity;
  let frontCount = 0;

  const xs = [minX, maxX];
  const ys = [minY, maxY];
  const zs = [minZ, maxZ];

  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        _vA.set(xs[ix], ys[iy], zs[iz]);
        const pr = projectPoint(cam, _vA);
        if (pr.inFront) frontCount++;
        if (pr.x < sxMin) sxMin = pr.x;
        if (pr.x > sxMax) sxMax = pr.x;
        if (pr.y < syMin) syMin = pr.y;
        if (pr.y > syMax) syMax = pr.y;
      }
    }
  }

  const inFront = frontCount >= 4;
  if (!inFront || sxMax <= sxMin || syMax <= syMin) {
    return {
      minX: 0,
      minY: 0,
      maxX: 0,
      maxY: 0,
      visibility: 0,
      inFront: false,
    };
  }

  const totalArea = (sxMax - sxMin) * (syMax - syMin);
  const cxMin = Math.max(0, sxMin);
  const cyMin = Math.max(0, syMin);
  const cxMax = Math.min(1, sxMax);
  const cyMax = Math.min(1, syMax);
  const clippedArea = cxMax > cxMin && cyMax > cyMin ? (cxMax - cxMin) * (cyMax - cyMin) : 0;

  return {
    minX: sxMin,
    minY: syMin,
    maxX: sxMax,
    maxY: syMax,
    visibility: totalArea > 1e-6 ? clamp01(clippedArea / totalArea) : 0,
    inFront: true,
  };
}

function classifyAngle(dotFront: number): 'спереди' | '3/4' | 'профиль' | 'сзади' {
  // dotFront = dot(actorForward, dirFromActorToCamera)
  if (dotFront >= 0.78) return 'спереди';
  if (dotFront >= 0.25) return '3/4';
  if (dotFront >= -0.35) return 'профиль';
  return 'сзади';
}

function scoreAngleForMood(dotFront: number, mood: MomentMood): number {
  const angleType = classifyAngle(dotFront);
  switch (mood) {
    case 'emotion':
    case 'reveal':
      if (angleType === '3/4') return 1.0;
      if (angleType === 'спереди') return 0.92;
      if (angleType === 'профиль') return 0.45;
      return 0.16;
    case 'tension':
      if (angleType === 'профиль') return 0.96;
      if (angleType === '3/4') return 0.92;
      if (angleType === 'спереди') return 0.58;
      return 0.45;
    case 'action':
      if (angleType === 'профиль') return 1.0;
      if (angleType === '3/4') return 0.85;
      if (angleType === 'спереди') return 0.6;
      return 0.4;
    case 'calm':
      if (angleType === '3/4') return 0.95;
      if (angleType === 'спереди') return 0.88;
      if (angleType === 'профиль') return 0.7;
      return 0.55;
    case 'comedy':
      if (angleType === 'спереди') return 0.95;
      if (angleType === '3/4') return 1.0;
      if (angleType === 'профиль') return 0.55;
      return 0.2;
    case 'transition':
    default:
      if (angleType === '3/4') return 0.92;
      if (angleType === 'сзади') return 0.82;
      if (angleType === 'профиль') return 0.76;
      return 0.7;
  }
}

function scoreShotSize(
  headHeightPct: number,
  requested: ShotSizePreset,
  ranges: Record<ShotSizePreset, [number, number]>
): { score: number; detected: ShotSizePreset } {
  let detected: ShotSizePreset = 'medium';
  if (headHeightPct >= 0.3) detected = 'close_up';
  else if (headHeightPct < 0.11) detected = 'wide';

  const [lo, hi] = ranges[requested];
  if (headHeightPct >= lo && headHeightPct <= hi) {
    return { score: 1.0, detected };
  }
  const dist = headHeightPct < lo ? lo - headHeightPct : headHeightPct - hi;
  const tol = Math.max(0.08, (hi - lo) * 1.15);
  return { score: clamp01(1 - dist / tol), detected };
}

function scoreSymmetry(
  cam: THREE.PerspectiveCamera,
  props: Map<string, WorldPropHandle>,
  bounds: RoomBounds,
  mood: MomentMood
): { score: number; axisScreenX: number | null; axisLabel: string | null } {
  // Prefer door, desk/table, or room center as main architectural axis
  const candidate =
    props.get('door') ?? props.get('table') ?? props.get('desk') ?? props.get('counter') ?? null;

  let axisWorldX = (bounds.minX + bounds.maxX) * 0.5;
  let axisWorldY = Math.max(1.0, (bounds.minY + bounds.maxY) * 0.35);
  let axisWorldZ = (bounds.minZ + bounds.maxZ) * 0.5;
  let axisLabel = 'ось комнаты';

  if (candidate) {
    axisWorldX = candidate.homePosition.x;
    axisWorldY = candidate.homePosition.y + 0.6;
    axisWorldZ = candidate.homePosition.z;
    axisLabel =
      candidate.type === 'door' ? 'ось двери' : candidate.type === 'desk' ? 'ось стола' : 'ось сцены';
  }

  _vB.set(axisWorldX, axisWorldY, axisWorldZ);
  const pr = projectPoint(cam, _vB);
  if (!pr.inFront) {
    return { score: 0.45, axisScreenX: null, axisLabel: null };
  }

  const dev = Math.abs(pr.x - 0.5);
  let score = 0.5;
  if (mood === 'calm' || mood === 'reveal') {
    score = clamp01(1 - dev / 0.38);
  } else if (mood === 'tension') {
    // Light asymmetry (8–22% off center) creates unease
    if (dev >= 0.08 && dev <= 0.24) score = 1.0;
    else if (dev < 0.08) score = 0.65 + (dev / 0.08) * 0.35;
    else score = clamp01(1 - (dev - 0.24) / 0.3);
  } else {
    score = clamp01(1 - dev / 0.48);
  }

  return { score, axisScreenX: clamp01(pr.x), axisLabel };
}

function scoreDepth(
  cam: THREE.PerspectiveCamera,
  actors: MinecraftActor[],
  props: Map<string, WorldPropHandle>
): number {
  const distances: number[] = [];
  for (const a of actors) {
    if (!a.root.visible) continue;
    const d = cam.position.distanceTo(a.root.position);
    if (d > 0.2 && d < 25) distances.push(d);
  }
  let propCount = 0;
  for (const p of props.values()) {
    const pr = projectPoint(cam, p.homePosition);
    if (pr.inFront && pr.x >= 0.05 && pr.x <= 0.95 && pr.y >= 0.05 && pr.y <= 0.95) {
      const d = cam.position.distanceTo(p.homePosition);
      if (d > 0.2 && d < 22) {
        distances.push(d);
        propCount++;
        if (propCount >= 6) break;
      }
    }
  }

  if (distances.length < 2) return 0.35;
  const minD = Math.min(...distances);
  const maxD = Math.max(...distances);
  const span = maxD - minD;

  // Check foreground/midground/background bucket coverage
  const hasFg = distances.some((d) => d < 2.8);
  const hasMid = distances.some((d) => d >= 2.8 && d < 6.0);
  const hasBg = distances.some((d) => d >= 6.0);
  const layers = (hasFg ? 1 : 0) + (hasMid ? 1 : 0) + (hasBg ? 1 : 0);

  return clamp01(layers * 0.26 + Math.min(1, span / 5.5) * 0.28);
}

function scoreSafety(
  cam: THREE.PerspectiveCamera,
  colliders: SolidCollider[],
  bounds: RoomBounds,
  minWallDist: number,
  minFloorClearance: number
): { score: number; fatal: boolean; reason?: string } {
  const pos = cam.position;

  // Inside solid block / furniture collider
  for (const col of colliders) {
    const maxY = col.maxY ?? 2.0;
    if (
      pos.x > col.minX + 0.02 &&
      pos.x < col.maxX - 0.02 &&
      pos.y > 0.02 &&
      pos.y < maxY - 0.02 &&
      pos.z > col.minZ + 0.02 &&
      pos.z < col.maxZ - 0.02
    ) {
      return { score: 0, fatal: true, reason: `Камера внутри блока (${col.label || col.id})` };
    }
  }

  // Below floor or clipped through ceiling
  const floorDist = pos.y - Math.max(0, bounds.minY - 0.5);
  if (pos.y < minFloorClearance * 0.55) {
    return {
      score: 0,
      fatal: true,
      reason: `Камера у пола (${pos.y.toFixed(2)} м < ${minFloorClearance.toFixed(2)} м)`,
    };
  }

  // Outside room envelope
  if (
    pos.x < bounds.minX - 0.15 ||
    pos.x > bounds.maxX + 0.15 ||
    pos.z < bounds.minZ - 0.15 ||
    pos.z > bounds.maxZ + 0.15
  ) {
    return { score: 0, fatal: true, reason: 'Камера вышла за пределы стен комнаты' };
  }

  // Horizon roll check
  const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const horizonTilt = Math.abs(camRight.y);
  const horizonPenalty = horizonTilt > 0.08 ? clamp01(horizonTilt / 0.4) : 0;

  // Wall distance check (>= 0.5m preferred)
  const wallDist = Math.min(
    pos.x - bounds.minX,
    bounds.maxX - pos.x,
    pos.z - bounds.minZ,
    bounds.maxZ - pos.z
  );
  const wallScore =
    wallDist >= minWallDist ? 1.0 : clamp01(0.25 + (wallDist / Math.max(0.05, minWallDist)) * 0.75);
  const floorScore =
    floorDist >= minFloorClearance ? 1.0 : clamp01(floorDist / Math.max(0.05, minFloorClearance));

  const score = clamp01(Math.min(wallScore, floorScore) - horizonPenalty * 0.5);
  let reason: string | undefined;
  if (wallDist < minWallDist) {
    reason = `Камера слишком близко к стене (${Math.max(0, wallDist).toFixed(2)} м, цель ≥ ${minWallDist.toFixed(2)} м)`;
  } else if (horizonTilt > 0.12) {
    reason = 'Завален горизонт камеры';
  }
  return { score, fatal: false, reason };
}

function computeAxisSideSign(
  camPos: THREE.Vector3,
  a1: MinecraftActor,
  a2: MinecraftActor
): number {
  const dx = a2.root.position.x - a1.root.position.x;
  const dz = a2.root.position.z - a1.root.position.z;
  const cx = camPos.x - a1.root.position.x;
  const cz = camPos.z - a1.root.position.z;
  const cross = dx * cz - dz * cx;
  return cross >= 0 ? 1 : -1;
}

function scoreContinuity(
  camPos: THREE.Vector3,
  lookAt: THREE.Vector3,
  detectedShot: ShotSizePreset,
  focusActors: MinecraftActor[],
  prev: PreviousShotState | null | undefined,
  thresholds: CameraWeightsConfig['thresholds']
): { score: number; reason?: string } {
  if (!prev) return { score: 1.0 };

  let score = 1.0;
  const notes: string[] = [];

  // 180-degree rule between two actors
  if (focusActors.length >= 2 && typeof prev.actorAxisSideSign === 'number') {
    const curSign = computeAxisSideSign(camPos, focusActors[0], focusActors[1]);
    if (curSign !== prev.actorAxisSideSign) {
      score -= 0.45;
      notes.push('пересечена ось 180°');
    }
  }

  // Angle change >= 30° or shot-size change
  const prevDirX = prev.lookAt[0] - prev.cameraPos[0];
  const prevDirZ = prev.lookAt[2] - prev.cameraPos[2];
  const curDirX = lookAt.x - camPos.x;
  const curDirZ = lookAt.z - camPos.z;
  const lenP = Math.hypot(prevDirX, prevDirZ);
  const lenC = Math.hypot(curDirX, curDirZ);
  if (lenP > 0.1 && lenC > 0.1) {
    const dot = (prevDirX * curDirX + prevDirZ * curDirZ) / (lenP * lenC);
    const angleDeg = (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
    const sameShot = prev.shotSize === detectedShot;
    if (angleDeg < thresholds.minAngleDeltaDeg && sameShot) {
      score -= 0.25;
      notes.push(`скачок ракурса ${Math.round(angleDeg)}° < ${thresholds.minAngleDeltaDeg}°`);
    }
  }

  // Hold duration check (>= 2s)
  if (prev.holdDurationSec > 0 && prev.holdDurationSec < thresholds.minShotHoldSec) {
    score -= 0.22;
    notes.push(`предыдущий план короче ${thresholds.minShotHoldSec.toFixed(1)} с`);
  }

  return {
    score: clamp01(score),
    reason: notes.length > 0 ? `Монтаж: ${notes.join(', ')}` : undefined,
  };
}

export function computeWeightedScore(
  metrics: CameraMetrics,
  mood: MomentMood,
  weights: CameraWeightsConfig
): number {
  if (metrics.safety === 0) return 0;
  const w = weights.moodWeights[mood] ?? weights.moodWeights.calm;
  let sum = 0;
  let wSum = 0;
  (Object.keys(w) as MetricKey[]).forEach((k) => {
    sum += w[k] * metrics[k];
    wSum += w[k];
  });
  return wSum > 0 ? clamp01(sum / wSum) : 0;
}

export function gradeForScore(score: number, weights: CameraWeightsConfig): 'good' | 'warn' | 'bad' {
  if (score >= weights.thresholds.goodScore) return 'good';
  if (score >= weights.thresholds.warnScore) return 'warn';
  return 'bad';
}

export function inferShotFromContext(
  hintMode: string | undefined,
  mood: MomentMood
): ShotSizePreset {
  if (hintMode === 'close_up' || hintMode === 'reaction') return 'close_up';
  if (hintMode === 'wide' || hintMode === 'pull_out') return 'wide';
  if (hintMode === 'over_shoulder' || hintMode === 'two_shot' || hintMode === 'follow') return 'medium';
  if (mood === 'emotion') return 'close_up';
  if (mood === 'calm' || mood === 'transition') return 'wide';
  return 'medium';
}

/**
 * Evaluates a camera pose mathematically against actors, props, colliders, and mood rules.
 */
export function evaluateCameraPose(
  cameraPos: THREE.Vector3,
  lookAt: THREE.Vector3,
  fov: number,
  aspect: number,
  ctx: CameraEvalContext
): CameraFrameEvaluation {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 60);
  cam.position.copy(cameraPos);
  cam.lookAt(lookAt);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const { actors, props, colliders, bounds, weights, focusInput, previousShot } = ctx;
  const th = weights.thresholds;
  const mood = focusInput.mood;
  const requestedShot = focusInput.shot ?? inferShotFromContext(undefined, mood);

  const visibleActors = Array.from(actors.values()).filter((a) => a.root.visible);
  const focusActors: MinecraftActor[] = [];
  const focusProps: WorldPropHandle[] = [];

  for (const id of focusInput.focus) {
    const a = actors.get(id);
    if (a && a.root.visible) {
      if (!focusActors.includes(a)) focusActors.push(a);
      continue;
    }
    const prop = props.get(id);
    if (prop) focusProps.push(prop);
  }
  if (focusActors.length === 0 && visibleActors.length > 0) {
    focusActors.push(visibleActors[0]);
  }

  const primaryActor =
    (focusInput.primary && actors.get(focusInput.primary)) || focusActors[0] || null;

  const boxes: ProjectedBox2D[] = [];
  const reasons: string[] = [];

  let visibilitySum = 0;
  let visibilityCount = 0;
  let occlusionPenalty = 0;
  let occlusionChecks = 0;

  // Evaluate visible focus actors (or all visible actors for overlay)
  const overlayActors = Array.from(new Set([...focusActors, ...visibleActors]));
  for (const actor of overlayActors) {
    const isFocus = focusActors.includes(actor);
    const isPrimary = actor === primaryActor;
    const s = actorScaleOf(actor);
    const aabb = getActorAabb(actor);
    const proj = projectAabb(
      cam,
      aabb.minX,
      aabb.minY,
      aabb.minZ,
      aabb.maxX,
      aabb.maxY,
      aabb.maxZ
    );

    const headTop = new THREE.Vector3(actor.root.position.x, actor.root.position.y + 1.85 * s, actor.root.position.z);
    const headMid = new THREE.Vector3(actor.root.position.x, actor.root.position.y + 1.56 * s, actor.root.position.z);
    const chest = new THREE.Vector3(actor.root.position.x, actor.root.position.y + 1.15 * s, actor.root.position.z);

    const pHeadTop = projectPoint(cam, headTop);
    const pHeadMid = projectPoint(cam, headMid);
    const pHeadBot = projectPoint(
      cam,
      new THREE.Vector3(actor.root.position.x, actor.root.position.y + 1.32 * s, actor.root.position.z)
    );
    const pChest = projectPoint(cam, chest);

    const headVisible =
      pHeadTop.inFront &&
      pHeadTop.x >= 0.02 &&
      pHeadTop.x <= 0.98 &&
      pHeadTop.y >= 0.0 &&
      pHeadTop.y <= 0.98;
    const torsoVisible =
      pChest.inFront && pChest.x >= 0.02 && pChest.x <= 0.98 && pChest.y >= 0.02 && pChest.y <= 0.98;

    const headHeightPct =
      pHeadTop.inFront && pHeadBot.inFront ? Math.abs(pHeadBot.y - pHeadTop.y) : 0;
    const headroomPct = pHeadTop.inFront ? pHeadTop.y : -1;

    // Facing / angle relative to camera
    actor.getForwardWorldDirection(_fwd);
    _camToActor.copy(cam.position).sub(actor.root.position).setY(0);
    if (_camToActor.lengthSq() > 1e-4) _camToActor.normalize();
    const dotFront = _fwd.x * _camToActor.x + _fwd.z * _camToActor.z;
    const angleLabel = classifyAngle(dotFront);

    // Lead room: project point ahead of gaze and check if it moves toward open center space
    _lookDir.copy(actor.root.position).addScaledVector(_fwd, 0.9);
    _lookDir.y = actor.root.position.y + 1.5 * s;
    const pAhead = projectPoint(cam, _lookDir);
    const gazeDx = pAhead.x - pHeadMid.x;
    const leadRoom =
      Math.abs(gazeDx) < 0.02
        ? 0.85
        : gazeDx > 0
          ? clamp01((1 - pHeadMid.x) / 0.55)
          : clamp01(pHeadMid.x / 0.55);

    // Occlusion rays against walls/props & other actors
    const others = visibleActors.filter((o) => o !== actor);
    const headOcc = isSegmentOccluded(cam.position, headMid, colliders, others);
    const chestOcc = isSegmentOccluded(cam.position, chest, colliders, others);

    boxes.push({
      id: actor.id,
      label: actorNameRu(actor.id),
      kind: 'actor',
      minX: proj.minX,
      minY: proj.minY,
      maxX: proj.maxX,
      maxY: proj.maxY,
      visibility: proj.visibility,
      headVisible,
      torsoVisible,
      headHeightPct,
      headroomPct,
      leadRoomScore: leadRoom,
      angleLabel,
      occludedHead: headOcc.blocked,
      occludedChest: chestOcc.blocked,
      inFront: proj.inFront,
      isPrimary,
    });

    if (isFocus) {
      let actorVis = proj.visibility;
      if (!headVisible || !torsoVisible) actorVis *= 0.65;
      visibilitySum += actorVis;
      visibilityCount++;

      const goal = focusActors.length >= 2 ? th.minTwoActorVisibility : th.minSingleActorVisibility;
      if (proj.visibility < goal) {
        reasons.push(
          `${actorNameRu(actor.id)} виден на ${Math.round(proj.visibility * 100)}%, цель ${Math.round(goal * 100)}%`
        );
      }
      if (!headVisible) {
        reasons.push(`Голова «${actorNameRu(actor.id)}» обрезана краем кадра`);
      }

      occlusionChecks += 2;
      if (headOcc.blocked) {
        occlusionPenalty += 1.25;
        reasons.push(
          headOcc.byActor
            ? `Голова «${actorNameRu(actor.id)}» перекрыта другим актёром`
            : `Голова «${actorNameRu(actor.id)}» перекрыта блоком/стеной`
        );
      }
      if (chestOcc.blocked) {
        occlusionPenalty += 0.75;
      }
    }
  }

  // Evaluate focus props visibility & occlusion
  for (const prop of focusProps) {
    const pos = prop.homePosition;
    const aabb = {
      minX: pos.x - 0.35,
      maxX: pos.x + 0.35,
      minY: pos.y,
      maxY: pos.y + 0.75,
      minZ: pos.z - 0.35,
      maxZ: pos.z + 0.35,
    };
    const proj = projectAabb(cam, aabb.minX, aabb.minY, aabb.minZ, aabb.maxX, aabb.maxY, aabb.maxZ);
    const propOcc = isSegmentOccluded(cam.position, pos, colliders, visibleActors);
    boxes.push({
      id: prop.id,
      label: prop.id,
      kind: 'prop',
      minX: proj.minX,
      minY: proj.minY,
      maxX: proj.maxX,
      maxY: proj.maxY,
      visibility: proj.visibility,
      headVisible: proj.visibility > 0.6,
      torsoVisible: proj.visibility > 0.6,
      headHeightPct: 0,
      headroomPct: 0,
      leadRoomScore: 1,
      angleLabel: 'объект',
      occludedHead: propOcc.blocked,
      occludedChest: false,
      inFront: proj.inFront,
      isPrimary: false,
    });
    visibilitySum += proj.visibility;
    visibilityCount++;
    occlusionChecks++;
    if (propOcc.blocked) {
      occlusionPenalty += 1.0;
      reasons.push(`Предмет «${prop.id}» перекрыт`);
    }
  }

  const visibility = visibilityCount > 0 ? clamp01(visibilitySum / visibilityCount) : 1.0;
  const occlusion = occlusionChecks > 0 ? clamp01(1 - occlusionPenalty / occlusionChecks) : 1.0;

  // Primary actor metrics (shotSize, composition, angle)
  const primaryBox = boxes.find((b) => b.isPrimary && b.kind === 'actor') ?? boxes.find((b) => b.kind === 'actor');
  let shotSize = 0.75;
  let detectedShot: ShotSizePreset = requestedShot;
  let composition = 0.75;
  let angle = 0.75;
  let angleLabel = '—';

  if (primaryBox && primaryActor && primaryBox.inFront) {
    const ss = scoreShotSize(primaryBox.headHeightPct, requestedShot, th.shotSizeRanges);
    shotSize = ss.score;
    detectedShot = ss.detected;
    if (shotSize < 0.62) {
      const [lo, hi] = th.shotSizeRanges[requestedShot];
      reasons.push(
        `Размер головы ${Math.round(primaryBox.headHeightPct * 100)}%, для «${requestedShot}» нужно ${Math.round(lo * 100)}–${Math.round(hi * 100)}%`
      );
    }

    // Rule of thirds (closest vertical line x=0.333 or 0.667, head/eyes near y=0.333)
    const cx = (primaryBox.minX + primaryBox.maxX) * 0.5;
    const dxThird = Math.min(Math.abs(cx - 1 / 3), Math.abs(cx - 2 / 3));
    const thirdsX = clamp01(1 - dxThird / 0.28);

    // Headroom 6–12%
    const hr = primaryBox.headroomPct;
    let headroom = 1.0;
    if (hr >= th.headroomMin && hr <= th.headroomMax) {
      headroom = 1.0;
    } else if (hr < th.headroomMin) {
      headroom = clamp01(hr / Math.max(0.01, th.headroomMin));
      if (hr < 0.035) reasons.push(`Малый запас над головой (${Math.round(hr * 100)}%, норма 6–12%)`);
    } else {
      headroom = clamp01(1 - (hr - th.headroomMax) / 0.28);
      if (hr > 0.22) reasons.push(`Слишком много пустоты над головой (${Math.round(hr * 100)}%)`);
    }

    composition = clamp01(thirdsX * 0.42 + headroom * 0.34 + primaryBox.leadRoomScore * 0.24);

    // Angle score based on mood
    primaryActor.getForwardWorldDirection(_fwd);
    _camToActor.copy(cam.position).sub(primaryActor.root.position).setY(0);
    if (_camToActor.lengthSq() > 1e-4) _camToActor.normalize();
    const dotFront = _fwd.x * _camToActor.x + _fwd.z * _camToActor.z;
    angle = scoreAngleForMood(dotFront, mood);
    angleLabel = primaryBox.angleLabel;
    if (angle < 0.45 && (mood === 'emotion' || mood === 'reveal')) {
      reasons.push(`Для момента «${mood}» лицо снято невыгодно (${angleLabel})`);
    }
  } else if (primaryActor) {
    shotSize = 0.05;
    composition = 0.05;
    angle = 0.05;
    reasons.push(`Главный актёр «${actorNameRu(primaryActor.id)}» вне кадра`);
  }

  const sym = scoreSymmetry(cam, props, bounds, mood);
  const depth = scoreDepth(cam, visibleActors, props);
  const safetyRes = scoreSafety(cam, colliders, bounds, th.minWallDistance, th.minFloorClearance);
  let safetyScore = safetyRes.score;
  if (safetyRes.reason) reasons.push(safetyRes.reason);

  // Enforce min camera-to-any-visible-actor-head distance >= 0.8 blocks
  for (const actor of visibleActors) {
    const s = actorScaleOf(actor);
    const headPos = _vA.set(actor.root.position.x, actor.root.position.y + 1.56 * s, actor.root.position.z);
    const hd = cam.position.distanceTo(headPos);
    if (hd < 0.8) {
      safetyScore = Math.min(safetyScore, hd < 0.45 ? 0 : 0.25);
      reasons.push(`Камера слишком близко к голове «${actorNameRu(actor.id)}» (${hd.toFixed(2)} м < 0.80 м)`);
    }
  }

  const contRes = scoreContinuity(cam.position, lookAt, detectedShot, focusActors, previousShot, th);
  if (contRes.reason) reasons.push(contRes.reason);

  const metrics: CameraMetrics = {
    visibility,
    occlusion,
    shotSize,
    composition,
    angle,
    symmetry: sym.score,
    depth,
    safety: safetyScore,
    continuity: contRes.score,
  };

  const score = computeWeightedScore(metrics, mood, weights);
  return {
    score,
    grade: gradeForScore(score, weights),
    mood,
    requestedShot,
    detectedShot,
    cameraPos: [
      Number(cam.position.x.toFixed(2)),
      Number(cam.position.y.toFixed(2)),
      Number(cam.position.z.toFixed(2)),
    ],
    lookAt: [
      Number(lookAt.x.toFixed(2)),
      Number(lookAt.y.toFixed(2)),
      Number(lookAt.z.toFixed(2)),
    ],
    fov: Math.round(fov),
    metrics,
    reasons: reasons.slice(0, 5),
    boxes,
    symmetryAxisScreenX: sym.axisScreenX,
    symmetryAxisLabel: sym.axisLabel,
    angleLabel,
  };
}

export function buildAxisSideSign(
  camPos: THREE.Vector3,
  focusIds: string[],
  actors: Map<string, MinecraftActor>
): number | undefined {
  const pair: MinecraftActor[] = [];
  for (const id of focusIds) {
    const a = actors.get(id);
    if (a && a.root.visible) pair.push(a);
    if (pair.length >= 2) break;
  }
  if (pair.length < 2) return undefined;
  return computeAxisSideSign(camPos, pair[0], pair[1]);
}
