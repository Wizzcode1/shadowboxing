import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./preview/preview').then((m) => m.Preview) },
  {
    path: 'dev/recorder',
    loadComponent: () => import('./recorder/recorder').then((m) => m.Recorder),
  },
];
