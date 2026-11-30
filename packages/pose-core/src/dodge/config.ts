/** Dodge state machine thresholds (docs/mvp1-spec.md §6); features are in units of `S0`. */
export interface DodgeDetectorConfig {
  /** A side dodge starts when `lateral` stays at or beyond this distance for `minDurationMs`. */
  lateralEnter: number;
  /** A side dodge ends when `lateral` drops below this distance (hysteresis). */
  lateralExit: number;
  /** A duck starts when `vertical` stays at or above this value for `minDurationMs`. */
  verticalEnter: number;
  /** A duck ends when `vertical` drops below this value (hysteresis). */
  verticalExit: number;
  /** How long an enter threshold must be exceeded without interruption. */
  minDurationMs: number;
  /** Frames without features for longer than this yield `TRACKING_LOST`. */
  trackingLostMs: number;
}

export const DEFAULT_DODGE_DETECTOR_CONFIG: DodgeDetectorConfig = {
  lateralEnter: 0.35,
  lateralExit: 0.2,
  verticalEnter: 0.3,
  verticalExit: 0.15,
  minDurationMs: 60,
  trackingLostMs: 300,
};

export function resolveDodgeDetectorConfig(
  overrides: Partial<DodgeDetectorConfig> = {},
): DodgeDetectorConfig {
  const config = { ...DEFAULT_DODGE_DETECTOR_CONFIG, ...overrides };
  if (config.lateralExit > config.lateralEnter || config.verticalExit > config.verticalEnter) {
    throw new Error('Dodge detector config: exit thresholds must not exceed enter thresholds');
  }
  return config;
}
