import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMinecraftActor } from '../actors/createMinecraftActor';
import { loadSkinTextureFromFile } from '../actors/skinGenerator';
import type { MinecraftActor } from '../actors/types';
import { ANIMATIONS, type AnimationContext } from '../animations';
import { StoryCameraController, type CameraMode } from '../camera/cameraController';
import type { CompiledTimeline, TimelineSubtitle } from '../scenario-runner/types';
import { buildWorld } from '../world/buildWorld';
import { ROOM_01 } from '../world/maps/room01';
import { createBuiltInTexturePack } from '../world/texturePacks';
import type { RoomMapData, TexturePack, TimeOfDay, WorldBuildResult } from '../world/types';

export interface EngineSnapshot {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  activeSubtitle: TimelineSubtitle | null;
  activeCameraMode: CameraMode;
  activeSceneId: string;
  activeTimeOfDay: TimeOfDay;
  activeActionLabel: string | null;
}

export interface StoryPlayerEngineCallbacks {
  onSnapshot: (snapshot: EngineSnapshot) => void;
  onWorldWarnings: (warnings: string[]) => void;
  onContextError?: (message: string | null) => void;
}

const _tmpVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class StoryPlayerEngine {
  private container: HTMLElement;
  private callbacks: StoryPlayerEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private cameraCtrl: StoryCameraController;
  private world: WorldBuildResult;
  private currentPack: TexturePack;
  private currentMap: RoomMapData = ROOM_01;
  private actors = new Map<string, MinecraftActor>();
  private timeline: CompiledTimeline;

  private isPlaying = false;
  private currentTime = 0;
  private lastAppliedTimeOfDay: TimeOfDay = 'night';
  private lastFrameTimestamp = 0;
  private frameId = 0;
  private disposed = false;
  private lastSnapshotEmit = 0;
  private pendingSnapCamera = true;
  private resizeObserver: ResizeObserver;
  private envRenderTarget: THREE.WebGLRenderTarget;

  constructor(
    container: HTMLElement,
    initialTimeline: CompiledTimeline,
    callbacks: StoryPlayerEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.timeline = initialTimeline;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(320, container.clientWidth || 800);
    const height = Math.max(180, container.clientHeight || 450);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    // Handle WebGL context loss safely
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmremGenerator.dispose();

    this.currentPack = createBuiltInTexturePack('classic');
    this.world = buildWorld(this.currentMap, this.currentPack, this.scene, this.isSoftwareGl);
    this.callbacks.onWorldWarnings(this.world.warnings);

    this.cameraCtrl = new StoryCameraController(width / height, this.world.bounds);
    this.cameraCtrl.configureRoom(this.world.bounds, this.world.defaultWideCamera);

    this.ensureActors(initialTimeline.actorIds);
    this.evaluateTimeline(0, 0, true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.cameraCtrl.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.emitSnapshot(true);
    this.scheduleNextFrame();
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.isPlaying = false;
    this.callbacks.onContextError?.('Потерян контекст WebGL. Восстановление...');
  };

  private handleContextRestored = () => {
    this.callbacks.onContextError?.(null);
    this.renderer.render(this.scene, this.cameraCtrl.camera);
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(160, this.container.clientWidth);
    const height = Math.max(90, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.cameraCtrl.resize(width / height);
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public play(): void {
    if (this.currentTime >= this.timeline.duration) {
      this.currentTime = 0;
      this.pendingSnapCamera = true;
    }
    this.isPlaying = true;
    this.lastFrameTimestamp = performance.now();
    this.emitSnapshot(true);
  }

  public pause(): void {
    this.isPlaying = false;
    this.emitSnapshot(true);
  }

  public restart(): void {
    this.currentTime = 0;
    this.pendingSnapCamera = true;
    this.isPlaying = true;
    this.lastFrameTimestamp = performance.now();
    this.evaluateTimeline(0, 0, true);
    this.emitSnapshot(true);
  }

  public seek(timeSec: number): void {
    this.currentTime = THREE.MathUtils.clamp(timeSec, 0, this.timeline.duration);
    this.pendingSnapCamera = true;
    this.evaluateTimeline(this.currentTime, 0, true);
    this.emitSnapshot(true);
  }

  public setTimeline(timeline: CompiledTimeline, autoReset = true): void {
    this.timeline = timeline;
    this.ensureActors(timeline.actorIds);
    if (autoReset) {
      this.currentTime = 0;
      this.pendingSnapCamera = true;
    } else {
      this.currentTime = Math.min(this.currentTime, timeline.duration);
    }
    this.evaluateTimeline(this.currentTime, 0, true);
    this.emitSnapshot(true);
  }

  public setTexturePack(pack: TexturePack): void {
    const old = this.currentPack;
    this.currentPack = pack;
    this.world.applyTexturePack(pack);
    if (old !== pack) {
      old.dispose();
    }
  }

  public setMap(mapData: RoomMapData): void {
    this.currentMap = mapData;
    this.scene.remove(this.world.group);
    this.world.dispose();

    this.world = buildWorld(mapData, this.currentPack, this.scene, this.isSoftwareGl);
    this.cameraCtrl.configureRoom(this.world.bounds, this.world.defaultWideCamera);
    this.callbacks.onWorldWarnings(this.world.warnings);
    this.lastAppliedTimeOfDay = 'night';
    this.pendingSnapCamera = true;
    this.evaluateTimeline(this.currentTime, 0, true);
    this.emitSnapshot(true);
  }

  public async applySkinFile(file: File, actorId = 'mark'): Promise<void> {
    const { texture, isLegacy64x32 } = await loadSkinTextureFromFile(file);
    let actor = this.actors.get(actorId);
    if (!actor) {
      actor = this.actors.values().next().value;
    }
    if (actor) {
      actor.applySkinTexture(texture, isLegacy64x32);
    } else {
      texture.dispose();
    }
  }

  public setTimeOfDayOverride(timeOfDay: TimeOfDay): void {
    this.lastAppliedTimeOfDay = timeOfDay;
    this.world.updateTimeOfDay(timeOfDay);
    this.emitSnapshot(true);
  }

  private ensureActors(actorIds: string[]): void {
    const required = new Set(actorIds.length > 0 ? actorIds : ['mark']);

    for (const [id, actor] of this.actors.entries()) {
      if (!required.has(id)) {
        this.scene.remove(actor.root);
        actor.dispose();
        this.actors.delete(id);
      }
    }

    let index = 0;
    for (const id of required) {
      if (!this.actors.has(id)) {
        const displayName = id.charAt(0).toUpperCase() + id.slice(1);
        const actor = createMinecraftActor(id, displayName);
        this.scene.add(actor.root);
        this.actors.set(id, actor);
      }
      index++;
    }
    void index;
  }

  private resolveTarget = (target: unknown): THREE.Vector3 | null => {
    if (!target) return null;
    if (typeof target === 'string') {
      const actor = this.actors.get(target);
      if (actor) {
        return actor.getEyeWorldPosition(_tmpVec);
      }
      const prop = this.world.props.get(target);
      if (prop) {
        return prop.mesh.getWorldPosition(_tmpVec);
      }
      const anchor = this.world.anchors.get(target);
      if (anchor) {
        return _tmpVec.copy(anchor);
      }
      return null;
    }
    if (typeof target === 'object') {
      const obj = target as Record<string, unknown>;
      if (typeof obj.x === 'number' && typeof obj.y === 'number' && typeof obj.z === 'number') {
        return _tmpVec.set(obj.x, obj.y, obj.z);
      }
    }
    return null;
  };

  private resetWorldAndActors(): void {
    // Return any held props back to their original world positions
    for (const prop of this.world.props.values()) {
      if (prop.mesh.parent !== prop.homeParent) {
        prop.homeParent.add(prop.mesh);
      }
      prop.mesh.position.copy(prop.homePosition);
      prop.mesh.rotation.copy(prop.homeRotation);
      prop.mesh.scale.copy(prop.homeScale);
    }

    const sp = this.world.spawnPoint;
    let i = 0;
    for (const actor of this.actors.values()) {
      actor.resetPose(sp.x - i * 0.9, sp.y, sp.z - i * 0.35, sp.rotationY);
      i++;
    }
  }

  private getActiveScene(timeSec: number) {
    const scenes = this.timeline.scenes;
    if (scenes.length === 0) return null;
    for (const s of scenes) {
      if (timeSec >= s.startTime && timeSec <= s.endTime) {
        return s;
      }
    }
    return scenes[scenes.length - 1];
  }

  private evaluateTimeline(timeSec: number, dt: number, snapCamera: boolean): void {
    const activeScene = this.getActiveScene(timeSec);
    if (activeScene && activeScene.timeOfDay !== this.lastAppliedTimeOfDay) {
      this.lastAppliedTimeOfDay = activeScene.timeOfDay;
      this.world.updateTimeOfDay(activeScene.timeOfDay);
    }

    this.resetWorldAndActors();

    const ctx: AnimationContext = {
      elapsedTime: timeSec,
      props: this.world.props,
      resolveTarget: this.resolveTarget,
      chairTarget: this.world.chairTarget,
    };

    // Replay all started actions deterministically in chronological order
    for (const act of this.timeline.actions) {
      if (timeSec < act.startTime) break;
      const actor = this.actors.get(act.actor);
      const def = ANIMATIONS[act.action];
      if (!actor || !def) continue;

      const localTime = Math.min(Math.max(0, timeSec - act.startTime), act.duration);
      const progress = act.duration > 0 ? localTime / act.duration : 1;
      def.apply(actor, progress, localTime, act.duration, act.args, ctx);
    }

    // Apply subtle breathing/blink even when between explicit actions
    const idleDef = ANIMATIONS.idle;
    if (idleDef) {
      for (const actor of this.actors.values()) {
        const hasActiveAction = this.timeline.actions.some(
          (a) =>
            a.actor === actor.id &&
            timeSec >= a.startTime &&
            timeSec <= a.startTime + a.duration
        );
        if (!hasActiveAction) {
          idleDef.apply(actor, 0.5, timeSec, 2.0, undefined, ctx);
        }
      }
    }

    // Pick most recent camera cue started at or before timeSec
    let activeCue = this.timeline.cameraCues[0];
    for (const cue of this.timeline.cameraCues) {
      if (cue.startTime <= timeSec) {
        activeCue = cue;
      } else {
        break;
      }
    }
    if (activeCue) {
      this.cameraCtrl.setCommand(activeCue.command, false);
    }

    this.world.updateAtmosphere(performance.now() * 0.001);
    this.cameraCtrl.update(dt || 0.016, this.actors, this.resolveTarget, snapCamera);
  }

  private getActiveSubtitle(timeSec: number): TimelineSubtitle | null {
    for (let i = this.timeline.subtitles.length - 1; i >= 0; i--) {
      const sub = this.timeline.subtitles[i];
      if (timeSec >= sub.startTime && timeSec <= sub.endTime) {
        return sub;
      }
    }
    return null;
  }

  private getActiveActionLabel(timeSec: number): string | null {
    for (let i = this.timeline.actions.length - 1; i >= 0; i--) {
      const act = this.timeline.actions[i];
      if (timeSec >= act.startTime && timeSec <= act.startTime + act.duration) {
        return `${act.actor}: ${act.action}`;
      }
    }
    return null;
  }

  private emitSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastSnapshotEmit < 50) return;
    this.lastSnapshotEmit = now;

    const activeScene = this.getActiveScene(this.currentTime);
    this.callbacks.onSnapshot({
      currentTime: this.currentTime,
      duration: this.timeline.duration,
      isPlaying: this.isPlaying,
      activeSubtitle: this.getActiveSubtitle(this.currentTime),
      activeCameraMode: this.cameraCtrl.getActiveMode(),
      activeSceneId: activeScene?.id ?? 's1',
      activeTimeOfDay: this.lastAppliedTimeOfDay,
      activeActionLabel: this.getActiveActionLabel(this.currentTime),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = this.lastFrameTimestamp > 0 ? Math.min(0.1, (now - this.lastFrameTimestamp) / 1000) : 0.016;
    this.lastFrameTimestamp = now;

    if (this.isPlaying) {
      this.currentTime += dt;
      if (this.currentTime >= this.timeline.duration) {
        this.currentTime = this.timeline.duration;
        this.isPlaying = false;
        this.emitSnapshot(true);
      }
    }

    const snap = this.pendingSnapCamera;
    this.pendingSnapCamera = false;
    this.evaluateTimeline(this.currentTime, dt, snap);
    this.renderer.render(this.scene, this.cameraCtrl.camera);

    if (this.isPlaying) {
      this.emitSnapshot(false);
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    for (const actor of this.actors.values()) {
      actor.dispose();
    }
    this.actors.clear();

    this.world.dispose();
    this.currentPack.dispose();
    this.envRenderTarget.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
