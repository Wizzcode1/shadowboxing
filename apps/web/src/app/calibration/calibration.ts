import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CAMERA_CONSTRAINTS, CameraService } from '../camera/camera.service';
import { PoseService } from '../pose/pose.service';
import { Preview } from '../preview/preview';
import { COUNTDOWN_MS, CalibrationRun, type CalibrationRunState } from './calibration-run';
import { FAILURE_TEXT, WARNING_TEXT } from './calibration-text';
import { CalibrationService } from './calibration.service';

@Component({
  imports: [DecimalPipe, Preview],
  selector: 'app-calibration',
  styleUrl: './calibration.scss',
  templateUrl: './calibration.html',
})
export class CalibrationScreen {
  protected readonly camera = inject(CameraService);
  protected readonly pose = inject(PoseService);
  protected readonly store = inject(CalibrationService);
  protected readonly failureText = FAILURE_TEXT;
  protected readonly warningText = WARNING_TEXT;

  protected readonly state = signal<CalibrationRunState | null>(null);
  protected readonly result = computed(() => {
    const state = this.state();
    return state?.phase === 'done' ? state.result : null;
  });
  protected readonly running = computed(() => {
    const phase = this.state()?.phase;
    return phase === 'countdown' || phase === 'collecting';
  });
  protected readonly canStart = computed(
    () => this.camera.state() === 'active' && this.pose.status() === 'ready' && !this.running(),
  );

  private run: CalibrationRun | null = null;

  constructor() {
    this.pose.frames$.pipe(takeUntilDestroyed()).subscribe((frame) => {
      if (!this.run) {
        return;
      }
      const state = this.run.addFrame(frame);
      this.state.set(state);
      if (state.phase === 'done') {
        this.run = null;
        if (state.result.ok) {
          this.store.set(state.result.calibration);
        }
      }
    });

    // Without a camera stream no frames arrive and the run would hang.
    effect(() => {
      if (this.camera.stream() === null && untracked(() => this.running())) {
        this.run = null;
        this.state.set(null);
      }
    });
  }

  protected start(): void {
    const settings = this.camera.stream()?.getVideoTracks()[0]?.getSettings() ?? {};
    this.run = new CalibrationRun({
      w: settings.width ?? CAMERA_CONSTRAINTS.width.ideal,
      h: settings.height ?? CAMERA_CONSTRAINTS.height.ideal,
    });
    this.state.set({ phase: 'countdown', remainingMs: COUNTDOWN_MS });
  }

  protected seconds(remainingMs: number | undefined): number {
    return Math.max(1, Math.ceil((remainingMs ?? 0) / 1000));
  }
}
