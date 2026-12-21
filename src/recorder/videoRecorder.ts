/**
 * Prepared scaffold for future video export (MediaRecorder + canvas.captureStream + Web Audio).
 * Intentionally left as a lightweight stub in v1 as requested by the specification.
 */

export interface VideoExportOptions {
  canvas: HTMLCanvasElement;
  fps?: number;
  mimeType?: string;
  includeAudio?: boolean;
}

export interface VideoRecorderHandle {
  isSupported: boolean;
  start: () => void;
  stop: () => Promise<Blob | null>;
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function'
  );
}

/**
 * Prepares a MediaRecorder pipeline combining the 3D canvas stream
 * and an optional Web Audio MediaStreamAudioDestinationNode.
 * Full encoding, subtitle compositing onto canvas, and file download will be wired in v2.
 */
export function createPreparedVideoRecorder(_options: VideoExportOptions): VideoRecorderHandle {
  return {
    isSupported: isMediaRecorderSupported(),
    start: () => {
      // TODO(v2): captureStream(fps) + audio destination -> new MediaRecorder(stream, { mimeType })
      throw new Error('Экспорт видео через MediaRecorder подготовлен, но пока не включён в этой версии.');
    },
    stop: async () => null,
  };
}
