import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type AccountCategory = 'ASSETS' | 'LIABILITIES' | 'EQUITY' | 'INCOME' | 'EXPENSES';

export interface LedgerAccount {
  id: number;
  code: string;
  name: string;
  category: AccountCategory;
  normalBalance: 'Debit' | 'Credit' | string;
  isContra: boolean;
  isControl: boolean;
  description?: string | null;
  isActive: boolean;
  totalDebit: number;
  totalCredit: number;
  balance: number;
  hasPostedActivity: boolean;
}

export interface AccountLedgerLine {
  journalEntryId: number;
  journalReference: string;
  postingDate: string;
  sourceModule: string;
  sourceDocumentReference?: string | null;
  description?: string | null;
  debit: number;
  credit: number;
  runningBalance: number;
  status: string;
}

export interface AccountLedgerResponse {
  account: LedgerAccount;
  lines: AccountLedgerLine[];
}

export interface CreateLedgerAccountPayload {
  code: string;
  name: string;
  category: AccountCategory;
  description?: string | null;
}

export interface JournalEntryLine {
  id: number;
  accountId: number;
  accountCode: string;
  accountName: string;
  category: AccountCategory | string;
  description?: string | null;
  debit: number;
  credit: number;
}

export interface JournalEntry {
  id: number;
  journalReference: string;
  postingDate: string;
  transactionDate: string;
  description: string;
  status: 'Draft' | 'Posted' | 'Reversed' | string;
  sourceModule: string;
  sourceEntityType?: string | null;
  sourceEntityId?: number | null;
  sourceDocumentReference?: string | null;
  postingEventType?: string | null;
  reversedEntryId?: number | null;
  reversalReason?: string | null;
  totalDebit: number;
  totalCredit: number;
  difference: number;
  createdBy?: string | null;
  createdAt: string;
  postedBy?: string | null;
  postedAt?: string | null;
  lines: JournalEntryLine[];
}

export interface CreateManualJournalPayload {
  transactionDate: string;
  reference?: string;
  description: string;
  postImmediately: boolean;
  allowControlAdjustment: boolean;
  lines: Array<{
    accountId: number;
    description?: string;
    debit: number;
    credit: number;
  }>;
}

export interface SubledgerReconciliationItem {
  controlAccountCode: string;
  controlAccountName: string;
  journalDerivedBalance: number;
  subledgerBalance?: number | null;
  difference?: number | null;
  status: 'Reconciled' | 'Discrepancy' | 'PendingIntegration' | string;
  notes: string;
}

export interface AccountingReconciliationReport {
  generatedAt: string;
  postedJournalCount: number;
  draftJournalCount: number;
  totalPostedDebits: number;
  totalPostedCredits: number;
  isTrialBalanceBalanced: boolean;
  subledgers: SubledgerReconciliationItem[];
  controlGaps: string[];
}

export interface BackfillDryRunItem {
  sourceModule: string;
  sourceEntityType: string;
  sourceEntityId: number;
  sourceDocumentReference: string;
  transactionDate: string;
  postingEventType: string;
  debitAccount: string;
  creditAccount: string;
  amount: number;
  alreadyPosted: boolean;
  eligibility: string;
}

export interface BackfillDryRunReport {
  generatedAt: string;
  eligibleUnpostedCount: number;
  alreadyPostedCount: number;
  totalProposedDebitCredit: number;
  items: BackfillDryRunItem[];
}

export const ACCOUNT_CATEGORIES: AccountCategory[] = [
  'ASSETS',
  'LIABILITIES',
  'EQUITY',
  'INCOME',
  'EXPENSES'
];

@Injectable({
  providedIn: 'root'
})
export class FinanceAccountingStoreService {
  private http = inject(HttpClient);

  accounts = signal<LedgerAccount[]>([]);
  entries = signal<JournalEntry[]>([]);
  reconciliation = signal<AccountingReconciliationReport | null>(null);
  syncing = signal<boolean>(false);
  lastSyncedAt = signal<string | null>(null);

  reset(): void {
    this.accounts.set([]);
    this.entries.set([]);
    this.reconciliation.set(null);
    this.syncing.set(false);
    this.lastSyncedAt.set(null);
  }

  private get baseUrl(): string {
    const base = (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
      ? 'http://localhost:5282/api'
      : (environment.apiUrl || 'http://localhost:5282/api');
    return `${base}/finance/accounting`;
  }

  syncFromBackend(): void {
    this.loadAccounts();

    this.http.get<JournalEntry[]>(`${this.baseUrl}/journal`).subscribe({
      next: (list) => this.entries.set(list || []),
      error: () => {}
    });

    this.http.get<AccountingReconciliationReport>(`${this.baseUrl}/reconciliation`).subscribe({
      next: (rep) => this.reconciliation.set(rep),
      error: () => {}
    });
  }

  loadAccounts(): void {
    this.syncing.set(true);
    this.http.get<LedgerAccount[]>(`${this.baseUrl}/chart-of-accounts`).subscribe({
      next: (list) => {
        this.accounts.set(list || []);
        this.lastSyncedAt.set(new Date().toISOString());
        this.syncing.set(false);
      },
      error: () => {
        this.syncing.set(false);
      }
    });
  }

  getAccountsByCategory(category: AccountCategory): LedgerAccount[] {
    return this.accounts()
      .filter(a => a.category === category)
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  updateAccountMetadata(id: number, payload: { name: string; description?: string | null; isActive: boolean }): Observable<LedgerAccount> {
    return this.http.put<LedgerAccount>(`${this.baseUrl}/chart-of-accounts/${id}`, payload).pipe(
      tap(updated => {
        this.accounts.set(this.accounts().map(a => (a.id === id ? updated : a)));
      })
    );
  }

  createAccount(payload: CreateLedgerAccountPayload): Observable<LedgerAccount> {
    return this.http.post<LedgerAccount>(`${this.baseUrl}/chart-of-accounts`, payload).pipe(
      tap(created => {
        this.accounts.set([...this.accounts(), created]);
      })
    );
  }

  getAccountLedger(accountId: number): Observable<AccountLedgerResponse> {
    return this.http.get<AccountLedgerResponse>(`${this.baseUrl}/chart-of-accounts/${accountId}/ledger`);
  }

  createManualJournal(payload: CreateManualJournalPayload): Observable<JournalEntry> {
    return this.http.post<JournalEntry>(`${this.baseUrl}/journal`, payload).pipe(
      tap(() => this.syncFromBackend())
    );
  }

  postDraftJournal(id: number): Observable<JournalEntry> {
    return this.http.post<JournalEntry>(`${this.baseUrl}/journal/${id}/post`, {}).pipe(
      tap(() => this.syncFromBackend())
    );
  }

  reverseJournal(id: number, reason: string): Observable<JournalEntry> {
    return this.http.post<JournalEntry>(`${this.baseUrl}/journal/${id}/reverse`, { reason }).pipe(
      tap(() => this.syncFromBackend())
    );
  }

  getBackfillDryRun(): Observable<BackfillDryRunReport> {
    return this.http.get<BackfillDryRunReport>(`${this.baseUrl}/backfill-dry-run`);
  }
}
