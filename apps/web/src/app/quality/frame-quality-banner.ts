import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DodgeTracker } from '../dodge/dodge-tracker';
import { FRAME_WARNING_TEXT, RECALIBRATION_HINT_MS } from './quality-view';

/** Frame quality messages, most important first; needs a `DodgeTracker` provider. */
@Component({
  imports: [RouterLink],
  selector: 'app-frame-quality-banner',
  styleUrl: './frame-quality-banner.scss',
  templateUrl: './frame-quality-banner.html',
})
export class FrameQualityBanner {
  private readonly tracker = inject(DodgeTracker);
  protected readonly warnings = this.tracker.warnings;
  protected readonly paused = this.tracker.paused;
  protected readonly recalibrationSuggested = this.tracker.recalibrationSuggested;
  protected readonly text = FRAME_WARNING_TEXT;
  protected readonly recalibrationSeconds = RECALIBRATION_HINT_MS / 1000;
}
