import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinancePaymentsService } from './finance-payments.service';
import {
  SupplierOutstandingBill,
  SupplierPaymentFormContext
} from './finance-payment.model';

@Component({
  selector: 'app-finance-payment-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-payment-form.component.html',
  styleUrl: './finance-payment-form.component.scss'
})
export class FinancePaymentFormComponent implements OnInit {
  private paymentsService = inject(FinancePaymentsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  loadingSuppliers = signal<boolean>(true);
  loadingBills = signal<boolean>(false);
  submitting = signal<boolean>(false);
  error = signal<string | null>(null);

  suppliers = signal<{ id: number; supplierName: string; supplierStatus: string; outstandingPayable: number }[]>([]);
  supplierContext = signal<SupplierPaymentFormContext | null>(null);
  selectedBill = signal<SupplierOutstandingBill | null>(null);

  paymentNumberPreview = signal<string>('PAY-...');
  selectedSupplierId: number | null = null;
  paymentDate = new Date().toISOString().slice(0, 10);
  paymentMethod: 'Bank Transfer' | 'Cash' | 'Cheque' = 'Bank Transfer';
  paymentAccountReference = '';
  transactionReference = '';
  chequeNumber = '';
  chequeDate = '';
  amount: number | null = null;
  notes = '';
  private idempotencyKey = '';

  remainingBillBalancePreview = computed(() => {
    const bill = this.selectedBill();
    const entered = Number(this.amount ?? 0);
    if (!bill) return 0;
    return Math.max(0, Math.round((bill.outstandingBalance - entered) * 100) / 100);
  });

  newSupplierPayablePreview = computed(() => {
    const ctx = this.supplierContext();
    const entered = Number(this.amount ?? 0);
    if (!ctx) return 0;
    return Math.max(0, Math.round((ctx.totalOutstandingPayable - entered) * 100) / 100);
  });

  resultingBillStatusPreview = computed(() => {
    const bill = this.selectedBill();
    const entered = Number(this.amount ?? 0);
    if (!bill || entered <= 0) return bill?.paymentStatus ?? 'Unpaid';
    return entered >= bill.outstandingBalance ? 'Paid' : 'Partially Paid';
  });

  ngOnInit(): void {
    this.idempotencyKey = this.generateIdempotencyKey();
    this.paymentsService.getNextPaymentNumber().subscribe({
      next: (res) => this.paymentNumberPreview.set(res.paymentNumber),
      error: () => {}
    });

    this.paymentsService
      .getSuppliersDropdown()
      .pipe(finalize(() => this.loadingSuppliers.set(false)))
      .subscribe({
        next: (res) => {
          this.suppliers.set(res.items || []);
          const preSupplierId = Number(this.route.snapshot.queryParamMap.get('supplierId'));
          if (preSupplierId > 0) {
            this.selectedSupplierId = preSupplierId;
            this.onSupplierChange();
          }
        },
        error: () => this.error.set('The required financial information is currently unavailable.')
      });
  }

  private generateIdempotencyKey(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `fpay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  onSupplierChange(): void {
    this.selectedBill.set(null);
    this.amount = null;
    this.supplierContext.set(null);
    this.error.set(null);

    if (!this.selectedSupplierId) return;

    this.loadingBills.set(true);
    this.paymentsService
      .getSupplierOutstandingBills(this.selectedSupplierId)
      .pipe(finalize(() => this.loadingBills.set(false)))
      .subscribe({
        next: (ctx) => {
          this.supplierContext.set(ctx);
          const preBillId = Number(this.route.snapshot.queryParamMap.get('billId'));
          if (preBillId > 0) {
            const match = ctx.outstandingBills.find((b) => b.billId === preBillId);
            if (match) this.selectBill(match);
          }
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'The required financial information is currently unavailable.');
        }
      });
  }

  selectBill(bill: SupplierOutstandingBill): void {
    this.selectedBill.set(bill);
    this.error.set(null);
    if (!this.amount || this.amount > bill.outstandingBalance) {
      this.amount = bill.outstandingBalance;
    }
  }

  payFullBalance(bill?: SupplierOutstandingBill): void {
    const target = bill ?? this.selectedBill();
    if (!target) return;
    this.selectedBill.set(target);
    this.amount = target.outstandingBalance;
    this.error.set(null);
  }

  savePayment(): void {
    this.error.set(null);
    const ctx = this.supplierContext();
    const bill = this.selectedBill();

    if (!this.selectedSupplierId || !ctx) {
      this.error.set('Please select a supplier.');
      return;
    }
    if (!bill) {
      this.error.set('Please select an eligible outstanding purchase bill.');
      return;
    }
    if (!ctx.outstandingBills.some((b) => b.billId === bill.billId)) {
      this.error.set('The selected bill does not belong to this supplier.');
      return;
    }
    const entered = Number(this.amount ?? 0);
    if (!entered || isNaN(entered) || entered <= 0) {
      this.error.set('Please enter a valid payment amount.');
      return;
    }
    if (entered > bill.outstandingBalance) {
      this.error.set('Payment amount cannot exceed the verified outstanding bill balance.');
      return;
    }
    if (!this.paymentDate) {
      this.error.set('Please select a valid payment date.');
      return;
    }

    let finalRef = this.transactionReference.trim();
    if (this.paymentMethod === 'Cheque' && this.chequeNumber.trim()) {
      finalRef = this.chequeDate
        ? `CHQ #${this.chequeNumber.trim()} (${this.chequeDate})`
        : `CHQ #${this.chequeNumber.trim()}`;
    }

    this.submitting.set(true);
    this.paymentsService
      .createPayment({
        supplierId: ctx.supplierId,
        supplierBillId: bill.billId,
        paymentDate: new Date(this.paymentDate).toISOString(),
        amount: Math.round(entered * 100) / 100,
        paymentMethod: this.paymentMethod,
        paymentAccountReference: this.paymentAccountReference.trim() || null,
        transactionReference: finalRef || null,
        notes: this.notes.trim() || null,
        idempotencyKey: this.idempotencyKey
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (created) => {
          this.router.navigate(['/admin/finance-department/purchases/payments', created.id]);
        },
        error: (err) => {
          this.error.set(
            err?.error?.message ||
              err?.error?.detail ||
              'Unable to record the payment. Please review the information and try again.'
          );
        }
      });
  }

  cancel(): void {
    this.router.navigate(['/admin/finance-department/purchases/suppliers']);
  }

  formatCurrency(amount: number | undefined | null): string {
    const val = amount ?? 0;
    return `PKR ${val.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}
