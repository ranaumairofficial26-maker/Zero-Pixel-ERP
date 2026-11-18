using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

/// <summary>Read-only customer financial queries over the existing Customer Master and Invoices.</summary>
public interface IFinanceCustomerService
{
    Task<FinanceCustomerListResponse> GetCustomersAsync(
        string? search, string? status, string? financialStatus, int page, int pageSize, CancellationToken ct = default);

    Task<FinanceCustomerSummaryDto> GetSummaryAsync(CancellationToken ct = default);

    Task<FinanceCustomerProfileDto?> GetProfileAsync(long customerId, CancellationToken ct = default);

    Task<FinanceCustomerLedgerDto?> GetLedgerAsync(
        long customerId, DateOnly? from, DateOnly? to, int page, int pageSize, CancellationToken ct = default);

    Task<FinanceCustomerInvoicesResponse?> GetInvoicesAsync(long customerId, int page, int pageSize, CancellationToken ct = default);

    Task<FinanceCustomerReceiptsResponse?> GetReceiptsAsync(long customerId, CancellationToken ct = default);

    /// <summary>Full (unpaged) statement for PDF output, built from the same ledger source as the screen.</summary>
    Task<FinanceCustomerStatementDto?> GetStatementAsync(long customerId, DateOnly? from, DateOnly? to, CancellationToken ct = default);

    /// <summary>
    /// Authoritative total receivables (sum of stored invoice balances). Used by both the Customers
    /// summary and the Finance Dashboard so the two can never use different formulas.
    /// </summary>
    Task<decimal> GetTotalReceivablesAsync(CancellationToken ct = default);
}
