using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Read-only financial query service for Finance Department → Sales → Customers.
/// Uses existing Customer Master (`clients`), `invoices`, and (when migrated) `customer_receipts`
/// as the single source of truth.
/// </summary>
public class FinanceCustomerService : IFinanceCustomerService
{
    private const string ReceivedLimitationNote =
        "Received amounts reflect invoice advances and recorded customer receipts.";

    private const string OverduePendingNote =
        "Invoices do not store a due date; overdue amounts cannot be calculated without fabricated due dates.";

    private readonly AppDbContext _context;
    private readonly ICustomerReceiptRepository _receiptRepo;
    private readonly ILogger<FinanceCustomerService> _logger;

    public FinanceCustomerService(
        AppDbContext context,
        ICustomerReceiptRepository receiptRepo,
        ILogger<FinanceCustomerService> logger)
    {
        _context = context;
        _receiptRepo = receiptRepo;
        _logger = logger;
    }

    public async Task<decimal> GetTotalReceivablesAsync(CancellationToken ct = default)
    {
        var invoiceSum = await _context.Invoices
            .AsNoTracking()
            .Where(i => i.Customer != null && i.Customer.DeletedAt == null && (i.Balance + (i.PreviousBalance ?? 0m)) > 0)
            .SumAsync(i => (decimal?)(i.Balance + (i.PreviousBalance ?? 0m)), ct) ?? 0m;

        decimal receiptsSum = 0m;
        if (await _receiptRepo.IsSchemaReadyAsync(ct))
        {
            receiptsSum = await _context.CustomerReceiptAllocations
                .AsNoTracking()
                .Where(a => a.Receipt != null &&
                            a.Receipt.Status == "Recorded" &&
                            a.Receipt.Customer != null &&
                            a.Receipt.Customer.DeletedAt == null)
                .SumAsync(a => (decimal?)a.AllocatedAmount, ct) ?? 0m;
        }

        return Math.Round(Math.Max(0m, invoiceSum - receiptsSum), 2);
    }

