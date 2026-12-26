import type * as THREE from 'three';
import type {
  CharacterSlotId,
  CharacterSlotsState,
  PropHand,
} from '../props/gripTypes';
import type { PropStowSlot } from '../props/itemDefinitions';

export type FaceExpression =
  | 'neutral'
  | 'smile'
  | 'angry'
  | 'sad'
  | 'surprised'
  | 'scared'
  | 'shy'
  | 'sleepy'
  | 'talk';

export type SkinArmModel = 'classic' | 'slim';

export type HoldingPropState = 'none' | 'picking' | 'held' | 'stowed';

export interface ActorSkinColors {
  skin: string;
  skinShade: string;
  hair: string;
  eyes: string;
  shirt: string;
  shirtAccent: string;
  pants: string;
  boots: string;
}

export interface ActorBuildOptions {
  /** Uniform model scale (e.g. 0.75 for child character) */
  scale?: number;
  /** Override procedural skin palette */
  skinColors?: ActorSkinColors;
  /** Optional arm model override */
  armModel?: SkinArmModel;
  /** Add strictly cubic armor overlay blocks (used by Guard) */
  armor?: boolean;
  armorColor?: string;
  armorAccent?: string;
}

export interface MinecraftActor {
  id: string;
  displayName: string;
  modelScale: number;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  leftFootAnchor: THREE.Object3D;
  rightFootAnchor: THREE.Object3D;
  /** Primary right-hand prop slot (alias for slots.right_hand) */
  handSlot: THREE.Group;
  /** Left-hand prop slot (alias for slots.left_hand) */
  leftHandSlot: THREE.Group;
  /** Stow slot mounted on torso back (alias for slots.back) */
  backSlot: THREE.Group;
  /** Left waist/belt stow slot (alias for slots.belt_left) */
  beltLeftSlot: THREE.Group;
  /** Right waist/belt stow slot (alias for slots.belt_right) */
  beltRightSlot: THREE.Group;
  /** Legacy belt alias (points to beltLeftSlot) */
  beltSlot: THREE.Group;
  /** All 5 named attachment slots */
  slots: Record<CharacterSlotId, THREE.Group>;
  /** Cubic grip point markers mounted at right & left palms */
  rightGripMarker: THREE.Group;
  leftGripMarker: THREE.Group;

  // Dynamic pose/state used by animation actions & self-checks
  isSeated: boolean;
  holdingPropId: string | null;
  holdingPropHand: PropHand;
  holdingPropState: HoldingPropState;
  activeGripProfileName: string | null;
  stowedPropId: string | null;
  stowedSlot: PropStowSlot | null;
  /** Live occupancy of all 5 slots */
  slotState: CharacterSlotsState;
  /** Warnings produced by slot rules (occupied / both_only) during this frame */
  slotWarnings: string[];
  breadBites: number;
  placedProps: Map<string, THREE.Vector3>;
  activeExpression: FaceExpression;
  expressionTalkOpen: boolean;
  walkPhase: number;
  isMoving: boolean;
  stanceFoot: 'left' | 'right' | null;
  armModel: SkinArmModel;
  isLegacySkin: boolean;
  /** Brief fade-to-black blink amount (0..1) triggered on instant sit/stand */
  blinkAlpha: number;
  /** Diagnostic marker set whenever sit or stand completes in this frame */
  lastSitStandEvent: { kind: 'sit' | 'stand'; seatId: string } | null;
  /** Optional pathfinding blocked warning raised during walk_to */
  pathWarning: string | null;
  /** Base floor height (supports stepping onto step_block in T3) */
  baseFloorY: number;

  // Helpers
  getEyeWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  getForwardWorldDirection: (out: THREE.Vector3) => THREE.Vector3;
  setGripMarkersVisible: (visible: boolean) => void;
  applySkinSource: (
    image: CanvasImageSource,
    width: number,
    height: number,
    isLegacy64x32?: boolean,
    armModelOverride?: SkinArmModel
  ) => void;
  setArmModel: (model: SkinArmModel) => void;
  setExpression: (expr: FaceExpression, talkOpen?: boolean) => void;
  /** Transient eye-blink overlay without altering activeExpression metadata */
  setBlinkClosed?: (closed: boolean) => void;
  setLightTint: (r: number, g: number, b: number) => void;
  resetPose: (spawnX: number, spawnY: number, spawnZ: number, rotationY: number) => void;
  dispose: () => void;
}
