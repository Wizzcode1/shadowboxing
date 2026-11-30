import { describe, expect, it } from 'vitest';
import { clamp, percentileRank, roundShare } from './stats';

describe('percentileRank', () => {
  it('ranks distinct values from 0 to 1', () => {
    expect(percentileRank([10, 20, 30])).toEqual([0, 0.5, 1]);
  });

  it('keeps the input order', () => {
    expect(percentileRank([30, 10, 20])).toEqual([1, 0, 0.5]);
  });

  it('gives tied values the average rank', () => {
    expect(percentileRank([1, 1, 2])).toEqual([0.25, 0.25, 1]);
    expect(percentileRank([5, 5, 5, 5])).toEqual([0.5, 0.5, 0.5, 0.5]);
  });

  it('returns 0.5 for a single value', () => {
    expect(percentileRank([42])).toEqual([0.5]);
  });

  it('handles two values and an empty population', () => {
    expect(percentileRank([2, 1])).toEqual([1, 0]);
    expect(percentileRank([])).toEqual([]);
  });
});

describe('clamp and roundShare', () => {
  it('clamps to the range', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.4, 0, 1)).toBe(0.4);
  });

  it('rounds to 3 decimal places', () => {
    expect(roundShare(0.12345)).toBe(0.123);
    expect(roundShare(0.9996)).toBe(1);
  });
});
