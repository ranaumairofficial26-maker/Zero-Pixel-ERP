import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  FinanceAccountingStoreService,
  LedgerAccount,
  AccountCategory
} from '../../../services/finance-accounting-store.service';
import { CompanyBrandingService } from '../../../../../core/services/company-branding.service';

interface ComputedAccountRow {
  id: number;
  code: string;
  name: string;
  category: AccountCategory;
  normalBalance: string;
  isContra: boolean;
  totalDebit: number;
  totalCredit: number;
  netBalance: number;       // Signed in account's normal direction
  trialDebit: number;       // Positive debit column for Trial Balance
  trialCredit: number;      // Positive credit column for Trial Balance
  statementAmount: number;  // Signed for P&L / Balance Sheet (contra accounts subtract)
}

@Component({
  selector: 'app-finance-reports',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="frp-page">
      <!-- Header -->
      <header class="frp-header no-print">
        <div>
          <nav class="frp-breadcrumb" aria-label="Breadcrumb">
            <span>Finance Department</span>
            <span class="sep">/</span>
            <span>Accounting &amp; Reports</span>
            <span class="sep">/</span>
            <span class="current">Financial Reports</span>
          </nav>
          <h1 class="page-title">Financial Reports</h1>
          <p class="page-sub">Live Trial Balance, Profit &amp; Loss Statement, and Balance Sheet generated directly from Posted General Ledger Journals.</p>
        </div>

        <div class="frp-actions">
          <button type="button" class="btn-outline" (click)="store.syncFromBackend()" [disabled]="store.syncing()">
            {{ store.syncing() ? 'Syncing...' : '↻ Refresh' }}
          </button>
          <button type="button" class="btn-outline" (click)="exportActiveCsv()">
            ⬇ Export CSV
          </button>
          <button type="button" class="btn-primary" (click)="printReport()">
            🖨 Print Report
          </button>
        </div>
      </header>

      <!-- Executive Summary KPIs -->
      <section class="frp-kpi-grid no-print">
        <div class="kpi-card rev">
          <span class="kpi-lbl">Total Income / Revenue</span>
          <strong class="kpi-val">Rs. {{ totalIncome() | number:'1.2-2' }}</strong>
        </div>
        <div class="kpi-card exp">
          <span class="kpi-lbl">Total Expenses</span>
          <strong class="kpi-val">Rs. {{ totalExpenses() | number:'1.2-2' }}</strong>
        </div>
        <div class="kpi-card" [class.profit]="netProfit() >= 0" [class.loss]="netProfit() < 0">
          <span class="kpi-lbl">{{ netProfit() >= 0 ? 'Net Profit' : 'Net Loss' }}</span>
          <strong class="kpi-val">Rs. {{ (netProfit() >= 0 ? netProfit() : -netProfit()) | number:'1.2-2' }}</strong>
        </div>
        <div class="kpi-card" [class.balanced]="isTrialBalanced()" [class.unbalanced]="!isTrialBalanced()">
          <span class="kpi-lbl">Trial Balance Check</span>
          <strong class="kpi-val">
            {{ isTrialBalanced() ? '✓ Balanced' : '⚠ Diff: Rs. ' + (trialDifference() | number:'1.2-2') }}
          </strong>
        </div>
      </section>

      <!-- Tabs & Date Filter Toolbar -->
      <section class="frp-toolbar no-print">
        <div class="frp-tabs">
          <button type="button" class="tab-btn" [class.active]="activeTab() === 'trial'" (click)="activeTab.set('trial')">
            Trial Balance
          </button>
          <button type="button" class="tab-btn" [class.active]="activeTab() === 'pnl'" (click)="activeTab.set('pnl')">
            Profit &amp; Loss (P&amp;L)
          </button>
          <button type="button" class="tab-btn" [class.active]="activeTab() === 'balance'" (click)="activeTab.set('balance')">
            Balance Sheet
          </button>
        </div>

        <div class="frp-filters">
          <div class="date-field">
            <label>From</label>
            <input type="date" class="frp-input" [ngModel]="fromDate()" (ngModelChange)="fromDate.set($event)" />
          </div>
          <div class="date-field">
            <label>To</label>
            <input type="date" class="frp-input" [ngModel]="toDate()" (ngModelChange)="toDate.set($event)" />
          </div>
          <button type="button" class="btn-mini" *ngIf="fromDate() || toDate()" (click)="clearDates()">All Time</button>
          <label class="zero-toggle">
            <input type="checkbox" [ngModel]="showZeroAccounts()" (ngModelChange)="showZeroAccounts.set($event)" />
            <span>Show Zero Balances</span>
          </label>
        </div>
      </section>

      <!-- Print Header (Visible when printing) -->
      <div class="print-only-header">
        <h2>{{ reportCompanyPrefix() }}{{ activeReportTitle() }}</h2>
        <p>Period: {{ periodLabel() }} &bull; Generated: {{ generatedAt | date:'dd MMM yyyy, h:mm a' }}</p>
      </div>

      <!-- ================================================================
           TAB 1: TRIAL BALANCE
           ================================================================ -->
      <section class="report-card" *ngIf="activeTab() === 'trial'">
        <div class="report-card-head">
          <div>
            <h2>Trial Balance</h2>
            <span class="period-sub">Period: {{ periodLabel() }} &bull; Based on {{ postedEntryCount() }} Posted Journal Entry(s)</span>
          </div>
          <span class="status-badge" [class.ok]="isTrialBalanced()" [class.err]="!isTrialBalanced()">
            {{ isTrialBalanced() ? '✓ Debit = Credit (Balanced)' : '⚠ Out of Balance by Rs. ' + (trialDifference() | number:'1.2-2') }}
          </span>
        </div>

        <div class="table-wrap">
          <table class="fin-table">
            <thead>
              <tr>
                <th style="width: 100px;">Code</th>
                <th>Account Name</th>
                <th style="width: 140px;">Category</th>
                <th style="width: 165px; text-align: right;">Debit (PKR)</th>
                <th style="width: 165px; text-align: right;">Credit (PKR)</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of trialBalanceRows()">
                <td class="code-cell">{{ row.code }}</td>
                <td class="name-cell">
                  {{ row.name }}
                  <span class="contra-tag" *ngIf="row.isContra">Contra</span>
                </td>
                <td><span class="cat-pill" [ngClass]="'cat-' + row.category.toLowerCase()">{{ row.category }}</span></td>
                <td class="num-cell">{{ row.trialDebit > 0 ? ('Rs. ' + (row.trialDebit | number:'1.2-2')) : '—' }}</td>
                <td class="num-cell">{{ row.trialCredit > 0 ? ('Rs. ' + (row.trialCredit | number:'1.2-2')) : '—' }}</td>
              </tr>
              <tr *ngIf="trialBalanceRows().length === 0">
                <td colspan="5" class="empty-row">No posted journal activity found for this period.</td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="totals-row">
                <td colspan="3"><strong>TOTAL TRIAL BALANCE</strong></td>
                <td class="num-cell"><strong>Rs. {{ trialTotalDebit() | number:'1.2-2' }}</strong></td>
                <td class="num-cell"><strong>Rs. {{ trialTotalCredit() | number:'1.2-2' }}</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <!-- ================================================================
           TAB 2: PROFIT & LOSS STATEMENT (INCOME STATEMENT)
           ================================================================ -->
      <section class="report-card" *ngIf="activeTab() === 'pnl'">
        <div class="report-card-head">
          <div>
            <h2>Profit &amp; Loss Statement (Income Statement)</h2>
            <span class="period-sub">Period: {{ periodLabel() }}</span>
          </div>
          <span class="status-badge" [class.ok]="netProfit() >= 0" [class.err]="netProfit() < 0">
            {{ netProfit() >= 0 ? 'Net Profit: Rs. ' + (netProfit() | number:'1.2-2') : 'Net Loss: Rs. ' + ((-netProfit()) | number:'1.2-2') }}
          </span>
        </div>

        <div class="statement-body">
          <!-- Revenue Section -->
          <div class="stmt-section">
            <div class="stmt-sec-title income-sec">INCOME / REVENUE</div>
            <table class="fin-table">
              <tbody>
                <tr *ngFor="let row of incomeRows()">
                  <td class="code-cell" style="width: 100px;">{{ row.code }}</td>
                  <td class="name-cell">{{ row.name }}</td>
                  <td class="num-cell" style="width: 180px;">Rs. {{ row.statementAmount | number:'1.2-2' }}</td>
                </tr>
                <tr *ngIf="incomeRows().length === 0">
                  <td colspan="3" class="empty-row">No revenue entries posted in this period.</td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="subtotal-row">
                  <td colspan="2"><strong>Total Income / Revenue</strong></td>
                  <td class="num-cell"><strong>Rs. {{ totalIncome() | number:'1.2-2' }}</strong></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <!-- Expenses Section -->
          <div class="stmt-section">
            <div class="stmt-sec-title expense-sec">EXPENSES &amp; DIRECT COSTS</div>
            <table class="fin-table">
              <tbody>
                <tr *ngFor="let row of expenseRows()">
                  <td class="code-cell" style="width: 100px;">{{ row.code }}</td>
                  <td class="name-cell">{{ row.name }}</td>
                  <td class="num-cell" style="width: 180px;">Rs. {{ row.statementAmount | number:'1.2-2' }}</td>
                </tr>
                <tr *ngIf="expenseRows().length === 0">
                  <td colspan="3" class="empty-row">No expense entries posted in this period.</td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="subtotal-row">
                  <td colspan="2"><strong>Total Expenses</strong></td>
                  <td class="num-cell"><strong>Rs. {{ totalExpenses() | number:'1.2-2' }}</strong></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <!-- Net Profit Banner -->
          <div class="net-banner" [class.is-profit]="netProfit() >= 0" [class.is-loss]="netProfit() < 0">
            <div>
              <strong>{{ netProfit() >= 0 ? 'NET PROFIT (INCOME − EXPENSES)' : 'NET LOSS (INCOME − EXPENSES)' }}</strong>
              <span class="margin-hint" *ngIf="totalIncome() > 0">
                Profit Margin: {{ ((netProfit() / totalIncome()) * 100) | number:'1.1-1' }}%
              </span>
            </div>
            <strong class="net-big">Rs. {{ netProfit() | number:'1.2-2' }}</strong>
          </div>
        </div>
      </section>

      <!-- ================================================================
           TAB 3: BALANCE SHEET
           ================================================================ -->
      <section class="report-card" *ngIf="activeTab() === 'balance'">
        <div class="report-card-head">
          <div>
            <h2>Balance Sheet</h2>
            <span class="period-sub">As of: {{ toDate() ? (toDate() | date:'dd MMM yyyy') : 'All Posted Entries' }}</span>
          </div>
          <span class="status-badge" [class.ok]="isBalanceSheetBalanced()" [class.err]="!isBalanceSheetBalanced()">
            {{ isBalanceSheetBalanced() ? '✓ Assets = Liabilities + Equity' : '⚠ Equation Difference: Rs. ' + (balanceSheetDiff() | number:'1.2-2') }}
          </span>
        </div>

        <div class="bs-grid">
          <!-- Left: Assets -->
          <div class="stmt-section">
            <div class="stmt-sec-title asset-sec">ASSETS</div>
            <table class="fin-table">
              <tbody>
                <tr *ngFor="let row of assetRows()">
                  <td class="code-cell" style="width: 90px;">{{ row.code }}</td>
                  <td class="name-cell">
                    {{ row.name }}
                    <span class="contra-tag" *ngIf="row.isContra">Contra</span>
                  </td>
                  <td class="num-cell" style="width: 155px;">Rs. {{ row.statementAmount | number:'1.2-2' }}</td>
                </tr>
                <tr *ngIf="assetRows().length === 0">
                  <td colspan="3" class="empty-row">No asset balances recorded.</td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="totals-row">
                  <td colspan="2"><strong>TOTAL ASSETS</strong></td>
                  <td class="num-cell"><strong>Rs. {{ totalAssets() | number:'1.2-2' }}</strong></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <!-- Right: Liabilities + Equity -->
          <div class="bs-right-col">
            <div class="stmt-section">
              <div class="stmt-sec-title liab-sec">LIABILITIES</div>
              <table class="fin-table">
                <tbody>
                  <tr *ngFor="let row of liabilityRows()">
                    <td class="code-cell" style="width: 90px;">{{ row.code }}</td>
                    <td class="name-cell">{{ row.name }}</td>
                    <td class="num-cell" style="width: 155px;">Rs. {{ row.statementAmount | number:'1.2-2' }}</td>
                  </tr>
                  <tr *ngIf="liabilityRows().length === 0">
                    <td colspan="3" class="empty-row">No liability balances recorded.</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr class="subtotal-row">
                    <td colspan="2"><strong>Total Liabilities</strong></td>
                    <td class="num-cell"><strong>Rs. {{ totalLiabilities() | number:'1.2-2' }}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div class="stmt-section">
              <div class="stmt-sec-title equity-sec">OWNER'S EQUITY</div>
              <table class="fin-table">
                <tbody>
                  <tr *ngFor="let row of equityRows()">
                    <td class="code-cell" style="width: 90px;">{{ row.code }}</td>
                    <td class="name-cell">
                      {{ row.name }}
                      <span class="contra-tag" *ngIf="row.isContra">Contra</span>
                    </td>
                    <td class="num-cell" style="width: 155px;">Rs. {{ row.statementAmount | number:'1.2-2' }}</td>
                  </tr>
                  <tr>
                    <td class="code-cell">—</td>
                    <td class="name-cell"><strong>Current Period Net Profit / (Loss)</strong></td>
                    <td class="num-cell"><strong>Rs. {{ netProfit() | number:'1.2-2' }}</strong></td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr class="subtotal-row">
                    <td colspan="2"><strong>Total Equity</strong></td>
                    <td class="num-cell"><strong>Rs. {{ totalEquityWithProfit() | number:'1.2-2' }}</strong></td>
                  </tr>
                  <tr class="totals-row">
                    <td colspan="2"><strong>TOTAL LIABILITIES &amp; EQUITY</strong></td>
                    <td class="num-cell"><strong>Rs. {{ totalLiabilitiesAndEquity() | number:'1.2-2' }}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .frp-page {
      padding: 1.25rem 1.5rem 2.5rem;
      max-width: 1260px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
    }

    .frp-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 1rem;
    }

    .frp-breadcrumb {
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

    .frp-actions {
      display: flex;
      gap: 0.55rem;
      flex-wrap: wrap;
    }

    .btn-primary, .btn-outline {
      padding: 0.52rem 0.95rem;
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
      &:hover:not(:disabled) { border-color: #0284c7; color: #0284c7; }
    }

    .frp-kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.85rem;
    }

    .kpi-card {
      background: #ffffff;
      border: 1.5px solid #e2e8f0;
      border-radius: 12px;
      padding: 0.9rem 1.1rem;
      display: flex;
      flex-direction: column;
      gap: 4px;

      &.rev { border-left: 4px solid #0284c7; }
      &.exp { border-left: 4px solid #f59e0b; }
      &.profit { border-left: 4px solid #16a34a; .kpi-val { color: #15803d; } }
      &.loss { border-left: 4px solid #dc2626; .kpi-val { color: #b91c1c; } }
      &.balanced { border-left: 4px solid #059669; .kpi-val { color: #059669; } }
      &.unbalanced { border-left: 4px solid #dc2626; .kpi-val { color: #dc2626; } }
    }

    .kpi-lbl {
      font-size: 0.72rem;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .kpi-val {
      font-size: 1.3rem;
      font-weight: 800;
      color: #0f172a;
      font-variant-numeric: tabular-nums;
    }

    .frp-toolbar {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 0.75rem 1rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.85rem;
    }

    .frp-tabs {
      display: inline-flex;
      background: #f1f5f9;
      padding: 4px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      gap: 4px;
      flex-wrap: wrap;
    }

    .tab-btn {
      border: none;
      background: transparent;
      padding: 0.45rem 0.95rem;
      border-radius: 7px;
      font-size: 0.83rem;
      font-weight: 700;
      color: #475569;
      cursor: pointer;
      &.active {
        background: #ffffff;
        color: #0284c7;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
      }
    }

    .frp-filters {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      flex-wrap: wrap;
    }

    .date-field {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      label { font-size: 0.75rem; font-weight: 700; color: #475569; }
    }

    .frp-input {
      padding: 0.4rem 0.6rem;
      border: 1.5px solid #cbd5e1;
      border-radius: 7px;
      font-size: 0.8rem;
      color: #0f172a;
      background: #ffffff;
    }

    .btn-mini {
      padding: 0.4rem 0.65rem;
      border-radius: 7px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-size: 0.75rem;
      font-weight: 700;
      cursor: pointer;
    }

    .zero-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      font-weight: 600;
      color: #475569;
      cursor: pointer;
    }

    .report-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
    }

    .report-card-head {
      padding: 1rem 1.25rem;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.75rem;
      h2 { margin: 0; font-size: 1.05rem; font-weight: 800; color: #0f172a; }
      .period-sub { font-size: 0.78rem; color: #64748b; }
    }

    .status-badge {
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 800;
      &.ok { background: #dcfce7; color: #15803d; }
      &.err { background: #fee2e2; color: #b91c1c; }
    }

    .table-wrap {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    .fin-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;

      thead th {
        background: #f8fafc;
        color: #475569;
        font-size: 0.72rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 0.7rem 1rem;
        text-align: left;
        border-bottom: 1.5px solid #e2e8f0;
      }

      tbody td {
        padding: 0.65rem 1rem;
        border-bottom: 1px solid #f1f5f9;
        color: #1e293b;
      }

      tbody tr:hover { background: #f8fafc; }

      .code-cell {
        font-family: monospace;
        font-weight: 700;
        color: #64748b;
      }

      .name-cell {
        font-weight: 600;
        color: #0f172a;
      }

      .num-cell {
        text-align: right;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }

      .empty-row {
        text-align: center;
        color: #94a3b8;
        padding: 1.5rem;
      }

      .subtotal-row td {
        background: #f8fafc;
        border-top: 1px solid #cbd5e1;
        padding: 0.7rem 1rem;
      }

      .totals-row td {
        background: #eff6ff;
        border-top: 2px solid #93c5fd;
        color: #1e3a8a;
        padding: 0.8rem 1rem;
      }
    }

    .contra-tag {
      margin-left: 6px;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 0.66rem;
      font-weight: 700;
      background: #fef3c7;
      color: #b45309;
    }

    .cat-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.68rem;
      font-weight: 700;
      &.cat-assets { background: #e0f2fe; color: #0369a1; }
      &.cat-liabilities { background: #f3e8ff; color: #7e22ce; }
      &.cat-equity { background: #e0e7ff; color: #3730a3; }
      &.cat-income { background: #dcfce7; color: #15803d; }
      &.cat-expenses { background: #fef3c7; color: #b45309; }
    }

    .statement-body {
      padding: 1rem 1.25rem 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
    }

    .stmt-section {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: hidden;
    }

    .stmt-sec-title {
      padding: 0.65rem 1rem;
      font-size: 0.76rem;
      font-weight: 800;
      letter-spacing: 0.05em;
      border-bottom: 1px solid #e2e8f0;
      &.income-sec { background: #f0fdf4; color: #166534; }
      &.expense-sec { background: #fffbeb; color: #92400e; }
      &.asset-sec { background: #f0f9ff; color: #075985; }
      &.liab-sec { background: #faf5ff; color: #6b21a8; }
      &.equity-sec { background: #eef2ff; color: #3730a3; }
    }

    .net-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.75rem;
      padding: 1rem 1.25rem;
      border-radius: 10px;
      &.is-profit { background: #dcfce7; border: 1.5px solid #86efac; color: #14532d; }
      &.is-loss { background: #fee2e2; border: 1.5px solid #fca5a5; color: #7f1d1d; }
      .margin-hint { display: block; font-size: 0.78rem; font-weight: 600; opacity: 0.85; margin-top: 2px; }
      .net-big { font-size: 1.35rem; font-variant-numeric: tabular-nums; }
    }

    .bs-grid {
      padding: 1rem 1.25rem 1.25rem;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.15rem;
      align-items: start;
    }

    .bs-right-col {
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
    }

    .print-only-header {
      display: none;
    }

    @media (max-width: 960px) {
      .frp-kpi-grid { grid-template-columns: repeat(2, 1fr); }
      .bs-grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 640px) {
      .frp-page { padding: 1rem 0.75rem 2rem; }
      .frp-kpi-grid { grid-template-columns: 1fr; }
      .frp-actions, .frp-tabs { width: 100%; }
      .frp-actions > button, .tab-btn { flex: 1; text-align: center; }
    }

    @media print {
      .no-print { display: none !important; }
      .print-only-header {
        display: block !important;
        margin-bottom: 12px;
        border-bottom: 2px solid #0f172a;
        padding-bottom: 8px;
        h2 { margin: 0; font-size: 16pt; }
        p { margin: 4px 0 0; font-size: 9pt; color: #475569; }
      }
      .frp-page { padding: 0; max-width: 100%; }
      .report-card { border: none; }
    }
  `]
})
export class FinanceReportsComponent implements OnInit {
  store = inject(FinanceAccountingStoreService);
  private brandingService = inject(CompanyBrandingService);

  activeTab = signal<'trial' | 'pnl' | 'balance'>('trial');
  fromDate = signal<string>('');
  toDate = signal<string>('');
  showZeroAccounts = signal<boolean>(false);
  generatedAt = new Date();

  reportCompanyPrefix = computed(() => {
    const b = this.brandingService.branding();
    const name = b?.showCompanyName && b?.companyName ? b.companyName.trim() : '';
    return name ? `${name} — ` : '';
  });

  ngOnInit(): void {
    this.brandingService.loadMyBranding().subscribe({ error: () => {} });
    this.store.syncFromBackend();
  }

  clearDates(): void {
    this.fromDate.set('');
    this.toDate.set('');
  }

  activeReportTitle = computed(() => {
    switch (this.activeTab()) {
      case 'pnl': return 'Profit & Loss Statement';
      case 'balance': return 'Balance Sheet';
      default: return 'Trial Balance';
    }
  });

  periodLabel = computed(() => {
    const f = this.fromDate();
    const t = this.toDate();
    if (f && t) return `${f} to ${t}`;
    if (f) return `From ${f}`;
    if (t) return `Up to ${t}`;
    return 'All Time (All Posted Journals)';
  });

  private filteredPostedEntries = computed(() => {
    const f = this.fromDate();
    const t = this.toDate();
    return this.store.entries().filter(e => {
      if (e.status !== 'Posted') return false;
      const d = (e.transactionDate || e.postingDate || '').substring(0, 10);
      if (f && d < f) return false;
      if (t && d > t) return false;
      return true;
    });
  });

  postedEntryCount = computed(() => this.filteredPostedEntries().length);

  private computedAccounts = computed<ComputedAccountRow[]>(() => {
    const accounts = this.store.accounts();
    const hasDateFilter = Boolean(this.fromDate() || this.toDate());
    const debitMap = new Map<number, number>();
    const creditMap = new Map<number, number>();

    if (hasDateFilter) {
      for (const entry of this.filteredPostedEntries()) {
        for (const line of entry.lines || []) {
          debitMap.set(line.accountId, (debitMap.get(line.accountId) || 0) + (Number(line.debit) || 0));
          creditMap.set(line.accountId, (creditMap.get(line.accountId) || 0) + (Number(line.credit) || 0));
        }
      }
    }

    return accounts
      .filter(a => a.isActive)
      .map((acc: LedgerAccount) => {
        const dr = hasDateFilter ? Math.round((debitMap.get(acc.id) || 0) * 100) / 100 : Math.round((acc.totalDebit || 0) * 100) / 100;
        const cr = hasDateFilter ? Math.round((creditMap.get(acc.id) || 0) * 100) / 100 : Math.round((acc.totalCredit || 0) * 100) / 100;
        const rawDiff = Math.round((dr - cr) * 100) / 100;
        const isNormalDebit = (acc.normalBalance || '').toLowerCase() === 'debit';
        const netBalance = isNormalDebit ? rawDiff : Math.round((cr - dr) * 100) / 100;

        const trialDebit = rawDiff > 0 ? rawDiff : 0;
        const trialCredit = rawDiff < 0 ? Math.abs(rawDiff) : 0;

        // Statement amount: contra accounts reduce their parent category
        const statementAmount = acc.isContra ? -netBalance : netBalance;

        return {
          id: acc.id,
          code: acc.code,
          name: acc.name,
          category: acc.category,
          normalBalance: acc.normalBalance,
          isContra: acc.isContra,
          totalDebit: dr,
          totalCredit: cr,
          netBalance,
          trialDebit,
          trialCredit,
          statementAmount
        };
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  });

  private filterVisible(rows: ComputedAccountRow[]): ComputedAccountRow[] {
    if (this.showZeroAccounts()) return rows;
    return rows.filter(r => r.trialDebit !== 0 || r.trialCredit !== 0 || r.statementAmount !== 0);
  }

  trialBalanceRows = computed(() => this.filterVisible(this.computedAccounts()));

  trialTotalDebit = computed(() =>
    Math.round(this.computedAccounts().reduce((s, r) => s + r.trialDebit, 0) * 100) / 100
  );

  trialTotalCredit = computed(() =>
    Math.round(this.computedAccounts().reduce((s, r) => s + r.trialCredit, 0) * 100) / 100
  );

  trialDifference = computed(() =>
    Math.abs(Math.round((this.trialTotalDebit() - this.trialTotalCredit()) * 100) / 100)
  );

  isTrialBalanced = computed(() => this.trialDifference() === 0);

  // Profit & Loss
  incomeRows = computed(() =>
    this.filterVisible(this.computedAccounts().filter(r => r.category === 'INCOME'))
  );

  expenseRows = computed(() =>
    this.filterVisible(this.computedAccounts().filter(r => r.category === 'EXPENSES'))
  );

  totalIncome = computed(() =>
    Math.round(this.computedAccounts().filter(r => r.category === 'INCOME').reduce((s, r) => s + r.statementAmount, 0) * 100) / 100
  );

  totalExpenses = computed(() =>
    Math.round(this.computedAccounts().filter(r => r.category === 'EXPENSES').reduce((s, r) => s + r.statementAmount, 0) * 100) / 100
  );

  netProfit = computed(() =>
    Math.round((this.totalIncome() - this.totalExpenses()) * 100) / 100
  );

  // Balance Sheet
  assetRows = computed(() =>
    this.filterVisible(this.computedAccounts().filter(r => r.category === 'ASSETS'))
  );

  liabilityRows = computed(() =>
    this.filterVisible(this.computedAccounts().filter(r => r.category === 'LIABILITIES'))
  );

  equityRows = computed(() =>
    this.filterVisible(this.computedAccounts().filter(r => r.category === 'EQUITY'))
  );

  totalAssets = computed(() =>
    Math.round(this.computedAccounts().filter(r => r.category === 'ASSETS').reduce((s, r) => s + r.statementAmount, 0) * 100) / 100
  );

  totalLiabilities = computed(() =>
    Math.round(this.computedAccounts().filter(r => r.category === 'LIABILITIES').reduce((s, r) => s + r.statementAmount, 0) * 100) / 100
  );

  totalEquityWithProfit = computed(() => {
    const baseEquity = this.computedAccounts()
      .filter(r => r.category === 'EQUITY')
      .reduce((s, r) => s + r.statementAmount, 0);
    return Math.round((baseEquity + this.netProfit()) * 100) / 100;
  });

  totalLiabilitiesAndEquity = computed(() =>
    Math.round((this.totalLiabilities() + this.totalEquityWithProfit()) * 100) / 100
  );

  balanceSheetDiff = computed(() =>
    Math.abs(Math.round((this.totalAssets() - this.totalLiabilitiesAndEquity()) * 100) / 100)
  );

  isBalanceSheetBalanced = computed(() => this.balanceSheetDiff() === 0);

  printReport(): void {
    this.generatedAt = new Date();
    window.print();
  }

  exportActiveCsv(): void {
    const tab = this.activeTab();
    const lines: string[] = [];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    if (tab === 'trial') {
      lines.push('Code,Account Name,Category,Debit (PKR),Credit (PKR)');
      for (const r of this.trialBalanceRows()) {
        lines.push([esc(r.code), esc(r.name), esc(r.category), r.trialDebit.toFixed(2), r.trialCredit.toFixed(2)].join(','));
      }
      lines.push(['', esc('TOTAL TRIAL BALANCE'), '', this.trialTotalDebit().toFixed(2), this.trialTotalCredit().toFixed(2)].join(','));
    } else if (tab === 'pnl') {
      lines.push('Section,Code,Account Name,Amount (PKR)');
      for (const r of this.incomeRows()) {
        lines.push([esc('INCOME'), esc(r.code), esc(r.name), r.statementAmount.toFixed(2)].join(','));
      }
      lines.push([esc('SUBTOTAL'), '', esc('Total Income'), this.totalIncome().toFixed(2)].join(','));
      for (const r of this.expenseRows()) {
        lines.push([esc('EXPENSES'), esc(r.code), esc(r.name), r.statementAmount.toFixed(2)].join(','));
      }
      lines.push([esc('SUBTOTAL'), '', esc('Total Expenses'), this.totalExpenses().toFixed(2)].join(','));
      lines.push([esc('SUMMARY'), '', esc('Net Profit / (Loss)'), this.netProfit().toFixed(2)].join(','));
    } else {
      lines.push('Section,Code,Account Name,Amount (PKR)');
      for (const r of this.assetRows()) {
        lines.push([esc('ASSETS'), esc(r.code), esc(r.name), r.statementAmount.toFixed(2)].join(','));
      }
      lines.push([esc('TOTAL'), '', esc('TOTAL ASSETS'), this.totalAssets().toFixed(2)].join(','));
      for (const r of this.liabilityRows()) {
        lines.push([esc('LIABILITIES'), esc(r.code), esc(r.name), r.statementAmount.toFixed(2)].join(','));
      }
      lines.push([esc('SUBTOTAL'), '', esc('Total Liabilities'), this.totalLiabilities().toFixed(2)].join(','));
      for (const r of this.equityRows()) {
        lines.push([esc('EQUITY'), esc(r.code), esc(r.name), r.statementAmount.toFixed(2)].join(','));
      }
      lines.push([esc('EQUITY'), '', esc('Current Period Net Profit / (Loss)'), this.netProfit().toFixed(2)].join(','));
      lines.push([esc('TOTAL'), '', esc('TOTAL LIABILITIES & EQUITY'), this.totalLiabilitiesAndEquity().toFixed(2)].join(','));
    }

    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const b = this.brandingService.branding();
    const rawCompany = (b?.companyName || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const prefix = rawCompany || 'FinancialReport';
    a.download = `${prefix}_${tab}_${new Date().toISOString().substring(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
