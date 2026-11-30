import { Component } from '@angular/core';
import { Preview } from '../preview/preview';
import { DodgePanel } from './dodge-panel';

@Component({
  imports: [DodgePanel, Preview],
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
    <app-dodge-panel />
    <app-preview />
  `,
})
export class DodgeScreen {}
