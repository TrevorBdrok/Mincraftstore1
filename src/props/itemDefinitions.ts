import type { ItemCategory, ItemHandsRule, PropHand } from './gripTypes';

export type { PropHand };

export type PropUseMode = 'drink' | 'eat' | 'swing' | 'aim' | 'inspect';

export type PropStowSlot = 'back' | 'belt' | 'belt_left' | 'belt_right';

export interface ItemBoxPart {
  w: number;
  h: number;
  d: number;
  x: number;
  y: number;
  z: number;
  color: string;
  emissive?: boolean;
  /** Optional bite stage threshold: visible while bitesRemaining > biteMin (used for bread!) */
  biteMin?: number;
}

export interface GripTransform {
  pos: [number, number, number];
  rot: [number, number, number];
}

export interface ItemStackOffset {
  pos: [number, number, number];
  rot: [number, number, number];
}

export interface ItemOrientationSpec {
  kind: 'blade' | 'upright' | 'forward' | 'none';
  localAxis: [number, number, number];
}

export interface ItemDefinition {
  id: string;
  label: string;
  category: ItemCategory;
  /** Whether item can be held in one hand, both only, or either */
  hands: ItemHandsRule;
  defaultHand: PropHand;
  supportedHands: PropHand[];
  defaultGripProfile: string;
  stowSlot: 'back' | 'belt_left' | 'belt_right';
  uses: PropUseMode[];
  /** Number of bites before item disappears completely (bread = 4) */
  maxBites?: number;
  /** Stackable items (dyes, ingots, potions, coins) fan out in hand up to maxStack */
  stackable?: boolean;
  maxStack?: number;
  stackOffsets?: ItemStackOffset[];
  orientationCheck: ItemOrientationSpec;
  boxes: ItemBoxPart[];
  /** Legacy transform hints kept for backward compatibility */
  grips: {
    right: GripTransform;
    left: GripTransform;
    both: GripTransform;
  };
  stowTransform: GripTransform;
}

const STANDARD_FAN_OFFSETS: ItemStackOffset[] = [
  { pos: [0, 0, 0], rot: [0, 0, 0] },
  { pos: [0.055, 0.015, 0.015], rot: [0, 0.06, -0.18] },
  { pos: [-0.055, 0.015, -0.015], rot: [0, -0.06, 0.18] },
  { pos: [0.1, 0.005, 0.03], rot: [0, 0.12, -0.34] },
  { pos: [-0.1, 0.005, -0.03], rot: [0, -0.12, 0.34] },
];

const INGOT_STACK_OFFSETS: ItemStackOffset[] = [
  { pos: [0, 0, 0], rot: [0, 0, 0] },
  { pos: [0.015, 0.065, 0.01], rot: [0, 0.18, 0] },
  { pos: [-0.015, 0.13, -0.01], rot: [0, -0.14, 0] },
];

const POTION_FAN_OFFSETS: ItemStackOffset[] = [
  { pos: [0, 0, 0], rot: [0, 0, 0] },
  { pos: [0.08, 0.0, 0.04], rot: [0, 0.12, -0.12] },
  { pos: [-0.08, 0.0, 0.04], rot: [0, -0.12, 0.12] },
];

/**
 * Purely data-driven catalog of strictly cubic Minecraft items.
 */
