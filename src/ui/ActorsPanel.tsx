import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  Crosshair,
  Eraser,
  Eye,
  Footprints,
  Hand,
  Play,
  RotateCcw,
  RotateCw,
  Square,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  FACE_EXPRESSION_LABELS,
  FACE_EXPRESSION_LIST,
  type ActorSummary,
  type ManualActorCommand,
  type ManualInteractionMode,
  type RecordedManualStep,
} from '../actors/actorControlTypes';
import type { FaceExpression } from '../actors/types';
import { propCatalog } from '../catalog/propCatalog';
import { emoteLibraryStore, type EmoteIndexEntry } from '../emotes';
import type { PropHand } from '../props/gripTypes';

interface ActorsPanelProps {
  actors: ActorSummary[];
  selectedActorId: string | null;
  interactionMode: ManualInteractionMode;
  scenePropIds: string[];
  recordingActive: boolean;
  recordedSteps: RecordedManualStep[];
  defaultExpanded?: boolean;
  onSelectActor: (actorId: string) => void;
  onChangeInteractionMode: (mode: ManualInteractionMode) => void;
  onActorCommand: (actorId: string, cmd: ManualActorCommand) => void;
  onClearOverrides: () => void;
  onToggleRecording: (active: boolean) => void;
  onClearRecorded: () => void;
  onInsertRecordedIntoScenario: (steps: RecordedManualStep[]) => void;
  onNotice?: (msg: string) => void;
}

