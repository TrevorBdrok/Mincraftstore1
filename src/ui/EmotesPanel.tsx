import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  FlipHorizontal2,
  Play,
  Search,
  Star,
  Upload,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildThreeLevelReport,
  type ThreeLevelItem,
  type ThreeLevelReport,
} from '../diagnostics/threeLevelReport';
import {
  EMOTE_CATEGORIES,
  EMOTE_CATEGORY_LABELS,
  emoteLibraryStore,
  type EmoteCategory,
  type EmoteIndexEntry,
  type EmoteVerificationReport,
} from '../emotes';
import { ThreeLevelReportView } from './ThreeLevelReportView';

interface EmotesPanelProps {
  onPlayEmote: (emoteId: string, mirror: boolean, speed?: number) => Promise<void> | void;
  onNotice: (msg: string) => void;
}

function buildEmoteThreeLevel(
  entry: EmoteIndexEntry,
  liveReport?: EmoteVerificationReport
): ThreeLevelReport<unknown> {
  const items: ThreeLevelItem[] = [];
  if (liveReport && liveReport.issues.length > 0) {
    for (const iss of liveReport.issues) {
      items.push({
        timeSec: iss.timeSec,
        severity: iss.severity,
        code: iss.code,
        message: iss.message,
      });
    }
  } else if (entry.problems && entry.problems.length > 0) {
    for (const p of entry.problems) {
      items.push({
        severity: entry.category === 'meme' && /meme/i.test(p) ? 'warn' : entry.verified ? 'warn' : 'error',
        message: p,
      });
    }
  }

  return buildThreeLevelReport(entry.id, items, {
    indexEntry: entry,
    verification: liveReport ?? null,
  });
}

