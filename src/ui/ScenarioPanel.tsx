import { AlertTriangle, CheckCircle2, Download, FileCode, Play, PlayCircle, RotateCcw, XCircle } from 'lucide-react';
import { ANIMATION_LIST } from '../animations';
import type { GripSelfCheckReport } from '../diagnostics/gripSelfCheck';
import type { SelfCheckReport, SelfCheckState } from '../diagnostics/selfCheck';
import {
  CHARACTER_SLOT_IDS,
  CHARACTER_SLOT_LABELS,
  type CharacterSlotsState,
  type GripProfile,
} from '../props/gripTypes';
import { STARTER_ITEM_LIST } from '../props/itemDefinitions';
import { TEST_SCENE_GROUPS, TEST_SCENES, type TestScenePreset } from '../scenario-runner/testScenes';
import type { ScenarioWarning } from '../scenario-runner/types';
import { REGISTERED_BLOCK_TYPES } from '../world/blockRegistry';
import { GripEditorPanel } from './GripEditorPanel';
import { StoryStudioPanel } from './StoryStudioPanel';
import { CameraDirectorPanel, type DirectorTestSummary } from './CameraDirectorPanel';
import type { DirectorAutoFixResult } from '../camera-director/directorReview';
import { EmotesPanel } from './EmotesPanel';
import { ReferencesPanel } from './ReferencesPanel';
import { CatalogPanel } from './CatalogPanel';
import { ActorsPanel } from './ActorsPanel';
import type {
  ActorSummary,
  ManualActorCommand,
  ManualInteractionMode,
  RecordedManualStep,
} from '../actors/actorControlTypes';
import type { ScenePropAuditReport } from '../catalog/scenePropAudit';
import type { ReferenceFrameEntry, ReferenceLabel, ReferenceReason } from '../camera-director/referencesStore';
import { ThreeLevelReportView } from './ThreeLevelReportView';
import {
  buildThreeLevelReport,
  type ThreeLevelItem,
} from '../diagnostics/threeLevelReport';
import type { StoryPartFile } from '../story/storyTypes';
import type {
  CameraFrameEvaluation,
  CameraOverlayOptions,
  StoryCameraReport,
} from '../camera-director/types';
import type { OfflineRenderProgress, VideoQuality } from '../recorder/offlineRecorder';
import type { ParallelRenderSnapshot } from '../recorder/parallelRenderer';

export type RightPanelTab =
  | 'studio'
  | 'camera'
  | 'references'
  | 'emotes'
  | 'catalog'
  | 'tests'
  | 'showcase'
  | 'grips'
  | 'editor'
  | 'checks'
  | 'warnings'
  | 'reference';

