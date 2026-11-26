import { Component, OnInit, inject, ChangeDetectorRef, HostListener, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators } from '@angular/forms';
import { InvoiceService } from '../../services/invoice.service';
import { Invoice, InvoiceAdjustmentType, InvoiceListItem } from '../../models/invoice.model';
import { CustomerService } from '../../../customers/services/customer.service';
import { Customer } from '../../../customers/models/customer.model';
import { InvoiceShareModalComponent } from '../../components/invoice-share-modal/invoice-share-modal.component';
import { FormDraftService } from '../../../../core/services/form-draft.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { PrintingInvoiceHandoffService } from '../../../production/services/printing-invoice-handoff.service';

@Component({
  selector: 'app-invoice-form',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, ReactiveFormsModule, InvoiceShareModalComponent],
  templateUrl: './invoice-form.component.html',
  styleUrls: ['./invoice-form.component.scss']
})
export class InvoiceFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private invoiceService = inject(InvoiceService);
  private handoffs = inject(PrintingInvoiceHandoffService);
  private printingHandoffId: number | null = null;
  private customerService = inject(CustomerService);
  private draftService = inject(FormDraftService);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  private readonly DRAFT_KEY = 'invoice_create';
  private readonly ADMIN_DEFAULT_NOTES =
    '1. Please make the payment through cash/cheque in favor of ZEROPIXEL\n2. Any discrepancy in quantity or quality must be reported within 48 hours of delivery.';
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private elRef = inject(ElementRef);

  invoiceForm!: FormGroup;
  isEditMode: boolean = false;
  invoiceId: number | null = null;
  loading: boolean = true;
  saving: boolean = false;
  savingAndDownloading: boolean = false;
  errorMessage: string | null = null;

  showSuccessModal: boolean = false;
  savedInvoice: Invoice | null = null;
  isDownloadingModalPdf: boolean = false;
  showShareModal: boolean = false;

  customersList: Customer[] = [];
  selectedCustomer: Customer | null = null;
  previewInvoiceNumber: string = 'Auto-Generated';

  // Customer Opening & Previous Balance state
  allInvoicesCache: InvoiceListItem[] = [];
  customerOpeningInvoices: InvoiceListItem[] = [];
  customerPreviousInvoices: InvoiceListItem[] = [];
  selectedOpeningDropdownValue: string = '';
  selectedOpeningDropdownLabel: string = '';
  isOpeningDropdownOpen: boolean = false;

  // Optional bottom Advance Payment state
  bottomAdvanceMode: 'none' | 'advance' = 'none';
  bottomAdvanceAmount: number | null = null;

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.isOpeningDropdownOpen) return;
    const dropdownEl = this.elRef.nativeElement.querySelector('.obs-custom-select');
    if (dropdownEl && !dropdownEl.contains(event.target as Node)) {
      this.isOpeningDropdownOpen = false;
      this.cdr.markForCheck();
    }
  }

  toggleOpeningDropdown(): void {
    this.isOpeningDropdownOpen = !this.isOpeningDropdownOpen;
    this.cdr.markForCheck();
  }

  private getUserNotesStorageKey(): string {
    const email = (this.authService.currentUser()?.email || 'default').trim().toLowerCase();
    return `zp_user_invoice_notes_v1_${email}`;
  }

  private getDefaultNotesForCurrentUser(): string {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(this.getUserNotesStorageKey());
        if (saved !== null) {
          return saved;
        }
      }
    } catch {}
    return this.authService.isAdmin() ? this.ADMIN_DEFAULT_NOTES : '';
  }

  saveNotesAsMyDefault(): void {
    const val = (this.invoiceForm?.get('notes')?.value || '').toString();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.getUserNotesStorageKey(), val);
      }
      this.toastService.success('Saved as your default payment terms for future invoices.');
    } catch {
      this.toastService.error('Unable to save default payment terms.');
    }
  }

  ngOnInit(): void {
    this.initForm();
    this.loadCustomers();
    this.loadAllInvoicesForBalanceLookup();
  }

  private initForm(): void {
    const today = new Date().toISOString().split('T')[0];

    this.invoiceForm = this.fb.group({
      customerId: [null, [Validators.required]],
      invoiceDate: [today, [Validators.required]],
      ntnNumber: [''],
      clientPoNumber: [''],
      adjustmentType: ['tax_amount'],
      advance: [0, [Validators.required, Validators.min(0)]],
      previousBalance: [null, [Validators.min(0)]],
      notes: [this.getDefaultNotesForCurrentUser()],
      items: this.fb.array([])
    });

    // Listen to advance or adjustmentType changes for live balance update
    this.invoiceForm.get('advance')?.valueChanges.subscribe(() => {
      this.validateAdvance();
    });
    this.invoiceForm.get('adjustmentType')?.valueChanges.subscribe(() => {
      this.validateAdvance();
    });

    // Listen to customerId changes to auto-fill NTN# and Customer Snapshot
    this.invoiceForm.get('customerId')?.valueChanges.subscribe((val) => {
      this.applySelectedCustomer(val);
    });
  }

  get items(): FormArray {
    return this.invoiceForm.get('items') as FormArray;
  }

  createItemRow(grNumber: string = '', description: string = '', quantity: number = 1000, rate: number = 0): FormGroup {
    const row = this.fb.group({
      grNumber: [grNumber],
      description: [description, [Validators.required]],
      quantity: [quantity, [Validators.required, Validators.min(0.0001)]],
      rate: [rate, [Validators.required, Validators.min(0)]],
      amount: [{ value: quantity * rate, disabled: true }]
    });

    row.get('quantity')?.valueChanges.subscribe(() => this.updateRowAmount(row));
    row.get('rate')?.valueChanges.subscribe(() => this.updateRowAmount(row));

    return row;
  }

  private updateRowAmount(row: FormGroup): void {
    const qty = Number(row.get('quantity')?.value) || 0;
    const rate = Number(row.get('rate')?.value) || 0;
    const amount = Math.round(qty * rate * 100) / 100;
    row.get('amount')?.setValue(amount, { emitEvent: false });
    this.validateAdvance();
  }

  addItem(): void {
    this.items.push(this.createItemRow());
    this.validateAdvance();
  }

  removeItem(index: number): void {
    if (this.items.length > 1) {
      this.items.removeAt(index);
      this.validateAdvance();
    }
  }

  private loadCustomers(): void {
    this.customerService.getCustomers('', 'active', 1, 50).subscribe({
      next: (res) => {
        this.customersList = res.items || [];
        this.checkRouteAndLoadData();
      },
      error: (err) => {
        console.error('Failed to load customers:', err);
        this.checkRouteAndLoadData();
      }
    });
  }

  private checkRouteAndLoadData(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.isEditMode = true;
      this.invoiceId = Number(idParam);
      this.loadInvoiceForEdit(this.invoiceId);
    } else {
      this.isEditMode = false;
      this.draftService.clear(this.DRAFT_KEY);

      // Start with a fresh, clean initial row
      if (this.items.length === 0) {
        this.addItem();
      }

      const handoffId = Number(this.route.snapshot.queryParamMap.get('handoffId'));
      if (handoffId > 0) {
        this.handoffs.getInboxItem(handoffId).subscribe({
          next: handoff => {
            if (handoff.invoiceId) {
              this.errorMessage = 'This printing job already has an invoice.';
              return;
            }
            this.printingHandoffId = handoff.id;
            this.invoiceForm.patchValue({ customerId: handoff.customerId });
            this.items.clear();
            for (const item of handoff.items) {
              this.items.push(this.createItemRow(handoff.jobNumber, item.description || item.productName, item.quantity, item.unitPrice));
            }
            this.cdr.detectChanges();
          },
          error: () => this.errorMessage = 'Unable to load the printing job for invoicing.'
        });
      }

      this.loadNextInvoiceNumber();
      this.loading = false;
      this.cdr.markForCheck();
      this.cdr.detectChanges();
    }
  }

  private loadNextInvoiceNumber(): void {
    this.invoiceService.getNextInvoiceNumber().subscribe({
      next: (res) => {
        this.previewInvoiceNumber = res.invoiceNumber;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      },
      error: () => {
        this.previewInvoiceNumber = 'Auto-Generated';
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      }
    });
  }

  private loadInvoiceForEdit(id: number): void {
    this.invoiceService.getInvoiceById(id).subscribe({
      next: (inv) => {
        this.previewInvoiceNumber = inv.invoiceNumber;
        const dateStr = inv.invoiceDate ? inv.invoiceDate.split('T')[0] : '';

        const rawType = (inv.adjustmentType as InvoiceAdjustmentType) || 'tax_amount';
        const isLegacyAdvance = rawType === 'advance' && inv.advance > 0;
        const adjType: InvoiceAdjustmentType = isLegacyAdvance || rawType === 'advance' ? 'tax_amount' : rawType;
        const isPct = adjType === 'tax_percent' || adjType === 'percent_off';

        const existingAdv = Math.round(((Number(inv.advanceReceived) || 0) + (isLegacyAdvance ? (Number(inv.advance) || 0) : 0)) * 100) / 100;
        this.bottomAdvanceMode = existingAdv > 0 ? 'advance' : 'none';
        this.bottomAdvanceAmount = existingAdv > 0 ? existingAdv : null;

        this.invoiceForm.patchValue({
          customerId: inv.customerId,
          invoiceDate: dateStr,
          ntnNumber: inv.ntnNumber || '',
          clientPoNumber: inv.clientPoNumber || '',
          adjustmentType: adjType,
          advance: isLegacyAdvance ? 0 : (isPct ? (inv.adjustmentRate ?? 0) : inv.advance),
          previousBalance: inv.previousBalance ?? null,
          notes: inv.notes || ''
        });

        // Set customer display
        this.selectedCustomer = this.customersList.find(c => c.clientId === inv.customerId) || {
          clientId: inv.customerId,
          companyName: inv.customerName,
          contactPerson: null,
          phone: inv.contactNumber,
          email: inv.email,
          address: inv.billingAddress,
          isActive: true,
          createdAt: '',
          updatedAt: '',
          isArchived: false
        };

        // Populate items
        this.items.clear();
        if (inv.items && inv.items.length > 0) {
          inv.items.forEach(item => {
            this.items.push(this.createItemRow(
              item.grNumber || '',
              item.description || '',
              item.quantity,
              item.rate
            ));
          });
        } else {
          this.addItem();
        }

        this.loading = false;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to load invoice:', err);
        this.errorMessage = 'Failed to load invoice details.';
        this.loading = false;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      }
    });
  }

  onCustomerChange(event?: Event): void {
    const formCustId = this.invoiceForm.get('customerId')?.value;
    if (formCustId) {
      this.applySelectedCustomer(formCustId);
      return;
    }
    if (event) {
      const select = event.target as HTMLSelectElement;
      const raw = select?.value || '';
      const parsed = Number(raw.includes(':') ? raw.split(':').pop()?.trim() : raw);
      this.applySelectedCustomer(parsed || null);
    }
  }

  private applySelectedCustomer(rawCustId: any): void {
    const custId = typeof rawCustId === 'number'
      ? rawCustId
      : Number(String(rawCustId || '').split(':').pop()?.trim());

    if (!custId || isNaN(custId)) {
      this.selectedCustomer = null;
      this.customerOpeningInvoices = [];
      this.customerPreviousInvoices = [];
      this.selectedOpeningDropdownValue = '';
      this.selectedOpeningDropdownLabel = '';
      this.isOpeningDropdownOpen = false;
      if (!this.isEditMode) {
        this.invoiceForm.patchValue(
          { ntnNumber: '', previousBalance: null },
          { emitEvent: false }
        );
      }
      this.cdr.markForCheck();
      this.cdr.detectChanges();
      return;
    }

    this.refreshCustomerOldBalances(custId);

    const found = this.customersList.find(c => Number(c.clientId) === custId);
    if (found) {
      this.selectedCustomer = found;
      this.invoiceForm.patchValue(
        { ntnNumber: found.ntnNumber || '' },
        { emitEvent: false }
      );
      this.cdr.markForCheck();
      this.cdr.detectChanges();
    }

    // Always fetch latest customer record by ID to ensure fresh NTN# & details
    this.customerService.getCustomerById(custId).subscribe({
      next: (cust) => {
        this.selectedCustomer = cust;
        const idx = this.customersList.findIndex(c => Number(c.clientId) === custId);
        if (idx !== -1) {
          this.customersList[idx] = cust;
        }
        const currentNtn = this.invoiceForm.get('ntnNumber')?.value;
        if (cust.ntnNumber || !this.isEditMode || !currentNtn) {
          this.invoiceForm.patchValue(
            { ntnNumber: cust.ntnNumber || (this.isEditMode ? currentNtn : '') || '' },
            { emitEvent: false }
          );
        }
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      }
    });
  }

  get total(): number {
    let sum = 0;
    for (let i = 0; i < this.items.length; i++) {
      const row = this.items.at(i);
      const qty = Number(row.get('quantity')?.value) || 0;
      const rate = Number(row.get('rate')?.value) || 0;
      sum += qty * rate;
    }
    return Math.round(sum * 100) / 100;
  }

  get adjustmentType(): InvoiceAdjustmentType {
    return (this.invoiceForm.get('adjustmentType')?.value as InvoiceAdjustmentType) || 'advance';
  }

  get isPercentageMode(): boolean {
    return this.adjustmentType === 'tax_percent' || this.adjustmentType === 'percent_off';
  }

  get advance(): number {
    return Math.max(0, Number(this.invoiceForm.get('advance')?.value) || 0);
  }

  get calculatedAdjustmentAmount(): number {
    if (this.isPercentageMode) {
      return Math.round((this.total * this.advance / 100) * 100) / 100;
    }
    return Math.round(this.advance * 100) / 100;
  }

  get balance(): number {
    if (this.adjustmentType === 'tax_amount' || this.adjustmentType === 'tax_percent') {
      return Math.round((this.total + this.calculatedAdjustmentAmount) * 100) / 100;
    }
    return Math.max(0, Math.round((this.total - this.calculatedAdjustmentAmount) * 100) / 100);
  }

  get previousBalanceAmount(): number {
    const val = Number(this.invoiceForm?.get('previousBalance')?.value || 0);
    return val > 0 ? Math.round(val * 100) / 100 : 0;
  }

  get totalBalance(): number {
    return Math.round((this.balance + this.previousBalanceAmount) * 100) / 100;
  }

  get cleanBottomAdvance(): number {
    if (this.bottomAdvanceMode !== 'advance') return 0;
    const val = Number(this.bottomAdvanceAmount || 0);
    return val > 0 ? Math.round(val * 100) / 100 : 0;
  }

  get netBalanceAfterAdvance(): number {
    return Math.max(0, Math.round((this.totalBalance - this.cleanBottomAdvance) * 100) / 100);
  }

  onBottomAdvanceModeChange(mode: 'none' | 'advance'): void {
    this.bottomAdvanceMode = mode;
    if (mode === 'none') {
      this.bottomAdvanceAmount = null;
    }
    this.cdr.markForCheck();
  }

  onBottomAdvanceAmountChange(val: any): void {
    const num = Number(val);
    this.bottomAdvanceAmount = !isNaN(num) && num >= 0 ? num : null;
    this.cdr.markForCheck();
  }

  private loadAllInvoicesForBalanceLookup(): void {
    this.invoiceService.getInvoices('', 1, 100, 'all').subscribe({
      next: (res) => {
        this.allInvoicesCache = res.items || [];
        const currentCustId = Number(this.invoiceForm?.get('customerId')?.value || 0);
        if (currentCustId > 0) {
          this.refreshCustomerOldBalances(currentCustId);
        }
      },
      error: () => {}
    });
  }

  private isOpeningBalanceRecord(inv: InvoiceListItem): boolean {
    if (inv.isOpeningBalance) return true;
    const notes = (inv.notes || '').toLowerCase();
    return notes.includes('opening balance');
  }

  private refreshCustomerOldBalances(customerId: number): void {
    const custInvoices = (this.allInvoicesCache || []).filter(
      inv => Number(inv.customerId) === customerId && (!this.isEditMode || inv.id !== this.invoiceId)
    );

    this.customerOpeningInvoices = custInvoices.filter(inv => this.isOpeningBalanceRecord(inv) && inv.balance > 0);
    this.customerPreviousInvoices = custInvoices.filter(inv => !this.isOpeningBalanceRecord(inv) && inv.balance > 0);
    this.selectedOpeningDropdownValue = '';
    this.selectedOpeningDropdownLabel = '';
    this.isOpeningDropdownOpen = false;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  get customerOpeningBalanceTotal(): number {
    const sum = this.customerOpeningInvoices.reduce((acc, inv) => acc + (Number(inv.balance) || 0), 0);
    return Math.round(sum * 100) / 100;
  }

  get customerPreviousInvoicesTotal(): number {
    const sum = this.customerPreviousInvoices.reduce((acc, inv) => acc + (Number(inv.balance) || 0), 0);
    return Math.round(sum * 100) / 100;
  }

  get customerAllOldBalanceTotal(): number {
    return Math.round((this.customerOpeningBalanceTotal + this.customerPreviousInvoicesTotal) * 100) / 100;
  }

  private formatPkr(amount: number): string {
    return (Number(amount) || 0).toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  onOpeningBalanceDropdownChange(selectedVal: string): void {
    this.selectedOpeningDropdownValue = selectedVal;
    this.isOpeningDropdownOpen = false;
    if (!selectedVal) {
      this.selectedOpeningDropdownLabel = '';
      return;
    }

    if (selectedVal === 'CLEAR') {
      this.selectedOpeningDropdownValue = '';
      this.selectedOpeningDropdownLabel = '';
      this.applyPreviousBalanceValue(null);
      return;
    }

    if (selectedVal === 'OPENING_TOTAL') {
      this.selectedOpeningDropdownLabel = `Total Opening Balance — Rs. ${this.formatPkr(this.customerOpeningBalanceTotal)}`;
      this.applyPreviousBalanceValue(this.customerOpeningBalanceTotal);
      return;
    }

    if (selectedVal === 'PREV_TOTAL') {
      this.selectedOpeningDropdownLabel = `All Unpaid Invoices (${this.customerPreviousInvoices.length}) — Rs. ${this.formatPkr(this.customerPreviousInvoicesTotal)}`;
      this.applyPreviousBalanceValue(this.customerPreviousInvoicesTotal);
      return;
    }

    if (selectedVal === 'ALL_TOTAL') {
      this.selectedOpeningDropdownLabel = `Opening + Unpaid Invoices — Rs. ${this.formatPkr(this.customerAllOldBalanceTotal)}`;
      this.applyPreviousBalanceValue(this.customerAllOldBalanceTotal);
      return;
    }

    if (selectedVal.startsWith('INV:')) {
      const invId = Number(selectedVal.substring(4));
      const foundOpening = this.customerOpeningInvoices.find(i => i.id === invId);
      if (foundOpening) {
        this.selectedOpeningDropdownLabel = `Opening Balance (${foundOpening.invoiceNumber}) — Rs. ${this.formatPkr(foundOpening.balance)}`;
        this.applyPreviousBalanceValue(foundOpening.balance);
        return;
      }
      const foundPrev = this.customerPreviousInvoices.find(i => i.id === invId);
      if (foundPrev) {
        this.selectedOpeningDropdownLabel = `Unpaid Invoice (${foundPrev.invoiceNumber}) — Rs. ${this.formatPkr(foundPrev.balance)}`;
        this.applyPreviousBalanceValue(foundPrev.balance);
      }
    }
  }

  applyPreviousBalanceValue(amount: number | null): void {
    const clean = amount && amount > 0 ? Math.round(amount * 100) / 100 : null;
    this.invoiceForm.patchValue({ previousBalance: clean });
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  get isAdvanceInvalid(): boolean {
    if (this.adjustmentType === 'percent_off') {
      return this.advance > 100;
    }
    if (this.adjustmentType === 'advance') {
      return this.advance > this.total;
    }
    return false;
  }

  get adjustmentErrorMessage(): string {
    if (this.adjustmentType === 'percent_off') {
      return 'Discount percentage cannot exceed 100%.';
    }
    return `Advance amount cannot exceed Total (Rs. ${this.total.toFixed(2)}).`;
  }

  get savedAdjustmentLabel(): string {
    if (!this.savedInvoice) return 'Advance';
    switch (this.savedInvoice.adjustmentType) {
      case 'tax_amount':
        return 'Tax';
      case 'tax_percent':
        return this.savedInvoice.adjustmentRate != null ? `Tax (${this.savedInvoice.adjustmentRate}%)` : 'Tax';
      case 'percent_off':
        return this.savedInvoice.adjustmentRate != null ? `Discount (${this.savedInvoice.adjustmentRate}% Off)` : 'Discount';
      default:
        return 'Advance';
    }
  }

  private validateAdvance(): void {
    const advControl = this.invoiceForm.get('advance');
    if (this.isAdvanceInvalid) {
      advControl?.setErrors({ advanceExceedsTotal: true });
    } else if (advControl?.hasError('advanceExceedsTotal')) {
      advControl?.setErrors(null);
    }
  }

  onSubmit(downloadPdfImmediately: boolean = false): void {
    this.errorMessage = null;

    if (this.invoiceForm.invalid) {
      this.invoiceForm.markAllAsTouched();
      this.errorMessage = 'Please fix all highlighted errors before saving.';
      return;
    }

    if (this.isAdvanceInvalid) {
      this.errorMessage = this.adjustmentErrorMessage;
      return;
    }

    if (this.items.length === 0) {
      this.errorMessage = 'Invoice must have at least one printing item.';
      return;
    }

    if (downloadPdfImmediately) {
      this.savingAndDownloading = true;
    } else {
      this.saving = true;
    }

    const formVal = this.invoiceForm.getRawValue();

    const payload = {
      printingHandoffId: this.printingHandoffId,
      customerId: Number(formVal.customerId),
      invoiceDate: formVal.invoiceDate ? new Date(formVal.invoiceDate).toISOString() : new Date().toISOString(),
      ntnNumber: formVal.ntnNumber ? formVal.ntnNumber.trim() : null,
      clientPoNumber: formVal.clientPoNumber ? formVal.clientPoNumber.trim() : null,
      adjustmentType: this.adjustmentType,
      adjustmentRate: this.isPercentageMode ? this.advance : null,
      advance: this.calculatedAdjustmentAmount,
      advanceReceived: this.cleanBottomAdvance,
      previousBalance: this.previousBalanceAmount > 0 ? this.previousBalanceAmount : null,
      notes: formVal.notes || null,
      items: formVal.items.map((it: any) => ({
        grNumber: it.grNumber ? it.grNumber.trim() : null,
        description: it.description.trim(),
        quantity: Number(it.quantity) || 0,
        rate: Number(it.rate) || 0
      }))
    };

    const onSaved = (res: Invoice) => {
      this.saving = false;
      this.savingAndDownloading = false;
      this.draftService.clear(this.DRAFT_KEY);
      this.handleSaveSuccess(res, downloadPdfImmediately);
      this.cdr.markForCheck();
      this.cdr.detectChanges();
    };

    if (this.isEditMode && this.invoiceId) {
      this.invoiceService.updateInvoice(this.invoiceId, payload).subscribe({
        next: onSaved,
        error: (err) => {
          this.saving = false;
          this.savingAndDownloading = false;
          this.errorMessage = err?.error?.detail || 'Failed to update invoice. Please check the entered data.';
          this.cdr.markForCheck();
          this.cdr.detectChanges();
        }
      });
    } else {
      this.invoiceService.createInvoice(payload).subscribe({
        next: onSaved,
        error: (err) => {
          this.saving = false;
          this.savingAndDownloading = false;
          this.errorMessage = err?.error?.detail || 'Failed to create invoice. Please check the entered data.';
          this.cdr.markForCheck();
          this.cdr.detectChanges();
        }
      });
    }
  }

  private handleSaveSuccess(res: Invoice, downloadPdf: boolean): void {
    this.savedInvoice = res;
    if (downloadPdf) {
      this.invoiceService.downloadInvoicePdf(res.id, res.invoiceNumber).subscribe({
        error: (err) => console.error('Failed to trigger immediate PDF download:', err)
      });
    }
    this.showSuccessModal = true;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  downloadSavedPdf(): void {
    if (!this.savedInvoice) return;
    this.isDownloadingModalPdf = true;
    this.cdr.markForCheck();
    this.invoiceService.downloadInvoicePdf(this.savedInvoice.id, this.savedInvoice.invoiceNumber).subscribe({
      next: () => {
        this.isDownloadingModalPdf = false;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to download invoice PDF:', err);
        this.isDownloadingModalPdf = false;
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      }
    });
  }

  openShareSavedModal(): void {
    this.showShareModal = true;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  closeShareSavedModal(): void {
    this.showShareModal = false;
    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  closeSuccessModalAndNavigate(target: 'view' | 'list' | 'new'): void {
    const invId = this.savedInvoice?.id;
    this.showSuccessModal = false;

    if (target === 'view' && invId) {
      this.router.navigate(['/admin/invoices/view', invId]);
    } else if (target === 'list') {
      this.router.navigate(['/admin/invoices']);
    } else if (target === 'new') {
      this.savedInvoice = null;
      this.invoiceForm.reset({
        customerId: null,
        invoiceDate: new Date().toISOString().split('T')[0],
        ntnNumber: '',
        clientPoNumber: '',
        advance: 0,
        notes: '1. Please make the payment through cash/cheque in favor of ZEROPIXEL\n2. Any discrepancy in quantity or quality must be reported within 48 hours of delivery.'
      });
      while (this.items.length !== 0) {
        this.items.removeAt(0);
      }
      this.addItem();
      this.loadNextInvoiceNumber();
    }
  }
}

