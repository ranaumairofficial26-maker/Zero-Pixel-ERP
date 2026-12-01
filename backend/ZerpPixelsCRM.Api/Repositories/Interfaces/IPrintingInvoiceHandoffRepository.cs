using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Entities;

namespace ZerpPixelsCRM.Api.Repositories.Interfaces;

public interface IPrintingInvoiceHandoffRepository
{
    DbSet<PrintingInvoiceLink> PrintingInvoiceLinks { get; }
    DbSet<PrintingInvoiceHandoff> PrintingInvoiceHandoffs { get; }
    DbSet<AdminUser> AdminUsers { get; }
    DbSet<ProductionJob> ProductionJobs { get; }
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