interface ScenarioPanelProps {
  activeTab: RightPanelTab;
  onChangeTab: (tab: RightPanelTab) => void;
  jsonText: string;
  warnings: ScenarioWarning[];
  selfCheck: SelfCheckState;
  actorSlots: CharacterSlotsState;
  slotWarnings: string[];
  sceneItems: Array<{ itemId: string; location: string; visible: boolean }>;
  activeTestId: string | null;
  testReports: Record<string, SelfCheckReport>;
  notice: string | null;
  isExporting: boolean;
  gripItemId: string;
  gripProfileName: string;
  gripProfile: GripProfile;
  gripStackCount: number;
  showGripMarker: boolean;
  gripReport: GripSelfCheckReport | null;
  onSelectGripItem: (itemId: string) => void;
  onSelectGripProfile: (profileName: string) => void;
  onChangeGripProfile: (profile: GripProfile) => void;
  onChangeGripStackCount: (count: number) => void;
  onToggleGripMarker: (show: boolean) => void;
  onRunGripSelfCheck: () => void;
  onLaunchShowcase: () => void;
  onExportDiagnostics: () => void;
  onExportAllDiagnostics: () => void;
  onNotice: (msg: string) => void;
  onJsonChange: (val: string) => void;
  onApply: () => void;
  onLoadSample: () => void;
  onFormat: () => void;
  onRunFullCheck: () => void;
  onDownloadReport: () => void;
  onSelectTestScene: (preset: TestScenePreset) => void;
  onRunAllTests: () => void;
  onPlayStoryPart: (part: StoryPartFile) => void;
  onCheckStoryPartEngine: (part: StoryPartFile) => Promise<number>;
  onScoreStoryPartCamera: (part: StoryPartFile) => Promise<number>;
  onRecordStoryPart: (part: StoryPartFile, quality?: VideoQuality) => Promise<boolean>;
  onRecordStoryPartsZip: (parts: StoryPartFile[], archiveBaseName: string, quality?: VideoQuality) => Promise<boolean>;
  onRecordStoryPartsParallel?: (
    parts: StoryPartFile[],
    archiveBaseName: string,
    concurrency: number,
    quality: VideoQuality
  ) => Promise<boolean>;
  onExportDiagnosticPartsZip: (parts: StoryPartFile[], archiveBaseName: string) => Promise<boolean>;
  onCancelOfflineRecord: () => void;
  offlineProgress: OfflineRenderProgress | null;
  parallelProgress?: ParallelRenderSnapshot | null;
  popupBlockedNotice?: boolean;
  onDiagnoseStoryPart: (part: StoryPartFile) => Promise<void>;
  cameraOverlay: CameraOverlayOptions;
  liveCameraEval: CameraFrameEvaluation | null;
  cameraReport: StoryCameraReport | null;
  currentRoomId?: string;
  onChangeCameraOverlay: (patch: Partial<CameraOverlayOptions>) => void;
  onEvaluateAllCameras: () => void;
  onAutoFixCurrent?: () => Promise<DirectorAutoFixResult | null>;
  onRunDirectorTests?: () => Promise<DirectorTestSummary[]>;
  onLoadDirectorTest?: (file: string) => Promise<void>;
  onCaptureReference?: (
    label: ReferenceLabel,
    reason?: ReferenceReason,
    note?: string
  ) => Omit<ReferenceFrameEntry, 'id' | 'createdAt'> | null;
  onPlayEmote: (emoteId: string, mirror: boolean, speed?: number) => Promise<void> | void;
  onAuditSceneProps?: () => ScenePropAuditReport | null;
  onSnapSceneProps?: () => number;
  actors?: ActorSummary[];
  selectedActorId?: string | null;
  manualMode?: ManualInteractionMode;
  scenePropIds?: string[];
  manualRecordingActive?: boolean;
  recordedManualSteps?: RecordedManualStep[];
  onSelectActor?: (actorId: string) => void;
  onChangeManualMode?: (mode: ManualInteractionMode) => void;
  onActorCommand?: (actorId: string, cmd: ManualActorCommand) => void;
  onClearActorOverrides?: () => void;
  onToggleManualRecording?: (active: boolean) => void;
  onClearRecordedSteps?: () => void;
  onInsertRecordedSteps?: (steps: RecordedManualStep[]) => void;
}

const ISSUE_KIND_LABEL: Record<string, string> = {
  foot_slip: 'Скольжение стопы',
  prop_distance: 'Зазор предмета',
  collision: 'Коллизия',
  sit_stand_collision: 'Коллизия sit/stand',
  path_blocked: 'Нет пути (A*)',
  slot_error: 'Ошибка слота',
  scene_item_mismatch: 'Утечка / дубль предмета',
  missing_animation: 'Нет анимации',
};

