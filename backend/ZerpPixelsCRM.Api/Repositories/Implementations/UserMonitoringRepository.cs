using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Repositories.Implementations;

public sealed class UserMonitoringRepository : IUserMonitoringRepository
{
    private readonly AppDbContext _context;

    public UserMonitoringRepository(AppDbContext context) => _context = context;

    public DbSet<AdminUser> AdminUsers => _context.AdminUsers;
    public DbSet<Client> Clients => _context.Clients;
    public DbSet<Quotation> Quotations => _context.Quotations;
    public DbSet<Invoice> Invoices => _context.Invoices;
    public DbSet<PrintingOrder> PrintingOrders => _context.PrintingOrders;
    public DbSet<ProductionJob> ProductionJobs => _context.ProductionJobs;
    public DbSet<ProductionJobSheet> ProductionJobSheets => _context.ProductionJobSheets;
    public DbSet<Supplier> Suppliers => _context.Suppliers;
    public DbSet<PurchaseOrder> PurchaseOrders => _context.PurchaseOrders;
    public DbSet<SupplierBill> SupplierBills => _context.SupplierBills;
    public DbSet<CustomerReceipt> CustomerReceipts => _context.CustomerReceipts;
    public DbSet<JournalEntry> JournalEntries => _context.JournalEntries;
}
