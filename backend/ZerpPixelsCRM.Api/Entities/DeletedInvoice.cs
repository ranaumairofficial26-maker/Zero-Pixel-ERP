using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;

namespace ZerpPixelsCRM.Api.Entities;

/// <summary>Backup copy of an invoice that was deleted by a user. Kept until permanently removed or restored.</summary>
[Table("deleted_invoices")]
public class DeletedInvoice : IOwnedEntity
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Column("original_invoice_id")]
    public long OriginalInvoiceId { get; set; }

    [Required]
    [MaxLength(50)]
    [Column("invoice_number")]
    public string InvoiceNumber { get; set; } = string.Empty;

    [Column("invoice_date")]
    public DateTime InvoiceDate { get; set; }

    [Column("customer_id")]
    public long CustomerId { get; set; }

    [MaxLength(200)]
    [Column("customer_name")]
    public string CustomerName { get; set; } = string.Empty;

    [Column("total")]
    public decimal Total { get; set; }

    [Column("balance")]
    public decimal Balance { get; set; }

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

public class InvoiceSnapshot
{
    public Invoice Invoice { get; set; } = new();
    public List<InvoiceItem> Items { get; set; } = new();

    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNameCaseInsensitive = true };

    public static DeletedInvoice FromInvoice(Invoice invoice, string? deletedBy)
    {
        var snapshot = new InvoiceSnapshot
        {
            Invoice = new Invoice
            {
                InvoiceNumber = invoice.InvoiceNumber,
                InvoiceDate = invoice.InvoiceDate,
                NtnNumber = invoice.NtnNumber,
                ClientPoNumber = invoice.ClientPoNumber,
                CustomerId = invoice.CustomerId,
                CustomerName = invoice.CustomerName,
                CompanyName = invoice.CompanyName,
                ContactNumber = invoice.ContactNumber,
                Email = invoice.Email,
                BillingAddress = invoice.BillingAddress,
                Total = invoice.Total,
                Advance = invoice.Advance,
                AdjustmentType = invoice.AdjustmentType,
                AdjustmentRate = invoice.AdjustmentRate,
                Balance = invoice.Balance,
                PreviousBalance = invoice.PreviousBalance,
                Notes = invoice.Notes,
                CreatedAt = invoice.CreatedAt,
                UpdatedAt = invoice.UpdatedAt
            },
            Items = invoice.Items.OrderBy(i => i.SerialNumber).Select(i => new InvoiceItem
            {
                SerialNumber = i.SerialNumber,
                GrNumber = i.GrNumber,
                Description = i.Description,
                Quantity = i.Quantity,
                Rate = i.Rate,
                Amount = i.Amount,
                CreatedAt = i.CreatedAt
            }).ToList()
        };

        return new DeletedInvoice
        {
            OriginalInvoiceId = invoice.Id,
            InvoiceNumber = invoice.InvoiceNumber,
            InvoiceDate = invoice.InvoiceDate,
            CustomerId = invoice.CustomerId,
            CustomerName = invoice.CustomerName,
            Total = invoice.Total,
            Balance = invoice.Balance,
            SnapshotJson = JsonSerializer.Serialize(snapshot, JsonOptions),
            DeletedBy = deletedBy,
            DeletedAt = DateTime.UtcNow
        };
    }

    public static InvoiceSnapshot? Parse(string json) =>
        JsonSerializer.Deserialize<InvoiceSnapshot>(json, JsonOptions);
}
