using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

public interface IAuthService
{
    Task<AuthResponse?> LoginAsync(LoginRequest request);
    Task<LoginAttemptResult> LoginWithProtectionAsync(LoginRequest request, string? clientIp = null, string? userAgent = null, string? correlationId = null);
    Task SeedAdminUserAsync();
    Task<AdminProfileResponse?> GetAdminProfileAsync(long? userId, string? email);
    Task<(bool Success, string? ErrorMessage, int StatusCode, AdminProfileResponse? Profile)> UpdateAdminProfileAsync(
        long? userId,
        string? currentEmail,
        UpdateAdminProfileRequest request);
    Task<(bool Success, string? ErrorMessage, int StatusCode, string? NewToken)> ChangeAdminPasswordAsync(
        long? userId,
        string? currentEmail,
        ChangeAdminPasswordRequest request);

    // User & Module Permissions Management (Admin only)
    Task<List<ManagedUserResponse>> GetAllUsersAsync();
    Task<(bool Success, string? ErrorMessage, int StatusCode, ManagedUserResponse? User)> CreateUserAsync(
        CreateManagedUserRequest request);
    Task<(bool Success, string? ErrorMessage, int StatusCode, ManagedUserResponse? User)> UpdateUserAsync(
        long userId,
        long? actorUserId,
        UpdateManagedUserRequest request);
    Task<(bool Success, string? ErrorMessage, int StatusCode)> DeleteUserAsync(
        long userId,
        long? actorUserId);
}
