import JSZip from 'jszip';
import { gripStore } from '../props/gripStore';
import { compileScenarioFromJson } from '../scenario-runner/compileScenario';
import type { ScenarioData } from '../scenario-runner/types';
import type { SelfCheckReport } from './selfCheck';

export const APP_BUILD_VERSION = '0.4.0';
const MAX_ZIP_BYTES = 25 * 1024 * 1024; // 25 MB hard cap
const MAX_SHEETS_PER_SCENE = 12;
const ROWS_PER_SHEET = 6;

export interface DiagnosticsSceneSpec {
  id: string;
  title: string;
  scenario: ScenarioData;
}

export interface DiagnosticsEngineBridge {
  runFullSelfCheck: (timeline: ReturnType<typeof compileScenarioFromJson>) => SelfCheckReport;
  renderContactTile: (
    timeline: ReturnType<typeof compileScenarioFromJson>,
    timeSec: number,
    tileSize: number
  ) => { canvas: HTMLCanvasElement; actionLabel: string };
  recordScenarioToWebm?: (
    timeline: ReturnType<typeof compileScenarioFromJson>,
    onProgress?: (pct: number) => void
  ) => Promise<Blob | null>;
}

function formatProblemsMarkdown(sceneId: string, title: string, report: SelfCheckReport): string {
  const lines: string[] = [
    `# Проблемы: ${sceneId} — ${title}`,
    '',
    `- Версия сборки: \`${APP_BUILD_VERSION}\``,
    `- Длительность: ${report.durationSec.toFixed(2)} с`,
    `- Макс. скольжение стопы: ${(report.summary.maxFootSlipM * 100).toFixed(2)} см`,
    `- Зазор предмета: ${(report.summary.maxPropDistanceM * 100).toFixed(2)} см`,
    `- Коллизии / sit-stand: ${report.summary.collisionCount} / ${report.summary.sitStandCollisionCount}`,
    `- Ошибки слотов / несоответствия сцены: ${report.summary.slotErrorCount} / ${report.summary.sceneMismatchCount}`,
    '',
  ];

  if (report.issues.length === 0) {
    lines.push('Проблем не обнаружено.');
    return lines.join('\n') + '\n';
  }

  lines.push('| Время | Сцена | Тип | Серьёзность | Описание |');
  lines.push('| ---: | --- | --- | --- | --- |');
  for (const issue of report.issues) {
    lines.push(
      `| ${issue.time.toFixed(2)} с | ${sceneId} | \`${issue.kind}\` | ${issue.severity} | ${issue.description.replace(/\|/g, '\\|')} |`
    );
  }
  return lines.join('\n') + '\n';
}

function canvasToBlob(canvas: HTMLCanvasElement, mime = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Не удалось преобразовать canvas в изображение.'));
      },
      mime,
      quality
    );
  });
}

async function buildContactSheets(
  engine: DiagnosticsEngineBridge,
  timeline: ReturnType<typeof compileScenarioFromJson>,
  tileSize: number
): Promise<Array<{ filename: string; blob: Blob }>> {
  const duration = Math.max(0.5, timeline.duration);
  const maxFrames = MAX_SHEETS_PER_SCENE * ROWS_PER_SHEET;
  let stepSec = 0.5;
  while (Math.ceil(duration / stepSec) + 1 > maxFrames) {
    stepSec += 0.25;
  }

  const timestamps: number[] = [];
  for (let t = 0; t <= duration + 0.001; t += stepSec) {
    timestamps.push(Math.min(duration, Number(t.toFixed(2))));
    if (timestamps.length >= maxFrames) break;
  }

  const sheets: Array<{ filename: string; blob: Blob }> = [];
  // Each moment is rendered as a single row of 4 horizontal views: [front | side | back | top]
  const rowWidth = tileSize * 4;
  const rowHeight = tileSize;

  for (let sheetIdx = 0; sheetIdx < Math.ceil(timestamps.length / ROWS_PER_SHEET); sheetIdx++) {
    const slice = timestamps.slice(sheetIdx * ROWS_PER_SHEET, (sheetIdx + 1) * ROWS_PER_SHEET);
    const sheetCanvas = document.createElement('canvas');
    sheetCanvas.width = rowWidth;
    sheetCanvas.height = slice.length * rowHeight;
    const ctx = sheetCanvas.getContext('2d')!;
    ctx.fillStyle = '#0a0c10';
    ctx.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);

    for (let r = 0; r < slice.length; r++) {
      const t = slice[r];
      const { canvas: tileCanvas } = engine.renderContactTile(timeline, t, tileSize);
      ctx.drawImage(tileCanvas, 0, r * rowHeight, rowWidth, rowHeight);
    }

    const blob = await canvasToBlob(sheetCanvas, 'image/png');
    sheets.push({
      filename: `contact_sheets/sheet_${String(sheetIdx + 1).padStart(2, '0')}.png`,
      blob,
    });
  }

  return sheets;
}

