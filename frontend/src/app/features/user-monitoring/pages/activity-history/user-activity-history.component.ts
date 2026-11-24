import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ManagedUser } from '../../../../core/auth/auth.model';
import {
  MonitoringActivityEvent,
  UserMonitoringService
} from '../../services/user-monitoring.service';

@Component({
  selector: 'app-user-activity-history',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="um-page">
      <header class="um-header">
        <div>
          <nav class="um-breadcrumb" aria-label="Breadcrumb">
            <span>User Monitoring &amp; Data</span>
            <span class="sep">/</span>
            <span class="current">User Activity History</span>
          </nav>
          <h1 class="page-title">User Activity History</h1>
          <p class="page-sub">Verified database audit events across all ERP modules per user.</p>
        </div>
        <button type="button" class="btn-outline" (click)="loadEvents()" [disabled]="loading()">
          {{ loading() ? 'Loading...' : '↻ Refresh' }}
        </button>
      </header>

      <section class="filter-card">
        <div class="filter-grid">
          <div class="field">
            <label>User</label>
            <select class="um-input" [(ngModel)]="selectedUserId" (ngModelChange)="loadEvents()">
              <option [ngValue]="0">All Users</option>
              @for (u of users(); track u.id) {
                <option [ngValue]="u.id">{{ u.fullName }} ({{ u.role }})</option>
              }
            </select>
          </div>
          <div class="field">
            <label>Module</label>
            <select class="um-input" [(ngModel)]="selectedModule" (ngModelChange)="loadEvents()">
              <option value="all">All Modules</option>
              <option value="customers">Customers</option>
              <option value="quotations">Quotations</option>
              <option value="invoices">Invoices</option>
              <option value="printing">Printing Orders</option>
              <option value="production">Production Jobs</option>
              <option value="job sheets">Job Sheets</option>
              <option value="suppliers">Suppliers</option>
              <option value="bills">Supplier Bills</option>
              <option value="receipts">Customer Receipts</option>
              <option value="journal">Journal Entries</option>
            </select>
          </div>
          <div class="field">
            <label>Action</label>
            <select class="um-input" [(ngModel)]="selectedAction" (ngModelChange)="loadEvents()">
              <option value="all">All Actions</option>
              <option value="created">Created</option>
              <option value="updated">Updated</option>
              <option value="completed">Completed</option>
              <option value="posted">Posted</option>
            </select>
          </div>
          <div class="field">
            <label>From Date</label>
            <input type="date" class="um-input" [(ngModel)]="fromDate" (ngModelChange)="loadEvents()" />
          </div>
          <div class="field">
            <label>To Date</label>
            <input type="date" class="um-input" [(ngModel)]="toDate" (ngModelChange)="loadEvents()" />
          </div>
          <div class="field">
            <label>Search</label>
            <input type="text" class="um-input" [(ngModel)]="search" (keyup.enter)="loadEvents()" placeholder="Ref or description..." />
          </div>
        </div>
      </section>

      <section class="table-card">
        @if (loading()) {
          <div class="state-box">Loading verified activity history...</div>
        } @else if (events().length === 0) {
          <div class="state-box">No activity events match the selected filters.</div>
        } @else {
          <div class="table-wrap">
            <table class="um-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>User</th>
                  <th>Module</th>
                  <th>Action</th>
                  <th>Record Ref</th>
                  <th>Description</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                @for (e of events(); track $index) {
                  <tr>
                    <td class="nowrap">{{ e.timestamp | date:'dd MMM yyyy, h:mm a' }}</td>
                    <td><strong>{{ e.userName }}</strong></td>
                    <td><span class="mod-pill">{{ e.module }}</span></td>
                    <td><span class="act-pill" [attr.data-act]="e.action.toLowerCase()">{{ e.action }}</span></td>
                    <td class="nowrap"><strong>{{ e.recordReference }}</strong></td>
                    <td>{{ e.description }}</td>
                    <td><span class="res-pill">{{ e.result }}</span></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
  styles: [`
    .um-page { padding: 1.25rem 1.5rem 2.5rem; max-width: 1360px; margin: 0 auto; display: flex; flex-direction: column; gap: 1rem; }
    .um-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem; }
    .um-breadcrumb { display: flex; gap: 6px; font-size: 0.78rem; color: #64748b; margin-bottom: 4px; .current { color: #0f172a; font-weight: 700; } }
    .page-title { margin: 0; font-size: 1.5rem; font-weight: 800; color: #0f172a; }
    .page-sub { margin: 4px 0 0; font-size: 0.85rem; color: #64748b; }
    .btn-outline { padding: 0.5rem 0.95rem; border-radius: 8px; border: 1.5px solid #cbd5e1; background: #fff; font-size: 0.82rem; font-weight: 700; cursor: pointer; &:hover { border-color: #0284c7; color: #0284c7; } }
    .filter-card, .table-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 1rem 1.15rem; }
    .filter-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.7rem; }
    .field { display: flex; flex-direction: column; gap: 4px; label { font-size: 0.71rem; font-weight: 700; color: #475569; text-transform: uppercase; } }
    .um-input { padding: 0.46rem 0.65rem; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 0.82rem; outline: none; &:focus { border-color: #0284c7; } }
    .table-wrap { overflow-x: auto; }
    .um-table { width: 100%; border-collapse: collapse; font-size: 0.82rem;
      th, td { padding: 0.62rem 0.7rem; border-bottom: 1px solid #e2e8f0; text-align: left; }
      th { background: #f8fafc; font-size: 0.71rem; text-transform: uppercase; color: #475569; font-weight: 700; white-space: nowrap; }
    }
    .nowrap { white-space: nowrap; }
    .mod-pill { padding: 2px 8px; border-radius: 999px; font-size: 0.71rem; font-weight: 700; background: #e0f2fe; color: #0369a1; white-space: nowrap; }
    .act-pill { padding: 2px 8px; border-radius: 999px; font-size: 0.71rem; font-weight: 700; background: #f1f5f9; color: #334155;
      &[data-act="created"] { background: #dcfce7; color: #15803d; }
      &[data-act="updated"] { background: #fef3c7; color: #b45309; }
      &[data-act="completed"], &[data-act="posted"] { background: #ede9fe; color: #6d28d9; }
    }
    .res-pill { padding: 2px 8px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; background: #dcfce7; color: #15803d; }
    .state-box { text-align: center; padding: 2rem; color: #64748b; font-size: 0.86rem; }
    @media (max-width: 1100px) { .filter-grid { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 640px) { .filter-grid { grid-template-columns: 1fr; } }
  `]
})
export class UserActivityHistoryComponent implements OnInit {
  private authService = inject(AuthService);
  private monitoringService = inject(UserMonitoringService);

  users = signal<ManagedUser[]>([]);
  events = signal<MonitoringActivityEvent[]>([]);
  loading = signal<boolean>(false);

  selectedUserId = 0;
  selectedModule = 'all';
  selectedAction = 'all';
  fromDate = '';
  toDate = '';
  search = '';

  ngOnInit(): void {
    this.authService.getManagedUsers().subscribe({
      next: list => this.users.set(list || []),
      error: () => {}
    });
    this.loadEvents();
  }

  loadEvents(): void {
    this.loading.set(true);
    this.monitoringService
      .getActivityHistory({
        userId: this.selectedUserId || null,
        module: this.selectedModule,
        action: this.selectedAction,
        search: this.search,
        fromDate: this.fromDate || undefined,
        toDate: this.toDate || undefined
      })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: res => this.events.set(res.events || []),
        error: () => this.events.set([])
      });
  }
}
