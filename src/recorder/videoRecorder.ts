import type { TimelineSubtitle } from '../scenario-runner/types';
import type { AnyCtx2D } from '../utils/canvasCompat';

export interface VideoRecorderOptions {
  /** Source WebGL canvas to composite onto fixed 1920x1080 output frame */
  sourceCanvas: HTMLCanvasElement;
  fps?: number;
  width?: number;
  height?: number;
  /** Optional external audio track (e.g. future TTS/voiceover MediaStreamAudioDestinationNode) */
  externalAudioStream?: MediaStream | null;
  filenamePrefix?: string;
}

export interface RecordedVideoInfo {
  url: string;
  filename: string;
  sizeBytes: number;
  durationSec: number;
  mimeType: string;
  blob: Blob;
}

export interface RecordedVideoResult {
  ok: boolean;
  downloaded: boolean;
  video: RecordedVideoInfo | null;
  error: string | null;
}

export interface VideoRecorderController {
  isSupported: boolean;
  isRecording: () => boolean;
  getElapsedSec: () => number;
  /** Draws one composited frame (3D + blink fade + burned-in subtitles) onto the 1920x1080 recording canvas */
  compositeFrame: (subtitle: TimelineSubtitle | null, blinkAlpha?: number) => void;
  start: () => { ok: boolean; error?: string };
  stopAndDownload: () => Promise<RecordedVideoResult>;
  getLastRecording: () => RecordedVideoInfo | null;
  clearLastRecording: () => void;
  /** Placeholder audio destination node for future voiceover wiring */
  getAudioInputNode: () => MediaStreamAudioDestinationNode | null;
  dispose: () => void;
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function'
  );
}

function pickSupportedMimeType(hasAudio: boolean): string {
  const candidates = hasAudio
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ]
    : [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4;codecs=avc1',
        'video/mp4',
      ];
  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) {
          return mime;
        }
      } catch {
        // Ignore unsupported mime check errors
      }
    }
  }
  return '';
}

function getFileExtension(mimeType: string): string {
  return mimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
}

export function triggerVideoDownload(video: RecordedVideoInfo): boolean {
  try {
    const a = document.createElement('a');
    a.href = video.url;
    a.download = video.filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 150);
    return true;
  } catch {
    return false;
  }
}