export const ITEM_DEFINITIONS: Record<string, ItemDefinition> = {
  sword: {
    id: 'sword',
    label: 'Одноручный меч',
    category: 'weapon',
    hands: 'either',
    defaultHand: 'right',
    supportedHands: ['right', 'left', 'both'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_left',
    uses: ['swing', 'inspect'],
    orientationCheck: { kind: 'blade', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.055, h: 0.16, d: 0.055, x: 0, y: 0.0, z: 0, color: '#5c3c24' },
      { w: 0.085, h: 0.05, d: 0.085, x: 0, y: -0.09, z: 0, color: '#9ca3af' },
      { w: 0.24, h: 0.055, d: 0.07, x: 0, y: 0.1, z: 0, color: '#6b7280' },
      { w: 0.11, h: 0.56, d: 0.04, x: 0, y: 0.4, z: 0, color: '#c8d6e5' },
      { w: 0.05, h: 0.5, d: 0.048, x: 0, y: 0.39, z: 0, color: '#60efff' },
      { w: 0.06, h: 0.08, d: 0.036, x: 0, y: 0.72, z: 0, color: '#dce6f0' },
    ],
    grips: {
      right: { pos: [0, 0, 0.02], rot: [Math.PI * 0.36, 0, 0] },
      left: { pos: [0, 0, 0.02], rot: [Math.PI * 0.36, 0, 0] },
      both: { pos: [0.06, 0, 0.04], rot: [Math.PI * 0.3, 0.15, 0] },
    },
    stowTransform: { pos: [-0.04, -0.04, 0.08], rot: [Math.PI * 0.75, Math.PI * 0.5, 0] },
  },

  greatsword: {
    id: 'greatsword',
    label: 'Двуручный меч',
    category: 'weapon',
    hands: 'both_only',
    defaultHand: 'both',
    supportedHands: ['both'],
    defaultGripProfile: 'two_hand_front',
    stowSlot: 'back',
    uses: ['swing', 'inspect'],
    orientationCheck: { kind: 'blade', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.07, h: 0.32, d: 0.07, x: 0, y: -0.06, z: 0, color: '#473021' },
      { w: 0.11, h: 0.07, d: 0.11, x: 0, y: -0.24, z: 0, color: '#c7a44a' },
      { w: 0.42, h: 0.08, d: 0.1, x: 0, y: 0.12, z: 0, color: '#c7a44a' },
      { w: 0.18, h: 0.88, d: 0.05, x: 0, y: 0.6, z: 0, color: '#cbd5e1' },
      { w: 0.06, h: 0.76, d: 0.06, x: 0, y: 0.58, z: 0, color: '#64748b' },
      { w: 0.1, h: 0.12, d: 0.045, x: 0, y: 1.09, z: 0, color: '#e2e8f0' },
    ],
    grips: {
      right: { pos: [0, 0, 0.02], rot: [Math.PI * 0.35, 0, 0] },
      left: { pos: [0, 0, 0.02], rot: [Math.PI * 0.35, 0, 0] },
      both: { pos: [0.06, 0.0, 0.06], rot: [Math.PI * 0.25, 0.0, -0.08] },
    },
    stowTransform: { pos: [0.04, 0.08, -0.04], rot: [0, 0, -Math.PI * 0.22] },
  },

  mug: {
    id: 'mug',
    label: 'Кружка',
    category: 'consumable',
    hands: 'one',
    defaultHand: 'right',
    supportedHands: ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_right',
    uses: ['drink', 'inspect'],
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.22, h: 0.24, d: 0.22, x: 0, y: 0.12, z: 0, color: '#e8e2d8' },
      { w: 0.16, h: 0.03, d: 0.16, x: 0, y: 0.23, z: 0, color: '#4a2b18' },
      { w: 0.08, h: 0.04, d: 0.05, x: 0.14, y: 0.18, z: 0, color: '#e8e2d8' },
      { w: 0.08, h: 0.04, d: 0.05, x: 0.14, y: 0.07, z: 0, color: '#e8e2d8' },
      { w: 0.04, h: 0.15, d: 0.05, x: 0.165, y: 0.125, z: 0, color: '#e8e2d8' },
    ],
    grips: {
      right: { pos: [0, -0.08, 0.06], rot: [Math.PI * 0.42, 0, 0] },
      left: { pos: [0, -0.08, 0.06], rot: [Math.PI * 0.42, 0, 0] },
      both: { pos: [0, -0.08, 0.06], rot: [Math.PI * 0.42, 0, 0] },
    },
    stowTransform: { pos: [0, 0, 0.08], rot: [0, 0, 0] },
  },

  bread: {
    id: 'bread',
    label: 'Буханка хлеба',
    category: 'consumable',
    hands: 'one',
    defaultHand: 'right',
    supportedHands: ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_right',
    uses: ['eat', 'inspect'],
    maxBites: 4,
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.09, h: 0.14, d: 0.16, x: -0.135, y: 0.07, z: 0, color: '#c88b3a', biteMin: 0 },
      { w: 0.09, h: 0.15, d: 0.16, x: -0.045, y: 0.075, z: 0, color: '#d99b48', biteMin: 1 },
      { w: 0.09, h: 0.15, d: 0.16, x: 0.045, y: 0.075, z: 0, color: '#c88b3a', biteMin: 2 },
      { w: 0.09, h: 0.14, d: 0.16, x: 0.135, y: 0.07, z: 0, color: '#b5782c', biteMin: 3 },
      { w: 0.08, h: 0.03, d: 0.14, x: -0.045, y: 0.16, z: 0, color: '#e6b86a', biteMin: 1 },
      { w: 0.08, h: 0.03, d: 0.14, x: 0.045, y: 0.16, z: 0, color: '#e6b86a', biteMin: 2 },
    ],
    grips: {
      right: { pos: [0, -0.05, 0.06], rot: [Math.PI * 0.42, 0.1, 0] },
      left: { pos: [0, -0.05, 0.06], rot: [Math.PI * 0.42, -0.1, 0] },
      both: { pos: [0, -0.05, 0.06], rot: [Math.PI * 0.42, 0, 0] },
    },
    stowTransform: { pos: [0.04, 0, 0.08], rot: [0, 0.5, 0] },
  },

  wrench: {
    id: 'wrench',
    label: 'Гаечный ключ',
    category: 'tool',
    hands: 'one',
    defaultHand: 'right',
    supportedHands: ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_left',
    uses: ['swing', 'inspect'],
    orientationCheck: { kind: 'blade', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.065, h: 0.42, d: 0.045, x: 0, y: 0.16, z: 0, color: '#9aa4b2' },
      { w: 0.18, h: 0.07, d: 0.06, x: 0, y: 0.37, z: 0, color: '#7d8794' },
      { w: 0.05, h: 0.12, d: 0.06, x: -0.065, y: 0.46, z: 0, color: '#7d8794' },
      { w: 0.05, h: 0.12, d: 0.06, x: 0.065, y: 0.46, z: 0, color: '#7d8794' },
      { w: 0.12, h: 0.06, d: 0.055, x: 0, y: -0.06, z: 0, color: '#6b7280' },
    ],
    grips: {
      right: { pos: [0, 0, 0.02], rot: [Math.PI * 0.38, 0, 0] },
      left: { pos: [0, 0, 0.02], rot: [Math.PI * 0.38, 0, 0] },
      both: { pos: [0, 0, 0.02], rot: [Math.PI * 0.38, 0, 0] },
    },
    stowTransform: { pos: [0, -0.02, 0.08], rot: [0, 0, Math.PI * 0.18] },
  },

  shovel: {
    id: 'shovel',
    label: 'Лопата',
    category: 'tool',
    hands: 'either',
    defaultHand: 'both',
    supportedHands: ['both', 'right', 'left'],
    defaultGripProfile: 'two_hand_front',
    stowSlot: 'back',
    uses: ['swing', 'inspect'],
    orientationCheck: { kind: 'blade', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.06, h: 1.08, d: 0.06, x: 0, y: 0.35, z: 0, color: '#7c5332' }, // shaft
      { w: 0.14, h: 0.06, d: 0.07, x: 0, y: -0.2, z: 0, color: '#5c3c24' }, // T-handle
      { w: 0.22, h: 0.06, d: 0.05, x: 0, y: 0.88, z: 0, color: '#9ca3af' }, // collar
      { w: 0.24, h: 0.26, d: 0.04, x: 0, y: 1.02, z: 0.01, color: '#cbd5e1' }, // blade
      { w: 0.14, h: 0.06, d: 0.04, x: 0, y: 1.18, z: 0.01, color: '#e2e8f0' }, // tip
    ],
    grips: {
      right: { pos: [0, 0, 0.02], rot: [Math.PI * 0.32, 0, 0] },
      left: { pos: [0, 0, 0.02], rot: [Math.PI * 0.32, 0, 0] },
      both: { pos: [0.06, 0, 0.04], rot: [Math.PI * 0.26, 0, -0.05] },
    },
    stowTransform: { pos: [0.06, 0.06, -0.04], rot: [0, 0, 0.26] },
  },

  tablet: {
    id: 'tablet',
    label: 'Планшет',
    category: 'device',
    hands: 'one',
    defaultHand: 'left',
    supportedHands: ['left', 'right'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_left',
    uses: ['inspect'],
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.34, h: 0.24, d: 0.04, x: 0, y: 0.1, z: 0, color: '#3b4657' },
      { w: 0.28, h: 0.18, d: 0.046, x: 0, y: 0.1, z: 0.002, color: '#45d4ff', emissive: true },
      { w: 0.2, h: 0.025, d: 0.05, x: -0.02, y: 0.15, z: 0.003, color: '#b8f2ff', emissive: true },
      { w: 0.14, h: 0.025, d: 0.05, x: -0.05, y: 0.09, z: 0.003, color: '#8ae8ff', emissive: true },
    ],
    grips: {
      right: { pos: [0.0, -0.06, 0.06], rot: [Math.PI * 0.28, -0.18, 0] },
      left: { pos: [0.0, -0.06, 0.06], rot: [Math.PI * 0.28, 0.18, 0] },
      both: { pos: [0, -0.06, 0.06], rot: [Math.PI * 0.28, 0, 0] },
    },
    stowTransform: { pos: [0, 0, 0.08], rot: [0, 0, 0] },
  },

  blaster: {
    id: 'blaster',
    label: 'Бластер',
    category: 'device',
    hands: 'one',
    defaultHand: 'right',
    supportedHands: ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_right',
    uses: ['aim', 'inspect'],
    orientationCheck: { kind: 'forward', localAxis: [0, 0, 1] },
    boxes: [
      { w: 0.075, h: 0.16, d: 0.09, x: 0, y: -0.02, z: -0.02, color: '#4b5563' },
      { w: 0.11, h: 0.12, d: 0.36, x: 0, y: 0.09, z: 0.1, color: '#647082' },
      { w: 0.07, h: 0.07, d: 0.22, x: 0, y: 0.1, z: 0.36, color: '#9ca3af' },
      { w: 0.125, h: 0.06, d: 0.12, x: 0, y: 0.13, z: 0.08, color: '#ff4f4f', emissive: true },
      { w: 0.06, h: 0.06, d: 0.06, x: 0, y: 0.1, z: 0.48, color: '#ff7070', emissive: true },
    ],
    grips: {
      right: { pos: [0, 0, 0.02], rot: [Math.PI * 0.45, 0, 0] },
      left: { pos: [0, 0, 0.02], rot: [Math.PI * 0.45, 0, 0] },
      both: { pos: [0, 0, 0.02], rot: [Math.PI * 0.45, 0, 0] },
    },
    stowTransform: { pos: [0, -0.02, 0.08], rot: [Math.PI * 0.38, Math.PI * 0.5, 0] },
  },

  crate: {
    id: 'crate',
    label: 'Ящик',
    category: 'container',
    hands: 'both_only',
    defaultHand: 'both',
    supportedHands: ['both'],
    defaultGripProfile: 'two_hand_front',
    stowSlot: 'back',
    uses: ['inspect'],
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.42, h: 0.42, d: 0.42, x: 0, y: 0.21, z: 0, color: '#a87643' },
      { w: 0.45, h: 0.06, d: 0.45, x: 0, y: 0.39, z: 0, color: '#784e26' },
      { w: 0.45, h: 0.06, d: 0.45, x: 0, y: 0.03, z: 0, color: '#784e26' },
      { w: 0.45, h: 0.05, d: 0.06, x: 0, y: 0.21, z: 0.19, color: '#613c1a' },
      { w: 0.45, h: 0.05, d: 0.06, x: 0, y: 0.21, z: -0.19, color: '#613c1a' },
    ],
    grips: {
      right: { pos: [0.22, -0.06, 0.12], rot: [Math.PI * 0.48, 0, 0] },
      left: { pos: [-0.22, -0.06, 0.12], rot: [Math.PI * 0.48, 0, 0] },
      both: { pos: [0.24, -0.08, 0.12], rot: [Math.PI * 0.48, 0, 0] },
    },
    stowTransform: { pos: [0, 0.08, -0.18], rot: [0, 0, 0] },
  },

  large_crate: {
    id: 'large_crate',
    label: 'Большой ящик',
    category: 'container',
    hands: 'both_only',
    defaultHand: 'both',
    supportedHands: ['both'],
    defaultGripProfile: 'two_hand_front',
    stowSlot: 'back',
    uses: ['inspect'],
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.56, h: 0.52, d: 0.48, x: 0, y: 0.26, z: 0, color: '#8f5e34' },
      { w: 0.59, h: 0.07, d: 0.51, x: 0, y: 0.485, z: 0, color: '#5c3c1e' },
      { w: 0.59, h: 0.07, d: 0.51, x: 0, y: 0.035, z: 0, color: '#5c3c1e' },
      { w: 0.06, h: 0.44, d: 0.52, x: -0.22, y: 0.26, z: 0, color: '#4a2f17' },
      { w: 0.06, h: 0.44, d: 0.52, x: 0.22, y: 0.26, z: 0, color: '#4a2f17' },
    ],
    grips: {
      right: { pos: [0.26, -0.08, 0.16], rot: [Math.PI * 0.48, 0, 0] },
      left: { pos: [-0.26, -0.08, 0.16], rot: [Math.PI * 0.48, 0, 0] },
      both: { pos: [0.26, -0.08, 0.16], rot: [Math.PI * 0.48, 0, 0] },
    },
    stowTransform: { pos: [0, 0.08, -0.24], rot: [0, 0, 0] },
  },

  barrel: {
    id: 'barrel',
    label: 'Бочка',
    category: 'container',
    hands: 'both_only',
    defaultHand: 'both',
    supportedHands: ['both'],
    defaultGripProfile: 'two_hand_front',
    stowSlot: 'back',
    uses: ['inspect'],
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    // Strictly cubic stepped barrel silhouette (no cylinders!)
    boxes: [
      { w: 0.42, h: 0.46, d: 0.42, x: 0, y: 0.23, z: 0, color: '#7c5332' },
      { w: 0.46, h: 0.22, d: 0.46, x: 0, y: 0.23, z: 0, color: '#8f603a' },
      { w: 0.48, h: 0.05, d: 0.48, x: 0, y: 0.36, z: 0, color: '#4b5563' }, // upper iron hoop
      { w: 0.48, h: 0.05, d: 0.48, x: 0, y: 0.1, z: 0, color: '#4b5563' }, // lower iron hoop
      { w: 0.38, h: 0.03, d: 0.38, x: 0, y: 0.465, z: 0, color: '#5b3a1e' }, // lid
    ],
    grips: {
      right: { pos: [0.24, -0.08, 0.14], rot: [Math.PI * 0.48, 0, 0] },
      left: { pos: [-0.24, -0.08, 0.14], rot: [Math.PI * 0.48, 0, 0] },
      both: { pos: [0.24, -0.08, 0.14], rot: [Math.PI * 0.48, 0, 0] },
    },
    stowTransform: { pos: [0, 0.08, -0.22], rot: [0, 0, 0] },
  },

  staff: {
    id: 'staff',
    label: 'Посох',
    category: 'staff',
    hands: 'either',
    defaultHand: 'both',
    supportedHands: ['both', 'right', 'left'],
    defaultGripProfile: 'two_hand_front',
    stowSlot: 'back',
    uses: ['swing', 'aim', 'inspect'],
    orientationCheck: { kind: 'blade', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.07, h: 1.35, d: 0.07, x: 0, y: 0.45, z: 0, color: '#6d4c2f' },
      { w: 0.14, h: 0.08, d: 0.14, x: 0, y: 1.12, z: 0, color: '#b58d3d' },
      { w: 0.16, h: 0.22, d: 0.16, x: 0, y: 1.28, z: 0, color: '#6be5ff', emissive: true },
      { w: 0.08, h: 0.08, d: 0.08, x: 0, y: 1.43, z: 0, color: '#d1f7ff', emissive: true },
    ],
    grips: {
      right: { pos: [0, -0.1, 0.02], rot: [Math.PI * 0.28, 0, 0] },
      left: { pos: [0, -0.1, 0.02], rot: [Math.PI * 0.28, 0, 0] },
      both: { pos: [0.06, -0.04, 0.06], rot: [Math.PI * 0.25, 0, -0.05] },
    },
    stowTransform: { pos: [0.06, 0.08, -0.04], rot: [0, 0, 0.28] },
  },

  dye_red: {
    id: 'dye_red',
    label: 'Красный краситель',
    category: 'stackable',
    hands: 'one',
    defaultHand: 'right',
    supportedHands: ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_right',
    uses: ['inspect'],
    stackable: true,
    maxStack: 4,
    stackOffsets: STANDARD_FAN_OFFSETS,
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.11, h: 0.11, d: 0.05, x: 0, y: 0.055, z: 0, color: '#dc2626' },
      { w: 0.07, h: 0.07, d: 0.06, x: 0, y: 0.08, z: 0, color: '#f87171' },
      { w: 0.05, h: 0.04, d: 0.04, x: 0, y: 0.125, z: 0, color: '#e5e7eb' },
    ],
    grips: {
      right: { pos: [0, -0.02, 0.04], rot: [Math.PI * 0.35, 0, 0] },
      left: { pos: [0, -0.02, 0.04], rot: [Math.PI * 0.35, 0, 0] },
      both: { pos: [0, -0.02, 0.04], rot: [Math.PI * 0.35, 0, 0] },
    },
    stowTransform: { pos: [0, 0, 0.08], rot: [0, 0, 0] },
  },

  dye_blue: {
    id: 'dye_blue',
    label: 'Синий краситель',
    category: 'stackable',
    hands: 'one',
    defaultHand: 'left',
    supportedHands: ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_left',
    uses: ['inspect'],
    stackable: true,
    maxStack: 4,
    stackOffsets: STANDARD_FAN_OFFSETS,
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.11, h: 0.11, d: 0.05, x: 0, y: 0.055, z: 0, color: '#2563eb' },
      { w: 0.07, h: 0.07, d: 0.06, x: 0, y: 0.08, z: 0, color: '#60a5fa' },
      { w: 0.05, h: 0.04, d: 0.04, x: 0, y: 0.125, z: 0, color: '#e5e7eb' },
    ],
    grips: {
      right: { pos: [0, -0.02, 0.04], rot: [Math.PI * 0.35, 0, 0] },
      left: { pos: [0, -0.02, 0.04], rot: [Math.PI * 0.35, 0, 0] },
      both: { pos: [0, -0.02, 0.04], rot: [Math.PI * 0.35, 0, 0] },
    },
    stowTransform: { pos: [0, 0, 0.08], rot: [0, 0, 0] },
  },

  gold_ingot: {
    id: 'gold_ingot',
    label: 'Золотой слиток',
    category: 'stackable',
    hands: 'one',
    defaultHand: 'right',
    supportedHands: ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_right',
    uses: ['inspect'],
    stackable: true,
    maxStack: 3,
    stackOffsets: INGOT_STACK_OFFSETS,
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.18, h: 0.06, d: 0.1, x: 0, y: 0.03, z: 0, color: '#d97706' },
      { w: 0.14, h: 0.03, d: 0.08, x: 0, y: 0.065, z: 0, color: '#fbbf24' },
    ],
    grips: {
      right: { pos: [0, -0.02, 0.05], rot: [Math.PI * 0.42, 0, 0] },
      left: { pos: [0, -0.02, 0.05], rot: [Math.PI * 0.42, 0, 0] },
      both: { pos: [0, -0.02, 0.05], rot: [Math.PI * 0.42, 0, 0] },
    },
    stowTransform: { pos: [0, 0, 0.08], rot: [0, 0, 0] },
  },

  coin: {
    id: 'coin',
    label: 'Монета',
    category: 'stackable',
    hands: 'one',
    defaultHand: 'right',
    supportedHands: ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_right',
    uses: ['inspect'],
    stackable: true,
    maxStack: 5,
    stackOffsets: STANDARD_FAN_OFFSETS,
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.09, h: 0.09, d: 0.03, x: 0, y: 0.045, z: 0, color: '#eab308' },
      { w: 0.05, h: 0.05, d: 0.038, x: 0, y: 0.045, z: 0, color: '#fef08a' },
    ],
    grips: {
      right: { pos: [0, -0.02, 0.04], rot: [Math.PI * 0.35, 0, 0] },
      left: { pos: [0, -0.02, 0.04], rot: [Math.PI * 0.35, 0, 0] },
      both: { pos: [0, -0.02, 0.04], rot: [Math.PI * 0.35, 0, 0] },
    },
    stowTransform: { pos: [0, 0, 0.08], rot: [0, 0, 0] },
  },

  potion: {
    id: 'potion',
    label: 'Зелье',
    category: 'stackable',
    hands: 'one',
    defaultHand: 'right',
    supportedHands: ['right', 'left'],
    defaultGripProfile: 'idle_down',
    stowSlot: 'belt_right',
    uses: ['drink', 'inspect'],
    stackable: true,
    maxStack: 3,
    stackOffsets: POTION_FAN_OFFSETS,
    orientationCheck: { kind: 'upright', localAxis: [0, 1, 0] },
    boxes: [
      { w: 0.12, h: 0.12, d: 0.12, x: 0, y: 0.06, z: 0, color: '#a855f7', emissive: true },
      { w: 0.135, h: 0.03, d: 0.135, x: 0, y: 0.12, z: 0, color: '#d1d5db' },
      { w: 0.06, h: 0.06, d: 0.06, x: 0, y: 0.16, z: 0, color: '#e5e7eb' },
      { w: 0.065, h: 0.03, d: 0.065, x: 0, y: 0.2, z: 0, color: '#78350f' },
    ],
    grips: {
      right: { pos: [0, -0.04, 0.05], rot: [Math.PI * 0.42, 0, 0] },
      left: { pos: [0, -0.04, 0.05], rot: [Math.PI * 0.42, 0, 0] },
      both: { pos: [0, -0.04, 0.05], rot: [Math.PI * 0.42, 0, 0] },
    },
    stowTransform: { pos: [0, 0, 0.08], rot: [0, 0, 0] },
  },
};

export const STARTER_ITEM_LIST = Object.values(ITEM_DEFINITIONS);
