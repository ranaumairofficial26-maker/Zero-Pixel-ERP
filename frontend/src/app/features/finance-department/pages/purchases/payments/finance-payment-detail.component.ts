import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinancePaymentsService } from './finance-payments.service';
import { FinancePaymentDetail } from './finance-payment.model';

@Component({
  selector: 'app-finance-payment-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-payment-detail.component.html',
  styleUrl: './finance-payment-detail.component.scss'
})
export class FinancePaymentDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private paymentsService = inject(FinancePaymentsService);

  loading = signal<boolean>(true);
  error = signal<string | null>(null);
  actionMessage = signal<string | null>(null);
  payment = signal<FinancePaymentDetail | null>(null);

  showReverseModal = signal<boolean>(false);
  reversalReason = '';
  reversing = signal<boolean>(false);

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.error.set('Invalid supplier payment ID.');
      this.loading.set(false);
      return;
    }
    this.loadPayment(id);
  }

  loadPayment(id: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.paymentsService
      .getById(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.payment.set(data),
        error: (err) => this.error.set(err?.error?.message || 'The required financial information is currently unavailable.')
      });
  }

  backToList(): void {
    this.router.navigate(['/admin/finance-department/purchases/suppliers']);
  }

  printVoucher(): void {
    window.print();
  }

  downloadVoucherPdf(): void {
    const p = this.payment();
    if (!p) return;
    this.paymentsService.downloadVoucherPdf(p.id).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Payment_Voucher_${p.paymentNumber || p.id}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => this.error.set('Unable to generate the payment document.')
    });
  }

  openReverseModal(): void {
    const p = this.payment();
    if (!p || p.status === 'Reversed') return;
    this.reversalReason = '';
    this.showReverseModal.set(true);
  }

  closeReverseModal(): void {
    if (this.reversing()) return;
    this.showReverseModal.set(false);
  }

  confirmReverse(): void {
    const p = this.payment();
    if (!p) return;
    if (!this.reversalReason.trim()) {
      this.error.set('Please enter a valid reversal reason.');
      return;
    }

    this.reversing.set(true);
    this.error.set(null);
    this.paymentsService
      .reversePayment(p.id, { reversalReason: this.reversalReason.trim() })
      .pipe(finalize(() => this.reversing.set(false)))
      .subscribe({
        next: () => {
          this.showReverseModal.set(false);
          this.actionMessage.set(`Payment ${p.paymentNumber} has been reversed and payable balance restored.`);
          this.loadPayment(p.id);
        },
        error: (err) => {
          this.error.set(err?.error?.message || err?.error?.detail || 'This payment is not eligible for reversal.');
        }
      });
  }

  formatCurrency(amount: number | undefined | null): string {
    const val = amount ?? 0;
    return `PKR ${val.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}
