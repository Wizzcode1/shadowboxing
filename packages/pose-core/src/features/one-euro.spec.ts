import { describe, expect, it } from 'vitest';
import { OneEuroFilter } from './one-euro';

describe('OneEuroFilter', () => {
  it('passes the first sample through and keeps a constant signal constant', () => {
    const filter = new OneEuroFilter({ minCutoff: 1, beta: 0.02, dCutoff: 1 });
    for (let i = 0; i < 100; i += 1) {
      expect(filter.filter(0.42, i * 33.3)).toBeCloseTo(0.42, 12);
    }
  });

  it('matches values computed by hand from the reference formula', () => {
    // alpha(fc, dt) = 1 / (1 + tau / dt), tau = 1 / (2*pi*fc); dt = 0.1 s:
    // aD = 0.385869545; step 1: dx = aD * 10 = 3.858695451, fc = 1 + 0.5 * dx = 2.929347725,
    // a = 0.647957170 -> x = 0.647957170; step 2: dx = 3.728168461, fc = 2.864084230,
    // a = 0.642800654 -> x = 0.874250531; step 3: dx = 2.774810696 -> x = 0.949701239.
    const filter = new OneEuroFilter({ minCutoff: 1, beta: 0.5, dCutoff: 1 });
    expect(filter.filter(0, 0)).toBe(0);
    expect(filter.filter(1, 100)).toBeCloseTo(0.64795717, 8);
    expect(filter.filter(1, 200)).toBeCloseTo(0.874250531, 8);
    expect(filter.filter(1, 300)).toBeCloseTo(0.949701239, 8);
  });

  it('reduces to an exponential moving average with beta = 0', () => {
    const filter = new OneEuroFilter({ minCutoff: 1, beta: 0, dCutoff: 1 });
    const a = 0.385869545; // alpha(1 Hz, 0.1 s)
    filter.filter(0, 0);
    expect(filter.filter(1, 100)).toBeCloseTo(a, 8);
    expect(filter.filter(1, 200)).toBeCloseTo(a + (1 - a) * a, 8);
  });

  it('tracks a step: lags at first, then converges to the new value', () => {
    const filter = new OneEuroFilter({ minCutoff: 1, beta: 0.02, dCutoff: 1 });
    filter.filter(0, 0);
    const outputs = Array.from({ length: 60 }, (_, i) => filter.filter(1, (i + 1) * 33.3));
    expect(outputs[0]).toBeGreaterThan(0);
    expect(outputs[0]).toBeLessThan(1);
    outputs.slice(1).forEach((value, i) => expect(value).toBeGreaterThanOrEqual(outputs[i]!));
    expect(outputs.at(-1)).toBeGreaterThan(0.99);
  });

  it('follows fast movement more closely with a higher beta', () => {
    const run = (beta: number) => {
      const filter = new OneEuroFilter({ minCutoff: 1, beta, dCutoff: 1 });
      filter.filter(0, 0);
      return filter.filter(1, 33.3);
    };
    expect(run(1)).toBeGreaterThan(run(0));
  });

  it('ignores samples that do not advance time', () => {
    const filter = new OneEuroFilter({ minCutoff: 1, beta: 0, dCutoff: 1 });
    filter.filter(0, 0);
    const value = filter.filter(1, 100);
    expect(filter.filter(5, 100)).toBe(value);
    expect(filter.filter(5, 50)).toBe(value);
  });

  it('starts over after reset', () => {
    const filter = new OneEuroFilter({ minCutoff: 1, beta: 0, dCutoff: 1 });
    filter.filter(0, 0);
    filter.filter(1, 100);
    filter.reset();
    expect(filter.filter(7, 200)).toBe(7);
  });
});
