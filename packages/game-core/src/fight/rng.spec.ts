import { describe, expect, it } from 'vitest';
import { createRng, pickWeighted } from './rng';

describe('createRng', () => {
  it('produces the same sequence for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 50 }, () => a.next());
    const seqB = Array.from({ length: 50 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = createRng(1);
    const b = createRng(2);
    expect(Array.from({ length: 10 }, () => a.next())).not.toEqual(
      Array.from({ length: 10 }, () => b.next()),
    );
  });

  it('stays within [0, 1) with a roughly uniform mean', () => {
    const rng = createRng(7);
    let sum = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const value = rng.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      sum += value;
    }
    expect(sum / n).toBeCloseTo(0.5, 1);
  });

  it('treats the seed as an unsigned 32-bit integer', () => {
    expect(createRng(-1).next()).toBe(createRng(0xffffffff).next());
  });
});

describe('pickWeighted', () => {
  it('follows the weights', () => {
    const rng = createRng(123);
    const weights = [1, 3, 6];
    const counts = [0, 0, 0];
    const n = 20000;
    for (let i = 0; i < n; i++) counts[pickWeighted(rng, weights)]!++;
    expect(counts[0]! / n).toBeCloseTo(0.1, 1);
    expect(counts[1]! / n).toBeCloseTo(0.3, 1);
    expect(counts[2]! / n).toBeCloseTo(0.6, 1);
  });

  it('never picks zero-weight entries', () => {
    const rng = createRng(5);
    for (let i = 0; i < 2000; i++) {
      expect(pickWeighted(rng, [0, 2, 0, 1, 0])).toSatisfy((index: number) => index === 1 || index === 3);
    }
  });

  it('returns the last positive index when the draw reaches the total', () => {
    expect(pickWeighted({ next: () => 0.9999999999999999 }, [1, 1, 0])).toBe(1);
  });

  it('rejects invalid weights', () => {
    const rng = createRng(1);
    expect(() => pickWeighted(rng, [])).toThrow(RangeError);
    expect(() => pickWeighted(rng, [0, 0])).toThrow(RangeError);
    expect(() => pickWeighted(rng, [1, -1])).toThrow(RangeError);
    expect(() => pickWeighted(rng, [1, Number.NaN])).toThrow(RangeError);
  });
});
