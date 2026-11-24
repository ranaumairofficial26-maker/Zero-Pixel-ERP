namespace ZerpPixelsCRM.Api.DTOs;

public class LoginRequest
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string? TwoFactorCode { get; set; }
}

public class LoginAttemptResult
{
    public bool Success { get; set; }
    public bool IsLockedOut { get; set; }
    public int RetryAfterSeconds { get; set; }
    public bool RequiresTwoFactor { get; set; }
    public string? ErrorMessage { get; set; }
    public AuthResponse? Response { get; set; }
}

public class AuthResponse
{
    public string Token { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public List<string>? AllowedModules { get; set; }
    public string RecordScope { get; set; } = "Own";
    public DateTime ExpiresAt { get; set; }
}

public class AdminProfileResponse
{
    public string AdminName { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public List<string>? AllowedModules { get; set; }
    public string RecordScope { get; set; } = "Own";
    public DateTime UpdatedAt { get; set; }
    public string? Token { get; set; }
}

public class UpdateAdminProfileRequest
{
    public string? AdminName { get; set; }
    public string? FullName { get; set; }
    public string Email { get; set; } = string.Empty;
}

public class ChangeAdminPasswordRequest
{
    public string CurrentPassword { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
    public string? ConfirmNewPassword { get; set; }
    public string? ConfirmPassword { get; set; }
}

public class ChangePasswordResponse
{
    public bool Success { get; set; }
    public string Message { get; set; } = string.Empty;
    public string? Token { get; set; }
}

public class ManagedUserResponse
{
    public long Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public List<string> AllowedModules { get; set; } = new();
    public string RecordScope { get; set; } = "Own";
    public string? AssignedPassword { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class CreateManagedUserRequest
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string Role { get; set; } = "Staff";
    public bool IsActive { get; set; } = true;
    public List<string> AllowedModules { get; set; } = new();
    public string? RecordScope { get; set; } = "Own";
}

public class UpdateManagedUserRequest
{
    public string? FullName { get; set; }
    public string? Email { get; set; }
    public string? Role { get; set; }
    public bool? IsActive { get; set; }
    public List<string>? AllowedModules { get; set; }
    public string? RecordScope { get; set; }
    public string? NewPassword { get; set; }
}
