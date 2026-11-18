using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Pure supplier payable ledger builder.
/// Financial direction for an AP liability account:
///   Purchase Bill   -> Credit (+liability)
///   Supplier Payment -> Debit (-liability)
///   Payment Reversal -> Credit (+liability restored)
///   Running Payable  = Previous + Credit - Debit
/// </summary>
public static class SupplierLedgerBuilder
{
    public const string CoverageNote =
        "Operational supplier statement derived from Supplier Bills and Supplier Payments. " +
        "This is not a posted General Ledger.";

    public sealed class BillSource
    {
        public long Id { get; set; }
        public string InternalBillNumber { get; set; } = string.Empty;
        public string SupplierInvoiceNumber { get; set; } = string.Empty;
        public DateTime BillDate { get; set; }
        public DateTime CreatedAt { get; set; }
        public decimal TotalAmount { get; set; }
    }

    public sealed class PaymentSource
    {
        public long Id { get; set; }
        public string PaymentNumber { get; set; } = string.Empty;
        public DateTime PaymentDate { get; set; }
        public DateTime CreatedAt { get; set; }
        public string PaymentMethod { get; set; } = string.Empty;
        public string RelatedBillNumber { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public bool IsReversed { get; set; }
        public DateTime? ReversedAt { get; set; }
        public string? ReversalReason { get; set; }
    }

    private sealed class RawEntry
    {
        public DateTime Date { get; set; }
        public DateTime CreatedAt { get; set; }
        public int Sequence { get; set; }
        public long EntityId { get; set; }
        public string Type { get; set; } = string.Empty;
        public string Reference { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public decimal Debit { get; set; }
        public decimal Credit { get; set; }
    }

    public sealed class Result
    {
        public decimal OpeningPayable { get; set; }
        public decimal TotalDebits { get; set; }
        public decimal TotalCredits { get; set; }
        public decimal ClosingPayable { get; set; }
        public List<SupplierLedgerEntryDto> PeriodEntries { get; set; } = new();
    }

    public static Result Build(
        IEnumerable<BillSource> bills,
        IEnumerable<PaymentSource> payments,
        DateOnly? from,
        DateOnly? to,
        string? transactionTypeFilter = null)
    {
        var raw = new List<RawEntry>();

        foreach (var b in bills)
        {
            raw.Add(new RawEntry
            {
                Date = b.BillDate, CreatedAt = b.CreatedAt, Sequence = 0, EntityId = b.Id,
                Type = "Purchase Bill",
                Reference = b.InternalBillNumber,
                Description = $"Supplier bill ({b.SupplierInvoiceNumber})",
                Debit = 0m,
                Credit = Math.Round(b.TotalAmount, 2)
            });
        }

        foreach (var p in payments)
        {
            raw.Add(new RawEntry
            {
                Date = p.PaymentDate, CreatedAt = p.CreatedAt, Sequence = 1, EntityId = p.Id,
                Type = "Supplier Payment",
                Reference = p.PaymentNumber,
                Description = $"Payment ({p.PaymentMethod}) for {p.RelatedBillNumber}",
                Debit = Math.Round(p.Amount, 2),
                Credit = 0m
            });

            if (p.IsReversed && p.ReversedAt.HasValue)
            {
                raw.Add(new RawEntry
                {
                    Date = p.ReversedAt.Value, CreatedAt = p.ReversedAt.Value, Sequence = 2, EntityId = p.Id,
                    Type = "Payment Reversal",
                    Reference = $"REV-{p.PaymentNumber}",
                    Description = string.IsNullOrWhiteSpace(p.ReversalReason)
                        ? $"Reversal of {p.PaymentNumber}"
                        : $"Reversal of {p.PaymentNumber}: {p.ReversalReason}",
                    Debit = 0m,
                    Credit = Math.Round(p.Amount, 2)
                });
            }
        }

        var ordered = raw
            .OrderBy(e => e.Date).ThenBy(e => e.CreatedAt).ThenBy(e => e.Sequence).ThenBy(e => e.EntityId)
            .ToList();

        decimal opening = 0m;
        var period = new List<RawEntry>();
        foreach (var e in ordered)
        {
            var d = CustomerLedgerBuilder.ToBusinessDate(e.Date);
            if (from.HasValue && d < from.Value)
            {
                opening += e.Credit - e.Debit;
                continue;
            }
            if (to.HasValue && d > to.Value) continue;
            period.Add(e);
        }

        var result = new Result { OpeningPayable = Math.Round(opening, 2) };
        var running = result.OpeningPayable;
        var hasTypeFilter = !string.IsNullOrWhiteSpace(transactionTypeFilter) &&
                            !transactionTypeFilter.Equals("all", StringComparison.OrdinalIgnoreCase);

        foreach (var e in period)
        {
            // Running payable always reflects the true chronological sequence;
            // if a transaction type filter is active, only matching rows are included in output.
            running = Math.Round(running + e.Credit - e.Debit, 2);

            if (hasTypeFilter && !e.Type.Equals(transactionTypeFilter!.Trim(), StringComparison.OrdinalIgnoreCase))
                continue;

            result.TotalDebits += e.Debit;
            result.TotalCredits += e.Credit;
            result.PeriodEntries.Add(new SupplierLedgerEntryDto
            {
                Date = e.Date,
                TransactionType = e.Type,
                ReferenceNumber = e.Reference,
                Description = e.Description,
                Debit = e.Debit,
                Credit = e.Credit,
                RunningPayableBalance = running
            });
        }

        result.TotalDebits = Math.Round(result.TotalDebits, 2);
        result.TotalCredits = Math.Round(result.TotalCredits, 2);
        result.ClosingPayable = hasTypeFilter
            ? running
            : Math.Round(result.OpeningPayable + result.TotalCredits - result.TotalDebits, 2);

        return result;
    }
}
