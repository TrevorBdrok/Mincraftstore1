import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StoryPlayerEngine, type EngineSnapshot } from './engine/StoryPlayerEngine';
import { isMediaRecorderSupported } from './recorder/videoRecorder';
import { compileScenarioFromJson } from './scenario-runner/compileScenario';
import { DEFAULT_SCENARIO_JSON } from './scenario-runner/defaultScenario';
import type { ScenarioWarning } from './scenario-runner/types';
import { AssetToolbar } from './ui/AssetToolbar';
import { ControlBar } from './ui/ControlBar';
import { PlayerViewport } from './ui/PlayerViewport';
import { ScenarioPanel } from './ui/ScenarioPanel';
import { parseMapJson, ROOM_01 } from './world/maps/room01';
import { createBuiltInTexturePack, loadTexturePackFromFiles } from './world/texturePacks';
import type { TimeOfDay } from './world/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<StoryPlayerEngine | null>(null);

  const [jsonText, setJsonText] = useState(DEFAULT_SCENARIO_JSON);
  const [timeline, setTimeline] = useState(() => compileScenarioFromJson(DEFAULT_SCENARIO_JSON));
  const [worldWarnings, setWorldWarnings] = useState<ScenarioWarning[]>([]);
  const [contextError, setContextError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedPackId, setSelectedPackId] = useState('classic');
  const [customPackName, setCustomPackName] = useState<string | null>(null);
  const [activeMapName, setActiveMapName] = useState(ROOM_01.name);

  const [snapshot, setSnapshot] = useState<EngineSnapshot>({
    currentTime: 0,
    duration: timeline.duration,
    isPlaying: false,
    activeSubtitle: timeline.subtitles[0]?.startTime === 0 ? timeline.subtitles[0] : null,
    activeCameraMode: 'wide',
    activeSceneId: timeline.scenes[0]?.id ?? 's1',
    activeTimeOfDay: timeline.scenes[0]?.timeOfDay ?? 'night',
    activeActionLabel: null,
  });

  // Auto-clear transient notices
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Mount Three.js engine once inside dedicated isolated ref container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new StoryPlayerEngine(container, timeline, {
      onSnapshot: (snap) => setSnapshot(snap),
      onWorldWarnings: (msgs) => {
        setWorldWarnings(
          msgs.map((message, i) => ({
            id: `world_${i}_${message}`,
            kind: 'missing_block',
            message,
          }))
        );
      },
      onContextError: (err) => setContextError(err),
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Initialize WebGL renderer strictly once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcuts (Space: play/pause, R: restart) when not editing JSON
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (snapshot.isPlaying) {
          engineRef.current?.pause();
        } else {
          engineRef.current?.play();
        }
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') {
        engineRef.current?.restart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snapshot.isPlaying]);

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
    setJsonText(DEFAULT_SCENARIO_JSON);
    const compiled = compileScenarioFromJson(DEFAULT_SCENARIO_JSON);
    setTimeline(compiled);
    engineRef.current?.setTimeline(compiled, true);
    setNotice('Загружен встроенный пример сценария.');
  }, []);

  const handleSelectBuiltInPack = useCallback((packId: string) => {
    if (packId === 'custom') return;
    const pack = createBuiltInTexturePack(packId);
    engineRef.current?.setTexturePack(pack);
    setSelectedPackId(packId);
  }, []);

  const handleUploadTextureFolder = useCallback(async (files: FileList) => {
    const fallback = selectedPackId === 'custom' ? 'classic' : selectedPackId;
    const { pack, loadedNames } = await loadTexturePackFromFiles(files, fallback);
    if (loadedNames.length === 0) {
      pack.dispose();
      setNotice('В выбранной папке не найдено PNG/JPG-изображений.');
      return;
    }
    engineRef.current?.setTexturePack(pack);
    setCustomPackName(pack.name);
    setSelectedPackId('custom');
    setNotice(`Загружены текстуры: ${loadedNames.join(', ')}`);
  }, [selectedPackId]);

  const handleUploadSkin = useCallback(async (file: File) => {
    try {
      await engineRef.current?.applySkinFile(file, 'mark');
      setNotice(`Скин «${file.name}» применён к персонажу.`);
    } catch {
      setNotice('Не удалось загрузить файл скина. Используйте PNG 64×64 или 64×32.');
    }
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

  const handleRecordClick = useCallback(() => {
    const supported = isMediaRecorderSupported();
    setNotice(
      supported
        ? 'Запись видео (MediaRecorder + захват холста и звука) подготовлена в src/recorder/videoRecorder.ts и будет включена в следующей версии.'
        : 'Браузер не поддерживает MediaRecorder.captureStream; заготовка находится в src/recorder/videoRecorder.ts.'
    );
  }, []);

  return (
    <div className="min-h-screen bg-[#0e1014] text-[#f1f3f5] flex flex-col">
      {/* Compact single-row studio header */}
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

      {/* Main two-column workspace: 16:9 player on left, JSON scenario editor on right */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px] gap-5 items-start">
        {/* Left: Dominant 16:9 viewport + timeline controls + asset switches */}
        <section className="flex flex-col gap-3 min-w-0">
          <PlayerViewport
            mountRef={mountRef}
            activeSubtitle={snapshot.activeSubtitle}
            contextError={contextError}
          />

          <ControlBar
            currentTime={snapshot.currentTime}
            duration={snapshot.duration}
            isPlaying={snapshot.isPlaying}
            activeCameraMode={snapshot.activeCameraMode}
            activeTimeOfDay={snapshot.activeTimeOfDay}
            activeActionLabel={snapshot.activeActionLabel}
            cameraMarkers={cameraMarkers}
            onPlayPause={handlePlayPause}
            onRestart={handleRestart}
            onSeek={handleSeek}
            onRecordClick={handleRecordClick}
          />

          <AssetToolbar
            selectedPackId={selectedPackId}
            customPackName={customPackName}
            activeTimeOfDay={snapshot.activeTimeOfDay}
            activeMapName={activeMapName}
            onSelectBuiltInPack={handleSelectBuiltInPack}
            onUploadTextureFolder={handleUploadTextureFolder}
            onUploadSkin={handleUploadSkin}
            onUploadMapJson={handleUploadMapJson}
            onSelectTimeOfDay={handleSelectTimeOfDay}
          />
        </section>

        {/* Right: JSON editor, warnings list, and reference */}
        <ScenarioPanel
          jsonText={jsonText}
          warnings={allWarnings}
          notice={notice}
          onJsonChange={setJsonText}
          onApply={handleApplyScenario}
          onLoadSample={handleLoadSample}
          onFormat={handleFormatJson}
        />
      </main>
    </div>
  );
}
