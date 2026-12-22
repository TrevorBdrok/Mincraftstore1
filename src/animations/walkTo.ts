import * as THREE from 'three';
import { ACTOR_LEG_LENGTH } from '../actors/createMinecraftActor';
import { findGridPath } from '../world/pathfinding';
import { lerpAngle, smoothstep, type AnimationDefinition } from './types';

// Exact biomechanical foot-lock constants tied to the Minecraft rig leg length (0.675m)
const MAX_LEG_SWING_RAD = 0.56;
const FOOT_REACH = ACTOR_LEG_LENGTH * Math.sin(MAX_LEG_SWING_RAD); // ~0.3585m
const STRIDE_HALF = 2 * FOOT_REACH; // ~0.717m traveled per full step
const SWING_LIFT_M = 0.055;
const HIP_HALF_WIDTH = 0.1125; // 2 * ACTOR_PX (0.05625)

function smootherstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function zToLegRotX(zOff: number): number {
  return -Math.asin(THREE.MathUtils.clamp(zOff / ACTOR_LEG_LENGTH, -0.95, 0.95));
}

function shortestAngleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

interface StepSample {
  rightZ: number;
  leftZ: number;
  rightLift: number;
  leftLift: number;
  stance: 'left' | 'right';
  phaseRad: number;
  envelope: number;
  /** Exact arc-distance midpoint (where planted stance foot sits) */
  stanceAnchorDist: number;
}

function sampleExactWalk(distTraveled: number, totalDist: number, runBoost = 1): StepSample {
  const maxStep = STRIDE_HALF * Math.min(1.25, runBoost);
  const fullSteps = Math.max(1, Math.ceil(totalDist / maxStep));
  const R = totalDist / (2 * fullSteps);
  const d = THREE.MathUtils.clamp(distTraveled, 0, totalDist);
  const liftAmt = SWING_LIFT_M * (runBoost > 1.1 ? 1.55 : 1.0);

  if (d <= R) {
    const f = R > 1e-6 ? d / R : 1;
    return {
      rightZ: -d,
      leftZ: R * smoothstep(f),
      rightLift: 0,
      leftLift: liftAmt * Math.sin(Math.PI * f),
      stance: 'right',
      phaseRad: f * (Math.PI * 0.5),
      envelope: smoothstep(Math.min(1, f * 1.5)),
      stanceAnchorDist: 0,
    };
  }

  const gatherStart = totalDist - R;
  if (d >= gatherStart) {
    const f = R > 1e-6 ? (d - gatherStart) / R : 1;
    const midIdx = fullSteps - 1;
    const stance: 'left' | 'right' = midIdx % 2 === 0 ? 'left' : 'right';
    const stanceZ = R - (d - gatherStart);
    const swingZ = -R * (1 - smoothstep(f));
    const lift = liftAmt * Math.sin(Math.PI * f);
    const phaseRad = fullSteps * Math.PI + f * (Math.PI * 0.5);
    const env = smoothstep(Math.min(1, (1 - f) * 1.5));

    return stance === 'left'
      ? {
          rightZ: swingZ,
          leftZ: stanceZ,
          rightLift: lift,
          leftLift: 0,
          stance: 'left',
          phaseRad,
          envelope: env,
          stanceAnchorDist: totalDist,
        }
      : {
          rightZ: stanceZ,
          leftZ: swingZ,
          rightLift: 0,
          leftLift: lift,
          stance: 'right',
          phaseRad,
          envelope: env,
          stanceAnchorDist: totalDist,
        };
  }

  const stepWidth = 2 * R;
  const rel = d - R;
  const idx = Math.min(fullSteps - 2, Math.floor(rel / stepWidth));
  const f = THREE.MathUtils.clamp((rel - idx * stepWidth) / stepWidth, 0, 1);
  const segStart = R + idx * stepWidth;
  const stance: 'left' | 'right' = idx % 2 === 0 ? 'left' : 'right';

  const stanceZ = R - (d - segStart);
  const swingZ = -R + 2 * R * smoothstep(f);
  const lift = liftAmt * Math.sin(Math.PI * f);
  const phaseRad = Math.PI * 0.5 + (idx + f) * Math.PI;
  const stanceAnchorDist = segStart + R;

  return stance === 'left'
    ? { rightZ: swingZ, leftZ: stanceZ, rightLift: lift, leftLift: 0, stance: 'left', phaseRad, envelope: 1, stanceAnchorDist }
    : { rightZ: stanceZ, leftZ: swingZ, rightLift: 0, leftLift: lift, stance: 'right', phaseRad, envelope: 1, stanceAnchorDist };
}

