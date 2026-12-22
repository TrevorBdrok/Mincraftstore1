import type { RoomBounds, SolidCollider } from './types';

export interface PathPoint {
  x: number;
  z: number;
}

export interface PathResult {
  points: PathPoint[];
  blocked: boolean;
  reason?: string;
}

const GRID_STEP = 0.5; // Half-block resolution for smooth navigation around desks and chairs
const ACTOR_MARGIN = 0.26; // Matches actor collision radius + tiny clearance

function isBlockedAt(
  x: number,
  z: number,
  colliders: SolidCollider[],
  bounds: RoomBounds,
  ignoreColliderIds?: Set<string>
): boolean {
  if (x < bounds.minX - 0.1 || x > bounds.maxX + 0.1 || z < bounds.minZ - 0.1 || z > bounds.maxZ + 0.1) {
    return true;
  }
  for (const col of colliders) {
    if (ignoreColliderIds?.has(col.id)) continue;
    if (
      x + ACTOR_MARGIN > col.minX &&
      x - ACTOR_MARGIN < col.maxX &&
      z + ACTOR_MARGIN > col.minZ &&
      z - ACTOR_MARGIN < col.maxZ
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Grid A* pathfinder respecting solid walls, desks, bookshelves, and furniture.
 * Prevents diagonal corner-cutting so the character never clips through solid blocks.
 */
export function findGridPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  colliders: SolidCollider[],
  bounds: RoomBounds,
  ignoreColliderIds?: Set<string>
): PathResult {
  // Fast check if direct segment has zero obstacle intersection
  const samples = Math.max(4, Math.ceil(Math.hypot(goalX - startX, goalZ - startZ) / 0.2));
  let directClear = true;
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const sx = startX + (goalX - startX) * t;
    const sz = startZ + (goalZ - startZ) * t;
    if (isBlockedAt(sx, sz, colliders, bounds, ignoreColliderIds)) {
      directClear = false;
      break;
    }
  }
  if (directClear) {
    return { points: [{ x: startX, z: startZ }, { x: goalX, z: goalZ }], blocked: false };
  }

  // Build integer grid
  const minGx = Math.floor((bounds.minX - 0.5) / GRID_STEP);
  const maxGx = Math.ceil((bounds.maxX + 0.5) / GRID_STEP);
  const minGz = Math.floor((bounds.minZ - 0.5) / GRID_STEP);
  const maxGz = Math.ceil((bounds.maxZ + 0.5) / GRID_STEP);

  const toGx = (x: number) => Math.round(x / GRID_STEP);
  const toGz = (z: number) => Math.round(z / GRID_STEP);
  const toWx = (gx: number) => gx * GRID_STEP;
  const toWz = (gz: number) => gz * GRID_STEP;

  const sGx = toGx(startX);
  const sGz = toGz(startZ);
  let gGx = toGx(goalX);
  let gGz = toGz(goalZ);

  // If goal cell itself is strictly inside a solid block/wall, fail loudly rather than walking through wall
  if (isBlockedAt(goalX, goalZ, colliders, bounds, ignoreColliderIds)) {
    return {
      points: [{ x: startX, z: startZ }],
      blocked: true,
      reason: `Цель (${goalX.toFixed(1)}, ${goalZ.toFixed(1)}) находится внутри препятствия или за стеной`,
    };
  }

  // Clamp goal grid node to walkable bounds
  if (gGx < minGx || gGx > maxGx || gGz < minGz || gGz > maxGz) {
    return {
      points: [{ x: startX, z: startZ }],
      blocked: true,
      reason: `Цель (${goalX.toFixed(1)}, ${goalZ.toFixed(1)}) вне границ карты`,
    };
  }

  const key = (gx: number, gz: number) => `${gx},${gz}`;
  const blockedCache = new Map<string, boolean>();
  const isNodeBlocked = (gx: number, gz: number) => {
    // Never block the exact start cell so actor can step out of tight spots
    if (gx === sGx && gz === sGz) return false;
    const k = key(gx, gz);
    const cached = blockedCache.get(k);
    if (cached !== undefined) return cached;
    const b = isBlockedAt(toWx(gx), toWz(gz), colliders, bounds, ignoreColliderIds);
    blockedCache.set(k, b);
    return b;
  };

  // Snap goal to nearest open grid neighbor if rounding landed on a collider rim
  if (isNodeBlocked(gGx, gGz)) {
    const offsets = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let found = false;
    for (const [ox, oz] of offsets) {
      if (!isNodeBlocked(gGx + ox, gGz + oz)) {
        gGx += ox;
        gGz += oz;
        found = true;
        break;
      }
    }
    if (!found) {
      return {
        points: [{ x: startX, z: startZ }],
        blocked: true,
        reason: `Путь к (${goalX.toFixed(1)}, ${goalZ.toFixed(1)}) полностью перекрыт`,
      };
    }
  }

  const open: Array<{ gx: number; gz: number; g: number; f: number }> = [
    { gx: sGx, gz: sGz, g: 0, f: Math.hypot(gGx - sGx, gGz - sGz) },
  ];
  const gScore = new Map<string, number>([[key(sGx, sGz), 0]]);
  const cameFrom = new Map<string, string>();
  const closed = new Set<string>();

  const neighbors = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.4142],
    [1, -1, 1.4142],
    [-1, 1, 1.4142],
    [-1, -1, 1.4142],
  ];

  let iter = 0;
  let reached = false;
  while (open.length > 0 && iter++ < 1200) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const ck = key(cur.gx, cur.gz);

    if (cur.gx === gGx && cur.gz === gGz) {
      reached = true;
      break;
    }
    closed.add(ck);

    for (const [dx, dz, cost] of neighbors) {
      const nx = cur.gx + dx;
      const nz = cur.gz + dz;
      if (nx < minGx || nx > maxGx || nz < minGz || nz > maxGz) continue;
      const nk = key(nx, nz);
      if (closed.has(nk)) continue;
      if (isNodeBlocked(nx, nz)) continue;

      // Prevent diagonal corner cutting through desk/wall corners
      if (dx !== 0 && dz !== 0) {
        if (isNodeBlocked(cur.gx + dx, cur.gz) || isNodeBlocked(cur.gx, cur.gz + dz)) continue;
      }

      const tentative = cur.g + cost;
      const prevG = gScore.get(nk);
      if (prevG === undefined || tentative < prevG) {
        cameFrom.set(nk, ck);
        gScore.set(nk, tentative);
        const f = tentative + Math.hypot(gGx - nx, gGz - nz);
        open.push({ gx: nx, gz: nz, g: tentative, f });
      }
    }
  }

  if (!reached) {
    return {
      points: [{ x: startX, z: startZ }],
      blocked: true,
      reason: `Путь к (${goalX.toFixed(1)}, ${goalZ.toFixed(1)}) не найден (нет прохода)`,
    };
  }

  // Reconstruct path
  const raw: PathPoint[] = [];
  let curKey: string | undefined = key(gGx, gGz);
  while (curKey) {
    const [gxStr, gzStr] = curKey.split(',');
    raw.push({ x: toWx(Number(gxStr)), z: toWz(Number(gzStr)) });
    curKey = cameFrom.get(curKey);
  }
  raw.reverse();

  // Anchor exact start and exact goal coordinates
  raw[0] = { x: startX, z: startZ };
  raw[raw.length - 1] = { x: goalX, z: goalZ };

  // Simplify collinear / clear intermediate nodes for cleaner walking
  const simplified: PathPoint[] = [raw[0]];
  let anchorIdx = 0;
  while (anchorIdx < raw.length - 1) {
    let farthest = anchorIdx + 1;
    for (let testIdx = raw.length - 1; testIdx > anchorIdx + 1; testIdx--) {
      const a = raw[anchorIdx];
      const b = raw[testIdx];
      const steps = Math.max(3, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.18));
      let clear = true;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        if (isBlockedAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, colliders, bounds, ignoreColliderIds)) {
          clear = false;
          break;
        }
      }
      if (clear) {
        farthest = testIdx;
        break;
      }
    }
    simplified.push(raw[farthest]);
    anchorIdx = farthest;
  }

  return { points: simplified, blocked: false };
}
