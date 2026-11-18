import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinancePurchaseBillsService } from './finance-purchase-bills.service';
import { SupplierBillAgingReport } from './finance-purchase-bill.model';

@Component({
  selector: 'app-finance-purchase-bill-aging',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './finance-purchase-bill-aging.component.html',
  styleUrl: './finance-purchase-bill-aging.component.scss'
})
export class FinancePurchaseBillAgingComponent implements OnInit {
  private billsService = inject(FinancePurchaseBillsService);
  private router = inject(Router);

  loading = signal<boolean>(true);
  error = signal<string | null>(null);
  report = signal<SupplierBillAgingReport | null>(null);

  ngOnInit(): void {
    this.loadAging();
  }

  loadAging(): void {
    this.loading.set(true);
    this.error.set(null);
    this.billsService
      .getAgingReport()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.report.set(data),
        error: (err) => this.error.set(err?.error?.message || 'Failed to load accounts payable aging report.')
      });
  }

  backToBills(): void {
    this.router.navigate(['/admin/finance-department/purchases/bills']);
  }

  formatCurrency(amount: number | undefined | null): string {
    const val = amount ?? 0;
    return `PKR ${val.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}
