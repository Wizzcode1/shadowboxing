import { LM_STRIDE, type PoseFrame } from '@shadowboxing/pose-recording';

export interface OverlayPoint {
  x: number;
  y: number;
}

/** Pair of landmark indices joined by a skeleton segment (matches MediaPipe `Connection`). */
export interface SkeletonConnection {
  start: number;
  end: number;
}

const VISIBILITY_OFFSET = 3;

export const SKELETON_STYLE = {
  /** Segments with a less visible endpoint are not drawn. */
  minVisibility: 0.5,
  lineWidth: 4,
  color: '#00e676',
} as const;

/**
 * Maps a normalized landmark (raw, non-mirrored image space) to overlay pixels.
 * With `mirrored` the x axis is flipped to match the mirrored video preview.
 */
export function toOverlayPoint(
  x: number,
  y: number,
  width: number,
  height: number,
  mirrored: boolean,
): OverlayPoint {
  return { x: (mirrored ? 1 - x : x) * width, y: y * height };
}

/** Clears the overlay and draws the skeleton segments of `lm` (nothing when `lm` is null). */
export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  lm: PoseFrame['lm'],
  connections: readonly SkeletonConnection[],
  mirrored: boolean,
): void {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  if (!lm) {
    return;
  }

  const pointAt = (index: number): OverlayPoint | null => {
    const offset = index * LM_STRIDE;
    const x = lm[offset];
    const y = lm[offset + 1];
    const visibility = lm[offset + VISIBILITY_OFFSET];
    if (x == null || y == null || visibility == null) {
      return null;
    }
    return visibility < SKELETON_STYLE.minVisibility
      ? null
      : toOverlayPoint(x, y, width, height, mirrored);
  };

  ctx.lineWidth = SKELETON_STYLE.lineWidth;
  ctx.lineCap = 'round';
  ctx.strokeStyle = SKELETON_STYLE.color;
  ctx.beginPath();
  for (const { start, end } of connections) {
    const from = pointAt(start);
    const to = pointAt(end);
    if (from && to) {
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
    }
  }
  ctx.stroke();
}
