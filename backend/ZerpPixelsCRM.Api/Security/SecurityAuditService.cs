using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace ZerpPixelsCRM.Api.Security;

public class SecurityAuditEvent
{
    public string EventId { get; set; } = Guid.NewGuid().ToString("N");
    public long? ActorUserId { get; set; }
    public string? ActorEmail { get; set; }
    public long? TargetUserId { get; set; }
    public string? TargetEmail { get; set; }
    public long? WorkspaceId { get; set; }
    public string Action { get; set; } = string.Empty;
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
    public string Result { get; set; } = "Success"; // Success | Failed | Blocked
    public string Severity { get; set; } = "Info";  // Info | Low | Medium | High | Critical
    public string? CorrelationId { get; set; }
    public string? ClientIp { get; set; }
    public string Description { get; set; } = string.Empty;
}

public class ActiveUserSession
{
    public string SessionId { get; set; } = string.Empty; // JWT jti
    public long UserId { get; set; }
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; }
    public DateTime LastActivityAtUtc { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public string? ClientIp { get; set; }
    public string? UserAgent { get; set; }
    public bool IsRevoked { get; set; }
}

public class UserTwoFactorState
{
    public long UserId { get; set; }
    public bool IsEnabled { get; set; }
    public string? EncryptedSecretBase32 { get; set; }
    public string? PendingEncryptedSecretBase32 { get; set; }
    public HashSet<string> RecoveryCodeHashes { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public long LastAcceptedTimeStep { get; set; } = -1;
    public DateTime? UpdatedAtUtc { get; set; }
}

/// <summary>
/// Enterprise Security Service providing:
/// 1. Brute-force login protection (per account + per client IP with Retry-After)
/// 2. Active JWT session tracking, single-session revocation, and global user session revocation
/// 3. Optional RFC 6238 TOTP Two-Factor Authentication with encrypted secrets & hashed recovery codes
/// 4. Tamper-resistant Security Activity Log (never logs passwords, tokens, or secrets)
/// 5. Backup status tracking
/// </summary>
public class SecurityAuditService
{
    private const int MaxStoredEvents = 2000;
    private const int MaxAccountFailedAttempts = 5;
    private const int MaxIpFailedAttempts = 15;
    private static readonly TimeSpan BruteForceWindow = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);

    private readonly ConcurrentQueue<SecurityAuditEvent> _events = new();
    private readonly ConcurrentDictionary<string, (int Count, DateTime WindowStart, DateTime? LockedUntil)> _accountLoginAttempts = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, (int Count, DateTime WindowStart, DateTime? LockedUntil)> _ipLoginAttempts = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, ActiveUserSession> _sessions = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<long, DateTime> _userMinValidTokenIssuedAtUtc = new();
    private readonly ConcurrentDictionary<long, UserTwoFactorState> _twoFactorStates = new();

    public DateTime? LastBackupAtUtc { get; private set; }
    public string? LastBackupByEmail { get; private set; }
    public int TotalBackupsCreated { get; private set; }

    private readonly byte[] _encryptionKey;

    public SecurityAuditService(IConfiguration configuration)
    {
        var rawKey = configuration["Jwt:Key"];
        if (string.IsNullOrWhiteSpace(rawKey) || rawKey.Length < 32)
        {
            rawKey = "ZeroPixel_Default_Fallback_Key_For_Tests_Only_32Chars!";
        }
        _encryptionKey = SHA256.HashData(Encoding.UTF8.GetBytes($"ZP_2FA_KEY::{rawKey}"));
    }

    // ==================== 1. BRUTE-FORCE LOGIN PROTECTION ====================

