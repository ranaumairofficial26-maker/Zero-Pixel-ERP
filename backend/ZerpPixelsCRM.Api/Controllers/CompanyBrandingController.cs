using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Controllers;

/// <summary>
/// Workspace-specific optional Company Profile & Document Branding controller.
/// Stores validated PNG assets durably in PostgreSQL (never ephemeral container disk),
/// enforces strict workspace isolation, and requires zero mandatory fields.
/// </summary>
[ApiController]
[Route("api/company-branding")]
[Authorize]
public class CompanyBrandingController : ControllerBase
{
    private const int MaxPngBytes = 5 * 1024 * 1024; // 5 MB
    private const int MaxPngDimensionPx = 4096;
    private const long MaxDecodedPixels = 12_000_000; // 12 MP decompression-bomb threshold
    private static readonly byte[] PngSignature = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };

    private readonly ICompanyBrandingRepository _db;
    private readonly ICurrentUserContext _currentUser;
    private readonly SecurityAuditService? _securityAudit;

    public CompanyBrandingController(ICompanyBrandingRepository db, ICurrentUserContext currentUser, SecurityAuditService? securityAudit = null)
    {
        _db = db;
        _currentUser = currentUser;
        _securityAudit = securityAudit;
    }

    [HttpGet("me")]
    public async Task<ActionResult<CompanyBrandingResponseDto>> GetMyBranding()
    {
        if (!_currentUser.IsAuthenticated || _currentUser.UserId <= 0)
            return Unauthorized();

        var entity = await _db.CompanyBrandingProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.UserId == _currentUser.UserId);

        return Ok(MapResponse(entity, _currentUser.UserId));
    }

    /// <summary>
    /// Allows fetching a specific document owner's branding ONLY if the caller owns that workspace
    /// or is Super Admin (for User Monitoring & Data). Blocks unauthorized cross-workspace access.
    /// </summary>
    [HttpGet("by-user/{userId:long}")]
    public async Task<ActionResult<CompanyBrandingResponseDto>> GetBrandingByUser(long userId)
    {
        if (!_currentUser.IsAuthenticated || _currentUser.UserId <= 0)
            return Unauthorized();

        if (!_currentUser.IsSuperAdmin && _currentUser.UserId != userId)
        {
            _securityAudit?.LogEvent(new SecurityAuditEvent
            {
                ActorUserId = _currentUser.UserId,
                ActorEmail = _currentUser.Email,
                TargetUserId = userId,
                WorkspaceId = userId,
                Action = "CROSS_WORKSPACE_BRANDING_BLOCKED",
                Result = "Blocked",
                Severity = "High",
                Description = $"Blocked unauthorized attempt by user {_currentUser.UserId} to access workspace {userId} branding."
            });
            return Forbid();
        }

        var entity = await _db.CompanyBrandingProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.UserId == userId);

        return Ok(MapResponse(entity, userId));
    }

    [HttpPut("me")]
    public async Task<ActionResult<CompanyBrandingResponseDto>> SaveMyBranding([FromBody] SaveCompanyBrandingRequest req)
    {
        if (!_currentUser.IsAuthenticated || _currentUser.UserId <= 0)
            return Unauthorized();

        var entity = await _db.CompanyBrandingProfiles
            .FirstOrDefaultAsync(x => x.UserId == _currentUser.UserId);

        bool isNew = entity == null;
        if (entity == null)
        {
            entity = new CompanyBrandingProfile
            {
                UserId = _currentUser.UserId,
                CreatedAt = DateTime.UtcNow
            };
        }

        // All text fields are strictly optional
        entity.CompanyName = CleanOptional(req.CompanyName, 200);
        entity.CompanyAddress = CleanOptional(req.CompanyAddress, 500);
        entity.CompanyPhone = CleanOptional(req.CompanyPhone, 60);
        entity.CompanyEmail = CleanOptional(req.CompanyEmail, 180);
        entity.CompanyWebsite = CleanOptional(req.CompanyWebsite, 200);
        entity.NtnNumber = CleanOptional(req.NtnNumber, 80);
        entity.StrnNumber = CleanOptional(req.StrnNumber, 80);
        entity.AuthorizedPersonName = CleanOptional(req.AuthorizedPersonName, 150);
        entity.AuthorizedPersonDesignation = CleanOptional(req.AuthorizedPersonDesignation, 150);
        entity.FooterDisclaimer = CleanOptional(req.FooterDisclaimer, 500);

        // Visibility controls
        entity.ApplyToQuotations = req.ApplyToQuotations;
        entity.ApplyToInvoices = req.ApplyToInvoices;
        entity.ShowHeaderLogo = req.ShowHeaderLogo;
        entity.ShowCompanyName = req.ShowCompanyName;
        entity.ShowCompanyContact = req.ShowCompanyContact;
        entity.ShowFooterStamp = req.ShowFooterStamp;
        entity.ShowAuthorizedSignature = req.ShowAuthorizedSignature;
        entity.ShowAuthorizedPersonName = req.ShowAuthorizedPersonName;
        entity.ShowDesignation = req.ShowDesignation;
        entity.ShowFooterDisclaimer = req.ShowFooterDisclaimer;

        // Safe clamped display dimensions in millimeters (prevent overlapping tables/totals)
        entity.HeaderLogoDisplayWidthMm = ClampMm(req.HeaderLogoDisplayWidthMm, 10m, 110m, 60m);
        entity.HeaderLogoDisplayHeightMm = ClampMm(req.HeaderLogoDisplayHeightMm, 8m, 45m, 30m);
        entity.HeaderLogoMaintainAspect = req.HeaderLogoMaintainAspect;

        entity.FooterStampDisplayWidthMm = ClampMm(req.FooterStampDisplayWidthMm, 10m, 60m, 30m);
        entity.FooterStampDisplayHeightMm = ClampMm(req.FooterStampDisplayHeightMm, 10m, 45m, 30m);
        entity.FooterStampMaintainAspect = req.FooterStampMaintainAspect;

        entity.SignatureDisplayWidthMm = ClampMm(req.SignatureDisplayWidthMm, 15m, 80m, 50m);
        entity.SignatureDisplayHeightMm = ClampMm(req.SignatureDisplayHeightMm, 8m, 35m, 20m);
        entity.SignatureMaintainAspect = req.SignatureMaintainAspect;

        // 1. Header Logo PNG
        if (req.RemoveHeaderLogo)
        {
            entity.HeaderLogoBytes = null;
            entity.HeaderLogoFileName = null;
            entity.HeaderLogoWidthPx = null;
            entity.HeaderLogoHeightPx = null;
            entity.HeaderLogoSizeBytes = null;
        }
        else if (!string.IsNullOrWhiteSpace(req.HeaderLogoBase64))
        {
            var (ok, err, bytes, w, h) = ValidateAndParsePng(req.HeaderLogoBase64);
            if (!ok)
            {
                LogRejectedUpload("HeaderLogo", err);
                return BadRequest(new ProblemDetails { Status = 400, Title = "Invalid Header Logo PNG", Detail = err });
            }
            entity.HeaderLogoBytes = bytes;
            entity.HeaderLogoFileName = SanitizeFileName(req.HeaderLogoFileName, "header-logo.png");
            entity.HeaderLogoWidthPx = w;
            entity.HeaderLogoHeightPx = h;
            entity.HeaderLogoSizeBytes = bytes!.Length;
        }

        // 2. Footer Stamp PNG
        if (req.RemoveFooterStamp)
        {
            entity.FooterStampBytes = null;
            entity.FooterStampFileName = null;
            entity.FooterStampWidthPx = null;
            entity.FooterStampHeightPx = null;
            entity.FooterStampSizeBytes = null;
        }
        else if (!string.IsNullOrWhiteSpace(req.FooterStampBase64))
        {
            var (ok, err, bytes, w, h) = ValidateAndParsePng(req.FooterStampBase64);
            if (!ok)
            {
                LogRejectedUpload("FooterStamp", err);
                return BadRequest(new ProblemDetails { Status = 400, Title = "Invalid Footer Stamp PNG", Detail = err });
            }
            entity.FooterStampBytes = bytes;
            entity.FooterStampFileName = SanitizeFileName(req.FooterStampFileName, "company-stamp.png");
            entity.FooterStampWidthPx = w;
            entity.FooterStampHeightPx = h;
            entity.FooterStampSizeBytes = bytes!.Length;
        }

        // 3. Authorized Signature PNG
        if (req.RemoveSignature)
        {
            entity.SignatureBytes = null;
            entity.SignatureFileName = null;
            entity.SignatureWidthPx = null;
            entity.SignatureHeightPx = null;
            entity.SignatureSizeBytes = null;
        }
        else if (!string.IsNullOrWhiteSpace(req.SignatureBase64))
        {
            var (ok, err, bytes, w, h) = ValidateAndParsePng(req.SignatureBase64);
            if (!ok)
            {
                LogRejectedUpload("AuthorizedSignature", err);
                return BadRequest(new ProblemDetails { Status = 400, Title = "Invalid Signature PNG", Detail = err });
            }
            entity.SignatureBytes = bytes;
            entity.SignatureFileName = SanitizeFileName(req.SignatureFileName, "authorized-signature.png");
            entity.SignatureWidthPx = w;
            entity.SignatureHeightPx = h;
            entity.SignatureSizeBytes = bytes!.Length;
        }

        entity.UpdatedAt = DateTime.UtcNow;

        if (isNew)
            await _db.CompanyBrandingProfiles.AddAsync(entity);
        else
            _db.CompanyBrandingProfiles.Update(entity);

        await _db.SaveChangesAsync();
        return Ok(MapResponse(entity, _currentUser.UserId));
    }

    private static string? CleanOptional(string? val, int maxLen)
    {
        if (string.IsNullOrWhiteSpace(val)) return null;
        var trimmed = val.Trim();
        return trimmed.Length > maxLen ? trimmed[..maxLen] : trimmed;
    }

    private static decimal ClampMm(decimal? value, decimal min, decimal max, decimal fallback)
    {
        if (!value.HasValue || value.Value <= 0) return fallback;
        return Math.Clamp(Math.Round(value.Value, 2), min, max);
    }

    /// <summary>
    /// Validates real PNG binary signature (89 50 4E 47 0D 0A 1A 0A), max 5 MB limit,
    /// and reads actual pixel width & height from the PNG IHDR chunk.
    /// </summary>
    private static (bool Ok, string? Error, byte[]? Bytes, int Width, int Height) ValidateAndParsePng(string rawBase64)
    {
        var base64 = rawBase64.Trim();
        var commaIdx = base64.IndexOf(',');
        if (commaIdx >= 0)
            base64 = base64[(commaIdx + 1)..];

        byte[] bytes;
        try
        {
            bytes = Convert.FromBase64String(base64);
        }
        catch
        {
            return (false, "Uploaded image data is corrupted or not valid Base64.", null, 0, 0);
        }

        if (bytes.Length == 0)
            return (false, "Uploaded PNG file is empty.", null, 0, 0);

        if (bytes.Length > MaxPngBytes)
            return (false, "PNG file exceeds the maximum allowed size of 5 MB.", null, 0, 0);

        if (bytes.Length < 24)
            return (false, "File is too small to be a valid PNG image.", null, 0, 0);

        for (int i = 0; i < PngSignature.Length; i++)
        {
            if (bytes[i] != PngSignature[i])
                return (false, "Only genuine PNG image files are supported. Please upload a valid .png file.", null, 0, 0);
        }

        // Verify IHDR chunk header at bytes 12..15 ('I','H','D','R')
        if (bytes[12] != (byte)'I' || bytes[13] != (byte)'H' || bytes[14] != (byte)'D' || bytes[15] != (byte)'R')
            return (false, "PNG file header (IHDR) is invalid or corrupted.", null, 0, 0);

        int width = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
        int height = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];

        if (width <= 0 || height <= 0 || width > MaxPngDimensionPx || height > MaxPngDimensionPx)
            return (false, $"PNG image dimensions are outside safe limits (1 to {MaxPngDimensionPx} px).", null, 0, 0);

        if ((long)width * height > MaxDecodedPixels)
            return (false, "PNG total pixel count exceeds the 12 Megapixel safety limit (decompression bomb protection).", null, 0, 0);

        return (true, null, bytes, width, height);
    }

    private static string SanitizeFileName(string? rawName, string fallback)
    {
        if (string.IsNullOrWhiteSpace(rawName)) return fallback;
        var baseName = Path.GetFileName(rawName.Trim());
        var safeChars = baseName.Where(c => char.IsLetterOrDigit(c) || c == '-' || c == '_' || c == '.' || c == ' ').ToArray();
        var clean = new string(safeChars).Trim();
        if (string.IsNullOrWhiteSpace(clean)) return fallback;
        if (!clean.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
            clean += ".png";
        return clean.Length > 120 ? clean[^120..] : clean;
    }

    private void LogRejectedUpload(string slot, string? reason)
    {
        _securityAudit?.LogEvent(new SecurityAuditEvent
        {
            ActorUserId = _currentUser.UserId,
            ActorEmail = _currentUser.Email,
            WorkspaceId = _currentUser.UserId,
            Action = "SUSPICIOUS_FILE_UPLOAD_REJECTED",
            Result = "Blocked",
            Severity = "Medium",
            Description = $"Rejected {slot} upload: {reason}"
        });
    }

    private static CompanyBrandingResponseDto MapResponse(CompanyBrandingProfile? e, long userId)
    {
        if (e == null)
        {
            return new CompanyBrandingResponseDto
            {
                UserId = userId,
                HasSavedProfile = false
            };
        }

        return new CompanyBrandingResponseDto
        {
            UserId = e.UserId,
            HasSavedProfile = true,
            CompanyName = e.CompanyName,
            CompanyAddress = e.CompanyAddress,
            CompanyPhone = e.CompanyPhone,
            CompanyEmail = e.CompanyEmail,
            CompanyWebsite = e.CompanyWebsite,
            NtnNumber = e.NtnNumber,
            StrnNumber = e.StrnNumber,
            AuthorizedPersonName = e.AuthorizedPersonName,
            AuthorizedPersonDesignation = e.AuthorizedPersonDesignation,
            FooterDisclaimer = e.FooterDisclaimer,

            HeaderLogoDataUrl = e.HeaderLogoBytes != null && e.HeaderLogoBytes.Length > 0
                ? $"data:image/png;base64,{Convert.ToBase64String(e.HeaderLogoBytes)}" : null,
            HeaderLogoFileName = e.HeaderLogoFileName,
            HeaderLogoWidthPx = e.HeaderLogoWidthPx,
            HeaderLogoHeightPx = e.HeaderLogoHeightPx,
            HeaderLogoSizeBytes = e.HeaderLogoSizeBytes,
            HeaderLogoDisplayWidthMm = e.HeaderLogoDisplayWidthMm,
            HeaderLogoDisplayHeightMm = e.HeaderLogoDisplayHeightMm,
            HeaderLogoMaintainAspect = e.HeaderLogoMaintainAspect,

            FooterStampDataUrl = e.FooterStampBytes != null && e.FooterStampBytes.Length > 0
                ? $"data:image/png;base64,{Convert.ToBase64String(e.FooterStampBytes)}" : null,
            FooterStampFileName = e.FooterStampFileName,
            FooterStampWidthPx = e.FooterStampWidthPx,
            FooterStampHeightPx = e.FooterStampHeightPx,
            FooterStampSizeBytes = e.FooterStampSizeBytes,
            FooterStampDisplayWidthMm = e.FooterStampDisplayWidthMm,
            FooterStampDisplayHeightMm = e.FooterStampDisplayHeightMm,
            FooterStampMaintainAspect = e.FooterStampMaintainAspect,

            SignatureDataUrl = e.SignatureBytes != null && e.SignatureBytes.Length > 0
                ? $"data:image/png;base64,{Convert.ToBase64String(e.SignatureBytes)}" : null,
            SignatureFileName = e.SignatureFileName,
            SignatureWidthPx = e.SignatureWidthPx,
            SignatureHeightPx = e.SignatureHeightPx,
            SignatureSizeBytes = e.SignatureSizeBytes,
            SignatureDisplayWidthMm = e.SignatureDisplayWidthMm,
            SignatureDisplayHeightMm = e.SignatureDisplayHeightMm,
            SignatureMaintainAspect = e.SignatureMaintainAspect,

            ApplyToQuotations = e.ApplyToQuotations,
            ApplyToInvoices = e.ApplyToInvoices,
            ShowHeaderLogo = e.ShowHeaderLogo,
            ShowCompanyName = e.ShowCompanyName,
            ShowCompanyContact = e.ShowCompanyContact,
            ShowFooterStamp = e.ShowFooterStamp,
            ShowAuthorizedSignature = e.ShowAuthorizedSignature,
            ShowAuthorizedPersonName = e.ShowAuthorizedPersonName,
            ShowDesignation = e.ShowDesignation,
            ShowFooterDisclaimer = e.ShowFooterDisclaimer,
            UpdatedAt = e.UpdatedAt
        };
    }

    /// <summary>
    /// Idempotently seeds the primary Admin account's Company Branding Profile using the
    /// existing ZeroPixel logo, stamp, signature, and disclaimer assets if Admin has not saved one yet.
    /// Never overwrites an existing saved profile.
    /// </summary>
    public static async Task SeedAdminDefaultBrandingAsync(ICompanyBrandingRepository db)
    {
        var admin = await db.AdminUsers
            .AsNoTracking()
            .OrderBy(u => u.Id)
            .FirstOrDefaultAsync(u => u.Role.ToLower() == "admin");
        if (admin == null) return;

        bool alreadyExists = await db.CompanyBrandingProfiles.AnyAsync(b => b.UserId == admin.Id);
        if (alreadyExists) return;

        var logoBytes = TryLoadAsset("zeropixel_logo.png");
        var stampBytes = TryLoadAsset("zeropixel_stamp_bank.png");
        var sigBytes = TryLoadAsset("zeropixel_signature.png");

        var (lw, lh) = ReadPngDimensions(logoBytes);
        var (sw, sh) = ReadPngDimensions(stampBytes);
        var (sigW, sigH) = ReadPngDimensions(sigBytes);

        var profile = new CompanyBrandingProfile
        {
            UserId = admin.Id,
            CompanyName = "ZEROPIXEL",
            AuthorizedPersonName = admin.FullName,
            FooterDisclaimer = "This signature is valid for this digitally generated document only and is not authorized for any other use.",

            HeaderLogoBytes = logoBytes,
            HeaderLogoFileName = logoBytes != null ? "zeropixel_logo.png" : null,
            HeaderLogoWidthPx = lw > 0 ? lw : null,
            HeaderLogoHeightPx = lh > 0 ? lh : null,
            HeaderLogoSizeBytes = logoBytes?.Length,
            HeaderLogoDisplayWidthMm = 60m,
            HeaderLogoDisplayHeightMm = 30m,
            HeaderLogoMaintainAspect = true,

            FooterStampBytes = stampBytes,
            FooterStampFileName = stampBytes != null ? "zeropixel_stamp_bank.png" : null,
            FooterStampWidthPx = sw > 0 ? sw : null,
            FooterStampHeightPx = sh > 0 ? sh : null,
            FooterStampSizeBytes = stampBytes?.Length,
            FooterStampDisplayWidthMm = 55m,
            FooterStampDisplayHeightMm = 28m,
            FooterStampMaintainAspect = true,

            SignatureBytes = sigBytes,
            SignatureFileName = sigBytes != null ? "zeropixel_signature.png" : null,
            SignatureWidthPx = sigW > 0 ? sigW : null,
            SignatureHeightPx = sigH > 0 ? sigH : null,
            SignatureSizeBytes = sigBytes?.Length,
            SignatureDisplayWidthMm = 42m,
            SignatureDisplayHeightMm = 20m,
            SignatureMaintainAspect = true,

            ApplyToQuotations = true,
            ApplyToInvoices = true,
            ShowHeaderLogo = true,
            ShowCompanyName = false, // Logo already contains ZEROPIXEL wordmark; Admin can toggle on anytime
            ShowCompanyContact = true,
            ShowFooterStamp = true,
            ShowAuthorizedSignature = true,
            ShowAuthorizedPersonName = false, // Optional; Admin can enable anytime
            ShowDesignation = true,
            ShowFooterDisclaimer = true,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        await db.CompanyBrandingProfiles.AddAsync(profile);
        await db.SaveChangesAsync();
    }

    private static byte[]? TryLoadAsset(string fileName)
    {
        var paths = new[]
        {
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Assets", fileName),
            Path.Combine(Directory.GetCurrentDirectory(), "Assets", fileName),
            Path.Combine(Directory.GetCurrentDirectory(), "backend", "ZerpPixelsCRM.Api", "Assets", fileName),
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "..", "..", "Assets", fileName)
        };
        foreach (var p in paths)
        {
            try
            {
                if (System.IO.File.Exists(p))
                    return System.IO.File.ReadAllBytes(p);
            }
            catch { }
        }
        return null;
    }

    private static (int W, int H) ReadPngDimensions(byte[]? bytes)
    {
        if (bytes == null || bytes.Length < 24) return (0, 0);
        int w = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
        int h = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
        return (w, h);
    }
}

