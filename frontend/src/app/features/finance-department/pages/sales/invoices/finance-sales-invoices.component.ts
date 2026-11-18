import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { forkJoin, finalize } from 'rxjs';
import { FinanceSalesInvoicesService } from './finance-sales-invoices.service';
import { FinanceCustomersService } from '../customers/finance-customers.service';
import {
  FinanceSalesInvoiceListItem,
  FinanceSalesInvoiceListResponse,
  FinanceSalesInvoiceSummary
} from './finance-sales-invoice.model';
import { FinanceCustomerListItem } from '../customers/finance-customer.model';

@Component({
  selector: 'app-finance-sales-invoices',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-sales-invoices.component.html',
  styleUrl: './finance-sales-invoices.component.scss'
})
export class FinanceSalesInvoicesComponent implements OnInit {
  private salesInvoicesService = inject(FinanceSalesInvoicesService);
  private financeCustomersService = inject(FinanceCustomersService);
  private router = inject(Router);

  loading = signal<boolean>(true);
  error = signal<string | null>(null);

  summary = signal<FinanceSalesInvoiceSummary | null>(null);
  listResponse = signal<FinanceSalesInvoiceListResponse | null>(null);
  customers = signal<FinanceCustomerListItem[]>([]);

  search = '';
  customerId: number | null = null;
  fromDate = '';
  toDate = '';
  documentStatus = 'all';
  paymentStatus = 'all';
  page = 1;
  pageSize = 10;

  ngOnInit(): void {
    this.financeCustomersService.getCustomers(undefined, undefined, undefined, 1, 100).subscribe({
      next: (res) => this.customers.set(res.items),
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
      summary: this.salesInvoicesService.getSummary(
        this.search, this.customerId, this.fromDate, this.toDate, this.paymentStatus
      ),
      list: this.salesInvoicesService.getInvoices(
        this.search, this.customerId, this.fromDate, this.toDate, this.paymentStatus, this.page, this.pageSize
      )
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ summary, list }) => {
          this.summary.set(summary);
          this.listResponse.set(list);
        },
        error: (err) => {
          this.error.set(err?.error?.detail || 'Unable to load sales invoices.');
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
    this.documentStatus = 'all';
    this.paymentStatus = 'all';
    this.page = 1;
    this.loadData();
  }

  goToPage(nextPage: number): void {
    const totalPages = this.listResponse()?.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages || nextPage === this.page) return;
    this.page = nextPage;
    this.loadData();
  }

  viewInvoice(inv: FinanceSalesInvoiceListItem): void {
    this.router.navigate(['/admin/finance-department/sales/invoices', inv.id]);
  }

  printInvoice(inv: FinanceSalesInvoiceListItem): void {
    this.salesInvoicesService.getPdfBlob(inv.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      }
    });
  }

  downloadPdf(inv: FinanceSalesInvoiceListItem): void {
    this.salesInvoicesService.getPdfBlob(inv.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${inv.invoiceNumber || 'Invoice_' + inv.id}.pdf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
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

  paymentStatusClass(status: string): string {
    const s = (status || '').toLowerCase();
    if (s === 'paid') return 'st-ok';
    if (s === 'partially paid') return 'st-warn';
    return 'st-neutral';
  }
}
