import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinanceReceiptsService } from './finance-receipts.service';
import { FinanceCustomersService } from '../customers/finance-customers.service';
import { FinanceCustomerListItem } from '../customers/finance-customer.model';
import { CreateReceiptRequest, OutstandingInvoice } from './finance-receipt.model';
import { AuthService } from '../../../../../core/auth/auth.service';

interface AllocationRow extends OutstandingInvoice {
  selected: boolean;
  allocateAmount: number;
  incomeTaxAmount: number;
  salesTaxAmount: number;
}

@Component({
  selector: 'app-finance-receipt-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-receipt-form.component.html',
  styleUrl: './finance-receipt-form.component.scss'
})
export class FinanceReceiptFormComponent implements OnInit {
  private receiptsService = inject(FinanceReceiptsService);
  private financeCustomersService = inject(FinanceCustomersService);
  private authService = inject(AuthService);
  private router = inject(Router);

  get isAdminUser(): boolean {
    return this.authService.isAdmin();
  }

  customers = signal<FinanceCustomerListItem[]>([]);
  customersLoading = signal<boolean>(true);
  invoicesLoading = signal<boolean>(false);
  saving = signal<boolean>(false);
  showConfirmModal = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  customerSearch = '';
  selectedCustomerId: number | null = null;
  selectedCustomer: FinanceCustomerListItem | null = null;

  receiptDate = '';
  paymentMethod: string = 'Cash in Hand';
  paymentReference = '';
  receiptAmount = 0;
  remarks = '';
  idempotencyKey = '';

  allocations: AllocationRow[] = [];

  ngOnInit(): void {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    this.receiptDate = `${y}-${m}-${d}`;
    this.idempotencyKey = this.generateKey();

    this.financeCustomersService
      .getCustomers(undefined, 'active', undefined, 1, 100)
      .pipe(finalize(() => this.customersLoading.set(false)))
      .subscribe({
        next: (res) => this.customers.set(res.items),
        error: () => this.errorMessage.set('Unable to load customers.')
      });
  }

  get filteredCustomers(): FinanceCustomerListItem[] {
    const term = this.customerSearch.trim().toLowerCase();
    if (!term) return this.customers();
    return this.customers().filter(c =>
      c.companyName.toLowerCase().includes(term) ||
      (c.contactPerson?.toLowerCase().includes(term) ?? false) ||
      c.phone.toLowerCase().includes(term)
    );
  }

  onCustomerChange(customerId: number | null): void {
    this.selectedCustomerId = customerId;
    this.selectedCustomer = this.customers().find(c => c.customerId === customerId) ?? null;
    this.allocations = [];
    this.errorMessage.set(null);

    if (!customerId) return;

    this.invoicesLoading.set(true);
    this.receiptsService
      .getOutstandingInvoices(customerId)
      .pipe(finalize(() => this.invoicesLoading.set(false)))
      .subscribe({
        next: (list) => {
          this.allocations = list.map(inv => ({
            ...inv,
            selected: false,
            allocateAmount: 0,
            incomeTaxAmount: 0,
            salesTaxAmount: 0
          }));
        },
        error: () => this.errorMessage.set('Unable to load outstanding invoices for this customer.')
      });
  }

  toggleRow(row: AllocationRow): void {
    if (row.selected) {
      if (row.allocateAmount <= 0) {
        const remainingToAllocate = Math.max(0, this.receiptAmount - this.totalAllocatedExcluding(row.invoiceId));
        row.allocateAmount = remainingToAllocate > 0
          ? Math.min(row.outstandingBalance, Math.round(remainingToAllocate * 100) / 100)
          : row.outstandingBalance;
      }
    } else {
      row.allocateAmount = 0;
      row.incomeTaxAmount = 0;
      row.salesTaxAmount = 0;
    }
  }

  onAllocateInput(row: AllocationRow): void {
    row.selected = (Number(row.allocateAmount) || 0) > 0;
    if (!row.selected) {
      row.incomeTaxAmount = 0;
      row.salesTaxAmount = 0;
    }
  }

  private totalAllocatedExcluding(invoiceId: number): number {
    return this.allocations
      .filter(a => a.selected && a.invoiceId !== invoiceId)
      .reduce((sum, a) => sum + (Number(a.allocateAmount) || 0), 0);
  }

  get customerTotalOutstanding(): number {
    return Math.round(this.allocations.reduce((s, a) => s + a.outstandingBalance, 0) * 100) / 100;
  }

  get totalAllocated(): number {
    return Math.round(
      this.allocations
        .filter(a => a.selected && (Number(a.allocateAmount) || 0) > 0)
        .reduce((s, a) => s + (Number(a.allocateAmount) || 0), 0) * 100
    ) / 100;
  }

  get unallocatedAmount(): number {
    return Math.round(((Number(this.receiptAmount) || 0) - this.totalAllocated) * 100) / 100;
  }

  get customerOutstandingAfter(): number {
    return Math.round((this.customerTotalOutstanding - this.totalAllocated) * 100) / 100;
  }

  get incomeTaxValue(): number {
    return Math.round(
      this.allocations
        .filter(a => a.selected)
        .reduce((sum, a) => sum + Math.max(0, Number(a.incomeTaxAmount) || 0), 0) * 100
    ) / 100;
  }

