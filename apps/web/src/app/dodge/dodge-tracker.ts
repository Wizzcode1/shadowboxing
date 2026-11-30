import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  createFrameQualityMonitor,
  DodgeDetector,
  type DodgeState,
  type Features,
  type FrameWarning,
  type ImageDimensions,
  type PoseEvent,
} from '@shadowboxing/pose-core';
import type { PoseFrame } from '@shadowboxing/pose-recording';
import { Observable, Subject } from 'rxjs';
import { CalibrationService } from '../calibration/calibration.service';
import { CAMERA_CONSTRAINTS, CameraService } from '../camera/camera.service';
import { PoseService } from '../pose/pose.service';
import { isDodgeEvent, isPaused, TrackingLossTimer } from '../quality/quality-view';
import { appendEvents } from './dodge-view';

/** Detector output for one processed frame. */
export interface DodgeUpdate {
  frame: PoseFrame;
  state: DodgeState;
  /** `null` without a calibration or without the landmarks needed for the features. */
  features: Features | null;
  /** A critical frame quality warning is active: dodge events are not reported. */
  paused: boolean;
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

  private readonly warningsSignal = signal<readonly FrameWarning[]>([]);
  private readonly recalibrationSignal = signal(false);

  readonly state = this.stateSignal.asReadonly();
  /** Newest first. */
  readonly events = this.eventsSignal.asReadonly();
  /** Active frame quality warnings, most important first. */
  readonly warnings = this.warningsSignal.asReadonly();
  /** Detection is paused while a critical warning is active. */
  readonly paused = computed(() => isPaused(this.warningsSignal()));
  /** Tracking has been lost for so long that a new calibration is worth suggesting. */
  readonly recalibrationSuggested = this.recalibrationSignal.asReadonly();
  /** Every pose frame with the detector output, for per-frame consumers outside change detection. */
  readonly updates$: Observable<DodgeUpdate> = this.updates.asObservable();

  private detector: DodgeDetector | null = null;
  private dims: ImageDimensions | null = null;
  private readonly monitor = createFrameQualityMonitor();
  private readonly trackingLoss = new TrackingLossTimer();

  constructor() {
    // A new calibration changes the baseline and a new camera stream restarts the frame clock,
    // so both start a fresh detector.
    effect(() => {
      const calibration = this.calibration();
      const stream = this.camera.stream();
      untracked(() => {
        this.dims = stream ? streamDimensions(stream) : null;
        this.detector = calibration && this.dims ? new DodgeDetector(calibration, this.dims) : null;
        this.monitor.reset();
        this.trackingLoss.reset();
        this.stateSignal.set('NEUTRAL');
        this.eventsSignal.set([]);
        this.warningsSignal.set([]);
        this.recalibrationSignal.set(false);
      });
    });

    this.pose.frames$.pipe(takeUntilDestroyed()).subscribe((frame) => {
      const warnings = this.dims
        ? this.monitor.update(frame, this.calibration(), this.dims)
        : this.warningsSignal();
      const paused = isPaused(warnings);
      this.setWarnings(warnings);

      const detector = this.detector;
      if (!detector) {
        this.updates.next({ frame, state: 'NEUTRAL', features: null, paused });
        return;
      }
      // The detector keeps running while paused so its state is right once the frame is fine again.
      const events = detector.process(frame).filter((e) => !paused || !isDodgeEvent(e.type));
      this.stateSignal.set(detector.state);
      this.recalibrationSignal.set(this.trackingLoss.update(detector.state, frame.t));
      if (events.length > 0) {
        this.eventsSignal.update((log) => appendEvents(log, events));
      }
      this.updates.next({ frame, state: detector.state, features: detector.features, paused });
    });
  }

  /** Replaces the warnings only when they changed, so the banner is not redrawn every frame. */
  private setWarnings(warnings: readonly FrameWarning[]): void {
    const current = this.warningsSignal();
    const same =
      current.length === warnings.length && current.every((w, i) => w.code === warnings[i]?.code);
    if (!same) {
      this.warningsSignal.set(warnings);
    }
  }
}
