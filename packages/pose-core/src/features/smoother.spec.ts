import { describe, expect, it } from 'vitest';
import { DEFAULT_FEATURE_CONFIG, resolveFeatureConfig } from './config';
import type { Features } from './features';
import { OneEuroFilter } from './one-euro';
import { createFeatureSmoother } from './smoother';

const at = (t: number, values: Partial<Omit<Features, 't'>> = {}): Features => ({
  t,
  lateral: 0,
  vertical: 0,
  lean: 0,
  shoulderLateral: 0,
  ...values,
});

describe('createFeatureSmoother', () => {
  it('keeps constant features constant and preserves the timestamp', () => {
    const smoother = createFeatureSmoother();
    const input = { lateral: 0.1, vertical: -0.2, lean: 3, shoulderLateral: 0.05 };
    for (let i = 0; i < 30; i += 1) {
      const output = smoother.update(at(i * 33.3, input));
      expect(output).toEqual({
        t: i * 33.3,
        lateral: expect.closeTo(0.1, 12),
        vertical: expect.closeTo(-0.2, 12),
        lean: expect.closeTo(3, 12),
        shoulderLateral: expect.closeTo(0.05, 12),
      });
    }
  });

  it('filters every feature independently with the configured One Euro parameters', () => {
    const smoothing = { minCutoff: 1, beta: 0.5, dCutoff: 1 };
    const smoother = createFeatureSmoother({ smoothing });
    const reference = new OneEuroFilter(smoothing);
    reference.filter(0, 0);

    smoother.update(at(0));
    const output = smoother.update(at(100, { vertical: 1 }));
    expect(output?.vertical).toBeCloseTo(reference.filter(1, 100), 12);
    expect(output?.lateral).toBe(0);
    expect(output?.lean).toBe(0);
    expect(output?.shoulderLateral).toBe(0);
  });

  it('smooths a jump instead of passing it through', () => {
    const smoother = createFeatureSmoother();
    smoother.update(at(0));
    const output = smoother.update(at(33.3, { lateral: 0.5 }));
    expect(output?.lateral).toBeGreaterThan(0);
    expect(output?.lateral).toBeLessThan(0.5);
  });

  it('returns null and resets the filters after a frame without features', () => {
    const smoother = createFeatureSmoother();
    smoother.update(at(0));
    smoother.update(at(33.3, { lateral: 0.2 }));
    expect(smoother.update(null)).toBeNull();
    expect(smoother.update(at(66.7, { lateral: 0.5 }))?.lateral).toBe(0.5);
  });

  it('starts over after an explicit reset', () => {
    const smoother = createFeatureSmoother();
    smoother.update(at(0));
    smoother.reset();
    expect(smoother.update(at(33.3, { lean: 9 }))?.lean).toBe(9);
  });
});

describe('resolveFeatureConfig', () => {
  it('uses the spec defaults', () => {
    expect(resolveFeatureConfig()).toEqual({
      minVisibility: 0.5,
      smoothing: { minCutoff: 1.0, beta: 0.02, dCutoff: 1.0 },
    });
  });

  it('merges partial smoothing overrides', () => {
    expect(resolveFeatureConfig({ smoothing: { beta: 0.1 } }).smoothing).toEqual({
      ...DEFAULT_FEATURE_CONFIG.smoothing,
      beta: 0.1,
    });
  });
});
