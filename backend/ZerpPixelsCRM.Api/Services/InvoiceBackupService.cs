using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;

namespace ZerpPixelsCRM.Api.Services;

public class DeletedInvoiceListItem
{
    public long Id { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public DateTime InvoiceDate { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public decimal Total { get; set; }
    public decimal Balance { get; set; }
    public string? DeletedBy { get; set; }
    public DateTime DeletedAt { get; set; }
}

public class InvoiceBackupService
{
    private readonly AppDbContext _context;

    public InvoiceBackupService(AppDbContext context)
    {
        _context = context;
    }

    public async Task<List<DeletedInvoiceListItem>> GetAllAsync(string? search, CancellationToken ct = default)
    {
        var query = _context.DeletedInvoices.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(d => d.InvoiceNumber.ToLower().Contains(term) || d.CustomerName.ToLower().Contains(term));
        }

        return await query
            .OrderByDescending(d => d.DeletedAt)
            .Select(d => new DeletedInvoiceListItem
            {
                Id = d.Id,
                InvoiceNumber = d.InvoiceNumber,
                InvoiceDate = d.InvoiceDate,
                CustomerName = d.CustomerName,
                Total = d.Total,
                Balance = d.Balance,
                DeletedBy = d.DeletedBy,
                DeletedAt = d.DeletedAt
            })
            .ToListAsync(ct);
    }

    /// <summary>Re-creates the invoice from its backup and removes the backup entry.</summary>
    public async Task<string?> RestoreAsync(long id, CancellationToken ct = default)
    {
        var backup = await _context.DeletedInvoices.FirstOrDefaultAsync(d => d.Id == id, ct);
        if (backup == null) return null;

        var snapshot = InvoiceSnapshot.Parse(backup.SnapshotJson)
            ?? throw new InvalidOperationException("Backup data is corrupted and cannot be restored.");

        if (await _context.Invoices.IgnoreQueryFilters().AnyAsync(i => i.InvoiceNumber == backup.InvoiceNumber, ct))
            throw new InvalidOperationException($"Invoice number {backup.InvoiceNumber} already exists, so this backup cannot be restored.");

        var invoice = snapshot.Invoice;
        invoice.Id = 0;
        invoice.Customer = null;
        invoice.Items = snapshot.Items.Select(i => new InvoiceItem
        {
            SerialNumber = i.SerialNumber,
            GrNumber = i.GrNumber,
            Description = i.Description,
            Quantity = i.Quantity,
            Rate = i.Rate,
            Amount = i.Amount,
            CreatedAt = i.CreatedAt
        }).ToList();

        await using var tx = await _context.Database.BeginTransactionAsync(ct);
        try
        {
            _context.Invoices.Add(invoice);
            _context.DeletedInvoices.Remove(backup);
            await _context.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return invoice.InvoiceNumber;
        }
        catch (DbUpdateException)
        {
            await tx.RollbackAsync(ct);
            throw new InvalidOperationException("Invoice could not be restored. Its customer may no longer exist.");
        }
    }

    public async Task<bool> PermanentDeleteAsync(long id, CancellationToken ct = default)
    {
        var backup = await _context.DeletedInvoices.FirstOrDefaultAsync(d => d.Id == id, ct);
        if (backup == null) return false;

        _context.DeletedInvoices.Remove(backup);
        await _context.SaveChangesAsync(ct);
        return true;
    }

    public async Task<List<DeletedReceiptListItem>> GetReceiptsAsync(string? search, CancellationToken ct = default)
    {
        var query = _context.DeletedReceipts.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(d => d.ReceiptNumber.ToLower().Contains(term)
                || d.CustomerName.ToLower().Contains(term)
                || (d.InvoiceNumbers != null && d.InvoiceNumbers.ToLower().Contains(term)));
        }

        return await query
            .OrderByDescending(d => d.DeletedAt)
            .Select(d => new DeletedReceiptListItem
            {
                Id = d.Id,
                ReceiptNumber = d.ReceiptNumber,
                ReceiptDate = d.ReceiptDate,
                CustomerName = d.CustomerName,
                InvoiceNumbers = d.InvoiceNumbers,
                Amount = d.Amount,
                DeletedBy = d.DeletedBy,
                DeletedAt = d.DeletedAt
            })
            .ToListAsync(ct);
    }

