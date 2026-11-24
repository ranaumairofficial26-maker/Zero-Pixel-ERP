using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly SecurityAuditService? _securityAudit;

    public AuthController(IAuthService authService, SecurityAuditService? securityAudit = null)
    {
        _authService = authService;
        _securityAudit = securityAudit;
    }

    [AllowAnonymous]
    [EnableRateLimiting("LoginPolicy")]
    [HttpPost("login")]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Validation Error",
                Detail = "Email and Password are required."
            });
        }

        var clientIp = HttpContext.Connection.RemoteIpAddress?.ToString();
        var userAgent = Request.Headers.UserAgent.ToString();
        var correlationId = HttpContext.TraceIdentifier;

        var attempt = await _authService.LoginWithProtectionAsync(request, clientIp, userAgent, correlationId);
        if (attempt.IsLockedOut)
        {
            Response.Headers["Retry-After"] = Math.Max(1, attempt.RetryAfterSeconds).ToString();
            return StatusCode(StatusCodes.Status429TooManyRequests, new ProblemDetails
            {
                Status = StatusCodes.Status429TooManyRequests,
                Title = "Too Many Login Attempts",
                Detail = attempt.ErrorMessage ?? "Too many failed login attempts. Please try again later."
            });
        }

        if (!attempt.Success || attempt.Response == null)
        {
            return Unauthorized(new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = attempt.RequiresTwoFactor ? "TwoFactorRequired" : "Unauthorized",
                Detail = attempt.ErrorMessage ?? "Invalid email or password."
            });
        }

        return Ok(attempt.Response);
    }

    [Authorize]
    [HttpPost("logout")]
    public IActionResult Logout()
    {
        var jti = User.FindFirstValue(JwtRegisteredClaimNames.Jti);
        var sub = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        var email = User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue(JwtRegisteredClaimNames.Email);
        long? userId = long.TryParse(sub, out var id) ? id : null;

        if (!string.IsNullOrWhiteSpace(jti))
        {
            _securityAudit?.RevokeSession(jti, userId, email);
        }

        return Ok(new { success = true, message = "Session logged out and revoked." });
    }

    [Authorize]
    [HttpPost("logout-all")]
    public IActionResult LogoutAllDevices()
    {
        var sub = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        var email = User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue(JwtRegisteredClaimNames.Email);
        if (!long.TryParse(sub, out var userId) || userId <= 0)
            return Unauthorized();

        _securityAudit?.RevokeAllUserSessions(userId, email, userId, email, "User initiated logout from all devices");
        return Ok(new { success = true, message = "All active sessions for your account have been revoked." });
    }
}

