import type { PoseFrame } from '@shadowboxing/pose-recording';
import type { PoseDetector, PoseEvent } from '../detector';
import type { DetectorFactory } from '../detector-registry';

/**
 * Test detector that emits each scripted event once, on the first frame with `frame.t >= event.t`.
 * The event keeps its scripted timestamp.
 */
export function createFakeDetector(script: readonly PoseEvent[]): PoseDetector {
  const pending = [...script].sort((a, b) => a.t - b.t);
  return {
    process(frame: PoseFrame): PoseEvent[] {
      const due: PoseEvent[] = [];
      while (pending.length > 0 && pending[0]!.t <= frame.t) {
        due.push(pending.shift()!);
      }
      return due;
    },
  };
}

/** `fake` detector for the eval CLI: one `DODGE_LEFT` at the timestamp of the last frame. */
export const fakeDetectorFactory: DetectorFactory = ({ frames }) => {
  const last = frames[frames.length - 1];
  return createFakeDetector(last ? [{ type: 'DODGE_LEFT', t: last.t }] : []);
};
