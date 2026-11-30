import { Injectable, signal } from '@angular/core';
import type { Calibration } from '@shadowboxing/pose-core';
import { browserStorage, loadCalibration, saveCalibration } from './calibration-storage';

/** Holds the current neutral-stance calibration and persists it across page reloads. */
@Injectable({ providedIn: 'root' })
export class CalibrationService {
  private readonly calibrationSignal = signal<Calibration | null>(
    loadCalibration(browserStorage()),
  );

  readonly calibration = this.calibrationSignal.asReadonly();

  set(calibration: Calibration): void {
    this.calibrationSignal.set(calibration);
    saveCalibration(browserStorage(), calibration);
  }

  clear(): void {
    this.calibrationSignal.set(null);
    saveCalibration(browserStorage(), null);
  }
}
