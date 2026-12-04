import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { forkJoin, finalize } from 'rxjs';
import { FinanceCustomersService } from './finance-customers.service';
import {
  FinanceCustomerListItem,
  FinanceCustomerListResponse,
  FinanceCustomerSummary
} from './finance-customer.model';
import { FinanceSalesInvoicesComponent } from '../invoices/finance-sales-invoices.component';

@Component({
  selector: 'app-finance-customers',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, FinanceSalesInvoicesComponent],
  templateUrl: './finance-customers.component.html',
  styleUrl: './finance-customers.component.scss'
})
export class FinanceCustomersComponent implements OnInit {
  private customersService = inject(FinanceCustomersService);
  private router = inject(Router);

  loading = signal<boolean>(true);
  error = signal<boolean>(false);

  summary = signal<FinanceCustomerSummary | null>(null);
  listResponse = signal<FinanceCustomerListResponse | null>(null);

  search = '';
  customerStatus = 'all';
  financialStatus = 'all';
  page = 1;
  pageSize = 10;

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.loading.set(true);
    this.error.set(false);

    forkJoin({
      summary: this.customersService.getSummary(),
      list: this.customersService.getCustomers(this.search, this.customerStatus, this.financialStatus, this.page, this.pageSize)
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ summary, list }) => {
          this.summary.set(summary);
          this.listResponse.set(list);
        },
        error: () => {
          this.error.set(true);
        }
      });
  }

  loadListOnly(): void {
    this.loading.set(true);
    this.error.set(false);

    this.customersService
      .getCustomers(this.search, this.customerStatus, this.financialStatus, this.page, this.pageSize)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => this.listResponse.set(list),
        error: () => this.error.set(true)
      });
  }

  applyFilters(): void {
    this.page = 1;
    this.loadListOnly();
  }

  resetFilters(): void {
    this.search = '';
    this.customerStatus = 'all';
    this.financialStatus = 'all';
    this.page = 1;
    this.loadListOnly();
  }

  goToPage(nextPage: number): void {
    const totalPages = this.listResponse()?.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages || nextPage === this.page) return;
    this.page = nextPage;
    this.loadListOnly();
  }

  openProfile(customer: FinanceCustomerListItem, tab: 'overview' | 'ledger' = 'overview'): void {
    this.router.navigate(['/admin/finance-department/sales/customers', customer.customerId], {
      queryParams: tab === 'ledger' ? { tab: 'ledger' } : undefined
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

  statusClass(status: string): string {
    switch (status) {
      case 'Outstanding': return 'st-warn';
      case 'Settled': return 'st-ok';
      case 'Credit': return 'st-info';
      default: return 'st-neutral';
    }
  }
}
