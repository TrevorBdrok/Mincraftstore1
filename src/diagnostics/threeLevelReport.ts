export type ReportSeverity = 'info' | 'warn' | 'error';

export interface ThreeLevelItem {
  timeSec?: number;
  severity: ReportSeverity;
  code?: string;
  message: string;
}

/**
 * Unified 3-level diagnostic report used across checks, camera-director, and emotes:
 * - Level 0: single summary line ("part_04: ok" or "part_04: 2 warn, 1 error")
 * - Level 1: top 5 issues with timestamp and concise description
 * - Level 2: full structured data, expanded only on user request
 */
export interface ThreeLevelReport<TFull = unknown> {
  subject: string;
  warnCount: number;
  errorCount: number;
  /** Level 0: one-line status */
  level0: string;
  /** Level 1: top-5 issues sorted by severity (errors first, then warnings) */
  level1: ThreeLevelItem[];
  /** Level 2: full raw payload shown only on demand */
  level2: TFull;
}

export function formatTimecodeShort(sec: number | undefined): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec)) return '—';
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export function buildThreeLevelReport<TFull>(
  subject: string,
  items: ThreeLevelItem[],
  level2: TFull
): ThreeLevelReport<TFull> {
  let warnCount = 0;
  let errorCount = 0;
  for (const it of items) {
    if (it.severity === 'error') errorCount++;
    else if (it.severity === 'warn') warnCount++;
  }

  let level0: string;
  if (warnCount === 0 && errorCount === 0) {
    level0 = `${subject}: ok`;
  } else {
    const parts: string[] = [];
    if (warnCount > 0) parts.push(`${warnCount} warn`);
    if (errorCount > 0) parts.push(`${errorCount} error`);
    level0 = `${subject}: ${parts.join(', ')}`;
  }

  const weight = (s: ReportSeverity) => (s === 'error' ? 0 : s === 'warn' ? 1 : 2);
  const sorted = [...items].sort((a, b) => weight(a.severity) - weight(b.severity));
  const level1 = sorted.slice(0, 5);

  return {
    subject,
    warnCount,
    errorCount,
    level0,
    level1,
    level2,
  };
}
