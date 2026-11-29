import {
  FrameLineSchema,
  LANDMARK_COUNT,
  LM_LENGTH,
  LM_PRESENCE_OFFSET,
  LM_STRIDE,
  WLM_LENGTH,
  WLM_STRIDE,
} from '@shadowboxing/pose-recording';
import { toPoseFrame, type PoseLandmarkLike, type PoseResultLike } from './to-pose-frame';

function makeLandmarks(withPresence: boolean): PoseLandmarkLike[] {
  return Array.from({ length: LANDMARK_COUNT }, (_, i) => ({
    x: 0.123456789 + i / 100,
    y: 0.987654321 - i / 100,
    z: -0.000049 * (i + 1),
    visibility: 0.75,
    ...(withPresence ? { presence: 0.99999 } : {}),
  }));
}

function makeResult(withPresence = false): PoseResultLike {
  return { landmarks: [makeLandmarks(withPresence)], worldLandmarks: [makeLandmarks(false)] };
}

const NO_PERSON: PoseResultLike = { landmarks: [], worldLandmarks: [] };

describe('toPoseFrame', () => {
  it('returns flat arrays of the contract lengths for a detected person', () => {
    const frame = toPoseFrame(makeResult(), 100);

    expect(frame.lm).toHaveLength(LM_LENGTH);
    expect(frame.wlm).toHaveLength(WLM_LENGTH);
  });

  it('lays out landmarks as [x, y, z, visibility, presence] and world landmarks as [x, y, z]', () => {
    const frame = toPoseFrame(makeResult(true), 0);
    const index = 2;

    expect(frame.lm?.slice(index * LM_STRIDE, (index + 1) * LM_STRIDE)).toEqual([
      0.1435, 0.9677, -0.0001, 0.75, 1,
    ]);
    expect(frame.wlm?.slice(index * WLM_STRIDE, (index + 1) * WLM_STRIDE)).toEqual([
      0.1435, 0.9677, -0.0001,
    ]);
  });

  it('quantizes coordinates to 4 decimals and time to 1 decimal', () => {
    const frame = toPoseFrame(makeResult(), 1234.5678);

    expect(frame.t).toBe(1234.6);
    expect(frame.lm?.[0]).toBe(0.1235);
    expect(frame.lm?.[1]).toBe(0.9877);
    expect(Object.is(frame.lm?.[2], 0)).toBe(true);
  });

  it('stores null presence when the model does not report it', () => {
    const frame = toPoseFrame(makeResult(false), 0);

    const presence = frame.lm?.filter((_, i) => i % LM_STRIDE === LM_PRESENCE_OFFSET);
    expect(presence).toHaveLength(LANDMARK_COUNT);
    expect(presence?.every((value) => value === null)).toBe(true);
  });

  it('returns null landmarks when no person is detected', () => {
    expect(toPoseFrame(NO_PERSON, 33.33)).toEqual({ t: 33.3, lm: null, wlm: null });
  });

  it('treats an incomplete landmark set as no person', () => {
    const result = makeResult();
    const frame = toPoseFrame({ ...result, landmarks: [makeLandmarks(false).slice(1)] }, 0);

    expect(frame.lm).toBeNull();
    expect(frame.wlm).toBeNull();
  });

  it('uses only the first pose', () => {
    const first = makeLandmarks(false);
    const second = first.map((point) => ({ ...point, x: 0.9 }));
    const frame = toPoseFrame({ landmarks: [first, second], worldLandmarks: [first, second] }, 0);

    expect(frame.lm?.[0]).toBe(0.1235);
  });

  it.each([
    ['person without presence', makeResult(false)],
    ['person with presence', makeResult(true)],
    ['no person', NO_PERSON],
  ])('produces a frame valid against the sbx-pose schema (%s)', (_, result) => {
    const frame = toPoseFrame(result, 16.67);

    expect(FrameLineSchema.safeParse({ type: 'frame', ...frame }).success).toBe(true);
  });
});
