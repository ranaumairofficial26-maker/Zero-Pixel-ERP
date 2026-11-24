using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Security;
using ZerpPixelsCRM.Api.Services;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Authorize]
[RequireModule("finance")]
[Route("api/finance/customers")]
public class FinanceCustomerController : ControllerBase
{
    private readonly IFinanceCustomerService _customerService;
    private readonly CustomerStatementPdfService _statementPdfService;
    private readonly ILogger<FinanceCustomerController> _logger;

    public FinanceCustomerController(
        IFinanceCustomerService customerService,
        CustomerStatementPdfService statementPdfService,
        ILogger<FinanceCustomerController> logger)
    {
        _customerService = customerService;
        _statementPdfService = statementPdfService;
        _logger = logger;
    }

    [HttpGet]
    [ProducesResponseType(typeof(FinanceCustomerListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<FinanceCustomerListResponse>> GetCustomers(
        [FromQuery] string? search = null,
        [FromQuery] string? status = null,
        [FromQuery] string? financialStatus = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        var result = await _customerService.GetCustomersAsync(search, status, financialStatus, page, pageSize, ct);
        return Ok(result);
    }

    [HttpGet("summary")]
    [ProducesResponseType(typeof(FinanceCustomerSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<FinanceCustomerSummaryDto>> GetSummary(CancellationToken ct = default)
    {
        var summary = await _customerService.GetSummaryAsync(ct);
        return Ok(summary);
    }

    [HttpGet("{id:long}")]
    [ProducesResponseType(typeof(FinanceCustomerProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<FinanceCustomerProfileDto>> GetProfile(long id, CancellationToken ct = default)
    {
        if (id <= 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Customer ID",
                Detail = "Customer ID must be a positive number."
            });
        }

        var profile = await _customerService.GetProfileAsync(id, ct);
        if (profile == null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Customer Not Found",
                Detail = $"Customer with ID {id} was not found."
            });
        }
        return Ok(profile);
    }

    [HttpGet("{id:long}/ledger")]
    [ProducesResponseType(typeof(FinanceCustomerLedgerDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<FinanceCustomerLedgerDto>> GetLedger(
        long id,
        [FromQuery] DateOnly? from = null,
        [FromQuery] DateOnly? to = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default)
    {
        if (id <= 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Customer ID",
                Detail = "Customer ID must be a positive number."
            });
        }

        try
        {
            var ledger = await _customerService.GetLedgerAsync(id, from, to, page, pageSize, ct);
            if (ledger == null)
            {
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Customer Not Found",
                    Detail = $"Customer with ID {id} was not found."
                });
            }
            return Ok(ledger);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Date Range",
                Detail = ex.Message
            });
        }
    }

    [HttpGet("{id:long}/invoices")]
    [ProducesResponseType(typeof(FinanceCustomerInvoicesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<FinanceCustomerInvoicesResponse>> GetInvoices(
        long id,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        if (id <= 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Customer ID",
                Detail = "Customer ID must be a positive number."
            });
        }

        var result = await _customerService.GetInvoicesAsync(id, page, pageSize, ct);
        if (result == null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Customer Not Found",
                Detail = $"Customer with ID {id} was not found."
            });
        }
        return Ok(result);
    }

    [HttpGet("{id:long}/receipts")]
    [ProducesResponseType(typeof(FinanceCustomerReceiptsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<FinanceCustomerReceiptsResponse>> GetReceipts(long id, CancellationToken ct = default)
    {
        if (id <= 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Customer ID",
                Detail = "Customer ID must be a positive number."
            });
        }

        var result = await _customerService.GetReceiptsAsync(id, ct);
        if (result == null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Customer Not Found",
                Detail = $"Customer with ID {id} was not found."
            });
        }
        return Ok(result);
    }

    [HttpGet("{id:long}/statement/pdf")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetStatementPdf(
        long id,
        [FromQuery] DateOnly? from = null,
        [FromQuery] DateOnly? to = null,
        CancellationToken ct = default)
    {
        if (id <= 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Customer ID",
                Detail = "Customer ID must be a positive number."
            });
        }

        try
        {
            var statement = await _customerService.GetStatementAsync(id, from, to, ct);
            if (statement == null)
            {
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Customer Not Found",
                    Detail = $"Customer with ID {id} was not found."
                });
            }

            var pdfBytes = _statementPdfService.GenerateStatementPdf(statement);
            var safeName = string.Concat(statement.Customer.CompanyName
                .Select(ch => char.IsLetterOrDigit(ch) ? ch : '_'))
                .Trim('_');
            if (string.IsNullOrWhiteSpace(safeName)) safeName = $"Customer_{id}";

            return File(pdfBytes, "application/pdf", $"Customer_Statement_{safeName}.pdf");
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Date Range",
                Detail = ex.Message
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error generating statement PDF for customer {CustomerId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Internal Server Error",
                Detail = "Unable to generate customer statement PDF."
            });
        }
    }
}
