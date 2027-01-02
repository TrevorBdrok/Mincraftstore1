import * as THREE from 'three';
import { createMinecraftActor } from '../actors/createMinecraftActor';
import { loadSkinDataFromFile, loadSkinDataFromUrl } from '../actors/skinGenerator';
import {
  getActorColor,
  type ActorSummary,
  type ManualActorCommand,
  type ManualInteractionMode,
  type RecordedManualStep,
} from '../actors/actorControlTypes';
import type { FaceExpression, MinecraftActor, SkinArmModel } from '../actors/types';
import type { AnyCanvas } from '../utils/canvasCompat';
import { ANIMATIONS, type AnimationContext } from '../animations';
import {
  StoryCameraController,
  type CameraCommand,
  type CameraControlState,
  type CameraMode,
  type ControlCameraMode,
  type SideReference,
  type SideViewPreset,
} from '../camera/cameraController';
import { resolveAutoDirectorCommand } from '../camera-director/autoDirector';
import {
  buildAxisSideSign,
  evaluateCameraPose,
  gradeForScore,
  inferShotFromContext,
} from '../camera-director/metrics';
import { drawCameraDirectorOverlay } from '../camera-director/overlay';
import { searchBestCameras } from '../camera-director/search';
import type {
  CameraFrameEvaluation,
  CameraOverlayOptions,
  CameraShotReportEntry,
  MomentMood,
  PreviousShotState,
  ShotSizePreset,
  StoryCameraReport,
} from '../camera-director/types';
import { cameraWeightsStore } from '../camera-director/weightsStore';
import { evaluateDirectionForFrame } from '../camera-director/directionEval';
import { directionRulesStore } from '../camera-director/directionRulesStore';
import { applyMoodToLightSample, getMoodLightProfile } from '../camera-director/moodLighting';
import {
  buildDirectorReviewFromCameraReport,
  runDirectorAutoFixLoop,
  type DirectorAutoFixResult,
  type DirectorReviewResult,
} from '../camera-director/directorReview';
import {
  captureBodySampleFrame,
  evaluateBodyDiagnostics,
  type BodyDiagnosticsBundle,
  type BodySampleFrame,
} from '../camera-director/bodyDiagnostics';
import { frameIdPassAnalyzer } from '../camera-director/idPass';
import type { ReferenceFrameEntry, ReferenceLabel, ReferenceReason } from '../camera-director/referencesStore';
import { passportStore } from '../rooms/passportStore';
import type { ScenePassport } from '../rooms/types';
import {
  auditSceneProps,
  snapFloatingPropsToMounts,
  type ScenePropAuditReport,
} from '../catalog/scenePropAudit';
import { compileScenarioFromJson } from '../scenario-runner/compileScenario';
import type { ScenarioData } from '../scenario-runner/types';
import {
  SelfCheckMonitor,
  type SelfCheckReport,
  type SelfCheckState,
} from '../diagnostics/selfCheck';
import { applyGripProfileToActor, enforceSingleMeshInSlot, syncPrimaryHeldPointer } from '../animations/pickUp';
import { applyPropLightTint, buildDataItem, type BuiltItemHandle } from '../props/buildItem';
import { gripStore } from '../props/gripStore';
import {
  CHARACTER_SLOT_IDS,
  createEmptySlotsState,
  type CharacterSlotsState,
  type GripProfile,
} from '../props/gripTypes';
import {
  OFFLINE_HEIGHT,
  OFFLINE_WIDTH,
  QUALITY_PRESETS,
  recordPartOffline,
  recordPartsCombinedToZip,
  triggerBlobDownload,
  type OfflinePartSpec,
  type OfflineRecordResult,
  type OfflineRenderProgress,
  type OfflineZipResult,
  type VideoQuality,
} from '../recorder/offlineRecorder';
import { CubicParticleSystem, type CubicParticleEmitter } from '../world/cubicParticles';
import { DEFAULT_ACTING_GAIN } from '../animations/actingCurve';
import {
  exportDiagnosticPartsZip,
  type DiagnosticPartExportSpec,
  type DiagnosticPartsZipResult,
} from '../recorder/partsExport';
import {
  createVideoRecorder,
  drawSubtitlesOnCanvas,
  type RecordedVideoResult,
  type VideoRecorderController,
} from '../recorder/videoRecorder';
import { emoteLibraryStore } from '../emotes';
import type { CompiledTimeline, TimelineSubtitle } from '../scenario-runner/types';
import { buildWorld } from '../world/buildWorld';
import { ROOM_01 } from '../world/maps/room01';
import { SHOWCASE_RACK_SPOTS } from '../world/maps/showcaseMap';
import { BUILT_IN_MAPS } from '../world/maps/testMaps';
import { createBuiltInTexturePack, loadBundledFinlandPack } from '../world/texturePacks';
import type {
  RoomMapData,
  TexturePack,
  TimeOfDay,
  WorldBuildResult,
  WorldPropHandle,
} from '../world/types';

export const BUNDLED_MARK_SKIN_URL = '/assets/aistudio/steve_0e3dbe8a.png';

export interface EngineSnapshot {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  activeSubtitle: TimelineSubtitle | null;
  activeCameraMode: CameraMode;
  cameraControl: CameraControlState;
  showFloorGrid: boolean;
  showActorOutline: boolean;
  activeSceneId: string;
  activeTimeOfDay: TimeOfDay;
  activeActionLabel: string | null;
  activeExpression: string;
  isRecording: boolean;
  recordingElapsedSec: number;
  actorSlots: CharacterSlotsState;
  slotWarnings: string[];
  sceneItems: Array<{ itemId: string; location: string; visible: boolean }>;
  showGripMarker: boolean;
  lightStats: {
    sourceCount: number;
    maxBlockLight: number;
    maxSkyLight: number;
    activeFlickers: number;
  };
  cameraOverlay: CameraOverlayOptions;
  liveCameraEval: CameraFrameEvaluation | null;
}

export interface StoryPlayerEngineCallbacks {
  onSnapshot: (snapshot: EngineSnapshot) => void;
  onWorldWarnings: (warnings: string[]) => void;
  onSelfCheckUpdate: (state: SelfCheckState) => void;
  onArmModelDetected?: (model: SkinArmModel) => void;
  onMapChanged?: (mapName: string) => void;
  onRecordingFinished?: (result: RecordedVideoResult) => void;
  onContextError?: (message: string | null) => void;
  onGripEditorOffsetDrag?: (nextOffset: [number, number, number]) => void;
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
  private displayCanvas: HTMLCanvasElement;
  private displayCtx: CanvasRenderingContext2D;
  private recorder: VideoRecorderController;
  private scene: THREE.Scene;
  private cameraCtrl: StoryCameraController;
  private world: WorldBuildResult;
  private currentPack: TexturePack;
  private currentMap: RoomMapData = ROOM_01;
  private actors = new Map<string, MinecraftActor>();
  private dataItems = new Map<string, BuiltItemHandle>();
  private timeline: CompiledTimeline;
  private selfCheck = new SelfCheckMonitor();

  private isPlaying = false;
  private currentTime = 0;
  private lastAppliedTimeOfDay: TimeOfDay = 'night';
  private lastAppliedSceneId: string | null = null;
  private lastFrameTimestamp = 0;
  private frameId = 0;
  private disposed = false;
  private lastSnapshotEmit = 0;
  private lastCheckEmit = 0;
  private pendingSnapCamera = true;
  private resizeObserver: ResizeObserver;
  private activeBlinkAlpha = 0;
  private floorGrid: THREE.GridHelper | null = null;
  private actorOutline: THREE.Box3Helper | null = null;
  private actorOutlineBox = new THREE.Box3();
  private showFloorGrid = false;
  private showActorOutline = false;
  private pressedKeys = new Set<string>();
  private dragState: { button: number; lastX: number; lastY: number; shift?: boolean } | null = null;
  private preRecordControlMode: ControlCameraMode | null = null;
  private gripEditorActive = false;
  private gripEditorItemId = 'sword';
  private gripEditorProfile: GripProfile | null = null;
  private gripEditorStackCount = 1;
  private showGripMarker = false;
  private itemAnchorMarker: THREE.Mesh | null = null;
  private unsubscribeGripStore: (() => void) | null = null;
  private skinDataCache: {
    canvas: AnyCanvas;
    width: number;
    height: number;
    isLegacy64x32: boolean;
    detectedArmModel: SkinArmModel;
  } | null = null;
  private selectedActorId: string | null = null;
  private manualMode: ManualInteractionMode = 'none';
  private manualActors = new Map<
    string,
    {
      pos?: [number, number, number];
      rotY?: number;
      walk?: { from: [number, number, number]; to: [number, number, number]; t: number; dur: number };
      turn?: { from: number; to: number; t: number; dur: number };
      jump?: { t: number; dur: number };
      posture?: 'stand' | 'sit';
      expression?: FaceExpression;
      emote?: { id: string; mirror: boolean; speed: number; t: number; dur: number };
      lookTarget?: string | [number, number, number];
      heldItemId?: string | null;
      heldHand?: 'right' | 'left' | 'both' | null;
    }
  >();
  private manualRecordingActive = false;
  private manualRecordStartMs = 0;
  private recordedManualSteps: RecordedManualStep[] = [];
  private raycaster = new THREE.Raycaster();
  private skinThumbCache = new Map<string, string>();
  private lastLightShifts = new Map<string, { level: number; color?: string }>();
  private cameraOverlayOptions: CameraOverlayOptions = {
    enabled: false,
    showBoxes: true,
    showThirds: true,
    showSymmetry: true,
    showMetrics: true,
  };
  private liveCameraEval: CameraFrameEvaluation | null = null;
  private lastCameraEvalEmit = 0;
  private resolvedAutoCues = new Map<string, CameraCommand>();
  private activeCameraEvalFocus: { focus: string[]; mood: MomentMood; shot?: ShotSizePreset } = {
    focus: ['mark'],
    mood: 'calm',
    shot: undefined,
  };
  private baseFogColor = new THREE.Color(0x050609);
  private moodFogScratch = new THREE.Color();
  private offlineRecordingActive = false;
  private cubicParticles = new CubicParticleSystem();
  private dynamicFxEmitters: CubicParticleEmitter[] = [];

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

    // Offscreen WebGL canvas — composited onto the single visible 2D displayCanvas with burned-in subtitles!
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // Authentic Minecraft color accuracy
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    // Strictly NO real-time shadows (Minecraft flood-fill vertex lighting + AO only!)
    this.renderer.shadowMap.enabled = false;
    this.renderer.setSize(width, height, false);

    // Single visible output canvas inside viewport (draws 3D + sit/stand blink + subtitles)
    this.displayCanvas = document.createElement('canvas');
    this.displayCanvas.width = width;
    this.displayCanvas.height = height;
    this.displayCanvas.style.width = '100%';
    this.displayCanvas.style.height = '100%';
    this.displayCanvas.style.display = 'block';
    this.displayCtx = this.displayCanvas.getContext('2d')!;
    container.appendChild(this.displayCanvas);

    this.recorder = createVideoRecorder({
      sourceCanvas: this.renderer.domElement,
      width: 1920,
      height: 1080,
      fps: 30,
      filenamePrefix: 'minecraft-story',
    });

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.scene = new THREE.Scene();
    this.currentPack = createBuiltInTexturePack('classic');
    this.world = buildWorld(this.currentMap, this.currentPack, this.scene, this.isSoftwareGl);
    if (this.scene.fog instanceof THREE.Fog) {
      this.baseFogColor.copy(this.scene.fog.color);
    }
    this.callbacks.onWorldWarnings(this.world.warnings);

    this.cameraCtrl = new StoryCameraController(width / height, this.world.bounds);
    this.cameraCtrl.configureRoom(this.world.bounds, this.world.defaultWideCamera);

    this.ensureActors(initialTimeline.actorIds);
    this.rebuildFloorGrid();
    this.actorOutlineBox.setFromCenterAndSize(
      new THREE.Vector3(0, 0.9, 0),
      new THREE.Vector3(0.6, 1.8, 0.6)
    );
    this.actorOutline = new THREE.Box3Helper(this.actorOutlineBox, 0xfbbf24);
    this.actorOutline.visible = this.showActorOutline;
    this.scene.add(this.actorOutline);
    this.scene.add(this.cubicParticles.group);

