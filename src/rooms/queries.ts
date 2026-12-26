import type { MinecraftActor } from '../actors/types';
import type { SolidCollider } from '../world/types';
import type {
  CameraAnchor,
  CameraAnchorRole,
  SceneObjectEntry,
  SceneObjectKind,
  SceneObjectTag,
  ScenePassport,
  SceneZone,
} from './types';

export interface ObjectAabb {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function getObjectAabb(obj: SceneObjectEntry): ObjectAabb {
  const [px, py, pz] = obj.position;
  const [sx, sy, sz] = obj.size;
  const absCos = Math.abs(Math.cos(obj.rotationY));
  const absSin = Math.abs(Math.sin(obj.rotationY));
  const ex = (sx * absCos + sz * absSin) * 0.5;
  const ez = (sx * absSin + sz * absCos) * 0.5;
  return {
    minX: px - ex,
    maxX: px + ex,
    minY: py,
    maxY: py + sy,
    minZ: pz - ez,
    maxZ: pz + ez,
  };
}

export function getObjectsByTag(passport: ScenePassport, tag: SceneObjectTag): SceneObjectEntry[] {
  return passport.objects.filter((o) => o.tags.includes(tag));
}

export function getObjectsByKind(passport: ScenePassport, kind: SceneObjectKind): SceneObjectEntry[] {
  return passport.objects.filter((o) => o.kind === kind);
}

export function getObjectById(passport: ScenePassport, id: string): SceneObjectEntry | undefined {
  return passport.objects.find((o) => o.id === id);
}

export function distanceBetweenPoints(
  a: [number, number, number],
  b: [number, number, number]
): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

export function distanceToObject(
  passport: ScenePassport,
  from: [number, number, number],
  objectId: string
): number | null {
  const obj = getObjectById(passport, objectId);
  if (!obj) return null;
  const center: [number, number, number] = [
    obj.position[0],
    obj.position[1] + obj.size[1] * 0.5,
    obj.position[2],
  ];
  return distanceBetweenPoints(from, center);
}

export function getActorZone(
  passport: ScenePassport,
  pos: [number, number, number]
): SceneZone | null {
  for (const z of passport.zones) {
    if (
      pos[0] >= z.bounds.minX &&
      pos[0] <= z.bounds.maxX &&
      pos[2] >= z.bounds.minZ &&
      pos[2] <= z.bounds.maxZ
    ) {
      return z;
    }
  }
  return null;
}

export function segmentIntersectsAabb(
  a: [number, number, number],
  b: [number, number, number],
  box: ObjectAabb
): { hit: boolean; t: number } {
  let tMin = 0;
  let tMax = 1;
  const dirs = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const mins = [box.minX, box.minY, box.minZ];
  const maxs = [box.maxX, box.maxY, box.maxZ];

  for (let i = 0; i < 3; i++) {
    if (Math.abs(dirs[i]) < 1e-6) {
      if (a[i] < mins[i] || a[i] > maxs[i]) return { hit: false, t: 1 };
    } else {
      const ood = 1 / dirs[i];
      let t1 = (mins[i] - a[i]) * ood;
      let t2 = (maxs[i] - a[i]) * ood;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return { hit: false, t: 1 };
    }
  }
  return { hit: tMin >= 0.01 && tMin <= 0.99, t: tMin };
}

export function isSegmentBlockedByBox(
  from: [number, number, number],
  to: [number, number, number],
  colliders?: SolidCollider[],
  actors?: Iterable<MinecraftActor>,
  ignoreIds?: Set<string>
): { blocked: boolean; blockedBy?: string; byActor?: boolean; t: number } {
  let bestT = 1;
  let blockedBy: string | undefined;
  let byActor = false;

  if (colliders) {
    for (const c of colliders) {
      if (ignoreIds?.has(c.id)) continue;
      const fallbackMaxY =
        /desk|table/.test(c.id) ? 0.9 :
        /bed/.test(c.id) ? 0.62 :
        /chair|seat/.test(c.id) ? 1.05 :
        /crate/.test(c.id) ? 0.88 :
        /rail/.test(c.id) ? 1.0 :
        2.0;
      const hit = segmentIntersectsAabb(from, to, {
        minX: c.minX,
        maxX: c.maxX,
        minY: 0,
        maxY: c.maxY ?? fallbackMaxY,
        minZ: c.minZ,
        maxZ: c.maxZ,
      });
      if (hit.hit && hit.t < bestT) {
        bestT = hit.t;
        blockedBy = c.label || c.id;
        byActor = false;
      }
    }
  }

  if (actors) {
    for (const actor of actors) {
      if (!actor.root.visible) continue;
      if (ignoreIds?.has(actor.id)) continue;
      const s = actor.root.scale.y || 1;
      const rx = 0.28 * s;
      const rz = 0.28 * s;
      const hit = segmentIntersectsAabb(from, to, {
        minX: actor.root.position.x - rx,
        maxX: actor.root.position.x + rx,
        minY: actor.root.position.y,
        maxY: actor.root.position.y + 1.82 * s,
        minZ: actor.root.position.z - rz,
        maxZ: actor.root.position.z + rz,
      });
      if (hit.hit && hit.t < bestT) {
        bestT = hit.t;
        blockedBy = actor.id;
        byActor = true;
      }
    }
  }

  return { blocked: blockedBy !== undefined, blockedBy, byActor, t: bestT };
}

export function isObjectVisibleFromPoint(
  passport: ScenePassport,
  from: [number, number, number],
  objectId: string,
  extraColliders?: SolidCollider[],
  actors?: Iterable<MinecraftActor>
): { visible: boolean; blockedBy?: string; byActor?: boolean; t: number } {
  const obj = getObjectById(passport, objectId);
  if (!obj) return { visible: false, blockedBy: 'object_not_found', t: 0 };

  const target: [number, number, number] = [
    obj.position[0],
    obj.position[1] + Math.max(0.1, obj.size[1] * 0.5),
    obj.position[2],
  ];

  // Check passport solid objects first (excluding target itself)
  let bestT = 1;
  let blockedBy: string | undefined;
  let byActor = false;

  for (const other of passport.objects) {
    if (other.id === obj.id || !other.solid || other.kind === 'door' || other.kind === 'window') continue;
    // Skip table directly underneath a tabletop prop (bread/mug/food)
    if (
      other.kind === 'table' &&
      obj.position[1] >= other.position[1] + other.size[1] - 0.15
    ) {
      continue;
    }
    const hit = segmentIntersectsAabb(from, target, getObjectAabb(other));
    if (hit.hit && hit.t < bestT) {
      bestT = hit.t;
      blockedBy = other.id;
      byActor = false;
    }
  }

  const extra = isSegmentBlockedByBox(
    from,
    target,
    extraColliders,
    actors,
    new Set([obj.id])
  );
  if (extra.blocked && extra.t < bestT) {
    bestT = extra.t;
    blockedBy = extra.blockedBy;
    byActor = Boolean(extra.byActor);
  }

  return {
    visible: blockedBy === undefined,
    blockedBy,
    byActor,
    t: bestT,
  };
}

export function findBestCameraAnchor(
  passport: ScenePassport,
  zoneId?: string,
  preferredRoles?: CameraAnchorRole[],
  targetId?: string,
  requireTargetMatch = false
): CameraAnchor | null {
  const anchors = passport.cameraAnchors;
  if (anchors.length === 0) return null;

  let pool = zoneId ? anchors.filter((a) => a.zoneId === zoneId) : anchors;
  if (pool.length === 0) pool = anchors;

  if (targetId) {
    const targeted = pool.filter((a) => a.targets?.includes(targetId));
    if (targeted.length > 0) {
      pool = targeted;
    } else if (requireTargetMatch) {
      const globalTargeted = anchors.filter((a) => a.targets?.includes(targetId));
      if (globalTargeted.length === 0) return null;
      pool = globalTargeted;
    }
  }

  if (preferredRoles && preferredRoles.length > 0) {
    for (const role of preferredRoles) {
      const match = pool.find((a) => a.role === role);
      if (match) return match;
    }
  }

  return pool[0] ?? null;
}
