using FluentValidation;
using FluentValidation.AspNetCore;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using System.Text;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Middleware;
using ZerpPixelsCRM.Api.Repositories.Implementations;
using ZerpPixelsCRM.Api.Repositories.Interfaces;
using ZerpPixelsCRM.Api.Security;
using ZerpPixelsCRM.Api.Services;
using ZerpPixelsCRM.Api.Validators;

// Configure QuestPDF Community License
QuestPDF.Settings.License = QuestPDF.Infrastructure.LicenseType.Community;

var builder = WebApplication.CreateBuilder(args);

// 0. Bind Kestrel dynamically to Render's PORT environment variable (or 10000 in containers)
var port = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(port))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}
else if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")) &&
         string.IsNullOrWhiteSpace(builder.Configuration["urls"]) &&
         !builder.Environment.IsDevelopment())
{
    builder.WebHost.UseUrls("http://0.0.0.0:10000");
}

// 1. Add Controllers with FluentValidation
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUserContext, CurrentUserContext>();
builder.Services.AddControllers();
builder.Services.AddFluentValidationAutoValidation();
builder.Services.AddValidatorsFromAssemblyContaining<CreateClientRequestValidator>();

// 2. Database Context (PostgreSQL EF Core)
var rawConnectionString = FirstNonEmpty(
    Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"),
    Environment.GetEnvironmentVariable("DATABASE_URL"),
    builder.Configuration["DATABASE_URL"],
    builder.Configuration.GetConnectionString("DefaultConnection"));

if (string.IsNullOrWhiteSpace(rawConnectionString))
{
    throw new InvalidOperationException("Database connection string is missing.");
}

var connectionString = ParseConnectionString(rawConnectionString);

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString));

// 3. Repository Pattern & Unit of Work
builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
builder.Services.AddScoped<IClientRepository, ClientRepository>();
builder.Services.AddScoped<IAdminUserRepository, AdminUserRepository>();
builder.Services.AddScoped<IQuotationRepository, QuotationRepository>();
builder.Services.AddScoped<IPrintingOrderRepository, PrintingOrderRepository>();
builder.Services.AddScoped<IProductionJobRepository, ProductionJobRepository>();
builder.Services.AddScoped<IProductionJobSheetRepository, ProductionJobSheetRepository>();
builder.Services.AddScoped<IProductionProcessRateRepository, ProductionProcessRateRepository>();
builder.Services.AddScoped<IProductionJobSheetDataRepository, ProductionJobSheetDataRepository>();
builder.Services.AddScoped<IPrintingCalculatorRepository, PrintingCalculatorRepository>();
builder.Services.AddScoped<IInvoiceRepository, InvoiceRepository>();
builder.Services.AddScoped<ISupplierRepository, SupplierRepository>();
builder.Services.AddScoped<ISupplierQuoteRepository, SupplierQuoteRepository>();
builder.Services.AddScoped<IPurchaseOrderRepository, PurchaseOrderRepository>();
builder.Services.AddScoped<ISupplierBillRepository, SupplierBillRepository>();
builder.Services.AddScoped<ISupplierPaymentRepository, SupplierPaymentRepository>();
builder.Services.AddScoped<ICustomerReceiptRepository, CustomerReceiptRepository>();
builder.Services.AddScoped<ICompanyBrandingRepository, CompanyBrandingRepository>();
builder.Services.AddScoped<IPrintingInvoiceHandoffRepository, PrintingInvoiceHandoffRepository>();
builder.Services.AddScoped<IUserMonitoringRepository, UserMonitoringRepository>();

