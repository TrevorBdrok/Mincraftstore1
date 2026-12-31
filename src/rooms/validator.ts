import { findGridPath } from '../world/pathfinding';
import type { SolidCollider } from '../world/types';
import { getObjectAabb, segmentIntersectsAabb } from './queries';
import type {
  PassportValidationIssue,
  PassportValidationResult,
  SceneObjectEntry,
  ScenePassport,
} from './types';

function aabbsOverlap2D(
  a: ReturnType<typeof getObjectAabb>,
  b: ReturnType<typeof getObjectAabb>,
  eps = 0.04
): boolean {
  return (
    a.minX + eps < b.maxX &&
    a.maxX - eps > b.minX &&
    a.minZ + eps < b.maxZ &&
    a.maxZ - eps > b.minZ
  );
}

function aabbsOverlap3D(
  a: ReturnType<typeof getObjectAabb>,
  b: ReturnType<typeof getObjectAabb>,
  eps = 0.04
): boolean {
  return (
    aabbsOverlap2D(a, b, eps) &&
    a.minY + eps < b.maxY &&
    a.maxY - eps > b.minY
  );
}

export function buildCollidersFromPassport(passport: ScenePassport): SolidCollider[] {
  const cols: SolidCollider[] = [];
  for (const obj of passport.objects) {
    if (!obj.solid) continue;
    if (obj.kind === 'door' || obj.kind === 'window' || obj.kind === 'lamp') continue;
    const b = getObjectAabb(obj);
    cols.push({
      id: obj.id,
      label: obj.label || obj.id,
      minX: b.minX,
      maxX: b.maxX,
      minZ: b.minZ,
      maxZ: b.maxZ,
      maxY: b.maxY,
    });
  }
  return cols;
}

function isPointInsideSolid(
  pt: [number, number, number],
  objects: SceneObjectEntry[],
  margin = 0.12
): SceneObjectEntry | null {
  for (const obj of objects) {
    if (!obj.solid || obj.kind === 'lamp' || obj.kind === 'window') continue;
    const b = getObjectAabb(obj);
    if (
      pt[0] >= b.minX - margin &&
      pt[0] <= b.maxX + margin &&
      pt[1] >= b.minY - margin &&
      pt[1] <= b.maxY + margin &&
      pt[2] >= b.minZ - margin &&
      pt[2] <= b.maxZ + margin
    ) {
      return obj;
    }
  }
  return null;
}

/**
 * Validates a ScenePassport:
 * - light source exists
 * - no overlapping solid furniture
 * - chairs have clear exit points
 * - doors have clear entry/exit passages
 * - furniture interaction points are reachable from spawn
 * - camera anchors sit inside room bounds, outside solid blocks, with clear view to lookAt
 */
