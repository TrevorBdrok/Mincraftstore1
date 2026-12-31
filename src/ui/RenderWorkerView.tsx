import { useEffect, useRef, useState } from 'react';
import { StoryPlayerEngine } from '../engine/StoryPlayerEngine';
import type { VideoQuality } from '../recorder/offlineRecorder';
import { saveBlobToOpfs, type WorkerMessage } from '../recorder/parallelRenderer';
import { compileScenarioFromJson } from '../scenario-runner/compileScenario';
import { DEFAULT_STORY_ID, loadStoryPart } from '../story/storyLoader';

interface RenderWorkerViewProps {
  partId: string;
  quality: VideoQuality;
  workerSlot: number;
  channelId: string;
  autoStart: boolean;
}

/**
 * Lightweight standalone renderer window launched via window.open(?render=part_XX&auto=1...).
 * Loads only the requested part, renders deterministically at dt=1/30s, encodes via WebCodecs
 * (or captureStream fallback), writes result to OPFS (fallback ArrayBuffer via BroadcastChannel),
 * reports done/error, and closes itself cleanly.
 */
export function RenderWorkerView({
  partId,
  quality,
  workerSlot,
  channelId,
  autoStart,
}: RenderWorkerViewProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<string>('Инициализация окна рендера…');
  const [percent, setPercent] = useState(0);
  const [framesText, setFramesText] = useState('0/0');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(channelId) : null;
    const post = (msg: WorkerMessage) => {
      try {
        channel?.postMessage(msg);
      } catch {
        // ignore channel close race
      }
    };

    const match = /(\d+)/.exec(partId);
    const partNum = match ? Number(match[1]) : 1;

    const dummyTimeline = compileScenarioFromJson(
      JSON.stringify({
        title: partId,
        scenes: [{ id: 'init', map: 'station_dining', steps: [] }],
      })
    );

    const engine = new StoryPlayerEngine(container, dummyTimeline, {
      onSnapshot: () => {},
      onWorldWarnings: () => {},
      onSelfCheckUpdate: () => {},
    });

    let cancelled = false;
    const run = async () => {
      try {
        setStatus(`Загрузка ${partId}…`);
        post({ type: 'ready', partId, worker: workerSlot });
        const part = await loadStoryPart(partNum, DEFAULT_STORY_ID);
        if (!part) {
          throw new Error(`Файл ${partId}.json не найден.`);
        }
        if (cancelled) return;

        const compiled = compileScenarioFromJson(JSON.stringify(part));
        engine.setTimeline(compiled, true);
        setStatus(`Рендер ${partId} (${quality}, 30 fps)…`);

        const res = await engine.recordTimelineOffline(
          compiled,
          partId,
          `Часть ${part.part}: ${part.title}`,
          (p) => {
            if (cancelled) return;
            setPercent(Math.round(p.percent));
            setFramesText(`${p.frameIndex}/${p.totalFrames} · ${p.encoder}`);
            post({
              type: 'progress',
              partId,
              worker: workerSlot,
              frameIndex: p.frameIndex,
              totalFrames: p.totalFrames,
              percent: Math.round(p.percent),
              encoder: p.encoder,
              elapsedWallSec: p.elapsedWallSec,
            });
          },
          () => cancelled,
          false,
          quality
        );

        if (!res || !res.ok || !res.blob) {
          throw new Error(res?.error || `Ошибка записи ${partId}`);
        }

        setStatus(`Передача ${partId} (${(res.sizeBytes / (1024 * 1024)).toFixed(2)} МБ)…`);
        const opfsName = `${channelId}_${res.filename}`;
        const storedOpfs = await saveBlobToOpfs(opfsName, res.blob);
        if (storedOpfs) {
          post({
            type: 'done',
            partId,
            worker: workerSlot,
            filename: res.filename,
            mimeType: res.blob.type || 'video/webm',
            sizeBytes: res.sizeBytes,
            frameCount: res.frameCount,
            recordedDurationSec: res.recordedDurationSec,
            renderWallSec: res.renderWallSec,
            encoder: res.encoder,
            opfsFilename: storedOpfs,
          });
        } else {
          const buffer = await res.blob.arrayBuffer();
          post({
            type: 'done',
            partId,
            worker: workerSlot,
            filename: res.filename,
            mimeType: res.blob.type || 'video/webm',
            sizeBytes: res.sizeBytes,
            frameCount: res.frameCount,
            recordedDurationSec: res.recordedDurationSec,
            renderWallSec: res.renderWallSec,
            encoder: res.encoder,
            buffer,
          });
        }

        setStatus(`Готово: ${partId} (${res.renderWallSec.toFixed(1)} с). Закрытие…`);
        if (autoStart) {
          window.setTimeout(() => {
            try {
              window.close();
            } catch {
              // ignore
            }
          }, 250);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        setStatus(`Ошибка: ${message}`);
        post({ type: 'error', partId, worker: workerSlot, error: message });
      }
    };

    if (autoStart) {
      // Wait briefly for initial texture pack & grips load
      const t = window.setTimeout(() => void run(), 350);
      return () => {
        cancelled = true;
        window.clearTimeout(t);
        engine.dispose();
        channel?.close();
      };
    }

    return () => {
      cancelled = true;
      engine.dispose();
      channel?.close();
    };
  }, [autoStart, channelId, partId, quality, workerSlot]);

  return (
    <div className="min-h-screen bg-[#0c0f14] text-[#f3f4f6] p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-mono font-semibold text-amber-300">
          Окно #{workerSlot} · {partId} · {quality}
        </span>
        <span className="font-mono text-[#9ca3af] tabular-nums">{framesText}</span>
      </div>
      <div className="h-2 bg-[#161b24] rounded-sm overflow-hidden border border-[#242b38]">
        <div
          className="h-full bg-amber-400 transition-all"
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
      <div className={`text-xs ${error ? 'text-red-300' : 'text-[#cbd5e1]'}`}>{status}</div>
      <div
        ref={mountRef}
        className="w-full aspect-video bg-black border border-[#242b38] rounded-sm overflow-hidden"
      />
    </div>
  );
}
