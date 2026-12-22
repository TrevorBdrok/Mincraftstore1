import * as THREE from 'three';
import { buildDataItem } from '../props/buildItem';
import { gripStore } from '../props/gripStore';
import type { GripMode, GripProfile, PropHand } from '../props/gripTypes';
import { ITEM_DEFINITIONS, STARTER_ITEM_LIST } from '../props/itemDefinitions';

// Exact rig dimensions matching createMinecraftActor.ts (Classic 4px arm)
const ACTOR_PX = 0.05625;
const SHOULDER_Y = 22.5 * ACTOR_PX;
const SHOULDER_X = 6 * ACTOR_PX;
const ELBOW_OFFSET_Y = -4.5 * ACTOR_PX;
const PALM_LOCAL = new THREE.Vector3(0, -5.0 * ACTOR_PX, 1.6 * ACTOR_PX);

export interface GripCheckItemResult {
  itemId: string;
  itemLabel: string;
  profileName: string;
  mode: GripMode;
  hand: PropHand;
  status: 'ok' | 'problem';
  metrics: {
    anchorToHandDistM: number;
    bodyPenetrationM: number;
    handOverlapM: number;
    orientationDot: number;
    twoHandSpacingM: number | null;
    symmetryErrorM: number | null;
    secondaryHandGapM: number | null;
  };
  issues: string[];
}

export interface GripSelfCheckReport {
  generatedAt: string;
  totalProfiles: number;
  okCount: number;
  problemCount: number;
  results: GripCheckItemResult[];
}

interface HeadlessArmRig {
  root: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  handSlot: THREE.Group;
  leftHandSlot: THREE.Group;
}

function createHeadlessRig(): HeadlessArmRig {
  const root = new THREE.Group();
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-SHOULDER_X, SHOULDER_Y, 0);
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(SHOULDER_X, SHOULDER_Y, 0);

  const rightElbowPivot = new THREE.Group();
  rightElbowPivot.position.set(0, ELBOW_OFFSET_Y, 0);
  const leftElbowPivot = new THREE.Group();
  leftElbowPivot.position.set(0, ELBOW_OFFSET_Y, 0);

  const handSlot = new THREE.Group();
  handSlot.position.copy(PALM_LOCAL);
  const leftHandSlot = new THREE.Group();
  leftHandSlot.position.copy(PALM_LOCAL);

  rightElbowPivot.add(handSlot);
  rightArmPivot.add(rightElbowPivot);
  leftElbowPivot.add(leftHandSlot);
  leftArmPivot.add(leftElbowPivot);
  root.add(rightArmPivot, leftArmPivot);

  return {
    root,
    rightArmPivot,
    leftArmPivot,
    rightElbowPivot,
    leftElbowPivot,
    handSlot,
    leftHandSlot,
  };
}

const _palmR = new THREE.Vector3();
const _palmL = new THREE.Vector3();
const _anchorW = new THREE.Vector3();
const _itemAxisW = new THREE.Vector3();
const _partCenter = new THREE.Vector3();
const _boxActor = new THREE.Box3();
const _torsoBox = new THREE.Box3(
  new THREE.Vector3(-4 * ACTOR_PX, 12 * ACTOR_PX, -2 * ACTOR_PX),
  new THREE.Vector3(4 * ACTOR_PX, 24 * ACTOR_PX, 2 * ACTOR_PX)
);
const _headBox = new THREE.Box3(
  new THREE.Vector3(-4 * ACTOR_PX, 24 * ACTOR_PX, -4 * ACTOR_PX),
  new THREE.Vector3(4 * ACTOR_PX, 32 * ACTOR_PX, 4 * ACTOR_PX)
);
const _invActor = new THREE.Matrix4();
const _partWorldMat = new THREE.Matrix4();
const _partActorBox = new THREE.Box3();
const _quatW = new THREE.Quaternion();

function computeBoxPenetration(a: THREE.Box3, b: THREE.Box3): number {
  const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
  const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
  if (ox <= 0 || oy <= 0 || oz <= 0) return 0;
  return Math.min(ox, oy, oz);
}

/**
 * Evaluates a single item + grip profile mathematically using exact actor bone coordinates.
 */
