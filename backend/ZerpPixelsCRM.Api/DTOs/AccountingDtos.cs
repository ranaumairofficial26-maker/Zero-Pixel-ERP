namespace ZerpPixelsCRM.Api.DTOs;

public class ChartOfAccountDto
{
    public long Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string NormalBalance { get; set; } = "Debit";
    public bool IsContra { get; set; }
    public bool IsControl { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; }
    public decimal TotalDebit { get; set; }
    public decimal TotalCredit { get; set; }
    public decimal Balance { get; set; }
    public bool HasPostedActivity { get; set; }
}

public class UpdateChartOfAccountDto
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
}

public class CreateChartOfAccountDto
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string? Description { get; set; }
}

public class AccountDetails
{
    public long AccountId { get; set; }
    public long AccountType { get; set; }

    public long Source {  get; set; }
}

public class AccountLedgerLineDto
{
    public long JournalEntryId { get; set; }
    public string JournalReference { get; set; } = string.Empty;
    public DateTime PostingDate { get; set; }
    public string SourceModule { get; set; } = string.Empty;
    public string? SourceDocumentReference { get; set; }
    public string? Description { get; set; }
    public decimal Debit { get; set; }
    public decimal Credit { get; set; }
    public decimal RunningBalance { get; set; }
    public string Status { get; set; } = string.Empty;
}

public class AccountLedgerResponseDto
{
    public ChartOfAccountDto Account { get; set; } = new();
    public List<AccountLedgerLineDto> Lines { get; set; } = new();
}

public class JournalLineDto
{
    public long Id { get; set; }
    public long AccountId { get; set; }
    public string AccountCode { get; set; } = string.Empty;
    public string AccountName { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal Debit { get; set; }
    public decimal Credit { get; set; }
}

public class JournalEntryDto
{
    public long Id { get; set; }
    public string JournalReference { get; set; } = string.Empty;
    public DateTime PostingDate { get; set; }
    public DateTime TransactionDate { get; set; }
    public string Description { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string SourceModule { get; set; } = string.Empty;
    public string? SourceEntityType { get; set; }
    public long? SourceEntityId { get; set; }
    public string? SourceDocumentReference { get; set; }
    public string? PostingEventType { get; set; }
    public long? ReversedEntryId { get; set; }
    public string? ReversalReason { get; set; }
    public decimal TotalDebit { get; set; }
    public decimal TotalCredit { get; set; }
    public decimal Difference => Math.Round(TotalDebit - TotalCredit, 2);
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
    public string? PostedBy { get; set; }
    public DateTime? PostedAt { get; set; }
    public List<JournalLineDto> Lines { get; set; } = new();
}

public class CreateManualJournalLineDto
{
    public long AccountId { get; set; }
    public string? Description { get; set; }
    public decimal Debit { get; set; }
    public decimal Credit { get; set; }
}

public class CreateManualJournalDto
{
    public DateTime TransactionDate { get; set; }
    public string? Reference { get; set; }
    public string Description { get; set; } = string.Empty;
    public bool PostImmediately { get; set; } = true;
    public bool AllowControlAdjustment { get; set; } = false;
    public List<CreateManualJournalLineDto> Lines { get; set; } = new();
}

public class ReverseJournalRequestDto
{
    public string Reason { get; set; } = string.Empty;
}

public class SubledgerReconciliationItemDto
{
    public string ControlAccountCode { get; set; } = string.Empty;
    public string ControlAccountName { get; set; } = string.Empty;
    public decimal JournalDerivedBalance { get; set; }
    public decimal? SubledgerBalance { get; set; }
    public decimal? Difference { get; set; }
    public string Status { get; set; } = string.Empty; // Reconciled | Discrepancy | PendingIntegration
    public string Notes { get; set; } = string.Empty;
}

public class AccountingReconciliationReportDto
{
    public DateTime GeneratedAt { get; set; }
    public int PostedJournalCount { get; set; }
    public int DraftJournalCount { get; set; }
    public decimal TotalPostedDebits { get; set; }
    public decimal TotalPostedCredits { get; set; }
    public bool IsTrialBalanceBalanced { get; set; }
    public List<SubledgerReconciliationItemDto> Subledgers { get; set; } = new();
    public List<string> ControlGaps { get; set; } = new();
}

public class BackfillDryRunItemDto
{
    public string SourceModule { get; set; } = string.Empty;
    public string SourceEntityType { get; set; } = string.Empty;
    public long SourceEntityId { get; set; }
    public string SourceDocumentReference { get; set; } = string.Empty;
    public DateTime TransactionDate { get; set; }
    public string PostingEventType { get; set; } = string.Empty;
    public string DebitAccount { get; set; } = string.Empty;
    public string CreditAccount { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public bool AlreadyPosted { get; set; }
    public string Eligibility { get; set; } = string.Empty;
}

public class BackfillDryRunReportDto
{
    public DateTime GeneratedAt { get; set; }
    public int EligibleUnpostedCount { get; set; }
    public int AlreadyPostedCount { get; set; }
    public decimal TotalProposedDebitCredit { get; set; }
    public List<BackfillDryRunItemDto> Items { get; set; } = new();
}
