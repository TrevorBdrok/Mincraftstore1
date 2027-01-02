import * as THREE from 'three';
import { createMinecraftActor } from '../actors/createMinecraftActor';
import { loadSkinDataFromUrl, type LoadedSkinData } from '../actors/skinGenerator';
import type { MinecraftActor } from '../actors/types';
import { ANIMATIONS, type AnimationContext } from '../animations';
import { DEFAULT_ACTING_GAIN } from '../animations/actingCurve';
import { StoryCameraController, type CameraCommand } from '../camera/cameraController';
import { resolveAutoDirectorCommand } from '../camera-director/autoDirector';
import { directionRulesStore } from '../camera-director/directionRulesStore';
import { frameIdPassAnalyzer, type IdPassResult } from '../camera-director/idPass';
import { applyMoodToLightSample, getMoodLightProfile } from '../camera-director/moodLighting';
import type { MomentMood } from '../camera-director/types';
import { cameraWeightsStore } from '../camera-director/weightsStore';
import { emoteLibraryStore } from '../emotes';
import { applyPropLightTint, buildDataItem, type BuiltItemHandle } from '../props/buildItem';
import { CHARACTER_SLOT_IDS, createEmptySlotsState } from '../props/gripTypes';
import { compileScenarioFromJson } from '../scenario-runner/compileScenario';
import type { CompiledTimeline, TimelineSubtitle } from '../scenario-runner/types';
import { createCanvas2D, type AnyCanvas, type AnyCtx2D } from '../utils/canvasCompat';
import { buildWorld } from '../world/buildWorld';
import { CubicParticleSystem, type CubicParticleEmitter } from '../world/cubicParticles';
import { ROOM_01 } from '../world/maps/room01';
import { BUILT_IN_MAPS } from '../world/maps/testMaps';
import { createBuiltInTexturePack, loadBundledFinlandPack } from '../world/texturePacks';
import type { RoomMapData, TexturePack, TimeOfDay, WorldBuildResult, WorldPropHandle } from '../world/types';
import { drawSubtitlesOnCanvas } from './videoRecorder';

const _tmpVec = new THREE.Vector3();

export interface HeadlessFrameTimings {
  evalMs: number;
  webglRenderMs: number;
  compositeMs: number;
}

export interface HeadlessRenderAssets {
  texturePack?: TexturePack;
  markSkin?: LoadedSkinData | null;
}

/**
 * Pure DOM-free & window-free 3D render core.
 * Runs identically inside a Web Worker (OffscreenCanvas) or main thread (HTMLCanvasElement fallback).
 * Reuses the exact world, actors, animations, lighting, cubic particles, camera director, ID-pass, and subtitles.
 */
export class HeadlessRenderCore {
  public readonly width: number;
  public readonly height: number;
  public readonly glCanvas: AnyCanvas;
  public readonly outputCanvas: AnyCanvas;

  private readonly outputCtx: AnyCtx2D;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly cameraCtrl: StoryCameraController;
  private readonly cubicParticles = new CubicParticleSystem();
  private readonly dynamicFxEmitters: CubicParticleEmitter[] = [];

  private texturePack: TexturePack;
  private ownsTexturePack = false;
  private markSkin: LoadedSkinData | null;
  private currentMap: RoomMapData;
  private world: WorldBuildResult;
  private actors = new Map<string, MinecraftActor>();
  private dataItems = new Map<string, BuiltItemHandle>();
  private timeline: CompiledTimeline;
  private lastAppliedSceneId: string | null = null;
  private lastAppliedTimeOfDay: TimeOfDay = 'night';
  private baseFogColor = new THREE.Color(0x050609);
  private moodFogScratch = new THREE.Color();
  private resolvedAutoCues = new Map<string, CameraCommand>();
  private lastLightShifts = new Map<string, { level: number; color?: string }>();
  private activeBlinkAlpha = 0;

