import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { InvoiceService } from '../../services/invoice.service';
import { Invoice } from '../../models/invoice.model';
import { InvoiceShareModalComponent } from '../../components/invoice-share-modal/invoice-share-modal.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { CompanyBrandingProfile, CompanyBrandingService } from '../../../../core/services/company-branding.service';

@Component({
  selector: 'app-invoice-view',
  standalone: true,
  imports: [CommonModule, RouterModule, InvoiceShareModalComponent],
  templateUrl: './invoice-view.component.html',
  styleUrls: ['./invoice-view.component.scss']
})
export class InvoiceViewComponent implements OnInit, OnDestroy {
  private invoiceService = inject(InvoiceService);
  private authService = inject(AuthService);
  private brandingService = inject(CompanyBrandingService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  branding: CompanyBrandingProfile | null = null;

  get isAdminUser(): boolean {
    if (this.invoice && this.invoice.createdByUserId != null) {
      return this.invoice.createdByUserId === 1;
    }
    return this.authService.isAdmin();
  }

  get useCustomBranding(): boolean {
    return !!(this.branding && this.branding.hasSavedProfile && this.branding.applyToInvoices);
  }

  get brandingContactLine(): string {
    if (!this.branding) return '';
    return [this.branding.companyPhone, this.branding.companyEmail, this.branding.companyWebsite]
      .filter(v => !!v && v.trim().length > 0)
      .join('  |  ');
  }

  get brandingRegLine(): string {
    if (!this.branding) return '';
    const parts: string[] = [];
    if (this.branding.ntnNumber?.trim()) parts.push(`NTN: ${this.branding.ntnNumber.trim()}`);
    if (this.branding.strnNumber?.trim()) parts.push(`STRN: ${this.branding.strnNumber.trim()}`);
    return parts.join('  |  ');
  }

  invoice: Invoice | null = null;
  loading: boolean = true;
  isDownloadingPdf: boolean = false;
  showShareModal: boolean = false;
  errorMessage: string | null = null;
  currentIdOrNumber: string | null = null;

  getAdjustmentLabel(inv: Invoice): string {
    const type = (inv.adjustmentType || 'advance').toLowerCase();
    switch (type) {
      case 'tax_amount':
        return 'TAX:';
      case 'tax_percent':
        return inv.adjustmentRate != null ? `TAX (${inv.adjustmentRate}%):` : 'TAX:';
      case 'percent_off':
        return inv.adjustmentRate != null ? `DISCOUNT (${inv.adjustmentRate}% OFF):` : 'DISCOUNT:';
      default:
        return 'ADVANCE:';
    }
  }

  private routeSub?: Subscription;
  private timeoutId?: any;

  ngOnInit(): void {
    this.brandingService.loadMyBranding().subscribe({
      next: b => {
        this.branding = b;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      },
      error: () => {}
    });

    this.routeSub = this.route.paramMap.subscribe(params => {
      const idOrNumber = params.get('id') || params.get('idOrNumber');
      if (!idOrNumber) {
        this.router.navigate(['/admin/invoices']);
        return;
      }

      this.currentIdOrNumber = idOrNumber;
      this.loadInvoice(idOrNumber);
    });
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
    }
  }

  loadInvoice(idOrNumber: string): void {
    this.loading = true;
    this.errorMessage = null;
    this.cdr.markForCheck();

    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
    }

    // Safety timeout: Never stay stuck on spinner indefinitely
    this.timeoutId = setTimeout(() => {
      if (this.loading) {
        this.loading = false;
        this.errorMessage = 'Request timed out while loading the invoice. Please verify connection and retry.';
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      }
    }, 8000);

    this.invoiceService.getInvoice(idOrNumber).subscribe({
      next: (inv) => {
        if (this.timeoutId) clearTimeout(this.timeoutId);
        this.invoice = inv;
        this.loading = false;
        this.errorMessage = null;
        this.cdr.markForCheck();
        this.cdr.detectChanges();

        if (inv.createdByUserId && inv.createdByUserId > 0) {
          this.brandingService.getBrandingByUser(inv.createdByUserId).subscribe({
            next: (b) => {
              this.branding = b;
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            },
            error: () => {}
          });
        }

        // Auto-trigger print if requested via query param
        if (this.route.snapshot.queryParamMap.get('print') === 'true') {
          setTimeout(() => {
            this.printInvoice();
          }, 350);
        }

        // Auto-trigger download if requested
        if (this.route.snapshot.queryParamMap.get('download') === 'true') {
          setTimeout(() => {
            this.downloadPdf();
          }, 350);
        }
      },
      error: (err) => {
        if (this.timeoutId) clearTimeout(this.timeoutId);
        console.error('Failed to load invoice:', err);
        this.loading = false;
        this.errorMessage = err?.error?.detail || 'Failed to load invoice statement from database.';
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      }
    });
  }

  printInvoice(): void {
    window.print();
  }

  openShareModal(): void {
    this.showShareModal = true;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  closeShareModal(): void {
    this.showShareModal = false;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  downloadPdf(): void {
    if (!this.invoice) return;

    this.isDownloadingPdf = true;
    this.cdr.markForCheck();

    this.invoiceService.downloadInvoicePdf(this.invoice.id, this.invoice.invoiceNumber).subscribe({
      next: () => {
        this.isDownloadingPdf = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('Failed to download invoice PDF:', err);
        this.isDownloadingPdf = false;
        this.cdr.markForCheck();
      }
    });
  }
}
