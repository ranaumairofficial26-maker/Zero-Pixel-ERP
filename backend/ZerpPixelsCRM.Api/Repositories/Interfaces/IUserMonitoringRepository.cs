using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Entities;

namespace ZerpPixelsCRM.Api.Repositories.Interfaces;

public interface IUserMonitoringRepository
{
    DbSet<AdminUser> AdminUsers { get; }
    DbSet<Client> Clients { get; }
    DbSet<Quotation> Quotations { get; }
    DbSet<Invoice> Invoices { get; }
    DbSet<PrintingOrder> PrintingOrders { get; }
    DbSet<ProductionJob> ProductionJobs { get; }
    DbSet<ProductionJobSheet> ProductionJobSheets { get; }
    DbSet<Supplier> Suppliers { get; }
    DbSet<PurchaseOrder> PurchaseOrders { get; }
    DbSet<SupplierBill> SupplierBills { get; }
    DbSet<CustomerReceipt> CustomerReceipts { get; }
    DbSet<JournalEntry> JournalEntries { get; }
}
