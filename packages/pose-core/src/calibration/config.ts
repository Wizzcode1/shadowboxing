/** Calibration thresholds (docs/mvp1-spec.md §4). */
export interface CalibrationConfig {
  /** Shoulders and nose must reach this `visibility` for a frame to count as usable. */
  minVisibility: number;
  /** Minimum share of usable frames in the window. */
  minVisibleFraction: number;
  /** Minimum time span covered by the window. */
  minWindowMs: number;
  /** Maximum standard deviation of the head point, in units of `S0`. */
  maxHeadStdRatio: number;
  /** `S0 / w` above this value yields `TOO_CLOSE`. */
  tooCloseRatio: number;
  /** `S0 / w` below this value yields `TOO_FAR`. */
  tooFarRatio: number;
  /**
   * `calibrateFromRecording` skips frames before this time: the recorder's 3 s countdown and the
   * first second of its hold-still segment, in which the user is still getting into position.
   */
  recordingWindowStartMs: number;
  /** `calibrateFromRecording` ignores frames after this time (end of the hold-still segment). */
  recordingWindowEndMs: number;
}

export const DEFAULT_CALIBRATION_CONFIG: CalibrationConfig = {
  minVisibility: 0.6,
  minVisibleFraction: 0.9,
  minWindowMs: 1500,
  maxHeadStdRatio: 0.05,
  tooCloseRatio: 0.35,
  tooFarRatio: 0.1,
  recordingWindowStartMs: 4000,
  recordingWindowEndMs: 6000,
};

export function resolveCalibrationConfig(
  overrides: Partial<CalibrationConfig> = {},
): CalibrationConfig {
  return { ...DEFAULT_CALIBRATION_CONFIG, ...overrides };
}
