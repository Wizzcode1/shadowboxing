export interface Rng {
  /** Uniform value in [0, 1). */
  next(): number;
}

/** mulberry32: small 32-bit PRNG, fully determined by the seed. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** Returns the index drawn with probability proportional to its weight. */
export function pickWeighted(rng: Rng, weights: readonly number[]): number {
  let total = 0;
  for (const weight of weights) {
    if (!(weight >= 0) || !Number.isFinite(weight)) {
      throw new RangeError(`weights must be finite and non-negative (got ${weight})`);
    }
    total += weight;
  }
  if (total <= 0) {
    throw new RangeError('weights must have a positive sum');
  }

  const target = rng.next() * total;
  let cumulative = 0;
  let lastPositive = -1;
  for (let index = 0; index < weights.length; index++) {
    const weight = weights[index] ?? 0;
    if (weight <= 0) continue;
    cumulative += weight;
    lastPositive = index;
    if (target < cumulative) return index;
  }
  // Floating-point rounding can leave target == total; fall back to the last candidate.
  return lastPositive;
}