public class CompanyBrandingResponseDto
{
    public long UserId { get; set; }
    public bool HasSavedProfile { get; set; }
    public string? CompanyName { get; set; }
    public string? CompanyAddress { get; set; }
    public string? CompanyPhone { get; set; }
    public string? CompanyEmail { get; set; }
    public string? CompanyWebsite { get; set; }
    public string? NtnNumber { get; set; }
    public string? StrnNumber { get; set; }
    public string? AuthorizedPersonName { get; set; }
    public string? AuthorizedPersonDesignation { get; set; }
    public string? FooterDisclaimer { get; set; }

    public string? HeaderLogoDataUrl { get; set; }
    public string? HeaderLogoFileName { get; set; }
    public int? HeaderLogoWidthPx { get; set; }
    public int? HeaderLogoHeightPx { get; set; }
    public int? HeaderLogoSizeBytes { get; set; }
    public decimal HeaderLogoDisplayWidthMm { get; set; } = 60m;
    public decimal HeaderLogoDisplayHeightMm { get; set; } = 30m;
    public bool HeaderLogoMaintainAspect { get; set; } = true;

    public string? FooterStampDataUrl { get; set; }
    public string? FooterStampFileName { get; set; }
    public int? FooterStampWidthPx { get; set; }
    public int? FooterStampHeightPx { get; set; }
    public int? FooterStampSizeBytes { get; set; }
    public decimal FooterStampDisplayWidthMm { get; set; } = 30m;
    public decimal FooterStampDisplayHeightMm { get; set; } = 30m;
    public bool FooterStampMaintainAspect { get; set; } = true;

