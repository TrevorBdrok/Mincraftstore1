import JSZip from 'jszip';
import { ArrayBufferTarget, Muxer } from 'webm-muxer';

export type VideoQuality = '720p' | '1080p';

export const QUALITY_PRESETS: Record<VideoQuality, { width: number; height: number; bitrate: number; label: string }> = {
  '720p': { width: 1280, height: 720, bitrate: 3_500_000, label: '720p (1280×720, быстрее)' },
  '1080p': { width: 1920, height: 1080, bitrate: 6_000_000, label: '1080p (1920×1080)' },
};

export const OFFLINE_FPS = 30;
export const OFFLINE_DT = 1 / OFFLINE_FPS;
export const OFFLINE_WIDTH = 1920;
export const OFFLINE_HEIGHT = 1080;

export interface OfflineRenderProgress {
  partLabel: string;
  partIndex: number;
  totalParts: number;
  frameIndex: number;
  totalFrames: number;
  overallFramesDone: number;
  overallTotalFrames: number;
  percent: number;
  elapsedWallSec: number;
  etaSec: number;
  encoder: 'webcodecs-vp9' | 'webcodecs-vp8' | 'capture-stream-0';
}

export interface OfflinePartSpec {
  id: string;
  title: string;
  durationSec: number;
  /** Called once before stepping this part (e.g. switch map, load timeline, ensure actors) */
  prepare: () => void | Promise<void>;
  /** Renders exact timeline state at timeSec (fixed dt = 1/30) onto targetCanvas with burned-in subtitles */
  renderFrame: (targetCanvas: HTMLCanvasElement, timeSec: number, dt: number, snap: boolean) => void;
}

export interface OfflinePartReport {
  id: string;
  title: string;
  filename: string;
  plannedDurationSec: number;
  recordedDurationSec: number;
  frameCount: number;
  fps: number;
  sizeBytes: number;
  renderWallSec: number;
  effectiveRenderFps: number;
  encoder: string;
}

export interface OfflineRecordResult {
  ok: boolean;
  cancelled: boolean;
  encoder: string;
  filename: string;
  blob: Blob | null;
  url: string | null;
  sizeBytes: number;
  frameCount: number;
  plannedDurationSec: number;
  recordedDurationSec: number;
  fps: number;
  renderWallSec: number;
  effectiveRenderFps: number;
  error: string | null;
}

export interface OfflineZipResult {
  ok: boolean;
  cancelled: boolean;
  zipFilename: string;
  zipBlob: Blob | null;
  zipUrl: string | null;
  combinedFilename: string;
  combinedBlob: Blob | null;
  combinedDurationSec: number;
  combinedFrames: number;
  parts: OfflinePartReport[];
  encoder: string;
  totalRenderWallSec: number;
  error: string | null;
}

interface ActiveCodecChoice {
  kind: 'webcodecs-vp9' | 'webcodecs-vp8';
  codec: string;
  muxerCodec: 'V_VP9' | 'V_VP8';
}

const yieldToUI = () =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0);
  });

function formatDurationTag(sec: number): string {
  return `${sec.toFixed(2)}s`;
}

export function buildRecordedFilename(baseId: string, durationSec: number, frameCount: number): string {
  return `${baseId}_${formatDurationTag(durationSec)}_${frameCount}f.webm`;
}

async function pickWebCodecsConfig(
  width: number,
  height: number,
  fps: number,
  bitrate = 6_000_000
): Promise<ActiveCodecChoice | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }
  const candidates: ActiveCodecChoice[] = [
    { kind: 'webcodecs-vp9', codec: 'vp09.00.41.08', muxerCodec: 'V_VP9' },
    { kind: 'webcodecs-vp9', codec: 'vp09.00.10.08', muxerCodec: 'V_VP9' },
    { kind: 'webcodecs-vp8', codec: 'vp8', muxerCodec: 'V_VP8' },
  ];
  for (const c of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: c.codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (support.supported) return c;
    } catch {
      // Try next codec
    }
  }
  return null;
}

