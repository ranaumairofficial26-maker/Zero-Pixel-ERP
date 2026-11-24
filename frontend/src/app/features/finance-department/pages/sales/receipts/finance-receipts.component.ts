import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { forkJoin, finalize } from 'rxjs';
import { FinanceReceiptsService } from './finance-receipts.service';
import { FinanceCustomersService } from '../customers/finance-customers.service';
import {
  FinanceReceiptsListResponse,
  ReceiptListItem,
  ReceiptSummary
} from './finance-receipt.model';
import { FinanceCustomerListItem } from '../customers/finance-customer.model';
import { AuthService } from '../../../../../core/auth/auth.service';

@Component({
  selector: 'app-finance-receipts',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-receipts.component.html',
  styleUrl: './finance-receipts.component.scss'
})
export class FinanceReceiptsComponent implements OnInit {
  private receiptsService = inject(FinanceReceiptsService);
  private financeCustomersService = inject(FinanceCustomersService);
  private authService = inject(AuthService);
  private router = inject(Router);

  get isAdminUser(): boolean {
    return this.authService.isAdmin();
  }

  loading = signal<boolean>(true);
  error = signal<string | null>(null);

  summary = signal<ReceiptSummary | null>(null);
  listResponse = signal<FinanceReceiptsListResponse | null>(null);
  customers = signal<FinanceCustomerListItem[]>([]);

  search = '';
  customerId: number | null = null;
  fromDate = '';
  toDate = '';
  paymentMethod = 'all';
  status = 'all';
  page = 1;
  pageSize = 10;

  ngOnInit(): void {
    this.financeCustomersService.getCustomers(undefined, undefined, undefined, 1, 100).subscribe({
      next: (res) => this.customers.set(res.items),
      error: () => { }
    });
    this.loadData();
  }

  loadData(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.error.set('From Date cannot be later than To Date.');
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      summary: this.receiptsService.getSummary(),
      list: this.receiptsService.getReceipts(
        this.search, this.customerId, this.fromDate, this.toDate, this.paymentMethod, this.status, this.page, this.pageSize
      )
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ summary, list }) => {
          this.summary.set(summary);
          this.listResponse.set(list);
        },
        error: (err) => {
          this.error.set(err?.error?.detail || 'Unable to load customer receipts.');
        }
      });
  }

  applyFilters(): void {
    this.page = 1;
    this.loadData();
  }

  resetFilters(): void {
    this.search = '';
    this.customerId = null;
    this.fromDate = '';
    this.toDate = '';
    this.paymentMethod = 'all';
    this.status = 'all';
    this.page = 1;
    this.loadData();
  }

  goToPage(nextPage: number): void {
    const totalPages = this.listResponse()?.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages || nextPage === this.page) return;
    this.page = nextPage;
    this.loadData();
  }

  viewReceipt(r: ReceiptListItem): void {
    this.router.navigate(['/admin/finance-department/sales/receipts', r.id]);
  }

  printReceipt(r: ReceiptListItem): void {
    this.receiptsService.getPdfBlob(r.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      }
    });
  }

  downloadPdf(r: ReceiptListItem): void {
    this.receiptsService.getPdfBlob(r.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${r.receiptNumber}.pdf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    });
  }

  deleteReceipt(r: ReceiptListItem): void {
    const ok = window.confirm(
      `Delete ${r.receiptNumber}?\n\nThe receipt and its invoice link will be removed. A copy is kept in Backup, where you can restore it or delete it permanently.`
    );
    if (!ok) return;

    this.receiptsService.deleteReceipt(r.id).subscribe({
      next: () => this.loadData(),
      error: (err) => this.error.set(err?.error?.detail || 'Unable to delete receipt.')
    });
  }

  formatAmount(value: number | null | undefined): string {
    if (value === null || value === undefined) return 'Not Available';
    if (value === 0) return 'Rs. 0';
    const abs = Math.abs(value).toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return value < 0 ? `-Rs. ${abs}` : `Rs. ${abs}`;
  }
}