async function populateSceneFolder(
  folder: JSZip,
  engine: DiagnosticsEngineBridge,
  spec: DiagnosticsSceneSpec,
  tileSize: number,
  includeVideo: boolean,
  onStatus?: (msg: string) => void
): Promise<void> {
  const rawJson = JSON.stringify(spec.scenario, null, 2);
  const timeline = compileScenarioFromJson(rawJson);

  onStatus?.(`${spec.id}: самопроверка…`);
  const report = engine.runFullSelfCheck(timeline);

  folder.file('scenario.json', rawJson);
  folder.file('report.json', JSON.stringify(report, null, 2));
  folder.file('grips.json', gripStore.exportJsonString());
  folder.file('problems.md', formatProblemsMarkdown(spec.id, spec.title, report));

  onStatus?.(`${spec.id}: сборка контакт-листов (${tileSize}px)…`);
  const sheets = await buildContactSheets(engine, timeline, tileSize);
  for (const s of sheets) {
    folder.file(s.filename, s.blob);
  }

  let hasVideo = false;
  if (includeVideo && engine.recordScenarioToWebm) {
    onStatus?.(`${spec.id}: запись video.webm…`);
    const webm = await engine.recordScenarioToWebm(timeline);
    if (webm && webm.size > 0) {
      folder.file('video.webm', webm);
      hasVideo = true;
    }
  }

  folder.file(
    'meta.json',
    JSON.stringify(
      {
        buildVersion: APP_BUILD_VERSION,
        exportedAt: new Date().toISOString(),
        sceneId: spec.id,
        title: spec.title,
        tileResolution: `${tileSize}x${tileSize}`,
        contactSheetCount: sheets.length,
        hasVideo,
      },
      null,
      2
    )
  );
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports a single test scene diagnostics ZIP capped strictly at 25 MB.
 */
export async function exportDiagnosticsZip(
  engine: DiagnosticsEngineBridge,
  specs: DiagnosticsSceneSpec[],
  archiveLabel: string,
  opts?: { includeVideo?: boolean; onStatus?: (msg: string) => void }
): Promise<{ ok: boolean; sizeMB: number; tileSizeUsed: number; videoIncluded: boolean }> {
  const attempts: Array<{ tileSize: number; includeVideo: boolean }> = [
    { tileSize: 384, includeVideo: Boolean(opts?.includeVideo && specs.length === 1) },
    { tileSize: 256, includeVideo: false },
    { tileSize: 192, includeVideo: false },
    { tileSize: 128, includeVideo: false },
  ];

  for (const attempt of attempts) {
    const zip = new JSZip();
    zip.file(
      'build.json',
      JSON.stringify(
        {
          app: 'Minecraft Story Player',
          version: APP_BUILD_VERSION,
          exportedAt: new Date().toISOString(),
          sceneCount: specs.length,
          tileResolution: `${attempt.tileSize}x${attempt.tileSize}`,
          videoIncluded: attempt.includeVideo,
        },
        null,
        2
      )
    );
    zip.file('grips.json', gripStore.exportJsonString());

    for (const spec of specs) {
      const folder = specs.length === 1 ? zip : zip.folder(spec.id)!;
      await populateSceneFolder(
        folder,
        engine,
        spec,
        attempt.tileSize,
        attempt.includeVideo,
        opts?.onStatus
      );
    }

    opts?.onStatus?.('Упаковка ZIP…');
    const blob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    if (blob.size <= MAX_ZIP_BYTES || attempt.tileSize === 128) {
      const safeName = archiveLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase();
      triggerDownload(blob, `diagnostics_${safeName}_v${APP_BUILD_VERSION}.zip`);
      return {
        ok: true,
        sizeMB: Number((blob.size / (1024 * 1024)).toFixed(2)),
        tileSizeUsed: attempt.tileSize,
        videoIncluded: attempt.includeVideo,
      };
    }

    opts?.onStatus?.(
      `ZIP > 25 МБ (${(blob.size / (1024 * 1024)).toFixed(1)} МБ), уменьшаем разрешение…`
    );
  }

  return { ok: false, sizeMB: 0, tileSizeUsed: 128, videoIncluded: false };
}
