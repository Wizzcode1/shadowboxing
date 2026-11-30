import { describe, expect, it } from 'vitest';
import { LM_STRIDE, POSE_LANDMARK, type PoseFrame } from '@shadowboxing/pose-recording';
import {
  makeSyntheticFrame,
  makeSyntheticFrames,
  SYNTHETIC_DIMS,
  type SyntheticPoseOptions,
} from '../../test/synthetic-frames';
import { calibrate, type Calibration } from '../calibration/calibration';
import { extractFeatures, FEATURE_KEYS } from './features';

function calibrateFrames(frames: PoseFrame[]): Calibration {
  const result = calibrate(frames, SYNTHETIC_DIMS);
  if (!result.ok) {
    throw new Error(`calibration failed: ${result.reason}`);
  }
  return result.calibration;
}

// Baseline: head (640, 200), shoulder center (640, 330), S0 = 200 px, lean0 = 0.
const calibration = calibrateFrames(makeSyntheticFrames(2000));
const features = (options: Omit<SyntheticPoseOptions, 't'>) =>
  extractFeatures(makeSyntheticFrame({ t: 5000, ...options }), calibration, SYNTHETIC_DIMS);

/** Scales the pose in image pixels around the image center, as if the user stepped back. */
function scaleFrame(frame: PoseFrame, factor: number): PoseFrame {
  const lm = frame.lm?.map((value, index) => {
    const offset = index % LM_STRIDE;
    return offset === 0 || offset === 1 ? 0.5 + ((value as number) - 0.5) * factor : value;
  });
  return { ...frame, lm: lm ?? null };
}

describe('extractFeatures', () => {
  it('is zero in the calibrated pose and carries the frame timestamp', () => {
    expect(features({})).toEqual({
      t: 5000,
      lateral: expect.closeTo(0, 9),
      vertical: expect.closeTo(0, 9),
      lean: expect.closeTo(0, 9),
      shoulderLateral: expect.closeTo(0, 9),
    });
  });

  it('reports a head shift towards increasing x as positive lateral (user left)', () => {
    expect(features({ head: { px: 690, py: 200 } })?.lateral).toBeCloseTo(0.25);
    expect(features({ head: { px: 590, py: 200 } })?.lateral).toBeCloseTo(-0.25);
  });

  it('reports a head shift towards increasing y as positive vertical (down)', () => {
    expect(features({ head: { px: 640, py: 260 } })?.vertical).toBeCloseTo(0.3);
    expect(features({ head: { px: 640, py: 160 } })?.vertical).toBeCloseTo(-0.2);
  });

  it('reports shoulder shift in S0 units and lean in degrees relative to the baseline', () => {
    const shifted = features({ shoulderCenter: { px: 680, py: 330 }, leanDeg: 12 });
    expect(shifted?.shoulderLateral).toBeCloseTo(0.2);
    expect(shifted?.lean).toBeCloseTo(12);
    expect(shifted?.lateral).toBeCloseTo(0);

    const leaning = calibrateFrames(makeSyntheticFrames(2000, () => ({ leanDeg: 5 })));
    const frame = makeSyntheticFrame({ t: 0, leanDeg: -3 });
    expect(extractFeatures(frame, leaning, SYNTHETIC_DIMS)?.lean).toBeCloseTo(-8);
  });

  it('does not depend on the distance to the camera', () => {
    const calibrationFrames = makeSyntheticFrames(2000);
    const pose = makeSyntheticFrame({
      t: 4000,
      head: { px: 700, py: 250 },
      shoulderCenter: { px: 660, py: 340 },
      leanDeg: 7,
    });
    const near = extractFeatures(pose, calibrateFrames(calibrationFrames), SYNTHETIC_DIMS);
    const far = extractFeatures(
      scaleFrame(pose, 0.5),
      calibrateFrames(calibrationFrames.map((frame) => scaleFrame(frame, 0.5))),
      SYNTHETIC_DIMS,
    );

    expect(near).not.toBeNull();
    expect(far).not.toBeNull();
    for (const key of FEATURE_KEYS) {
      expect(Math.abs(far![key] - near![key]), key).toBeLessThan(1e-6);
    }
    expect(Math.abs(near!.lateral)).toBeGreaterThan(0.1);
  });

  it('returns null when the nose or a shoulder is below visibility 0.5', () => {
    const { NOSE, LEFT_SHOULDER, RIGHT_SHOULDER } = POSE_LANDMARK;
    expect(features({ visibility: { [NOSE]: 0.49 } })).toBeNull();
    expect(features({ visibility: { [LEFT_SHOULDER]: 0.3 } })).toBeNull();
    expect(features({ visibility: { [RIGHT_SHOULDER]: 0.1 } })).toBeNull();
    expect(features({ visibility: { [NOSE]: 0.5, [LEFT_SHOULDER]: 0.5 } })).not.toBeNull();
  });

  it('returns null without a person or without world landmarks', () => {
    expect(features({ noPerson: true })).toBeNull();
    const frame = makeSyntheticFrame({ t: 0 });
    expect(extractFeatures({ ...frame, wlm: null }, calibration, SYNTHETIC_DIMS)).toBeNull();
  });

  it('falls back to the nose when the ears are not visible', () => {
    const result = features({ visibility: { [POSE_LANDMARK.RIGHT_EAR]: 0.2 } });
    expect(result?.lateral).toBeCloseTo(0);
    expect(result?.vertical).toBeCloseTo(0);
  });

  it('accepts a visibility threshold override', () => {
    const frame = makeSyntheticFrame({ t: 0, visibility: { [POSE_LANDMARK.NOSE]: 0.4 } });
    expect(extractFeatures(frame, calibration, SYNTHETIC_DIMS)).toBeNull();
    expect(
      extractFeatures(frame, calibration, SYNTHETIC_DIMS, { minVisibility: 0.3 }),
    ).not.toBeNull();
  });
});
