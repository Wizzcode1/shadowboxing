import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  DodgeDetector,
  type DodgeState,
  type ImageDimensions,
  type PoseEvent,
} from '@shadowboxing/pose-core';
import { CalibrationService } from '../calibration/calibration.service';
import { CAMERA_CONSTRAINTS, CameraService } from '../camera/camera.service';
import { PoseService } from '../pose/pose.service';
import { EVENT_TEXT, STATE_VIEW, appendEvents } from './dodge-view';

function streamDimensions(stream: MediaStream): ImageDimensions {
  const settings = stream.getVideoTracks()[0]?.getSettings() ?? {};
  return {
    w: settings.width ?? CAMERA_CONSTRAINTS.width.ideal,
    h: settings.height ?? CAMERA_CONSTRAINTS.height.ideal,
  };
}

/** Live dodge indicator and event history; needs a pose stream (e.g. `Preview`) on the same screen. */
@Component({
  imports: [DecimalPipe, RouterLink],
  selector: 'app-dodge-panel',
  styleUrl: './dodge-panel.scss',
  templateUrl: './dodge-panel.html',
})
export class DodgePanel {
  private readonly camera = inject(CameraService);
  private readonly pose = inject(PoseService);
  protected readonly calibration = inject(CalibrationService).calibration;
  protected readonly stateView = STATE_VIEW;
  protected readonly eventText = EVENT_TEXT;

  protected readonly state = signal<DodgeState>('NEUTRAL');
  /** Newest first. */
  protected readonly events = signal<readonly PoseEvent[]>([]);
  protected readonly lastEvent = computed(() => this.events()[0] ?? null);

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
        this.state.set('NEUTRAL');
        this.events.set([]);
      });
    });

    this.pose.frames$.pipe(takeUntilDestroyed()).subscribe((frame) => {
      const detector = this.detector;
      if (!detector) {
        return;
      }
      const events = detector.process(frame);
      this.state.set(detector.state);
      if (events.length > 0) {
        this.events.update((log) => appendEvents(log, events));
      }
    });
  }
}
