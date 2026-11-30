import { resolveFeatureConfig, type FeatureConfigOverrides } from './config';
import { FEATURE_KEYS, type FeatureKey, type Features } from './features';
import { OneEuroFilter } from './one-euro';

export interface FeatureSmoother {
  /** Smooths the next frame's features; `null` (no features) resets all filters and yields `null`. */
  update(features: Features | null): Features | null;
  reset(): void;
}

/** Applies a separate One Euro filter to every feature. */
export function createFeatureSmoother(overrides?: FeatureConfigOverrides): FeatureSmoother {
  const { smoothing } = resolveFeatureConfig(overrides);
  const filters = Object.fromEntries(
    FEATURE_KEYS.map((key) => [key, new OneEuroFilter(smoothing)]),
  ) as Record<FeatureKey, OneEuroFilter>;
  const reset = () => FEATURE_KEYS.forEach((key) => filters[key].reset());

  return {
    update(features) {
      if (!features) {
        reset();
        return null;
      }
      const smoothed: Features = { ...features };
      for (const key of FEATURE_KEYS) {
        smoothed[key] = filters[key].filter(features[key], features.t);
      }
      return smoothed;
    },
    reset,
  };
}
