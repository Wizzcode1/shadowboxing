import {
  LM_STRIDE,
  POSE_LANDMARK,
  WLM_STRIDE,
  type PoseFrame,
  type RecordingHeader,
} from '@shadowboxing/pose-recording';
import { resolveCalibrationConfig, type CalibrationConfig } from './config';

export interface PixelPoint {
  px: number;
  py: number;
}

/** Neutral stance baseline (docs/mvp1-spec.md §4); points are in image pixels. */
export interface Calibration {
  /** Shoulder width in pixels. */
  S0: number;
  /** Head point: mean of the nose and the ear midpoint (nose only when ears are not visible). */
  H0: PixelPoint;
  /** Shoulder midpoint. */
  M0: PixelPoint;
  /** Trunk lean from world landmarks in degrees; positive = towards the user's left. */
  lean0: number;
  /** Time of the first and last frame of the calibration window (ms). */
  t0: number;
  t1: number;
}

export interface CalibrationQuality {
  frameCount: number;
  /** Share of frames with visible shoulders and nose. */
  visibleFraction: number;
  /** Standard deviation of the head point divided by `S0`. */
  headStdRatio: number;
}

export type CalibrationWarning = 'TOO_CLOSE' | 'TOO_FAR';
export type CalibrationFailureReason = 'NOT_ENOUGH_FRAMES' | 'LOW_VISIBILITY' | 'TOO_MUCH_MOVEMENT';

export type CalibrationResult =
  | {
      ok: true;
      calibration: Calibration;
      quality: CalibrationQuality;
      warnings: CalibrationWarning[];
    }
  | { ok: false; reason: CalibrationFailureReason; warnings: CalibrationWarning[] };

export interface ImageDimensions {
  w: number;
  h: number;
}

interface Sample {
  head: PixelPoint;
  mid: PixelPoint;
  shoulderWidth: number;
  lean: number | null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1
    ? (sorted[middle] as number)
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values: number[]): number {
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function sampleFrame(
  frame: PoseFrame,
  dims: ImageDimensions,
  minVisibility: number,
): Sample | null {
  const lm = frame.lm;
  if (!lm) {
    return null;
  }
  const visibility = (index: number) => lm[index * LM_STRIDE + 3] ?? 0;
  const point = (index: number): PixelPoint => ({
    px: (lm[index * LM_STRIDE] ?? 0) * dims.w,
    py: (lm[index * LM_STRIDE + 1] ?? 0) * dims.h,
  });

  const { NOSE, LEFT_EAR, RIGHT_EAR, LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_HIP, RIGHT_HIP } =
    POSE_LANDMARK;
  if ([NOSE, LEFT_SHOULDER, RIGHT_SHOULDER].some((index) => visibility(index) < minVisibility)) {
    return null;
  }

  const nose = point(NOSE);
  const leftShoulder = point(LEFT_SHOULDER);
  const rightShoulder = point(RIGHT_SHOULDER);
  const earsVisible =
    visibility(LEFT_EAR) >= minVisibility && visibility(RIGHT_EAR) >= minVisibility;
  let head = nose;
  if (earsVisible) {
    const leftEar = point(LEFT_EAR);
    const rightEar = point(RIGHT_EAR);
    head = {
      px: (nose.px + (leftEar.px + rightEar.px) / 2) / 2,
      py: (nose.py + (leftEar.py + rightEar.py) / 2) / 2,
    };
  }

  return {
    head,
    mid: {
      px: (leftShoulder.px + rightShoulder.px) / 2,
      py: (leftShoulder.py + rightShoulder.py) / 2,
    },
    shoulderWidth: Math.hypot(
      leftShoulder.px - rightShoulder.px,
      leftShoulder.py - rightShoulder.py,
    ),
    lean: worldLean(frame.wlm, [LEFT_SHOULDER, RIGHT_SHOULDER], [LEFT_HIP, RIGHT_HIP]),
  };
}

/** Angle between the hip-to-shoulder vector and the vertical in the frontal plane (world y points down). */
function worldLean(
  wlm: PoseFrame['wlm'],
  shoulders: readonly number[],
  hips: readonly number[],
): number | null {
  if (!wlm) {
    return null;
  }
  const center = (indices: readonly number[], axis: number) =>
    mean(indices.map((index) => wlm[index * WLM_STRIDE + axis] as number));
  const dx = center(shoulders, 0) - center(hips, 0);
  const dy = center(shoulders, 1) - center(hips, 1);
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
}

function distanceWarnings(
  shoulderWidth: number,
  dims: ImageDimensions,
  config: CalibrationConfig,
): CalibrationWarning[] {
  const ratio = shoulderWidth / dims.w;
  if (ratio > config.tooCloseRatio) {
    return ['TOO_CLOSE'];
  }
  return ratio < config.tooFarRatio ? ['TOO_FAR'] : [];
}

/** Computes the neutral stance baseline from frames of the user standing still in guard. */
export function calibrate(
  frames: readonly PoseFrame[],
  dims: ImageDimensions,
  overrides?: Partial<CalibrationConfig>,
): CalibrationResult {
  const config = resolveCalibrationConfig(overrides);
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (!first || !last || last.t - first.t < config.minWindowMs) {
    return { ok: false, reason: 'NOT_ENOUGH_FRAMES', warnings: [] };
  }

  const samples = frames
    .map((frame) => sampleFrame(frame, dims, config.minVisibility))
    .filter((sample): sample is Sample => sample !== null);
  const visibleFraction = samples.length / frames.length;
  if (samples.length === 0 || visibleFraction < config.minVisibleFraction) {
    return { ok: false, reason: 'LOW_VISIBILITY', warnings: [] };
  }

  const S0 = median(samples.map((s) => s.shoulderWidth));
  const warnings = distanceWarnings(S0, dims, config);

  const H0: PixelPoint = {
    px: median(samples.map((s) => s.head.px)),
    py: median(samples.map((s) => s.head.py)),
  };
  const headStdRatio =
    Math.hypot(
      standardDeviation(samples.map((s) => s.head.px)),
      standardDeviation(samples.map((s) => s.head.py)),
    ) / S0;
  if (headStdRatio >= config.maxHeadStdRatio) {
    return { ok: false, reason: 'TOO_MUCH_MOVEMENT', warnings };
  }

  const leans = samples.map((s) => s.lean).filter((lean): lean is number => lean !== null);
  return {
    ok: true,
    calibration: {
      S0,
      H0,
      M0: {
        px: median(samples.map((s) => s.mid.px)),
        py: median(samples.map((s) => s.mid.py)),
      },
      lean0: leans.length > 0 ? median(leans) : 0,
      t0: first.t,
      t1: last.t,
    },
    quality: { frameCount: frames.length, visibleFraction, headStdRatio },
    warnings,
  };
}

/** Calibrates from the initial stand-still of a recording; the format does not store calibration. */
export function calibrateFromRecording(
  recording: { header: Pick<RecordingHeader, 'w' | 'h'>; frames: readonly PoseFrame[] },
  overrides?: Partial<CalibrationConfig>,
): CalibrationResult {
  const config = resolveCalibrationConfig(overrides);
  const window = recording.frames.filter(
    (frame) => frame.t >= config.recordingWindowStartMs && frame.t <= config.recordingWindowEndMs,
  );
  return calibrate(window, { w: recording.header.w, h: recording.header.h }, config);
}
