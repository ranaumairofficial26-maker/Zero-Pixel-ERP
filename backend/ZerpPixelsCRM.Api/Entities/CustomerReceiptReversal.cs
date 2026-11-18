using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZerpPixelsCRM.Api.Entities;

[Table("customer_receipt_reversals")]
public class CustomerReceiptReversal
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Column("original_receipt_id")]
    public long OriginalReceiptId { get; set; }

    [Required]
    [MaxLength(50)]
    [Column("reversal_reference")]
    public string ReversalReference { get; set; } = string.Empty;

    [Column("reversal_date")]
    public DateTime ReversalDate { get; set; } = DateTime.UtcNow;

    [Required]
    [MaxLength(500)]
    [Column("reversal_reason")]
    public string ReversalReason { get; set; } = string.Empty;

    [MaxLength(150)]
    [Column("reversed_by")]
    public string? ReversedBy { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public virtual CustomerReceipt? OriginalReceipt { get; set; }
}