function createMuxerSession(
  choice: ActiveCodecChoice,
  width: number,
  height: number,
  fps: number,
  bitrate = 6_000_000
) {
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: choice.muxerCodec,
      width,
      height,
      frameRate: fps,
    },
  });

  let encodeError: string | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encodeError = err.message || 'VideoEncoder error';
    },
  });

  encoder.configure({
    codec: choice.codec,
    width,
    height,
    bitrate,
    framerate: fps,
    latencyMode: 'quality',
  });

  return {
    muxer,
    target,
    encoder,
    getError: () => encodeError,
    finalize: async (): Promise<Blob> => {
      await encoder.flush();
      encoder.close();
      muxer.finalize();
      return new Blob([target.buffer], { type: 'video/webm' });
    },
    abort: () => {
      try {
        encoder.close();
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Fallback deterministic frame-by-frame recorder using captureStream(0) + requestFrame().
 */
async function recordSingleWithCaptureStream(
  spec: OfflinePartSpec,
  width: number,
  height: number,
  fps: number,
  bitrate = 6_000_000,
  onProgress?: (p: OfflineRenderProgress) => void,
  shouldCancel?: () => boolean,
  partIndex = 0,
  totalParts = 1,
  overallOffset = 0,
  overallTotal = 0
): Promise<OfflineRecordResult> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    return {
      ok: false,
      cancelled: false,
      encoder: 'capture-stream-0',
      filename: '',
      blob: null,
      url: null,
      sizeBytes: 0,
      frameCount: 0,
      plannedDurationSec: spec.durationSec,
      recordedDurationSec: 0,
      fps,
      renderWallSec: 0,
      effectiveRenderFps: 0,
      error: 'Браузер не поддерживает ни WebCodecs VideoEncoder, ни captureStream(0).',
    };
  }

  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';

  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  const dt = 1 / fps;
  const totalFrames = Math.max(1, Math.round(spec.durationSec * fps));
  const grandTotal = Math.max(overallTotal, totalFrames);
  const wallStart = performance.now();
  let encoded = 0;

  await spec.prepare();
  recorder.start(250);

  for (let i = 0; i < totalFrames; i++) {
    if (shouldCancel?.()) {
      recorder.stop();
      stream.getTracks().forEach((t) => t.stop());
      await stopped;
      return {
        ok: false,
        cancelled: true,
        encoder: 'capture-stream-0',
        filename: '',
        blob: null,
        url: null,
        sizeBytes: 0,
        frameCount: encoded,
        plannedDurationSec: spec.durationSec,
        recordedDurationSec: encoded / fps,
        fps,
        renderWallSec: (performance.now() - wallStart) / 1000,
        effectiveRenderFps: encoded / Math.max(0.01, (performance.now() - wallStart) / 1000),
        error: 'Запись отменена пользователем.',
      };
    }

    const t = i * dt;
    spec.renderFrame(canvas, t, dt, i === 0);
    if (track && typeof track.requestFrame === 'function') {
      track.requestFrame();
    }
    encoded++;

    // Real-time-independent minimal yield so MediaRecorder receives exact distinct frame pulses
    const wallElapsed = (performance.now() - wallStart) / 1000;
    const doneAll = overallOffset + encoded;
    const rate = doneAll / Math.max(0.05, wallElapsed);
    const eta = Math.max(0, (grandTotal - doneAll) / Math.max(0.1, rate));
    onProgress?.({
      partLabel: spec.id,
      partIndex,
      totalParts,
      frameIndex: encoded,
      totalFrames,
      overallFramesDone: doneAll,
      overallTotalFrames: grandTotal,
      percent: Math.min(100, Math.round((doneAll / grandTotal) * 100)),
      elapsedWallSec: wallElapsed,
      etaSec: eta,
      encoder: 'capture-stream-0',
    });

    await new Promise<void>((r) => window.setTimeout(r, 8));
  }

  recorder.stop();
  const blob = await stopped;
  stream.getTracks().forEach((t) => t.stop());
  const renderWallSec = (performance.now() - wallStart) / 1000;
  const recordedDurationSec = encoded / fps;
  const filename = buildRecordedFilename(spec.id, recordedDurationSec, encoded);

  return {
    ok: blob.size > 0,
    cancelled: false,
    encoder: 'capture-stream-0',
    filename,
    blob,
    url: URL.createObjectURL(blob),
    sizeBytes: blob.size,
    frameCount: encoded,
    plannedDurationSec: spec.durationSec,
    recordedDurationSec,
    fps,
    renderWallSec,
    effectiveRenderFps: encoded / Math.max(0.01, renderWallSec),
    error: blob.size === 0 ? 'Пустой видеофайл (0 байт).' : null,
  };
}

/**
 * Records a single part deterministically at fixed dt = 1/30 s, 1920×1080.
 * Prefers WebCodecs VideoEncoder + webm-muxer; falls back to captureStream(0) + requestFrame().
 */
export async function recordPartOffline(
  spec: OfflinePartSpec,
  options?: {
    width?: number;
    height?: number;
    fps?: number;
    bitrate?: number;
    onProgress?: (p: OfflineRenderProgress) => void;
    shouldCancel?: () => boolean;
  }
): Promise<OfflineRecordResult> {
  const width = options?.width ?? OFFLINE_WIDTH;
  const height = options?.height ?? OFFLINE_HEIGHT;
  const fps = options?.fps ?? OFFLINE_FPS;
  const bitrate = options?.bitrate ?? (width <= 1280 ? QUALITY_PRESETS['720p'].bitrate : QUALITY_PRESETS['1080p'].bitrate);
  const dt = 1 / fps;
  const frameDurationUs = Math.round(1_000_000 / fps);
  const totalFrames = Math.max(1, Math.round(spec.durationSec * fps));

  const choice = await pickWebCodecsConfig(width, height, fps, bitrate);
  if (!choice) {
    return recordSingleWithCaptureStream(spec, width, height, fps, bitrate, options?.onProgress, options?.shouldCancel);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  let session: ReturnType<typeof createMuxerSession>;
  try {
    session = createMuxerSession(choice, width, height, fps, bitrate);
  } catch {
    return recordSingleWithCaptureStream(spec, width, height, fps, bitrate, options?.onProgress, options?.shouldCancel);
  }

  const wallStart = performance.now();
  await spec.prepare();

  let encoded = 0;
  for (let i = 0; i < totalFrames; i++) {
    if (options?.shouldCancel?.()) {
      session.abort();
      return {
        ok: false,
        cancelled: true,
        encoder: choice.kind,
        filename: '',
        blob: null,
        url: null,
        sizeBytes: 0,
        frameCount: encoded,
        plannedDurationSec: spec.durationSec,
        recordedDurationSec: encoded / fps,
        fps,
        renderWallSec: (performance.now() - wallStart) / 1000,
        effectiveRenderFps: encoded / Math.max(0.01, (performance.now() - wallStart) / 1000),
        error: 'Запись отменена пользователем.',
      };
    }

    const t = i * dt;
    spec.renderFrame(canvas, t, dt, i === 0);

    const frame = new VideoFrame(canvas, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });
    session.encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();
    encoded++;

    // Keep encoder queue bounded and browser UI responsive
    if (session.encoder.encodeQueueSize > 8) {
      await new Promise<void>((r) => window.setTimeout(r, 4));
    } else if (i % 2 === 0) {
      await yieldToUI();
    }

    const wallElapsed = (performance.now() - wallStart) / 1000;
    const rate = encoded / Math.max(0.05, wallElapsed);
    const eta = Math.max(0, (totalFrames - encoded) / Math.max(0.1, rate));
    options?.onProgress?.({
      partLabel: spec.id,
      partIndex: 0,
      totalParts: 1,
      frameIndex: encoded,
      totalFrames,
      overallFramesDone: encoded,
      overallTotalFrames: totalFrames,
      percent: Math.min(100, Math.round((encoded / totalFrames) * 100)),
      elapsedWallSec: wallElapsed,
      etaSec: eta,
      encoder: choice.kind,
    });

    if (session.getError()) {
      session.abort();
      return recordSingleWithCaptureStream(spec, width, height, fps, bitrate, options?.onProgress, options?.shouldCancel);
    }
  }

  let blob: Blob;
  try {
    blob = await session.finalize();
  } catch (err) {
    return {
      ok: false,
      cancelled: false,
      encoder: choice.kind,
      filename: '',
      blob: null,
      url: null,
      sizeBytes: 0,
      frameCount: encoded,
      plannedDurationSec: spec.durationSec,
      recordedDurationSec: encoded / fps,
      fps,
      renderWallSec: (performance.now() - wallStart) / 1000,
      effectiveRenderFps: encoded / Math.max(0.01, (performance.now() - wallStart) / 1000),
      error: err instanceof Error ? err.message : 'Ошибка финализации WebM.',
    };
  }

  const renderWallSec = (performance.now() - wallStart) / 1000;
  const recordedDurationSec = encoded / fps;
  const filename = buildRecordedFilename(spec.id, recordedDurationSec, encoded);

  return {
    ok: blob.size > 0,
    cancelled: false,
    encoder: choice.kind,
    filename,
    blob,
    url: URL.createObjectURL(blob),
    sizeBytes: blob.size,
    frameCount: encoded,
    plannedDurationSec: spec.durationSec,
    recordedDurationSec,
    fps,
    renderWallSec,
    effectiveRenderFps: encoded / Math.max(0.01, renderWallSec),
    error: blob.size === 0 ? 'Пустой WebM (0 байт).' : null,
  };
}

/**
 * Records multiple parts sequentially into BOTH:
 * 1) One continuous single-file WebM (monotonic timestamps, zero re-encoding)
 * 2) Individual part_NN_Xs_Yf.webm files
 * Packs everything + report.json into a single downloadable ZIP archive.
 */
export async function recordPartsCombinedToZip(
  specs: OfflinePartSpec[],
  archiveBaseName: string,
  options?: {
    width?: number;
    height?: number;
    fps?: number;
    bitrate?: number;
    onProgress?: (p: OfflineRenderProgress) => void;
    shouldCancel?: () => boolean;
  }
): Promise<OfflineZipResult> {
  const width = options?.width ?? OFFLINE_WIDTH;
  const height = options?.height ?? OFFLINE_HEIGHT;
  const fps = options?.fps ?? OFFLINE_FPS;
  const bitrate = options?.bitrate ?? (width <= 1280 ? QUALITY_PRESETS['720p'].bitrate : QUALITY_PRESETS['1080p'].bitrate);
  const dt = 1 / fps;
  const frameDurationUs = Math.round(1_000_000 / fps);

  if (specs.length === 0) {
    return {
      ok: false,
      cancelled: false,
      zipFilename: '',
      zipBlob: null,
      zipUrl: null,
      combinedFilename: '',
      combinedBlob: null,
      combinedDurationSec: 0,
      combinedFrames: 0,
      parts: [],
      encoder: 'none',
      totalRenderWallSec: 0,
      error: 'Нет частей для записи.',
    };
  }

  const totalPlannedFrames = specs.reduce((acc, s) => acc + Math.max(1, Math.round(s.durationSec * fps)), 0);
  const choice = await pickWebCodecsConfig(width, height, fps, bitrate);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const zip = new JSZip();
  const partReports: OfflinePartReport[] = [];
  const globalWallStart = performance.now();
  let globalFrameIndex = 0;

  if (choice) {
    // Dual muxing: one continuous combined muxer + one per-part muxer (single render pass!)
    const combinedSession = createMuxerSession(choice, width, height, fps, bitrate);

    for (let pIdx = 0; pIdx < specs.length; pIdx++) {
      const spec = specs[pIdx];
      const partFrames = Math.max(1, Math.round(spec.durationSec * fps));
      const partSession = createMuxerSession(choice, width, height, fps, bitrate);
      const partWallStart = performance.now();

      await spec.prepare();

      let partEncoded = 0;
      for (let i = 0; i < partFrames; i++) {
        if (options?.shouldCancel?.()) {
          partSession.abort();
          combinedSession.abort();
          return {
            ok: false,
            cancelled: true,
            zipFilename: '',
            zipBlob: null,
            zipUrl: null,
            combinedFilename: '',
            combinedBlob: null,
            combinedDurationSec: globalFrameIndex / fps,
            combinedFrames: globalFrameIndex,
            parts: partReports,
            encoder: choice.kind,
            totalRenderWallSec: (performance.now() - globalWallStart) / 1000,
            error: 'Запись отменена пользователем.',
          };
        }

        const t = i * dt;
        spec.renderFrame(canvas, t, dt, i === 0);

        const isPartKey = i % (fps * 2) === 0;
        const partFrame = new VideoFrame(canvas, {
          timestamp: i * frameDurationUs,
          duration: frameDurationUs,
        });
        partSession.encoder.encode(partFrame, { keyFrame: isPartKey });
        partFrame.close();

        const isGlobalKey = i === 0 || globalFrameIndex % (fps * 2) === 0;
        const globalFrame = new VideoFrame(canvas, {
          timestamp: globalFrameIndex * frameDurationUs,
          duration: frameDurationUs,
        });
        combinedSession.encoder.encode(globalFrame, { keyFrame: isGlobalKey });
        globalFrame.close();

        partEncoded++;
        globalFrameIndex++;

        if (partSession.encoder.encodeQueueSize > 8 || combinedSession.encoder.encodeQueueSize > 8) {
          await new Promise<void>((r) => window.setTimeout(r, 4));
        } else if (i % 2 === 0) {
          await yieldToUI();
        }

        const wallElapsed = (performance.now() - globalWallStart) / 1000;
        const rate = globalFrameIndex / Math.max(0.05, wallElapsed);
        const eta = Math.max(0, (totalPlannedFrames - globalFrameIndex) / Math.max(0.1, rate));
        options?.onProgress?.({
          partLabel: spec.id,
          partIndex: pIdx,
          totalParts: specs.length,
          frameIndex: partEncoded,
          totalFrames: partFrames,
          overallFramesDone: globalFrameIndex,
          overallTotalFrames: totalPlannedFrames,
          percent: Math.min(100, Math.round((globalFrameIndex / totalPlannedFrames) * 100)),
          elapsedWallSec: wallElapsed,
          etaSec: eta,
          encoder: choice.kind,
        });
      }

      const partBlob = await partSession.finalize();
      const partWallSec = (performance.now() - partWallStart) / 1000;
      const partDur = partEncoded / fps;
      const partFilename = buildRecordedFilename(spec.id, partDur, partEncoded);
      zip.file(`parts/${partFilename}`, partBlob);
      partReports.push({
        id: spec.id,
        title: spec.title,
        filename: partFilename,
        plannedDurationSec: spec.durationSec,
        recordedDurationSec: partDur,
        frameCount: partEncoded,
        fps,
        sizeBytes: partBlob.size,
        renderWallSec: partWallSec,
        effectiveRenderFps: partEncoded / Math.max(0.01, partWallSec),
        encoder: choice.kind,
      });
    }

    const combinedBlob = await combinedSession.finalize();
    const combinedDurationSec = globalFrameIndex / fps;
    const combinedFilename = buildRecordedFilename(`${archiveBaseName}_full`, combinedDurationSec, globalFrameIndex);
    zip.file(combinedFilename, combinedBlob);

    const totalRenderWallSec = (performance.now() - globalWallStart) / 1000;
    zip.file(
      'report.json',
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          archive: archiveBaseName,
          resolution: `${width}x${height}`,
          fps,
          dtSec: dt,
          encoder: choice.kind,
          combinedFilename,
          combinedFrames: globalFrameIndex,
          combinedDurationSec,
          totalRenderWallSec,
          parts: partReports,
        },
        null,
        2
      )
    );

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const zipFilename = `${archiveBaseName}_${formatDurationTag(combinedDurationSec)}_${globalFrameIndex}f.zip`;
    return {
      ok: true,
      cancelled: false,
      zipFilename,
      zipBlob,
      zipUrl: URL.createObjectURL(zipBlob),
      combinedFilename,
      combinedBlob,
      combinedDurationSec,
      combinedFrames: globalFrameIndex,
      parts: partReports,
      encoder: choice.kind,
      totalRenderWallSec,
      error: null,
    };
  }

  // Fallback when WebCodecs isn't available: record individual parts with captureStream(0) + bundle them + report.json
  let totalFrames = 0;
  for (let pIdx = 0; pIdx < specs.length; pIdx++) {
    const spec = specs[pIdx];
    const res = await recordSingleWithCaptureStream(
      spec,
      width,
      height,
      fps,
      bitrate,
      options?.onProgress,
      options?.shouldCancel,
      pIdx,
      specs.length,
      totalFrames,
      totalPlannedFrames
    );
    if (res.cancelled) {
      return {
        ok: false,
        cancelled: true,
        zipFilename: '',
        zipBlob: null,
        zipUrl: null,
        combinedFilename: '',
        combinedBlob: null,
        combinedDurationSec: totalFrames / fps,
        combinedFrames: totalFrames,
        parts: partReports,
        encoder: 'capture-stream-0',
        totalRenderWallSec: (performance.now() - globalWallStart) / 1000,
        error: 'Запись отменена пользователем.',
      };
    }
    if (res.ok && res.blob) {
      zip.file(`parts/${res.filename}`, res.blob);
      totalFrames += res.frameCount;
      partReports.push({
        id: spec.id,
        title: spec.title,
        filename: res.filename,
        plannedDurationSec: spec.durationSec,
        recordedDurationSec: res.recordedDurationSec,
        frameCount: res.frameCount,
        fps,
        sizeBytes: res.sizeBytes,
        renderWallSec: res.renderWallSec,
        effectiveRenderFps: res.effectiveRenderFps,
        encoder: 'capture-stream-0',
      });
    }
  }

  const combinedDurationSec = totalFrames / fps;
  const totalRenderWallSec = (performance.now() - globalWallStart) / 1000;
  zip.file(
    'report.json',
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        archive: archiveBaseName,
        resolution: `${width}x${height}`,
        fps,
        dtSec: dt,
        encoder: 'capture-stream-0',
        note: 'WebCodecs недоступен в этом браузере — отдельные части сохранены в parts/.',
        combinedFrames: totalFrames,
        combinedDurationSec,
        totalRenderWallSec,
        parts: partReports,
      },
      null,
      2
    )
  );

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const zipFilename = `${archiveBaseName}_${formatDurationTag(combinedDurationSec)}_${totalFrames}f.zip`;
  return {
    ok: partReports.length > 0,
    cancelled: false,
    zipFilename,
    zipBlob,
    zipUrl: URL.createObjectURL(zipBlob),
    combinedFilename: '',
    combinedBlob: null,
    combinedDurationSec,
    combinedFrames: totalFrames,
    parts: partReports,
    encoder: 'capture-stream-0',
    totalRenderWallSec,
    error: partReports.length === 0 ? 'Не удалось записать ни одной части.' : null,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string): boolean {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 2000);
    return true;
  } catch {
    return false;
  }
}
