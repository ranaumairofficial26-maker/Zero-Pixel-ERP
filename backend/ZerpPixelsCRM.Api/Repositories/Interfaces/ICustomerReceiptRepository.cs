using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;

namespace ZerpPixelsCRM.Api.Repositories.Interfaces;

public interface ICustomerReceiptRepository
{
    Task<bool> IsSchemaReadyAsync(CancellationToken ct = default);

    Task<(List<CustomerReceipt> Items, int TotalCount)> GetReceiptsAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? status,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<(decimal Total, decimal Cash, decimal Bank, int Count)> GetStatsAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? status,
        CancellationToken ct = default);

    Task<List<OutstandingInvoiceDto>> GetOutstandingInvoicesAsync(long customerId, CancellationToken ct = default);

    Task<CustomerReceipt?> GetByIdWithDetailsAsync(long id, CancellationToken ct = default);

    Task<CustomerReceipt> CreateReceiptAtomicAsync(CreateReceiptRequestDto request, string? createdBy, CancellationToken ct = default);

    Task<CustomerReceipt?> ReverseReceiptAtomicAsync(long id, string reason, string? reversedBy, CancellationToken ct = default);

    /// <summary>Permanently deletes a Reversed receipt with its allocations and reversal record. Returns false if not found.</summary>
    Task<bool> DeleteReversedReceiptAsync(long id, string? deletedBy = null, CancellationToken ct = default);
}
