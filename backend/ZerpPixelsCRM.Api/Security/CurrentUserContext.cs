using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using ZerpPixelsCRM.Api.Entities;

namespace ZerpPixelsCRM.Api.Security;

public interface ICurrentUserContext
{
    bool IsHydrated { get; }
    bool IsAuthenticated { get; }
    long UserId { get; }
    string Email { get; }
    string FullName { get; }
    string Role { get; }
    bool IsActive { get; }
    string RecordScope { get; } // "All" | "Own" | "Assigned"
    IReadOnlySet<string> AllowedModules { get; }

    bool IsSuperAdmin { get; }
    bool IsUnrestricted { get; }
    bool IncludeAssigned { get; }

    bool HasAnyModule(params string[] moduleKeys);
    void Hydrate(AdminUser user);
}

public class CurrentUserContext : ICurrentUserContext
{
    private readonly HashSet<string> _allowedModules = new(StringComparer.OrdinalIgnoreCase);

    public bool IsHydrated { get; private set; }
    public bool IsAuthenticated { get; private set; }
    public long UserId { get; private set; }
    public string Email { get; private set; } = string.Empty;
    public string FullName { get; private set; } = string.Empty;
    public string Role { get; private set; } = string.Empty;
    public bool IsActive { get; private set; } = true;
    public string RecordScope { get; private set; } = "Own";
    public IReadOnlySet<string> AllowedModules => _allowedModules;

    public bool IsSuperAdmin =>
        IsAuthenticated && string.Equals(Role, "Admin", StringComparison.OrdinalIgnoreCase);

    public bool IsUnrestricted =>
        !IsAuthenticated || IsSuperAdmin || string.Equals(RecordScope, "All", StringComparison.OrdinalIgnoreCase);

    public bool IncludeAssigned =>
        string.Equals(RecordScope, "Assigned", StringComparison.OrdinalIgnoreCase);

    public CurrentUserContext(IHttpContextAccessor? httpContextAccessor = null)
    {
        var principal = httpContextAccessor?.HttpContext?.User;
        if (principal?.Identity?.IsAuthenticated == true)
        {
            IsAuthenticated = true;
            var sub = principal.FindFirstValue(ClaimTypes.NameIdentifier)
                      ?? principal.FindFirstValue(JwtRegisteredClaimNames.Sub);
            if (long.TryParse(sub, out var parsedId))
                UserId = parsedId;

            Email = principal.FindFirstValue(ClaimTypes.Email)
                    ?? principal.FindFirstValue(JwtRegisteredClaimNames.Email)
                    ?? string.Empty;
            FullName = principal.FindFirstValue(ClaimTypes.Name) ?? string.Empty;
            Role = principal.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
            RecordScope = string.Equals(Role, "Admin", StringComparison.OrdinalIgnoreCase) ? "All" : "Own";
        }
    }

    public void Hydrate(AdminUser user)
    {
        IsHydrated = true;
        IsAuthenticated = true;
        UserId = user.Id;
        Email = user.Email;
        FullName = user.FullName;
        Role = user.Role;
        IsActive = user.IsActive;

        var isAdmin = string.Equals(user.Role, "Admin", StringComparison.OrdinalIgnoreCase);
        RecordScope = isAdmin
            ? "All"
            : NormalizeScope(user.RecordScope);

        _allowedModules.Clear();
        if (!isAdmin && !string.IsNullOrWhiteSpace(user.AllowedModules))
        {
            try
            {
                var parsed = JsonSerializer.Deserialize<List<string>>(user.AllowedModules);
                if (parsed != null)
                {
                    foreach (var m in parsed)
                    {
                        if (!string.IsNullOrWhiteSpace(m))
                            _allowedModules.Add(m.Trim().ToLowerInvariant());
                    }
                }
            }
            catch
            {
                // Ignore malformed JSON; leave empty (deny by default)
            }
        }
    }

    public bool HasAnyModule(params string[] moduleKeys)
    {
        if (!IsAuthenticated || !IsActive) return false;
        if (IsSuperAdmin) return true;
        if (moduleKeys == null || moduleKeys.Length == 0) return true;

        foreach (var key in moduleKeys)
        {
            if (!string.IsNullOrWhiteSpace(key) && _allowedModules.Contains(key.Trim().ToLowerInvariant()))
                return true;
        }
        return false;
    }

    public static string NormalizeScope(string? scope)
    {
        if (string.IsNullOrWhiteSpace(scope)) return "Own";
        var s = scope.Trim();
        if (string.Equals(s, "All", StringComparison.OrdinalIgnoreCase)) return "All";
        if (string.Equals(s, "Assigned", StringComparison.OrdinalIgnoreCase)) return "Assigned";
        return "Own";
    }
}
