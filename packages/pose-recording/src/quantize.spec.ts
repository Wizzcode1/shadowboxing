import { describe, expect, it } from 'vitest';
import { quantize, quantizeTime } from './index';

describe('quantize', () => {
  it('rounds to 4 decimal places', () => {
    expect(quantize(0.123456)).toBe(0.1235);
    expect(quantize(0.12344)).toBe(0.1234);
    expect(quantize(-1.987654)).toBe(-1.9877);
    expect(quantize(3)).toBe(3);
  });

  it('normalizes negative zero', () => {
    expect(Object.is(quantize(-0.00001), 0)).toBe(true);
  });

  it('is idempotent', () => {
    const once = quantize(0.987654321);
    expect(quantize(once)).toBe(once);
  });
});

describe('quantizeTime', () => {
  it('rounds milliseconds to 1 decimal place', () => {
    expect(quantizeTime(33.3333)).toBe(33.3);
    expect(quantizeTime(66.66)).toBe(66.7);
    expect(quantizeTime(0)).toBe(0);
  });
});
