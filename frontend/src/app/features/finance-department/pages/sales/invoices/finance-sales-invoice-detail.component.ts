import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { finalize } from 'rxjs';
import { FinanceSalesInvoicesService } from './finance-sales-invoices.service';
import { FinanceSalesInvoiceDetail } from './finance-sales-invoice.model';

@Component({
  selector: 'app-finance-sales-invoice-detail',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './finance-sales-invoice-detail.component.html',
  styleUrl: './finance-sales-invoice-detail.component.scss'
})
export class FinanceSalesInvoiceDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private salesInvoicesService = inject(FinanceSalesInvoicesService);

  invoiceId = 0;
  loading = signal<boolean>(true);
  notFound = signal<boolean>(false);
  error = signal<boolean>(false);
  pdfLoading = signal<boolean>(false);
  invoice = signal<FinanceSalesInvoiceDetail | null>(null);

  ngOnInit(): void {
    const idParam = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(idParam) || idParam <= 0) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }

    this.invoiceId = idParam;
    this.loadDetail();
  }

  loadDetail(): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(false);

    this.salesInvoicesService
      .getById(this.invoiceId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => this.invoice.set(res),
        error: (err) => {
          if (err?.status === 404 || err?.status === 400) {
            this.notFound.set(true);
          } else {
            this.error.set(true);
          }
        }
      });
  }

  printPdf(): void {
    this.pdfLoading.set(true);
    this.salesInvoicesService
      .getPdfBlob(this.invoiceId)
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
    const invNumber = this.invoice()?.invoiceNumber || `Invoice_${this.invoiceId}`;
    this.pdfLoading.set(true);
    this.salesInvoicesService
      .getPdfBlob(this.invoiceId)
      .pipe(finalize(() => this.pdfLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${invNumber}.pdf`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      });
  }

  adjustmentLabel(inv: FinanceSalesInvoiceDetail): string {
    switch (inv.adjustmentType) {
      case 'tax_amount': return 'Tax (Fixed)';
      case 'tax_percent': return `Tax (${inv.adjustmentRate ?? 0}%)`;
      case 'percent_off': return `Discount (${inv.adjustmentRate ?? 0}%)`;
      default: return 'Advance Received';
    }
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
