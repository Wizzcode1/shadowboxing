import type { PoseFrame } from '@shadowboxing/pose-recording';
import {
  calibrateFromRecording,
  type Calibration,
  type CalibrationFailureReason,
  type ImageDimensions,
} from '../calibration/calibration';
import type { PoseEvent } from '../detector';
import {
  DetectorUnavailableError,
  registerDetector,
  type DetectorFactory,
} from '../detector-registry';
import { DodgeDetector } from './dodge-detector';

export const DEFAULT_DETECTOR_NAME = 'default';

const CALIBRATION_FAILURE_TEXT: Record<CalibrationFailureReason, string> = {
  NOT_ENOUGH_FRAMES: 'the stand-still window at the start of the recording is too short',
  LOW_VISIBILITY: 'the shoulders and nose are not visible in enough frames of the stand-still',
  TOO_MUCH_MOVEMENT: 'the head moves too much during the stand-still',
};

/**
 * Dodge detector for a replayed recording. Frames up to the end of the calibration window are
 * ignored: until then the user is still getting into the neutral stance.
 */
class RecordingDodgeDetector extends DodgeDetector {
  private readonly startAfterMs: number;

  constructor(calibration: Calibration, dims: ImageDimensions) {
    super(calibration, dims);
    this.startAfterMs = calibration.t1;
  }

  override process(frame: PoseFrame): PoseEvent[] {
    return frame.t <= this.startAfterMs ? [] : super.process(frame);
  }
}

/** Dodge detector calibrated from the initial stand-still of the recording (mvp1-spec §4). */
export const dodgeDetectorFactory: DetectorFactory = ({ header, frames }) => {
  const result = calibrateFromRecording({ header, frames });
  if (!result.ok) {
    throw new DetectorUnavailableError(
      `Calibration failed (${result.reason}): ${CALIBRATION_FAILURE_TEXT[result.reason]}.`,
    );
  }
  return new RecordingDodgeDetector(result.calibration, { w: header.w, h: header.h });
};

registerDetector(DEFAULT_DETECTOR_NAME, dodgeDetectorFactory);
