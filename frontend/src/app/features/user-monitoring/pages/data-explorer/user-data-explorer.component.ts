import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ManagedUser } from '../../../../core/auth/auth.model';
import {
  MonitoringRecord,
  UserMonitoringService
} from '../../services/user-monitoring.service';

@Component({
  selector: 'app-user-data-explorer',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="um-page">
      <header class="um-header">
        <div>
          <nav class="um-breadcrumb" aria-label="Breadcrumb">
            <span>User Monitoring &amp; Data</span>
            <span class="sep">/</span>
            <span class="current">User Data Explorer</span>
          </nav>
          <h1 class="page-title">User Data Explorer</h1>
          <p class="page-sub">Inspect any user's isolated workspace records in read-only mode without merging into Admin's workspace.</p>
        </div>
        <button type="button" class="btn-outline" (click)="loadRecords()" [disabled]="loading()">
          {{ loading() ? 'Loading...' : '↻ Refresh' }}
        </button>
      </header>

      <!-- Filters -->
      <section class="filter-card">
        <div class="filter-grid">
          <div class="field">
            <label>Select User Workspace</label>
            <select class="um-input" [(ngModel)]="selectedUserId" (ngModelChange)="loadRecords()">
              <option [ngValue]="0">All User Workspaces</option>
              @for (u of users(); track u.id) {
                <option [ngValue]="u.id">{{ u.fullName }} ({{ u.role }}) — {{ u.email }}</option>
              }
            </select>
          </div>

          <div class="field">
            <label>Module Filter</label>
            <select class="um-input" [(ngModel)]="selectedModule" (ngModelChange)="loadRecords()">
              <option value="all">All Modules</option>
              <option value="customers">Customers</option>
              <option value="quotations">Quotations</option>
              <option value="invoices">Invoices</option>
              <option value="printing_orders">Printing Orders</option>
              <option value="production_jobs">Production Jobs</option>
              <option value="job_sheets">Job Sheets</option>
              <option value="suppliers">Suppliers</option>
              <option value="purchase_orders">Purchase Orders</option>
              <option value="supplier_bills">Supplier Bills</option>
              <option value="receipts">Customer Receipts</option>
              <option value="journals">Journal Entries</option>
            </select>
          </div>

          <div class="field">
            <label>From Date</label>
            <input type="date" class="um-input" [(ngModel)]="fromDate" (ngModelChange)="loadRecords()" />
          </div>

          <div class="field">
            <label>To Date</label>
            <input type="date" class="um-input" [(ngModel)]="toDate" (ngModelChange)="loadRecords()" />
          </div>

          <div class="field search-field">
            <label>Search Reference / Customer / Details</label>
            <input
              type="text"
              class="um-input"
              [(ngModel)]="search"
              (keyup.enter)="loadRecords()"
              placeholder="Search ref, name, status..." />
          </div>
        </div>

        <div class="summary-strip">
          <span class="badge-ws">Workspace: <strong>{{ activeWorkspaceName() }}</strong></span>
          <span class="badge-cnt">Total Records: <strong>{{ totalCount() }}</strong></span>
          <span class="badge-ro">🔒 Read-Only Monitoring View</span>
        </div>
      </section>

      <!-- Records Table -->
      <section class="table-card">
        @if (loading()) {
          <div class="state-box">Loading workspace records...</div>
        } @else if (records().length === 0) {
          <div class="state-box">No records found for the selected user workspace and filters.</div>
        } @else {
          <div class="table-wrap">
            <table class="um-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Module</th>
                  <th>Customer / Entity</th>
                  <th>Workspace Owner</th>
                  <th>Status</th>
                  <th class="num">Amount (PKR)</th>
                  <th>Created At</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                @for (r of records(); track r.moduleKey + '-' + r.recordId) {
                  <tr>
                    <td><strong>{{ r.reference }}</strong></td>
                    <td><span class="mod-pill">{{ r.module }}</span></td>
                    <td>
                      <div class="ent-main">{{ r.entityLabel }}</div>
                      @if (r.subLabel) {
                        <div class="ent-sub">{{ r.subLabel }}</div>
                      }
                    </td>
                    <td>{{ r.createdByName }}</td>
                    <td><span class="status-pill">{{ r.status }}</span></td>
                    <td class="num">{{ r.amount != null ? ('Rs ' + formatMoney(r.amount)) : '—' }}</td>
                    <td>{{ r.createdAt | date:'dd MMM yyyy, h:mm a' }}</td>
                    <td class="details-col">{{ r.details }}</td>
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
    .filter-grid { display: grid; grid-template-columns: 1.4fr 1fr 0.8fr 0.8fr 1.2fr; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 4px; label { font-size: 0.71rem; font-weight: 700; color: #475569; text-transform: uppercase; } }
    .um-input { padding: 0.48rem 0.7rem; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 0.83rem; outline: none; &:focus { border-color: #0284c7; } }
    .summary-strip { margin-top: 0.85rem; display: flex; gap: 0.65rem; flex-wrap: wrap; align-items: center; }
    .badge-ws, .badge-cnt, .badge-ro { font-size: 0.75rem; padding: 4px 10px; border-radius: 999px; }
    .badge-ws { background: #e0f2fe; color: #0369a1; }
    .badge-cnt { background: #f1f5f9; color: #0f172a; }
    .badge-ro { background: #fef3c7; color: #92400e; font-weight: 700; margin-left: auto; }
    .table-wrap { overflow-x: auto; }
    .um-table { width: 100%; border-collapse: collapse; font-size: 0.82rem;
      th, td { padding: 0.65rem 0.7rem; border-bottom: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
      th { background: #f8fafc; font-size: 0.71rem; text-transform: uppercase; color: #475569; font-weight: 700; white-space: nowrap; }
      th.num, td.num { text-align: right; white-space: nowrap; }
    }
    .mod-pill { padding: 2px 8px; border-radius: 999px; font-size: 0.71rem; font-weight: 700; background: #e0f2fe; color: #0369a1; white-space: nowrap; }
    .status-pill { padding: 2px 8px; border-radius: 999px; font-size: 0.71rem; font-weight: 700; background: #f1f5f9; color: #334155; white-space: nowrap; }
    .ent-main { font-weight: 700; color: #0f172a; }
    .ent-sub { font-size: 0.73rem; color: #64748b; }
    .details-col { font-size: 0.76rem; color: #475569; max-width: 260px; }
    .state-box { text-align: center; padding: 2rem; color: #64748b; font-size: 0.86rem; }
    @media (max-width: 1100px) { .filter-grid { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 640px) { .filter-grid { grid-template-columns: 1fr; } .badge-ro { margin-left: 0; } }
  `]
})
export class UserDataExplorerComponent implements OnInit {
  private authService = inject(AuthService);
  private monitoringService = inject(UserMonitoringService);

  users = signal<ManagedUser[]>([]);
  records = signal<MonitoringRecord[]>([]);
  totalCount = signal<number>(0);
  activeWorkspaceName = signal<string>('All Workspaces');
  loading = signal<boolean>(false);

  selectedUserId = 0;
  selectedModule = 'all';
  fromDate = '';
  toDate = '';
  search = '';

  ngOnInit(): void {
    this.authService.getManagedUsers().subscribe({
      next: list => this.users.set(list || []),
      error: () => {}
    });
    this.loadRecords();
  }

  loadRecords(): void {
    this.loading.set(true);
    this.monitoringService
      .getDataExplorer({
        userId: this.selectedUserId || null,
        module: this.selectedModule,
        search: this.search,
        fromDate: this.fromDate || undefined,
        toDate: this.toDate || undefined
      })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: res => {
          this.records.set(res.records || []);
          this.totalCount.set(res.totalCount || 0);
          this.activeWorkspaceName.set(res.selectedUserName || 'All Workspaces');
        },
        error: () => {
          this.records.set([]);
          this.totalCount.set(0);
        }
      });
  }

  formatMoney(n: number): string {
    return (Number(n) || 0).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
