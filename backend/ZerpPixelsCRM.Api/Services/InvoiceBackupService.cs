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

        if (await _context.Invoices.AnyAsync(i => i.InvoiceNumber == backup.InvoiceNumber, ct))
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
}
