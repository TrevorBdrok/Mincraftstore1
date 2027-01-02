import JSZip from 'jszip';
import { ArrayBufferTarget, Muxer } from 'webm-muxer';
import type { StoryPartFile } from '../story/storyTypes';
import { formatPartFilename } from '../story/storyLoader';
import { OFFLINE_FPS, QUALITY_PRESETS, type VideoQuality } from './offlineRecorder';
import type {
  RenderWorkerTimingsSummary,
  WorkerEncodedChunkPacket,
  WorkerOutboundMessage,
} from './renderWorker';

export type WorkerPartStatus = 'queued' | 'opening' | 'rendering' | 'done' | 'error';

export interface WorkerPartState {
  part: number;
  partId: string;
  title: string;
  workerSlot: number | null;
  status: WorkerPartStatus;
  frameIndex: number;
  totalFrames: number;
  percent: number;
  encoder: string;
  wallSec: number;
  sizeBytes: number;
  filename: string;
  timings?: RenderWorkerTimingsSummary;
  error?: string;
}

export interface ParallelRenderSnapshot {
  running: boolean;
  cancelled: boolean;
  mode: 'parallel' | 'sequential_fallback';
  popupBlocked: boolean;
  fallbackReason?: string;
  quality: VideoQuality;
  concurrency: number;
  totalParts: number;
  doneParts: number;
  errorParts: number;
  overallPercent: number;
  elapsedWallSec: number;
  etaSec: number;
  workers: WorkerPartState[];
}

export interface ParallelRenderResult {
  ok: boolean;
  cancelled: boolean;
  mode: 'parallel' | 'sequential_fallback';
  popupBlocked: boolean;
  fallbackReason?: string;
  zipFilename: string;
  zipBlob: Blob | null;
  combinedFilename: string;
  combinedBlob: Blob | null;
  totalWallSec: number;
  sumPartWallSec: number;
  speedup: number;
  bottleneck: string;
  completedParts: number[];
  failedParts: Array<{ part: number; error: string }>;
  error: string | null;
}

export interface WorkerMessage {
  type: 'ready' | 'progress' | 'done' | 'error';
  partId: string;
  worker: number;
  frameIndex?: number;
  totalFrames?: number;
  percent?: number;
  encoder?: string;
  elapsedWallSec?: number;
  filename?: string;
  mimeType?: string;
  sizeBytes?: number;
  frameCount?: number;
  recordedDurationSec?: number;
  renderWallSec?: number;
  opfsFilename?: string;
  buffer?: ArrayBuffer;
  error?: string;
}

export function canUseWorkerOffscreenRender(): { ok: boolean; reason?: string } {
  if (typeof Worker === 'undefined') return { ok: false, reason: 'Web Workers недоступны в этом браузере.' };
  if (typeof OffscreenCanvas === 'undefined') return { ok: false, reason: 'OffscreenCanvas недоступен в этом браузере.' };
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return { ok: false, reason: 'WebCodecs VideoEncoder недоступен в этом браузере.' };
  }
  return { ok: true };
}

export async function saveBlobToOpfs(filename: string, blob: Blob): Promise<string | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const fileHandle = await root.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return filename;
  } catch {
    return null;
  }
}

export async function readBlobFromOpfs(filename: string): Promise<Blob | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const fileHandle = await root.getFileHandle(filename);
    return await fileHandle.getFile();
  } catch {
    return null;
  }
}

export async function deleteFileFromOpfs(filename: string): Promise<void> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return;
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(filename);
  } catch {
    // ignore
  }
}

interface CompletedPartEntry {
  part: number;
  partId: string;
  title: string;
  filename: string;
  blob: Blob;
  frameCount: number;
  durationSec: number;
  renderWallSec: number;
  encoder: string;
  muxerCodec: 'V_VP9' | 'V_VP8';
  rawChunks?: WorkerEncodedChunkPacket[];
  timings?: RenderWorkerTimingsSummary;
}

/**
 * Remuxes ordered raw VP8/VP9 WebCodecs packets from multiple workers into ONE single
 * valid seekable WebM with monotonic timestamps and ZERO re-encoding.
 */