// 4. Dependency Injection for Business Services
builder.Services.AddScoped<IClientService, ClientService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IPrintingOrderService, PrintingOrderService>();
builder.Services.AddScoped<IProductionService, ProductionService>();
builder.Services.AddScoped<IProductionJobSheetService, ProductionJobSheetService>();
builder.Services.AddScoped<IAccountingPostingService, AccountingPostingService>();
builder.Services.AddScoped<IQuotationService, QuotationService>();
builder.Services.AddScoped<IPrintingCalculatorService, PrintingCalculatorService>();
builder.Services.AddScoped<IInvoiceService, InvoiceService>();
builder.Services.AddScoped<ZerpPixelsCRM.Api.Services.InvoiceBackupService>();
builder.Services.AddScoped<ISupplierService, SupplierService>();
builder.Services.AddScoped<ISupplierQuoteService, SupplierQuoteService>();
builder.Services.AddScoped<IPurchaseOrderService, PurchaseOrderService>();
builder.Services.AddScoped<ISupplierBillService, SupplierBillService>();
builder.Services.AddScoped<ISupplierPaymentService, SupplierPaymentService>();
builder.Services.AddScoped<IFinanceDashboardService, FinanceDashboardService>();
builder.Services.AddScoped<IFinanceCustomerService, FinanceCustomerService>();
builder.Services.AddScoped<IFinanceSalesInvoiceService, FinanceSalesInvoiceService>();
builder.Services.AddScoped<ICustomerReceiptService, CustomerReceiptService>();
builder.Services.AddSingleton<CustomerReceiptPdfService>();
builder.Services.AddScoped<IFinanceSupplierService, FinanceSupplierService>();
builder.Services.AddSingleton<SupplierStatementPdfService>();
builder.Services.AddSingleton<SupplierStatementExcelService>();
builder.Services.AddScoped<IFinancePurchaseBillService, FinancePurchaseBillService>();
builder.Services.AddSingleton<PurchaseBillPdfService>();
builder.Services.AddSingleton<PurchaseBillExcelService>();
builder.Services.AddScoped<IFinancePaymentService, FinancePaymentService>();
builder.Services.AddSingleton<SupplierPaymentVoucherPdfService>();
builder.Services.AddSingleton<SupplierPaymentExcelService>();
builder.Services.AddSingleton<CustomerStatementPdfService>();
builder.Services.AddSingleton<InvoicePdfService>();
builder.Services.AddSingleton<QuotationPdfService>();
builder.Services.AddSingleton<SecurityAuditService>();
builder.Services.AddScoped<PrintingIntelligenceSeeder>();

// 3b. Enterprise Rate Limiting (Brute-Force & DoS Protection)
builder.Services.AddRateLimiter(limiterOptions =>
{
    limiterOptions.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    limiterOptions.OnRejected = async (ctx, token) =>
    {
        ctx.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        ctx.HttpContext.Response.ContentType = "application/problem+json";
        int retrySecs = 60;
        if (ctx.Lease.TryGetMetadata(System.Threading.RateLimiting.MetadataName.RetryAfter, out var retryAfter))
        {
            retrySecs = Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds));
        }
        ctx.HttpContext.Response.Headers["Retry-After"] = retrySecs.ToString();
        await ctx.HttpContext.Response.WriteAsJsonAsync(new Microsoft.AspNetCore.Mvc.ProblemDetails
        {
            Status = StatusCodes.Status429TooManyRequests,
            Title = "Too Many Requests",
            Detail = $"Rate limit exceeded. Please wait {retrySecs} second(s) before retrying."
        }, cancellationToken: token);
    };

    limiterOptions.AddPolicy("LoginPolicy", httpContext =>
    {
        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: $"login:{ip}",
            factory: _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions
            {
                PermitLimit = 20,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            });
    });

    limiterOptions.GlobalLimiter = System.Threading.RateLimiting.PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
    {
        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: $"global:{ip}",
            factory: _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions
            {
                PermitLimit = 300,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            });
    });
});

// 4. JWT Authentication
var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.Length < 32)
{
    throw new InvalidOperationException(
        "JWT signing key (Jwt__Key) is missing or shorter than 32 characters. Configure Jwt__Key via environment variables.");
}
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "ZeroPixelApi";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "ZeroPixelAdmin";

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.RequireHttpsMetadata = false; // Dev environment
    options.SaveToken = true;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidIssuer = jwtIssuer,
        ValidateAudience = true,
        ValidAudience = jwtAudience,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
        ClockSkew = TimeSpan.Zero
    };
});

