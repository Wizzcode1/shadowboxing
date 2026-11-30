import { LM_STRIDE, POSE_LANDMARK, type PoseFrame } from '@shadowboxing/pose-recording';
import type { Calibration } from '../calibration/calibration';
import type { ImageDimensions } from '../geometry';
import { resolveFrameQualityConfig, type FrameQualityConfig } from './config';

export type FrameWarningCode =
  | 'NO_PERSON'
  | 'LOW_VISIBILITY'
  | 'HEAD_OUT_OF_FRAME'
  | 'SHOULDERS_OUT_OF_FRAME'
  | 'TOO_CLOSE'
  | 'TOO_FAR'
  | 'OFF_CENTER';

/** `critical` = the detector cannot work correctly; `warning` = it works but may be degraded. */
export type FrameWarningLevel = 'critical' | 'warning';

export interface FrameWarning {
  code: FrameWarningCode;
  level: FrameWarningLevel;
}

/** All warnings, most important first. */
export const FRAME_WARNING_CODES: readonly FrameWarningCode[] = [
  'NO_PERSON',
  'LOW_VISIBILITY',
  'HEAD_OUT_OF_FRAME',
  'SHOULDERS_OUT_OF_FRAME',
  'TOO_CLOSE',
  'TOO_FAR',
  'OFF_CENTER',
];

export const FRAME_WARNING_LEVEL: Record<FrameWarningCode, FrameWarningLevel> = {
  NO_PERSON: 'critical',
  LOW_VISIBILITY: 'critical',
  HEAD_OUT_OF_FRAME: 'critical',
  SHOULDERS_OUT_OF_FRAME: 'critical',
  TOO_CLOSE: 'warning',
  TOO_FAR: 'warning',
  OFF_CENTER: 'warning',
};

const { NOSE, LEFT_SHOULDER, RIGHT_SHOULDER } = POSE_LANDMARK;

/**
 * Lists what keeps the detector from working well in this frame, most important first.
 * `NO_PERSON`, `LOW_VISIBILITY`, the out-of-frame warnings and the distance warnings do not need a
 * calibration; `OFF_CENTER` compares the shoulders with the calibrated place and needs one.
 */
export function assessFrame(
  frame: PoseFrame,
  calibration: Calibration | null,
  dims: ImageDimensions,
  overrides?: Partial<FrameQualityConfig>,
): FrameWarning[] {
  const config = resolveFrameQualityConfig(overrides);
  const lm = frame.lm;
  if (!lm) {
    return [{ code: 'NO_PERSON', level: FRAME_WARNING_LEVEL.NO_PERSON }];
  }

  const x = (index: number) => lm[index * LM_STRIDE] ?? 0;
  const y = (index: number) => lm[index * LM_STRIDE + 1] ?? 0;
  const visibility = (index: number) => lm[index * LM_STRIDE + 3] ?? 0;
  const { edgeMargin } = config;
  const outOfFrame = (index: number) =>
    x(index) < edgeMargin ||
    x(index) > 1 - edgeMargin ||
    y(index) < edgeMargin ||
    y(index) > 1 - edgeMargin;

  const shoulders = [LEFT_SHOULDER, RIGHT_SHOULDER];
  const shouldersVisible = shoulders.every((index) => visibility(index) >= config.minVisibility);
  const present = new Set<FrameWarningCode>();

  if (!shouldersVisible || visibility(NOSE) < config.minVisibility) {
    present.add('LOW_VISIBILITY');
  }
  if (outOfFrame(NOSE)) {
    present.add('HEAD_OUT_OF_FRAME');
  }
  if (shoulders.some(outOfFrame)) {
    present.add('SHOULDERS_OUT_OF_FRAME');
  }

  // Positions of shoulders that are not visible are guesses, so distance and place are not judged.
  if (shouldersVisible) {
    const shoulderWidth = Math.hypot(
      (x(LEFT_SHOULDER) - x(RIGHT_SHOULDER)) * dims.w,
      (y(LEFT_SHOULDER) - y(RIGHT_SHOULDER)) * dims.h,
    );
    const ratio = shoulderWidth / dims.w;
    if (ratio > config.tooCloseRatio) {
      present.add('TOO_CLOSE');
    } else if (ratio < config.tooFarRatio) {
      present.add('TOO_FAR');
    }

    if (calibration) {
      const middle = ((x(LEFT_SHOULDER) + x(RIGHT_SHOULDER)) / 2) * dims.w;
      if (Math.abs(middle - calibration.M0.px) > config.offCenterFraction * dims.w) {
        present.add('OFF_CENTER');
      }
    }
  }

  return FRAME_WARNING_CODES.filter((code) => present.has(code)).map((code) => ({
    code,
    level: FRAME_WARNING_LEVEL[code],
  }));
}
