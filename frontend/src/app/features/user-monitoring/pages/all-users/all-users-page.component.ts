import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { UserAccessManagementComponent } from '../../../settings/user-access-management.component';

@Component({
  selector: 'app-all-users-page',
  standalone: true,
  imports: [CommonModule, RouterModule, UserAccessManagementComponent],
  template: `
    <div class="um-page">
      <header class="um-header">
        <div>
          <nav class="um-breadcrumb" aria-label="Breadcrumb">
            <span>User Monitoring &amp; Data</span>
            <span class="sep">/</span>
            <span class="current">All Users</span>
          </nav>
          <h1 class="page-title">All Users &amp; Module Access</h1>
          <p class="page-sub">Manage employee accounts, credentials, assigned modules, and workspace isolation scopes.</p>
        </div>
        <div class="quick-nav">
          <a routerLink="/admin/user-monitoring/data-explorer" class="nav-pill">📂 User Data Explorer →</a>
          <a routerLink="/admin/user-monitoring/activity-history" class="nav-pill">🕒 Activity History →</a>
          <a routerLink="/admin/user-monitoring/performance" class="nav-pill">📊 Performance →</a>
        </div>
      </header>

      <app-user-access-management />
    </div>
  `,
  styles: [`
    .um-page {
      padding: 1.25rem 1.5rem 2.5rem;
      max-width: 1320px;
      margin: 0 auto;
    }
    .um-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 1rem;
      margin-bottom: 0.25rem;
    }
    .um-breadcrumb {
      display: flex;
      gap: 6px;
      font-size: 0.78rem;
      color: #64748b;
      margin-bottom: 4px;
      .current { color: #0f172a; font-weight: 700; }
    }
    .page-title {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 800;
      color: #0f172a;
    }
    .page-sub {
      margin: 4px 0 0;
      font-size: 0.85rem;
      color: #64748b;
    }
    .quick-nav {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .nav-pill {
      padding: 0.45rem 0.85rem;
      border-radius: 8px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 0.78rem;
      font-weight: 700;
      text-decoration: none;
      &:hover { border-color: #0284c7; color: #0284c7; background: #f0f9ff; }
    }
  `]
})
export class AllUsersPageComponent {}
