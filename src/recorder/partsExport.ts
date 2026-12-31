import JSZip from 'jszip';
import type { StoryCameraReport } from '../camera-director/types';
import {
  OFFLINE_DT,
  OFFLINE_FPS,
  OFFLINE_HEIGHT,
  OFFLINE_WIDTH,
  recordPartOffline,
  type OfflineRenderProgress,
} from './offlineRecorder';

export const MAX_DIAGNOSTIC_ZIP_BYTES = 100 * 1024 * 1024; // 100 MB

export interface DiagnosticPartExportSpec {
  id: string;
  title: string;
  durationSec: number;
  prepare: () => void | Promise<void>;
  review: () => Promise<{
    status: string;
    statusLabel: string;
    overallScore: number;
    errorCount: number;
    warnCount: number;
    reason?: string;
    issues: Array<{ stepIndex: number; timeSec: number; severity: string; code: string; message: string; fixHint: string }>;
    cameraReport: StoryCameraReport;
  }>;
  soundCues?: Array<{ stepIndex: number; id: string; kind?: 'sound_cue' | 'sfx' | 'music'; label?: string; volume?: number; time: number }>;
  renderFrame: (targetCanvas: HTMLCanvasElement, timeSec: number, dt: number, snap: boolean) => void;
}

export interface DiagnosticPartsZipResult {
  ok: boolean;
  cancelled: boolean;
  zipFilename: string;
  zipBlob: Blob | null;
  sizeBytes: number;
  sheetResolution: string;
  partsCount: number;
  error: string | null;
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, sec);
  const mm = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  const tenths = Math.floor((s % 1) * 10);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${tenths}`;
}

function findShotMetaAtTime(
  cameraReport: StoryCameraReport,
  timeSec: number
): { shot: string; scorePct: number; stepIndex: number } {
  let match = cameraReport.shots[0];
  for (const sh of cameraReport.shots) {
    if (timeSec >= sh.startTime - 0.01 && timeSec <= sh.endTime + 0.01) {
      match = sh;
      break;
    }
    if (sh.startTime <= timeSec) match = sh;
  }
  return {
    shot: match?.shot ?? 'wide',
    scorePct: match ? Math.round(match.score * 100) : 0,
    stepIndex: match?.stepIndex ?? 1,
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
      mime,
      quality
    );
  });
}

/**
 * Renders an 8-frame 4x2 contact sheet for one part.
 * Every tile carries a corner badge with timecode, shot size, and step score.
 */
export async function renderContactSheet(
  spec: DiagnosticPartExportSpec,
  cameraReport: StoryCameraReport,
  sheetWidth: number,
  sheetHeight: number,
  mime: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.85
): Promise<{ blob: Blob; ext: 'png' | 'jpg'; timestamps: number[] }> {
  const cols = 4;
  const rows = 2;
  const tileW = Math.floor(sheetWidth / cols);
  const tileH = Math.floor(sheetHeight / rows);

  const sheet = document.createElement('canvas');
  sheet.width = tileW * cols;
  sheet.height = tileH * rows;
  const ctx = sheet.getContext('2d')!;
  ctx.fillStyle = '#0d1016';
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  const scratch = document.createElement('canvas');
  scratch.width = Math.max(320, tileW);
  scratch.height = Math.max(180, tileH);

  const dur = Math.max(0.5, spec.durationSec);
  const timestamps: number[] = [];

  for (let i = 0; i < 8; i++) {
    const t = Number((((i + 0.5) / 8) * dur).toFixed(2));
    timestamps.push(t);
    spec.renderFrame(scratch, t, OFFLINE_DT, true);

    const col = i % cols;
    const row = Math.floor(i / cols);
    const dx = col * tileW;
    const dy = row * tileH;
    ctx.drawImage(scratch, 0, 0, scratch.width, scratch.height, dx, dy, tileW, tileH);

    // Subtle tile border
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = Math.max(1, Math.round(tileW / 360));
    ctx.strokeRect(dx + 0.5, dy + 0.5, tileW - 1, tileH - 1);

    // Corner badge: timecode | shot | score%
    const meta = findShotMetaAtTime(cameraReport, t);
    const label = `${formatTimecode(t)} · ${meta.shot} · ${meta.scorePct}%`;
    const fontSize = Math.max(11, Math.round(tileH * 0.068));
    ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const padX = Math.round(fontSize * 0.55);
    const padY = Math.round(fontSize * 0.35);
    const textW = ctx.measureText(label).width;
    const bx = dx + 6;
    const by = dy + 6;
    const bw = textW + padX * 2;
    const bh = fontSize + padY * 2;

    ctx.fillStyle = 'rgba(10, 12, 18, 0.78)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = meta.scorePct >= 80 ? '#6ee7b7' : meta.scorePct >= 50 ? '#fcd34d' : '#fca5a5';
    ctx.textBaseline = 'top';
    ctx.fillText(label, bx + padX, by + padY);
  }

  const blob = await canvasToBlob(sheet, mime, mime === 'image/jpeg' ? quality : undefined);
  return { blob, ext: mime === 'image/jpeg' ? 'jpg' : 'png', timestamps };
}

/**
 * Exports one diagnostic ZIP containing per part:
 * - contact_sheet.(png|jpg): 8 frames in a 4x2 grid labeled with timecode, shot size, and score
 * - report.json: full director review report
 * - <id>_1080p.webm: deterministic offline 1920x1080 WebM video
 * Keeps total ZIP <= 100 MB by downscaling contact sheets automatically if exceeded.
 */
export async function exportDiagnosticPartsZip(
  specs: DiagnosticPartExportSpec[],
  options?: {
    archiveBaseName?: string;
    onProgress?: (p: OfflineRenderProgress) => void;
    shouldCancel?: () => boolean;
    skipVideo?: boolean;
  }
): Promise<DiagnosticPartsZipResult> {
  if (specs.length === 0) {
    return {
      ok: false,
      cancelled: false,
      zipFilename: '',
      zipBlob: null,
      sizeBytes: 0,
      sheetResolution: '',
      partsCount: 0,
      error: 'Нет частей для экспорта.',
    };
  }

  const archiveBaseName = options?.archiveBaseName || 'last_loaf_diagnostic';
  const preparedParts: Array<{
    spec: DiagnosticPartExportSpec;
    review: Awaited<ReturnType<DiagnosticPartExportSpec['review']>>;
    videoBlob: Blob | null;
    videoFilename: string;
    encoder: string;
  }> = [];

  for (let i = 0; i < specs.length; i++) {
    if (options?.shouldCancel?.()) {
      return {
        ok: false,
        cancelled: true,
        zipFilename: '',
        zipBlob: null,
        sizeBytes: 0,
        sheetResolution: '',
        partsCount: 0,
        error: 'Экспорт отменён.',
      };
    }

    const spec = specs[i];
    await spec.prepare();
    const review = await spec.review();

    let videoBlob: Blob | null = null;
    let videoFilename = `${spec.id}_1080p.webm`;
    let encoder = 'skipped';

    if (!options?.skipVideo) {
      const rec = await recordPartOffline(
        {
          id: spec.id,
          title: spec.title,
          durationSec: spec.durationSec,
          prepare: () => {},
          renderFrame: spec.renderFrame,
        },
        {
          width: OFFLINE_WIDTH,
          height: OFFLINE_HEIGHT,
          fps: OFFLINE_FPS,
          onProgress: options?.onProgress,
          shouldCancel: options?.shouldCancel,
        }
      );
      if (rec.cancelled) {
        return {
          ok: false,
          cancelled: true,
          zipFilename: '',
          zipBlob: null,
          sizeBytes: 0,
          sheetResolution: '',
          partsCount: 0,
          error: 'Экспорт отменён.',
        };
      }
      if (rec.ok && rec.blob) {
        videoBlob = rec.blob;
        videoFilename = `${spec.id}_1080p.webm`;
        encoder = rec.encoder;
      }
    }

    preparedParts.push({ spec, review, videoBlob, videoFilename, encoder });
  }

  // Try full-res contact sheets first; downscale automatically if ZIP exceeds 100 MB
  const sheetTiers: Array<{ w: number; h: number; mime: 'image/png' | 'image/jpeg'; q: number }> = [
    { w: 1920, h: 1080, mime: 'image/png', q: 1 },
    { w: 1280, h: 720, mime: 'image/jpeg', q: 0.82 },
    { w: 960, h: 540, mime: 'image/jpeg', q: 0.72 },
    { w: 640, h: 360, mime: 'image/jpeg', q: 0.65 },
  ];

  let finalBlob: Blob | null = null;
  let usedRes = '1920x1080 png';

  for (const tier of sheetTiers) {
    const zip = new JSZip();
    const summaryParts: Array<Record<string, unknown>> = [];

    for (const item of preparedParts) {
      await item.spec.prepare();
      const sheet = await renderContactSheet(
        item.spec,
        item.review.cameraReport,
        tier.w,
        tier.h,
        tier.mime,
        tier.q
      );
      const folder = `parts/${item.spec.id}`;
      zip.file(`${folder}/contact_sheet.${sheet.ext}`, sheet.blob);
      zip.file(
        `${folder}/report.json`,
        JSON.stringify(
          {
            id: item.spec.id,
            title: item.spec.title,
            status: item.review.status,
            statusLabel: item.review.statusLabel,
            overallScore: item.review.overallScore,
            errorCount: item.review.errorCount,
            warnCount: item.review.warnCount,
            reason: item.review.reason,
            contactSheetTimestampsSec: sheet.timestamps,
            videoFile: item.videoBlob ? item.videoFilename : null,
            videoEncoder: item.encoder,
            soundCues: item.spec.soundCues ?? [],
            sfxMarkers: (item.spec.soundCues ?? []).filter((c) => c.kind === 'sfx'),
            musicMarkers: (item.spec.soundCues ?? []).filter((c) => c.kind === 'music'),
            issues: item.review.issues,
            shots: item.review.cameraReport.shots.map((sh) => ({
              stepIndex: sh.stepIndex,
              startTime: sh.startTime,
              endTime: sh.endTime,
              durationSec: sh.durationSec,
              shot: sh.shot,
              mood: sh.mood,
              score: sh.score,
              reasons: sh.reasons,
            })),
            bodyDiagnostics: item.review.cameraReport.bodyDiagnostics ?? null,
          },
          null,
          2
        )
      );
      if (item.videoBlob) {
        zip.file(`${folder}/${item.videoFilename}`, item.videoBlob);
      }

      summaryParts.push({
        id: item.spec.id,
        title: item.spec.title,
        status: item.review.statusLabel,
        score: Math.round(item.review.overallScore * 100),
        errorCount: item.review.errorCount,
        warnCount: item.review.warnCount,
        hasVideo: Boolean(item.videoBlob),
      });
    }

    usedRes = `${tier.w}x${tier.h} ${tier.mime === 'image/png' ? 'png' : 'jpg'}`;
    zip.file(
      'summary.json',
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          archive: archiveBaseName,
          partsCount: preparedParts.length,
          sheetResolution: usedRes,
          maxZipLimitMb: 100,
          parts: summaryParts,
        },
        null,
        2
      )
    );

    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 5 } });
    finalBlob = blob;
    if (blob.size <= MAX_DIAGNOSTIC_ZIP_BYTES) break;
  }

  return {
    ok: Boolean(finalBlob),
    cancelled: false,
    zipFilename: `${archiveBaseName}_${preparedParts.length}parts.zip`,
    zipBlob: finalBlob,
    sizeBytes: finalBlob?.size ?? 0,
    sheetResolution: usedRes,
    partsCount: preparedParts.length,
    error: finalBlob ? null : 'Не удалось сформировать ZIP-архив.',
  };
}
