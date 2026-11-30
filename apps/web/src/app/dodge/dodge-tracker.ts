import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  DodgeDetector,
  type DodgeState,
  type Features,
  type ImageDimensions,
  type PoseEvent,
} from '@shadowboxing/pose-core';
import type { PoseFrame } from '@shadowboxing/pose-recording';
import { Observable, Subject } from 'rxjs';
import { CalibrationService } from '../calibration/calibration.service';
import { CAMERA_CONSTRAINTS, CameraService } from '../camera/camera.service';
import { PoseService } from '../pose/pose.service';
import { appendEvents } from './dodge-view';

/** Detector output for one processed frame. */
export interface DodgeUpdate {
  frame: PoseFrame;
  state: DodgeState;
  /** `null` without a calibration or without the landmarks needed for the features. */
  features: Features | null;
}

function streamDimensions(stream: MediaStream): ImageDimensions {
  const settings = stream.getVideoTracks()[0]?.getSettings() ?? {};
  return {
    w: settings.width ?? CAMERA_CONSTRAINTS.width.ideal,
    h: settings.height ?? CAMERA_CONSTRAINTS.height.ideal,
  };
}

/**
 * Runs the dodge detector on the pose stream; provided per screen so every visit starts fresh
 * and all consumers on a screen (indicator, 3D figure) share one detector.
 */
@Injectable()
export class DodgeTracker {
  private readonly camera = inject(CameraService);
  private readonly pose = inject(PoseService);
  readonly calibration = inject(CalibrationService).calibration;

  private readonly stateSignal = signal<DodgeState>('NEUTRAL');
  private readonly eventsSignal = signal<readonly PoseEvent[]>([]);
  private readonly updates = new Subject<DodgeUpdate>();

  readonly state = this.stateSignal.asReadonly();
  /** Newest first. */
  readonly events = this.eventsSignal.asReadonly();
  /** Every pose frame with the detector output, for per-frame consumers outside change detection. */
  readonly updates$: Observable<DodgeUpdate> = this.updates.asObservable();

  private detector: DodgeDetector | null = null;

  constructor() {
    // A new calibration changes the baseline and a new camera stream restarts the frame clock,
    // so both start a fresh detector.
    effect(() => {
      const calibration = this.calibration();
      const stream = this.camera.stream();
      untracked(() => {
        this.detector =
          calibration && stream ? new DodgeDetector(calibration, streamDimensions(stream)) : null;
        this.stateSignal.set('NEUTRAL');
        this.eventsSignal.set([]);
      });
    });

    this.pose.frames$.pipe(takeUntilDestroyed()).subscribe((frame) => {
      const detector = this.detector;
      if (!detector) {
        this.updates.next({ frame, state: 'NEUTRAL', features: null });
        return;
      }
      const events = detector.process(frame);
      this.stateSignal.set(detector.state);
      if (events.length > 0) {
        this.eventsSignal.update((log) => appendEvents(log, events));
      }
      this.updates.next({ frame, state: detector.state, features: detector.features });
    });
  }
}
