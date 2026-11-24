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
[Route("api/finance/suppliers")]
public class FinanceSuppliersController : ControllerBase
{
    private readonly IFinanceSupplierService _supplierService;
    private readonly SupplierStatementPdfService _pdfService;
    private readonly SupplierStatementExcelService _excelService;

    public FinanceSuppliersController(
        IFinanceSupplierService supplierService,
        SupplierStatementPdfService pdfService,
        SupplierStatementExcelService excelService)
    {
        _supplierService = supplierService;
        _pdfService = pdfService;
        _excelService = excelService;
    }

    [HttpGet]
    [ProducesResponseType(typeof(FinanceSupplierListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<FinanceSupplierListResponse>> GetSuppliers(
        [FromQuery] string? search = null,
        [FromQuery] string? supplierStatus = null,
        [FromQuery] string? financialStatus = null,
        [FromQuery] string? serviceCategory = null,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] bool isAscending = true,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        try
        {
            var res = await _supplierService.GetSuppliersAsync(
                search, supplierStatus, financialStatus, serviceCategory, fromDate, toDate, sortBy, isAscending, page, pageSize, ct);
            return Ok(res);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails { Status = StatusCodes.Status400BadRequest, Title = "Invalid Filter", Detail = ex.Message });
        }
    }

    [HttpGet("summary")]
    [ProducesResponseType(typeof(FinanceSupplierSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<FinanceSupplierSummaryDto>> GetSummary(
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        CancellationToken ct = default)
    {
        try
        {
            return Ok(await _supplierService.GetSummaryAsync(fromDate, toDate, ct));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails { Status = StatusCodes.Status400BadRequest, Title = "Invalid Filter", Detail = ex.Message });
        }
    }

    [HttpGet("services")]
    [ProducesResponseType(typeof(List<string>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<string>>> GetServices(CancellationToken ct = default)
    {
        return Ok(await _supplierService.GetServiceCategoriesAsync(ct));
    }

    [HttpGet("{id:long}")]
    [ProducesResponseType(typeof(FinanceSupplierProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<FinanceSupplierProfileDto>> GetProfile(long id, CancellationToken ct = default)
    {
        if (id <= 0)
            return BadRequest(new ProblemDetails { Status = StatusCodes.Status400BadRequest, Title = "Invalid ID", Detail = "Supplier ID must be positive." });

        var profile = await _supplierService.GetProfileAsync(id, ct);
        if (profile == null)
            return NotFound(new ProblemDetails { Status = StatusCodes.Status404NotFound, Title = "Not Found", Detail = $"Supplier with ID {id} was not found." });

        return Ok(profile);
    }

    [HttpGet("{id:long}/ledger")]
    [ProducesResponseType(typeof(SupplierLedgerStatementDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupplierLedgerStatementDto>> GetLedger(
        long id,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] string? transactionType = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default)
    {
        try
        {
            var ledger = await _supplierService.GetLedgerAsync(id, fromDate, toDate, transactionType, page, pageSize, ct);
            if (ledger == null)
                return NotFound(new ProblemDetails { Status = StatusCodes.Status404NotFound, Title = "Not Found", Detail = $"Supplier with ID {id} was not found." });
            return Ok(ledger);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails { Status = StatusCodes.Status400BadRequest, Title = "Invalid Date Range", Detail = ex.Message });
        }
    }

    [HttpGet("{id:long}/purchase-bills")]
    [ProducesResponseType(typeof(SupplierPurchaseHistoryResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupplierPurchaseHistoryResponse>> GetPurchaseBills(
        long id,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        var res = await _supplierService.GetPurchaseBillsAsync(id, page, pageSize, ct);
        if (res == null)
            return NotFound(new ProblemDetails { Status = StatusCodes.Status404NotFound, Title = "Not Found", Detail = $"Supplier with ID {id} was not found." });
        return Ok(res);
    }

    [HttpGet("{id:long}/payments")]
    [ProducesResponseType(typeof(SupplierPaymentHistoryResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<SupplierPaymentHistoryResponse>> GetPayments(
        long id,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        var res = await _supplierService.GetPaymentsAsync(id, page, pageSize, ct);
        if (res == null)
            return NotFound(new ProblemDetails { Status = StatusCodes.Status404NotFound, Title = "Not Found", Detail = $"Supplier with ID {id} was not found." });
        return Ok(res);
    }

    [HttpGet("{id:long}/statement/pdf")]
    public async Task<IActionResult> GetStatementPdf(
        long id,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] string? transactionType = null,
        CancellationToken ct = default)
    {
        try
        {
            var statement = await _supplierService.GetFullStatementAsync(id, fromDate, toDate, transactionType, ct);
            if (statement == null)
                return NotFound(new ProblemDetails { Status = StatusCodes.Status404NotFound, Title = "Not Found", Detail = $"Supplier with ID {id} was not found." });

            var bytes = _pdfService.GenerateStatementPdf(statement);
            return File(bytes, "application/pdf", $"Supplier_Statement_{id}.pdf");
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails { Status = StatusCodes.Status400BadRequest, Title = "Invalid Filter", Detail = ex.Message });
        }
    }

    [HttpGet("{id:long}/statement/excel")]
    public async Task<IActionResult> GetStatementExcel(
        long id,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] string? transactionType = null,
        CancellationToken ct = default)
    {
        try
        {
            var statement = await _supplierService.GetFullStatementAsync(id, fromDate, toDate, transactionType, ct);
            if (statement == null)
                return NotFound(new ProblemDetails { Status = StatusCodes.Status404NotFound, Title = "Not Found", Detail = $"Supplier with ID {id} was not found." });

            var bytes = _excelService.GenerateExcel(statement);
            return File(bytes, "application/vnd.ms-excel", $"Supplier_Statement_{id}.xls");
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails { Status = StatusCodes.Status400BadRequest, Title = "Invalid Filter", Detail = ex.Message });
        }
    }
}
