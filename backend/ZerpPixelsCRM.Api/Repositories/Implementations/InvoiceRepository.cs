using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Repositories.Implementations;

public class InvoiceRepository : IInvoiceRepository
{
    private readonly AppDbContext _context;

    public InvoiceRepository(AppDbContext context)
    {
        _context = context;
    }

    public async Task<(IEnumerable<Invoice> Items, int TotalCount)> GetInvoicesAsync(string? search = null, string? period = null, DateTime? fromDate = null, DateTime? toDate = null, int page = 1, int pageSize = 10)
    {
        var query = _context.Invoices
            .Include(i => i.Items)
            .AsNoTracking()
            .AsQueryable();

        if (fromDate.HasValue || toDate.HasValue)
        {
            if (fromDate.HasValue)
            {
                var startUtc = DateTime.SpecifyKind(fromDate.Value.Date, DateTimeKind.Utc);
                query = query.Where(i => i.InvoiceDate >= startUtc);
            }

            if (toDate.HasValue)
            {
                var endExclusiveUtc = DateTime.SpecifyKind(toDate.Value.Date.AddDays(1), DateTimeKind.Utc);
                query = query.Where(i => i.InvoiceDate < endExclusiveUtc);
            }
        }
        else if (!string.IsNullOrWhiteSpace(period))
        {
            var p = period.Trim().ToLowerInvariant();
            var todayUtc = DateTime.UtcNow.Date;
            var tomorrowUtc = todayUtc.AddDays(1);

            if (p == "daily")
            {
                query = query.Where(i => i.InvoiceDate >= todayUtc && i.InvoiceDate < tomorrowUtc);
            }
            else if (p == "weekly")
            {
                var weekStart = todayUtc.AddDays(-6);
                query = query.Where(i => i.InvoiceDate >= weekStart && i.InvoiceDate < tomorrowUtc);
            }
            else if (p == "monthly")
            {
                var monthStart = new DateTime(todayUtc.Year, todayUtc.Month, 1, 0, 0, 0, DateTimeKind.Utc);
                var nextMonth = monthStart.AddMonths(1);
                query = query.Where(i => i.InvoiceDate >= monthStart && i.InvoiceDate < nextMonth);
            }
            else if (p == "yearly")
            {
                var yearStart = new DateTime(todayUtc.Year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
                var nextYear = yearStart.AddYears(1);
                query = query.Where(i => i.InvoiceDate >= yearStart && i.InvoiceDate < nextYear);
            }
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(i =>
                i.InvoiceNumber.ToLower().Contains(s) ||
                i.CustomerName.ToLower().Contains(s) ||
                (i.CompanyName != null && i.CompanyName.ToLower().Contains(s)) ||
                i.ContactNumber.ToLower().Contains(s));
        }

        var totalCount = await query.CountAsync();
        var items = await query
            .OrderByDescending(i => i.InvoiceDate)
            .ThenByDescending(i => i.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        return (items, totalCount);
    }

    public async Task<Invoice?> GetByIdAsync(long id)
    {
        var invoice = await _context.Invoices
            .Include(i => i.Items)
            .FirstOrDefaultAsync(i => i.Id == id);

        if (invoice != null && invoice.Items != null)
        {
            invoice.Items = invoice.Items.OrderBy(item => item.SerialNumber).ToList();
        }

        return invoice;
    }

    public async Task<Invoice?> GetByInvoiceNumberAsync(string invoiceNumber)
    {
        var norm = invoiceNumber.Trim().ToLower();
        var invoice = await _context.Invoices
            .Include(i => i.Items)
            .FirstOrDefaultAsync(i => i.InvoiceNumber.ToLower() == norm);

        if (invoice != null && invoice.Items != null)
        {
            invoice.Items = invoice.Items.OrderBy(item => item.SerialNumber).ToList();
        }

        return invoice;
    }

    public async Task<Invoice?> GetByIdOrNumberAsync(string idOrNumber)
    {
        if (string.IsNullOrWhiteSpace(idOrNumber)) return null;

        if (long.TryParse(idOrNumber.Trim(), out long id))
        {
            var byId = await GetByIdAsync(id);
            if (byId != null) return byId;
        }

        return await GetByInvoiceNumberAsync(idOrNumber);
    }

    public async Task<string> GetNextInvoiceNumberAsync()
    {
        var now = DateTime.UtcNow;
        var prefix = $"INV-{now:yyyyMM}-";

        var existingNumbers = await _context.Invoices
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(i => i.InvoiceNumber.StartsWith(prefix))
            .Select(i => i.InvoiceNumber)
            .ToListAsync();

        int maxSeq = 0;
        foreach (var num in existingNumbers)
        {
            var suffix = num.Substring(prefix.Length);
            if (int.TryParse(suffix, out int parsedSeq) && parsedSeq > maxSeq)
            {
                maxSeq = parsedSeq;
            }
        }

        return $"{prefix}{(maxSeq + 1):D4}";
    }

    public async Task<bool> HasReachedIdLimitAsync(long maximumId)
    {
        return await _context.Invoices
            .IgnoreQueryFilters()
            .AnyAsync(i => i.Id >= maximumId);
    }

    public async Task<Invoice> AddAsync(Invoice invoice)
    {
        invoice.CreatedAt = DateTime.UtcNow;
        invoice.UpdatedAt = DateTime.UtcNow;

        if (string.IsNullOrWhiteSpace(invoice.InvoiceNumber))
        {
            invoice.InvoiceNumber = await GetNextInvoiceNumberAsync();
        }

        await _context.Invoices.AddAsync(invoice);
        await _context.SaveChangesAsync();
        return invoice;
    }

    public async Task<Invoice> UpdateAsync(Invoice invoice)
    {
        invoice.UpdatedAt = DateTime.UtcNow;

        // Existing items in database
        var existingItems = await _context.InvoiceItems
            .Where(item => item.InvoiceId == invoice.Id)
            .ToListAsync();

        _context.InvoiceItems.RemoveRange(existingItems);

        foreach (var item in invoice.Items)
        {
            item.InvoiceId = invoice.Id;
            item.CreatedAt = DateTime.UtcNow;
            await _context.InvoiceItems.AddAsync(item);
        }

        _context.Invoices.Update(invoice);
        await _context.SaveChangesAsync();
        return invoice;
    }

    public async Task<bool> DeleteAsync(long id, string? deletedBy = null)
    {
        var invoice = await _context.Invoices
            .Include(i => i.Items)
            .FirstOrDefaultAsync(i => i.Id == id);
        if (invoice == null) return false;

        await using var tx = await _context.Database.BeginTransactionAsync();
        try
        {
            // Keep a backup copy so the invoice can be restored or permanently removed later.
            _context.DeletedInvoices.Add(InvoiceSnapshot.FromInvoice(invoice, deletedBy));
            _context.Invoices.Remove(invoice);
            await _context.SaveChangesAsync();
            await tx.CommitAsync();
            return true;
        }
        catch
        {
            await tx.RollbackAsync();
            throw;
        }
    }
}