builder.Services.AddAuthorization();

// 4b. Forwarded Headers for Render reverse proxy
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

// 5. CORS policy for Angular Frontend (Local + Vercel)
var corsOriginsFromEnv = Environment.GetEnvironmentVariable("CORS_ALLOWED_ORIGINS");
var configuredCorsOrigins = !string.IsNullOrWhiteSpace(corsOriginsFromEnv)
    ? corsOriginsFromEnv.Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    : builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>();

var allowedOriginsList = (configuredCorsOrigins ?? Array.Empty<string>())
    .Where(origin => !string.IsNullOrWhiteSpace(origin))
    .Select(origin => origin.Trim().TrimEnd('/'))
    .Where(origin => !builder.Environment.IsProduction() ||
                     (origin != "*" && !origin.Contains("://localhost", StringComparison.OrdinalIgnoreCase)))
    .ToList();

if (builder.Environment.IsProduction() &&
    !allowedOriginsList.Contains("https://zero-pixel-erp-nu.vercel.app", StringComparer.OrdinalIgnoreCase))
{
    allowedOriginsList.Add("https://zero-pixel-erp-nu.vercel.app");
}

var allowedOrigins = allowedOriginsList
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

if (allowedOrigins.Length == 0)
{
    throw new InvalidOperationException("CORS allowed origins are not configured.");
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .WithExposedHeaders("Content-Disposition");
    });
});

// 6. Swagger / OpenAPI with JWT Authorization Support
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Zero Pixel ERP - Customer Management API",
        Version = "v1",
        Description = "Step 1: Production Customer Management API for Zero Pixel ERP"
    });

    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Description = "JWT Authorization header using the Bearer scheme. Example: \"Authorization: Bearer {token}\"",
        Name = "Authorization",
        In = ParameterLocation.Header,
        Type = SecuritySchemeType.ApiKey,
        Scheme = "Bearer"
    });

    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

// 7. Validate PostgreSQL Compatibility, Apply EF Core Migrations, and Seed Initial Data
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    var logger = services.GetRequiredService<ILogger<Program>>();
    try
    {
        var context = services.GetRequiredService<AppDbContext>();

        logger.LogInformation("Connecting to PostgreSQL database to verify version compatibility...");
        await context.Database.OpenConnectionAsync();
        try
        {
            if (context.Database.GetDbConnection() is Npgsql.NpgsqlConnection npgsqlConn)
            {
                var pgVersion = npgsqlConn.PostgreSqlVersion;
                logger.LogInformation("Connected to PostgreSQL server version: {PgVersion}", pgVersion);
                if (pgVersion.Major < 12)
                {
                    throw new NotSupportedException(
                        $"PostgreSQL version {pgVersion} is not supported. Minimum required version is PostgreSQL 12.");
                }
            }
        }
        finally
        {
            await context.Database.CloseConnectionAsync();
        }

        var pendingMigrations = (await context.Database.GetPendingMigrationsAsync()).ToList();
        if (pendingMigrations.Count > 0)
        {
            logger.LogInformation("Applying {Count} pending EF Core migration(s): {Migrations}",
                pendingMigrations.Count, string.Join(", ", pendingMigrations));
        }
        else
        {
            logger.LogInformation("Database schema is up to date. No pending EF Core migrations.");
        }

        await context.Database.MigrateAsync();
        logger.LogInformation("EF Core database migrations verified/applied successfully.");

        var authService = services.GetRequiredService<IAuthService>();
        await authService.SeedAdminUserAsync();
        var brandingRepository = services.GetRequiredService<ICompanyBrandingRepository>();
        await ZerpPixelsCRM.Api.Controllers.CompanyBrandingController.SeedAdminDefaultBrandingAsync(brandingRepository);

        var printingSeeder = services.GetRequiredService<PrintingIntelligenceSeeder>();
        await printingSeeder.SeedAllAsync();

        var jobSheetService = services.GetRequiredService<IProductionJobSheetService>();
        await jobSheetService.SeedDefaultRatesAsync();

        var accountingService = services.GetRequiredService<IAccountingPostingService>();
        await accountingService.SeedChartOfAccountsAsync();
    }
    catch (Exception ex)
    {
        logger.LogCritical(ex, "Database migration, compatibility check, or startup seeding failed. Stopping application startup.");
        throw;
    }
}

