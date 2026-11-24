using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Security;
using ZerpPixelsCRM.Api.Services;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Route("api/finance/purchase-bills")]
[Authorize]
[RequireModule("finance")]
public class FinancePurchaseBillsController : ControllerBase
{
    private readonly IFinancePurchaseBillService _financeBillService;
    private readonly ISupplierBillService _supplierBillService;
    private readonly PurchaseBillPdfService _pdfService;
    private readonly PurchaseBillExcelService _excelService;

    public FinancePurchaseBillsController(
        IFinancePurchaseBillService financeBillService,
        ISupplierBillService supplierBillService,
        PurchaseBillPdfService pdfService,
        PurchaseBillExcelService excelService)
    {
        _financeBillService = financeBillService;
        _supplierBillService = supplierBillService;
        _pdfService = pdfService;
        _excelService = excelService;
    }

    [HttpGet]
    public async Task<ActionResult<FinancePurchaseBillListResponse>> GetBills(
        [FromQuery] string? search,
        [FromQuery] long? supplierId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] string? documentStatus,
        [FromQuery] string? paymentStatus,
        [FromQuery] string? overdueFilter,
        [FromQuery] string? sortBy = "billDate",
        [FromQuery] bool isAscending = false,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var result = await _financeBillService.GetBillsAsync(
            search, supplierId, fromDate, toDate, documentStatus, paymentStatus, overdueFilter,
            sortBy, isAscending, page, pageSize, ct);
        return Ok(result);
    }

    [HttpGet("summary")]
    public async Task<ActionResult<FinancePurchaseBillSummaryDto>> GetSummary(
        [FromQuery] string? search,
        [FromQuery] long? supplierId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] string? documentStatus,
        [FromQuery] string? paymentStatus,
        [FromQuery] string? overdueFilter,
        CancellationToken ct = default)
    {
        var result = await _financeBillService.GetSummaryAsync(
            search, supplierId, fromDate, toDate, documentStatus, paymentStatus, overdueFilter, ct);
        return Ok(result);
    }

    [HttpGet("aging")]
    public async Task<ActionResult<SupplierBillAgingReportDto>> GetAgingReport()
    {
        var report = await _supplierBillService.GetAgingReportAsync();
        return Ok(report);
    }

    [HttpGet("export/excel")]
    public async Task<IActionResult> ExportExcel(
        [FromQuery] string? search,
        [FromQuery] long? supplierId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] string? documentStatus,
        [FromQuery] string? paymentStatus,
        [FromQuery] string? overdueFilter,
        CancellationToken ct = default)
    {
        var bills = await _financeBillService.GetBillsForExportAsync(
            search, supplierId, fromDate, toDate, documentStatus, paymentStatus, overdueFilter, ct);

        var filterParts = new List<string>();
        if (!string.IsNullOrWhiteSpace(search)) filterParts.Add($"Search: {search}");
        if (supplierId.HasValue) filterParts.Add($"Supplier ID: {supplierId.Value}");
        if (fromDate.HasValue) filterParts.Add($"From: {fromDate:yyyy-MM-dd}");
        if (toDate.HasValue) filterParts.Add($"To: {toDate:yyyy-MM-dd}");
        if (!string.IsNullOrWhiteSpace(documentStatus)) filterParts.Add($"Doc: {documentStatus}");
        if (!string.IsNullOrWhiteSpace(paymentStatus)) filterParts.Add($"Pay: {paymentStatus}");
        if (!string.IsNullOrWhiteSpace(overdueFilter)) filterParts.Add($"Overdue: {overdueFilter}");
        var filterSummary = filterParts.Count > 0 ? string.Join(" | ", filterParts) : "All Purchase Bills";

        var bytes = _excelService.GenerateExcel(bills, filterSummary);
        var fileName = $"Purchase_Bills_{DateTime.UtcNow:yyyyMMdd_HHmm}.xls";
        return File(bytes, "application/vnd.ms-excel", fileName);
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<FinancePurchaseBillDetailDto>> GetById(long id, CancellationToken ct = default)
    {
        var bill = await _financeBillService.GetByIdAsync(id, ct);
        if (bill == null) return NotFound(new { message = "Purchase bill not found." });
        return Ok(bill);
    }

    [HttpGet("{id:long}/pdf")]
    public async Task<IActionResult> GetPdf(long id, CancellationToken ct = default)
    {
        var bill = await _financeBillService.GetByIdAsync(id, ct);
        if (bill == null) return NotFound(new { message = "Purchase bill not found." });

        var bytes = _pdfService.GeneratePdf(bill);
        var safeNo = string.IsNullOrWhiteSpace(bill.InternalBillNumber) ? id.ToString() : bill.InternalBillNumber;
        return File(bytes, "application/pdf", $"Purchase_Bill_{safeNo}.pdf");
    }

    [HttpPost]
    public async Task<ActionResult<SupplierBillDto>> Create([FromBody] CreateSupplierBillRequest request)
    {
        try
        {
            var created = await _supplierBillService.CreateSupplierBillAsync(request);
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

    [HttpPut("{id:long}")]
    public async Task<ActionResult<SupplierBillDto>> Update(long id, [FromBody] UpdateSupplierBillRequest request)
    {
        try
        {
            var updated = await _supplierBillService.UpdateSupplierBillAsync(id, request);
            if (updated == null) return NotFound(new { message = "Purchase bill not found." });
            return Ok(updated);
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

    [HttpPost("{id:long}/void")]
    public async Task<IActionResult> VoidBill(long id)
    {
        try
        {
            var cancelled = await _supplierBillService.CancelSupplierBillAsync(id);
            if (!cancelled) return NotFound(new { message = "Purchase bill not found." });
            return Ok(new { message = "Purchase bill cancelled successfully." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
