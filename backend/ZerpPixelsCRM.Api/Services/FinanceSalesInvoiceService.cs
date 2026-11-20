using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Read-only query service for Finance Department → Sales → Sales Invoices.
/// Reads from the authoritative `invoices`, `invoice_items`, and (when migrated) `customer_receipt_allocations`.
/// </summary>
public class FinanceSalesInvoiceService : IFinanceSalesInvoiceService
{
    private const string ReceivedLimitationNote =
        "Received amounts reflect invoice advances and recorded customer receipts.";

    private const string OverduePendingNote =
        "Due dates are not stored on invoices; overdue amounts require schema approval.";

    private readonly AppDbContext _context;
    private readonly IFinanceCustomerService _customerService;
    private readonly ICustomerReceiptRepository _receiptRepo;

    public FinanceSalesInvoiceService(
        AppDbContext context,
        IFinanceCustomerService customerService,
        ICustomerReceiptRepository receiptRepo)
    {
        _context = context;
        _customerService = customerService;
        _receiptRepo = receiptRepo;
    }

    public async Task<FinanceSalesInvoiceSummaryDto> GetSummaryAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentStatus,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);
        var receiptsReady = await _receiptRepo.IsSchemaReadyAsync(ct);

        var hasFilters = !string.IsNullOrWhiteSpace(search) ||
                         customerId.HasValue ||
                         fromDate.HasValue ||
                         toDate.HasValue ||
                         (!string.IsNullOrWhiteSpace(paymentStatus) && !paymentStatus.Equals("all", StringComparison.OrdinalIgnoreCase));

        var query = ApplyFilters(_context.Invoices.AsNoTracking(), search, customerId, fromDate, toDate, paymentStatus, receiptsReady);

        var rows = await query
            .Select(i => new
            {
                i.Id,
                i.Balance,
                i.PreviousBalance,
                i.Advance,
                i.AdjustmentType
            })
            .ToListAsync(ct);

        var invIds = rows.Select(r => r.Id).ToList();
        var allocMap = receiptsReady && invIds.Count > 0
            ? await _context.CustomerReceiptAllocations
                .AsNoTracking()
                .Where(a => invIds.Contains(a.InvoiceId) && a.Receipt != null && a.Receipt.Status == "Recorded")
                .GroupBy(a => a.InvoiceId)
                .Select(g => new { InvoiceId = g.Key, Paid = g.Sum(x => x.AllocatedAmount) })
                .ToDictionaryAsync(x => x.InvoiceId, x => x.Paid, ct)
            : new Dictionary<long, decimal>();

        decimal totalInvoiced = 0m;
        decimal totalReceived = 0m;
        decimal totalOutstanding = 0m;

        foreach (var r in rows)
        {
            var isAdv = IsAdvanceAdjustment(r.AdjustmentType);
            var invAdv = isAdv ? Math.Round(r.Advance, 2) : 0m;
            var recPaid = Math.Round(allocMap.GetValueOrDefault(r.Id, 0m), 2);
            var effectiveBal = Math.Round(r.Balance + (r.PreviousBalance ?? 0m), 2);
            var bal = Math.Round(effectiveBal - recPaid, 2);

            totalReceived += Math.Round(invAdv + recPaid, 2);
            totalInvoiced += Math.Round(effectiveBal + invAdv, 2);
            if (bal > 0) totalOutstanding += bal;
        }

        if (!hasFilters)
        {
            totalOutstanding = await _customerService.GetTotalReceivablesAsync(ct);
        }

        return new FinanceSalesInvoiceSummaryDto
        {
            TotalCount = rows.Count,
            TotalInvoicedAmount = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = Math.Round(totalInvoiced, 2)
            },
            TotalReceivedAmount = new FinanceMetricDto
            {
                Status = receiptsReady ? FinanceMetricStatus.Available : "Partial",
                Value = Math.Round(totalReceived, 2),
                Message = receiptsReady ? ReceivedLimitationNote : "Invoice advances only; Receipts migration pending."
            },
            TotalOutstandingBalance = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = Math.Round(totalOutstanding, 2),
                Message = hasFilters ? "Filtered scope." : ReceivedLimitationNote
            },
            TotalOverdueAmount = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.IntegrationPending,
                Value = null,
                Message = OverduePendingNote
            }
        };
    }

    public async Task<FinanceSalesInvoiceListResponse> GetInvoicesAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentStatus,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);
        var receiptsReady = await _receiptRepo.IsSchemaReadyAsync(ct);

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = ApplyFilters(_context.Invoices.AsNoTracking(), search, customerId, fromDate, toDate, paymentStatus, receiptsReady);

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
                i.CustomerId,
                i.CustomerName,
                i.CompanyName,
                i.Balance,
                i.PreviousBalance,
                i.Advance,
                i.AdjustmentType
            })
            .ToListAsync(ct);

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
            var isAdv = IsAdvanceAdjustment(r.AdjustmentType);
            var invAdv = isAdv ? Math.Round(r.Advance, 2) : 0m;
            var recPaid = Math.Round(allocMap.GetValueOrDefault(r.Id, 0m), 2);
            var received = Math.Round(invAdv + recPaid, 2);
            var effectiveBal = Math.Round(r.Balance + (r.PreviousBalance ?? 0m), 2);
            var outstanding = Math.Round(effectiveBal - recPaid, 2);
            var invoiceAmount = Math.Round(effectiveBal + invAdv, 2);

            return new FinanceSalesInvoiceListItemDto
            {
                Id = r.Id,
                InvoiceNumber = r.InvoiceNumber,
                InvoiceDate = r.InvoiceDate,
                DueDate = null,
                CustomerId = r.CustomerId,
                CustomerName = r.CustomerName,
                CompanyName = r.CompanyName,
                InvoiceAmount = invoiceAmount,
                ReceivedAmount = received,
                OutstandingBalance = outstanding,
                DocumentStatus = "Operational",
                PaymentStatus = DerivePaymentStatus(outstanding, received)
            };
        }).ToList();

        return new FinanceSalesInvoiceListResponse
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<FinanceSalesInvoiceDetailDto?> GetByIdAsync(long id, CancellationToken ct = default)
    {
        var invoice = await _context.Invoices
            .AsNoTracking()
            .Include(i => i.Items)
            .FirstOrDefaultAsync(i => i.Id == id, ct);

        if (invoice == null) return null;

        var receiptsReady = await _receiptRepo.IsSchemaReadyAsync(ct);
        decimal recPaid = 0m;
        if (receiptsReady)
        {
            recPaid = await _context.CustomerReceiptAllocations
                .AsNoTracking()
                .Where(a => a.InvoiceId == id && a.Receipt != null && a.Receipt.Status == "Recorded")
                .SumAsync(a => (decimal?)a.AllocatedAmount, ct) ?? 0m;
            recPaid = Math.Round(recPaid, 2);
        }

        var isAdv = IsAdvanceAdjustment(invoice.AdjustmentType);
        var invAdv = isAdv ? Math.Round(invoice.Advance, 2) : 0m;
        var received = Math.Round(invAdv + recPaid, 2);
        var effectiveBal = Math.Round(invoice.Balance + (invoice.PreviousBalance ?? 0m), 2);
        var outstanding = Math.Round(effectiveBal - recPaid, 2);
        var invoiceAmount = Math.Round(effectiveBal + invAdv, 2);

        return new FinanceSalesInvoiceDetailDto
        {
            Id = invoice.Id,
            InvoiceNumber = invoice.InvoiceNumber,
            InvoiceDate = invoice.InvoiceDate,
            DueDate = null,
            NtnNumber = invoice.NtnNumber,
            ClientPoNumber = invoice.ClientPoNumber,
            CustomerId = invoice.CustomerId,
            CustomerName = invoice.CustomerName,
            CompanyName = invoice.CompanyName,
            ContactNumber = invoice.ContactNumber,
            Email = invoice.Email,
            BillingAddress = invoice.BillingAddress,
            Subtotal = Math.Round(invoice.Total, 2),
            AdjustmentType = string.IsNullOrWhiteSpace(invoice.AdjustmentType) ? "advance" : invoice.AdjustmentType,
            AdjustmentRate = invoice.AdjustmentRate,
            AdjustmentAmount = Math.Round(invoice.Advance, 2),
            InvoiceAmount = invoiceAmount,
            ReceivedAmount = received,
            OutstandingBalance = outstanding,
            PreviousBalance = invoice.PreviousBalance,
            Notes = invoice.Notes,
            DocumentStatus = "Operational",
            PaymentStatus = DerivePaymentStatus(outstanding, received),
            CreatedAt = invoice.CreatedAt,
            UpdatedAt = invoice.UpdatedAt,
            Items = invoice.Items
                .OrderBy(item => item.SerialNumber)
                .Select(item => new InvoiceItemDto
                {
                    Id = item.Id,
                    InvoiceId = item.InvoiceId,
                    SerialNumber = item.SerialNumber,
                    GrNumber = item.GrNumber,
                    Description = item.Description,
                    Quantity = item.Quantity,
                    Rate = item.Rate,
                    Amount = item.Amount
                })
                .ToList()
        };
    }

    private IQueryable<Invoice> ApplyFilters(
        IQueryable<Invoice> query,
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentStatus,
        bool receiptsReady)
    {
        if (customerId.HasValue && customerId.Value > 0)
        {
            query = query.Where(i => i.CustomerId == customerId.Value);
        }

        if (fromDate.HasValue)
        {
            var fromUtc = DateTime.SpecifyKind(
                fromDate.Value.ToDateTime(TimeOnly.MinValue) - CustomerLedgerBuilder.BusinessUtcOffset,
                DateTimeKind.Utc);
            query = query.Where(i => i.InvoiceDate >= fromUtc);
        }

        if (toDate.HasValue)
        {
            var toExclusiveUtc = DateTime.SpecifyKind(
                toDate.Value.AddDays(1).ToDateTime(TimeOnly.MinValue) - CustomerLedgerBuilder.BusinessUtcOffset,
                DateTimeKind.Utc);
            query = query.Where(i => i.InvoiceDate < toExclusiveUtc);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(i =>
                i.InvoiceNumber.ToLower().Contains(term) ||
                i.CustomerName.ToLower().Contains(term) ||
                (i.CompanyName != null && i.CompanyName.ToLower().Contains(term)) ||
                i.Items.Any(it => it.GrNumber != null && it.GrNumber.ToLower().Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(paymentStatus))
        {
            var ps = paymentStatus.Trim().ToLowerInvariant();
            if (ps == "paid")
            {
                query = receiptsReady
                    ? query.Where(i => ((i.Balance + (i.PreviousBalance ?? 0m)) - (_context.CustomerReceiptAllocations
                        .Where(a => a.InvoiceId == i.Id && a.Receipt != null && a.Receipt.Status == "Recorded")
                        .Sum(a => (decimal?)a.AllocatedAmount) ?? 0m)) <= 0)
                    : query.Where(i => (i.Balance + (i.PreviousBalance ?? 0m)) <= 0);
            }
            else if (ps == "partially_paid" || ps == "partially paid")
            {
                query = receiptsReady
                    ? query.Where(i =>
                        ((i.Balance + (i.PreviousBalance ?? 0m)) - (_context.CustomerReceiptAllocations
                            .Where(a => a.InvoiceId == i.Id && a.Receipt != null && a.Receipt.Status == "Recorded")
                            .Sum(a => (decimal?)a.AllocatedAmount) ?? 0m)) > 0 &&
                        (((i.AdjustmentType == "advance" || string.IsNullOrEmpty(i.AdjustmentType)) && i.Advance > 0) ||
                         _context.CustomerReceiptAllocations.Any(a => a.InvoiceId == i.Id && a.Receipt != null && a.Receipt.Status == "Recorded")))
                    : query.Where(i =>
                        (i.Balance + (i.PreviousBalance ?? 0m)) > 0 &&
                        (i.AdjustmentType == "advance" || string.IsNullOrEmpty(i.AdjustmentType)) &&
                        i.Advance > 0);
            }
            else if (ps == "unpaid")
            {
                query = receiptsReady
                    ? query.Where(i =>
                        ((i.Balance + (i.PreviousBalance ?? 0m)) - (_context.CustomerReceiptAllocations
                            .Where(a => a.InvoiceId == i.Id && a.Receipt != null && a.Receipt.Status == "Recorded")
                            .Sum(a => (decimal?)a.AllocatedAmount) ?? 0m)) > 0 &&
                        !((i.AdjustmentType == "advance" || string.IsNullOrEmpty(i.AdjustmentType)) && i.Advance > 0) &&
                        !_context.CustomerReceiptAllocations.Any(a => a.InvoiceId == i.Id && a.Receipt != null && a.Receipt.Status == "Recorded"))
                    : query.Where(i =>
                        (i.Balance + (i.PreviousBalance ?? 0m)) > 0 &&
                        ((i.AdjustmentType != "advance" && !string.IsNullOrEmpty(i.AdjustmentType)) || i.Advance <= 0));
            }
        }

        return query;
    }

    private static bool IsAdvanceAdjustment(string? adjustmentType) =>
        string.IsNullOrWhiteSpace(adjustmentType) ||
        adjustmentType.Trim().Equals("advance", StringComparison.OrdinalIgnoreCase);

    private static string DerivePaymentStatus(decimal outstanding, decimal received)
    {
        if (outstanding <= 0) return "Paid";
        if (received > 0) return "Partially Paid";
        return "Unpaid";
    }

    private static void ValidateDateRange(DateOnly? fromDate, DateOnly? toDate)
    {
        if (fromDate.HasValue && toDate.HasValue && fromDate.Value > toDate.Value)
        {
            throw new ArgumentException("From Date cannot be later than To Date.");
        }
    }
}
