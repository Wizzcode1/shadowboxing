const COORDINATE_FACTOR = 1e4;
const TIME_FACTOR = 10;

function roundTo(n: number, factor: number): number {
  const rounded = Math.round(n * factor) / factor;
  // Normalize -0 so serialized and in-memory values compare equal.
  return rounded === 0 ? 0 : rounded;
}

/** Rounds a landmark value to 4 decimal places (ADR-0007). */
export function quantize(n: number): number {
  return roundTo(n, COORDINATE_FACTOR);
}

/** Rounds a timestamp in ms to 1 decimal place (ADR-0007). */
export function quantizeTime(t: number): number {
  return roundTo(t, TIME_FACTOR);
}