function remuxCombinedWebmFromChunks(
  entries: CompletedPartEntry[],
  width: number,
  height: number,
  fps: number
): Blob | null {
  if (entries.length === 0) return null;
  if (entries.length === 1) return entries[0].blob;

  const firstCodec = entries[0].muxerCodec;
  const allHaveChunks = entries.every((e) => Array.isArray(e.rawChunks) && e.rawChunks.length > 0 && e.muxerCodec === firstCodec);
  if (!allHaveChunks) return null;

  try {
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: firstCodec,
        width,
        height,
        frameRate: fps,
      },
    });

    const frameDurUs = Math.round(1_000_000 / fps);
    let tsOffsetUs = 0;

    for (const entry of entries) {
      const chunks = entry.rawChunks!;
      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        const shiftedTs = tsOffsetUs + ch.timestamp;
        const meta: EncodedVideoChunkMetadata | undefined =
          ch.description && ch.codec
            ? {
                decoderConfig: {
                  codec: ch.codec,
                  codedWidth: width,
                  codedHeight: height,
                  description: ch.description,
                },
              }
            : undefined;
        muxer.addVideoChunkRaw(new Uint8Array(ch.data), ch.type, shiftedTs, meta);
      }
      tsOffsetUs += entry.frameCount * frameDurUs;
    }

    muxer.finalize();
    return new Blob([target.buffer], { type: 'video/webm' });
  } catch {
    return null;
  }
}

function summarizeBottleneck(entries: CompletedPartEntry[]): {
  bottleneck: string;
  avgEvalMs: number;
  avgWebglMs: number;
  avgCompositeMs: number;
  avgEncodeMs: number;
} {
  let evalSum = 0;
  let webglSum = 0;
  let compSum = 0;
  let encSum = 0;
  let weight = 0;

  for (const e of entries) {
    if (!e.timings || e.timings.totalFrames <= 0) continue;
    const f = e.timings.totalFrames;
    evalSum += e.timings.evalMsAvg * f;
    webglSum += e.timings.webglRenderMsAvg * f;
    compSum += e.timings.compositeMsAvg * f;
    encSum += e.timings.encodeMsAvg * f;
    weight += f;
  }

  if (weight === 0) {
    return {
      bottleneck: 'не определено (нет замеров)',
      avgEvalMs: 0,
      avgWebglMs: 0,
      avgCompositeMs: 0,
      avgEncodeMs: 0,
    };
  }

  const avgEvalMs = Number((evalSum / weight).toFixed(2));
  const avgWebglMs = Number((webglSum / weight).toFixed(2));
  const avgCompositeMs = Number((compSum / weight).toFixed(2));
  const avgEncodeMs = Number((encSum / weight).toFixed(2));

  const stages: Array<[string, number]> = [
    ['GPU / WebGL рендер', avgWebglMs],
    ['CPU оценка сцены и анимаций', avgEvalMs],
    ['Кодирование WebCodecs (encode)', avgEncodeMs],
    ['Композитинг 2D + субтитры (drawImage)', avgCompositeMs],
  ];
  stages.sort((a, b) => b[1] - a[1]);

  return {
    bottleneck: `${stages[0][0]} (${stages[0][1].toFixed(2)} мс/кадр)`,
    avgEvalMs,
    avgWebglMs,
    avgCompositeMs,
    avgEncodeMs,
  };
}

