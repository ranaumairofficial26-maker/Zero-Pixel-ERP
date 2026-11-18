import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { finalize } from 'rxjs';
import { FinanceDashboardService } from './finance-dashboard.service';
import { FinanceDashboard, FinanceMetric, FinanceTransaction } from './finance-dashboard.model';

@Component({
  selector: 'app-finance-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './finance-dashboard.component.html',
  styleUrl: './finance-dashboard.component.scss'
})
export class FinanceDashboardComponent implements OnInit {
  private dashboardService = inject(FinanceDashboardService);

  loading = signal<boolean>(true);
  error = signal<boolean>(false);
  data = signal<FinanceDashboard | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);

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
