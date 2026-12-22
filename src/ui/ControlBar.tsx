import { Pause, Play, RotateCcw, Square, Video } from 'lucide-react';
import type { CameraMode } from '../camera/cameraController';
import type { TimeOfDay } from '../world/types';

interface ControlBarProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  isRecording: boolean;
  recordingElapsedSec: number;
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
  over_shoulder: 'через плечо',
  two_shot: 'двое в кадре',
  reaction: 'реакция',
  pull_out: 'отъезд',
  pan: 'панорама',
  auto: 'авто-режиссёр',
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
  isRecording,
  recordingElapsedSec,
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
          disabled={isRecording}
          aria-label="Полоска времени"
          className="timeline-slider relative z-10 w-full h-6 disabled:opacity-50"
        />
      </div>

      {/* Transport buttons & metadata */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPlayPause}
            disabled={isRecording}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#111318] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Пауза' : 'Пуск'}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            disabled={isRecording}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#202530] hover:bg-[#2b3140] disabled:opacity-50 text-[#e5e7eb] text-sm font-medium border border-[#2f3646] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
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
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-sm font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
              isRecording
                ? 'bg-red-950 hover:bg-red-900 border-red-500/60 text-red-100'
                : 'bg-[#1d212b] hover:bg-[#252b38] text-[#cbd5e1] border-[#2f3646]'
            }`}
            title="Запись WebM 1920×1080 30fps со встроенными субтитрами"
          >
            {isRecording ? (
              <>
                <Square className="w-3.5 h-3.5 fill-red-400 text-red-400" />
                <span className="tabular-nums">Стоп ({formatTime(recordingElapsedSec)})</span>
              </>
            ) : (
              <>
                <Video className="w-4 h-4 text-[#94a3b8]" />
                <span>Записать сценарий</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
