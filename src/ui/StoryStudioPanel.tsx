import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Film,
  ListVideo,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Upload,
  Video,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BUILT_IN_EMOTES, emoteRegistry, importEmoteFromJson } from '../emotes';
import {
  buildThreeLevelReport,
  type ThreeLevelItem,
} from '../diagnostics/threeLevelReport';
import { QUALITY_PRESETS, type OfflineRenderProgress, type VideoQuality } from '../recorder/offlineRecorder';
import type { ParallelRenderSnapshot } from '../recorder/parallelRenderer';
import { checkSinglePartStatic, comparePartStates } from '../story/storyChecker';
import { ThreeLevelReportView } from './ThreeLevelReportView';
import {
  DEFAULT_STORY_ID,
  loadStoryBible,
  loadStoryNotes,
  loadStoryPart,
} from '../story/storyLoader';
import {
  PART_STATUS_LABELS,
  type PartCheckResult,
  type PartStatus,
  type StateMismatch,
  type StoryBible,
  type StoryPartFile,
} from '../story/storyTypes';

interface StoryStudioPanelProps {
  onPlayPart: (part: StoryPartFile) => void;
  onCheckPartEngine: (part: StoryPartFile) => Promise<number>;
  onScorePartCamera: (part: StoryPartFile) => Promise<number>;
  onRecordPart: (part: StoryPartFile, quality: VideoQuality) => Promise<boolean>;
  onRecordPartsZip: (parts: StoryPartFile[], archiveBaseName: string, quality: VideoQuality) => Promise<boolean>;
  onRecordPartsParallel: (
    parts: StoryPartFile[],
    archiveBaseName: string,
    concurrency: number,
    quality: VideoQuality
  ) => Promise<boolean>;
  onExportDiagnosticPartsZip: (parts: StoryPartFile[], archiveBaseName: string) => Promise<boolean>;
  onCancelOfflineRecord: () => void;
  offlineProgress: OfflineRenderProgress | null;
  parallelProgress: ParallelRenderSnapshot | null;
  popupBlockedNotice: boolean;
  onDiagnosePart: (part: StoryPartFile) => Promise<void>;
  onNotice: (msg: string) => void;
  actorsPanelNode?: ReactNode;
}

const STATUS_STYLE: Record<PartStatus, string> = {
  missing: 'text-[#6b7280] bg-[#161920] border-[#262b36]',
  assembled: 'text-sky-300 bg-sky-950/40 border-sky-800/50',
  verified: 'text-emerald-300 bg-emerald-950/40 border-emerald-800/50',
  issues: 'text-amber-300 bg-amber-950/40 border-amber-800/50',
  recorded: 'text-violet-300 bg-violet-950/40 border-violet-800/50',
};

const QUICK_RANGES: Array<{ label: string; from: number; to: number }> = [
  { label: '1–5', from: 1, to: 5 },
  { label: '6–10', from: 6, to: 10 },
  { label: '11–15', from: 11, to: 15 },
  { label: '16–20', from: 16, to: 20 },
  { label: '21–24', from: 21, to: 24 },
];

function cameraBadgeStyle(score: number): string {
  if (score >= 0.8) return 'text-emerald-300 bg-emerald-950/50 border-emerald-700/60';
  if (score >= 0.5) return 'text-amber-300 bg-amber-950/50 border-amber-700/60';
  return 'text-red-300 bg-red-950/50 border-red-700/60';
}

function clampPartNum(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(40, Math.round(n)));
}