  constructor(
    width: number,
    height: number,
    initialTimeline: CompiledTimeline,
    assets?: HeadlessRenderAssets
  ) {
    this.width = width;
    this.height = height;
    this.timeline = initialTimeline;
    this.markSkin = assets?.markSkin ?? null;

    this.glCanvas = createCanvas2D(width, height);
    this.outputCanvas = createCanvas2D(width, height);
    this.outputCtx = this.outputCanvas.getContext('2d') as AnyCtx2D;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.glCanvas as unknown as HTMLCanvasElement,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = false;
    this.renderer.setSize(width, height, false);

    this.scene = new THREE.Scene();
    if (assets?.texturePack) {
      this.texturePack = assets.texturePack;
      this.ownsTexturePack = false;
    } else {
      this.texturePack = createBuiltInTexturePack('classic');
      this.ownsTexturePack = true;
    }

    const startMapId = initialTimeline.scenes[0]?.map;
    this.currentMap = (startMapId && BUILT_IN_MAPS[startMapId]) || ROOM_01;
    this.world = buildWorld(this.currentMap, this.texturePack, this.scene, true);
    if (this.scene.fog instanceof THREE.Fog) {
      this.baseFogColor.copy(this.scene.fog.color);
    }

    this.cameraCtrl = new StoryCameraController(width / height, this.world.bounds);
    this.cameraCtrl.configureRoom(this.world.bounds, this.world.defaultWideCamera);
    this.scene.add(this.cubicParticles.group);

    this.ensureActors(initialTimeline.actorIds);
  }

  public static async loadSharedAssets(): Promise<HeadlessRenderAssets> {
    await Promise.allSettled([
      emoteLibraryStore.loadIndex(),
      directionRulesStore.load(),
    ]);
    let texturePack: TexturePack;
    try {
      texturePack = await loadBundledFinlandPack();
    } catch {
      texturePack = createBuiltInTexturePack('classic');
    }
    let markSkin: LoadedSkinData | null = null;
    try {
      markSkin = await loadSkinDataFromUrl('/skins/mark.png');
    } catch {
      markSkin = null;
    }
    return { texturePack, markSkin };
  }

  public loadTimelineFromJson(partJson: string): CompiledTimeline {
    const compiled = compileScenarioFromJson(partJson);
    this.setTimeline(compiled);
    return compiled;
  }

  public setTimeline(timeline: CompiledTimeline): void {
    const targetMapId = timeline.scenes[0]?.map;
    if (targetMapId && BUILT_IN_MAPS[targetMapId] && this.currentMap.id !== targetMapId) {
      this.setMap(BUILT_IN_MAPS[targetMapId]);
    }
    this.timeline = timeline;
    this.resolvedAutoCues.clear();
    this.lastAppliedSceneId = null;
    this.lastLightShifts.clear();
    this.disposeDynamicItemsForReset();
    this.ensureActors(timeline.actorIds);
    this.cameraCtrl.setControlMode('auto', this.getPrimaryActor());
  }

  private setMap(mapData: RoomMapData): void {
    this.disposeDynamicItemsForReset();
    this.world.dispose();
    this.scene.remove(this.world.group);
    this.currentMap = mapData;
    this.world = buildWorld(mapData, this.texturePack, this.scene, true);
    if (this.scene.fog instanceof THREE.Fog) {
      this.baseFogColor.copy(this.scene.fog.color);
    }
    this.cameraCtrl.configureRoom(this.world.bounds, this.world.defaultWideCamera);
    this.lastLightShifts.clear();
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
    for (const id of required) {
      if (!this.actors.has(id)) {
        const displayName = id.charAt(0).toUpperCase() + id.slice(1);
        const actor = createMinecraftActor(id, displayName);
        if (this.markSkin && id === 'mark') {
          actor.applySkinSource(
            this.markSkin.canvas as unknown as HTMLCanvasElement,
            this.markSkin.width,
            this.markSkin.height,
            this.markSkin.isLegacy64x32,
            this.markSkin.detectedArmModel
          );
        }
        this.scene.add(actor.root);
        this.actors.set(id, actor);
      }
    }
  }

  private getPrimaryActor(): MinecraftActor | null {
    return this.actors.get('mark') ?? this.actors.values().next().value ?? null;
  }

  private disposeDynamicItemsForReset(): void {
    for (const [id, built] of this.dataItems.entries()) {
      built.group.removeFromParent();
      built.dispose();
      this.world.props.delete(id);
    }
    this.dataItems.clear();
  }

