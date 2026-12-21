import * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import type { RoomBounds } from '../world/types';

export type CameraMode = 'wide' | 'follow' | 'close_up' | 'static';

export interface CameraCommand {
  mode: CameraMode;
  actor?: string;
  x?: number;
  y?: number;
  z?: number;
  lookAt?: unknown;
  fov?: number;
}

const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _eyePos = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export class StoryCameraController {
  public readonly camera: THREE.PerspectiveCamera;
  private bounds: RoomBounds;
  private widePos = new THREE.Vector3(6.1, 2.55, 5.15);
  private wideLook = new THREE.Vector3(2.85, 1.15, 1.2);
  private currentLook = new THREE.Vector3(2.85, 1.15, 1.2);
  private activeCommand: CameraCommand = { mode: 'wide' };
  private desiredFov = 52;

  constructor(aspect: number, bounds: RoomBounds) {
    this.bounds = bounds;
    this.camera = new THREE.PerspectiveCamera(52, aspect, 0.1, 60);
    this.camera.position.copy(this.widePos);
    this.camera.lookAt(this.wideLook);
  }

  public configureRoom(
    bounds: RoomBounds,
    wideCamera: { position: { x: number; y: number; z: number }; lookAt: { x: number; y: number; z: number } }
  ): void {
    this.bounds = bounds;
    this.widePos.set(wideCamera.position.x, wideCamera.position.y, wideCamera.position.z);
    this.wideLook.set(wideCamera.lookAt.x, wideCamera.lookAt.y, wideCamera.lookAt.z);
  }

  public setCommand(cmd: CameraCommand, snap = false): void {
    this.activeCommand = cmd;
    if (snap) {
      this.computeTargets(null, () => null);
      this.camera.position.copy(_desiredPos);
      this.currentLook.copy(_desiredLook);
      this.camera.fov = this.desiredFov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLook);
    }
  }

  public getActiveMode(): CameraMode {
    return this.activeCommand.mode;
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public update(
    dt: number,
    actors: Map<string, MinecraftActor>,
    resolveTarget: (target: unknown) => THREE.Vector3 | null,
    snap = false
  ): void {
    const defaultActor =
      (this.activeCommand.actor && actors.get(this.activeCommand.actor)) ||
      actors.values().next().value ||
      null;

    this.computeTargets(defaultActor, resolveTarget);

    if (snap) {
      this.camera.position.copy(_desiredPos);
      this.currentLook.copy(_desiredLook);
      this.camera.fov = this.desiredFov;
      this.camera.updateProjectionMatrix();
    } else {
      const posLambda = this.activeCommand.mode === 'follow' ? 4.2 : 3.2;
      const lookLambda = 5.0;
      const clampedDt = Math.min(dt, 0.1);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _desiredPos.x, posLambda, clampedDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _desiredPos.y, posLambda, clampedDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _desiredPos.z, posLambda, clampedDt);

      this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, _desiredLook.x, lookLambda, clampedDt);
      this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, _desiredLook.y, lookLambda, clampedDt);
      this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, _desiredLook.z, lookLambda, clampedDt);

      const nextFov = THREE.MathUtils.damp(this.camera.fov, this.desiredFov, 3.8, clampedDt);
      if (Math.abs(nextFov - this.camera.fov) > 0.01) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    }

    this.camera.lookAt(this.currentLook);
  }

  private clampToRoom(v: THREE.Vector3): THREE.Vector3 {
    v.x = THREE.MathUtils.clamp(v.x, this.bounds.minX, this.bounds.maxX);
    v.y = THREE.MathUtils.clamp(v.y, this.bounds.minY, this.bounds.maxY);
    v.z = THREE.MathUtils.clamp(v.z, this.bounds.minZ, this.bounds.maxZ);
    return v;
  }

  private computeTargets(
    actor: MinecraftActor | null,
    resolveTarget: (target: unknown) => THREE.Vector3 | null
  ): void {
    const mode = this.activeCommand.mode;

    if (mode === 'static') {
      _desiredPos.set(
        this.activeCommand.x ?? this.widePos.x,
        this.activeCommand.y ?? this.widePos.y,
        this.activeCommand.z ?? this.widePos.z
      );
      const target = resolveTarget(this.activeCommand.lookAt);
      if (target) {
        _desiredLook.copy(target);
      } else {
        _desiredLook.copy(this.wideLook);
      }
      this.desiredFov = this.activeCommand.fov ?? 48;
      this.clampToRoom(_desiredPos);
      return;
    }

    if (mode === 'follow' && actor) {
      actor.getEyeWorldPosition(_eyePos);
      actor.getForwardWorldDirection(_forward);
      _right.crossVectors(_forward, _up).normalize();

      // Cinematic 3/4 trailing follow shot inside the room
      _desiredPos
        .copy(actor.root.position)
        .addScaledVector(_forward, -2.55)
        .addScaledVector(_right, 1.55);
      _desiredPos.y = _eyePos.y + 0.55;
      this.clampToRoom(_desiredPos);

      _desiredLook.copy(_eyePos).addScaledVector(_forward, 0.55);
      _desiredLook.y -= 0.12;
      this.desiredFov = 50;
      return;
    }

    if (mode === 'close_up' && actor) {
      actor.getEyeWorldPosition(_eyePos);
      actor.getForwardWorldDirection(_forward);
      _right.crossVectors(_forward, _up).normalize();

      // Intimate slightly-angled front close-up on character's face
      _desiredPos
        .copy(_eyePos)
        .addScaledVector(_forward, 1.38)
        .addScaledVector(_right, 0.56);
      _desiredPos.y = _eyePos.y + 0.08;
      // Keep inside room without clipping behind the window wall
      _desiredPos.x = THREE.MathUtils.clamp(_desiredPos.x, this.bounds.minX, this.bounds.maxX);
      _desiredPos.y = THREE.MathUtils.clamp(_desiredPos.y, this.bounds.minY, this.bounds.maxY);
      _desiredPos.z = THREE.MathUtils.clamp(_desiredPos.z, 0.36, this.bounds.maxZ);

      _desiredLook.copy(_eyePos);
      _desiredLook.y -= 0.04;
      this.desiredFov = 42;
      return;
    }

    // Default: wide establishing shot
    _desiredPos.copy(this.widePos);
    _desiredLook.copy(this.wideLook);
    this.desiredFov = 52;
  }
}
