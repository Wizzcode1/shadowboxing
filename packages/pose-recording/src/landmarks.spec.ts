import { describe, expect, it } from 'vitest';
import {
  LANDMARK_COUNT,
  LM_LENGTH,
  LM_STRIDE,
  POSE_LANDMARK,
  WLM_LENGTH,
  WLM_STRIDE,
} from './index';

describe('POSE_LANDMARK', () => {
  it('maps 33 unique names to indices 0..32', () => {
    const indices = Object.values(POSE_LANDMARK).sort((a, b) => a - b);
    expect(indices).toEqual(Array.from({ length: LANDMARK_COUNT }, (_, i) => i));
    expect(POSE_LANDMARK.NOSE).toBe(0);
    expect(POSE_LANDMARK.LEFT_SHOULDER).toBe(11);
    expect(POSE_LANDMARK.RIGHT_FOOT_INDEX).toBe(32);
  });

  it('defines strides and flat array lengths', () => {
    expect(LM_STRIDE).toBe(5);
    expect(WLM_STRIDE).toBe(3);
    expect(LM_LENGTH).toBe(165);
    expect(WLM_LENGTH).toBe(99);
  });
});
