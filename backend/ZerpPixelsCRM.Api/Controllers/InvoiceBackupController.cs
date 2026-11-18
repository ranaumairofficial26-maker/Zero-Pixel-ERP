using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZerpPixelsCRM.Api.Services;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/invoice-backup")]
public class InvoiceBackupController : ControllerBase
{
    private readonly InvoiceBackupService _backupService;

    public InvoiceBackupController(InvoiceBackupService backupService)
    {
        _backupService = backupService;
    }

    [HttpGet]
    public async Task<ActionResult<List<DeletedInvoiceListItem>>> GetAll([FromQuery] string? search = null, CancellationToken ct = default)
        => Ok(await _backupService.GetAllAsync(search, ct));

    [HttpPost("{id:long}/restore")]
    public async Task<IActionResult> Restore(long id, CancellationToken ct = default)
    {
        try
        {
            var number = await _backupService.RestoreAsync(id, ct);
            if (number == null) return NotFound(new ProblemDetails { Status = 404, Title = "Backup Not Found", Detail = "This backup entry no longer exists." });
            return Ok(new { invoiceNumber = number });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new ProblemDetails { Status = 409, Title = "Restore Failed", Detail = ex.Message });
        }
    }

    [HttpDelete("{id:long}")]
    public async Task<IActionResult> PermanentDelete(long id, CancellationToken ct = default)
    {
        var deleted = await _backupService.PermanentDeleteAsync(id, ct);
        if (!deleted) return NotFound(new ProblemDetails { Status = 404, Title = "Backup Not Found", Detail = "This backup entry no longer exists." });
        return NoContent();
    }
}
