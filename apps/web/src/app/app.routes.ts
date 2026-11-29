import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./preview/preview').then((m) => m.Preview) },
];
