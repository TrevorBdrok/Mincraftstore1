export type CharacterSlotId = 'right_hand' | 'left_hand' | 'back' | 'belt_left' | 'belt_right';

export type PropHand = 'right' | 'left' | 'both';

export type ItemHandsRule = 'one' | 'both_only' | 'either';

export type ItemCategory =
  | 'weapon'
  | 'tool'
  | 'consumable'
  | 'container'
  | 'device'
  | 'staff'
  | 'stackable';

export type GripMode =
  | 'idle_down'
  | 'carry_shoulder'
  | 'raised_strike'
  | 'point_forward'
  | 'sheathed_back'
  | 'two_hand_front'
  | 'two_hand_ready';

export interface ArmPoseSpec {
  shoulderX: number;
  shoulderY: number;
  shoulderZ: number;
  elbowX: number;
}

export interface GripProfile {
  name: string;
  mode: GripMode;
  hand: PropHand;
  /** Short one-phrase purpose shown in grip table */
  description: string;
  /** Concise explanation of how this profile differs from siblings */
  diff?: string;
  /** Item offset relative to the primary hand slot (meters) */
  offset: [number, number, number];
  /** Item rotation relative to the primary hand slot (radians, XYZ) */
  rotation: [number, number, number];
  /** Explicit arm pose for right and left arms */
  armPose: {
    right: ArmPoseSpec;
    left: ArmPoseSpec;
  };
  /** Target spacing between hands along shaft/handle for two-hand grips (meters) */
  handSpacing?: number;
  /** Local anchor point inside item geometry that aligns with the primary palm */
  itemAnchor: [number, number, number];
  /** True when this left-hand profile is explicitly overridden instead of auto-mirrored */
  mirrorOverride?: boolean;
}

/** Format of grips.json: itemId -> list of grip profiles */
export type GripsDatabase = Record<string, GripProfile[]>;

export interface SlotEntry {
  itemId: string;
  count: number;
  profileName?: string;
  /** True if this slot is occupied as the secondary hand of a two-handed grip */
  occupiedByBothFrom?: 'right_hand' | 'left_hand';
}

export type CharacterSlotsState = Record<CharacterSlotId, SlotEntry | null>;

export const CHARACTER_SLOT_IDS: CharacterSlotId[] = [
  'right_hand',
  'left_hand',
  'back',
  'belt_left',
  'belt_right',
];

export const CHARACTER_SLOT_LABELS: Record<CharacterSlotId, string> = {
  right_hand: 'Правая рука',
  left_hand: 'Левая рука',
  back: 'Спина',
  belt_left: 'Пояс (лев.)',
  belt_right: 'Пояс (прав.)',
};

export const GRIP_MODE_LABELS: Record<GripMode, string> = {
  idle_down: 'Вдоль тела',
  carry_shoulder: 'На плече',
  raised_strike: 'Над головой (удар)',
  point_forward: 'Острие вперёд',
  sheathed_back: 'За спиной',
  two_hand_front: 'Двумя руками спереди',
  two_hand_ready: 'Двумя руками наготове',
};

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  weapon: 'Оружие',
  tool: 'Инструменты',
  consumable: 'Расходники',
  container: 'Контейнеры',
  device: 'Приборы',
  staff: 'Древковое',
  stackable: 'Стопки',
};

export function createEmptySlotsState(): CharacterSlotsState {
  return {
    right_hand: null,
    left_hand: null,
    back: null,
    belt_left: null,
    belt_right: null,
  };
}

export function cloneArmPose(pose: ArmPoseSpec): ArmPoseSpec {
  return {
    shoulderX: pose.shoulderX,
    shoulderY: pose.shoulderY,
    shoulderZ: pose.shoulderZ,
    elbowX: pose.elbowX,
  };
}

export function cloneGripProfile(profile: GripProfile): GripProfile {
  return {
    name: profile.name,
    mode: profile.mode,
    hand: profile.hand,
    description: profile.description,
    diff: profile.diff,
    offset: [profile.offset[0], profile.offset[1], profile.offset[2]],
    rotation: [profile.rotation[0], profile.rotation[1], profile.rotation[2]],
    armPose: {
      right: cloneArmPose(profile.armPose.right),
      left: cloneArmPose(profile.armPose.left),
    },
    handSpacing: profile.handSpacing,
    itemAnchor: [profile.itemAnchor[0], profile.itemAnchor[1], profile.itemAnchor[2]],
    mirrorOverride: profile.mirrorOverride,
  };
}

/**
 * Mirrors a right-hand grip profile cleanly onto the left hand.
 */
export function mirrorGripProfileToLeft(source: GripProfile, name = `${source.mode}_left`): GripProfile {
  return {
    name,
    mode: source.mode,
    hand: 'left',
    description: `${source.description} (левая рука)`,
    diff: 'Зеркальная версия для левой руки',
    offset: [-source.offset[0], source.offset[1], source.offset[2]],
    rotation: [source.rotation[0], -source.rotation[1], -source.rotation[2]],
    armPose: {
      right: {
        shoulderX: source.armPose.left.shoulderX,
        shoulderY: -source.armPose.left.shoulderY,
        shoulderZ: -source.armPose.left.shoulderZ,
        elbowX: source.armPose.left.elbowX,
      },
      left: {
        shoulderX: source.armPose.right.shoulderX,
        shoulderY: -source.armPose.right.shoulderY,
        shoulderZ: -source.armPose.right.shoulderZ,
        elbowX: source.armPose.right.elbowX,
      },
    },
    handSpacing: source.handSpacing,
    itemAnchor: [-source.itemAnchor[0], source.itemAnchor[1], source.itemAnchor[2]],
    mirrorOverride: true,
  };
}
