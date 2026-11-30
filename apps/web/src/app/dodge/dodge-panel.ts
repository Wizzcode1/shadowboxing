import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DodgeTracker } from './dodge-tracker';
import { EVENT_TEXT, PAUSED_VIEW, STATE_VIEW } from './dodge-view';

/**
 * Live dodge indicator and event history; needs a `DodgeTracker` provider and a pose stream
 * (e.g. `Preview`) on the same screen.
 */
@Component({
  imports: [DecimalPipe, RouterLink],
  selector: 'app-dodge-panel',
  styleUrl: './dodge-panel.scss',
  templateUrl: './dodge-panel.html',
})
export class DodgePanel {
  private readonly tracker = inject(DodgeTracker);
  protected readonly calibration = this.tracker.calibration;
  protected readonly stateView = STATE_VIEW;
  protected readonly pausedView = PAUSED_VIEW;
  protected readonly eventText = EVENT_TEXT;

  protected readonly state = this.tracker.state;
  protected readonly paused = this.tracker.paused;
  /** Newest first. */
  protected readonly events = this.tracker.events;
  protected readonly lastEvent = computed(() => this.events()[0] ?? null);
}
