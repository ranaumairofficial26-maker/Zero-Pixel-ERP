import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { switchMap, finalize } from 'rxjs';
import { InvoiceService } from '../../services/invoice.service';
import { InvoiceListItem } from '../../models/invoice.model';
import { CustomerService } from '../../../customers/services/customer.service';
import { Customer } from '../../../customers/models/customer.model';
import { ToastService } from '../../../../core/services/toast.service';
import { InvoiceShareModalComponent, ShareableInvoice } from '../../components/invoice-share-modal/invoice-share-modal.component';
import { PrintingInvoiceHandoff, PrintingInvoiceHandoffService } from '../../../production/services/printing-invoice-handoff.service';

@Component({
  selector: 'app-invoice-list',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, InvoiceShareModalComponent],
  templateUrl: './invoice-list.component.html',
  styleUrls: ['./invoice-list.component.scss']
})
export class InvoiceListComponent implements OnInit {
  private invoiceService = inject(InvoiceService);
  private handoffs = inject(PrintingInvoiceHandoffService);
  printingInbox: PrintingInvoiceHandoff[] = [];
  private customerService = inject(CustomerService);
  private toastService = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  invoices: InvoiceListItem[] = [];
  loading: boolean = true;
  searchTerm: string = '';
  selectedPeriod: 'all' | 'daily' | 'weekly' | 'monthly' | 'yearly' = 'all';
  fromDate: string = '';
  toDate: string = '';
  isDownloadingReport: boolean = false;
  currentPage: number = 1;
  pageSize: number = 10;
  totalCount: number = 0;
  totalPages: number = 0;

  // Delete Confirmation Modal State
  invoiceToDelete: InvoiceListItem | null = null;
  isDeleting: boolean = false;

  // Share Modal State
  invoiceToShare: ShareableInvoice | null = null;
  markingPaidId: number | null = null;
  reversingPaidId: number | null = null;
  invoiceToReverse: InvoiceListItem | null = null;

  // Opening Balance Modal State
  showOpeningBalanceModal = false;
  savingOpeningBalance = false;
  loadingCustomers = false;
  customersList: Customer[] = [];
  allInvoicesForOpening: InvoiceListItem[] = [];
  openingCustomerId: number | null = null;
  openingDate: string = new Date().toISOString().split('T')[0];
  openingAmount: number | null = null;
  openingNotes: string = 'Opening Balance brought forward (Prior to ERP)';

  ngOnInit(): void {
    this.loadInvoices();
    this.handoffs.getInbox().subscribe({
      next: rows => {
        this.printingInbox = rows;
        this.cdr.markForCheck();
      }
    });
  }

  get hasCustomDateRange(): boolean {
    return Boolean(this.fromDate || this.toDate);
  }

  loadInvoices(): void {
    this.loading = true;
    this.cdr.markForCheck();
    this.invoiceService.getInvoices(
      this.searchTerm,
      this.currentPage,
      this.pageSize,
      this.selectedPeriod,
      this.fromDate || undefined,
      this.toDate || undefined
    ).subscribe({
      next: (res) => {
        this.invoices = res.items || [];
        this.totalCount = res.totalCount || 0;
        this.totalPages = res.totalPages || 0;
        this.loading = false;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to load invoices:', err);
        this.loading = false;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      }
    });
  }

  onSearch(): void {
    this.currentPage = 1;
    this.loadInvoices();
  }

  onPeriodChange(period: 'all' | 'daily' | 'weekly' | 'monthly' | 'yearly'): void {
    if (this.selectedPeriod === period && !this.hasCustomDateRange) return;
    this.selectedPeriod = period;
    this.fromDate = '';
    this.toDate = '';
    this.currentPage = 1;
    this.loadInvoices();
  }

