import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinanceCustomersService } from './finance-customers.service';
import { InvoiceService } from '../../../../invoices/services/invoice.service';
import {
  FinanceCustomerInvoicesResponse,
  FinanceCustomerLedger,
  FinanceCustomerProfile,
  FinanceCustomerReceiptsResponse
} from './finance-customer.model';

type ProfileTab = 'overview' | 'ledger' | 'invoices' | 'receipts';

@Component({
  selector: 'app-finance-customer-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-customer-profile.component.html',
  styleUrl: './finance-customer-profile.component.scss'
})
export class FinanceCustomerProfileComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private customersService = inject(FinanceCustomersService);
  private invoiceService = inject(InvoiceService);

  customerId = 0;
  activeTab = signal<ProfileTab>('overview');

  loading = signal<boolean>(true);
  notFound = signal<boolean>(false);
  error = signal<boolean>(false);
  profile = signal<FinanceCustomerProfile | null>(null);

  // Ledger state
  ledgerLoading = signal<boolean>(false);
  ledgerError = signal<string | null>(null);
  ledger = signal<FinanceCustomerLedger | null>(null);
  fromDate = '';
  toDate = '';
  ledgerPage = 1;
  ledgerPageSize = 25;
  pdfLoading = signal<boolean>(false);

  // Invoices tab state
  invoicesLoading = signal<boolean>(false);
  invoicesError = signal<boolean>(false);
  invoices = signal<FinanceCustomerInvoicesResponse | null>(null);
  invoicesPage = 1;
  invoicesPageSize = 10;

  // Receipts tab state
  receiptsLoading = signal<boolean>(false);
  receiptsError = signal<boolean>(false);
  receipts = signal<FinanceCustomerReceiptsResponse | null>(null);

  ngOnInit(): void {
    const idParam = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(idParam) || idParam <= 0) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }

    this.customerId = idParam;
    const requestedTab = this.route.snapshot.queryParamMap.get('tab');
    if (requestedTab === 'ledger' || requestedTab === 'invoices' || requestedTab === 'receipts') {
      this.activeTab.set(requestedTab);
    }

    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(false);

    this.customersService
      .getProfile(this.customerId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (p) => {
          this.profile.set(p);
          if (this.activeTab() === 'ledger') this.loadLedger();
          else if (this.activeTab() === 'invoices') this.loadInvoices();
          else if (this.activeTab() === 'receipts') this.loadReceipts();
        },
        error: (err) => {
          if (err?.status === 404 || err?.status === 400) {
            this.notFound.set(true);
          } else {
            this.error.set(true);
          }
        }
      });
  }

  switchTab(tab: ProfileTab): void {
    this.activeTab.set(tab);
    if (tab === 'ledger' && !this.ledger() && !this.ledgerLoading()) {
      this.loadLedger();
    } else if (tab === 'invoices' && !this.invoices() && !this.invoicesLoading()) {
      this.loadInvoices();
    } else if (tab === 'receipts' && !this.receipts() && !this.receiptsLoading()) {
      this.loadReceipts();
    }
  }

  loadLedger(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.ledgerError.set('From Date cannot be later than To Date.');
      return;
    }

    this.ledgerLoading.set(true);
    this.ledgerError.set(null);

    this.customersService
      .getLedger(this.customerId, this.fromDate || undefined, this.toDate || undefined, this.ledgerPage, this.ledgerPageSize)
      .pipe(finalize(() => this.ledgerLoading.set(false)))
      .subscribe({
        next: (res) => this.ledger.set(res),
        error: (err) => {
          this.ledgerError.set(err?.error?.detail || 'Unable to load customer ledger.');
        }
      });
  }

  applyLedgerFilter(): void {
    this.ledgerPage = 1;
    this.loadLedger();
  }

  resetLedgerFilter(): void {
    this.fromDate = '';
    this.toDate = '';
    this.ledgerPage = 1;
    this.loadLedger();
  }

  setQuickRange(range: 'thisMonth' | 'lastMonth' | 'thisYear' | 'allTime'): void {
    const now = new Date();
    const fmt = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    if (range === 'allTime') {
      this.resetLedgerFilter();
      return;
    }
    if (range === 'thisMonth') {
      this.fromDate = fmt(new Date(now.getFullYear(), now.getMonth(), 1));
      this.toDate = fmt(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    } else if (range === 'lastMonth') {
      this.fromDate = fmt(new Date(now.getFullYear(), now.getMonth() - 1, 1));
      this.toDate = fmt(new Date(now.getFullYear(), now.getMonth(), 0));
    } else if (range === 'thisYear') {
      this.fromDate = fmt(new Date(now.getFullYear(), 0, 1));
      this.toDate = fmt(new Date(now.getFullYear(), 11, 31));
    }
    this.applyLedgerFilter();
  }

  goToLedgerPage(nextPage: number): void {
    const totalPages = this.ledger()?.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages || nextPage === this.ledgerPage) return;
    this.ledgerPage = nextPage;
    this.loadLedger();
  }

  downloadStatementPdf(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.ledgerError.set('From Date cannot be later than To Date.');
      return;
    }

    this.pdfLoading.set(true);
    this.customersService
      .getStatementPdf(this.customerId, this.fromDate || undefined, this.toDate || undefined)
      .pipe(finalize(() => this.pdfLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Customer_Statement_${this.customerId}.pdf`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: () => {
          this.ledgerError.set('Unable to generate customer statement PDF.');
        }
      });
  }

  printStatementPdf(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.ledgerError.set('From Date cannot be later than To Date.');
      return;
    }

    this.pdfLoading.set(true);
    this.customersService
      .getStatementPdf(this.customerId, this.fromDate || undefined, this.toDate || undefined)
      .pipe(finalize(() => this.pdfLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          window.open(url, '_blank');
          setTimeout(() => URL.revokeObjectURL(url), 15000);
        },
        error: () => {
          this.ledgerError.set('Unable to open customer statement PDF.');
        }
      });
  }

  loadInvoices(): void {
    this.invoicesLoading.set(true);
    this.invoicesError.set(false);

    this.customersService
      .getInvoices(this.customerId, this.invoicesPage, this.invoicesPageSize)
      .pipe(finalize(() => this.invoicesLoading.set(false)))
      .subscribe({
        next: (res) => this.invoices.set(res),
        error: () => this.invoicesError.set(true)
      });
  }

  goToInvoicesPage(nextPage: number): void {
    const totalPages = this.invoices()?.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages || nextPage === this.invoicesPage) return;
    this.invoicesPage = nextPage;
    this.loadInvoices();
  }

  openInvoicePdf(invoiceId: number, invoiceNumber: string): void {
    this.invoiceService.downloadInvoicePdf(invoiceId, invoiceNumber).subscribe();
  }

  loadReceipts(): void {
    this.receiptsLoading.set(true);
    this.receiptsError.set(false);

    this.customersService
      .getReceipts(this.customerId)
      .pipe(finalize(() => this.receiptsLoading.set(false)))
      .subscribe({
        next: (res) => this.receipts.set(res),
        error: () => this.receiptsError.set(true)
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

  invoiceStatusClass(status: string): string {
    const s = (status || '').toLowerCase();
    if (s === 'paid') return 'st-ok';
    if (s === 'partially paid') return 'st-warn';
    if (s === 'overdue') return 'st-bad';
    return 'st-neutral';
  }
}
