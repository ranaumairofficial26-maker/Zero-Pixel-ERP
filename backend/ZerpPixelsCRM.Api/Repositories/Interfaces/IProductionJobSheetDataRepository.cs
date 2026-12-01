using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Entities;

namespace ZerpPixelsCRM.Api.Repositories.Interfaces;

/// <summary>
/// Data boundary for production job-sheet pricing and configuration operations.
/// Keeps EF Core access inside the repository layer while preserving the service's
/// existing transactional behavior.
/// </summary>
public interface IProductionJobSheetDataRepository
{
    DbSet<ProductionJobSheet> ProductionJobSheets { get; }
    DbSet<ProductionProcessRate> ProductionProcessRates { get; }
    DbSet<PrintingMaterial> PrintingMaterials { get; }
    DbSet<PrintingMachineRate> PrintingMachineRates { get; }
    DbSet<PaperSize> PaperSizes { get; }
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