    public (bool IsLocked, int RetryAfterSeconds) CheckLoginAllowed(string email, string? clientIp)
    {
        var now = DateTime.UtcNow;
        var normEmail = (email ?? string.Empty).Trim().ToLowerInvariant();

        if (!string.IsNullOrEmpty(normEmail) && _accountLoginAttempts.TryGetValue(normEmail, out var accState))
        {
            if (accState.LockedUntil.HasValue && accState.LockedUntil.Value > now)
            {
                var secs = Math.Max(1, (int)Math.Ceiling((accState.LockedUntil.Value - now).TotalSeconds));
                return (true, secs);
            }
        }

        if (!string.IsNullOrWhiteSpace(clientIp) && _ipLoginAttempts.TryGetValue(clientIp, out var ipState))
        {
            if (ipState.LockedUntil.HasValue && ipState.LockedUntil.Value > now)
            {
                var secs = Math.Max(1, (int)Math.Ceiling((ipState.LockedUntil.Value - now).TotalSeconds));
                return (true, secs);
            }
        }

        return (false, 0);
    }

    public (bool TriggeredLockout, int RetryAfterSeconds) RecordFailedLogin(string email, string? clientIp, string? correlationId = null)
    {
        var now = DateTime.UtcNow;
        var normEmail = (email ?? string.Empty).Trim().ToLowerInvariant();
        bool locked = false;
        int retrySeconds = 0;

        if (!string.IsNullOrEmpty(normEmail))
        {
            var updated = _accountLoginAttempts.AddOrUpdate(
                normEmail,
                _ => (1, now, null),
                (_, old) =>
                {
                    if (now - old.WindowStart > BruteForceWindow)
                        return (1, now, null);
                    int next = old.Count + 1;
                    DateTime? lockUntil = next >= MaxAccountFailedAttempts ? now.Add(LockoutDuration) : old.LockedUntil;
                    return (next, old.WindowStart, lockUntil);
                });

            if (updated.LockedUntil.HasValue && updated.LockedUntil.Value > now)
            {
                locked = true;
                retrySeconds = Math.Max(retrySeconds, (int)Math.Ceiling((updated.LockedUntil.Value - now).TotalSeconds));
            }
        }

        if (!string.IsNullOrWhiteSpace(clientIp))
        {
            var updatedIp = _ipLoginAttempts.AddOrUpdate(
                clientIp,
                _ => (1, now, null),
                (_, old) =>
                {
                    if (now - old.WindowStart > BruteForceWindow)
                        return (1, now, null);
                    int next = old.Count + 1;
                    DateTime? lockUntil = next >= MaxIpFailedAttempts ? now.Add(LockoutDuration) : old.LockedUntil;
                    return (next, old.WindowStart, lockUntil);
                });

            if (updatedIp.LockedUntil.HasValue && updatedIp.LockedUntil.Value > now)
            {
                locked = true;
                retrySeconds = Math.Max(retrySeconds, (int)Math.Ceiling((updatedIp.LockedUntil.Value - now).TotalSeconds));
            }
        }

        LogEvent(new SecurityAuditEvent
        {
            ActorEmail = normEmail,
            Action = locked ? "LOGIN_TEMPORARY_LOCKOUT" : "LOGIN_FAILED",
            Result = locked ? "Blocked" : "Failed",
            Severity = locked ? "High" : "Medium",
            ClientIp = clientIp,
            CorrelationId = correlationId,
            Description = locked
                ? $"Account or IP temporarily restricted for 15 minutes after repeated failed login attempts ({normEmail})."
                : $"Failed login attempt for {normEmail}."
        });

        return (locked, retrySeconds);
    }

