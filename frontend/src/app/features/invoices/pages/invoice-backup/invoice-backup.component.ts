import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { ToastService } from '../../../../core/services/toast.service';

interface DeletedInvoice {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  total: number;
  balance: number;
  deletedBy: string | null;
  deletedAt: string;
}

interface DeletedReceipt {
  id: number;
  receiptNumber: string;
  receiptDate: string;
  customerName: string;
  invoiceNumbers: string | null;
  amount: number;
  deletedBy: string | null;
  deletedAt: string;
}

@Component({
  selector: 'app-invoice-backup',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe],
  template: `
    <div class="backup-page">
      <div class="page-head">
        <div>
          <h1>Backup</h1>
          <p>Deleted invoices and receipts are kept here. Restore them, or delete them permanently.</p>
        </div>
        <input class="search" type="text" placeholder="Search invoice # or customer..."
               [(ngModel)]="search" (keyup.enter)="load()" />
      </div>

      <div class="tabs">
        <button [class.active]="tab === 'invoices'" (click)="setTab('invoices')">Invoices ({{ items.length }})</button>
        <button [class.active]="tab === 'receipts'" (click)="setTab('receipts')">Receipts ({{ receipts.length }})</button>
      </div>

      <div class="card" *ngIf="tab === 'receipts'">
        <div *ngIf="loading" class="state">Loading...</div>
        <div *ngIf="!loading && receipts.length === 0" class="state">No deleted receipts.</div>

        <table *ngIf="!loading && receipts.length > 0">
          <thead>
            <tr>
              <th>Receipt #</th>
              <th>Receipt Date</th>
              <th>Customer</th>
              <th>Invoice(s)</th>
              <th class="num">Amount</th>
              <th>Deleted By</th>
              <th>Deleted On</th>
              <th class="act">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let r of receipts">
              <td class="inv">{{ r.receiptNumber }}</td>
              <td>{{ r.receiptDate | date:'MMM d, y' }}</td>
              <td>{{ r.customerName }}</td>
              <td>{{ r.invoiceNumbers || '-' }}</td>
              <td class="num">Rs. {{ r.amount | number:'1.2-2' }}</td>
              <td>{{ r.deletedBy || '-' }}</td>
              <td>{{ r.deletedAt | date:'MMM d, y, h:mm a' }}</td>
              <td class="act">
                <button class="link" [disabled]="busyId === r.id" (click)="restoreReceipt(r)">Restore</button>
                <button class="link danger" [disabled]="busyId === r.id" (click)="removeReceipt(r)">Delete Permanently</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card" *ngIf="tab === 'invoices'">
        <div *ngIf="loading" class="state">Loading...</div>
        <div *ngIf="!loading && items.length === 0" class="state">No deleted invoices.</div>

        <table *ngIf="!loading && items.length > 0">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Invoice Date</th>
              <th>Customer</th>
              <th class="num">Total</th>
              <th class="num">Balance</th>
              <th>Deleted By</th>
              <th>Deleted On</th>
              <th class="act">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let d of items">
              <td class="inv">{{ d.invoiceNumber }}</td>
              <td>{{ d.invoiceDate | date:'MMM d, y' }}</td>
              <td>{{ d.customerName }}</td>
              <td class="num">Rs. {{ d.total | number:'1.2-2' }}</td>
              <td class="num">Rs. {{ d.balance | number:'1.2-2' }}</td>
              <td>{{ d.deletedBy || '-' }}</td>
              <td>{{ d.deletedAt | date:'MMM d, y, h:mm a' }}</td>
              <td class="act">
                <button class="link" [disabled]="busyId === d.id" (click)="restore(d)">Restore</button>
                <button class="link danger" [disabled]="busyId === d.id" (click)="remove(d)">Delete Permanently</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Styled Confirmation Modal Popup -->
      <div class="confirm-backdrop" *ngIf="confirmModal" (click)="closeConfirmModal()">
        <div class="confirm-card" (click)="$event.stopPropagation()">
          <div class="confirm-icon" [class.restore]="confirmModal.kind === 'restore'" [class.danger]="confirmModal.kind === 'delete'">
            <svg *ngIf="confirmModal.kind === 'restore'" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
              <path d="M3 3v5h5"></path>
            </svg>
            <svg *ngIf="confirmModal.kind === 'delete'" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
              <path d="M10 11v6"></path>
              <path d="M14 11v6"></path>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
            </svg>
          </div>
          <h3 class="confirm-title">{{ confirmModal.title }}</h3>
          <p class="confirm-desc">{{ confirmModal.message }}</p>
          <div class="confirm-actions">
            <button type="button" class="btn-modal-cancel" (click)="closeConfirmModal()">Cancel</button>
            <button
              type="button"
              class="btn-modal-confirm"
              [class.restore]="confirmModal.kind === 'restore'"
              [class.danger]="confirmModal.kind === 'delete'"
              (click)="executeConfirmModal()"
            >
              {{ confirmModal.confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .backup-page { padding: 1.25rem 1.5rem; max-width: 1480px; margin: 0 auto; }
    .page-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap; margin-bottom: 1rem; }
    h1 { margin: 0; font-size: 1.4rem; color: #0f172a; }
    p { margin: .25rem 0 0; color: #64748b; font-size: .85rem; }
    .tabs { display: flex; gap: .5rem; margin-bottom: .75rem; }
    .tabs button { padding: .5rem 1rem; border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; cursor: pointer; font-size: .85rem; color: #475569; }
    .tabs button.active { background: #0284c7; border-color: #0284c7; color: #fff; }
    .search { padding: .55rem .8rem; border: 1px solid #cbd5e1; border-radius: 8px; min-width: 280px; font-size: .85rem; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow-x: auto; }
    .state { padding: 2rem; text-align: center; color: #64748b; }
    table { width: 100%; border-collapse: collapse; font-size: .85rem; }
    th { text-align: left; padding: .75rem 1rem; color: #64748b; font-weight: 600; font-size: .75rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; }
    td { padding: .8rem 1rem; border-bottom: 1px solid #f1f5f9; color: #0f172a; }
    .num { text-align: right; white-space: nowrap; }
    .act { text-align: right; white-space: nowrap; }
    .inv { color: #0284c7; font-weight: 600; }
    .link {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.36rem 0.78rem;
      margin-left: 0.45rem;
      border-radius: 7px;
      border: 1px solid #bae6fd;
      background: #f0f9ff;
      color: #0369a1;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .link:hover:not(:disabled) {
      background: #0284c7;
      border-color: #0284c7;
      color: #ffffff;
    }
    .link.danger {
      background: #fff1f2;
      border-color: #fecdd3;
      color: #be123c;
    }
    .link.danger:hover:not(:disabled) {
      background: #dc2626;
      border-color: #dc2626;
      color: #ffffff;
    }
    .link:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    /* Styled Confirmation Modal Popup */
    .confirm-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1050;
      background: rgba(15, 23, 42, 0.52);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
      animation: fadeBackdrop 0.16s ease-out;
    }
    .confirm-card {
      width: 100%;
      max-width: 410px;
      background: #ffffff;
      border-radius: 16px;
      padding: 1.75rem 1.5rem 1.4rem;
      box-shadow: 0 24px 48px rgba(15, 23, 42, 0.22);
      border: 1px solid #e2e8f0;
      text-align: center;
      animation: popCard 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .confirm-icon {
      width: 56px;
      height: 56px;
      margin: 0 auto 1rem;
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .confirm-icon.restore {
      background: #e0f2fe;
      color: #0284c7;
      border: 1.5px solid #bae6fd;
    }
    .confirm-icon.danger {
      background: #fff1f2;
      color: #e11d48;
      border: 1.5px solid #fecdd3;
    }
    .confirm-title {
      margin: 0 0 0.45rem;
      font-size: 1.15rem;
      font-weight: 800;
      color: #0f172a;
    }
    .confirm-desc {
      margin: 0 0 1.4rem;
      font-size: 0.875rem;
      line-height: 1.55;
      color: #475569;
    }
    .confirm-actions {
      display: flex;
      gap: 0.65rem;
      justify-content: center;
    }
    .btn-modal-cancel,
    .btn-modal-confirm {
      flex: 1;
      padding: 0.65rem 1rem;
      border-radius: 10px;
      font-size: 0.875rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .btn-modal-cancel {
      background: #f8fafc;
      color: #334155;
      border: 1.5px solid #cbd5e1;
    }
    .btn-modal-cancel:hover {
      background: #f1f5f9;
      border-color: #94a3b8;
    }
    .btn-modal-confirm {
      border: none;
      color: #ffffff;
    }
    .btn-modal-confirm.restore {
      background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
      box-shadow: 0 4px 12px rgba(2, 132, 199, 0.28);
    }
    .btn-modal-confirm.danger {
      background: linear-gradient(135deg, #e11d48 0%, #be123c 100%);
      box-shadow: 0 4px 12px rgba(225, 29, 72, 0.28);
    }
    .btn-modal-confirm:hover {
      filter: brightness(1.06);
      transform: translateY(-1px);
    }
    @keyframes fadeBackdrop {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes popCard {
      from { opacity: 0; transform: scale(0.94) translateY(8px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
  `]
})
export class InvoiceBackupComponent implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  items: DeletedInvoice[] = [];
  receipts: DeletedReceipt[] = [];
  tab: 'invoices' | 'receipts' = 'invoices';
  loading = true;
  search = '';
  busyId: number | null = null;
  confirmModal: {
    kind: 'restore' | 'delete';
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null = null;

  closeConfirmModal(): void {
    this.confirmModal = null;
  }

  executeConfirmModal(): void {
    const action = this.confirmModal?.onConfirm;
    this.confirmModal = null;
    if (action) action();
  }

  private get apiUrl(): string {
    const base = (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
      ? 'http://localhost:5282/api'
      : (environment.apiUrl || 'http://localhost:5282/api');
    return `${base}/invoice-backup`;
  }

  ngOnInit(): void {
    this.load();
  }

  private pending = 0;

  setTab(t: 'invoices' | 'receipts'): void {
    this.tab = t;
  }

  private checkDone(): void {
    this.pending--;
    if (this.pending <= 0) { this.loading = false; this.cdr.detectChanges(); }
  }

  load(): void {
    this.loading = true;
    this.pending = 2;
    let params = new HttpParams();
    if (this.search.trim()) params = params.set('search', this.search.trim());
    this.http.get<DeletedInvoice[]>(this.apiUrl, { params }).subscribe({
      next: (res) => { this.items = res; this.checkDone(); },
      error: () => { this.toast.error('Unable to load deleted invoices.', 'Error'); this.checkDone(); }
    });
    this.http.get<DeletedReceipt[]>(`${this.apiUrl}/receipts`, { params }).subscribe({
      next: (res) => { this.receipts = res; this.checkDone(); },
      error: () => { this.toast.error('Unable to load deleted receipts.', 'Error'); this.checkDone(); }
    });
  }

  restore(d: DeletedInvoice): void {
    this.confirmModal = {
      kind: 'restore',
      title: 'Restore Invoice?',
      message: `Are you sure you want to restore ${d.invoiceNumber} (${d.customerName}) back to Invoices?`,
      confirmLabel: 'Yes, Restore',
      onConfirm: () => {
        this.busyId = d.id;
        this.http.post(`${this.apiUrl}/${d.id}/restore`, {}).subscribe({
          next: () => {
            this.busyId = null;
            this.toast.success(`${d.invoiceNumber} has been restored to Invoices.`, 'Invoice Restored');
            this.load();
          },
          error: (err) => {
            this.busyId = null;
            this.toast.error(err?.error?.detail || 'Unable to restore invoice.', 'Restore Failed');
            this.cdr.detectChanges();
          }
        });
      }
    };
  }

  remove(d: DeletedInvoice): void {
    this.confirmModal = {
      kind: 'delete',
      title: 'Delete Invoice Permanently?',
      message: `Are you sure you want to permanently delete ${d.invoiceNumber}? This action cannot be undone.`,
      confirmLabel: 'Yes, Delete Permanently',
      onConfirm: () => {
        this.busyId = d.id;
        this.http.delete(`${this.apiUrl}/${d.id}`).subscribe({
          next: () => {
            this.busyId = null;
            this.toast.success(`${d.invoiceNumber} has been permanently deleted.`, 'Deleted');
            this.load();
          },
          error: (err) => {
            this.busyId = null;
            this.toast.error(err?.error?.detail || 'Unable to delete backup entry.', 'Delete Failed');
            this.cdr.detectChanges();
          }
        });
      }
    };
  }

  restoreReceipt(r: DeletedReceipt): void {
    this.confirmModal = {
      kind: 'restore',
      title: 'Restore Receipt?',
      message: `Are you sure you want to restore ${r.receiptNumber} (${r.customerName}) back to Customer Receipts?`,
      confirmLabel: 'Yes, Restore',
      onConfirm: () => {
        this.busyId = r.id;
        this.http.post(`${this.apiUrl}/receipts/${r.id}/restore`, {}).subscribe({
          next: () => {
            this.busyId = null;
            this.toast.success(`${r.receiptNumber} has been restored to Receipts.`, 'Receipt Restored');
            this.load();
          },
          error: (err) => {
            this.busyId = null;
            this.toast.error(err?.error?.detail || 'Unable to restore receipt.', 'Restore Failed');
            this.cdr.detectChanges();
          }
        });
      }
    };
  }

  removeReceipt(r: DeletedReceipt): void {
    this.confirmModal = {
      kind: 'delete',
      title: 'Delete Receipt Permanently?',
      message: `Are you sure you want to permanently delete ${r.receiptNumber}? This action cannot be undone.`,
      confirmLabel: 'Yes, Delete Permanently',
      onConfirm: () => {
        this.busyId = r.id;
        this.http.delete(`${this.apiUrl}/receipts/${r.id}`).subscribe({
          next: () => {
            this.busyId = null;
            this.toast.success(`${r.receiptNumber} has been permanently deleted.`, 'Deleted');
            this.load();
          },
          error: (err) => {
            this.busyId = null;
            this.toast.error(err?.error?.detail || 'Unable to delete backup entry.', 'Delete Failed');
            this.cdr.detectChanges();
          }
        });
      }
    };
  }
}
