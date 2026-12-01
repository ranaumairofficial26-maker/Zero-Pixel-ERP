using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Repositories.Implementations;

public sealed class ProductionJobSheetDataRepository : IProductionJobSheetDataRepository
{
    private readonly AppDbContext _context;

    public ProductionJobSheetDataRepository(AppDbContext context) => _context = context;

    public DbSet<ProductionJobSheet> ProductionJobSheets => _context.ProductionJobSheets;
    public DbSet<ProductionProcessRate> ProductionProcessRates => _context.ProductionProcessRates;
    public DbSet<PrintingMaterial> PrintingMaterials => _context.PrintingMaterials;
    public DbSet<PrintingMachineRate> PrintingMachineRates => _context.PrintingMachineRates;
    public DbSet<PaperSize> PaperSizes => _context.PaperSizes;
    public Task<int> SaveChangesAsync(CancellationToken cancellationToken = default) =>
        _context.SaveChangesAsync(cancellationToken);
}
