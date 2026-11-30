import type { DodgeState, FrameWarning, FrameWarningCode, PoseEventType } from '@shadowboxing/pose-core';

/** Tracking lost for longer than this suggests calibrating again. */
export const RECALIBRATION_HINT_MS = 5000;

export const FRAME_WARNING_TEXT: Record<FrameWarningCode, string> = {
  NO_PERSON: 'Nie widzę Cię w kadrze — stań przed kamerą.',
  LOW_VISIBILITY: 'Słabo Cię widać — popraw oświetlenie i pokaż głowę oraz barki.',
  HEAD_OUT_OF_FRAME: 'Głowa wychodzi poza kadr — cofnij się lub ustaw kamerę wyżej.',
  SHOULDERS_OUT_OF_FRAME: 'Barki wychodzą poza kadr — stań bliżej środka kadru.',
  TOO_CLOSE: 'Cofnij się — jesteś za blisko kamery.',
  TOO_FAR: 'Podejdź bliżej — jesteś za daleko od kamery.',
  OFF_CENTER: 'Wróć na swoje miejsce — odsunąłeś się od pozycji z kalibracji.',
};

/** Detection is paused while any critical warning is active. */
export const isPaused = (warnings: readonly FrameWarning[]): boolean =>
  warnings.some((warning) => warning.level === 'critical');

const DODGE_EVENTS: readonly PoseEventType[] = [
  'DODGE_LEFT',
  'DODGE_RIGHT',
  'DUCK',
  'RETURN_NEUTRAL',
];

/** Dodge events are hidden while detection is paused; tracking events always stay visible. */
export const isDodgeEvent = (type: PoseEventType): boolean => DODGE_EVENTS.includes(type);

/** Tells, from frame timestamps, whether tracking has been lost for longer than the threshold. */
export class TrackingLossTimer {
  private lostSince: number | null = null;

  constructor(private readonly thresholdMs: number = RECALIBRATION_HINT_MS) {}

  update(state: DodgeState, t: number): boolean {
    if (state !== 'TRACKING_LOST') {
      this.lostSince = null;
      return false;
    }
    this.lostSince ??= t;
    return t - this.lostSince > this.thresholdMs;
  }

  reset(): void {
    this.lostSince = null;
  }
}
