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

function toRad(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  return Math.abs(v) > Math.PI * 2.2 ? (v * Math.PI) / 180 : v;
}

function toOptionalNum(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  return v;
}

function parseBoneObj(raw: unknown, isEmotecraft: boolean): BonePoseEuler | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;

  if (isEmotecraft) {
    // Emotecraft uses pitch/yaw/roll (radians) and optional x/y/z (block pixels, 16px = 1 block)
    const x = toRad(o.pitch ?? o.rx);
    const y = toRad(o.yaw ?? o.ry);
    const z = toRad(o.roll ?? o.rz);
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
    return {
      x,
      y,
      z,
      posX: posX !== undefined ? posX * PX_TO_M : undefined,
      posY: posY !== undefined ? posY * PX_TO_M : undefined,
      posZ: posZ !== undefined ? posZ * PX_TO_M : undefined,
    };
  }

  // Native format uses x/y/z as Euler radians
  const x = toRad(o.x ?? o.pitch);
  const y = toRad(o.y ?? o.yaw);
  const z = toRad(o.z ?? o.roll);
  if (x === undefined && y === undefined && z === undefined) return null;
  return { x, y, z };
}

/**
 * Parses either:
 * 1) Native documented keyframe schema (`keyframes: [{ t, easing, bones }]`)
 * 2) Official Emotecraft / PlayerAnimator JSON (`emote: { beginTick, endTick, returnTick, stopTick, isLoop, moves: [...] }`)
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
        loop: Boolean(parsed.loop),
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
  const isLoop = Boolean(emoteBlock.isLoop || emoteBlock.loop);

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
      // Emotecraft `turn` counts full rotations or radians depending on version; treat |turn|<=2 as turns? Wait: Emotecraft uses integer turns or radians; keep small float safe
      existing.turn = Math.abs(m.turn) <= 6.5 ? m.turn : (m.turn * Math.PI) / 180;
    }
    if (typeof m.bodyX === 'number' && Number.isFinite(m.bodyX)) existing.bodyX = m.bodyX;
    if (typeof m.bodyY === 'number' && Number.isFinite(m.bodyY)) existing.bodyY = m.bodyY;
    if (typeof m.bodyZ === 'number' && Number.isFinite(m.bodyZ)) existing.bodyZ = m.bodyZ;

    for (const [k, v] of Object.entries(m)) {
      const mapped = BONE_ALIASES[k];
      if (!mapped) continue;
      const pose = parseBoneObj(v, true);
      if (!pose) continue;
      existing.bones[mapped] = pose;
      validBoneMoves++;
      if (mapped === 'rightElbow' || mapped === 'leftElbow') hasElbowData = true;
      // Forward torso/body pixel offset onto root bodyOffset when torso moves vertically/forward
      if (mapped === 'body') {
        if (pose.posX !== undefined && existing.bodyX === undefined) existing.bodyX = pose.posX;
        if (pose.posY !== undefined && existing.bodyY === undefined) existing.bodyY = pose.posY;
        if (pose.posZ !== undefined && existing.bodyZ === undefined) existing.bodyZ = pose.posZ;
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
