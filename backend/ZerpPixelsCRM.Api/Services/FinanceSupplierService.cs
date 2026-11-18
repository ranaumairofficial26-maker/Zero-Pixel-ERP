using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Read-only supplier financial query service for Finance Department → Purchases → Suppliers.
/// Reuses existing `suppliers`, `supplier_services`, `supplier_bills`, and `supplier_payments`.
/// </summary>
public class FinanceSupplierService : IFinanceSupplierService
{
    private readonly AppDbContext _context;

    public FinanceSupplierService(AppDbContext context)
    {
        _context = context;
    }

    public async Task<decimal> GetTotalPayablesAsync(CancellationToken ct = default)
    {
        var total = await _context.SupplierBills
            .AsNoTracking()
            .Where(b => b.Status != "Cancelled" && (b.TotalAmount - b.PaidAmount) > 0)
            .SumAsync(b => (decimal?)(b.TotalAmount - b.PaidAmount), ct) ?? 0m;

        return Math.Round(total, 2);
    }

    public async Task<List<string>> GetServiceCategoriesAsync(CancellationToken ct = default)
    {
        return await _context.SupplierServices
            .AsNoTracking()
            .Select(s => s.ServiceName)
            .Distinct()
            .OrderBy(s => s)
            .ToListAsync(ct);
    }

    public async Task<FinanceSupplierSummaryDto> GetSummaryAsync(
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);

        var totalSuppliers = await _context.Suppliers.AsNoTracking().CountAsync(ct);
        var activeSuppliers = await _context.Suppliers.AsNoTracking().CountAsync(s => s.Status == "Active", ct);

        var billsQuery = _context.SupplierBills.AsNoTracking().Where(b => b.Status != "Cancelled");
        var paymentsQuery = _context.SupplierPayments.AsNoTracking().Where(p => p.Status == "Posted");

        if (fromDate.HasValue)
        {
            var fromUtc = ToUtcStart(fromDate.Value);
            billsQuery = billsQuery.Where(b => b.BillDate >= fromUtc);
            paymentsQuery = paymentsQuery.Where(p => p.PaymentDate >= fromUtc);
        }

        if (toDate.HasValue)
        {
            var toExclusiveUtc = ToUtcEndExclusive(toDate.Value);
            billsQuery = billsQuery.Where(b => b.BillDate < toExclusiveUtc);
            paymentsQuery = paymentsQuery.Where(p => p.PaymentDate < toExclusiveUtc);
        }

        var periodBillsTotal = await billsQuery.SumAsync(b => (decimal?)b.TotalAmount, ct) ?? 0m;
        var periodPaymentsTotal = await paymentsQuery.SumAsync(p => (decimal?)p.Amount, ct) ?? 0m;

