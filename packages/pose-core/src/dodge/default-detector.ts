import { calibrateFromRecording, type CalibrationFailureReason } from '../calibration/calibration';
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

/** Dodge detector calibrated from the initial stand-still of the recording (mvp1-spec §4). */
export const dodgeDetectorFactory: DetectorFactory = ({ header, frames }) => {
  const result = calibrateFromRecording({ header, frames });
  if (!result.ok) {
    throw new DetectorUnavailableError(
      `Calibration failed (${result.reason}): ${CALIBRATION_FAILURE_TEXT[result.reason]}.`,
    );
  }
  return new DodgeDetector(result.calibration, { w: header.w, h: header.h });
};

registerDetector(DEFAULT_DETECTOR_NAME, dodgeDetectorFactory);