export function validateScenePassport(passport: ScenePassport): PassportValidationResult {
  const errors: PassportValidationIssue[] = [];
  const warnings: PassportValidationIssue[] = [];
  const colliders = buildCollidersFromPassport(passport);
  const { bounds } = passport;

  // 1. Light source check
  const lights = passport.objects.filter((o) => o.kind === 'lamp' || o.tags.includes('light'));
  if (lights.length === 0) {
    errors.push({
      code: 'missing_light',
      severity: 'error',
      message: 'В комнате нет ни одного источника света (lamp / tag: light).',
      fixHint: 'Добавьте объект lamp через команду add_object.',
    });
  }

  // 2. Overlapping solid objects
  const solidObjs = passport.objects.filter(
    (o) => o.solid && !o.mounted && o.kind !== 'door' && o.kind !== 'window' && o.kind !== 'lamp'
  );
  for (let i = 0; i < solidObjs.length; i++) {
    const a = solidObjs[i];
    const ab = getObjectAabb(a);
    for (let j = i + 1; j < solidObjs.length; j++) {
      const b = solidObjs[j];
      const bb = getObjectAabb(b);
      if (aabbsOverlap3D(ab, bb, 0.05)) {
        errors.push({
          code: 'object_overlap',
          severity: 'error',
          objectId: a.id,
          message: `Объект «${a.id}» пересекается с «${b.id}».`,
          fixHint: `Раздвиньте «${a.id}» и «${b.id}» хотя бы на 0.2 м.`,
        });
      }
    }
  }

  // 3. Chair exit checks & reachability
  const [sx, , sz] = passport.spawnPoint;
  for (const obj of passport.objects) {
    if (obj.kind === 'chair_sit' || obj.kind === 'chair_eat') {
      const seat = obj.interaction?.seat;
      if (seat) {
        const [ex, ey, ez] = seat.exitPos;
        const outOfBounds =
          ex < bounds.minX - 0.05 ||
          ex > bounds.maxX + 0.05 ||
          ez < bounds.minZ - 0.05 ||
          ez > bounds.maxZ + 0.05;
        const blocker = isPointInsideSolid(
          [ex, ey + 0.4, ez],
          passport.objects.filter((o) => o.id !== obj.id),
          0.18
        );
        if (outOfBounds || blocker) {
          errors.push({
            code: 'blocked_chair_exit',
            severity: 'error',
            objectId: obj.id,
            message: outOfBounds
              ? `У стула «${obj.id}» точка выхода вне границ комнаты.`
              : `У стула «${obj.id}» точка выхода перекрыта объектом «${blocker?.id}».`,
            fixHint: `Освободите клетку выхода стула «${obj.id}» (${ex.toFixed(1)}, ${ez.toFixed(1)}).`,
          });
        } else {
          const path = findGridPath(sx, sz, ex, ez, colliders, bounds, new Set([obj.id]));
          if (path.blocked) {
            errors.push({
              code: 'unreachable_object',
              severity: 'error',
              objectId: obj.id,
              message: `Стул «${obj.id}» недостижим от точки старта.`,
              fixHint: path.reason || `Проверьте проход к (${ex.toFixed(1)}, ${ez.toFixed(1)}).`,
            });
          }
        }
      }
    }

    // 4. Door passage check
    if (obj.kind === 'door') {
      const din = obj.interaction?.door_in;
      if (din) {
        const blocker = isPointInsideSolid(
          [din[0], din[1] + 0.5, din[2]],
          passport.objects.filter((o) => o.id !== obj.id),
          0.18
        );
        if (blocker) {
          errors.push({
            code: 'blocked_door_passage',
            severity: 'error',
            objectId: obj.id,
            message: `Проход у двери «${obj.id}» перекрыт объектом «${blocker.id}».`,
            fixHint: `Отодвиньте «${blocker.id}» от двери «${obj.id}».`,
          });
        } else {
          const path = findGridPath(sx, sz, din[0], din[2], colliders, bounds, new Set([obj.id]));
          if (path.blocked) {
            errors.push({
              code: 'blocked_door_passage',
              severity: 'error',
              objectId: obj.id,
              message: `Нет прохода к двери «${obj.id}» от точки старта.`,
              fixHint: path.reason,
            });
          }
        }
      } else {
        warnings.push({
          code: 'blocked_door_passage',
          severity: 'warn',
          objectId: obj.id,
          message: `У двери «${obj.id}» не задана точка входа door_in.`,
        });
      }
    }

    // 5. General use_from reachability
    if (
      obj.interaction?.use_from &&
      obj.kind !== 'chair_sit' &&
      obj.kind !== 'chair_eat' &&
      obj.kind !== 'door'
    ) {
      const [ux, , uz] = obj.interaction.use_from;
      const ignore = new Set<string>([obj.id]);
      const path = findGridPath(sx, sz, ux, uz, colliders, bounds, ignore);
      if (path.blocked) {
        errors.push({
          code: 'unreachable_object',
          severity: 'error',
          objectId: obj.id,
          message: `Объект «${obj.id}» недостижим (точка use_from перекрыта).`,
          fixHint: path.reason,
        });
      }
    }
  }

  // 6. Camera anchors checks
  for (const anchor of passport.cameraAnchors) {
    const [ax, ay, az] = anchor.position;
    const minClear = 0.28;
    if (
      ax < bounds.minX - 0.05 ||
      ax > bounds.maxX + 0.05 ||
      ay < bounds.minY - 0.1 ||
      ay > bounds.maxY + 0.1 ||
      az < bounds.minZ - 0.05 ||
      az > bounds.maxZ + 0.05
    ) {
      errors.push({
        code: 'anchor_out_of_bounds',
        severity: 'error',
        anchorId: anchor.id,
        message: `Якорь камеры «${anchor.id}» вне границ комнаты.`,
        fixHint: `Переместите якорь внутрь (${bounds.minX.toFixed(1)}..${bounds.maxX.toFixed(1)}, ${bounds.minZ.toFixed(1)}..${bounds.maxZ.toFixed(1)}).`,
      });
      continue;
    }

    const insideObj = isPointInsideSolid(anchor.position, passport.objects, minClear * 0.5);
    if (insideObj) {
      errors.push({
        code: 'anchor_inside_block',
        severity: 'error',
        anchorId: anchor.id,
        message: `Якорь камеры «${anchor.id}» находится внутри блока «${insideObj.id}».`,
        fixHint: `Поднимите или сдвиньте якорь «${anchor.id}» от «${insideObj.id}».`,
      });
      continue;
    }

    // Check that camera anchor lookAt stays inside room bounds (does not point out into void)
    const [lx, ly, lz] = anchor.lookAt;
    const lookMargin = 0.65;
    if (
      lx < bounds.minX - lookMargin ||
      lx > bounds.maxX + lookMargin ||
      ly < 0 - lookMargin ||
      ly > bounds.maxY + lookMargin ||
      lz < bounds.minZ - lookMargin ||
      lz > bounds.maxZ + lookMargin
    ) {
      errors.push({
        code: 'anchor_looks_outside',
        severity: 'error',
        anchorId: anchor.id,
        message: `Якорь камеры «${anchor.id}» смотрит за пределы комнаты (${lx.toFixed(1)}, ${ly.toFixed(1)}, ${lz.toFixed(1)}).`,
        fixHint: 'Направьте lookAt внутрь границ комнаты.',
      });
    }

    // Check ray from anchor to lookAt against tall solid blocks (ignore tables below look ray)
    let rayBlocker: SceneObjectEntry | null = null;
    for (const obj of passport.objects) {
      if (!obj.solid || obj.kind === 'door' || obj.kind === 'window' || obj.kind === 'lamp') continue;
      if (obj.kind === 'table' && anchor.position[1] > obj.position[1] + obj.size[1] + 0.05) continue;
      const hit = segmentIntersectsAabb(anchor.position, anchor.lookAt, getObjectAabb(obj));
      if (hit.hit && hit.t < 0.85) {
        rayBlocker = obj;
        break;
      }
    }
    if (rayBlocker) {
      warnings.push({
        code: 'anchor_occluded',
        severity: 'warn',
        anchorId: anchor.id,
        message: `Луч от якоря «${anchor.id}» к цели пересекает «${rayBlocker.id}».`,
        fixHint: `Сдвиньте или поднимите якорь «${anchor.id}».`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Checks whether a closed room map (hasOpenSky === false) has complete floor, ceiling,
 * and 4 perimeter walls without holes revealing empty void.
 */
export function validateRoomEnclosure(mapData: {
  id: string;
  bounds: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
  hasOpenSky?: boolean;
  blocks: Array<{ x: number; y: number; z: number; type: string }>;
}): PassportValidationIssue[] {
  const issues: PassportValidationIssue[] = [];
  if (mapData.hasOpenSky) return issues;

  const blocks = mapData.blocks;
  if (blocks.length === 0) {
    issues.push({
      code: 'room_not_enclosed',
      severity: 'error',
      message: `Комната «${mapData.id}» пуста (нет блоков стен/пола).`,
    });
    return issues;
  }

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = -Infinity;
  for (const b of blocks) {
    if (b.type === 'lamp' || b.type === 'cool_lamp' || b.type === 'red_lamp' || b.type === 'torch' || b.type === 'door' || b.type === 'desk' || b.type === 'chair' || b.type === 'bookshelf' || b.type === 'mug' || b.type === 'window_frame') continue;
    if (b.x < minX) minX = b.x;
    if (b.x > maxX) maxX = b.x;
    if (b.z < minZ) minZ = b.z;
    if (b.z > maxZ) maxZ = b.z;
    if (b.y > maxY) maxY = b.y;
  }

  const hasBlockAt = (tx: number, ty: number, tz: number) =>
    blocks.some(
      (b) => Math.abs(b.x - tx) <= 0.6 && Math.abs(b.y - ty) <= 0.6 && Math.abs(b.z - tz) <= 0.6
    );

  // Check floor & ceiling coverage inside room bounds
  const xStart = Math.round(mapData.bounds.minX);
  const xEnd = Math.round(mapData.bounds.maxX);
  const zStart = Math.round(mapData.bounds.minZ);
  const zEnd = Math.round(mapData.bounds.maxZ);
  let missingFloor = 0;
  let missingCeiling = 0;
  for (let x = xStart; x <= xEnd; x++) {
    for (let z = zStart; z <= zEnd; z++) {
      if (!hasBlockAt(x, -0.5, z)) missingFloor++;
      if (!hasBlockAt(x, maxY, z)) missingCeiling++;
    }
  }
  if (missingFloor > 0) {
    issues.push({
      code: 'room_not_enclosed',
      severity: 'error',
      message: `Комната «${mapData.id}»: дыры в полу (${missingFloor} клеток).`,
    });
  }
  if (missingCeiling > 0) {
    issues.push({
      code: 'room_not_enclosed',
      severity: 'error',
      message: `Комната «${mapData.id}»: дыры в потолке (${missingCeiling} клеток).`,
    });
  }

  // Check 4 perimeter walls up to y = 2.5 (3 rows)
  const wallHeight = Math.min(3, Math.max(2, Math.floor(maxY - 0.5)));
  const checkWall = (name: string, coords: Array<[number, number]>) => {
    let holes = 0;
    for (const [wx, wz] of coords) {
      for (let y = 0; y < wallHeight; y++) {
        if (!hasBlockAt(wx, y + 0.5, wz)) holes++;
      }
    }
    if (holes > 0) {
      issues.push({
        code: 'room_not_enclosed',
        severity: 'error',
        message: `Комната «${mapData.id}»: открытые проёмы/дыры в стене ${name} (${holes} блоков).`,
        fixHint: `Заделайте стену ${name} на всю высоту.`,
      });
    }
  };

  const north: Array<[number, number]> = [];
  const south: Array<[number, number]> = [];
  for (let x = xStart; x <= xEnd; x++) {
    north.push([x, minZ]);
    south.push([x, maxZ]);
  }
  const west: Array<[number, number]> = [];
  const east: Array<[number, number]> = [];
  for (let z = zStart; z <= zEnd; z++) {
    west.push([minX, z]);
    east.push([maxX, z]);
  }
  checkWall('северной (N)', north);
  checkWall('южной (S)', south);
  checkWall('западной (W)', west);
  checkWall('восточной (E)', east);

  return issues;
}
