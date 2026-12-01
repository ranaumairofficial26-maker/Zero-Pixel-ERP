using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Repositories.Implementations;

public sealed class CompanyBrandingRepository : ICompanyBrandingRepository
{
    private readonly AppDbContext _context;

    public CompanyBrandingRepository(AppDbContext context) => _context = context;

    public DbSet<CompanyBrandingProfile> CompanyBrandingProfiles => _context.CompanyBrandingProfiles;
    public DbSet<AdminUser> AdminUsers => _context.AdminUsers;
    public Task<int> SaveChangesAsync(CancellationToken cancellationToken = default) =>
        _context.SaveChangesAsync(cancellationToken);
}
