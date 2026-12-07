using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;
using ZerpPixelsCRM.Api.Services;

namespace ZerpPixelsCRM.Api.Repositories.Implementations;

public class CustomerReceiptRepository : ICustomerReceiptRepository
{
    private readonly AppDbContext _context;

    public CustomerReceiptRepository(AppDbContext context)
    {
        _context = context;
    }

    public async Task<bool> IsSchemaReadyAsync(CancellationToken ct = default)
    {
        try
        {
            var conn = _context.Database.GetDbConnection();
            var wasClosed = conn.State != System.Data.ConnectionState.Open;
            if (wasClosed)
                await conn.OpenAsync(ct);

            try
            {
                await using var cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'customer_receipts')";
                var result = await cmd.ExecuteScalarAsync(ct);
                return result is true;
            }
            finally
            {
                if (wasClosed && conn.State == System.Data.ConnectionState.Open)
                    await conn.CloseAsync();
            }
        }
        catch
        {
            return false;
        }
    }

    public async Task<(List<CustomerReceipt> Items, int TotalCount)> GetReceiptsAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? status,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        var query = _context.CustomerReceipts
            .AsNoTracking()
            .Include(r => r.Customer)
            .Include(r => r.Allocations)
                .ThenInclude(a => a.Invoice)
            .AsQueryable();

        if (customerId.HasValue && customerId.Value > 0)
            query = query.Where(r => r.CustomerId == customerId.Value);

        if (fromDate.HasValue)
        {
            var fromUtc = DateTime.SpecifyKind(
                fromDate.Value.ToDateTime(TimeOnly.MinValue) - CustomerLedgerBuilder.BusinessUtcOffset,
                DateTimeKind.Utc);
            query = query.Where(r => r.ReceiptDate >= fromUtc);
        }

        if (toDate.HasValue)
        {
            var toExclusiveUtc = DateTime.SpecifyKind(
                toDate.Value.AddDays(1).ToDateTime(TimeOnly.MinValue) - CustomerLedgerBuilder.BusinessUtcOffset,
                DateTimeKind.Utc);
            query = query.Where(r => r.ReceiptDate < toExclusiveUtc);
        }

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var st = status.Trim().ToLower();
            query = query.Where(r => r.Status.ToLower() == st);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(r =>
                r.ReceiptNumber.ToLower().Contains(term) ||
                (r.PaymentReference != null && r.PaymentReference.ToLower().Contains(term)) ||
                (r.Customer != null && r.Customer.CompanyName.ToLower().Contains(term)) ||
                r.Allocations.Any(a => a.Invoice != null && a.Invoice.InvoiceNumber.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(r => r.ReceiptDate)
            .ThenByDescending(r => r.CreatedAt)
            .ThenByDescending(r => r.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public async Task<(decimal Total, decimal Cash, decimal Bank, int Count)> GetStatsAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? status,
        CancellationToken ct = default)
    {
        var query = _context.CustomerReceipts.AsNoTracking().AsQueryable();

        if (customerId.HasValue && customerId.Value > 0)
            query = query.Where(r => r.CustomerId == customerId.Value);

        if (fromDate.HasValue)
        {
            var fromUtc = DateTime.SpecifyKind(
                fromDate.Value.ToDateTime(TimeOnly.MinValue) - CustomerLedgerBuilder.BusinessUtcOffset,
                DateTimeKind.Utc);
            query = query.Where(r => r.ReceiptDate >= fromUtc);
        }

        if (toDate.HasValue)
        {
            var toExclusiveUtc = DateTime.SpecifyKind(
                toDate.Value.AddDays(1).ToDateTime(TimeOnly.MinValue) - CustomerLedgerBuilder.BusinessUtcOffset,
                DateTimeKind.Utc);
            query = query.Where(r => r.ReceiptDate < toExclusiveUtc);
        }

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var st = status.Trim().ToLower();
            query = query.Where(r => r.Status.ToLower() == st);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(r =>
                r.ReceiptNumber.ToLower().Contains(term) ||
                (r.PaymentReference != null && r.PaymentReference.ToLower().Contains(term)) ||
                (r.Customer != null && r.Customer.CompanyName.ToLower().Contains(term)) ||
                r.Allocations.Any(a => a.Invoice != null && a.Invoice.InvoiceNumber.ToLower().Contains(term)));
        }

        var rows = await query
            .Select(r => new { r.PaymentMethod, r.Amount })
            .ToListAsync(ct);

        var total = Math.Round(rows.Sum(r => r.Amount), 2);
        var cash = Math.Round(rows.Where(r => r.PaymentMethod.StartsWith("Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.Amount), 2);
        var bank = Math.Round(rows.Where(r => !r.PaymentMethod.StartsWith("Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.Amount), 2);

        return (total, cash, bank, rows.Count);
    }

    public async Task<List<OutstandingInvoiceDto>> GetOutstandingInvoicesAsync(long customerId, CancellationToken ct = default)
    {
        var invoices = await _context.Invoices
            .AsNoTracking()
            .Where(i => i.CustomerId == customerId && (i.Balance + (i.PreviousBalance ?? 0m)) > 0)
            .OrderBy(i => i.InvoiceDate)
            .ThenBy(i => i.Id)
            .Select(i => new
            {
                i.Id,
                i.InvoiceNumber,
                i.InvoiceDate,
                i.Balance,
                i.PreviousBalance,
                i.Advance,
                i.AdjustmentType
            })
            .ToListAsync(ct);

        if (invoices.Count == 0) return new List<OutstandingInvoiceDto>();

        var invIds = invoices.Select(i => i.Id).ToList();
        var allocatedByInvoice = await _context.CustomerReceiptAllocations
            .AsNoTracking()
            .Where(a => invIds.Contains(a.InvoiceId) && a.Receipt != null && a.Receipt.Status == "Recorded")
            .GroupBy(a => a.InvoiceId)
            .Select(g => new { InvoiceId = g.Key, Allocated = g.Sum(x => x.AllocatedAmount) })
            .ToDictionaryAsync(x => x.InvoiceId, x => x.Allocated, ct);

        var result = new List<OutstandingInvoiceDto>();
        foreach (var inv in invoices)
        {
            var isAdv = string.IsNullOrWhiteSpace(inv.AdjustmentType) ||
                        inv.AdjustmentType.Equals("advance", StringComparison.OrdinalIgnoreCase);
            var invoiceAdvance = isAdv ? Math.Round(inv.Advance, 2) : 0m;
            var receiptPaid = Math.Round(allocatedByInvoice.GetValueOrDefault(inv.Id, 0m), 2);
            var effectiveBalance = Math.Round(inv.Balance + (inv.PreviousBalance ?? 0m), 2);
            var remaining = Math.Round(effectiveBalance - receiptPaid, 2);

            if (remaining <= 0) continue;

            result.Add(new OutstandingInvoiceDto
            {
                InvoiceId = inv.Id,
                InvoiceNumber = inv.InvoiceNumber,
                InvoiceDate = inv.InvoiceDate,
                DueDate = null,
                InvoiceAmount = Math.Round(effectiveBalance + invoiceAdvance, 2),
                PreviouslyReceived = Math.Round(invoiceAdvance + receiptPaid, 2),
                OutstandingBalance = remaining
            });
        }

        return result;
    }

    public async Task<CustomerReceipt?> GetByIdWithDetailsAsync(long id, CancellationToken ct = default)
    {
        return await _context.CustomerReceipts
            .AsNoTracking()
            .Include(r => r.Customer)
            .Include(r => r.Reversal)
            .Include(r => r.Allocations)
                .ThenInclude(a => a.Invoice)
            .FirstOrDefaultAsync(r => r.Id == id, ct);
    }

    public async Task<CustomerReceipt> CreateReceiptAtomicAsync(
        CreateReceiptRequestDto request,
        string? createdBy,
        CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(request.IdempotencyKey))
        {
            var existing = await _context.CustomerReceipts
                .AsNoTracking()
                .Include(r => r.Customer)
                .Include(r => r.Allocations).ThenInclude(a => a.Invoice)
                .FirstOrDefaultAsync(r => r.IdempotencyKey == request.IdempotencyKey.Trim(), ct);
            if (existing != null) return existing;
        }

        await using var tx = await _context.Database.BeginTransactionAsync(ct);
        try
        {
            var customerExists = await _context.Clients
                .AsNoTracking()
                .AnyAsync(c => c.ClientId == request.CustomerId && c.DeletedAt == null, ct);

            if (!customerExists)
                throw new ArgumentException($"Customer with ID {request.CustomerId} does not exist.");

            var sortedIds = request.Allocations.Select(a => a.InvoiceId).Distinct().OrderBy(id => id).ToList();

            // Lock selected invoice rows in deterministic order to prevent concurrent over-allocation & deadlocks.
            var lockedInvoices = await _context.Invoices
                .FromSqlInterpolated($"SELECT * FROM invoices WHERE id = ANY({sortedIds.ToArray()}) ORDER BY id FOR UPDATE")
                .ToListAsync(ct);

            if (lockedInvoices.Count != sortedIds.Count)
                throw new ArgumentException("One or more selected invoices do not exist.");

            if (lockedInvoices.Any(i => i.CustomerId != request.CustomerId))
                throw new ArgumentException("All allocated invoices must belong to the selected customer.");

            var existingAllocations = await _context.CustomerReceiptAllocations
                .Where(a => sortedIds.Contains(a.InvoiceId) && a.Receipt != null && a.Receipt.Status == "Recorded")
                .GroupBy(a => a.InvoiceId)
                .Select(g => new { InvoiceId = g.Key, Allocated = g.Sum(x => x.AllocatedAmount) })
                .ToDictionaryAsync(x => x.InvoiceId, x => x.Allocated, ct);

            var invoiceMap = lockedInvoices.ToDictionary(i => i.Id);
            var allocations = new List<CustomerReceiptAllocation>();

            foreach (var allocReq in request.Allocations)
            {
                var inv = invoiceMap[allocReq.InvoiceId];
                var alreadyAllocated = Math.Round(existingAllocations.GetValueOrDefault(inv.Id, 0m), 2);
                var outstandingBefore = Math.Round(inv.Balance + (inv.PreviousBalance ?? 0m) - alreadyAllocated, 2);

                if (outstandingBefore <= 0)
                    throw new InvalidOperationException($"Invoice {inv.InvoiceNumber} is already fully settled.");

                var amt = Math.Round(allocReq.AllocatedAmount, 2);
                if (amt > outstandingBefore)
                    throw new InvalidOperationException(
                        $"Allocated amount (PKR {amt:N2}) for invoice {inv.InvoiceNumber} exceeds its current outstanding balance (PKR {outstandingBefore:N2}). Please refresh.");

                allocations.Add(new CustomerReceiptAllocation
                {
                    InvoiceId = inv.Id,
                    AllocatedAmount = amt,
                    IncomeTaxAmount = Math.Round(allocReq.IncomeTaxAmount, 2),
                    SalesTaxAmount = Math.Round(allocReq.SalesTaxAmount, 2),
                    OutstandingBefore = outstandingBefore,
                    OutstandingAfter = Math.Round(outstandingBefore - amt, 2)
                });
            }

            // Concurrency-safe unique receipt number generation across all workspaces inside the transaction
            var maxId = await _context.CustomerReceipts.IgnoreQueryFilters().MaxAsync(r => (long?)r.Id, ct) ?? 0L;
            var receiptNumber = $"REC-{(maxId + 1):D6}";
            while (await _context.CustomerReceipts.IgnoreQueryFilters().AnyAsync(r => r.ReceiptNumber == receiptNumber, ct))
            {
                maxId++;
                receiptNumber = $"REC-{(maxId + 1):D6}";
            }

            var now = DateTime.UtcNow;
            var receiptDate = request.ReceiptDate == default
                ? now
                : (request.ReceiptDate.Kind == DateTimeKind.Utc ? request.ReceiptDate : DateTime.SpecifyKind(request.ReceiptDate, DateTimeKind.Utc));

            var receipt = new CustomerReceipt
            {
                ReceiptNumber = receiptNumber,
                CustomerId = request.CustomerId,
                ReceiptDate = receiptDate,
                PaymentMethod = request.PaymentMethod.Trim(),
                ReceivingAccountId = request.ReceivingAccountId,
                PaymentReference = string.IsNullOrWhiteSpace(request.PaymentReference) ? null : request.PaymentReference.Trim(),
                Amount = Math.Round(request.Amount, 2),
                Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim(),
                Status = "Recorded",
                AccountingIntegrationStatus = "Pending",
                IdempotencyKey = string.IsNullOrWhiteSpace(request.IdempotencyKey) ? null : request.IdempotencyKey.Trim(),
                CreatedBy = string.IsNullOrWhiteSpace(createdBy) ? "Admin" : createdBy.Trim(),
                CreatedAt = now,
                UpdatedAt = now,
                Allocations = allocations
            };

            _context.CustomerReceipts.Add(receipt);
            await _context.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            return (await GetByIdWithDetailsAsync(receipt.Id, ct))!;
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    public async Task<CustomerReceipt?> ReverseReceiptAtomicAsync(
        long id,
        string reason,
        string? reversedBy,
        CancellationToken ct = default)
    {
        await using var tx = await _context.Database.BeginTransactionAsync(ct);
        try
        {
            var locked = await _context.CustomerReceipts
                .FromSqlInterpolated($"SELECT * FROM customer_receipts WHERE id = {id} FOR UPDATE")
                .FirstOrDefaultAsync(ct);

            if (locked == null) return null;

            if (locked.Status.Equals("Reversed", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("This receipt has already been reversed.");

            var now = DateTime.UtcNow;
            locked.Status = "Reversed";
            locked.UpdatedAt = now;

            var reversal = new CustomerReceiptReversal
            {
                OriginalReceiptId = locked.Id,
                ReversalReference = $"REV-{locked.ReceiptNumber}",
                ReversalDate = now,
                ReversalReason = reason.Trim(),
                ReversedBy = string.IsNullOrWhiteSpace(reversedBy) ? "Admin" : reversedBy.Trim(),
                CreatedAt = now
            };

            _context.CustomerReceiptReversals.Add(reversal);
            await _context.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            return await GetByIdWithDetailsAsync(locked.Id, ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }

    public async Task<bool> DeleteReversedReceiptAsync(long id, string? deletedBy = null, CancellationToken ct = default)
    {
        await using var tx = await _context.Database.BeginTransactionAsync(ct);
        try
        {
            var locked = await _context.CustomerReceipts
                .FromSqlInterpolated($"SELECT * FROM customer_receipts WHERE id = {id} FOR UPDATE")
                .FirstOrDefaultAsync(ct);

            if (locked == null) return false;

            if (!locked.Status.Equals("Reversed", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Only a reversed receipt can be deleted. Please reverse the receipt first.");

            // Keep a backup copy before removing the receipt.
            var details = await GetByIdWithDetailsAsync(id, ct);
            if (details != null)
            {
                _context.DeletedReceipts.Add(ReceiptSnapshot.FromReceipt(details, deletedBy));
                await _context.SaveChangesAsync(ct);
            }

            await _context.Database.ExecuteSqlInterpolatedAsync(
                $"DELETE FROM customer_receipt_allocations WHERE receipt_id = {id}", ct);
            await _context.Database.ExecuteSqlInterpolatedAsync(
                $"DELETE FROM customer_receipt_reversals WHERE original_receipt_id = {id}", ct);
            await _context.Database.ExecuteSqlInterpolatedAsync(
                $"DELETE FROM customer_receipts WHERE id = {id}", ct);

            await tx.CommitAsync(ct);
            return true;
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }
    }
}
