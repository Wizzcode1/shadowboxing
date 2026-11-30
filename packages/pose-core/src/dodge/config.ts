/**
 * Dodge state machine thresholds (docs/mvp1-spec.md §6); `lateral` and `vertical` are in units of
 * `S0`, `lean` in degrees. A side dodge needs the head shift and the trunk lean towards the same
 * side, which tells a slip from stepping sideways.
 */
export interface DodgeDetectorConfig {
  /** A side dodge starts when `lateral` stays at or beyond this distance for `minDurationMs`. */
  lateralEnter: number;
  /** A side dodge ends when `lateral` drops below this distance (hysteresis). */
  lateralExit: number;
  /** A side dodge also requires `lean` at or beyond this angle; 0 only requires the same side. */
  leanEnter: number;
  /** A side dodge ends when `lean` drops below this angle (hysteresis). */
  leanExit: number;
  /** A duck starts when `vertical` stays at or above this value for `minDurationMs`. */
  verticalEnter: number;
  /** A duck ends when `vertical` drops below this value (hysteresis). */
  verticalExit: number;
  /** How long an enter threshold must be exceeded without interruption. */
  minDurationMs: number;
  /** Frames without features for longer than this yield `TRACKING_LOST`. */
  trackingLostMs: number;
}

/** Values tuned on the recorded fixtures in step 1.4 (docs/tuning/1.4-results.md). */
export const DEFAULT_DODGE_DETECTOR_CONFIG: DodgeDetectorConfig = {
  lateralEnter: 0.15,
  lateralExit: 0.1,
  leanEnter: 5,
  leanExit: 3,
  verticalEnter: 0.3,
  verticalExit: 0.15,
  minDurationMs: 0,
  trackingLostMs: 300,
};

export function resolveDodgeDetectorConfig(
  overrides: Partial<DodgeDetectorConfig> = {},
): DodgeDetectorConfig {
  const config = { ...DEFAULT_DODGE_DETECTOR_CONFIG, ...overrides };
  if (
    config.lateralExit > config.lateralEnter ||
    config.leanExit > config.leanEnter ||
    config.verticalExit > config.verticalEnter
  ) {
    throw new Error('Dodge detector config: exit thresholds must not exceed enter thresholds');
  }
  return config;
}
