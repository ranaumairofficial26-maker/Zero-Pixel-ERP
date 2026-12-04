using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

public interface IAccountingPostingService
{
    Task SeedChartOfAccountsAsync();

    // Chart of Accounts & Account Ledger
    Task<List<ChartOfAccountDto>> GetChartOfAccountsAsync(CancellationToken ct = default);
    Task<ChartOfAccountDto?> GetChartOfAccountByIdAsync(long id, CancellationToken ct = default);
    Task<ChartOfAccountDto> CreateChartOfAccountAsync(CreateChartOfAccountDto dto, CancellationToken ct = default);
    Task<ChartOfAccountDto> UpdateAccountMetadataAsync(long id, UpdateChartOfAccountDto dto, CancellationToken ct = default);
    Task<AccountLedgerResponseDto?> GetAccountLedgerAsync(long accountId, CancellationToken ct = default);

    // Journal (Manual + System-Generated)
    Task<List<JournalEntryDto>> GetJournalEntriesAsync(string? search = null, string? sourceModule = null, string? status = null, CancellationToken ct = default);
    Task<JournalEntryDto?> GetJournalEntryByIdAsync(long id, CancellationToken ct = default);
    Task<JournalEntryDto> CreateManualJournalAsync(CreateManualJournalDto dto, string? createdBy, CancellationToken ct = default);
    Task<JournalEntryDto> PostDraftJournalAsync(long id, string? postedBy, CancellationToken ct = default);
    Task<JournalEntryDto> ReverseJournalEntryAsync(long id, string reason, string? reversedBy, CancellationToken ct = default);

    // Automated Source Postings (Idempotent via unique PostingKey)
    Task<JournalEntryDto?> PostSalesInvoiceAsync(long invoiceId, string? postedBy = null, CancellationToken ct = default);
    Task<JournalEntryDto?> PostCustomerReceiptAsync(long receiptId, string? postedBy = null, CancellationToken ct = default);
    Task<JournalEntryDto?> ReverseCustomerReceiptAsync(long receiptId, string reason, string? reversedBy = null, CancellationToken ct = default);
    Task<JournalEntryDto?> PostSupplierBillAsync(long billId, string? postedBy = null, CancellationToken ct = default);
    Task<JournalEntryDto?> ReverseSupplierBillAsync(long billId, string reason, string? reversedBy = null, CancellationToken ct = default);
    Task<JournalEntryDto?> PostSupplierPaymentAsync(long paymentId, string? postedBy = null, CancellationToken ct = default);
    Task<JournalEntryDto?> ReverseSupplierPaymentAsync(long paymentId, string reason, string? reversedBy = null, CancellationToken ct = default);

    // Reconciliation & Dry-Run Backfill (Read-Only — never auto-backfills)
    Task<AccountingReconciliationReportDto> GetReconciliationReportAsync(CancellationToken ct = default);
    Task<BackfillDryRunReportDto> GetBackfillDryRunAsync(CancellationToken ct = default);
}
