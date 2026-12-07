using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZerpPixelsCRM.Api.Entities;

[Table("customer_receipt_allocations")]
public class CustomerReceiptAllocation
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Column("receipt_id")]
    public long ReceiptId { get; set; }

    [Column("invoice_id")]
    public long InvoiceId { get; set; }

    [Column("allocated_amount")]
    public decimal AllocatedAmount { get; set; }

    [Column("income_tax_amount")]
    public decimal IncomeTaxAmount { get; set; }

    [Column("sales_tax_amount")]
    public decimal SalesTaxAmount { get; set; }

    [Column("outstanding_before")]
    public decimal OutstandingBefore { get; set; }

    [Column("outstanding_after")]
    public decimal OutstandingAfter { get; set; }

    public virtual CustomerReceipt? Receipt { get; set; }
    public virtual Invoice? Invoice { get; set; }
}
