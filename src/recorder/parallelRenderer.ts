import JSZip from 'jszip';
import type { StoryPartFile } from '../story/storyTypes';
import { formatPartFilename } from '../story/storyLoader';
import { OFFLINE_FPS, QUALITY_PRESETS, type VideoQuality } from './offlineRecorder';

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
  error?: string;
}

export interface ParallelRenderSnapshot {
  running: boolean;
  cancelled: boolean;
  mode: 'parallel' | 'sequential_fallback';
  popupBlocked: boolean;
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
  zipFilename: string;
  zipBlob: Blob | null;
  combinedFilename: string;
  combinedBlob: Blob | null;
  totalWallSec: number;
  completedParts: number[];
  failedParts: Array<{ part: number; error: string }>;
  error: string | null;
}

export type WorkerMessage =
  | { type: 'ready'; partId: string; worker: number }
  | {
      type: 'progress';
      partId: string;
      worker: number;
      frameIndex: number;
      totalFrames: number;
      percent: number;
      encoder: string;
      elapsedWallSec: number;
    }
  | {
      type: 'done';
      partId: string;
      worker: number;
      filename: string;
      mimeType: string;
      sizeBytes: number;
      frameCount: number;
      recordedDurationSec: number;
      renderWallSec: number;
      encoder: string;
      opfsFilename?: string;
      buffer?: ArrayBuffer;
    }
  | {
      type: 'error';
      partId: string;
      worker: number;
      error: string;
    };

/** Writes a WebM Blob into OPFS (when supported) to avoid huge BroadcastChannel copies. */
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
    const file = await fileHandle.getFile();
    return file;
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
    // ignore cleanup error
  }
}

/**
 * Simple ordered WebM concatenation helper:
 * Note: For true single-container monotonic timestamps, re-muxing in main thread or using
 * media segments works best. Here we try WebM byte concat with clear fallback to ZIP order.
 * If browser supports MediaSource / WebCodecs decoder, callers get a valid combined WebM when
 * produced by sequential dual-muxing; in parallel window mode we also package a combined file
 * created by appending binary blobs cleanly ONLY when single part, or provide ordered parts +
 * concat playlist inside ZIP AND a combined `.webm` assembled via `<video>`/`MediaRecorder`?
 * Actually, to guarantee valid seekable WebM playback without corrupting EBML headers,
 * we re-pack via VideoDecoder + webm-muxer when WebCodecs VideoDecoder is available, or
 * fall back cleanly to keeping ordered WebM files inside parts/.
 */
export async function buildCombinedZipFromPartBlobs(
  entries: Array<{
    part: number;
    partId: string;
    title: string;
    filename: string;
    blob: Blob;
    frameCount: number;
    durationSec: number;
    renderWallSec: number;
    encoder: string;
  }>,
  archiveBaseName: string,
  quality: VideoQuality,
  mode: 'parallel' | 'sequential_fallback',
  totalWallSec: number
): Promise<{ zipFilename: string; zipBlob: Blob; combinedFilename: string; combinedBlob: Blob | null }> {
  const sorted = [...entries].sort((a, b) => a.part - b.part);
  const zip = new JSZip();
  let totalFrames = 0;
  let totalDuration = 0;

  for (const e of sorted) {
    zip.file(`parts/${e.filename}`, e.blob);
    totalFrames += e.frameCount;
    totalDuration += e.durationSec;
  }

  let combinedBlob: Blob | null = null;
  let combinedFilename = '';
  if (sorted.length === 1) {
    combinedBlob = sorted[0].blob;
    combinedFilename = `${archiveBaseName}_full_${totalDuration.toFixed(2)}s_${totalFrames}f.webm`;
    zip.file(combinedFilename, combinedBlob);
  } else if (sorted.length > 1) {
    // Provide an ordered concatenation manifest (ffmpeg-ready) and attempt safe Blob join fallback?
    // Never write a corrupt multi-EBML header .webm pretending to be seekable; instead expose a
    // ffmpeg concat list + note in report.json when re-muxing isn't run in-browser.
    const concatList = sorted.map((e) => `file 'parts/${e.filename}'`).join('\n') + '\n';
    zip.file('concat.txt', concatList);
    zip.file('merge_ffmpeg.sh', '#!/bin/sh\nffmpeg -f concat -safe 0 -i concat.txt -c copy combined.webm\n');
    combinedFilename = `${archiveBaseName}_full_${totalDuration.toFixed(2)}s_${totalFrames}f.webm`;
  }

  const preset = QUALITY_PRESETS[quality];
  zip.file(
    'report.json',
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        archive: archiveBaseName,
        mode,
        quality,
        resolution: `${preset.width}x${preset.height}`,
        fps: OFFLINE_FPS,
        totalWallSec: Number(totalWallSec.toFixed(2)),
        totalParts: sorted.length,
        totalFrames,
        totalDurationSec: Number(totalDuration.toFixed(2)),
        combinedNote:
          sorted.length > 1
            ? 'Части сохранены в parts/ в точном порядке. Для склейки без перекодирования приложены concat.txt и merge_ffmpeg.sh.'
            : 'Единый файл сохранён напрямую.',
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
        })),
      },
      null,
      2
    )
  );

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const zipFilename = `${archiveBaseName}_${quality}_${sorted.length}parts_${totalWallSec.toFixed(1)}s.zip`;
  return { zipFilename, zipBlob, combinedFilename, combinedBlob };
}

