import type { TimelineSubtitle } from '../scenario-runner/types';

interface PlayerViewportProps {
  mountRef: React.RefObject<HTMLDivElement | null>;
  activeSubtitle: TimelineSubtitle | null;
  contextError: string | null;
}

/**
 * 16:9 viewport hosting the isolated WebGL canvas and large bottom subtitles on a black backdrop.
 * Avoids backdrop-filter over WebGL so software WebGL stays fast and crisp.
 */
export function PlayerViewport({
  mountRef,
  activeSubtitle,
  contextError,
}: PlayerViewportProps) {
  return (
    <div className="relative w-full aspect-video bg-[#080a0d] border border-[#232833] rounded-md overflow-hidden select-none">
      {/* Isolated Three.js WebGL mount node */}
      <div ref={mountRef} className="w-full h-full" />

      {/* WebGL error fallback */}
      {contextError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-6 text-center z-20">
          <p className="text-sm text-amber-200 max-w-md">{contextError}</p>
        </div>
      )}

      {/* Subtitles overlay at bottom of frame with solid dark backing and large font */}
      {activeSubtitle && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 sm:bottom-6 flex justify-center px-4 sm:px-8 z-10">
          <div className="max-w-[92%] bg-black/88 px-5 py-2.5 sm:px-6 sm:py-3 rounded-sm border border-white/10 text-center">
            {!activeSubtitle.narrator && activeSubtitle.speaker && (
              <span className="text-amber-400 font-semibold text-base sm:text-xl mr-2 capitalize">
                {activeSubtitle.speaker}:
              </span>
            )}
            <span
              className={`text-white text-base sm:text-xl lg:text-2xl leading-snug tracking-[0.01em] ${
                activeSubtitle.narrator ? 'italic text-[#f5f3ee]' : 'font-medium'
              }`}
            >
              {activeSubtitle.text}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
