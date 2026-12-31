import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileWarning,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { directorLogStore } from '../camera-director/directorLog';
import {
  buildDirectorReviewFromCameraReport,
  type DirectorAutoFixResult,
  type DirectorReviewResult,
} from '../camera-director/directorReview';
import { directionRulesStore } from '../camera-director/directionRulesStore';
import {
  METRIC_LABELS,
  MOOD_LABELS,
  type CameraFrameEvaluation,
  type CameraOverlayOptions,
  type MetricKey,
  type StoryCameraReport,
} from '../camera-director/types';
import { cameraWeightsStore } from '../camera-director/weightsStore';
import {
  buildThreeLevelReport,
  type ThreeLevelItem,
} from '../diagnostics/threeLevelReport';
import { passportStore } from '../rooms/passportStore';
import type { PassportValidationResult, ScenePassport } from '../rooms/types';
import { ThreeLevelReportView } from './ThreeLevelReportView';

export interface DirectorTestSummary {
  id: string;
  title: string;
  score: number;
  status: string;
  statusLabel: string;
  errorCount: number;
  toneHighCount: number;
  occludedCount: number;
  summary: string;
}

interface CameraDirectorPanelProps {
  overlay: CameraOverlayOptions;
  liveEval: CameraFrameEvaluation | null;
  report: StoryCameraReport | null;
  roomId?: string;
  onChangeOverlay: (patch: Partial<CameraOverlayOptions>) => void;
  onEvaluateAll: () => void;
  onAutoFixCurrent?: () => Promise<DirectorAutoFixResult | null>;
  onRunDirectorTests?: () => Promise<DirectorTestSummary[]>;
  onLoadDirectorTest?: (file: string) => Promise<void>;
  onNotice: (msg: string) => void;
}

const METRIC_ORDER: MetricKey[] = [
  'visibility',
  'occlusion',
  'shotSize',
  'composition',
  'angle',
  'symmetry',
  'depth',
  'safety',
  'continuity',
];

function badgeClass(score: number): string {
  if (score >= 0.75) return 'text-emerald-300 bg-emerald-950/50 border-emerald-700/60';
  if (score >= 0.5) return 'text-amber-300 bg-amber-950/50 border-amber-700/60';
  return 'text-red-300 bg-red-950/50 border-red-700/60';
}

function barColor(score: number): string {
  if (score >= 0.75) return 'bg-emerald-400';
  if (score >= 0.5) return 'bg-amber-400';
  return 'bg-red-400';
}

