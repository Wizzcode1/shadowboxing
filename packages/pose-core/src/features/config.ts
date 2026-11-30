/** One Euro filter parameters (Casiez et al., 2012); cutoffs in Hz. */
export interface OneEuroParams {
  /** Cutoff at zero speed; lower = less jitter, more lag. */
  minCutoff: number;
  /** Speed coefficient; higher = less lag on fast movement. */
  beta: number;
  /** Cutoff of the derivative low-pass filter. */
  dCutoff: number;
}

/** Feature extraction and smoothing settings (docs/mvp1-spec.md §5). */
export interface FeatureConfig {
  /** Nose and shoulders must reach this `visibility`; ears below it are ignored. */
  minVisibility: number;
  /** Applied to every feature by the smoother. */
  smoothing: OneEuroParams;
}

export const DEFAULT_FEATURE_CONFIG: FeatureConfig = {
  minVisibility: 0.5,
  smoothing: { minCutoff: 1.0, beta: 0.02, dCutoff: 1.0 },
};

export interface FeatureConfigOverrides {
  minVisibility?: number;
  smoothing?: Partial<OneEuroParams>;
}

export function resolveFeatureConfig(overrides: FeatureConfigOverrides = {}): FeatureConfig {
  return {
    minVisibility: overrides.minVisibility ?? DEFAULT_FEATURE_CONFIG.minVisibility,
    smoothing: { ...DEFAULT_FEATURE_CONFIG.smoothing, ...overrides.smoothing },
  };
}
