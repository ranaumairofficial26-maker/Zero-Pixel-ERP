using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Authorize]
[RequireModule("finance")]
[Route("api/finance/accounting")]
public class FinanceAccountingController : ControllerBase
{
    private readonly IAccountingPostingService _accounting;

    public FinanceAccountingController(IAccountingPostingService accounting)
    {
        _accounting = accounting;
    }

    private string CurrentUserLabel =>
        User?.FindFirstValue(ClaimTypes.Name)
        ?? User?.FindFirstValue(ClaimTypes.Email)
        ?? "Admin";

    [HttpGet("chart-of-accounts")]
    public async Task<ActionResult<List<ChartOfAccountDto>>> GetChartOfAccounts(CancellationToken ct)
    {
        var list = await _accounting.GetChartOfAccountsAsync(ct);
        return Ok(list);
    }

    [HttpGet("chart-of-accounts/{id:long}")]
    public async Task<ActionResult<ChartOfAccountDto>> GetChartOfAccountById(long id, CancellationToken ct)
    {
        var acc = await _accounting.GetChartOfAccountByIdAsync(id, ct);
        if (acc == null) return NotFound(new { message = $"Account ID {id} not found." });
        return Ok(acc);
    }

    [HttpPost("chart-of-accounts")]
    public async Task<ActionResult<ChartOfAccountDto>> CreateChartOfAccount(
        [FromBody] CreateChartOfAccountDto dto,
        CancellationToken ct)
    {
        try
        {
            var created = await _accounting.CreateChartOfAccountAsync(dto, ct);
            return CreatedAtAction(nameof(GetChartOfAccountById), new { id = created.Id }, created);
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

    [HttpPut("chart-of-accounts/{id:long}")]
    public async Task<ActionResult<ChartOfAccountDto>> UpdateAccountMetadata(
        long id,
        [FromBody] UpdateChartOfAccountDto dto,
        CancellationToken ct)
    {
        try
        {
            var updated = await _accounting.UpdateAccountMetadataAsync(id, dto, ct);
            return Ok(updated);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("chart-of-accounts/{id:long}/ledger")]
    public async Task<ActionResult<AccountLedgerResponseDto>> GetAccountLedger(long id, CancellationToken ct)
    {
        var ledger = await _accounting.GetAccountLedgerAsync(id, ct);
        if (ledger == null) return NotFound(new { message = $"Account ID {id} not found." });
        return Ok(ledger);
    }

    [HttpGet("journal")]
    public async Task<ActionResult<List<JournalEntryDto>>> GetJournalEntries(
        [FromQuery] string? search = null,
        [FromQuery] string? sourceModule = null,
        [FromQuery] string? status = null,
        CancellationToken ct = default)
    {
        var entries = await _accounting.GetJournalEntriesAsync(search, sourceModule, status, ct);
        return Ok(entries);
    }

    [HttpGet("journal/{id:long}")]
    public async Task<ActionResult<JournalEntryDto>> GetJournalEntryById(long id, CancellationToken ct)
    {
        var entry = await _accounting.GetJournalEntryByIdAsync(id, ct);
        if (entry == null) return NotFound(new { message = $"Journal entry {id} not found." });
        return Ok(entry);
    }

    [HttpPost("journal")]
    public async Task<ActionResult<JournalEntryDto>> CreateManualJournal(
        [FromBody] CreateManualJournalDto dto,
        CancellationToken ct)
    {
        try
        {
            var created = await _accounting.CreateManualJournalAsync(dto, CurrentUserLabel, ct);
            return CreatedAtAction(nameof(GetJournalEntryById), new { id = created.Id }, created);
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

    [HttpPost("journal/{id:long}/post")]
    public async Task<ActionResult<JournalEntryDto>> PostDraftJournal(long id, CancellationToken ct)
    {
        try
        {
            var posted = await _accounting.PostDraftJournalAsync(id, CurrentUserLabel, ct);
            return Ok(posted);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("journal/{id:long}/reverse")]
    public async Task<ActionResult<JournalEntryDto>> ReverseJournalEntry(
        long id,
        [FromBody] ReverseJournalRequestDto dto,
        CancellationToken ct)
    {
        try
        {
            var reversed = await _accounting.ReverseJournalEntryAsync(id, dto.Reason, CurrentUserLabel, ct);
            return Ok(reversed);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("reconciliation")]
    public async Task<ActionResult<AccountingReconciliationReportDto>> GetReconciliationReport(CancellationToken ct)
    {
        var report = await _accounting.GetReconciliationReportAsync(ct);
        return Ok(report);
    }

    [HttpGet("backfill-dry-run")]
    public async Task<ActionResult<BackfillDryRunReportDto>> GetBackfillDryRun(CancellationToken ct)
    {
        var report = await _accounting.GetBackfillDryRunAsync(ct);
        return Ok(report);
    }
}
