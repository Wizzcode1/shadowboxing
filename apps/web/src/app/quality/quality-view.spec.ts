import { FRAME_WARNING_CODES, type FrameWarning } from '@shadowboxing/pose-core';
import {
  FRAME_WARNING_TEXT,
  RECALIBRATION_HINT_MS,
  TrackingLossTimer,
  isDodgeEvent,
  isPaused,
} from './quality-view';

describe('quality view', () => {
  it('has a Polish message for every warning', () => {
    for (const code of FRAME_WARNING_CODES) {
      expect(FRAME_WARNING_TEXT[code].length).toBeGreaterThan(0);
    }
    expect(FRAME_WARNING_TEXT.TOO_CLOSE).toBe('Cofnij się — jesteś za blisko kamery.');
  });

  it('pauses detection only for critical warnings', () => {
    const warning: FrameWarning = { code: 'TOO_CLOSE', level: 'warning' };
    const critical: FrameWarning = { code: 'NO_PERSON', level: 'critical' };
    expect(isPaused([])).toBe(false);
    expect(isPaused([warning])).toBe(false);
    expect(isPaused([warning, critical])).toBe(true);
  });

  it('hides dodge events but not tracking events', () => {
    expect(isDodgeEvent('DODGE_LEFT')).toBe(true);
    expect(isDodgeEvent('DODGE_RIGHT')).toBe(true);
    expect(isDodgeEvent('DUCK')).toBe(true);
    expect(isDodgeEvent('RETURN_NEUTRAL')).toBe(true);
    expect(isDodgeEvent('TRACKING_LOST')).toBe(false);
    expect(isDodgeEvent('TRACKING_RESTORED')).toBe(false);
  });
});

describe('TrackingLossTimer', () => {
  it('suggests recalibration only after tracking was lost for more than 5 s', () => {
    expect(RECALIBRATION_HINT_MS).toBe(5000);
    const timer = new TrackingLossTimer();
    expect(timer.update('NEUTRAL', 0)).toBe(false);
    expect(timer.update('TRACKING_LOST', 1000)).toBe(false);
    expect(timer.update('TRACKING_LOST', 6000)).toBe(false);
    expect(timer.update('TRACKING_LOST', 6001)).toBe(true);
  });

  it('starts over after tracking is restored', () => {
    const timer = new TrackingLossTimer();
    timer.update('TRACKING_LOST', 0);
    expect(timer.update('TRACKING_LOST', 6000)).toBe(true);
    expect(timer.update('NEUTRAL', 6100)).toBe(false);
    expect(timer.update('TRACKING_LOST', 7000)).toBe(false);
    expect(timer.update('TRACKING_LOST', 11000)).toBe(false);
  });

  it('forgets the loss on reset', () => {
    const timer = new TrackingLossTimer();
    timer.update('TRACKING_LOST', 0);
    timer.reset();
    expect(timer.update('TRACKING_LOST', 6000)).toBe(false);
  });
});
