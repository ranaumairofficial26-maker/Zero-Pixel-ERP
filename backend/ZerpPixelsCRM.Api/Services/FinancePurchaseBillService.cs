using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Interfaces;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Read-only financial query service for Finance Department → Purchases → Purchase Bills.
/// Reuses `supplier_bills`, `supplier_bill_items`, `suppliers`, `purchase_orders`, `production_jobs`,
/// `printing_orders`, and `supplier_payments`, and delegates unfiltered AP to `IFinanceSupplierService`.
/// </summary>
public class FinancePurchaseBillService : IFinancePurchaseBillService
{
    private readonly AppDbContext _context;
    private readonly IFinanceSupplierService _supplierService;

    public FinancePurchaseBillService(AppDbContext context, IFinanceSupplierService supplierService)
    {
        _context = context;
        _supplierService = supplierService;
    }

    public async Task<FinancePurchaseBillSummaryDto> GetSummaryAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? documentStatus,
        string? paymentStatus,
        string? overdueFilter,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);

        var todayUtcStart = ToUtcStart(CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow));
        var hasFilters = !string.IsNullOrWhiteSpace(search) ||
                         supplierId.HasValue ||
                         fromDate.HasValue ||
                         toDate.HasValue ||
                         (!string.IsNullOrWhiteSpace(documentStatus) && !documentStatus.Equals("all", StringComparison.OrdinalIgnoreCase)) ||
                         (!string.IsNullOrWhiteSpace(paymentStatus) && !paymentStatus.Equals("all", StringComparison.OrdinalIgnoreCase)) ||
                         (!string.IsNullOrWhiteSpace(overdueFilter) && !overdueFilter.Equals("all", StringComparison.OrdinalIgnoreCase));

        var query = ApplyFilters(
            _context.SupplierBills.AsNoTracking(),
            search, supplierId, fromDate, toDate, documentStatus, paymentStatus, overdueFilter, todayUtcStart);

        var rows = await query
            .Select(b => new
            {
                b.TotalAmount,
                b.PaidAmount,
                b.DueDate,
                b.Status
            })
            .ToListAsync(ct);

        var eligible = rows.Where(r => r.Status != "Cancelled").ToList();
        var totalBills = Math.Round(eligible.Sum(r => r.TotalAmount), 2);
        var totalPaid = Math.Round(eligible.Sum(r => r.PaidAmount), 2);
        var outstanding = Math.Round(eligible.Sum(r => Math.Max(0m, r.TotalAmount - r.PaidAmount)), 2);
        var overdue = Math.Round(eligible
            .Where(r => (r.TotalAmount - r.PaidAmount) > 0 && r.DueDate < todayUtcStart)
            .Sum(r => r.TotalAmount - r.PaidAmount), 2);

        if (!hasFilters)
        {
            outstanding = await _supplierService.GetTotalPayablesAsync(ct);
        }

        int unpaidCount = eligible.Count(r => r.PaidAmount <= 0 && r.TotalAmount > 0);
        int partialCount = eligible.Count(r => r.PaidAmount > 0 && (r.TotalAmount - r.PaidAmount) > 0);
        int paidCount = eligible.Count(r => (r.TotalAmount - r.PaidAmount) <= 0);

        return new FinancePurchaseBillSummaryDto
        {
            TotalPurchaseBillsAmount = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = totalBills },
            TotalPaidAmount = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = totalPaid },
            OutstandingPayables = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = outstanding },
            OverdueAmount = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = overdue },
            TotalBillCount = eligible.Count,
            UnpaidBillCount = unpaidCount,
            PartiallyPaidBillCount = partialCount,
            PaidBillCount = paidCount,
            ScopeNote = hasFilters
                ? "Summary reflects currently applied filters (excluding Cancelled bills from liability totals)."
                : "All eligible non-cancelled Supplier Bills."
        };
    }

    public async Task<FinancePurchaseBillListResponse> GetBillsAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? documentStatus,
        string? paymentStatus,
        string? overdueFilter,
        string? sortBy,
        bool isAscending,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var todayUtcStart = ToUtcStart(CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow));

        var query = ApplyFilters(
            _context.SupplierBills.AsNoTracking(),
            search, supplierId, fromDate, toDate, documentStatus, paymentStatus, overdueFilter, todayUtcStart);

        var totalCount = await query.CountAsync(ct);

        query = (sortBy?.Trim().ToLowerInvariant()) switch
        {
            "amount" => isAscending ? query.OrderBy(b => b.TotalAmount) : query.OrderByDescending(b => b.TotalAmount),
            "outstanding" => isAscending ? query.OrderBy(b => b.TotalAmount - b.PaidAmount) : query.OrderByDescending(b => b.TotalAmount - b.PaidAmount),
            "duedate" => isAscending ? query.OrderBy(b => b.DueDate) : query.OrderByDescending(b => b.DueDate),
            _ => isAscending
                ? query.OrderBy(b => b.BillDate).ThenBy(b => b.Id)
                : query.OrderByDescending(b => b.BillDate).ThenByDescending(b => b.Id)
        };

        var rows = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(b => new
            {
                b.Id,
                b.InternalBillNumber,
                b.SupplierInvoiceNumber,
                b.SupplierId,
                SupplierName = b.Supplier != null ? b.Supplier.SupplierName : string.Empty,
                b.BillDate,
                b.DueDate,
                b.PurchaseOrderId,
                PurchaseOrderNumber = b.PurchaseOrder != null ? b.PurchaseOrder.PoNumber : null,
                ProductionJobNumber = b.PurchaseOrder != null && b.PurchaseOrder.ProjectJob != null ? b.PurchaseOrder.ProjectJob.JobNumber : null,
                PrintingOrderNumber = b.PurchaseOrder != null && b.PurchaseOrder.ProjectJob != null && b.PurchaseOrder.ProjectJob.Order != null ? b.PurchaseOrder.ProjectJob.Order.OrderNumber : null,
                b.TotalAmount,
                b.PaidAmount,
                b.Status
            })
            .ToListAsync(ct);

        var todayDate = CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow);
        var items = rows.Select(r =>
        {
            var isCancelled = r.Status == "Cancelled";
            var outstanding = isCancelled ? 0m : Math.Round(r.TotalAmount - r.PaidAmount, 2);
            var docStatus = isCancelled
                ? "Cancelled"
                : (outstanding > 0 && CustomerLedgerBuilder.ToBusinessDate(r.DueDate) < todayDate ? "Overdue" : "Active");
            var payStatus = DerivePaymentStatus(isCancelled, r.TotalAmount, r.PaidAmount);

            return new FinancePurchaseBillListItemDto
            {
                Id = r.Id,
                InternalBillNumber = r.InternalBillNumber,
                SupplierInvoiceNumber = r.SupplierInvoiceNumber,
                SupplierId = r.SupplierId,
                SupplierName = r.SupplierName,
                BillDate = r.BillDate,
                DueDate = r.DueDate,
                PurchaseOrderId = r.PurchaseOrderId,
                PurchaseOrderNumber = r.PurchaseOrderNumber,
                ProductionJobNumber = r.ProductionJobNumber,
                PrintingOrderNumber = r.PrintingOrderNumber,
                BillAmount = Math.Round(r.TotalAmount, 2),
                PaidAmount = Math.Round(r.PaidAmount, 2),
                OutstandingBalance = outstanding,
                DocumentStatus = docStatus,
                PaymentStatus = payStatus
            };
        }).ToList();

        return new FinancePurchaseBillListResponse
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<List<FinancePurchaseBillListItemDto>> GetBillsForExportAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? documentStatus,
        string? paymentStatus,
        string? overdueFilter,
        CancellationToken ct = default)
    {
        var full = await GetBillsAsync(
            search, supplierId, fromDate, toDate, documentStatus, paymentStatus, overdueFilter,
            "billdate", false, 1, 5000, ct);
        return full.Items;
    }

    public async Task<FinancePurchaseBillDetailDto?> GetByIdAsync(long id, CancellationToken ct = default)
    {
        var bill = await _context.SupplierBills
            .AsNoTracking()
            .Include(b => b.Supplier)
            .Include(b => b.PurchaseOrder)
                .ThenInclude(po => po!.ProjectJob)
                    .ThenInclude(job => job!.Order)
            .Include(b => b.Items)
            .FirstOrDefaultAsync(b => b.Id == id, ct);

        if (bill == null) return null;

        var payments = await _context.SupplierPayments
            .AsNoTracking()
            .Where(p => p.SupplierBillId == id)
            .OrderByDescending(p => p.PaymentDate)
            .ThenByDescending(p => p.Id)
            .Select(p => new PurchaseBillPaymentItemDto
            {
                Id = p.Id,
                PaymentNumber = p.PaymentNumber,
                PaymentDate = p.PaymentDate,
                PaymentMethod = p.PaymentMethod,
                TransactionReference = p.TransactionReference,
                Amount = p.Amount,
                Status = p.Status
            })
            .ToListAsync(ct);

        var isCancelled = bill.Status == "Cancelled";
        var outstanding = isCancelled ? 0m : Math.Round(bill.TotalAmount - bill.PaidAmount, 2);
        var todayDate = CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow);
        var isOverdue = !isCancelled && outstanding > 0 && CustomerLedgerBuilder.ToBusinessDate(bill.DueDate) < todayDate;

        return new FinancePurchaseBillDetailDto
        {
            Id = bill.Id,
            InternalBillNumber = bill.InternalBillNumber,
            SupplierInvoiceNumber = bill.SupplierInvoiceNumber,
            BillDate = bill.BillDate,
            DueDate = bill.DueDate,
            Description = bill.Description,
            SupplierId = bill.SupplierId,
            SupplierName = bill.Supplier?.SupplierName ?? string.Empty,
            SupplierContactPerson = bill.Supplier?.ContactPerson,
            SupplierPhone = bill.Supplier?.PhoneNumber,
            SupplierEmail = bill.Supplier?.Email,
            SupplierAddress = bill.Supplier?.Address,
            PurchaseOrderId = bill.PurchaseOrderId,
            PurchaseOrderNumber = bill.PurchaseOrder?.PoNumber,
            ProductionJobId = bill.PurchaseOrder?.ProjectJobId,
            ProductionJobNumber = bill.PurchaseOrder?.ProjectJob?.JobNumber,
            PrintingOrderId = bill.PurchaseOrder?.ProjectJob?.OrderId,
            PrintingOrderNumber = bill.PurchaseOrder?.ProjectJob?.Order?.OrderNumber,
            Subtotal = Math.Round(bill.TotalAmount, 2),
            BillAmount = Math.Round(bill.TotalAmount, 2),
            PaidAmount = Math.Round(bill.PaidAmount, 2),
            OutstandingBalance = outstanding,
            OverdueAmount = isOverdue ? outstanding : 0m,
            DocumentStatus = isCancelled ? "Cancelled" : (isOverdue ? "Overdue" : "Active"),
            PaymentStatus = DerivePaymentStatus(isCancelled, bill.TotalAmount, bill.PaidAmount),
            CreatedAt = bill.CreatedAt,
            UpdatedAt = bill.UpdatedAt,
            CancelledAt = bill.CancelledAt,
            Items = bill.Items
                .OrderBy(i => i.SerialNumber)
                .Select(i => new SupplierBillItemDto
                {
                    Id = i.Id,
                    SerialNumber = i.SerialNumber,
                    Description = i.Description,
                    Quantity = i.Quantity,
                    Rate = i.Rate,
                    Amount = i.Amount
                })
                .ToList(),
            Payments = payments
        };
    }

    private static IQueryable<SupplierBill> ApplyFilters(
        IQueryable<SupplierBill> query,
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? documentStatus,
        string? paymentStatus,
        string? overdueFilter,
        DateTime todayUtcStart)
    {
        if (supplierId.HasValue && supplierId.Value > 0)
            query = query.Where(b => b.SupplierId == supplierId.Value);

        if (fromDate.HasValue)
            query = query.Where(b => b.BillDate >= ToUtcStart(fromDate.Value));

        if (toDate.HasValue)
            query = query.Where(b => b.BillDate < ToUtcEndExclusive(toDate.Value));

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(b =>
                b.InternalBillNumber.ToLower().Contains(term) ||
                b.SupplierInvoiceNumber.ToLower().Contains(term) ||
                (b.Supplier != null && b.Supplier.SupplierName.ToLower().Contains(term)) ||
                (b.PurchaseOrder != null && b.PurchaseOrder.PoNumber.ToLower().Contains(term)) ||
                (b.PurchaseOrder != null && b.PurchaseOrder.ProjectJob != null && b.PurchaseOrder.ProjectJob.JobNumber.ToLower().Contains(term)) ||
                (b.PurchaseOrder != null && b.PurchaseOrder.ProjectJob != null && b.PurchaseOrder.ProjectJob.Order != null && b.PurchaseOrder.ProjectJob.Order.OrderNumber.ToLower().Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(documentStatus) && !documentStatus.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var ds = documentStatus.Trim().ToLowerInvariant();
            if (ds == "cancelled" || ds == "void") query = query.Where(b => b.Status == "Cancelled");
            else if (ds == "overdue") query = query.Where(b => b.Status != "Cancelled" && (b.TotalAmount - b.PaidAmount) > 0 && b.DueDate < todayUtcStart);
            else if (ds == "finalized" || ds == "active") query = query.Where(b => b.Status != "Cancelled");
        }

        if (!string.IsNullOrWhiteSpace(paymentStatus) && !paymentStatus.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var ps = paymentStatus.Trim().ToLowerInvariant();
            if (ps == "cancelled") query = query.Where(b => b.Status == "Cancelled");
            else if (ps == "paid") query = query.Where(b => b.Status != "Cancelled" && (b.TotalAmount - b.PaidAmount) <= 0);
            else if (ps == "partially_paid" || ps == "partially paid") query = query.Where(b => b.Status != "Cancelled" && b.PaidAmount > 0 && (b.TotalAmount - b.PaidAmount) > 0);
            else if (ps == "unpaid") query = query.Where(b => b.Status != "Cancelled" && b.PaidAmount <= 0 && b.TotalAmount > 0);
        }

        if (!string.IsNullOrWhiteSpace(overdueFilter) && !overdueFilter.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var ov = overdueFilter.Trim().ToLowerInvariant();
            if (ov == "overdue" || ov == "overdueonly") query = query.Where(b => b.Status != "Cancelled" && (b.TotalAmount - b.PaidAmount) > 0 && b.DueDate < todayUtcStart);
            else if (ov == "not_due" || ov == "notoverdue") query = query.Where(b => b.Status != "Cancelled" && ((b.TotalAmount - b.PaidAmount) <= 0 || b.DueDate >= todayUtcStart));
        }

        return query;
    }

    private static string DerivePaymentStatus(bool isCancelled, decimal total, decimal paid)
    {
        if (isCancelled) return "Cancelled";
        if ((total - paid) <= 0) return "Paid";
        if (paid > 0) return "Partially Paid";
        return "Unpaid";
    }

    private static DateTime ToUtcStart(DateOnly d) =>
        DateTime.SpecifyKind(d.ToDateTime(TimeOnly.MinValue) - CustomerLedgerBuilder.BusinessUtcOffset, DateTimeKind.Utc);

    private static DateTime ToUtcEndExclusive(DateOnly d) =>
        DateTime.SpecifyKind(d.AddDays(1).ToDateTime(TimeOnly.MinValue) - CustomerLedgerBuilder.BusinessUtcOffset, DateTimeKind.Utc);

    private static void ValidateDateRange(DateOnly? fromDate, DateOnly? toDate)
    {
        if (fromDate.HasValue && toDate.HasValue && fromDate.Value > toDate.Value)
            throw new ArgumentException("From Date cannot be later than To Date.");
    }
}
