using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Authorize]
[RequireModule("finance")]
[Route("api/finance")]
public class FinanceDashboardController : ControllerBase
{
    private readonly IFinanceDashboardService _dashboardService;
    private readonly ILogger<FinanceDashboardController> _logger;

    public FinanceDashboardController(IFinanceDashboardService dashboardService, ILogger<FinanceDashboardController> logger)
    {
        _dashboardService = dashboardService;
        _logger = logger;
    }

    /// <summary>Read-only Finance Dashboard overview.</summary>
    [HttpGet("dashboard")]
    [ProducesResponseType(typeof(FinanceDashboardDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status500InternalServerError)]
    public async Task<ActionResult<FinanceDashboardDto>> GetDashboard(CancellationToken cancellationToken)
    {
        try
        {
            var dashboard = await _dashboardService.GetDashboardAsync(cancellationToken);
            return Ok(dashboard);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error loading the Finance Dashboard");
            return StatusCode(StatusCodes.Status500InternalServerError, new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Internal Server Error",
                Detail = "Unable to load financial data."
            });
        }
    }
}