  private disposeUnusedDataItems(): void {
    for (const [id, built] of this.dataItems.entries()) {
      if (this.timeline.initialSurfaces && id in this.timeline.initialSurfaces) continue;
      let used = false;
      for (const actor of this.actors.values()) {
        if (actor.placedProps.has(id)) {
          used = true;
          break;
        }
        for (const slotId of CHARACTER_SLOT_IDS) {
          if (actor.slotState[slotId]?.itemId === id) {
            used = true;
            break;
          }
        }
        if (used) break;
      }
      if (!used) {
        built.group.removeFromParent();
        built.dispose();
        this.world.props.delete(id);
        this.dataItems.delete(id);
      }
    }
  }

  private ensureItemProp = (itemId: string): WorldPropHandle | null => {
    const existingProp = this.world.props.get(itemId);
    if (existingProp) return existingProp;
    const built = buildDataItem(itemId);
    if (!built) return null;
    this.dataItems.set(itemId, built);
    this.world.group.add(built.group);
    built.group.visible = false;
    const handle: WorldPropHandle = {
      id: itemId,
      type: itemId,
      mesh: built.group,
      homeParent: this.world.group,
      homePosition: new THREE.Vector3(3.2, 0.9, 0.95),
      homeRotation: new THREE.Euler(),
      homeScale: new THREE.Vector3(1, 1, 1),
    };
    this.world.props.set(itemId, handle);
    return handle;
  };

  private setBreadBites = (itemId: string, bites: number): void => {
    this.dataItems.get(itemId)?.setBitesConsumed(bites);
  };

  private setItemStackCount = (itemId: string, count: number): void => {
    this.dataItems.get(itemId)?.setStackCount(count);
  };

  private resolveTarget = (target: unknown): THREE.Vector3 | null => {
    if (!target) return null;
    if (typeof target === 'string') {
      const actor = this.actors.get(target);
      if (actor) return actor.getEyeWorldPosition(_tmpVec);
      const prop = this.world.props.get(target);
      if (prop) return prop.mesh.getWorldPosition(_tmpVec);
      const anchor = this.world.anchors.get(target);
      if (anchor) return _tmpVec.copy(anchor);
      return null;
    }
    if (Array.isArray(target) && target.length >= 3) {
      const [x, y, z] = target;
      if (typeof x === 'number' && typeof y === 'number' && typeof z === 'number') {
        return _tmpVec.set(x, y, z);
      }
    }
    if (typeof target === 'object') {
      const obj = target as Record<string, unknown>;
      if (typeof obj.x === 'number' && typeof obj.y === 'number' && typeof obj.z === 'number') {
        return _tmpVec.set(obj.x, obj.y, obj.z);
      }
    }
    return null;
  };

  private getActiveScene(timeSec: number) {
    const scenes = this.timeline.scenes;
    if (scenes.length === 0) return null;
    for (const s of scenes) {
      if (timeSec >= s.startTime && timeSec <= s.endTime) return s;
    }
    return scenes[scenes.length - 1];
  }

  private getActiveSubtitle(timeSec: number): TimelineSubtitle | null {
    for (const sub of this.timeline.subtitles) {
      if (timeSec >= sub.startTime && timeSec <= sub.endTime) return sub;
    }
    return null;
  }

  private resetWorldAndActors(): void {
    for (const prop of this.world.props.values()) {
      prop.homeParent.add(prop.mesh);
      prop.mesh.position.copy(prop.homePosition);
      prop.mesh.rotation.copy(prop.homeRotation);
      prop.mesh.scale.copy(prop.homeScale);
      prop.mesh.visible = !this.dataItems.has(prop.id);
    }
    for (const built of this.dataItems.values()) {
      built.setBitesConsumed(0);
      built.setStackCount(1);
    }
    let idx = 0;
    for (const actor of this.actors.values()) {
      const sx = this.world.spawnPoint.x + (idx === 0 ? 0 : idx * 1.1);
      const sy = this.world.spawnPoint.y;
      const sz = this.world.spawnPoint.z;
      actor.resetPose(sx, sy, sz, this.world.spawnPoint.rotationY);
      actor.setExpression('neutral', false);
      idx++;
    }
    this.world.setDoorState('door', 0);
    this.world.setDoorState('door_east', 0);
    this.activeBlinkAlpha = 0;
  }