export function EmotesPanel({ onPlayEmote, onNotice }: EmotesPanelProps) {
  const [, setTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<EmoteCategory | 'all'>('all');
  const [moodFilter, setMoodFilter] = useState<string>('all');
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [showImporter, setShowImporter] = useState(false);
  const [importText, setImportText] = useState('');
  const [batchReport, setBatchReport] = useState<ThreeLevelReport<unknown> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = emoteLibraryStore.subscribe(() => setTick((t) => t + 1));
    if (!emoteLibraryStore.getIndex()) {
      setLoading(true);
      void emoteLibraryStore.loadIndex().finally(() => setLoading(false));
    }
    return unsub;
  }, []);

  const index = emoteLibraryStore.getIndex();
  const allowMeme = emoteLibraryStore.isMemeAllowedInStory();

  const allMoods = useMemo(() => {
    const set = new Set<string>();
    for (const e of index?.emotes ?? []) {
      for (const m of e.mood ?? []) set.add(m);
    }
    return Array.from(set).sort();
  }, [index]);

  const filteredEmotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (index?.emotes ?? []).filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (moodFilter !== 'all' && !(e.mood ?? []).includes(moodFilter)) return false;
      if (onlyVerified && !e.verified) return false;
      if (!q) return true;
      return (
        e.id.toLowerCase().includes(q) ||
        e.label.toLowerCase().includes(q) ||
        e.when_to_use.toLowerCase().includes(q) ||
        (e.mood ?? []).some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [index, search, categoryFilter, moodFilter, onlyVerified]);

  const stats = useMemo(() => {
    const list = index?.emotes ?? [];
    const verified = list.filter((e) => e.verified).length;
    const memes = list.filter((e) => e.category === 'meme').length;
    const withProblems = list.filter((e) => (e.problems?.length ?? 0) > 0).length;
    return { total: list.length, verified, memes, withProblems };
  }, [index]);

  const handleVerifyAll = async () => {
    setVerifying(true);
    try {
      const res = await emoteLibraryStore.verifyAllFromIndex();
      const entries = emoteLibraryStore.getIndex()?.emotes ?? [];
      const items: ThreeLevelItem[] = [];
      for (const e of entries) {
        const rep = emoteLibraryStore.getReport(e.id);
        if (rep && !rep.ok) {
          items.push({
            severity: 'error',
            code: e.id,
            message: `${e.id}: ${rep.problems[0] || 'ошибка проверки'}`,
          });
        } else if (rep && rep.issues.length > 0) {
          items.push({
            severity: 'warn',
            code: e.id,
            message: `${e.id}: ${rep.issues[0].message}`,
          });
        } else if (!e.verified && e.category !== 'meme' && e.problems.length > 0) {
          items.push({
            severity: 'error',
            code: e.id,
            message: `${e.id}: ${e.problems[0]}`,
          });
        }
      }
      setBatchReport(
        buildThreeLevelReport('emotes_all', items, {
          summary: res,
          total: entries.length,
          failedIds: entries.filter((e) => !e.verified && e.category !== 'meme').map((e) => e.id),
          memeIds: entries.filter((e) => e.category === 'meme').map((e) => e.id),
        })
      );
      onNotice(
        `Проверка эмоций: ${res.verifiedCount} ок, ${res.errorCount} с ошибками, ${res.failedCount} не загружено.`
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveIndex = () => {
    emoteLibraryStore.downloadIndexJson();
    onNotice('Файл emote_index.json сохранён.');
  };

  const handleImportText = () => {
    if (!importText.trim()) return;
    const res = emoteLibraryStore.registerCustomEmoteJson(importText);
    if (res.error || !res.entry) {
      onNotice(res.error || 'Ошибка импорта Emotecraft JSON.');
      return;
    }
    setImportText('');
    setShowImporter(false);
    onNotice(
      `Импортирована эмоция «${res.entry.id}» (${res.report?.ok ? 'проверка ОК' : `проблем: ${res.report?.problems.length ?? 0}`}).`
    );
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const res = emoteLibraryStore.registerCustomEmoteJson(text, file.name);
      if (res.error || !res.entry) {
        onNotice(res.error || `Не удалось импортировать ${file.name}.`);
        return;
      }
      onNotice(
        `Файл ${file.name} импортирован как «${res.entry.id}» (${res.report?.ok ? 'OK' : 'есть замечания'}).`
      );
    } catch {
      onNotice(`Ошибка чтения файла ${file.name}.`);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header & actions */}
      <div className="p-3 border-b border-[#232833] bg-[#11141a] space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#9ca3af]">
          <span className="tabular-nums">
            Всего: <strong className="text-[#f3f4f6]">{stats.total}</strong> · verified:{' '}
            <strong className="text-emerald-300">{stats.verified}</strong> · meme:{' '}
            <strong className="text-rose-300">{stats.memes}</strong>
            {stats.withProblems > 0 && (
              <>
                {' '}
                · пробл.: <strong className="text-amber-300">{stats.withProblems}</strong>
              </>
            )}
          </span>
          <label className="inline-flex items-center gap-1 text-[10px] text-[#cbd5e1] shrink-0">
            <span>скор.</span>
            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="bg-[#0b0d11] border border-[#2a3140] rounded-sm px-1 py-0.5 font-mono text-[10px] text-[#f3f4f6]"
            >
              <option value={0.5}>0.5×</option>
              <option value={0.75}>0.75×</option>
              <option value={1}>1.0×</option>
              <option value={1.25}>1.25×</option>
              <option value={1.5}>1.5×</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={verifying || loading}
            onClick={() => void handleVerifyAll()}
            className="px-2 py-1.5 rounded-sm bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#111318] font-semibold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <ClipboardCheck className="w-3 h-3 shrink-0" />
            <span className="truncate">{verifying ? 'Проверка…' : 'Проверить все'}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveIndex}
            className="px-2 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[10px] text-[#e5e7eb] inline-flex items-center justify-center gap-1 cursor-pointer"
            title="Сохранить emote_index.json"
          >
            <Download className="w-3 h-3 shrink-0" />
            <span className="truncate">emote_index.json</span>
          </button>
          <button
            type="button"
            onClick={() => setShowImporter((v) => !v)}
            className="px-2 py-1.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[10px] text-[#e5e7eb] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Upload className="w-3 h-3 shrink-0" />
            <span className="truncate">+ Импорт</span>
          </button>
        </div>

        {/* Filters */}
        <div className="space-y-1.5">
          <div className="relative">
            <Search className="w-3 h-3 text-[#6b7280] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск: bow1, поклон, страх…"
              className="w-full pl-6 pr-2 py-1 rounded-sm bg-[#0b0d11] border border-[#252b37] text-[11px] text-[#e5e7eb] placeholder:text-[#5b6474] focus:outline-none focus:border-amber-500/60"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <select
              aria-label="Фильтр по категории"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as EmoteCategory | 'all')}
              className="bg-[#0b0d11] border border-[#252b37] rounded-sm px-2 py-1 text-[11px] text-[#e5e7eb]"
            >
              <option value="all">Все категории</option>
              {EMOTE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {EMOTE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <select
              aria-label="Фильтр по настроению"
              value={moodFilter}
              onChange={(e) => setMoodFilter(e.target.value)}
              className="bg-[#0b0d11] border border-[#252b37] rounded-sm px-2 py-1 text-[11px] text-[#e5e7eb]"
            >
              <option value="all">Все настроения</option>
              {allMoods.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] text-[#cbd5e1] pt-0.5">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={allowMeme}
                onChange={(e) => {
                  emoteLibraryStore.setAllowMemeInStory(e.target.checked);
                  onNotice(
                    e.target.checked
                      ? 'Категория meme временно разрешена в сюжете.'
                      : 'Категория meme снова запрещена для сюжета.'
                  );
                }}
                className="accent-rose-500"
              />
              <span>Разрешить meme в сюжете</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyVerified}
                onChange={(e) => setOnlyVerified(e.target.checked)}
                className="accent-emerald-500"
              />
              <span>Только verified</span>
            </label>
          </div>
        </div>

        {/* Batch 3-level report */}
        {batchReport && <ThreeLevelReportView report={batchReport} compact />}
      </div>

      {/* Importer drawer */}
      {showImporter && (
        <div className="p-3 border-b border-[#232833] bg-[#0f1218] space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#e5e7eb] font-medium">Импорт Emotecraft CC0 JSON</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void handleFileUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2 py-0.5 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[10px] text-[#e5e7eb] cursor-pointer"
            >
              Выбрать .json
            </button>
          </div>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={4}
            spellCheck={false}
            placeholder='{"name":"bow1","emote":{"beginTick":0,"endTick":40,"moves":[...]}}'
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
              onClick={handleImportText}
              className="px-2.5 py-1 rounded-sm bg-amber-500 text-[#111318] font-medium cursor-pointer"
            >
              Импортировать
            </button>
          </div>
        </div>
      )}

      {/* Emote list */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {loading && (
          <p className="text-xs text-[#8b95a7] text-center py-6">Загрузка emote_index.json…</p>
        )}
        {!loading && filteredEmotes.length === 0 && (
          <p className="text-xs text-[#8b95a7] text-center py-6">
            {index ? 'По фильтрам ничего не найдено.' : 'Файл /emotes/emote_index.json не найден.'}
          </p>
        )}
        {filteredEmotes.map((entry) => {
          const liveReport = emoteLibraryStore.getReport(entry.id);
          const isMeme = entry.category === 'meme';
          const threeLevel = buildEmoteThreeLevel(entry, liveReport);

          return (
            <div
              key={entry.id}
              className="p-2.5 rounded-md bg-[#101319] border border-[#222834] space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-[#f3f4f6]">{entry.label}</span>
                    <code className="text-[10px] font-mono text-amber-300">{entry.id}</code>
                  </div>
                  <p className="text-[10px] text-[#9ca3af] mt-0.5 leading-snug">
                    {entry.when_to_use}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {entry.verified ? (
                    <span
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-emerald-950/50 border border-emerald-700/50 text-[9px] text-emerald-300"
                      title="Прошла автопроверку и визуальную проверку по кадрам"
                    >
                      <CheckCircle2 className="w-2.5 h-2.5" />
                      <span>verified</span>
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-[#1c1f28] border border-[#303746] text-[9px] text-[#9ca3af]"
                      title="Не подтверждена для сюжета"
                    >
                      <XCircle className="w-2.5 h-2.5" />
                      <span>{isMeme ? 'meme' : 'черновик'}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Markers */}
              <div className="flex items-center flex-wrap gap-1 text-[9px] font-mono">
                <span
                  className={`px-1.5 py-0.5 rounded-sm border ${
                    isMeme
                      ? 'bg-rose-950/50 border-rose-700/60 text-rose-300'
                      : 'bg-[#171b24] border-[#283040] text-[#cbd5e1]'
                  }`}
                >
                  {EMOTE_CATEGORY_LABELS[entry.category]}
                </span>
                <span className="px-1.5 py-0.5 rounded-sm bg-[#171b24] border border-[#283040] text-[#9ca3af] tabular-nums">
                  {entry.duration_s.toFixed(1)} с
                </span>
                {entry.loop && (
                  <span className="px-1.5 py-0.5 rounded-sm bg-sky-950/40 border border-sky-800/50 text-sky-300">
                    loop
                  </span>
                )}
                {entry.needs_free_hands && (
                  <span className="px-1.5 py-0.5 rounded-sm bg-amber-950/40 border border-amber-700/50 text-amber-300">
                    своб. руки
                  </span>
                )}
                {entry.changes_position && (
                  <span className="px-1.5 py-0.5 rounded-sm bg-violet-950/40 border border-violet-700/50 text-violet-300">
                    смещ. позиции
                  </span>
                )}
                <span className="inline-flex items-center gap-0.5 px-1 py-0.5 text-amber-400">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`w-2.5 h-2.5 ${i < entry.rating ? 'fill-amber-400 text-amber-400' : 'text-[#374151]'}`}
                    />
                  ))}
                </span>
              </div>

              {(entry.mood?.length ?? 0) > 0 && (
                <div className="text-[10px] text-[#7f899c]">
                  настроение: <span className="text-[#cbd5e1]">{entry.mood.join(', ')}</span>
                </div>
              )}

              {/* Action buttons */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void onPlayEmote(entry.id, false, speed)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#f3f4f6] cursor-pointer"
                >
                  <Play className="w-3 h-3 text-amber-400" />
                  <span>Проиграть</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onPlayEmote(entry.id, true, speed)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#2f3646] text-[11px] text-[#e5e7eb] cursor-pointer"
                >
                  <FlipHorizontal2 className="w-3 h-3 text-sky-400" />
                  <span>Проиграть зеркально</span>
                </button>
              </div>

              {/* 3-level verification readout */}
              <ThreeLevelReportView report={threeLevel} compact />
            </div>
          );
        })}
      </div>
    </div>
  );
}
