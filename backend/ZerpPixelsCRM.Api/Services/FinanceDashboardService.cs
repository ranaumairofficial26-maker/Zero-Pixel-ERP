using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Read-only Finance Dashboard query service.
/// It never creates, updates, posts, reverses or deletes any record.
/// Metrics whose authoritative source does not exist yet are reported as
/// "IntegrationPending" (never as a numeric zero).
/// </summary>
public class FinanceDashboardService : IFinanceDashboardService
{
    private const int RecentTransactionLimit = 8;

    // Pakistan (Asia/Karachi) is a fixed UTC+05:00 zone with no daylight saving.
    private static readonly TimeSpan BusinessUtcOffset = TimeSpan.FromHours(5);

    private const string AccountingPending = "Accounting integration pending.";
    private const string InventoryPending = "Inventory integration pending.";

    private readonly AppDbContext _context;
    private readonly IFinanceSupplierService _supplierService;
    private readonly ILogger<FinanceDashboardService> _logger;

    public FinanceDashboardService(
        AppDbContext context,
        IFinanceSupplierService supplierService,
        ILogger<FinanceDashboardService> logger)
    {
        _context = context;
        _supplierService = supplierService;
        _logger = logger;
    }

    public async Task<FinanceDashboardDto> GetDashboardAsync(CancellationToken cancellationToken = default)
    {
        var dashboard = new FinanceDashboardDto { GeneratedAtUtc = DateTime.UtcNow };

        // --- Sources that do not exist yet: no queries are executed for them. ---
        dashboard.CashBalance = new FinanceMetricDto
        {
            Status = FinanceMetricStatus.IntegrationPending,
            Message = AccountingPending
        };
        dashboard.BankBalance = new FinanceMetricDto
        {
            Status = FinanceMetricStatus.IntegrationPending,
            Message = AccountingPending
        };
        // Invoices are intentionally detached from the Finance Dashboard for now.
        dashboard.AccountsReceivable = new FinanceMetricDto
        {
            Status = FinanceMetricStatus.IntegrationPending,
            Message = "Receivables integration pending."
        };
        dashboard.InventoryValuation = new FinanceMetricDto
        {
            Status = FinanceMetricStatus.IntegrationPending,
            Message = InventoryPending
        };
        dashboard.LowStockAlerts = new FinanceLowStockSectionDto
        {
            Status = FinanceMetricStatus.IntegrationPending,
            Message = InventoryPending
        };

        var businessNow = DateTime.UtcNow + BusinessUtcOffset;
        dashboard.MonthlyProfitLoss = new FinanceProfitLossDto
        {
            Status = FinanceMetricStatus.IntegrationPending,
            PeriodLabel = businessNow.ToString("MMMM yyyy"),
            TimeZone = "Asia/Karachi",
            Message = AccountingPending
        };

        // --- Sources backed by existing PostgreSQL records (sequential: DbContext is not thread-safe). ---
        dashboard.AccountsPayable = await GetAccountsPayableAsync(cancellationToken);
        dashboard.RecentTransactions = await GetRecentTransactionsAsync(cancellationToken);

        return dashboard;
    }

    /// <summary>
    /// AP uses the same eligibility rule as the Procurement summary (SupplierBillService.GetSummaryAsync):
    /// non-cancelled bills, outstanding = TotalAmount - PaidAmount, only positive balances.
    /// SupplierBill.PaidAmount is recalculated from Posted payments only, so reversals are honoured.
    /// </summary>
    private async Task<FinanceMetricDto> GetAccountsPayableAsync(CancellationToken ct)
    {
        try
        {
            var total = await _supplierService.GetTotalPayablesAsync(ct);

            return new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = total
            };
        }
        catch (OperationCanceledException) { throw; }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Finance Dashboard: failed to calculate Accounts Payable");
            return new FinanceMetricDto { Status = FinanceMetricStatus.Error, Message = "Unable to load financial data." };
        }
    }

    private async Task<FinanceTransactionsSectionDto> GetRecentTransactionsAsync(CancellationToken ct)
    {
        try
        {
            // Each source is limited in the database to its own latest N rows, which is sufficient to
            // determine the global latest N; the merged list is then cut to the final limit.
            var bills = await _context.SupplierBills
                .AsNoTracking()
                .Where(b => b.Status != "Cancelled")
                .OrderByDescending(b => b.BillDate).ThenByDescending(b => b.CreatedAt).ThenByDescending(b => b.Id)
                .Take(RecentTransactionLimit)
                .Select(b => new Candidate
                {
                    Date = b.BillDate,
                    CreatedAt = b.CreatedAt,
                    Id = b.Id,
                    SourceOrder = 1,
                    Dto = new FinanceTransactionDto
                    {
                        Date = b.BillDate,
                        ReferenceNumber = b.InternalBillNumber,
                        TransactionType = "Purchase Bill",
                        Party = b.Supplier != null ? b.Supplier.SupplierName : null,
                        Amount = b.TotalAmount,
                        Status = b.Status,
                        CashDirection = null
                    }
                })
                .ToListAsync(ct);

            var payments = await _context.SupplierPayments
                .AsNoTracking()
                .Where(p => p.Status == "Posted")
                .OrderByDescending(p => p.PaymentDate).ThenByDescending(p => p.CreatedAt).ThenByDescending(p => p.Id)
                .Take(RecentTransactionLimit)
                .Select(p => new Candidate
                {
                    Date = p.PaymentDate,
                    CreatedAt = p.CreatedAt,
                    Id = p.Id,
                    SourceOrder = 2,
                    Dto = new FinanceTransactionDto
                    {
                        Date = p.PaymentDate,
                        ReferenceNumber = p.PaymentNumber,
                        TransactionType = "Supplier Payment",
                        Party = p.Supplier != null ? p.Supplier.SupplierName : null,
                        Amount = p.Amount,
                        Status = p.Status,
                        CashDirection = "Outgoing"
                    }
                })
                .ToListAsync(ct);

            var latest = bills.Concat(payments)
                .OrderByDescending(c => c.Date)
                .ThenByDescending(c => c.CreatedAt)
                .ThenByDescending(c => c.SourceOrder)
                .ThenByDescending(c => c.Id)
                .Take(RecentTransactionLimit)
                .Select(c => c.Dto)
                .ToList();

            return new FinanceTransactionsSectionDto
            {
                Status = FinanceMetricStatus.Available,
                Message = "Covers currently integrated sources (purchase bills and supplier payments). " +
                          "This is not yet a complete general ledger.",
                Items = latest
            };
        }
        catch (OperationCanceledException) { throw; }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Finance Dashboard: failed to load recent transactions");
            return new FinanceTransactionsSectionDto
            {
                Status = FinanceMetricStatus.Error,
                Message = "Unable to load financial data."
            };
        }
    }

    private sealed class Candidate
    {
        public DateTime Date { get; set; }
        public DateTime CreatedAt { get; set; }
        public long Id { get; set; }
        public int SourceOrder { get; set; }
        public FinanceTransactionDto Dto { get; set; } = new();
    }
}
