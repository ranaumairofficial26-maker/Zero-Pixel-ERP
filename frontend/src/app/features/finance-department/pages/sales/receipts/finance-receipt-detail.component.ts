import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinanceReceiptsService } from './finance-receipts.service';
import { ReceiptDetail } from './finance-receipt.model';

@Component({
  selector: 'app-finance-receipt-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './finance-receipt-detail.component.html',
  styleUrl: './finance-receipt-detail.component.scss'
})
export class FinanceReceiptDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private receiptsService = inject(FinanceReceiptsService);

  receiptId = 0;
  loading = signal<boolean>(true);
  notFound = signal<boolean>(false);
  error = signal<boolean>(false);
  pdfLoading = signal<boolean>(false);
  receipt = signal<ReceiptDetail | null>(null);

  showReverseModal = signal<boolean>(false);
  reversalReason = '';
  reversing = signal<boolean>(false);
  reverseError = signal<string | null>(null);

  ngOnInit(): void {
    const idParam = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(idParam) || idParam <= 0) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }

    this.receiptId = idParam;
    this.loadDetail();
  }

  loadDetail(): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(false);

    this.receiptsService
      .getById(this.receiptId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => this.receipt.set(res),
        error: (err) => {
          if (err?.status === 404 || err?.status === 400) this.notFound.set(true);
          else this.error.set(true);
        }
      });
  }

  printPdf(): void {
    this.pdfLoading.set(true);
    this.receiptsService
      .getPdfBlob(this.receiptId)
      .pipe(finalize(() => this.pdfLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          window.open(url, '_blank');
          setTimeout(() => URL.revokeObjectURL(url), 15000);
        }
      });
  }

  downloadPdf(): void {
    const recNum = this.receipt()?.receiptNumber || `Receipt_${this.receiptId}`;
    this.pdfLoading.set(true);
    this.receiptsService
      .getPdfBlob(this.receiptId)
      .pipe(finalize(() => this.pdfLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${recNum}.pdf`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      });
  }

  openReverseModal(): void {
    this.reversalReason = '';
    this.reverseError.set(null);
    this.showReverseModal.set(true);
  }

  confirmReverse(): void {
    const reason = this.reversalReason.trim();
    if (reason.length < 3) {
      this.reverseError.set('Please enter a reversal reason (at least 3 characters).');
      return;
    }

    this.reversing.set(true);
    this.reverseError.set(null);

    this.receiptsService
      .reverseReceipt(this.receiptId, reason)
      .pipe(finalize(() => this.reversing.set(false)))
      .subscribe({
        next: (updated) => {
          this.receipt.set(updated);
          this.showReverseModal.set(false);
        },
        error: (err) => {
          this.reverseError.set(err?.error?.detail || 'Unable to reverse receipt.');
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
}
