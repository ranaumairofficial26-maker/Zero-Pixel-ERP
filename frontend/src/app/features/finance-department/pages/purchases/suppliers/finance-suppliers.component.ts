import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { forkJoin, finalize } from 'rxjs';
import { FinanceSuppliersService } from './finance-suppliers.service';
import {
  FinanceSupplierListItem,
  FinanceSupplierListResponse,
  FinanceSupplierSummary
} from './finance-supplier.model';
import { FinancePaymentsComponent } from '../payments/finance-payments.component';

@Component({
  selector: 'app-finance-suppliers',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, FinancePaymentsComponent],
  templateUrl: './finance-suppliers.component.html',
  styleUrl: './finance-suppliers.component.scss'
})
export class FinanceSuppliersComponent implements OnInit {
  private suppliersService = inject(FinanceSuppliersService);
  private router = inject(Router);

  loading = signal<boolean>(true);
  error = signal<string | null>(null);
  exportError = signal<string | null>(null);

  summary = signal<FinanceSupplierSummary | null>(null);
  listResponse = signal<FinanceSupplierListResponse | null>(null);
  servicesList = signal<string[]>([]);

  search = '';
  supplierStatus = 'all';
  financialStatus = 'all';
  serviceCategory = 'all';
  fromDate = '';
  toDate = '';
  sortBy = 'name';
  isAscending = true;
  page = 1;
  pageSize = 10;

  private searchTimer?: any;

  ngOnInit(): void {
    this.suppliersService.getServiceCategories().subscribe({
      next: (list) => this.servicesList.set(list),
      error: () => {}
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
      summary: this.suppliersService.getSummary(this.fromDate || undefined, this.toDate || undefined),
      list: this.suppliersService.getSuppliers(
        this.search,
        this.supplierStatus,
        this.financialStatus,
        this.serviceCategory,
        this.fromDate || undefined,
        this.toDate || undefined,
        this.sortBy,
        this.isAscending,
        this.page,
        this.pageSize
      )
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ summary, list }) => {
          this.summary.set(summary);
          this.listResponse.set(list);
        },
        error: () => {
          this.error.set('Supplier financial information is currently unavailable.');
        }
      });
  }

  onSearchInput(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page = 1;
      this.loadData();
    }, 300);
  }

  applyFilters(): void {
    this.page = 1;
    this.loadData();
  }

  resetFilters(): void {
    this.search = '';
    this.supplierStatus = 'all';
    this.financialStatus = 'all';
    this.serviceCategory = 'all';
    this.fromDate = '';
    this.toDate = '';
    this.sortBy = 'name';
    this.isAscending = true;
    this.page = 1;
    this.loadData();
  }

  goToPage(nextPage: number): void {
    const totalPages = this.listResponse()?.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages || nextPage === this.page) return;
    this.page = nextPage;
    this.loadData();
  }

  openProfile(s: FinanceSupplierListItem, tab: 'overview' | 'ledger' = 'overview'): void {
    this.router.navigate(['/admin/finance-department/purchases/suppliers', s.supplierId], {
      queryParams: tab === 'ledger' ? { tab: 'ledger' } : undefined
    });
  }

  downloadStatementPdf(s: FinanceSupplierListItem): void {
    this.exportError.set(null);
    this.suppliersService
      .getStatementPdf(s.supplierId, this.fromDate || undefined, this.toDate || undefined)
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Supplier_Statement_${s.supplierId}.pdf`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: () => {
          this.exportError.set('Unable to generate the supplier statement. Please try again.');
        }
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
