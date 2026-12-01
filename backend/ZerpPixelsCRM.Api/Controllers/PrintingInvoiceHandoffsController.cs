using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Repositories.Interfaces;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/printing-invoice-handoffs")]
public class PrintingInvoiceHandoffsController : ControllerBase
{
    private readonly IPrintingInvoiceHandoffRepository _db;
    private readonly ICurrentUserContext _user;

    public PrintingInvoiceHandoffsController(IPrintingInvoiceHandoffRepository db, ICurrentUserContext user)
    {
        _db = db;
        _user = user;
    }

    [HttpGet("links")]
    public async Task<IActionResult> GetLinks()
    {
        if (!_user.IsSuperAdmin) return Forbid();
        var links = await _db.PrintingInvoiceLinks.AsNoTracking()
            .Join(_db.AdminUsers, link => link.PrintingUserId, user => user.Id,
                (link, printing) => new { link, printing })
            .Join(_db.AdminUsers, entry => entry.link.InvoiceUserId, user => user.Id,
                (entry, invoice) => new
                {
                    entry.link.PrintingUserId,
                    PrintingUserName = entry.printing.FullName,
                    entry.link.InvoiceUserId,
                    InvoiceUserName = invoice.FullName
                }).ToListAsync();
        return Ok(links);
    }

    public record SaveLinkRequest(long PrintingUserId, long InvoiceUserId);

    [HttpPut("links")]
    public async Task<IActionResult> SaveLink(SaveLinkRequest request)
    {
        if (!_user.IsSuperAdmin) return Forbid();
        var users = await _db.AdminUsers.AsNoTracking()
            .Where(u => u.Id == request.PrintingUserId || u.Id == request.InvoiceUserId)
            .ToListAsync();
        var printing = users.FirstOrDefault(u => u.Id == request.PrintingUserId);
        var invoice = users.FirstOrDefault(u => u.Id == request.InvoiceUserId);
        if (printing == null || invoice == null || !printing.IsActive || !invoice.IsActive ||
            printing.Id == invoice.Id ||
            !HasModule(printing, "production") || !HasModule(invoice, "invoices"))
            return BadRequest(new { message = "Choose an active Production user and a different active Invoices user." });

        var link = await _db.PrintingInvoiceLinks.FindAsync(request.PrintingUserId);
        if (link == null)
        {
            link = new PrintingInvoiceLink { PrintingUserId = printing.Id };
            _db.PrintingInvoiceLinks.Add(link);
        }
        link.InvoiceUserId = invoice.Id;
        link.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return Ok(new { link.PrintingUserId, link.InvoiceUserId });
    }

    [HttpDelete("links/{printingUserId:long}")]
    public async Task<IActionResult> DeleteLink(long printingUserId)
    {
        if (!_user.IsSuperAdmin) return Forbid();
        var link = await _db.PrintingInvoiceLinks.FindAsync(printingUserId);
        if (link == null) return NotFound();
        _db.PrintingInvoiceLinks.Remove(link);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("my-link")]
    public async Task<IActionResult> GetMyLink()
    {
        if (!_user.HasAnyModule("production")) return Forbid();
        var link = await _db.PrintingInvoiceLinks.AsNoTracking()
            .Where(x => x.PrintingUserId == _user.UserId)
            .Join(_db.AdminUsers, x => x.InvoiceUserId, u => u.Id,
                (x, u) => new { x.InvoiceUserId, InvoiceUserName = u.FullName, u.IsActive })
            .FirstOrDefaultAsync();
        return Ok(link is { IsActive: true } ? new { link.InvoiceUserId, link.InvoiceUserName } : null);
    }

