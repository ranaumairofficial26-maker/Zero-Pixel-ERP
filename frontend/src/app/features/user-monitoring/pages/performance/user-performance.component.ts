import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ManagedUser } from '../../../../core/auth/auth.model';
import {
  UserMonitoringService,
  UserPerformanceItem
} from '../../services/user-monitoring.service';

@Component({
  selector: 'app-user-performance',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="um-page">
      <header class="um-header">
        <div>
          <nav class="um-breadcrumb" aria-label="Breadcrumb">
            <span>User Monitoring &amp; Data</span>
            <span class="sep">/</span>
            <span class="current">User Performance</span>
          </nav>
          <h1 class="page-title">User Performance</h1>
          <p class="page-sub">Verified record counts per user workspace directly from PostgreSQL (Created By vs Assigned To).</p>
        </div>
        <button type="button" class="btn-outline" (click)="loadPerformance()" [disabled]="loading()">
          {{ loading() ? 'Loading...' : '↻ Refresh' }}
        </button>
      </header>

      <section class="filter-card">
        <div class="filter-grid">
          <div class="field">
            <label>Filter User</label>
            <select class="um-input" [(ngModel)]="selectedUserId" (ngModelChange)="loadPerformance()">
              <option [ngValue]="0">All Users (Side-by-Side)</option>
              @for (u of allUsers(); track u.id) {
                <option [ngValue]="u.id">{{ u.fullName }} ({{ u.role }})</option>
              }
            </select>
          </div>
          <div class="field">
            <label>From Date</label>
            <input type="date" class="um-input" [(ngModel)]="fromDate" (ngModelChange)="loadPerformance()" />
          </div>
          <div class="field">
            <label>To Date</label>
            <input type="date" class="um-input" [(ngModel)]="toDate" (ngModelChange)="loadPerformance()" />
          </div>
        </div>
      </section>

      @if (loading()) {
        <div class="state-box">Calculating verified user metrics...</div>
      } @else if (metrics().length === 0) {
        <div class="state-box">No users found.</div>
      } @else {
        <div class="perf-grid">
          @for (u of metrics(); track u.userId) {
            <section class="perf-card">
              <div class="perf-head">
                <div>
                  <h3>{{ u.fullName }}</h3>
                  <span class="p-email">{{ u.email }}</span>
                </div>
                <div class="p-badges">
                  <span class="p-role">{{ u.role }}</span>
                  <span class="p-scope">{{ u.recordScope }}</span>
                </div>
              </div>

              <div class="kpi-grid">
                <div class="kpi">
                  <span class="k-lbl">Customers Created</span>
                  <strong>{{ u.customersCreated }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Quotations Created</span>
                  <strong>{{ u.quotationsCreated }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Invoices Created</span>
                  <strong>{{ u.invoicesCreated }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Invoices Paid</span>
                  <strong>{{ u.invoicesPaid }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Printing Orders</span>
                  <strong>{{ u.printingOrdersCreated }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Prod. Jobs Created</span>
                  <strong>{{ u.productionJobsCreated }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Prod. Jobs Completed</span>
                  <strong>{{ u.productionJobsCompleted }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Jobs Assigned To User</span>
                  <strong>{{ u.productionJobsAssigned }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Job Sheets</span>
                  <strong>{{ u.jobSheetsCreated }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Supplier Bills</span>
                  <strong>{{ u.supplierBillsCreated }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Customer Receipts</span>
                  <strong>{{ u.receiptsRecorded }}</strong>
                </div>
                <div class="kpi">
                  <span class="k-lbl">Journals Posted</span>
                  <strong>{{ u.journalsPosted }}</strong>
                </div>
              </div>
            </section>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .um-page { padding: 1.25rem 1.5rem 2.5rem; max-width: 1360px; margin: 0 auto; display: flex; flex-direction: column; gap: 1rem; }
    .um-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem; }
    .um-breadcrumb { display: flex; gap: 6px; font-size: 0.78rem; color: #64748b; margin-bottom: 4px; .current { color: #0f172a; font-weight: 700; } }
    .page-title { margin: 0; font-size: 1.5rem; font-weight: 800; color: #0f172a; }
    .page-sub { margin: 4px 0 0; font-size: 0.85rem; color: #64748b; }
    .btn-outline { padding: 0.5rem 0.95rem; border-radius: 8px; border: 1.5px solid #cbd5e1; background: #fff; font-size: 0.82rem; font-weight: 700; cursor: pointer; &:hover { border-color: #0284c7; color: #0284c7; } }
    .filter-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 1rem 1.15rem; }
    .filter-grid { display: grid; grid-template-columns: 1.5fr 1fr 1fr; gap: 0.8rem; }
    .field { display: flex; flex-direction: column; gap: 4px; label { font-size: 0.71rem; font-weight: 700; color: #475569; text-transform: uppercase; } }
    .um-input { padding: 0.48rem 0.7rem; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 0.83rem; outline: none; &:focus { border-color: #0284c7; } }
    .perf-grid { display: flex; flex-direction: column; gap: 1rem; }
    .perf-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 1.15rem; display: flex; flex-direction: column; gap: 1rem; }
    .perf-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; border-bottom: 1px solid #f1f5f9; padding-bottom: 0.75rem;
      h3 { margin: 0; font-size: 1.05rem; font-weight: 800; color: #0f172a; }
      .p-email { font-size: 0.78rem; color: #64748b; }
    }
    .p-badges { display: flex; gap: 0.45rem; flex-wrap: wrap; }
    .p-role { padding: 3px 10px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; background: #e0f2fe; color: #0369a1; }
    .p-scope { padding: 3px 10px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; background: #f1f5f9; color: #334155; }
    .kpi-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.65rem; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 9px; padding: 0.65rem 0.75rem; display: flex; flex-direction: column; gap: 3px;
      .k-lbl { font-size: 0.68rem; font-weight: 700; color: #64748b; text-transform: uppercase; }
      strong { font-size: 1.25rem; font-weight: 800; color: #0f172a; }
    }
    .state-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; text-align: center; padding: 2rem; color: #64748b; font-size: 0.86rem; }
    @media (max-width: 1100px) { .kpi-grid { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 640px) { .filter-grid, .kpi-grid { grid-template-columns: 1fr; } }
  `]
})
export class UserPerformanceComponent implements OnInit {
  private authService = inject(AuthService);
  private monitoringService = inject(UserMonitoringService);

  allUsers = signal<ManagedUser[]>([]);
  metrics = signal<UserPerformanceItem[]>([]);
  loading = signal<boolean>(false);

  selectedUserId = 0;
  fromDate = '';
  toDate = '';

  ngOnInit(): void {
    this.authService.getManagedUsers().subscribe({
      next: list => this.allUsers.set(list || []),
      error: () => {}
    });
    this.loadPerformance();
  }

  loadPerformance(): void {
    this.loading.set(true);
    this.monitoringService
      .getPerformance({
        userId: this.selectedUserId || null,
        fromDate: this.fromDate || undefined,
        toDate: this.toDate || undefined
      })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: res => this.metrics.set(res.users || []),
        error: () => this.metrics.set([])
      });
  }
}