  private updateCubicParticlesForTime(timeSec: number): void {
    const emitters: CubicParticleEmitter[] = [...this.dynamicFxEmitters];
    const mug = this.world.props.get('mug');
    if (mug && mug.mesh.visible) {
      const mp = mug.mesh.getWorldPosition(_tmpVec);
      emitters.push({
        id: 'ambient_mug_steam',
        kind: 'steam',
        origin: [mp.x, mp.y + 0.22, mp.z],
        startTime: 0,
        endTime: Math.max(0.5, this.timeline.duration),
        intensity: 0.9,
      });
    }
    if (this.timeline.fxEvents) {
      for (const fx of this.timeline.fxEvents) {
        let origin: [number, number, number] | null = null;
        if (Array.isArray(fx.target) && fx.target.length >= 3) {
          origin = [fx.target[0], fx.target[1], fx.target[2]];
        } else if (typeof fx.target === 'string') {
          const tgt = this.resolveTarget(fx.target);
          if (tgt) origin = [tgt.x, tgt.y, tgt.z];
        }
        if (!origin && fx.actor) {
          const actor = this.actors.get(fx.actor);
          if (actor) {
            origin = [actor.root.position.x, actor.root.position.y + 0.4, actor.root.position.z];
          }
        }
        if (origin) {
          emitters.push({
            id: `fx_${fx.stepIndex}_${fx.kind}_${fx.startTime.toFixed(2)}`,
            kind: fx.kind,
            origin,
            startTime: fx.startTime,
            endTime: fx.endTime,
            intensity: fx.intensity,
          });
        }
      }
    }
    this.cubicParticles.update(timeSec, emitters);
  }

