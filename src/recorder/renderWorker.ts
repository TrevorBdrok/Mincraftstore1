/// <reference lib="webworker" />
import { ArrayBufferTarget, Muxer } from 'webm-muxer';
import { HeadlessRenderCore, type HeadlessRenderAssets } from './headlessRenderCore';
import type { VideoQuality } from './offlineRecorder';
import { compileScenarioFromJson } from '../scenario-runner/compileScenario';

export interface WorkerEncodedChunkPacket {
  data: ArrayBuffer;
  type: 'key' | 'delta';
  timestamp: number;
  description?: ArrayBuffer;
  codec?: string;
}

export interface RenderWorkerTimingsSummary {
  evalMsAvg: number;
  webglRenderMsAvg: number;
  compositeMsAvg: number;
  encodeMsAvg: number;
  totalFrames: number;
}

export type WorkerInboundMessage =
  | {
      type: 'render_part';
      partId: string;
      title: string;
      partJson: string;
      quality: VideoQuality;
      width: number;
      height: number;
      fps: number;
      bitrate: number;
      workerSlot: number;
      useOpfs: boolean;
      includeRawChunks: boolean;
    }
  | { type: 'cancel' };

export type WorkerOutboundMessage =
  | { type: 'ready'; partId: string; workerSlot: number }
  | {
      type: 'progress';
      partId: string;
      workerSlot: number;
      frameIndex: number;
      totalFrames: number;
      percent: number;
      encoder: string;
      elapsedWallSec: number;
    }
  | {
      type: 'done';
      partId: string;
      workerSlot: number;
      filename: string;
      mimeType: string;
      sizeBytes: number;
      frameCount: number;
      recordedDurationSec: number;
      renderWallSec: number;
      encoder: string;
      muxerCodec: 'V_VP9' | 'V_VP8';
      opfsFilename?: string;
      buffer?: ArrayBuffer;
      rawChunks?: WorkerEncodedChunkPacket[];
      timings: RenderWorkerTimingsSummary;
    }
  | {
      type: 'error';
      partId: string;
      workerSlot: number;
      error: string;
    };

let cancelled = false;
let cachedAssetsPromise: Promise<HeadlessRenderAssets> | null = null;

async function getAssets(): Promise<HeadlessRenderAssets> {
  if (!cachedAssetsPromise) {
    cachedAssetsPromise = HeadlessRenderCore.loadSharedAssets();
  }
  return cachedAssetsPromise;
}

async function pickWorkerCodec(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<{ kind: 'webcodecs-vp9' | 'webcodecs-vp8'; codec: string; muxerCodec: 'V_VP9' | 'V_VP8' } | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const candidates: Array<{ kind: 'webcodecs-vp9' | 'webcodecs-vp8'; codec: string; muxerCodec: 'V_VP9' | 'V_VP8' }> = [
    { kind: 'webcodecs-vp9', codec: 'vp09.00.41.08', muxerCodec: 'V_VP9' },
    { kind: 'webcodecs-vp9', codec: 'vp09.00.10.08', muxerCodec: 'V_VP9' },
    { kind: 'webcodecs-vp8', codec: 'vp8', muxerCodec: 'V_VP8' },
  ];
  for (const c of candidates) {
    try {
      const sup = await VideoEncoder.isConfigSupported({
        codec: c.codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (sup.supported) return c;
    } catch {
      // try next
    }
  }
  return null;
}

async function writeToOpfs(filename: string, data: ArrayBuffer): Promise<string | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const fh = await root.getFileHandle(filename, { create: true });
    const writable = await fh.createWritable();
    await writable.write(data);
    await writable.close();
    return filename;
  } catch {
    return null;
  }
}

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

function post(msg: WorkerOutboundMessage, transfer: Transferable[] = []): void {
  workerScope.postMessage(msg, transfer);
}