export function ActorsPanel({
  actors,
  selectedActorId,
  interactionMode,
  scenePropIds,
  recordingActive,
  recordedSteps,
  defaultExpanded = false,
  onSelectActor,
  onChangeInteractionMode,
  onActorCommand,
  onClearOverrides,
  onToggleRecording,
  onClearRecorded,
  onInsertRecordedIntoScenario,
  onNotice,
}: ActorsPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [emotes, setEmotes] = useState<EmoteIndexEntry[]>(
    () => emoteLibraryStore.getIndex()?.emotes ?? []
  );
  const [selectedEmoteId, setSelectedEmoteId] = useState<string>('');
  const [emoteMirror, setEmoteMirror] = useState(false);
  const [selectedPropId, setSelectedPropId] = useState<string>('mug');
  const [selectedHand, setSelectedHand] = useState<PropHand>('right');
  const [lookTargetId, setLookTargetId] = useState<string>('');

  const catalogProps = useMemo(() => {
    return propCatalog.getProps().filter((p) => p.category !== 'furniture');
  }, []);

  useEffect(() => {
    void emoteLibraryStore.loadIndex().then((file) => {
      const list = file?.emotes ?? [];
      setEmotes(list);
      if (list.length > 0 && !selectedEmoteId) {
        setSelectedEmoteId(list[0].id);
      }
    });
    return emoteLibraryStore.subscribe(() => {
      const list = emoteLibraryStore.getIndex()?.emotes ?? [];
      setEmotes(list);
    });
  }, [selectedEmoteId]);

  useEffect(() => {
    if (actors.length > 0 && (!selectedActorId || !actors.some((a) => a.id === selectedActorId))) {
      onSelectActor(actors[0].id);
    }
  }, [actors, selectedActorId, onSelectActor]);

  // Global hotkeys 1–9 to pick actor directly when Actors panel is mounted
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < actors.length) {
          onSelectActor(actors[idx].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actors, onSelectActor]);

  const selectedActor = useMemo(() => {
    return actors.find((a) => a.id === selectedActorId) ?? actors[0] ?? null;
  }, [actors, selectedActorId]);

  const lookTargetOptions = useMemo(() => {
    const opts: Array<{ id: string; label: string }> = [];
    for (const a of actors) {
      if (a.id === selectedActor?.id) continue;
      opts.push({ id: a.id, label: `Актёр: ${a.displayName}` });
    }
    for (const pid of scenePropIds) {
      opts.push({ id: pid, label: `Объект: ${pid}` });
    }
    return opts;
  }, [actors, selectedActor?.id, scenePropIds]);

  const send = (cmd: ManualActorCommand) => {
    if (!selectedActor) return;
    onActorCommand(selectedActor.id, cmd);
  };

  const handleCopyJson = async () => {
    const json = JSON.stringify(recordedSteps, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      onNotice?.(`Скопировано шагов в буфер обмена: ${recordedSteps.length}.`);
    } catch {
      onNotice?.('Не удалось скопировать в буфер — используйте «В JSON».');
    }
  };

  return (
    <div className="border-b border-[#232833] bg-[#101319]" data-testid="actors-panel">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          data-testid="actors-panel-toggle"
          className="flex items-center gap-1.5 text-xs font-semibold text-[#e5e7eb] hover:text-amber-300 cursor-pointer"
        >
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#8b95a7]" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#8b95a7]" />
          )}
          <Users className="w-3.5 h-3.5 text-amber-400" />
          <span>Актёры ({actors.length})</span>
          {recordingActive && (
            <span className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-rose-500/20 border border-rose-500/40 text-[9px] font-mono text-rose-300">
              <Circle className="w-2 h-2 fill-rose-400" />
              REC {recordedSteps.length}
            </span>
          )}
        </button>

        {/* Compact hotkey selector buttons always visible */}
        <div className="flex items-center gap-1 overflow-x-auto">
          {actors.slice(0, 9).map((actor, idx) => {
            const active = selectedActor?.id === actor.id;
            return (
              <button
                key={actor.id}
                type="button"
                data-testid={`actor-hotkey-${idx + 1}`}
                onClick={() => {
                  onSelectActor(actor.id);
                  if (!expanded) setExpanded(true);
                }}
                title={`${idx + 1}: ${actor.displayName} (клавиша ${idx + 1})`}
                className={`w-5 h-5 rounded-sm border text-[10px] font-mono flex items-center justify-center cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#252c3b] border-amber-400 text-amber-200 font-bold'
                    : 'bg-[#161a24] border-[#262d3d] text-[#9ca3af] hover:text-[#f3f4f6]'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {expanded && (
        <div className="px-3 pb-3 space-y-2.5 text-[11px]">
          {/* Actor cards list */}
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {actors.map((actor, idx) => {
              const active = selectedActor?.id === actor.id;
              return (
                <button
                  key={actor.id}
                  type="button"
                  data-testid={`actor-card-${actor.id}`}
                  onClick={() => onSelectActor(actor.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm border text-left cursor-pointer ${
                    active
                      ? 'bg-[#1e2432] border-amber-400/80 text-[#f8fafc]'
                      : 'bg-[#0c0f14] border-[#222836] text-[#cbd5e1] hover:bg-[#151a24]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[10px] text-[#7f899c] w-3 shrink-0">
                      {idx + 1}
                    </span>
                    {actor.skinThumbUrl ? (
                      <img
                        src={actor.skinThumbUrl}
                        alt={actor.displayName}
                        className="w-6 h-6 rounded-sm border border-[#2d3545] shrink-0"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    ) : (
                      <span
                        className="w-6 h-6 rounded-sm border border-[#2d3545] shrink-0 flex items-center justify-center text-[10px] font-bold text-[#0b0e14]"
                        style={{ backgroundColor: actor.color }}
                      >
                        {actor.displayName.slice(0, 1)}
                      </span>
                    )}
                    <span
                      className="w-2 h-2 rounded-sm shrink-0"
                      style={{ backgroundColor: actor.color }}
                    />
                    <div className="min-w-0">
                      <p className="font-medium truncate leading-tight">{actor.displayName}</p>
                      <p className="text-[9.5px] font-mono text-[#6b7280] truncate">
                        [{actor.position.map((n) => n.toFixed(1)).join(', ')}] · {actor.posture}
                        {actor.heldItemId ? ` · ${actor.heldItemId}` : ''}
                      </p>
                    </div>
                  </div>
                  {actor.hasManualOverride && (
                    <span className="text-[9px] px-1 py-0.5 rounded-sm bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                      ручн.
                    </span>
                  )}
                </button>
              );
            })}
            {actors.length === 0 && (
              <p className="text-[#6b7280] text-center py-2">В сцене нет актёров.</p>
            )}
          </div>

          {selectedActor && (
            <div className="p-2 rounded-sm bg-[#0b0d12] border border-[#222836] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-amber-200 truncate">
                  Управление: {selectedActor.displayName}
                </span>
                <button
                  type="button"
                  onClick={onClearOverrides}
                  className="text-[10px] text-[#9ca3af] hover:text-[#e5e7eb] inline-flex items-center gap-1 cursor-pointer"
                  title="Сбросить все ручные команды (вернуться к сценарию)"
                >
                  <Eraser className="w-3 h-3" />
                  <span>Сброс</span>
                </button>
              </div>

              {/* Viewport click modes: walk_to / look_at */}
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  data-testid="actor-mode-walk"
                  onClick={() =>
                    onChangeInteractionMode(interactionMode === 'walk_to' ? 'none' : 'walk_to')
                  }
                  className={`px-2 py-1 rounded-sm border text-[10px] inline-flex items-center justify-center gap-1 cursor-pointer ${
                    interactionMode === 'walk_to'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                      : 'bg-[#171c26] border-[#283142] text-[#cbd5e1] hover:bg-[#1f2634]'
                  }`}
                >
                  <Footprints className="w-3 h-3" />
                  <span>{interactionMode === 'walk_to' ? 'Клик по полу…' : 'walk_to (пол)'}</span>
                </button>
                <button
                  type="button"
                  data-testid="actor-mode-look"
                  onClick={() =>
                    onChangeInteractionMode(interactionMode === 'look_at' ? 'none' : 'look_at')
                  }
                  className={`px-2 py-1 rounded-sm border text-[10px] inline-flex items-center justify-center gap-1 cursor-pointer ${
                    interactionMode === 'look_at'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                      : 'bg-[#171c26] border-[#283142] text-[#cbd5e1] hover:bg-[#1f2634]'
                  }`}
                >
                  <Crosshair className="w-3 h-3" />
                  <span>{interactionMode === 'look_at' ? 'Клик по цели…' : 'look_at (клик)'}</span>
                </button>
              </div>

              {/* Action buttons: sit, stand, jump, turn */}
              <div className="grid grid-cols-5 gap-1">
                <button
                  type="button"
                  data-testid="actor-act-sit"
                  onClick={() => send({ type: 'sit' })}
                  className="px-1.5 py-1 rounded-sm bg-[#171c26] hover:bg-[#222938] border border-[#2a3344] text-[10px] text-[#e5e7eb] inline-flex items-center justify-center gap-0.5 cursor-pointer"
                >
                  <ArrowDown className="w-2.5 h-2.5" />
                  <span>sit</span>
                </button>
                <button
                  type="button"
                  data-testid="actor-act-stand"
                  onClick={() => send({ type: 'stand' })}
                  className="px-1.5 py-1 rounded-sm bg-[#171c26] hover:bg-[#222938] border border-[#2a3344] text-[10px] text-[#e5e7eb] inline-flex items-center justify-center gap-0.5 cursor-pointer"
                >
                  <ArrowUp className="w-2.5 h-2.5" />
                  <span>stand</span>
                </button>
                <button
                  type="button"
                  data-testid="actor-act-jump"
                  onClick={() => send({ type: 'jump' })}
                  className="px-1.5 py-1 rounded-sm bg-[#171c26] hover:bg-[#222938] border border-[#2a3344] text-[10px] text-[#e5e7eb] cursor-pointer"
                >
                  jump
                </button>
                <button
                  type="button"
                  data-testid="actor-act-turn-left"
                  onClick={() => send({ type: 'turn', deltaDeg: 45 })}
                  title="Поворот влево +45°"
                  className="px-1.5 py-1 rounded-sm bg-[#171c26] hover:bg-[#222938] border border-[#2a3344] text-[10px] text-[#e5e7eb] inline-flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  data-testid="actor-act-turn-right"
                  onClick={() => send({ type: 'turn', deltaDeg: -45 })}
                  title="Поворот вправо -45°"
                  className="px-1.5 py-1 rounded-sm bg-[#171c26] hover:bg-[#222938] border border-[#2a3344] text-[10px] text-[#e5e7eb] inline-flex items-center justify-center cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                </button>
              </div>

              {/* Look_at dropdown */}
              <div className="flex items-center gap-1">
                <Eye className="w-3 h-3 text-[#8b95a7] shrink-0" />
                <select
                  value={lookTargetId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLookTargetId(val);
                    if (val) send({ type: 'look_at', target: val });
                  }}
                  className="flex-1 min-w-0 px-1.5 py-1 rounded-sm bg-[#151922] border border-[#2c3445] text-[10px] text-[#f3f4f6]"
                >
                  <option value="">look_at: выберите цель…</option>
                  {lookTargetOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Expression picker */}
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-[#8b95a7] w-12 shrink-0">Лицо:</span>
                <select
                  value={selectedActor.expression}
                  data-testid="actor-expression-select"
                  onChange={(e) =>
                    send({ type: 'expression', expression: e.target.value as FaceExpression })
                  }
                  className="flex-1 min-w-0 px-1.5 py-1 rounded-sm bg-[#151922] border border-[#2c3445] text-[10px] text-[#f3f4f6]"
                >
                  {FACE_EXPRESSION_LIST.map((expr) => (
                    <option key={expr} value={expr}>
                      {FACE_EXPRESSION_LABELS[expr]} ({expr})
                    </option>
                  ))}
                </select>
              </div>

              {/* Emote picker from emote_index.json */}
              <div className="flex items-center gap-1">
                <select
                  value={selectedEmoteId}
                  data-testid="actor-emote-select"
                  onChange={(e) => setSelectedEmoteId(e.target.value)}
                  className="flex-1 min-w-0 px-1.5 py-1 rounded-sm bg-[#151922] border border-[#2c3445] text-[10px] text-[#f3f4f6]"
                >
                  {emotes.map((em) => (
                    <option key={em.id} value={em.id}>
                      {em.label || em.id}
                    </option>
                  ))}
                  {emotes.length === 0 && <option value="">загрузка эмоций…</option>}
                </select>
                <label className="inline-flex items-center gap-0.5 text-[10px] text-[#9ca3af] shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emoteMirror}
                    onChange={(e) => setEmoteMirror(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Зерк.</span>
                </label>
                <button
                  type="button"
                  data-testid="actor-emote-play"
                  disabled={!selectedEmoteId}
                  onClick={() =>
                    send({ type: 'emote', emoteId: selectedEmoteId, mirror: emoteMirror, speed: 1 })
                  }
                  className="px-2 py-1 rounded-sm bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#111318] font-semibold text-[10px] inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                >
                  <Play className="w-2.5 h-2.5" />
                  <span>Играть</span>
                </button>
              </div>

              {/* Catalog prop & grip picker */}
              <div className="flex items-center gap-1">
                <Hand className="w-3 h-3 text-[#8b95a7] shrink-0" />
                <select
                  value={selectedPropId}
                  data-testid="actor-prop-select"
                  onChange={(e) => setSelectedPropId(e.target.value)}
                  className="flex-1 min-w-0 px-1.5 py-1 rounded-sm bg-[#151922] border border-[#2c3445] text-[10px] text-[#f3f4f6]"
                >
                  {catalogProps.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name_ru} ({p.id})
                    </option>
                  ))}
                </select>
                <select
                  value={selectedHand}
                  onChange={(e) => setSelectedHand(e.target.value as PropHand)}
                  className="px-1 py-1 rounded-sm bg-[#151922] border border-[#2c3445] text-[10px] text-[#f3f4f6]"
                >
                  <option value="right">правая</option>
                  <option value="left">левая</option>
                  <option value="both">обе</option>
                </select>
                <button
                  type="button"
                  data-testid="actor-prop-give"
                  onClick={() => send({ type: 'hold_prop', itemId: selectedPropId, hand: selectedHand })}
                  className="px-1.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#343f55] text-[10px] text-[#e5e7eb] cursor-pointer shrink-0"
                >
                  Взять
                </button>
                <button
                  type="button"
                  onClick={() => send({ type: 'clear_prop' })}
                  className="px-1.5 py-1 rounded-sm bg-[#1f2430] hover:bg-[#2a3140] border border-[#343f55] text-[10px] text-[#9ca3af] cursor-pointer shrink-0"
                  title="Убрать предмет"
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {/* Action recording to scenario JSON */}
          <div className="p-2 rounded-sm bg-[#0b0d12] border border-[#222836] space-y-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="actor-record-toggle"
                onClick={() => onToggleRecording(!recordingActive)}
                className={`flex-1 px-2 py-1.5 rounded-sm border text-[10px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  recordingActive
                    ? 'bg-rose-600 hover:bg-rose-500 border-rose-400 text-white'
                    : 'bg-[#1c2230] hover:bg-[#252d3f] border-[#343f55] text-[#e5e7eb]'
                }`}
              >
                {recordingActive ? (
                  <>
                    <Square className="w-2.5 h-2.5 fill-white" />
                    <span>Остановить запись ({recordedSteps.length} шагов)</span>
                  </>
                ) : (
                  <>
                    <Circle className="w-2.5 h-2.5 fill-rose-400 text-rose-400" />
                    <span>Записать мои действия в сценарий</span>
                  </>
                )}
              </button>
            </div>

            {recordedSteps.length > 0 && (
              <div className="space-y-1.5">
                <div className="max-h-24 overflow-y-auto px-2 py-1 rounded-sm bg-[#080a0e] border border-[#1d222e] font-mono text-[9.5px] text-[#cbd5e1] space-y-0.5">
                  {recordedSteps.map((st, i) => (
                    <div key={`${st.time}_${st.actor}_${i}`} className="truncate">
                      <span className="text-amber-300">{st.time.toFixed(1)}s</span>{' '}
                      <span className="text-sky-300">{st.actor}</span>.{st.action}
                      <span className="text-[#6b7280]">({JSON.stringify(st.args)})</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="actor-record-insert"
                    onClick={() => onInsertRecordedIntoScenario(recordedSteps)}
                    className="flex-1 px-2 py-1 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-medium cursor-pointer"
                  >
                    Вставить в JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyJson()}
                    className="px-2 py-1 rounded-sm bg-[#1b202b] hover:bg-[#252c3b] border border-[#2f384a] text-[10px] text-[#e5e7eb] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-2.5 h-2.5" />
                    <span>JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearRecorded}
                    className="px-2 py-1 rounded-sm bg-[#1b202b] hover:bg-[#252c3b] border border-[#2f384a] text-[10px] text-[#9ca3af] cursor-pointer"
                  >
                    Очистить
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