        // As-of-date outstanding & overdue payables across all eligible non-cancelled bills
        var outstandingPayables = await GetTotalPayablesAsync(ct);
        var todayLocal = CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow);
        var todayUtcEnd = ToUtcStart(todayLocal);

        var overduePayables = await _context.SupplierBills
            .AsNoTracking()
            .Where(b => b.Status != "Cancelled" && (b.TotalAmount - b.PaidAmount) > 0 && b.DueDate < todayUtcEnd)
            .SumAsync(b => (decimal?)(b.TotalAmount - b.PaidAmount), ct) ?? 0m;

        var scopeNote = (fromDate.HasValue || toDate.HasValue)
            ? "Purchase Bills & Payments reflect the selected date range; Outstanding & Overdue Payables reflect current as-of-date balances."
            : "All-time purchase bills & posted payments; Outstanding & Overdue Payables reflect current as-of-date balances.";

        return new FinanceSupplierSummaryDto
        {
            TotalSuppliers = totalSuppliers,
            ActiveSuppliers = activeSuppliers,
            TotalPurchaseBillsAmount = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = Math.Round(periodBillsTotal, 2)
            },
            TotalPaymentsAmount = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = Math.Round(periodPaymentsTotal, 2)
            },
            OutstandingPayables = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = Math.Round(outstandingPayables, 2)
            },
            OverduePayables = new FinanceMetricDto
            {
                Status = FinanceMetricStatus.Available,
                Value = Math.Round(overduePayables, 2)
            },
            ScopeNote = scopeNote
        };
    }

    public async Task<FinanceSupplierListResponse> GetSuppliersAsync(
        string? search,
        string? supplierStatus,
        string? financialStatus,
        string? serviceCategory,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? sortBy,
        bool isAscending,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _context.Suppliers
            .AsNoTracking()
            .Include(s => s.Services)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(s =>
                s.SupplierName.ToLower().Contains(term) ||
                (s.ContactPerson != null && s.ContactPerson.ToLower().Contains(term)) ||
                (s.Email != null && s.Email.ToLower().Contains(term)) ||
                (s.PhoneNumber != null && s.PhoneNumber.ToLower().Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(supplierStatus) && !supplierStatus.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var st = supplierStatus.Trim().ToLower();
            query = query.Where(s => s.Status.ToLower() == st);
        }

        if (!string.IsNullOrWhiteSpace(serviceCategory) && !serviceCategory.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var svc = serviceCategory.Trim().ToLower();
            query = query.Where(s => s.Services.Any(sv => sv.ServiceName.ToLower() == svc));
        }

        var todayUtcStart = ToUtcStart(CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow));

        DateTime? fromUtc = fromDate.HasValue ? ToUtcStart(fromDate.Value) : null;
        DateTime? toExclUtc = toDate.HasValue ? ToUtcEndExclusive(toDate.Value) : null;

        var projected = query.Select(s => new
        {
            s.Id,
            s.SupplierName,
            s.ContactPerson,
            s.PhoneNumber,
            s.Status,
            Services = s.Services.Select(sv => sv.ServiceName).ToList(),
            BillCount = _context.SupplierBills.Count(b => b.SupplierId == s.Id && b.Status != "Cancelled"),
            PeriodPurchases = _context.SupplierBills
                .Where(b => b.SupplierId == s.Id && b.Status != "Cancelled"
                            && (!fromUtc.HasValue || b.BillDate >= fromUtc.Value)
                            && (!toExclUtc.HasValue || b.BillDate < toExclUtc.Value))
                .Sum(b => (decimal?)b.TotalAmount) ?? 0m,
            PeriodPayments = _context.SupplierPayments
                .Where(p => p.SupplierId == s.Id && p.Status == "Posted"
                            && (!fromUtc.HasValue || p.PaymentDate >= fromUtc.Value)
                            && (!toExclUtc.HasValue || p.PaymentDate < toExclUtc.Value))
                .Sum(p => (decimal?)p.Amount) ?? 0m,
            OutstandingPayable = _context.SupplierBills
                .Where(b => b.SupplierId == s.Id && b.Status != "Cancelled" && (b.TotalAmount - b.PaidAmount) > 0)
                .Sum(b => (decimal?)(b.TotalAmount - b.PaidAmount)) ?? 0m,
            OverdueAmount = _context.SupplierBills
                .Where(b => b.SupplierId == s.Id && b.Status != "Cancelled" && (b.TotalAmount - b.PaidAmount) > 0 && b.DueDate < todayUtcStart)
                .Sum(b => (decimal?)(b.TotalAmount - b.PaidAmount)) ?? 0m
        });

        if (!string.IsNullOrWhiteSpace(financialStatus) && !financialStatus.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var fs = financialStatus.Trim().ToLowerInvariant();
            if (fs == "outstanding") projected = projected.Where(x => x.OutstandingPayable > 0);
            else if (fs == "settled") projected = projected.Where(x => x.BillCount > 0 && x.OutstandingPayable <= 0);
            else if (fs == "overdue") projected = projected.Where(x => x.OverdueAmount > 0);
        }

        var totalCount = await projected.CountAsync(ct);

        projected = (sortBy?.Trim().ToLowerInvariant()) switch
        {
            "outstanding" => isAscending ? projected.OrderBy(x => x.OutstandingPayable) : projected.OrderByDescending(x => x.OutstandingPayable),
            "purchases" => isAscending ? projected.OrderBy(x => x.PeriodPurchases) : projected.OrderByDescending(x => x.PeriodPurchases),
            "payments" => isAscending ? projected.OrderBy(x => x.PeriodPayments) : projected.OrderByDescending(x => x.PeriodPayments),
            _ => isAscending ? projected.OrderBy(x => x.SupplierName) : projected.OrderByDescending(x => x.SupplierName)
        };

        var rows = await projected
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = rows.Select(r =>
        {
            var outstanding = Math.Round(r.OutstandingPayable, 2);
            var overdue = Math.Round(r.OverdueAmount, 2);
            string finStatus;
            if (r.BillCount == 0) finStatus = "No Bills";
            else if (overdue > 0) finStatus = "Overdue";
            else if (outstanding > 0) finStatus = "Outstanding";
            else if (outstanding < 0) finStatus = "Credit";
            else finStatus = "Settled";

            return new FinanceSupplierListItemDto
            {
                SupplierId = r.Id,
                SupplierName = r.SupplierName,
                Services = r.Services,
                ContactPerson = r.ContactPerson,
                PhoneNumber = r.PhoneNumber,
                TotalPurchaseBills = Math.Round(r.PeriodPurchases, 2),
                TotalPaidAmount = Math.Round(r.PeriodPayments, 2),
                OutstandingPayable = outstanding,
                OverdueAmount = overdue,
                SupplierStatus = r.Status,
                FinancialStatus = finStatus
            };
        }).ToList();

        return new FinanceSupplierListResponse
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<FinanceSupplierProfileDto?> GetProfileAsync(long supplierId, CancellationToken ct = default)
    {
        var supplier = await _context.Suppliers
            .AsNoTracking()
            .Include(s => s.Services)
            .FirstOrDefaultAsync(s => s.Id == supplierId, ct);

        if (supplier == null) return null;

        var bills = await _context.SupplierBills
            .AsNoTracking()
            .Where(b => b.SupplierId == supplierId && b.Status != "Cancelled")
            .Select(b => new
            {
                b.Id,
                b.InternalBillNumber,
                b.BillDate,
                b.DueDate,
                b.TotalAmount,
                b.PaidAmount,
                b.Status
            })
            .ToListAsync(ct);

        var payments = await _context.SupplierPayments
            .AsNoTracking()
            .Where(p => p.SupplierId == supplierId)
            .Select(p => new
            {
                p.Id,
                p.PaymentNumber,
                p.PaymentDate,
                p.Amount,
                p.Status,
                p.ReversedAt
            })
            .ToListAsync(ct);

        var todayUtcStart = ToUtcStart(CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow));

        var totalPurchases = Math.Round(bills.Sum(b => b.TotalAmount), 2);
        var postedPayments = payments.Where(p => p.Status == "Posted").ToList();
        var totalPaid = Math.Round(postedPayments.Sum(p => p.Amount), 2);
        var outstanding = Math.Round(bills.Sum(b => Math.Max(0m, b.TotalAmount - b.PaidAmount)), 2);
        var overdue = Math.Round(bills.Where(b => (b.TotalAmount - b.PaidAmount) > 0 && b.DueDate < todayUtcStart).Sum(b => b.TotalAmount - b.PaidAmount), 2);

        var unpaidCount = bills.Count(b => b.PaidAmount <= 0 && b.TotalAmount > 0);
        var partialCount = bills.Count(b => b.PaidAmount > 0 && (b.TotalAmount - b.PaidAmount) > 0);
        var latestPayDate = postedPayments
            .OrderByDescending(p => p.PaymentDate)
            .Select(p => (DateTime?)p.PaymentDate)
            .FirstOrDefault();

        var recent = bills.Select(b => new SupplierRecentTxDto
            {
                Date = b.BillDate,
                TransactionType = "Purchase Bill",
                ReferenceNumber = b.InternalBillNumber,
                Amount = b.TotalAmount,
                Status = b.Status
            })
            .Concat(payments.Select(p => new SupplierRecentTxDto
            {
                Date = p.PaymentDate,
                TransactionType = p.Status == "Reversed" ? "Payment (Reversed)" : "Supplier Payment",
                ReferenceNumber = p.PaymentNumber,
                Amount = p.Amount,
                Status = p.Status
            }))
            .OrderByDescending(x => x.Date)
            .Take(8)
            .ToList();

        return new FinanceSupplierProfileDto
        {
            SupplierId = supplier.Id,
            SupplierName = supplier.SupplierName,
            ContactPerson = supplier.ContactPerson,
            PhoneNumber = supplier.PhoneNumber,
            Email = supplier.Email,
            Address = supplier.Address,
            LeadTimeWorkingDays = supplier.LeadTimeWorkingDays,
            SupplierStatus = supplier.Status,
            Services = supplier.Services.Select(s => s.ServiceName).OrderBy(s => s).ToList(),
            BankName = supplier.BankName,
            AccountName = supplier.AccountName,
            MaskedAccountNumber = MaskAccount(supplier.AccountNumberOrIban),
            TotalPurchaseAmount = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = totalPurchases },
            TotalPaidAmount = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = totalPaid },
            OutstandingPayable = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = outstanding },
            OverdueAmount = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = overdue },
            TotalEligibleBills = bills.Count,
            UnpaidBillCount = unpaidCount,
            PartiallyPaidBillCount = partialCount,
            LatestPaymentDate = latestPayDate.HasValue
                ? (latestPayDate.Value + CustomerLedgerBuilder.BusinessUtcOffset).ToString("dd MMM yyyy")
                : null,
            RecentTransactions = recent
        };
    }

    public async Task<SupplierLedgerStatementDto?> GetLedgerAsync(
        long supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? transactionType,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);

        var supplier = await _context.Suppliers
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == supplierId, ct);

        if (supplier == null) return null;

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var (bills, payments) = await LoadLedgerSourcesAsync(supplierId, ct);
        var built = SupplierLedgerBuilder.Build(bills, payments, fromDate, toDate, transactionType);

        var totalCount = built.PeriodEntries.Count;
        var pagedItems = built.PeriodEntries
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        var isFilteredSubset = !string.IsNullOrWhiteSpace(transactionType) &&
                               !transactionType.Equals("all", StringComparison.OrdinalIgnoreCase);

        return new SupplierLedgerStatementDto
        {
            SupplierId = supplier.Id,
            SupplierName = supplier.SupplierName,
            CoverageNote = SupplierLedgerBuilder.CoverageNote,
            FromDate = fromDate,
            ToDate = toDate,
            TransactionTypeFilter = isFilteredSubset ? transactionType : null,
            IsFilteredSubset = isFilteredSubset,
            OpeningPayable = built.OpeningPayable,
            TotalPeriodDebits = built.TotalDebits,
            TotalPeriodCredits = built.TotalCredits,
            ClosingPayable = built.ClosingPayable,
            Items = pagedItems,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<SupplierPurchaseHistoryResponse?> GetPurchaseBillsAsync(
        long supplierId,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        var exists = await _context.Suppliers.AsNoTracking().AnyAsync(s => s.Id == supplierId, ct);
        if (!exists) return null;

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _context.SupplierBills
            .AsNoTracking()
            .Where(b => b.SupplierId == supplierId);

        var totalCount = await query.CountAsync(ct);

        var rows = await query
            .OrderByDescending(b => b.BillDate)
            .ThenByDescending(b => b.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(b => new
            {
                b.Id,
                b.InternalBillNumber,
                b.SupplierInvoiceNumber,
                b.BillDate,
                b.DueDate,
                b.TotalAmount,
                b.PaidAmount,
                b.Status
            })
            .ToListAsync(ct);

        var todayDate = CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow);
        var items = rows.Select(b =>
        {
            var bal = Math.Round(b.TotalAmount - b.PaidAmount, 2);
            var isCancelled = b.Status == "Cancelled";
            string payStatus;
            if (isCancelled) payStatus = "Cancelled";
            else if (bal <= 0) payStatus = "Paid";
            else if (b.PaidAmount > 0) payStatus = "Partially Paid";
            else payStatus = "Unpaid";

            var docStatus = isCancelled
                ? "Cancelled"
                : (bal > 0 && CustomerLedgerBuilder.ToBusinessDate(b.DueDate) < todayDate ? "Overdue" : "Active");

            return new SupplierPurchaseHistoryDto
            {
                Id = b.Id,
                InternalBillNumber = b.InternalBillNumber,
                SupplierInvoiceNumber = b.SupplierInvoiceNumber,
                BillDate = b.BillDate,
                DueDate = b.DueDate,
                BillAmount = Math.Round(b.TotalAmount, 2),
                PaidAmount = Math.Round(b.PaidAmount, 2),
                OutstandingBalance = isCancelled ? 0m : bal,
                DocumentStatus = docStatus,
                PaymentStatus = payStatus
            };
        }).ToList();

        return new SupplierPurchaseHistoryResponse
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<SupplierPaymentHistoryResponse?> GetPaymentsAsync(
        long supplierId,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        var exists = await _context.Suppliers.AsNoTracking().AnyAsync(s => s.Id == supplierId, ct);
        if (!exists) return null;

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _context.SupplierPayments
            .AsNoTracking()
            .Include(p => p.SupplierBill)
            .Where(p => p.SupplierId == supplierId);

        var totalCount = await query.CountAsync(ct);

        var rows = await query
            .OrderByDescending(p => p.PaymentDate)
            .ThenByDescending(p => p.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = rows.Select(p => new SupplierPaymentHistoryDto
        {
            Id = p.Id,
            PaymentNumber = p.PaymentNumber,
            PaymentDate = p.PaymentDate,
            SupplierBillId = p.SupplierBillId,
            RelatedBillReference = p.SupplierBill?.InternalBillNumber ?? $"BILL-{p.SupplierBillId}",
            PaymentMethod = p.PaymentMethod,
            CompanyPayingAccount = "Accounting Integration Pending",
            TransactionReference = p.TransactionReference,
            PaidAmount = Math.Round(p.Amount, 2),
            PaymentStatus = p.Status
        }).ToList();

        return new SupplierPaymentHistoryResponse
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<SupplierFullStatementDto?> GetFullStatementAsync(
        long supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? transactionType,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);

        var profile = await GetProfileAsync(supplierId, ct);
        if (profile == null) return null;

        var (bills, payments) = await LoadLedgerSourcesAsync(supplierId, ct);
        var built = SupplierLedgerBuilder.Build(bills, payments, fromDate, toDate, transactionType);

        var isFilteredSubset = !string.IsNullOrWhiteSpace(transactionType) &&
                               !transactionType.Equals("all", StringComparison.OrdinalIgnoreCase);

        var ledger = new SupplierLedgerStatementDto
        {
            SupplierId = profile.SupplierId,
            SupplierName = profile.SupplierName,
            CoverageNote = SupplierLedgerBuilder.CoverageNote,
            FromDate = fromDate,
            ToDate = toDate,
            TransactionTypeFilter = isFilteredSubset ? transactionType : null,
            IsFilteredSubset = isFilteredSubset,
            OpeningPayable = built.OpeningPayable,
            TotalPeriodDebits = built.TotalDebits,
            TotalPeriodCredits = built.TotalCredits,
            ClosingPayable = built.ClosingPayable,
            Items = built.PeriodEntries,
            Page = 1,
            PageSize = built.PeriodEntries.Count == 0 ? 1 : built.PeriodEntries.Count,
            TotalCount = built.PeriodEntries.Count,
            TotalPages = 1
        };

        return new SupplierFullStatementDto
        {
            Supplier = profile,
            Ledger = ledger
        };
    }

    private async Task<(List<SupplierLedgerBuilder.BillSource> Bills, List<SupplierLedgerBuilder.PaymentSource> Payments)> LoadLedgerSourcesAsync(
        long supplierId,
        CancellationToken ct)
    {
        var bills = await _context.SupplierBills
            .AsNoTracking()
            .Where(b => b.SupplierId == supplierId && b.Status != "Cancelled")
            .Select(b => new SupplierLedgerBuilder.BillSource
            {
                Id = b.Id,
                InternalBillNumber = b.InternalBillNumber,
                SupplierInvoiceNumber = b.SupplierInvoiceNumber,
                BillDate = b.BillDate,
                CreatedAt = b.CreatedAt,
                TotalAmount = b.TotalAmount
            })
            .ToListAsync(ct);

        var payments = await _context.SupplierPayments
            .AsNoTracking()
            .Include(p => p.SupplierBill)
            .Where(p => p.SupplierId == supplierId)
            .Select(p => new SupplierLedgerBuilder.PaymentSource
            {
                Id = p.Id,
                PaymentNumber = p.PaymentNumber,
                PaymentDate = p.PaymentDate,
                CreatedAt = p.CreatedAt,
                PaymentMethod = p.PaymentMethod,
                RelatedBillNumber = p.SupplierBill != null ? p.SupplierBill.InternalBillNumber : $"BILL-{p.SupplierBillId}",
                Amount = p.Amount,
                IsReversed = p.Status == "Reversed",
                ReversedAt = p.ReversedAt,
                ReversalReason = p.ReversalReason
            })
            .ToListAsync(ct);

        return (bills, payments);
    }

    private static string? MaskAccount(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var clean = raw.Trim();
        if (clean.Length <= 4) return new string('*', clean.Length);
        return new string('*', clean.Length - 4) + clean[^4..];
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
