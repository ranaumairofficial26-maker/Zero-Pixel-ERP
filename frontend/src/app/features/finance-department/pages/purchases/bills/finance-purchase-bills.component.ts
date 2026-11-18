import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { forkJoin, finalize } from 'rxjs';
import { FinancePurchaseBillsService } from './finance-purchase-bills.service';
import {
  FinancePurchaseBillListItem,
  FinancePurchaseBillListResponse,
  FinancePurchaseBillSummary
} from './finance-purchase-bill.model';

@Component({
  selector: 'app-finance-purchase-bills',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-purchase-bills.component.html',
  styleUrl: './finance-purchase-bills.component.scss'
})
export class FinancePurchaseBillsComponent implements OnInit {
  private billsService = inject(FinancePurchaseBillsService);
  private router = inject(Router);

  loading = signal<boolean>(true);
  error = signal<string | null>(null);
  actionMessage = signal<string | null>(null);
  exporting = signal<boolean>(false);
  voidingId = signal<number | null>(null);

  summary = signal<FinancePurchaseBillSummary | null>(null);
  listResponse = signal<FinancePurchaseBillListResponse | null>(null);
  suppliers = signal<{ id: number; supplierName: string }[]>([]);

  search = '';
  supplierId: number | null = null;
  fromDate = '';
  toDate = '';
  documentStatus = 'all';
  paymentStatus = 'all';
  overdueFilter = 'all';
  sortBy = 'billDate';
  isAscending = false;
  page = 1;
  pageSize = 20;

  private searchTimer?: any;

  ngOnInit(): void {
    this.billsService.getSuppliersDropdown().subscribe({
      next: (res) => this.suppliers.set(res.items || []),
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
      documentStatus: this.documentStatus,
      paymentStatus: this.paymentStatus,
      overdueFilter: this.overdueFilter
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
      summary: this.billsService.getSummary(filters),
      list: this.billsService.getBills({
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
          this.error.set(err?.error?.message || 'Failed to load purchase bills.');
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

  clearFilters(): void {
    this.search = '';
    this.supplierId = null;
    this.fromDate = '';
    this.toDate = '';
    this.documentStatus = 'all';
    this.paymentStatus = 'all';
    this.overdueFilter = 'all';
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

  recordBill(): void {
    this.router.navigate(['/admin/procurement/supplier-bills/create']);
  }

  openAgingReport(): void {
    this.router.navigate(['/admin/finance-department/purchases/bills/aging']);
  }

  viewBill(id: number): void {
    this.router.navigate(['/admin/finance-department/purchases/bills', id]);
  }

  editBill(id: number): void {
    this.router.navigate(['/admin/procurement/supplier-bills/edit', id]);
  }

  downloadPdf(bill: FinancePurchaseBillListItem): void {
    this.billsService.downloadPdf(bill.id).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Purchase_Bill_${bill.internalBillNumber || bill.id}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => this.error.set('Failed to generate purchase bill PDF.')
    });
  }

  exportExcel(): void {
    this.exporting.set(true);
    this.error.set(null);
    this.billsService
      .exportExcel(this.currentFilters())
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Purchase_Bills_${new Date().toISOString().slice(0, 10)}.xls`;
          a.click();
          window.URL.revokeObjectURL(url);
        },
        error: () => this.error.set('Failed to export purchase bills to Excel.')
      });
  }

  voidBill(bill: FinancePurchaseBillListItem): void {
    if (bill.documentStatus === 'Cancelled') return;
    if (!confirm(`Cancel / Void Purchase Bill ${bill.internalBillNumber} (${bill.supplierName})?`)) return;

    this.voidingId.set(bill.id);
    this.error.set(null);
    this.actionMessage.set(null);
    this.billsService
      .voidBill(bill.id)
      .pipe(finalize(() => this.voidingId.set(null)))
      .subscribe({
        next: (res) => {
          this.actionMessage.set(res.message || `Bill ${bill.internalBillNumber} cancelled.`);
          this.loadData();
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'Unable to void purchase bill.');
        }
      });
  }

  formatCurrency(amount: number | undefined | null): string {
    const val = amount ?? 0;
    return `PKR ${val.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  docStatusClass(status: string): string {
    switch (status) {
      case 'Overdue': return 'badge badge-danger';
      case 'Cancelled': return 'badge badge-muted';
      default: return 'badge badge-info';
    }
  }

  payStatusClass(status: string): string {
    switch (status) {
      case 'Paid': return 'badge badge-success';
      case 'Partially Paid': return 'badge badge-warning';
      case 'Cancelled': return 'badge badge-muted';
      default: return 'badge badge-danger';
    }
  }
}
