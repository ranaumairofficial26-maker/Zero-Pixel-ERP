using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Repositories.Implementations;

public class SupplierBillRepository : ISupplierBillRepository
{
    private readonly AppDbContext _context;

    public SupplierBillRepository(AppDbContext context)
    {
        _context = context;
    }

    public async Task<(IEnumerable<SupplierBill> Items, int TotalCount)> GetSupplierBillsAsync(string? search = null, string? status = null, int page = 1, int pageSize = 10)
    {
        var query = _context.SupplierBills
            .Include(b => b.Supplier)
            .Include(b => b.PurchaseOrder)
            .Include(b => b.Items).ThenInclude(i => i.Account)
            .Include(b => b.Items).ThenInclude(i => i.ProductionJobSheet)
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = $"%{search.Trim()}%";
            query = query.Where(b =>
                EF.Functions.ILike(b.InternalBillNumber, term) ||
                EF.Functions.ILike(b.SupplierInvoiceNumber, term) ||
                (b.Supplier != null && EF.Functions.ILike(b.Supplier.SupplierName, term)) ||
                (b.PurchaseOrder != null && EF.Functions.ILike(b.PurchaseOrder.PoNumber, term)));
        }

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(b => b.Status == status);
        }

        var totalCount = await query.CountAsync();

        var items = await query
            .OrderByDescending(b => b.CreatedAt)
            .ThenByDescending(b => b.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        return (items, totalCount);
    }

    public async Task<List<SupplierBill>> GetBySupplierIdAsync(long supplierId)
    {
        return await _context.SupplierBills
            .Include(b => b.Supplier)
            .Include(b => b.PurchaseOrder)
            .Include(b => b.Items).ThenInclude(i => i.Account)
            .Include(b => b.Items).ThenInclude(i => i.ProductionJobSheet)
            .AsNoTracking()
            .Where(b => b.SupplierId == supplierId)
            .OrderByDescending(b => b.CreatedAt)
            .ToListAsync();
    }

    public async Task<List<SupplierBill>> GetAllActiveBillsAsync()
    {
        return await _context.SupplierBills
            .Include(b => b.Supplier)
            .Include(b => b.PurchaseOrder)
            .AsNoTracking()
            .Where(b => b.Status != "Cancelled")
            .OrderBy(b => b.DueDate)
            .ToListAsync();
    }

    public async Task<SupplierBill?> GetByIdAsync(long id)
    {
        return await _context.SupplierBills
            .Include(b => b.Supplier)
            .Include(b => b.PurchaseOrder)
            .Include(b => b.Items).ThenInclude(i => i.Account)
            .Include(b => b.Items).ThenInclude(i => i.ProductionJobSheet)
            .FirstOrDefaultAsync(b => b.Id == id);
    }

    public async Task<string> GetNextInternalBillNumberAsync()
    {
        var currentYearMonth = DateTime.UtcNow.ToString("yyyyMM");
        var prefix = $"BILL-{currentYearMonth}-";

        var existingNumbers = await _context.SupplierBills
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(b => b.InternalBillNumber.StartsWith(prefix))
            .Select(b => b.InternalBillNumber)
            .ToListAsync();

        int maxSeq = 0;
        foreach (var num in existingNumbers)
        {
            var seqString = num.Substring(prefix.Length);
            if (int.TryParse(seqString, out var seq) && seq > maxSeq)
            {
                maxSeq = seq;
            }
        }

        var nextSeq = maxSeq + 1;
        var candidate = $"{prefix}{nextSeq:D4}";
        while (await _context.SupplierBills.IgnoreQueryFilters().AnyAsync(b => b.InternalBillNumber == candidate))
        {
            nextSeq++;
            candidate = $"{prefix}{nextSeq:D4}";
        }
        return candidate;
    }

    public async Task<bool> InternalBillNumberExistsAsync(string internalBillNumber, long? excludeId = null)
    {
        var query = _context.SupplierBills.IgnoreQueryFilters().AsQueryable();
        if (excludeId.HasValue)
        {
            query = query.Where(b => b.Id != excludeId.Value);
        }
        return await query.AnyAsync(b => b.InternalBillNumber == internalBillNumber);
    }

    public async Task<bool> SupplierInvoiceNumberExistsAsync(long supplierId, string supplierInvoiceNumber, long? excludeId = null)
    {
        var query = _context.SupplierBills.AsQueryable();
        if (excludeId.HasValue)
        {
            query = query.Where(b => b.Id != excludeId.Value);
        }
        return await query.AnyAsync(b => b.SupplierId == supplierId && b.SupplierInvoiceNumber.ToLower() == supplierInvoiceNumber.Trim().ToLower() && b.Status != "Cancelled");
    }

    public async Task<SupplierBill> AddAsync(SupplierBill bill)
    {
        var tx = _context.Database.CurrentTransaction == null
            ? await _context.Database.BeginTransactionAsync()
            : null;
        try
        {
            if (string.IsNullOrWhiteSpace(bill.InternalBillNumber))
            {
                bill.InternalBillNumber = await GetNextInternalBillNumberAsync();
            }

            _context.SupplierBills.Add(bill);
            await _context.SaveChangesAsync();

            if (tx != null) await tx.CommitAsync();
            return bill;
        }
        catch
        {
            if (tx != null) await tx.RollbackAsync();
            throw;
        }
        finally
        {
            if (tx != null) await tx.DisposeAsync();
        }
    }

    public async Task<SupplierBill> UpdateAsync(SupplierBill bill, List<SupplierBillItem> newItems)
    {
        var tx = _context.Database.CurrentTransaction == null
            ? await _context.Database.BeginTransactionAsync()
            : null;
        try
        {
            var existingItems = await _context.SupplierBillItems
                .Where(i => i.SupplierBillId == bill.Id)
                .ToListAsync();

            _context.SupplierBillItems.RemoveRange(existingItems);

            foreach (var item in newItems)
            {
                item.SupplierBillId = bill.Id;
                _context.SupplierBillItems.Add(item);
            }

            bill.UpdatedAt = DateTime.UtcNow;
            _context.SupplierBills.Update(bill);
            await _context.SaveChangesAsync();

            if (tx != null) await tx.CommitAsync();
            return bill;
        }
        catch
        {
            if (tx != null) await tx.RollbackAsync();
            throw;
        }
        finally
        {
            if (tx != null) await tx.DisposeAsync();
        }
    }

    public async Task<bool> CancelAsync(long id)
    {
        var bill = await _context.SupplierBills.FindAsync(id);
        if (bill == null) return false;

        bill.Status = "Cancelled";
        bill.CancelledAt = DateTime.UtcNow;
        bill.UpdatedAt = DateTime.UtcNow;

        _context.SupplierBills.Update(bill);
        await _context.SaveChangesAsync();
        return true;
    }
}

