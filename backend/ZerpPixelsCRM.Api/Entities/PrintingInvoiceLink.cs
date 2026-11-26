using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZerpPixelsCRM.Api.Entities;

[Table("printing_invoice_links")]
public class PrintingInvoiceLink
{
    [Key]
    [Column("printing_user_id")]
    public long PrintingUserId { get; set; }

    [Column("invoice_user_id")]
    public long InvoiceUserId { get; set; }

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

[Table("printing_invoice_handoffs")]
public class PrintingInvoiceHandoff
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Column("job_id")]
    public long JobId { get; set; }

    [Column("printing_user_id")]
    public long PrintingUserId { get; set; }

    [Column("invoice_user_id")]
    public long InvoiceUserId { get; set; }

    [Column("job_number")]
    public string JobNumber { get; set; } = string.Empty;

    [Column("customer_id")]
    public long? CustomerId { get; set; }

    [Column("customer_name")]
    public string CustomerName { get; set; } = string.Empty;

    [Column("items_json")]
    public string ItemsJson { get; set; } = "[]";

    [Column("sent_at")]
    public DateTime SentAt { get; set; } = DateTime.UtcNow;

    [Column("invoice_id")]
    public long? InvoiceId { get; set; }
}
