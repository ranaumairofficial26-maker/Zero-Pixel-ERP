using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

/// <summary>Read-only financial queries over the authoritative existing Invoices module.</summary>
public interface IFinanceSalesInvoiceService
{
    Task<FinanceSalesInvoiceListResponse> GetInvoicesAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentStatus,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<FinanceSalesInvoiceSummaryDto> GetSummaryAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentStatus,
        CancellationToken ct = default);

    Task<FinanceSalesInvoiceDetailDto?> GetByIdAsync(long id, CancellationToken ct = default);
}
