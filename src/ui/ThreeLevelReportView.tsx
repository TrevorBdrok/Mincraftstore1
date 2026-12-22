import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, XCircle } from 'lucide-react';
import { useState } from 'react';
import { formatTimecodeShort, type ThreeLevelReport } from '../diagnostics/threeLevelReport';

interface ThreeLevelReportViewProps {
  report: ThreeLevelReport<unknown>;
  compact?: boolean;
  defaultOpenLevel2?: boolean;
}

export function ThreeLevelReportView({
  report,
  compact = false,
  defaultOpenLevel2 = false,
}: ThreeLevelReportViewProps) {
  const [showLevel2, setShowLevel2] = useState(defaultOpenLevel2);
  const isOk = report.errorCount === 0 && report.warnCount === 0;
  const hasErr = report.errorCount > 0;

  return (
    <div
      className={`rounded-sm border text-[11px] ${
        hasErr
          ? 'bg-[#1c1315] border-red-800/50'
          : isOk
            ? 'bg-[#101815] border-emerald-800/40'
            : 'bg-[#1b1812] border-amber-700/40'
      } ${compact ? 'px-2 py-1.5 space-y-1' : 'px-2.5 py-2 space-y-1.5'}`}
    >
      {/* Level 0: one-line summary */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 font-mono text-[10px]">
          {hasErr ? (
            <XCircle className="w-3 h-3 text-red-400 shrink-0" />
          ) : isOk ? (
            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
          )}
          <span
            className={`truncate font-semibold ${
              hasErr ? 'text-red-300' : isOk ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {report.level0}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowLevel2((v) => !v)}
          className="inline-flex items-center gap-0.5 text-[10px] text-[#9ca3af] hover:text-[#f3f4f6] shrink-0 cursor-pointer"
          title="Показать / скрыть уровень 2 (полные данные)"
        >
          {showLevel2 ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          <span>Ур. 2</span>
        </button>
      </div>

      {/* Level 1: top-5 issues with timecodes (always shown when non-empty) */}
      {report.level1.length > 0 && (
        <div className="space-y-0.5 pl-4 border-l border-[#2a303c]">
          {report.level1.map((item, idx) => (
            <div key={idx} className="flex items-baseline gap-1.5 text-[10px] leading-snug">
              <span className="font-mono text-[#7f899c] tabular-nums shrink-0">
                {formatTimecodeShort(item.timeSec)}
              </span>
              <span
                className={
                  item.severity === 'error'
                    ? 'text-red-200'
                    : item.severity === 'warn'
                      ? 'text-amber-200'
                      : 'text-[#cbd5e1]'
                }
              >
                {item.message}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Level 2: full data shown only on request */}
      {showLevel2 && (
        <pre className="mt-1 p-2 rounded-sm bg-[#090b0f] border border-[#232936] font-mono text-[9px] leading-relaxed text-[#cbd5e1] max-h-48 overflow-auto whitespace-pre-wrap break-all">
          {typeof report.level2 === 'string'
            ? report.level2
            : JSON.stringify(report.level2, null, 2)}
        </pre>
      )}
    </div>
  );
}
