import { LANDMARK_COUNT, LM_STRIDE, POSE_LANDMARK, WLM_STRIDE } from '@shadowboxing/pose-recording';
import { describe, expect, it } from 'vitest';
import { buildSkeletonSegments, isJointVisible, POSE_CONNECTIONS } from './skeleton';

const MIN_VISIBILITY = 0.5;

/** Every landmark visible; world position of joint `i` is (i, 10 i, 100 i) to tell them apart. */
function makeFrame(visibility: (index: number) => number = () => 1) {
  const lm = Array.from({ length: LANDMARK_COUNT }, (_, i) => [
    0.5,
    0.5,
    0,
    visibility(i),
    1,
  ]).flat();
  const wlm = Array.from({ length: LANDMARK_COUNT }, (_, i) => [i, 10 * i, 100 * i]).flat();
  return { lm, wlm };
}

const key = (from: number, to: number) => `${from}-${to}`;

describe('POSE_CONNECTIONS', () => {
  it('connects valid, distinct landmarks without duplicates', () => {
    expect(POSE_CONNECTIONS).toHaveLength(35);
    const keys = new Set(POSE_CONNECTIONS.map(([a, b]) => key(Math.min(a, b), Math.max(a, b))));
    expect(keys.size).toBe(POSE_CONNECTIONS.length);
    for (const [from, to] of POSE_CONNECTIONS) {
      expect(from).not.toBe(to);
      for (const index of [from, to]) {
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(LANDMARK_COUNT);
      }
    }
  });

  it('reaches every landmark', () => {
    const used = new Set(POSE_CONNECTIONS.flat());
    expect(used.size).toBe(LANDMARK_COUNT);
  });
});

describe('buildSkeletonSegments', () => {
  it('returns every connection once for a fully visible pose', () => {
    const { lm, wlm } = makeFrame();
    const segments = buildSkeletonSegments(wlm, lm, MIN_VISIBILITY);

    expect(segments.map((s) => key(s.from, s.to))).toEqual(
      POSE_CONNECTIONS.map(([a, b]) => key(a, b)),
    );
  });

  it('takes the segment ends from the world landmarks', () => {
    const { lm, wlm } = makeFrame();
    const { LEFT_SHOULDER, LEFT_ELBOW } = POSE_LANDMARK;
    const segment = buildSkeletonSegments(wlm, lm, MIN_VISIBILITY).find(
      (s) => s.from === LEFT_SHOULDER && s.to === LEFT_ELBOW,
    );

    expect(segment?.start).toEqual({
      x: LEFT_SHOULDER,
      y: 10 * LEFT_SHOULDER,
      z: 100 * LEFT_SHOULDER,
    });
    expect(segment?.end).toEqual({ x: LEFT_ELBOW, y: 10 * LEFT_ELBOW, z: 100 * LEFT_ELBOW });
    expect(wlm.length).toBe(LANDMARK_COUNT * WLM_STRIDE);
  });

  it('skips every bone touching a joint below the visibility threshold', () => {
    const hidden = POSE_LANDMARK.LEFT_ELBOW;
    const { lm, wlm } = makeFrame((i) => (i === hidden ? 0.2 : 1));
    const segments = buildSkeletonSegments(wlm, lm, MIN_VISIBILITY);

    const touching = POSE_CONNECTIONS.filter(([a, b]) => a === hidden || b === hidden);
    expect(touching).toHaveLength(2);
    expect(segments).toHaveLength(POSE_CONNECTIONS.length - touching.length);
    expect(segments.some((s) => s.from === hidden || s.to === hidden)).toBe(false);
  });

  it('keeps joints exactly at the threshold', () => {
    const { lm, wlm } = makeFrame(() => MIN_VISIBILITY);
    expect(buildSkeletonSegments(wlm, lm, MIN_VISIBILITY)).toHaveLength(POSE_CONNECTIONS.length);
  });

  it('draws only the visible part of a partly occluded body', () => {
    const { LEFT_HIP, RIGHT_HIP } = POSE_LANDMARK;
    // Legs out of the frame: everything from the hips down is invisible.
    const { lm, wlm } = makeFrame((i) => (i > RIGHT_HIP ? 0 : 1));
    const segments = buildSkeletonSegments(wlm, lm, MIN_VISIBILITY);

    expect(segments.every((s) => s.from <= RIGHT_HIP && s.to <= RIGHT_HIP)).toBe(true);
    expect(segments.some((s) => s.from === LEFT_HIP && s.to === RIGHT_HIP)).toBe(true);
  });

  it('returns nothing without a person', () => {
    const { lm, wlm } = makeFrame();
    expect(buildSkeletonSegments(null, null, MIN_VISIBILITY)).toEqual([]);
    expect(buildSkeletonSegments(null, lm, MIN_VISIBILITY)).toEqual([]);
    expect(buildSkeletonSegments(wlm, null, MIN_VISIBILITY)).toEqual([]);
  });
});

describe('isJointVisible', () => {
  it('reads the visibility slot of the normalized landmark', () => {
    const { lm } = makeFrame((i) => (i === POSE_LANDMARK.NOSE ? 0.9 : 0.1));
    expect(lm[POSE_LANDMARK.NOSE * LM_STRIDE + 3]).toBe(0.9);
    expect(isJointVisible(lm, POSE_LANDMARK.NOSE, MIN_VISIBILITY)).toBe(true);
    expect(isJointVisible(lm, POSE_LANDMARK.LEFT_EYE, MIN_VISIBILITY)).toBe(false);
  });

  it('treats unknown indices and missing landmarks as invisible', () => {
    const { lm } = makeFrame();
    expect(isJointVisible(lm, -1, MIN_VISIBILITY)).toBe(false);
    expect(isJointVisible(lm, LANDMARK_COUNT, MIN_VISIBILITY)).toBe(false);
    expect(isJointVisible(null, 0, MIN_VISIBILITY)).toBe(false);
  });
});