    public string? SignatureDataUrl { get; set; }
    public string? SignatureFileName { get; set; }
    public int? SignatureWidthPx { get; set; }
    public int? SignatureHeightPx { get; set; }
    public int? SignatureSizeBytes { get; set; }
    public decimal SignatureDisplayWidthMm { get; set; } = 50m;
    public decimal SignatureDisplayHeightMm { get; set; } = 20m;
    public bool SignatureMaintainAspect { get; set; } = true;

    public bool ApplyToQuotations { get; set; } = true;
    public bool ApplyToInvoices { get; set; } = true;
    public bool ShowHeaderLogo { get; set; } = true;
    public bool ShowCompanyName { get; set; } = true;
    public bool ShowCompanyContact { get; set; } = true;
    public bool ShowFooterStamp { get; set; } = true;
    public bool ShowAuthorizedSignature { get; set; } = true;
    public bool ShowAuthorizedPersonName { get; set; } = true;
    public bool ShowDesignation { get; set; } = true;
    public bool ShowFooterDisclaimer { get; set; } = true;
    public DateTime? UpdatedAt { get; set; }
}

public class SaveCompanyBrandingRequest
{
    public string? CompanyName { get; set; }
    public string? CompanyAddress { get; set; }
    public string? CompanyPhone { get; set; }
    public string? CompanyEmail { get; set; }
    public string? CompanyWebsite { get; set; }
    public string? NtnNumber { get; set; }
    public string? StrnNumber { get; set; }
    public string? AuthorizedPersonName { get; set; }
    public string? AuthorizedPersonDesignation { get; set; }
    public string? FooterDisclaimer { get; set; }

