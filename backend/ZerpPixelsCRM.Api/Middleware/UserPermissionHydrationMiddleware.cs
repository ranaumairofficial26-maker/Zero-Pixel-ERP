using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Middleware;

/// <summary>
/// Hydrates ICurrentUserContext from PostgreSQL on every authenticated request so that
/// account deactivation, module permission changes, and record visibility scopes
/// take effect immediately without waiting for JWT expiration.
/// </summary>
public class UserPermissionHydrationMiddleware
{
    private readonly RequestDelegate _next;

    public UserPermissionHydrationMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext context, AppDbContext dbContext, ICurrentUserContext currentUser, SecurityAuditService? securityAudit = null)
    {
        if (context.User?.Identity?.IsAuthenticated == true)
        {
            var sub = context.User.FindFirstValue(ClaimTypes.NameIdentifier)
                      ?? context.User.FindFirstValue(JwtRegisteredClaimNames.Sub);
            var email = context.User.FindFirstValue(ClaimTypes.Email)
                        ?? context.User.FindFirstValue(JwtRegisteredClaimNames.Email);
            var jti = context.User.FindFirstValue(JwtRegisteredClaimNames.Jti);
            var iatRaw = context.User.FindFirstValue(JwtRegisteredClaimNames.Iat);

            DateTime? tokenIssuedAtUtc = null;
            if (long.TryParse(iatRaw, out var iatSeconds) && iatSeconds > 0)
            {
                tokenIssuedAtUtc = DateTimeOffset.FromUnixTimeSeconds(iatSeconds).UtcDateTime;
            }

            Entities.AdminUser? user = null;
            if (long.TryParse(sub, out var userId) && userId > 0)
            {
                user = await dbContext.AdminUsers
                    .AsNoTracking()
                    .FirstOrDefaultAsync(u => u.Id == userId);
            }
            else if (!string.IsNullOrWhiteSpace(email))
            {
                var normalized = email.Trim().ToLowerInvariant();
                user = await dbContext.AdminUsers
                    .AsNoTracking()
                    .FirstOrDefaultAsync(u => u.Email.ToLower() == normalized);
            }

            if (user == null || !user.IsActive)
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                context.Response.ContentType = "application/problem+json";
                await context.Response.WriteAsJsonAsync(new ProblemDetails
                {
                    Status = StatusCodes.Status401Unauthorized,
                    Title = "Account Inactive or Not Found",
                    Detail = "Your session is no longer valid because your account was deactivated or removed."
                });
                return;
            }

            if (securityAudit != null && !securityAudit.ValidateAndTouchSession(user.Id, jti, tokenIssuedAtUtc))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                context.Response.ContentType = "application/problem+json";
                await context.Response.WriteAsJsonAsync(new ProblemDetails
                {
                    Status = StatusCodes.Status401Unauthorized,
                    Title = "Session Expired or Revoked",
                    Detail = "Your session was revoked due to logout, password reset, or administrator action. Please sign in again."
                });
                return;
            }

            currentUser.Hydrate(user);
        }

        await _next(context);
    }
}
