using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using ZerpPixelsCRM.Api.Controllers;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Implementations;
using ZerpPixelsCRM.Api.Security;
using ZerpPixelsCRM.Api.Services;

namespace ZerpPixelsCRM.Tests;

public class EnterpriseSecurityHardeningTests
{
    private static IConfiguration CreateTestConfiguration()
    {
        var dict = new Dictionary<string, string?>
        {
            ["Jwt:Key"] = "UnitTest_SuperSecure_Jwt_Signing_Key_2026_AtLeast32Chars!",
            ["Jwt:Issuer"] = "ZeroPixelApi",
            ["Jwt:Audience"] = "ZeroPixelAdmin",
            ["Jwt:ExpiryMinutes"] = "60"
        };
        return new ConfigurationBuilder().AddInMemoryCollection(dict).Build();
    }

    private static AppDbContext CreateInMemoryDbContext(string dbName, ICurrentUserContext? userCtx = null)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(databaseName: dbName)
            .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        return new AppDbContext(options, userCtx);
    }

    private static ICurrentUserContext CreateHydratedUserContext(long userId, string email, string role, params string[] modules)
    {
        var ctx = new CurrentUserContext();
        ctx.Hydrate(new AdminUser
        {
            Id = userId,
            Email = email,
            FullName = $"User {userId}",
            Role = role,
            IsActive = true,
            RecordScope = role.Equals("Admin", StringComparison.OrdinalIgnoreCase) ? "All" : "Own",
            AllowedModules = role.Equals("Admin", StringComparison.OrdinalIgnoreCase)
                ? null
                : System.Text.Json.JsonSerializer.Serialize(modules)
        });
        return ctx;
    }

    [Fact]
    public async Task PasswordPolicy_And_NoPlaintextRetrieval_AreEnforced()
    {
        var dbName = Guid.NewGuid().ToString();
        using var db = CreateInMemoryDbContext(dbName);
        var uow = new UnitOfWork(db);
        var config = CreateTestConfiguration();
        var audit = new SecurityAuditService(config);
        var authService = new AuthService(uow, config, NullLogger<AuthService>.Instance, null, audit);

        // 1. Reject short / weak / compromised passwords
        var weakResult = await authService.CreateUserAsync(new CreateManagedUserRequest
        {
            FullName = "Employee One",
            Email = "emp1@company.com",
            Password = "password123",
            Role = "Staff",
            AllowedModules = new List<string> { "invoices" }
        });
        Assert.False(weakResult.Success);

        // 2. Accept strong password & verify no reversible password is stored or returned
        var strongResult = await authService.CreateUserAsync(new CreateManagedUserRequest
        {
            FullName = "Employee One",
            Email = "emp1@company.com",
            Password = "Strong#Pass2026!Secure",
            Role = "Staff",
            AllowedModules = new List<string> { "invoices" }
        });
        Assert.True(strongResult.Success);
        Assert.NotNull(strongResult.User);
        Assert.Null(strongResult.User!.AssignedPassword);

        var dbUser = await db.AdminUsers.FirstAsync(u => u.Email == "emp1@company.com");
        Assert.Null(dbUser.AdminVisiblePassword);
        Assert.NotEqual("Strong#Pass2026!Secure", dbUser.PasswordHash);
        Assert.True(BCrypt.Net.BCrypt.Verify("Strong#Pass2026!Secure", dbUser.PasswordHash));

        var allUsers = await authService.GetAllUsersAsync();
        Assert.All(allUsers, u => Assert.Null(u.AssignedPassword));
    }

    [Fact]
    public async Task BruteForceProtection_LocksAccountAfterFiveFailedAttempts_AndSetsRetryAfter()
    {
        var dbName = Guid.NewGuid().ToString();
        using var db = CreateInMemoryDbContext(dbName);
        var uow = new UnitOfWork(db);
        var config = CreateTestConfiguration();
        var audit = new SecurityAuditService(config);
        var authService = new AuthService(uow, config, NullLogger<AuthService>.Instance, null, audit);

        await authService.CreateUserAsync(new CreateManagedUserRequest
        {
            FullName = "Target User",
            Email = "target@company.com",
            Password = "Valid#Password2026!",
            Role = "Staff",
            AllowedModules = new List<string> { "customers" }
        });

        // 5 consecutive failed attempts
        LoginAttemptResult lastAttempt = new();
        for (int i = 0; i < 5; i++)
        {
            lastAttempt = await authService.LoginWithProtectionAsync(new LoginRequest
            {
                Email = "target@company.com",
                Password = $"WrongPass#{i}"
            }, "10.0.0.50");
        }

        Assert.True(lastAttempt.IsLockedOut);
        Assert.True(lastAttempt.RetryAfterSeconds > 0);

        // Even valid password must be blocked while locked out
        var blockedValid = await authService.LoginWithProtectionAsync(new LoginRequest
        {
            Email = "target@company.com",
            Password = "Valid#Password2026!"
        }, "10.0.0.50");
        Assert.False(blockedValid.Success);
        Assert.True(blockedValid.IsLockedOut);
    }

    [Fact]
    public async Task SessionRevocation_And_PasswordChange_InvalidatePreviousTokens()
    {
        var dbName = Guid.NewGuid().ToString();
        using var db = CreateInMemoryDbContext(dbName);
        var uow = new UnitOfWork(db);
        var config = CreateTestConfiguration();
        var audit = new SecurityAuditService(config);
        var authService = new AuthService(uow, config, NullLogger<AuthService>.Instance, null, audit);

        var created = await authService.CreateUserAsync(new CreateManagedUserRequest
        {
            FullName = "Session User",
            Email = "session@company.com",
            Password = "Initial#Password2026!",
            Role = "Staff",
            AllowedModules = new List<string> { "quotations" }
        });
        long userId = created.User!.Id;

        var login = await authService.LoginWithProtectionAsync(new LoginRequest
        {
            Email = "session@company.com",
            Password = "Initial#Password2026!"
        }, "127.0.0.1");
        Assert.True(login.Success);

        var activeSessions = audit.GetActiveSessions(userId);
        Assert.Single(activeSessions);
        var sessionId = activeSessions[0].SessionId;
        var initialIssuedAt = activeSessions[0].CreatedAtUtc;

        Assert.True(audit.ValidateAndTouchSession(userId, sessionId, initialIssuedAt));

        // Changing password must revoke all older tokens/sessions
        await Task.Delay(15);
        var pwdChange = await authService.ChangeAdminPasswordAsync(userId, "session@company.com", new ChangeAdminPasswordRequest
        {
            CurrentPassword = "Initial#Password2026!",
            NewPassword = "Rotated#Password2026!",
            ConfirmNewPassword = "Rotated#Password2026!"
        });
        Assert.True(pwdChange.Success);

        // Old token issued before password change is now rejected
        Assert.False(audit.ValidateAndTouchSession(userId, sessionId, initialIssuedAt));
    }

    [Fact]
    public void TotpTwoFactor_Setup_Verification_ReplayProtection_And_RecoveryCodes_Work()
    {
        var config = CreateTestConfiguration();
        var audit = new SecurityAuditService(config);
        long userId = 99;
        string email = "admin@company.com";

        var (secretBase32, otpUri) = audit.BeginTwoFactorSetup(userId, email);
        Assert.False(string.IsNullOrWhiteSpace(secretBase32));
        Assert.Contains("otpauth://totp/", otpUri);

        long currentStep = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;
        var keyBytes = SecurityAuditService.FromBase32(secretBase32);
        var validCode = SecurityAuditService.ComputeTotp(keyBytes, currentStep);

        var (confirmed, recoveryCodes, err) = audit.ConfirmTwoFactorSetup(userId, email, validCode);
        Assert.True(confirmed, err);
        Assert.NotNull(recoveryCodes);
        Assert.Equal(8, recoveryCodes!.Count);
        Assert.True(audit.IsTwoFactorEnabled(userId));

        // Replay of the exact same TOTP time step must be rejected
        Assert.False(audit.VerifyUserSecondFactor(userId, email, validCode));

        // Recovery code works once and cannot be reused
        var firstRecovery = recoveryCodes[0];
        Assert.True(audit.VerifyUserSecondFactor(userId, email, firstRecovery));
        Assert.False(audit.VerifyUserSecondFactor(userId, email, firstRecovery));
    }

    [Fact]
    public async Task WorkspaceIsolation_And_CollisionSafeNumbering_PreventCrossUserAccess()
    {
        var dbName = Guid.NewGuid().ToString();

        var userACtx = CreateHydratedUserContext(10, "usera@company.com", "Staff", "customers", "invoices", "procurement", "finance");
        var userBCtx = CreateHydratedUserContext(20, "userb@company.com", "Staff", "customers", "invoices", "procurement", "finance");

        // User A creates a Customer, Invoice, and Purchase Order
        using (var dbA = CreateInMemoryDbContext(dbName, userACtx))
        {
            dbA.Clients.Add(new Client { ClientId = 1, CompanyName = "UserA Private Client", Phone = "03001111111" });
            dbA.Invoices.Add(new Invoice { Id = 1, InvoiceNumber = "INV-0001", CustomerId = 1, CustomerName = "UserA Private Client", Total = 1000, Balance = 1000 });
            dbA.PurchaseOrders.Add(new PurchaseOrder { Id = 1, PoNumber = $"PO-{DateTime.UtcNow:yyyyMM}-0001", SupplierId = 1, Status = "Draft" });
            await dbA.SaveChangesAsync();
        }

        // User B queries the same database: Global Query Filters must hide User A's records
        using (var dbB = CreateInMemoryDbContext(dbName, userBCtx))
        {
            Assert.Empty(await dbB.Clients.ToListAsync());
            Assert.Empty(await dbB.Invoices.ToListAsync());
            Assert.Empty(await dbB.PurchaseOrders.ToListAsync());

            // Yet collision-safe numbering for User B sees User A's PO-YYYYMM-0001 via IgnoreQueryFilters and generates 0002
            var poRepoB = new PurchaseOrderRepository(dbB);
            var nextPo = await poRepoB.GetNextPoNumberAsync();
            Assert.EndsWith("-0002", nextPo);
        }
    }

    [Fact]
    public async Task CompanyBranding_RejectsDecompressionBombPng_And_BlocksCrossWorkspaceAccess()
    {
        var dbName = Guid.NewGuid().ToString();
        var userACtx = CreateHydratedUserContext(10, "usera@company.com", "Staff", "invoices");
        var userBCtx = CreateHydratedUserContext(20, "userb@company.com", "Staff", "invoices");
        var config = CreateTestConfiguration();
        var audit = new SecurityAuditService(config);

        using var dbB = CreateInMemoryDbContext(dbName, userBCtx);
        var brandingRepository = new CompanyBrandingRepository(dbB);
        var controllerB = new CompanyBrandingController(brandingRepository, userBCtx, audit);

        // 1. User B attempting to fetch User A's branding must receive 403 Forbid
        var crossAccess = await controllerB.GetBrandingByUser(10);
        Assert.IsType<ForbidResult>(crossAccess.Result);

        // 2. Forged PNG header claiming 8000 x 8000 (64 MP decompression bomb) must be rejected with 400 BadRequest
        var bombBytes = new byte[32];
        byte[] sig = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
        Buffer.BlockCopy(sig, 0, bombBytes, 0, 8);
        bombBytes[12] = (byte)'I'; bombBytes[13] = (byte)'H'; bombBytes[14] = (byte)'D'; bombBytes[15] = (byte)'R';
        // Width = 8000 (0x00001F40), Height = 8000 (0x00001F40)
        bombBytes[18] = 0x1F; bombBytes[19] = 0x40;
        bombBytes[22] = 0x1F; bombBytes[23] = 0x40;

        var saveRes = await controllerB.SaveMyBranding(new SaveCompanyBrandingRequest
        {
            HeaderLogoBase64 = Convert.ToBase64String(bombBytes),
            HeaderLogoFileName = "../../evil.png"
        });
        Assert.IsType<BadRequestObjectResult>(saveRes.Result);
    }
}
