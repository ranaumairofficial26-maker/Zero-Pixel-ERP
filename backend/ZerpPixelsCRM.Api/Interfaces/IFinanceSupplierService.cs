using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

public interface IFinanceSupplierService
{
    Task<decimal> GetTotalPayablesAsync(CancellationToken ct = default);

    Task<FinanceSupplierSummaryDto> GetSummaryAsync(DateOnly? fromDate, DateOnly? toDate, CancellationToken ct = default);

    Task<List<string>> GetServiceCategoriesAsync(CancellationToken ct = default);

    Task<FinanceSupplierListResponse> GetSuppliersAsync(
        string? search,
        string? supplierStatus,
        string? financialStatus,
        string? serviceCategory,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? sortBy,
        bool isAscending,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<FinanceSupplierProfileDto?> GetProfileAsync(long supplierId, CancellationToken ct = default);

    Task<SupplierLedgerStatementDto?> GetLedgerAsync(
        long supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? transactionType,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<SupplierPurchaseHistoryResponse?> GetPurchaseBillsAsync(long supplierId, int page, int pageSize, CancellationToken ct = default);

    Task<SupplierPaymentHistoryResponse?> GetPaymentsAsync(long supplierId, int page, int pageSize, CancellationToken ct = default);

    Task<SupplierFullStatementDto?> GetFullStatementAsync(
        long supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? transactionType,
        CancellationToken ct = default);
}
