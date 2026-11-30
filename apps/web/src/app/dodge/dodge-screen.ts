import { Component } from '@angular/core';
import { FrameQualityBanner } from '../quality/frame-quality-banner';
import { Preview } from '../preview/preview';
import { DodgePanel } from './dodge-panel';
import { DodgeTracker } from './dodge-tracker';

@Component({
  imports: [DodgePanel, FrameQualityBanner, Preview],
  providers: [DodgeTracker],
  selector: 'app-dodge-screen',
  styles: `
    :host {
      display: grid;
      gap: 0.75rem;
    }

    h2 {
      margin: 0;
    }
  `,
  template: `
    <h2>Uniki</h2>
    <app-frame-quality-banner />
    <app-dodge-panel />
    <app-preview />
  `,
})
export class DodgeScreen {}
