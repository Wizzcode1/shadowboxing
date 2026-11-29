import type { PoseFrame } from '@shadowboxing/pose-recording';
import type { PoseEventType } from './pose-event-type';

export interface PoseEvent {
  type: PoseEventType;
  /** Timestamp (ms) of the frame in which the event condition was met. */
  t: number;
}

export interface PoseDetector {
  process(frame: PoseFrame): PoseEvent[];
}

/** Feeds all frames to the detector and returns every emitted event in emission order. */
export function runDetector(detector: PoseDetector, frames: readonly PoseFrame[]): PoseEvent[] {
  const events: PoseEvent[] = [];
  for (const frame of frames) {
    events.push(...detector.process(frame));
  }
  return events;
}