function createMediaRecorderWithFallback(
  stream: MediaStream,
  preferredMime: string
): MediaRecorder {
  const attempts: Array<MediaRecorderOptions | undefined> = [];
  if (preferredMime) {
    attempts.push({ mimeType: preferredMime, videoBitsPerSecond: 6_000_000 });
    attempts.push({ mimeType: preferredMime });
  }
  attempts.push({ videoBitsPerSecond: 4_000_000 });
  attempts.push(undefined);

  let lastErr: unknown = null;
  for (const opts of attempts) {
    try {
      return opts ? new MediaRecorder(stream, opts) : new MediaRecorder(stream);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('MediaRecorder init failed');
}

function wrapSubtitleLines(
  ctx: AnyCtx2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Draws crisp subtitles straight onto a 2D canvas context so they are burned into both live view and recorded video.
 */
export function drawSubtitlesOnCanvas(
  ctx: AnyCtx2D,
  width: number,
  height: number,
  subtitle: TimelineSubtitle | null
): void {
  if (!subtitle || !subtitle.text.trim()) return;

  const fontSize = Math.round(height * 0.035); // Compact crisp size on 1080p (~38px)
  const lineHeight = Math.round(fontSize * 1.24);
  const maxTextWidth = width * 0.86;
  const prefix = !subtitle.narrator && subtitle.speaker ? `${subtitle.speaker}: ` : '';

  ctx.save();
  ctx.font = `${subtitle.narrator ? 'italic ' : '600 '}${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const fullText = prefix + subtitle.text.trim();
  const lines = wrapSubtitleLines(ctx, fullText, maxTextWidth);

  const longest = lines.reduce((acc, l) => Math.max(acc, ctx.measureText(l).width), 0);
  const padX = Math.round(fontSize * 0.8);
  const padY = Math.round(fontSize * 0.36);
  const boxW = Math.min(width * 0.92, longest + padX * 2);
  const boxH = lines.length * lineHeight + padY * 2;
  const boxX = (width - boxW) / 2;
  const boxY = height - Math.round(height * 0.025) - boxH;

  // Solid dark backing box
  ctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = Math.max(1, Math.round(height * 0.002));
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  // Render lines
  lines.forEach((line, i) => {
    const cy = boxY + padY + lineHeight * (i + 0.5);
    if (i === 0 && prefix && line.startsWith(prefix)) {
      const rest = line.slice(prefix.length);
      const totalW = ctx.measureText(line).width;
      const prefixW = ctx.measureText(prefix).width;
      const startX = width / 2 - totalW / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(prefix, startX, cy);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(rest, startX + prefixW, cy);
      ctx.textAlign = 'center';
    } else {
      ctx.fillStyle = subtitle.narrator ? '#f5f3ee' : '#ffffff';
      ctx.fillText(line, width / 2, cy);
    }
  });

  ctx.restore();
}

/**
 * Full 1920x1080 30fps video recorder with burned-in subtitles, safe codec fallback,
 * and persistent object URL so users can always download or preview the finished video.
 */
export function createVideoRecorder(options: VideoRecorderOptions): VideoRecorderController {
  const width = options.width ?? 1920;
  const height = options.height ?? 1080;
  const fps = options.fps ?? 30;
  const prefix = options.filenamePrefix ?? 'minecraft-story';

  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const compCtx = compCanvas.getContext('2d')!;

  let recorder: MediaRecorder | null = null;
  let chunks: BlobPart[] = [];
  let recording = false;
  let startedAt = 0;
  let recorderError: string | null = null;
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  let activeStream: MediaStream | null = null;
  let canvasVideoTrack: (MediaStreamTrack & { requestFrame?: () => void }) | null = null;
  let lastVideo: RecordedVideoInfo | null = null;

  const ensureAudioSlot = (): MediaStreamAudioDestinationNode | null => {
    if (audioDest) return audioDest;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
      audioDest = audioCtx.createMediaStreamDestination();
      return audioDest;
    } catch {
      return null;
    }
  };

  const clearLastRecording = () => {
    if (lastVideo) {
      URL.revokeObjectURL(lastVideo.url);
      lastVideo = null;
    }
  };

  const compositeFrame = (subtitle: TimelineSubtitle | null, blinkAlpha = 0) => {
    compCtx.fillStyle = '#050608';
    compCtx.fillRect(0, 0, width, height);

    // Draw WebGL frame scaled cleanly onto 1920x1080 (preserve aspect crop/cover 16:9)
    const src = options.sourceCanvas;
    if (src.width > 0 && src.height > 0) {
      const srcAspect = src.width / src.height;
      const dstAspect = width / height;
      let dw = width;
      let dh = height;
      let dx = 0;
      let dy = 0;
      if (srcAspect > dstAspect) {
        dh = height;
        dw = height * srcAspect;
        dx = (width - dw) / 2;
      } else {
        dw = width;
        dh = width / srcAspect;
        dy = (height - dh) / 2;
      }
      compCtx.drawImage(src, dx, dy, dw, dh);
    }

    // Optional 2-3 frame fade blink on instant sit/stand
    if (blinkAlpha > 0.01) {
      compCtx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.95, blinkAlpha)})`;
      compCtx.fillRect(0, 0, width, height);
    }

    // Draw subtitles directly into the recorded frame
    drawSubtitlesOnCanvas(compCtx, width, height, subtitle);

    // Explicitly flush the new canvas frame when supported (important for low-FPS/software GL)
    if (recording && canvasVideoTrack && typeof canvasVideoTrack.requestFrame === 'function') {
      try {
        canvasVideoTrack.requestFrame();
      } catch {
        // Ignore requestFrame errors
      }
    }
  };

  const start = (): { ok: boolean; error?: string } => {
    if (!isMediaRecorderSupported()) {
      return { ok: false, error: 'Браузер не поддерживает MediaRecorder / captureStream.' };
    }
    if (recording) return { ok: false, error: 'Запись уже идёт.' };

    chunks = [];
    recorderError = null;
    clearLastRecording();

    let canvasStream: MediaStream;
    try {
      canvasStream = compCanvas.captureStream(fps);
    } catch (err) {
      return {
        ok: false,
        error: `Не удалось захватить холст: ${err instanceof Error ? err.message : 'ошибка'}.`,
      };
    }

    const videoTracks = canvasStream.getVideoTracks();
    canvasVideoTrack = (videoTracks[0] as MediaStreamTrack & { requestFrame?: () => void }) ?? null;
    const tracks: MediaStreamTrack[] = [...videoTracks];

    // Attach audio ONLY when a real external audio stream with active tracks is provided.
    // Adding an empty/suspended AudioContext track breaks WebM/Opus encoding in Chromium.
    const externalAudioTracks =
      options.externalAudioStream?.getAudioTracks().filter((t) => t.readyState === 'live') ?? [];
    const hasAudio = externalAudioTracks.length > 0;
    if (hasAudio) {
      tracks.push(...externalAudioTracks);
    }

    activeStream = new MediaStream(tracks);
    const preferredMime = pickSupportedMimeType(hasAudio);

    try {
      recorder = createMediaRecorderWithFallback(activeStream, preferredMime);
    } catch (err) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
      canvasVideoTrack = null;
      return {
        ok: false,
        error: `Не удалось запустить запись: ${err instanceof Error ? err.message : 'неподдерживаемый кодек'}.`,
      };
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    recorder.onerror = (ev) => {
      const msg = (ev as Event & { error?: DOMException }).error?.message;
      recorderError = msg || 'Ошибка кодирования видео.';
    };

    try {
      startedAt = performance.now();
      recording = true;
      recorder.start(250);
      return { ok: true };
    } catch (err) {
      recording = false;
      recorder = null;
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
      canvasVideoTrack = null;
      return {
        ok: false,
        error: `Ошибка старта записи: ${err instanceof Error ? err.message : 'ошибка'}.`,
      };
    }
  };

  const stopAndDownload = async (): Promise<RecordedVideoResult> => {
    if (!recorder || !recording) {
      return {
        ok: false,
        downloaded: false,
        video: null,
        error: 'Нет активной записи.',
      };
    }

    recording = false;
    const durationSec = Math.max(0, (performance.now() - startedAt) / 1000);
    const currentRec = recorder;
    recorder = null;

    const effectiveMime = currentRec.mimeType || 'video/webm';

    const blob = await new Promise<Blob>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve(new Blob(chunks, { type: effectiveMime }));
      };

      const timeoutId = window.setTimeout(finish, 2500);
      currentRec.onstop = () => {
        window.clearTimeout(timeoutId);
        finish();
      };

      try {
        if (currentRec.state === 'recording') {
          try {
            currentRec.requestData();
          } catch {
            // Optional flush
          }
          currentRec.stop();
        } else {
          window.clearTimeout(timeoutId);
          finish();
        }
      } catch {
        window.clearTimeout(timeoutId);
        finish();
      }
    });

    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
    }
    canvasVideoTrack = null;
    chunks = [];

    if (blob.size === 0) {
      return {
        ok: false,
        downloaded: false,
        video: null,
        error: recorderError || 'Запись получилась пустой (0 байт). Попробуйте снова или обновите браузер.',
      };
    }

    const ext = getFileExtension(blob.type || effectiveMime);
    const video: RecordedVideoInfo = {
      url: URL.createObjectURL(blob),
      filename: `${prefix}-${Date.now()}.${ext}`,
      sizeBytes: blob.size,
      durationSec,
      mimeType: blob.type || effectiveMime,
      blob,
    };

    lastVideo = video;
    const downloaded = triggerVideoDownload(video);

    return {
      ok: true,
      downloaded,
      video,
      error: null,
    };
  };

  return {
    isSupported: isMediaRecorderSupported(),
    isRecording: () => recording,
    getElapsedSec: () => (recording ? Math.max(0, (performance.now() - startedAt) / 1000) : 0),
    compositeFrame,
    start,
    stopAndDownload,
    getLastRecording: () => lastVideo,
    clearLastRecording,
    getAudioInputNode: () => ensureAudioSlot(),
    dispose: () => {
      if (activeStream) {
        activeStream.getTracks().forEach((t) => t.stop());
        activeStream = null;
      }
      canvasVideoTrack = null;
      clearLastRecording();
      if (audioCtx) {
        void audioCtx.close();
        audioCtx = null;
      }
    },
  };
}
