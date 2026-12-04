using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

public interface ICustomerReceiptService
{
    Task<FinanceReceiptsListResponse> GetReceiptsAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? status,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<ReceiptSummaryDto> GetSummaryAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? status,
        CancellationToken ct = default);

    Task<List<OutstandingInvoiceDto>> GetOutstandingInvoicesAsync(long customerId, CancellationToken ct = default);

    Task<ReceiptDetailDto?> GetReceiptByIdAsync(long id, CancellationToken ct = default);

    Task<ReceiptDetailDto> CreateReceiptAsync(CreateReceiptRequestDto request, string? createdBy, CancellationToken ct = default);

    Task<ReceiptDetailDto?> ReverseReceiptAsync(long id, ReverseReceiptRequestDto request, string? reversedBy, CancellationToken ct = default);

    Task<bool> DeleteReversedReceiptAsync(long id, string? deletedBy = null, CancellationToken ct = default);
}
