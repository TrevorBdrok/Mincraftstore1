import { Download, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SkinArmModel } from './actors/types';
import type {
  ControlCameraMode,
  SideReference,
  SideViewPreset,
} from './camera/cameraController';
import {
  exportDiagnosticsZip,
  type DiagnosticsSceneSpec,
} from './diagnostics/exportDiagnostics';
import {
  runGripSelfCheckReport,
  type GripSelfCheckReport,
} from './diagnostics/gripSelfCheck';
import {
  downloadReportJson,
  type SelfCheckReport,
  type SelfCheckState,
} from './diagnostics/selfCheck';
import { StoryPlayerEngine, type EngineSnapshot } from './engine/StoryPlayerEngine';
import { gripStore } from './props/gripStore';
import { createEmptySlotsState, type GripProfile } from './props/gripTypes';
import { directionRulesStore } from './camera-director/directionRulesStore';
import type { DirectorAutoFixResult } from './camera-director/directorReview';
import type {
  CameraOverlayOptions,
  StoryCameraReport,
} from './camera-director/types';
import { emoteLibraryStore } from './emotes';
import { propCatalog } from './catalog/propCatalog';
import type {
  ActorSummary,
  ManualActorCommand,
  ManualInteractionMode,
  RecordedManualStep,
} from './actors/actorControlTypes';
import {
  triggerBlobDownload,
  type OfflineRenderProgress,
  type VideoQuality,
} from './recorder/offlineRecorder';
import {
  runParallelRenderQueue,
  type ParallelRenderSnapshot,
} from './recorder/parallelRenderer';
import type { RecordedVideoInfo } from './recorder/videoRecorder';
import { compileScenarioFromJson } from './scenario-runner/compileScenario';
import { DEFAULT_SCENARIO_JSON } from './scenario-runner/defaultScenario';
import { SHOWCASE_SCENARIO } from './scenario-runner/showcaseScenario';
import { TEST_SCENES, type TestScenePreset } from './scenario-runner/testScenes';
import type { ScenarioData, ScenarioWarning } from './scenario-runner/types';
import { AssetToolbar } from './ui/AssetToolbar';
import { CameraToolbar } from './ui/CameraToolbar';
import type { DirectorTestSummary } from './ui/CameraDirectorPanel';
import { ControlBar } from './ui/ControlBar';
import { PlayerViewport } from './ui/PlayerViewport';
import { RenderWorkerView } from './ui/RenderWorkerView';
import { ScenarioPanel, type RightPanelTab } from './ui/ScenarioPanel';
import type { ReferenceFrameEntry, ReferenceLabel, ReferenceReason } from './camera-director/referencesStore';
import type { StoryPartFile } from './story/storyTypes';
import { formatPartFilename } from './story/storyLoader';
import { parseMapJson, ROOM_01 } from './world/maps/room01';
import {
  createBuiltInTexturePack,
  loadBundledFinlandPack,
  loadTexturePackFromFiles,
} from './world/texturePacks';
import type { TimeOfDay } from './world/types';

const INITIAL_SELF_CHECK: SelfCheckState = {
  summary: {
    maxFootSlipM: 0,
    avgFootSlipM: 0,
    footSlipSamples: 0,
    maxPropDistanceM: 0,
    collisionCount: 0,
    sitStandCollisionCount: 0,
    pathBlockedCount: 0,
    slotErrorCount: 0,
    sceneMismatchCount: 0,
    unknownActionCount: 0,
    totalChecksRun: 0,
    completedFullSweep: false,
  },
  issues: [],
};

export default function App() {
  const workerParams = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const sp = new URLSearchParams(window.location.search);
    const renderPart = sp.get('render');
    if (!renderPart) return null;
    const qRaw = sp.get('quality');
    const quality: VideoQuality = qRaw === '1080p' ? '1080p' : '720p';
    const workerSlot = Math.max(1, Number(sp.get('worker') || 1) || 1);
    const channelId = sp.get('channel') || `msp_render_${renderPart}`;
    const autoStart = sp.get('auto') === '1';
    return { partId: renderPart, quality, workerSlot, channelId, autoStart };
  }, []);

  if (workerParams) {
    return (
      <RenderWorkerView
        partId={workerParams.partId}
        quality={workerParams.quality}
        workerSlot={workerParams.workerSlot}
        channelId={workerParams.channelId}
        autoStart={workerParams.autoStart}
      />
    );
  }

  return <MainStoryPlayerApp />;
}