workerScope.onmessage = async (ev: MessageEvent<WorkerInboundMessage>) => {
  const msg = ev.data;
  if (!msg) return;

  if (msg.type === 'cancel') {
    cancelled = true;
    return;
  }

  if (msg.type !== 'render_part') return;
  cancelled = false;

  const {
    partId,
    partJson,
    width,
    height,
    fps,
    bitrate,
    workerSlot,
    useOpfs,
    includeRawChunks,
  } = msg;

  let core: HeadlessRenderCore | null = null;
  let encoder: VideoEncoder | null = null;

  try {
    if (typeof OffscreenCanvas === 'undefined') {
      throw new Error('OffscreenCanvas недоступен в этом браузере.');
    }

    const codecChoice = await pickWorkerCodec(width, height, fps, bitrate);
    if (!codecChoice) {
      throw new Error('WebCodecs VideoEncoder не поддерживается в воркере.');
    }

    post({ type: 'ready', partId, workerSlot });

    const assets = await getAssets();
    const timeline = compileScenarioFromJson(partJson);
    const dt = 1 / fps;
    const frameDurationUs = Math.round(1_000_000 / fps);
    const totalFrames = Math.max(1, Math.round((timeline.duration || 30) * fps));

    core = new HeadlessRenderCore(width, height, timeline, assets);

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: codecChoice.muxerCodec,
        width,
        height,
        frameRate: fps,
      },
    });

    const rawChunks: WorkerEncodedChunkPacket[] = [];
    let encodeError: string | null = null;

    encoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
        if (includeRawChunks) {
          const buf = new ArrayBuffer(chunk.byteLength);
          chunk.copyTo(buf);
          let descBuf: ArrayBuffer | undefined;
          const desc = meta?.decoderConfig?.description;
          if (desc) {
            const view = ArrayBuffer.isView(desc)
              ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength)
              : new Uint8Array(desc);
            descBuf = view.slice().buffer;
          }
          rawChunks.push({
            data: buf,
            type: chunk.type,
            timestamp: chunk.timestamp,
            description: descBuf,
            codec: meta?.decoderConfig?.codec,
          });
        }
      },
      error: (err) => {
        encodeError = err.message || 'VideoEncoder error in worker';
      },
    });

    encoder.configure({
      codec: codecChoice.codec,
      width,
      height,
      bitrate,
      framerate: fps,
      latencyMode: 'quality',
    });

    const wallStart = performance.now();
    let evalSum = 0;
    let renderSum = 0;
    let compSum = 0;
    let encodeSum = 0;
    let lastProgressAt = 0;
    let encodedCount = 0;

    for (let i = 0; i < totalFrames; i++) {
      if (cancelled) {
        throw new Error('CANCELLED');
      }
      if (encodeError) {
        throw new Error(encodeError);
      }

      const t = i * dt;
      const ft = core.renderFrame(t, dt, i === 0);
      evalSum += ft.evalMs;
      renderSum += ft.webglRenderMs;
      compSum += ft.compositeMs;

      const encStart = performance.now();
      const frame = new VideoFrame(core.outputCanvas as unknown as CanvasImageSource, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      encodeSum += performance.now() - encStart;
      encodedCount++;

      // Backpressure guard
      if (encoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 2));
      }

      const now = performance.now();
      if (now - lastProgressAt > 120 || i === totalFrames - 1) {
        lastProgressAt = now;
        post({
          type: 'progress',
          partId,
          workerSlot,
          frameIndex: encodedCount,
          totalFrames,
          percent: Math.min(99, Math.round((encodedCount / totalFrames) * 100)),
          encoder: codecChoice.kind,
          elapsedWallSec: (now - wallStart) / 1000,
        });
      }
    }

    await encoder.flush();
    encoder.close();
    encoder = null;
    muxer.finalize();

    const finalBuffer = target.buffer;
    const renderWallSec = (performance.now() - wallStart) / 1000;
    const recordedDurationSec = encodedCount / fps;
    const filename = `${partId}_${recordedDurationSec.toFixed(2)}s_${encodedCount}f.webm`;

    let opfsFilename: string | undefined;
    const transferList: Transferable[] = [];
    if (useOpfs) {
      const saved = await writeToOpfs(`msp_${workerSlot}_${filename}`, finalBuffer);
      if (saved) opfsFilename = saved;
    }

    if (!opfsFilename) {
      transferList.push(finalBuffer);
    }

    if (includeRawChunks) {
      for (const ch of rawChunks) {
        transferList.push(ch.data);
        if (ch.description) transferList.push(ch.description);
      }
    }

    const timings: RenderWorkerTimingsSummary = {
      evalMsAvg: Number((evalSum / Math.max(1, encodedCount)).toFixed(2)),
      webglRenderMsAvg: Number((renderSum / Math.max(1, encodedCount)).toFixed(2)),
      compositeMsAvg: Number((compSum / Math.max(1, encodedCount)).toFixed(2)),
      encodeMsAvg: Number((encodeSum / Math.max(1, encodedCount)).toFixed(2)),
      totalFrames: encodedCount,
    };

    post(
      {
        type: 'done',
        partId,
        workerSlot,
        filename,
        mimeType: 'video/webm',
        sizeBytes: finalBuffer.byteLength,
        frameCount: encodedCount,
        recordedDurationSec,
        renderWallSec,
        encoder: codecChoice.kind,
        muxerCodec: codecChoice.muxerCodec,
        opfsFilename,
        buffer: opfsFilename ? undefined : finalBuffer,
        rawChunks: includeRawChunks ? rawChunks : undefined,
        timings,
      },
      transferList
    );
  } catch (err) {
    post({
      type: 'error',
      partId,
      workerSlot,
      error: err instanceof Error ? err.message : 'Ошибка Web Worker рендера.',
    });
  } finally {
    try {
      encoder?.close();
    } catch {
      // ignore
    }
    core?.dispose();
  }
};
