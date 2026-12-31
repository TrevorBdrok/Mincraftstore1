import { ACTOR_LEG_LENGTH } from '../actors/createMinecraftActor';
import {
  ALL_EMOTE_BONES,
  lerpNum,
  sampleEmotePose,
} from '../emotes/emoteSampler';
import { emoteRegistry, type EmoteBone } from '../emotes';
import type { FaceExpression, MinecraftActor } from '../actors/types';
import { DEFAULT_ACTING_GAIN } from './actingCurve';
import type { AnimationDefinition } from './types';

function getBonePivot(actor: MinecraftActor, bone: EmoteBone) {
  switch (bone) {
    case 'body':
      return actor.bodyPivot;
    case 'head':
      return actor.headPivot;
    case 'rightArm':
      return actor.rightArmPivot;
    case 'leftArm':
      return actor.leftArmPivot;
    case 'rightElbow':
      return actor.rightElbowPivot;
    case 'leftElbow':
      return actor.leftElbowPivot;
    case 'rightLeg':
      return actor.rightLegPivot;
    case 'leftLeg':
      return actor.leftLegPivot;
  }
}

/**
 * Plays a keyframe emote registered in emoteRegistry (native or imported Emotecraft CC0 JSON).
 * Supports both `{ name: "bow1", speed: 1.0, mirror: false }` and legacy `{ id: "bow", ... }`.
 * Unkeyed bones (e.g. elbows omitted in Emotecraft) are left untouched.
 */
export const emoteAnimation: AnimationDefinition = {
  name: 'emote',
  description:
    'Воспроизводит эмоцию из библиотеки / Emotecraft (с поддержкой speed, mirror, easing, loop и returnTick)',
  defaultDuration: 2.0,
  argsHint: '{ name: "bow1", speed?: 1.0, mirror?: false, loop?: boolean, expression?: string, weight?: number }',
  apply(actor, progress, localTime, duration, args, ctx) {
    const emoteId =
      typeof args?.name === 'string' && args.name.trim().length > 0
        ? args.name.trim()
        : typeof args?.id === 'string' && args.id.trim().length > 0
          ? args.id.trim()
          : 'idle_breathe';
    const def = emoteRegistry.get(emoteId);
    if (!def || def.keyframes.length === 0) return;

    const speedRaw = typeof args?.speed === 'number' && Number.isFinite(args.speed) ? args.speed : 1.0;
    const speed = Math.max(0.15, Math.min(4.0, speedRaw));
    const mirror = Boolean(args?.mirror);
    const shouldLoop = typeof args?.loop === 'boolean' ? args.loop : Boolean(def.loop);
    const weight = typeof args?.weight === 'number' ? Math.max(0, Math.min(1, args.weight)) : 1.0;
    const gainRaw =
      typeof args?.acting_gain === 'number' && Number.isFinite(args.acting_gain)
        ? args.acting_gain
        : ctx?.actingGain ?? DEFAULT_ACTING_GAIN;
    const actingGain = Math.max(0.7, Math.min(1.8, gainRaw));

    const scaledLocal = localTime * speed;
    const effectiveDur = Math.max(0.05, def.defaultDuration);

    let tNorm: number;
    if (shouldLoop) {
      if (
        typeof def.returnTick === 'number' &&
        typeof def.endTick === 'number' &&
        def.endTick > def.returnTick &&
        def.returnTick > 0
      ) {
        const totalEnd = Math.max(1, def.endTick);
        const loopStartSec = def.returnTick / 20;
        const loopEndSec = totalEnd / 20;
        if (scaledLocal <= loopEndSec) {
          tNorm = Math.max(0, Math.min(1, scaledLocal / loopEndSec));
        } else {
          const loopSpan = Math.max(0.05, loopEndSec - loopStartSec);
          const wrappedSec = loopStartSec + ((scaledLocal - loopEndSec) % loopSpan);
          tNorm = Math.max(0, Math.min(1, wrappedSec / loopEndSec));
        }
      } else {
        tNorm = ((scaledLocal / effectiveDur) % 1 + 1) % 1;
      }
    } else if (def.normalized === false) {
      const total = Math.max(0.05, def.keyframes[def.keyframes.length - 1].t);
      tNorm = Math.max(0, Math.min(1, (progress * speed * total) / total));
    } else {
      tNorm = Math.max(0, Math.min(1, progress * speed));
    }

    const sampled = sampleEmotePose(def, tNorm, { mirror, speed });

    const bodyPitch = sampled.bones.body?.x ?? 0;
    const isLying = Math.abs(bodyPitch) >= 1.1;
    const isSittingOnGround = sampled.bodyY <= -0.35;
    const needsHipPivotComp = !actor.isSeated && Math.abs(bodyPitch) > 0.001;
    const applyWaistBend = !isLying && !isSittingOnGround && needsHipPivotComp;

    // For standing Emotecraft emotes (bow, slump, etc.), keep feet planted and bend at the waist.
    // For lying emotes (lejat, lay_down5), also compensate the hip pivot so rotating around
    // bodyPivot (which sits at y=0 feet) doesn't shove the torso below the floor!
    const effBodyY = applyWaistBend ? Math.max(0, sampled.bodyY) : sampled.bodyY;
    actor.bodyPivot.position.x += sampled.bodyX * weight;
    actor.bodyPivot.position.y += effBodyY * weight;
    actor.bodyPivot.position.z += sampled.bodyZ * weight;

    if (Math.abs(sampled.turn) > 0.0001) {
      actor.bodyPivot.rotation.y += sampled.turn * weight;
    }

    for (const bone of ALL_EMOTE_BONES) {
      const pose = sampled.bones[bone];
      if (!pose) continue; // Keep unkeyed bones (e.g. elbows) as-is!
      if (actor.isSeated && (bone === 'rightLeg' || bone === 'leftLeg')) continue;

      const pivot = getBonePivot(actor, bone);
      pivot.rotation.order = 'ZYX';
      // Scale upper-body expressive bones by actingGain without breaking lying/sitting legs
      const boneScale = isLying || bone === 'rightLeg' || bone === 'leftLeg' ? 1.0 : Math.min(1.45, actingGain);
      pivot.rotation.x = lerpNum(pivot.rotation.x, pose.x * boneScale, weight);
      pivot.rotation.y = lerpNum(pivot.rotation.y, pose.y * boneScale, weight);
      pivot.rotation.z = lerpNum(pivot.rotation.z, pose.z * boneScale, weight);
    }

    if (needsHipPivotComp) {
      const p = bodyPitch * weight;
      const yaw = actor.bodyPivot.rotation.y;
      const dy = ACTOR_LEG_LENGTH * (1 - Math.cos(p));
      const dzLocal = -ACTOR_LEG_LENGTH * Math.sin(p);
      actor.bodyPivot.position.y += dy;
      actor.bodyPivot.position.x += Math.sin(yaw) * dzLocal;
      actor.bodyPivot.position.z += Math.cos(yaw) * dzLocal;
      // Only counter-rotate legs if standing AND the emote didn't already key that leg's pitch
      if (applyWaistBend) {
        if (!sampled.bones.rightLeg) actor.rightLegPivot.rotation.x -= p;
        if (!sampled.bones.leftLeg) actor.leftLegPivot.rotation.x -= p;
      }
    }

    // Apply suggested expression while emote is actively running
    if (localTime <= duration + 0.05 && progress < 1) {
      const exprArg =
        typeof args?.expression === 'string' ? (args.expression as FaceExpression) : undefined;
      const targetExpr = exprArg ?? def.expression;
      if (targetExpr) {
        actor.setExpression(targetExpr, false);
      }
    }
  },
};
