using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Pure, side-effect free ledger construction. Used for both the on-screen ledger and the statement PDF,
/// so the two can never disagree. Combines operational Invoices/Advances with recorded Customer Receipts
/// and Reversals when available.
/// </summary>
public static class CustomerLedgerBuilder
{
    /// <summary>Pakistan (Asia/Karachi): fixed UTC+05:00, no daylight saving.</summary>
    public static readonly TimeSpan BusinessUtcOffset = TimeSpan.FromHours(5);

    public const string CoverageNote =
        "Customer transaction statement derived from operational invoices, invoice advances and recorded customer receipts. " +
        "This is not a posted general ledger.";

    public static DateOnly ToBusinessDate(DateTime utc) =>
        DateOnly.FromDateTime(DateTime.SpecifyKind(utc, DateTimeKind.Utc) + BusinessUtcOffset);

    public sealed class InvoiceSource
    {
        public long Id { get; set; }
        public string InvoiceNumber { get; set; } = string.Empty;
        public DateTime InvoiceDate { get; set; }
        public DateTime CreatedAt { get; set; }
        public string AdjustmentType { get; set; } = "advance";
        public decimal Balance { get; set; }
        public decimal PreviousBalance { get; set; }
        public decimal ReceivedAdvance { get; set; }
    }

    public sealed class ReceiptSource
    {
        public long Id { get; set; }
        public string ReceiptNumber { get; set; } = string.Empty;
        public DateTime ReceiptDate { get; set; }
        public DateTime CreatedAt { get; set; }
        public string PaymentMethod { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public bool IsReversed { get; set; }
        public DateTime? ReversalDate { get; set; }
        public string? ReversalReference { get; set; }
        public string? ReversalReason { get; set; }
    }

    private sealed class RawEntry
    {
        public DateTime Date { get; set; }
        public DateTime CreatedAt { get; set; }
        public long EntityId { get; set; }
        public int Sequence { get; set; }
        public string Reference { get; set; } = string.Empty;
        public string Type { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public decimal Debit { get; set; }
        public decimal Credit { get; set; }
    }

    public sealed class Result
    {
        public decimal OpeningBalance { get; set; }
        public decimal TotalDebit { get; set; }
        public decimal TotalCredit { get; set; }
        public decimal ClosingBalance { get; set; }
        public List<FinanceCustomerLedgerEntryDto> PeriodEntries { get; set; } = new();
    }

    public static Result Build(
        IEnumerable<InvoiceSource> invoices,
        DateOnly? from,
        DateOnly? to,
        IEnumerable<ReceiptSource>? receipts = null)
    {
        var raw = new List<RawEntry>();
        foreach (var inv in invoices)
        {
            var received = inv.ReceivedAdvance;
            var invoiced = Math.Round(inv.Balance + received, 2);

            var suffix = (inv.AdjustmentType ?? "advance").Trim().ToLowerInvariant() switch
            {
                "tax_amount" or "tax_percent" => " (including tax)",
                "percent_off" => " (after discount)",
                _ => string.Empty
            };

            var prevNote = inv.PreviousBalance > 0
                ? $" — Includes Previous Balance: Rs. {inv.PreviousBalance:N2}"
                : string.Empty;

            raw.Add(new RawEntry
            {
                Date = inv.InvoiceDate, CreatedAt = inv.CreatedAt, EntityId = inv.Id, Sequence = 0,
                Reference = inv.InvoiceNumber, Type = "Sales Invoice",
                Description = $"Sales invoice {inv.InvoiceNumber}{suffix}{prevNote}",
                Debit = invoiced, Credit = 0m
            });

            if (received > 0)
            {
                raw.Add(new RawEntry
                {
                    Date = inv.InvoiceDate, CreatedAt = inv.CreatedAt, EntityId = inv.Id, Sequence = 1,
                    Reference = inv.InvoiceNumber, Type = "Invoice Advance",
                    Description = $"Advance received with invoice {inv.InvoiceNumber}",
                    Debit = 0m, Credit = Math.Round(received, 2)
                });
            }
        }

        if (receipts != null)
        {
            foreach (var rec in receipts)
            {
                raw.Add(new RawEntry
                {
                    Date = rec.ReceiptDate, CreatedAt = rec.CreatedAt, EntityId = rec.Id, Sequence = 2,
                    Reference = rec.ReceiptNumber, Type = "Customer Receipt",
                    Description = $"Customer receipt ({rec.PaymentMethod})",
                    Debit = 0m, Credit = Math.Round(rec.Amount, 2)
                });

                if (rec.IsReversed && rec.ReversalDate.HasValue)
                {
                    raw.Add(new RawEntry
                    {
                        Date = rec.ReversalDate.Value, CreatedAt = rec.ReversalDate.Value, EntityId = rec.Id, Sequence = 3,
                        Reference = rec.ReversalReference ?? $"REV-{rec.ReceiptNumber}", Type = "Payment Reversal",
                        Description = $"Reversal of {rec.ReceiptNumber}: {rec.ReversalReason}",
                        Debit = Math.Round(rec.Amount, 2), Credit = 0m
                    });
                }
            }
        }

        var ordered = raw
            .OrderBy(e => e.Date).ThenBy(e => e.CreatedAt).ThenBy(e => e.Sequence).ThenBy(e => e.EntityId)
            .ToList();

        decimal opening = 0m;
        var period = new List<RawEntry>();
        foreach (var e in ordered)
        {
            var d = ToBusinessDate(e.Date);
            if (from.HasValue && d < from.Value)
            {
                opening += e.Debit - e.Credit;
                continue;
            }
            if (to.HasValue && d > to.Value) continue;
            period.Add(e);
        }

        var result = new Result { OpeningBalance = Math.Round(opening, 2) };
        var running = result.OpeningBalance;
        foreach (var e in period)
        {
            running = Math.Round(running + e.Debit - e.Credit, 2);
            result.TotalDebit += e.Debit;
            result.TotalCredit += e.Credit;
            result.PeriodEntries.Add(new FinanceCustomerLedgerEntryDto
            {
                Date = e.Date,
                ReferenceNumber = e.Reference,
                TransactionType = e.Type,
                Description = e.Description,
                Debit = e.Debit,
                Credit = e.Credit,
                RunningBalance = running
            });
        }

        result.TotalDebit = Math.Round(result.TotalDebit, 2);
        result.TotalCredit = Math.Round(result.TotalCredit, 2);
        result.ClosingBalance = Math.Round(result.OpeningBalance + result.TotalDebit - result.TotalCredit, 2);
        return result;
    }
}
