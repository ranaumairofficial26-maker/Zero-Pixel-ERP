using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

public interface IFinancePaymentService
{
    Task<FinancePaymentSummaryDto> GetSummaryAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentMethod,
        string? status,
        string? payingAccount,
        CancellationToken ct = default);

    Task<FinancePaymentListResponse> GetPaymentsAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentMethod,
        string? status,
        string? payingAccount,
        string? sortBy,
        bool isAscending,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<List<FinancePaymentListItemDto>> GetPaymentsForExportAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentMethod,
        string? status,
        string? payingAccount,
        CancellationToken ct = default);

    Task<FinancePaymentDetailDto?> GetByIdAsync(long id, CancellationToken ct = default);

    Task<SupplierPaymentFormContextDto?> GetSupplierOutstandingBillsAsync(long supplierId, CancellationToken ct = default);

    Task<List<string>> GetPayingAccountsAsync(CancellationToken ct = default);
}
