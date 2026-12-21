import { Pause, Play, RotateCcw, Video } from 'lucide-react';
import type { CameraMode } from '../camera/cameraController';
import type { TimeOfDay } from '../world/types';

interface ControlBarProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  activeCameraMode: CameraMode;
  activeTimeOfDay: TimeOfDay;
  activeActionLabel: string | null;
  cameraMarkers: { time: number; mode: CameraMode }[];
  onPlayPause: () => void;
  onRestart: () => void;
  onSeek: (timeSec: number) => void;
  onRecordClick: () => void;
}

function formatTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = Math.floor(clamped % 60);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  wide: 'общий план',
  follow: 'за персонажем',
  close_up: 'крупный план',
  static: 'статичная',
};

const TIME_LABEL: Record<TimeOfDay, string> = {
  night: 'ночь',
  day: 'день',
  sunset: 'закат',
  dawn: 'рассвет',
};

export function ControlBar({
  currentTime,
  duration,
  isPlaying,
  activeCameraMode,
  activeTimeOfDay,
  activeActionLabel,
  cameraMarkers,
  onPlayPause,
  onRestart,
  onSeek,
  onRecordClick,
}: ControlBarProps) {
  const safeDuration = Math.max(0.1, duration);
  const pct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  return (
    <div className="bg-[#14171e] border border-[#232833] rounded-md px-4 py-3.5 space-y-3">
      {/* Timeline scrubber */}
      <div className="relative h-6 flex items-center">
        <div className="absolute inset-x-0 h-1.5 bg-[#262c38] rounded-full overflow-hidden">
          <div
            className="h-full bg-amber-500 transition-[width] duration-75"
            style={{ width: `${pct}%` }}
          />
        </div>
        {/* Subtle camera cue markers */}
        {cameraMarkers.map((m, i) => {
          const leftPct = Math.min(100, Math.max(0, (m.time / safeDuration) * 100));
          return (
            <div
              key={`${m.time}_${i}`}
              title={`Камера: ${CAMERA_LABEL[m.mode]} (${formatTime(m.time)})`}
              className="pointer-events-none absolute top-1.5 w-0.5 h-3 bg-white/40"
              style={{ left: `${leftPct}%` }}
            />
          );
        })}
        <input
          type="range"
          min={0}
          max={safeDuration}
          step={0.05}
          value={Math.min(currentTime, safeDuration)}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Полоска времени"
          className="timeline-slider relative z-10 w-full h-6"
        />
      </div>

      {/* Transport buttons & metadata */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPlayPause}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-[#111318] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Пауза' : 'Пуск'}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#202530] hover:bg-[#2b3140] text-[#e5e7eb] text-sm font-medium border border-[#2f3646] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Сначала</span>
          </button>

          <div className="ml-2 text-sm tabular-nums text-[#e5e7eb] whitespace-nowrap">
            <span>{formatTime(currentTime)}</span>
            <span className="text-[#6b7280] mx-1.5">/</span>
            <span className="text-[#9ca3af]">{formatTime(duration)}</span>
          </div>
        </div>

        <div className="flex items-center gap-4 min-w-0">
          <div className="hidden sm:flex items-center gap-2 text-xs text-[#9ca3af] truncate">
            <span>{CAMERA_LABEL[activeCameraMode]}</span>
            <span aria-hidden="true">·</span>
            <span>{TIME_LABEL[activeTimeOfDay]}</span>
            {activeActionLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#d1d5db]">{activeActionLabel}</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onRecordClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#1d212b] hover:bg-[#252b38] text-[#cbd5e1] text-sm font-medium border border-[#2f3646] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
            title="Заготовка экспорта через MediaRecorder + captureStream"
          >
            <Video className="w-4 h-4 text-[#94a3b8]" />
            <span>Записать видео</span>
          </button>
        </div>
      </div>
    </div>
  );
}
