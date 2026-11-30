import type { Calibration } from '@shadowboxing/pose-core';

export const CALIBRATION_STORAGE_KEY = 'shadowboxing.calibration.v1';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPoint(value: unknown): boolean {
  const point = value as { px?: unknown; py?: unknown } | null;
  return !!point && isFiniteNumber(point.px) && isFiniteNumber(point.py);
}

export function isCalibration(value: unknown): value is Calibration {
  const c = value as Partial<Record<keyof Calibration, unknown>> | null;
  return (
    typeof c === 'object' &&
    c !== null &&
    isFiniteNumber(c.S0) &&
    c.S0 > 0 &&
    isPoint(c.H0) &&
    isPoint(c.M0) &&
    isFiniteNumber(c.lean0) &&
    isFiniteNumber(c.t0) &&
    isFiniteNumber(c.t1)
  );
}

/** Returns the stored calibration, or `null` when missing, corrupt or storage is unavailable. */
export function loadCalibration(storage: Pick<Storage, 'getItem'> | null): Calibration | null {
  try {
    const raw = storage?.getItem(CALIBRATION_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isCalibration(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCalibration(
  storage: Pick<Storage, 'setItem' | 'removeItem'> | null,
  calibration: Calibration | null,
): void {
  try {
    if (calibration) {
      storage?.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(calibration));
    } else {
      storage?.removeItem(CALIBRATION_STORAGE_KEY);
    }
  } catch {
    // Storage may be blocked or full; the calibration then lives only until the page is closed.
  }
}

/** `localStorage`, or `null` when even touching it throws (blocked cookies, sandboxed frames). */
export function browserStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
