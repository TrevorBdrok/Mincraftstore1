import {
  METRIC_LABELS,
  type CameraFrameEvaluation,
  type CameraOverlayOptions,
  type MetricKey,
} from './types';

function scoreColor(score: number): string {
  if (score >= 0.75) return '#34d399';
  if (score >= 0.5) return '#fbbf24';
  return '#f87171';
}

/**
 * Draws the live camera-director debug overlay on the preview display canvas ONLY.
 * Never called during offline video recording.
 */
export function drawCameraDirectorOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  evalRes: CameraFrameEvaluation,
  opts: CameraOverlayOptions
): void {
  if (!opts.enabled) return;

  ctx.save();

  // Rule of thirds grid
  if (opts.showThirds) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    for (const frac of [1 / 3, 2 / 3]) {
      const x = Math.round(width * frac) + 0.5;
      const y = Math.round(height * frac) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Power points
    ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
    for (const fx of [1 / 3, 2 / 3]) {
      for (const fy of [1 / 3, 2 / 3]) {
        ctx.beginPath();
        ctx.arc(width * fx, height * fy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Center symmetry line + detected scene axis
  if (opts.showSymmetry) {
    const cx = Math.round(width * 0.5) + 0.5;
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.48)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, height);
    ctx.stroke();
    ctx.setLineDash([]);

    if (evalRes.symmetryAxisScreenX !== null) {
      const ax = Math.round(width * evalRes.symmetryAxisScreenX) + 0.5;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ax, 12);
      ctx.lineTo(ax, height - 12);
      ctx.stroke();
      if (evalRes.symmetryAxisLabel) {
        ctx.font = '11px monospace';
        ctx.fillStyle = 'rgba(251, 191, 36, 0.92)';
        ctx.fillText(evalRes.symmetryAxisLabel, Math.min(width - 90, Math.max(8, ax + 6)), 24);
      }
    }
  }

  // Actor & prop bounding boxes
  if (opts.showBoxes) {
    for (const b of evalRes.boxes) {
      if (!b.inFront) continue;
      const x = b.minX * width;
      const y = b.minY * height;
      const w = (b.maxX - b.minX) * width;
      const h = (b.maxY - b.minY) * height;
      if (w < 4 || h < 4) continue;

      const stroke = b.occludedHead
        ? '#f87171'
        : b.isPrimary
          ? '#fbbf24'
          : b.kind === 'actor'
            ? '#34d399'
            : '#38bdf8';

      ctx.strokeStyle = stroke;
      ctx.lineWidth = b.isPrimary ? 2.2 : 1.5;
      ctx.strokeRect(x, y, w, h);

      const label =
        b.kind === 'actor'
          ? `${b.label} ${Math.round(b.visibility * 100)}% · ${b.angleLabel}`
          : `${b.label} ${Math.round(b.visibility * 100)}%`;

      ctx.font = 'bold 11px system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      const lx = Math.max(4, Math.min(width - tw - 10, x));
      const ly = Math.max(18, y - 4);
      ctx.fillStyle = 'rgba(10, 12, 16, 0.78)';
      ctx.fillRect(lx - 2, ly - 12, tw + 8, 16);
      ctx.fillStyle = stroke;
      ctx.fillText(label, lx + 2, ly);
    }
  }

  // Compact live numeric metrics panel (top-left)
  if (opts.showMetrics) {
    const keys: MetricKey[] = [
      'visibility',
      'occlusion',
      'shotSize',
      'composition',
      'angle',
      'symmetry',
      'depth',
      'safety',
      'continuity',
    ];
    const panelX = 12;
    const panelY = 12;
    const panelW = 196;
    const panelH = 26 + keys.length * 16 + 10;

    ctx.fillStyle = 'rgba(11, 13, 18, 0.8)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.fillRect(panelX, panelY, panelW, panelH);
    ctx.strokeRect(panelX, panelY, panelW, panelH);

    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = scoreColor(evalRes.score);
    ctx.fillText(
      `КАМЕРА ${Math.round(evalRes.score * 100)}% · ${evalRes.detectedShot}`,
      panelX + 8,
      panelY + 17
    );

    ctx.font = '11px monospace';
    keys.forEach((k, idx) => {
      const val = evalRes.metrics[k];
      const ry = panelY + 35 + idx * 16;
      ctx.fillStyle = 'rgba(229, 231, 235, 0.85)';
      ctx.fillText(METRIC_LABELS[k], panelX + 8, ry);
      ctx.fillStyle = scoreColor(val);
      const numStr = `${Math.round(val * 100)}%`;
      const tw = ctx.measureText(numStr).width;
      ctx.fillText(numStr, panelX + panelW - tw - 8, ry);
    });
  }

  ctx.restore();
}