  get salesTaxValue(): number {
    return Math.round(
      this.allocations
        .filter(a => a.selected)
        .reduce((sum, a) => sum + Math.max(0, Number(a.salesTaxAmount) || 0), 0) * 100
    ) / 100;
  }

  get totalTaxDeduction(): number {
    return Math.round((this.incomeTaxValue + this.salesTaxValue) * 100) / 100;
  }

  get netReceivedAfterTax(): number {
    const gross = Number(this.receiptAmount) || 0;
    return Math.round((gross - this.totalTaxDeduction) * 100) / 100;
  }

  get selectedInvoicesCount(): number {
    return this.allocations.filter(a => a.selected && (Number(a.allocateAmount) || 0) > 0).length;
  }

  validateBeforeConfirm(): string | null {
    if (!this.selectedCustomerId) return 'Please select a customer.';
    if (!this.receiptDate) return 'Please select a receipt date.';
    if ((Number(this.receiptAmount) || 0) <= 0) return 'Receipt amount must be greater than zero.';

    const selected = this.allocations.filter(a => a.selected && (Number(a.allocateAmount) || 0) > 0);
    if (selected.length === 0) return 'Please allocate the receipt amount to at least one invoice.';

    for (const row of selected) {
      if (row.allocateAmount > row.outstandingBalance) {
        return 'Allocated amount cannot exceed the current invoice outstanding balance.';
      }

      const incomeTax = Number(row.incomeTaxAmount) || 0;
      const salesTax = Number(row.salesTaxAmount) || 0;
      if (incomeTax < 0 || salesTax < 0) {
        return `Income Tax and Sales Tax cannot be negative for invoice ${row.invoiceNumber}.`;
      }

      if (incomeTax + salesTax > row.allocateAmount) {
        return `Total tax cannot exceed the allocated amount for invoice ${row.invoiceNumber}.`;
      }
    }

    if (Math.abs(this.totalAllocated - (Number(this.receiptAmount) || 0)) > 0.001) {
      return 'Total allocated amount must equal the receipt amount.';
    }

    if (this.totalTaxDeduction > (Number(this.receiptAmount) || 0)) {
      return 'Total tax deductions (Income Tax + Sales Tax) cannot exceed the receipt amount.';
    }

    return null;
  }

  openConfirmModal(): void {
    const err = this.validateBeforeConfirm();
    if (err) {
      this.errorMessage.set(err);
      return;
    }
    this.errorMessage.set(null);
    this.showConfirmModal.set(true);
  }

  confirmSave(): void {
    const err = this.validateBeforeConfirm();
    if (err) {
      this.showConfirmModal.set(false);
      this.errorMessage.set(err);
      return;
    }

    const taxRows = this.allocations
      .filter(a => a.selected && ((Number(a.incomeTaxAmount) || 0) > 0 || (Number(a.salesTaxAmount) || 0) > 0))
      .map(a => {
        const parts: string[] = [];
        if ((Number(a.incomeTaxAmount) || 0) > 0) parts.push(`Income Tax Rs. ${Number(a.incomeTaxAmount).toFixed(2)}`);
        if ((Number(a.salesTaxAmount) || 0) > 0) parts.push(`Sales Tax Rs. ${Number(a.salesTaxAmount).toFixed(2)}`);
        return `${a.invoiceNumber}: ${parts.join(', ')}`;
      });
    const taxNote = taxRows.length > 0
      ? `[Tax Deducted — ${taxRows.join(' | ')} | Net After Tax: Rs. ${this.netReceivedAfterTax.toFixed(2)}]`
      : '';
    const baseRemarks = this.remarks.trim();
    const combinedRemarks = [baseRemarks, taxNote].filter(Boolean).join(' ').slice(0, 1000) || null;

    const payload: CreateReceiptRequest = {
      customerId: this.selectedCustomerId!,
      receiptDate: new Date(`${this.receiptDate}T12:00:00Z`).toISOString(),
      paymentMethod: this.paymentMethod,
      receivingAccountId: null,
      paymentReference: this.paymentReference.trim() || null,
      amount: Math.round(Number(this.receiptAmount) * 100) / 100,
      remarks: combinedRemarks,
      idempotencyKey: this.idempotencyKey,
      allocations: this.allocations
        .filter(a => a.selected && (Number(a.allocateAmount) || 0) > 0)
        .map(a => ({
          invoiceId: a.invoiceId,
          allocatedAmount: Math.round(Number(a.allocateAmount) * 100) / 100
        }))
    };

    this.saving.set(true);
    this.errorMessage.set(null);

    this.receiptsService
      .createReceipt(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (created) => {
          this.showConfirmModal.set(false);
          this.router.navigate(['/admin/finance-department/sales/receipts', created.id]);
        },
        error: (err) => {
          this.showConfirmModal.set(false);
          this.errorMessage.set(err?.error?.detail || 'Unable to record customer receipt. Please review the payment details.');
        }
      });
  }

  formatAmount(value: number): string {
    if (value === 0) return 'Rs. 0';
    const abs = Math.abs(value).toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return value < 0 ? `-Rs. ${abs}` : `Rs. ${abs}`;
  }

  private generateKey(): string {
    return typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `rec-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}
