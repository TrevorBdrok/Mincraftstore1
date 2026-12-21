import { AlertTriangle, FileCode, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { ANIMATION_LIST } from '../animations';
import type { ScenarioWarning } from '../scenario-runner/types';
import { REGISTERED_BLOCK_TYPES } from '../world/blockRegistry';

interface ScenarioPanelProps {
  jsonText: string;
  warnings: ScenarioWarning[];
  notice: string | null;
  onJsonChange: (val: string) => void;
  onApply: () => void;
  onLoadSample: () => void;
  onFormat: () => void;
}

type RightTab = 'editor' | 'warnings' | 'reference';

export function ScenarioPanel({
  jsonText,
  warnings,
  notice,
  onJsonChange,
  onApply,
  onLoadSample,
  onFormat,
}: ScenarioPanelProps) {
  const [tab, setTab] = useState<RightTab>('editor');

  return (
    <aside className="flex flex-col bg-[#14171e] border border-[#232833] rounded-md overflow-hidden lg:h-[calc(100vh-116px)] lg:min-h-[540px]">
      {/* Segmented header tabs */}
      <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2.5 border-b border-[#232833]">
        <div className="flex items-center gap-1 bg-[#0e1014] p-0.5 rounded-md">
          <button
            type="button"
            onClick={() => setTab('editor')}
            className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'editor'
                ? 'bg-[#252b38] text-[#f3f4f6]'
                : 'text-[#9ca3af] hover:text-[#e5e7eb]'
            }`}
          >
            Сценарий JSON
          </button>
          <button
            type="button"
            onClick={() => setTab('warnings')}
            className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'warnings'
                ? 'bg-[#252b38] text-[#f3f4f6]'
                : warnings.length > 0
                  ? 'text-amber-300 hover:text-amber-200'
                  : 'text-[#9ca3af] hover:text-[#e5e7eb]'
            }`}
          >
            Предупреждения{warnings.length > 0 ? ` (${warnings.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setTab('reference')}
            className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'reference'
                ? 'bg-[#252b38] text-[#f3f4f6]'
                : 'text-[#9ca3af] hover:text-[#e5e7eb]'
            }`}
          >
            Справка
          </button>
        </div>
      </div>

      {/* Inline status notice (e.g. texture pack loaded or video export stub info) */}
      {notice && (
        <div className="px-3.5 py-2 text-xs text-amber-200 bg-[#221d14] border-b border-[#3a2f1a]">
          {notice}
        </div>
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
                <span>Применить сценарий</span>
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
              <span>Пример (~32с)</span>
            </button>
          </div>
        </div>
      )}

      {/* Warnings Tab */}
      {tab === 'warnings' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
          {warnings.length === 0 ? (
            <p className="text-sm text-[#9ca3af] py-6 text-center">
              Предупреждений нет. Все действия и блоки распознаны.
            </p>
          ) : (
            warnings.map((w) => (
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
            ))
          )}
        </div>
      )}

      {/* Reference Tab */}
      {tab === 'reference' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-5 text-xs">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[#f3f4f6]">Доступные действия</h3>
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
            <h3 className="text-sm font-semibold text-[#f3f4f6]">Режимы камеры</h3>
            <p className="text-[#9ca3af] leading-relaxed">
              <code className="font-mono text-[#e5e7eb]">wide</code>,{' '}
              <code className="font-mono text-[#e5e7eb]">follow</code>,{' '}
              <code className="font-mono text-[#e5e7eb]">close_up</code>, либо{' '}
              <code className="font-mono text-[#e5e7eb]">
                {'{"mode":"static","x":5,"y":2,"z":2,"look_at":"mark"}'}
              </code>
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-[#f3f4f6]">Параллельные шаги</h3>
            <p className="text-[#9ca3af] leading-relaxed">
              Добавьте <code className="font-mono text-[#e5e7eb]">"parallel": true</code>, чтобы шаг
              стартовал одновременно с предыдущим. Поле{' '}
              <code className="font-mono text-[#e5e7eb]">"t"</code> задаёт точное время старта в секундах.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-sm font-semibold text-[#f3f4f6]">Типы блоков и имена текстур</h3>
            <p className="text-[#9ca3af] leading-relaxed font-mono text-[11px]">
              {REGISTERED_BLOCK_TYPES.join(', ')}
            </p>
          </section>
        </div>
      )}

      {/* Always-visible compact warnings bar when user is on editor tab and warnings exist */}
      {tab === 'editor' && warnings.length > 0 && (
        <button
          type="button"
          onClick={() => setTab('warnings')}
          className="w-full flex items-center gap-2 px-3.5 py-2.5 text-left text-xs text-amber-200 bg-[#1e1a13] hover:bg-[#272117] border-t border-[#3d3019] transition-colors cursor-pointer"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">
            {warnings[0].message}
            {warnings.length > 1 ? ` (и ещё ${warnings.length - 1})` : ''}
          </span>
        </button>
      )}
    </aside>
  );
}
