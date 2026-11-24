using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using System.Net;
using System.Text.Json;

namespace ZerpPixelsCRM.Api.Middleware;

public class ExceptionHandlingMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<ExceptionHandlingMiddleware> _logger;
    private readonly IHostEnvironment _env;

    public ExceptionHandlingMiddleware(RequestDelegate next, ILogger<ExceptionHandlingMiddleware> logger, IHostEnvironment env)
    {
        _next = next;
        _logger = logger;
        _env = env;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unhandled exception occurred while processing request {Path}", context.Request.Path);
            await HandleExceptionAsync(context, ex);
        }
    }

    private Task HandleExceptionAsync(HttpContext context, Exception exception)
    {
        var (statusCode, title, detail) = exception switch
        {
            KeyNotFoundException knf => (
                StatusCodes.Status404NotFound,
                "Resource Not Found",
                knf.Message),
            ArgumentException argEx => (
                StatusCodes.Status400BadRequest,
                "Invalid Request",
                argEx.Message),
            InvalidOperationException invEx => (
                StatusCodes.Status400BadRequest,
                "Operation Not Allowed",
                invEx.Message),
            DbUpdateException { InnerException: PostgresException { SqlState: "23503" } } => (
                StatusCodes.Status409Conflict,
                "Record In Use",
                "Cannot delete or modify this record because it has linked records (such as Invoices, Orders, or Bills). Please archive it or remove its linked records first."),
            DbUpdateException { InnerException: PostgresException { SqlState: "23505" } } => (
                StatusCodes.Status409Conflict,
                "Duplicate Record",
                "A record with this unique number or identifier already exists."),
            _ => (
                StatusCodes.Status500InternalServerError,
                "An unexpected error occurred while processing your request.",
                _env.IsDevelopment() ? exception.Message : "Please contact the system administrator if the issue persists.")
        };

        context.Response.ContentType = "application/problem+json";
        context.Response.StatusCode = statusCode;

        var problemDetails = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = detail,
            Instance = context.Request.Path
        };
        problemDetails.Extensions["correlationId"] = context.TraceIdentifier;

        var json = JsonSerializer.Serialize(problemDetails, new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        });

        return context.Response.WriteAsync(json);
    }
}