  public evaluateTimeline(timeSec: number, dt: number, snapCamera: boolean): void {
    const activeScene = this.getActiveScene(timeSec);
    if (activeScene && this.lastAppliedSceneId !== null && activeScene.id !== this.lastAppliedSceneId) {
      this.disposeDynamicItemsForReset();
    }
    if (activeScene) this.lastAppliedSceneId = activeScene.id;

    if (activeScene && activeScene.timeOfDay !== this.lastAppliedTimeOfDay) {
      this.lastAppliedTimeOfDay = activeScene.timeOfDay;
      this.world.updateTimeOfDay(activeScene.timeOfDay);
      if (this.scene.fog instanceof THREE.Fog) {
        this.baseFogColor.copy(this.scene.fog.color);
      }
    }

    this.resetWorldAndActors();
    this.dynamicFxEmitters.length = 0;

    const ctx: AnimationContext = {
      elapsedTime: timeSec,
      props: this.world.props,
      resolveTarget: this.resolveTarget,
      chairTarget: this.world.chairTarget,
      seats: this.world.seats,
      colliders: this.world.colliders,
      bounds: this.world.bounds,
      walkableSurfaceY: this.currentMap.walkableSurfaceY,
      ensureItemProp: this.ensureItemProp,
      setBreadBites: this.setBreadBites,
      setItemStackCount: this.setItemStackCount,
      setDoorState: (doorId, openAmount) => this.world.setDoorState(doorId, openAmount),
      setLightShift: (targetId, x, y, z, level, color) => {
        const prev = this.lastLightShifts.get(targetId);
        if (prev && Math.abs(prev.level - level) < 0.12 && prev.color === color) return;
        this.lastLightShifts.set(targetId, { level, color });
        this.world.setBlockLightLevel(x, y, z, level, color);
      },
      actingGain: this.timeline.actingGain ?? DEFAULT_ACTING_GAIN,
      triggerFx: (kind, x, y, z) => {
        this.dynamicFxEmitters.push({
          id: `dyn_${kind}_${x.toFixed(1)}_${z.toFixed(1)}`,
          kind,
          origin: [x, y, z],
          startTime: Math.max(0, timeSec - 0.1),
          endTime: timeSec + 0.6,
        });
      },
    };

    for (const act of this.timeline.actions) {
      if (timeSec < act.startTime) break;
      const actor = this.actors.get(act.actor);
      const def = ANIMATIONS[act.action];
      if (!actor || !def) continue;
      const localTime = Math.min(Math.max(0, timeSec - act.startTime), act.duration);
      const progress = act.duration > 0 ? localTime / act.duration : 1;
      const actionCtx = typeof act.actingGain === 'number' ? { ...ctx, actingGain: act.actingGain } : ctx;
      def.apply(actor, progress, localTime, act.duration, act.args, actionCtx);
    }

    const initialSurfaces = this.timeline.initialSurfaces;
    if (initialSurfaces) {
      for (const [itemId, surfaceName] of Object.entries(initialSurfaces)) {
        if (itemId === 'mug' && this.world.props.has('mug')) continue;
        let heldOrPlaced = false;
        for (const actor of this.actors.values()) {
          if (actor.placedProps.has(itemId)) {
            heldOrPlaced = true;
            break;
          }
          for (const slotId of CHARACTER_SLOT_IDS) {
            if (actor.slotState[slotId]?.itemId === itemId) {
              heldOrPlaced = true;
              break;
            }
          }
          if (heldOrPlaced) break;
        }
        if (heldOrPlaced) continue;
        const prop = this.ensureItemProp(itemId);
        if (prop) {
          prop.homeParent.add(prop.mesh);
          prop.mesh.visible = true;
          if (surfaceName === 'desk') {
            prop.mesh.position.set(4.05, 0.9, 2.15);
            prop.mesh.rotation.set(0, 0.25, 0);
          }
        }
      }
    }
    this.disposeUnusedDataItems();

    let activeCue = this.timeline.cameraCues[0];
    for (const cue of this.timeline.cameraCues) {
      if (cue.startTime <= timeSec) activeCue = cue;
      else break;
    }

    const activeActionsNow = this.timeline.actions.filter(
      (a) => timeSec >= a.startTime - 0.01 && timeSec <= a.startTime + Math.max(0.1, a.duration) + 0.01
    );
    const activeMood: MomentMood =
      activeCue?.mood ??
      activeCue?.command.mood ??
      activeActionsNow.find((a) => a.mood)?.mood ??
      'calm';
    const moodProfile = getMoodLightProfile(activeMood);

    const idleDef = ANIMATIONS.idle;
    const hashSeed = (id: string) => {
      let h = 0;
      for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997;
      return h;
    };

    for (const actor of this.actors.values()) {
      const seed = hashSeed(actor.id);
      const actorActions = activeActionsNow.filter((a) => a.actor === actor.id);
      const hasActiveMove = actorActions.some(
        (a) =>
          a.action !== 'expression' &&
          a.action !== 'sound_cue' &&
          a.action !== 'door' &&
          a.action !== 'light_shift' &&
          timeSec >= a.startTime &&
          timeSec <= a.startTime + a.duration
      );
      const isLocomotingOrFullEmote = actorActions.some((a) =>
        ['walk', 'run', 'sleep', 'lie', 'emote', 'collapse', 'jump'].includes(a.action)
      );
      const isSleepingOrLying = actorActions.some((a) => ['sleep', 'lie', 'collapse'].includes(a.action));

      if (!hasActiveMove && idleDef) {
        idleDef.apply(actor, 0.5, timeSec, 2.0, undefined, ctx);
      } else if (!isLocomotingOrFullEmote) {
        const breath = Math.sin(timeSec * 2.1 + seed * 0.13);
        actor.bodyPivot.position.y += breath * 0.0055;
        actor.headPivot.rotation.x += breath * 0.01;
      }

      if (isSleepingOrLying || actor.activeExpression === 'sleepy') {
        actor.setBlinkClosed?.(false);
      } else {
        const period = 3.6 + (seed % 7) * 0.27;
        const phase = (timeSec + (seed % 19) * 0.31) % period;
        actor.setBlinkClosed?.(phase >= period - 0.13);
      }
    }

    this.world.updateAtmosphere(timeSec);
    if (this.scene.fog instanceof THREE.Fog) {
      this.moodFogScratch.setHex(moodProfile.fogHex);
      this.scene.fog.color.copy(this.baseFogColor).lerp(this.moodFogScratch, moodProfile.fogMix);
    }

    let maxBlink = 0;
    for (const actor of this.actors.values()) {
      const rawS = this.world.sampleLightAt(actor.root.position.x, actor.root.position.y + 1.0, actor.root.position.z);
      const s = applyMoodToLightSample(rawS, activeMood);
      actor.setLightTint(s.r, s.g, s.b);
      if (actor.blinkAlpha > maxBlink) maxBlink = actor.blinkAlpha;

      for (const slotId of CHARACTER_SLOT_IDS) {
        const entry = actor.slotState[slotId];
        if (!entry) continue;
        const built = this.dataItems.get(entry.itemId);
        if (built) built.setLightTint(s.r, s.g, s.b);
        else {
          const prop = this.world.props.get(entry.itemId);
          if (prop) applyPropLightTint(prop.mesh, s.r, s.g, s.b);
        }
      }
    }

    const worldMug = this.world.props.get('mug');
    if (worldMug && worldMug.mesh.parent === this.world.group) {
      const rawMs = this.world.sampleLightAt(
        worldMug.mesh.position.x,
        worldMug.mesh.position.y + 0.1,
        worldMug.mesh.position.z
      );
      const ms = applyMoodToLightSample(rawMs, activeMood);
      applyPropLightTint(worldMug.mesh, ms.r, ms.g, ms.b);
    }

    this.updateCubicParticlesForTime(timeSec);
    this.activeBlinkAlpha = maxBlink;

    if (activeCue) {
      let effectiveCmd = activeCue.command;
      if (effectiveCmd.mode === 'auto') {
        const cacheKey = `${activeCue.stepIndex}_${activeCue.startTime.toFixed(2)}`;
        const cached = this.resolvedAutoCues.get(cacheKey);
        if (cached) {
          effectiveCmd = cached;
        } else {
          effectiveCmd = resolveAutoDirectorCommand(
            effectiveCmd,
            {
              actors: this.actors,
              props: this.world.props,
              colliders: this.world.colliders,
              bounds: this.world.bounds,
              weights: cameraWeightsStore.get(),
            },
            this.cameraCtrl.camera.aspect || 16 / 9
          );
          this.resolvedAutoCues.set(cacheKey, effectiveCmd);
        }
      }
      this.cameraCtrl.setCommand(effectiveCmd, snapCamera);
      this.cameraCtrl.update(
        dt || 0.016,
        this.actors,
        this.resolveTarget,
        snapCamera,
        Math.max(0, timeSec - activeCue.startTime)
      );
    }
  }