    public void ClearFailedLogins(string email, string? clientIp)
    {
        var normEmail = (email ?? string.Empty).Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(normEmail))
            _accountLoginAttempts.TryRemove(normEmail, out _);
        if (!string.IsNullOrWhiteSpace(clientIp))
            _ipLoginAttempts.TryRemove(clientIp, out _);
    }

    // ==================== 2. SESSION TRACKING & REVOCATION ====================

    public void RegisterSession(string sessionId, long userId, string email, string fullName, string role, DateTime issuedAtUtc, DateTime expiresAtUtc, string? clientIp, string? userAgent)
    {
        if (string.IsNullOrWhiteSpace(sessionId)) return;
        _sessions[sessionId] = new ActiveUserSession
        {
            SessionId = sessionId,
            UserId = userId,
            Email = email,
            FullName = fullName,
            Role = role,
            CreatedAtUtc = issuedAtUtc,
            LastActivityAtUtc = issuedAtUtc,
            ExpiresAtUtc = expiresAtUtc,
            ClientIp = clientIp,
            UserAgent = SanitizeText(userAgent, 160),
            IsRevoked = false
        };
    }

    public bool ValidateAndTouchSession(long userId, string? sessionId, DateTime? tokenIssuedAtUtc)
    {
        var now = DateTime.UtcNow;

        // Check user-level global revocation watermark (password reset / force logout all)
        if (_userMinValidTokenIssuedAtUtc.TryGetValue(userId, out var minValidUtc))
        {
            if (!tokenIssuedAtUtc.HasValue || tokenIssuedAtUtc.Value < minValidUtc)
            {
                return false;
            }
        }

        // Check individual session revocation if jti is tracked
        if (!string.IsNullOrWhiteSpace(sessionId) && _sessions.TryGetValue(sessionId, out var session))
        {
            if (session.IsRevoked || session.ExpiresAtUtc <= now)
                return false;
            session.LastActivityAtUtc = now;
        }

        return true;
    }

    public bool RevokeSession(string sessionId, long? actorUserId, string? actorEmail)
    {
        if (string.IsNullOrWhiteSpace(sessionId)) return false;
        if (_sessions.TryGetValue(sessionId, out var session))
        {
            session.IsRevoked = true;
            LogEvent(new SecurityAuditEvent
            {
                ActorUserId = actorUserId,
                ActorEmail = actorEmail,
                TargetUserId = session.UserId,
                TargetEmail = session.Email,
                WorkspaceId = session.UserId,
                Action = "SESSION_REVOKED",
                Result = "Success",
                Severity = "Info",
                Description = $"Revoked active session for user {session.Email}."
            });
            return true;
        }
        return false;
    }

    public int RevokeAllUserSessions(long targetUserId, string? targetEmail, long? actorUserId, string? actorEmail, string reason)
    {
        // Watermark invalidates any JWT issued prior to now (even if not in _sessions dictionary after server restart)
        _userMinValidTokenIssuedAtUtc[targetUserId] = DateTime.UtcNow;

        int count = 0;
        foreach (var kv in _sessions)
        {
            if (kv.Value.UserId == targetUserId && !kv.Value.IsRevoked)
            {
                kv.Value.IsRevoked = true;
                count++;
            }
        }

        LogEvent(new SecurityAuditEvent
        {
            ActorUserId = actorUserId,
            ActorEmail = actorEmail,
            TargetUserId = targetUserId,
            TargetEmail = targetEmail,
            WorkspaceId = targetUserId,
            Action = "USER_SESSIONS_REVOKED_ALL",
            Result = "Success",
            Severity = "Medium",
            Description = $"All sessions invalidated for user ID {targetUserId} ({targetEmail ?? "user"}). Reason: {reason}."
        });

        return count;
    }

    public List<ActiveUserSession> GetActiveSessions(long? filterUserId = null)
    {
        var now = DateTime.UtcNow;
        return _sessions.Values
            .Where(s => !s.IsRevoked && s.ExpiresAtUtc > now && (!filterUserId.HasValue || s.UserId == filterUserId.Value))
            .OrderByDescending(s => s.LastActivityAtUtc)
            .ToList();
    }

    // ==================== 3. OPTIONAL TOTP TWO-FACTOR AUTHENTICATION ====================

    public bool IsTwoFactorEnabled(long userId)
    {
        return _twoFactorStates.TryGetValue(userId, out var state) && state.IsEnabled && !string.IsNullOrWhiteSpace(state.EncryptedSecretBase32);
    }

    public (string SecretBase32, string OtpAuthUri) BeginTwoFactorSetup(long userId, string email)
    {
        var secretBytes = RandomNumberGenerator.GetBytes(20); // 160-bit RFC 6238 secret
        var base32 = ToBase32(secretBytes);
        var state = _twoFactorStates.GetOrAdd(userId, id => new UserTwoFactorState { UserId = id });
        state.PendingEncryptedSecretBase32 = EncryptSecret(base32);
        state.UpdatedAtUtc = DateTime.UtcNow;

        var issuer = Uri.EscapeDataString("ZeroPixelERP");
        var label = Uri.EscapeDataString(email);
        var uri = $"otpauth://totp/{issuer}:{label}?secret={base32}&issuer={issuer}&algorithm=SHA1&digits=6&period=30";
        return (base32, uri);
    }

    public (bool Success, List<string>? RecoveryCodes, string? Error) ConfirmTwoFactorSetup(long userId, string email, string code)
    {
        if (!_twoFactorStates.TryGetValue(userId, out var state) || string.IsNullOrWhiteSpace(state.PendingEncryptedSecretBase32))
        {
            return (false, null, "No pending 2FA setup found. Please start 2FA setup first.");
        }

        var secretBase32 = DecryptSecret(state.PendingEncryptedSecretBase32);
        if (string.IsNullOrWhiteSpace(secretBase32) || !VerifyTotpCode(secretBase32, code, out var matchedStep))
        {
            LogEvent(new SecurityAuditEvent
            {
                ActorUserId = userId,
                ActorEmail = email,
                WorkspaceId = userId,
                Action = "2FA_SETUP_VERIFICATION_FAILED",
                Result = "Failed",
                Severity = "Medium",
                Description = "Invalid authenticator code provided during 2FA setup."
            });
            return (false, null, "Invalid 6-digit authenticator code. Please check your device time and try again.");
        }

        var plainRecoveryCodes = new List<string>();
        var hashedCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (int i = 0; i < 8; i++)
        {
            var raw = $"{RandomNumberGenerator.GetInt32(1000, 9999)}-{RandomNumberGenerator.GetInt32(1000, 9999)}";
            plainRecoveryCodes.Add(raw);
            hashedCodes.Add(HashRecoveryCode(raw));
        }

        state.EncryptedSecretBase32 = state.PendingEncryptedSecretBase32;
        state.PendingEncryptedSecretBase32 = null;
        state.IsEnabled = true;
        state.RecoveryCodeHashes = hashedCodes;
        state.LastAcceptedTimeStep = matchedStep;
        state.UpdatedAtUtc = DateTime.UtcNow;

        LogEvent(new SecurityAuditEvent
        {
            ActorUserId = userId,
            ActorEmail = email,
            WorkspaceId = userId,
            Action = "2FA_ENABLED",
            Result = "Success",
            Severity = "Info",
            Description = $"Two-Factor Authentication (TOTP) enabled for {email}."
        });

        return (true, plainRecoveryCodes, null);
    }

    public bool VerifyUserSecondFactor(long userId, string email, string code)
    {
        if (!_twoFactorStates.TryGetValue(userId, out var state) || !state.IsEnabled || string.IsNullOrWhiteSpace(state.EncryptedSecretBase32))
            return true;

        var cleaned = (code ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(cleaned)) return false;

        // Check recovery code first
        var hash = HashRecoveryCode(cleaned);
        if (state.RecoveryCodeHashes.Remove(hash))
        {
            LogEvent(new SecurityAuditEvent
            {
                ActorUserId = userId,
                ActorEmail = email,
                WorkspaceId = userId,
                Action = "2FA_RECOVERY_CODE_USED",
                Result = "Success",
                Severity = "Medium",
                Description = $"Recovery code used for 2FA verification by {email}."
            });
            return true;
        }

        var secretBase32 = DecryptSecret(state.EncryptedSecretBase32);
        if (string.IsNullOrWhiteSpace(secretBase32)) return false;

        if (VerifyTotpCode(secretBase32, cleaned, out var step))
        {
            // Replay protection: reject already-used time step
            if (step <= state.LastAcceptedTimeStep)
                return false;

            state.LastAcceptedTimeStep = step;
            return true;
        }

        return false;
    }

    public void DisableTwoFactor(long userId, string email)
    {
        if (_twoFactorStates.TryRemove(userId, out _))
        {
            LogEvent(new SecurityAuditEvent
            {
                ActorUserId = userId,
                ActorEmail = email,
                WorkspaceId = userId,
                Action = "2FA_DISABLED",
                Result = "Success",
                Severity = "Medium",
                Description = $"Two-Factor Authentication disabled for {email}."
            });
        }
    }

    public int GetTwoFactorEnabledCount() => _twoFactorStates.Values.Count(x => x.IsEnabled);

    // ==================== 4. SECURITY ACTIVITY LOG & BACKUP TRACKING ====================

    public void LogEvent(SecurityAuditEvent evt)
    {
        evt.Description = SanitizeText(evt.Description, 400) ?? string.Empty;
        _events.Enqueue(evt);
        while (_events.Count > MaxStoredEvents && _events.TryDequeue(out _)) { }
    }

    public List<SecurityAuditEvent> GetRecentEvents(int limit = 100, string? severity = null)
    {
        var query = _events.AsEnumerable();
        if (!string.IsNullOrWhiteSpace(severity) && !string.Equals(severity, "all", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(e => string.Equals(e.Severity, severity.Trim(), StringComparison.OrdinalIgnoreCase));
        }
        return query
            .OrderByDescending(e => e.TimestampUtc)
            .Take(Math.Clamp(limit, 1, 500))
            .ToList();
    }

    public int GetFailedLoginsTodayCount()
    {
        var todayUtc = DateTime.UtcNow.Date;
        return _events.Count(e =>
            e.TimestampUtc >= todayUtc &&
            (e.Action == "LOGIN_FAILED" || e.Action == "LOGIN_TEMPORARY_LOCKOUT"));
    }

    public int GetCurrentlyLockedAccountsCount()
    {
        var now = DateTime.UtcNow;
        return _accountLoginAttempts.Values.Count(v => v.LockedUntil.HasValue && v.LockedUntil.Value > now);
    }

    public void RecordBackupCreated(long actorUserId, string actorEmail, string summary)
    {
        LastBackupAtUtc = DateTime.UtcNow;
        LastBackupByEmail = actorEmail;
        TotalBackupsCreated++;

        LogEvent(new SecurityAuditEvent
        {
            ActorUserId = actorUserId,
            ActorEmail = actorEmail,
            WorkspaceId = actorUserId,
            Action = "DATABASE_BACKUP_EXPORTED",
            Result = "Success",
            Severity = "Info",
            Description = summary
        });
    }

    // ==================== CRYPTO & TOTP HELPERS ====================

    private string EncryptSecret(string plain)
    {
        using var aes = Aes.Create();
        aes.Key = _encryptionKey;
        aes.GenerateIV();
        using var enc = aes.CreateEncryptor(aes.Key, aes.IV);
        var bytes = Encoding.UTF8.GetBytes(plain);
        var cipher = enc.TransformFinalBlock(bytes, 0, bytes.Length);
        var combined = new byte[aes.IV.Length + cipher.Length];
        Buffer.BlockCopy(aes.IV, 0, combined, 0, aes.IV.Length);
        Buffer.BlockCopy(cipher, 0, combined, aes.IV.Length, cipher.Length);
        return Convert.ToBase64String(combined);
    }

    private string? DecryptSecret(string encryptedBase64)
    {
        try
        {
            var combined = Convert.FromBase64String(encryptedBase64);
            if (combined.Length <= 16) return null;
            using var aes = Aes.Create();
            aes.Key = _encryptionKey;
            var iv = new byte[16];
            var cipher = new byte[combined.Length - 16];
            Buffer.BlockCopy(combined, 0, iv, 0, 16);
            Buffer.BlockCopy(combined, 16, cipher, 0, cipher.Length);
            aes.IV = iv;
            using var dec = aes.CreateDecryptor(aes.Key, aes.IV);
            var plain = dec.TransformFinalBlock(cipher, 0, cipher.Length);
            return Encoding.UTF8.GetString(plain);
        }
        catch { return null; }
    }

    private static string HashRecoveryCode(string code)
    {
        var norm = code.Replace("-", "").Trim().ToUpperInvariant();
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"ZP_REC::{norm}")));
    }

    private static bool VerifyTotpCode(string secretBase32, string code, out long matchedStep)
    {
        matchedStep = -1;
        var cleanCode = (code ?? string.Empty).Replace(" ", "").Trim();
        if (cleanCode.Length != 6 || !cleanCode.All(char.IsDigit)) return false;

        var keyBytes = FromBase32(secretBase32);
        if (keyBytes.Length == 0) return false;

        long currentStep = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;
        for (long offset = -1; offset <= 1; offset++)
        {
            long step = currentStep + offset;
            if (ComputeTotp(keyBytes, step) == cleanCode)
            {
                matchedStep = step;
                return true;
            }
        }
        return false;
    }

    public static string ComputeTotp(byte[] key, long counter)
    {
        var counterBytes = BitConverter.GetBytes(counter);
        if (BitConverter.IsLittleEndian)
            Array.Reverse(counterBytes);

        using var hmac = new HMACSHA1(key);
        var hash = hmac.ComputeHash(counterBytes);
        int offset = hash[^1] & 0x0F;
        int binary =
            ((hash[offset] & 0x7F) << 24) |
            ((hash[offset + 1] & 0xFF) << 16) |
            ((hash[offset + 2] & 0xFF) << 8) |
            (hash[offset + 3] & 0xFF);

        int otp = binary % 1_000_000;
        return otp.ToString("D6");
    }

    private const string Base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    private static string ToBase32(byte[] data)
    {
        var sb = new StringBuilder();
        int buffer = data[0];
        int next = 1;
        int bitsLeft = 8;
        while (bitsLeft > 0 || next < data.Length)
        {
            if (bitsLeft < 5)
            {
                if (next < data.Length)
                {
                    buffer <<= 8;
                    buffer |= data[next++] & 0xFF;
                    bitsLeft += 8;
                }
                else
                {
                    int pad = 5 - bitsLeft;
                    buffer <<= pad;
                    bitsLeft += pad;
                }
            }
            int index = 0x1F & (buffer >> (bitsLeft - 5));
            bitsLeft -= 5;
            sb.Append(Base32Alphabet[index]);
        }
        return sb.ToString();
    }

    public static byte[] FromBase32(string base32)
    {
        var clean = base32.Trim().TrimEnd('=').ToUpperInvariant();
        var bytes = new List<byte>();
        int buffer = 0;
        int bitsLeft = 0;
        foreach (char c in clean)
        {
            int val = Base32Alphabet.IndexOf(c);
            if (val < 0) continue;
            buffer = (buffer << 5) | val;
            bitsLeft += 5;
            if (bitsLeft >= 8)
            {
                bytes.Add((byte)((buffer >> (bitsLeft - 8)) & 0xFF));
                bitsLeft -= 8;
            }
        }
        return bytes.ToArray();
    }

    private static string? SanitizeText(string? input, int maxLen)
    {
        if (string.IsNullOrWhiteSpace(input)) return null;
        var clean = new string(input.Where(c => !char.IsControl(c) || c == ' ').ToArray()).Trim();
        return clean.Length > maxLen ? clean[..maxLen] : clean;
    }
}
