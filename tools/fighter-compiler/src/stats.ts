/** Decimal places of every share and parameter in fighters.v1.json (docs/mvp2-spec.md §5.6). */
export const OUTPUT_DECIMALS = 3;

export function roundShare(value: number): number {
  return Number(value.toFixed(OUTPUT_DECIMALS));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Percentile rank of every value in the population: `rank / (n − 1)` with 0-based ranks;
 * ties share the average rank, a single value gets 0.5. The result keeps the input order.
 */
export function percentileRank(values: readonly number[]): number[] {
  const n = values.length;
  if (n === 1) {
    return [0.5];
  }
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const ranks = new Array<number>(n).fill(0);
  let start = 0;
  while (start < n) {
    let end = start;
    while (end + 1 < n && order[end + 1]!.value === order[start]!.value) {
      end += 1;
    }
    const averageRank = (start + end) / 2;
    for (let k = start; k <= end; k += 1) {
      ranks[order[k]!.index] = averageRank / (n - 1);
    }
    start = end + 1;
  }
  return ranks;
}
