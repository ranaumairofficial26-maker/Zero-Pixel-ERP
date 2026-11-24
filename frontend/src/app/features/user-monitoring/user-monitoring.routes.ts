import { Routes } from '@angular/router';

export const USER_MONITORING_ROUTES: Routes = [
  {
    path: '',
    redirectTo: 'users',
    pathMatch: 'full'
  },
  {
    path: 'users',
    loadComponent: () =>
      import('./pages/all-users/all-users-page.component').then(m => m.AllUsersPageComponent)
  },
  {
    path: 'data-explorer',
    loadComponent: () =>
      import('./pages/data-explorer/user-data-explorer.component').then(m => m.UserDataExplorerComponent)
  },
  {
    path: 'activity-history',
    loadComponent: () =>
      import('./pages/activity-history/user-activity-history.component').then(m => m.UserActivityHistoryComponent)
  },
  {
    path: 'performance',
    loadComponent: () =>
      import('./pages/performance/user-performance.component').then(m => m.UserPerformanceComponent)
  }
];
