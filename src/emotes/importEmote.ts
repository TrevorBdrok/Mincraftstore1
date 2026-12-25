import type {
  BonePoseEuler,
  EmoteBone,
  EmoteDefinition,
  EmoteEasing,
  EmoteKeyframe,
} from './types';

export const EMOTECRAFT_TICKS_PER_SEC = 20;
const PX_TO_M = 1 / 16;

const BONE_ALIASES: Record<string, EmoteBone> = {
  body: 'body',
  torso: 'body',
  head: 'head',
  rightArm: 'rightArm',
  right_arm: 'rightArm',
  leftArm: 'leftArm',
  left_arm: 'leftArm',
  rightElbow: 'rightElbow',
  right_elbow: 'rightElbow',
  leftElbow: 'leftElbow',
  left_elbow: 'leftElbow',
  rightLeg: 'rightLeg',
  right_leg: 'rightLeg',
  leftLeg: 'leftLeg',
  left_leg: 'leftLeg',
};

export function parseEmotecraftEasing(raw: unknown): EmoteEasing {
  const s = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (!s || s === 'LINEAR') return 'linear';
  if (s === 'CONSTANT') return 'constant';
  if (s.includes('BOUNCE')) return 'easeOutBounce';
  if (s.includes('INOUTBACK')) return 'easeInOutBack';
  if (s.includes('OUTBACK')) return 'easeOutBack';
  if (s.includes('INBACK')) return 'easeInBack';
  if (s.includes('INOUTCUBIC') || s.includes('INOUTQUART') || s.includes('INOUTQUINT')) {
    return 'easeInOutCubic';
  }
  if (s.includes('OUTCUBIC') || s.includes('OUTQUART') || s.includes('OUTQUINT')) {
    return 'easeOutCubic';
  }
  if (s.includes('INCUBIC') || s.includes('INQUART') || s.includes('INQUINT')) {
    return 'easeInCubic';
  }
  if (s.includes('INOUTSINE')) return 'easeInOutSine';
  if (s.includes('OUTSINE')) return 'easeOutSine';
  if (s.includes('INSINE')) return 'easeInSine';
  if (s.includes('INOUT')) return 'easeInOut';
  if (s.includes('OUT')) return 'easeOut';
  if (s.includes('IN')) return 'easeIn';
  return 'easeInOut';
}

function toRad(v: unknown, forceDegrees?: boolean): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  if (forceDegrees === true) return (v * Math.PI) / 180;
  if (forceDegrees === false) return v;
  return Math.abs(v) > Math.PI * 2.2 ? (v * Math.PI) / 180 : v;
}

function toOptionalNum(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  return v;
}

function parseBoolFlag(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') return raw.trim().toLowerCase() === 'true';
  return false;
}

const RIG_SCALE = 0.9; // 1.8m actor / 2.0m canonical Minecraft block height

function parseBoneObj(
  raw: unknown,
  isEmotecraft: boolean,
  forceDegrees?: boolean,
  boneKey?: EmoteBone
): BonePoseEuler | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;

  if (isEmotecraft) {
    // Emotecraft uses pitch/yaw/roll (radians by default, or degrees when emote.degrees=true)
    // and Minecraft Y-down coordinate signs:
    // - yaw & roll are negated for Three.js right-handed Y-up (+Z forward).
    // - torso/body pitch is negated because the torso extends upward from the hips
    //   (bow1 has torso.pitch=-0.9 forward; lejat "lay on back" has torso.pitch=+1.45 backward).
    // - limb/head pitch already matches our +Z-forward rig (- = forward for hanging limbs).
    const rawX = toRad(o.pitch ?? o.rx, forceDegrees);
    const x =
      rawX !== undefined ? (boneKey === 'body' ? -rawX : rawX) : undefined;
    const rawY = toRad(o.yaw ?? o.ry, forceDegrees);
    const rawZ = toRad(o.roll ?? o.rz, forceDegrees);
    const y = rawY !== undefined ? -rawY : undefined;
    const z = rawZ !== undefined ? -rawZ : undefined;
    const posX = toOptionalNum(o.x);
    const posY = toOptionalNum(o.y);
    const posZ = toOptionalNum(o.z);
    if (
      x === undefined &&
      y === undefined &&
      z === undefined &&
      posX === undefined &&
      posY === undefined &&
      posZ === undefined
    ) {
      return null;
    }
    const toMeters = (v: number | undefined): number | undefined => {
      if (v === undefined) return undefined;
      // Real Emotecraft torso offsets are in blocks/meters (e.g. -0.625 sit, +0.75 jump).
      // Larger values (> 3.0) are pixel offsets (16px = 1 block).
      return Math.abs(v) > 3.0 ? (v * PX_TO_M) * RIG_SCALE : v * RIG_SCALE;
    };
    return {
      x,
      y,
      z,
      posX: toMeters(posX),
      posY: toMeters(posY),
      posZ: toMeters(posZ),
    };
  }

  // Native format uses x/y/z as Euler radians
  const x = toRad(o.x ?? o.pitch, forceDegrees);
  const y = toRad(o.y ?? o.yaw, forceDegrees);
  const z = toRad(o.z ?? o.roll, forceDegrees);
  if (x === undefined && y === undefined && z === undefined) return null;
  return { x, y, z };
}