    public async Task<FinanceCustomerSummaryDto> GetSummaryAsync(CancellationToken ct = default)
    {
        var totalCustomers = await _context.Clients
            .AsNoTracking()
            .CountAsync(c => c.DeletedAt == null, ct);

        var receiptsReady = await _receiptRepo.IsSchemaReadyAsync(ct);

        var customerBalances = await _context.Clients
            .AsNoTracking()
            .Where(c => c.DeletedAt == null)
            .Select(c => new
            {
                c.ClientId,
                InvBalance = _context.Invoices
                    .Where(i => i.CustomerId == c.ClientId)
                    .Sum(i => (decimal?)(i.Balance + (i.PreviousBalance ?? 0m))) ?? 0m
            })
            .ToListAsync(ct);

        var receiptsByCustomer = receiptsReady
            ? await _context.CustomerReceipts
                .AsNoTracking()
                .Where(r => r.Status == "Recorded")
                .GroupBy(r => r.CustomerId)
                .Select(g => new { CustomerId = g.Key, Paid = g.Sum(x => x.Amount) })
                .ToDictionaryAsync(x => x.CustomerId, x => x.Paid, ct)
            : new Dictionary<long, decimal>();

        var netBalances = customerBalances
            .Select(x => Math.Round(x.InvBalance - receiptsByCustomer.GetValueOrDefault(x.ClientId, 0m), 2))
            .ToList();

        var totalReceivables = Math.Round(netBalances.Where(b => b > 0).Sum(), 2);
        var customersWithOutstanding = netBalances.Count(b => b > 0);

        return new FinanceCustomerSummaryDto
        {
            TotalCustomers = totalCustomers,
            TotalOutstandingReceivables = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = totalReceivables,
                Message = receiptsReady ? ReceivedLimitationNote : "Based on invoice advances; Receipts migration pending."
            },
            CustomersWithOutstandingBalance = customersWithOutstanding,
            TotalOverdueAmount = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.IntegrationPending,
                Value = null,
                Message = OverduePendingNote
            }
        };
    }

    public async Task<FinanceCustomerListResponse> GetCustomersAsync(
        string? search,
        string? status,
        string? financialStatus,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var receiptsReady = await _receiptRepo.IsSchemaReadyAsync(ct);

        var query = _context.Clients
            .AsNoTracking()
            .Where(c => c.DeletedAt == null);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(c =>
                c.CompanyName.ToLower().Contains(term) ||
                (c.ContactPerson != null && c.ContactPerson.ToLower().Contains(term)) ||
                c.Phone.ToLower().Contains(term) ||
                (c.Email != null && c.Email.ToLower().Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            var normalizedStatus = status.Trim().ToLowerInvariant();
            if (normalizedStatus == "active")
                query = query.Where(c => c.IsActive);
            else if (normalizedStatus == "inactive")
                query = query.Where(c => !c.IsActive);
        }

        var projected = query.Select(c => new
        {
            c.ClientId,
            c.CompanyName,
            c.ContactPerson,
            c.Phone,
            c.Email,
            c.IsActive,
            TotalInvoices = _context.Invoices.Count(i => i.CustomerId == c.ClientId),
            TotalInvoiceAdvances = _context.Invoices
                .Where(i => i.CustomerId == c.ClientId && (i.AdjustmentType == "advance" || string.IsNullOrEmpty(i.AdjustmentType)))
                .Sum(i => (decimal?)i.Advance) ?? 0m,
            InvoiceBalanceSum = _context.Invoices
                .Where(i => i.CustomerId == c.ClientId)
                .Sum(i => (decimal?)(i.Balance + (i.PreviousBalance ?? 0m))) ?? 0m,
            ReceiptsPaid = receiptsReady
                ? (_context.CustomerReceipts
                    .Where(r => r.CustomerId == c.ClientId && r.Status == "Recorded")
                    .Sum(r => (decimal?)r.Amount) ?? 0m)
                : 0m
        });

        if (!string.IsNullOrWhiteSpace(financialStatus))
        {
            var fs = financialStatus.Trim().ToLowerInvariant();
            if (fs == "outstanding")
            {
                projected = projected.Where(x => (x.InvoiceBalanceSum - x.ReceiptsPaid) > 0);
            }
            else if (fs == "settled" || fs == "no_outstanding")
            {
                projected = projected.Where(x => (x.InvoiceBalanceSum - x.ReceiptsPaid) <= 0);
            }
        }

        var totalCount = await projected.CountAsync(ct);

        var rows = await projected
            .OrderByDescending(x => x.InvoiceBalanceSum - x.ReceiptsPaid)
            .ThenBy(x => x.CompanyName)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = rows.Select(r =>
        {
            var received = Math.Round(r.TotalInvoiceAdvances + r.ReceiptsPaid, 2);
            var outstanding = Math.Round(r.InvoiceBalanceSum - r.ReceiptsPaid, 2);
            var invoiced = Math.Round(r.InvoiceBalanceSum + r.TotalInvoiceAdvances, 2);

            string finStatus;
            if (r.TotalInvoices == 0) finStatus = "No Invoices";
            else if (outstanding > 0) finStatus = "Outstanding";
            else if (outstanding < 0) finStatus = "Credit";
            else finStatus = "Settled";

            return new FinanceCustomerListItemDto
            {
                CustomerId = r.ClientId,
                CompanyName = r.CompanyName,
                ContactPerson = r.ContactPerson,
                Phone = r.Phone,
                Email = r.Email,
                IsActive = r.IsActive,
                TotalInvoices = r.TotalInvoices,
                TotalInvoiced = invoiced,
                TotalReceived = received,
                OutstandingBalance = outstanding,
                FinancialStatus = finStatus
            };
        }).ToList();

        return new FinanceCustomerListResponse
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize),
            ReceivedStatus = receiptsReady ? FinanceMetricStatus.Available : "Partial",
            ReceivedNote = receiptsReady
                ? ReceivedLimitationNote
                : "Received amounts reflect invoice advances only; standalone Customer Receipts await migration approval."
        };
    }

    public async Task<FinanceCustomerProfileDto?> GetProfileAsync(long customerId, CancellationToken ct = default)
    {
        var client = await _context.Clients
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.ClientId == customerId && c.DeletedAt == null, ct);

        if (client == null) return null;

        var invoices = await _context.Invoices
            .AsNoTracking()
            .Where(i => i.CustomerId == customerId)
            .Select(i => new
            {
                i.Balance,
                i.PreviousBalance,
                i.Advance,
                i.AdjustmentType
            })
            .ToListAsync(ct);

        var receiptsReady = await _receiptRepo.IsSchemaReadyAsync(ct);
        decimal receiptsPaid = 0m;
        DateTime? lastReceiptDate = null;

        if (receiptsReady)
        {
            var recStats = await _context.CustomerReceipts
                .AsNoTracking()
                .Where(r => r.CustomerId == customerId && r.Status == "Recorded")
                .Select(r => new { r.Amount, r.ReceiptDate })
                .ToListAsync(ct);

            receiptsPaid = Math.Round(recStats.Sum(r => r.Amount), 2);
            lastReceiptDate = recStats.OrderByDescending(r => r.ReceiptDate).Select(r => (DateTime?)r.ReceiptDate).FirstOrDefault();
        }

        var totalInvoices = invoices.Count;
        var invoiceAdvances = Math.Round(invoices
            .Where(i => string.IsNullOrWhiteSpace(i.AdjustmentType) || i.AdjustmentType.Equals("advance", StringComparison.OrdinalIgnoreCase))
            .Sum(i => i.Advance), 2);

        var invBalanceSum = Math.Round(invoices.Sum(i => i.Balance + (i.PreviousBalance ?? 0m)), 2);
        var totalInvoiced = Math.Round(invBalanceSum + invoiceAdvances, 2);
        var totalReceived = Math.Round(invoiceAdvances + receiptsPaid, 2);
        var outstanding = Math.Round(invBalanceSum - receiptsPaid, 2);

        return new FinanceCustomerProfileDto
        {
            CustomerId = client.ClientId,
            CompanyName = client.CompanyName,
            ContactPerson = client.ContactPerson,
            Phone = client.Phone,
            Email = client.Email,
            Address = client.Address,
            IsActive = client.IsActive,
            TotalInvoices = totalInvoices,
            TotalInvoiced = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = totalInvoiced
            },
            TotalReceived = new FinanceMetricDto
            {
                Status = receiptsReady ? FinanceMetricStatus.Available : "Partial",
                Value = totalReceived,
                Message = receiptsReady ? ReceivedLimitationNote : "Invoice advances only; Receipts migration pending."
            },
            OutstandingBalance = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = outstanding,
                Message = ReceivedLimitationNote
            },
            OverdueBalance = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.IntegrationPending,
                Value = null,
                Message = OverduePendingNote
            },
            LastPaymentDate = lastReceiptDate.HasValue
                ? new FinanceMetricDto
                {
                    Status = FinanceMetricStatus.Available,
                    Value = null,
                    Message = (lastReceiptDate.Value + CustomerLedgerBuilder.BusinessUtcOffset).ToString("dd MMM yyyy")
                }
                : new FinanceMetricDto
                {
                    Status = receiptsReady ? FinanceMetricStatus.Available : FinanceMetricStatus.IntegrationPending,
                    Value = null,
                    Message = receiptsReady ? "No receipts recorded yet." : "Customer Receipts integration pending."
                }
        };
    }

    public async Task<FinanceCustomerLedgerDto?> GetLedgerAsync(
        long customerId,
        DateOnly? from,
        DateOnly? to,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        if (from.HasValue && to.HasValue && from.Value > to.Value)
        {
            throw new ArgumentException("From Date cannot be later than To Date.");
        }

        var client = await _context.Clients
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.ClientId == customerId && c.DeletedAt == null, ct);

        if (client == null) return null;

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var sources = await LoadInvoiceSourcesAsync(customerId, ct);
        var receiptSources = await LoadReceiptSourcesAsync(customerId, ct);
        var built = CustomerLedgerBuilder.Build(sources, from, to, receiptSources);

        var totalCount = built.PeriodEntries.Count;
        var pagedItems = built.PeriodEntries
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        return new FinanceCustomerLedgerDto
        {
            CustomerId = client.ClientId,
            CustomerName = client.CompanyName,
            Status = "Partial",
            CoverageNote = CustomerLedgerBuilder.CoverageNote,
            FromDate = from,
            ToDate = to,
            OpeningBalance = built.OpeningBalance,
            TotalDebit = built.TotalDebit,
            TotalCredit = built.TotalCredit,
            ClosingBalance = built.ClosingBalance,
            Items = pagedItems,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<FinanceCustomerInvoicesResponse?> GetInvoicesAsync(
        long customerId,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        var exists = await _context.Clients
            .AsNoTracking()
            .AnyAsync(c => c.ClientId == customerId && c.DeletedAt == null, ct);

        if (!exists) return null;

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _context.Invoices
            .AsNoTracking()
            .Where(i => i.CustomerId == customerId);

        var totalCount = await query.CountAsync(ct);

        var rows = await query
            .OrderByDescending(i => i.InvoiceDate)
            .ThenByDescending(i => i.CreatedAt)
            .ThenByDescending(i => i.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(i => new
            {
                i.Id,
                i.InvoiceNumber,
                i.InvoiceDate,
                i.Balance,
                i.PreviousBalance,
                i.Advance,
                i.AdjustmentType
            })
            .ToListAsync(ct);

        var receiptsReady = await _receiptRepo.IsSchemaReadyAsync(ct);
        var invIds = rows.Select(r => r.Id).ToList();
        var allocMap = receiptsReady && invIds.Count > 0
            ? await _context.CustomerReceiptAllocations
                .AsNoTracking()
                .Where(a => invIds.Contains(a.InvoiceId) && a.Receipt != null && a.Receipt.Status == "Recorded")
                .GroupBy(a => a.InvoiceId)
                .Select(g => new { InvoiceId = g.Key, Paid = g.Sum(x => x.AllocatedAmount) })
                .ToDictionaryAsync(x => x.InvoiceId, x => x.Paid, ct)
            : new Dictionary<long, decimal>();

        var items = rows.Select(r =>
        {
            var isAdvance = string.IsNullOrWhiteSpace(r.AdjustmentType) ||
                            r.AdjustmentType.Equals("advance", StringComparison.OrdinalIgnoreCase);
            var invAdv = isAdvance ? Math.Round(r.Advance, 2) : 0m;
            var recPaid = Math.Round(allocMap.GetValueOrDefault(r.Id, 0m), 2);
            var received = Math.Round(invAdv + recPaid, 2);
            var effectiveBal = Math.Round(r.Balance + (r.PreviousBalance ?? 0m), 2);
            var invoiceAmount = Math.Round(effectiveBal + invAdv, 2);
            var outstanding = Math.Round(effectiveBal - recPaid, 2);

            string invStatus;
            if (outstanding <= 0) invStatus = "Paid";
            else if (received > 0) invStatus = "Partially Paid";
            else invStatus = "Unpaid";

            return new FinanceCustomerInvoiceDto
            {
                InvoiceId = r.Id,
                InvoiceNumber = r.InvoiceNumber,
                InvoiceDate = r.InvoiceDate,
                DueDate = null,
                InvoiceAmount = invoiceAmount,
                ReceivedAmount = received,
                OutstandingBalance = outstanding,
                Status = invStatus
            };
        }).ToList();

        return new FinanceCustomerInvoicesResponse
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<FinanceCustomerReceiptsResponse?> GetReceiptsAsync(long customerId, CancellationToken ct = default)
    {
        var exists = await _context.Clients
            .AsNoTracking()
            .AnyAsync(c => c.ClientId == customerId && c.DeletedAt == null, ct);

        if (!exists) return null;

        var totalAdvances = await _context.Invoices
            .AsNoTracking()
            .Where(i => i.CustomerId == customerId &&
                        (i.AdjustmentType == "advance" || string.IsNullOrEmpty(i.AdjustmentType)) &&
                        i.Advance > 0)
            .SumAsync(i => (decimal?)i.Advance, ct) ?? 0m;

        var advanceNote = totalAdvances > 0
            ? $"Note: PKR {totalAdvances:N2} in invoice-time advances is recorded directly on invoices (shown in the Ledger)."
            : null;

        if (!await _receiptRepo.IsSchemaReadyAsync(ct))
        {
            return new FinanceCustomerReceiptsResponse
            {
                Status = FinanceMetricStatus.IntegrationPending,
                Message = "Customer Receipts integration pending.",
                AdvanceNote = advanceNote,
                Items = new List<FinanceCustomerReceiptDto>()
            };
        }

        var receipts = await _context.CustomerReceipts
            .AsNoTracking()
            .Include(r => r.Allocations)
                .ThenInclude(a => a.Invoice)
            .Where(r => r.CustomerId == customerId)
            .OrderByDescending(r => r.ReceiptDate)
            .ThenByDescending(r => r.Id)
            .ToListAsync(ct);

        var dtos = receipts.Select(r => new FinanceCustomerReceiptDto
        {
            PaymentDate = r.ReceiptDate,
            ReceiptReference = r.ReceiptNumber,
            RelatedInvoice = r.Allocations.Count == 1
                ? r.Allocations.First().Invoice?.InvoiceNumber
                : $"{r.Allocations.Count} Invoices",
            PaymentMethod = r.PaymentMethod,
            TransactionReference = r.PaymentReference,
            ReceivedAmount = r.Amount,
            Status = r.Status
        }).ToList();

        return new FinanceCustomerReceiptsResponse
        {
            Status = FinanceMetricStatus.Available,
            Message = dtos.Count == 0 ? "No customer receipts recorded yet." : "Recorded customer receipts.",
            AdvanceNote = advanceNote,
            Items = dtos
        };
    }

    public async Task<FinanceCustomerStatementDto?> GetStatementAsync(
        long customerId,
        DateOnly? from,
        DateOnly? to,
        CancellationToken ct = default)
    {
        if (from.HasValue && to.HasValue && from.Value > to.Value)
        {
            throw new ArgumentException("From Date cannot be later than To Date.");
        }

        var profile = await GetProfileAsync(customerId, ct);
        if (profile == null) return null;

        var sources = await LoadInvoiceSourcesAsync(customerId, ct);
        var receiptSources = await LoadReceiptSourcesAsync(customerId, ct);
        var built = CustomerLedgerBuilder.Build(sources, from, to, receiptSources);

        var ledger = new FinanceCustomerLedgerDto
        {
            CustomerId = profile.CustomerId,
            CustomerName = profile.CompanyName,
            Status = "Partial",
            CoverageNote = CustomerLedgerBuilder.CoverageNote,
            FromDate = from,
            ToDate = to,
            OpeningBalance = built.OpeningBalance,
            TotalDebit = built.TotalDebit,
            TotalCredit = built.TotalCredit,
            ClosingBalance = built.ClosingBalance,
            Items = built.PeriodEntries,
            Page = 1,
            PageSize = built.PeriodEntries.Count == 0 ? 1 : built.PeriodEntries.Count,
            TotalCount = built.PeriodEntries.Count,
            TotalPages = 1
        };

        return new FinanceCustomerStatementDto
        {
            Customer = profile,
            Ledger = ledger
        };
    }

    private async Task<List<CustomerLedgerBuilder.InvoiceSource>> LoadInvoiceSourcesAsync(long customerId, CancellationToken ct)
    {
        var raw = await _context.Invoices
            .AsNoTracking()
            .Where(i => i.CustomerId == customerId)
            .Select(i => new
            {
                i.Id,
                i.InvoiceNumber,
                i.InvoiceDate,
                i.CreatedAt,
                i.AdjustmentType,
                i.Balance,
                i.PreviousBalance,
                i.Advance
            })
            .ToListAsync(ct);

        return raw.Select(r =>
        {
            var isAdvance = string.IsNullOrWhiteSpace(r.AdjustmentType) ||
                            r.AdjustmentType.Equals("advance", StringComparison.OrdinalIgnoreCase);
            return new CustomerLedgerBuilder.InvoiceSource
            {
                Id = r.Id,
                InvoiceNumber = r.InvoiceNumber,
                InvoiceDate = r.InvoiceDate,
                CreatedAt = r.CreatedAt,
                AdjustmentType = string.IsNullOrWhiteSpace(r.AdjustmentType) ? "advance" : r.AdjustmentType,
                Balance = Math.Round(r.Balance + (r.PreviousBalance ?? 0m), 2),
                PreviousBalance = Math.Round(r.PreviousBalance ?? 0m, 2),
                ReceivedAdvance = isAdvance ? r.Advance : 0m
            };
        }).ToList();
    }

    private async Task<List<CustomerLedgerBuilder.ReceiptSource>> LoadReceiptSourcesAsync(long customerId, CancellationToken ct)
    {
        if (!await _receiptRepo.IsSchemaReadyAsync(ct))
            return new List<CustomerLedgerBuilder.ReceiptSource>();

        var rows = await _context.CustomerReceipts
            .AsNoTracking()
            .Include(r => r.Reversal)
            .Where(r => r.CustomerId == customerId)
            .Select(r => new CustomerLedgerBuilder.ReceiptSource
            {
                Id = r.Id,
                ReceiptNumber = r.ReceiptNumber,
                ReceiptDate = r.ReceiptDate,
                CreatedAt = r.CreatedAt,
                PaymentMethod = r.PaymentMethod,
                Amount = r.Amount,
                IsReversed = r.Status == "Reversed",
                ReversalDate = r.Reversal != null ? r.Reversal.ReversalDate : null,
                ReversalReference = r.Reversal != null ? r.Reversal.ReversalReference : null,
                ReversalReason = r.Reversal != null ? r.Reversal.ReversalReason : null
            })
            .ToListAsync(ct);

        return rows;
    }
}
