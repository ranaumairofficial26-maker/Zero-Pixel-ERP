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
    .link { background: none; border: none; color: #0284c7; cursor: pointer; font-size: .85rem; margin-left: .9rem; padding: 0; }
    .link.danger { color: #dc2626; }
    .link:disabled { opacity: .5; cursor: default; }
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
    if (!window.confirm(`Restore ${d.invoiceNumber} back to Invoices?`)) return;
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

  remove(d: DeletedInvoice): void {
    if (!window.confirm(`Permanently delete ${d.invoiceNumber}? This cannot be undone.`)) return;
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


  restoreReceipt(r: DeletedReceipt): void {
    if (!window.confirm(`Restore ${r.receiptNumber} back to Receipts?`)) return;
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

  removeReceipt(r: DeletedReceipt): void {
    if (!window.confirm(`Permanently delete ${r.receiptNumber}? This cannot be undone.`)) return;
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
}
