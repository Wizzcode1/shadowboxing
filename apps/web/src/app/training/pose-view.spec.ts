import type { DodgeState, Features } from '@shadowboxing/pose-core';
import { POSE_VIEW_STATES } from '@shadowboxing/renderer-three';
import { toPoseViewState } from './pose-view';

const features = (lateral: number, vertical: number): Features => ({
  t: 1000,
  lateral,
  vertical,
  lean: 7,
  shoulderLateral: 0.1,
});

describe('toPoseViewState', () => {
  it('passes every detector state to the renderer unchanged', () => {
    const states: DodgeState[] = ['NEUTRAL', 'DODGE_LEFT', 'DODGE_RIGHT', 'DUCK', 'TRACKING_LOST'];
    expect(states.map((state) => toPoseViewState(state, null).state)).toEqual(states);
    expect([...POSE_VIEW_STATES].sort()).toEqual([...states].sort());
  });

  it('shifts the figure by the head features (positive lateral = user left)', () => {
    expect(toPoseViewState('DODGE_LEFT', features(0.6, 0.05))).toEqual({
      state: 'DODGE_LEFT',
      lateral: 0.6,
      vertical: 0.05,
    });
    expect(toPoseViewState('DUCK', features(-0.1, 0.4))).toEqual({
      state: 'DUCK',
      lateral: -0.1,
      vertical: 0.4,
    });
  });

  it('follows the features also in the neutral state', () => {
    expect(toPoseViewState('NEUTRAL', features(0.15, -0.1))).toEqual({
      state: 'NEUTRAL',
      lateral: 0.15,
      vertical: -0.1,
    });
  });

  it('centres the figure without features or tracking', () => {
    expect(toPoseViewState('DODGE_RIGHT', null)).toEqual({
      state: 'DODGE_RIGHT',
      lateral: 0,
      vertical: 0,
    });
    expect(toPoseViewState('TRACKING_LOST', features(0.6, 0.4))).toEqual({
      state: 'TRACKING_LOST',
      lateral: 0,
      vertical: 0,
    });
  });

  it('shows no dodge and centres the figure while detection is paused', () => {
    expect(toPoseViewState('DODGE_LEFT', features(0.6, 0.4), true)).toEqual({
      state: 'TRACKING_LOST',
      lateral: 0,
      vertical: 0,
    });
  });
});
