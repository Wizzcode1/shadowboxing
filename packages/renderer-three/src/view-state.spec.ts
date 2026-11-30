import { describe, expect, it } from 'vitest';
import { isHighlighted, POSE_VIEW_STATES } from './view-state';

describe('isHighlighted', () => {
  it('lights up the figure only for dodges', () => {
    expect(POSE_VIEW_STATES.filter(isHighlighted)).toEqual(['DODGE_LEFT', 'DODGE_RIGHT', 'DUCK']);
  });
});
