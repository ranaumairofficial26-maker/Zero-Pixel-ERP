using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;

namespace ZerpPixelsCRM.Api.Entities;

/// <summary>Backup copy of a customer receipt that was deleted by a user.</summary>
[Table("deleted_receipts")]
public class DeletedReceipt : IOwnedEntity
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Column("original_receipt_id")]
    public long OriginalReceiptId { get; set; }

    [Required]
    [MaxLength(50)]
    [Column("receipt_number")]
    public string ReceiptNumber { get; set; } = string.Empty;

    [Column("receipt_date")]
    public DateTime ReceiptDate { get; set; }

    [Column("customer_id")]
    public long CustomerId { get; set; }

    [MaxLength(200)]
    [Column("customer_name")]
    public string CustomerName { get; set; } = string.Empty;

    [MaxLength(500)]
    [Column("invoice_numbers")]
    public string? InvoiceNumbers { get; set; }

    [Column("amount")]
    public decimal Amount { get; set; }

    [Column("snapshot_json")]
    public string SnapshotJson { get; set; } = "{}";

    [MaxLength(150)]
    [Column("deleted_by")]
    public string? DeletedBy { get; set; }

    [Column("created_by_user_id")]
    public long? CreatedByUserId { get; set; }

    [Column("assigned_to_user_id")]
    public long? AssignedToUserId { get; set; }

    [Column("deleted_at")]
    public DateTime DeletedAt { get; set; } = DateTime.UtcNow;
}

public class ReceiptSnapshot
{
    public class AllocationData
    {
        public string InvoiceNumber { get; set; } = string.Empty;
        public decimal AllocatedAmount { get; set; }
        public decimal OutstandingBefore { get; set; }
        public decimal OutstandingAfter { get; set; }
    }

    public class ReversalData
    {
        public string ReversalReference { get; set; } = string.Empty;
        public DateTime ReversalDate { get; set; }
        public string ReversalReason { get; set; } = string.Empty;
        public string? ReversedBy { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    public string ReceiptNumber { get; set; } = string.Empty;
    public long CustomerId { get; set; }
    public DateTime ReceiptDate { get; set; }
    public string PaymentMethod { get; set; } = "Cash";
    public long? ReceivingAccountId { get; set; }
    public string? PaymentReference { get; set; }
    public decimal Amount { get; set; }
    public string? Remarks { get; set; }
    public string Status { get; set; } = "Reversed";
    public string AccountingIntegrationStatus { get; set; } = "Pending";
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
    public List<AllocationData> Allocations { get; set; } = new();
    public ReversalData? Reversal { get; set; }

    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNameCaseInsensitive = true };

    /// <summary>receipt must be loaded with Allocations(+Invoice), Reversal and Customer.</summary>
    public static DeletedReceipt FromReceipt(CustomerReceipt r, string? deletedBy)
    {
        var snap = new ReceiptSnapshot
        {
            ReceiptNumber = r.ReceiptNumber,
            CustomerId = r.CustomerId,
            ReceiptDate = r.ReceiptDate,
            PaymentMethod = r.PaymentMethod,
            ReceivingAccountId = r.ReceivingAccountId,
            PaymentReference = r.PaymentReference,
            Amount = r.Amount,
            Remarks = r.Remarks,
            Status = r.Status,
            AccountingIntegrationStatus = r.AccountingIntegrationStatus,
            CreatedBy = r.CreatedBy,
            CreatedAt = r.CreatedAt,
            Allocations = r.Allocations.Select(a => new AllocationData
            {
                InvoiceNumber = a.Invoice?.InvoiceNumber ?? string.Empty,
                AllocatedAmount = a.AllocatedAmount,
                OutstandingBefore = a.OutstandingBefore,
                OutstandingAfter = a.OutstandingAfter
            }).ToList(),
            Reversal = r.Reversal == null ? null : new ReversalData
            {
                ReversalReference = r.Reversal.ReversalReference,
                ReversalDate = r.Reversal.ReversalDate,
                ReversalReason = r.Reversal.ReversalReason,
                ReversedBy = r.Reversal.ReversedBy,
                CreatedAt = r.Reversal.CreatedAt
            }
        };

        var invoiceNumbers = string.Join(", ", snap.Allocations.Select(a => a.InvoiceNumber).Where(n => n.Length > 0));

        return new DeletedReceipt
        {
            OriginalReceiptId = r.Id,
            ReceiptNumber = r.ReceiptNumber,
            ReceiptDate = r.ReceiptDate,
            CustomerId = r.CustomerId,
            CustomerName = r.Customer?.CompanyName ?? string.Empty,
            InvoiceNumbers = invoiceNumbers.Length > 500 ? invoiceNumbers[..500] : invoiceNumbers,
            Amount = r.Amount,
            SnapshotJson = JsonSerializer.Serialize(snap, JsonOptions),
            DeletedBy = deletedBy,
            DeletedAt = DateTime.UtcNow
        };
    }

    public static ReceiptSnapshot? Parse(string json) =>
        JsonSerializer.Deserialize<ReceiptSnapshot>(json, JsonOptions);
}
