import { Component, OnInit, inject, signal, computed, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  FinanceAccountingStoreService,
  ACCOUNT_CATEGORIES,
  AccountCategory,
  LedgerAccount,
  JournalEntry,
  BackfillDryRunReport
} from '../../../services/finance-accounting-store.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { InvoiceService } from '../../../../invoices/services/invoice.service';
import { FinanceReceiptsService } from '../../sales/receipts/finance-receipts.service';
import { SupplierBillService } from '../../../../procurement/services/supplier-bill.service';
import { SupplierPaymentService } from '../../../../procurement/services/supplier-payment.service';

interface DraftLine {
  accountId: number | null;
  description: string;
  debit: number | null;
  credit: number | null;
}

interface ErpSourceRecordOption {
  key: string;
  type: 'invoice' | 'receipt' | 'bill' | 'payment';
  typeLabel: string;
  reference: string;
  partyName: string;
  date: string;
  amount: number;
  summary: string;
}

@Component({
  selector: 'app-finance-journal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="journal-page">
      <header class="jp-header">
        <div>
          <h1 class="page-title">Journal &amp; General Ledger</h1>
        </div>

        <div class="jp-header-actions">
          <button type="button" class="btn-outline" (click)="openDryRunModal()">
            Report
          </button>
          <button type="button" class="btn-outline" (click)="store.syncFromBackend()" [disabled]="store.syncing()">
            {{ store.syncing() ? 'Syncing...' : '↻ Refresh' }}
          </button>
          <button type="button" class="btn-primary" (click)="activeTab.set('entries'); showEntryForm.set(true)">
            + New Journal Entry
          </button>
        </div>
      </header>

      <!-- Tabs + Search -->
      <div class="jp-toolbar">
        <div class="jp-tabs">
          <button type="button" class="jp-tab" [class.active]="activeTab() === 'entries'" (click)="activeTab.set('entries')">
            Journal Entries ({{ store.entries().length }})
          </button>
          <button type="button" class="jp-tab" [class.active]="activeTab() === 'accounts'" (click)="activeTab.set('accounts')">
            Ledger Accounts ({{ store.accounts().length }})
          </button>
          <button type="button" class="jp-tab" [class.active]="activeTab() === 'reconciliation'" (click)="activeTab.set('reconciliation')">
            Reconciliation
          </button>
        </div>

        <input
          type="text"
          class="jp-search"
          [ngModel]="searchTerm()"
          (ngModelChange)="searchTerm.set($event)"
          placeholder="Search journal #, source document, account code or name..."
        />
      </div>

      <!-- TAB 1: JOURNAL ENTRIES (MANUAL + SYSTEM-GENERATED) -->
      <div *ngIf="activeTab() === 'entries'">
        <section class="je-form-card" *ngIf="showEntryForm()">
          <div class="je-form-header">
            <h3>New Manual Double-Entry Journal</h3>
            <button type="button" class="btn-close-x" (click)="showEntryForm.set(false)">&times;</button>
          </div>

          <!-- Quick Access to Existing ERP Records (Invoices, Receipts, Bills, Payments) -->
          <div class="je-source-bar">
            <div class="je-field">
              <label>Source Module (Optional)</label>
              <select class="form-ctrl" [(ngModel)]="selectedSourceType" (ngModelChange)="selectedSourceKey = ''">
                <option value="all">All ERP Records ({{ erpSourceRecords.length }})</option>
                <option value="invoice">Sales Invoices</option>
                <option value="receipt">Customer Receipts</option>
                <option value="bill">Supplier Bills</option>
                <option value="payment">Supplier Payments</option>
              </select>
            </div>

            <div class="je-field" style="grid-column: span 2;">
              <label>Load From Existing ERP Record (Auto-Fill Reference &amp; Amount)</label>
              <select class="form-ctrl" [(ngModel)]="selectedSourceKey" (ngModelChange)="onSelectErpSource($event)">
                <option value="">
                  {{ filteredErpSourceRecords.length > 0
                    ? '-- Select Invoice / Receipt / Bill / Payment to Auto-Fill --'
                    : '-- No ERP Records Found --' }}
                </option>
                <option *ngFor="let rec of filteredErpSourceRecords" [value]="rec.key">
                  [{{ rec.typeLabel }}] {{ rec.reference }} — {{ rec.partyName }} — Rs {{ rec.amount | number:'1.2-2' }} ({{ rec.date | date:'dd MMM yyyy' }})
                </option>
              </select>
            </div>
          </div>

          <div class="je-meta-grid">
            <div class="je-field">
              <label>Transaction Date</label>
              <input type="date" class="form-ctrl" [(ngModel)]="entryDate" />
            </div>
            <div class="je-field">
              <label>Reference</label>
              <div class="ref-input-row">
                <input type="text" class="form-ctrl" [(ngModel)]="entryReference" placeholder="e.g. RENT-NOV-2026" />
                <button type="button" class="btn-auto-ref" (click)="generateAutoReference()" title="Generate Auto Voucher Reference">Auto</button>
              </div>
            </div>
            <div class="je-field" style="grid-column: span 2;">
              <label>Description *</label>
              <input type="text" class="form-ctrl" [(ngModel)]="entryNarration" placeholder="Describe this accounting entry..." />
            </div>
          </div>

          <div class="coa-table-wrap" style="margin-top: 0.85rem;">
            <table class="coa-table">
              <thead>
                <tr>
                  <th style="width: 36%;">ACCOUNT</th>
                  <th>LINE DESCRIPTION</th>
                  <th style="width: 140px; text-align: right;">DEBIT (PKR)</th>
                  <th style="width: 140px; text-align: right;">CREDIT (PKR)</th>
                  <th style="width: 48px;"></th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let line of draftLines; let i = index">
                  <td>
                    <select class="form-ctrl" [(ngModel)]="line.accountId">
                      <option [ngValue]="null">-- Select Account --</option>
                      <optgroup *ngFor="let cat of categories" [label]="cat">
                        <option *ngFor="let acc of store.getAccountsByCategory(cat)" [ngValue]="acc.id">
                          {{ acc.code }} — {{ acc.name }}{{ acc.isControl ? ' [Control]' : '' }}
                        </option>
                      </optgroup>
                    </select>
                  </td>
                  <td>
                    <input type="text" class="form-ctrl" [(ngModel)]="line.description" placeholder="Line memo..." />
                  </td>
                  <td>
                    <input type="number" min="0" step="0.01" class="form-ctrl num" [(ngModel)]="line.debit" (ngModelChange)="onDebitInput(line)" placeholder="0.00" />
                  </td>
                  <td>
                    <input type="number" min="0" step="0.01" class="form-ctrl num" [(ngModel)]="line.credit" (ngModelChange)="onCreditInput(line)" placeholder="0.00" />
                  </td>
                  <td style="text-align: center;">
                    <button type="button" class="btn-del-line" (click)="removeDraftLine(i)" [disabled]="draftLines.length <= 2">&times;</button>
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="je-totals-row">
                  <td colspan="2">
                    <button type="button" class="btn-add-line" (click)="addDraftLine()">+ Add Line</button>
                  </td>
                  <td class="num-bold">Rs {{ draftTotalDebit | number:'1.2-2' }}</td>
                  <td class="num-bold">Rs {{ draftTotalCredit | number:'1.2-2' }}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div class="je-form-footer">
            <span class="balance-pill" [class.ok]="isDraftReady" [class.err]="!isDraftReady">
              <ng-container *ngIf="draftTotalDebit === 0 && draftTotalCredit === 0">
                Enter Debit &amp; Credit amounts
              </ng-container>
              <ng-container *ngIf="(draftTotalDebit > 0 || draftTotalCredit > 0) && draftDifference > 0">
                &#9888; Out of Balance by Rs {{ draftDifference | number:'1.2-2' }}
              </ng-container>
              <ng-container *ngIf="isDraftBalanced && !hasAllLineAccounts">
                &#9888; Balanced (Rs {{ draftTotalDebit | number:'1.2-2' }}) — Select an Account for both lines
              </ng-container>
              <ng-container *ngIf="isDraftReady">
                &#10003; Balanced (Rs {{ draftTotalDebit | number:'1.2-2' }}) — Ready to Post
              </ng-container>
            </span>
            <div style="display: flex; gap: 0.55rem; flex-wrap: wrap;">
              <button type="button" class="btn-outline" (click)="submitManualJournal(false)" [disabled]="!isDraftReady">
                Save as Draft
              </button>
              <button type="button" class="btn-primary" (click)="submitManualJournal(true)" [disabled]="!isDraftReady">
                Post Journal Entry
              </button>
            </div>
          </div>
        </section>

        <div class="je-list" *ngIf="filteredEntries().length > 0">
          <div class="je-entry-card" *ngFor="let e of filteredEntries()">
            <div class="je-entry-top">
              <div class="je-title-group">
                <strong class="je-num">{{ e.journalReference }}</strong>
                <span class="src-pill" [class.manual]="e.sourceModule === 'Manual'">
                  {{ e.sourceModule }}
                </span>
                <span class="status-pill" [ngClass]="'st-' + e.status.toLowerCase()">
                  {{ e.status }}
                </span>
                <span class="je-date">{{ e.postingDate | date:'MMM d, y' }}</span>
                <span class="je-ref" *ngIf="e.sourceDocumentReference">Doc: {{ e.sourceDocumentReference }}</span>
              </div>
              <div class="je-right-actions">
                <span class="je-amt">Rs {{ e.totalDebit | number:'1.2-2' }}</span>
                <button type="button" class="btn-mini" (click)="selectedEntry.set(e)">Details</button>
                <button type="button" class="btn-mini primary" *ngIf="e.status === 'Draft'" (click)="postDraft(e)">Post</button>
                <button type="button" class="btn-mini danger" *ngIf="e.status === 'Posted'" (click)="openReverseModal(e)">Reverse</button>
              </div>
            </div>
            <div class="je-narration">{{ e.description }}</div>
            <table class="je-mini-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Description</th>
                  <th style="text-align: right; width: 130px;">Debit</th>
                  <th style="text-align: right; width: 130px;">Credit</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let l of e.lines">
                  <td><strong>{{ l.accountCode }}</strong> — {{ l.accountName }}</td>
                  <td>{{ l.description || '—' }}</td>
                  <td style="text-align: right;">{{ l.debit > 0 ? ('Rs ' + (l.debit | number:'1.2-2')) : '—' }}</td>
                  <td style="text-align: right;">{{ l.credit > 0 ? ('Rs ' + (l.credit | number:'1.2-2')) : '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="je-empty" *ngIf="filteredEntries().length === 0 && !showEntryForm()">
          <p>No journal entries posted yet. New Sales Invoices, Customer Receipts, Supplier Bills, Supplier Payments, and Manual Journals will appear here automatically.</p>
        </div>
      </div>

      <!-- TAB 2: LEDGER ACCOUNTS -->
      <div class="coa-sections" *ngIf="activeTab() === 'accounts'">
        <section class="coa-card" *ngFor="let cat of categories">
          <div class="coa-section-title">{{ cat }}</div>
          <div class="coa-table-wrap">
            <table class="coa-table">
              <thead>
                <tr>
                  <th style="width: 110px;">CODE</th>
                  <th>NAME</th>
                  <th style="width: 185px; text-align: right;">BALANCE</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let acc of filteredAccountsByCategory(cat)">
                  <td class="acc-code">{{ acc.code }}</td>
                  <td class="acc-name">
                    <span>{{ acc.name }}</span>
                    <span class="control-pill" *ngIf="acc.isControl">Control</span>
                  </td>
                  <td class="acc-balance">Rs {{ acc.balance | number:'1.2-2' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <!-- TAB 3: RECONCILIATION -->
      <div *ngIf="activeTab() === 'reconciliation' && store.reconciliation() as recon">
        <div class="coa-card">
          <div class="coa-section-title">SUBLEDGER RECONCILIATION REPORT</div>
          <div class="coa-table-wrap">
            <table class="coa-table">
              <thead>
                <tr>
                  <th>Control Account</th>
                  <th style="text-align: right;">Journal Balance</th>
                  <th style="text-align: right;">Subledger Balance</th>
                  <th style="text-align: right;">Difference</th>
                  <th>Status</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let sub of recon.subledgers">
                  <td><strong>{{ sub.controlAccountCode }}</strong> — {{ sub.controlAccountName }}</td>
                  <td style="text-align: right;">Rs {{ sub.journalDerivedBalance | number:'1.2-2' }}</td>
                  <td style="text-align: right;">{{ sub.subledgerBalance !== null && sub.subledgerBalance !== undefined ? ('Rs ' + (sub.subledgerBalance | number:'1.2-2')) : 'N/A' }}</td>
                  <td style="text-align: right; font-weight: 700;">{{ sub.difference !== null && sub.difference !== undefined ? ('Rs ' + (sub.difference | number:'1.2-2')) : '—' }}</td>
                  <td><span class="status-pill" [ngClass]="'st-' + sub.status.toLowerCase()">{{ sub.status }}</span></td>
                  <td style="font-size: 0.78rem; color: #475569;">{{ sub.notes }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="coa-card" style="margin-top: 1rem;">
          <div class="coa-section-title">ACCOUNTING CONTROL GAPS &amp; PENDING INTEGRATIONS</div>
          <ul class="gaps-list">
            <li *ngFor="let g of recon.controlGaps">{{ g }}</li>
          </ul>
        </div>
      </div>

      <!-- JOURNAL DETAILS MODAL -->
      <div class="modal-backdrop" *ngIf="selectedEntry() as e" (click)="selectedEntry.set(null)">
        <div class="modal-card modal-wide" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>Journal Details — {{ e.journalReference }}</h3>
            <button type="button" class="btn-close-x" (click)="selectedEntry.set(null)">&times;</button>
          </div>
          <div class="modal-body">
            <div class="detail-grid">
              <div><strong>Status:</strong> {{ e.status }}</div>
              <div><strong>Source:</strong> {{ e.sourceModule }} ({{ e.postingEventType || 'Manual' }})</div>
              <div><strong>Source Document:</strong> {{ e.sourceDocumentReference || '—' }}</div>
              <div><strong>Posting Date:</strong> {{ e.postingDate | date:'MMM d, y, h:mm a' }}</div>
              <div><strong>Created By:</strong> {{ e.createdBy || 'System' }}</div>
              <div><strong>Posted At:</strong> {{ e.postedAt ? (e.postedAt | date:'MMM d, y, h:mm a') : 'Not posted' }}</div>
            </div>
            <div *ngIf="e.reversalReason" class="rev-note"><strong>Reversal Reason:</strong> {{ e.reversalReason }}</div>
            <table class="coa-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Account</th>
                  <th>Description</th>
                  <th style="text-align: right;">Debit</th>
                  <th style="text-align: right;">Credit</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let l of e.lines">
                  <td>{{ l.accountCode }}</td>
                  <td>{{ l.accountName }}</td>
                  <td>{{ l.description || '—' }}</td>
                  <td style="text-align: right;">Rs {{ l.debit | number:'1.2-2' }}</td>
                  <td style="text-align: right;">Rs {{ l.credit | number:'1.2-2' }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="je-totals-row">
                  <td colspan="3"><strong>Totals (Difference: Rs {{ e.difference | number:'1.2-2' }})</strong></td>
                  <td class="num-bold">Rs {{ e.totalDebit | number:'1.2-2' }}</td>
                  <td class="num-bold">Rs {{ e.totalCredit | number:'1.2-2' }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      <!-- REVERSE JOURNAL MODAL -->
      <div class="modal-backdrop" *ngIf="reversingEntry()" (click)="reversingEntry.set(null)">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>Reverse {{ reversingEntry()!.journalReference }}</h3>
            <button type="button" class="btn-close-x" (click)="reversingEntry.set(null)">&times;</button>
          </div>
          <div class="modal-body">
            <p style="margin: 0; font-size: 0.85rem; color: #475569;">
              This will create a balanced reversing journal entry while preserving the original posted entry for audit history.
            </p>
            <div class="je-field">
              <label>Reversal Reason *</label>
              <textarea rows="3" class="form-ctrl" [(ngModel)]="reversalReason" placeholder="Enter reason (min 3 characters)..."></textarea>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-outline" (click)="reversingEntry.set(null)">Cancel</button>
            <button type="button" class="btn-primary" style="background: #dc2626; border-color: #dc2626;" (click)="confirmReverse()">
              Confirm Reversal
            </button>
          </div>
        </div>
      </div>

      <!-- REPORT MODAL -->
      <div class="modal-backdrop" *ngIf="dryRunReport() as dr" (click)="dryRunReport.set(null)">
        <div class="modal-card modal-wide" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>Report</h3>
            <button type="button" class="btn-close-x" (click)="dryRunReport.set(null)">&times;</button>
          </div>
          <div class="modal-body">
            <div class="detail-grid">
              <div><strong>Eligible Unposted:</strong> {{ dr.eligibleUnpostedCount }}</div>
              <div><strong>Already Posted:</strong> {{ dr.alreadyPostedCount }}</div>
              <div><strong>Proposed Total Dr/Cr:</strong> Rs {{ dr.totalProposedDebitCredit | number:'1.2-2' }}</div>
            </div>
            <table class="coa-table" *ngIf="dr.items.length > 0">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Source</th>
                  <th>Document</th>
                  <th>Debit Account</th>
                  <th>Credit Account</th>
                  <th style="text-align: right;">Amount</th>
                  <th>Eligibility</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let it of dr.items">
                  <td>{{ it.transactionDate | date:'MMM d, y' }}</td>
                  <td>{{ it.sourceModule }}</td>
                  <td><strong>{{ it.sourceDocumentReference }}</strong></td>
                  <td>{{ it.debitAccount }}</td>
                  <td>{{ it.creditAccount }}</td>
                  <td style="text-align: right;">Rs {{ it.amount | number:'1.2-2' }}</td>
                  <td>{{ it.eligibility }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .journal-page { padding: 1.25rem 1.5rem 2.5rem; max-width: 1200px; margin: 0 auto; }
    .jp-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.15rem; }
    .page-title { font-size: 1.5rem; font-weight: 800; color: #0f172a; margin: 0; }
    .page-sub { margin: 0.25rem 0 0; font-size: 0.85rem; color: #64748b; }
    .jp-header-actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }
    .btn-primary, .btn-outline { padding: 0.52rem 0.95rem; border-radius: 8px; font-size: 0.83rem; font-weight: 700; cursor: pointer; &:disabled { opacity: 0.45; cursor: not-allowed; } }
    .btn-primary { background: #1d4ed8; color: #fff; border: 1px solid #1d4ed8; }
    .btn-outline { background: #fff; color: #0f172a; border: 1.5px solid #cbd5e1; }
    .jp-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1.25rem; }
    .jp-tabs { display: inline-flex; background: #f1f5f9; padding: 4px; border-radius: 10px; border: 1px solid #e2e8f0; gap: 4px; }
    .jp-tab { border: none; background: transparent; padding: 0.45rem 0.95rem; border-radius: 7px; font-size: 0.84rem; font-weight: 700; color: #475569; cursor: pointer; &.active { background: #fff; color: #1e3a8a; box-shadow: 0 1px 3px rgba(15,23,42,0.08); } }
    .jp-search { min-width: 260px; flex: 1; max-width: 380px; padding: 0.5rem 0.85rem; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 0.85rem; background: #fff; }
    .coa-sections { display: flex; flex-direction: column; gap: 1.25rem; }
    .coa-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
    .coa-section-title { padding: 0.8rem 1.25rem; font-size: 0.86rem; font-weight: 800; color: #1e3a8a; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
    .coa-table-wrap { overflow-x: auto; }
    .coa-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
    .coa-table thead th { padding: 0.65rem 1.1rem; text-align: left; font-size: 0.72rem; font-weight: 700; color: #64748b; border-bottom: 1px solid #e2e8f0; }
    .coa-table tbody td { padding: 0.68rem 1.1rem; border-bottom: 1px solid #f1f5f9; color: #1e293b; }
    .acc-code { color: #64748b; font-weight: 600; }
    .acc-name { display: flex; align-items: center; gap: 0.5rem; }
    .control-pill { padding: 2px 9px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; background: #dcfce7; color: #15803d; }
    .acc-balance { text-align: right; font-weight: 600; white-space: nowrap; }
    .je-form-card { background: #fff; border: 1.5px solid #bfdbfe; border-radius: 12px; padding: 1.15rem 1.25rem; margin-bottom: 1.25rem; }
    .je-form-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.85rem; h3 { margin: 0; font-size: 1rem; color: #1e3a8a; } }
    .btn-close-x { background: transparent; border: none; font-size: 1.4rem; color: #64748b; cursor: pointer; }
    .je-source-bar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; background: #f8fafc; border: 1px solid #dbeafe; border-radius: 10px; padding: 0.75rem 0.9rem; margin-bottom: 0.85rem; }
    .je-meta-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.75rem; }
    .ref-input-row { display: flex; gap: 6px; align-items: center; }
    .btn-auto-ref { padding: 0.46rem 0.65rem; border-radius: 7px; border: 1.5px solid #bfdbfe; background: #eff6ff; color: #1d4ed8; font-size: 0.75rem; font-weight: 800; cursor: pointer; white-space: nowrap; &:hover { background: #dbeafe; } }
    @media (max-width: 768px) {
      .je-source-bar, .je-meta-grid { grid-template-columns: 1fr; }
      .je-source-bar .je-field, .je-meta-grid .je-field { grid-column: span 1 !important; }
    }
    .je-field { display: flex; flex-direction: column; gap: 0.3rem; label { font-size: 0.74rem; font-weight: 700; color: #475569; text-transform: uppercase; } }
    .form-ctrl { width: 100%; padding: 0.48rem 0.65rem; border: 1.5px solid #cbd5e1; border-radius: 7px; font-size: 0.84rem; box-sizing: border-box; &.num { text-align: right; } }
    .btn-add-line { padding: 0.35rem 0.75rem; border-radius: 6px; border: 1px dashed #94a3b8; background: #f8fafc; color: #1e3a8a; font-size: 0.78rem; font-weight: 700; cursor: pointer; }
    .btn-del-line { border: none; background: transparent; color: #dc2626; font-size: 1.15rem; cursor: pointer; }
    .je-totals-row td { padding: 0.65rem 1.1rem; background: #f8fafc; border-top: 1px solid #e2e8f0; }
    .num-bold { text-align: right; font-weight: 800; color: #0f172a; }
    .je-form-footer { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; margin-top: 0.9rem; }
    .balance-pill { padding: 0.35rem 0.8rem; border-radius: 999px; font-size: 0.8rem; font-weight: 700; &.ok { background: #dcfce7; color: #15803d; } &.err { background: #fef3c7; color: #b45309; } }
    .je-list { display: flex; flex-direction: column; gap: 0.85rem; }
    .je-entry-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 1rem 1.2rem; }
    .je-entry-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.35rem; }
    .je-title-group { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .je-num { font-size: 0.94rem; color: #1e3a8a; }
    .src-pill { padding: 2px 8px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; background: #e0f2fe; color: #0369a1; &.manual { background: #f1f5f9; color: #334155; } }
    .status-pill { padding: 2px 8px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; &.st-posted, &.st-reconciled { background: #dcfce7; color: #15803d; } &.st-draft, &.st-discrepancy, &.st-pendingintegration { background: #fef3c7; color: #b45309; } &.st-reversed { background: #ffe4e6; color: #be123c; } }
    .je-date, .je-ref { font-size: 0.8rem; color: #64748b; }
    .je-right-actions { display: flex; align-items: center; gap: 0.5rem; }
    .je-amt { font-weight: 800; color: #0f172a; margin-right: 0.3rem; }
    .btn-mini { padding: 0.25rem 0.6rem; border-radius: 6px; border: 1px solid #cbd5e1; background: #fff; color: #334155; font-size: 0.74rem; font-weight: 700; cursor: pointer; &.primary { border-color: #0284c7; color: #0284c7; } &.danger { border-color: #fecdd3; background: #fff1f2; color: #be123c; } }
    .je-narration { font-size: 0.84rem; color: #475569; margin-bottom: 0.6rem; }
    .je-mini-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; th { text-align: left; color: #64748b; font-size: 0.72rem; padding: 0.4rem 0.5rem; border-bottom: 1px solid #e2e8f0; } td { padding: 0.4rem 0.5rem; border-bottom: 1px solid #f1f5f9; } }
    .je-empty { background: #fff; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 2.25rem; text-align: center; color: #64748b; }
    .gaps-list { margin: 0; padding: 1rem 2rem; font-size: 0.85rem; color: #334155; display: flex; flex-direction: column; gap: 0.4rem; }
    .modal-backdrop { position: fixed; inset: 0; z-index: 1050; background: rgba(15,23,42,0.5); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 1rem; }
    .modal-card { width: 100%; max-width: 460px; background: #fff; border-radius: 14px; overflow: hidden; }
    .modal-wide { max-width: 920px; max-height: 85vh; display: flex; flex-direction: column; }
    .modal-head { padding: 1rem 1.25rem; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; h3 { margin: 0; font-size: 1rem; } }
    .modal-body { padding: 1.15rem 1.25rem; display: flex; flex-direction: column; gap: 0.85rem; overflow-y: auto; }
    .modal-foot { padding: 0.9rem 1.25rem; border-top: 1px solid #e2e8f0; background: #f8fafc; display: flex; justify-content: flex-end; gap: 0.6rem; }
    .detail-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.6rem; font-size: 0.82rem; background: #f8fafc; padding: 0.75rem; border-radius: 8px; }
    .rev-note { font-size: 0.82rem; color: #be123c; background: #fff1f2; padding: 0.55rem 0.75rem; border-radius: 8px; }
  `]
})
export class FinanceJournalComponent implements OnInit {
  store = inject(FinanceAccountingStoreService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  private invoiceService = inject(InvoiceService);
  private receiptsService = inject(FinanceReceiptsService);
  private supplierBillService = inject(SupplierBillService);
  private supplierPaymentService = inject(SupplierPaymentService);

  categories = ACCOUNT_CATEGORIES;
  activeTab = signal<'entries' | 'accounts' | 'reconciliation'>('entries');
  searchTerm = signal<string>('');
  showEntryForm = signal<boolean>(false);
  selectedEntry = signal<JournalEntry | null>(null);
  reversingEntry = signal<JournalEntry | null>(null);
  dryRunReport = signal<BackfillDryRunReport | null>(null);
  reversalReason = '';

  erpSourceRecords: ErpSourceRecordOption[] = [];
  selectedSourceType: 'all' | 'invoice' | 'receipt' | 'bill' | 'payment' = 'all';
  selectedSourceKey: string = '';

  entryDate: string = new Date().toISOString().substring(0, 10);
  entryReference: string = '';
  entryNarration: string = '';
  draftLines: DraftLine[] = [
    { accountId: null, description: '', debit: null, credit: null },
    { accountId: null, description: '', debit: null, credit: null }
  ];

  ngOnInit(): void {
    this.store.syncFromBackend();
    this.loadErpSourceRecords();
  }

  get filteredErpSourceRecords(): ErpSourceRecordOption[] {
    if (this.selectedSourceType === 'all') return this.erpSourceRecords;
    return this.erpSourceRecords.filter(r => r.type === this.selectedSourceType);
  }

  private loadErpSourceRecords(): void {
    const bucket: ErpSourceRecordOption[] = [];
    const mergeAndSort = (incoming: ErpSourceRecordOption[], type: ErpSourceRecordOption['type']) => {
      const kept = this.erpSourceRecords.filter(r => r.type !== type);
      this.erpSourceRecords = [...kept, ...incoming].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      this.cdr.markForCheck();
    };

    this.invoiceService.getInvoices('', 1, 50, 'all').subscribe({
      next: (res) => {
        const list: ErpSourceRecordOption[] = (res.items || []).map(inv => ({
          key: `invoice:${inv.id}`,
          type: 'invoice',
          typeLabel: 'Invoice',
          reference: inv.invoiceNumber,
          partyName: inv.companyName || inv.customerName,
          date: (inv.invoiceDate || '').substring(0, 10),
          amount: Math.round((Number(inv.total) || Number(inv.balance) || 0) * 100) / 100,
          summary: `Sales Invoice ${inv.invoiceNumber} — ${inv.companyName || inv.customerName}`
        }));
        mergeAndSort(list, 'invoice');
      },
      error: () => {}
    });

    this.receiptsService.getReceipts(undefined, null, undefined, undefined, undefined, undefined, 1, 50).subscribe({
      next: (res) => {
        const list: ErpSourceRecordOption[] = (res.items || []).map(rec => ({
          key: `receipt:${rec.id}`,
          type: 'receipt',
          typeLabel: 'Receipt',
          reference: rec.receiptNumber,
          partyName: rec.customerName,
          date: (rec.receiptDate || '').substring(0, 10),
          amount: Math.round((Number(rec.amount) || 0) * 100) / 100,
          summary: `Customer Receipt ${rec.receiptNumber} — ${rec.customerName} (${rec.paymentMethod})`
        }));
        mergeAndSort(list, 'receipt');
      },
      error: () => {}
    });

    this.supplierBillService.getSupplierBills('', undefined, 1, 50).subscribe({
      next: (res) => {
        const list: ErpSourceRecordOption[] = (res.items || []).map(bill => ({
          key: `bill:${bill.id}`,
          type: 'bill',
          typeLabel: 'Supplier Bill',
          reference: bill.internalBillNumber || bill.supplierInvoiceNumber,
          partyName: bill.supplierName,
          date: (bill.billDate || '').substring(0, 10),
          amount: Math.round((Number(bill.totalAmount) || 0) * 100) / 100,
          summary: `Supplier Bill ${bill.internalBillNumber || bill.supplierInvoiceNumber} — ${bill.supplierName}`
        }));
        mergeAndSort(list, 'bill');
      },
      error: () => {}
    });

    this.supplierPaymentService.getSupplierPayments('', 1, 50).subscribe({
      next: (res) => {
        const list: ErpSourceRecordOption[] = (res.items || []).map(pay => ({
          key: `payment:${pay.id}`,
          type: 'payment',
          typeLabel: 'Supplier Pay',
          reference: pay.paymentNumber,
          partyName: pay.supplierName,
          date: (pay.paymentDate || '').substring(0, 10),
          amount: Math.round((Number(pay.amount) || 0) * 100) / 100,
          summary: `Supplier Payment ${pay.paymentNumber} — ${pay.supplierName} (${pay.paymentMethod})`
        }));
        mergeAndSort(list, 'payment');
      },
      error: () => {}
    });

    void bucket;
  }

  private findAccountIdByCode(code: string): number | null {
    const acc = this.store.accounts().find(a => a.code === code && a.isActive);
    return acc ? acc.id : null;
  }

  onSelectErpSource(key: string): void {
    this.selectedSourceKey = key;
    if (!key) return;
    const rec = this.erpSourceRecords.find(r => r.key === key);
    if (!rec) return;

    if (rec.date) {
      this.entryDate = rec.date;
    }
    this.entryReference = rec.reference;
    this.entryNarration = rec.summary;

    const amt = rec.amount > 0 ? Math.round(rec.amount * 100) / 100 : null;
    const isCash = rec.summary.toLowerCase().includes('cash');
    const cashOrBankId = isCash
      ? (this.findAccountIdByCode('1000') ?? this.findAccountIdByCode('1010'))
      : (this.findAccountIdByCode('1010') ?? this.findAccountIdByCode('1000'));

    let debitAccId: number | null = null;
    let creditAccId: number | null = null;

    if (rec.type === 'invoice') {
      debitAccId = cashOrBankId;
      creditAccId = this.findAccountIdByCode('4000');
    } else if (rec.type === 'receipt') {
      debitAccId = cashOrBankId;
      creditAccId = this.findAccountIdByCode('4000');
    } else if (rec.type === 'bill') {
      debitAccId = this.findAccountIdByCode('5000');
      creditAccId = cashOrBankId;
    } else if (rec.type === 'payment') {
      debitAccId = this.findAccountIdByCode('5000');
      creditAccId = cashOrBankId;
    }

    // Replace array reference so Angular ngModel on number inputs always updates immediately
    this.draftLines = [
      { accountId: debitAccId, description: rec.summary, debit: amt, credit: null },
      { accountId: creditAccId, description: rec.summary, debit: null, credit: amt }
    ];

    this.cdr.markForCheck();
    this.cdr.detectChanges();
  }

  generateAutoReference(): void {
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const manualCount = this.store.entries().filter(e => e.sourceModule === 'Manual').length + 1;
    this.entryReference = `JV-${ym}-${String(manualCount).padStart(3, '0')}`;
  }

  filteredAccountsByCategory(cat: AccountCategory): LedgerAccount[] {
    const q = this.searchTerm().trim().toLowerCase();
    return this.store.getAccountsByCategory(cat).filter(a =>
      !q || a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)
    );
  }

  filteredEntries = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    return this.store.entries().filter(e => {
      if (!q) return true;
      return (
        e.journalReference.toLowerCase().includes(q) ||
        (e.sourceDocumentReference || '').toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.sourceModule.toLowerCase().includes(q) ||
        e.lines.some(l => l.accountName.toLowerCase().includes(q) || l.accountCode.includes(q))
      );
    });
  });

  onDebitInput(line: DraftLine): void {
    if ((Number(line.debit) || 0) > 0) line.credit = null;
  }

  onCreditInput(line: DraftLine): void {
    if ((Number(line.credit) || 0) > 0) line.debit = null;
  }

  addDraftLine(): void {
    this.draftLines.push({ accountId: null, description: '', debit: null, credit: null });
  }

  removeDraftLine(idx: number): void {
    if (this.draftLines.length > 2) this.draftLines.splice(idx, 1);
  }

  get draftTotalDebit(): number {
    return Math.round(this.draftLines.reduce((s, l) => s + Math.max(0, Number(l.debit) || 0), 0) * 100) / 100;
  }

  get draftTotalCredit(): number {
    return Math.round(this.draftLines.reduce((s, l) => s + Math.max(0, Number(l.credit) || 0), 0) * 100) / 100;
  }

  get draftDifference(): number {
    return Math.abs(Math.round((this.draftTotalDebit - this.draftTotalCredit) * 100) / 100);
  }

  get isDraftBalanced(): boolean {
    return this.draftTotalDebit > 0 && this.draftDifference === 0;
  }

  get hasAllLineAccounts(): boolean {
    const nonZero = this.draftLines.filter(l => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0);
    return nonZero.length >= 2 && nonZero.every(l => !!l.accountId);
  }

  get isDraftReady(): boolean {
    return this.isDraftBalanced && this.hasAllLineAccounts;
  }

  submitManualJournal(postImmediately: boolean): void {
    if (!this.entryNarration.trim()) {
      this.toast.error('Journal description is required.');
      return;
    }
    const validLines = this.draftLines
      .filter(l => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0)
      .map(l => ({
        accountId: Number(l.accountId),
        description: (l.description || '').trim(),
        debit: Math.max(0, Number(l.debit) || 0),
        credit: Math.max(0, Number(l.credit) || 0)
      }));

    if (validLines.length < 2 || validLines.some(l => !l.accountId)) {
      this.toast.error('Please select an account for every non-zero line.');
      return;
    }

    this.store.createManualJournal({
      transactionDate: this.entryDate,
      reference: this.entryReference.trim() || undefined,
      description: this.entryNarration.trim(),
      postImmediately,
      allowControlAdjustment: false,
      lines: validLines
    }).subscribe({
      next: (created) => {
        this.toast.success(`${created.journalReference} ${postImmediately ? 'posted' : 'saved as Draft'}.`);
        this.entryReference = '';
        this.entryNarration = '';
        this.draftLines = [
          { accountId: null, description: '', debit: null, credit: null },
          { accountId: null, description: '', debit: null, credit: null }
        ];
        this.showEntryForm.set(false);
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to save journal entry.')
    });
  }

  postDraft(entry: JournalEntry): void {
    this.store.postDraftJournal(entry.id).subscribe({
      next: (posted) => this.toast.success(`${posted.journalReference} posted to General Ledger.`),
      error: (err) => this.toast.error(err?.error?.message || 'Failed to post draft journal.')
    });
  }

  openReverseModal(entry: JournalEntry): void {
    this.reversalReason = '';
    this.reversingEntry.set(entry);
  }

  confirmReverse(): void {
    const entry = this.reversingEntry();
    if (!entry || this.reversalReason.trim().length < 3) {
      this.toast.error('Please enter a reversal reason (minimum 3 characters).');
      return;
    }
    this.store.reverseJournal(entry.id, this.reversalReason.trim()).subscribe({
      next: (rev) => {
        this.toast.success(`Created reversing entry ${rev.journalReference}.`);
        this.reversingEntry.set(null);
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to reverse journal entry.')
    });
  }

  openDryRunModal(): void {
    this.store.getBackfillDryRun().subscribe({
      next: (rep) => this.dryRunReport.set(rep),
      error: () => this.toast.error('Failed to load historical backfill dry-run report.')
    });
  }
}
