using Microsoft.IdentityModel.Tokens;
using System.Collections.Concurrent;
using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Repositories.Interfaces;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Services;

public class AuthService : IAuthService
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly IConfiguration _configuration;
    private readonly ILogger<AuthService> _logger;
    private readonly IHostEnvironment? _env;
    private readonly SecurityAuditService? _securityAudit;

    private static readonly ConcurrentDictionary<long, (int FailedCount, DateTime WindowStart, DateTime? LockedUntil)> _passwordAttemptTracker = new();
    private const int MaxFailedPasswordAttempts = 5;
    private static readonly TimeSpan AttemptWindow = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);

    private static readonly HashSet<string> CompromisedPasswords = new(StringComparer.OrdinalIgnoreCase)
    {
        "password", "password123", "password@123", "admin123", "admin@123",
        "12345678", "123456789", "1234567890", "qwerty123", "qwerty@123",
        "welcome123", "welcome@123", "letmein123", "iloveyou123", "Pakistan@123",
        "Lahore@123", "Zeropixel@123", "Pass@1234"
    };

    public AuthService(
        IUnitOfWork unitOfWork,
        IConfiguration configuration,
        ILogger<AuthService> logger,
        IHostEnvironment? env = null,
        SecurityAuditService? securityAudit = null)
    {
        _unitOfWork = unitOfWork;
        _configuration = configuration;
        _logger = logger;
        _env = env;
        _securityAudit = securityAudit;
    }

    public async Task<AuthResponse?> LoginAsync(LoginRequest request)
    {
        var res = await LoginWithProtectionAsync(request);
        return res.Response;
    }

    public async Task<LoginAttemptResult> LoginWithProtectionAsync(
        LoginRequest request,
        string? clientIp = null,
        string? userAgent = null,
        string? correlationId = null)
    {
        var email = (request.Email ?? string.Empty).Trim().ToLowerInvariant();

        if (_securityAudit != null)
        {
            var (isLocked, retryAfter) = _securityAudit.CheckLoginAllowed(email, clientIp);
            if (isLocked)
            {
                var mins = Math.Max(1, (int)Math.Ceiling(retryAfter / 60.0));
                return new LoginAttemptResult
                {
                    Success = false,
                    IsLockedOut = true,
                    RetryAfterSeconds = retryAfter,
                    ErrorMessage = $"Too many failed login attempts. Please try again in {mins} minute(s)."
                };
            }
        }

        var admin = await _unitOfWork.AdminUsers.GetTrackedByEmailAsync(email);

        if (admin == null || !admin.IsActive)
        {
            _logger.LogWarning("Failed login attempt for {Email}", email);
            if (_securityAudit != null)
            {
                var (lockedNow, retrySecs) = _securityAudit.RecordFailedLogin(email, clientIp, correlationId);
                if (lockedNow)
                {
                    var mins = Math.Max(1, (int)Math.Ceiling(retrySecs / 60.0));
                    return new LoginAttemptResult
                    {
                        Success = false,
                        IsLockedOut = true,
                        RetryAfterSeconds = retrySecs,
                        ErrorMessage = $"Too many failed login attempts. Please try again in {mins} minute(s)."
                    };
                }
            }
            return new LoginAttemptResult { Success = false, ErrorMessage = "Invalid email or password." };
        }

        bool isPasswordValid = BCrypt.Net.BCrypt.Verify(request.Password, admin.PasswordHash);
        if (!isPasswordValid)
        {
            _logger.LogWarning("Invalid password for user {Email}", email);
            if (_securityAudit != null)
            {
                var (lockedNow, retrySecs) = _securityAudit.RecordFailedLogin(email, clientIp, correlationId);
                if (lockedNow)
                {
                    var mins = Math.Max(1, (int)Math.Ceiling(retrySecs / 60.0));
                    return new LoginAttemptResult
                    {
                        Success = false,
                        IsLockedOut = true,
                        RetryAfterSeconds = retrySecs,
                        ErrorMessage = $"Too many failed login attempts. Please try again in {mins} minute(s)."
                    };
                }
            }
            return new LoginAttemptResult { Success = false, ErrorMessage = "Invalid email or password." };
        }

        // Check optional TOTP Two-Factor Authentication if enabled for this account
        if (_securityAudit != null && _securityAudit.IsTwoFactorEnabled(admin.Id))
        {
            if (string.IsNullOrWhiteSpace(request.TwoFactorCode))
            {
                return new LoginAttemptResult
                {
                    Success = false,
                    RequiresTwoFactor = true,
                    ErrorMessage = "Two-Factor Authentication code is required for this account."
                };
            }

            if (!_securityAudit.VerifyUserSecondFactor(admin.Id, admin.Email, request.TwoFactorCode))
            {
                _securityAudit.RecordFailedLogin(email, clientIp, correlationId);
                return new LoginAttemptResult
                {
                    Success = false,
                    RequiresTwoFactor = true,
                    ErrorMessage = "Invalid or expired Two-Factor Authentication code."
                };
            }
        }

        // Clear any legacy reversible password column on login if still present
        if (admin.AdminVisiblePassword != null)
        {
            admin.AdminVisiblePassword = null;
            _unitOfWork.AdminUsers.Update(admin);
            await _unitOfWork.CompleteAsync();
        }

        _securityAudit?.ClearFailedLogins(email, clientIp);

        var issuedAt = DateTime.UtcNow;
        var expiresAt = issuedAt.AddMinutes(GetJwtExpiryMinutes());
        var jti = Guid.NewGuid().ToString("N");
        var token = GenerateJwtToken(admin, issuedAt, expiresAt, jti);

        _securityAudit?.RegisterSession(jti, admin.Id, admin.Email, admin.FullName, admin.Role, issuedAt, expiresAt, clientIp, userAgent);
        _securityAudit?.LogEvent(new SecurityAuditEvent
        {
            ActorUserId = admin.Id,
            ActorEmail = admin.Email,
            WorkspaceId = admin.Id,
            Action = "LOGIN_SUCCESS",
            Result = "Success",
            Severity = "Info",
            ClientIp = clientIp,
            CorrelationId = correlationId,
            Description = $"User {admin.Email} ({admin.Role}) logged in successfully."
        });

        _logger.LogInformation("Admin user {Email} logged in successfully", admin.Email);

        return new LoginAttemptResult
        {
            Success = true,
            Response = new AuthResponse
            {
                Token = token,
                Email = admin.Email,
                FullName = admin.FullName,
                Role = admin.Role,
                AllowedModules = ParseAllowedModules(admin),
                RecordScope = string.Equals(admin.Role, "Admin", StringComparison.OrdinalIgnoreCase) ? "All" : CurrentUserContext.NormalizeScope(admin.RecordScope),
                ExpiresAt = expiresAt
            }
        };
    }

    public async Task SeedAdminUserAsync()
    {
        var configuredEmail = _configuration["AdminSeed:Email"]?.Trim().ToLowerInvariant();
        var configuredPassword = _configuration["AdminSeed:Password"];
        var configuredFullName = _configuration["AdminSeed:FullName"]?.Trim();

        if (!string.IsNullOrWhiteSpace(configuredEmail) && !string.IsNullOrWhiteSpace(configuredPassword))
        {
            var existingConfiguredAdmin = await _unitOfWork.AdminUsers.GetByEmailAsync(configuredEmail);
            if (existingConfiguredAdmin == null)
            {
                var seededAdmin = new AdminUser
                {
                    Email = configuredEmail,
                    FullName = string.IsNullOrWhiteSpace(configuredFullName) ? "Naveed Ahmad" : configuredFullName,
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword(configuredPassword),
                    Role = "Admin",
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow
                };

                await _unitOfWork.AdminUsers.AddAsync(seededAdmin);
                await _unitOfWork.CompleteAsync();

                _logger.LogInformation("Seeded configured Admin user: {Email}", configuredEmail);
            }
            return;
        }

        var anyAdmin = await _unitOfWork.AdminUsers.AnyAsync();
        if (!anyAdmin)
        {
            if (_env != null && !_env.IsDevelopment())
            {
                throw new InvalidOperationException(
                    "No admin user exists in the database. In non-development environments, AdminSeed__Email and AdminSeed__Password environment variables must be configured to create the initial admin account.");
            }

            var defaultEmail = string.IsNullOrWhiteSpace(configuredEmail) ? "admin@zeropixel.com" : configuredEmail;
            var defaultPassword = string.IsNullOrWhiteSpace(configuredPassword) ? "Admin@123456" : configuredPassword;
            var defaultAdmin = new AdminUser
            {
                Email = defaultEmail,
                FullName = string.IsNullOrWhiteSpace(configuredFullName) ? "Naveed Ahmad" : configuredFullName,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(defaultPassword),
                Role = "Admin",
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };

            await _unitOfWork.AdminUsers.AddAsync(defaultAdmin);
            await _unitOfWork.CompleteAsync();

            _logger.LogInformation("Seeded default development Admin user: {Email}", defaultEmail);
        }

        // Security Hardening (Phase 3): Scrub any legacy reversible AdminVisiblePassword values from PostgreSQL
        // while preserving one-way BCrypt PasswordHash so existing users remain able to log in safely.
        var allExistingUsers = await _unitOfWork.AdminUsers.GetAllAsync();
        foreach (var u in allExistingUsers.Where(x => x.AdminVisiblePassword != null))
        {
            var tracked = await _unitOfWork.AdminUsers.GetTrackedByIdAsync(u.Id);
            if (tracked != null && tracked.AdminVisiblePassword != null)
            {
                tracked.AdminVisiblePassword = null;
                _unitOfWork.AdminUsers.Update(tracked);
            }
        }
        await _unitOfWork.CompleteAsync();
    }

    public async Task<AdminProfileResponse?> GetAdminProfileAsync(long? userId, string? email)
    {
        var admin = await ResolveTrackedAdminAsync(userId, email);
        if (admin == null)
        {
            return null;
        }

        return new AdminProfileResponse
        {
            AdminName = admin.FullName,
            FullName = admin.FullName,
            Email = admin.Email,
            Role = admin.Role,
            AllowedModules = ParseAllowedModules(admin),
            RecordScope = string.Equals(admin.Role, "Admin", StringComparison.OrdinalIgnoreCase) ? "All" : CurrentUserContext.NormalizeScope(admin.RecordScope),
            UpdatedAt = admin.UpdatedAt
        };
    }

    public async Task<(bool Success, string? ErrorMessage, int StatusCode, AdminProfileResponse? Profile)> UpdateAdminProfileAsync(
        long? userId,
        string? currentEmail,
        UpdateAdminProfileRequest request)
    {
        var admin = await ResolveTrackedAdminAsync(userId, currentEmail);
        if (admin == null)
        {
            return (false, "Authenticated admin account was not found.", StatusCodes.Status404NotFound, null);
        }

        var rawName = !string.IsNullOrWhiteSpace(request.AdminName)
            ? request.AdminName.Trim()
            : (request.FullName?.Trim() ?? string.Empty);

        var rawEmail = request.Email?.Trim().ToLowerInvariant() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(rawName))
        {
            return (false, "Admin Name is required.", StatusCodes.Status400BadRequest, null);
        }

        if (rawName.Length < 2 || rawName.Length > 150)
        {
            return (false, "Admin Name must be between 2 and 150 characters.", StatusCodes.Status400BadRequest, null);
        }

        if (string.IsNullOrWhiteSpace(rawEmail))
        {
            return (false, "Email Address is required.", StatusCodes.Status400BadRequest, null);
        }

        var emailValidator = new EmailAddressAttribute();
        if (!emailValidator.IsValid(rawEmail) || !Regex.IsMatch(rawEmail, @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
        {
            return (false, "Please enter a valid Email Address.", StatusCodes.Status400BadRequest, null);
        }

        if (rawEmail.Length > 150)
        {
            return (false, "Email Address cannot exceed 150 characters.", StatusCodes.Status400BadRequest, null);
        }

        bool emailTaken = await _unitOfWork.AdminUsers.EmailExistsAsync(rawEmail, admin.Id);
        if (emailTaken)
        {
            return (false, "This email address is already in use by another account.", StatusCodes.Status409Conflict, null);
        }

        admin.FullName = rawName;
        admin.Email = rawEmail;
        admin.UpdatedAt = DateTime.UtcNow;

        _unitOfWork.AdminUsers.Update(admin);
        await _unitOfWork.CompleteAsync();

        var expiresAt = DateTime.UtcNow.AddMinutes(GetJwtExpiryMinutes());
        var refreshedToken = GenerateJwtToken(admin, expiresAt);

        _logger.LogInformation("Admin user ID {AdminId} updated profile information", admin.Id);

        var profile = new AdminProfileResponse
        {
            AdminName = admin.FullName,
            FullName = admin.FullName,
            Email = admin.Email,
            Role = admin.Role,
            AllowedModules = ParseAllowedModules(admin),
            RecordScope = string.Equals(admin.Role, "Admin", StringComparison.OrdinalIgnoreCase) ? "All" : CurrentUserContext.NormalizeScope(admin.RecordScope),
            UpdatedAt = admin.UpdatedAt,
            Token = refreshedToken
        };

        return (true, null, StatusCodes.Status200OK, profile);
    }

    public async Task<(bool Success, string? ErrorMessage, int StatusCode, string? NewToken)> ChangeAdminPasswordAsync(
        long? userId,
        string? currentEmail,
        ChangeAdminPasswordRequest request)
    {
        var admin = await ResolveTrackedAdminAsync(userId, currentEmail);
        if (admin == null)
        {
            return (false, "Authenticated admin account was not found.", StatusCodes.Status404NotFound, null);
        }

        // Check rate limiting for password change attempts
        var now = DateTime.UtcNow;
        if (_passwordAttemptTracker.TryGetValue(admin.Id, out var attemptState))
        {
            if (attemptState.LockedUntil.HasValue && attemptState.LockedUntil.Value > now)
            {
                var remainingMinutes = Math.Max(1, (int)Math.Ceiling((attemptState.LockedUntil.Value - now).TotalMinutes));
                return (
                    false,
                    $"Too many failed password attempts. Please try again in {remainingMinutes} minute(s).",
                    StatusCodes.Status429TooManyRequests,
                    null);
            }
        }

        var confirmPassword = !string.IsNullOrEmpty(request.ConfirmNewPassword)
            ? request.ConfirmNewPassword
            : (request.ConfirmPassword ?? string.Empty);

        if (string.IsNullOrWhiteSpace(request.CurrentPassword) ||
            string.IsNullOrWhiteSpace(request.NewPassword) ||
            string.IsNullOrWhiteSpace(confirmPassword))
        {
            return (false, "Current password, new password, and confirmation password are all required.", StatusCodes.Status400BadRequest, null);
        }

        bool isCurrentValid = BCrypt.Net.BCrypt.Verify(request.CurrentPassword, admin.PasswordHash);
        if (!isCurrentValid)
        {
            RecordFailedPasswordAttempt(admin.Id, now);
            _logger.LogWarning("Failed password change attempt (invalid current password) for Admin ID {AdminId}", admin.Id);
            return (false, "Current password is incorrect.", StatusCodes.Status400BadRequest, null);
        }

        if (request.NewPassword != confirmPassword)
        {
            return (false, "New password and confirmation password do not match.", StatusCodes.Status400BadRequest, null);
        }

        bool isSameAsCurrent = BCrypt.Net.BCrypt.Verify(request.NewPassword, admin.PasswordHash);
        if (isSameAsCurrent)
        {
            return (false, "New password cannot be the same as your current password.", StatusCodes.Status400BadRequest, null);
        }

        if (!IsStrongPassword(request.NewPassword, out var policyError))
        {
            return (false, policyError, StatusCodes.Status400BadRequest, null);
        }

        // Clear rate limit state after successful verification
        _passwordAttemptTracker.TryRemove(admin.Id, out _);

        admin.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword, workFactor: 12);
        admin.AdminVisiblePassword = null; // Never store reversible passwords
        admin.UpdatedAt = DateTime.UtcNow;

        _unitOfWork.AdminUsers.Update(admin);
        await _unitOfWork.CompleteAsync();

        // Revoke older sessions before issuing the new token
        _securityAudit?.RevokeAllUserSessions(admin.Id, admin.Email, admin.Id, admin.Email, "Password changed by user");

        var issuedAt = DateTime.UtcNow;
        var expiresAt = issuedAt.AddMinutes(GetJwtExpiryMinutes());
        var jti = Guid.NewGuid().ToString("N");
        var newToken = GenerateJwtToken(admin, issuedAt, expiresAt, jti);
        _securityAudit?.RegisterSession(jti, admin.Id, admin.Email, admin.FullName, admin.Role, issuedAt, expiresAt, null, null);
        _securityAudit?.LogEvent(new SecurityAuditEvent
        {
            ActorUserId = admin.Id,
            ActorEmail = admin.Email,
            WorkspaceId = admin.Id,
            Action = "PASSWORD_CHANGED",
            Result = "Success",
            Severity = "Info",
            Description = $"User {admin.Email} changed their account password."
        });

        _logger.LogInformation("Admin user ID {AdminId} changed password successfully", admin.Id);

        return (true, null, StatusCodes.Status200OK, newToken);
    }

    private async Task<AdminUser?> ResolveTrackedAdminAsync(long? userId, string? email)
    {
        if (userId.HasValue && userId.Value > 0)
        {
            var byId = await _unitOfWork.AdminUsers.GetTrackedByIdAsync(userId.Value);
            if (byId != null)
            {
                return byId;
            }
        }

        if (!string.IsNullOrWhiteSpace(email))
        {
            return await _unitOfWork.AdminUsers.GetTrackedByEmailAsync(email);
        }

        return null;
    }

    private static void RecordFailedPasswordAttempt(long adminId, DateTime now)
    {
        _passwordAttemptTracker.AddOrUpdate(
            adminId,
            _ => (1, now, null),
            (_, existing) =>
            {
                if (now - existing.WindowStart > AttemptWindow)
                {
                    return (1, now, null);
                }

                int nextCount = existing.FailedCount + 1;
                DateTime? lockedUntil = nextCount >= MaxFailedPasswordAttempts
                    ? now.Add(LockoutDuration)
                    : null;

                return (nextCount, existing.WindowStart, lockedUntil);
            });
    }

    public static bool IsStrongPassword(string password, out string errorMessage)
    {
        if (string.IsNullOrEmpty(password) || password.Length < 8)
        {
            errorMessage = "Password must be at least 8 characters long (12+ recommended).";
            return false;
        }

        if (password.Length > 128)
        {
            errorMessage = "Password cannot exceed 128 characters.";
            return false;
        }

        if (CompromisedPasswords.Contains(password.Trim()))
        {
            errorMessage = "This password appears in known compromised password lists. Please choose a stronger password.";
            return false;
        }

        // Support long passphrases (16+ chars with multiple words/spaces) OR standard multi-class complexity
        bool isLongPassphrase = password.Length >= 16 && password.Trim().Contains(' ');
        if (!isLongPassphrase)
        {
            if (!password.Any(char.IsUpper))
            {
                errorMessage = "Password must contain at least one uppercase letter (A-Z).";
                return false;
            }

            if (!password.Any(char.IsLower))
            {
                errorMessage = "Password must contain at least one lowercase letter (a-z).";
                return false;
            }

            if (!password.Any(char.IsDigit))
            {
                errorMessage = "Password must contain at least one number (0-9).";
                return false;
            }

            if (!password.Any(ch => !char.IsLetterOrDigit(ch)))
            {
                errorMessage = "Password must contain at least one special character (e.g., @, #, $, !, %).";
                return false;
            }
        }

        errorMessage = string.Empty;
        return true;
    }

    private int GetJwtExpiryMinutes()
    {
        return int.TryParse(_configuration["Jwt:ExpiryMinutes"], out var minutes) && minutes > 0
            ? minutes
            : 720;
    }

    private string GenerateJwtToken(AdminUser user, DateTime expiresAt)
        => GenerateJwtToken(user, DateTime.UtcNow, expiresAt, Guid.NewGuid().ToString("N"));

    private string GenerateJwtToken(AdminUser user, DateTime issuedAtUtc, DateTime expiresAt, string jti)
    {
        var secretKey = _configuration["Jwt:Key"];
        if (string.IsNullOrWhiteSpace(secretKey) || secretKey.Length < 32)
        {
            throw new InvalidOperationException("JWT signing key (Jwt:Key) is missing or shorter than 32 characters.");
        }
        var issuer = _configuration["Jwt:Issuer"] ?? "ZeroPixelApi";
        var audience = _configuration["Jwt:Audience"] ?? "ZeroPixelAdmin";

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var iatSeconds = new DateTimeOffset(issuedAtUtc).ToUnixTimeSeconds();

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.Email, user.Email),
            new Claim(ClaimTypes.Name, user.FullName),
            new Claim(ClaimTypes.Role, user.Role),
            new Claim(JwtRegisteredClaimNames.Jti, jti),
            new Claim(JwtRegisteredClaimNames.Iat, iatSeconds.ToString(), ClaimValueTypes.Integer64)
        };

        var tokenDescriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),
            NotBefore = issuedAtUtc.AddSeconds(-5),
            Expires = expiresAt,
            Issuer = issuer,
            Audience = audience,
            SigningCredentials = credentials
        };

        var tokenHandler = new JwtSecurityTokenHandler();
        var token = tokenHandler.CreateToken(tokenDescriptor);
        return tokenHandler.WriteToken(token);
    }

    // ==================== USER & MODULE PERMISSIONS MANAGEMENT ====================

    public async Task<List<ManagedUserResponse>> GetAllUsersAsync()
    {
        var users = await _unitOfWork.AdminUsers.GetAllAsync();
        return users
            .OrderByDescending(u => string.Equals(u.Role, "Admin", StringComparison.OrdinalIgnoreCase))
            .ThenBy(u => u.Id)
            .Select(MapManagedUser)
            .ToList();
    }

    public async Task<(bool Success, string? ErrorMessage, int StatusCode, ManagedUserResponse? User)> CreateUserAsync(
        CreateManagedUserRequest request)
    {
        var fullName = request.FullName?.Trim() ?? string.Empty;
        var email = request.Email?.Trim().ToLowerInvariant() ?? string.Empty;
        var role = string.IsNullOrWhiteSpace(request.Role) ? "Staff" : request.Role.Trim();

        if (fullName.Length < 2 || fullName.Length > 150)
            return (false, "Full Name must be between 2 and 150 characters.", StatusCodes.Status400BadRequest, null);

        var emailValidator = new EmailAddressAttribute();
        if (string.IsNullOrWhiteSpace(email) || !emailValidator.IsValid(email) || !Regex.IsMatch(email, @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
            return (false, "Please enter a valid Email Address.", StatusCodes.Status400BadRequest, null);

        if (!IsStrongPassword(request.Password ?? string.Empty, out var pwdErr))
            return (false, pwdErr, StatusCodes.Status400BadRequest, null);

        if (role.Length > 50)
            return (false, "Role cannot exceed 50 characters.", StatusCodes.Status400BadRequest, null);

        var existing = await _unitOfWork.AdminUsers.GetByEmailAsync(email);
        if (existing != null)
            return (false, "This email address is already registered.", StatusCodes.Status409Conflict, null);

        var cleanModules = NormalizeModules(request.AllowedModules);
        var isAdminRole = string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase);

        if (!isAdminRole && cleanModules.Count == 0)
            return (false, "Please select at least one module for this user.", StatusCodes.Status400BadRequest, null);

        var entity = new AdminUser
        {
            FullName = fullName,
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password, workFactor: 12),
            Role = role,
            IsActive = request.IsActive,
            AllowedModules = isAdminRole ? null : JsonSerializer.Serialize(cleanModules),
            RecordScope = isAdminRole ? "All" : CurrentUserContext.NormalizeScope(request.RecordScope),
            AdminVisiblePassword = null, // Never store reversible passwords
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        await _unitOfWork.AdminUsers.AddAsync(entity);
        await _unitOfWork.CompleteAsync();

        _securityAudit?.LogEvent(new SecurityAuditEvent
        {
            TargetUserId = entity.Id,
            TargetEmail = entity.Email,
            WorkspaceId = entity.Id,
            Action = "USER_CREATED",
            Result = "Success",
            Severity = "Info",
            Description = $"Created user account {entity.Email} with role {entity.Role}."
        });

        _logger.LogInformation("Admin created user {Email} with role {Role}", entity.Email, entity.Role);
        return (true, null, StatusCodes.Status201Created, MapManagedUser(entity));
    }

    public async Task<(bool Success, string? ErrorMessage, int StatusCode, ManagedUserResponse? User)> UpdateUserAsync(
        long userId,
        long? actorUserId,
        UpdateManagedUserRequest request)
    {
        var user = await _unitOfWork.AdminUsers.GetTrackedByIdAsync(userId);
        if (user == null)
            return (false, "User account was not found.", StatusCodes.Status404NotFound, null);

        if (!string.IsNullOrWhiteSpace(request.FullName))
        {
            var trimmed = request.FullName.Trim();
            if (trimmed.Length < 2 || trimmed.Length > 150)
                return (false, "Full Name must be between 2 and 150 characters.", StatusCodes.Status400BadRequest, null);
            user.FullName = trimmed;
        }

        if (!string.IsNullOrWhiteSpace(request.Email))
        {
            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var emailValidator = new EmailAddressAttribute();
            if (!emailValidator.IsValid(normalizedEmail) || !Regex.IsMatch(normalizedEmail, @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
                return (false, "Please enter a valid Email Address.", StatusCodes.Status400BadRequest, null);

            bool emailTaken = await _unitOfWork.AdminUsers.EmailExistsAsync(normalizedEmail, user.Id);
            if (emailTaken)
                return (false, "This email address is already in use by another account.", StatusCodes.Status409Conflict, null);

            user.Email = normalizedEmail;
        }

        if (!string.IsNullOrWhiteSpace(request.Role))
        {
            var nextRole = request.Role.Trim();
            if (actorUserId.HasValue && actorUserId.Value == user.Id &&
                !string.Equals(nextRole, "Admin", StringComparison.OrdinalIgnoreCase))
            {
                return (false, "You cannot remove Admin role from your own account.", StatusCodes.Status400BadRequest, null);
            }
            user.Role = nextRole.Length > 50 ? nextRole[..50] : nextRole;
        }

        if (request.IsActive.HasValue)
        {
            if (actorUserId.HasValue && actorUserId.Value == user.Id && !request.IsActive.Value)
                return (false, "You cannot deactivate your own Admin account.", StatusCodes.Status400BadRequest, null);
            user.IsActive = request.IsActive.Value;
        }

        var isAdminRole = string.Equals(user.Role, "Admin", StringComparison.OrdinalIgnoreCase);
        if (isAdminRole)
        {
            user.AllowedModules = null;
            user.RecordScope = "All";
        }
        else
        {
            if (request.AllowedModules != null)
            {
                var cleanModules = NormalizeModules(request.AllowedModules);
                if (cleanModules.Count == 0)
                    return (false, "Please keep at least one module enabled for this user.", StatusCodes.Status400BadRequest, null);
                user.AllowedModules = JsonSerializer.Serialize(cleanModules);
            }
            if (!string.IsNullOrWhiteSpace(request.RecordScope))
            {
                user.RecordScope = CurrentUserContext.NormalizeScope(request.RecordScope);
            }
        }

        bool passwordReset = false;
        if (!string.IsNullOrWhiteSpace(request.NewPassword))
        {
            if (!IsStrongPassword(request.NewPassword, out var pwdErr))
                return (false, pwdErr, StatusCodes.Status400BadRequest, null);
            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword, workFactor: 12);
            user.AdminVisiblePassword = null;
            passwordReset = true;
        }

        user.UpdatedAt = DateTime.UtcNow;
        _unitOfWork.AdminUsers.Update(user);
        await _unitOfWork.CompleteAsync();

        if (!user.IsActive)
        {
            _securityAudit?.RevokeAllUserSessions(user.Id, user.Email, actorUserId, null, "Account deactivated by Super Admin");
            _securityAudit?.LogEvent(new SecurityAuditEvent
            {
                ActorUserId = actorUserId,
                TargetUserId = user.Id,
                TargetEmail = user.Email,
                WorkspaceId = user.Id,
                Action = "USER_BLOCKED",
                Result = "Success",
                Severity = "Medium",
                Description = $"User account {user.Email} was deactivated."
            });
        }
        else if (passwordReset)
        {
            _securityAudit?.RevokeAllUserSessions(user.Id, user.Email, actorUserId, null, "Password reset by Super Admin");
            _securityAudit?.LogEvent(new SecurityAuditEvent
            {
                ActorUserId = actorUserId,
                TargetUserId = user.Id,
                TargetEmail = user.Email,
                WorkspaceId = user.Id,
                Action = "PASSWORD_RESET_BY_ADMIN",
                Result = "Success",
                Severity = "Medium",
                Description = $"Password reset performed for user {user.Email}."
            });
        }
        else
        {
            _securityAudit?.LogEvent(new SecurityAuditEvent
            {
                ActorUserId = actorUserId,
                TargetUserId = user.Id,
                TargetEmail = user.Email,
                WorkspaceId = user.Id,
                Action = "USER_PERMISSIONS_UPDATED",
                Result = "Success",
                Severity = "Info",
                Description = $"Updated permissions or status for user {user.Email}."
            });
        }

        _logger.LogInformation("Updated user {UserId} ({Email}) permissions/settings", user.Id, user.Email);
        return (true, null, StatusCodes.Status200OK, MapManagedUser(user));
    }

    public async Task<(bool Success, string? ErrorMessage, int StatusCode)> DeleteUserAsync(
        long userId,
        long? actorUserId)
    {
        if (actorUserId.HasValue && actorUserId.Value == userId)
            return (false, "You cannot delete your own Admin account.", StatusCodes.Status400BadRequest);

        var user = await _unitOfWork.AdminUsers.GetTrackedByIdAsync(userId);
        if (user == null)
            return (false, "User account was not found.", StatusCodes.Status404NotFound);

        if (string.Equals(user.Role, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            var allUsers = await _unitOfWork.AdminUsers.GetAllAsync();
            var adminCount = allUsers.Count(u => string.Equals(u.Role, "Admin", StringComparison.OrdinalIgnoreCase));
            if (adminCount <= 1)
                return (false, "Cannot delete the last remaining Admin account.", StatusCodes.Status400BadRequest);
        }

        _unitOfWork.AdminUsers.Remove(user);
        await _unitOfWork.CompleteAsync();

        _logger.LogInformation("Deleted user {UserId} ({Email})", user.Id, user.Email);
        return (true, null, StatusCodes.Status200OK);
    }

    private static List<string> NormalizeModules(IEnumerable<string>? modules)
    {
        if (modules == null) return new List<string>();
        return modules
            .Where(m => !string.IsNullOrWhiteSpace(m))
            .Select(m => m.Trim().ToLowerInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static List<string>? ParseAllowedModules(AdminUser user)
    {
        if (string.Equals(user.Role, "Admin", StringComparison.OrdinalIgnoreCase))
            return null; // Admin has full access to all modules

        if (string.IsNullOrWhiteSpace(user.AllowedModules))
            return new List<string>();

        try
        {
            var parsed = JsonSerializer.Deserialize<List<string>>(user.AllowedModules);
            return NormalizeModules(parsed);
        }
        catch
        {
            return new List<string>();
        }
    }

    private ManagedUserResponse MapManagedUser(AdminUser user)
    {
        var isAdmin = string.Equals(user.Role, "Admin", StringComparison.OrdinalIgnoreCase);
        return new ManagedUserResponse
        {
            Id = user.Id,
            FullName = user.FullName,
            Email = user.Email,
            Role = user.Role,
            IsActive = user.IsActive,
            AllowedModules = ParseAllowedModules(user) ?? new List<string>(),
            RecordScope = isAdmin ? "All" : CurrentUserContext.NormalizeScope(user.RecordScope),
            AssignedPassword = null, // Security Hardening (Phase 3): Never return stored passwords via API
            CreatedAt = user.CreatedAt,
            UpdatedAt = user.UpdatedAt
        };
    }
}
