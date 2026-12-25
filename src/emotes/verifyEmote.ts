import * as THREE from 'three';
import { sampleEmotePose } from './emoteSampler';
import type { EmoteDefinition, EmoteVerificationIssue, EmoteVerificationReport } from './types';

const PX = 1 / 16;

// Exact Minecraft actor local dimensions (matches createMinecraftActor.ts)
const TORSO_HALF_X = 4 * PX;
const TORSO_HALF_Z = 2 * PX;
const TORSO_MIN_Y = 12 * PX;
const TORSO_MAX_Y = 24 * PX;

/**
 * Headlessly evaluates an emote across fixed dt=0.05s steps using exact actor bone geometry.
 * Checks: arm/head clipping through torso, foot sliding, floor penetration, extreme angles,
 * hand-slot compatibility (needs_free_hands), position shift (sit/lie/jump/move), and end pose drift.
 */
export function verifyEmote(def: EmoteDefinition): EmoteVerificationReport {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 24 * PX, 0);
  const headCenter = new THREE.Object3D();
  headCenter.position.set(0, 4 * PX, 0);
  headPivot.add(headCenter);
  bodyPivot.add(headPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-6 * PX, 22.5 * PX, 0);
  const rightElbowPivot = new THREE.Group();
  rightElbowPivot.position.set(0, -4.5 * PX, 0);
  const rightPalm = new THREE.Object3D();
  rightPalm.position.set(0, -5.0 * PX, 0);
  rightElbowPivot.add(rightPalm);
  rightArmPivot.add(rightElbowPivot);
  bodyPivot.add(rightArmPivot);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(6 * PX, 22.5 * PX, 0);
  const leftElbowPivot = new THREE.Group();
  leftElbowPivot.position.set(0, -4.5 * PX, 0);
  const leftPalm = new THREE.Object3D();
  leftPalm.position.set(0, -5.0 * PX, 0);
  leftElbowPivot.add(leftPalm);
  leftArmPivot.add(leftElbowPivot);
  bodyPivot.add(leftArmPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-2 * PX, 12 * PX, 0);
  const rightFoot = new THREE.Object3D();
  rightFoot.position.set(0, -12 * PX, 0);
  rightLegPivot.add(rightFoot);
  bodyPivot.add(rightLegPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(2 * PX, 12 * PX, 0);
  const leftFoot = new THREE.Object3D();
  leftFoot.position.set(0, -12 * PX, 0);
  leftLegPivot.add(leftFoot);
  bodyPivot.add(leftLegPivot);

  const dt = 0.05;
  const duration = Math.max(0.25, def.defaultDuration);
  const steps = Math.max(8, Math.ceil(duration / dt));
  const issues: EmoteVerificationIssue[] = [];
  const seenCodes = new Set<string>();

  const pushOnce = (issue: EmoteVerificationIssue, key?: string) => {
    const k = key ?? issue.code;
    if (seenCodes.has(k)) return;
    seenCodes.add(k);
    issues.push(issue);
  };

  let prevLF: THREE.Vector3 | null = null;
  let prevRF: THREE.Vector3 | null = null;
  let maxFootSlideM = 0;
  let maxArmClipDepthM = 0;
  let maxAngleRad = 0;
  let maxBodyY = 0;
  let minBodyY = 0;
  let maxBodyHoriz = 0;
  let maxBodyTiltX = 0;
  let needsFreeHands = false;

  const pHead = new THREE.Vector3();
  const pRP = new THREE.Vector3();
  const pLP = new THREE.Vector3();
  const pRE = new THREE.Vector3();
  const pLE = new THREE.Vector3();
  const pRF = new THREE.Vector3();
  const pLF = new THREE.Vector3();
  const invBody = new THREE.Matrix4();

  for (let i = 0; i <= steps; i++) {
    const tNorm = i / steps;
    const timeSec = tNorm * duration;
    const pose = sampleEmotePose(def, tNorm);

    const bodyPitch = pose.bones.body?.x ?? 0;
    const isLying = Math.abs(bodyPitch) >= 1.1;
    const isSittingOnGround = pose.bodyY <= -0.35;
    const needsHipPivotComp = Math.abs(bodyPitch) > 0.001;
    const applyWaistBend = !isLying && !isSittingOnGround && needsHipPivotComp;
    const effBodyY = applyWaistBend ? Math.max(0, pose.bodyY) : pose.bodyY;
    const yaw = (pose.bones.body?.y ?? 0) + pose.turn;

    let bx = pose.bodyX;
    let by = effBodyY;
    let bz = pose.bodyZ;
    if (needsHipPivotComp) {
      const legLen = 12 * PX;
      const dy = legLen * (1 - Math.cos(bodyPitch));
      const dzLocal = -legLen * Math.sin(bodyPitch);
      by += dy;
      bx += Math.sin(yaw) * dzLocal;
      bz += Math.cos(yaw) * dzLocal;
    }

    bodyPivot.position.set(bx, by, bz);
    bodyPivot.rotation.order = 'ZYX';
    headPivot.rotation.order = 'ZYX';
    rightArmPivot.rotation.order = 'ZYX';
    leftArmPivot.rotation.order = 'ZYX';
    rightElbowPivot.rotation.order = 'ZYX';
    leftElbowPivot.rotation.order = 'ZYX';
    rightLegPivot.rotation.order = 'ZYX';
    leftLegPivot.rotation.order = 'ZYX';

    bodyPivot.rotation.set(bodyPitch, yaw, pose.bones.body?.z ?? 0);
    headPivot.rotation.set(pose.bones.head?.x ?? 0, pose.bones.head?.y ?? 0, pose.bones.head?.z ?? 0);
    rightArmPivot.rotation.set(pose.bones.rightArm?.x ?? 0, pose.bones.rightArm?.y ?? 0, pose.bones.rightArm?.z ?? 0);
    leftArmPivot.rotation.set(pose.bones.leftArm?.x ?? 0, pose.bones.leftArm?.y ?? 0, pose.bones.leftArm?.z ?? 0);
    rightElbowPivot.rotation.set(pose.bones.rightElbow?.x ?? 0, pose.bones.rightElbow?.y ?? 0, pose.bones.rightElbow?.z ?? 0);
    leftElbowPivot.rotation.set(pose.bones.leftElbow?.x ?? 0, pose.bones.leftElbow?.y ?? 0, pose.bones.leftElbow?.z ?? 0);
    const rLegX = (pose.bones.rightLeg?.x ?? 0) - (applyWaistBend && !pose.bones.rightLeg ? bodyPitch : 0);
    const lLegX = (pose.bones.leftLeg?.x ?? 0) - (applyWaistBend && !pose.bones.leftLeg ? bodyPitch : 0);
    rightLegPivot.rotation.set(rLegX, pose.bones.rightLeg?.y ?? 0, pose.bones.rightLeg?.z ?? 0);
    leftLegPivot.rotation.set(lLegX, pose.bones.leftLeg?.y ?? 0, pose.bones.leftLeg?.z ?? 0);

    root.updateMatrixWorld(true);
    invBody.copy(bodyPivot.matrixWorld).invert();

    maxBodyY = Math.max(maxBodyY, pose.bodyY);
    minBodyY = Math.min(minBodyY, pose.bodyY);
    maxBodyHoriz = Math.max(maxBodyHoriz, Math.hypot(pose.bodyX, pose.bodyZ));
    maxBodyTiltX = Math.max(maxBodyTiltX, Math.abs(bodyPivot.rotation.x), Math.abs(bodyPivot.rotation.z));

    // Extreme angle checks
    const headPitch = Math.abs(headPivot.rotation.x);
    const headYaw = Math.abs(headPivot.rotation.y);
    const armAngles = [
      Math.abs(rightArmPivot.rotation.x),
      Math.abs(rightArmPivot.rotation.z),
      Math.abs(leftArmPivot.rotation.x),
      Math.abs(leftArmPivot.rotation.z),
    ];
    maxAngleRad = Math.max(maxAngleRad, headPitch, headYaw, ...armAngles);

    if (headPitch > 1.45 || headYaw > 1.75) {
      pushOnce({
        timeSec,
        severity: 'error',
        code: 'extreme_angle',
        message: `Невозможный угол головы (pitch ${(headPitch * 57.3).toFixed(0)}°, yaw ${(headYaw * 57.3).toFixed(0)}°)`,
      }, 'extreme_head');
    }
    if (armAngles.some((a) => a > 3.6)) {
      pushOnce({
        timeSec,
        severity: 'warn',
        code: 'extreme_angle',
        message: `Экстремальный поворот руки (> 206°)`,
      }, 'extreme_arm');
    }

    // Slot / free hands detection: arms raised strongly, crossed inward, or reaching behind/to head
    const armRaisedHigh =
      (pose.bones.rightArm?.x ?? 0) < -1.1 ||
      (pose.bones.leftArm?.x ?? 0) < -1.1 ||
      Math.abs(pose.bones.rightArm?.z ?? 0) > 0.65 ||
      Math.abs(pose.bones.leftArm?.z ?? 0) > 0.65 ||
      Math.abs(pose.bones.rightElbow?.x ?? 0) > 0.85 ||
      Math.abs(pose.bones.leftElbow?.x ?? 0) > 0.85;
    if (armRaisedHigh) needsFreeHands = true;

    // World positions
    headCenter.getWorldPosition(pHead);
    rightPalm.getWorldPosition(pRP);
    leftPalm.getWorldPosition(pLP);
    rightElbowPivot.getWorldPosition(pRE);
    leftElbowPivot.getWorldPosition(pLE);
    rightFoot.getWorldPosition(pRF);
    leftFoot.getWorldPosition(pLF);

    // Check head/palm clipping inside torso local box (with 0.055m soft margin for stylized arms)
    const testTorsoClip = (worldPt: THREE.Vector3, label: string, isHead: boolean) => {
      const local = worldPt.clone().applyMatrix4(invBody);
      const insideX = Math.abs(local.x) < TORSO_HALF_X - 0.04;
      const insideY = local.y > TORSO_MIN_Y + 0.04 && local.y < TORSO_MAX_Y - 0.04;
      const insideZ = Math.abs(local.z) < TORSO_HALF_Z - 0.02;
      if (insideX && insideY && insideZ) {
        const depth = Math.min(TORSO_HALF_X - Math.abs(local.x), TORSO_HALF_Z - Math.abs(local.z));
        if (!isHead) maxArmClipDepthM = Math.max(maxArmClipDepthM, depth);
        if (depth > 0.045) {
          pushOnce({
            timeSec,
            severity: isHead ? 'error' : 'warn',
            code: isHead ? 'head_clip_torso' : 'arm_clip_torso',
            message: `${label} проходит сквозь корпус (${(depth * 100).toFixed(1)} см)`,
          }, `${isHead ? 'head' : label}_clip`);
        }
      }
    };

    testTorsoClip(pHead, 'Голова', true);
    testTorsoClip(pRP, 'Правая рука', false);
    testTorsoClip(pLP, 'Левая рука', false);
    testTorsoClip(pRE, 'Правый локоть', false);
    testTorsoClip(pLE, 'Левый локоть', false);

    // Floor penetration (allow crouch/sit/lie body poses with modest threshold)
    const isIntentionalLow = maxBodyTiltX > 0.9 || minBodyY < -0.25;
    if (!isIntentionalLow && (pRF.y < -0.14 || pLF.y < -0.14)) {
      pushOnce({
        timeSec,
        severity: 'warn',
        code: 'floor_penetration',
        message: `Стопы уходят под пол (${Math.min(pRF.y, pLF.y).toFixed(2)} м)`,
      });
    }

    // Foot sliding when standing & foot planted near ground
    if (prevLF && prevRF && maxBodyTiltX < 0.7 && minBodyY > -0.2) {
      if (pLF.y < 0.06 && prevLF.y < 0.06) {
        const slide = Math.hypot(pLF.x - prevLF.x, pLF.z - prevLF.z);
        if (slide > maxFootSlideM) maxFootSlideM = slide;
      }
      if (pRF.y < 0.06 && prevRF.y < 0.06) {
        const slide = Math.hypot(pRF.x - prevRF.x, pRF.z - prevRF.z);
        if (slide > maxFootSlideM) maxFootSlideM = slide;
      }
    }
    prevLF = pLF.clone();
    prevRF = pRF.clone();
  }

  if (maxFootSlideM > 0.14) {
    pushOnce({
      timeSec: duration * 0.5,
      severity: 'warn',
      code: 'foot_slide',
      message: `Скольжение стопы на опоре (${(maxFootSlideM * 100).toFixed(1)} см/кадр)`,
    });
  }

  // Classify position shift
  let positionShiftKind: EmoteVerificationReport['positionShiftKind'] = 'none';
  if (maxBodyTiltX > 0.95) positionShiftKind = 'lie';
  else if (minBodyY < -0.28) positionShiftKind = 'sit';
  else if (maxBodyY > 0.16) positionShiftKind = 'jump';
  else if (maxBodyHoriz > 0.15) positionShiftKind = 'move';
  const changesPosition = positionShiftKind !== 'none';

  // End-of-emote rest pose check (non-looping, non-sit/lie poses should return near neutral idle)
  const endPose = sampleEmotePose(def, 1.0);
  const endBodyOffsetM = Math.hypot(endPose.bodyX, endPose.bodyY, endPose.bodyZ);
  let endPoseDeviationRad = 0;
  for (const b of Object.values(endPose.bones)) {
    if (!b) continue;
    endPoseDeviationRad = Math.max(
      endPoseDeviationRad,
      Math.abs(b.x),
      Math.abs(b.y),
      Math.abs(b.z)
    );
  }
  if (!def.loop && positionShiftKind !== 'sit' && positionShiftKind !== 'lie') {
    if (endBodyOffsetM > 0.12 || endPoseDeviationRad > 0.35) {
      pushOnce({
        timeSec: duration,
        severity: 'warn',
        code: 'post_pose_drift',
        message: `После окончания персонаж не вернулся в idle (смещ. ${endBodyOffsetM.toFixed(2)} м, угол ${(endPoseDeviationRad * 57.3).toFixed(0)}°)`,
      });
    }
  }

  const hasError = issues.some((it) => it.severity === 'error');
  return {
    id: def.id,
    ok: !hasError,
    durationSec: Number(duration.toFixed(2)),
    loop: Boolean(def.loop),
    needsFreeHands,
    changesPosition,
    positionShiftKind,
    maxFootSlideM: Number(maxFootSlideM.toFixed(3)),
    maxArmClipDepthM: Number(maxArmClipDepthM.toFixed(3)),
    maxAngleRad: Number(maxAngleRad.toFixed(3)),
    endPoseDeviationRad: Number(endPoseDeviationRad.toFixed(3)),
    endBodyOffsetM: Number(endBodyOffsetM.toFixed(3)),
    issues,
    problems: issues.map((it) => it.message),
  };
}
