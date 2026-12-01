using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Repositories.Implementations;

public sealed class PrintingInvoiceHandoffRepository : IPrintingInvoiceHandoffRepository
{
    private readonly AppDbContext _context;

    public PrintingInvoiceHandoffRepository(AppDbContext context) => _context = context;

    public DbSet<PrintingInvoiceLink> PrintingInvoiceLinks => _context.PrintingInvoiceLinks;
    public DbSet<PrintingInvoiceHandoff> PrintingInvoiceHandoffs => _context.PrintingInvoiceHandoffs;
    public DbSet<AdminUser> AdminUsers => _context.AdminUsers;
    public DbSet<ProductionJob> ProductionJobs => _context.ProductionJobs;
    public Task<int> SaveChangesAsync(CancellationToken cancellationToken = default) =>
        _context.SaveChangesAsync(cancellationToken);
}
