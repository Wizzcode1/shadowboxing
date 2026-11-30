import type { PoseFrame } from '@shadowboxing/pose-recording';
import type { Calibration } from '../calibration/calibration';
import { readUpperBody, worldLean, type ImageDimensions } from '../geometry';
import { resolveFeatureConfig, type FeatureConfigOverrides } from './config';

/** Dodge signals relative to the calibration baseline (docs/mvp1-spec.md §5). */
export interface Features {
  /** Frame timestamp (ms). */
  t: number;
  /** Head shift in units of `S0`; positive = towards the user's left. */
  lateral: number;
  /** Head shift in units of `S0`; positive = down. */
  vertical: number;
  /** Trunk lean relative to `lean0` in degrees; positive = towards the user's left. */
  lean: number;
  /** Shoulder midpoint shift in units of `S0`; positive = towards the user's left. */
  shoulderLateral: number;
}

export const FEATURE_KEYS = ['lateral', 'vertical', 'lean', 'shoulderLateral'] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

/** Returns `null` when the nose, a shoulder or the world landmarks are missing. */
export function extractFeatures(
  frame: PoseFrame,
  calibration: Calibration,
  dims: ImageDimensions,
  overrides?: FeatureConfigOverrides,
): Features | null {
  const config = resolveFeatureConfig(overrides);
  const body = readUpperBody(frame, dims, config.minVisibility);
  const lean = worldLean(frame.wlm);
  if (!body || lean === null) {
    return null;
  }
  const { S0, H0, M0, lean0 } = calibration;
  return {
    t: frame.t,
    lateral: (body.head.px - H0.px) / S0,
    vertical: (body.head.py - H0.py) / S0,
    lean: lean - lean0,
    shoulderLateral: (body.shoulderMid.px - M0.px) / S0,
  };
}
