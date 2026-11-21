using ZerpPixelsCRM.Api.Entities;

namespace ZerpPixelsCRM.Api.Repositories.Interfaces;

public interface IProductionProcessRateRepository
{
    Task<List<ProductionProcessRate>> GetAllAsync(bool activeOnly = true);
    Task<ProductionProcessRate?> GetByIdAsync(long id);
    Task<ProductionProcessRate> UpdateAsync(ProductionProcessRate rate);
    Task SeedMissingRatesAsync(IEnumerable<ProductionProcessRate> defaults);
}
