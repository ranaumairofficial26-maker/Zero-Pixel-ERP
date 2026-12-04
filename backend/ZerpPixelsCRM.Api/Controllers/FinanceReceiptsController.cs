using System.Security.Claims;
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
[Route("api/finance/receipts")]
public class FinanceReceiptsController : ControllerBase
{
    private readonly ICustomerReceiptService _receiptService;
    private readonly CustomerReceiptPdfService _receiptPdfService;
    private readonly ILogger<FinanceReceiptsController> _logger;

    public FinanceReceiptsController(
        ICustomerReceiptService receiptService,
        CustomerReceiptPdfService receiptPdfService,
        ILogger<FinanceReceiptsController> logger)
    {
        _receiptService = receiptService;
        _receiptPdfService = receiptPdfService;
        _logger = logger;
    }

    [HttpGet]
    [ProducesResponseType(typeof(FinanceReceiptsListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<FinanceReceiptsListResponse>> GetReceipts(
        [FromQuery] string? search = null,
        [FromQuery] long? customerId = null,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] string? status = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        try
        {
            var res = await _receiptService.GetReceiptsAsync(
                search, customerId, fromDate, toDate, status, page, pageSize, ct);
            return Ok(res);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Filter",
                Detail = ex.Message
            });
        }
    }

    [HttpGet("summary")]
    [ProducesResponseType(typeof(ReceiptSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ReceiptSummaryDto>> GetSummary(
        [FromQuery] string? search = null,
        [FromQuery] long? customerId = null,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] string? status = null,
        CancellationToken ct = default)
    {
        try
        {
            var summary = await _receiptService.GetSummaryAsync(
                search, customerId, fromDate, toDate, status, ct);
            return Ok(summary);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Filter",
                Detail = ex.Message
            });
        }
    }

    [HttpGet("customers/{customerId:long}/outstanding-invoices")]
    [ProducesResponseType(typeof(List<OutstandingInvoiceDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<OutstandingInvoiceDto>>> GetOutstandingInvoices(long customerId, CancellationToken ct = default)
    {
        if (customerId <= 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Customer ID",
                Detail = "Customer ID must be a positive number."
            });
        }

        var list = await _receiptService.GetOutstandingInvoicesAsync(customerId, ct);
        return Ok(list);
    }

    [HttpGet("{id:long}")]
    [ProducesResponseType(typeof(ReceiptDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ReceiptDetailDto>> GetById(long id, CancellationToken ct = default)
    {
        var receipt = await _receiptService.GetReceiptByIdAsync(id, ct);
        if (receipt == null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Receipt Not Found",
                Detail = $"Customer Receipt with ID {id} was not found."
            });
        }
        return Ok(receipt);
    }

    [HttpPost]
    [ProducesResponseType(typeof(ReceiptDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ReceiptDetailDto>> CreateReceipt([FromBody] CreateReceiptRequestDto request, CancellationToken ct = default)
    {
        try
        {
            var createdBy = User.FindFirstValue(ClaimTypes.Name) ?? User.FindFirstValue(ClaimTypes.Email) ?? "Admin";
            var created = await _receiptService.CreateReceiptAsync(request, createdBy, ct);
            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Validation Error",
                Detail = ex.Message
            });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Receipt Conflict",
                Detail = ex.Message
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error recording customer receipt");
            return StatusCode(StatusCodes.Status500InternalServerError, new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Internal Server Error",
                Detail = "Unable to record customer receipt. Please review the payment details."
            });
        }
    }

    [HttpPost("{id:long}/reverse")]
    [ProducesResponseType(typeof(ReceiptDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ReceiptDetailDto>> ReverseReceipt(
        long id,
        [FromBody] ReverseReceiptRequestDto request,
        CancellationToken ct = default)
    {
        try
        {
            var reversedBy = User.FindFirstValue(ClaimTypes.Name) ?? User.FindFirstValue(ClaimTypes.Email) ?? "Admin";
            var reversed = await _receiptService.ReverseReceiptAsync(id, request, reversedBy, ct);
            if (reversed == null)
            {
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Receipt Not Found",
                    Detail = $"Customer Receipt with ID {id} was not found."
                });
            }
            return Ok(reversed);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Validation Error",
                Detail = ex.Message
            });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Reversal Conflict",
                Detail = ex.Message
            });
        }
    }

    /// <summary>Deletes a Reversed receipt (and its invoice allocation links). Recorded receipts must be reversed first.</summary>
    [HttpDelete("{id:long}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DeleteReceipt(long id, CancellationToken ct = default)
    {
        try
        {
            var deletedBy = User.FindFirst(System.Security.Claims.ClaimTypes.Name)?.Value
                ?? User.FindFirst(System.Security.Claims.ClaimTypes.Email)?.Value
                ?? "Admin";
            var deleted = await _receiptService.DeleteReversedReceiptAsync(id, deletedBy, ct);
            if (!deleted)
            {
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Receipt Not Found",
                    Detail = $"Customer Receipt with ID {id} was not found."
                });
            }
            return NoContent();
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails { Status = StatusCodes.Status400BadRequest, Title = "Validation Error", Detail = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new ProblemDetails { Status = StatusCodes.Status409Conflict, Title = "Delete Not Allowed", Detail = ex.Message });
        }
    }

    [HttpGet("{id:long}/pdf")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPdf(long id, CancellationToken ct = default)
    {
        var receipt = await _receiptService.GetReceiptByIdAsync(id, ct);
        if (receipt == null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Receipt Not Found",
                Detail = $"Customer Receipt with ID {id} was not found."
            });
        }

        var bytes = _receiptPdfService.GenerateReceiptPdf(receipt);
        return File(bytes, "application/pdf", $"{receipt.ReceiptNumber}.pdf");
    }
}
