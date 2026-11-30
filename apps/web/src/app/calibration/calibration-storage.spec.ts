import { describe, expect, it } from 'vitest';
import type { Calibration } from '@shadowboxing/pose-core';
import {
  CALIBRATION_STORAGE_KEY,
  browserStorage,
  isCalibration,
  loadCalibration,
  saveCalibration,
} from './calibration-storage';

const calibration: Calibration = {
  S0: 200,
  H0: { px: 640, py: 200 },
  M0: { px: 640, py: 330 },
  lean0: 1.5,
  t0: 3000,
  t1: 4950,
};

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const throwingStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

describe('calibration storage', () => {
  it('round-trips a calibration', () => {
    const storage = memoryStorage();
    saveCalibration(storage, calibration);
    expect(loadCalibration(storage)).toEqual(calibration);
  });

  it('removes the stored calibration when saving null', () => {
    const storage = memoryStorage();
    saveCalibration(storage, calibration);
    saveCalibration(storage, null);
    expect(storage.data.has(CALIBRATION_STORAGE_KEY)).toBe(false);
    expect(loadCalibration(storage)).toBeNull();
  });

  it('ignores missing, corrupt or malformed data', () => {
    expect(loadCalibration(memoryStorage())).toBeNull();
    expect(loadCalibration(memoryStorage({ [CALIBRATION_STORAGE_KEY]: '{oops' }))).toBeNull();
    expect(loadCalibration(memoryStorage({ [CALIBRATION_STORAGE_KEY]: '{"S0":1}' }))).toBeNull();
    expect(isCalibration({ ...calibration, S0: 0 })).toBe(false);
    expect(isCalibration({ ...calibration, H0: { px: 'x', py: 1 } })).toBe(false);
  });

  it('never throws when storage is unavailable', () => {
    expect(() => saveCalibration(throwingStorage, calibration)).not.toThrow();
    expect(() => saveCalibration(throwingStorage, null)).not.toThrow();
    expect(loadCalibration(throwingStorage)).toBeNull();
    expect(() => saveCalibration(null, calibration)).not.toThrow();
    expect(loadCalibration(null)).toBeNull();
  });

  it('survives a localStorage getter that throws', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('SecurityError');
      },
    });
    try {
      expect(browserStorage()).toBeNull();
    } finally {
      if (descriptor) {
        Object.defineProperty(globalThis, 'localStorage', descriptor);
      } else {
        Reflect.deleteProperty(globalThis, 'localStorage');
      }
    }
  });
});
