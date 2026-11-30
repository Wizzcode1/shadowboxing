import {
  calibrate,
  type CalibrationConfig,
  type CalibrationResult,
  type ImageDimensions,
} from '@shadowboxing/pose-core';
import type { PoseFrame } from '@shadowboxing/pose-recording';

/** Countdown before collecting starts, so the user can step back and take the guard. */
export const COUNTDOWN_MS = 3000;
/** Length of the stand-still window the calibration is computed from. */
export const COLLECT_MS = 2000;

export type CalibrationRunState =
  | { phase: 'countdown'; remainingMs: number }
  | { phase: 'collecting'; remainingMs: number }
  | { phase: 'done'; result: CalibrationResult };

/** Live calibration driven purely by frame timestamps (`PoseFrame.t`). */
export class CalibrationRun {
  private startT: number | null = null;
  private readonly frames: PoseFrame[] = [];
  private finished: CalibrationRunState | null = null;

  constructor(
    private readonly dims: ImageDimensions,
    private readonly config?: Partial<CalibrationConfig>,
  ) {}

  addFrame(frame: PoseFrame): CalibrationRunState {
    if (this.finished) {
      return this.finished;
    }
    this.startT ??= frame.t;
    const elapsed = frame.t - this.startT;

    if (elapsed < COUNTDOWN_MS) {
      return { phase: 'countdown', remainingMs: COUNTDOWN_MS - elapsed };
    }
    if (elapsed < COUNTDOWN_MS + COLLECT_MS) {
      this.frames.push(frame);
      return { phase: 'collecting', remainingMs: COUNTDOWN_MS + COLLECT_MS - elapsed };
    }
    this.finished = {
      phase: 'done',
      result: calibrate(this.frames, this.dims, this.config),
    };
    return this.finished;
  }
}