    this.displayCanvas.addEventListener('pointerdown', this.handlePointerDown);
    this.displayCanvas.addEventListener('wheel', this.handleWheel, { passive: false });
    this.displayCanvas.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);

    this.selfCheck.reset(initialTimeline.warnings);
    this.evaluateTimeline(0, 0, true);
    this.renderFrameToCanvases();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Subscribe to live grip updates (e.g. from grips.json import or editor sliders)
    this.unsubscribeGripStore = gripStore.subscribe(() => {
      if (this.disposed) return;
      if (this.gripEditorActive && this.gripEditorProfile) {
        this.applyGripEditorState();
      } else {
        this.evaluateTimeline(this.currentTime, 0, true);
        this.renderFrameToCanvases();
      }
      this.emitSnapshot(true);
    });

    void this.loadInitialBundledAssets();

    this.emitSnapshot(true);
    this.callbacks.onSelfCheckUpdate(this.selfCheck.getState());
    this.scheduleNextFrame();
  }

  private async loadInitialBundledAssets(): Promise<void> {
    try {
      const finlandPack = await loadBundledFinlandPack();
      if (!this.disposed) {
        this.setTexturePack(finlandPack);
      } else {
        finlandPack.dispose();
      }
    } catch {
      // Fallback procedural pack already active
    }

    try {
      const skinData = await loadSkinDataFromUrl(BUNDLED_MARK_SKIN_URL);
      if (!this.disposed) {
        this.skinDataCache = skinData;
        const mark = this.actors.get('mark') ?? this.actors.values().next().value;
        if (mark) {
          mark.applySkinSource(
            skinData.canvas,
            skinData.width,
            skinData.height,
            skinData.isLegacy64x32,
            skinData.detectedArmModel
          );
          this.callbacks.onArmModelDetected?.(skinData.detectedArmModel);
        }
      }
    } catch {
      // Procedural skin already active
    }

    await gripStore.loadFromPublicGripsJson();
    await cameraWeightsStore.load();
    await emoteLibraryStore.loadIndex();
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.isPlaying = false;
    this.callbacks.onContextError?.('Потерян контекст WebGL. Восстановление...');
  };

  private handleContextRestored = () => {
    this.callbacks.onContextError?.(null);
    this.renderFrameToCanvases();
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(160, this.container.clientWidth);
    const height = Math.max(90, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.displayCanvas.width = width;
    this.displayCanvas.height = height;
    this.cameraCtrl.resize(width / height);
    this.renderFrameToCanvases();
  }

  public getCanvas(): HTMLCanvasElement {
    return this.displayCanvas;
  }

  public getAudioInputNode(): MediaStreamAudioDestinationNode | null {
    return this.recorder.getAudioInputNode();
  }

  public isRecordingSupported(): boolean {
    return this.recorder.isSupported;
  }

  public clearLastRecording(): void {
    this.recorder.clearLastRecording();
  }

  public startRecording(): { ok: boolean; error?: string } {
    if (!this.recorder.isSupported) {
      return { ok: false, error: 'Браузер не поддерживает запись WebM (MediaRecorder.captureStream).' };
    }
    this.preRecordControlMode = this.cameraCtrl.getControlState().controlMode;
    this.pressedKeys.clear();
    this.dragState = null;
    this.cameraCtrl.setControlMode('auto', this.getPrimaryActor());
    this.currentTime = 0;
    this.pendingSnapCamera = true;
    this.selfCheck.reset(this.timeline.warnings);
    this.evaluateTimeline(0, 0, true);
    const res = this.recorder.start();
    if (!res.ok) {
      if (this.preRecordControlMode !== null) {
        this.cameraCtrl.setControlMode(this.preRecordControlMode, this.getPrimaryActor());
        this.preRecordControlMode = null;
      }
      return res;
    }
    this.isPlaying = true;
    this.lastFrameTimestamp = performance.now();
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
    return { ok: true };
  }

  public async stopRecording(): Promise<RecordedVideoResult> {
    if (!this.recorder.isRecording()) {
      return { ok: false, downloaded: false, video: null, error: 'Нет активной записи.' };
    }
    const result = await this.recorder.stopAndDownload();
    this.isPlaying = false;
    if (this.preRecordControlMode !== null) {
      this.cameraCtrl.setControlMode(this.preRecordControlMode, this.getPrimaryActor());
      this.preRecordControlMode = null;
      this.updateCameraAndRedraw();
    }
    this.emitSnapshot(true);
    this.callbacks.onRecordingFinished?.(result);
    return result;
  }

  private getPrimaryActor(): MinecraftActor | null {
    return this.actors.get('mark') ?? this.actors.values().next().value ?? null;
  }

  private rebuildFloorGrid(): void {
    if (this.floorGrid) {
      this.scene.remove(this.floorGrid);
      this.floorGrid.geometry.dispose();
      const mat = this.floorGrid.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else {
        mat.dispose();
      }
      this.floorGrid = null;
    }
    const dx = this.world.bounds.maxX - this.world.bounds.minX;
    const dz = this.world.bounds.maxZ - this.world.bounds.minZ;
    const size = Math.max(4, Math.ceil(Math.max(dx, dz)) + 1);
    const grid = new THREE.GridHelper(size, size, 0xf59e0b, 0x3b4456);
    grid.position.set(
      (this.world.bounds.minX + this.world.bounds.maxX) * 0.5,
      this.world.spawnPoint.y + 0.025,
      (this.world.bounds.minZ + this.world.bounds.maxZ) * 0.5
    );
    grid.visible = this.showFloorGrid;
    this.floorGrid = grid;
    this.scene.add(grid);
  }

  private updateCameraAndRedraw(): void {
    this.cameraCtrl.update(0.016, this.actors, this.resolveTarget, true);
    this.renderFrameToCanvases();
  }

  private handleContextMenu = (e: MouseEvent) => {
    const mode = this.cameraCtrl.getControlState().controlMode;
    if (mode === 'orbit' || mode === 'free') {
      e.preventDefault();
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.recorder.isRecording()) return;

    // Manual Actors panel click handling (walk_to on floor / look_at actor or prop)
    if (this.manualMode !== 'none' && this.selectedActorId && e.button === 0 && !e.shiftKey) {
      const rect = this.displayCanvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        this.raycaster.setFromCamera(ndc, this.cameraCtrl.camera);

        if (this.manualMode === 'walk_to') {
          const floorY = this.world.bounds.minY;
          const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -floorY);
          const hit = new THREE.Vector3();
          if (this.raycaster.ray.intersectPlane(plane, hit)) {
            const cx = Math.max(this.world.bounds.minX + 0.35, Math.min(this.world.bounds.maxX - 0.35, hit.x));
            const cz = Math.max(this.world.bounds.minZ + 0.35, Math.min(this.world.bounds.maxZ - 0.35, hit.z));
            this.issueActorCommand(this.selectedActorId, {
              type: 'walk_to',
              x: Number(cx.toFixed(2)),
              y: Number(floorY.toFixed(2)),
              z: Number(cz.toFixed(2)),
            });
            return;
          }
        } else if (this.manualMode === 'look_at') {
          // Check other actors first
          let hitTarget: string | [number, number, number] | null = null;
          let bestDist = Infinity;
          for (const [id, actor] of this.actors.entries()) {
            if (id === this.selectedActorId) continue;
            const hits = this.raycaster.intersectObject(actor.root, true);
            if (hits.length > 0 && hits[0].distance < bestDist) {
              bestDist = hits[0].distance;
              hitTarget = id;
            }
          }
          for (const [id, prop] of this.world.props.entries()) {
            if (!prop.mesh.visible) continue;
            const hits = this.raycaster.intersectObject(prop.mesh, true);
            if (hits.length > 0 && hits[0].distance < bestDist) {
              bestDist = hits[0].distance;
              hitTarget = id;
            }
          }
          if (!hitTarget) {
            const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.world.bounds.minY);
            const pt = new THREE.Vector3();
            if (this.raycaster.ray.intersectPlane(plane, pt)) {
              hitTarget = [Number(pt.x.toFixed(2)), Number((this.world.bounds.minY + 1.0).toFixed(2)), Number(pt.z.toFixed(2))];
            }
          }
          if (hitTarget) {
            this.issueActorCommand(this.selectedActorId, { type: 'look_at', target: hitTarget });
            return;
          }
        }
      }
    }

    const mode = this.cameraCtrl.getControlState().controlMode;
    if (mode !== 'orbit' && mode !== 'free' && !this.gripEditorActive) return;
    this.dragState = {
      button: e.button,
      lastX: e.clientX,
      lastY: e.clientY,
      shift: e.shiftKey,
    };
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.dragState || this.recorder.isRecording()) return;
    const dx = e.clientX - this.dragState.lastX;
    const dy = e.clientY - this.dragState.lastY;
    this.dragState.lastX = e.clientX;
    this.dragState.lastY = e.clientY;

    // Shift + drag inside Grip Editor drags item offset directly in real time!
    if (this.gripEditorActive && this.gripEditorProfile && (e.shiftKey || this.dragState.shift)) {
      const next: [number, number, number] = [...this.gripEditorProfile.offset];
      if (this.dragState.button === 2 || this.dragState.button === 1) {
        next[2] = Number((next[2] - dy * 0.004).toFixed(3));
      } else {
        next[0] = Number((next[0] + dx * 0.003).toFixed(3));
        next[1] = Number((next[1] - dy * 0.003).toFixed(3));
      }
      this.gripEditorProfile = { ...this.gripEditorProfile, offset: next };
      this.applyGripEditorState();
      this.callbacks.onGripEditorOffsetDrag?.(next);
      return;
    }

    const mode = this.cameraCtrl.getControlState().controlMode;
    if (mode === 'orbit') {
      if (this.dragState.button === 0) {
        this.cameraCtrl.orbitRotate(dx, dy);
      } else if (this.dragState.button === 2 || this.dragState.button === 1) {
        this.cameraCtrl.orbitPan(dx, dy);
      }
      this.updateCameraAndRedraw();
    } else if (mode === 'free' && this.dragState.button === 0) {
      this.cameraCtrl.freeRotate(dx, dy);
      this.updateCameraAndRedraw();
    }
  };

  private handlePointerUp = () => {
    this.dragState = null;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.recorder.isRecording()) return;
    if (this.cameraCtrl.getControlState().controlMode !== 'orbit') return;
    e.preventDefault();
    this.cameraCtrl.orbitZoom(e.deltaY);
    this.updateCameraAndRedraw();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT')
    ) {
      return;
    }
    this.pressedKeys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.pressedKeys.delete(e.code);
  };

  private handleWindowBlur = () => {
    this.pressedKeys.clear();
    this.dragState = null;
  };

  public setControlCameraMode(mode: ControlCameraMode): void {
    if (this.recorder.isRecording() && mode !== 'auto') return;
    this.cameraCtrl.setControlMode(mode, this.getPrimaryActor());
    this.updateCameraAndRedraw();
    this.emitSnapshot(true);
  }

  public setOrbitFollowActor(follow: boolean): void {
    this.cameraCtrl.setOrbitFollowActor(follow);
    this.updateCameraAndRedraw();
    this.emitSnapshot(true);
  }

  public setSidePreset(preset: SideViewPreset): void {
    this.cameraCtrl.setSidePreset(preset);
    this.updateCameraAndRedraw();
    this.emitSnapshot(true);
  }

  public setSideReference(ref: SideReference): void {
    this.cameraCtrl.setSideReference(ref);
    this.updateCameraAndRedraw();
    this.emitSnapshot(true);
  }

  public applyTestSceneOrbit(): void {
    if (this.recorder.isRecording()) return;
    this.cameraCtrl.applyTestSceneOrbit(this.getPrimaryActor());
    this.updateCameraAndRedraw();
    this.emitSnapshot(true);
  }

  public resetCamera(): void {
    if (this.recorder.isRecording()) return;
    this.cameraCtrl.resetCamera(this.getPrimaryActor());
    this.updateCameraAndRedraw();
    this.emitSnapshot(true);
  }

  public frameEntireScene(): void {
    if (this.recorder.isRecording()) return;
    this.cameraCtrl.frameEntireScene();
    this.updateCameraAndRedraw();
    this.emitSnapshot(true);
  }

  public setShowFloorGrid(show: boolean): void {
    this.showFloorGrid = show;
    if (this.floorGrid) {
      this.floorGrid.visible = show;
    }
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  public setShowActorOutline(show: boolean): void {
    this.showActorOutline = show;
    if (this.actorOutline) {
      this.actorOutline.visible = show;
      const primary = this.getPrimaryActor();
      if (show && primary) {
        this.actorOutlineBox.setFromObject(primary.root);
      }
    }
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  public setGripMarkerVisible(visible: boolean): void {
    this.showGripMarker = visible;
    for (const actor of this.actors.values()) {
      actor.setGripMarkersVisible(visible);
    }
    if (this.itemAnchorMarker) {
      this.itemAnchorMarker.visible = visible && this.gripEditorActive;
    }
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  public enterGripEditor(itemId: string, profile: GripProfile, stackCount = 1): void {
    this.gripEditorActive = true;
    this.gripEditorItemId = itemId;
    this.gripEditorProfile = profile;
    this.gripEditorStackCount = stackCount;
    this.isPlaying = false;
    this.lastAppliedTimeOfDay = 'day';
    this.world.updateTimeOfDay('day');
    this.applyGripEditorState();
    this.cameraCtrl.applyTestSceneOrbit(this.getPrimaryActor());
    this.updateCameraAndRedraw();
    this.emitSnapshot(true);
  }

  public updateGripEditorPreview(itemId: string, profile: GripProfile, stackCount = 1): void {
    this.gripEditorItemId = itemId;
    this.gripEditorProfile = profile;
    this.gripEditorStackCount = stackCount;
    if (!this.gripEditorActive) return;
    this.applyGripEditorState();
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  public exitGripEditor(): void {
    if (!this.gripEditorActive) return;
    this.gripEditorActive = false;
    this.gripEditorProfile = null;
    if (this.itemAnchorMarker) {
      this.itemAnchorMarker.parent?.remove(this.itemAnchorMarker);
      this.itemAnchorMarker.visible = false;
    }
    this.evaluateTimeline(this.currentTime, 0, true);
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  private applyGripEditorState(): void {
    const profile = this.gripEditorProfile;
    if (!profile) return;
    this.resetWorldAndActors();
    const actor = this.getPrimaryActor();
    if (!actor) return;

    const sp = this.world.spawnPoint;
    actor.resetPose(sp.x, sp.y, sp.z, 0);
    actor.setExpression('neutral', false);
    actor.setGripMarkersVisible(this.showGripMarker);

    const ctx: AnimationContext = {
      elapsedTime: 0,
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
    };

    const prop = applyGripProfileToActor(
      actor,
      this.gripEditorItemId,
      profile,
      ctx,
      this.gripEditorStackCount
    );

    if (profile.hand === 'right') {
      actor.slotState.right_hand = {
        itemId: this.gripEditorItemId,
        count: this.gripEditorStackCount,
        profileName: profile.name,
      };
    } else if (profile.hand === 'left') {
      actor.slotState.left_hand = {
        itemId: this.gripEditorItemId,
        count: this.gripEditorStackCount,
        profileName: profile.name,
      };
    } else {
      actor.slotState.right_hand = {
        itemId: this.gripEditorItemId,
        count: this.gripEditorStackCount,
        profileName: profile.name,
      };
      actor.slotState.left_hand = {
        itemId: this.gripEditorItemId,
        count: this.gripEditorStackCount,
        profileName: profile.name,
        occupiedByBothFrom: 'right_hand',
      };
    }
    syncPrimaryHeldPointer(actor);

    if (prop) {
      if (!this.itemAnchorMarker) {
        const mat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, depthTest: false });
        this.itemAnchorMarker = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), mat);
        this.itemAnchorMarker.renderOrder = 1000;
      }
      prop.mesh.add(this.itemAnchorMarker);
      this.itemAnchorMarker.position.set(
        profile.itemAnchor[0],
        profile.itemAnchor[1],
        profile.itemAnchor[2]
      );
      this.itemAnchorMarker.visible = this.showGripMarker;
    }

    const s = this.world.sampleLightAt(actor.root.position.x, actor.root.position.y + 1.0, actor.root.position.z);
    actor.setLightTint(Math.max(0.85, s.r), Math.max(0.85, s.g), Math.max(0.85, s.b));
  }

  public play(): void {
    if (this.currentTime >= this.timeline.duration) {
      this.currentTime = 0;
      this.pendingSnapCamera = true;
      this.selfCheck.reset(this.timeline.warnings);
    }
    this.isPlaying = true;
    this.lastFrameTimestamp = performance.now();
    this.emitSnapshot(true);
  }

  public pause(): void {
    this.isPlaying = false;
    this.emitSnapshot(true);
    this.callbacks.onSelfCheckUpdate(this.selfCheck.getState());
  }

  public restart(): void {
    this.currentTime = 0;
    this.pendingSnapCamera = true;
    this.isPlaying = true;
    this.lastFrameTimestamp = performance.now();
    this.disposeDynamicItemsForReset();
    this.selfCheck.reset(this.timeline.warnings);
    this.evaluateTimeline(0, 0, true);
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
    this.callbacks.onSelfCheckUpdate(this.selfCheck.getState());
  }

  public seek(timeSec: number): void {
    this.currentTime = THREE.MathUtils.clamp(timeSec, 0, this.timeline.duration);
    this.pendingSnapCamera = true;
    this.evaluateTimeline(this.currentTime, 0, true);
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  public getCurrentTimeline(): CompiledTimeline {
    return this.timeline;
  }

  public setTimeline(timeline: CompiledTimeline, autoReset = true): void {
    this.timeline = timeline;
    this.resolvedAutoCues.clear();
    this.disposeDynamicItemsForReset();
    this.lastAppliedSceneId = null;
    const targetMapId = timeline.scenes[0]?.map;
    if (targetMapId && BUILT_IN_MAPS[targetMapId] && this.currentMap.id !== targetMapId) {
      this.setMap(BUILT_IN_MAPS[targetMapId]);
    }
    this.ensureActors(timeline.actorIds);
    this.selfCheck.reset(timeline.warnings);
    if (autoReset) {
      this.currentTime = 0;
      this.pendingSnapCamera = true;
    } else {
      this.currentTime = Math.min(this.currentTime, timeline.duration);
    }
    this.evaluateTimeline(this.currentTime, 0, true);
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
    this.callbacks.onSelfCheckUpdate(this.selfCheck.getState());
  }

  public async previewEmote(
    emoteId: string,
    options?: { mirror?: boolean; speed?: number }
  ): Promise<{ ok: boolean; durationSec?: number; error?: string }> {
    const def = await emoteLibraryStore.ensureEmoteLoaded(emoteId);
    if (!def) {
      return { ok: false, error: `нужна эмоция: ${emoteId} (файл не найден или ошибка импорта)` };
    }
    const speed = Math.max(0.25, Math.min(3.0, options?.speed ?? 1.0));
    const mirror = Boolean(options?.mirror);
    const durationSec = Math.max(1.2, Math.min(8.0, (def.defaultDuration / speed) * (def.loop ? 2 : 1)));

    const previewScenario = {
      chapter: 0,
      title: `Эмоция: ${def.label}${mirror ? ' (зеркально)' : ''}`,
      scenes: [
        {
          id: 'emote_preview',
          map: 'room_01',
          time_of_day: 'day',
          steps: [
            {
              t: 0,
              camera: 'wide',
              pos: [2.2, 1.55, 5.2],
              lookAt: [3.2, 0.95, 2.5],
              focus: ['mark'],
              mood: 'calm',
            },
            {
              actor: 'mark',
              action: 'emote',
              duration: Number(durationSec.toFixed(2)),
              args: {
                name: emoteId,
                speed,
                mirror,
              },
            },
          ],
        },
      ],
    };

    const compiled = compileScenarioFromJson(JSON.stringify(previewScenario));
    this.setTimeline(compiled, true);
    this.setControlCameraMode('auto');
    this.play();
    return { ok: true, durationSec };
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
    this.disposeDataItems();
    this.scene.remove(this.world.group);
    this.world.dispose();

    this.world = buildWorld(mapData, this.currentPack, this.scene, this.isSoftwareGl);
    if (this.scene.fog instanceof THREE.Fog) {
      this.baseFogColor.copy(this.scene.fog.color);
    }
    this.cameraCtrl.configureRoom(this.world.bounds, this.world.defaultWideCamera);
    this.rebuildFloorGrid();
    if (mapData.id === 'showcase_room') {
      this.populateShowcaseRack();
    }
    this.callbacks.onWorldWarnings(this.world.warnings);
    this.callbacks.onMapChanged?.(mapData.name);
    this.lastAppliedTimeOfDay = 'night';
    this.lastLightShifts.clear();
    this.pendingSnapCamera = true;
    this.evaluateTimeline(this.currentTime, 0, true);
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  private populateShowcaseRack(): void {
    for (const spot of SHOWCASE_RACK_SPOTS) {
      const handle = this.ensureItemProp(spot.itemId);
      if (handle) {
        handle.homePosition.set(spot.x, spot.y, spot.z);
        handle.homeRotation.set(0, spot.rotationY ?? 0, 0);
        handle.mesh.position.copy(handle.homePosition);
        handle.mesh.rotation.copy(handle.homeRotation);
        handle.mesh.visible = true;
      }
    }
  }

  public async applySkinFile(file: File, actorId = 'mark'): Promise<SkinArmModel> {
    const skinData = await loadSkinDataFromFile(file);
    this.skinDataCache = skinData;
    const actor = this.actors.get(actorId) ?? this.actors.values().next().value;
    if (actor) {
      actor.applySkinSource(
        skinData.canvas,
        skinData.width,
        skinData.height,
        skinData.isLegacy64x32,
        skinData.detectedArmModel
      );
      this.callbacks.onArmModelDetected?.(skinData.detectedArmModel);
      return skinData.detectedArmModel;
    }
    return 'classic';
  }

  public setArmModel(model: SkinArmModel, actorId = 'mark'): void {
    const actor = this.actors.get(actorId) ?? this.actors.values().next().value;
    if (actor) {
      actor.setArmModel(model);
    }
  }

  public setTimeOfDayOverride(timeOfDay: TimeOfDay): void {
    this.lastAppliedTimeOfDay = timeOfDay;
    this.world.updateTimeOfDay(timeOfDay);
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  public runFullSelfCheck(targetTimeline?: CompiledTimeline): SelfCheckReport {
    const prevTime = this.currentTime;
    const prevPlaying = this.isPlaying;
    const prevTimeline = this.timeline;
    const prevMap = this.currentMap;

    this.isPlaying = false;
    const tl = targetTimeline ?? this.timeline;
    if (targetTimeline) {
      const targetMapId = tl.scenes[0]?.map;
      if (targetMapId && BUILT_IN_MAPS[targetMapId] && this.currentMap.id !== targetMapId) {
        this.setMap(BUILT_IN_MAPS[targetMapId]);
      }
      this.timeline = tl;
      this.ensureActors(tl.actorIds);
    }

    const monitor = new SelfCheckMonitor();
    monitor.reset(tl.warnings);

    const stepDt = 0.05;
    for (let t = 0; t <= tl.duration + 0.001; t += stepDt) {
      const clampedT = Math.min(t, tl.duration);
      this.evaluateTimeline(clampedT, stepDt, true);
      monitor.sample(
        clampedT,
        this.actors,
        this.world.props,
        this.world.colliders,
        this.auditSceneItems()
      );
    }
    monitor.markFullSweepDone();

    const report = monitor.buildReport(tl.title, tl.duration);

    if (targetTimeline) {
      if (prevMap.id !== this.currentMap.id) {
        this.setMap(prevMap);
      }
      this.timeline = prevTimeline;
      this.ensureActors(prevTimeline.actorIds);
    } else {
      this.selfCheck = monitor;
      this.callbacks.onSelfCheckUpdate(this.selfCheck.getState());
    }

    this.currentTime = prevTime;
    this.isPlaying = prevPlaying;
    this.evaluateTimeline(prevTime, 0, true);
    this.renderFrameToCanvases();
    return report;
  }

  public getCurrentSelfCheckReport(): SelfCheckReport {
    return this.selfCheck.buildReport(this.timeline.title, this.timeline.duration);
  }

  /**
   * Renders 4 orthogonal views (front, side, back, top) of the actor at timeSec into one contact row canvas.
   */
  public renderContactTile = (
    timeline: CompiledTimeline,
    timeSec: number,
    tileSize: number
  ): { canvas: HTMLCanvasElement; actionLabel: string } => {
    const prevTime = this.currentTime;
    const prevTimeline = this.timeline;
    const prevMap = this.currentMap;
    const prevPlaying = this.isPlaying;
    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);

    this.isPlaying = false;
    const targetMapId = timeline.scenes[0]?.map;
    if (targetMapId && BUILT_IN_MAPS[targetMapId] && this.currentMap.id !== targetMapId) {
      this.setMap(BUILT_IN_MAPS[targetMapId]);
    }
    this.timeline = timeline;
    this.ensureActors(timeline.actorIds);
    this.evaluateTimeline(timeSec, 0, true);

    const primary = this.getPrimaryActor();
    const target = primary
      ? new THREE.Vector3(primary.root.position.x, primary.root.position.y + 0.95, primary.root.position.z)
      : new THREE.Vector3(3.0, 0.95, 2.0);
    const yaw = primary ? primary.root.rotation.y : 0;

    const views: Array<{ label: string; pos: THREE.Vector3 }> = [
      {
        label: 'Спереди',
        pos: new THREE.Vector3(target.x + Math.sin(yaw) * 2.8, target.y + 0.25, target.z + Math.cos(yaw) * 2.8),
      },
      {
        label: 'Сбоку',
        pos: new THREE.Vector3(target.x + Math.cos(yaw) * 2.8, target.y + 0.25, target.z - Math.sin(yaw) * 2.8),
      },
      {
        label: 'Сзади',
        pos: new THREE.Vector3(target.x - Math.sin(yaw) * 2.8, target.y + 0.25, target.z - Math.cos(yaw) * 2.8),
      },
      {
        label: 'Сверху',
        pos: new THREE.Vector3(target.x + 0.01, target.y + 3.4, target.z + 0.25),
      },
    ];

    const outCanvas = document.createElement('canvas');
    outCanvas.width = tileSize * 4;
    outCanvas.height = tileSize;
    const ctx = outCanvas.getContext('2d')!;
    const cam = new THREE.PerspectiveCamera(42, 1, 0.08, 60);
    const actionLabel = this.getActiveActionLabel(timeSec) ?? 'idle';

    this.renderer.setSize(tileSize, tileSize, false);
    for (let i = 0; i < views.length; i++) {
      cam.position.copy(views[i].pos);
      cam.lookAt(target);
      this.renderer.render(this.scene, cam);
      const x0 = i * tileSize;
      ctx.drawImage(this.renderer.domElement, x0, 0, tileSize, tileSize);

      // Clean dark header strip with view label, timecode, and action
      ctx.fillStyle = 'rgba(10, 12, 16, 0.72)';
      ctx.fillRect(x0, 0, tileSize, 22);
      ctx.font = `600 ${Math.max(10, Math.round(tileSize * 0.032))}px monospace`;
      ctx.fillStyle = '#fbbf24';
      ctx.textBaseline = 'middle';
      ctx.fillText(views[i].label, x0 + 6, 11);
      ctx.fillStyle = '#f3f4f6';
      ctx.textAlign = 'right';
      ctx.fillText(`${timeSec.toFixed(2)}s`, x0 + tileSize - 6, 11);
      ctx.textAlign = 'left';

      if (i === 0) {
        ctx.fillStyle = 'rgba(10, 12, 16, 0.72)';
        ctx.fillRect(x0, tileSize - 20, tileSize, 20);
        ctx.fillStyle = '#e5e7eb';
        ctx.font = `500 ${Math.max(9, Math.round(tileSize * 0.03))}px monospace`;
        ctx.fillText(actionLabel.slice(0, 32), x0 + 6, tileSize - 10);
      }

      ctx.strokeStyle = '#252b37';
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + 0.5, 0.5, tileSize - 1, tileSize - 1);
    }

    this.renderer.setSize(prevSize.x, prevSize.y, false);
    if (prevMap.id !== this.currentMap.id) {
      this.setMap(prevMap);
    }
    this.timeline = prevTimeline;
    this.ensureActors(prevTimeline.actorIds);
    this.currentTime = prevTime;
    this.isPlaying = prevPlaying;
    this.evaluateTimeline(prevTime, 0, true);
    this.renderFrameToCanvases();

    return { canvas: outCanvas, actionLabel };
  };

  /**
   * Fast offscreen WebM recorder for single-scene diagnostics ZIP export.
   */
  public recordScenarioToWebm = async (timeline: CompiledTimeline): Promise<Blob | null> => {
    if (typeof MediaRecorder === 'undefined') return null;
    const prevTime = this.currentTime;
    const prevTimeline = this.timeline;
    const prevMap = this.currentMap;
    const prevPlaying = this.isPlaying;
    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);

    const w = 640;
    const h = 360;
    const recCanvas = document.createElement('canvas');
    recCanvas.width = w;
    recCanvas.height = h;
    if (typeof recCanvas.captureStream !== 'function') return null;

    const rCtx = recCanvas.getContext('2d')!;
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';

    const stream = recCanvas.captureStream(15);
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 900_000 });
    } catch {
      return null;
    }

    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const done = new Promise<Blob | null>((resolve) => {
      recorder.onstop = () => resolve(chunks.length > 0 ? new Blob(chunks, { type: mime }) : null);
      recorder.onerror = () => resolve(null);
    });

    this.isPlaying = false;
    const targetMapId = timeline.scenes[0]?.map;
    if (targetMapId && BUILT_IN_MAPS[targetMapId] && this.currentMap.id !== targetMapId) {
      this.setMap(BUILT_IN_MAPS[targetMapId]);
    }
    this.timeline = timeline;
    this.ensureActors(timeline.actorIds);
    this.renderer.setSize(w, h, false);

    recorder.start();
    const step = 0.2;
    const maxSec = Math.min(timeline.duration, 45);
    for (let t = 0; t <= maxSec; t += step) {
      this.evaluateTimeline(t, step, true);
      this.renderer.render(this.scene, this.cameraCtrl.camera);
      rCtx.drawImage(this.renderer.domElement, 0, 0, w, h);
      drawSubtitlesOnCanvas(rCtx, w, h, this.getActiveSubtitle(t));
      await new Promise((r) => window.setTimeout(r, 15));
    }
    recorder.stop();
    const blob = await done;

    this.renderer.setSize(prevSize.x, prevSize.y, false);
    if (prevMap.id !== this.currentMap.id) {
      this.setMap(prevMap);
    }
    this.timeline = prevTimeline;
    this.ensureActors(prevTimeline.actorIds);
    this.currentTime = prevTime;
    this.isPlaying = prevPlaying;
    this.evaluateTimeline(prevTime, 0, true);
    this.renderFrameToCanvases();

    return blob;
  };

  // --- Camera Director API ---

  public getCameraOverlayOptions(): CameraOverlayOptions {
    return { ...this.cameraOverlayOptions };
  }

  public setCameraOverlayOptions(patch: Partial<CameraOverlayOptions>): void {
    this.cameraOverlayOptions = { ...this.cameraOverlayOptions, ...patch };
    if (this.cameraOverlayOptions.enabled) {
      this.liveCameraEval = this.evaluateCurrentFrameCamera();
    }
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  private getCurrentCueFocusInput(cmd?: CameraCommand) {
    const visibleIds = Array.from(this.actors.values())
      .filter((a) => a.root.visible)
      .map((a) => a.id);
    const defaultFocus =
      cmd?.focus && cmd.focus.length > 0
        ? cmd.focus
        : cmd?.actor2
          ? [cmd.actor ?? visibleIds[0] ?? 'mark', cmd.actor2]
          : cmd?.actor
            ? [cmd.actor]
            : visibleIds.slice(0, 2);
    const mood: MomentMood = cmd?.mood ?? 'calm';
    const shot: ShotSizePreset = cmd?.shot ?? inferShotFromContext(cmd?.mode, mood);
    return {
      primary: defaultFocus[0],
      focus: defaultFocus.length > 0 ? defaultFocus : ['mark'],
      mood,
      shot,
    };
  }

  public evaluateCurrentFrameCamera(): CameraFrameEvaluation {
    const look = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.cameraCtrl.camera.quaternion)
      .add(this.cameraCtrl.camera.position);
    return evaluateCameraPose(
      this.cameraCtrl.camera.position,
      look,
      this.cameraCtrl.camera.fov,
      this.cameraCtrl.camera.aspect || 16 / 9,
      {
        actors: this.actors,
        props: this.world.props,
        colliders: this.world.colliders,
        bounds: this.world.bounds,
        weights: cameraWeightsStore.get(),
        focusInput: {
          primary: this.activeCameraEvalFocus.focus[0],
          focus: this.activeCameraEvalFocus.focus,
          mood: this.activeCameraEvalFocus.mood,
          shot: this.activeCameraEvalFocus.shot,
        },
      }
    );
  }

  /**
   * Evaluates every camera cue in a timeline at start/mid/end, verifies continuity,
   * searches top 3 alternatives for each shot, and returns a StoryCameraReport.
   */
  public evaluateTimelineCameras(targetTimeline?: CompiledTimeline): StoryCameraReport {
    const tl = targetTimeline ?? this.timeline;
    const prevTime = this.currentTime;
    const prevTimeline = this.timeline;
    const prevMap = this.currentMap;
    const prevPlaying = this.isPlaying;
    const prevControlMode = this.cameraCtrl.getControlState().controlMode;

    const targetMapId = tl.scenes[0]?.map;
    if (targetMapId && BUILT_IN_MAPS[targetMapId] && this.currentMap.id !== targetMapId) {
      this.setMap(BUILT_IN_MAPS[targetMapId]);
    }

    this.isPlaying = false;
    this.timeline = tl;
    this.resolvedAutoCues.clear();
    this.ensureActors(tl.actorIds);
    this.cameraCtrl.setControlMode('auto', this.getPrimaryActor());

    const weights = cameraWeightsStore.get();
    const cues = tl.cameraCues.length > 0 ? tl.cameraCues : [{ stepIndex: 0, startTime: 0, command: { mode: 'wide' as const } }];
    const shots: CameraShotReportEntry[] = [];
    let prevShot: PreviousShotState | null = null;

    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      const nextCueStart = i + 1 < cues.length ? cues[i + 1].startTime : tl.duration;
      const startTime = cue.startTime;
      const endTime = Math.max(startTime + 0.05, Math.min(tl.duration, nextCueStart));
      const dur = endTime - startTime;
      const midTime = startTime + dur * 0.5;

      const sampleTimes = [startTime + Math.min(0.05, dur * 0.1), midTime, Math.max(startTime, endTime - 0.05)];
      const evals: CameraFrameEvaluation[] = [];
      let midAltResult: ReturnType<typeof searchBestCameras> | null = null;
      let resolvedCmd = cue.command;

      for (let si = 0; si < sampleTimes.length; si++) {
        const t = sampleTimes[si];
        this.evaluateTimeline(t, 0.033, true);
        const key = `${cue.stepIndex}_${cue.startTime.toFixed(2)}`;
        resolvedCmd = this.resolvedAutoCues.get(key) ?? cue.command;
        const focusInput = this.getCurrentCueFocusInput(resolvedCmd);

        const look = new THREE.Vector3(0, 0, -1)
          .applyQuaternion(this.cameraCtrl.camera.quaternion)
          .add(this.cameraCtrl.camera.position);

        const ctx = {
          actors: this.actors,
          props: this.world.props,
          colliders: this.world.colliders,
          bounds: this.world.bounds,
          weights,
          focusInput,
          previousShot: prevShot,
        };

        const ev = evaluateCameraPose(
          this.cameraCtrl.camera.position,
          look,
          this.cameraCtrl.camera.fov,
          16 / 9,
          ctx
        );
        evals.push(ev);

        if (si === 1) {
          midAltResult = searchBestCameras(ctx, 16 / 9);
        }
      }

      const startScore = evals[0].score;
      const midScore = evals[1].score;
      const endScore = evals[2].score;
      const midEval = evals[1];

      // Gather step-level metadata (important, mood, drama) and active emotes at midTime
      const activeActionsAtMid = tl.actions.filter(
        (a) => midTime >= a.startTime - 0.01 && midTime <= a.startTime + Math.max(0.1, a.duration) + 0.01
      );
      const stepAction = tl.actions.find((a) => a.stepIndex === cue.stepIndex);
      const importantSet = new Set<string>([
        ...(cue.important ?? []),
        ...(resolvedCmd.important ?? []),
        ...(stepAction?.important ?? []),
      ]);
      for (const act of activeActionsAtMid) {
        if (act.important) act.important.forEach((x) => importantSet.add(x));
      }
      const moodAtMid: MomentMood =
        cue.mood ??
        resolvedCmd.mood ??
        activeActionsAtMid.find((a) => a.mood)?.mood ??
        midEval.mood;
      const dramaAtMid: number =
        cue.drama ??
        resolvedCmd.drama ??
        activeActionsAtMid.reduce((m, a) => (typeof a.drama === 'number' && a.drama > m ? a.drama : m), 0);

      const activeEmotesByActor: Record<string, string | null> = {};
      for (const act of activeActionsAtMid) {
        if (act.action === 'emote') {
          const eid =
            typeof act.args?.name === 'string'
              ? act.args.name
              : typeof act.args?.id === 'string'
                ? act.args.id
                : null;
          if (eid) activeEmotesByActor[act.actor] = eid;
        }
      }

      // Sample real voxel light near primary focus actor/prop at midTime
      const primaryId = this.getCurrentCueFocusInput(resolvedCmd).focus[0];
      const primaryActorRef = primaryId ? this.actors.get(primaryId) : this.getPrimaryActor();
      const lightPos = primaryActorRef
        ? [primaryActorRef.root.position.x, primaryActorRef.root.position.y + 1.35, primaryActorRef.root.position.z]
        : [(this.world.bounds.minX + this.world.bounds.maxX) * 0.5, 1.5, (this.world.bounds.minZ + this.world.bounds.maxZ) * 0.5];
      const rawLightSample = this.world.sampleLightAt(lightPos[0], lightPos[1], lightPos[2]);
      const lightSample = applyMoodToLightSample(rawLightSample, moodAtMid);
      const passport = passportStore.get(this.currentMap.id);

      // Re-evaluate midTime pose right before calling ID-pass & direction eval so actor positions match midTime
      this.evaluateTimeline(midTime, 0.033, true);
      const idPassRes = frameIdPassAnalyzer.analyze(
        this.renderer,
        this.scene,
        this.cameraCtrl.camera,
        this.actors,
        this.world.props,
        Array.from(importantSet),
        this.currentMap.hasOpenSky !== false
      );
      midEval.idPass = idPassRes;

      const activeActionNames = Array.from(new Set(activeActionsAtMid.map((a) => a.action)));
      const stepActorIds = Array.from(
        new Set([
          ...activeActionsAtMid.map((a) => a.actor),
          ...Array.from(importantSet).filter((id) => this.actors.has(id)),
          ...(resolvedCmd.actor ? [resolvedCmd.actor] : []),
          ...(resolvedCmd.actor2 ? [resolvedCmd.actor2] : []),
        ])
      );
      const direction = evaluateDirectionForFrame({
        frameEval: midEval,
        stepIndex: cue.stepIndex,
        timeSec: Number(midTime.toFixed(2)),
        durationSec: dur,
        cameraMode: cue.command.mode,
        mood: moodAtMid,
        drama: dramaAtMid,
        importantIds: Array.from(importantSet),
        actors: this.actors,
        props: this.world.props,
        colliders: this.world.colliders,
        passport,
        activeEmotesByActor,
        lightSample,
        allCandidatesOccluded: midAltResult?.allCandidatesOccluded ?? false,
        occludedBlocker: midAltResult?.occludedBlocker ?? null,
        idPass: idPassRes,
        roomBounds: this.world.bounds,
        hasOpenSky: this.currentMap.hasOpenSky !== false,
        activeActionNames,
        isSceneIntro: i === 0,
        stepActorIds,
        fade: cue.fade,
        shotTag: cue.shotTag,
      });
      midEval.direction = direction;

      // Apply transparent director score adjustments for critical story & pixel violations
      let baseAvg = (startScore + midScore + endScore) / 3;
      if (direction.toneConflicts.some((t) => t.severity === 'high')) {
        baseAvg *= 0.62;
      } else if (direction.toneConflicts.length > 0) {
        baseAvg *= 0.88;
      }
      const hasBlockingObjectError = direction.issues.some(
        (iss) => iss.severity === 'error' && (iss.code === 'important_hidden' || iss.code === 'important_occluded')
      );
      if (hasBlockingObjectError) {
        baseAvg *= 0.68;
      }
      if (direction.issues.some((iss) => iss.code === 'void_detected' || iss.code === 'wall_only_frame')) {
        baseAvg *= 0.55;
      }
      if (direction.issues.some((iss) => iss.code === 'empty_frame' || iss.code === 'black_frame')) {
        baseAvg *= 0.45;
      }
      if (direction.issues.some((iss) => iss.code === 'back_too_large')) {
        baseAvg *= 0.58;
      }
      if (direction.issues.some((iss) => iss.code === 'too_close_to_head')) {
        baseAvg *= 0.65;
      }
      if (direction.issues.some((iss) => iss.code === 'reaction_face_hidden')) {
        baseAvg *= 0.68;
      }
      if (direction.issues.some((iss) => iss.code === 'foreground_violation' && iss.severity === 'error')) {
        baseAvg *= 0.72;
      }
      if (!direction.lighting.ok) {
        baseAvg *= 0.94;
      }
      const avgScore = Math.max(0, Math.min(1, baseAvg));

      shots.push({
        cueIndex: i,
        stepIndex: cue.stepIndex,
        startTime: Number(startTime.toFixed(2)),
        endTime: Number(endTime.toFixed(2)),
        durationSec: Number(dur.toFixed(2)),
        mode: cue.command.mode,
        autoDirected: Boolean(resolvedCmd.resolvedByDirector || cue.command.mode === 'auto'),
        mood: moodAtMid,
        shot: midEval.requestedShot,
        focus: this.getCurrentCueFocusInput(resolvedCmd).focus,
        score: Number(avgScore.toFixed(3)),
        grade: gradeForScore(avgScore, weights),
        metrics: midEval.metrics,
        reasons: midEval.reasons,
        startScore: Number(startScore.toFixed(3)),
        midScore: Number(midScore.toFixed(3)),
        endScore: Number(endScore.toFixed(3)),
        alternatives: midAltResult?.alternatives ?? [],
        currentCameraJson: JSON.stringify({
          camera: {
            mode: 'static',
            x: midEval.cameraPos[0],
            y: midEval.cameraPos[1],
            z: midEval.cameraPos[2],
            look_at: midEval.lookAt,
            fov: midEval.fov,
          },
        }),
        direction,
      });

      const endCamPos = new THREE.Vector3(...evals[2].cameraPos);
      const focusIds = this.getCurrentCueFocusInput(resolvedCmd).focus;
      prevShot = {
        cameraPos: evals[2].cameraPos,
        lookAt: evals[2].lookAt,
        shotSize: evals[2].detectedShot,
        holdDurationSec: dur,
        actorAxisSideSign: buildAxisSideSign(endCamPos, focusIds, this.actors),
        actorIds: focusIds,
        cueIndex: i,
      };
    }

    // Restore engine preview state cleanly
    if (prevMap.id !== this.currentMap.id) {
      this.setMap(prevMap);
    }
    this.timeline = prevTimeline;
    this.resolvedAutoCues.clear();
    this.ensureActors(prevTimeline.actorIds);
    this.cameraCtrl.setControlMode(prevControlMode, this.getPrimaryActor());
    this.currentTime = prevTime;
    this.isPlaying = prevPlaying;
    this.evaluateTimeline(prevTime, 0, true);
    this.renderFrameToCanvases();

    const avg =
      shots.length > 0 ? shots.reduce((s, x) => s + x.score, 0) / shots.length : 0;
    const weakest = [...shots].sort((a, b) => a.score - b.score).slice(0, 5);

    return {
      title: tl.title,
      generatedAt: new Date().toISOString(),
      averageScore: Number(avg.toFixed(3)),
      grade: gradeForScore(avg, weights),
      shotCount: shots.length,
      weakestShots: weakest,
      shots,
    };
  }

  public captureReferenceSnapshot(
    partNumber: number,
    label: ReferenceLabel,
    reason?: ReferenceReason,
    note?: string
  ): Omit<ReferenceFrameEntry, 'id' | 'createdAt'> {
    const t = this.currentTime;
    const activeCue =
      [...this.timeline.cameraCues].reverse().find((c) => t >= c.startTime - 0.01) ??
      this.timeline.cameraCues[0];
    const key = activeCue ? `${activeCue.stepIndex}_${activeCue.startTime.toFixed(2)}` : '';
    const resolvedCmd = (key && this.resolvedAutoCues.get(key)) || activeCue?.command || { mode: 'wide' as const };
    const focusInput = this.getCurrentCueFocusInput(resolvedCmd);
    const weights = cameraWeightsStore.get();
    const look = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(this.cameraCtrl.camera.quaternion)
      .add(this.cameraCtrl.camera.position);
    const ev = evaluateCameraPose(
      this.cameraCtrl.camera.position,
      look,
      this.cameraCtrl.camera.fov,
      16 / 9,
      {
        actors: this.actors,
        props: this.world.props,
        colliders: this.world.colliders,
        bounds: this.world.bounds,
        weights,
        focusInput,
        previousShot: null,
      }
    );
    const idPass = frameIdPassAnalyzer.analyze(
      this.renderer,
      this.scene,
      this.cameraCtrl.camera,
      this.actors,
      this.world.props,
      activeCue?.important ?? resolvedCmd.important ?? [],
      this.currentMap.hasOpenSky !== false
    );
    let maxOcc = 0;
    for (const m of Object.values(idPass.objects)) {
      if (m.occludedFrac > maxOcc) maxOcc = m.occludedFrac;
    }
    return {
      part: partNumber,
      timeSec: Number(t.toFixed(2)),
      label,
      reason: label === 'bad' ? (reason ?? 'перекрыто') : undefined,
      note,
      shot: ev.requestedShot,
      mood: focusInput.mood,
      angleLabel: ev.angleLabel,
      cameraPos: ev.cameraPos,
      lookAt: ev.lookAt,
      fov: ev.fov,
      metrics: ev.metrics,
      idPassSummary: {
        voidPct: Number(idPass.mainStats.voidPct.toFixed(4)),
        meanLuminance: Number(idPass.mainStats.meanLuminance.toFixed(3)),
        foregroundActorAreaPct: Number(idPass.foregroundActorAreaPct.toFixed(3)),
        largestBackActorAreaPct: Number(idPass.largestBackActorAreaPct.toFixed(3)),
        maxOccludedFrac: Number(maxOcc.toFixed(3)),
      },
    };
  }

  public getCurrentRoomId(): string {
    return this.currentMap.id;
  }

  public getCurrentRoomPassport(): ScenePassport | null {
    return passportStore.get(this.currentMap.id);
  }

  public evaluateBodyDiagnosticsForTimeline(targetTimeline?: CompiledTimeline): BodyDiagnosticsBundle {
    const tl = targetTimeline ?? this.timeline;
    const prevTimeline = this.timeline;
    const prevTime = this.currentTime;
    const prevPlaying = this.isPlaying;
    const prevControlMode = this.cameraCtrl.getControlState().controlMode;

    this.isPlaying = false;
    this.timeline = tl;
    this.resolvedAutoCues.clear();
    this.ensureActors(tl.actorIds);
    this.cameraCtrl.setControlMode('auto', this.getPrimaryActor());

    const frames: BodySampleFrame[] = [];
    const dt = 0.35;
    const dur = Math.max(0.5, tl.duration);
    for (let t = 0; t <= dur + 0.001; t += dt) {
      const clampedT = Math.min(dur, t);
      this.evaluateTimeline(clampedT, dt, false);
      const lookTargets: Record<string, string | null> = {};
      for (const act of tl.actions) {
        if (act.action === 'look_at' && clampedT >= act.startTime && clampedT <= act.startTime + act.duration) {
          const tgt = act.args?.target;
          lookTargets[act.actor] = typeof tgt === 'string' ? tgt : null;
        }
      }
      frames.push(
        captureBodySampleFrame(
          Number(clampedT.toFixed(2)),
          [this.cameraCtrl.camera.position.x, this.cameraCtrl.camera.position.y, this.cameraCtrl.camera.position.z],
          this.actors,
          lookTargets
        )
      );
    }

    const passport = passportStore.get(this.currentMap.id);
    const result = evaluateBodyDiagnostics(frames, this.world.colliders, passport, tl);

    this.timeline = prevTimeline;
    this.resolvedAutoCues.clear();
    this.ensureActors(prevTimeline.actorIds);
    this.cameraCtrl.setControlMode(prevControlMode, this.getPrimaryActor());
    this.currentTime = prevTime;
    this.isPlaying = prevPlaying;
    this.evaluateTimeline(prevTime, 0, true);
    this.renderFrameToCanvases();

    return result;
  }

  public async reviewTimeline(targetTimeline?: CompiledTimeline): Promise<DirectorReviewResult> {
    await Promise.all([directionRulesStore.load(), emoteLibraryStore.loadIndex()]);
    const mapId = (targetTimeline ?? this.timeline).scenes[0]?.map ?? this.currentMap.id;
    await passportStore.load(mapId);
    const report = this.evaluateTimelineCameras(targetTimeline);
    report.bodyDiagnostics = this.evaluateBodyDiagnosticsForTimeline(targetTimeline);
    return buildDirectorReviewFromCameraReport(report, true);
  }

  public auditCurrentSceneProps(idPassVisibility?: Record<string, number>): ScenePropAuditReport {
    return auditSceneProps(this.currentMap, { idPassVisibility });
  }

  public snapCurrentScenePropsToMounts(): {
    movedCount: number;
    moved: Array<{ propId: string; from: [number, number, number]; to: [number, number, number] }>;
  } {
    const res = snapFloatingPropsToMounts(this.currentMap);
    if (res.moved.length > 0) {
      this.setMap(res.map);
    }
    return { movedCount: res.moved.length, moved: res.moved };
  }

  public async autoFixAndReviewPart(
    part: ScenarioData,
    maxAttempts = 3
  ): Promise<DirectorAutoFixResult> {
    await Promise.all([directionRulesStore.load(), emoteLibraryStore.loadIndex()]);
    const mapId = part.scenes[0]?.map ?? this.currentMap.id;
    const passport = await passportStore.load(mapId);
    return runDirectorAutoFixLoop(
      part,
      (candidate) => {
        const compiled = compileScenarioFromJson(JSON.stringify(candidate));
        return this.evaluateTimelineCameras(compiled);
      },
      passport,
      maxAttempts
    );
  }

  // --- Deterministic Frame-by-Frame Offline Recorder API (1920x1080 @ 30fps) ---

  private renderOfflineFrameToCanvas = (
    targetCanvas: HTMLCanvasElement,
    timeSec: number,
    dt: number,
    snap: boolean
  ): void => {
    this.evaluateTimeline(timeSec, dt, snap);
    this.renderer.render(this.scene, this.cameraCtrl.camera);

    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(this.renderer.domElement, 0, 0, w, h);

    if (this.activeBlinkAlpha > 0.01) {
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.92, this.activeBlinkAlpha)})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Burn subtitles onto recorded video; NEVER draw camera-director overlay here!
    drawSubtitlesOnCanvas(ctx, w, h, this.getActiveSubtitle(timeSec));
  };

  public async recordTimelineOffline(
    timeline: CompiledTimeline,
    baseId: string,
    title: string,
    onProgress?: (p: OfflineRenderProgress) => void,
    shouldCancel?: () => boolean,
    autoDownload = true,
    quality: VideoQuality = '1080p'
  ): Promise<OfflineRecordResult | null> {
    if (this.offlineRecordingActive) return null;
    this.offlineRecordingActive = true;

    const preset = QUALITY_PRESETS[quality] ?? QUALITY_PRESETS['1080p'];
    const prevTime = this.currentTime;
    const prevTimeline = this.timeline;
    const prevMap = this.currentMap;
    const prevPlaying = this.isPlaying;
    const prevControlMode = this.cameraCtrl.getControlState().controlMode;
    const prevSize = new THREE.Vector2();
    const prevPixelRatio = this.renderer.getPixelRatio();
    this.renderer.getSize(prevSize);

    try {
      this.isPlaying = false;
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(preset.width, preset.height, false);

      const spec: OfflinePartSpec = {
        id: baseId,
        title,
        durationSec: timeline.duration,
        prepare: () => {
          const targetMapId = timeline.scenes[0]?.map;
          if (targetMapId && BUILT_IN_MAPS[targetMapId] && this.currentMap.id !== targetMapId) {
            this.setMap(BUILT_IN_MAPS[targetMapId]);
          }
          this.timeline = timeline;
          this.resolvedAutoCues.clear();
          this.lastAppliedSceneId = null;
          this.disposeDynamicItemsForReset();
          this.ensureActors(timeline.actorIds);
          this.cameraCtrl.setControlMode('auto', this.getPrimaryActor());
          this.lastLightShifts.clear();
        },
        renderFrame: (targetCanvas, timeSec, dt, snap) => {
          this.renderOfflineFrameToCanvas(targetCanvas, timeSec, dt, snap);
        },
      };

      const res = await recordPartOffline(spec, {
        width: preset.width,
        height: preset.height,
        bitrate: preset.bitrate,
        onProgress,
        shouldCancel,
      });

      if (autoDownload && res.ok && res.blob) {
        triggerBlobDownload(res.blob, res.filename);
      }
      return res;
    } finally {
      this.renderer.setPixelRatio(prevPixelRatio);
      this.renderer.setSize(prevSize.x, prevSize.y, false);
      if (prevMap.id !== this.currentMap.id) {
        this.setMap(prevMap);
      }
      this.timeline = prevTimeline;
      this.resolvedAutoCues.clear();
      this.ensureActors(prevTimeline.actorIds);
      this.cameraCtrl.setControlMode(prevControlMode, this.getPrimaryActor());
      this.currentTime = prevTime;
      this.isPlaying = prevPlaying;
      this.evaluateTimeline(prevTime, 0, true);
      this.renderFrameToCanvases();
      this.offlineRecordingActive = false;
      this.emitSnapshot(true);
    }
  }

  public async recordPartsBatchZipOffline(
    parts: Array<{ id: string; title: string; timeline: CompiledTimeline }>,
    archiveBaseName: string,
    onProgress?: (p: OfflineRenderProgress) => void,
    shouldCancel?: () => boolean,
    autoDownload = true,
    quality: VideoQuality = '1080p'
  ): Promise<OfflineZipResult | null> {
    if (this.offlineRecordingActive || parts.length === 0) return null;
    this.offlineRecordingActive = true;

    const preset = QUALITY_PRESETS[quality] ?? QUALITY_PRESETS['1080p'];
    const prevTime = this.currentTime;
    const prevTimeline = this.timeline;
    const prevMap = this.currentMap;
    const prevPlaying = this.isPlaying;
    const prevControlMode = this.cameraCtrl.getControlState().controlMode;
    const prevSize = new THREE.Vector2();
    const prevPixelRatio = this.renderer.getPixelRatio();
    this.renderer.getSize(prevSize);

    try {
      this.isPlaying = false;
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(preset.width, preset.height, false);

      const specs: OfflinePartSpec[] = parts.map((p) => ({
        id: p.id,
        title: p.title,
        durationSec: p.timeline.duration,
        prepare: () => {
          const targetMapId = p.timeline.scenes[0]?.map;
          if (targetMapId && BUILT_IN_MAPS[targetMapId] && this.currentMap.id !== targetMapId) {
            this.setMap(BUILT_IN_MAPS[targetMapId]);
          }
          this.timeline = p.timeline;
          this.resolvedAutoCues.clear();
          this.lastAppliedSceneId = null;
          this.disposeDynamicItemsForReset();
          this.ensureActors(p.timeline.actorIds);
          this.cameraCtrl.setControlMode('auto', this.getPrimaryActor());
          this.lastLightShifts.clear();
        },
        renderFrame: (targetCanvas, timeSec, dt, snap) => {
          this.renderOfflineFrameToCanvas(targetCanvas, timeSec, dt, snap);
        },
      }));

      const res = await recordPartsCombinedToZip(specs, archiveBaseName, {
        width: preset.width,
        height: preset.height,
        bitrate: preset.bitrate,
        onProgress,
        shouldCancel,
      });

      if (autoDownload && res.ok && res.zipBlob) {
        triggerBlobDownload(res.zipBlob, res.zipFilename);
      }
      return res;
    } finally {
      this.renderer.setPixelRatio(prevPixelRatio);
      this.renderer.setSize(prevSize.x, prevSize.y, false);
      if (prevMap.id !== this.currentMap.id) {
        this.setMap(prevMap);
      }
      this.timeline = prevTimeline;
      this.resolvedAutoCues.clear();
      this.ensureActors(prevTimeline.actorIds);
      this.cameraCtrl.setControlMode(prevControlMode, this.getPrimaryActor());
      this.currentTime = prevTime;
      this.isPlaying = prevPlaying;
      this.evaluateTimeline(prevTime, 0, true);
      this.renderFrameToCanvases();
      this.offlineRecordingActive = false;
      this.emitSnapshot(true);
    }
  }

  public async exportPartsDiagnosticZip(
    parts: Array<{ id: string; title: string; timeline: CompiledTimeline }>,
    archiveBaseName: string,
    onProgress?: (p: OfflineRenderProgress) => void,
    shouldCancel?: () => boolean,
    autoDownload = true,
    skipVideo = false
  ): Promise<DiagnosticPartsZipResult | null> {
    if (this.offlineRecordingActive || parts.length === 0) return null;
    this.offlineRecordingActive = true;

    const prevTime = this.currentTime;
    const prevTimeline = this.timeline;
    const prevMap = this.currentMap;
    const prevPlaying = this.isPlaying;
    const prevControlMode = this.cameraCtrl.getControlState().controlMode;
    const prevSize = new THREE.Vector2();
    const prevPixelRatio = this.renderer.getPixelRatio();
    this.renderer.getSize(prevSize);

    try {
      this.isPlaying = false;
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(OFFLINE_WIDTH, OFFLINE_HEIGHT, false);

      const preparePart = (p: { id: string; title: string; timeline: CompiledTimeline }) => {
        const targetMapId = p.timeline.scenes[0]?.map;
        if (targetMapId && BUILT_IN_MAPS[targetMapId] && this.currentMap.id !== targetMapId) {
          this.setMap(BUILT_IN_MAPS[targetMapId]);
        }
        this.timeline = p.timeline;
        this.resolvedAutoCues.clear();
        this.lastAppliedSceneId = null;
        this.disposeDynamicItemsForReset();
        this.ensureActors(p.timeline.actorIds);
        this.cameraCtrl.setControlMode('auto', this.getPrimaryActor());
        this.lastLightShifts.clear();
      };

      const specs: DiagnosticPartExportSpec[] = parts.map((p) => ({
        id: p.id,
        title: p.title,
        durationSec: p.timeline.duration,
        soundCues: p.timeline.soundCues ?? [],
        prepare: () => {
          preparePart(p);
        },
        review: async () => {
          const r = await this.reviewTimeline(p.timeline);
          return {
            status: r.status,
            statusLabel: r.statusLabel,
            overallScore: r.overallScore,
            errorCount: r.errorCount,
            warnCount: r.warnCount,
            reason: r.reason,
            issues: r.issues.map((it) => ({
              stepIndex: it.stepIndex,
              timeSec: it.timeSec,
              severity: it.severity,
              code: it.code,
              message: it.message,
              fixHint: it.fixHint,
            })),
            cameraReport: r.cameraReport,
          };
        },
        renderFrame: (targetCanvas, timeSec, dt, snap) => {
          this.renderOfflineFrameToCanvas(targetCanvas, timeSec, dt, snap);
        },
      }));

      const res = await exportDiagnosticPartsZip(specs, {
        archiveBaseName,
        onProgress,
        shouldCancel,
        skipVideo,
      });

      if (autoDownload && res.ok && res.zipBlob) {
        triggerBlobDownload(res.zipBlob, res.zipFilename);
      }
      return res;
    } finally {
      this.renderer.setPixelRatio(prevPixelRatio);
      this.renderer.setSize(prevSize.x, prevSize.y, false);
      if (prevMap.id !== this.currentMap.id) {
        this.setMap(prevMap);
      }
      this.timeline = prevTimeline;
      this.resolvedAutoCues.clear();
      this.ensureActors(prevTimeline.actorIds);
      this.cameraCtrl.setControlMode(prevControlMode, this.getPrimaryActor());
      this.currentTime = prevTime;
      this.isPlaying = prevPlaying;
      this.evaluateTimeline(prevTime, 0, true);
      this.renderFrameToCanvases();
      this.offlineRecordingActive = false;
      this.emitSnapshot(true);
    }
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
        if (this.skinDataCache && id === 'mark') {
          actor.applySkinSource(
            this.skinDataCache.canvas as unknown as HTMLCanvasElement,
            this.skinDataCache.width,
            this.skinDataCache.height,
            this.skinDataCache.isLegacy64x32,
            this.skinDataCache.detectedArmModel
          );
          this.skinThumbCache.delete('mark');
        }
        this.scene.add(actor.root);
        this.actors.set(id, actor);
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
    const built = this.dataItems.get(itemId);
    if (built) {
      built.setBitesConsumed(bites);
    }
  };

  private setItemStackCount = (itemId: string, count: number): void => {
    const built = this.dataItems.get(itemId);
    if (built) {
      built.setStackCount(count);
    }
  };

  private disposeDataItems(): void {
    for (const [id, item] of this.dataItems.entries()) {
      item.group.parent?.remove(item.group);
      item.dispose();
      this.world.props.delete(id);
    }
    this.dataItems.clear();
  }

  private disposeDynamicItemsForReset(): void {
    for (const actor of this.actors.values()) {
      for (const slotId of CHARACTER_SLOT_IDS) {
        enforceSingleMeshInSlot(actor, slotId, null);
        actor.slotState[slotId] = null;
      }
      actor.placedProps.clear();
    }
    this.disposeDataItems();
    if (this.currentMap.id === 'showcase_room') {
      this.populateShowcaseRack();
    }
  }

  private disposeUnusedDataItems(): void {
    if (this.gripEditorActive || this.currentMap.id === 'showcase_room') return;

    const referenced = new Set<string>();
    if (this.timeline.initialSurfaces) {
      for (const k of Object.keys(this.timeline.initialSurfaces)) {
        referenced.add(k);
      }
    }
    for (const actor of this.actors.values()) {
      for (const slotId of CHARACTER_SLOT_IDS) {
        const entry = actor.slotState[slotId];
        if (entry) referenced.add(entry.itemId);
      }
      for (const placedId of actor.placedProps.keys()) {
        referenced.add(placedId);
      }
    }

    for (const [id, item] of [...this.dataItems.entries()]) {
      if (!referenced.has(id)) {
        item.group.parent?.remove(item.group);
        item.dispose();
        this.dataItems.delete(id);
        this.world.props.delete(id);
      }
    }
  }

  private getSceneItemsList(): Array<{ itemId: string; location: string; visible: boolean }> {
    const out: Array<{ itemId: string; location: string; visible: boolean }> = [];
    const seen = new Set<THREE.Object3D>();

    for (const actor of this.actors.values()) {
      for (const slotId of CHARACTER_SLOT_IDS) {
        const slotGroup = actor.slots[slotId];
        for (const child of slotGroup.children) {
          if (child === actor.rightGripMarker || child === actor.leftGripMarker) continue;
          if (!child.userData?.isItemObject && child.name !== 'mug') continue;
          seen.add(child);
          const itemId = (child.userData?.itemId as string | undefined) ?? child.name.replace(/^item_/, '');
          out.push({ itemId, location: `${actor.id}.${slotId}`, visible: child.visible });
        }
      }
    }

    for (const prop of this.world.props.values()) {
      if (seen.has(prop.mesh)) continue;
      if (this.dataItems.has(prop.id) || prop.type === 'mug') {
        if (prop.mesh.visible) {
          out.push({
            itemId: prop.id,
            location: this.currentMap.id === 'showcase_room' ? 'витрина/поверхность' : 'поверхность',
            visible: true,
          });
        }
      }
    }
    return out;
  }

  private auditSceneItems(): {
    visibleItemObjectsCount: number;
    expectedSlotAndSurfaceCount: number;
    duplicateHandMeshes: string[];
  } {
    const duplicateHandMeshes: string[] = [];
    const slotIdsSet = new Set<string>();
    const surfaceIdsSet = new Set<string>();

    for (const actor of this.actors.values()) {
      for (const handSlot of ['right_hand', 'left_hand'] as const) {
        const group = actor.slots[handSlot];
        const itemsHere = group.children.filter(
          (c) => c !== actor.rightGripMarker && c !== actor.leftGripMarker && c.visible
        );
        if (itemsHere.length > 1) {
          duplicateHandMeshes.push(
            `${handSlot}: ${itemsHere.map((c) => c.name || 'obj').join('+')}`
          );
        }
      }
      for (const slotId of CHARACTER_SLOT_IDS) {
        const entry = actor.slotState[slotId];
        if (entry) slotIdsSet.add(entry.itemId);
      }
      for (const pId of actor.placedProps.keys()) {
        surfaceIdsSet.add(pId);
      }
    }

    // World static-home movable mug always sits on surface if not held/stowed
    if (this.world.props.has('mug') && !slotIdsSet.has('mug')) {
      surfaceIdsSet.add('mug');
    }
    if (this.timeline.initialSurfaces) {
      for (const itemId of Object.keys(this.timeline.initialSurfaces)) {
        if (!slotIdsSet.has(itemId)) surfaceIdsSet.add(itemId);
      }
    }
    if (this.currentMap.id === 'showcase_room') {
      for (const spot of SHOWCASE_RACK_SPOTS) {
        if (!slotIdsSet.has(spot.itemId)) surfaceIdsSet.add(spot.itemId);
      }
    }

    const visibleItems = this.getSceneItemsList().filter((it) => it.visible);
    return {
      visibleItemObjectsCount: visibleItems.length,
      expectedSlotAndSurfaceCount: slotIdsSet.size + surfaceIdsSet.size,
      duplicateHandMeshes,
    };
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

  private resetWorldAndActors(): void {
    for (const actor of this.actors.values()) {
      for (const slotId of CHARACTER_SLOT_IDS) {
        enforceSingleMeshInSlot(actor, slotId, null);
      }
    }

    for (const prop of this.world.props.values()) {
      if (prop.mesh.parent !== prop.homeParent) {
        prop.homeParent.add(prop.mesh);
      }
      prop.mesh.position.copy(prop.homePosition);
      prop.mesh.rotation.copy(prop.homeRotation);
      prop.mesh.scale.copy(prop.homeScale);
      const isDynamicDataItem = this.dataItems.has(prop.id);
      if (isDynamicDataItem) {
        prop.mesh.visible = this.currentMap.id === 'showcase_room';
        this.dataItems.get(prop.id)?.setBitesConsumed(0);
        this.dataItems.get(prop.id)?.setStackCount(1);
      } else {
        prop.mesh.visible = true;
      }
    }

    const sp = this.world.spawnPoint;
    const initialActors = this.timeline.initialActors;
    let i = 0;
    for (const [actorId, actor] of this.actors.entries()) {
      const init = initialActors?.[actorId];
      if (init && Number.isFinite(init.x) && Number.isFinite(init.z)) {
        actor.resetPose(init.x, init.y ?? sp.y, init.z, init.rotationY ?? sp.rotationY);
      } else {
        actor.resetPose(sp.x - i * 0.9, sp.y, sp.z - i * 0.35, sp.rotationY);
      }
      actor.setExpression('neutral', false);
      i++;
    }
    this.world.setDoorState('door', 0);
    this.world.setDoorState('door_east', 0);
    this.activeBlinkAlpha = 0;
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
    if (activeScene && this.lastAppliedSceneId !== null && activeScene.id !== this.lastAppliedSceneId) {
      // Scene switched: clean up old dynamic items & dispose geometries/materials
      this.disposeDynamicItemsForReset();
    }
    if (activeScene) {
      this.lastAppliedSceneId = activeScene.id;
    }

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
      const actionCtx =
        typeof act.actingGain === 'number'
          ? { ...ctx, actingGain: act.actingGain }
          : ctx;
      def.apply(actor, progress, localTime, act.duration, act.args, actionCtx);
    }

    // Immediately remove & dispose any dynamic item no longer referenced in any slot or surface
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

    // Resolve active cue early so mood-driven lighting, fog, and auto-gaze match the shot
    let activeCue = this.timeline.cameraCues[0];
    for (const cue of this.timeline.cameraCues) {
      if (cue.startTime <= timeSec) {
        activeCue = cue;
      } else {
        break;
      }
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
    const hashActorSeed = (id: string) => {
      let h = 0;
      for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997;
      return h;
    };

    for (const actor of this.actors.values()) {
      const seed = hashActorSeed(actor.id);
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
        // Subtle continuous chest/head breathing for seated or reacting actors
        const breath = Math.sin(timeSec * 2.1 + seed * 0.13);
        actor.bodyPivot.position.y += breath * 0.0055;
        actor.headPivot.rotation.x += breath * 0.01;
      }

      // Deterministic natural blinking (non-destructive: never overwrites actor.activeExpression)
      const shouldSkipBlink = isSleepingOrLying || actor.activeExpression === 'sleepy';
      if (shouldSkipBlink) {
        actor.setBlinkClosed?.(false);
      } else {
        const period = 3.6 + (seed % 7) * 0.27;
        const phase = (timeSec + (seed % 19) * 0.31) % period;
        actor.setBlinkClosed?.(phase >= period - 0.13);
      }
    }

    // Update voxel lighting flicker, apply mood tint to fog/actors/items (min 35% item brightness)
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

      // Apply min-35% mood-tinted light to every item in this actor's slots
      for (const slotId of CHARACTER_SLOT_IDS) {
        const entry = actor.slotState[slotId];
        if (!entry) continue;
        const built = this.dataItems.get(entry.itemId);
        if (built) {
          built.setLightTint(s.r, s.g, s.b);
        } else {
          const prop = this.world.props.get(entry.itemId);
          if (prop) applyPropLightTint(prop.mesh, s.r, s.g, s.b);
        }
      }
    }

    // Apply min-35% mood-tinted light to world mug / surface items too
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

    // Build deterministic cubic particle emitters (sparks, steam, crumbs, dust, smoke)
    this.updateCubicParticlesForTime(timeSec);

    this.applyManualActorOverrides(ctx);

    this.activeBlinkAlpha = maxBlink;

    if (this.actorOutline) {
      const highlightId = this.selectedActorId;
      const highlightActor = highlightId ? this.actors.get(highlightId) ?? null : null;
      const targetActor = highlightActor ?? (this.showActorOutline ? this.getPrimaryActor() : null);
      if (targetActor) {
        this.actorOutlineBox.setFromObject(targetActor.root);
        if (highlightActor) {
          const mat = this.actorOutline.material as THREE.LineBasicMaterial;
          const idx = Array.from(this.actors.keys()).indexOf(highlightActor.id);
          mat.color.set(getActorColor(highlightActor.id, Math.max(0, idx)));
        } else {
          (this.actorOutline.material as THREE.LineBasicMaterial).color.setHex(0xfbbf24);
        }
      }
      this.actorOutline.visible = targetActor !== null;
    }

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
      this.activeCameraEvalFocus = this.getCurrentCueFocusInput(effectiveCmd);
      this.cameraCtrl.setCommand(effectiveCmd, false);
    }

    const cueElapsedSec = activeCue ? Math.max(0, timeSec - activeCue.startTime) : 0;
    this.cameraCtrl.update(
      dt || 0.016,
      this.actors,
      this.resolveTarget,
      snapCamera,
      cueElapsedSec
    );

    // Soft deterministic auto-gaze: look gently toward nearest other actor & avoid dead-on camera stare
    const visibleActors = Array.from(this.actors.values()).filter((a) => a.root.visible);
    const camPos = this.cameraCtrl.camera.position;
    const normAngle = (rad: number) => {
      let a = rad;
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    };
    const clampYaw = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));

    for (const actor of visibleActors) {
      const hasExplicitGazeOrEmote = activeActionsNow.some(
        (a) =>
          a.actor === actor.id &&
          ['look_at', 'turn_to', 'emote', 'sleep', 'lie', 'collapse'].includes(a.action)
      );
      if (hasExplicitGazeOrEmote) continue;

      const bodyYaw = actor.root.rotation.y + actor.bodyPivot.rotation.y;
      let targetYawOffset = actor.headPivot.rotation.y;

      // Nearest active other actor within 8m
      let nearest: MinecraftActor | null = null;
      let bestDist = 8.0;
      for (const other of visibleActors) {
        if (other.id === actor.id) continue;
        const d = Math.hypot(
          other.root.position.x - actor.root.position.x,
          other.root.position.z - actor.root.position.z
        );
        if (d > 0.25 && d < bestDist) {
          bestDist = d;
          nearest = other;
        }
      }

      if (nearest) {
        const dx = nearest.root.position.x - actor.root.position.x;
        const dz = nearest.root.position.z - actor.root.position.z;
        const desiredWorldYaw = Math.atan2(dx, dz);
        const rel = clampYaw(normAngle(desiredWorldYaw - bodyYaw), 0.52);
        targetYawOffset = targetYawOffset * 0.45 + rel * 0.55;
      }

      // Avoid dead-on stare directly into the camera lens (< ~19.5°)
      const cdx = camPos.x - actor.root.position.x;
      const cdz = camPos.z - actor.root.position.z;
      if (Math.hypot(cdx, cdz) > 0.5) {
        const camWorldYaw = Math.atan2(cdx, cdz);
        const headWorldYaw = bodyYaw + targetYawOffset;
        const diffToCam = normAngle(headWorldYaw - camWorldYaw);
        if (Math.abs(diffToCam) < 0.34) {
          const avertSign =
            nearest
              ? Math.sign(
                  normAngle(
                    Math.atan2(
                      nearest.root.position.x - actor.root.position.x,
                      nearest.root.position.z - actor.root.position.z
                    ) - camWorldYaw
                  )
                ) || 1
              : hashActorSeed(actor.id) % 2 === 0
                ? 1
                : -1;
          targetYawOffset = clampYaw(normAngle(camWorldYaw + avertSign * 0.42 - bodyYaw), 0.62);
        }
      }

      actor.headPivot.rotation.y = clampYaw(targetYawOffset, 0.62);
    }
  }

  private renderFrameToCanvases(): void {
    this.renderer.render(this.scene, this.cameraCtrl.camera);

    const w = this.displayCanvas.width;
    const h = this.displayCanvas.height;
    const sub = this.getActiveSubtitle(this.currentTime);

    this.displayCtx.fillStyle = '#050608';
    this.displayCtx.fillRect(0, 0, w, h);
    this.displayCtx.drawImage(this.renderer.domElement, 0, 0, w, h);

    if (this.activeBlinkAlpha > 0.01) {
      this.displayCtx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.92, this.activeBlinkAlpha)})`;
      this.displayCtx.fillRect(0, 0, w, h);
    }

    // Draw subtitles directly onto the canvas itself (no separate HTML subtitle layer)
    drawSubtitlesOnCanvas(this.displayCtx, w, h, sub);

    // Preview-only camera director overlay (never burned into recorded video)
    if (this.cameraOverlayOptions.enabled) {
      const now = performance.now();
      if (!this.liveCameraEval || now - this.lastCameraEvalEmit > 140) {
        this.lastCameraEvalEmit = now;
        this.liveCameraEval = this.evaluateCurrentFrameCamera();
      }
      drawCameraDirectorOverlay(this.displayCtx, w, h, this.liveCameraEval, this.cameraOverlayOptions);
    }

    if (this.recorder.isRecording()) {
      this.recorder.compositeFrame(sub, this.activeBlinkAlpha);
    }
  }

  private updateCubicParticlesForTime(timeSec: number): void {
    const emitters: CubicParticleEmitter[] = [...this.dynamicFxEmitters];

    // 1. Ambient steam over mug when visible on table or held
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

    // 2. Explicit fx events from scenario steps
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
            origin = [actor.root.position.x, actor.root.position.y + 1.05, actor.root.position.z];
          }
        }
        if (origin) {
          emitters.push({
            id: `fx_${fx.stepIndex}_${fx.kind}`,
            kind: fx.kind,
            origin,
            startTime: fx.startTime,
            endTime: fx.endTime,
            intensity: fx.intensity ?? 1.0,
          });
        }
      }
    }

    // 3. Automatic action-driven cubic particles (wrench sparks + lamp flicker, bread crumbs, walk dust)
    for (const act of this.timeline.actions) {
      const actEnd = act.startTime + Math.max(0.2, act.duration);
      const actor = this.actors.get(act.actor);

      // Wrench use on/near a lamp triggers cubic sparks + light flicker
      if (
        act.action === 'use' &&
        act.args?.item === 'wrench' &&
        (act.args?.target === 'lamp' ||
          String(act.args?.target || '').includes('lamp') ||
          act.args?.mode === 'swing')
      ) {
        const targetId = typeof act.args?.target === 'string' ? act.args.target : 'lamp_corner';
        const tgtVec = this.resolveTarget(targetId);
        const sx = tgtVec ? tgtVec.x : actor ? actor.root.position.x + Math.sin(actor.root.rotation.y) * 0.55 : 1.2;
        const sy = tgtVec ? tgtVec.y : actor ? actor.root.position.y + 1.45 : 1.5;
        const sz = tgtVec ? tgtVec.z : actor ? actor.root.position.z + Math.cos(actor.root.rotation.y) * 0.55 : 0.35;

        emitters.push({
          id: `wrench_sparks_${act.stepIndex}`,
          kind: 'sparks',
          origin: [sx, sy, sz],
          startTime: act.startTime + 0.15,
          endTime: actEnd - 0.15,
          intensity: 1.25,
        });

        // Deterministic flicker on targeted lamp while repairing
        if (timeSec >= act.startTime && timeSec <= actEnd) {
          const pulse = Math.sin(timeSec * 37.0) * Math.sin(timeSec * 13.0);
          const lvl = pulse > 0.15 ? 14 : pulse > -0.25 ? 8 : 3;
          this.world.setBlockLightLevel(sx, sy, sz, lvl, 'warm');
        }
      }

      // Bread eating -> cubic bread crumbs
      if (act.action === 'use' && act.args?.mode === 'eat' && actor) {
        emitters.push({
          id: `crumbs_${act.stepIndex}`,
          kind: 'crumbs',
          origin: [actor.root.position.x, actor.root.position.y + 1.42, actor.root.position.z],
          startTime: act.startTime + 0.2,
          endTime: actEnd - 0.1,
          intensity: 1.0,
        });
      }

      // Walking / running -> cubic dust puffs at feet
      if ((act.action === 'walk_to' || act.action === 'walk') && actor && timeSec >= act.startTime && timeSec <= actEnd) {
        emitters.push({
          id: `dust_${act.stepIndex}`,
          kind: 'dust',
          origin: [actor.root.position.x, actor.root.position.y + 0.08, actor.root.position.z],
          startTime: act.startTime,
          endTime: actEnd,
          dir: [Math.sin(actor.root.rotation.y), 0, Math.cos(actor.root.rotation.y)],
          intensity: 0.85,
        });
      }
    }

    this.cubicParticles.update(timeSec, emitters);
  }

  public getVisibleParticleCount(): number {
    return this.cubicParticles.getVisibleCount();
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
    if (!force && now - this.lastSnapshotEmit < 60) return;
    this.lastSnapshotEmit = now;

    const activeScene = this.getActiveScene(this.currentTime);
    const primaryActor = this.actors.get('mark') ?? this.actors.values().next().value;
    this.callbacks.onSnapshot({
      currentTime: this.currentTime,
      duration: this.timeline.duration,
      isPlaying: this.isPlaying,
      activeSubtitle: this.getActiveSubtitle(this.currentTime),
      activeCameraMode: this.cameraCtrl.getActiveMode(),
      cameraControl: this.cameraCtrl.getControlState(),
      showFloorGrid: this.showFloorGrid,
      showActorOutline: this.showActorOutline,
      activeSceneId: activeScene?.id ?? 's1',
      activeTimeOfDay: this.lastAppliedTimeOfDay,
      activeActionLabel: this.getActiveActionLabel(this.currentTime),
      activeExpression: primaryActor?.activeExpression ?? 'neutral',
      isRecording: this.recorder.isRecording(),
      recordingElapsedSec: this.recorder.getElapsedSec(),
      actorSlots: primaryActor ? { ...primaryActor.slotState } : createEmptySlotsState(),
      slotWarnings: primaryActor ? [...primaryActor.slotWarnings] : [],
      sceneItems: this.getSceneItemsList(),
      showGripMarker: this.showGripMarker,
      lightStats: this.world.getLightStats(),
      cameraOverlay: { ...this.cameraOverlayOptions },
      liveCameraEval: this.liveCameraEval,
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
    if (this.offlineRecordingActive) {
      this.scheduleNextFrame();
      return;
    }

    const now = performance.now();
    const dt =
      this.lastFrameTimestamp > 0 ? Math.min(0.1, (now - this.lastFrameTimestamp) / 1000) : 0.016;
    this.lastFrameTimestamp = now;

    let endedThisFrame = false;
    if (this.isPlaying) {
      this.currentTime += dt;
      if (this.currentTime >= this.timeline.duration) {
        this.currentTime = this.timeline.duration;
        this.isPlaying = false;
        endedThisFrame = true;
      }
    }

    if (
      !this.recorder.isRecording() &&
      this.cameraCtrl.getControlState().controlMode === 'free' &&
      this.pressedKeys.size > 0
    ) {
      this.cameraCtrl.applyFreeMove(this.pressedKeys, dt);
    }

    const hasActiveManualMotion = this.advanceManualActors(dt);
    const snap = this.pendingSnapCamera;
    this.pendingSnapCamera = false;
    if (this.gripEditorActive) {
      this.cameraCtrl.update(dt || 0.016, this.actors, this.resolveTarget, snap);
    } else if (this.isPlaying || hasActiveManualMotion || snap || this.manualActors.size > 0) {
      this.evaluateTimeline(this.currentTime, dt, snap);
    }

    if (this.isPlaying || endedThisFrame) {
      this.selfCheck.sample(
        this.currentTime,
        this.actors,
        this.world.props,
        this.world.colliders,
        this.auditSceneItems()
      );
      if (now - this.lastCheckEmit > 250 || endedThisFrame) {
        this.lastCheckEmit = now;
        this.callbacks.onSelfCheckUpdate(this.selfCheck.getState());
      }
    }

    this.renderFrameToCanvases();

    // Auto-stop and download WebM recording at end of scenario
    if (endedThisFrame && this.recorder.isRecording()) {
      void this.stopRecording();
    } else if (this.isPlaying || endedThisFrame || this.recorder.isRecording()) {
      this.emitSnapshot(endedThisFrame);
    }

    this.scheduleNextFrame();
  };

  // --- Multi-Actor Manual Control & Action Recording API ---

  private getActorSkinThumb(actorId: string): string | null {
    const cached = this.skinThumbCache.get(actorId);
    if (cached) return cached;
    if (actorId === 'mark' && this.skinDataCache) {
      try {
        const c = document.createElement('canvas');
        c.width = 24;
        c.height = 24;
        const cx = c.getContext('2d');
        if (!cx) return null;
        cx.imageSmoothingEnabled = false;
        const sh = this.skinDataCache.height >= 64 ? 64 : 32;
        const sx = Math.round((8 / 64) * this.skinDataCache.width);
        const sy = Math.round((8 / sh) * this.skinDataCache.height);
        const sw = Math.round((8 / 64) * this.skinDataCache.width);
        const sH = Math.round((8 / sh) * this.skinDataCache.height);
        cx.drawImage(this.skinDataCache.canvas as unknown as CanvasImageSource, sx, sy, sw, sH, 0, 0, 24, 24);
        const url = c.toDataURL('image/png');
        this.skinThumbCache.set(actorId, url);
        return url;
      } catch {
        return null;
      }
    }
    return null;
  }

  public getActorsSummary(): ActorSummary[] {
    const out: ActorSummary[] = [];
    let idx = 0;
    for (const actor of this.actors.values()) {
      const m = this.manualActors.get(actor.id);
      out.push({
        id: actor.id,
        displayName: actor.displayName,
        color: getActorColor(actor.id, idx),
        position: [
          Number(actor.root.position.x.toFixed(2)),
          Number(actor.root.position.y.toFixed(2)),
          Number(actor.root.position.z.toFixed(2)),
        ],
        rotationY: Number(actor.root.rotation.y.toFixed(2)),
        posture: m?.posture ?? 'stand',
        expression: m?.expression ?? actor.activeExpression ?? 'neutral',
        heldItemId: m?.heldItemId ?? actor.holdingPropId ?? null,
        heldHand: m?.heldHand ?? (actor.holdingPropId ? actor.holdingPropHand : null),
        activeEmoteId: m?.emote?.id ?? null,
        lookTarget: typeof m?.lookTarget === 'string' ? m.lookTarget : null,
        skinThumbUrl: this.getActorSkinThumb(actor.id),
        hasManualOverride: Boolean(m),
      });
      idx++;
    }
    return out;
  }

  public getSelectedActorId(): string | null {
    return this.selectedActorId;
  }

  public getScenePropIds(): string[] {
    return Array.from(this.world.props.keys());
  }

  public selectActor(actorId: string | null): void {
    this.selectedActorId = actorId && this.actors.has(actorId) ? actorId : null;
    this.evaluateTimeline(this.currentTime, 0, false);
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  public setManualInteractionMode(mode: ManualInteractionMode): void {
    this.manualMode = mode;
    this.displayCanvas.style.cursor = mode === 'walk_to' ? 'crosshair' : mode === 'look_at' ? 'cell' : 'default';
  }

  public setManualRecordingActive(active: boolean): void {
    this.manualRecordingActive = active;
    if (active) {
      this.manualRecordStartMs = performance.now();
    }
  }

  public getRecordedManualSteps(): RecordedManualStep[] {
    return [...this.recordedManualSteps];
  }

  public clearRecordedManualSteps(): void {
    this.recordedManualSteps = [];
  }

  public clearManualActorOverrides(): void {
    this.manualActors.clear();
    this.evaluateTimeline(this.currentTime, 0, true);
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
  }

  private advanceManualActors(dt: number): boolean {
    if (this.manualActors.size === 0) return false;
    let active = false;
    for (const st of this.manualActors.values()) {
      if (st.walk) {
        st.walk.t += dt;
        const p = Math.min(1, st.walk.t / Math.max(0.05, st.walk.dur));
        st.pos = [
          st.walk.from[0] + (st.walk.to[0] - st.walk.from[0]) * p,
          st.walk.from[1] + (st.walk.to[1] - st.walk.from[1]) * p,
          st.walk.from[2] + (st.walk.to[2] - st.walk.from[2]) * p,
        ];
        if (p >= 1) st.walk = undefined;
        else active = true;
      }
      if (st.turn) {
        st.turn.t += dt;
        const p = Math.min(1, st.turn.t / Math.max(0.05, st.turn.dur));
        st.rotY = st.turn.from + (st.turn.to - st.turn.from) * p;
        if (p >= 1) st.turn = undefined;
        else active = true;
      }
      if (st.jump) {
        st.jump.t += dt;
        if (st.jump.t >= st.jump.dur) st.jump = undefined;
        else active = true;
      }
      if (st.emote) {
        st.emote.t += dt * st.emote.speed;
        if (st.emote.t >= st.emote.dur) st.emote = undefined;
        else active = true;
      }
    }
    return active;
  }

  private applyManualActorOverrides(ctx: AnimationContext): void {
    if (this.manualActors.size === 0) return;

    for (const [actorId, st] of this.manualActors.entries()) {
      const actor = this.actors.get(actorId);
      if (!actor) continue;

      if (st.pos) {
        actor.root.position.set(st.pos[0], st.pos[1], st.pos[2]);
      }
      if (typeof st.rotY === 'number') {
        actor.root.rotation.y = st.rotY;
      }
      if (st.walk) {
        const p = Math.min(1, st.walk.t / Math.max(0.05, st.walk.dur));
        const dx = st.walk.to[0] - st.walk.from[0];
        const dz = st.walk.to[2] - st.walk.from[2];
        if (Math.hypot(dx, dz) > 0.02) {
          actor.root.rotation.y = Math.atan2(dx, dz);
        }
        const swing = Math.sin(p * Math.PI * Math.max(2, Math.round(st.walk.dur * 3.5))) * 0.55;
        actor.leftLegPivot.rotation.x = swing;
        actor.rightLegPivot.rotation.x = -swing;
        actor.leftArmPivot.rotation.x = -swing * 0.7;
        actor.rightArmPivot.rotation.x = swing * 0.7;
      } else if (st.posture === 'sit') {
        actor.bodyPivot.position.y -= 0.28;
        actor.leftLegPivot.rotation.x = -Math.PI / 2.2;
        actor.rightLegPivot.rotation.x = -Math.PI / 2.2;
      }
      if (st.jump) {
        const p = Math.min(1, st.jump.t / Math.max(0.05, st.jump.dur));
        actor.root.position.y += Math.sin(p * Math.PI) * 0.75;
      }
      if (st.emote && ANIMATIONS.emote) {
        const p = Math.min(1, st.emote.t / Math.max(0.1, st.emote.dur));
        ANIMATIONS.emote.apply(
          actor,
          p,
          st.emote.t,
          st.emote.dur,
          { name: st.emote.id, mirror: st.emote.mirror, speed: st.emote.speed },
          ctx
        );
      }
      if (st.expression) {
        actor.setExpression(st.expression, st.expression === 'talk');
      }
      if (st.lookTarget) {
        const tgt = this.resolveTarget(st.lookTarget);
        if (tgt) {
          const dx = tgt.x - actor.root.position.x;
          const dy = tgt.y - (actor.root.position.y + 1.48);
          const dz = tgt.z - actor.root.position.z;
          const targetYaw = Math.atan2(dx, dz);
          let relYaw = targetYaw - actor.root.rotation.y;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          actor.headPivot.rotation.y = Math.max(-0.95, Math.min(0.95, relYaw));
          const horiz = Math.max(0.2, Math.hypot(dx, dz));
          actor.headPivot.rotation.x = Math.max(-0.55, Math.min(0.55, -Math.atan2(dy, horiz)));
        }
      }
      if (st.heldItemId) {
        const hand = st.heldHand ?? 'right';
        const profile = gripStore.getProfile(st.heldItemId, undefined, hand);
        const applied = applyGripProfileToActor(actor, st.heldItemId, profile, ctx, 1);
        if (applied) {
          if (profile.hand === 'right') {
            actor.slotState.right_hand = { itemId: st.heldItemId, count: 1, profileName: profile.name };
          } else if (profile.hand === 'left') {
            actor.slotState.left_hand = { itemId: st.heldItemId, count: 1, profileName: profile.name };
          } else {
            actor.slotState.right_hand = { itemId: st.heldItemId, count: 1, profileName: profile.name };
            actor.slotState.left_hand = {
              itemId: st.heldItemId,
              count: 1,
              profileName: profile.name,
              occupiedByBothFrom: 'right_hand',
            };
          }
          syncPrimaryHeldPointer(actor);
        }
      }
    }
  }

  public issueActorCommand(actorId: string, cmd: ManualActorCommand): RecordedManualStep | null {
    const actor = this.actors.get(actorId);
    if (!actor) return null;

    let st = this.manualActors.get(actorId);
    if (!st) {
      st = {
        pos: [actor.root.position.x, actor.root.position.y, actor.root.position.z],
        rotY: actor.root.rotation.y,
        posture: 'stand',
      };
      this.manualActors.set(actorId, st);
    }

    let step: RecordedManualStep | null = null;
    const relTime = this.manualRecordingActive
      ? Number(((performance.now() - this.manualRecordStartMs) / 1000).toFixed(2))
      : Number(this.currentTime.toFixed(2));

    switch (cmd.type) {
      case 'walk_to': {
        const from: [number, number, number] = st.pos
          ? [...st.pos]
          : [actor.root.position.x, actor.root.position.y, actor.root.position.z];
        const dist = Math.hypot(cmd.x - from[0], cmd.z - from[2]);
        st.walk = {
          from,
          to: [cmd.x, cmd.y, cmd.z],
          t: 0,
          dur: Math.max(0.35, Math.min(4.0, dist / 2.2)),
        };
        st.posture = 'stand';
        step = { time: relTime, actor: actorId, action: 'walk_to', args: { target: [cmd.x, cmd.y, cmd.z] } };
        break;
      }
      case 'look_at': {
        st.lookTarget = cmd.target;
        step = { time: relTime, actor: actorId, action: 'look_at', args: { target: cmd.target } };
        break;
      }
      case 'sit': {
        st.posture = 'sit';
        st.walk = undefined;
        step = { time: relTime, actor: actorId, action: 'sit', args: {} };
        break;
      }
      case 'stand': {
        st.posture = 'stand';
        step = { time: relTime, actor: actorId, action: 'stand', args: {} };
        break;
      }
      case 'jump': {
        st.jump = { t: 0, dur: 0.6 };
        st.posture = 'stand';
        step = { time: relTime, actor: actorId, action: 'jump', args: {} };
        break;
      }
      case 'turn': {
        const from = typeof st.rotY === 'number' ? st.rotY : actor.root.rotation.y;
        const deltaRad = (cmd.deltaDeg * Math.PI) / 180;
        st.turn = { from, to: from + deltaRad, t: 0, dur: 0.35 };
        step = { time: relTime, actor: actorId, action: 'turn', args: { angleDeg: cmd.deltaDeg } };
        break;
      }
      case 'emote': {
        st.emote = { id: cmd.emoteId, mirror: cmd.mirror, speed: cmd.speed ?? 1, t: 0, dur: 2.4 };
        void emoteLibraryStore.ensureEmoteLoaded(cmd.emoteId);
        step = {
          time: relTime,
          actor: actorId,
          action: 'emote',
          args: { name: cmd.emoteId, mirror: cmd.mirror, speed: cmd.speed ?? 1 },
        };
        break;
      }
      case 'expression': {
        st.expression = cmd.expression;
        step = { time: relTime, actor: actorId, action: 'expression', args: { name: cmd.expression } };
        break;
      }
      case 'hold_prop': {
        st.heldItemId = cmd.itemId;
        st.heldHand = cmd.hand;
        step = {
          time: relTime,
          actor: actorId,
          action: 'pick_up',
          args: { item: cmd.itemId, hand: cmd.hand },
        };
        break;
      }
      case 'clear_prop': {
        st.heldItemId = null;
        st.heldHand = null;
        step = { time: relTime, actor: actorId, action: 'put_down', args: {} };
        break;
      }
    }

    if (this.manualRecordingActive && step) {
      this.recordedManualSteps.push(step);
    }

    this.evaluateTimeline(this.currentTime, 0, false);
    this.renderFrameToCanvases();
    this.emitSnapshot(true);
    return step;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.displayCanvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.displayCanvas.removeEventListener('wheel', this.handleWheel);
    this.displayCanvas.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    if (this.floorGrid) {
      this.scene.remove(this.floorGrid);
      this.floorGrid.geometry.dispose();
      const mat = this.floorGrid.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else {
        mat.dispose();
      }
      this.floorGrid = null;
    }

    if (this.actorOutline) {
      this.scene.remove(this.actorOutline);
      this.actorOutline.geometry.dispose();
      (this.actorOutline.material as THREE.Material).dispose();
      this.actorOutline = null;
    }

    if (this.unsubscribeGripStore) {
      this.unsubscribeGripStore();
      this.unsubscribeGripStore = null;
    }

    if (this.itemAnchorMarker) {
      this.itemAnchorMarker.parent?.remove(this.itemAnchorMarker);
      this.itemAnchorMarker.geometry.dispose();
      (this.itemAnchorMarker.material as THREE.Material).dispose();
      this.itemAnchorMarker = null;
    }

    this.recorder.dispose();
    this.cubicParticles.dispose();
    this.scene.remove(this.cubicParticles.group);
    this.disposeDataItems();

    for (const actor of this.actors.values()) {
      actor.dispose();
    }
    this.actors.clear();

    this.world.dispose();
    this.currentPack.dispose();
    this.renderer.dispose();

    if (this.displayCanvas.parentNode === this.container) {
      this.container.removeChild(this.displayCanvas);
    }
  }
}