  /**
   * Renders one exact deterministic frame into `outputCanvas` (WebGL + blink fade + subtitles).
   * Returns per-stage timings so benchmarks pinpoint CPU/GPU/composite bottlenecks.
   */
  public renderFrame(timeSec: number, dt: number, snapCamera: boolean): HeadlessFrameTimings {
    const t0 = performance.now();
    this.evaluateTimeline(timeSec, dt, snapCamera);
    const t1 = performance.now();
    this.renderer.render(this.scene, this.cameraCtrl.camera);
    const t2 = performance.now();

    const ctx = this.outputCtx;
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.drawImage(this.glCanvas as unknown as CanvasImageSource, 0, 0, this.width, this.height);

    if (this.activeBlinkAlpha > 0.01) {
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.92, this.activeBlinkAlpha)})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    drawSubtitlesOnCanvas(ctx, this.width, this.height, this.getActiveSubtitle(timeSec));
    const t3 = performance.now();

    return {
      evalMs: t1 - t0,
      webglRenderMs: t2 - t1,
      compositeMs: t3 - t2,
    };
  }

  /** Optional DOM-free ID-pass analysis inside the worker core. */
  public analyzeIdPass(importantIds: string[]): IdPassResult {
    return frameIdPassAnalyzer.analyze(
      this.renderer,
      this.scene,
      this.cameraCtrl.camera,
      this.actors,
      this.world.props,
      importantIds,
      this.currentMap.hasOpenSky !== false
    );
  }

  public dispose(): void {
    this.disposeDynamicItemsForReset();
    for (const actor of this.actors.values()) {
      this.scene.remove(actor.root);
      actor.dispose();
    }
    this.actors.clear();
    this.cubicParticles.dispose();
    this.world.dispose();
    if (this.ownsTexturePack) {
      this.texturePack.dispose();
    }
    this.renderer.dispose();
  }
}