export function StoryStudioPanel({
  onPlayPart,
  onCheckPartEngine,
  onScorePartCamera,
  onRecordPart,
  onRecordPartsZip,
  onRecordPartsParallel,
  onExportDiagnosticPartsZip,
  onCancelOfflineRecord,
  offlineProgress,
  parallelProgress,
  popupBlockedNotice,
  onDiagnosePart,
  onNotice,
  actorsPanelNode,
}: StoryStudioPanelProps) {
  const [bible, setBible] = useState<StoryBible | null>(null);
  const [notes, setNotes] = useState<string>('');
  const [showNotes, setShowNotes] = useState(false);
  const [loadingBible, setLoadingBible] = useState(true);
  const [results, setResults] = useState<Record<number, PartCheckResult>>({});
  const [cameraScores, setCameraScores] = useState<Record<number, number>>({});
  const [selectedParts, setSelectedParts] = useState<Set<number>>(() => new Set());
  const [rangeFrom, setRangeFrom] = useState<number>(1);
  const [rangeTo, setRangeTo] = useState<number>(5);
  const [quality, setQuality] = useState<VideoQuality>('720p');
  const [concurrency, setConcurrency] = useState<number>(3);
  const [mismatches, setMismatches] = useState<StateMismatch[]>([]);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [showImporter, setShowImporter] = useState(false);
  const [importText, setImportText] = useState('');
  const [emoteCount, setEmoteCount] = useState(BUILT_IN_EMOTES.length);

  const loadMetadata = useCallback(async () => {
    setLoadingBible(true);
    const [b, n] = await Promise.all([
      loadStoryBible(DEFAULT_STORY_ID),
      loadStoryNotes(DEFAULT_STORY_ID),
    ]);
    setBible(b);
    setNotes(n);
    setLoadingBible(false);

    if (b) {
      const found: Record<number, PartCheckResult> = {};
      await Promise.all(
        b.partsIndex.map(async (entry) => {
          const file = `part_${String(entry.part).padStart(2, '0')}.json`;
          try {
            const resp = await fetch(`/story/${DEFAULT_STORY_ID}/${file}`, {
              method: 'HEAD',
              cache: 'no-store',
            });
            if (resp.ok) {
              const ct = resp.headers.get('content-type') || '';
              if (!ct.includes('text/html')) {
                found[entry.part] = {
                  part: entry.part,
                  status: 'assembled',
                  errorCount: 0,
                  warnings: [],
                  continuityMismatches: [],
                  silentViolations: [],
                  durationSec: entry.durationSec,
                  soundCueCount: 0,
                };
              }
            }
          } catch {
            // ignore missing
          }
        })
      );
      if (Object.keys(found).length > 0) {
        setResults((prev) => {
          const next = { ...prev };
          for (const [k, v] of Object.entries(found)) {
            const num = Number(k);
            if (!next[num] || next[num].status === 'missing') {
              next[num] = v;
            }
          }
          return next;
        });
      }
    }
  }, []);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  const assembledPartNums = useMemo(() => {
    if (!bible) return [];
    return bible.partsIndex
      .map((e) => e.part)
      .filter((num) => results[num] && results[num].status !== 'missing')
      .sort((a, b) => a - b);
  }, [bible, results]);

  const selectedSorted = useMemo(() => {
    return Array.from(selectedParts)
      .filter((n) => results[n] && results[n].status !== 'missing')
      .sort((a, b) => a - b);
  }, [selectedParts, results]);

  // Rough ETA estimate per 30s part based on resolution & concurrency
  const estimatedRenderSec = useMemo(() => {
    if (selectedSorted.length === 0) return 0;
    const perPartBase = quality === '720p' ? 22 : 45;
    const effectiveWorkers = Math.max(1, Math.min(concurrency, selectedSorted.length));
    return Math.ceil((selectedSorted.length / effectiveWorkers) * perPartBase);
  }, [selectedSorted.length, quality, concurrency]);

  const applyRangeSelection = useCallback(
    (fromRaw: number, toRaw: number) => {
      const a = clampPartNum(fromRaw);
      const b = clampPartNum(toRaw);
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      setRangeFrom(lo);
      setRangeTo(hi);
      const next = new Set<number>();
      for (let i = lo; i <= hi; i++) {
        if (results[i] && results[i].status !== 'missing') {
          next.add(i);
        }
      }
      setSelectedParts(next);
    },
    [results]
  );

  const selectAllAssembled = () => {
    if (assembledPartNums.length === 0) return;
    setRangeFrom(assembledPartNums[0]);
    setRangeTo(assembledPartNums[assembledPartNums.length - 1]);
    setSelectedParts(new Set(assembledPartNums));
  };

  const clearSelection = () => {
    setSelectedParts(new Set());
  };

  const getActiveTargetNums = (): number[] => {
    return selectedSorted;
  };

  const isBusy = Boolean(busyLabel || offlineProgress || parallelProgress?.running);

  const handlePlaySingle = async (partNum: number) => {
    const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
    if (!part) {
      onNotice(`Часть ${partNum} ещё не собрана (файл не найден).`);
      return;
    }
    onPlayPart(part);
  };

  const handleCheckSingle = async (partNum: number) => {
    setBusyLabel(`Проверка части ${partNum}…`);
    const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
    if (!part) {
      setBusyLabel(null);
      return;
    }

    const staticCheck = checkSinglePartStatic(part);
    const engineIssues = await onCheckPartEngine(part);
    const camScore = await onScorePartCamera(part);
    setCameraScores((prev) => ({ ...prev, [partNum]: camScore }));
    const prevPart = partNum > 1 ? await loadStoryPart(partNum - 1, DEFAULT_STORY_ID) : null;
    const continuity = prevPart ? comparePartStates(prevPart, part) : [];

    const totalErr =
      staticCheck.warnings.length +
      staticCheck.silentViolations.length +
      engineIssues +
      continuity.length;

    setResults((prev) => ({
      ...prev,
      [partNum]: {
        part: partNum,
        status: totalErr > 0 ? 'issues' : 'verified',
        errorCount: totalErr,
        warnings: staticCheck.warnings,
        silentViolations: staticCheck.silentViolations,
        continuityMismatches: continuity,
        durationSec: staticCheck.durationSec,
        soundCueCount: staticCheck.soundCueCount,
      },
    }));
    if (continuity.length > 0) {
      setMismatches((prev) => [
        ...prev.filter((m) => m.toPart !== partNum),
        ...continuity,
      ]);
    } else {
      setMismatches((prev) => prev.filter((m) => m.toPart !== partNum));
    }
    setBusyLabel(null);
  };

  const handleRecordSingle = async (partNum: number) => {
    setBusyLabel(`Запись части ${partNum} (${quality})…`);
    const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
    if (!part) {
      onNotice(`Часть ${partNum} ещё не собрана.`);
      setBusyLabel(null);
      return;
    }
    const ok = await onRecordPart(part, quality);
    if (ok) {
      setResults((prev) => ({
        ...prev,
        [partNum]: {
          ...(prev[partNum] ?? {
            part: partNum,
            errorCount: 0,
            warnings: [],
            continuityMismatches: [],
            silentViolations: [],
            durationSec: part.durationSec,
            soundCueCount: 0,
          }),
          status: 'recorded',
        },
      }));
    }
    setBusyLabel(null);
  };

  const handleRetryPart = async (partNum: number) => {
    const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
    if (!part) {
      onNotice(`Часть ${partNum} не найдена.`);
      return;
    }
    const baseName = `${DEFAULT_STORY_ID}_retry_${String(partNum).padStart(2, '0')}`;
    setBusyLabel(`Повторная запись части ${partNum}…`);
    await onRecordPartsParallel([part], baseName, 1, quality);
    setBusyLabel(null);
  };

  const handleDiagnoseSingle = async (partNum: number) => {
    setBusyLabel(`Диагностика части ${partNum}…`);
    const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
    if (!part) {
      onNotice(`Часть ${partNum} ещё не собрана.`);
      setBusyLabel(null);
      return;
    }
    await onDiagnosePart(part);
    setBusyLabel(null);
  };

  const handleCheckSelected = async () => {
    const targetNums = getActiveTargetNums();
    if (targetNums.length === 0) {
      onNotice('Сначала выберите хотя бы одну часть.');
      return;
    }
    const total = targetNums.length;
    setMismatches([]);
    const nextMismatches: StateMismatch[] = [];
    let prevPart: StoryPartFile | null = null;
    let verifiedCount = 0;

    for (let i = 0; i < total; i++) {
      const partNum = targetNums[i];
      setProgress({ current: i + 1, total });
      setBusyLabel(`Проверка ${i + 1}/${total}: часть ${partNum}`);

      const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
      if (!part) {
        prevPart = null;
        continue;
      }

      const staticCheck = checkSinglePartStatic(part);
      const engineIssues = await onCheckPartEngine(part);
      const camScore = await onScorePartCamera(part);
      setCameraScores((prev) => ({ ...prev, [partNum]: camScore }));
      const continuity = prevPart && prevPart.part === partNum - 1 ? comparePartStates(prevPart, part) : [];
      nextMismatches.push(...continuity);

      const errCount =
        staticCheck.warnings.length +
        staticCheck.silentViolations.length +
        engineIssues +
        continuity.length;
      if (errCount === 0) verifiedCount += 1;

      setResults((prev) => ({
        ...prev,
        [partNum]: {
          part: partNum,
          status: errCount > 0 ? 'issues' : 'verified',
          errorCount: errCount,
          warnings: staticCheck.warnings,
          silentViolations: staticCheck.silentViolations,
          continuityMismatches: continuity,
          durationSec: staticCheck.durationSec,
          soundCueCount: staticCheck.soundCueCount,
        },
      }));
      prevPart = part;
    }

    setMismatches(nextMismatches);
    setProgress(null);
    setBusyLabel(null);
    onNotice(`Проверено выбранных частей: ${verifiedCount}/${total} OK, стыков: ${nextMismatches.length}.`);
  };

  const handlePlaySelected = async () => {
    const targetNums = getActiveTargetNums();
    if (targetNums.length === 0) {
      onNotice('Сначала выберите хотя бы одну часть.');
      return;
    }
    const total = targetNums.length;
    for (let i = 0; i < total; i++) {
      const num = targetNums[i];
      setProgress({ current: i + 1, total });
      const part = await loadStoryPart(num, DEFAULT_STORY_ID);
      if (!part) continue;
      onPlayPart(part);
      if (i + 1 < total) {
        await new Promise((r) => window.setTimeout(r, Math.max(2000, part.durationSec * 1000)));
      }
    }
    setProgress(null);
  };

  const handleRecordSelected = async () => {
    const targetNums = getActiveTargetNums();
    if (targetNums.length === 0) {
      onNotice('Сначала выберите хотя бы одну часть.');
      return;
    }
    setBusyLabel(`Подготовка ${targetNums.length} частей…`);
    const loaded: StoryPartFile[] = [];
    for (const num of targetNums) {
      const part = await loadStoryPart(num, DEFAULT_STORY_ID);
      if (part) loaded.push(part);
    }
    if (loaded.length === 0) {
      setBusyLabel(null);
      onNotice('Ни одна из выбранных частей не найдена.');
      return;
    }
    const baseName = `${DEFAULT_STORY_ID}_${String(loaded[0].part).padStart(2, '0')}-${String(loaded[loaded.length - 1].part).padStart(2, '0')}`;
    let ok = false;
    if (concurrency > 1 && loaded.length > 1) {
      setBusyLabel(`Параллельная запись (${concurrency} воркера, ${quality})…`);
      ok = await onRecordPartsParallel(loaded, baseName, concurrency, quality);
    } else {
      setBusyLabel(`Последовательная запись (${quality})…`);
      ok = await onRecordPartsZip(loaded, baseName, quality);
    }
    if (ok) {
      setResults((prev) => {
        const next = { ...prev };
        for (const p of loaded) {
          next[p.part] = {
            ...(next[p.part] ?? {
              part: p.part,
              errorCount: 0,
              warnings: [],
              continuityMismatches: [],
              silentViolations: [],
              durationSec: p.durationSec,
              soundCueCount: 0,
            }),
            status: 'recorded',
          };
        }
        return next;
      });
    }
    setBusyLabel(null);
  };

  const handleExportPartsDiagnostic = async () => {
    const targetNums = getActiveTargetNums();
    if (targetNums.length === 0) {
      onNotice('Сначала выберите хотя бы одну часть для экспорта.');
      return;
    }
    setBusyLabel(`Экспорт ${targetNums.length} частей (контакт-листы + report.json + WebM)…`);
    const loaded: StoryPartFile[] = [];
    for (const num of targetNums) {
      const p = await loadStoryPart(num, DEFAULT_STORY_ID);
      if (p) loaded.push(p);
    }
    if (loaded.length === 0) {
      setBusyLabel(null);
      onNotice('Не удалось загрузить части для экспорта.');
      return;
    }
    const baseName = `${DEFAULT_STORY_ID}_export_${String(loaded[0].part).padStart(2, '0')}-${String(loaded[loaded.length - 1].part).padStart(2, '0')}`;
    await onExportDiagnosticPartsZip(loaded, baseName);
    setBusyLabel(null);
  };

  const toggleSelectPart = (partNum: number) => {
    setSelectedParts((prev) => {
      const next = new Set(prev);
      if (next.has(partNum)) next.delete(partNum);
      else next.add(partNum);
      return next;
    });
  };

  const handleImportEmote = () => {
    const res = importEmoteFromJson(importText);
    if (!res.emote) {
      onNotice(res.error || 'Ошибка импорта эмоции.');
      return;
    }
    emoteRegistry.register(res.emote);
    setEmoteCount(emoteRegistry.list().length);
    setImportText('');
    setShowImporter(false);
    onNotice(`Эмоция «${res.emote.id}» импортирована (всего в реестре: ${emoteRegistry.list().length}).`);
  };

  if (loadingBible) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-xs text-[#8b95a7]">
        Загрузка bible.json…
      </div>
    );
  }

  if (!bible) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-xs text-[#9ca3af] text-center">
        <p>Файл /story/{DEFAULT_STORY_ID}/bible.json не найден.</p>
        <button
          type="button"
          onClick={() => void loadMetadata()}
          className="px-3 py-1.5 rounded-sm bg-[#232833] hover:bg-[#2f3644] text-[#e5e7eb] cursor-pointer"
        >
          Повторить
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {actorsPanelNode}
      {/* Header summary & Range Selector */}
      <div className="px-3.5 py-2.5 border-b border-[#232833] space-y-2.5 bg-[#11141a]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-xs font-semibold text-[#f3f4f6] truncate">{bible.title}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-[#1f2430] text-[#9ca3af] shrink-0">
                немая
              </span>
            </div>
            <p className="text-[11px] text-[#7f899c] mt-0.5">
              {assembledPartNums.length} собрано · {bible.characters.length} перс. · {emoteCount} эмоций
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowImporter((v) => !v)}
              className="px-2 py-1 rounded-sm bg-[#1b202b] hover:bg-[#252c3b] border border-[#2d3545] text-[10px] text-[#d1d5db] inline-flex items-center gap-1 cursor-pointer"
              title="Импорт эмоции JSON"
            >
              <Upload className="w-3 h-3" />
              <span>Эмоция</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className="px-2 py-1 rounded-sm bg-[#1b202b] hover:bg-[#252c3b] border border-[#2d3545] text-[10px] text-[#d1d5db] inline-flex items-center gap-1 cursor-pointer"
              title="Открыть notes.md"
            >
              <FileText className="w-3 h-3" />
              <span>notes</span>
            </button>
          </div>
        </div>

        {/* Range selector (1..40) + quick chips */}
        <div className="p-2 rounded-sm bg-[#0d1016] border border-[#222836] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="text-[#9ca3af]">с части</span>
              <input
                type="number"
                min={1}
                max={40}
                value={rangeFrom}
                data-testid="range-from-input"
                onChange={(e) => {
                  const v = clampPartNum(Number(e.target.value));
                  setRangeFrom(v);
                }}
                onBlur={() => applyRangeSelection(rangeFrom, rangeTo)}
                className="w-12 px-1.5 py-0.5 rounded-sm bg-[#151922] border border-[#2c3445] font-mono text-[11px] text-[#f3f4f6] tabular-nums"
              />
              <span className="text-[#9ca3af]">по</span>
              <input
                type="number"
                min={1}
                max={40}
                value={rangeTo}
                data-testid="range-to-input"
                onChange={(e) => {
                  const v = clampPartNum(Number(e.target.value));
                  setRangeTo(v);
                }}
                onBlur={() => applyRangeSelection(rangeFrom, rangeTo)}
                className="w-12 px-1.5 py-0.5 rounded-sm bg-[#151922] border border-[#2c3445] font-mono text-[11px] text-[#f3f4f6] tabular-nums"
              />
              <button
                type="button"
                data-testid="apply-range-btn"
                onClick={() => applyRangeSelection(rangeFrom, rangeTo)}
                className="px-2 py-0.5 rounded-sm bg-[#222938] hover:bg-[#2c3548] border border-[#343f55] text-[10px] text-[#e5e7eb] cursor-pointer"
              >
                OK
              </button>
            </div>
            <span className="font-mono text-[10px] text-amber-300 tabular-nums" data-testid="selected-summary">
              Выбрано: {selectedSorted.length} · ~{estimatedRenderSec} с
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {QUICK_RANGES.map((r) => (
              <button
                key={r.label}
                type="button"
                data-testid={`chip-${r.from}-${r.to}`}
                onClick={() => applyRangeSelection(r.from, r.to)}
                className="px-1.5 py-0.5 rounded-sm bg-[#181d27] hover:bg-[#232a38] border border-[#2a3142] text-[10px] font-mono text-[#cbd5e1] cursor-pointer"
              >
                {r.label}
              </button>
            ))}
            <button
              type="button"
              data-testid="chip-all"
              onClick={selectAllAssembled}
              className="px-1.5 py-0.5 rounded-sm bg-[#181d27] hover:bg-[#232a38] border border-[#374155] text-[10px] text-sky-300 cursor-pointer"
            >
              все
            </button>
            <button
              type="button"
              data-testid="chip-clear"
              onClick={clearSelection}
              className="px-1.5 py-0.5 rounded-sm bg-[#181d27] hover:bg-[#232a38] border border-[#2a3142] text-[10px] text-[#9ca3af] cursor-pointer"
            >
              сбросить
            </button>
          </div>
        </div>

        {/* Parallel Web Workers & quality settings */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <label className="inline-flex items-center gap-1.5 text-[#9ca3af]">
            <span>Воркеры:</span>
            <select
              value={concurrency}
              data-testid="concurrency-select"
              onChange={(e) => setConcurrency(Number(e.target.value))}
              className="px-1.5 py-0.5 rounded-sm bg-[#151922] border border-[#2c3445] font-mono text-[#f3f4f6] cursor-pointer"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? '(по очереди)' : 'ворк.'}
                </option>
              ))}
            </select>
          </label>
          <div className="inline-flex items-center gap-1 bg-[#0b0d12] p-0.5 rounded-sm border border-[#222836]">
            {(['720p', '1080p'] as VideoQuality[]).map((q) => (
              <button
                key={q}
                type="button"
                data-testid={`quality-${q}`}
                onClick={() => setQuality(q)}
                title={QUALITY_PRESETS[q].label}
                className={`px-2 py-0.5 rounded-sm font-mono cursor-pointer ${
                  quality === q ? 'bg-amber-500 text-[#111318] font-semibold' : 'text-[#9ca3af] hover:text-[#e5e7eb]'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Primary actions operating ONLY on selected parts */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            data-testid="studio-play-selected"
            disabled={isBusy || selectedSorted.length === 0}
            onClick={() => void handlePlaySelected()}
            className="px-2 py-1.5 rounded-sm bg-[#1e2430] hover:bg-[#283041] border border-[#30394d] text-[11px] text-[#e5e7eb] inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <ListVideo className="w-3 h-3" />
            <span>Играть</span>
          </button>
          <button
            type="button"
            data-testid="studio-check-selected"
            disabled={isBusy || selectedSorted.length === 0}
            onClick={() => void handleCheckSelected()}
            className="px-2 py-1.5 rounded-sm bg-amber-500/90 hover:bg-amber-400 text-[#111318] font-medium text-[11px] inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <ClipboardCheck className="w-3 h-3" />
            <span>Проверить</span>
          </button>
          <button
            type="button"
            data-testid="studio-record-selected"
            disabled={isBusy || selectedSorted.length === 0}
            onClick={() => void handleRecordSelected()}
            className="px-2 py-1.5 rounded-sm bg-violet-600/90 hover:bg-violet-500 text-white font-medium text-[11px] inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <Video className="w-3 h-3" />
            <span>Записать</span>
          </button>
        </div>

        {/* Diagnostic export ZIP */}
        <button
          type="button"
          data-testid="export-parts-btn"
          disabled={isBusy || selectedSorted.length === 0}
          onClick={() => void handleExportPartsDiagnostic()}
          className="w-full px-2 py-1.5 rounded-sm bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-700/60 text-[10px] font-medium text-emerald-200 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <Download className="w-3 h-3 text-emerald-300 shrink-0" />
          <span className="truncate">
            Экспорт выбранных ({selectedSorted.length}) — контакт-лист + report.json + WebM
          </span>
        </button>

        {/* Sequential fallback notice when Workers/OffscreenCanvas unavailable */}
        {(popupBlockedNotice || parallelProgress?.fallbackReason) && (
          <div className="p-2 rounded-sm bg-[#2b1f12] border border-amber-500/50 text-[10px] text-amber-200 space-y-0.5">
            <div className="font-semibold flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>Откат на последовательную запись</span>
            </div>
            <p className="text-amber-100/90 leading-snug">
              {parallelProgress?.fallbackReason ||
                'Web Workers / OffscreenCanvas / WebCodecs недоступны — запись идёт последовательно в главном потоке.'}
            </p>
          </div>
        )}

        {/* Parallel Web Workers live progress */}
        {parallelProgress && (
          <div className="p-2 rounded-sm bg-[#0f131b] border border-violet-500/40 space-y-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-violet-300 font-medium">
                {parallelProgress.mode === 'parallel'
                  ? `Фоновые воркеры (${parallelProgress.concurrency}, ${parallelProgress.quality})`
                  : `Последовательный fallback (${parallelProgress.quality})`}
              </span>
              {parallelProgress.running && (
                <button
                  type="button"
                  onClick={onCancelOfflineRecord}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-red-950/80 hover:bg-red-900 border border-red-700/60 text-red-200 cursor-pointer"
                >
                  <Square className="w-2.5 h-2.5 fill-red-300" />
                  <span>Стоп</span>
                </button>
              )}
            </div>
            <div className="h-1.5 bg-[#090b0f] rounded-sm overflow-hidden">
              <div
                className="h-full bg-violet-400 transition-all"
                style={{ width: `${parallelProgress.overallPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[#9ca3af] tabular-nums">
              <span>
                Готово {parallelProgress.doneParts}/{parallelProgress.totalParts} ({parallelProgress.overallPercent}%)
              </span>
              <span>
                {parallelProgress.elapsedWallSec.toFixed(1)} с · ETA {Math.ceil(parallelProgress.etaSec)} с
              </span>
            </div>
            <div className="space-y-1 max-h-28 overflow-y-auto pt-0.5">
              {parallelProgress.workers.map((w) => (
                <div key={w.partId} className="flex items-center justify-between gap-1.5 font-mono text-[9.5px]">
                  <span className="text-[#cbd5e1] truncate">
                    {w.workerSlot ? `[воркер ${w.workerSlot}] ` : ''}
                    {w.partId}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={
                        w.status === 'done'
                          ? 'text-emerald-300'
                          : w.status === 'error'
                            ? 'text-red-300'
                            : w.status === 'rendering'
                              ? 'text-amber-300'
                              : 'text-[#6b7280]'
                      }
                    >
                      {w.status === 'done'
                        ? `OK ${w.wallSec.toFixed(1)}с`
                        : w.status === 'error'
                          ? `ошибка`
                          : w.status === 'rendering'
                            ? `${w.percent}%`
                            : w.status === 'opening'
                              ? 'пуск…'
                              : 'в очереди'}
                    </span>
                    {w.status === 'error' && !parallelProgress.running && (
                      <button
                        type="button"
                        onClick={() => void handleRetryPart(w.part)}
                        className="px-1 py-0.5 rounded-sm bg-red-950/70 hover:bg-red-900 border border-red-700/60 text-red-200 inline-flex items-center gap-0.5 cursor-pointer"
                        title={w.error || 'Повторить'}
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>повтор</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Detailed single/sequential offline progress */}
        {offlineProgress && (
          <div className="p-2 rounded-sm bg-[#0f131b] border border-amber-500/40 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="text-amber-300 font-medium truncate">
                {offlineProgress.partLabel} ({offlineProgress.partIndex + 1}/{offlineProgress.totalParts})
              </span>
              <button
                type="button"
                onClick={onCancelOfflineRecord}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-red-950/80 hover:bg-red-900 border border-red-700/60 text-red-200 cursor-pointer shrink-0"
              >
                <Square className="w-2.5 h-2.5 fill-red-300" />
                <span>Стоп</span>
              </button>
            </div>
            <div className="h-1.5 bg-[#090b0f] rounded-sm overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all"
                style={{ width: `${Math.min(100, Math.round(offlineProgress.percent))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-[#9ca3af] tabular-nums">
              <span>
                Кадр {offlineProgress.overallFramesDone}/{offlineProgress.overallTotalFrames} ({Math.round(offlineProgress.percent)}%)
              </span>
              <span>
                {offlineProgress.encoder} · ETA {Math.ceil(offlineProgress.etaSec)} с
              </span>
            </div>
          </div>
        )}

        {!offlineProgress && !parallelProgress?.running && progress && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[#9ca3af]">
              <span className="truncate">{busyLabel}</span>
              <span className="tabular-nums">
                {progress.current}/{progress.total}
              </span>
            </div>
            <div className="h-1.5 bg-[#0e1014] rounded-sm overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all"
                style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Optional Emote Importer drawer */}
      {showImporter && (
        <div className="p-3 border-b border-[#232833] bg-[#0f1218] space-y-2 text-[11px]">
          <p className="text-[#cbd5e1] font-medium">
            Импорт эмоции (keyframes / Emotecraft JSON)
          </p>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={4}
            placeholder='{"name":"wave","emote":{"moves":[...]}}'
            className="w-full p-2 rounded-sm bg-[#090b0f] border border-[#2a3140] font-mono text-[10px] text-[#e5e7eb] resize-y"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setShowImporter(false)}
              className="px-2 py-1 rounded-sm bg-[#1f2430] text-[#9ca3af] cursor-pointer"
            >
              Закрыть
            </button>
            <button
              type="button"
              onClick={handleImportEmote}
              className="px-2.5 py-1 rounded-sm bg-amber-500 text-[#111318] font-medium cursor-pointer"
            >
              Импортировать
            </button>
          </div>
        </div>
      )}

      {/* Optional notes.md viewer */}
      {showNotes && (
        <div className="max-h-48 overflow-y-auto p-3 border-b border-[#232833] bg-[#0d1016] text-[11px] font-mono text-[#c6cddb] whitespace-pre-wrap leading-relaxed">
          {notes || 'Файл notes.md пуст.'}
        </div>
      )}

      {/* Continuity mismatch warning strip */}
      {mismatches.length > 0 && (
        <div className="max-h-28 overflow-y-auto px-3 py-2 border-b border-[#3d3019] bg-[#1e1a13] space-y-1 text-[11px]">
          <div className="flex items-center gap-1.5 text-amber-300 font-medium">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Расхождения стыков ({mismatches.length}):</span>
          </div>
          {mismatches.slice(0, 6).map((m, i) => (
            <p key={i} className="font-mono text-[10px] text-amber-200/90 break-words">
              #{m.fromPart}→#{m.toPart} {m.field}: {m.expected} ≠ {m.actual}
            </p>
          ))}
        </div>
      )}

      {/* Scrollable parts table */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#1f2430]">
        {bible.partsIndex.map((entry) => {
          const res = results[entry.part];
          const status: PartStatus = res?.status ?? 'missing';
          const errCount = res?.errorCount ?? 0;

          return (
            <div
              key={entry.part}
              className="px-3 py-2 hover:bg-[#181c25] transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    disabled={status === 'missing'}
                    checked={selectedParts.has(entry.part)}
                    onChange={() => toggleSelectPart(entry.part)}
                    aria-label={`Выбрать часть ${entry.part}`}
                    className="accent-amber-500 shrink-0 disabled:opacity-30 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] text-[#7f899c] tabular-nums w-5 shrink-0">
                    {String(entry.part).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs text-[#e5e7eb] truncate">{entry.title}</div>
                    <div className="text-[10px] text-[#6b7280] flex items-center gap-1.5">
                      <span>Акт {entry.act}</span>
                      <span>·</span>
                      <span className="tabular-nums">{(res?.durationSec || entry.durationSec).toFixed(0)} с</span>
                      <span>·</span>
                      <span className="truncate">{entry.location}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {typeof cameraScores[entry.part] === 'number' && (
                    <span
                      title="Средняя оценка камеры"
                      className={`px-1.5 py-0.5 rounded-sm border font-mono text-[10px] tabular-nums ${cameraBadgeStyle(cameraScores[entry.part])}`}
                    >
                      {Math.round(cameraScores[entry.part] * 100)}%
                    </span>
                  )}
                  <span
                    className={`px-1.5 py-0.5 rounded-sm border text-[10px] ${STATUS_STYLE[status]}`}
                  >
                    {PART_STATUS_LABELS[status]}
                  </span>
                  {res && (
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        errCount > 0 ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {errCount > 0 ? `×${errCount}` : <CheckCircle2 className="w-3 h-3 inline" />}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 pl-7">
                <button
                  type="button"
                  onClick={() => void handlePlaySingle(entry.part)}
                  className="px-1.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2b3242] text-[10px] text-[#e5e7eb] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5" />
                  <span>Играть</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyLabel)}
                  onClick={() => void handleCheckSingle(entry.part)}
                  className="px-1.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2b3242] text-[10px] text-[#cbd5e1] disabled:opacity-50 cursor-pointer"
                >
                  Проверить
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyLabel)}
                  onClick={() => void handleRecordSingle(entry.part)}
                  className="px-1.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2b3242] text-[10px] text-[#cbd5e1] disabled:opacity-50 cursor-pointer"
                >
                  Записать
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyLabel)}
                  onClick={() => void handleDiagnoseSingle(entry.part)}
                  className="px-1.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2b3242] text-[10px] text-[#cbd5e1] disabled:opacity-50 cursor-pointer"
                >
                  Диагностика
                </button>
                <button
                  type="button"
                  onClick={() => void loadMetadata()}
                  className="ml-auto p-1 rounded-sm text-[#6b7280] hover:text-[#cbd5e1] cursor-pointer"
                  title="Обновить список"
                >
                  <RefreshCw className="w-2.5 h-2.5" />
                </button>
              </div>

              {res && (res.status === 'verified' || res.status === 'issues' || res.status === 'recorded') && (() => {
                const partTag = `part_${String(entry.part).padStart(2, '0')}`;
                const items: ThreeLevelItem[] = [
                  ...res.silentViolations.map((msg) => ({
                    severity: 'error' as const,
                    code: 'silent',
                    message: msg,
                  })),
                  ...res.continuityMismatches.map((m) => ({
                    severity: 'error' as const,
                    code: 'continuity',
                    message: `Стык #${m.fromPart}→#${m.toPart} ${m.field}: ${m.expected} ≠ ${m.actual}`,
                  })),
                  ...res.warnings.map((msg) => ({
                    severity: 'warn' as const,
                    code: 'warn',
                    message: msg,
                  })),
                ];
                if (items.length === 0 && res.errorCount > 0) {
                  items.push({
                    severity: 'error',
                    code: 'engine',
                    message: `Движок зафиксировал замечаний: ${res.errorCount}`,
                  });
                }
                return (
                  <div className="pl-7 pt-1">
                    <ThreeLevelReportView
                      compact
                      report={buildThreeLevelReport(partTag, items, res)}
                    />
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>
    </div>
  );
}