    public async Task<string?> RestoreReceiptAsync(long id, CancellationToken ct = default)
    {
        var backup = await _context.DeletedReceipts.FirstOrDefaultAsync(d => d.Id == id, ct);
        if (backup == null) return null;

        var snap = ReceiptSnapshot.Parse(backup.SnapshotJson)
            ?? throw new InvalidOperationException("Backup data is corrupted and cannot be restored.");

        if (await _context.CustomerReceipts.IgnoreQueryFilters().AnyAsync(r => r.ReceiptNumber == backup.ReceiptNumber, ct))
            throw new InvalidOperationException($"Receipt number {backup.ReceiptNumber} already exists, so this backup cannot be restored.");

        var receipt = new CustomerReceipt
        {
            ReceiptNumber = snap.ReceiptNumber,
            CustomerId = snap.CustomerId,
            ReceiptDate = snap.ReceiptDate,
            PaymentMethod = snap.PaymentMethod,
            ReceivingAccountId = snap.ReceivingAccountId,
            PaymentReference = snap.PaymentReference,
            Amount = snap.Amount,
            Remarks = snap.Remarks,
            Status = snap.Status,
            AccountingIntegrationStatus = snap.AccountingIntegrationStatus,
            CreatedBy = snap.CreatedBy,
            CreatedAt = snap.CreatedAt,
            UpdatedAt = DateTime.UtcNow
        };

        foreach (var a in snap.Allocations)
        {
            var invoiceId = await _context.Invoices
                .Where(i => i.InvoiceNumber == a.InvoiceNumber)
                .Select(i => (long?)i.Id)
                .FirstOrDefaultAsync(ct);

            if (invoiceId == null)
                throw new InvalidOperationException(
                    $"Invoice {a.InvoiceNumber} linked to this receipt no longer exists. Restore that invoice first, then restore this receipt.");

            receipt.Allocations.Add(new CustomerReceiptAllocation
            {
                InvoiceId = invoiceId.Value,
                AllocatedAmount = a.AllocatedAmount,
                OutstandingBefore = a.OutstandingBefore,
                OutstandingAfter = a.OutstandingAfter
            });
        }

        if (snap.Reversal != null)
        {
            receipt.Reversal = new CustomerReceiptReversal
            {
                ReversalReference = snap.Reversal.ReversalReference,
                ReversalDate = snap.Reversal.ReversalDate,
                ReversalReason = snap.Reversal.ReversalReason,
                ReversedBy = snap.Reversal.ReversedBy,
                CreatedAt = snap.Reversal.CreatedAt
            };
        }

        await using var tx = await _context.Database.BeginTransactionAsync(ct);
        try
        {
            _context.CustomerReceipts.Add(receipt);
            _context.DeletedReceipts.Remove(backup);
            await _context.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return receipt.ReceiptNumber;
        }
        catch (DbUpdateException)
        {
            await tx.RollbackAsync(ct);
            throw new InvalidOperationException("Receipt could not be restored. Its customer may no longer exist.");
        }
    }

    public async Task<bool> PermanentDeleteReceiptAsync(long id, CancellationToken ct = default)
    {
        var backup = await _context.DeletedReceipts.FirstOrDefaultAsync(d => d.Id == id, ct);
        if (backup == null) return false;

        _context.DeletedReceipts.Remove(backup);
        await _context.SaveChangesAsync(ct);
        return true;
    }
}

public class DeletedReceiptListItem
{
    public long Id { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public DateTime ReceiptDate { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public string? InvoiceNumbers { get; set; }
    public decimal Amount { get; set; }
    public string? DeletedBy { get; set; }
    public DateTime DeletedAt { get; set; }
}