    [HttpPost("jobs/{jobId:long}")]
    public async Task<IActionResult> SendJob(long jobId)
    {
        if (!_user.HasAnyModule("production")) return Forbid();
        var link = await _db.PrintingInvoiceLinks.AsNoTracking()
            .Where(x => x.PrintingUserId == _user.UserId)
            .Join(_db.AdminUsers, x => x.InvoiceUserId, u => u.Id,
                (x, u) => new { x.InvoiceUserId, u.IsActive, u.AllowedModules })
            .FirstOrDefaultAsync();
        if (link == null || !link.IsActive || !HasModule(link.AllowedModules, "invoices"))
            return BadRequest(new { message = "No active Invoice user assigned. Contact Administrator." });

        var job = await _db.ProductionJobs.AsNoTracking()
            .Include(j => j.Order)
            .Include(j => j.JobItems).ThenInclude(i => i.OrderItem)
            .FirstOrDefaultAsync(j => j.JobId == jobId);
        if (job == null) return NotFound();
        if (!job.Status.Equals("Completed", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { message = "Complete the printing job before sending it." });
        if (job.Order.ClientId == null || job.JobItems.Count == 0)
            return BadRequest(new { message = "Job needs a linked customer and at least one item." });

        var handoff = new PrintingInvoiceHandoff
        {
            JobId = job.JobId,
            PrintingUserId = _user.UserId,
            InvoiceUserId = link.InvoiceUserId,
            JobNumber = job.JobNumber,
            CustomerId = job.Order.ClientId,
            CustomerName = job.Order.CustomerName,
            ItemsJson = JsonSerializer.Serialize(job.JobItems.Select(i => new
            {
                i.OrderItem.ProductName,
                i.OrderItem.Description,
                i.OrderItem.Quantity,
                i.OrderItem.UnitPrice
            }))
        };
        _db.PrintingInvoiceHandoffs.Add(handoff);
        try { await _db.SaveChangesAsync(); }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: "23505" })
        {
            return Conflict(new { message = "This job was already sent to Invoice." });
        }
        return Ok(new { handoff.Id, handoff.InvoiceUserId });
    }

    [HttpGet("sent")]
    public async Task<IActionResult> GetSent()
    {
        if (!_user.HasAnyModule("production")) return Forbid();
        return Ok(await _db.PrintingInvoiceHandoffs.AsNoTracking()
            .Where(x => _user.IsSuperAdmin || x.PrintingUserId == _user.UserId)
            .Select(x => new { x.Id, x.JobId, x.InvoiceId })
            .ToListAsync());
    }

    [HttpGet("inbox")]
    public async Task<IActionResult> GetInbox()
    {
        if (!_user.HasAnyModule("invoices")) return Forbid();
        var rows = await _db.PrintingInvoiceHandoffs.AsNoTracking()
            .Where(x => _user.IsSuperAdmin || x.InvoiceUserId == _user.UserId)
            .OrderByDescending(x => x.SentAt)
            .Select(x => new { x.Id, x.JobNumber, x.CustomerId, x.CustomerName, x.ItemsJson, x.SentAt, x.InvoiceId })
            .ToListAsync();
        return Ok(rows.Select(x => new
        {
            x.Id, x.JobNumber, x.CustomerId, x.CustomerName, x.SentAt, x.InvoiceId,
            Items = JsonSerializer.Deserialize<JsonElement>(x.ItemsJson)
        }));
    }

    [HttpGet("inbox/{id:long}")]
    public async Task<IActionResult> GetInboxItem(long id)
    {
        if (!_user.HasAnyModule("invoices")) return Forbid();
        var item = await _db.PrintingInvoiceHandoffs.AsNoTracking()
            .Where(x => x.Id == id && (_user.IsSuperAdmin || x.InvoiceUserId == _user.UserId))
            .FirstOrDefaultAsync();
        if (item == null) return NotFound();
        return Ok(new
        {
            item.Id, item.JobNumber, item.CustomerId, item.CustomerName, item.SentAt, item.InvoiceId,
            Items = JsonSerializer.Deserialize<JsonElement>(item.ItemsJson)
        });
    }

    private static bool HasModule(AdminUser user, string module) =>
        HasModule(user.AllowedModules, module) || user.Role.Equals("Admin", StringComparison.OrdinalIgnoreCase);

    private static bool HasModule(string? allowedModules, string module)
    {
        try
        {
            return JsonSerializer.Deserialize<string[]>(allowedModules ?? "[]")?
                .Contains(module, StringComparer.OrdinalIgnoreCase) == true;
        }
        catch (JsonException) { return false; }
    }
}
