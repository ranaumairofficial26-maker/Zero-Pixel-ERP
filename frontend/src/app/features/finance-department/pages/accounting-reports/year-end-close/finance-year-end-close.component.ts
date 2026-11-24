import { Component, OnInit, inject, signal, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import {
  FinanceAccountingStoreService,
  LedgerAccount,
  JournalEntry
} from '../../../services/finance-accounting-store.service';
import { ToastService } from '../../../../../core/services/toast.service';

type FiscalBasis = 'calendar' | 'pakistan';

interface ClosingLinePreview {
  accountId: number;
  accountCode: string;
  accountName: string;
  category: string;
  actionLabel: string;
  debit: number;
  credit: number;
}

@Component({
  selector: 'app-finance-year-end-close',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="yec-page">
      <!-- Header -->
      <header class="yec-header">
        <div>
          <nav class="yec-breadcrumb" aria-label="Breadcrumb">
            <span>Finance Department</span>
            <span class="sep">/</span>
            <span>Accounting &amp; Reports</span>
            <span class="sep">/</span>
            <span class="current">Year-End Close</span>
          </nav>
          <h1 class="page-title">Year-End Close</h1>
          <p class="page-sub">Close fiscal year Income &amp; Expense accounts into Retained Earnings and carry forward Balance Sheet accounts.</p>
        </div>

        <div class="header-actions no-print">
          <button type="button" class="btn-outline" (click)="store.syncFromBackend()" [disabled]="store.syncing()">
            {{ store.syncing() ? 'Syncing...' : '↻ Refresh Ledger' }}
          </button>
          <button type="button" class="btn-outline" (click)="printSummary()">
            🖨 Print Closing Summary
          </button>
        </div>
      </header>

      <!-- Step 1: Fiscal Year & Equity Account Selection -->
      <section class="yec-card no-print">
        <div class="card-head">
          <div>
            <h2>1. Select Fiscal Period &amp; Closing Account</h2>
            <span class="card-sub">Choose the fiscal year to close and the Equity account where Net Profit / Loss will be transferred.</span>
          </div>
          <span class="period-badge">{{ periodInfo().label }} ({{ periodInfo().startDate }} → {{ periodInfo().endDate }})</span>
        </div>
        <div class="card-body">
          <div class="controls-grid">
            <div class="field">
              <label>Fiscal Year Basis</label>
              <select class="yec-input" [ngModel]="fiscalBasis()" (ngModelChange)="fiscalBasis.set($event)">
                <option value="calendar">Calendar Year (Jan 1 – Dec 31)</option>
                <option value="pakistan">Pakistan Fiscal Year (Jul 1 – Jun 30)</option>
              </select>
            </div>

            <div class="field">
              <label>{{ fiscalBasis() === 'pakistan' ? 'Fiscal Year (Starting Jul)' : 'Calendar Year' }}</label>
              <select class="yec-input" [ngModel]="selectedYear()" (ngModelChange)="selectedYear.set(+$event)">
                <option *ngFor="let yr of availableYears" [value]="yr">
                  {{ fiscalBasis() === 'pakistan' ? ('FY ' + yr + '–' + (yr + 1)) : ('Year ' + yr) }}
                </option>
              </select>
            </div>

            <div class="field">
              <label>Retained Earnings / Equity Account</label>
              <select class="yec-input" [ngModel]="targetEquityAccountId()" (ngModelChange)="targetEquityAccountId.set(+$event)">
                <option [value]="0" disabled>-- Select Equity Account --</option>
                <option *ngFor="let eq of equityAccounts()" [value]="eq.id">
                  {{ eq.code }} — {{ eq.name }}
                </option>
              </select>
            </div>
          </div>
        </div>
      </section>

      <!-- Step 2: Pre-Close Readiness Checklist -->
      <section class="yec-checks-grid">
        <div class="check-card" [class.ok]="isTrialBalanced()" [class.bad]="!isTrialBalanced()">
          <span class="c-lbl">Trial Balance Check</span>
          <strong class="c-val">{{ isTrialBalanced() ? '✓ Balanced' : '✕ Out of Balance' }}</strong>
          <span class="c-note">All posted debits equal credits</span>
        </div>

        <div class="check-card" [class.ok]="draftsInPeriod() === 0" [class.warn]="draftsInPeriod() > 0">
          <span class="c-lbl">Draft Journals in Period</span>
          <strong class="c-val">{{ draftsInPeriod() === 0 ? '✓ 0 Drafts' : ('⚠ ' + draftsInPeriod() + ' Pending') }}</strong>
          <span class="c-note">
            <ng-container *ngIf="draftsInPeriod() === 0">All entries posted</ng-container>
            <a *ngIf="draftsInPeriod() > 0" routerLink="/admin/finance-department/accounting-reports/journal" class="inline-link">Review in Journal →</a>
          </span>
        </div>

        <div class="check-card" [class.ok]="!existingClosingEntry()" [class.info]="!!existingClosingEntry()">
          <span class="c-lbl">Period Close Status</span>
          <strong class="c-val">{{ existingClosingEntry() ? '✓ Already Closed' : 'Open Period' }}</strong>
          <span class="c-note">
            {{ existingClosingEntry() ? ('Ref: ' + existingClosingEntry()!.journalReference) : ('Closing Ref: ' + periodInfo().closingRef) }}
          </span>
        </div>

        <div class="check-card" [class.ok]="!!selectedEquityAccount()" [class.bad]="!selectedEquityAccount()">
          <span class="c-lbl">Target Equity Account</span>
          <strong class="c-val small">{{ selectedEquityAccount() ? (selectedEquityAccount()!.code + ' — ' + selectedEquityAccount()!.name) : 'Not Selected' }}</strong>
          <span class="c-note">Receives Net Profit / Loss</span>
        </div>
      </section>

      <!-- Step 3: Period P&L Summary & Carry-Forward Strip -->
      <div class="yec-summary-grid">
        <!-- P&L Being Closed -->
        <section class="yec-card">
          <div class="card-head">
            <div>
              <h2>2. Period Profit &amp; Loss (To Be Closed)</h2>
              <span class="card-sub">Posted Income &amp; Expense activity for {{ periodInfo().label }}.</span>
            </div>
          </div>
          <div class="card-body">
            <div class="kpi-rows">
              <div class="kpi-row">
                <span>Total Income / Revenue</span>
                <strong class="pos">Rs {{ fmtMoney(periodSummary().totalIncome) }}</strong>
              </div>
              <div class="kpi-row">
                <span>Total Expenses</span>
                <strong class="neg">Rs {{ fmtMoney(periodSummary().totalExpenses) }}</strong>
              </div>
              <div class="kpi-row total">
                <span>{{ periodSummary().netProfit >= 0 ? 'Net Profit → Retained Earnings' : 'Net Loss → Retained Earnings' }}</span>
                <strong [class.pos]="periodSummary().netProfit >= 0" [class.neg]="periodSummary().netProfit < 0">
                  Rs {{ fmtMoney(periodSummary().netProfit) }}
                </strong>
              </div>
            </div>
          </div>
        </section>

        <!-- Balance Sheet Carried Forward -->
        <section class="yec-card">
          <div class="card-head">
            <div>
              <h2>3. Balance Sheet Carry-Forward</h2>
              <span class="card-sub">Permanent accounts carried forward into the next fiscal year.</span>
            </div>
          </div>
          <div class="card-body">
            <div class="kpi-rows">
              <div class="kpi-row">
                <span>Total Assets (Cash, Bank, Receivables)</span>
                <strong>Rs {{ fmtMoney(carryForward().totalAssets) }}</strong>
              </div>
              <div class="kpi-row">
                <span>Total Liabilities (Payables &amp; Dues)</span>
                <strong>Rs {{ fmtMoney(carryForward().totalLiabilities) }}</strong>
              </div>
              <div class="kpi-row total">
                <span>Current Equity (Before Close)</span>
                <strong>Rs {{ fmtMoney(carryForward().totalEquity) }}</strong>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- Step 4: Closing Journal Entry Preview -->
      <section class="yec-card">
        <div class="card-head">
          <div>
            <h2>4. Closing Journal Entry Preview ({{ periodInfo().closingRef }})</h2>
            <span class="card-sub">
              Posting Date: <strong>{{ periodInfo().endDate }}</strong> — Zeroes out Income &amp; Expense balances and posts Net Profit/Loss to Equity.
            </span>
          </div>

          <button
            type="button"
            class="btn-primary no-print"
            [disabled]="!canPostClose() || posting()"
            (click)="confirmModalOpen.set(true)">
            {{ posting() ? 'Posting Closing Entry...' : '🔒 Close Year & Post Closing Journal' }}
          </button>
        </div>

        <div class="card-body">
          <div class="notice-banner info" *ngIf="existingClosingEntry()">
            ✓ <strong>{{ periodInfo().label }}</strong> already has a posted closing entry
            (<strong>{{ existingClosingEntry()!.journalReference }}</strong> on {{ existingClosingEntry()!.postingDate | date:'dd MMM yyyy' }}).
            To re-close, reverse the existing entry in <a routerLink="/admin/finance-department/accounting-reports/journal" class="inline-link">Journal</a> first.
          </div>

          <div class="notice-banner warn" *ngIf="!existingClosingEntry() && draftsInPeriod() > 0">
            ⚠ There {{ draftsInPeriod() === 1 ? 'is 1 Draft journal' : 'are ' + draftsInPeriod() + ' Draft journals' }} in this period. Post or delete drafts before closing so your numbers are final.
          </div>

          <div class="empty-box" *ngIf="closingLines().length === 0">
            No open Income or Expense balances found for <strong>{{ periodInfo().label }}</strong>.
            Either there are no posted P&amp;L transactions in this period or all P&amp;L accounts are already zeroed.
          </div>

          <div class="table-wrap" *ngIf="closingLines().length > 0">
            <table class="yec-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Category</th>
                  <th>Closing Action</th>
                  <th class="num">Debit (PKR)</th>
                  <th class="num">Credit (PKR)</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let line of closingLines()" [class.equity-row]="line.category === 'EQUITY'">
                  <td><strong>{{ line.accountCode }}</strong> — {{ line.accountName }}</td>
                  <td><span class="cat-tag" [attr.data-cat]="line.category">{{ line.category }}</span></td>
                  <td>{{ line.actionLabel }}</td>
                  <td class="num">{{ line.debit > 0 ? fmtMoney(line.debit) : '—' }}</td>
                  <td class="num">{{ line.credit > 0 ? fmtMoney(line.credit) : '—' }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="3"><strong>TOTAL CLOSING JOURNAL</strong></td>
                  <td class="num"><strong>Rs {{ fmtMoney(closingTotals().debit) }}</strong></td>
                  <td class="num"><strong>Rs {{ fmtMoney(closingTotals().credit) }}</strong></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>

      <!-- Step 5: Closed Fiscal Years History (Live from DB Journals) -->
      <section class="yec-card">
        <div class="card-head">
          <div>
            <h2>Closed Years History</h2>
            <span class="card-sub">All posted Year-End Closing journal entries stored in your General Ledger.</span>
          </div>
        </div>
        <div class="card-body">
          <div class="empty-box" *ngIf="closedHistory().length === 0">
            No Year-End Closing entries have been posted yet.
          </div>

          <div class="table-wrap" *ngIf="closedHistory().length > 0">
            <table class="yec-table">
              <thead>
                <tr>
                  <th>Journal Ref</th>
                  <th>Closing Date</th>
                  <th>Description</th>
                  <th class="num">Total Amount (PKR)</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let entry of closedHistory()">
                  <td><strong>{{ entry.journalReference }}</strong></td>
                  <td>{{ entry.postingDate | date:'dd MMM yyyy' }}</td>
                  <td>{{ entry.description }}</td>
                  <td class="num">Rs {{ fmtMoney(entry.totalDebit) }}</td>
                  <td><span class="status-pill">{{ entry.status }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Confirmation Modal -->
      <div class="modal-backdrop no-print" *ngIf="confirmModalOpen()" (click)="confirmModalOpen.set(false)">
        <div class="modal-box" (click)="$event.stopPropagation()">
          <h3>Confirm Year-End Close — {{ periodInfo().label }}</h3>
          <p>
            This will post closing journal <strong>{{ periodInfo().closingRef }}</strong> dated
            <strong>{{ periodInfo().endDate }}</strong> with <strong>{{ closingLines().length }} lines</strong>
            and transfer
            <strong>{{ periodSummary().netProfit >= 0 ? 'Net Profit' : 'Net Loss' }} of Rs {{ fmtMoney(abs(periodSummary().netProfit)) }}</strong>
            to <strong>{{ selectedEquityAccount()?.code }} — {{ selectedEquityAccount()?.name }}</strong>.
          </p>
          <p class="modal-note">You can still reverse this journal later from the Journal module if needed.</p>
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="confirmModalOpen.set(false)" [disabled]="posting()">Cancel</button>
            <button type="button" class="btn-primary" (click)="executeYearEndClose()" [disabled]="posting()">
              {{ posting() ? 'Posting...' : 'Confirm & Post Closing Journal' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .yec-page {
      padding: 1.25rem 1.5rem 2.5rem;
      max-width: 1260px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
    }

    .yec-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 1rem;
    }

    .yec-breadcrumb {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      color: #64748b;
      margin-bottom: 4px;
      .current { color: #0f172a; font-weight: 600; }
    }

    .page-title {
      font-size: 1.5rem;
      font-weight: 800;
      color: #0f172a;
      margin: 0;
    }

    .page-sub {
      margin: 4px 0 0;
      font-size: 0.85rem;
      color: #64748b;
    }

    .header-actions {
      display: flex;
      gap: 0.6rem;
      flex-wrap: wrap;
    }

    .yec-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
    }

    .card-head {
      padding: 0.95rem 1.2rem;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.75rem;
      h2 { margin: 0; font-size: 0.98rem; font-weight: 800; color: #0f172a; }
      .card-sub { font-size: 0.78rem; color: #64748b; }
    }

    .period-badge {
      font-size: 0.73rem;
      font-weight: 700;
      color: #0369a1;
      background: #e0f2fe;
      border: 1px solid #bae6fd;
      padding: 4px 10px;
      border-radius: 999px;
    }

    .card-body {
      padding: 1.1rem 1.2rem;
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }

    .controls-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.9rem;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 5px;
      label {
        font-size: 0.72rem;
        font-weight: 700;
        color: #475569;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
    }

    .yec-input {
      padding: 0.52rem 0.75rem;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      font-size: 0.84rem;
      color: #0f172a;
      background: #ffffff;
      outline: none;
      &:focus { border-color: #0284c7; }
    }

    .yec-checks-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.85rem;
    }

    .check-card {
      background: #ffffff;
      border: 1.5px solid #e2e8f0;
      border-radius: 12px;
      padding: 0.85rem 1rem;
      display: flex;
      flex-direction: column;
      gap: 3px;
      &.ok { border-left: 4px solid #16a34a; .c-val { color: #15803d; } }
      &.warn { border-left: 4px solid #d97706; .c-val { color: #b45309; } }
      &.bad { border-left: 4px solid #dc2626; .c-val { color: #b91c1c; } }
      &.info { border-left: 4px solid #0284c7; .c-val { color: #0369a1; } }
    }

    .c-lbl {
      font-size: 0.7rem;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .c-val {
      font-size: 1.15rem;
      font-weight: 800;
      color: #0f172a;
      &.small { font-size: 0.92rem; }
    }

    .c-note {
      font-size: 0.73rem;
      color: #64748b;
    }

    .inline-link {
      color: #0284c7;
      font-weight: 700;
      text-decoration: none;
      &:hover { text-decoration: underline; }
    }

    .yec-summary-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.15rem;
    }

    .kpi-rows {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }

    .kpi-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.86rem;
      color: #334155;
      padding-bottom: 0.55rem;
      border-bottom: 1px dashed #e2e8f0;
      strong { font-size: 0.96rem; font-weight: 800; color: #0f172a; }
      strong.pos { color: #15803d; }
      strong.neg { color: #b91c1c; }
      &.total {
        border-bottom: none;
        padding-bottom: 0;
        padding-top: 0.2rem;
        font-weight: 700;
        color: #0f172a;
        strong { font-size: 1.1rem; }
      }
    }

    .notice-banner {
      padding: 0.75rem 0.95rem;
      border-radius: 8px;
      font-size: 0.82rem;
      line-height: 1.45;
      &.info { background: #f0f9ff; border: 1px solid #bae6fd; color: #0c4a6e; }
      &.warn { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
    }

    .empty-box {
      padding: 1.4rem;
      text-align: center;
      color: #64748b;
      font-size: 0.84rem;
      background: #f8fafc;
      border-radius: 8px;
      border: 1px dashed #cbd5e1;
    }

    .table-wrap {
      overflow-x: auto;
    }

    .yec-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.83rem;
      th, td {
        padding: 0.65rem 0.75rem;
        border-bottom: 1px solid #e2e8f0;
        text-align: left;
      }
      th {
        background: #f8fafc;
        font-size: 0.72rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #475569;
        font-weight: 700;
      }
      th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
      tr.equity-row { background: #f0f9ff; }
      tfoot td {
        background: #f1f5f9;
        border-top: 2px solid #cbd5e1;
        border-bottom: none;
      }
    }

    .cat-tag {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.69rem;
      font-weight: 700;
      background: #e2e8f0;
      color: #334155;
      &[data-cat="INCOME"] { background: #dcfce7; color: #15803d; }
      &[data-cat="EXPENSES"] { background: #fee2e2; color: #b91c1c; }
      &[data-cat="EQUITY"] { background: #e0f2fe; color: #0369a1; }
    }

    .status-pill {
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 0.71rem;
      font-weight: 700;
      background: #dcfce7;
      color: #15803d;
    }

    .btn-primary, .btn-outline {
      padding: 0.55rem 1rem;
      border-radius: 8px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
      &:disabled { opacity: 0.5; cursor: not-allowed; }
    }

    .btn-primary {
      background: #0284c7;
      color: #ffffff;
      border: 1px solid #0284c7;
      &:hover:not(:disabled) { background: #0369a1; }
    }

    .btn-outline {
      background: #ffffff;
      color: #0f172a;
      border: 1.5px solid #cbd5e1;
      &:hover:not(:disabled) { border-color: #0284c7; color: #0284c7; background: #f0f9ff; }
    }

    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
      z-index: 1000;
    }

    .modal-box {
      background: #ffffff;
      border-radius: 14px;
      padding: 1.4rem;
      max-width: 480px;
      width: 100%;
      box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2);
      h3 { margin: 0 0 0.6rem; font-size: 1.08rem; font-weight: 800; color: #0f172a; }
      p { margin: 0 0 0.65rem; font-size: 0.86rem; color: #334155; line-height: 1.5; }
      .modal-note { font-size: 0.78rem; color: #64748b; }
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.6rem;
      margin-top: 1rem;
    }

    @media (max-width: 960px) {
      .yec-checks-grid { grid-template-columns: repeat(2, 1fr); }
      .controls-grid, .yec-summary-grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 600px) {
      .yec-page { padding: 1rem 0.75rem 2rem; }
      .yec-checks-grid { grid-template-columns: 1fr; }
    }

    @media print {
      .no-print { display: none !important; }
      .yec-page { padding: 0; max-width: 100%; }
      .yec-card { break-inside: avoid; border: 1px solid #cbd5e1; }
    }
  `]
})
export class FinanceYearEndCloseComponent implements OnInit {
  store = inject(FinanceAccountingStoreService);
  private toast = inject(ToastService);

  private readonly currentYear = new Date().getFullYear();
  availableYears: number[] = [
    this.currentYear - 2,
    this.currentYear - 1,
    this.currentYear,
    this.currentYear + 1
  ];

  fiscalBasis = signal<FiscalBasis>('calendar');
  selectedYear = signal<number>(this.currentYear);
  targetEquityAccountId = signal<number>(0);
  confirmModalOpen = signal<boolean>(false);
  posting = signal<boolean>(false);

  equityAccounts = computed<LedgerAccount[]>(() =>
    this.store.accounts()
      .filter(a => a.category === 'EQUITY' && a.isActive && !a.isControl)
      .sort((a, b) => a.code.localeCompare(b.code))
  );

  selectedEquityAccount = computed<LedgerAccount | undefined>(() =>
    this.equityAccounts().find(a => a.id === this.targetEquityAccountId())
  );

  periodInfo = computed(() => {
    const yr = this.selectedYear();
    if (this.fiscalBasis() === 'pakistan') {
      return {
        label: `FY ${yr}–${yr + 1}`,
        startDate: `${yr}-07-01`,
        endDate: `${yr + 1}-06-30`,
        closingRef: `YEC-FY${yr}-${String(yr + 1).slice(-2)}`
      };
    }
    return {
      label: `Calendar Year ${yr}`,
      startDate: `${yr}-01-01`,
      endDate: `${yr}-12-31`,
      closingRef: `YEC-CY${yr}`
    };
  });

  isTrialBalanced = computed(() => {
    const recon = this.store.reconciliation();
    return recon ? recon.isTrialBalanceBalanced : true;
  });

  draftsInPeriod = computed(() => {
    const { startDate, endDate } = this.periodInfo();
    return this.store.entries().filter(e =>
      e.status === 'Draft' && this.isInRange(e.postingDate || e.transactionDate, startDate, endDate)
    ).length;
  });

  existingClosingEntry = computed<JournalEntry | undefined>(() => {
    const ref = this.periodInfo().closingRef;
    return this.store.entries().find(e =>
      e.status === 'Posted' &&
      (e.journalReference === ref ||
       e.sourceDocumentReference === ref ||
       (e.description || '').includes(ref))
    );
  });

  closedHistory = computed<JournalEntry[]>(() =>
    this.store.entries()
      .filter(e =>
        e.status === 'Posted' &&
        ((e.journalReference || '').startsWith('YEC-') ||
         (e.sourceDocumentReference || '').startsWith('YEC-') ||
         (e.description || '').toLowerCase().includes('year-end closing'))
      )
      .sort((a, b) => (b.postingDate || '').localeCompare(a.postingDate || ''))
  );

  carryForward = computed(() => {
    const accounts = this.store.accounts();
    const sumCat = (cat: string) =>
      accounts.filter(a => a.category === cat).reduce((s, a) => s + (Number(a.balance) || 0), 0);
    return {
      totalAssets: sumCat('ASSETS'),
      totalLiabilities: sumCat('LIABILITIES'),
      totalEquity: sumCat('EQUITY')
    };
  });

  /**
   * Computes net posted Income & Expense activity within the selected fiscal period,
   * and builds the exact balanced closing journal lines.
   */
  closingCalculation = computed(() => {
    const { startDate, endDate } = this.periodInfo();
    const accountMap = new Map<number, LedgerAccount>();
    for (const a of this.store.accounts()) {
      accountMap.set(a.id, a);
    }

    const netByAccount = new Map<number, { account: LedgerAccount; debitSum: number; creditSum: number }>();

    for (const entry of this.store.entries()) {
      if (entry.status !== 'Posted') continue;
      if (!this.isInRange(entry.postingDate || entry.transactionDate, startDate, endDate)) continue;

      for (const line of entry.lines || []) {
        const acc = accountMap.get(line.accountId);
        if (!acc || (acc.category !== 'INCOME' && acc.category !== 'EXPENSES')) continue;
        if (acc.isControl) continue;

        const existing = netByAccount.get(acc.id) || { account: acc, debitSum: 0, creditSum: 0 };
        existing.debitSum += Number(line.debit || 0);
        existing.creditSum += Number(line.credit || 0);
        netByAccount.set(acc.id, existing);
      }
    }

    const lines: ClosingLinePreview[] = [];
    let totalIncome = 0;
    let totalExpenses = 0;

    const sorted = Array.from(netByAccount.values()).sort((a, b) =>
      a.account.code.localeCompare(b.account.code)
    );

    for (const item of sorted) {
      const { account, debitSum, creditSum } = item;
      if (account.category === 'INCOME') {
        const netCredit = this.round2(creditSum - debitSum);
        if (Math.abs(netCredit) < 0.01) continue;
        totalIncome += netCredit;
        if (netCredit > 0) {
          lines.push({
            accountId: account.id,
            accountCode: account.code,
            accountName: account.name,
            category: 'INCOME',
            actionLabel: 'Close Revenue to Zero',
            debit: netCredit,
            credit: 0
          });
        } else {
          lines.push({
            accountId: account.id,
            accountCode: account.code,
            accountName: account.name,
            category: 'INCOME',
            actionLabel: 'Close Net Debit Income to Zero',
            debit: 0,
            credit: this.round2(Math.abs(netCredit))
          });
        }
      } else if (account.category === 'EXPENSES') {
        const netDebit = this.round2(debitSum - creditSum);
        if (Math.abs(netDebit) < 0.01) continue;
        totalExpenses += netDebit;
        if (netDebit > 0) {
          lines.push({
            accountId: account.id,
            accountCode: account.code,
            accountName: account.name,
            category: 'EXPENSES',
            actionLabel: 'Close Expense to Zero',
            debit: 0,
            credit: netDebit
          });
        } else {
          lines.push({
            accountId: account.id,
            accountCode: account.code,
            accountName: account.name,
            category: 'EXPENSES',
            actionLabel: 'Close Net Credit Expense to Zero',
            debit: this.round2(Math.abs(netDebit)),
            credit: 0
          });
        }
      }
    }

    const netProfit = this.round2(totalIncome - totalExpenses);
    const eq = this.selectedEquityAccount();

    if (lines.length > 0 && Math.abs(netProfit) >= 0.01 && eq) {
      lines.push({
        accountId: eq.id,
        accountCode: eq.code,
        accountName: eq.name,
        category: 'EQUITY',
        actionLabel: netProfit >= 0 ? 'Transfer Net Profit to Equity' : 'Transfer Net Loss to Equity',
        debit: netProfit < 0 ? this.round2(Math.abs(netProfit)) : 0,
        credit: netProfit > 0 ? netProfit : 0
      });
    }

    const totalDr = this.round2(lines.reduce((s, l) => s + l.debit, 0));
    const totalCr = this.round2(lines.reduce((s, l) => s + l.credit, 0));

    return {
      totalIncome: this.round2(totalIncome),
      totalExpenses: this.round2(totalExpenses),
      netProfit,
      lines,
      totalDr,
      totalCr
    };
  });

  periodSummary = computed(() => ({
    totalIncome: this.closingCalculation().totalIncome,
    totalExpenses: this.closingCalculation().totalExpenses,
    netProfit: this.closingCalculation().netProfit
  }));

  closingLines = computed(() => this.closingCalculation().lines);

  closingTotals = computed(() => ({
    debit: this.closingCalculation().totalDr,
    credit: this.closingCalculation().totalCr
  }));

  canPostClose = computed(() => {
    const calc = this.closingCalculation();
    return (
      !this.existingClosingEntry() &&
      this.isTrialBalanced() &&
      !!this.selectedEquityAccount() &&
      calc.lines.length >= 2 &&
      Math.abs(calc.totalDr - calc.totalCr) < 0.01 &&
      calc.totalDr > 0
    );
  });

  constructor() {
    effect(() => {
      const equities = this.equityAccounts();
      if (this.targetEquityAccountId() === 0 && equities.length > 0) {
        const nonContra = equities.filter(a => !a.isContra && !a.name.toLowerCase().includes('drawing'));
        const pool = nonContra.length > 0 ? nonContra : equities;
        const preferred =
          pool.find(a => a.name.toLowerCase().includes('retained')) ||
          pool.find(a => a.name.toLowerCase().includes('capital') || a.name.toLowerCase().includes('equity')) ||
          pool[0];
        this.targetEquityAccountId.set(preferred.id);
      }
    });
  }

  ngOnInit(): void {
    this.store.syncFromBackend();
  }

  executeYearEndClose(): void {
    if (!this.canPostClose() || this.posting()) return;
    this.posting.set(true);

    const info = this.periodInfo();
    const lines = this.closingLines().map(l => ({
      accountId: l.accountId,
      description: `${l.actionLabel} (${info.label})`,
      debit: l.debit,
      credit: l.credit
    }));

    this.store.createManualJournal({
      transactionDate: info.endDate,
      reference: info.closingRef,
      description: `Year-End Closing Entry — ${info.label} (${info.closingRef})`,
      postImmediately: true,
      allowControlAdjustment: false,
      lines
    }).subscribe({
      next: () => {
        this.posting.set(false);
        this.confirmModalOpen.set(false);
        this.toast.success(`${info.label} closed successfully! Closing entry ${info.closingRef} posted to General Ledger.`);
      },
      error: (err) => {
        this.posting.set(false);
        this.toast.error(err?.error?.message || 'Failed to post Year-End Closing journal.');
      }
    });
  }

  printSummary(): void {
    window.print();
  }

  abs(n: number): number {
    return Math.abs(n || 0);
  }

  fmtMoney(n: number): string {
    return (Number(n) || 0).toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  private round2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  private isInRange(dateStr: string | undefined | null, start: string, end: string): boolean {
    if (!dateStr) return false;
    const d = dateStr.substring(0, 10);
    return d >= start && d <= end;
  }
}