  onDateRangeChange(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      const temp = this.fromDate;
      this.fromDate = this.toDate;
      this.toDate = temp;
    }
    this.currentPage = 1;
    this.loadInvoices();
  }

  clearDateRange(): void {
    if (!this.hasCustomDateRange) return;
    this.fromDate = '';
    this.toDate = '';
    this.currentPage = 1;
    this.loadInvoices();
  }

  downloadReportPdf(): void {
    if (this.isDownloadingReport) return;
    this.isDownloadingReport = true;
    this.cdr.markForCheck();

    this.invoiceService.downloadReportPdf(
      this.selectedPeriod,
      this.searchTerm,
      this.fromDate || undefined,
      this.toDate || undefined
    ).pipe(
      finalize(() => {
        this.isDownloadingReport = false;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      })
    ).subscribe({
      error: (err) => {
        console.error('Failed to download invoice report PDF:', err);
        this.toastService.error('Failed to download invoice report PDF. Please try again.', 'Download Failed');
      }
    });
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.loadInvoices();
    }
  }

  downloadPdf(inv: InvoiceListItem): void {
    this.invoiceService.downloadInvoicePdf(inv.id, inv.invoiceNumber).subscribe({
      error: (err) => {
        console.error('Failed to download invoice PDF:', err);
        this.toastService.error('Failed to download invoice PDF. Please try again.', 'Download Failed');
      }
    });
  }

  openShareModal(inv: InvoiceListItem): void {
    this.invoiceToShare = {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate,
      customerName: inv.customerName,
      contactNumber: inv.contactNumber,
      email: null,
      total: inv.total,
      advance: inv.advance,
      balance: inv.balance
    };
    this.cdr.markForCheck();
    this.cdr.detectChanges();

    this.invoiceService.getInvoice(inv.id).subscribe({
      next: (fullInv) => {
        if (this.invoiceToShare && this.invoiceToShare.id === inv.id) {
          this.invoiceToShare = {
            ...this.invoiceToShare,
            customerId: fullInv.customerId,
            contactNumber: fullInv.contactNumber || inv.contactNumber,
            email: fullInv.email || null
          };
          this.cdr.markForCheck();
          this.cdr.detectChanges();
        }
      }
    });
  }

  closeShareModal(): void {
    this.invoiceToShare = null;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  openDeleteModal(inv: InvoiceListItem): void {
    this.invoiceToDelete = inv;
    this.isDeleting = false;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  closeDeleteModal(): void {
    if (this.isDeleting) return;
    this.invoiceToDelete = null;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  confirmDeleteInvoice(): void {
    if (!this.invoiceToDelete || this.isDeleting) return;

    const target = this.invoiceToDelete;
    this.isDeleting = true;
    this.cdr.markForCheck();
    this.cdr.detectChanges();

    this.invoiceService.deleteInvoice(target.id).subscribe({
      next: () => {
        this.isDeleting = false;
        this.invoiceToDelete = null;
        this.toastService.success(`Invoice ${target.invoiceNumber} deleted. A copy is kept in Invoice Backup.`, 'Invoice Deleted');
        this.cdr.markForCheck();
        this.cdr.detectChanges();
        this.loadInvoices();
      },
      error: (err) => {
        console.error('Failed to delete invoice:', err);
        this.isDeleting = false;
        this.toastService.error('Failed to delete invoice. Please try again.', 'Delete Failed');
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      }
    });
  }

  getActualAdvance(inv: InvoiceListItem): number {
    const type = (inv.adjustmentType || 'advance').toLowerCase();
    const legacyAdv = type === 'advance' ? (Number(inv.advance) || 0) : 0;
    const directAdv = Number(inv.advanceReceived) || 0;
    return Math.round((legacyAdv + directAdv) * 100) / 100;
  }

  getStatusBadge(inv: InvoiceListItem): { label: string; class: string } {
    if (inv.balance <= 0) {
      return { label: 'Paid', class: 'status-paid' };
    }
    if (this.getActualAdvance(inv) > 0 && inv.balance > 0) {
      return { label: 'Partial', class: 'status-partial' };
    }
    return { label: 'Unpaid', class: 'status-unpaid' };
  }

  markAsPaid(inv: InvoiceListItem): void {
    if (this.markingPaidId !== null || inv.balance <= 0) return;

    this.markingPaidId = inv.id;
    this.cdr.markForCheck();
    this.cdr.detectChanges();

    this.invoiceService.getInvoice(inv.id).pipe(
      switchMap((fullInv) =>
        this.invoiceService.updateInvoice(inv.id, {
          customerId: fullInv.customerId,
          invoiceDate: fullInv.invoiceDate,
          ntnNumber: fullInv.ntnNumber || null,
          clientPoNumber: fullInv.clientPoNumber || null,
          advance: fullInv.total,
          previousBalance: fullInv.previousBalance ?? null,
          notes: fullInv.notes || null,
          items: (fullInv.items || []).map(it => ({
            grNumber: it.grNumber || null,
            description: it.description,
            quantity: it.quantity,
            rate: it.rate
          }))
        })
      ),
      finalize(() => {
        this.markingPaidId = null;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (updated) => {
        this.invoices = this.invoices.map(item =>
          item.id === inv.id
            ? { ...item, advance: updated?.advance ?? item.total, balance: updated?.balance ?? 0 }
            : item
        );
        this.markingPaidId = null;
        this.toastService.success(`Invoice ${inv.invoiceNumber} marked as Paid.`, 'Payment Updated');
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to mark invoice as paid:', err);
        this.toastService.error('Failed to mark invoice as Paid. Please try again.', 'Update Failed');
      }
    });
  }

  openReverseModal(inv: InvoiceListItem): void {
    if (this.reversingPaidId !== null || this.markingPaidId !== null) return;
    if (inv.balance > 0 && this.getActualAdvance(inv) <= 0) return;
    this.invoiceToReverse = inv;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  closeReverseModal(): void {
    if (this.reversingPaidId !== null) return;
    this.invoiceToReverse = null;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  confirmReversePaid(): void {
    const inv = this.invoiceToReverse;
    if (!inv || this.reversingPaidId !== null || this.markingPaidId !== null) return;

    this.reversingPaidId = inv.id;
    this.cdr.markForCheck();
    this.cdr.detectChanges();

    this.invoiceService.getInvoice(inv.id).pipe(
      switchMap((fullInv) =>
        this.invoiceService.updateInvoice(inv.id, {
          customerId: fullInv.customerId,
          invoiceDate: fullInv.invoiceDate,
          ntnNumber: fullInv.ntnNumber || null,
          clientPoNumber: fullInv.clientPoNumber || null,
          adjustmentType: 'advance',
          advance: 0,
          previousBalance: fullInv.previousBalance ?? null,
          notes: fullInv.notes || null,
          items: (fullInv.items || []).map(it => ({
            grNumber: it.grNumber || null,
            description: it.description,
            quantity: it.quantity,
            rate: it.rate
          }))
        })
      ),
      finalize(() => {
        this.reversingPaidId = null;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (updated) => {
        this.invoices = this.invoices.map(item =>
          item.id === inv.id
            ? { ...item, advance: updated?.advance ?? 0, balance: updated?.balance ?? item.total }
            : item
        );
        this.reversingPaidId = null;
        this.invoiceToReverse = null;
        this.toastService.success(`Invoice ${inv.invoiceNumber} reversed to Unpaid.`, 'Payment Reversed');
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to reverse invoice payment:', err);
        this.reversingPaidId = null;
        const msg = err?.error?.detail || err?.error?.title || 'Could not reverse invoice payment.';
        this.toastService.error(msg, 'Reverse Failed');
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      }
    });
  }

  openOpeningBalanceModal(): void {
    this.showOpeningBalanceModal = true;
    this.openingCustomerId = null;
    this.openingDate = new Date().toISOString().split('T')[0];
    this.openingAmount = null;
    this.openingNotes = 'Opening Balance brought forward (Prior to ERP)';

    this.invoiceService.getInvoices('', 1, 100, 'all').subscribe({
      next: (res) => {
        this.allInvoicesForOpening = res.items || [];
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      },
      error: () => {}
    });

    if (this.customersList.length === 0) {
      this.loadingCustomers = true;
      this.customerService.getCustomers('', 'active', 1, 200).subscribe({
        next: (res) => {
          this.customersList = res.items || [];
          this.loadingCustomers = false;
          this.cdr.markForCheck();
          this.cdr.detectChanges();
        },
        error: () => {
          this.loadingCustomers = false;
          this.toastService.error('Unable to load customers list.', 'Error');
          this.cdr.markForCheck();
          this.cdr.detectChanges();
        }
      });
    }
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  closeOpeningBalanceModal(): void {
    if (this.savingOpeningBalance) return;
    this.showOpeningBalanceModal = false;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  private isOpeningRecord(inv: InvoiceListItem): boolean {
    if (inv.isOpeningBalance) return true;
    return (inv.notes || '').toLowerCase().includes('opening balance');
  }

  getCustomerOpeningBalanceTotal(customerId: number | null): number {
    if (!customerId) return 0;
    const list = this.allInvoicesForOpening.length > 0 ? this.allInvoicesForOpening : this.invoices;
    const sum = list
      .filter(i => Number(i.customerId) === Number(customerId) && this.isOpeningRecord(i) && i.balance > 0)
      .reduce((acc, i) => acc + (Number(i.balance) || 0), 0);
    return Math.round(sum * 100) / 100;
  }

  getCustomerOldBalanceTotal(customerId: number | null): number {
    if (!customerId) return 0;
    const list = this.allInvoicesForOpening.length > 0 ? this.allInvoicesForOpening : this.invoices;
    const sum = list
      .filter(i => Number(i.customerId) === Number(customerId) && i.balance > 0)
      .reduce((acc, i) => acc + (Number(i.balance) || 0), 0);
    return Math.round(sum * 100) / 100;
  }

  getSelectedOpeningCustomerRecords(): InvoiceListItem[] {
    if (!this.openingCustomerId) return [];
    const list = this.allInvoicesForOpening.length > 0 ? this.allInvoicesForOpening : this.invoices;
    return list.filter(i => Number(i.customerId) === Number(this.openingCustomerId) && i.balance > 0);
  }

  saveOpeningBalance(): void {
    if (this.savingOpeningBalance) return;
    const custId = Number(this.openingCustomerId || 0);
    const amt = Math.round((Number(this.openingAmount) || 0) * 100) / 100;

    if (custId <= 0) {
      this.toastService.error('Please select a customer.', 'Validation');
      return;
    }
    if (amt <= 0) {
      this.toastService.error('Opening balance amount must be greater than zero.', 'Validation');
      return;
    }

    const notesText = (this.openingNotes || '').trim() || 'Opening Balance brought forward (Prior to ERP)';
    this.savingOpeningBalance = true;
    this.cdr.markForCheck();
    this.cdr.detectChanges();

    this.invoiceService.createInvoice({
      customerId: custId,
      invoiceDate: this.openingDate ? new Date(this.openingDate).toISOString() : new Date().toISOString(),
      adjustmentType: 'advance',
      advance: 0,
      notes: notesText,
      items: [
        {
          grNumber: 'OPENING',
          description: 'Opening Balance (Prior to ERP)',
          quantity: 1,
          rate: amt
        }
      ]
    }).pipe(
      finalize(() => {
        this.savingOpeningBalance = false;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (created) => {
        this.savingOpeningBalance = false;
        this.showOpeningBalanceModal = false;
        this.toastService.success(
          `Opening Balance ${created.invoiceNumber} (Rs. ${amt.toLocaleString('en-PK', { minimumFractionDigits: 2 })}) added.`,
          'Opening Balance Saved'
        );
        this.loadInvoices();
      },
      error: (err) => {
        console.error('Failed to add opening balance:', err);
        const msg = err?.error?.detail || err?.error?.title || 'Failed to save opening balance.';
        this.toastService.error(msg, 'Save Failed');
      }
    });
  }
}

