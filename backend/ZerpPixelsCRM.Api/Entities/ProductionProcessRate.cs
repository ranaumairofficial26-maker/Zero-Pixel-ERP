using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZerpPixelsCRM.Api.Entities;

[Table("production_process_rates")]
public class ProductionProcessRate
{
    [Key]
    [Column("rate_id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Required]
    [MaxLength(60)]
    [Column("process")]
    public string Process { get; set; } = string.Empty;

    [Required]
    [MaxLength(80)]
    [Column("option_key")]
    public string OptionKey { get; set; } = string.Empty;

    [Required]
    [MaxLength(120)]
    [Column("option_label")]
    public string OptionLabel { get; set; } = string.Empty;

    [Column("price", TypeName = "numeric(18,2)")]
    public decimal Price { get; set; }

    [Required]
    [MaxLength(10)]
    [Column("currency")]
    public string Currency { get; set; } = "PKR";

    [Required]
    [MaxLength(60)]
    [Column("pricing_unit")]
    public string PricingUnit { get; set; } = string.Empty;

    [Column("minimum_charge", TypeName = "numeric(18,2)")]
    public decimal MinimumCharge { get; set; } = 0m;

    [Column("effective_date")]
    public DateTime EffectiveDate { get; set; } = DateTime.UtcNow;

    [Required]
    [MaxLength(120)]
    [Column("rate_source")]
    public string RateSource { get; set; } = "Default ERP Estimate (Editable)";

    [Column("last_updated")]
    public DateTime LastUpdated { get; set; } = DateTime.UtcNow;

    [Column("is_active")]
    public bool IsActive { get; set; } = true;

    [Column("display_order")]
    public int DisplayOrder { get; set; }
}