function mergeBonePose(target: BonePoseEuler | undefined, incoming: BonePoseEuler): BonePoseEuler {
  if (!target) return { ...incoming };
  return {
    x: incoming.x !== undefined ? incoming.x : target.x,
    y: incoming.y !== undefined ? incoming.y : target.y,
    z: incoming.z !== undefined ? incoming.z : target.z,
    posX: incoming.posX !== undefined ? incoming.posX : target.posX,
    posY: incoming.posY !== undefined ? incoming.posY : target.posY,
    posZ: incoming.posZ !== undefined ? incoming.posZ : target.posZ,
  };
}

/**
 * Parses either:
 * 1) Native documented keyframe schema (`keyframes: [{ t, easing, bones }]`)
 * 2) Official Emotecraft / PlayerAnimator JSON (`emote: { beginTick, endTick, returnTick, stopTick, isLoop, degrees, moves: [...] }`)
 *
 * Unkeyed bones (including elbows when omitted in Emotecraft) are intentionally left `undefined`
 * so the actor keeps its existing elbow bend rather than snapping to 0.
 */
export function importEmoteFromJson(
  rawJson: string,
  fallbackId?: string
): { emote?: EmoteDefinition; error?: string } {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson) as Record<string, unknown>;
  } catch (err) {
    return {
      error: `Ошибка синтаксиса JSON: ${err instanceof Error ? err.message : 'неверный формат'}`,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { error: 'Ожидался JSON-объект эмоции.' };
  }

  // Format 1: Native documented schema
  if (Array.isArray(parsed.keyframes)) {
    const id = String(parsed.id || parsed.name || fallbackId || `custom_${Date.now()}`)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_');
    const duration =
      typeof parsed.duration === 'number' && parsed.duration > 0 ? parsed.duration : 1.6;
    const keyframes: EmoteKeyframe[] = [];
    let hasElbowData = false;

    for (const kfRaw of parsed.keyframes) {
      if (!kfRaw || typeof kfRaw !== 'object') continue;
      const kf = kfRaw as Record<string, unknown>;
      const bones: Partial<Record<EmoteBone, BonePoseEuler>> = {};
      if (kf.bones && typeof kf.bones === 'object') {
        for (const [bKey, bVal] of Object.entries(kf.bones as Record<string, unknown>)) {
          const mapped = BONE_ALIASES[bKey];
          const pose = parseBoneObj(bVal, false);
          if (mapped && pose) {
            bones[mapped] = pose;
            if (mapped === 'rightElbow' || mapped === 'leftElbow') hasElbowData = true;
          }
        }
      }
      keyframes.push({
        t: typeof kf.t === 'number' ? Math.max(0, Math.min(1, kf.t)) : 0,
        easing: parseEmotecraftEasing(kf.easing),
        bodyX: typeof kf.bodyX === 'number' ? kf.bodyX : undefined,
        bodyY: typeof kf.bodyY === 'number' ? kf.bodyY : undefined,
        bodyZ: typeof kf.bodyZ === 'number' ? kf.bodyZ : undefined,
        turn: typeof kf.turn === 'number' ? kf.turn : undefined,
        bones,
      });
    }

    if (keyframes.length === 0) {
      return { error: 'Массив keyframes пуст или не содержит поддерживаемых костей.' };
    }
    keyframes.sort((a, b) => a.t - b.t);

    return {
      emote: {
        id,
        label: String(parsed.label || parsed.name || id),
        description: String(parsed.description || 'Эмоция (JSON)'),
        defaultDuration: duration,
        loop: parseBoolFlag(parsed.loop),
        normalized: true,
        sourceFormat: 'native',
        hasElbowData,
        keyframes,
      },
    };
  }

  // Format 2: Official Emotecraft / PlayerAnimator JSON
  const emoteBlock =
    parsed.emote && typeof parsed.emote === 'object'
      ? (parsed.emote as Record<string, unknown>)
      : parsed;

  const moves = Array.isArray(emoteBlock.moves) ? emoteBlock.moves : null;
  if (!moves || moves.length === 0) {
    return {
      error: 'Не найден массив emote.moves (формат Emotecraft) или keyframes.',
    };
  }

  const maxMoveTick = moves.reduce((acc, m) => {
    if (!m || typeof m !== 'object') return acc;
    const tk = Number((m as Record<string, unknown>).tick ?? 0);
    return Number.isFinite(tk) ? Math.max(acc, tk) : acc;
  }, 0);

  const beginTick =
    typeof emoteBlock.beginTick === 'number' && Number.isFinite(emoteBlock.beginTick)
      ? Math.max(0, emoteBlock.beginTick)
      : 0;
  const endTick =
    typeof emoteBlock.endTick === 'number' && emoteBlock.endTick > 0
      ? emoteBlock.endTick
      : Math.max(10, maxMoveTick);
  const stopTick =
    typeof emoteBlock.stopTick === 'number' && emoteBlock.stopTick > 0
      ? emoteBlock.stopTick
      : Math.max(endTick, maxMoveTick);
  const returnTick =
    typeof emoteBlock.returnTick === 'number' && emoteBlock.returnTick >= 0
      ? emoteBlock.returnTick
      : undefined;
  const isLoop = parseBoolFlag(emoteBlock.isLoop) || parseBoolFlag(emoteBlock.loop);
  const forceDegrees =
    typeof emoteBlock.degrees === 'boolean' ? emoteBlock.degrees : undefined;

  const totalTicks = Math.max(1, Math.max(endTick, maxMoveTick));
  const id = String(fallbackId || parsed.id || parsed.name || `ec_${Date.now()}`)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_');

  const kfMap = new Map<number, EmoteKeyframe>();
  let hasElbowData = false;
  let validBoneMoves = 0;

  for (const mRaw of moves) {
    if (!mRaw || typeof mRaw !== 'object') continue;
    const m = mRaw as Record<string, unknown>;
    const rawTick = typeof m.tick === 'number' && Number.isFinite(m.tick) ? Math.max(0, m.tick) : 0;
    const tickKey = Math.round(rawTick * 100) / 100;
    let existing = kfMap.get(tickKey);
    if (!existing) {
      existing = {
        t: Math.max(0, Math.min(1, rawTick / totalTicks)),
        tick: rawTick,
        easing: parseEmotecraftEasing(m.easing),
        bones: {},
      };
      kfMap.set(tickKey, existing);
    } else if (m.easing) {
      existing.easing = parseEmotecraftEasing(m.easing);
    }

    if (typeof m.turn === 'number' && Number.isFinite(m.turn)) {
      // Emotecraft `turn` counts full rotations or degrees/radians depending on format
      existing.turn = Math.abs(m.turn) <= 6.5 ? m.turn : (m.turn * Math.PI) / 180;
    }
    if (typeof m.bodyX === 'number' && Number.isFinite(m.bodyX)) existing.bodyX = m.bodyX;
    if (typeof m.bodyY === 'number' && Number.isFinite(m.bodyY)) existing.bodyY = m.bodyY;
    if (typeof m.bodyZ === 'number' && Number.isFinite(m.bodyZ)) existing.bodyZ = m.bodyZ;

    for (const [k, v] of Object.entries(m)) {
      const mapped = BONE_ALIASES[k];
      if (!mapped) continue;

      // Import Emotecraft `arm.bend` -> `rightElbow` / `leftElbow` (ignore bend for legs/torso/head).
      // In our +Z-forward Three.js rig, forearm hangs along -Y, so negative X rotation bends forward
      // (matching cross, hearthands, item, make_gestures which all use negative bend values).
      if ((mapped === 'rightArm' || mapped === 'leftArm') && v && typeof v === 'object') {
        const bendRad = toRad((v as Record<string, unknown>).bend, forceDegrees);
        if (bendRad !== undefined) {
          const elbowBone: EmoteBone = mapped === 'rightArm' ? 'rightElbow' : 'leftElbow';
          existing.bones[elbowBone] = mergeBonePose(existing.bones[elbowBone], { x: bendRad });
          hasElbowData = true;
          validBoneMoves++;
        }
      }

      const pose = parseBoneObj(v, true, forceDegrees, mapped);
      if (!pose) continue;
      const merged = mergeBonePose(existing.bones[mapped], pose);
      existing.bones[mapped] = merged;
      validBoneMoves++;
      if (mapped === 'rightElbow' || mapped === 'leftElbow') hasElbowData = true;
      // Forward torso/body pixel offset onto root bodyOffset when torso moves vertically/forward
      if (mapped === 'body') {
        if (pose.posX !== undefined) existing.bodyX = pose.posX;
        if (pose.posY !== undefined) existing.bodyY = pose.posY;
        if (pose.posZ !== undefined) existing.bodyZ = pose.posZ;
      }
    }
  }

  if (validBoneMoves === 0) {
    return { error: 'В файле Emotecraft не найдено валидных ключевых кадров костей.' };
  }

  const keyframes = Array.from(kfMap.values()).sort((a, b) => a.t - b.t);
  if (keyframes[0].t > 0.001) {
    keyframes.unshift({ t: 0, tick: 0, easing: 'linear', bones: {} });
  }

  const durationSec = Math.max(0.25, (stopTick - beginTick) / EMOTECRAFT_TICKS_PER_SEC);
  return {
    emote: {
      id,
      label: String(parsed.name || parsed.label || id),
      description: String(parsed.description || 'Эмоция Emotecraft (CC0)'),
      defaultDuration: Number(durationSec.toFixed(2)),
      loop: isLoop,
      normalized: true,
      beginTick,
      endTick,
      returnTick,
      stopTick,
      sourceFormat: 'emotecraft',
      hasElbowData,
      keyframes,
    },
  };
}