function downloadJson(data: string, filename: string): void {
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CameraDirectorPanel({
  overlay,
  liveEval,
  report,
  roomId = 'station_dining',
  onChangeOverlay,
  onEvaluateAll,
  onAutoFixCurrent,
  onRunDirectorTests,
  onLoadDirectorTest,
  onNotice,
}: CameraDirectorPanelProps) {
  const [showWeights, setShowWeights] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showPassport, setShowPassport] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [expandedBodyTool, setExpandedBodyTool] = useState<string | null>(null);
  const [weightsText, setWeightsText] = useState(() => cameraWeightsStore.exportJson());
  const [rulesText, setRulesText] = useState(() => directionRulesStore.exportJson());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [passport, setPassport] = useState<ScenePassport | null>(() => passportStore.get(roomId));
  const [passportVal, setPassportVal] = useState<PassportValidationResult | null>(() =>
    passportStore.validate(roomId)
  );
  const [autoFixResult, setAutoFixResult] = useState<DirectorAutoFixResult | null>(null);
  const [testResults, setTestResults] = useState<DirectorTestSummary[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void passportStore.load(roomId).then((p) => {
      setPassport(p);
      setPassportVal(passportStore.validate(roomId));
    });
  }, [roomId]);

  const review: DirectorReviewResult | null = report
    ? buildDirectorReviewFromCameraReport(report, false)
    : null;

  const handleCopy = async (text: string, key: string, msg = 'Скопировано в буфер.') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
      onNotice(msg);
    } catch {
      onNotice('Не удалось скопировать в буфер.');
    }
  };

  const handleApplyWeights = () => {
    const res = cameraWeightsStore.importJson(weightsText);
    if (!res.ok) {
      onNotice(res.error || 'Ошибка в JSON весов.');
      return;
    }
    onEvaluateAll();
    onNotice('Веса camera-weights.json применены.');
  };

  const handleApplyRules = () => {
    const res = directionRulesStore.importJson(rulesText);
    if (!res.ok) {
      onNotice(res.error || 'Ошибка в direction-rules.json.');
      return;
    }
    onEvaluateAll();
    onNotice('Правила direction-rules.json применены.');
  };

  const handleAutoFix = async () => {
    if (!onAutoFixCurrent) return;
    setBusy(true);
    try {
      const res = await onAutoFixCurrent();
      setAutoFixResult(res);
    } finally {
      setBusy(false);
    }
  };

  const handleRunTests = async () => {
    if (!onRunDirectorTests) return;
    setBusy(true);
    try {
      const res = await onRunDirectorTests();
      setTestResults(res);
    } finally {
      setBusy(false);
    }
  };

  const topMistakes = directorLogStore.getTopMistakes(5);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Controls header */}
      <div className="p-3 border-b border-[#232833] bg-[#11141a] space-y-2">
        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#f3f4f6] cursor-pointer">
          <input
            type="checkbox"
            checked={overlay.enabled}
            onChange={(e) => onChangeOverlay({ enabled: e.target.checked })}
            className="accent-amber-500"
          />
          <Eye className="w-3.5 h-3.5 text-amber-400" />
          <span>Наложение режиссёра (не пишется в видео)</span>
        </label>

        <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#cbd5e1]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={overlay.showBoxes}
              onChange={(e) => onChangeOverlay({ showBoxes: e.target.checked })}
              className="accent-amber-500"
            />
            <span>Рамки актёров</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={overlay.showThirds}
              onChange={(e) => onChangeOverlay({ showThirds: e.target.checked })}
              className="accent-amber-500"
            />
            <span>Сетка третей</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={overlay.showSymmetry}
              onChange={(e) => onChangeOverlay({ showSymmetry: e.target.checked })}
              className="accent-amber-500"
            />
            <span>Линия симметрии</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={overlay.showMetrics}
              onChange={(e) => onChangeOverlay({ showMetrics: e.target.checked })}
              className="accent-amber-500"
            />
            <span>Числа на кадре</span>
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onEvaluateAll}
            disabled={busy}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#111318] text-xs font-semibold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Review</span>
          </button>
          {onAutoFixCurrent && (
            <button
              type="button"
              onClick={() => void handleAutoFix()}
              disabled={busy}
              className="px-2 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] disabled:opacity-50 border border-[#2f3646] text-[11px] text-[#e5e7eb] inline-flex items-center gap-1 cursor-pointer"
              title="Автоисправление + повтор review (до 3 попыток)"
            >
              <Wrench className="w-3 h-3" />
              <span>Авто-фикс</span>
            </button>
          )}
          {onRunDirectorTests && (
            <button
              type="button"
              onClick={() => void handleRunTests()}
              disabled={busy}
              className="px-2 py-1.5 rounded-sm bg-sky-900/60 hover:bg-sky-800/70 disabled:opacity-50 border border-sky-700/60 text-[11px] text-sky-200 inline-flex items-center gap-1 cursor-pointer"
              title="Прогнать 6 тестовых сценариев (трагедия, конфликт тона, заслонённый хлеб, затылок, пустота, стол)"
            >
              <span>6 тестов</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setShowPassport((v) => !v);
              setPassport(passportStore.get(roomId));
              setPassportVal(passportStore.validate(roomId));
            }}
            className={`px-2 py-1 rounded-sm border text-[10px] inline-flex items-center gap-1 cursor-pointer ${
              passportVal && !passportVal.valid
                ? 'bg-red-950/50 border-red-700/60 text-red-200'
                : 'bg-[#1a1f29] border-[#2c3444] text-[#cbd5e1]'
            }`}
          >
            <MapPin className="w-3 h-3" />
            <span>Паспорт</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRulesText(directionRulesStore.exportJson());
              setShowRules((v) => !v);
            }}
            className="px-2 py-1 rounded-sm bg-[#1a1f29] border border-[#2c3444] text-[10px] text-[#cbd5e1] inline-flex items-center gap-1 cursor-pointer"
          >
            <BookOpen className="w-3 h-3" />
            <span>Правила</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setWeightsText(cameraWeightsStore.exportJson());
              setShowWeights((v) => !v);
            }}
            className="px-2 py-1 rounded-sm bg-[#1a1f29] border border-[#2c3444] text-[10px] text-[#cbd5e1] inline-flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Веса</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLog((v) => !v)}
            className="px-2 py-1 rounded-sm bg-[#1a1f29] border border-[#2c3444] text-[10px] text-[#cbd5e1] inline-flex items-center gap-1 cursor-pointer"
          >
            <FileWarning className="w-3 h-3" />
            <span>Журнал ({topMistakes.length})</span>
          </button>
          {report && (
            <button
              type="button"
              onClick={() => downloadJson(JSON.stringify(report, null, 2), `camera-report-${Date.now()}.json`)}
              className="px-2 py-1 rounded-sm bg-[#1a1f29] border border-[#2c3444] text-[10px] text-[#cbd5e1] inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>JSON</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Scene Passport viewer & validation */}
      {showPassport && (
        <div className="p-3 border-b border-[#232833] bg-[#0f1218] space-y-2 text-[11px] max-h-60 overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[#f3f4f6]">
              Паспорт сцены: <span className="font-mono text-amber-300">{roomId}</span>
            </span>
            {passport && (
              <button
                type="button"
                onClick={() => downloadJson(passportStore.exportJson(roomId), `${roomId}.scene.json`)}
                className="px-1.5 py-0.5 rounded-sm bg-[#1f2430] text-[10px] text-[#cbd5e1] cursor-pointer"
              >
                Скачать
              </button>
            )}
          </div>
          {!passport ? (
            <p className="text-[#8b95a7]">Для комнаты «{roomId}» паспорт не подключён.</p>
          ) : (
            <>
              <p className="text-[10px] text-[#9ca3af]">
                Объектов: {passport.objects.length} · Зон: {passport.zones.length} · Якорей: {passport.cameraAnchors.length}
              </p>
              {passportVal?.valid ? (
                <div className="flex items-center gap-1.5 text-emerald-300 text-[10px]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Валидатор паспорта: ошибок нет</span>
                </div>
              ) : (
                <div className="space-y-1 text-[10px] text-red-200">
                  {passportVal?.errors.map((e, i) => (
                    <p key={i}>• [ERR] {e.message}</p>
                  ))}
                </div>
              )}
              {passportVal && passportVal.warnings.length > 0 && (
                <div className="space-y-0.5 text-[10px] text-amber-200">
                  {passportVal.warnings.map((w, i) => (
                    <p key={i}>• [WARN] {w.message}</p>
                  ))}
                </div>
              )}
              <div className="text-[10px] text-[#9ca3af] font-mono">
                Якоря: {passport.cameraAnchors.map((a) => a.id).join(', ')}
              </div>
            </>
          )}
        </div>
      )}

      {/* Collapsible direction-rules.json editor */}
      {showRules && (
        <div className="p-3 border-b border-[#232833] bg-[#0f1218] space-y-2 text-[11px]">
          <p className="text-[#cbd5e1] font-medium">Правила режиссуры (direction-rules.json)</p>
          <textarea
            value={rulesText}
            onChange={(e) => setRulesText(e.target.value)}
            rows={7}
            spellCheck={false}
            className="w-full p-2 rounded-sm bg-[#090b0f] border border-[#2a3140] font-mono text-[10px] text-[#e5e7eb] resize-y"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                directionRulesStore.reset();
                setRulesText(directionRulesStore.exportJson());
                onEvaluateAll();
              }}
              className="px-2 py-1 rounded-sm bg-[#1f2430] text-[#cbd5e1] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Сброс</span>
            </button>
            <button
              type="button"
              onClick={handleApplyRules}
              className="px-2.5 py-1 rounded-sm bg-amber-500 text-[#111318] font-medium cursor-pointer"
            >
              Применить
            </button>
          </div>
        </div>
      )}

      {/* Collapsible weights editor */}
      {showWeights && (
        <div className="p-3 border-b border-[#232833] bg-[#0f1218] space-y-2 text-[11px]">
          <p className="text-[#cbd5e1] font-medium">Веса и пороги (camera-weights.json)</p>
          <textarea
            value={weightsText}
            onChange={(e) => setWeightsText(e.target.value)}
            rows={6}
            spellCheck={false}
            className="w-full p-2 rounded-sm bg-[#090b0f] border border-[#2a3140] font-mono text-[10px] text-[#e5e7eb] resize-y"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                cameraWeightsStore.reset();
                setWeightsText(cameraWeightsStore.exportJson());
                onEvaluateAll();
              }}
              className="px-2 py-1 rounded-sm bg-[#1f2430] text-[#cbd5e1] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Сброс</span>
            </button>
            <button
              type="button"
              onClick={handleApplyWeights}
              className="px-2.5 py-1 rounded-sm bg-amber-500 text-[#111318] font-medium cursor-pointer"
            >
              Применить
            </button>
          </div>
        </div>
      )}

      {/* Collapsible director_log.json / notes.md top-5 */}
      {showLog && (
        <div className="p-3 border-b border-[#232833] bg-[#0f1218] space-y-2 text-[10px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[#f3f4f6]">Топ-5 ошибок (director_log.json)</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  void handleCopy(directorLogStore.formatNotesSection(5), 'notes_md', 'Блок для notes.md скопирован.')
                }
                className="px-1.5 py-0.5 rounded-sm bg-[#1f2430] text-[#cbd5e1] cursor-pointer"
              >
                В notes.md
              </button>
              <button
                type="button"
                onClick={() => downloadJson(directorLogStore.exportJson(), 'director_log.json')}
                className="px-1.5 py-0.5 rounded-sm bg-[#1f2430] text-[#cbd5e1] cursor-pointer"
              >
                log.json
              </button>
              <button
                type="button"
                onClick={() => {
                  const md = `# Отчёт режиссёра\n\n${directorLogStore.formatNotesSection(5)}\n`;
                  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'director_report.md';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-1.5 py-0.5 rounded-sm bg-[#1f2430] text-[#cbd5e1] cursor-pointer"
              >
                отчёт.md
              </button>
            </div>
          </div>
          {topMistakes.length === 0 ? (
            <p className="text-[#8b95a7]">Пока чисто — повторяющихся ошибок нет.</p>
          ) : (
            <div className="space-y-1 text-[#cbd5e1]">
              {topMistakes.map((e, i) => (
                <p key={e.code}>
                  {i + 1}. <span className="font-mono text-amber-300">{e.code}</span> (×{e.count}): {e.sampleMessage}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Director test scenarios results */}
        {testResults && (
          <section className="p-2.5 rounded-md bg-[#101319] border border-sky-800/40 space-y-2">
            <p className="text-xs font-medium text-sky-200">Результаты {testResults.length} тестов режиссёра</p>
            {testResults.map((t) => (
              <div
                key={t.id}
                className="p-2 rounded-sm bg-[#141821] border border-[#232a38] space-y-1 text-[10px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#f3f4f6]">{t.title}</span>
                  <span className={`px-1.5 py-0.5 rounded-sm border font-mono font-semibold ${badgeClass(t.score)}`}>
                    {Math.round(t.score * 100)}% · {t.statusLabel}
                  </span>
                </div>
                <p className="text-[#9ca3af]">{t.summary}</p>
                {onLoadDirectorTest && (
                  <button
                    type="button"
                    onClick={() => void onLoadDirectorTest(t.id)}
                    className="text-sky-300 hover:text-sky-200 underline cursor-pointer"
                  >
                    Открыть сцену
                  </button>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Auto-fix result banner */}
        {autoFixResult && (
          <section className="p-2.5 rounded-md bg-[#101319] border border-[#283142] space-y-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#f3f4f6]">
                Автоисправление ({autoFixResult.attempts} поп.): {autoFixResult.finalReview.statusLabel}
              </span>
              <span className={`px-1.5 py-0.5 rounded-sm border font-mono ${badgeClass(autoFixResult.finalReview.overallScore)}`}>
                {Math.round(autoFixResult.finalReview.overallScore * 100)}%
              </span>
            </div>
            <div className="text-sky-200/90">
              Выбран вариант: <span className="font-semibold text-sky-100">{autoFixResult.chosenVariantLabel}</span> — {autoFixResult.selectionReason}
            </div>
            {autoFixResult.changesLog.map((line, i) => (
              <p key={i} className="text-[#cbd5e1]">• {line}</p>
            ))}
            {autoFixResult.reason && (
              <p className="text-amber-300">Причина: {autoFixResult.reason}</p>
            )}
          </section>
        )}

        {/* Live current frame readout */}
        {liveEval && (
          <section className="p-2.5 rounded-md bg-[#101319] border border-[#222834] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-[#f3f4f6]">
                Текущий кадр · {MOOD_LABELS[liveEval.mood]} · {liveEval.detectedShot}
              </div>
              <span
                className={`px-1.5 py-0.5 rounded-sm border font-mono text-xs font-semibold tabular-nums ${badgeClass(liveEval.score)}`}
              >
                {Math.round(liveEval.score * 100)}%
              </span>
            </div>

            <div className="space-y-1">
              {METRIC_ORDER.map((k) => {
                const v = liveEval.metrics[k];
                return (
                  <div key={k} className="flex items-center gap-2 text-[10px]">
                    <span className="w-24 text-[#9ca3af] shrink-0">{METRIC_LABELS[k]}</span>
                    <div className="flex-1 h-1.5 bg-[#1c212b] rounded-sm overflow-hidden">
                      <div className={`h-full ${barColor(v)}`} style={{ width: `${Math.round(v * 100)}%` }} />
                    </div>
                    <span className="w-8 text-right font-mono tabular-nums text-[#e5e7eb]">
                      {Math.round(v * 100)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Full director review report */}
        {!report || !review ? (
          <p className="text-xs text-[#8b95a7] text-center py-6">
            Нажмите «Review» для полной режиссёрской оценки или «6 тестов» для проверки дефектов.
          </p>
        ) : (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="text-xs text-[#cbd5e1] flex items-center gap-1.5">
                {review.status === 'ready' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-red-400" />
                )}
                <span>Статус: <strong className="text-[#f3f4f6]">{review.statusLabel}</strong></span>
              </div>
              <span className={`px-2 py-0.5 rounded-sm border font-mono text-xs font-semibold tabular-nums ${badgeClass(review.overallScore)}`}>
                {Math.round(review.overallScore * 100)}%
              </span>
            </div>

            {/* Dedicated Tone Conflict Row (blocks "готова"!) */}
            {review.toneHighConflicts.length > 0 && (
              <div className="p-2 rounded-sm bg-red-950/50 border border-red-700/70 text-[10px] text-red-200 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Конфликт тона (блокирует «готова»):</p>
                  {review.toneHighConflicts.map((tc, i) => (
                    <p key={i}>
                      • {tc.message} ({tc.actorId}: {tc.actorEmotion}) → замените на {tc.suggestions.slice(0, 2).join('/')}
                    </p>
                  ))}
                </div>
              </div>
            )}
            {review.toneWarnings.length > 0 && (
              <div className="p-2 rounded-sm bg-amber-950/40 border border-amber-700/50 text-[10px] text-amber-200">
                <p className="font-semibold">Предупреждение по тону:</p>
                {review.toneWarnings.map((tc, i) => (
                  <p key={i}>• {tc.message} ({tc.actorId}: {tc.actorEmotion})</p>
                ))}
              </div>
            )}

            <ThreeLevelReportView compact report={review.threeLevelReport} />

            {/* 6 Eye & Body diagnostic tools (1 score + max 3 items by default, details on click) */}
            {report.bodyDiagnostics && (
              <div className="p-2.5 rounded-md bg-[#101319] border border-[#222834] space-y-1.5 text-[10px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#e5e7eb]">Глаза и тело (6 проверок)</span>
                  <span className={`px-1.5 py-0.5 rounded-sm border font-mono ${badgeClass(report.bodyDiagnostics.overallScore)}`}>
                    {Math.round(report.bodyDiagnostics.overallScore * 100)}%
                  </span>
                </div>
                {report.bodyDiagnostics.ordered.map((tool) => {
                  const isOpen = expandedBodyTool === tool.id;
                  const shown = isOpen ? tool.allIssues : tool.topIssues;
                  return (
                    <div key={tool.id} className="border-t border-[#1e2430] pt-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setExpandedBodyTool(isOpen ? null : tool.id)}
                        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer hover:text-white"
                      >
                        <span className="text-[#cbd5e1]">{tool.label}</span>
                        <span className="font-mono text-[#9ca3af]">
                          {Math.round(tool.score * 100)}%
                          {tool.allIssues.length > 0 ? ` · ${tool.allIssues.length}` : ' · ok'}
                        </span>
                      </button>
                      {shown.map((it, idx) => (
                        <p key={idx} className={it.severity === 'error' ? 'text-red-300 pl-2' : 'text-amber-200/90 pl-2'}>
                          • {it.message}
                        </p>
                      ))}
                      {!isOpen && tool.allIssues.length > 3 && (
                        <p className="text-[#6b7280] pl-2">…ещё {tool.allIssues.length - 3} (нажмите на строку)</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {report.shots.map((shot) => (
              <div
                key={shot.cueIndex}
                className="p-2.5 rounded-md bg-[#101319] border border-[#222834] space-y-1.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[#8b95a7]">
                      {shot.startTime.toFixed(1)}–{shot.endTime.toFixed(1)} с
                    </span>
                    <span className="mx-1.5 text-[#4b5563]">·</span>
                    <span className="text-[#9ca3af]">{MOOD_LABELS[shot.mood]}</span>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-[10px] font-semibold tabular-nums shrink-0 ${badgeClass(shot.score)}`}>
                    {Math.round(shot.score * 100)}%
                  </span>
                </div>

                {shot.direction && (
                  <div className="text-[10px] text-[#9ca3af] space-y-0.5">
                    <div>
                      Свет: <span className={shot.direction.lighting.ok ? 'text-emerald-300' : 'text-amber-300'}>
                        {shot.direction.lighting.tone} ({Math.round(shot.direction.lighting.luminance * 100)}%)
                      </span>
                      {' · '}Контекст: {Math.round(shot.direction.contextScore * 100)}%
                      {' · '}План/эмоция: {Math.round(shot.direction.emotionPlanScore * 100)}%
                    </div>
                    {shot.direction.importantObjects.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {shot.direction.importantObjects.map((o) => (
                          <span
                            key={o.id}
                            className={`px-1.5 py-0.5 rounded-sm border font-mono text-[9px] ${
                              o.visible && !o.occluded
                                ? 'border-emerald-800/60 text-emerald-300 bg-emerald-950/30'
                                : 'border-red-800/60 text-red-300 bg-red-950/30'
                            }`}
                          >
                            {o.id}: {!o.visible ? 'нет в кадре' : o.occluded ? `перекрыт (${o.blockedBy || '?'})` : `${o.screenAreaPct}%`}
                          </span>
                        ))}
                      </div>
                    )}
                    {shot.direction.drama.drama >= 0.7 && shot.direction.drama.missing.length > 0 && (
                      <p className="text-amber-200">
                        Драма {shot.direction.drama.drama.toFixed(1)}: {shot.direction.drama.missing.join(', ')}
                      </p>
                    )}
                  </div>
                )}

                {shot.alternatives.length > 0 && (
                  <div className="pt-1 border-t border-[#1e2430] space-y-1">
                    {shot.alternatives.slice(0, 2).map((alt) => {
                      const copyKey = `${shot.cueIndex}_${alt.rank}`;
                      return (
                        <div
                          key={alt.rank}
                          className="flex items-start justify-between gap-2 px-2 py-1 rounded-sm bg-[#151922] border border-[#242b3a]"
                        >
                          <p className="text-[10px] text-[#e5e7eb] min-w-0">
                            #{alt.rank} <span className="font-mono text-emerald-300">{Math.round(alt.score * 100)}%</span> · {alt.description}
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleCopy(alt.scenarioJson, copyKey, 'JSON камеры скопирован.')}
                            className="p-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] text-[#cbd5e1] shrink-0 cursor-pointer"
                          >
                            {copiedKey === copyKey ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