function SlotReadout({ slots }: { slots: CharacterSlotsState }) {
  return (
    <div className="grid grid-cols-1 gap-1 px-2.5 py-2 rounded-md bg-[#101319] border border-[#222834] text-[11px]">
      {CHARACTER_SLOT_IDS.map((slotId) => {
        const entry = slots[slotId];
        return (
          <div key={slotId} className="flex items-center justify-between gap-2">
            <span className="text-[#8b95a7]">{CHARACTER_SLOT_LABELS[slotId]}</span>
            <span className={`font-mono truncate ${entry ? 'text-[#f3f4f6]' : 'text-[#4b5563]'}`}>
              {entry
                ? `${entry.itemId}${entry.count > 1 ? ` ×${entry.count}` : ''}${
                    entry.occupiedByBothFrom ? ' (both)' : ''
                  }`
                : 'пусто'}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ScenarioPanel({
  activeTab: tab,
  onChangeTab: setTab,
  jsonText,
  warnings,
  selfCheck,
  actorSlots,
  slotWarnings,
  sceneItems,
  activeTestId,
  testReports,
  notice,
  isExporting,
  gripItemId,
  gripProfileName,
  gripProfile,
  gripStackCount,
  showGripMarker,
  gripReport,
  onSelectGripItem,
  onSelectGripProfile,
  onChangeGripProfile,
  onChangeGripStackCount,
  onToggleGripMarker,
  onRunGripSelfCheck,
  onLaunchShowcase,
  onExportDiagnostics,
  onExportAllDiagnostics,
  onNotice,
  onJsonChange,
  onApply,
  onLoadSample,
  onFormat,
  onRunFullCheck,
  onDownloadReport,
  onSelectTestScene,
  onRunAllTests,
  onPlayStoryPart,
  onCheckStoryPartEngine,
  onScoreStoryPartCamera,
  onRecordStoryPart,
  onRecordStoryPartsZip,
  onRecordStoryPartsParallel,
  onExportDiagnosticPartsZip,
  onCancelOfflineRecord,
  offlineProgress,
  parallelProgress = null,
  popupBlockedNotice = false,
  onDiagnoseStoryPart,
  cameraOverlay,
  liveCameraEval,
  cameraReport,
  currentRoomId,
  onChangeCameraOverlay,
  onEvaluateAllCameras,
  onAutoFixCurrent,
  onRunDirectorTests,
  onLoadDirectorTest,
  onCaptureReference,
  onPlayEmote,
  onAuditSceneProps,
  onSnapSceneProps,
  actors = [],
  selectedActorId = null,
  manualMode = 'none',
  scenePropIds = [],
  manualRecordingActive = false,
  recordedManualSteps = [],
  onSelectActor,
  onChangeManualMode,
  onActorCommand,
  onClearActorOverrides,
  onToggleManualRecording,
  onClearRecordedSteps,
  onInsertRecordedSteps,
}: ScenarioPanelProps) {
  const issueCount = selfCheck.issues.length;
  const totalWarnCount = warnings.length + slotWarnings.length;

  const actorsPanelNode =
    onSelectActor && onChangeManualMode && onActorCommand && onClearActorOverrides && onToggleManualRecording && onClearRecordedSteps && onInsertRecordedSteps ? (
      <ActorsPanel
        actors={actors}
        selectedActorId={selectedActorId}
        interactionMode={manualMode}
        scenePropIds={scenePropIds}
        recordingActive={manualRecordingActive}
        recordedSteps={recordedManualSteps}
        onSelectActor={onSelectActor}
        onChangeInteractionMode={onChangeManualMode}
        onActorCommand={onActorCommand}
        onClearOverrides={onClearActorOverrides}
        onToggleRecording={onToggleManualRecording}
        onClearRecorded={onClearRecordedSteps}
        onInsertRecordedIntoScenario={onInsertRecordedSteps}
        onNotice={onNotice}
      />
    ) : null;

  return (
    <aside className="flex flex-col bg-[#14171e] border border-[#232833] rounded-md overflow-hidden lg:h-[calc(100vh-116px)] lg:min-h-[540px]">
      {/* Segmented header tabs */}
      <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2.5 border-b border-[#232833] overflow-x-auto">
        <div className="flex items-center gap-0.5 bg-[#0e1014] p-0.5 rounded-md">
          {(
            [
              ['studio', 'Студия'],
              ['camera', 'Камера'],
              ['references', 'Эталоны'],
              ['emotes', 'Эмоции'],
              ['catalog', 'Библиотека'],
              ['tests', 'Тесты'],
              ['showcase', 'Витрина'],
              ['grips', 'Хваты'],
              ['editor', 'JSON'],
              ['checks', `Проверки${issueCount > 0 ? ` (${issueCount})` : ''}`],
              ['warnings', `Ошибки${totalWarnCount > 0 ? ` (${totalWarnCount})` : ''}`],
              ['reference', 'Справка'],
            ] as [RightPanelTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-2 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'bg-[#252b38] text-[#f3f4f6]'
                  : (id === 'checks' && issueCount > 0) || (id === 'warnings' && warnings.length > 0)
                    ? 'text-amber-300 hover:text-amber-200'
                    : 'text-[#9ca3af] hover:text-[#e5e7eb]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Inline status notice */}
      {notice && (
        <div className="px-3.5 py-2 text-xs text-amber-200 bg-[#221d14] border-b border-[#3a2f1a]">
          {notice}
        </div>
      )}

      {/* Story Parts Studio Tab */}
      {tab === 'studio' && (
        <StoryStudioPanel
          onPlayPart={onPlayStoryPart}
          onCheckPartEngine={onCheckStoryPartEngine}
          onScorePartCamera={onScoreStoryPartCamera}
          onRecordPart={onRecordStoryPart}
          onRecordPartsZip={onRecordStoryPartsZip}
          onRecordPartsParallel={
            onRecordStoryPartsParallel ??
            (async (parts, base, _conc, qual) => onRecordStoryPartsZip(parts, base, qual))
          }
          onExportDiagnosticPartsZip={onExportDiagnosticPartsZip}
          onCancelOfflineRecord={onCancelOfflineRecord}
          offlineProgress={offlineProgress}
          parallelProgress={parallelProgress}
          popupBlockedNotice={popupBlockedNotice}
          onDiagnosePart={onDiagnoseStoryPart}
          onNotice={onNotice}
          actorsPanelNode={actorsPanelNode}
        />
      )}

      {/* Camera Director Tab */}
      {tab === 'camera' && (
        <CameraDirectorPanel
          overlay={cameraOverlay}
          liveEval={liveCameraEval}
          report={cameraReport}
          roomId={currentRoomId}
          onChangeOverlay={onChangeCameraOverlay}
          onEvaluateAll={onEvaluateAllCameras}
          onAutoFixCurrent={onAutoFixCurrent}
          onRunDirectorTests={onRunDirectorTests}
          onLoadDirectorTest={onLoadDirectorTest}
          onNotice={onNotice}
        />
      )}

      {/* Reference Frames Calibration Tab */}
      {tab === 'references' && (
        <ReferencesPanel
          onCaptureReference={onCaptureReference}
          onNotice={onNotice}
        />
      )}

      {/* Emotes Library Tab */}
      {tab === 'emotes' && (
        <EmotesPanel
          onPlayEmote={onPlayEmote}
          onNotice={onNotice}
        />
      )}

      {/* Prop Catalog & Model Creator Tab */}
      {tab === 'catalog' && (
        <CatalogPanel
          onAuditSceneProps={onAuditSceneProps}
          onSnapSceneProps={onSnapSceneProps}
          onNotice={onNotice}
        />
      )}

      {/* Test Scenes Tab (T1-T9, L1-L4) */}
      {tab === 'tests' && (
        <div className="flex-1 flex flex-col min-h-0">
          {actorsPanelNode}
          <div className="p-3 border-b border-[#232833] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#9ca3af]">
                Сцен: {TEST_SCENES.length} · Проверено: {Object.keys(testReports).length}
              </span>
              <button
                type="button"
                onClick={onRunAllTests}
                disabled={isExporting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#111318] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>Прогнать все</span>
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportDiagnostics}
                disabled={isExporting}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] disabled:opacity-50 border border-[#2f3646] text-[11px] text-[#e5e7eb] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>{isExporting ? 'Сборка ZIP…' : 'Экспорт диагностики'}</span>
              </button>
              <button
                type="button"
                onClick={onExportAllDiagnostics}
                disabled={isExporting}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] disabled:opacity-50 border border-[#2f3646] text-[11px] text-[#e5e7eb] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>Экспорт всех</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {TEST_SCENE_GROUPS.map((group) => {
              const items = TEST_SCENES.filter((s) => s.group === group);
              return (
                <section key={group} className="space-y-1.5">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7] px-1">
                    {group}
                  </h3>
                  <div className="space-y-1">
                    {items.map((preset) => {
                      const report = testReports[preset.id];
                      const isActive = activeTestId === preset.id;
                      const failed = report && report.issues.length > 0;
                      const passed = report && report.issues.length === 0;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onSelectTestScene(preset)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left text-xs border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#202633] border-amber-500/60 text-[#f8fafc]'
                              : 'bg-[#101319] border-[#222834] text-[#d1d5db] hover:bg-[#191d27]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Play className="w-3 h-3 shrink-0 text-amber-400" />
                            <span className="truncate">{preset.title}</span>
                          </div>
                          {passed && (
                            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" aria-label="Пройдено" />
                          )}
                          {failed && (
                            <span className="inline-flex items-center gap-1 shrink-0 text-amber-300 font-mono text-[11px]">
                              <XCircle className="w-3.5 h-3.5" />
                              {report.issues.length}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Item Showcase Tab */}
      {tab === 'showcase' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="p-3 border-b border-[#232833] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#9ca3af]">
                Предметов на стойке: {STARTER_ITEM_LIST.length}
              </span>
              <button
                type="button"
                onClick={onLaunchShowcase}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#111318] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>Запустить витрину</span>
              </button>
            </div>
            <p className="text-[11px] text-[#9ca3af] leading-relaxed">
              По очереди берёт все предметы в доступных хватах, показывает веер стопок
              (красители, слитки, монеты, зелье) и намеренно проверяет ошибки: ящик одной рукой
              (both_only) и занятый слот.
            </p>
            <SlotReadout slots={actorSlots} />
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {STARTER_ITEM_LIST.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm bg-[#101319] border border-[#222834] text-xs"
              >
                <div className="min-w-0">
                  <p className="text-[#e5e7eb] truncate">{item.label}</p>
                  <p className="text-[10px] font-mono text-[#6b7280]">
                    {item.id} · {item.hands}
                    {item.stackable ? ` · stack≤${item.maxStack}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectGripItem(item.id);
                    setTab('grips');
                  }}
                  className="px-2 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#cbd5e1] cursor-pointer shrink-0"
                >
                  Хват
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grip Editor Tab */}
      {tab === 'grips' && (
        <GripEditorPanel
          selectedItemId={gripItemId}
          selectedProfileName={gripProfileName}
          profile={gripProfile}
          stackCount={gripStackCount}
          showGripMarker={showGripMarker}
          gripReport={gripReport}
          onSelectItem={onSelectGripItem}
          onSelectProfile={onSelectGripProfile}
          onChangeProfile={onChangeGripProfile}
          onChangeStackCount={onChangeGripStackCount}
          onToggleGripMarker={onToggleGripMarker}
          onRunGripSelfCheck={onRunGripSelfCheck}
          onNotice={onNotice}
        />
      )}

      {/* Editor Tab */}
      {tab === 'editor' && (
        <div className="flex-1 flex flex-col min-h-0 p-3 gap-2.5">
          <textarea
            value={jsonText}
            onChange={(e) => onJsonChange(e.target.value)}
            spellCheck={false}
            aria-label="JSON сценарий"
            className="flex-1 w-full min-h-[260px] lg:min-h-0 resize-none bg-[#0b0d11] border border-[#252b37] rounded-md p-3 font-mono text-xs leading-relaxed text-[#e2e8f0] focus:outline-none focus:border-amber-500/70"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onApply}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-[#111318] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileCode className="w-3.5 h-3.5" />
                <span>Применить</span>
              </button>
              <button
                type="button"
                onClick={onFormat}
                className="px-3 py-2 rounded-md bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-xs text-[#d1d5db] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Формат
              </button>
            </div>
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-md text-xs text-[#9ca3af] hover:text-[#f3f4f6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Базовая сцена</span>
            </button>
          </div>
        </div>
      )}

      {/* Self-Check Tab */}
      {tab === 'checks' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="p-3.5 border-b border-[#232833] space-y-3">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div>
                <p className="text-[#8b95a7]">Макс. скольжение</p>
                <p className="text-sm font-semibold tabular-nums text-[#f3f4f6] mt-0.5">
                  {(selfCheck.summary.maxFootSlipM * 100).toFixed(2)} см
                </p>
              </div>
              <div>
                <p className="text-[#8b95a7]">Зазор предмета</p>
                <p className="text-sm font-semibold tabular-nums text-[#f3f4f6] mt-0.5">
                  {(selfCheck.summary.maxPropDistanceM * 100).toFixed(2)} см
                </p>
              </div>
              <div>
                <p className="text-[#8b95a7]">Коллизии / sit-stand</p>
                <p
                  className={`text-sm font-semibold tabular-nums mt-0.5 ${
                    selfCheck.summary.collisionCount + selfCheck.summary.sitStandCollisionCount > 0
                      ? 'text-amber-300'
                      : 'text-[#f3f4f6]'
                  }`}
                >
                  {selfCheck.summary.collisionCount} / {selfCheck.summary.sitStandCollisionCount}
                </p>
              </div>
              <div>
                <p className="text-[#8b95a7]">Путь / слоты / утечки</p>
                <p
                  className={`text-sm font-semibold tabular-nums mt-0.5 ${
                    selfCheck.summary.pathBlockedCount +
                      selfCheck.summary.slotErrorCount +
                      selfCheck.summary.sceneMismatchCount +
                      selfCheck.summary.unknownActionCount >
                    0
                      ? 'text-amber-300'
                      : 'text-[#f3f4f6]'
                  }`}
                >
                  {selfCheck.summary.pathBlockedCount} / {selfCheck.summary.slotErrorCount} /{' '}
                  {selfCheck.summary.sceneMismatchCount}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] text-[#8b95a7]">Слоты персонажа</p>
              <SlotReadout slots={actorSlots} />
            </div>

            <div className="space-y-1">
              <p className="text-[11px] text-[#8b95a7]">
                Предметы-объекты в сцене ({sceneItems.length})
              </p>
              <div className="max-h-24 overflow-y-auto px-2.5 py-1.5 rounded-md bg-[#101319] border border-[#222834] text-[10px] font-mono space-y-0.5">
                {sceneItems.length === 0 ? (
                  <p className="text-[#4b5563]">в сцене нет предметов</p>
                ) : (
                  sceneItems.map((it, idx) => (
                    <div key={`${it.itemId}_${it.location}_${idx}`} className="flex items-center justify-between gap-2">
                      <span className="text-[#e5e7eb] truncate">{it.itemId}</span>
                      <span className="text-[#8b95a7] truncate">{it.location}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onRunFullCheck}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-[#111318] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>Прогнать текущую</span>
              </button>
              <button
                type="button"
                onClick={onDownloadReport}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-xs text-[#e5e7eb] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
            </div>
            <p className="text-[11px] text-[#6b7280] tabular-nums">
              Проверок выполнено: {selfCheck.summary.totalChecksRun}
              {selfCheck.summary.completedFullSweep ? ' · полный прогон' : ''}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
            {(() => {
              const items: ThreeLevelItem[] = selfCheck.issues.map((issue) => ({
                timeSec: issue.time,
                severity:
                  issue.kind === 'collision' ||
                  issue.kind === 'sit_stand_collision' ||
                  issue.kind === 'slot_error' ||
                  issue.kind === 'scene_item_mismatch' ||
                  issue.kind === 'path_blocked'
                    ? 'error'
                    : 'warn',
                code: issue.kind,
                message: `${ISSUE_KIND_LABEL[issue.kind] ?? issue.kind}: ${issue.description}`,
              }));
              return (
                <ThreeLevelReportView
                  report={buildThreeLevelReport(activeTestId || 'scenario', items, selfCheck)}
                />
              );
            })()}
          </div>
        </div>
      )}

      {/* Warnings Tab */}
      {tab === 'warnings' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
          {warnings.length === 0 && slotWarnings.length === 0 ? (
            <p className="text-sm text-[#9ca3af] py-6 text-center">
              Предупреждений нет. Все действия, слоты и блоки распознаны.
            </p>
          ) : (
            <>
              {slotWarnings.map((msg, i) => (
                <div
                  key={`slot_w_${i}_${msg}`}
                  className="flex items-start gap-2.5 px-3 py-2.5 rounded-md bg-[#1e1a13] border border-[#3d3019] text-xs text-amber-200"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-medium break-words">{msg}</p>
                    <p className="text-[#a8a29e]">Правило слота / hands</p>
                  </div>
                </div>
              ))}
              {warnings.map((w) => (
                <div
                  key={w.id}
                  className="flex items-start gap-2.5 px-3 py-2.5 rounded-md bg-[#1e1a13] border border-[#3d3019] text-xs text-amber-200"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-medium break-words">{w.message}</p>
                    {typeof w.stepIndex === 'number' && (
                      <p className="text-[#a8a29e]">Шаг #{w.stepIndex} пропущен без остановки плеера</p>
                    )}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* Reference Tab */}
      {tab === 'reference' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-5 text-xs">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[#f3f4f6]">Действия</h3>
            <div className="divide-y divide-[#232833] border-t border-b border-[#232833]">
              {ANIMATION_LIST.map((anim) => (
                <div key={anim.name} className="py-2 space-y-0.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <code className="font-mono text-amber-300 font-medium">{anim.name}</code>
                    <span className="text-[#6b7280] tabular-nums">{anim.defaultDuration} с</span>
                  </div>
                  <p className="text-[#9ca3af]">{anim.description}</p>
                  {anim.argsHint && (
                    <p className="font-mono text-[11px] text-[#6b7280]">args: {anim.argsHint}</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-[#f3f4f6]">Предметы (по данным)</h3>
            <p className="text-[#9ca3af] leading-relaxed font-mono text-[11px]">
              {STARTER_ITEM_LIST.map((i) => `${i.id} (${i.label})`).join(', ')}
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-[#f3f4f6]">Типы блоков</h3>
            <p className="text-[#9ca3af] leading-relaxed font-mono text-[11px]">
              {REGISTERED_BLOCK_TYPES.join(', ')}
            </p>
          </section>
        </div>
      )}
    </aside>
  );
}
