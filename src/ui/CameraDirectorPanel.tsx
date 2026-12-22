import { Check, Copy, Download, Eye, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useState } from 'react';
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
import { ThreeLevelReportView } from './ThreeLevelReportView';

interface CameraDirectorPanelProps {
  overlay: CameraOverlayOptions;
  liveEval: CameraFrameEvaluation | null;
  report: StoryCameraReport | null;
  onChangeOverlay: (patch: Partial<CameraOverlayOptions>) => void;
  onEvaluateAll: () => void;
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

export function CameraDirectorPanel({
  overlay,
  liveEval,
  report,
  onChangeOverlay,
  onEvaluateAll,
  onNotice,
}: CameraDirectorPanelProps) {
  const [showWeights, setShowWeights] = useState(false);
  const [weightsText, setWeightsText] = useState(() => cameraWeightsStore.exportJson());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
      onNotice('JSON камеры скопирован в буфер.');
    } catch {
      onNotice('Не удалось скопировать в буфер.');
    }
  };

  const handleDownloadReport = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `camera-report-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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

  const handleResetWeights = () => {
    cameraWeightsStore.reset();
    setWeightsText(cameraWeightsStore.exportJson());
    onEvaluateAll();
    onNotice('Веса сброшены к значениям по умолчанию.');
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Overlay toggles */}
      <div className="p-3 border-b border-[#232833] bg-[#11141a] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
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
        </div>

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

        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={onEvaluateAll}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-sm bg-amber-500 hover:bg-amber-400 text-[#111318] text-xs font-semibold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Оценить все планы</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setWeightsText(cameraWeightsStore.exportJson());
              setShowWeights((v) => !v);
            }}
            className="px-2.5 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#e5e7eb] inline-flex items-center gap-1 cursor-pointer"
            title="Настройка camera-weights.json"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Веса</span>
          </button>
          {report && (
            <button
              type="button"
              onClick={handleDownloadReport}
              className="px-2.5 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#e5e7eb] inline-flex items-center gap-1 cursor-pointer"
              title="Скачать JSON отчёт по камере"
            >
              <Download className="w-3 h-3" />
              <span>JSON</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible weights editor */}
      {showWeights && (
        <div className="p-3 border-b border-[#232833] bg-[#0f1218] space-y-2 text-[11px]">
          <p className="text-[#cbd5e1] font-medium">Веса и пороги (camera-weights.json)</p>
          <textarea
            value={weightsText}
            onChange={(e) => setWeightsText(e.target.value)}
            rows={7}
            spellCheck={false}
            className="w-full p-2 rounded-sm bg-[#090b0f] border border-[#2a3140] font-mono text-[10px] text-[#e5e7eb] resize-y"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={handleResetWeights}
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

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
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
                      <div
                        className={`h-full ${barColor(v)}`}
                        style={{ width: `${Math.round(v * 100)}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono tabular-nums text-[#e5e7eb]">
                      {Math.round(v * 100)}%
                    </span>
                  </div>
                );
              })}
            </div>

            {liveEval.reasons.length > 0 && (
              <div className="pt-1 border-t border-[#1e2430] space-y-0.5 text-[10px] text-amber-200/90">
                {liveEval.reasons.map((r, i) => (
                  <p key={i}>• {r}</p>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Full timeline camera report */}
        {!report ? (
          <p className="text-xs text-[#8b95a7] text-center py-6">
            Нажмите «Оценить все планы», чтобы посчитать оценку каждого кадра и получить по 3 альтернативы.
          </p>
        ) : (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="text-xs text-[#cbd5e1]">
                Планов: <span className="font-mono text-[#f3f4f6]">{report.shotCount}</span> · Средняя оценка:
              </div>
              <span
                className={`px-2 py-0.5 rounded-sm border font-mono text-xs font-semibold tabular-nums ${badgeClass(report.averageScore)}`}
              >
                {Math.round(report.averageScore * 100)}%
              </span>
            </div>

            {(() => {
              const items: ThreeLevelItem[] = report.shots
                .filter((s) => s.score < 0.75 || s.reasons.length > 0)
                .sort((a, b) => a.score - b.score)
                .map((s) => ({
                  timeSec: s.startTime,
                  severity: s.score < 0.5 ? 'error' : 'warn',
                  code: s.autoDirected ? 'auto' : s.mode,
                  message: `План ${Math.round(s.score * 100)}%: ${s.reasons[0] ?? 'низкая оценка кадра'}`,
                }));
              return (
                <ThreeLevelReportView
                  compact
                  report={buildThreeLevelReport('camera', items, report)}
                />
              );
            })()}

            {report.shots.map((shot) => (
              <div
                key={shot.cueIndex}
                className="p-2.5 rounded-md bg-[#101319] border border-[#222834] space-y-2 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[#8b95a7]">
                      {shot.startTime.toFixed(1)}–{shot.endTime.toFixed(1)} с
                    </span>
                    <span className="mx-1.5 text-[#4b5563]">·</span>
                    <span className="text-[#f3f4f6] font-medium">
                      {shot.autoDirected ? 'auto' : shot.mode}
                    </span>
                    <span className="mx-1.5 text-[#4b5563]">·</span>
                    <span className="text-[#9ca3af]">{MOOD_LABELS[shot.mood]}</span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded-sm border font-mono text-[10px] font-semibold tabular-nums shrink-0 ${badgeClass(shot.score)}`}
                  >
                    {Math.round(shot.score * 100)}%
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[10px] font-mono text-[#7f899c]">
                  <span>старт {Math.round(shot.startScore * 100)}%</span>
                  <span>середина {Math.round(shot.midScore * 100)}%</span>
                  <span>конец {Math.round(shot.endScore * 100)}%</span>
                  <span>· фокус: {shot.focus.join(', ')}</span>
                </div>

                {shot.reasons.length > 0 && (
                  <div className="space-y-0.5 text-[10px] text-amber-200/90">
                    {shot.reasons.map((r, i) => (
                      <p key={i}>• {r}</p>
                    ))}
                  </div>
                )}

                {shot.alternatives.length > 0 && (
                  <div className="pt-1.5 border-t border-[#1e2430] space-y-1">
                    <p className="text-[10px] text-[#8b95a7] uppercase tracking-wide">
                      Топ-3 альтернативы
                    </p>
                    {shot.alternatives.map((alt) => {
                      const copyKey = `${shot.cueIndex}_${alt.rank}`;
                      return (
                        <div
                          key={alt.rank}
                          className="flex items-start justify-between gap-2 px-2 py-1 rounded-sm bg-[#151922] border border-[#242b3a]"
                        >
                          <div className="min-w-0">
                            <p className="text-[10px] text-[#e5e7eb]">
                              #{alt.rank} <span className="font-mono text-emerald-300">{Math.round(alt.score * 100)}%</span> · {alt.description}
                            </p>
                            <p className="font-mono text-[9px] text-[#7f899c] truncate">
                              {alt.scenarioJson}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopy(alt.scenarioJson, copyKey)}
                            className="p-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] text-[#cbd5e1] shrink-0 cursor-pointer"
                            title="Скопировать JSON камеры"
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
