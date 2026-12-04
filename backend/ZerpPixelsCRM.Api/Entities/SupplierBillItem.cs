using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZerpPixelsCRM.Api.Entities;

[Table("supplier_bill_items")]
public class SupplierBillItem
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Column("supplier_bill_id")]
    public long SupplierBillId { get; set; }

    [Column("serial_number")]
    public int SerialNumber { get; set; }

    [Required]
    [MaxLength(500)]
    [Column("description")]
    public string Description { get; set; } = string.Empty;

    [Column("quantity")]
    public decimal Quantity { get; set; }

    [Column("rate")]
    public decimal Rate { get; set; }

    [Column("amount")]
    public decimal Amount { get; set; }

    [Column("account_id")]
    public long? AccountId { get; set; }

    [Column("production_job_sheet_id")]
    public long? ProductionJobSheetId { get; set; }

    public virtual SupplierBill? SupplierBill { get; set; }
    public virtual ChartOfAccount? Account { get; set; }
    public virtual ProductionJobSheet? ProductionJobSheet { get; set; }
}

