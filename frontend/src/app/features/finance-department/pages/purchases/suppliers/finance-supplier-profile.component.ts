import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinanceSuppliersService } from './finance-suppliers.service';
import {
  FinanceSupplierProfile,
  SupplierLedgerStatement,
  SupplierPaymentHistoryResponse,
  SupplierPurchaseHistoryResponse
} from './finance-supplier.model';

type SupplierTab = 'overview' | 'ledger' | 'bills' | 'payments' | 'details';

@Component({
  selector: 'app-finance-supplier-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-supplier-profile.component.html',
  styleUrl: './finance-supplier-profile.component.scss'
})
export class FinanceSupplierProfileComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private suppliersService = inject(FinanceSuppliersService);

  supplierId = 0;
  activeTab = signal<SupplierTab>('overview');

  loading = signal<boolean>(true);
  notFound = signal<boolean>(false);
  error = signal<boolean>(false);
  profile = signal<FinanceSupplierProfile | null>(null);

  // Ledger tab
  ledgerLoading = signal<boolean>(false);
  ledgerError = signal<string | null>(null);
  ledger = signal<SupplierLedgerStatement | null>(null);
  fromDate = '';
  toDate = '';
  transactionType = 'all';
  ledgerPage = 1;
  ledgerPageSize = 25;
  exportLoading = signal<boolean>(false);

  // Purchase Bills tab
  billsLoading = signal<boolean>(false);
  billsError = signal<boolean>(false);
  bills = signal<SupplierPurchaseHistoryResponse | null>(null);
  billsPage = 1;
  billsPageSize = 10;

  // Payments tab
  paymentsLoading = signal<boolean>(false);
  paymentsError = signal<boolean>(false);
  payments = signal<SupplierPaymentHistoryResponse | null>(null);
  paymentsPage = 1;
  paymentsPageSize = 10;

  ngOnInit(): void {
    const idParam = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(idParam) || idParam <= 0) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }

    this.supplierId = idParam;
    const requestedTab = this.route.snapshot.queryParamMap.get('tab');
    if (requestedTab === 'ledger' || requestedTab === 'bills' || requestedTab === 'payments' || requestedTab === 'details') {
      this.activeTab.set(requestedTab);
    }

    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(false);

    this.suppliersService
      .getProfile(this.supplierId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (p) => {
          this.profile.set(p);
          if (this.activeTab() === 'ledger') this.loadLedger();
          else if (this.activeTab() === 'bills') this.loadBills();
          else if (this.activeTab() === 'payments') this.loadPayments();
        },
        error: (err) => {
          if (err?.status === 404 || err?.status === 400) this.notFound.set(true);
          else this.error.set(true);
        }
      });
  }

  switchTab(tab: SupplierTab): void {
    this.activeTab.set(tab);
    if (tab === 'ledger' && !this.ledger() && !this.ledgerLoading()) this.loadLedger();
    else if (tab === 'bills' && !this.bills() && !this.billsLoading()) this.loadBills();
    else if (tab === 'payments' && !this.payments() && !this.paymentsLoading()) this.loadPayments();
  }

  loadLedger(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.ledgerError.set('From Date cannot be later than To Date.');
      return;
    }

    this.ledgerLoading.set(true);
    this.ledgerError.set(null);

    this.suppliersService
      .getLedger(this.supplierId, this.fromDate || undefined, this.toDate || undefined, this.transactionType, this.ledgerPage, this.ledgerPageSize)
      .pipe(finalize(() => this.ledgerLoading.set(false)))
      .subscribe({
        next: (res) => this.ledger.set(res),
        error: (err) => this.ledgerError.set(err?.error?.detail || 'Supplier financial information is currently unavailable.')
      });
  }

  applyLedgerFilter(): void {
    this.ledgerPage = 1;
    this.loadLedger();
  }

  resetLedgerFilter(): void {
    this.fromDate = '';
    this.toDate = '';
    this.transactionType = 'all';
    this.ledgerPage = 1;
    this.loadLedger();
  }

  goToLedgerPage(nextPage: number): void {
    const totalPages = this.ledger()?.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages || nextPage === this.ledgerPage) return;
    this.ledgerPage = nextPage;
    this.loadLedger();
  }

  printStatementPdf(): void {
    this.exportLoading.set(true);
    this.ledgerError.set(null);
    this.suppliersService
      .getStatementPdf(this.supplierId, this.fromDate || undefined, this.toDate || undefined, this.transactionType)
      .pipe(finalize(() => this.exportLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          window.open(url, '_blank');
          setTimeout(() => URL.revokeObjectURL(url), 15000);
        },
        error: () => this.ledgerError.set('Unable to generate the supplier statement. Please try again.')
      });
  }

  downloadStatementPdf(): void {
    this.exportLoading.set(true);
    this.ledgerError.set(null);
    this.suppliersService
      .getStatementPdf(this.supplierId, this.fromDate || undefined, this.toDate || undefined, this.transactionType)
      .pipe(finalize(() => this.exportLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Supplier_Statement_${this.supplierId}.pdf`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: () => this.ledgerError.set('Unable to generate the supplier statement. Please try again.')
      });
  }

  downloadStatementExcel(): void {
    this.exportLoading.set(true);
    this.ledgerError.set(null);
    this.suppliersService
      .getStatementExcel(this.supplierId, this.fromDate || undefined, this.toDate || undefined, this.transactionType)
      .pipe(finalize(() => this.exportLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Supplier_Statement_${this.supplierId}.xls`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: () => this.ledgerError.set('Unable to generate the supplier statement. Please try again.')
      });
  }

  loadBills(): void {
    this.billsLoading.set(true);
    this.billsError.set(false);
    this.suppliersService
      .getPurchaseBills(this.supplierId, this.billsPage, this.billsPageSize)
      .pipe(finalize(() => this.billsLoading.set(false)))
      .subscribe({
        next: (res) => this.bills.set(res),
        error: () => this.billsError.set(true)
      });
  }

  goToBillsPage(nextPage: number): void {
    const totalPages = this.bills()?.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages || nextPage === this.billsPage) return;
    this.billsPage = nextPage;
    this.loadBills();
  }

  loadPayments(): void {
    this.paymentsLoading.set(true);
    this.paymentsError.set(false);
    this.suppliersService
      .getPayments(this.supplierId, this.paymentsPage, this.paymentsPageSize)
      .pipe(finalize(() => this.paymentsLoading.set(false)))
      .subscribe({
        next: (res) => this.payments.set(res),
        error: () => this.paymentsError.set(true)
      });
  }

  goToPaymentsPage(nextPage: number): void {
    const totalPages = this.payments()?.totalPages ?? 1;
    if (nextPage < 1 || nextPage > totalPages || nextPage === this.paymentsPage) return;
    this.paymentsPage = nextPage;
    this.loadPayments();
  }

  paidBarPercent(p: FinanceSupplierProfile): number {
    const total = p.totalPurchaseAmount.value ?? 0;
    const paid = p.totalPaidAmount.value ?? 0;
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round((paid / total) * 100)));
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
