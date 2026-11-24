using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Security;
using ZerpPixelsCRM.Api.Services;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Route("api/finance/payments")]
[Authorize]
[RequireModule("finance")]
public class FinancePaymentsController : ControllerBase
{
    private readonly IFinancePaymentService _financePaymentService;
    private readonly ISupplierPaymentService _supplierPaymentService;
    private readonly SupplierPaymentVoucherPdfService _voucherPdfService;
    private readonly SupplierPaymentExcelService _excelService;

    public FinancePaymentsController(
        IFinancePaymentService financePaymentService,
        ISupplierPaymentService supplierPaymentService,
        SupplierPaymentVoucherPdfService voucherPdfService,
        SupplierPaymentExcelService excelService)
    {
        _financePaymentService = financePaymentService;
        _supplierPaymentService = supplierPaymentService;
        _voucherPdfService = voucherPdfService;
        _excelService = excelService;
    }

    [HttpGet]
    public async Task<ActionResult<FinancePaymentListResponse>> GetPayments(
        [FromQuery] string? search,
        [FromQuery] long? supplierId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] string? paymentMethod,
        [FromQuery] string? status,
        [FromQuery] string? payingAccount,
        [FromQuery] string? sortBy = "paymentDate",
        [FromQuery] bool isAscending = false,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        try
        {
            var result = await _financePaymentService.GetPaymentsAsync(
                search, supplierId, fromDate, toDate, paymentMethod, status, payingAccount,
                sortBy, isAscending, page, pageSize, ct);
            return Ok(result);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("summary")]
    public async Task<ActionResult<FinancePaymentSummaryDto>> GetSummary(
        [FromQuery] string? search,
        [FromQuery] long? supplierId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] string? paymentMethod,
        [FromQuery] string? status,
        [FromQuery] string? payingAccount,
        CancellationToken ct = default)
    {
        try
        {
            var result = await _financePaymentService.GetSummaryAsync(
                search, supplierId, fromDate, toDate, paymentMethod, status, payingAccount, ct);
            return Ok(result);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("accounts")]
    public async Task<ActionResult<List<string>>> GetPayingAccounts(CancellationToken ct = default)
    {
        var accounts = await _financePaymentService.GetPayingAccountsAsync(ct);
        return Ok(accounts);
    }

    [HttpGet("next-number")]
    public async Task<ActionResult> GetNextPaymentNumber()
    {
        var paymentNumber = await _supplierPaymentService.GetNextPaymentNumberAsync();
        return Ok(new { paymentNumber });
    }

    [HttpGet("suppliers/{supplierId:long}/outstanding-bills")]
    public async Task<ActionResult<SupplierPaymentFormContextDto>> GetSupplierOutstandingBills(
        long supplierId,
        CancellationToken ct = default)
    {
        var ctx = await _financePaymentService.GetSupplierOutstandingBillsAsync(supplierId, ct);
        if (ctx == null) return NotFound(new { message = "Supplier not found." });
        return Ok(ctx);
    }

    [HttpGet("export/excel")]
    public async Task<IActionResult> ExportExcel(
        [FromQuery] string? search,
        [FromQuery] long? supplierId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] string? paymentMethod,
        [FromQuery] string? status,
        [FromQuery] string? payingAccount,
        CancellationToken ct = default)
    {
        try
        {
            var rows = await _financePaymentService.GetPaymentsForExportAsync(
                search, supplierId, fromDate, toDate, paymentMethod, status, payingAccount, ct);

            var filterParts = new List<string>();
            if (!string.IsNullOrWhiteSpace(search)) filterParts.Add($"Search: {search}");
            if (supplierId.HasValue) filterParts.Add($"Supplier ID: {supplierId.Value}");
            if (fromDate.HasValue) filterParts.Add($"From: {fromDate:yyyy-MM-dd}");
            if (toDate.HasValue) filterParts.Add($"To: {toDate:yyyy-MM-dd}");
            if (!string.IsNullOrWhiteSpace(paymentMethod)) filterParts.Add($"Method: {paymentMethod}");
            if (!string.IsNullOrWhiteSpace(status)) filterParts.Add($"Status: {status}");
            if (!string.IsNullOrWhiteSpace(payingAccount)) filterParts.Add($"Account: {payingAccount}");
            var filterSummary = filterParts.Count > 0 ? string.Join(" | ", filterParts) : "All Supplier Payments";

            var bytes = _excelService.GenerateExcel(rows, filterSummary);
            var fileName = $"Supplier_Payments_{DateTime.UtcNow:yyyyMMdd_HHmm}.xls";
            return File(bytes, "application/vnd.ms-excel", fileName);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("export/pdf")]
    public async Task<IActionResult> ExportPdf(
        [FromQuery] string? search,
        [FromQuery] long? supplierId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] string? paymentMethod,
        [FromQuery] string? status,
        [FromQuery] string? payingAccount,
        CancellationToken ct = default)
    {
        try
        {
            var rows = await _financePaymentService.GetPaymentsForExportAsync(
                search, supplierId, fromDate, toDate, paymentMethod, status, payingAccount, ct);

            var filterParts = new List<string>();
            if (!string.IsNullOrWhiteSpace(search)) filterParts.Add($"Search: {search}");
            if (supplierId.HasValue) filterParts.Add($"Supplier ID: {supplierId.Value}");
            if (fromDate.HasValue) filterParts.Add($"From: {fromDate:yyyy-MM-dd}");
            if (toDate.HasValue) filterParts.Add($"To: {toDate:yyyy-MM-dd}");
            if (!string.IsNullOrWhiteSpace(paymentMethod)) filterParts.Add($"Method: {paymentMethod}");
            if (!string.IsNullOrWhiteSpace(status)) filterParts.Add($"Status: {status}");
            if (!string.IsNullOrWhiteSpace(payingAccount)) filterParts.Add($"Account: {payingAccount}");
            var filterSummary = filterParts.Count > 0 ? string.Join(" | ", filterParts) : "All Supplier Payments";

            var bytes = _voucherPdfService.GeneratePaymentsReportPdf(rows, filterSummary);
            var fileName = $"Supplier_Payments_{DateTime.UtcNow:yyyyMMdd_HHmm}.pdf";
            return File(bytes, "application/pdf", fileName);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<FinancePaymentDetailDto>> GetById(long id, CancellationToken ct = default)
    {
        var payment = await _financePaymentService.GetByIdAsync(id, ct);
        if (payment == null) return NotFound(new { message = "Supplier payment not found." });
        return Ok(payment);
    }

    [HttpGet("{id:long}/voucher/pdf")]
    public async Task<IActionResult> GetVoucherPdf(long id, CancellationToken ct = default)
    {
        var payment = await _financePaymentService.GetByIdAsync(id, ct);
        if (payment == null) return NotFound(new { message = "Supplier payment not found." });

        var bytes = _voucherPdfService.GenerateVoucherPdf(payment);
        var safeNo = string.IsNullOrWhiteSpace(payment.PaymentNumber) ? id.ToString() : payment.PaymentNumber;
        return File(bytes, "application/pdf", $"Payment_Voucher_{safeNo}.pdf");
    }

    [HttpPost]
    public async Task<ActionResult<SupplierPaymentDto>> CreatePayment([FromBody] CreateSupplierPaymentRequest request)
    {
        try
        {
            var actor = GetCurrentActor();
            var created = await _supplierPaymentService.CreateSupplierPaymentAsync(request, actor);
            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpPost("{id:long}/reverse")]
    public async Task<ActionResult<SupplierPaymentDto>> ReversePayment(long id, [FromBody] ReverseSupplierPaymentRequest request)
    {
        try
        {
            var actor = GetCurrentActor();
            var reversed = await _supplierPaymentService.ReverseSupplierPaymentAsync(id, request, actor);
            if (reversed == null) return NotFound(new { message = "Supplier payment not found." });
            return Ok(reversed);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    private string GetCurrentActor()
    {
        var email = User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue("email");
        if (!string.IsNullOrWhiteSpace(email)) return email;
        var name = User.FindFirstValue(ClaimTypes.Name) ?? User.Identity?.Name;
        return !string.IsNullOrWhiteSpace(name) ? name : "Admin";
    }
}
