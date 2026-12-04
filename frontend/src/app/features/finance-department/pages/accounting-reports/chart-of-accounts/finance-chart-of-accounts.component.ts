import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  FinanceAccountingStoreService,
  ACCOUNT_CATEGORIES,
  AccountCategory,
  LedgerAccount,
  AccountLedgerResponse
} from '../../../services/finance-accounting-store.service';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-finance-chart-of-accounts',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="coa-page">
      <header class="coa-header">
        <div>
          <h1 class="page-title">Chart of Accounts</h1>
          <p class="page-sub">
            Authoritative General Ledger balances derived from posted PostgreSQL journal entries.
            <span *ngIf="store.lastSyncedAt()"> · As of {{ store.lastSyncedAt() | date:'MMM d, y, h:mm a' }}</span>
          </p>
        </div>
        <div class="coa-actions">
          <input
            type="text"
            class="coa-search"
            [ngModel]="searchTerm()"
            (ngModelChange)="searchTerm.set($event)"
            placeholder="Search by code or account name..."
          />
          <button type="button" class="btn-outline" (click)="store.syncFromBackend()" [disabled]="store.syncing()">
            {{ store.syncing() ? 'Refreshing...' : '↻ Refresh Balances' }}
          </button>
        </div>
      </header>

      <!-- Reconciliation Summary Banner -->
      <div class="recon-strip" *ngIf="store.reconciliation() as recon">
        <div class="recon-pill" [class.ok]="recon.isTrialBalanceBalanced" [class.warn]="!recon.isTrialBalanceBalanced">
          Trial Balance: {{ recon.isTrialBalanceBalanced ? '✓ Balanced' : '⚠ Unbalanced' }}
          (Dr Rs {{ recon.totalPostedDebits | number:'1.2-2' }} · Cr Rs {{ recon.totalPostedCredits | number:'1.2-2' }})
        </div>
        <div class="recon-item" *ngFor="let sub of recon.subledgers">
          <strong>{{ sub.controlAccountCode }}</strong>:
          <span [class.ok-txt]="sub.status === 'Reconciled'" [class.warn-txt]="sub.status !== 'Reconciled'">
            {{ sub.status === 'PendingIntegration' ? 'Pending Integration' : (sub.status === 'Reconciled' ? 'Reconciled' : ('Diff Rs ' + (sub.difference | number:'1.2-2'))) }}
          </span>
        </div>
      </div>

      <div class="coa-sections">
        <section class="coa-card" *ngFor="let cat of categories">
          <div class="coa-section-title">{{ cat }}</div>
          <div class="coa-table-wrap">
            <table class="coa-table">
              <thead>
                <tr>
                  <th style="width: 110px;">CODE</th>
                  <th>NAME</th>
                  <th style="width: 185px; text-align: right;">BALANCE</th>
                  <th style="width: 145px; text-align: right;">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let acc of filteredByCategory(cat)">
                  <td class="acc-code">{{ acc.code }}</td>
                  <td class="acc-name">
                    <span>{{ acc.name }}</span>
                    <span class="control-pill" *ngIf="acc.isControl">Control</span>
                    <span class="contra-pill" *ngIf="acc.isContra">Contra ({{ acc.normalBalance }})</span>
                  </td>
                  <td class="acc-balance">Rs {{ acc.balance | number:'1.2-2' }}</td>
                  <td style="text-align: right; white-space: nowrap;">
                    <button type="button" class="btn-ledger-link" (click)="openLedger(acc)">Ledger</button>
                    <button type="button" class="btn-edit-link" (click)="openEditModal(acc)">Edit</button>
                  </td>
                </tr>
                <tr class="add-account-row">
                  <td colspan="4">
                    <button type="button" class="btn-add-account" (click)="openAddModal(cat)">
                      + Add {{ categoryLabel(cat) }} Account
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <!-- ADD ACCOUNT MODAL -->
      <div class="modal-backdrop" *ngIf="showAddModal()" (click)="closeAddModal()">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>Add {{ categoryLabel(addingCategory()!) }} Account</h3>
            <button type="button" class="btn-close-x" (click)="closeAddModal()">&times;</button>
          </div>
          <div class="modal-body">
            <div class="info-note">
              Category: <strong>{{ addingCategory() }}</strong> &middot;
              Normal balance: <strong>{{ defaultNormalBalance(addingCategory()!) }}</strong>.
              Account code must be unique.
            </div>
            <div class="field">
              <label>Unique Account Code *</label>
              <input type="text" maxlength="20" class="form-ctrl" [(ngModel)]="addForm.code"
                placeholder="Enter a unique code" />
            </div>
            <div class="field">
              <label>Account Name *</label>
              <input type="text" maxlength="150" class="form-ctrl" [(ngModel)]="addForm.name"
                placeholder="Enter account name" />
            </div>
            <div class="field">
              <label>Description (Optional)</label>
              <textarea rows="3" maxlength="500" class="form-ctrl" [(ngModel)]="addForm.description"></textarea>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-outline" (click)="closeAddModal()" [disabled]="addSaving()">Cancel</button>
            <button type="button" class="btn-primary" (click)="saveNewAccount()" [disabled]="addSaving()">
              {{ addSaving() ? 'Adding...' : 'Add Account' }}
            </button>
          </div>
        </div>
      </div>

      <!-- SAFE METADATA EDIT MODAL (Code, Category, Control & Balance are protected) -->
      <div class="modal-backdrop" *ngIf="showModal()" (click)="showModal.set(false)">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>Edit Account Metadata ({{ form.code }})</h3>
            <button type="button" class="btn-close-x" (click)="showModal.set(false)">&times;</button>
          </div>
          <div class="modal-body">
            <div class="info-note">
              Account Code, Category, Control classification, and Ledger Balance are protected to preserve accounting integrity.
            </div>
            <div class="field">
              <label>Account Name</label>
              <input type="text" class="form-ctrl" [(ngModel)]="form.name" />
            </div>
            <div class="field">
              <label>Description (Optional)</label>
              <textarea rows="2" class="form-ctrl" [(ngModel)]="form.description"></textarea>
            </div>
            <label class="ctrl-check">
              <input type="checkbox" [(ngModel)]="form.isActive" />
              <span>Active Account</span>
            </label>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-outline" (click)="showModal.set(false)">Cancel</button>
            <button type="button" class="btn-primary" (click)="saveModal()">Save Metadata</button>
          </div>
        </div>
      </div>

      <!-- ACCOUNT LEDGER MODAL -->
      <div class="modal-backdrop" *ngIf="activeLedger()" (click)="activeLedger.set(null)">
        <div class="modal-card modal-wide" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>{{ activeLedger()!.account.code }} — {{ activeLedger()!.account.name }} (General Ledger)</h3>
            <button type="button" class="btn-close-x" (click)="activeLedger.set(null)">&times;</button>
          </div>
          <div class="modal-body">
            <div *ngIf="activeLedger()!.lines.length === 0" class="empty-ledger">
              No posted journal entries for this account yet.
            </div>
            <table class="coa-table" *ngIf="activeLedger()!.lines.length > 0">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Journal #</th>
                  <th>Source</th>
                  <th>Description</th>
                  <th style="text-align: right;">Debit</th>
                  <th style="text-align: right;">Credit</th>
                  <th style="text-align: right;">Running Bal.</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let l of activeLedger()!.lines">
                  <td>{{ l.postingDate | date:'MMM d, y' }}</td>
                  <td><strong>{{ l.journalReference }}</strong></td>
                  <td>{{ l.sourceModule }} <span *ngIf="l.sourceDocumentReference">({{ l.sourceDocumentReference }})</span></td>
                  <td>{{ l.description }}</td>
                  <td style="text-align: right;">{{ l.debit > 0 ? ('Rs ' + (l.debit | number:'1.2-2')) : '—' }}</td>
                  <td style="text-align: right;">{{ l.credit > 0 ? ('Rs ' + (l.credit | number:'1.2-2')) : '—' }}</td>
                  <td style="text-align: right; font-weight: 700;">Rs {{ l.runningBalance | number:'1.2-2' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .coa-page { padding: 1.25rem 1.5rem 2.5rem; max-width: 1200px; margin: 0 auto; }
    .coa-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1rem; margin-bottom: 1rem; }
    .page-title { font-size: 1.5rem; font-weight: 800; color: #0f172a; margin: 0; }
    .page-sub { margin: 0.25rem 0 0; font-size: 0.85rem; color: #64748b; }
    .coa-actions { display: flex; gap: 0.65rem; flex-wrap: wrap; align-items: center; }
    .coa-search { min-width: 240px; padding: 0.5rem 0.85rem; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 0.85rem; }
    .btn-primary { padding: 0.52rem 1rem; border-radius: 8px; background: #1d4ed8; color: #fff; border: none; font-size: 0.84rem; font-weight: 700; cursor: pointer; }
    .btn-outline { padding: 0.5rem 1rem; border-radius: 8px; background: #fff; color: #0f172a; border: 1.5px solid #cbd5e1; font-size: 0.84rem; font-weight: 700; cursor: pointer; }
    .recon-strip { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 0.65rem 1rem; margin-bottom: 1.15rem; font-size: 0.78rem; }
    .recon-pill { padding: 3px 10px; border-radius: 999px; font-weight: 700; &.ok { background: #dcfce7; color: #15803d; } &.warn { background: #fef3c7; color: #b45309; } }
    .recon-item { background: #fff; border: 1px solid #e2e8f0; padding: 3px 9px; border-radius: 8px; }
    .ok-txt { color: #15803d; font-weight: 700; }
    .warn-txt { color: #b45309; font-weight: 700; }
    .coa-sections { display: flex; flex-direction: column; gap: 1.35rem; }
    .coa-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
    .coa-section-title { padding: 0.8rem 1.25rem; font-size: 0.86rem; font-weight: 800; letter-spacing: 0.04em; color: #1e3a8a; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
    .coa-table-wrap { overflow-x: auto; }
    .coa-table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    .coa-table thead th { padding: 0.7rem 1.25rem; text-align: left; font-size: 0.74rem; font-weight: 700; color: #64748b; border-bottom: 1px solid #e2e8f0; }
    .coa-table tbody td { padding: 0.72rem 1.25rem; border-bottom: 1px solid #f1f5f9; color: #1e293b; }
    .coa-table tbody tr:last-child td { border-bottom: none; }
    .coa-table tbody tr:hover { background: #f8fafc; }
    .acc-code { color: #64748b; font-weight: 600; }
    .acc-name { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .control-pill { padding: 2px 9px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; background: #dcfce7; color: #15803d; }
    .contra-pill { padding: 2px 8px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; background: #fef3c7; color: #92400e; }
    .acc-balance { text-align: right; font-weight: 600; white-space: nowrap; }
    .btn-edit-link { background: transparent; border: none; color: #1e3a8a; font-weight: 700; cursor: pointer; margin-left: 0.5rem; }
    .btn-ledger-link { background: #f0f9ff; border: 1px solid #bae6fd; color: #0369a1; font-size: 0.76rem; font-weight: 700; padding: 3px 9px; border-radius: 6px; cursor: pointer; }
    .add-account-row td { padding: 0.65rem 1.25rem !important; background: #f8fafc; text-align: center; }
    .btn-add-account { width: 100%; padding: 0.5rem 0.75rem; border: 1px dashed #60a5fa; border-radius: 7px; background: #eff6ff; color: #1d4ed8; font-size: 0.8rem; font-weight: 700; cursor: pointer; &:hover { background: #dbeafe; } }
    .modal-backdrop { position: fixed; inset: 0; z-index: 1050; background: rgba(15,23,42,0.5); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 1rem; }
    .modal-card { width: 100%; max-width: 460px; background: #fff; border-radius: 14px; overflow: hidden; }
    .modal-wide { max-width: 920px; max-height: 85vh; display: flex; flex-direction: column; }
    .modal-head { padding: 1rem 1.25rem; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; h3 { margin: 0; font-size: 1rem; } }
    .btn-close-x { background: none; border: none; font-size: 1.4rem; cursor: pointer; color: #64748b; }
    .modal-body { padding: 1.15rem 1.25rem; display: flex; flex-direction: column; gap: 0.85rem; overflow-y: auto; }
    .info-note { font-size: 0.78rem; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; padding: 0.55rem 0.75rem; border-radius: 8px; }
    .empty-ledger { text-align: center; padding: 2rem; color: #64748b; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; label { font-size: 0.75rem; font-weight: 700; color: #475569; text-transform: uppercase; } }
    .form-ctrl { width: 100%; padding: 0.48rem 0.65rem; border: 1.5px solid #cbd5e1; border-radius: 7px; font-size: 0.85rem; box-sizing: border-box; }
    .ctrl-check { display: inline-flex; align-items: center; gap: 0.5rem; font-size: 0.82rem; font-weight: 600; }
    .modal-foot { padding: 0.9rem 1.25rem; border-top: 1px solid #e2e8f0; background: #f8fafc; display: flex; justify-content: flex-end; gap: 0.6rem; }
  `]
})
export class FinanceChartOfAccountsComponent implements OnInit {
  store = inject(FinanceAccountingStoreService);
  private toast = inject(ToastService);

  categories = ACCOUNT_CATEGORIES;
  searchTerm = signal<string>('');
  showModal = signal<boolean>(false);
  showAddModal = signal<boolean>(false);
  addSaving = signal<boolean>(false);
  addingCategory = signal<AccountCategory | null>(null);
  activeLedger = signal<AccountLedgerResponse | null>(null);

  editingId: number | null = null;
  form = { code: '', name: '', description: '', isActive: true };
  addForm = { code: '', name: '', description: '' };

  ngOnInit(): void {
    this.store.syncFromBackend();
  }

  filteredByCategory(cat: AccountCategory): LedgerAccount[] {
    const q = this.searchTerm().trim().toLowerCase();
    return this.store.getAccountsByCategory(cat).filter(a =>
      !q || a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)
    );
  }

  categoryLabel(category: AccountCategory): string {
    const labels: Record<AccountCategory, string> = {
      ASSETS: 'Asset',
      LIABILITIES: 'Liability',
      EQUITY: 'Equity',
      INCOME: 'Income',
      EXPENSES: 'Expense'
    };
    return labels[category];
  }

  defaultNormalBalance(category: AccountCategory): 'Debit' | 'Credit' {
    return category === 'ASSETS' || category === 'EXPENSES' ? 'Debit' : 'Credit';
  }

  openAddModal(category: AccountCategory): void {
    this.addingCategory.set(category);
    this.addForm = {
      code: this.suggestNextCode(category),
      name: '',
      description: ''
    };
    this.showAddModal.set(true);
  }

  closeAddModal(): void {
    if (this.addSaving()) return;
    this.showAddModal.set(false);
    this.addingCategory.set(null);
  }

  saveNewAccount(): void {
    const category = this.addingCategory();
    const code = this.addForm.code.trim();
    const name = this.addForm.name.trim();
    if (!category || !code || !name) {
      this.toast.error('Unique account code and account name are required.');
      return;
    }
    if (!/^[A-Za-z0-9.-]+$/.test(code)) {
      this.toast.error('Account code may contain only letters, numbers, dots, and hyphens.');
      return;
    }
    if (this.store.accounts().some(a => a.code.toLowerCase() === code.toLowerCase())) {
      this.toast.error(`Account code '${code}' already exists. Please use a unique code.`);
      return;
    }

    this.addSaving.set(true);
    this.store.createAccount({
      code,
      name,
      category,
      description: this.addForm.description.trim() || null
    }).subscribe({
      next: (created) => {
        this.toast.success(`${created.code} - ${created.name} added successfully.`);
        this.addSaving.set(false);
        this.showAddModal.set(false);
        this.addingCategory.set(null);
      },
      error: (err) => {
        this.addSaving.set(false);
        this.toast.error(err?.error?.message || 'Failed to add account.');
      }
    });
  }

  private suggestNextCode(category: AccountCategory): string {
    const numericCodes = this.store.getAccountsByCategory(category)
      .map(a => Number(a.code))
      .filter(code => Number.isInteger(code));
    if (numericCodes.length > 0) {
      let candidate = Math.max(...numericCodes) + 10;
      const usedCodes = new Set(this.store.accounts().map(a => a.code.toLowerCase()));
      while (usedCodes.has(String(candidate).toLowerCase())) candidate += 10;
      return String(candidate);
    }
    return '';
  }

  openEditModal(acc: LedgerAccount): void {
    this.editingId = acc.id;
    this.form = {
      code: acc.code,
      name: acc.name,
      description: acc.description || '',
      isActive: acc.isActive
    };
    this.showModal.set(true);
  }

  saveModal(): void {
    if (!this.editingId || !this.form.name.trim()) {
      this.toast.error('Account name is required.');
      return;
    }
    this.store.updateAccountMetadata(this.editingId, {
      name: this.form.name.trim(),
      description: this.form.description.trim() || null,
      isActive: this.form.isActive
    }).subscribe({
      next: () => {
        this.toast.success('Account metadata updated.');
        this.showModal.set(false);
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to update account.')
    });
  }

  openLedger(acc: LedgerAccount): void {
    this.store.getAccountLedger(acc.id).subscribe({
      next: (res) => this.activeLedger.set(res),
      error: () => this.toast.error('Failed to load account ledger.')
    });
  }
}
