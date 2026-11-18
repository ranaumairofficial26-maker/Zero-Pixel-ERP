import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinancePurchaseBillsService } from './finance-purchase-bills.service';
import { FinancePurchaseBillDetail } from './finance-purchase-bill.model';

@Component({
  selector: 'app-finance-purchase-bill-detail',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './finance-purchase-bill-detail.component.html',
  styleUrl: './finance-purchase-bill-detail.component.scss'
})
export class FinancePurchaseBillDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private billsService = inject(FinancePurchaseBillsService);

  loading = signal<boolean>(true);
  error = signal<string | null>(null);
  actionMessage = signal<string | null>(null);
  voiding = signal<boolean>(false);
  bill = signal<FinancePurchaseBillDetail | null>(null);

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.error.set('Invalid purchase bill ID.');
      this.loading.set(false);
      return;
    }
    this.loadBill(id);
  }

  loadBill(id: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.billsService
      .getById(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.bill.set(data),
        error: (err) => this.error.set(err?.error?.message || 'Failed to load purchase bill details.')
      });
  }

  backToList(): void {
    this.router.navigate(['/admin/finance-department/purchases/bills']);
  }

  editBill(): void {
    const b = this.bill();
    if (!b) return;
    this.router.navigate(['/admin/procurement/supplier-bills/edit', b.id]);
  }

  printPage(): void {
    window.print();
  }

  downloadPdf(): void {
    const b = this.bill();
    if (!b) return;
    this.billsService.downloadPdf(b.id).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Purchase_Bill_${b.internalBillNumber || b.id}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => this.error.set('Failed to download purchase bill PDF.')
    });
  }

  voidBill(): void {
    const b = this.bill();
    if (!b || b.documentStatus === 'Cancelled') return;
    if (!confirm(`Cancel / Void Purchase Bill ${b.internalBillNumber}?`)) return;

    this.voiding.set(true);
    this.error.set(null);
    this.billsService
      .voidBill(b.id)
      .pipe(finalize(() => this.voiding.set(false)))
      .subscribe({
        next: (res) => {
          this.actionMessage.set(res.message || 'Purchase bill cancelled.');
          this.loadBill(b.id);
        },
        error: (err) => this.error.set(err?.error?.message || 'Unable to void purchase bill.')
      });
  }

  formatCurrency(amount: number | undefined | null): string {
    const val = amount ?? 0;
    return `PKR ${val.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}
