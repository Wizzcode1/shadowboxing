import { DEFAULT_CALIBRATION_CONFIG } from '../calibration/config';

/** Frame quality thresholds (docs/tasks/1.6-frame-quality.md); fractions are of the image size. */
export interface FrameQualityConfig {
  /** The nose and both shoulders must reach this `visibility`; the detector needs the same. */
  minVisibility: number;
  /** A key point closer than this to an image edge (or outside of it) counts as out of frame. */
  edgeMargin: number;
  /** `shoulder width / image width` above this value yields `TOO_CLOSE` (same as calibration). */
  tooCloseRatio: number;
  /** `shoulder width / image width` below this value yields `TOO_FAR` (same as calibration). */
  tooFarRatio: number;
  /** The shoulder midpoint further than this from its calibrated place yields `OFF_CENTER`. */
  offCenterFraction: number;
  /** A warning becomes active after being present without a break for this long. */
  activateMs: number;
  /** An active warning clears after being absent without a break for this long. */
  clearMs: number;
}

export const DEFAULT_FRAME_QUALITY_CONFIG: FrameQualityConfig = {
  minVisibility: 0.5,
  edgeMargin: 0.02,
  tooCloseRatio: DEFAULT_CALIBRATION_CONFIG.tooCloseRatio,
  tooFarRatio: DEFAULT_CALIBRATION_CONFIG.tooFarRatio,
  offCenterFraction: 0.25,
  activateMs: 500,
  clearMs: 500,
};

export function resolveFrameQualityConfig(
  overrides: Partial<FrameQualityConfig> = {},
): FrameQualityConfig {
  return { ...DEFAULT_FRAME_QUALITY_CONFIG, ...overrides };
}
