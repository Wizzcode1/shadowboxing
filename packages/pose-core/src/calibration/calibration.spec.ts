import { describe, expect, it } from 'vitest';
import { POSE_LANDMARK } from '@shadowboxing/pose-recording';
import { makeSyntheticFrames, SYNTHETIC_DIMS } from '../../test/synthetic-frames';
import { calibrate, calibrateFromRecording } from './calibration';

const still = (durationMs = 2000) => makeSyntheticFrames(durationMs);

describe('calibrate', () => {
  it('computes S0, H0, M0 and lean0 for a still user', () => {
    const result = calibrate(still(), SYNTHETIC_DIMS);
    if (!result.ok) {
      throw new Error(`expected success, got ${result.reason}`);
    }
    const { calibration, quality, warnings } = result;
    expect(calibration.S0).toBeCloseTo(200);
    expect(calibration.H0.px).toBeCloseTo(640);
    expect(calibration.H0.py).toBeCloseTo(200);
    expect(calibration.M0.px).toBeCloseTo(640);
    expect(calibration.M0.py).toBeCloseTo(330);
    expect(calibration.lean0).toBeCloseTo(0);
    expect(calibration.t0).toBe(0);
    expect(calibration.t1).toBeCloseTo(2000, -1);
    expect(quality.visibleFraction).toBe(1);
    expect(quality.headStdRatio).toBeCloseTo(0);
    expect(warnings).toEqual([]);
  });

  it('uses medians, so single outlier frames do not shift the baseline', () => {
    const frames = makeSyntheticFrames(2000, (_t, index) =>
      index === 10 ? { head: { px: 900, py: 100 }, shoulderWidthPx: 300 } : {},
    );
    const result = calibrate(frames, SYNTHETIC_DIMS);
    expect(result.ok).toBe(false);

    const relaxed = calibrate(frames, SYNTHETIC_DIMS, { maxHeadStdRatio: 1 });
    if (!relaxed.ok) {
      throw new Error('expected success');
    }
    expect(relaxed.calibration.S0).toBeCloseTo(200);
    expect(relaxed.calibration.H0.px).toBeCloseTo(640);
  });

  it('converts normalized coordinates to pixels before measuring distances', () => {
    const frames = makeSyntheticFrames(2000, () => ({
      head: { px: 300, py: 120 },
      shoulderCenter: { px: 310, py: 260 },
      shoulderWidthPx: 240,
    }));
    const result = calibrate(frames, SYNTHETIC_DIMS);
    if (!result.ok) {
      throw new Error('expected success');
    }
    expect(result.calibration.S0).toBeCloseTo(240);
    expect(result.calibration.H0).toEqual({ px: expect.closeTo(300), py: expect.closeTo(120) });
    expect(result.calibration.M0).toEqual({ px: expect.closeTo(310), py: expect.closeTo(260) });
  });

  it('reports lean towards the user left as positive', () => {
    const leaning = (leanDeg: number) =>
      calibrate(
        makeSyntheticFrames(2000, () => ({ leanDeg })),
        SYNTHETIC_DIMS,
      );
    const left = leaning(8);
    const right = leaning(-8);
    if (!left.ok || !right.ok) {
      throw new Error('expected success');
    }
    expect(left.calibration.lean0).toBeCloseTo(8);
    expect(right.calibration.lean0).toBeCloseTo(-8);
  });

  it('falls back to the nose when the ears are not visible', () => {
    const frames = makeSyntheticFrames(2000, () => ({
      visibility: { [POSE_LANDMARK.LEFT_EAR]: 0.1 },
    }));
    const result = calibrate(frames, SYNTHETIC_DIMS);
    expect(result.ok).toBe(true);
  });

  it('fails with TOO_MUCH_MOVEMENT when the head moves above the threshold', () => {
    const frames = makeSyntheticFrames(2000, (t) => ({
      head: { px: 640 + 40 * Math.sin((t / 1000) * 2 * Math.PI), py: 200 },
    }));
    expect(calibrate(frames, SYNTHETIC_DIMS)).toEqual({
      ok: false,
      reason: 'TOO_MUCH_MOVEMENT',
      warnings: [],
    });
  });

  it('accepts small head movement below the threshold', () => {
    const frames = makeSyntheticFrames(2000, (t) => ({
      head: { px: 640 + 6 * Math.sin((t / 1000) * 2 * Math.PI), py: 200 },
    }));
    expect(calibrate(frames, SYNTHETIC_DIMS).ok).toBe(true);
  });

  it('fails with LOW_VISIBILITY when the shoulders are not visible', () => {
    const frames = makeSyntheticFrames(2000, () => ({
      visibility: { [POSE_LANDMARK.LEFT_SHOULDER]: 0.3 },
    }));
    expect(calibrate(frames, SYNTHETIC_DIMS)).toEqual({
      ok: false,
      reason: 'LOW_VISIBILITY',
      warnings: [],
    });
  });

  it('fails with LOW_VISIBILITY when the nose is not visible', () => {
    const frames = makeSyntheticFrames(2000, () => ({
      visibility: { [POSE_LANDMARK.NOSE]: 0.59 },
    }));
    expect(calibrate(frames, SYNTHETIC_DIMS)).toMatchObject({ reason: 'LOW_VISIBILITY' });
  });

  it('requires 90% of frames to be usable', () => {
    const withGaps = (every: number) =>
      calibrate(
        makeSyntheticFrames(2000, (_t, index) => ({ noPerson: index % every === 0 })),
        SYNTHETIC_DIMS,
      );
    expect(withGaps(5)).toMatchObject({ ok: false, reason: 'LOW_VISIBILITY' });
    expect(withGaps(20).ok).toBe(true);
  });

  it('fails with NOT_ENOUGH_FRAMES for an empty or too short window', () => {
    expect(calibrate([], SYNTHETIC_DIMS)).toEqual({
      ok: false,
      reason: 'NOT_ENOUGH_FRAMES',
      warnings: [],
    });
    expect(calibrate(still(1400), SYNTHETIC_DIMS)).toMatchObject({
      ok: false,
      reason: 'NOT_ENOUGH_FRAMES',
    });
    expect(calibrate(still(1500), SYNTHETIC_DIMS).ok).toBe(true);
  });

  it('warns when the user stands too close or too far', () => {
    const atWidth = (shoulderWidthPx: number) =>
      calibrate(
        makeSyntheticFrames(2000, () => ({ shoulderWidthPx })),
        SYNTHETIC_DIMS,
      );
    expect(atWidth(500)).toMatchObject({ ok: true, warnings: ['TOO_CLOSE'] });
    expect(atWidth(100)).toMatchObject({ ok: true, warnings: ['TOO_FAR'] });
    expect(atWidth(200)).toMatchObject({ ok: true, warnings: [] });
  });

  it('keeps distance warnings on movement failures', () => {
    const frames = makeSyntheticFrames(2000, (t) => ({
      shoulderWidthPx: 500,
      head: { px: 640 + 100 * Math.sin((t / 1000) * 2 * Math.PI), py: 200 },
    }));
    expect(calibrate(frames, SYNTHETIC_DIMS)).toEqual({
      ok: false,
      reason: 'TOO_MUCH_MOVEMENT',
      warnings: ['TOO_CLOSE'],
    });
  });

  it('accepts threshold overrides', () => {
    expect(calibrate(still(1000), SYNTHETIC_DIMS, { minWindowMs: 900 }).ok).toBe(true);
  });
});

describe('calibrateFromRecording', () => {
  const header = { ...SYNTHETIC_DIMS };

  it('uses the 4.0–6.0 s window and ignores movement outside of it', () => {
    const frames = makeSyntheticFrames(7000, (t) =>
      t < 4000 || t > 6000 ? { head: { px: 400, py: 100 } } : {},
    );
    const result = calibrateFromRecording({ header, frames });
    if (!result.ok) {
      throw new Error(`expected success, got ${result.reason}`);
    }
    expect(result.calibration.t0).toBeGreaterThanOrEqual(4000);
    expect(result.calibration.t1).toBeLessThanOrEqual(6000);
    expect(result.calibration.H0.px).toBeCloseTo(640);
  });

  it('fails with NOT_ENOUGH_FRAMES for recordings shorter than the window needs', () => {
    expect(calibrateFromRecording({ header, frames: makeSyntheticFrames(1500) })).toMatchObject({
      ok: false,
      reason: 'NOT_ENOUGH_FRAMES',
    });
    expect(calibrateFromRecording({ header, frames: makeSyntheticFrames(5000) })).toMatchObject({
      ok: false,
      reason: 'NOT_ENOUGH_FRAMES',
    });
  });
});
