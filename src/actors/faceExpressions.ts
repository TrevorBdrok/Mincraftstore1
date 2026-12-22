import * as THREE from 'three';
import type { FaceExpression } from './types';

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    clampByte(r).toString(16).padStart(2, '0') +
    clampByte(g).toString(16).padStart(2, '0') +
    clampByte(b).toString(16).padStart(2, '0')
  );
}

/**
 * Dedicated 8x8 pixel face texture overlay engine.
 * Redraws ONLY eyebrows (row 3) and mouth (rows 6-7) over the pristine 8x8 skin face region.
 * Never modifies the eyes row (row 4)!
 */
export class FaceExpressionRenderer {
  private readonly baseCanvas: HTMLCanvasElement;
  private readonly baseCtx: CanvasRenderingContext2D;
  private readonly faceCanvas: HTMLCanvasElement;
  private readonly faceCtx: CanvasRenderingContext2D;
  public readonly texture: THREE.CanvasTexture;

  private skinTone = '#d9b391';
  private darkTone = '#3b2418';
  private mouthInterior = '#2b1310';
  private browTone = '#332014';

  private lastExpr: FaceExpression | null = null;
  private lastTalkOpen: boolean | null = null;

  constructor() {
    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = 8;
    this.baseCanvas.height = 8;
    this.baseCtx = this.baseCanvas.getContext('2d', { willReadFrequently: true })!;
    this.baseCtx.imageSmoothingEnabled = false;

    this.faceCanvas = document.createElement('canvas');
    this.faceCanvas.width = 8;
    this.faceCanvas.height = 8;
    this.faceCtx = this.faceCanvas.getContext('2d')!;
    this.faceCtx.imageSmoothingEnabled = false;

    this.texture = new THREE.CanvasTexture(this.faceCanvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  /**
   * Captures the untouched 8x8 front face patch from a Minecraft skin image at (8, 8).
   */
  public captureBaseFace(skinSource: CanvasImageSource, skinW: number, skinH: number): void {
    const sx = Math.round((8 / 64) * skinW);
    const sy = Math.round((8 / (skinH >= 64 ? 64 : 32)) * skinH);
    const sw = Math.round((8 / 64) * skinW);
    const sh = Math.round((8 / (skinH >= 64 ? 64 : 32)) * skinH);

    this.baseCtx.clearRect(0, 0, 8, 8);
    this.baseCtx.drawImage(skinSource, sx, sy, sw, sh, 0, 0, 8, 8);

    // Sample skin tone from cheeks (row 5) so expressions blend seamlessly with ANY skin
    const data = this.baseCtx.getImageData(0, 0, 8, 8).data;
    const samplePx = (x: number, y: number) => {
      const i = (y * 8 + x) * 4;
      return [data[i], data[i + 1], data[i + 2], data[i + 3]];
    };

    const cheekL = samplePx(1, 5);
    const cheekR = samplePx(6, 5);
    if (cheekL[3] > 200 && cheekR[3] > 200) {
      const r = (cheekL[0] + cheekR[0]) / 2;
      const g = (cheekL[1] + cheekR[1]) / 2;
      const b = (cheekL[2] + cheekR[2]) / 2;
      this.skinTone = rgbToHex(r, g, b);
      this.darkTone = rgbToHex(r * 0.42, g * 0.34, b * 0.3);
      this.browTone = rgbToHex(r * 0.25, g * 0.18, b * 0.14);
    }

    this.lastExpr = null;
    this.lastTalkOpen = null;
    this.render('neutral', false);
  }

  /**
   * Renders the requested facial expression onto the 8x8 CanvasTexture.
   * Leaves eyes (y = 4) completely untouched!
   */
  public render(expr: FaceExpression, talkOpen = false): void {
    if (this.lastExpr === expr && this.lastTalkOpen === talkOpen) {
      return;
    }
    this.lastExpr = expr;
    this.lastTalkOpen = talkOpen;

    const ctx = this.faceCtx;
    ctx.clearRect(0, 0, 8, 8);
    ctx.drawImage(this.baseCanvas, 0, 0);

    if (expr === 'neutral') {
      this.texture.needsUpdate = true;
      return;
    }

    const px = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };

    // Gently clear only mouth zone (rows 6-7, cols 2-5) using sampled skin tone before drawing new mouth
    const clearMouthZone = () => {
      px(2, 6, 4, 2, this.skinTone);
    };

    if (expr === 'smile') {
      clearMouthZone();
      // Subtle happy relaxed eyebrows on row 3 (outside eye pupils, eyes untouched on row 4!)
      px(1, 3, 2, 1, this.browTone);
      px(5, 3, 2, 1, this.browTone);
      // Warm pixel smile on rows 6-7
      px(2, 6, 1, 1, this.darkTone);
      px(5, 6, 1, 1, this.darkTone);
      px(3, 7, 2, 1, this.darkTone);
    } else if (expr === 'angry') {
      clearMouthZone();
      // Inward sloped eyebrows on row 3 (outer corners higher -> inner lower)
      px(1, 2, 1, 1, this.browTone);
      px(2, 3, 1, 1, this.browTone);
      px(6, 2, 1, 1, this.browTone);
      px(5, 3, 1, 1, this.browTone);
      // Tight downturned frown
      px(3, 6, 2, 1, this.darkTone);
      px(2, 7, 1, 1, this.darkTone);
      px(5, 7, 1, 1, this.darkTone);
    } else if (expr === 'sad') {
      clearMouthZone();
      // Outward drooping eyebrows on row 3
      px(2, 2, 1, 1, this.browTone);
      px(1, 3, 1, 1, this.browTone);
      px(5, 2, 1, 1, this.browTone);
      px(6, 3, 1, 1, this.browTone);
      // Soft sad mouth
      px(3, 6, 2, 1, this.darkTone);
      px(2, 7, 1, 1, this.darkTone);
      px(5, 7, 1, 1, this.darkTone);
    } else if (expr === 'surprised') {
      clearMouthZone();
      // Raised eyebrows on row 2
      px(1, 2, 2, 1, this.browTone);
      px(5, 2, 2, 1, this.browTone);
      // Small pixel "O" open mouth
      px(3, 6, 2, 2, this.mouthInterior);
    } else if (expr === 'scared') {
      clearMouthZone();
      // High worried arched brows on rows 1-2
      px(1, 2, 1, 1, this.browTone);
      px(2, 1, 1, 1, this.browTone);
      px(6, 2, 1, 1, this.browTone);
      px(5, 1, 1, 1, this.browTone);
      // Compact tense open mouth
      px(3, 6, 2, 2, this.mouthInterior);
      px(3, 7, 2, 1, '#e8e4dc');
    } else if (expr === 'shy') {
      clearMouthZone();
      // Gentle relaxed brows
      px(1, 3, 2, 1, this.browTone);
      px(5, 3, 2, 1, this.browTone);
      // Soft blush pixels on cheeks (row 5)
      px(1, 5, 2, 1, '#e28d8d');
      px(5, 5, 2, 1, '#e28d8d');
      // Subtle soft bashful mouth (no harsh black box)
      px(3, 7, 2, 1, '#9c6257');
    } else if (expr === 'sleepy') {
      clearMouthZone();
      // Heavy relaxed low brows on row 3
      px(1, 3, 2, 1, this.browTone);
      px(5, 3, 2, 1, this.browTone);
      // Soft drowsy small mouth
      px(3, 7, 2, 1, this.darkTone);
    } else if (expr === 'talk') {
      clearMouthZone();
      if (talkOpen) {
        // Open speaking mouth
        px(2, 6, 4, 2, this.mouthInterior);
        px(3, 6, 2, 1, '#f0ede6'); // tiny pixel upper teeth hint
      } else {
        // Closed lip beat between syllables
        px(2, 6, 4, 1, this.darkTone);
      }
    }

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
