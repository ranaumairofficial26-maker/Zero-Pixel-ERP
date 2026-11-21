using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Repositories.Implementations;

public class ProductionProcessRateRepository : IProductionProcessRateRepository
{
    private readonly AppDbContext _context;

    public ProductionProcessRateRepository(AppDbContext context)
    {
        _context = context;
    }

    public async Task<List<ProductionProcessRate>> GetAllAsync(bool activeOnly = true)
    {
        var query = _context.ProductionProcessRates.AsNoTracking().AsQueryable();
        if (activeOnly)
            query = query.Where(r => r.IsActive);

        return await query
            .OrderBy(r => r.Process)
            .ThenBy(r => r.DisplayOrder)
            .ThenBy(r => r.Id)
            .ToListAsync();
    }

    public async Task<ProductionProcessRate?> GetByIdAsync(long id)
    {
        return await _context.ProductionProcessRates.FindAsync(id);
    }

    public async Task<ProductionProcessRate> UpdateAsync(ProductionProcessRate rate)
    {
        rate.LastUpdated = DateTime.UtcNow;
        _context.ProductionProcessRates.Update(rate);
        await _context.SaveChangesAsync();
        return rate;
    }

    public async Task SeedMissingRatesAsync(IEnumerable<ProductionProcessRate> defaults)
    {
        var existingKeys = await _context.ProductionProcessRates
            .AsNoTracking()
            .Select(r => new { r.Process, r.OptionKey })
            .ToListAsync();

        var existingSet = new HashSet<string>(
            existingKeys.Select(k => $"{k.Process.ToLowerInvariant()}::{k.OptionKey.ToLowerInvariant()}")
        );

        var toInsert = defaults
            .Where(d => !existingSet.Contains($"{d.Process.ToLowerInvariant()}::{d.OptionKey.ToLowerInvariant()}"))
            .ToList();

        if (toInsert.Count > 0)
        {
            await _context.ProductionProcessRates.AddRangeAsync(toInsert);
            await _context.SaveChangesAsync();
        }
    }
}
