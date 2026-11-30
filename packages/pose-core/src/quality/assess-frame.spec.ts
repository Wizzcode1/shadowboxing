import { describe, expect, it } from 'vitest';
import { POSE_LANDMARK } from '@shadowboxing/pose-recording';
import { makeSyntheticFrame, SYNTHETIC_DIMS } from '../../test/synthetic-frames';
import type { Calibration } from '../calibration/calibration';
import { assessFrame } from './assess-frame';

const calibration: Calibration = {
  S0: 200,
  H0: { px: 640, py: 200 },
  M0: { px: 640, py: 330 },
  lean0: 0,
  t0: 0,
  t1: 2000,
};

const codes = (...args: Parameters<typeof makeSyntheticFrame>) =>
  assessFrame(makeSyntheticFrame(...args), calibration, SYNTHETIC_DIMS).map((w) => w.code);

describe('assessFrame', () => {
  it('reports nothing for a well framed user', () => {
    expect(codes({ t: 0 })).toEqual([]);
  });

  it('reports only NO_PERSON for a frame without landmarks', () => {
    const warnings = assessFrame(
      makeSyntheticFrame({ t: 0, noPerson: true }),
      calibration,
      SYNTHETIC_DIMS,
    );
    expect(warnings).toEqual([{ code: 'NO_PERSON', level: 'critical' }]);
  });

  it('reports LOW_VISIBILITY when the nose or a shoulder is not visible', () => {
    expect(codes({ t: 0, visibility: { [POSE_LANDMARK.NOSE]: 0.3 } })).toEqual(['LOW_VISIBILITY']);
    expect(codes({ t: 0, visibility: { [POSE_LANDMARK.LEFT_SHOULDER]: 0.3 } })).toEqual([
      'LOW_VISIBILITY',
    ]);
    expect(codes({ t: 0, visibility: { [POSE_LANDMARK.NOSE]: 0.5 } })).toEqual([]);
  });

  it('reports HEAD_OUT_OF_FRAME when the nose reaches an image edge', () => {
    expect(codes({ t: 0, head: { px: 640, py: 5 } })).toEqual(['HEAD_OUT_OF_FRAME']);
    expect(codes({ t: 0, head: { px: 5, py: 200 } })).toEqual(['HEAD_OUT_OF_FRAME']);
    expect(codes({ t: 0, head: { px: 1275, py: 200 } })).toEqual(['HEAD_OUT_OF_FRAME']);
  });

  it('reports SHOULDERS_OUT_OF_FRAME when a shoulder reaches an image edge', () => {
    expect(codes({ t: 0, shoulderCenter: { px: 1200, py: 330 } })).toContain(
      'SHOULDERS_OUT_OF_FRAME',
    );
    expect(codes({ t: 0, shoulderCenter: { px: 640, py: 715 } })).toContain(
      'SHOULDERS_OUT_OF_FRAME',
    );
  });

  it('reports TOO_CLOSE and TOO_FAR from the shoulder width, like the calibration', () => {
    // 0.35 and 0.10 of the 1280 px width are 448 px and 128 px.
    expect(codes({ t: 0, shoulderWidthPx: 460 })).toEqual(['TOO_CLOSE']);
    expect(codes({ t: 0, shoulderWidthPx: 440 })).toEqual([]);
    expect(codes({ t: 0, shoulderWidthPx: 120 })).toEqual(['TOO_FAR']);
    expect(codes({ t: 0, shoulderWidthPx: 135 })).toEqual([]);
  });

  it('reports OFF_CENTER when the shoulders drift from the calibrated place', () => {
    // 0.25 of the width is 320 px.
    expect(codes({ t: 0, shoulderCenter: { px: 640 + 330, py: 330 } })).toEqual(['OFF_CENTER']);
    expect(codes({ t: 0, shoulderCenter: { px: 640 - 330, py: 330 } })).toEqual(['OFF_CENTER']);
    expect(codes({ t: 0, shoulderCenter: { px: 640 + 300, py: 330 } })).toEqual([]);
  });

  it('lists the most important warning first with its level', () => {
    const warnings = assessFrame(
      makeSyntheticFrame({
        t: 0,
        head: { px: 640, py: 5 },
        shoulderWidthPx: 460,
        shoulderCenter: { px: 640 + 330, py: 330 },
      }),
      calibration,
      SYNTHETIC_DIMS,
    );
    expect(warnings).toEqual([
      { code: 'HEAD_OUT_OF_FRAME', level: 'critical' },
      { code: 'TOO_CLOSE', level: 'warning' },
      { code: 'OFF_CENTER', level: 'warning' },
    ]);
  });

  describe('without a calibration', () => {
    const uncalibrated = (...args: Parameters<typeof makeSyntheticFrame>) =>
      assessFrame(makeSyntheticFrame(...args), null, SYNTHETIC_DIMS).map((w) => w.code);

    it('still reports the calibration-independent warnings', () => {
      expect(uncalibrated({ t: 0, noPerson: true })).toEqual(['NO_PERSON']);
      expect(uncalibrated({ t: 0, visibility: { [POSE_LANDMARK.NOSE]: 0 } })).toEqual([
        'LOW_VISIBILITY',
      ]);
      expect(uncalibrated({ t: 0, head: { px: 640, py: 5 } })).toEqual(['HEAD_OUT_OF_FRAME']);
      expect(uncalibrated({ t: 0, shoulderWidthPx: 460 })).toEqual(['TOO_CLOSE']);
      expect(uncalibrated({ t: 0, shoulderWidthPx: 120 })).toEqual(['TOO_FAR']);
    });

    it('does not report OFF_CENTER', () => {
      expect(uncalibrated({ t: 0, shoulderCenter: { px: 970, py: 330 } })).toEqual([]);
    });
  });

  it('honours config overrides', () => {
    const frame = makeSyntheticFrame({ t: 0, shoulderWidthPx: 300 });
    const codesFor = (overrides: Parameters<typeof assessFrame>[3]) =>
      assessFrame(frame, null, SYNTHETIC_DIMS, overrides).map((w) => w.code);
    expect(codesFor(undefined)).toEqual([]);
    expect(codesFor({ tooCloseRatio: 0.2 })).toEqual(['TOO_CLOSE']);
  });
});
