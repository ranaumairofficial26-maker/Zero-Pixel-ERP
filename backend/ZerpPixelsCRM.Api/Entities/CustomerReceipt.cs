using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZerpPixelsCRM.Api.Entities;

[Table("customer_receipts")]
public class CustomerReceipt : IOwnedEntity
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Required]
    [MaxLength(50)]
    [Column("receipt_number")]
    public string ReceiptNumber { get; set; } = string.Empty;

    [Column("customer_id")]
    public long CustomerId { get; set; }

    [Column("receipt_date")]
    public DateTime ReceiptDate { get; set; } = DateTime.UtcNow;

    [Required]
    [MaxLength(30)]
    [Column("payment_method")]
    public string PaymentMethod { get; set; } = "Cash"; // Cash | Bank Transfer

    [Column("receiving_account_id")]
    public long? ReceivingAccountId { get; set; }

    [MaxLength(150)]
    [Column("payment_reference")]
    public string? PaymentReference { get; set; }

    [Column("amount")]
    public decimal Amount { get; set; }

    [MaxLength(1000)]
    [Column("remarks")]
    public string? Remarks { get; set; }

    [Required]
    [MaxLength(30)]
    [Column("status")]
    public string Status { get; set; } = "Recorded"; // Recorded | Reversed

    [Required]
    [MaxLength(40)]
    [Column("accounting_integration_status")]
    public string AccountingIntegrationStatus { get; set; } = "Pending";

    [MaxLength(100)]
    [Column("idempotency_key")]
    public string? IdempotencyKey { get; set; }

    [MaxLength(150)]
    [Column("created_by")]
    public string? CreatedBy { get; set; }

    [Column("created_by_user_id")]
    public long? CreatedByUserId { get; set; }

    [Column("assigned_to_user_id")]
    public long? AssignedToUserId { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public virtual Client? Customer { get; set; }
    public virtual ICollection<CustomerReceiptAllocation> Allocations { get; set; } = new List<CustomerReceiptAllocation>();
    public virtual CustomerReceiptReversal? Reversal { get; set; }
}
