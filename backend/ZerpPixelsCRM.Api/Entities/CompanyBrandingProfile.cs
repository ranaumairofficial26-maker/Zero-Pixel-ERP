using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZerpPixelsCRM.Api.Entities;

[Table("company_branding_profiles")]
public class CompanyBrandingProfile
{
    [Key]
    [Column("id")]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Column("user_id")]
    public long UserId { get; set; }

    // Optional Company Details
    [MaxLength(200)]
    [Column("company_name")]
    public string? CompanyName { get; set; }

    [MaxLength(500)]
    [Column("company_address")]
    public string? CompanyAddress { get; set; }

    [MaxLength(60)]
    [Column("company_phone")]
    public string? CompanyPhone { get; set; }

    [MaxLength(180)]
    [Column("company_email")]
    public string? CompanyEmail { get; set; }

    [MaxLength(200)]
    [Column("company_website")]
    public string? CompanyWebsite { get; set; }

    [MaxLength(80)]
    [Column("ntn_number")]
    public string? NtnNumber { get; set; }

    [MaxLength(80)]
    [Column("strn_number")]
    public string? StrnNumber { get; set; }

    [MaxLength(150)]
    [Column("authorized_person_name")]
    public string? AuthorizedPersonName { get; set; }

    [MaxLength(150)]
    [Column("authorized_person_designation")]
    public string? AuthorizedPersonDesignation { get; set; }

    [MaxLength(500)]
    [Column("footer_disclaimer")]
    public string? FooterDisclaimer { get; set; }

    // 1. Header Company Logo (Durable PNG binary in PostgreSQL)
    [Column("header_logo_bytes")]
    public byte[]? HeaderLogoBytes { get; set; }

    [MaxLength(200)]
    [Column("header_logo_file_name")]
    public string? HeaderLogoFileName { get; set; }

    [Column("header_logo_width_px")]
    public int? HeaderLogoWidthPx { get; set; }

    [Column("header_logo_height_px")]
    public int? HeaderLogoHeightPx { get; set; }

    [Column("header_logo_size_bytes")]
    public int? HeaderLogoSizeBytes { get; set; }

    [Column("header_logo_display_width_mm")]
    public decimal HeaderLogoDisplayWidthMm { get; set; } = 60m;

    [Column("header_logo_display_height_mm")]
    public decimal HeaderLogoDisplayHeightMm { get; set; } = 30m;

    [Column("header_logo_maintain_aspect")]
    public bool HeaderLogoMaintainAspect { get; set; } = true;

    // 2. Footer Logo / Company Stamp (Durable PNG binary in PostgreSQL)
    [Column("footer_stamp_bytes")]
    public byte[]? FooterStampBytes { get; set; }

    [MaxLength(200)]
    [Column("footer_stamp_file_name")]
    public string? FooterStampFileName { get; set; }

    [Column("footer_stamp_width_px")]
    public int? FooterStampWidthPx { get; set; }

    [Column("footer_stamp_height_px")]
    public int? FooterStampHeightPx { get; set; }

    [Column("footer_stamp_size_bytes")]
    public int? FooterStampSizeBytes { get; set; }

    [Column("footer_stamp_display_width_mm")]
    public decimal FooterStampDisplayWidthMm { get; set; } = 30m;

    [Column("footer_stamp_display_height_mm")]
    public decimal FooterStampDisplayHeightMm { get; set; } = 30m;

    [Column("footer_stamp_maintain_aspect")]
    public bool FooterStampMaintainAspect { get; set; } = true;

    // 3. Authorized Signature (Durable PNG binary in PostgreSQL)
    [Column("signature_bytes")]
    public byte[]? SignatureBytes { get; set; }

    [MaxLength(200)]
    [Column("signature_file_name")]
    public string? SignatureFileName { get; set; }

    [Column("signature_width_px")]
    public int? SignatureWidthPx { get; set; }

    [Column("signature_height_px")]
    public int? SignatureHeightPx { get; set; }

    [Column("signature_size_bytes")]
    public int? SignatureSizeBytes { get; set; }

    [Column("signature_display_width_mm")]
    public decimal SignatureDisplayWidthMm { get; set; } = 50m;

    [Column("signature_display_height_mm")]
    public decimal SignatureDisplayHeightMm { get; set; } = 20m;

    [Column("signature_maintain_aspect")]
    public bool SignatureMaintainAspect { get; set; } = true;

    // Document Visibility Controls (all enabled by default)
    [Column("apply_to_quotations")]
    public bool ApplyToQuotations { get; set; } = true;

    [Column("apply_to_invoices")]
    public bool ApplyToInvoices { get; set; } = true;

    [Column("show_header_logo")]
    public bool ShowHeaderLogo { get; set; } = true;

    [Column("show_company_name")]
    public bool ShowCompanyName { get; set; } = true;

    [Column("show_company_contact")]
    public bool ShowCompanyContact { get; set; } = true;

    [Column("show_footer_stamp")]
    public bool ShowFooterStamp { get; set; } = true;

    [Column("show_authorized_signature")]
    public bool ShowAuthorizedSignature { get; set; } = true;

    [Column("show_authorized_person_name")]
    public bool ShowAuthorizedPersonName { get; set; } = true;

    [Column("show_designation")]
    public bool ShowDesignation { get; set; } = true;

    [Column("show_footer_disclaimer")]
    public bool ShowFooterDisclaimer { get; set; } = true;

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
