using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

public interface IFinancePurchaseBillService
{
    Task<FinancePurchaseBillSummaryDto> GetSummaryAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? documentStatus,
        string? paymentStatus,
        string? overdueFilter,
        CancellationToken ct = default);

    Task<FinancePurchaseBillListResponse> GetBillsAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? documentStatus,
        string? paymentStatus,
        string? overdueFilter,
        string? sortBy,
        bool isAscending,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<List<FinancePurchaseBillListItemDto>> GetBillsForExportAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? documentStatus,
        string? paymentStatus,
        string? overdueFilter,
        CancellationToken ct = default);

    Task<FinancePurchaseBillDetailDto?> GetByIdAsync(long id, CancellationToken ct = default);
}