// 8. Middleware Pipeline
app.UseForwardedHeaders();

// Enterprise HTTP Security Headers & Correlation ID Middleware
app.Use(async (context, next) =>
{
    var correlationId = context.Request.Headers["X-Correlation-Id"].FirstOrDefault();
    if (!string.IsNullOrWhiteSpace(correlationId) && correlationId.Length <= 64)
    {
        context.TraceIdentifier = correlationId;
    }
    context.Response.Headers["X-Correlation-Id"] = context.TraceIdentifier;
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["X-Frame-Options"] = "SAMEORIGIN";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    context.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=()";
    context.Response.Headers["Content-Security-Policy"] =
        "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; frame-src 'self' blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'self';";

    if (!app.Environment.IsDevelopment())
    {
        context.Response.Headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
    }

    if (context.Request.Path.StartsWithSegments("/api"))
    {
        context.Response.Headers["Cache-Control"] = "no-store, no-cache, must-revalidate";
    }

    await next();
});

app.UseRouting();
app.UseCors("FrontendPolicy");
app.UseMiddleware<ExceptionHandlingMiddleware>();
app.UseRateLimiter();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "Zero Pixel ERP v1");
    });
}

app.UseAuthentication();
app.UseMiddleware<UserPermissionHydrationMiddleware>();
app.UseAuthorization();

var liveHealthHandler = () => Results.Ok(new { status = "Healthy", timestamp = DateTime.UtcNow });
app.MapGet("/health/live", liveHealthHandler).AllowAnonymous();
app.MapGet("/healthz", liveHealthHandler).AllowAnonymous();
app.MapGet("/api/health", liveHealthHandler).AllowAnonymous();

var readyHealthHandler = async (AppDbContext db) =>
{
    try
    {
        var canConnect = await db.Database.CanConnectAsync();
        if (!canConnect)
        {
            return Results.Json(
                new { status = "Unhealthy", database = "Disconnected", timestamp = DateTime.UtcNow },
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        return Results.Ok(new { status = "Healthy", database = "Connected", timestamp = DateTime.UtcNow });
    }
    catch (Exception)
    {
        return Results.Json(
            new { status = "Unhealthy", database = "Error", timestamp = DateTime.UtcNow },
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }
};

app.MapGet("/health", readyHealthHandler).AllowAnonymous();
app.MapGet("/health/ready", readyHealthHandler).AllowAnonymous();

app.MapControllers();

app.Run();

static string? FirstNonEmpty(params string?[] values)
    => values.FirstOrDefault(v => !string.IsNullOrWhiteSpace(v))?.Trim();

static string ParseConnectionString(string input)
{
    if (string.IsNullOrWhiteSpace(input)) return input;

    // If it's a URL like postgres://user:pass@host:port/dbname
    if (input.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
        input.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
    {
        try
        {
            var uri = new Uri(input);
            var userInfo = uri.UserInfo.Split(':', 2);
            var user = userInfo.Length > 0 ? Uri.UnescapeDataString(userInfo[0]) : "";
            var pass = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : "";
            var db = uri.AbsolutePath.TrimStart('/');
            var dbPort = uri.Port > 0 ? uri.Port : 5432;
            var sslMode = uri.Query.Contains("sslmode=require", StringComparison.OrdinalIgnoreCase)
                ? "Require"
                : uri.Query.Contains("sslmode=disable", StringComparison.OrdinalIgnoreCase)
                    ? "Disable"
                    : "Prefer";

            return $"Host={uri.Host};Port={dbPort};Database={db};Username={user};Password={pass};SSL Mode={sslMode};Trust Server Certificate=true";
        }
        catch
        {
            return input;
        }
    }

    return input;
}
