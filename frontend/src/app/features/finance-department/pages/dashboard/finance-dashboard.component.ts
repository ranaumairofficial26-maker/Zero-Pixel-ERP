import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinanceDashboardService } from './finance-dashboard.service';
import { FinanceDashboard, FinanceMetric, FinanceTransaction } from './finance-dashboard.model';
import { FinanceAccountingStoreService } from '../../services/finance-accounting-store.service';

@Component({
  selector: 'app-finance-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './finance-dashboard.component.html',
  styleUrl: './finance-dashboard.component.scss'
})
export class FinanceDashboardComponent implements OnInit {
  private dashboardService = inject(FinanceDashboardService);
  accountingStore = inject(FinanceAccountingStoreService);

  loading = signal<boolean>(true);
  error = signal<boolean>(false);
  data = signal<FinanceDashboard | null>(null);

  // Live General Ledger derived KPIs (from PostgreSQL Chart of Accounts & Posted Journals)
  glCashBalance = computed(() => {
    const acc = this.accountingStore.accounts().find(a => a.code === '1000');
    return acc ? acc.balance : 0;
  });

  glBankBalance = computed(() => {
    const acc = this.accountingStore.accounts().find(a => a.code === '1010');
    return acc ? acc.balance : 0;
  });

  glTotalIncome = computed(() =>
    Math.round(
      this.accountingStore.accounts()
        .filter(a => a.category === 'INCOME' && a.isActive)
        .reduce((sum, a) => sum + (a.isContra ? -a.balance : a.balance), 0) * 100
    ) / 100
  );

  glTotalExpenses = computed(() =>
    Math.round(
      this.accountingStore.accounts()
        .filter(a => a.category === 'EXPENSES' && a.isActive)
        .reduce((sum, a) => sum + (a.isContra ? -a.balance : a.balance), 0) * 100
    ) / 100
  );

  glNetProfit = computed(() => Math.round((this.glTotalIncome() - this.glTotalExpenses()) * 100) / 100);

  postedJournalCount = computed(() =>
    this.accountingStore.entries().filter(e => e.status === 'Posted').length
  );

  draftJournalCount = computed(() =>
    this.accountingStore.entries().filter(e => e.status === 'Draft').length
  );

  isTrialBalanced = computed(() => {
    const recon = this.accountingStore.reconciliation();
    return recon ? recon.isTrialBalanceBalanced : true;
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.accountingStore.syncFromBackend();

    this.dashboardService
      .getDashboard()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => this.data.set(res),
        error: () => {
          this.data.set(null);
          this.error.set(true);
        }
      });
  }

  // ---- Presentation helpers only (no financial calculations) ----

  formatAmount(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (value === 0) {
      return 'Rs. 0';
    }
    const abs = Math.abs(value).toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return value < 0 ? `-Rs. ${abs}` : `Rs. ${abs}`;
  }

  isAvailable(metric: FinanceMetric | null | undefined): boolean {
    return !!metric && metric.status === 'Available' && metric.value !== null;
  }

  trackTransaction(_index: number, tx: FinanceTransaction): string {
    return `${tx.transactionType}|${tx.referenceNumber}`;
  }

  // Compact income/expense bar widths (visual proportion of the two server-provided figures).
  barWidth(part: number | null, other: number | null): number {
    const a = Math.abs(part ?? 0);
    const b = Math.abs(other ?? 0);
    const max = Math.max(a, b);
    return max === 0 ? 0 : Math.round((a / max) * 100);
  }

  statusClass(status: string): string {
    const s = (status || '').toLowerCase();
    if (s === 'paid' || s === 'posted') return 'st-ok';
    if (s === 'partially paid') return 'st-warn';
    if (s === 'overdue') return 'st-bad';
    return 'st-neutral';
  }
}