function evaluateSingleGrip(
  rig: HeadlessArmRig,
  itemId: string,
  profile: GripProfile
): GripCheckItemResult {
  const def = ITEM_DEFINITIONS[itemId];
  const issues: string[] = [];

  rig.rightArmPivot.rotation.set(
    profile.armPose.right.shoulderX,
    profile.armPose.right.shoulderY,
    profile.armPose.right.shoulderZ
  );
  rig.rightElbowPivot.rotation.set(profile.armPose.right.elbowX, 0, 0);
  rig.leftArmPivot.rotation.set(
    profile.armPose.left.shoulderX,
    profile.armPose.left.shoulderY,
    profile.armPose.left.shoulderZ
  );
  rig.leftElbowPivot.rotation.set(profile.armPose.left.elbowX, 0, 0);

  const built = buildDataItem(itemId);
  if (!built) {
    return {
      itemId,
      itemLabel: itemId,
      profileName: profile.name,
      mode: profile.mode,
      hand: profile.hand,
      status: 'problem',
      metrics: {
        anchorToHandDistM: 0,
        bodyPenetrationM: 0,
        handOverlapM: 0,
        orientationDot: 0,
        twoHandSpacingM: null,
        symmetryErrorM: null,
        secondaryHandGapM: null,
      },
      issues: ['Не удалось построить геометрию предмета'],
    };
  }

  const primarySlot = profile.hand === 'left' ? rig.leftHandSlot : rig.handSlot;
  primarySlot.add(built.group);
  built.group.position.set(profile.offset[0], profile.offset[1], profile.offset[2]);
  built.group.rotation.set(profile.rotation[0], profile.rotation[1], profile.rotation[2]);
  rig.root.updateMatrixWorld(true);

  rig.handSlot.getWorldPosition(_palmR);
  rig.leftHandSlot.getWorldPosition(_palmL);
  const primaryPalm = profile.hand === 'left' ? _palmL : _palmR;

  // 1. Anchor distance to primary palm center
  _anchorW.set(profile.itemAnchor[0], profile.itemAnchor[1], profile.itemAnchor[2]);
  built.group.localToWorld(_anchorW);
  const anchorToHandDistM = _anchorW.distanceTo(primaryPalm);
  const isContainerCarry = def.category === 'container' && profile.hand === 'both';
  const isStowedPose = profile.mode === 'sheathed_back';
  const anchorThreshold = isContainerCarry ? 0.24 : 0.19;
  if (!isStowedPose && anchorToHandDistM > anchorThreshold) {
    issues.push(`Точка хвата далеко от кисти (${(anchorToHandDistM * 100).toFixed(1)} см)`);
  }

  // 2. Body penetration (torso & head in actor space)
  _invActor.copy(rig.root.matrixWorld).invert();
  let maxBodyPen = 0;
  built.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.computeBoundingBox();
      const localBb = obj.geometry.boundingBox;
      if (!localBb) return;
      _partWorldMat.multiplyMatrices(_invActor, obj.matrixWorld);
      _partActorBox.copy(localBb).applyMatrix4(_partWorldMat);
      const tPen = computeBoxPenetration(_partActorBox, _torsoBox);
      const hPen = computeBoxPenetration(_partActorBox, _headBox);
      const pen = Math.max(tPen, hPen);
      if (pen > maxBodyPen) maxBodyPen = pen;
    }
  });
  const penThreshold = 0.045;
  if (maxBodyPen > penThreshold) {
    issues.push(`Пересечение с телом (${(maxBodyPen * 100).toFixed(1)} см)`);
  }

  // 3. Hand overlap (minimum distance from primary palm to whole item bounding box)
  _boxActor.setFromObject(built.group);
  const closest = _boxActor.clampPoint(primaryPalm, _partCenter);
  const handOverlapM = closest.distanceTo(primaryPalm);
  if (!isStowedPose && handOverlapM > 0.14) {
    issues.push(`Предмет оторван от кисти (${(handOverlapM * 100).toFixed(1)} см)`);
  }

  // 4. Orientation check (blade/upright/forward)
  built.group.getWorldQuaternion(_quatW);
  const spec = def.orientationCheck;
  _itemAxisW
    .set(spec.localAxis[0], spec.localAxis[1], spec.localAxis[2])
    .applyQuaternion(_quatW)
    .normalize();
  let orientationDot = 1;
  if (spec.kind === 'blade') {
    orientationDot = _itemAxisW.y;
    if (!isStowedPose && profile.mode !== 'point_forward' && _itemAxisW.y < -0.55) {
      issues.push('Лезвие/верхушка направлена в пол');
    } else if (profile.mode === 'idle_down' && _itemAxisW.z < -0.72) {
      issues.push('Лезвие/верхушка направлена в тело');
    }
  } else if (spec.kind === 'upright') {
    orientationDot = _itemAxisW.y;
    if (profile.mode === 'idle_down' && _itemAxisW.y < 0.65) {
      issues.push(`Предмет сильно наклонён (cos=${_itemAxisW.y.toFixed(2)})`);
    }
  } else if (spec.kind === 'forward') {
    orientationDot = _itemAxisW.z;
    if (_itemAxisW.z < 0.5) {
      issues.push('Ствол/передняя часть смотрит не вперёд');
    }
  }

  // 5. Two-hand metrics (spacing, symmetry, secondary palm gap to item)
  let twoHandSpacingM: number | null = null;
  let symmetryErrorM: number | null = null;
  let secondaryHandGapM: number | null = null;

  if (profile.hand === 'both' && !isStowedPose) {
    twoHandSpacingM = _palmR.distanceTo(_palmL);
    symmetryErrorM = Math.abs(_palmR.y - _palmL.y) + Math.abs(_palmR.z - _palmL.z);
    const closestL = _boxActor.clampPoint(_palmL, _partCenter);
    secondaryHandGapM = closestL.distanceTo(_palmL);

    if (isContainerCarry) {
      if (symmetryErrorM > 0.09) {
        issues.push(`Несимметричный хват ящика (${(symmetryErrorM * 100).toFixed(1)} см)`);
      }
      if (secondaryHandGapM > 0.14) {
        issues.push(`Левая кисть далеко от стенки (${(secondaryHandGapM * 100).toFixed(1)} см)`);
      }
    } else {
      if (twoHandSpacingM < 0.06) {
        issues.push(`Руки слишком близко (${(twoHandSpacingM * 100).toFixed(1)} см)`);
      } else if (twoHandSpacingM > 0.72) {
        issues.push(`Руки слишком далеко (${(twoHandSpacingM * 100).toFixed(1)} см)`);
      }
      if (secondaryHandGapM > 0.22) {
        issues.push(`Левая рука далеко от древка/рукояти (${(secondaryHandGapM * 100).toFixed(1)} см)`);
      }
    }
  }

  primarySlot.remove(built.group);
  built.dispose();

  return {
    itemId,
    itemLabel: def.label,
    profileName: profile.name,
    mode: profile.mode,
    hand: profile.hand,
    status: issues.length === 0 ? 'ok' : 'problem',
    metrics: {
      anchorToHandDistM: Number(anchorToHandDistM.toFixed(4)),
      bodyPenetrationM: Number(maxBodyPen.toFixed(4)),
      handOverlapM: Number(handOverlapM.toFixed(4)),
      orientationDot: Number(orientationDot.toFixed(3)),
      twoHandSpacingM: twoHandSpacingM !== null ? Number(twoHandSpacingM.toFixed(4)) : null,
      symmetryErrorM: symmetryErrorM !== null ? Number(symmetryErrorM.toFixed(4)) : null,
      secondaryHandGapM: secondaryHandGapM !== null ? Number(secondaryHandGapM.toFixed(4)) : null,
    },
    issues,
  };
}

/**
 * Runs automatic mathematical grip verification across every item & profile in gripStore.
 */
export function runGripSelfCheckReport(): GripSelfCheckReport {
  const rig = createHeadlessRig();
  const results: GripCheckItemResult[] = [];

  for (const item of STARTER_ITEM_LIST) {
    const profiles = gripStore.getProfilesForItem(item.id);
    for (const profile of profiles) {
      results.push(evaluateSingleGrip(rig, item.id, profile));
    }
  }

  const okCount = results.filter((r) => r.status === 'ok').length;
  return {
    generatedAt: new Date().toISOString(),
    totalProfiles: results.length,
    okCount,
    problemCount: results.length - okCount,
    results,
  };
}

export function downloadGripReportJson(report: GripSelfCheckReport): void {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `grips-check-report-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
