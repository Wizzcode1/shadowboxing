import { LM_STRIDE, POSE_LANDMARK, WLM_STRIDE, type PoseFrame } from '@shadowboxing/pose-recording';

export interface PixelPoint {
  px: number;
  py: number;
}

export interface ImageDimensions {
  w: number;
  h: number;
}

/** Upper-body reference points in image pixels (docs/mvp1-spec.md §4–5). */
export interface UpperBody {
  /** Mean of the nose and the ear midpoint (nose only when the ears are not visible). */
  head: PixelPoint;
  /** Midpoint of the shoulders. */
  shoulderMid: PixelPoint;
  /** Distance between the shoulders. */
  shoulderWidth: number;
}

const { NOSE, LEFT_EAR, RIGHT_EAR, LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_HIP, RIGHT_HIP } =
  POSE_LANDMARK;

const midpoint = (a: PixelPoint, b: PixelPoint): PixelPoint => ({
  px: (a.px + b.px) / 2,
  py: (a.py + b.py) / 2,
});

/**
 * Reads the head point and shoulders, converting normalized coordinates to pixels.
 * Returns `null` when the nose or either shoulder is below `minVisibility`.
 */
export function readUpperBody(
  frame: PoseFrame,
  dims: ImageDimensions,
  minVisibility: number,
): UpperBody | null {
  const lm = frame.lm;
  if (!lm) {
    return null;
  }
  const visibility = (index: number) => lm[index * LM_STRIDE + 3] ?? 0;
  const point = (index: number): PixelPoint => ({
    px: (lm[index * LM_STRIDE] ?? 0) * dims.w,
    py: (lm[index * LM_STRIDE + 1] ?? 0) * dims.h,
  });

  if ([NOSE, LEFT_SHOULDER, RIGHT_SHOULDER].some((index) => visibility(index) < minVisibility)) {
    return null;
  }

  const nose = point(NOSE);
  const leftShoulder = point(LEFT_SHOULDER);
  const rightShoulder = point(RIGHT_SHOULDER);
  const earsVisible =
    visibility(LEFT_EAR) >= minVisibility && visibility(RIGHT_EAR) >= minVisibility;

  return {
    head: earsVisible ? midpoint(nose, midpoint(point(LEFT_EAR), point(RIGHT_EAR))) : nose,
    shoulderMid: midpoint(leftShoulder, rightShoulder),
    shoulderWidth: Math.hypot(
      leftShoulder.px - rightShoulder.px,
      leftShoulder.py - rightShoulder.py,
    ),
  };
}

/**
 * Trunk lean in degrees: angle between the hip-to-shoulder vector and the vertical in the frontal
 * plane of the world landmarks (world y points down). Positive = towards the user's left (+x).
 */
export function worldLean(wlm: PoseFrame['wlm']): number | null {
  if (!wlm) {
    return null;
  }
  const center = (a: number, b: number, axis: number) =>
    ((wlm[a * WLM_STRIDE + axis] as number) + (wlm[b * WLM_STRIDE + axis] as number)) / 2;
  const dx = center(LEFT_SHOULDER, RIGHT_SHOULDER, 0) - center(LEFT_HIP, RIGHT_HIP, 0);
  const dy = center(LEFT_SHOULDER, RIGHT_SHOULDER, 1) - center(LEFT_HIP, RIGHT_HIP, 1);
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
}