export async function buildCombinedZipFromPartBlobs(
  entries: CompletedPartEntry[],
  archiveBaseName: string,
  quality: VideoQuality,
  mode: 'parallel' | 'sequential_fallback',
  totalWallSec: number
): Promise<{
  zipFilename: string;
  zipBlob: Blob;
  combinedFilename: string;
  combinedBlob: Blob | null;
  sumPartWallSec: number;
  speedup: number;
  bottleneck: string;
}> {
  const sorted = [...entries].sort((a, b) => a.part - b.part);
  const preset = QUALITY_PRESETS[quality];
  const zip = new JSZip();
  let totalFrames = 0;
  let totalDuration = 0;
  let sumPartWallSec = 0;

  for (const e of sorted) {
    zip.file(`parts/${e.filename}`, e.blob);
    totalFrames += e.frameCount;
    totalDuration += e.durationSec;
    sumPartWallSec += e.renderWallSec;
  }

  const combinedFilename = `${archiveBaseName}_full_${totalDuration.toFixed(2)}s_${totalFrames}f.webm`;
  const combinedBlob = remuxCombinedWebmFromChunks(sorted, preset.width, preset.height, OFFLINE_FPS);
  if (combinedBlob) {
    zip.file(combinedFilename, combinedBlob);
  } else if (sorted.length > 1) {
    const concatList = sorted.map((e) => `file 'parts/${e.filename}'`).join('\n') + '\n';
    zip.file('concat.txt', concatList);
    zip.file('merge_ffmpeg.sh', '#!/bin/sh\nffmpeg -f concat -safe 0 -i concat.txt -c copy combined.webm\n');
  }

  const speedup = totalWallSec > 0 ? Number((sumPartWallSec / totalWallSec).toFixed(2)) : 1;
  const bn = summarizeBottleneck(sorted);

  zip.file(
    'report.json',
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        archive: archiveBaseName,
        mode,
        renderer: mode === 'parallel' ? 'WebWorker + OffscreenCanvas + WebCodecs' : 'MainThread sequential fallback',
        quality,
        resolution: `${preset.width}x${preset.height}`,
        fps: OFFLINE_FPS,
        totalWallSec: Number(totalWallSec.toFixed(2)),
        sumPartWallSec: Number(sumPartWallSec.toFixed(2)),
        speedup,
        bottleneck: bn.bottleneck,
        avgFrameTimingsMs: {
          evalCpu: bn.avgEvalMs,
          webglGpu: bn.avgWebglMs,
          composite2d: bn.avgCompositeMs,
          webcodecsEncode: bn.avgEncodeMs,
        },
        totalParts: sorted.length,
        totalFrames,
        totalDurationSec: Number(totalDuration.toFixed(2)),
        combinedIncluded: Boolean(combinedBlob),
        combinedFilename: combinedBlob ? combinedFilename : null,
        parts: sorted.map((e) => ({
          part: e.part,
          id: e.partId,
          title: e.title,
          filename: e.filename,
          frameCount: e.frameCount,
          durationSec: Number(e.durationSec.toFixed(2)),
          sizeBytes: e.blob.size,
          renderWallSec: Number(e.renderWallSec.toFixed(2)),
          encoder: e.encoder,
          timings: e.timings,
        })),
      },
      null,
      2
    )
  );

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const zipFilename = `${archiveBaseName}_${quality}_${sorted.length}parts_${totalWallSec.toFixed(1)}s.zip`;
  return { zipFilename, zipBlob, combinedFilename, combinedBlob, sumPartWallSec, speedup, bottleneck: bn.bottleneck };
}

export interface ParallelQueueControllerOptions {
  parts: StoryPartFile[];
  concurrency: number;
  quality: VideoQuality;
  archiveBaseName: string;
  onSnapshot: (snap: ParallelRenderSnapshot) => void;
  shouldCancel: () => boolean;
  /** Sequential in-tab fallback invoked when Web Workers / OffscreenCanvas / WebCodecs are unavailable */
  runSequentialFallback: (
    parts: StoryPartFile[],
    quality: VideoQuality,
    archiveBaseName: string
  ) => Promise<{
    ok: boolean;
    cancelled: boolean;
    zipFilename: string;
    zipBlob: Blob | null;
    combinedFilename: string;
    combinedBlob: Blob | null;
    totalWallSec: number;
    error: string | null;
  } | null>;
}

/**
 * Coordinates N background Web Workers (OffscreenCanvas + WebCodecs VideoEncoder)
 * INSIDE the current tab — strictly ZERO window.open() popups.
 * Automatically falls back to sequential main-thread rendering if workers/OffscreenCanvas are unavailable.
 */
