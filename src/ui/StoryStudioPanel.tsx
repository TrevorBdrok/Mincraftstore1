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
  Square,
  Upload,
  Video,
} from 'lucide-react';
import type { OfflineRenderProgress } from '../recorder/offlineRecorder';
import { useCallback, useEffect, useState } from 'react';
import { BUILT_IN_EMOTES, emoteRegistry, importEmoteFromJson } from '../emotes';
import {
  buildThreeLevelReport,
  type ThreeLevelItem,
} from '../diagnostics/threeLevelReport';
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
  onRecordPart: (part: StoryPartFile) => Promise<boolean>;
  onRecordPartsZip: (parts: StoryPartFile[], archiveBaseName: string) => Promise<boolean>;
  onExportDiagnosticPartsZip: (parts: StoryPartFile[], archiveBaseName: string) => Promise<boolean>;
  onCancelOfflineRecord: () => void;
  offlineProgress: OfflineRenderProgress | null;
  onDiagnosePart: (part: StoryPartFile) => Promise<void>;
  onNotice: (msg: string) => void;
}

const STATUS_STYLE: Record<PartStatus, string> = {
  missing: 'text-[#6b7280] bg-[#161920] border-[#262b36]',
  assembled: 'text-sky-300 bg-sky-950/40 border-sky-800/50',
  verified: 'text-emerald-300 bg-emerald-950/40 border-emerald-800/50',
  issues: 'text-amber-300 bg-amber-950/40 border-amber-800/50',
  recorded: 'text-violet-300 bg-violet-950/40 border-violet-800/50',
};

function cameraBadgeStyle(score: number): string {
  if (score >= 0.8) return 'text-emerald-300 bg-emerald-950/50 border-emerald-700/60';
  if (score >= 0.5) return 'text-amber-300 bg-amber-950/50 border-amber-700/60';
  return 'text-red-300 bg-red-950/50 border-red-700/60';
}

