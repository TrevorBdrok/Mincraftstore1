import { useEffect, useMemo, useState } from 'react';
import { Download, ThumbsDown, ThumbsUp, Trash2, SlidersHorizontal, RotateCcw } from 'lucide-react';
import {
  calibrateWeightsFromReferences,
  REFERENCE_REASONS,
  referencesStore,
  type ReferenceFrameEntry,
  type ReferenceLabel,
  type ReferenceReason,
} from '../camera-director/referencesStore';
import { cameraWeightsStore } from '../camera-director/weightsStore';
import { METRIC_LABELS, type MetricKey, type MomentMood } from '../camera-director/types';

interface ReferencesPanelProps {
  onCaptureReference?: (
    label: ReferenceLabel,
    reason?: ReferenceReason,
    note?: string
  ) => Omit<ReferenceFrameEntry, 'id' | 'createdAt'> | null;
  onNotice: (msg: string) => void;
}

const ALL_MOODS: MomentMood[] = [
  'calm',
  'emotion',
  'tension',
  'sadness',
  'tragedy',
  'warmth',
  'comedy',
  'reveal',
  'fear',
  'action',
  'transition',
];

function downloadJsonFile(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReferencesPanel({ onCaptureReference, onNotice }: ReferencesPanelProps) {
  const [refs, setRefs] = useState<ReferenceFrameEntry[]>([]);
  const [selectedReason, setSelectedReason] = useState<ReferenceReason>('перекрыто');
  const [noteText, setNoteText] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void referencesStore.load().then((list) => {
      setRefs(list);
      setLoaded(true);
    });
  }, []);

  const calibration = useMemo(
    () => calibrateWeightsFromReferences(refs, cameraWeightsStore.get()),
    [refs]
  );

  const handleMark = (label: ReferenceLabel) => {
    if (!onCaptureReference) {
      onNotice('Захват кадра недоступен.');
      return;
    }
    const snap = onCaptureReference(label, label === 'bad' ? selectedReason : undefined, noteText.trim() || undefined);
    if (!snap) {
      onNotice('Не удалось снять текущий кадр.');
      return;
    }
    referencesStore.add(snap);
    setRefs(referencesStore.list());
    setNoteText('');
    onNotice(
      label === 'good'
        ? `Добавлен эталон «Хорошо» (ч.${snap.part}, ${snap.timeSec} с).`
        : `Добавлен эталон «Плохо: ${selectedReason}» (ч.${snap.part}, ${snap.timeSec} с).`
    );
  };

  const handleApplyWeights = () => {
    const base = cameraWeightsStore.get();
    const moodWeights = { ...base.moodWeights };
    for (const mood of ALL_MOODS) {
      moodWeights[mood] = {
        ...moodWeights[mood],
        ...(calibration.weights as Record<MetricKey, number>),
      };
    }
    cameraWeightsStore.applyPartial({ moodWeights });
    onNotice('Откалиброванные веса применены к камере-режиссёру.');
  };

  const goodCount = refs.filter((r) => r.label === 'good').length;
  const badCount = refs.filter((r) => r.label === 'bad').length;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Capture current frame */}
      <div className="p-3 border-b border-[#232833] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#e5e7eb]">Оценить текущий кадр</span>
          <span className="text-[11px] font-mono text-[#9ca3af] tabular-nums">
            {goodCount} хоp. / {badCount} плох.
          </span>
        </div>

        <div className="flex flex-wrap gap-1">
          {REFERENCE_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setSelectedReason(r)}
              className={`px-2 py-1 rounded-sm text-[11px] border transition-colors cursor-pointer ${
                selectedReason === r
                  ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                  : 'bg-[#101319] border-[#252b37] text-[#9ca3af] hover:text-[#e5e7eb]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="Короткая заметка (необязательно)"
          className="w-full px-2.5 py-1.5 rounded-sm bg-[#0b0d11] border border-[#252b37] text-xs text-[#e5e7eb] placeholder:text-[#4b5563] focus:outline-none focus:border-amber-500/60"
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleMark('good')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer"
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>Хорошо</span>
          </button>
          <button
            type="button"
            onClick={() => handleMark('bad')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
          >
            <ThumbsDown className="w-3.5 h-3.5" />
            <span>Плохо</span>
          </button>
        </div>
      </div>

      {/* Logistic regression calibration readout */}
      <div className="p-3 border-b border-[#232833] bg-[#101319] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#e5e7eb] inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
            <span>Калибровка весов</span>
          </span>
          <button
            type="button"
            onClick={handleApplyWeights}
            disabled={refs.length === 0}
            className="px-2 py-1 rounded-sm bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#111318] text-[11px] font-semibold cursor-pointer"
          >
            Применить веса
          </button>
        </div>
        <p className="text-[11px] text-[#9ca3af] leading-snug">{calibration.note}</p>
        {calibration.topSeparators.length > 0 && (
          <div className="space-y-1">
            {calibration.topSeparators.map((s) => (
              <div key={s.metric} className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-[#cbd5e1]">{METRIC_LABELS[s.metric]}</span>
                <span className="text-amber-300 tabular-nums">
                  вес {(s.learnedWeight * 100).toFixed(1)}% · Δ{s.delta.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => downloadJsonFile('references.json', referencesStore.exportJson())}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#cbd5e1] cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>references.json</span>
          </button>
          <button
            type="button"
            onClick={() => downloadJsonFile('camera-weights.json', cameraWeightsStore.exportJson())}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#cbd5e1] cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>camera-weights.json</span>
          </button>
          <button
            type="button"
            onClick={() => {
              cameraWeightsStore.reset();
              onNotice('Веса сброшены к значениям по умолчанию.');
            }}
            title="Сбросить веса"
            className="ml-auto p-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[#9ca3af] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Reference list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {!loaded && <p className="text-xs text-[#6b7280]">Загрузка эталонов…</p>}
        {loaded && refs.length === 0 && (
          <p className="text-xs text-[#6b7280]">Пока нет эталонов. Нажмите «Хорошо» или «Плохо» выше.</p>
        )}
        {refs.map((r) => (
          <div
            key={r.id}
            className="flex items-start justify-between gap-2 px-2.5 py-2 rounded-sm bg-[#101319] border border-[#222834] text-xs"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-[10px] font-semibold uppercase ${
                    r.label === 'good' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {r.label === 'good' ? 'Хорошо' : 'Плохо'}
                </span>
                <span className="font-mono text-[11px] text-[#e5e7eb]">
                  ч.{String(r.part).padStart(2, '0')} · {r.timeSec.toFixed(1)}с
                </span>
                {r.reason && (
                  <span className="text-[10px] text-amber-300">{r.reason}</span>
                )}
              </div>
              {r.note && <p className="text-[11px] text-[#9ca3af] leading-snug">{r.note}</p>}
              <p className="text-[10px] font-mono text-[#6b7280]">
                {r.shot}/{r.mood}/{r.angleLabel}
                {typeof r.idPassSummary?.voidPct === 'number' && r.idPassSummary.voidPct > 0.01
                  ? ` · void ${(r.idPassSummary.voidPct * 100).toFixed(1)}%`
                  : ''}
                {typeof r.idPassSummary?.largestBackActorAreaPct === 'number' && r.idPassSummary.largestBackActorAreaPct > 0.2
                  ? ` · спина ${(r.idPassSummary.largestBackActorAreaPct * 100).toFixed(0)}%`
                  : ''}
                {typeof r.idPassSummary?.maxOccludedFrac === 'number' && r.idPassSummary.maxOccludedFrac > 0.25
                  ? ` · заслон ${(r.idPassSummary.maxOccludedFrac * 100).toFixed(0)}%`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                referencesStore.remove(r.id);
                setRefs(referencesStore.list());
              }}
              aria-label="Удалить эталон"
              className="p-1 text-[#6b7280] hover:text-rose-400 cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
