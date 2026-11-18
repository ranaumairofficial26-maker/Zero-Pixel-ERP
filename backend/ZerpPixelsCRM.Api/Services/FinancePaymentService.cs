using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Utils;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Read-only query service for Finance Department → Purchases → Payments.
/// Uses the authoritative `supplier_payments`, `supplier_bills`, `suppliers`, and `purchase_orders` tables.
/// </summary>
public class FinancePaymentService : IFinancePaymentService
{
    private readonly AppDbContext _context;
    private readonly IFinanceSupplierService _supplierService;

    public FinancePaymentService(AppDbContext context, IFinanceSupplierService supplierService)
    {
        _context = context;
        _supplierService = supplierService;
    }

    public async Task<FinancePaymentSummaryDto> GetSummaryAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentMethod,
        string? status,
        string? payingAccount,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);

        var todayDate = CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow);
        var todayUtcStart = ToUtcStart(todayDate);
        var monthStartLocal = new DateOnly(todayDate.Year, todayDate.Month, 1);
        var monthStartUtc = ToUtcStart(monthStartLocal);
        var nextMonthStartUtc = ToUtcStart(monthStartLocal.AddMonths(1));

        var hasFilters = !string.IsNullOrWhiteSpace(search) ||
                         (supplierId.HasValue && supplierId.Value > 0) ||
                         fromDate.HasValue ||
                         toDate.HasValue ||
                         (!string.IsNullOrWhiteSpace(paymentMethod) && !paymentMethod.Equals("all", StringComparison.OrdinalIgnoreCase)) ||
                         (!string.IsNullOrWhiteSpace(status) && !status.Equals("all", StringComparison.OrdinalIgnoreCase)) ||
                         (!string.IsNullOrWhiteSpace(payingAccount) && !payingAccount.Equals("all", StringComparison.OrdinalIgnoreCase));

        var query = ApplyFilters(
            _context.SupplierPayments.AsNoTracking(),
            search, supplierId, fromDate, toDate, paymentMethod, status, payingAccount);

        var rows = await query
            .Select(p => new
            {
                p.Amount,
                p.PaymentMethod,
                p.PaymentDate,
                p.Status
            })
            .ToListAsync(ct);

        var posted = rows.Where(r => r.Status == "Posted").ToList();
        var reversed = rows.Where(r => r.Status == "Reversed").ToList();

        var totalValidPaid = Math.Round(posted.Sum(r => r.Amount), 2);
        var cashRows = posted.Where(r => string.Equals(r.PaymentMethod, "Cash", StringComparison.OrdinalIgnoreCase)).ToList();
        var bankRows = posted.Where(r => string.Equals(r.PaymentMethod, "Bank Transfer", StringComparison.OrdinalIgnoreCase)).ToList();
        var chequeRows = posted.Where(r => string.Equals(r.PaymentMethod, "Cheque", StringComparison.OrdinalIgnoreCase)).ToList();

        // Paid This Month (current business month in PKT)
        var monthQuery = _context.SupplierPayments
            .AsNoTracking()
            .Where(p => p.PaymentDate >= monthStartUtc && p.PaymentDate < nextMonthStartUtc);
        if (supplierId.HasValue && supplierId.Value > 0)
            monthQuery = monthQuery.Where(p => p.SupplierId == supplierId.Value);

        var monthRows = await monthQuery
            .Select(p => new { p.Amount, p.Status })
            .ToListAsync(ct);

        var netPaidThisMonth = Math.Round(monthRows.Where(r => r.Status == "Posted").Sum(r => r.Amount), 2);
        var reversedThisMonth = Math.Round(monthRows.Where(r => r.Status == "Reversed").Sum(r => r.Amount), 2);
        var grossPaidThisMonth = Math.Round(netPaidThisMonth + reversedThisMonth, 2);

        // Authoritative Outstanding Payables & Overdue Payables (as-of-date from supplier_bills)
        var billsQuery = _context.SupplierBills
            .AsNoTracking()
            .Where(b => b.Status != "Cancelled");
        if (supplierId.HasValue && supplierId.Value > 0)
            billsQuery = billsQuery.Where(b => b.SupplierId == supplierId.Value);

        var openBills = await billsQuery
            .Select(b => new { b.TotalAmount, b.PaidAmount, b.DueDate })
            .ToListAsync(ct);

        decimal outstandingPayables;
        if (!supplierId.HasValue || supplierId.Value <= 0)
        {
            outstandingPayables = await _supplierService.GetTotalPayablesAsync(ct);
        }
        else
        {
            outstandingPayables = Math.Round(openBills.Sum(b => Math.Max(0m, b.TotalAmount - b.PaidAmount)), 2);
        }

        var overduePayables = Math.Round(openBills
            .Where(b => (b.TotalAmount - b.PaidAmount) > 0 && b.DueDate < todayUtcStart)
            .Sum(b => b.TotalAmount - b.PaidAmount), 2);

        return new FinancePaymentSummaryDto
        {
            TotalSupplierPayments = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = totalValidPaid },
            PaidThisMonth = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = netPaidThisMonth },
            GrossPaidThisMonth = grossPaidThisMonth,
            ReversedThisMonth = reversedThisMonth,
            OutstandingPayables = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = outstandingPayables },
            OverduePayables = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = overduePayables },
            TotalPaymentTransactions = posted.Count,
            CashPayments = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = Math.Round(cashRows.Sum(r => r.Amount), 2) },
            CashPaymentCount = cashRows.Count,
            BankTransferPayments = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = Math.Round(bankRows.Sum(r => r.Amount), 2) },
            BankTransferPaymentCount = bankRows.Count,
            ChequePayments = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = Math.Round(chequeRows.Sum(r => r.Amount), 2) },
            ChequePaymentCount = chequeRows.Count,
            ReversedPaymentTransactions = reversed.Count,
            ReversedPaymentsAmount = Math.Round(reversed.Sum(r => r.Amount), 2),
            ScopeNote = hasFilters
                ? "Payment totals reflect active filters (Reversed transactions excluded from valid settlement totals). Outstanding & Overdue Payables reflect current as-of-date balances."
                : "All valid Posted Supplier Payments. Reversed payments are tracked separately and excluded from net settlement totals."
        };
    }

    public async Task<FinancePaymentListResponse> GetPaymentsAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentMethod,
        string? status,
        string? payingAccount,
        string? sortBy,
        bool isAscending,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = ApplyFilters(
            _context.SupplierPayments
                .AsNoTracking()
                .Include(p => p.Supplier)
                .Include(p => p.SupplierBill)
                    .ThenInclude(b => b!.PurchaseOrder),
            search, supplierId, fromDate, toDate, paymentMethod, status, payingAccount);

        var totalCount = await query.CountAsync(ct);

        query = (sortBy?.ToLowerInvariant()) switch
        {
            "paymentnumber" => isAscending ? query.OrderBy(p => p.PaymentNumber).ThenBy(p => p.Id) : query.OrderByDescending(p => p.PaymentNumber).ThenByDescending(p => p.Id),
            "suppliername" => isAscending ? query.OrderBy(p => p.Supplier!.SupplierName).ThenBy(p => p.Id) : query.OrderByDescending(p => p.Supplier!.SupplierName).ThenByDescending(p => p.Id),
            "amount" => isAscending ? query.OrderBy(p => p.Amount).ThenBy(p => p.Id) : query.OrderByDescending(p => p.Amount).ThenByDescending(p => p.Id),
            "paymentmethod" => isAscending ? query.OrderBy(p => p.PaymentMethod).ThenBy(p => p.Id) : query.OrderByDescending(p => p.PaymentMethod).ThenByDescending(p => p.Id),
            _ => isAscending ? query.OrderBy(p => p.PaymentDate).ThenBy(p => p.CreatedAt).ThenBy(p => p.Id) : query.OrderByDescending(p => p.PaymentDate).ThenByDescending(p => p.CreatedAt).ThenByDescending(p => p.Id)
        };

        var entities = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = entities.Select(MapToListItem).ToList();

        return new FinancePaymentListResponse
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<List<FinancePaymentListItemDto>> GetPaymentsForExportAsync(
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentMethod,
        string? status,
        string? payingAccount,
        CancellationToken ct = default)
    {
        ValidateDateRange(fromDate, toDate);

        var entities = await ApplyFilters(
                _context.SupplierPayments
                    .AsNoTracking()
                    .Include(p => p.Supplier)
                    .Include(p => p.SupplierBill)
                        .ThenInclude(b => b!.PurchaseOrder),
                search, supplierId, fromDate, toDate, paymentMethod, status, payingAccount)
            .OrderByDescending(p => p.PaymentDate)
            .ThenByDescending(p => p.CreatedAt)
            .ThenByDescending(p => p.Id)
            .ToListAsync(ct);

        return entities.Select(MapToListItem).ToList();
    }

    public async Task<FinancePaymentDetailDto?> GetByIdAsync(long id, CancellationToken ct = default)
    {
        var payment = await _context.SupplierPayments
            .AsNoTracking()
            .Include(p => p.Supplier)
            .Include(p => p.SupplierBill)
                .ThenInclude(b => b!.PurchaseOrder)
            .FirstOrDefaultAsync(p => p.Id == id, ct);

        if (payment == null) return null;

        var bill = payment.SupplierBill;
        var billTotal = Math.Round(bill?.TotalAmount ?? 0m, 2);
        var currentBillPaid = Math.Round(bill?.PaidAmount ?? 0m, 2);
        var currentLiveBalance = bill?.Status == "Cancelled" ? 0m : Math.Max(0m, Math.Round(billTotal - currentBillPaid, 2));

        // Calculate verified prior settlements on this bill before this payment
        decimal priorSettled = 0m;
        if (bill != null)
        {
            var allPostedForBill = await _context.SupplierPayments
                .AsNoTracking()
                .Where(p => p.SupplierBillId == bill.Id && p.Status == "Posted")
                .OrderBy(p => p.PaymentDate)
                .ThenBy(p => p.CreatedAt)
                .ThenBy(p => p.Id)
                .Select(p => new { p.Id, p.Amount })
                .ToListAsync(ct);

            foreach (var p in allPostedForBill)
            {
                if (p.Id == payment.Id) break;
                priorSettled += p.Amount;
            }
            priorSettled = Math.Round(priorSettled, 2);
        }

        var isReversed = string.Equals(payment.Status, "Reversed", StringComparison.OrdinalIgnoreCase);
        var effectiveAllocation = isReversed ? 0m : Math.Round(payment.Amount, 2);
        var remainingAfterThis = Math.Max(0m, Math.Round(billTotal - priorSettled - effectiveAllocation, 2));

        return new FinancePaymentDetailDto
        {
            Id = payment.Id,
            PaymentNumber = payment.PaymentNumber,
            PaymentDate = payment.PaymentDate,
            Amount = Math.Round(payment.Amount, 2),
            AmountInWords = ConvertAmountToWords(payment.Amount),
            PaymentMethod = payment.PaymentMethod,
            Status = payment.Status,
            SupplierId = payment.SupplierId,
            SupplierName = payment.Supplier?.SupplierName ?? "Unknown Supplier",
            SupplierContactPerson = payment.Supplier?.ContactPerson,
            SupplierPhone = payment.Supplier?.PhoneNumber,
            SupplierEmail = payment.Supplier?.Email,
            SupplierAddress = payment.Supplier?.Address,
            SupplierStatus = payment.Supplier?.Status ?? "Active",
            PaymentAccountReference = MaskAccount(payment.PaymentAccountReference),
            TransactionReference = payment.TransactionReference,
            Notes = payment.Notes,
            CompanyAccountMappingStatus = "Accounting Integration Pending",
            SupplierBillId = payment.SupplierBillId,
            InternalBillNumber = bill?.InternalBillNumber ?? string.Empty,
            SupplierInvoiceNumber = bill?.SupplierInvoiceNumber ?? string.Empty,
            PurchaseOrderNumber = bill?.PurchaseOrder?.PoNumber,
            BillDescription = bill?.Description,
            BillDate = bill?.BillDate ?? payment.PaymentDate,
            DueDate = bill?.DueDate ?? payment.PaymentDate,
            OriginalBillAmount = billTotal,
            PriorSettledAmount = priorSettled,
            AllocatedPaymentAmount = Math.Round(payment.Amount, 2),
            RemainingBalanceAfterPayment = remainingAfterThis,
            CurrentLiveBillBalance = currentLiveBalance,
            CurrentBillStatus = bill?.Status ?? string.Empty,
            AttachmentsStatus = "Attachments Integration Pending",
            AccountingStatus = "Accounting Integration Pending",
            CreatedBy = payment.CreatedBy,
            CreatedAt = payment.CreatedAt,
            UpdatedAt = payment.UpdatedAt,
            ReversalReason = payment.ReversalReason,
            ReversedAt = payment.ReversedAt,
            ReversedBy = payment.ReversedBy,
            RecordIntegrityHash = payment.RecordIntegrityHash,
            IsIntegrityVerified = SecurityHashHelper.VerifySupplierPaymentIntegrity(payment)
        };
    }

    public async Task<SupplierPaymentFormContextDto?> GetSupplierOutstandingBillsAsync(long supplierId, CancellationToken ct = default)
    {
        var supplier = await _context.Suppliers
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == supplierId, ct);

        if (supplier == null) return null;

        var bills = await _context.SupplierBills
            .AsNoTracking()
            .Include(b => b.PurchaseOrder)
            .Where(b => b.SupplierId == supplierId && b.Status != "Cancelled" && (b.TotalAmount - b.PaidAmount) > 0)
            .OrderBy(b => b.DueDate)
            .ThenBy(b => b.BillDate)
            .ThenBy(b => b.Id)
            .ToListAsync(ct);

        var todayDate = CustomerLedgerBuilder.ToBusinessDate(DateTime.UtcNow);
        var items = bills.Select(b =>
        {
            var total = Math.Round(b.TotalAmount, 2);
            var paid = Math.Round(b.PaidAmount, 2);
            var balance = Math.Round(total - paid, 2);
            var dueLocal = CustomerLedgerBuilder.ToBusinessDate(b.DueDate);
            var daysOverdue = dueLocal < todayDate ? todayDate.DayNumber - dueLocal.DayNumber : 0;

            return new SupplierOutstandingBillDto
            {
                BillId = b.Id,
                InternalBillNumber = b.InternalBillNumber,
                SupplierInvoiceNumber = b.SupplierInvoiceNumber,
                PurchaseOrderNumber = b.PurchaseOrder?.PoNumber,
                BillDate = b.BillDate,
                DueDate = b.DueDate,
                OriginalBillAmount = total,
                ValidPaidAmount = paid,
                OutstandingBalance = balance,
                PaymentStatus = paid > 0 ? "Partially Paid" : "Unpaid",
                IsOverdue = daysOverdue > 0,
                DaysOverdue = daysOverdue
            };
        }).ToList();

        return new SupplierPaymentFormContextDto
        {
            SupplierId = supplier.Id,
            SupplierName = supplier.SupplierName,
            ContactPerson = supplier.ContactPerson,
            PhoneNumber = supplier.PhoneNumber,
            SupplierStatus = supplier.Status,
            ReceivingBankName = supplier.BankName,
            ReceivingAccountTitle = supplier.AccountName,
            MaskedReceivingAccountNumber = MaskAccount(supplier.AccountNumberOrIban),
            TotalOutstandingPayable = Math.Round(items.Sum(i => i.OutstandingBalance), 2),
            OutstandingBills = items
        };
    }

    public async Task<List<string>> GetPayingAccountsAsync(CancellationToken ct = default)
    {
        var raw = await _context.SupplierPayments
            .AsNoTracking()
            .Where(p => p.PaymentAccountReference != null && p.PaymentAccountReference != "")
            .Select(p => p.PaymentAccountReference!)
            .Distinct()
            .ToListAsync(ct);

        return raw
            .Select(a => MaskAccount(a) ?? a)
            .Where(a => !string.IsNullOrWhiteSpace(a))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(a => a)
            .ToList();
    }

    private static FinancePaymentListItemDto MapToListItem(SupplierPayment p)
    {
        var isReversed = string.Equals(p.Status, "Reversed", StringComparison.OrdinalIgnoreCase);
        var amt = Math.Round(p.Amount, 2);

        return new FinancePaymentListItemDto
        {
            Id = p.Id,
            PaymentNumber = p.PaymentNumber,
            PaymentDate = p.PaymentDate,
            SupplierId = p.SupplierId,
            SupplierName = p.Supplier?.SupplierName ?? "Unknown Supplier",
            SupplierStatus = p.Supplier?.Status ?? "Active",
            SupplierBillId = p.SupplierBillId,
            InternalBillNumber = p.SupplierBill?.InternalBillNumber ?? string.Empty,
            SupplierInvoiceNumber = p.SupplierBill?.SupplierInvoiceNumber ?? string.Empty,
            PurchaseOrderNumber = p.SupplierBill?.PurchaseOrder?.PoNumber,
            PaymentMethod = p.PaymentMethod,
            PaymentAccountReference = MaskAccount(p.PaymentAccountReference),
            TransactionReference = p.TransactionReference,
            Amount = amt,
            ReversalAmount = isReversed ? amt : 0m,
            NetEffectiveAmount = isReversed ? 0m : amt,
            Status = p.Status,
            ReversalReason = p.ReversalReason,
            ReversedAt = p.ReversedAt,
            CreatedAt = p.CreatedAt
        };
    }

    private static IQueryable<SupplierPayment> ApplyFilters(
        IQueryable<SupplierPayment> query,
        string? search,
        long? supplierId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? paymentMethod,
        string? status,
        string? payingAccount)
    {
        if (supplierId.HasValue && supplierId.Value > 0)
            query = query.Where(p => p.SupplierId == supplierId.Value);

        if (fromDate.HasValue)
            query = query.Where(p => p.PaymentDate >= ToUtcStart(fromDate.Value));

        if (toDate.HasValue)
            query = query.Where(p => p.PaymentDate < ToUtcEndExclusive(toDate.Value));

        if (!string.IsNullOrWhiteSpace(paymentMethod) && !paymentMethod.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var m = paymentMethod.Trim().ToLowerInvariant();
            query = query.Where(p => p.PaymentMethod.ToLower() == m);
        }

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var s = status.Trim().ToLowerInvariant();
            if (s == "recorded" || s == "confirmed" || s == "posted")
                query = query.Where(p => p.Status == "Posted");
            else if (s == "reversed")
                query = query.Where(p => p.Status == "Reversed");
            else
                query = query.Where(p => p.Status.ToLower() == s);
        }

        if (!string.IsNullOrWhiteSpace(payingAccount) && !payingAccount.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var acc = payingAccount.Trim().ToLowerInvariant();
            var last4 = acc.Length >= 4 ? acc.Substring(acc.Length - 4) : acc;
            query = query.Where(p => p.PaymentAccountReference != null && p.PaymentAccountReference.ToLower().Contains(last4));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(p =>
                p.PaymentNumber.ToLower().Contains(term) ||
                (p.TransactionReference != null && p.TransactionReference.ToLower().Contains(term)) ||
                (p.Supplier != null && p.Supplier.SupplierName.ToLower().Contains(term)) ||
                (p.SupplierBill != null && (
                    p.SupplierBill.InternalBillNumber.ToLower().Contains(term) ||
                    p.SupplierBill.SupplierInvoiceNumber.ToLower().Contains(term) ||
                    (p.SupplierBill.PurchaseOrder != null && p.SupplierBill.PurchaseOrder.PoNumber.ToLower().Contains(term))
                )));
        }

        return query;
    }

    private static string? MaskAccount(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        if (trimmed.Length <= 8) return trimmed;
        var digitsCount = trimmed.Count(char.IsDigit);
        if (digitsCount >= 8)
            return $"•••• {trimmed.Substring(trimmed.Length - 4)}";
        return trimmed;
    }

    public static string ConvertAmountToWords(decimal amount)
    {
        var rounded = Math.Round(Math.Max(0m, amount), 2);
        long whole = (long)Math.Floor(rounded);
        int paisas = (int)Math.Round((rounded - whole) * 100);

        if (whole == 0 && paisas == 0) return "PKR Zero Only";
        var words = $"PKR {NumberToWords(whole)}";
        if (paisas > 0) words += $" and {NumberToWords(paisas)} Paisas";
        return words + " Only";
    }

    private static string NumberToWords(long number)
    {
        if (number == 0) return "Zero";
        string[] units = { "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
            "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen" };
        string[] tens = { "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety" };

        var parts = new List<string>();
        if (number >= 10_000_000)
        {
            parts.Add($"{NumberToWords(number / 10_000_000)} Crore");
            number %= 10_000_000;
        }
        if (number >= 100_000)
        {
            parts.Add($"{NumberToWords(number / 100_000)} Lakh");
            number %= 100_000;
        }
        if (number >= 1000)
        {
            parts.Add($"{NumberToWords(number / 1000)} Thousand");
            number %= 1000;
        }
        if (number >= 100)
        {
            parts.Add($"{units[number / 100]} Hundred");
            number %= 100;
        }
        if (number > 0)
        {
            if (number < 20) parts.Add(units[number]);
            else
            {
                var t = tens[number / 10];
                var u = units[number % 10];
                parts.Add(string.IsNullOrEmpty(u) ? t : $"{t}-{u}");
            }
        }
        return string.Join(" ", parts);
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
