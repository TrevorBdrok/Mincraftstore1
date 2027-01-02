export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export type AnyCtx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * Creates a 2D canvas that works identically on the main thread (HTMLCanvasElement)
 * and inside Web Workers (OffscreenCanvas) with zero DOM dependency.
 */
export function createCanvas2D(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  return new OffscreenCanvas(width, height);
}

/**
 * Loads an image URL as an ImageBitmap via fetch() + createImageBitmap() (DOM-free, worker-safe).
 */
export async function loadImageBitmapFromUrl(url: string): Promise<ImageBitmap> {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Не удалось загрузить изображение ${url}: HTTP ${resp.status}`);
  }
  const blob = await resp.blob();
  return createImageBitmap(blob);
}

/**
 * Converts a 2D canvas (HTMLCanvasElement or OffscreenCanvas) to a data URL when available.
 */
export async function canvasToDataUrl(canvas: AnyCanvas): Promise<string | null> {
  try {
    if ('toDataURL' in canvas && typeof canvas.toDataURL === 'function') {
      return canvas.toDataURL('image/png');
    }
    if ('convertToBlob' in canvas && typeof canvas.convertToBlob === 'function') {
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      return `data:image/png;base64,${btoa(bin)}`;
    }
    return null;
  } catch {
    return null;
  }
}