type WalkMode = 'walk' | 'backward' | 'strafe_left' | 'strafe_right' | 'run' | 'arc';

function applyWalkArms(
  actor: Parameters<AnimationDefinition['apply']>[0],
  rightRotX: number,
  leftRotX: number,
  envelope: number,
  runBoost: number
) {
  const swingScale = runBoost > 1.1 ? 1.15 : 0.92;
  const rightFree = !actor.holdingPropId || actor.holdingPropHand === 'left';
  const leftFree = !actor.holdingPropId || actor.holdingPropHand === 'right';

  if (rightFree) {
    actor.rightArmPivot.rotation.x = -rightRotX * swingScale;
    actor.rightArmPivot.rotation.z = -0.05 * envelope;
  }
  if (leftFree) {
    actor.leftArmPivot.rotation.x = -leftRotX * swingScale;
    actor.leftArmPivot.rotation.z = 0.05 * envelope;
  }
}

export const walkToAnimation: AnimationDefinition = {
  name: 'walk_to',
  description: 'A* ходьба без скольжения: обход препятствий, бег, назад, боком и дугой',
  defaultDuration: 3.2,
  argsHint: '{"x": 3.7, "z": 2.0, "mode": "walk|backward|strafe_left|strafe_right|run|arc"}',
  apply: (actor, progress, localTime, duration, args, ctx) => {
    const targetX = typeof args?.x === 'number' ? args.x : actor.root.position.x;
    const targetZ = typeof args?.z === 'number' ? args.z : actor.root.position.z;
    const mode: WalkMode =
      args?.mode === 'backward' ||
      args?.mode === 'strafe_left' ||
      args?.mode === 'strafe_right' ||
      args?.mode === 'run' ||
      args?.mode === 'arc'
        ? args.mode
        : 'walk';

    const startX = actor.root.position.x;
    const startZ = actor.root.position.z;
    const startYaw = actor.root.rotation.y;

    // Stand up instantly if still seated before walking
    if (actor.isSeated && progress > 0) {
      const seat = Object.values(ctx.seats)[0];
      if (seat) {
        actor.root.position.set(seat.exitPosition.x, seat.exitPosition.y, seat.exitPosition.z);
      }
      actor.isSeated = false;
      actor.bodyPivot.position.y = 0;
      actor.rightLegPivot.rotation.set(0, 0, 0);
      actor.leftLegPivot.rotation.set(0, 0, 0);
      actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH;
      actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH;
    }

    const totalDirect = Math.hypot(targetX - startX, targetZ - startZ);
    if (totalDirect <= 0.04) {
      actor.isMoving = false;
      actor.stanceFoot = null;
      actor.rightLegPivot.rotation.set(0, 0, 0);
      actor.leftLegPivot.rotation.set(0, 0, 0);
      actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH;
      actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH;
      actor.bodyPivot.position.y = 0;
      actor.bodyPivot.rotation.set(0, 0, 0);
      return;
    }

    // Arc walk: smooth curved semicircle detour for T2 with EXACT WORLD-PINNED STANCE FOOT IK
    if (mode === 'arc') {
      const arcRadius = Math.max(0.5, totalDirect * 0.5);
      const dirX = (targetX - startX) / totalDirect;
      const dirZ = (targetZ - startZ) / totalDirect;
      const perpX = -dirZ;
      const perpZ = dirX;
      const arcAmp = arcRadius * 0.7;

      const evalArc = (s: number) => {
        const off = Math.sin(s * Math.PI) * arcAmp;
        const x = startX + (targetX - startX) * s + perpX * off;
        const z = startZ + (targetZ - startZ) * s + perpZ * off;
        const dxdt = (targetX - startX) + perpX * Math.cos(s * Math.PI) * Math.PI * arcAmp;
        const dzdt = (targetZ - startZ) + perpZ * Math.cos(s * Math.PI) * Math.PI * arcAmp;
        const yaw = Math.atan2(dxdt, dzdt);
        return { x, z, yaw };
      };

      // Precompute arc-length table for exact distance -> parameter lookup
      const N = 64;
      const arcLens: number[] = [0];
      let prevP = evalArc(0);
      for (let i = 1; i <= N; i++) {
        const u = i / N;
        const p = evalArc(u);
        arcLens.push(arcLens[i - 1] + Math.hypot(p.x - prevP.x, p.z - prevP.z));
        prevP = p;
      }
      const totalArcLen = arcLens[N];

      const evalAtDist = (dist: number) => {
        const cd = THREE.MathUtils.clamp(dist, 0, totalArcLen);
        let idx = 0;
        while (idx < N - 1 && arcLens[idx + 1] < cd) idx++;
        const seg = Math.max(1e-6, arcLens[idx + 1] - arcLens[idx]);
        const frac = (cd - arcLens[idx]) / seg;
        return evalArc((idx + frac) / N);
      };

      // Smooth settle/pre-turn before stepping onto the arc
      const arcStartYaw = evalArc(0).yaw;
      const angleDelta = Math.abs(shortestAngleDiff(startYaw, arcStartYaw));
      const turnDuration =
        progress < 1 ? Math.min(duration * 0.2, Math.max(0.14, (angleDelta / Math.PI) * 0.36)) : 0;

      if (progress < 1 && localTime < turnDuration && turnDuration > 0.001) {
        const tt = smoothstep(localTime / turnDuration);
        actor.root.rotation.y = lerpAngle(startYaw, arcStartYaw, tt);
        actor.isMoving = false;
        actor.stanceFoot = null;
        actor.rightLegPivot.rotation.set(0, 0, 0);
        actor.leftLegPivot.rotation.set(0, 0, 0);
        actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH;
        actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH;
        actor.bodyPivot.position.y = 0;
        return;
      }

      const arcProg =
        turnDuration < duration - 1e-4
          ? THREE.MathUtils.clamp((localTime - turnDuration) / (duration - turnDuration), 0, 1)
          : 1;
      const tDist = progress >= 1 ? 1 : smootherstep(arcProg);
      const arcAlong = totalArcLen * tDist;
      const cur = evalAtDist(arcAlong);

      actor.root.position.set(
        cur.x,
        ctx.walkableSurfaceY ? ctx.walkableSurfaceY(cur.x, cur.z) : actor.baseFloorY,
        cur.z
      );
      actor.root.rotation.y = cur.yaw;

      if (progress < 1 && arcProg < 1) {
        actor.isMoving = true;
        const sample = sampleExactWalk(arcAlong, Math.max(0.05, totalArcLen), 1.0);
        actor.stanceFoot = sample.stance;
        actor.walkPhase = sample.phaseRad;

        // World-pin the planted stance foot exactly at its landing point on the arc!
        const anchorPose = evalAtDist(sample.stanceAnchorDist);
        const hipLocalX = sample.stance === 'right' ? -HIP_HALF_WIDTH : HIP_HALF_WIDTH;

        // Anchor hip position in world at landing moment
        const aCos = Math.cos(anchorPose.yaw);
        const aSin = Math.sin(anchorPose.yaw);
        const footWorldX = anchorPose.x + hipLocalX * aCos;
        const footWorldZ = anchorPose.z - hipLocalX * aSin;

        // Current stance hip position in world
        const cCos = Math.cos(cur.yaw);
        const cSin = Math.sin(cur.yaw);
        const curHipWorldX = cur.x + hipLocalX * cCos;
        const curHipWorldZ = cur.z - hipLocalX * cSin;

        // Vector from current hip to pinned world foot, rotated into actor's local frame
        const dxW = footWorldX - curHipWorldX;
        const dzW = footWorldZ - curHipWorldZ;
        const localFootX = dxW * cCos - dzW * cSin;
        const localFootZ = dxW * cSin + dzW * cCos;

        // Exact 2-axis hip rotation (X pitch + Z roll) placing sole right on (footWorldX, footWorldZ)
        // Order XYZ: R_x(rx) * R_z(rz) applied to (0, -L, 0):
        //   x = L * sin(rz)
        //   y = -L * cos(rx) * cos(rz)
        //   z = -L * sin(rx) * cos(rz)
        const sinRz = THREE.MathUtils.clamp(localFootX / ACTOR_LEG_LENGTH, -0.85, 0.85);
        const stanceRotZ = Math.asin(sinRz);
        const cosRz = Math.max(0.2, Math.cos(stanceRotZ));
        const sinRx = THREE.MathUtils.clamp(-localFootZ / (ACTOR_LEG_LENGTH * cosRz), -0.85, 0.85);
        const stanceRotX = Math.asin(sinRx);
        const cosRx = Math.cos(stanceRotX);

        const swingRotX = zToLegRotX(sample.stance === 'right' ? sample.leftZ : sample.rightZ);

        if (sample.stance === 'right') {
          actor.rightLegPivot.rotation.set(stanceRotX, 0, stanceRotZ);
          actor.leftLegPivot.rotation.set(swingRotX, 0, 0);
          actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH;
          actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH + sample.leftLift;
          applyWalkArms(actor, stanceRotX, swingRotX, sample.envelope, 1.0);
        } else {
          actor.leftLegPivot.rotation.set(stanceRotX, 0, stanceRotZ);
          actor.rightLegPivot.rotation.set(swingRotX, 0, 0);
          actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH;
          actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH + sample.rightLift;
          applyWalkArms(actor, swingRotX, stanceRotX, sample.envelope, 1.0);
        }

        // Exact vertical hip drop so planted sole stays flush with floorY
        actor.bodyPivot.position.y = -ACTOR_LEG_LENGTH * (1 - cosRx * cosRz);
        actor.bodyPivot.rotation.set(0, 0, 0);
      } else {
        actor.isMoving = false;
        actor.stanceFoot = null;
        actor.rightLegPivot.rotation.set(0, 0, 0);
        actor.leftLegPivot.rotation.set(0, 0, 0);
        actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH;
        actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH;
        actor.bodyPivot.position.y = 0;
        actor.root.rotation.y = Math.atan2(dirX, dirZ);
      }
      return;
    }

    // A* grid pathfinding around solid walls, desks, bookshelves, and chairs
    const pathResult = findGridPath(
      startX,
      startZ,
      targetX,
      targetZ,
      ctx.colliders,
      ctx.bounds
    );

    if (pathResult.blocked) {
      actor.isMoving = false;
      actor.stanceFoot = null;
      actor.pathWarning = pathResult.reason ?? `Нет пути к (${targetX.toFixed(1)}, ${targetZ.toFixed(1)})`;
      return;
    }

    const waypoints = pathResult.points;
    const segLengths: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const len = Math.hypot(waypoints[i + 1].x - waypoints[i].x, waypoints[i + 1].z - waypoints[i].z);
      segLengths.push(len);
      totalLen += len;
    }

    if (totalLen <= 0.04) return;

    // Determine facing angle for first segment
    const isStrafe = mode === 'strafe_left' || mode === 'strafe_right';
    const isBackward = mode === 'backward';
    const firstDx = waypoints[1].x - waypoints[0].x;
    const firstDz = waypoints[1].z - waypoints[0].z;
    const moveYaw0 = Math.atan2(firstDx, firstDz);
    const desiredYaw0 = isBackward
      ? moveYaw0 + Math.PI
      : mode === 'strafe_left'
        ? moveYaw0 - Math.PI / 2
        : mode === 'strafe_right'
          ? moveYaw0 + Math.PI / 2
          : moveYaw0;

    // Short braking + turn settle phase before starting any new direction (eliminates T1 forward→backward snap/slip!)
    const angleDelta = Math.abs(shortestAngleDiff(startYaw, desiredYaw0));
    const minSettle = isBackward || isStrafe ? 0.16 : 0;
    const computedTurn =
      angleDelta > 0.04
        ? Math.min(0.38, Math.max(0.14, (angleDelta / Math.PI) * 0.42))
        : minSettle;
    const turnDuration = progress < 1 ? Math.min(computedTurn, duration * 0.22) : 0;

    if (progress < 1 && localTime < turnDuration && turnDuration > 0.001) {
      const turnT = smoothstep(localTime / turnDuration);
      actor.root.rotation.y = lerpAngle(startYaw, desiredYaw0, turnT);
      actor.isMoving = false;
      actor.stanceFoot = null;
      actor.rightLegPivot.rotation.set(0, 0, 0);
      actor.leftLegPivot.rotation.set(0, 0, 0);
      actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH;
      actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH;
      actor.bodyPivot.position.y = 0;
      actor.bodyPivot.rotation.set(0, 0, 0);
      return;
    }

    const walkProgress =
      turnDuration < duration - 1e-4
        ? THREE.MathUtils.clamp((localTime - turnDuration) / (duration - turnDuration), 0, 1)
        : 1;
    const distNorm = progress >= 1 ? 1 : smootherstep(walkProgress);
    const distAlong = totalLen * distNorm;

    // Find current segment along A* polyline
    let accum = 0;
    let segIdx = 0;
    let localDist = distAlong;
    for (let i = 0; i < segLengths.length; i++) {
      if (distAlong <= accum + segLengths[i] || i === segLengths.length - 1) {
        segIdx = i;
        localDist = distAlong - accum;
        break;
      }
      accum += segLengths[i];
    }

    const a = waypoints[segIdx];
    const b = waypoints[segIdx + 1];
    const segLen = Math.max(1e-5, segLengths[segIdx]);
    const segT = THREE.MathUtils.clamp(localDist / segLen, 0, 1);

    const curX = a.x + (b.x - a.x) * segT;
    const curZ = a.z + (b.z - a.z) * segT;
    const segYaw = Math.atan2(b.x - a.x, b.z - a.z);
    const targetYaw = isBackward
      ? segYaw + Math.PI
      : mode === 'strafe_left'
        ? segYaw - Math.PI / 2
        : mode === 'strafe_right'
          ? segYaw + Math.PI / 2
          : segYaw;

    const floorY = ctx.walkableSurfaceY ? ctx.walkableSurfaceY(curX, curZ) : actor.baseFloorY;
    actor.root.position.set(curX, floorY, curZ);
    actor.root.rotation.y = targetYaw;

    if (progress < 1 && walkProgress < 1) {
      const runBoost = mode === 'run' ? 1.25 : 1.0;
      actor.isMoving = true;
      const sample = sampleExactWalk(distAlong, totalLen, runBoost);
      actor.stanceFoot = sample.stance;
      actor.walkPhase = sample.phaseRad;

      const sign = isBackward ? -1 : 1;
      const rightRotX = zToLegRotX(sample.rightZ * sign);
      const leftRotX = zToLegRotX(sample.leftZ * sign);

      let stanceAngle = sample.stance === 'right' ? rightRotX : leftRotX;
      if (isStrafe) {
        const strafeSign = mode === 'strafe_left' ? 1 : -1;
        const rZ = Math.asin(THREE.MathUtils.clamp((sample.rightZ * strafeSign) / ACTOR_LEG_LENGTH, -0.95, 0.95));
        const lZ = Math.asin(THREE.MathUtils.clamp((sample.leftZ * strafeSign) / ACTOR_LEG_LENGTH, -0.95, 0.95));
        actor.rightLegPivot.rotation.set(0, 0, rZ);
        actor.leftLegPivot.rotation.set(0, 0, lZ);
        stanceAngle = sample.stance === 'right' ? rZ : lZ;
      } else {
        actor.rightLegPivot.rotation.set(rightRotX, 0, 0);
        actor.leftLegPivot.rotation.set(leftRotX, 0, 0);
      }

      actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH + sample.rightLift;
      actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH + sample.leftLift;
      actor.bodyPivot.position.y = -ACTOR_LEG_LENGTH * (1 - Math.cos(stanceAngle));

      applyWalkArms(actor, isStrafe ? 0 : rightRotX, isStrafe ? 0 : leftRotX, sample.envelope, runBoost);

      const cycleWave = Math.sin(sample.phaseRad);
      actor.bodyPivot.rotation.y = isStrafe ? 0 : cycleWave * 0.02 * sample.envelope;
      actor.bodyPivot.rotation.x = 0;
      actor.headPivot.rotation.y = isStrafe ? 0 : -cycleWave * 0.02 * sample.envelope;
      actor.headPivot.rotation.x = 0;
    } else {
      actor.isMoving = false;
      actor.stanceFoot = null;
      actor.rightLegPivot.rotation.set(0, 0, 0);
      actor.leftLegPivot.rotation.set(0, 0, 0);
      actor.rightLegPivot.position.y = ACTOR_LEG_LENGTH;
      actor.leftLegPivot.position.y = ACTOR_LEG_LENGTH;
      if (!actor.holdingPropId || actor.holdingPropHand === 'left') {
        actor.rightArmPivot.rotation.set(0, 0, 0);
      }
      if (!actor.holdingPropId || actor.holdingPropHand === 'right') {
        actor.leftArmPivot.rotation.set(0, 0, 0);
      }
      actor.bodyPivot.position.y = 0;
      actor.bodyPivot.rotation.set(0, 0, 0);
      actor.headPivot.rotation.set(0, 0, 0);
    }
  },
};