export async function runParallelRenderQueue(
  opts: ParallelQueueControllerOptions
): Promise<ParallelRenderResult> {
  const { parts, quality, archiveBaseName, onSnapshot, shouldCancel, runSequentialFallback } = opts;
  const concurrency = Math.max(1, Math.min(6, Math.round(opts.concurrency || 3)));
  const sortedParts = [...parts].sort((a, b) => a.part - b.part);

  if (sortedParts.length === 0) {
    return {
      ok: false,
      cancelled: false,
      mode: 'parallel',
      popupBlocked: false,
      zipFilename: '',
      zipBlob: null,
      combinedFilename: '',
      combinedBlob: null,
      totalWallSec: 0,
      sumPartWallSec: 0,
      speedup: 1,
      bottleneck: '',
      completedParts: [],
      failedParts: [],
      error: 'Нет частей для параллельной записи.',
    };
  }

  const preset = QUALITY_PRESETS[quality] ?? QUALITY_PRESETS['720p'];
  const wallStart = performance.now();

  const states: WorkerPartState[] = sortedParts.map((p) => {
    const partId = formatPartFilename(p.part).replace(/\.json$/, '');
    return {
      part: p.part,
      partId,
      title: p.title,
      workerSlot: null,
      status: 'queued',
      frameIndex: 0,
      totalFrames: Math.max(1, Math.round((p.durationSec || 30) * OFFLINE_FPS)),
      percent: 0,
      encoder: 'webcodecs',
      wallSec: 0,
      sizeBytes: 0,
      filename: '',
    };
  });

  const emitSnapshot = (
    running: boolean,
    mode: 'parallel' | 'sequential_fallback',
    fallbackReason?: string
  ) => {
    const doneParts = states.filter((s) => s.status === 'done').length;
    const errorParts = states.filter((s) => s.status === 'error').length;
    const sumPct = states.reduce((acc, s) => acc + (s.status === 'done' ? 100 : s.percent), 0);
    const overallPercent = states.length > 0 ? Math.min(100, Math.round(sumPct / states.length)) : 0;
    const elapsedWallSec = (performance.now() - wallStart) / 1000;
    const frac = Math.max(0.01, overallPercent / 100);
    const etaSec = overallPercent >= 100 ? 0 : Math.max(0, elapsedWallSec * ((1 - frac) / frac));

    onSnapshot({
      running,
      cancelled: shouldCancel(),
      mode,
      popupBlocked: false,
      fallbackReason,
      quality,
      concurrency,
      totalParts: states.length,
      doneParts,
      errorParts,
      overallPercent,
      elapsedWallSec,
      etaSec,
      workers: states.map((s) => ({ ...s })),
    });
  };

  const cap = canUseWorkerOffscreenRender();
  if (!cap.ok) {
    emitSnapshot(true, 'sequential_fallback', cap.reason);
    const seq = await runSequentialFallback(sortedParts, quality, archiveBaseName);
    const totalWallSec = (performance.now() - wallStart) / 1000;
    emitSnapshot(false, 'sequential_fallback', cap.reason);
    return {
      ok: Boolean(seq?.ok),
      cancelled: Boolean(seq?.cancelled),
      mode: 'sequential_fallback',
      popupBlocked: false,
      fallbackReason: cap.reason,
      zipFilename: seq?.zipFilename ?? '',
      zipBlob: seq?.zipBlob ?? null,
      combinedFilename: seq?.combinedFilename ?? '',
      combinedBlob: seq?.combinedBlob ?? null,
      totalWallSec,
      sumPartWallSec: totalWallSec,
      speedup: 1,
      bottleneck: 'sequential fallback',
      completedParts: seq?.ok ? sortedParts.map((p) => p.part) : [],
      failedParts: [],
      error: seq?.error ?? null,
    };
  }

  const collected = new Map<string, CompletedPartEntry>();
  const activeWorkers = new Map<number, Worker>();

  const cancelPoll = setInterval(() => {
    if (shouldCancel()) {
      for (const w of activeWorkers.values()) {
        try {
          w.postMessage({ type: 'cancel' });
        } catch {
          // ignore
        }
      }
    }
  }, 200);

  const runSinglePartInWorker = (
    partIdx: number,
    workerSlot: number,
    reuseWorker?: Worker
  ): Promise<{ outcome: 'done' | 'error' | 'cancelled'; worker: Worker | null; fatalWorkerInit?: boolean }> => {
    return new Promise((resolve) => {
      const partObj = sortedParts[partIdx];
      const st = states[partIdx];
      st.workerSlot = workerSlot;
      st.status = 'opening';
      emitSnapshot(true, 'parallel');

      let worker: Worker;
      try {
        worker =
          reuseWorker ??
          new Worker(new URL('./renderWorker.ts', import.meta.url), {
            type: 'module',
            name: `msp_render_worker_${workerSlot}`,
          });
      } catch (err) {
        st.status = 'error';
        st.error = err instanceof Error ? err.message : 'Не удалось создать Web Worker.';
        emitSnapshot(true, 'parallel');
        resolve({ outcome: 'error', worker: null, fatalWorkerInit: true });
        return;
      }

      activeWorkers.set(workerSlot, worker);
      let settled = false;

      const finish = (outcome: 'done' | 'error' | 'cancelled', fatalWorkerInit = false) => {
        if (settled) return;
        settled = true;
        worker.removeEventListener('message', onMsg);
        worker.removeEventListener('error', onErr);
        if (outcome === 'error' || outcome === 'cancelled') {
          try {
            worker.terminate();
          } catch {
            // ignore
          }
          activeWorkers.delete(workerSlot);
          resolve({ outcome, worker: null, fatalWorkerInit });
        } else {
          resolve({ outcome, worker });
        }
      };

      const onErr = (ev: ErrorEvent) => {
        st.status = 'error';
        st.error = ev.message || 'Критическая ошибка воркера.';
        emitSnapshot(true, 'parallel');
        finish('error', st.frameIndex === 0);
      };

      const onMsg = async (ev: MessageEvent<WorkerOutboundMessage>) => {
        const msg = ev.data;
        if (!msg || msg.partId !== st.partId) return;

        if (msg.type === 'ready') {
          st.status = 'rendering';
          emitSnapshot(true, 'parallel');
        } else if (msg.type === 'progress') {
          st.status = 'rendering';
          st.frameIndex = msg.frameIndex;
          st.totalFrames = msg.totalFrames;
          st.percent = msg.percent;
          st.encoder = msg.encoder;
          st.wallSec = msg.elapsedWallSec;
          emitSnapshot(true, 'parallel');
        } else if (msg.type === 'done') {
          let blob: Blob | null = null;
          if (msg.opfsFilename) {
            blob = await readBlobFromOpfs(msg.opfsFilename);
            void deleteFileFromOpfs(msg.opfsFilename);
          }
          if (!blob && msg.buffer) {
            blob = new Blob([msg.buffer], { type: msg.mimeType || 'video/webm' });
          }
          if (blob && blob.size > 0) {
            st.status = 'done';
            st.percent = 100;
            st.frameIndex = msg.frameCount;
            st.totalFrames = msg.frameCount;
            st.sizeBytes = blob.size;
            st.filename = msg.filename;
            st.wallSec = msg.renderWallSec;
            st.encoder = msg.encoder;
            st.timings = msg.timings;
            collected.set(st.partId, {
              part: st.part,
              partId: st.partId,
              title: st.title,
              filename: msg.filename,
              blob,
              frameCount: msg.frameCount,
              durationSec: msg.recordedDurationSec,
              renderWallSec: msg.renderWallSec,
              encoder: msg.encoder,
              muxerCodec: msg.muxerCodec,
              rawChunks: msg.rawChunks,
              timings: msg.timings,
            });
            emitSnapshot(true, 'parallel');
            finish('done');
          } else {
            st.status = 'error';
            st.error = 'Пустой файл от Web Worker.';
            emitSnapshot(true, 'parallel');
            finish('error');
          }
        } else if (msg.type === 'error') {
          if (msg.error === 'CANCELLED' || shouldCancel()) {
            st.status = 'error';
            st.error = 'Отменено пользователем.';
            finish('cancelled');
          } else {
            st.status = 'error';
            st.error = msg.error;
            emitSnapshot(true, 'parallel');
            finish('error');
          }
        }
      };

      worker.addEventListener('message', onMsg);
      worker.addEventListener('error', onErr);

      worker.postMessage({
        type: 'render_part',
        partId: st.partId,
        title: st.title,
        partJson: JSON.stringify(partObj),
        quality,
        width: preset.width,
        height: preset.height,
        fps: OFFLINE_FPS,
        bitrate: preset.bitrate,
        workerSlot,
        useOpfs: false, // zero-copy ArrayBuffer transfer avoids extra disk IO for fast bundling
        includeRawChunks: sortedParts.length > 1,
      });
    });
  };

  let nextIdx = 0;
  let fatalInitReason: string | null = null;
  const slotCount = Math.min(concurrency, sortedParts.length);

  const workerLoop = async (slot: number) => {
    let reusable: Worker | undefined;
    while (nextIdx < sortedParts.length && !shouldCancel() && !fatalInitReason) {
      const idx = nextIdx++;
      let res = await runSinglePartInWorker(idx, slot, reusable);
      reusable = res.worker ?? undefined;

      if (res.fatalWorkerInit && collected.size === 0) {
        fatalInitReason = states[idx].error || 'Ошибка инициализации Web Worker / OffscreenCanvas.';
        break;
      }

      // Single automatic retry on transient error
      if (res.outcome === 'error' && !shouldCancel() && !fatalInitReason) {
        states[idx].error = undefined;
        states[idx].percent = 0;
        states[idx].frameIndex = 0;
        res = await runSinglePartInWorker(idx, slot, undefined);
        reusable = res.worker ?? undefined;
      }
    }
    if (reusable) {
      try {
        reusable.terminate();
      } catch {
        // ignore
      }
      activeWorkers.delete(slot);
    }
  };

  await Promise.all(Array.from({ length: slotCount }, (_, i) => workerLoop(i + 1)));
  clearInterval(cancelPoll);
  for (const w of activeWorkers.values()) {
    try {
      w.terminate();
    } catch {
      // ignore
    }
  }
  activeWorkers.clear();

  // If workers couldn't initialize at all, fall back automatically to sequential main-thread render
  if (fatalInitReason && collected.size === 0 && !shouldCancel()) {
    emitSnapshot(true, 'sequential_fallback', fatalInitReason);
    const seq = await runSequentialFallback(sortedParts, quality, archiveBaseName);
    const totalWallSec = (performance.now() - wallStart) / 1000;
    emitSnapshot(false, 'sequential_fallback', fatalInitReason);
    return {
      ok: Boolean(seq?.ok),
      cancelled: Boolean(seq?.cancelled),
      mode: 'sequential_fallback',
      popupBlocked: false,
      fallbackReason: fatalInitReason,
      zipFilename: seq?.zipFilename ?? '',
      zipBlob: seq?.zipBlob ?? null,
      combinedFilename: seq?.combinedFilename ?? '',
      combinedBlob: seq?.combinedBlob ?? null,
      totalWallSec,
      sumPartWallSec: totalWallSec,
      speedup: 1,
      bottleneck: 'sequential fallback',
      completedParts: seq?.ok ? sortedParts.map((p) => p.part) : [],
      failedParts: [],
      error: seq?.error ?? null,
    };
  }

  const totalWallSec = (performance.now() - wallStart) / 1000;
  const entries = Array.from(collected.values()).sort((a, b) => a.part - b.part);
  const failedParts = states
    .filter((s) => s.status === 'error')
    .map((s) => ({ part: s.part, error: s.error || 'Неизвестная ошибка' }));

  if (entries.length === 0) {
    emitSnapshot(false, 'parallel');
    return {
      ok: false,
      cancelled: shouldCancel(),
      mode: 'parallel',
      popupBlocked: false,
      zipFilename: '',
      zipBlob: null,
      combinedFilename: '',
      combinedBlob: null,
      totalWallSec,
      sumPartWallSec: 0,
      speedup: 1,
      bottleneck: '',
      completedParts: [],
      failedParts,
      error: shouldCancel() ? 'Параллельная запись отменена.' : 'Ни один воркер не завершил запись.',
    };
  }

  const bundled = await buildCombinedZipFromPartBlobs(entries, archiveBaseName, quality, 'parallel', totalWallSec);
  emitSnapshot(false, 'parallel');
  return {
    ok: true,
    cancelled: false,
    mode: 'parallel',
    popupBlocked: false,
    zipFilename: bundled.zipFilename,
    zipBlob: bundled.zipBlob,
    combinedFilename: bundled.combinedFilename,
    combinedBlob: bundled.combinedBlob,
    totalWallSec,
    sumPartWallSec: bundled.sumPartWallSec,
    speedup: bundled.speedup,
    bottleneck: bundled.bottleneck,
    completedParts: entries.map((e) => e.part),
    failedParts,
    error: null,
  };
}
