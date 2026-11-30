import { describe, expect, it } from 'vitest';
import type { RecordingHeader } from '@shadowboxing/pose-recording';
import { makeSyntheticFrames, SYNTHETIC_DIMS } from '../../test/synthetic-frames';
import { runDetector } from '../detector';
import { createDetector, DetectorUnavailableError, listDetectors } from '../detector-registry';
import { DEFAULT_DETECTOR_NAME } from './default-detector';
import { DodgeDetector } from './dodge-detector';

const header = { ...SYNTHETIC_DIMS } as RecordingHeader;

describe('default detector', () => {
  it('is registered as "default"', () => {
    expect(DEFAULT_DETECTOR_NAME).toBe('default');
    expect(listDetectors()).toContain('default');
  });

  it('calibrates from the initial stand-still and detects dodges in the rest', () => {
    const frames = makeSyntheticFrames(9000, (t) =>
      t >= 7000 && t < 8000 ? { head: { px: 760, py: 200 }, leanDeg: 10 } : {},
    );
    const detector = createDetector('default', { header, frames });

    expect(detector).toBeInstanceOf(DodgeDetector);
    expect(runDetector(detector, frames).map((e) => e.type)).toEqual([
      'DODGE_LEFT',
      'RETURN_NEUTRAL',
    ]);
  });

  it('ignores the frames up to the end of the calibration window', () => {
    // Recorder countdown: the user is still close to the camera, off the later neutral stance.
    const frames = makeSyntheticFrames(9000, (t) =>
      t < 3000 ? { head: { px: 400, py: 420 }, leanDeg: -15 } : {},
    );
    const detector = createDetector('default', { header, frames });

    expect(runDetector(detector, frames)).toEqual([]);
  });

  it.each([
    ['LOW_VISIBILITY', makeSyntheticFrames(7000, () => ({ noPerson: true }))],
    ['NOT_ENOUGH_FRAMES', makeSyntheticFrames(1000)],
    [
      'TOO_MUCH_MOVEMENT',
      makeSyntheticFrames(7000, (_t, i) => ({ head: { px: i % 2 === 0 ? 600 : 680, py: 200 } })),
    ],
  ] as const)('fails with a descriptive error when calibration fails: %s', (reason, frames) => {
    const create = () => createDetector('default', { header, frames });
    expect(create).toThrow(DetectorUnavailableError);
    expect(create).toThrow(new RegExp(`^Calibration failed \\(${reason}\\): .+\\.$`));
  });
});