export function StoryStudioPanel({
  onPlayPart,
  onCheckPartEngine,
  onScorePartCamera,
  onRecordPart,
  onRecordPartsZip,
  onExportDiagnosticPartsZip,
  onCancelOfflineRecord,
  offlineProgress,
  onDiagnosePart,
  onNotice,
}: StoryStudioPanelProps) {
  const [bible, setBible] = useState<StoryBible | null>(null);
  const [notes, setNotes] = useState<string>('');
  const [showNotes, setShowNotes] = useState(false);
  const [loadingBible, setLoadingBible] = useState(true);
  const [results, setResults] = useState<Record<number, PartCheckResult>>({});
  const [cameraScores, setCameraScores] = useState<Record<number, number>>({});
  const [selectedParts, setSelectedParts] = useState<Set<number>>(() => new Set());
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
      // Lightweight HEAD probe only (no JSON bodies loaded into memory!)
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

  const handlePlaySingle = async (partNum: number) => {
    const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
    if (!part) {
      setResults((prev) => ({
        ...prev,
        [partNum]: {
          part: partNum,
          status: 'missing',
          errorCount: 0,
          warnings: [],
          continuityMismatches: [],
          silentViolations: [],
          durationSec: 0,
          soundCueCount: 0,
        },
      }));
      onNotice(`Часть ${partNum} ещё не собрана (файл не найден).`);
      return;
    }
    setResults((prev) => ({
      ...prev,
      [partNum]: prev[partNum] ?? {
        part: partNum,
        status: 'assembled',
        errorCount: 0,
        warnings: [],
        continuityMismatches: [],
        silentViolations: [],
        durationSec: part.durationSec,
        soundCueCount: 0,
      },
    }));
    onPlayPart(part);
  };

  const handleCheckSingle = async (partNum: number) => {
    setBusyLabel(`Проверка части ${partNum}…`);
    const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
    if (!part) {
      setResults((prev) => ({
        ...prev,
        [partNum]: {
          part: partNum,
          status: 'missing',
          errorCount: 0,
          warnings: [],
          continuityMismatches: [],
          silentViolations: [],
          durationSec: 0,
          soundCueCount: 0,
        },
      }));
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
    setBusyLabel(`Запись части ${partNum}…`);
    const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
    if (!part) {
      onNotice(`Часть ${partNum} ещё не собрана.`);
      setBusyLabel(null);
      return;
    }
    const ok = await onRecordPart(part);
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

  // Lazy sequential check of all parts — only 2 adjacent parts in memory at a time!
  const handleCheckAll = async () => {
    if (!bible) return;
    const total = bible.partsIndex.length;
    setMismatches([]);
    const nextMismatches: StateMismatch[] = [];
    let prevPart: StoryPartFile | null = null;
    let verifiedCount = 0;
    let missingCount = 0;

    for (let i = 0; i < total; i++) {
      const entry = bible.partsIndex[i];
      setProgress({ current: i + 1, total });
      setBusyLabel(`Проверка ${i + 1}/${total}: часть ${entry.part}`);

      const part = await loadStoryPart(entry.part, DEFAULT_STORY_ID);
      if (!part) {
        missingCount += 1;
        setResults((prev) => ({
          ...prev,
          [entry.part]: {
            part: entry.part,
            status: 'missing',
            errorCount: 0,
            warnings: [],
            continuityMismatches: [],
            silentViolations: [],
            durationSec: entry.durationSec,
            soundCueCount: 0,
          },
        }));
        prevPart = null;
        continue;
      }

      const staticCheck = checkSinglePartStatic(part);
      const engineIssues = await onCheckPartEngine(part);
      const camScore = await onScorePartCamera(part);
      setCameraScores((prev) => ({ ...prev, [entry.part]: camScore }));
      const continuity = prevPart ? comparePartStates(prevPart, part) : [];
      nextMismatches.push(...continuity);

      const errCount =
        staticCheck.warnings.length +
        staticCheck.silentViolations.length +
        engineIssues +
        continuity.length;
      if (errCount === 0) verifiedCount += 1;

      setResults((prev) => ({
        ...prev,
        [entry.part]: {
          part: entry.part,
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
    onNotice(
      `Проверено: ${verifiedCount} OK, ${nextMismatches.length} расхождений стыков, ${missingCount} не собрано.`
    );
  };

  const handlePlayAllSequential = async () => {
    if (!bible) return;
    const total = bible.partsIndex.length;
    for (let i = 0; i < total; i++) {
      const entry = bible.partsIndex[i];
      setProgress({ current: i + 1, total });
      const part = await loadStoryPart(entry.part, DEFAULT_STORY_ID);
      if (!part) continue;
      onPlayPart(part);
      await new Promise((r) => window.setTimeout(r, Math.max(2000, part.durationSec * 1000)));
    }
    setProgress(null);
  };

  const handleRecordAllSequential = async () => {
    if (!bible) return;
    const total = bible.partsIndex.length;
    let recorded = 0;
    for (let i = 0; i < total; i++) {
      const entry = bible.partsIndex[i];
      setProgress({ current: i + 1, total });
      setBusyLabel(`Запись ${i + 1}/${total}: часть ${entry.part}`);
      const part = await loadStoryPart(entry.part, DEFAULT_STORY_ID);
      if (!part) continue;
      const ok = await onRecordPart(part);
      if (ok) {
        recorded += 1;
        setResults((prev) => ({
          ...prev,
          [entry.part]: {
            ...(prev[entry.part] ?? {
              part: entry.part,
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
    }
    setProgress(null);
    setBusyLabel(null);
    onNotice(`Записано частей: ${recorded}`);
  };

  const toggleSelectPart = (partNum: number) => {
    setSelectedParts((prev) => {
      const next = new Set(prev);
      if (next.has(partNum)) next.delete(partNum);
      else next.add(partNum);
      return next;
    });
  };

  const handleRecordCombinedZip = async (partNums: number[], label: string) => {
    if (partNums.length === 0) {
      onNotice('Нет выбранных собранных частей для записи.');
      return;
    }
    const sorted = [...partNums].sort((a, b) => a - b);
    setBusyLabel(`Подготовка ${sorted.length} частей…`);
    const loaded: StoryPartFile[] = [];
    for (const num of sorted) {
      const part = await loadStoryPart(num, DEFAULT_STORY_ID);
      if (part) loaded.push(part);
    }
    if (loaded.length === 0) {
      setBusyLabel(null);
      onNotice('Ни одна из выбранных частей не найдена.');
      return;
    }
    setBusyLabel(label);
    const baseName = `${DEFAULT_STORY_ID}_${String(loaded[0].part).padStart(2, '0')}-${String(loaded[loaded.length - 1].part).padStart(2, '0')}`;
    const ok = await onRecordPartsZip(loaded, baseName);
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

  const handleRecordAllCombined = () => {
    if (!bible) return;
    const assembledNums = bible.partsIndex
      .map((e) => e.part)
      .filter((num) => results[num] && results[num].status !== 'missing');
    void handleRecordCombinedZip(assembledNums, 'Запись всех частей одним файлом…');
  };

  const handleRecordSelectedCombined = () => {
    const nums = Array.from(selectedParts).filter(
      (num) => results[num] && results[num].status !== 'missing'
    );
    void handleRecordCombinedZip(nums, 'Запись выбранных частей одним файлом…');
  };

  const handleExportPartsDiagnostic = async () => {
    if (!bible) return;
    const targetNums =
      selectedParts.size > 0
        ? Array.from(selectedParts).sort((a, b) => a - b)
        : bible.partsIndex
            .map((e) => e.part)
            .filter((num) => results[num] && results[num].status !== 'missing');
    if (targetNums.length === 0) {
      // Fallback: try loading all parts declared in bible
      for (const e of bible.partsIndex) {
        const p = await loadStoryPart(e.part, DEFAULT_STORY_ID);
        if (p) targetNums.push(e.part);
      }
    }
    if (targetNums.length === 0) {
      onNotice('Нет собранных частей для экспорта.');
      return;
    }
    setBusyLabel(`Экспорт ${targetNums.length} частей (контакт-листы + report.json + 1080p WebM)…`);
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
      {/* Header summary */}
      <div className="px-3.5 py-2.5 border-b border-[#232833] space-y-2 bg-[#11141a]">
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
              {bible.totalParts} частей · {bible.characters.length} перс. · {emoteCount} эмоций
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowImporter((v) => !v)}
              className="px-2 py-1 rounded-sm bg-[#1b202b] hover:bg-[#252c3b] border border-[#2d3545] text-[10px] text-[#d1d5db] inline-flex items-center gap-1 cursor-pointer"
              title="Импорт эмоции JSON (Emotecraft / PlayerAnimator)"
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

        {/* Global actions */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={Boolean(busyLabel || offlineProgress)}
            onClick={() => void handlePlayAllSequential()}
            className="px-2 py-1.5 rounded-sm bg-[#1e2430] hover:bg-[#283041] border border-[#30394d] text-[11px] text-[#e5e7eb] inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
          >
            <ListVideo className="w-3 h-3" />
            <span>Играть все</span>
          </button>
          <button
            type="button"
            disabled={Boolean(busyLabel || offlineProgress)}
            onClick={() => void handleCheckAll()}
            className="px-2 py-1.5 rounded-sm bg-amber-500/90 hover:bg-amber-400 text-[#111318] font-medium text-[11px] inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
          >
            <ClipboardCheck className="w-3 h-3" />
            <span>Проверить все</span>
          </button>
          <button
            type="button"
            disabled={Boolean(busyLabel || offlineProgress)}
            onClick={() => void handleRecordAllSequential()}
            className="px-2 py-1.5 rounded-sm bg-[#1e2430] hover:bg-[#283041] border border-[#30394d] text-[11px] text-[#e5e7eb] inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
          >
            <Video className="w-3 h-3" />
            <span>По очереди</span>
          </button>
        </div>

        {/* Deterministic single-file ZIP export actions */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={Boolean(busyLabel || offlineProgress)}
            onClick={handleRecordAllCombined}
            className="px-2 py-1.5 rounded-sm bg-[#1b2230] hover:bg-[#253044] border border-[#35435c] text-[10px] text-[#e5e7eb] inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
          >
            <Video className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">Записать всё одним файлом</span>
          </button>
          <button
            type="button"
            disabled={Boolean(busyLabel || offlineProgress) || selectedParts.size === 0}
            onClick={handleRecordSelectedCombined}
            className="px-2 py-1.5 rounded-sm bg-[#1b2230] hover:bg-[#253044] border border-[#35435c] text-[10px] text-[#e5e7eb] inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
          >
            <Video className="w-3 h-3 text-sky-400 shrink-0" />
            <span className="truncate">
              Выбранные одним файлом{selectedParts.size > 0 ? ` (${selectedParts.size})` : ''}
            </span>
          </button>
        </div>

        {/* Diagnostic export ZIP (contact sheets + report.json + 1080p WebM, capped at 100 MB) */}
        <button
          type="button"
          data-testid="export-parts-btn"
          disabled={Boolean(busyLabel || offlineProgress)}
          onClick={() => void handleExportPartsDiagnostic()}
          className="w-full px-2 py-1.5 rounded-sm bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-700/60 text-[10px] font-medium text-emerald-200 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          title="ZIP: на каждую часть контакт-лист 4×2 (8 кадров с таймкодом, планом и баллом), report.json и видео 1920×1080 .webm (лимит 100 МБ)"
        >
          <Download className="w-3 h-3 text-emerald-300 shrink-0" />
          <span className="truncate">
            Экспорт частей{selectedParts.size > 0 ? ` (${selectedParts.size})` : ' (все)'}
          </span>
        </button>

        {/* Detailed offline frame-by-frame render progress */}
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

        {!offlineProgress && progress && (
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
            Импорт эмоции (формат keyframes или Emotecraft / PlayerAnimator JSON)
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
