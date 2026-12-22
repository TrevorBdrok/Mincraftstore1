interface PlayerViewportProps {
  mountRef: React.RefObject<HTMLDivElement | null>;
  isRecording: boolean;
  recordingElapsedSec: number;
  contextError: string | null;
}

function formatRecTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = Math.floor(clamped % 60);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/**
 * 16:9 viewport hosting the composited canvas (3D + blink + burned-in subtitles).
 * Strictly maintains 16:9 aspect ratio inside available height so bottom of frame is never clipped.
 */
export function PlayerViewport({
  mountRef,
  isRecording,
  recordingElapsedSec,
  contextError,
}: PlayerViewportProps) {
  return (
    <div className="w-full flex justify-center bg-[#080a0d] border border-[#232833] rounded-md overflow-hidden select-none">
      <div className="relative w-full aspect-video max-h-[calc(100vh-280px)] min-h-[260px] flex items-center justify-center">
        {/* Isolated composited canvas mount node scaled cleanly at 16:9 */}
        <div
          ref={mountRef}
          className="h-full max-w-full aspect-video flex items-center justify-center cursor-grab active:cursor-grabbing"
        />

        {/* Crisp static recording indicator (no pulsing animations) */}
        {isRecording && (
          <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 bg-black/82 border border-red-500/50 px-2.5 py-1 rounded-sm text-xs font-mono text-red-200 z-10">
            <span className="inline-block w-2 h-2 bg-red-500 rounded-sm" aria-hidden="true" />
            <span>REC 1920×1080 · {formatRecTime(recordingElapsedSec)}</span>
          </div>
        )}

        {/* WebGL error fallback */}
        {contextError && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-6 text-center z-20">
            <p className="text-sm text-amber-200 max-w-md">{contextError}</p>
          </div>
        )}
      </div>
    </div>
  );
}
