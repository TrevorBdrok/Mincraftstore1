import type * as THREE from 'three';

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

export interface MinecraftActor {
  id: string;
  displayName: string;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  handSlot: THREE.Group;
  mouthMesh: THREE.Mesh;
  leftEyeBlink: THREE.Mesh;
  rightEyeBlink: THREE.Mesh;

  // Dynamic pose/state used by animation actions
  isSeated: boolean;
  holdingPropId: string | null;
  activeLookTarget: THREE.Vector3 | null;
  headYawOffset: number;
  headPitchOffset: number;
  headRollOffset: number;
  mouthOpenAmount: number;
  walkPhase: number;
  isMoving: boolean;

  // Helpers
  getEyeWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  getForwardWorldDirection: (out: THREE.Vector3) => THREE.Vector3;
  applySkinTexture: (tex: THREE.Texture, isLegacy64x32?: boolean) => void;
  resetPose: (spawnX: number, spawnY: number, spawnZ: number, rotationY: number) => void;
  dispose: () => void;
}