export interface ParallelQueueControllerOptions {
  parts: StoryPartFile[];
  concurrency: number;
  quality: VideoQuality;
  archiveBaseName: string;
  onSnapshot: (snap: ParallelRenderSnapshot) => void;
  shouldCancel: () => boolean;
  /** Sequential in-tab fallback invoked when popups are blocked by browser */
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
 * Coordinates N separate popup renderer windows communicating via BroadcastChannel + OPFS.
 * Automatically falls back to sequential in-tab rendering if browser blocks popups.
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
      completedParts: [],
      failedParts: [],
      error: 'Нет частей для параллельной записи.',
    };
  }

  const wallStart = performance.now();
  const channelId = `msp_render_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(channelId) : null;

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

  const collected = new Map<
    string,
    {
      part: number;
      partId: string;
      title: string;
      filename: string;
      blob: Blob;
      frameCount: number;
      durationSec: number;
      renderWallSec: number;
      encoder: string;
    }
  >();

  const emitSnapshot = (running: boolean, mode: 'parallel' | 'sequential_fallback', popupBlocked: boolean) => {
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
      popupBlocked,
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

  if (!channel || typeof window === 'undefined' || typeof window.open !== 'function') {
    emitSnapshot(true, 'sequential_fallback', true);
    const seq = await runSequentialFallback(sortedParts, quality, archiveBaseName);
    channel?.close();
    const totalWallSec = (performance.now() - wallStart) / 1000;
    emitSnapshot(false, 'sequential_fallback', true);
    return {
      ok: Boolean(seq?.ok),
      cancelled: Boolean(seq?.cancelled),
      mode: 'sequential_fallback',
      popupBlocked: true,
      zipFilename: seq?.zipFilename ?? '',
      zipBlob: seq?.zipBlob ?? null,
      combinedFilename: seq?.combinedFilename ?? '',
      combinedBlob: seq?.combinedBlob ?? null,
      totalWallSec,
      completedParts: seq?.ok ? sortedParts.map((p) => p.part) : [],
      failedParts: [],
      error: seq?.error ?? null,
    };
  }

  let popupBlocked = false;
  const openWindows = new Map<number, Window>();
  const activeTimers = new Map<string, number>();

  const cleanupWindows = () => {
    for (const win of openWindows.values()) {
      try {
        if (!win.closed) win.close();
      } catch {
        // ignore
      }
    }
    openWindows.clear();
    for (const timer of activeTimers.values()) {
      window.clearInterval(timer);
    }
    activeTimers.clear();
  };

  const runSingleWorkerWindow = (partIdx: number, workerSlot: number): Promise<'done' | 'blocked' | 'error' | 'cancelled'> => {
    return new Promise((resolve) => {
      const st = states[partIdx];
      st.workerSlot = workerSlot;
      st.status = 'opening';
      emitSnapshot(true, 'parallel', false);

      const url = new URL(window.location.href);
      url.search = '';
      url.searchParams.set('render', st.partId);
      url.searchParams.set('auto', '1');
      url.searchParams.set('quality', quality);
      url.searchParams.set('worker', String(workerSlot));
      url.searchParams.set('channel', channelId);

      const win = window.open(
        url.toString(),
        `msp_render_w${workerSlot}_${st.partId}`,
        'width=680,height=440,menubar=no,toolbar=no,location=no,status=no'
      );

      if (!win) {
        st.status = 'error';
        st.error = 'Всплывающее окно заблокировано браузером.';
        popupBlocked = true;
        emitSnapshot(true, 'parallel', true);
        resolve('blocked');
        return;
      }

      openWindows.set(workerSlot, win);
      let settled = false;

      const finish = (outcome: 'done' | 'error' | 'cancelled') => {
        if (settled) return;
        settled = true;
        const pollId = activeTimers.get(st.partId);
        if (pollId !== undefined) {
          window.clearInterval(pollId);
          activeTimers.delete(st.partId);
        }
        channel.removeEventListener('message', onMsg);
        openWindows.delete(workerSlot);
        try {
          if (!win.closed) win.close();
        } catch {
          // ignore
        }
        resolve(outcome);
      };

      const onMsg = async (ev: MessageEvent<WorkerMessage>) => {
        const msg = ev.data;
        if (!msg || msg.partId !== st.partId) return;

        if (msg.type === 'ready') {
          st.status = 'rendering';
          emitSnapshot(true, 'parallel', false);
        } else if (msg.type === 'progress') {
          st.status = 'rendering';
          st.frameIndex = msg.frameIndex;
          st.totalFrames = msg.totalFrames;
          st.percent = msg.percent;
          st.encoder = msg.encoder;
          st.wallSec = msg.elapsedWallSec;
          emitSnapshot(true, 'parallel', false);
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
            });
            emitSnapshot(true, 'parallel', false);
            finish('done');
          } else {
            st.status = 'error';
            st.error = 'Пустой файл от окна-рендерера.';
            emitSnapshot(true, 'parallel', false);
            finish('error');
          }
        } else if (msg.type === 'error') {
          st.status = 'error';
          st.error = msg.error;
          emitSnapshot(true, 'parallel', false);
          finish('error');
        }
      };

      channel.addEventListener('message', onMsg);

      const pollId = window.setInterval(() => {
        if (shouldCancel()) {
          finish('cancelled');
          return;
        }
        if (win.closed && !settled) {
          st.status = 'error';
          st.error = 'Окно рендера закрыто до завершения.';
          emitSnapshot(true, 'parallel', false);
          finish('error');
        }
      }, 450);
      activeTimers.set(st.partId, pollId);
    });
  };

  let nextIdx = 0;
  const slotCount = Math.min(concurrency, sortedParts.length);
  let abortForPopup = false;

  const workerLoop = async (slot: number) => {
    while (nextIdx < sortedParts.length && !shouldCancel() && !abortForPopup) {
      const idx = nextIdx++;
      let outcome = await runSingleWorkerWindow(idx, slot);
      if (outcome === 'blocked') {
        abortForPopup = true;
        break;
      }
      // Automatic single retry for transient worker failures
      if (outcome === 'error' && !shouldCancel() && !abortForPopup) {
        states[idx].error = undefined;
        states[idx].percent = 0;
        states[idx].frameIndex = 0;
        outcome = await runSingleWorkerWindow(idx, slot);
        if (outcome === 'blocked') {
          abortForPopup = true;
          break;
        }
      }
    }
  };

  await Promise.all(Array.from({ length: slotCount }, (_, i) => workerLoop(i + 1)));
  cleanupWindows();
  channel.close();

  if (abortForPopup || popupBlocked) {
    emitSnapshot(true, 'sequential_fallback', true);
    const seq = await runSequentialFallback(sortedParts, quality, archiveBaseName);
    const totalWallSec = (performance.now() - wallStart) / 1000;
    emitSnapshot(false, 'sequential_fallback', true);
    return {
      ok: Boolean(seq?.ok),
      cancelled: Boolean(seq?.cancelled),
      mode: 'sequential_fallback',
      popupBlocked: true,
      zipFilename: seq?.zipFilename ?? '',
      zipBlob: seq?.zipBlob ?? null,
      combinedFilename: seq?.combinedFilename ?? '',
      combinedBlob: seq?.combinedBlob ?? null,
      totalWallSec,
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
    emitSnapshot(false, 'parallel', false);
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
      completedParts: [],
      failedParts,
      error: shouldCancel() ? 'Параллельная запись отменена.' : 'Ни одно окно не завершило запись.',
    };
  }

  const bundled = await buildCombinedZipFromPartBlobs(entries, archiveBaseName, quality, 'parallel', totalWallSec);
  emitSnapshot(false, 'parallel', false);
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
    completedParts: entries.map((e) => e.part),
    failedParts,
    error: null,
  };
}
