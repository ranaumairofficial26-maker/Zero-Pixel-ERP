using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ZerpPixelsCRM.Api.Security;

/// <summary>
/// Enforces backend module-level authorization using live database permissions
/// hydrated into ICurrentUserContext. Super Admin always passes.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = true)]
public sealed class RequireModuleAttribute : TypeFilterAttribute
{
    public RequireModuleAttribute(params string[] modules)
        : base(typeof(RequireModuleFilter))
    {
        Arguments = new object[] { modules };
    }
}

public sealed class RequireModuleFilter : IAsyncAuthorizationFilter
{
    private readonly string[] _modules;
    private readonly ICurrentUserContext _currentUser;
    private readonly SecurityAuditService? _securityAudit;

    public RequireModuleFilter(string[] modules, ICurrentUserContext currentUser, SecurityAuditService? securityAudit = null)
    {
        _modules = modules;
        _currentUser = currentUser;
        _securityAudit = securityAudit;
    }

    public Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        if (!_currentUser.IsAuthenticated)
        {
            context.Result = new UnauthorizedObjectResult(new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "Unauthorized",
                Detail = "Authentication is required to access this resource."
            });
            return Task.CompletedTask;
        }

        if (!_currentUser.IsActive)
        {
            context.Result = new ObjectResult(new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Account Disabled",
                Detail = "Your account has been deactivated by an administrator."
            })
            { StatusCode = StatusCodes.Status403Forbidden };
            return Task.CompletedTask;
        }

        if (!_currentUser.HasAnyModule(_modules))
        {
            _securityAudit?.LogEvent(new SecurityAuditEvent
            {
                ActorUserId = _currentUser.UserId,
                ActorEmail = _currentUser.Email,
                WorkspaceId = _currentUser.UserId,
                Action = "UNAUTHORIZED_MODULE_ACCESS_BLOCKED",
                Result = "Blocked",
                Severity = "Medium",
                Description = $"User {_currentUser.Email} attempted to access restricted module(s): {string.Join(", ", _modules)}."
            });
            context.Result = new ObjectResult(new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Module Access Denied",
                Detail = $"You do not have permission to access this module ({string.Join(", ", _modules)})."
            })
            { StatusCode = StatusCodes.Status403Forbidden };
            return Task.CompletedTask;
        }

        return Task.CompletedTask;
    }
}