    public string? HeaderLogoBase64 { get; set; }
    public string? HeaderLogoFileName { get; set; }
    public bool RemoveHeaderLogo { get; set; }
    public decimal? HeaderLogoDisplayWidthMm { get; set; }
    public decimal? HeaderLogoDisplayHeightMm { get; set; }
    public bool HeaderLogoMaintainAspect { get; set; } = true;

    public string? FooterStampBase64 { get; set; }
    public string? FooterStampFileName { get; set; }
    public bool RemoveFooterStamp { get; set; }
    public decimal? FooterStampDisplayWidthMm { get; set; }
    public decimal? FooterStampDisplayHeightMm { get; set; }
    public bool FooterStampMaintainAspect { get; set; } = true;

    public string? SignatureBase64 { get; set; }
    public string? SignatureFileName { get; set; }
    public bool RemoveSignature { get; set; }
    public decimal? SignatureDisplayWidthMm { get; set; }
    public decimal? SignatureDisplayHeightMm { get; set; }
    public bool SignatureMaintainAspect { get; set; } = true;

    public bool ApplyToQuotations { get; set; } = true;
    public bool ApplyToInvoices { get; set; } = true;
    public bool ShowHeaderLogo { get; set; } = true;
    public bool ShowCompanyName { get; set; } = true;
    public bool ShowCompanyContact { get; set; } = true;
    public bool ShowFooterStamp { get; set; } = true;
    public bool ShowAuthorizedSignature { get; set; } = true;
    public bool ShowAuthorizedPersonName { get; set; } = true;
    public bool ShowDesignation { get; set; } = true;
    public bool ShowFooterDisclaimer { get; set; } = true;
}
