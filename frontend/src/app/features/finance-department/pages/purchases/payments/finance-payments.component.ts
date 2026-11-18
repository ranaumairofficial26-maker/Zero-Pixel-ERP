import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { forkJoin, finalize } from 'rxjs';
import { FinancePaymentsService } from './finance-payments.service';
import {
  FinancePaymentListItem,
  FinancePaymentListResponse,
  FinancePaymentSummary
} from './finance-payment.model';

@Component({
  selector: 'app-finance-payments',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-payments.component.html',
  styleUrl: './finance-payments.component.scss'
})
export class FinancePaymentsComponent implements OnInit {
  private paymentsService = inject(FinancePaymentsService);
  private router = inject(Router);

  loading = signal<boolean>(true);
  error = signal<string | null>(null);
  actionMessage = signal<string | null>(null);
  exporting = signal<boolean>(false);

  summary = signal<FinancePaymentSummary | null>(null);
  listResponse = signal<FinancePaymentListResponse | null>(null);
  suppliers = signal<{ id: number; supplierName: string }[]>([]);
  payingAccounts = signal<string[]>([]);

  // Reversal modal state
  reverseTarget = signal<FinancePaymentListItem | null>(null);
  reversalReason = '';
  reversing = signal<boolean>(false);

  search = '';
  supplierId: number | null = null;
  fromDate = '';
  toDate = '';
  paymentMethod = 'all';
  status = 'all';
  payingAccount = 'all';
  sortBy = 'paymentDate';
  isAscending = false;
  page = 1;
  pageSize = 20;

  private searchTimer?: any;

  ngOnInit(): void {
    this.paymentsService.getSuppliersDropdown().subscribe({
      next: (res) => this.suppliers.set(res.items || []),
      error: () => {}
    });
    this.paymentsService.getPayingAccounts().subscribe({
      next: (accounts) => this.payingAccounts.set(accounts || []),
      error: () => {}
    });
    this.loadData();
  }

  private currentFilters() {
    return {
      search: this.search,
      supplierId: this.supplierId,
      fromDate: this.fromDate || undefined,
      toDate: this.toDate || undefined,
      paymentMethod: this.paymentMethod,
      status: this.status,
      payingAccount: this.payingAccount
    };
  }

  loadData(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.error.set('From Date cannot be later than To Date.');
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    const filters = this.currentFilters();
    forkJoin({
      summary: this.paymentsService.getSummary(filters),
      list: this.paymentsService.getPayments({
        ...filters,
        sortBy: this.sortBy,
        isAscending: this.isAscending,
        page: this.page,
        pageSize: this.pageSize
      })
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ summary, list }) => {
          this.summary.set(summary);
          this.listResponse.set(list);
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'The required financial information is currently unavailable.');
        }
      });
  }

  onSearchChange(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page = 1;
      this.loadData();
    }, 300);
  }

  onFilterChange(): void {
    this.page = 1;
    this.loadData();
  }

  resetFilters(): void {
    this.search = '';
    this.supplierId = null;
    this.fromDate = '';
    this.toDate = '';
    this.paymentMethod = 'all';
    this.status = 'all';
    this.payingAccount = 'all';
    this.page = 1;
    this.loadData();
  }

  toggleSort(column: string): void {
    if (this.sortBy === column) {
      this.isAscending = !this.isAscending;
    } else {
      this.sortBy = column;
      this.isAscending = column === 'supplierName';
    }
    this.page = 1;
    this.loadData();
  }

  goToPage(newPage: number): void {
    const total = this.listResponse()?.totalPages ?? 1;
    if (newPage < 1 || newPage > total || newPage === this.page) return;
    this.page = newPage;
    this.loadData();
  }

  recordPayment(): void {
    this.router.navigate(['/admin/finance-department/purchases/payments/create']);
  }

  viewPayment(id: number): void {
    this.router.navigate(['/admin/finance-department/purchases/payments', id]);
  }

  viewBill(billId: number): void {
    this.router.navigate(['/admin/finance-department/purchases/bills', billId]);
  }

  viewSupplier(supplierId: number): void {
    this.router.navigate(['/admin/finance-department/purchases/suppliers', supplierId]);
  }

  printReport(): void {
    window.print();
  }

  downloadVoucher(payment: FinancePaymentListItem): void {
    this.paymentsService.downloadVoucherPdf(payment.id).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Payment_Voucher_${payment.paymentNumber || payment.id}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => this.error.set('Unable to generate the payment document.')
    });
  }

  exportPaymentsPdf(): void {
    this.exporting.set(true);
    this.error.set(null);
    this.paymentsService
      .exportPdf(this.currentFilters())
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Supplier_Payments_${new Date().toISOString().slice(0, 10)}.pdf`;
          a.click();
          window.URL.revokeObjectURL(url);
        },
        error: () => this.error.set('Unable to generate the payment PDF report.')
      });
  }

  openReverseModal(payment: FinancePaymentListItem): void {
    if (payment.status === 'Reversed') return;
    this.reverseTarget.set(payment);
    this.reversalReason = '';
  }

  closeReverseModal(): void {
    if (this.reversing()) return;
    this.reverseTarget.set(null);
    this.reversalReason = '';
  }

  confirmReverse(): void {
    const target = this.reverseTarget();
    if (!target) return;
    if (!this.reversalReason.trim()) {
      this.error.set('Please enter a valid reversal reason.');
      return;
    }

    this.reversing.set(true);
    this.error.set(null);
    this.actionMessage.set(null);

    this.paymentsService
      .reversePayment(target.id, { reversalReason: this.reversalReason.trim() })
      .pipe(finalize(() => this.reversing.set(false)))
      .subscribe({
        next: () => {
          this.actionMessage.set(`Payment ${target.paymentNumber} reversed and payable balance restored.`);
          this.reverseTarget.set(null);
          this.reversalReason = '';
          this.loadData();
        },
        error: (err) => {
          this.error.set(err?.error?.message || err?.error?.detail || 'This payment is not eligible for reversal.');
        }
      });
  }

  formatCurrency(amount: number | undefined | null): string {
    const val = amount ?? 0;
    return `PKR ${val.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  statusClass(status: string): string {
    return status === 'Reversed' ? 'badge badge-danger' : 'badge badge-success';
  }
}
