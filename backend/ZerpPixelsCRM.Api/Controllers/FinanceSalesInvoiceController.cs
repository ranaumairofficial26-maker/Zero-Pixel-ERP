using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Authorize]
[RequireModule("finance", "invoices")]
[Route("api/finance/sales-invoices")]
public class FinanceSalesInvoiceController : ControllerBase
{
    private readonly IFinanceSalesInvoiceService _salesInvoiceService;
    private readonly IInvoiceService _invoiceService;

    public FinanceSalesInvoiceController(
        IFinanceSalesInvoiceService salesInvoiceService,
        IInvoiceService invoiceService)
    {
        _salesInvoiceService = salesInvoiceService;
        _invoiceService = invoiceService;
    }

    [HttpGet]
    [ProducesResponseType(typeof(FinanceSalesInvoiceListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<FinanceSalesInvoiceListResponse>> GetInvoices(
        [FromQuery] string? search = null,
        [FromQuery] long? customerId = null,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] string? paymentStatus = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        try
        {
            var result = await _salesInvoiceService.GetInvoicesAsync(
                search, customerId, fromDate, toDate, paymentStatus, page, pageSize, ct);
            return Ok(result);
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
    [ProducesResponseType(typeof(FinanceSalesInvoiceSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<FinanceSalesInvoiceSummaryDto>> GetSummary(
        [FromQuery] string? search = null,
        [FromQuery] long? customerId = null,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] string? paymentStatus = null,
        CancellationToken ct = default)
    {
        try
        {
            var summary = await _salesInvoiceService.GetSummaryAsync(
                search, customerId, fromDate, toDate, paymentStatus, ct);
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

    [HttpGet("{id:long}")]
    [ProducesResponseType(typeof(FinanceSalesInvoiceDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<FinanceSalesInvoiceDetailDto>> GetById(long id, CancellationToken ct = default)
    {
        if (id <= 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Invoice ID",
                Detail = "Invoice ID must be a positive number."
            });
        }

        var detail = await _salesInvoiceService.GetByIdAsync(id, ct);
        if (detail == null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Invoice Not Found",
                Detail = $"Sales Invoice with ID {id} was not found."
            });
        }
        return Ok(detail);
    }

    /// <summary>Reuses the existing authoritative InvoicePdfService via IInvoiceService.</summary>
    [HttpGet("{id:long}/pdf")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPdf(long id)
    {
        if (id <= 0)
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Invalid Invoice ID",
                Detail = "Invoice ID must be a positive number."
            });
        }

        var result = await _invoiceService.GeneratePdfAsync(id.ToString());
        if (result == null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Invoice Not Found",
                Detail = $"Sales Invoice with ID {id} was not found."
            });
        }

        return File(result.Value.FileBytes, "application/pdf", result.Value.FileName);
    }
}
