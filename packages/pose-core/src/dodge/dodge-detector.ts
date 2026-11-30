import type { PoseFrame } from '@shadowboxing/pose-recording';
import type { Calibration, ImageDimensions } from '../calibration/calibration';
import type { PoseDetector, PoseEvent } from '../detector';
import { extractFeatures, type Features } from '../features/features';
import { createFeatureSmoother } from '../features/smoother';
import type { DodgeDetectorConfig } from './config';
import { DodgeStateMachine, type DodgeState } from './state-machine';

/** Detects dodges relative to a calibration: feature extraction, smoothing and the state machine. */
export class DodgeDetector implements PoseDetector {
  private readonly calibration: Calibration;
  private readonly dims: ImageDimensions;
  private readonly smoother = createFeatureSmoother();
  private readonly machine: DodgeStateMachine;
  private lastFeatures: Features | null = null;

  constructor(
    calibration: Calibration,
    dims: ImageDimensions,
    config?: Partial<DodgeDetectorConfig>,
  ) {
    this.calibration = calibration;
    this.dims = dims;
    this.machine = new DodgeStateMachine(config);
  }

  get state(): DodgeState {
    return this.machine.state;
  }

  /** Smoothed features of the last processed frame; `null` before any frame or without them. */
  get features(): Features | null {
    return this.lastFeatures;
  }

  process(frame: PoseFrame): PoseEvent[] {
    const features = this.smoother.update(extractFeatures(frame, this.calibration, this.dims));
    this.lastFeatures = features;
    return this.machine.update(features, frame.t);
  }
}
