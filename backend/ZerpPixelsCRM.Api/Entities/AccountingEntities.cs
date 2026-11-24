using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZerpPixelsCRM.Api.Entities;

[Table("chart_of_accounts")]
public class ChartOfAccount
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Required]
    [MaxLength(20)]
    [Column("code")]
    public string Code { get; set; } = string.Empty;

    [Required]
    [MaxLength(150)]
    [Column("name")]
    public string Name { get; set; } = string.Empty;

    [Required]
    [MaxLength(30)]
    [Column("category")]
    public string Category { get; set; } = "ASSETS"; // ASSETS | LIABILITIES | EQUITY | INCOME | EXPENSES

    [Required]
    [MaxLength(10)]
    [Column("normal_balance")]
    public string NormalBalance { get; set; } = "Debit"; // Debit | Credit

    [Column("is_contra")]
    public bool IsContra { get; set; } = false;

    [Column("is_control")]
    public bool IsControl { get; set; } = false;

    [MaxLength(500)]
    [Column("description")]
    public string? Description { get; set; }

    [Column("is_active")]
    public bool IsActive { get; set; } = true;

    [Column("display_order")]
    public int DisplayOrder { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public virtual ICollection<JournalLine> JournalLines { get; set; } = new List<JournalLine>();
}

[Table("journal_entries")]
public class JournalEntry : IOwnedEntity
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Required]
    [MaxLength(50)]
    [Column("journal_reference")]
    public string JournalReference { get; set; } = string.Empty;

    [Column("posting_date")]
    public DateTime PostingDate { get; set; } = DateTime.UtcNow;

    [Column("transaction_date")]
    public DateTime TransactionDate { get; set; } = DateTime.UtcNow;

    [MaxLength(1000)]
    [Column("description")]
    public string Description { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    [Column("status")]
    public string Status { get; set; } = "Posted"; // Draft | Posted | Reversed

    [Required]
    [MaxLength(50)]
    [Column("source_module")]
    public string SourceModule { get; set; } = "Manual"; // Manual | Sales | Receipts | Procurement | Reversal

    [MaxLength(60)]
    [Column("source_entity_type")]
    public string? SourceEntityType { get; set; }

    [Column("source_entity_id")]
    public long? SourceEntityId { get; set; }

    [MaxLength(120)]
    [Column("source_document_reference")]
    public string? SourceDocumentReference { get; set; }

    [MaxLength(60)]
    [Column("posting_event_type")]
    public string? PostingEventType { get; set; }

    [MaxLength(160)]
    [Column("posting_key")]
    public string? PostingKey { get; set; }

    [Column("reversed_entry_id")]
    public long? ReversedEntryId { get; set; }

    [MaxLength(500)]
    [Column("reversal_reason")]
    public string? ReversalReason { get; set; }

    [Column("total_debit", TypeName = "numeric(18,2)")]
    public decimal TotalDebit { get; set; }

    [Column("total_credit", TypeName = "numeric(18,2)")]
    public decimal TotalCredit { get; set; }

    [MaxLength(150)]
    [Column("created_by")]
    public string? CreatedBy { get; set; }

    [Column("created_by_user_id")]
    public long? CreatedByUserId { get; set; }

    [Column("assigned_to_user_id")]
    public long? AssignedToUserId { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [MaxLength(150)]
    [Column("posted_by")]
    public string? PostedBy { get; set; }

    [Column("posted_at")]
    public DateTime? PostedAt { get; set; }

    public virtual ICollection<JournalLine> Lines { get; set; } = new List<JournalLine>();
}

[Table("journal_lines")]
public class JournalLine
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Column("journal_entry_id")]
    public long JournalEntryId { get; set; }

    [Column("account_id")]
    public long AccountId { get; set; }

    [MaxLength(500)]
    [Column("description")]
    public string? Description { get; set; }

    [Column("debit", TypeName = "numeric(18,2)")]
    public decimal Debit { get; set; }

    [Column("credit", TypeName = "numeric(18,2)")]
    public decimal Credit { get; set; }

    [Column("line_order")]
    public int LineOrder { get; set; }

    public virtual JournalEntry? JournalEntry { get; set; }
    public virtual ChartOfAccount? Account { get; set; }
}