function MainStoryPlayerApp() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<StoryPlayerEngine | null>(null);

  const [jsonText, setJsonText] = useState(DEFAULT_SCENARIO_JSON);
  const [timeline, setTimeline] = useState(() => compileScenarioFromJson(DEFAULT_SCENARIO_JSON));
  const [worldWarnings, setWorldWarnings] = useState<ScenarioWarning[]>([]);
  const [selfCheck, setSelfCheck] = useState<SelfCheckState>(INITIAL_SELF_CHECK);
  const [activeTestId, setActiveTestId] = useState<string | null>(null);
  const [testReports, setTestReports] = useState<Record<string, SelfCheckReport>>({});
  const [contextError, setContextError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedPackId, setSelectedPackId] = useState('finlandpack');
  const [customPackName, setCustomPackName] = useState<string | null>(null);
  const [armModel, setArmModel] = useState<SkinArmModel>('classic');
  const [activeMapName, setActiveMapName] = useState(ROOM_01.name);

  const [rightTab, setRightTab] = useState<RightPanelTab>('tests');
  const [gripItemId, setGripItemId] = useState('sword');
  const gripItemIdRef = useRef('sword');
  const [gripProfileName, setGripProfileName] = useState('idle_down');
  const [gripProfile, setGripProfile] = useState<GripProfile>(() =>
    gripStore.getProfile('sword', 'idle_down')
  );
  const [gripStackCount, setGripStackCount] = useState(1);
  const [gripReport, setGripReport] = useState<GripSelfCheckReport | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [lastRecordedVideo, setLastRecordedVideo] = useState<RecordedVideoInfo | null>(null);
  const [cameraReport, setCameraReport] = useState<StoryCameraReport | null>(null);
  const [offlineProgress, setOfflineProgress] = useState<OfflineRenderProgress | null>(null);
  const [parallelProgress, setParallelProgress] = useState<ParallelRenderSnapshot | null>(null);
  const [popupBlockedNotice, setPopupBlockedNotice] = useState(false);
  const [currentRoomId, setCurrentRoomId] = useState<string>('station_dining');
  const [actorsSummary, setActorsSummary] = useState<ActorSummary[]>([]);
  const [selectedActorId, setSelectedActorId] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState<ManualInteractionMode>('none');
  const [manualRecordingActive, setManualRecordingActive] = useState(false);
  const [recordedManualSteps, setRecordedManualSteps] = useState<RecordedManualStep[]>([]);
  const [scenePropIds, setScenePropIds] = useState<string[]>([]);
  const cancelOfflineRef = useRef(false);

  const syncActorsUi = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setActorsSummary(engine.getActorsSummary());
    setSelectedActorId(engine.getSelectedActorId());
    setScenePropIds(engine.getScenePropIds());
    setRecordedManualSteps(engine.getRecordedManualSteps());
  }, []);

  useEffect(() => {
    void directionRulesStore.load();
    void emoteLibraryStore.loadIndex();
    void propCatalog.loadFromServer();
  }, []);

  useEffect(() => {
    gripItemIdRef.current = gripItemId;
  }, [gripItemId]);

  const [snapshot, setSnapshot] = useState<EngineSnapshot>({
    currentTime: 0,
    duration: timeline.duration,
    isPlaying: false,
    activeSubtitle: timeline.subtitles[0]?.startTime === 0 ? timeline.subtitles[0] : null,
    activeCameraMode: 'wide',
    cameraControl: {
      controlMode: 'auto',
      orbitFollowActor: true,
      sidePreset: 'three_quarter',
      sideReference: 'actor',
    },
    showFloorGrid: false,
    showActorOutline: false,
    activeSceneId: timeline.scenes[0]?.id ?? 's1',
    activeTimeOfDay: timeline.scenes[0]?.timeOfDay ?? 'night',
    activeActionLabel: null,
    activeExpression: 'neutral',
    isRecording: false,
    recordingElapsedSec: 0,
    actorSlots: createEmptySlotsState(),
    slotWarnings: [],
    sceneItems: [],
    showGripMarker: false,
    lightStats: { sourceCount: 0, maxBlockLight: 0, maxSkyLight: 0, activeFlickers: 0 },
    cameraOverlay: {
      enabled: false,
      showBoxes: true,
      showThirds: true,
      showSymmetry: true,
      showMetrics: true,
    },
    liveCameraEval: null,
  });

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new StoryPlayerEngine(container, timeline, {
      onSnapshot: (snap) => {
        setSnapshot(snap);
        if (engineRef.current) {
          setActorsSummary(engineRef.current.getActorsSummary());
          setScenePropIds(engineRef.current.getScenePropIds());
        }
      },
      onWorldWarnings: (msgs) => {
        setWorldWarnings(
          msgs.map((message, i) => ({
            id: `world_${i}_${message}`,
            kind: 'missing_block',
            message,
          }))
        );
      },
      onSelfCheckUpdate: (state) => setSelfCheck(state),
      onArmModelDetected: (model) => setArmModel(model),
      onMapChanged: (name) => {
        setActiveMapName(name);
        if (engineRef.current) {
          setCurrentRoomId(engineRef.current.getCurrentRoomId());
        }
      },
      onRecordingFinished: (res) => {
        if (res.ok && res.video) {
          setLastRecordedVideo(res.video);
          const mb = (res.video.sizeBytes / (1024 * 1024)).toFixed(1);
          setNotice(
            res.downloaded
              ? `Запись готова (${mb} МБ). Если файл не сохранился сам, нажмите «Скачать видео» под плеером.`
              : `Запись готова (${mb} МБ). Автоскачивание заблокировано — нажмите «Скачать видео» под плеером.`
          );
        } else {
          setNotice(res.error || 'Не удалось сохранить видеофайл.');
        }
      },
      onContextError: (err) => setContextError(err),
      onGripEditorOffsetDrag: (nextOffset) => {
        setGripProfile((prev) => {
          const updated: GripProfile = { ...prev, offset: nextOffset };
          gripStore.upsertProfile(gripItemIdRef.current, updated);
          return updated;
        });
      },
    });

    engineRef.current = engine;
    setCurrentRoomId(engine.getCurrentRoomId());
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Initialize WebGL renderer strictly once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gripEditorActiveRef = useRef(false);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (rightTab === 'grips') {
      if (!gripEditorActiveRef.current) {
        gripEditorActiveRef.current = true;
        engine.enterGripEditor(gripItemId, gripProfile, gripStackCount);
        setGripReport((prev) => prev ?? runGripSelfCheckReport());
      }
    } else if (gripEditorActiveRef.current) {
      gripEditorActiveRef.current = false;
      engine.exitGripEditor();
    }
    // Only toggle editor lifecycle on tab changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rightTab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space' && !snapshot.isRecording) {
        e.preventDefault();
        if (snapshot.isPlaying) {
          engineRef.current?.pause();
        } else {
          engineRef.current?.play();
        }
      } else if ((e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') && !snapshot.isRecording) {
        engineRef.current?.restart();
      } else if (!snapshot.isRecording && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (rightTab === 'studio' || rightTab === 'tests') return; // Keys 1–9 reserved for ActorsPanel
        if (e.key === '1') engineRef.current?.setControlCameraMode('auto');
        else if (e.key === '2') engineRef.current?.setControlCameraMode('orbit');
        else if (e.key === '3') engineRef.current?.setControlCameraMode('free');
        else if (e.key === '4') engineRef.current?.setControlCameraMode('side');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snapshot.isPlaying, snapshot.isRecording, rightTab]);

  const allWarnings = useMemo(
    () => [...timeline.warnings, ...worldWarnings],
    [timeline.warnings, worldWarnings]
  );

  const cameraMarkers = useMemo(
    () => timeline.cameraCues.map((c) => ({ time: c.startTime, mode: c.command.mode })),
    [timeline.cameraCues]
  );

  const handlePlayPause = useCallback(() => {
    if (snapshot.isPlaying) {
      engineRef.current?.pause();
    } else {
      engineRef.current?.play();
    }
  }, [snapshot.isPlaying]);

  const handleRestart = useCallback(() => {
    engineRef.current?.restart();
  }, []);

  const handleSeek = useCallback((timeSec: number) => {
    engineRef.current?.seek(timeSec);
  }, []);

  const handleApplyScenario = useCallback(() => {
    const compiled = compileScenarioFromJson(jsonText);
    setActiveTestId(null);
    setTimeline(compiled);
    engineRef.current?.setTimeline(compiled, true);
    if (compiled.warnings.length > 0) {
      setNotice(`Сценарий применён с предупреждениями (${compiled.warnings.length}).`);
    } else {
      setNotice(`Сценарий «${compiled.title}» загружен (${compiled.duration.toFixed(1)} с).`);
    }
  }, [jsonText]);

  const handleFormatJson = useCallback(() => {
    try {
      const parsed = JSON.parse(jsonText);
      setJsonText(JSON.stringify(parsed, null, 2));
    } catch {
      setNotice('Не удалось отформатировать: проверьте синтаксис JSON.');
    }
  }, [jsonText]);

  const handleLoadSample = useCallback(() => {
    setActiveTestId(null);
    setJsonText(DEFAULT_SCENARIO_JSON);
    const compiled = compileScenarioFromJson(DEFAULT_SCENARIO_JSON);
    setTimeline(compiled);
    engineRef.current?.setTimeline(compiled, true);
    setNotice('Загружен базовый сценарий.');
  }, []);

  const handleSelectTestScene = useCallback((preset: TestScenePreset) => {
    const raw = JSON.stringify(preset.scenario, null, 2);
    const compiled = compileScenarioFromJson(raw);
    setActiveTestId(preset.id);
    setJsonText(raw);
    setTimeline(compiled);
    const engine = engineRef.current;
    if (engine) {
      engine.setTimeline(compiled, true);
      engine.applyTestSceneOrbit();
      const report = engine.runFullSelfCheck();
      setTestReports((prev) => ({ ...prev, [preset.id]: report }));
      engine.play();
      setNotice(
        report.issues.length === 0
          ? `${preset.id}: проверка пройдена (${report.summary.totalChecksRun} проверок).`
          : `${preset.id}: найдено замечаний — ${report.issues.length}.`
      );
    }
  }, []);

  const handleRunAllTests = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const nextReports: Record<string, SelfCheckReport> = {};
    let passedCount = 0;
    let failedCount = 0;
    for (const preset of TEST_SCENES) {
      const compiled = compileScenarioFromJson(JSON.stringify(preset.scenario));
      const report = engine.runFullSelfCheck(compiled);
      nextReports[preset.id] = report;
      if (report.issues.length === 0) passedCount++;
      else failedCount++;
    }
    setTestReports(nextReports);
    setNotice(`Прогон всех тестов завершён: ${passedCount} пройдено, ${failedCount} с замечаниями.`);
  }, []);

  const handleSelectBuiltInPack = useCallback(async (packId: string) => {
    if (packId === 'custom') return;
    setSelectedPackId(packId);
    if (packId === 'finlandpack') {
      const pack = await loadBundledFinlandPack();
      engineRef.current?.setTexturePack(pack);
    } else {
      const pack = createBuiltInTexturePack(packId);
      engineRef.current?.setTexturePack(pack);
    }
  }, []);

  const handleUploadTextureFolder = useCallback(
    async (files: FileList) => {
      const fallback = selectedPackId === 'custom' ? 'classic' : selectedPackId;
      const { pack, loadedNames } = await loadTexturePackFromFiles(files, fallback);
      if (loadedNames.length === 0) {
        pack.dispose();
        setNotice('В папке не найдено подходящих текстур Minecraft (или terrain.png).');
        return;
      }
      engineRef.current?.setTexturePack(pack);
      setCustomPackName(pack.name);
      setSelectedPackId('custom');
      setNotice(`Загружено текстур: ${loadedNames.length}`);
    },
    [selectedPackId]
  );

  const handleUploadSkin = useCallback(async (file: File) => {
    try {
      const detected = await engineRef.current?.applySkinFile(file, 'mark');
      setNotice(
        `Скин «${file.name}» применён (${detected === 'slim' ? 'Slim 3px' : 'Classic 4px'}).`
      );
    } catch {
      setNotice('Не удалось загрузить файл скина. Используйте PNG 64×64 или 64×32.');
    }
  }, []);

  const handleSelectArmModel = useCallback((model: SkinArmModel) => {
    setArmModel(model);
    engineRef.current?.setArmModel(model, 'mark');
  }, []);

  const handleUploadMapJson = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const { map, error } = parseMapJson(text);
      if (error || !map) {
        setNotice(error || 'Ошибка загрузки карты.');
        return;
      }
      engineRef.current?.setMap(map);
      setActiveMapName(map.name);
      setNotice(`Карта «${map.name}» загружена (${map.blocks.length} блоков).`);
    } catch {
      setNotice('Не удалось прочитать файл карты JSON.');
    }
  }, []);

  const handleSelectTimeOfDay = useCallback((t: TimeOfDay) => {
    engineRef.current?.setTimeOfDayOverride(t);
  }, []);

  const handleRunFullCheck = useCallback(() => {
    const report = engineRef.current?.runFullSelfCheck();
    if (!report) return;
    if (activeTestId) {
      setTestReports((prev) => ({ ...prev, [activeTestId]: report }));
    }
    setNotice(
      report.issues.length === 0
        ? `Проверка завершена: проблем не найдено (скольжение ${(report.summary.maxFootSlipM * 100).toFixed(2)} см).`
        : `Проверка завершена: найдено проблем — ${report.issues.length}.`
    );
  }, [activeTestId]);

  const handleDownloadReport = useCallback(() => {
    const report = engineRef.current?.getCurrentSelfCheckReport();
    if (!report) return;
    downloadReportJson(report);
    setNotice('Отчёт самопроверки скачан в формате JSON.');
  }, []);

  const handleCancelOfflineRecord = useCallback(() => {
    cancelOfflineRef.current = true;
    setNotice('Остановка покадровой записи…');
  }, []);

  const handleRecordClick = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (offlineProgress) {
      cancelOfflineRef.current = true;
      setNotice('Остановка покадровой записи…');
      return;
    }
    if (snapshot.isRecording) {
      void engine.stopRecording();
      return;
    }
    setLastRecordedVideo(null);
    cancelOfflineRef.current = false;
    setNotice('Покадровая запись начата (1920×1080, 30 fps, фиксированный dt = 1/30 с)…');
    void (async () => {
      try {
        const res = await engine.recordTimelineOffline(
          engine.getCurrentTimeline(),
          activeTestId || 'minecraft-story',
          timeline.title,
          (p) => setOfflineProgress(p),
          () => cancelOfflineRef.current,
          true
        );
        if (!res) return;
        if (res.cancelled) {
          setNotice('Запись отменена.');
        } else if (res.ok && res.blob && res.url) {
          setLastRecordedVideo({
            blob: res.blob,
            url: res.url,
            filename: res.filename,
            sizeBytes: res.sizeBytes,
            durationSec: res.recordedDurationSec,
            mimeType: res.blob.type || 'video/webm',
          });
          setNotice(
            `Готово: ${res.filename} (${res.frameCount} кадров, ${res.recordedDurationSec.toFixed(2)} с, ${(res.sizeBytes / (1024 * 1024)).toFixed(2)} МБ, ${res.encoder}).`
          );
        } else {
          setNotice(res.error || 'Не удалось записать видео.');
        }
      } finally {
        setOfflineProgress(null);
        cancelOfflineRef.current = false;
      }
    })();
  }, [activeTestId, offlineProgress, snapshot.isRecording, timeline.title]);

  const handleDismissRecording = useCallback(() => {
    engineRef.current?.clearLastRecording();
    setLastRecordedVideo(null);
  }, []);

  const handleSelectCameraMode = useCallback((mode: ControlCameraMode) => {
    engineRef.current?.setControlCameraMode(mode);
  }, []);

  const handleToggleOrbitFollow = useCallback((follow: boolean) => {
    engineRef.current?.setOrbitFollowActor(follow);
  }, []);

  const handleSelectSidePreset = useCallback((preset: SideViewPreset) => {
    engineRef.current?.setSidePreset(preset);
  }, []);

  const handleSelectSideReference = useCallback((ref: SideReference) => {
    engineRef.current?.setSideReference(ref);
  }, []);

  const handleResetCamera = useCallback(() => {
    engineRef.current?.resetCamera();
  }, []);

  const handleFrameEntireScene = useCallback(() => {
    engineRef.current?.frameEntireScene();
  }, []);

  const handleToggleFloorGrid = useCallback((show: boolean) => {
    engineRef.current?.setShowFloorGrid(show);
  }, []);

  const handleToggleActorOutline = useCallback((show: boolean) => {
    engineRef.current?.setShowActorOutline(show);
  }, []);

  const handleSelectGripItem = useCallback((itemId: string) => {
    const profiles = gripStore.getProfilesForItem(itemId);
    const first = profiles[0] ?? gripStore.getProfile(itemId);
    setGripItemId(itemId);
    setGripProfileName(first.name);
    setGripProfile(first);
    setGripStackCount(1);
    engineRef.current?.updateGripEditorPreview(itemId, first, 1);
  }, []);

  const handleSelectGripProfile = useCallback(
    (profileName: string) => {
      const next = gripStore.getProfile(gripItemId, profileName);
      setGripProfileName(next.name);
      setGripProfile(next);
      engineRef.current?.updateGripEditorPreview(gripItemId, next, gripStackCount);
    },
    [gripItemId, gripStackCount]
  );

  const handleChangeGripProfile = useCallback(
    (next: GripProfile) => {
      setGripProfile(next);
      setGripProfileName(next.name);
      gripStore.upsertProfile(gripItemId, next);
      engineRef.current?.updateGripEditorPreview(gripItemId, next, gripStackCount);
    },
    [gripItemId, gripStackCount]
  );

  const handleChangeGripStackCount = useCallback(
    (count: number) => {
      setGripStackCount(count);
      engineRef.current?.updateGripEditorPreview(gripItemId, gripProfile, count);
    },
    [gripItemId, gripProfile]
  );

  const handleToggleGripMarker = useCallback((show: boolean) => {
    engineRef.current?.setGripMarkerVisible(show);
  }, []);

  const handleRunGripSelfCheck = useCallback(() => {
    const report = runGripSelfCheckReport();
    setGripReport(report);
    setNotice(
      report.problemCount === 0
        ? `Проверка хватов: ${report.okCount}/${report.totalProfiles} OK.`
        : `Проверка хватов: ${report.okCount} OK, ${report.problemCount} с проблемами.`
    );
  }, []);

  const handleLaunchShowcase = useCallback(() => {
    const raw = JSON.stringify(SHOWCASE_SCENARIO, null, 2);
    const compiled = compileScenarioFromJson(raw);
    setActiveTestId('SHOWCASE');
    setJsonText(raw);
    setTimeline(compiled);
    const engine = engineRef.current;
    if (engine) {
      engine.setTimeline(compiled, true);
      engine.applyTestSceneOrbit();
      const report = engine.runFullSelfCheck();
      setTestReports((prev) => ({ ...prev, SHOWCASE: report }));
      engine.play();
      setNotice(
        `Витрина запущена (${compiled.duration.toFixed(1)} с). Замечаний проверки: ${report.issues.length} (ожидаются ошибки both_only и занятого слота).`
      );
    }
  }, []);

  const handlePlayStoryPart = useCallback((part: StoryPartFile) => {
    const raw = JSON.stringify(part, null, 2);
    const compiled = compileScenarioFromJson(raw);
    setActiveTestId(`PART_${String(part.part).padStart(2, '0')}`);
    setJsonText(raw);
    setTimeline(compiled);
    const engine = engineRef.current;
    if (engine) {
      engine.setTimeline(compiled, true);
      engine.setControlCameraMode('auto');
      engine.play();
    }
    setNotice(`Часть ${part.part}: «${part.title}» (${compiled.duration.toFixed(1)} с)`);
  }, []);

  const handleCheckStoryPartEngine = useCallback(async (part: StoryPartFile): Promise<number> => {
    const engine = engineRef.current;
    if (!engine) return 0;
    const compiled = compileScenarioFromJson(JSON.stringify(part));
    const report = engine.runFullSelfCheck(compiled);
    return report.issues.length;
  }, []);

  const handleScoreStoryPartCamera = useCallback(async (part: StoryPartFile): Promise<number> => {
    const engine = engineRef.current;
    if (!engine) return 0;
    const compiled = compileScenarioFromJson(JSON.stringify(part));
    const report = engine.evaluateTimelineCameras(compiled);
    return report.averageScore;
  }, []);

  const handleRecordStoryPart = useCallback(async (part: StoryPartFile, quality: VideoQuality = '1080p'): Promise<boolean> => {
    const engine = engineRef.current;
    if (!engine) return false;
    const compiled = compileScenarioFromJson(JSON.stringify(part));
    const baseId = formatPartFilename(part.part).replace(/\.json$/, '');
    cancelOfflineRef.current = false;
    try {
      const res = await engine.recordTimelineOffline(
        compiled,
        baseId,
        `Часть ${part.part}: ${part.title}`,
        (p) => setOfflineProgress(p),
        () => cancelOfflineRef.current,
        true,
        quality
      );
      if (!res || res.cancelled || !res.ok || !res.blob || !res.url) {
        setNotice(res?.cancelled ? `Запись части ${part.part} отменена.` : res?.error || `Не удалось записать часть ${part.part}.`);
        return false;
      }
      setLastRecordedVideo({
        blob: res.blob,
        url: res.url,
        filename: res.filename,
        sizeBytes: res.sizeBytes,
        durationSec: res.recordedDurationSec,
        mimeType: res.blob.type || 'video/webm',
      });
      setNotice(
        `Часть ${part.part} записана (${quality}): ${res.filename} (${res.frameCount} кадров, ${res.recordedDurationSec.toFixed(2)} с, ${(res.sizeBytes / (1024 * 1024)).toFixed(2)} МБ).`
      );
      return true;
    } finally {
      setOfflineProgress(null);
      cancelOfflineRef.current = false;
    }
  }, []);

  const handleRecordStoryPartsZip = useCallback(
    async (parts: StoryPartFile[], archiveBaseName: string, quality: VideoQuality = '1080p'): Promise<boolean> => {
      const engine = engineRef.current;
      if (!engine || parts.length === 0) return false;
      cancelOfflineRef.current = false;
      try {
        const specs = parts.map((p) => ({
          id: formatPartFilename(p.part).replace(/\.json$/, ''),
          title: `Часть ${p.part}: ${p.title}`,
          timeline: compileScenarioFromJson(JSON.stringify(p)),
        }));
        const res = await engine.recordPartsBatchZipOffline(
          specs,
          archiveBaseName,
          (p) => setOfflineProgress(p),
          () => cancelOfflineRef.current,
          true,
          quality
        );
        if (!res || res.cancelled || !res.ok) {
          setNotice(res?.cancelled ? 'Пакетная запись отменена.' : res?.error || 'Не удалось собрать ZIP с видео.');
          return false;
        }
        setNotice(
          `ZIP готов (${quality}): ${res.zipFilename} (${res.parts.length} частей, ${res.combinedFrames} кадров, ${res.combinedDurationSec.toFixed(2)} с, ${res.encoder}).`
        );
        return true;
      } finally {
        setOfflineProgress(null);
        cancelOfflineRef.current = false;
      }
    },
    []
  );

  const handleRecordStoryPartsParallel = useCallback(
    async (
      parts: StoryPartFile[],
      archiveBaseName: string,
      concurrency: number,
      quality: VideoQuality
    ): Promise<boolean> => {
      const engine = engineRef.current;
      if (!engine || parts.length === 0) return false;
      cancelOfflineRef.current = false;
      setPopupBlockedNotice(false);
      try {
        const res = await runParallelRenderQueue({
          parts,
          concurrency,
          quality,
          archiveBaseName,
          onSnapshot: (snap) => {
            setParallelProgress(snap);
            if (snap.popupBlocked) setPopupBlockedNotice(true);
          },
          shouldCancel: () => cancelOfflineRef.current,
          runSequentialFallback: async (seqParts, seqQual, seqBase) => {
            const specs = seqParts.map((p) => ({
              id: formatPartFilename(p.part).replace(/\.json$/, ''),
              title: `Часть ${p.part}: ${p.title}`,
              timeline: compileScenarioFromJson(JSON.stringify(p)),
            }));
            const r = await engine.recordPartsBatchZipOffline(
              specs,
              seqBase,
              (p) => setOfflineProgress(p),
              () => cancelOfflineRef.current,
              true,
              seqQual
            );
            setOfflineProgress(null);
            if (!r) return null;
            return {
              ok: r.ok,
              cancelled: r.cancelled,
              zipFilename: r.zipFilename,
              zipBlob: r.zipBlob,
              combinedFilename: r.combinedFilename,
              combinedBlob: r.combinedBlob,
              totalWallSec: r.totalRenderWallSec,
              error: r.error,
            };
          },
        });

        if (!res.ok) {
          setNotice(res.cancelled ? 'Параллельная запись отменена.' : res.error || 'Ошибка параллельной записи.');
          return false;
        }
        if (res.mode === 'parallel' && res.zipBlob) {
          triggerBlobDownload(res.zipBlob, res.zipFilename);
        }
        setNotice(
          res.mode === 'sequential_fallback'
            ? `Откат на последовательную запись (${res.fallbackReason || 'Web Workers/OffscreenCanvas недоступны'}): ${res.totalWallSec.toFixed(1)} с (${quality}).`
            : `Параллельно (${concurrency} ворк., ${quality}) готово за ${res.totalWallSec.toFixed(1)} с (ускорение ${res.speedup}×, узкое место: ${res.bottleneck}).`
        );
        return true;
      } finally {
        setOfflineProgress(null);
        cancelOfflineRef.current = false;
      }
    },
    []
  );

  const handleExportDiagnosticPartsZip = useCallback(
    async (parts: StoryPartFile[], archiveBaseName: string): Promise<boolean> => {
      const engine = engineRef.current;
      if (!engine || parts.length === 0) return false;
      cancelOfflineRef.current = false;
      try {
        const specs = parts.map((p) => ({
          id: formatPartFilename(p.part).replace(/\.json$/, ''),
          title: `Часть ${p.part}: ${p.title}`,
          timeline: compileScenarioFromJson(JSON.stringify(p)),
        }));
        const res = await engine.exportPartsDiagnosticZip(
          specs,
          archiveBaseName,
          (p) => setOfflineProgress(p),
          () => cancelOfflineRef.current,
          true,
          false
        );
        if (!res || res.cancelled || !res.ok) {
          setNotice(res?.cancelled ? 'Экспорт частей отменён.' : res?.error || 'Не удалось собрать диагностический ZIP.');
          return false;
        }
        const mb = (res.sizeBytes / (1024 * 1024)).toFixed(1);
        setNotice(
          `Экспорт частей готов: ${res.zipFilename} (${res.partsCount} ч., контакт-лист ${res.sheetResolution}, ${mb} МБ).`
        );
        return true;
      } finally {
        setOfflineProgress(null);
        cancelOfflineRef.current = false;
      }
    },
    []
  );

  const handleChangeCameraOverlay = useCallback((patch: Partial<CameraOverlayOptions>) => {
    engineRef.current?.setCameraOverlayOptions(patch);
  }, []);

  const handleEvaluateAllCameras = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    void (async () => {
      await emoteLibraryStore.loadIndex();
      const review = await engine.reviewTimeline();
      setCameraReport(review.cameraReport);
      setCurrentRoomId(engine.getCurrentRoomId());
      setNotice(
        `Review готов: ${Math.round(review.overallScore * 100)}% · статус «${review.statusLabel}» (${review.cameraReport.shotCount} планов, ошибок: ${review.errorCount}, конфликтов тона: ${review.toneHighConflicts.length}).`
      );
    })();
  }, []);

  const handleAutoFixCurrent = useCallback(async (): Promise<DirectorAutoFixResult | null> => {
    const engine = engineRef.current;
    if (!engine) return null;
    let parsed: ScenarioData;
    try {
      parsed = JSON.parse(jsonText) as ScenarioData;
    } catch {
      setNotice('Не удалось разобрать текущий JSON сценария для автоисправления.');
      return null;
    }
    await emoteLibraryStore.loadIndex();
    const res = await engine.autoFixAndReviewPart(parsed, 3);
    const updatedRaw = JSON.stringify(res.finalPart, null, 2);
    if (res.changesLog.length > 0) {
      setJsonText(updatedRaw);
      const compiled = compileScenarioFromJson(updatedRaw);
      setTimeline(compiled);
      engine.setTimeline(compiled, true);
      setCurrentRoomId(engine.getCurrentRoomId());
    }
    setCameraReport(res.finalReview.cameraReport);
    setNotice(
      `Автоисправление (${res.attempts} поп.): «${res.finalReview.statusLabel}» (${Math.round(res.finalReview.overallScore * 100)}%).`
    );
    return res;
  }, [jsonText]);

  const handleRunDirectorTests = useCallback(async (): Promise<DirectorTestSummary[]> => {
    const engine = engineRef.current;
    if (!engine) return [];
    await Promise.all([directionRulesStore.load(), emoteLibraryStore.loadIndex()]);
    const testIds = [
      'test_tragedy_tears',
      'test_tragedy_laugh',
      'test_bread_occluded',
      'test_big_back',
      'test_void_in_frame',
      'test_table_blocked',
    ];
    const summaries: DirectorTestSummary[] = [];
    for (const id of testIds) {
      const resp = await fetch(`/story/director_tests/${id}.json`);
      if (!resp.ok) {
        summaries.push({
          id,
          title: id,
          score: 0,
          status: 'needs_human',
          statusLabel: 'ошибка загрузки',
          errorCount: 1,
          toneHighCount: 0,
          occludedCount: 0,
          summary: `HTTP ${resp.status} при загрузке /story/director_tests/${id}.json`,
        });
        continue;
      }
      const raw = await resp.text();
      const parsed = JSON.parse(raw) as ScenarioData;
      const compiled = compileScenarioFromJson(raw);
      const review = await engine.reviewTimeline(compiled);
      const occludedSet = new Set<string>();
      for (const shot of review.cameraReport.shots) {
        for (const obj of shot.direction?.importantObjects ?? []) {
          if (!obj.visible || obj.occluded) occludedSet.add(obj.id);
        }
      }
      const parts: string[] = [
        `ошибок: ${review.errorCount}`,
        `предупр.: ${review.warnCount}`,
      ];
      if (review.toneHighConflicts.length > 0) {
        parts.push(`конфликты тона (high): ${review.toneHighConflicts.length}`);
      }
      if (occludedSet.size > 0) {
        parts.push(`скрыты/перекрыты: ${Array.from(occludedSet).join(', ')}`);
      }
      summaries.push({
        id,
        title: parsed.title || id,
        score: review.overallScore,
        status: review.status,
        statusLabel: review.statusLabel,
        errorCount: review.errorCount,
        toneHighCount: review.toneHighConflicts.length,
        occludedCount: occludedSet.size,
        summary: parts.join(' · '),
      });
    }
    setNotice(`${summaries.length} тестов режиссёра выполнены (${summaries.filter((s) => s.status === 'ready').length} готово).`);
    return summaries;
  }, []);

  const handleLoadDirectorTest = useCallback(async (id: string): Promise<void> => {
    const engine = engineRef.current;
    if (!engine) return;
    const resp = await fetch(`/story/director_tests/${id}.json`);
    if (!resp.ok) {
      setNotice(`Не удалось загрузить тест ${id}.`);
      return;
    }
    const raw = await resp.text();
    const compiled = compileScenarioFromJson(raw);
    setActiveTestId(id.toUpperCase());
    setJsonText(raw);
    setTimeline(compiled);
    engine.setTimeline(compiled, true);
    engine.setControlCameraMode('auto');
    setCurrentRoomId(engine.getCurrentRoomId());
    const review = await engine.reviewTimeline(compiled);
    setCameraReport(review.cameraReport);
    setNotice(
      `Загружен тест «${compiled.title}»: ${Math.round(review.overallScore * 100)}% · «${review.statusLabel}».`
    );
  }, []);

  const handlePlayEmote = useCallback(async (emoteId: string, mirror: boolean, speed = 1.0) => {
    const engine = engineRef.current;
    if (!engine) return;
    const res = await engine.previewEmote(emoteId, { mirror, speed });
    if (!res.ok) {
      setNotice(res.error || `Не удалось запустить эмоцию ${emoteId}.`);
      return;
    }
    const sampleJson = JSON.stringify(
      {
        actor: 'mark',
        action: 'emote',
        args: { name: emoteId, speed, mirror },
      },
      null,
      2
    );
    setActiveTestId(`EMOTE_${emoteId}`);
    setNotice(
      `Эмоция «${emoteId}»${mirror ? ' (зеркально)' : ''}, скорость ${speed}×. Пример шага: ${sampleJson.replace(/\s+/g, ' ')}`
    );
  }, []);

  const handleDiagnoseStoryPart = useCallback(async (part: StoryPartFile): Promise<void> => {
    const engine = engineRef.current;
    if (!engine || isExporting) return;
    setIsExporting(true);
    try {
      const partLabel = `part_${String(part.part).padStart(2, '0')}`;
      const spec: DiagnosticsSceneSpec = {
        id: partLabel,
        title: `Часть ${part.part}: ${part.title}`,
        scenario: part,
      };
      const res = await exportDiagnosticsZip(engine, [spec], `last-loaf-${partLabel}`, {
        includeVideo: true,
        onStatus: setNotice,
      });
      setNotice(
        `Диагностика ${partLabel} готова (${res.sizeMB.toFixed(1)} МБ${res.videoIncluded ? ', с видео' : ''}).`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Ошибка выгрузки диагностики.');
    } finally {
      setIsExporting(false);
    }
  }, [isExporting]);

  const handleExportDiagnostics = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || isExporting) return;
    setIsExporting(true);
    try {
      const selectedPreset =
        activeTestId === 'SHOWCASE'
          ? {
              id: 'SHOWCASE',
              title: SHOWCASE_SCENARIO.title ?? 'Витрина предметов',
              scenario: SHOWCASE_SCENARIO,
            }
          : TEST_SCENES.find((p) => p.id === activeTestId) ?? null;

      let spec: DiagnosticsSceneSpec;
      if (selectedPreset) {
        spec = {
          id: selectedPreset.id,
          title: selectedPreset.title,
          scenario: selectedPreset.scenario,
        };
      } else {
        spec = {
          id: 'custom',
          title: timeline.title,
          scenario: JSON.parse(jsonText),
        };
      }

      const res = await exportDiagnosticsZip(engine, [spec], spec.id, {
        includeVideo: true,
        onStatus: (msg) => setNotice(msg),
      });
      setNotice(
        res.ok
          ? `ZIP диагностики (${spec.id}) скачан: ${res.sizeMB} МБ (${res.tileSizeUsed}px${
              res.videoIncluded ? ', с video.webm' : ''
            }).`
          : 'Не удалось собрать архив диагностики.'
      );
    } catch {
      setNotice('Ошибка при экспорте диагностики.');
    } finally {
      setIsExporting(false);
    }
  }, [activeTestId, isExporting, jsonText, timeline.title]);

  const handleExportAllDiagnostics = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || isExporting) return;
    setIsExporting(true);
    try {
      const specs: DiagnosticsSceneSpec[] = [
        ...TEST_SCENES.map((p) => ({ id: p.id, title: p.title, scenario: p.scenario })),
        {
          id: 'SHOWCASE',
          title: SHOWCASE_SCENARIO.title ?? 'Витрина предметов',
          scenario: SHOWCASE_SCENARIO,
        },
      ];
      const res = await exportDiagnosticsZip(engine, specs, 'all_scenes', {
        includeVideo: false,
        onStatus: (msg) => setNotice(msg),
      });
      setNotice(
        res.ok
          ? `ZIP всех сцен скачан: ${res.sizeMB} МБ (разрешение плиток ${res.tileSizeUsed}px).`
          : 'Не удалось собрать общий архив диагностики.'
      );
    } catch {
      setNotice('Ошибка при экспорте всех сцен.');
    } finally {
      setIsExporting(false);
    }
  }, [isExporting]);

  return (
    <div className="min-h-screen bg-[#0e1014] text-[#f1f3f5] flex flex-col">
      <header className="flex items-center justify-between gap-6 px-5 sm:px-6 py-3.5 border-b border-[#202530] bg-[#111319]">
        <div className="flex items-baseline gap-3 min-w-0">
          <h1 className="text-base sm:text-lg font-semibold tracking-tight text-[#f8fafc] whitespace-nowrap shrink-0">
            Minecraft Story Player
          </h1>
          <span className="hidden sm:inline text-xs text-[#8b95a7] truncate">
            {timeline.chapter ? `Глава ${timeline.chapter}` : 'Сценарий'}
            <span aria-hidden="true" className="mx-1.5">·</span>
            {timeline.title}
            <span aria-hidden="true" className="mx-1.5">·</span>
            сцена {snapshot.activeSceneId}
          </span>
        </div>

        <div className="text-xs text-[#8b95a7] whitespace-nowrap shrink-0">
          {activeMapName}
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px] gap-5 items-start">
        <section className="flex flex-col gap-3 min-w-0">
          <CameraToolbar
            controlMode={snapshot.cameraControl.controlMode}
            orbitFollowActor={snapshot.cameraControl.orbitFollowActor}
            sidePreset={snapshot.cameraControl.sidePreset}
            sideReference={snapshot.cameraControl.sideReference}
            showFloorGrid={snapshot.showFloorGrid}
            showActorOutline={snapshot.showActorOutline}
            isRecording={snapshot.isRecording}
            onSelectMode={handleSelectCameraMode}
            onToggleOrbitFollow={handleToggleOrbitFollow}
            onSelectSidePreset={handleSelectSidePreset}
            onSelectSideReference={handleSelectSideReference}
            onResetCamera={handleResetCamera}
            onFrameEntireScene={handleFrameEntireScene}
            onToggleFloorGrid={handleToggleFloorGrid}
            onToggleActorOutline={handleToggleActorOutline}
          />

          <PlayerViewport
            mountRef={mountRef}
            isRecording={snapshot.isRecording}
            recordingElapsedSec={snapshot.recordingElapsedSec}
            contextError={contextError}
          />

          <ControlBar
            currentTime={snapshot.currentTime}
            duration={snapshot.duration}
            isPlaying={snapshot.isPlaying}
            isRecording={snapshot.isRecording || Boolean(offlineProgress)}
            recordingElapsedSec={offlineProgress ? offlineProgress.elapsedWallSec : snapshot.recordingElapsedSec}
            activeCameraMode={snapshot.activeCameraMode}
            activeTimeOfDay={snapshot.activeTimeOfDay}
            activeActionLabel={
              offlineProgress
                ? `Рендер ${offlineProgress.overallFramesDone}/${offlineProgress.overallTotalFrames} (${Math.round(offlineProgress.percent)}%)`
                : snapshot.activeActionLabel
            }
            cameraMarkers={cameraMarkers}
            onPlayPause={handlePlayPause}
            onRestart={handleRestart}
            onSeek={handleSeek}
            onRecordClick={handleRecordClick}
          />

          {lastRecordedVideo && (
            <div className="bg-[#14171e] border border-amber-500/40 rounded-md p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#e5e7eb] space-x-2">
                  <span className="font-semibold text-amber-300">Готовая запись</span>
                  <span className="text-[#9ca3af] font-mono">
                    {lastRecordedVideo.filename.endsWith('.mp4') ? 'MP4' : 'WebM'} ·{' '}
                    {(lastRecordedVideo.sizeBytes / (1024 * 1024)).toFixed(2)} МБ ·{' '}
                    {lastRecordedVideo.durationSec.toFixed(1)} с
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={lastRecordedVideo.url}
                    download={lastRecordedVideo.filename}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-amber-500 hover:bg-amber-400 text-[#111318] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Скачать видео</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleDismissRecording}
                    className="p-1.5 rounded-sm bg-[#202530] hover:bg-[#2b3140] border border-[#2f3646] text-[#9ca3af] hover:text-[#e5e7eb] cursor-pointer"
                    title="Закрыть и очистить"
                    aria-label="Закрыть запись"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <video
                src={lastRecordedVideo.url}
                controls
                playsInline
                className="w-full max-h-64 bg-black rounded-sm"
              />
              <p className="text-[11px] text-[#8b95a7]">
                Если кнопка скачивания заблокирована браузером, нажмите на видео правой кнопкой мыши (или меню ⋮ в плеере) → «Сохранить видео как…».
              </p>
            </div>
          )}

          <AssetToolbar
            selectedPackId={selectedPackId}
            customPackName={customPackName}
            armModel={armModel}
            activeTimeOfDay={snapshot.activeTimeOfDay}
            activeMapName={activeMapName}
            onSelectBuiltInPack={handleSelectBuiltInPack}
            onUploadTextureFolder={handleUploadTextureFolder}
            onUploadSkin={handleUploadSkin}
            onSelectArmModel={handleSelectArmModel}
            onUploadMapJson={handleUploadMapJson}
            onSelectTimeOfDay={handleSelectTimeOfDay}
          />
        </section>

        <ScenarioPanel
          activeTab={rightTab}
          onChangeTab={setRightTab}
          jsonText={jsonText}
          warnings={allWarnings}
          selfCheck={selfCheck}
          actorSlots={snapshot.actorSlots}
          slotWarnings={snapshot.slotWarnings}
          sceneItems={snapshot.sceneItems}
          activeTestId={activeTestId}
          testReports={testReports}
          notice={notice}
          isExporting={isExporting}
          gripItemId={gripItemId}
          gripProfileName={gripProfileName}
          gripProfile={gripProfile}
          gripStackCount={gripStackCount}
          showGripMarker={snapshot.showGripMarker}
          gripReport={gripReport}
          onSelectGripItem={handleSelectGripItem}
          onSelectGripProfile={handleSelectGripProfile}
          onChangeGripProfile={handleChangeGripProfile}
          onChangeGripStackCount={handleChangeGripStackCount}
          onToggleGripMarker={handleToggleGripMarker}
          onRunGripSelfCheck={handleRunGripSelfCheck}
          onLaunchShowcase={handleLaunchShowcase}
          onExportDiagnostics={handleExportDiagnostics}
          onExportAllDiagnostics={handleExportAllDiagnostics}
          onNotice={setNotice}
          onJsonChange={setJsonText}
          onApply={handleApplyScenario}
          onLoadSample={handleLoadSample}
          onFormat={handleFormatJson}
          onRunFullCheck={handleRunFullCheck}
          onDownloadReport={handleDownloadReport}
          onSelectTestScene={handleSelectTestScene}
          onRunAllTests={handleRunAllTests}
          onPlayStoryPart={handlePlayStoryPart}
          onCheckStoryPartEngine={handleCheckStoryPartEngine}
          onScoreStoryPartCamera={handleScoreStoryPartCamera}
          onRecordStoryPart={handleRecordStoryPart}
          onRecordStoryPartsZip={handleRecordStoryPartsZip}
          onRecordStoryPartsParallel={handleRecordStoryPartsParallel}
          onExportDiagnosticPartsZip={handleExportDiagnosticPartsZip}
          onCancelOfflineRecord={handleCancelOfflineRecord}
          offlineProgress={offlineProgress}
          parallelProgress={parallelProgress}
          popupBlockedNotice={popupBlockedNotice}
          onDiagnoseStoryPart={handleDiagnoseStoryPart}
          cameraOverlay={snapshot.cameraOverlay}
          liveCameraEval={snapshot.liveCameraEval}
          cameraReport={cameraReport}
          currentRoomId={currentRoomId}
          onChangeCameraOverlay={handleChangeCameraOverlay}
          onEvaluateAllCameras={handleEvaluateAllCameras}
          onAutoFixCurrent={handleAutoFixCurrent}
          onRunDirectorTests={handleRunDirectorTests}
          onLoadDirectorTest={handleLoadDirectorTest}
          onCaptureReference={(
            label: ReferenceLabel,
            reason?: ReferenceReason,
            note?: string
          ): Omit<ReferenceFrameEntry, 'id' | 'createdAt'> | null => {
            const engine = engineRef.current;
            if (!engine) return null;
            let partNum = 0;
            try {
              const parsed = JSON.parse(jsonText) as { part?: number };
              if (typeof parsed.part === 'number') partNum = parsed.part;
            } catch {
              partNum = 0;
            }
            return engine.captureReferenceSnapshot(partNum, label, reason, note);
          }}
          onPlayEmote={handlePlayEmote}
          onAuditSceneProps={() => engineRef.current?.auditCurrentSceneProps() ?? null}
          onSnapSceneProps={() => engineRef.current?.snapCurrentScenePropsToMounts().movedCount ?? 0}
          actors={actorsSummary}
          selectedActorId={selectedActorId}
          manualMode={manualMode}
          scenePropIds={scenePropIds}
          manualRecordingActive={manualRecordingActive}
          recordedManualSteps={recordedManualSteps}
          onSelectActor={(id) => {
            setSelectedActorId(id);
            engineRef.current?.selectActor(id);
            syncActorsUi();
          }}
          onChangeManualMode={(mode) => {
            setManualMode(mode);
            engineRef.current?.setManualInteractionMode(mode);
          }}
          onActorCommand={(id, cmd: ManualActorCommand) => {
            const step = engineRef.current?.issueActorCommand(id, cmd);
            syncActorsUi();
            if (step && manualRecordingActive) {
              setNotice(`Записан шаг: ${step.time.toFixed(1)}s ${step.actor}.${step.action}`);
            }
          }}
          onClearActorOverrides={() => {
            engineRef.current?.clearManualActorOverrides();
            syncActorsUi();
            setNotice('Ручные команды актёров сброшены — сценарий восстановлен.');
          }}
          onToggleManualRecording={(active) => {
            setManualRecordingActive(active);
            engineRef.current?.setManualRecordingActive(active);
            syncActorsUi();
            setNotice(
              active
                ? 'Запись действий актёров начата — выполняйте команды и кликайте по сцене.'
                : `Запись остановлена. Собрано шагов: ${engineRef.current?.getRecordedManualSteps().length ?? 0}.`
            );
          }}
          onClearRecordedSteps={() => {
            engineRef.current?.clearRecordedManualSteps();
            setRecordedManualSteps([]);
          }}
          onInsertRecordedSteps={(steps) => {
            if (steps.length === 0) return;
            try {
              const parsed = JSON.parse(jsonText) as ScenarioData & { steps?: Array<Record<string, unknown>> };
              const converted = steps.map((s) => ({
                at: s.time,
                actor: s.actor,
                action: s.action,
                args: s.args,
              }));
              const existingSteps = Array.isArray(parsed.steps) ? parsed.steps : [];
              const merged = { ...parsed, steps: [...existingSteps, ...converted] };
              setJsonText(JSON.stringify(merged, null, 2));
              setRightTab('editor');
              setNotice(`Вставлено ${converted.length} шагов в JSON сценарий. Нажмите «Применить».`);
            } catch {
              setNotice('Не удалось вставить шаги: проверьте корректность текущего JSON.');
            }
          }}
        />
      </main>
    </div>
  );
}
