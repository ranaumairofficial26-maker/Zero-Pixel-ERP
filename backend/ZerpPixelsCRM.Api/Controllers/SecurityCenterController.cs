using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Route("api/admin/security")]
[Authorize]
public class SecurityCenterController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly ICurrentUserContext _currentUser;
    private readonly SecurityAuditService _securityAudit;

    public SecurityCenterController(
        AppDbContext db,
        ICurrentUserContext currentUser,
        SecurityAuditService securityAudit)
    {
        _db = db;
        _currentUser = currentUser;
        _securityAudit = securityAudit;
    }

    // ==================== 1. PERSONAL SECURITY (ALL AUTHENTICATED USERS) ====================

    [HttpGet("my-status")]
    public IActionResult GetMySecurityStatus()
    {
        if (!_currentUser.IsAuthenticated || _currentUser.UserId <= 0)
            return Unauthorized();

        var currentJti = User.FindFirstValue(JwtRegisteredClaimNames.Jti);
        var mySessions = _securityAudit.GetActiveSessions(_currentUser.UserId)
            .Select(s => new
            {
                s.SessionId,
                s.CreatedAtUtc,
                s.LastActivityAtUtc,
                s.ExpiresAtUtc,
                s.ClientIp,
                s.UserAgent,
                IsCurrentSession = !string.IsNullOrEmpty(currentJti) && string.Equals(s.SessionId, currentJti, StringComparison.OrdinalIgnoreCase)
            })
            .ToList();

        return Ok(new
        {
            userId = _currentUser.UserId,
            email = _currentUser.Email,
            role = _currentUser.Role,
            twoFactorEnabled = _securityAudit.IsTwoFactorEnabled(_currentUser.UserId),
            activeSessions = mySessions
        });
    }

    [HttpPost("2fa/setup")]
    public IActionResult BeginTwoFactorSetup()
    {
        if (!_currentUser.IsAuthenticated || _currentUser.UserId <= 0)
            return Unauthorized();

        var (secret, uri) = _securityAudit.BeginTwoFactorSetup(_currentUser.UserId, _currentUser.Email);
        return Ok(new
        {
            secretBase32 = secret,
            otpAuthUri = uri,
            issuer = "ZeroPixelERP",
            account = _currentUser.Email
        });
    }

    public class ConfirmTwoFactorRequest
    {
        public string Code { get; set; } = string.Empty;
    }

    [HttpPost("2fa/confirm")]
    public IActionResult ConfirmTwoFactorSetup([FromBody] ConfirmTwoFactorRequest req)
    {
        if (!_currentUser.IsAuthenticated || _currentUser.UserId <= 0)
            return Unauthorized();

        var (ok, recoveryCodes, err) = _securityAudit.ConfirmTwoFactorSetup(_currentUser.UserId, _currentUser.Email, req.Code);
        if (!ok)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "2FA Verification Failed",
                Detail = err
            });
        }

        return Ok(new
        {
            enabled = true,
            recoveryCodes,
            message = "Two-Factor Authentication enabled. Store your recovery codes in a safe place."
        });
    }

    public class DisableTwoFactorRequest
    {
        public string CurrentPassword { get; set; } = string.Empty;
    }

    [HttpPost("2fa/disable")]
    public async Task<IActionResult> DisableTwoFactor([FromBody] DisableTwoFactorRequest req)
    {
        if (!_currentUser.IsAuthenticated || _currentUser.UserId <= 0)
            return Unauthorized();

        if (string.IsNullOrWhiteSpace(req.CurrentPassword))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Reauthentication Required",
                Detail = "Current password is required to disable Two-Factor Authentication."
            });
        }

        var user = await _db.AdminUsers.AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        if (user == null || !BCrypt.Net.BCrypt.Verify(req.CurrentPassword, user.PasswordHash))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Password",
                Detail = "Current password is incorrect."
            });
        }

        _securityAudit.DisableTwoFactor(_currentUser.UserId, _currentUser.Email);
        return Ok(new { enabled = false, message = "Two-Factor Authentication has been disabled." });
    }

    // ==================== 2. SUPER ADMIN SECURITY CENTER ====================

    [Authorize(Roles = "Admin")]
    [HttpGet("overview")]
    public async Task<IActionResult> GetSecurityCenterOverview([FromQuery] string? severity = null, [FromQuery] int limit = 100)
    {
        var users = await _db.AdminUsers.AsNoTracking().ToListAsync();
        var totalUsers = users.Count;
        var activeUsers = users.Count(u => u.IsActive);
        var blockedUsers = users.Count(u => !u.IsActive);
        var anyReversiblePasswordsRemaining = users.Any(u => u.AdminVisiblePassword != null);

        var currentJti = User.FindFirstValue(JwtRegisteredClaimNames.Jti);
        var activeSessions = _securityAudit.GetActiveSessions()
            .Select(s => new
            {
                s.SessionId,
                s.UserId,
                s.Email,
                s.FullName,
                s.Role,
                s.CreatedAtUtc,
                s.LastActivityAtUtc,
                s.ExpiresAtUtc,
                s.ClientIp,
                s.UserAgent,
                IsCurrentSession = !string.IsNullOrEmpty(currentJti) && string.Equals(s.SessionId, currentJti, StringComparison.OrdinalIgnoreCase)
            })
            .ToList();

        var recentEvents = _securityAudit.GetRecentEvents(limit, severity);

        return Ok(new
        {
            metrics = new
            {
                failedLoginsToday = _securityAudit.GetFailedLoginsTodayCount(),
                currentlyLockedAccounts = _securityAudit.GetCurrentlyLockedAccountsCount(),
                activeSessionsCount = activeSessions.Count,
                totalUsers,
                activeUsers,
                blockedUsers,
                twoFactorEnabledCount = _securityAudit.GetTwoFactorEnabledCount(),
                lastBackupAtUtc = _securityAudit.LastBackupAtUtc,
                lastBackupByEmail = _securityAudit.LastBackupByEmail,
                totalBackupsCreated = _securityAudit.TotalBackupsCreated
            },
            configuration = new
            {
                passwordHashing = "BCrypt (Work Factor 12, Unique Per-User Salt)",
                reversiblePasswordsStored = anyReversiblePasswordsRemaining,
                loginBruteForceProtection = "Enabled (5 attempts / 15 min per account, 15 attempts / 15 min per IP, HTTP 429 + Retry-After)",
                jwtRevocation = "Enabled (Real-time DB Hydration + Session JTI & Issued-At Watermark Revocation)",
                workspaceIsolation = "Enabled (EF Core Global Query Filters on 16 Entities + RequireModule + Ownership Checks)",
                pngUploadProtection = "Enabled (Magic-byte + IHDR + 5 MB Limit + 4096px / 12 MP Decompression-Bomb Guard)",
                securityHeaders = "Enabled (CSP, HSTS, X-Content-Type-Options: nosniff, X-Frame-Options: SAMEORIGIN, Referrer-Policy)"
            },
            activeSessions,
            recentEvents
        });
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("sessions/{sessionId}/revoke")]
    public IActionResult RevokeSession(string sessionId)
    {
        var ok = _securityAudit.RevokeSession(sessionId, _currentUser.UserId, _currentUser.Email);
        if (!ok)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Session Not Found",
                Detail = "The specified session was not found or has already expired."
            });
        }
        return Ok(new { success = true, message = "Session revoked immediately." });
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("users/{userId:long}/revoke-sessions")]
    public async Task<IActionResult> ForceLogoutUser(long userId)
    {
        var target = await _db.AdminUsers.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (target == null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "User Not Found",
                Detail = "Target user account does not exist."
            });
        }

        int count = _securityAudit.RevokeAllUserSessions(target.Id, target.Email, _currentUser.UserId, _currentUser.Email, "Super Admin forced logout");
        return Ok(new
        {
            success = true,
            revokedCount = count,
            message = $"All active tokens and sessions for {target.Email} have been invalidated."
        });
    }

    // ==================== 3. VERIFIED DATABASE SNAPSHOT BACKUP EXPORT (SUPER ADMIN) ====================

    [Authorize(Roles = "Admin")]
    [HttpGet("backup/export")]
    public async Task<IActionResult> ExportVerifiedDatabaseBackup(CancellationToken ct)
    {
        var users = await _db.AdminUsers.AsNoTracking()
            .Select(u => new
            {
                u.Id,
                u.FullName,
                u.Email,
                u.Role,
                u.IsActive,
                u.AllowedModules,
                u.RecordScope,
                u.CreatedAt,
                u.UpdatedAt
                // Never include PasswordHash or AdminVisiblePassword in exported files (Phase 3)
            })
            .ToListAsync(ct);

        var customers = await _db.Clients.IgnoreQueryFilters().AsNoTracking().ToListAsync(ct);
        var quotations = await _db.Quotations.IgnoreQueryFilters().AsNoTracking().Include(q => q.Revisions).ThenInclude(r => r.Items).ToListAsync(ct);
        var invoices = await _db.Invoices.IgnoreQueryFilters().AsNoTracking().Include(i => i.Items).ToListAsync(ct);
        var orders = await _db.PrintingOrders.IgnoreQueryFilters().AsNoTracking().Include(o => o.Items).ToListAsync(ct);
        var jobs = await _db.ProductionJobs.IgnoreQueryFilters().AsNoTracking().ToListAsync(ct);
        var jobSheets = await _db.ProductionJobSheets.IgnoreQueryFilters().AsNoTracking().ToListAsync(ct);
        var suppliers = await _db.Suppliers.IgnoreQueryFilters().AsNoTracking().ToListAsync(ct);
        var purchaseOrders = await _db.PurchaseOrders.IgnoreQueryFilters().AsNoTracking().Include(p => p.Items).ToListAsync(ct);
        var supplierBills = await _db.SupplierBills.IgnoreQueryFilters().AsNoTracking().Include(b => b.Items).ToListAsync(ct);
        var supplierPayments = await _db.SupplierPayments.IgnoreQueryFilters().AsNoTracking().ToListAsync(ct);
        var customerReceipts = await _db.CustomerReceipts.IgnoreQueryFilters().AsNoTracking().Include(r => r.Allocations).ToListAsync(ct);
        var chartOfAccounts = await _db.ChartOfAccounts.AsNoTracking().ToListAsync(ct);
        var journalEntries = await _db.JournalEntries.IgnoreQueryFilters().AsNoTracking().Include(j => j.Lines).ToListAsync(ct);
        var brandingProfiles = await _db.CompanyBrandingProfiles.AsNoTracking()
            .Select(b => new
            {
                b.Id,
                b.UserId,
                b.CompanyName,
                b.CompanyAddress,
                b.CompanyPhone,
                b.CompanyEmail,
                b.CompanyWebsite,
                b.NtnNumber,
                b.StrnNumber,
                b.FooterDisclaimer,
                b.HeaderLogoFileName,
                b.HeaderLogoWidthPx,
                b.HeaderLogoHeightPx,
                b.FooterStampFileName,
                b.SignatureFileName,
                b.ApplyToQuotations,
                b.ApplyToInvoices,
                b.ShowHeaderLogo,
                b.ShowCompanyName,
                b.ShowCompanyContact,
                b.ShowFooterStamp,
                b.ShowAuthorizedSignature,
                b.ShowFooterDisclaimer,
                b.UpdatedAt
            })
            .ToListAsync(ct);

        var snapshot = new
        {
            metadata = new
            {
                system = "Zero Pixel ERP",
                backupVersion = "2026.11-EnterpriseSecurity",
                exportedAtUtc = DateTime.UtcNow,
                exportedByUserId = _currentUser.UserId,
                exportedByEmail = _currentUser.Email,
                recordCounts = new
                {
                    users = users.Count,
                    customers = customers.Count,
                    quotations = quotations.Count,
                    invoices = invoices.Count,
                    orders = orders.Count,
                    jobs = jobs.Count,
                    jobSheets = jobSheets.Count,
                    suppliers = suppliers.Count,
                    purchaseOrders = purchaseOrders.Count,
                    supplierBills = supplierBills.Count,
                    supplierPayments = supplierPayments.Count,
                    customerReceipts = customerReceipts.Count,
                    chartOfAccounts = chartOfAccounts.Count,
                    journalEntries = journalEntries.Count,
                    brandingProfiles = brandingProfiles.Count
                }
            },
            users,
            customers,
            quotations,
            invoices,
            orders,
            jobs,
            jobSheets,
            suppliers,
            purchaseOrders,
            supplierBills,
            supplierPayments,
            customerReceipts,
            chartOfAccounts,
            journalEntries,
            brandingProfiles
        };

        var json = JsonSerializer.Serialize(snapshot, new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            WriteIndented = false,
            ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles
        });

        var bytes = Encoding.UTF8.GetBytes(json);
        _securityAudit.RecordBackupCreated(
            _currentUser.UserId,
            _currentUser.Email,
            $"Exported verified database snapshot backup ({bytes.Length / 1024.0:F1} KB; {users.Count} users, {customers.Count} customers, {invoices.Count} invoices, {quotations.Count} quotations).");

        var fileName = $"ZeroPixelERP_VerifiedBackup_{DateTime.UtcNow:yyyyMMdd_HHmmss}UTC.json";
        return File(bytes, "application/json", fileName);
    }
}
