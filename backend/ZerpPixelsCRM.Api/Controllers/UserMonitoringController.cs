using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.Entities;

namespace ZerpPixelsCRM.Api.Controllers;

/// <summary>
/// Read-only Super Admin monitoring endpoints for inspecting user workspaces,
/// verified database activity history, and user-wise performance metrics
/// without merging or modifying employee records.
/// </summary>
[ApiController]
[Route("api/admin/user-monitoring")]
[Authorize(Roles = "Admin")]
public class UserMonitoringController : ControllerBase
{
    private readonly AppDbContext _db;

    public UserMonitoringController(AppDbContext db)
    {
        _db = db;
    }

    // ==================== 1. USER DATA EXPLORER (READ-ONLY) ====================
    [HttpGet("data-explorer")]
    public async Task<IActionResult> GetUserDataExplorer(
        [FromQuery] long? userId = null,
        [FromQuery] string? module = "all",
        [FromQuery] string? search = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null)
    {
        var users = await _db.AdminUsers.AsNoTracking().OrderBy(u => u.Id).ToListAsync();
        var userMap = users.ToDictionary(u => u.Id, u => u);
        var primaryAdmin = users.FirstOrDefault(u => string.Equals(u.Role, "Admin", StringComparison.OrdinalIgnoreCase));
        var primaryAdminId = primaryAdmin?.Id ?? 1;

        var selectedUser = userId.HasValue && userId.Value > 0 && userMap.TryGetValue(userId.Value, out var u)
            ? u
            : null;
        var selectedIsAdmin = selectedUser != null && string.Equals(selectedUser.Role, "Admin", StringComparison.OrdinalIgnoreCase);

        bool MatchesUser(long? createdByUserId)
        {
            if (selectedUser == null) return true; // All users view
            if (selectedIsAdmin)
                return createdByUserId == selectedUser.Id || createdByUserId == null;
            return createdByUserId == selectedUser.Id;
        }

        string ResolveOwnerName(long? createdByUserId)
        {
            if (createdByUserId.HasValue && userMap.TryGetValue(createdByUserId.Value, out var owner))
                return $"{owner.FullName} ({owner.Role})";
            return primaryAdmin != null ? $"{primaryAdmin.FullName} (Admin · Historical)" : "Admin (Historical)";
        }

        long ResolveOwnerId(long? createdByUserId) => createdByUserId ?? primaryAdminId;

        DateTime? fromUtc = fromDate.HasValue ? DateTime.SpecifyKind(fromDate.Value.Date, DateTimeKind.Utc) : null;
        DateTime? toUtc = toDate.HasValue ? DateTime.SpecifyKind(toDate.Value.Date.AddDays(1).AddTicks(-1), DateTimeKind.Utc) : null;

        bool MatchesDate(DateTime dt)
        {
            if (fromUtc.HasValue && dt < fromUtc.Value) return false;
            if (toUtc.HasValue && dt > toUtc.Value) return false;
            return true;
        }

        var mod = (module ?? "all").Trim().ToLowerInvariant();
        var q = (search ?? string.Empty).Trim().ToLowerInvariant();
        var records = new List<MonitoringRecordDto>();

        bool Want(string key) => mod == "all" || mod == key;

        if (Want("customers"))
        {
            var clients = await _db.Clients.IgnoreQueryFilters().AsNoTracking()
                .Where(c => c.DeletedAt == null)
                .OrderByDescending(c => c.CreatedAt)
                .ToListAsync();

            foreach (var c in clients.Where(c => MatchesUser(c.CreatedByUserId) && MatchesDate(c.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = c.ClientId,
                    Reference = $"CUST-{c.ClientId}",
                    Module = "Customers",
                    ModuleKey = "customers",
                    EntityLabel = c.CompanyName,
                    SubLabel = c.ContactPerson ?? c.Phone,
                    CreatedByUserId = ResolveOwnerId(c.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(c.CreatedByUserId),
                    CreatedAt = c.CreatedAt,
                    UpdatedAt = c.UpdatedAt,
                    Status = c.IsActive ? "Active" : "Inactive",
                    Details = $"Phone: {c.Phone}" + (string.IsNullOrWhiteSpace(c.Email) ? "" : $" · Email: {c.Email}")
                });
            }
        }

        if (Want("quotations"))
        {
            var quotes = await _db.Quotations.IgnoreQueryFilters().AsNoTracking()
                .Where(x => x.DeletedAt == null)
                .OrderByDescending(x => x.CreatedAt)
                .ToListAsync();

            foreach (var qt in quotes.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = qt.QuotationId,
                    Reference = qt.QuotationNumber,
                    Module = "Quotations",
                    ModuleKey = "quotations",
                    EntityLabel = qt.CustomerName,
                    SubLabel = qt.QuotationType,
                    CreatedByUserId = ResolveOwnerId(qt.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(qt.CreatedByUserId),
                    CreatedAt = qt.CreatedAt,
                    UpdatedAt = qt.UpdatedAt,
                    Status = qt.QuotationType,
                    Details = $"Phone: {qt.CustomerPhone} · Currency: {qt.Currency}"
                });
            }
        }

        if (Want("invoices"))
        {
            var invoices = await _db.Invoices.IgnoreQueryFilters().AsNoTracking()
                .OrderByDescending(x => x.InvoiceDate)
                .ToListAsync();

            foreach (var inv in invoices.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = inv.Id,
                    Reference = inv.InvoiceNumber,
                    Module = "Invoices",
                    ModuleKey = "invoices",
                    EntityLabel = inv.CustomerName,
                    SubLabel = inv.CompanyName,
                    CreatedByUserId = ResolveOwnerId(inv.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(inv.CreatedByUserId),
                    CreatedAt = inv.CreatedAt,
                    UpdatedAt = inv.UpdatedAt,
                    Status = inv.Balance <= 0 ? "Paid" : "Pending",
                    Amount = inv.Total,
                    Details = $"Total: Rs {inv.Total:N2} · Balance: Rs {inv.Balance:N2}"
                });
            }
        }

        if (Want("printing_orders"))
        {
            var orders = await _db.PrintingOrders.IgnoreQueryFilters().AsNoTracking()
                .OrderByDescending(x => x.CreatedAt)
                .ToListAsync();

            foreach (var po in orders.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = po.OrderId,
                    Reference = po.OrderNumber,
                    Module = "Printing Orders",
                    ModuleKey = "printing_orders",
                    EntityLabel = po.CustomerName,
                    SubLabel = po.ProductionType,
                    CreatedByUserId = ResolveOwnerId(po.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(po.CreatedByUserId),
                    CreatedAt = po.CreatedAt,
                    UpdatedAt = po.UpdatedAt,
                    Status = po.Status,
                    Amount = po.GrandTotal,
                    Details = $"Type: {po.ProductionType} · Total: Rs {po.GrandTotal:N2}"
                });
            }
        }

        if (Want("production_jobs"))
        {
            var jobs = await _db.ProductionJobs.IgnoreQueryFilters().AsNoTracking()
                .OrderByDescending(x => x.CreatedAt)
                .ToListAsync();

            foreach (var j in jobs.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = j.JobId,
                    Reference = j.JobNumber,
                    Module = "Production Jobs",
                    ModuleKey = "production_jobs",
                    EntityLabel = j.AssignedOperator ?? j.VendorName ?? j.ProductionType,
                    SubLabel = j.ProductionType,
                    CreatedByUserId = ResolveOwnerId(j.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(j.CreatedByUserId),
                    CreatedAt = j.CreatedAt,
                    UpdatedAt = j.UpdatedAt,
                    Status = j.Status,
                    Amount = j.OutsourcedCost,
                    Details = $"Priority: {j.Priority} · Machine/Vendor: {j.MachineName ?? j.VendorName ?? "—"}"
                });
            }
        }

        if (Want("job_sheets"))
        {
            var sheets = await _db.ProductionJobSheets.IgnoreQueryFilters().AsNoTracking()
                .OrderByDescending(x => x.CreatedAt)
                .ToListAsync();

            foreach (var s in sheets.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = s.Id,
                    Reference = string.IsNullOrWhiteSpace(s.JobCardNumber) ? $"JS-{s.Id}" : s.JobCardNumber,
                    Module = "Job Sheets",
                    ModuleKey = "job_sheets",
                    EntityLabel = string.IsNullOrWhiteSpace(s.CustomerName) ? "Job Sheet" : s.CustomerName,
                    SubLabel = s.JobName,
                    CreatedByUserId = ResolveOwnerId(s.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(s.CreatedByUserId),
                    CreatedAt = s.CreatedAt,
                    UpdatedAt = s.UpdatedAt,
                    Status = "Saved",
                    Details = $"Job: {s.JobName} · Qty: {s.Quantity}"
                });
            }
        }

        if (Want("suppliers"))
        {
            var sups = await _db.Suppliers.IgnoreQueryFilters().AsNoTracking()
                .OrderByDescending(x => x.CreatedAt)
                .ToListAsync();

            foreach (var s in sups.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = s.Id,
                    Reference = $"SUP-{s.Id}",
                    Module = "Suppliers",
                    ModuleKey = "suppliers",
                    EntityLabel = s.SupplierName,
                    SubLabel = s.ContactPerson,
                    CreatedByUserId = ResolveOwnerId(s.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(s.CreatedByUserId),
                    CreatedAt = s.CreatedAt,
                    UpdatedAt = s.UpdatedAt,
                    Status = s.Status,
                    Details = $"Phone: {s.PhoneNumber ?? "—"} · Email: {s.Email ?? "—"}"
                });
            }
        }

        if (Want("purchase_orders"))
        {
            var pos = await _db.PurchaseOrders.IgnoreQueryFilters().AsNoTracking()
                .OrderByDescending(x => x.CreatedAt)
                .ToListAsync();

            foreach (var po in pos.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = po.Id,
                    Reference = po.PoNumber,
                    Module = "Purchase Orders",
                    ModuleKey = "purchase_orders",
                    EntityLabel = $"Supplier #{po.SupplierId}",
                    CreatedByUserId = ResolveOwnerId(po.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(po.CreatedByUserId),
                    CreatedAt = po.CreatedAt,
                    UpdatedAt = po.UpdatedAt,
                    Status = po.Status,
                    Amount = po.TotalAmount,
                    Details = $"Total: Rs {po.TotalAmount:N2}"
                });
            }
        }

        if (Want("supplier_bills"))
        {
            var bills = await _db.SupplierBills.IgnoreQueryFilters().AsNoTracking()
                .OrderByDescending(x => x.CreatedAt)
                .ToListAsync();

            foreach (var b in bills.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = b.Id,
                    Reference = b.InternalBillNumber,
                    Module = "Supplier Bills",
                    ModuleKey = "supplier_bills",
                    EntityLabel = b.SupplierInvoiceNumber,
                    CreatedByUserId = ResolveOwnerId(b.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(b.CreatedByUserId),
                    CreatedAt = b.CreatedAt,
                    UpdatedAt = b.UpdatedAt,
                    Status = b.Status,
                    Amount = b.TotalAmount,
                    Details = $"Total: Rs {b.TotalAmount:N2} · Paid: Rs {b.PaidAmount:N2}"
                });
            }
        }

        if (Want("receipts"))
        {
            var recs = await _db.CustomerReceipts.IgnoreQueryFilters().AsNoTracking()
                .OrderByDescending(x => x.CreatedAt)
                .ToListAsync();

            foreach (var r in recs.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = r.Id,
                    Reference = r.ReceiptNumber,
                    Module = "Customer Receipts",
                    ModuleKey = "receipts",
                    EntityLabel = r.PaymentMethod,
                    CreatedByUserId = ResolveOwnerId(r.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(r.CreatedByUserId),
                    CreatedAt = r.CreatedAt,
                    UpdatedAt = r.UpdatedAt,
                    Status = r.Status,
                    Amount = r.Amount,
                    Details = $"Method: {r.PaymentMethod} · Amount: Rs {r.Amount:N2}"
                });
            }
        }

        if (Want("journals"))
        {
            var journals = await _db.JournalEntries.IgnoreQueryFilters().AsNoTracking()
                .OrderByDescending(x => x.CreatedAt)
                .ToListAsync();

            foreach (var j in journals.Where(x => MatchesUser(x.CreatedByUserId) && MatchesDate(x.CreatedAt)))
            {
                records.Add(new MonitoringRecordDto
                {
                    RecordId = j.Id,
                    Reference = j.JournalReference,
                    Module = "Journal Entries",
                    ModuleKey = "journals",
                    EntityLabel = j.Description,
                    SubLabel = j.SourceModule,
                    CreatedByUserId = ResolveOwnerId(j.CreatedByUserId),
                    CreatedByName = ResolveOwnerName(j.CreatedByUserId),
                    CreatedAt = j.CreatedAt,
                    UpdatedAt = j.PostedAt ?? j.CreatedAt,
                    Status = j.Status,
                    Amount = j.TotalDebit,
                    Details = $"Source: {j.SourceModule} · Dr/Cr: Rs {j.TotalDebit:N2}"
                });
            }
        }

        if (!string.IsNullOrWhiteSpace(q))
        {
            records = records.Where(r =>
                (r.Reference ?? "").ToLowerInvariant().Contains(q) ||
                (r.EntityLabel ?? "").ToLowerInvariant().Contains(q) ||
                (r.SubLabel ?? "").ToLowerInvariant().Contains(q) ||
                (r.Module ?? "").ToLowerInvariant().Contains(q) ||
                (r.CreatedByName ?? "").ToLowerInvariant().Contains(q) ||
                (r.Details ?? "").ToLowerInvariant().Contains(q)
            ).ToList();
        }

        records = records.OrderByDescending(r => r.CreatedAt).Take(500).ToList();

        var moduleCounts = records
            .GroupBy(r => r.Module)
            .ToDictionary(g => g.Key, g => g.Count());

        return Ok(new
        {
            totalCount = records.Count,
            selectedUserId = selectedUser?.Id,
            selectedUserName = selectedUser?.FullName ?? "All Workspaces",
            moduleCounts,
            records
        });
    }

    // ==================== 2. USER ACTIVITY HISTORY (VERIFIED DB EVENTS) ====================
    [HttpGet("activity-history")]
    public async Task<IActionResult> GetUserActivityHistory(
        [FromQuery] long? userId = null,
        [FromQuery] string? module = "all",
        [FromQuery] string? action = "all",
        [FromQuery] string? search = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null)
    {
        var users = await _db.AdminUsers.AsNoTracking().OrderBy(u => u.Id).ToListAsync();
        var userMap = users.ToDictionary(u => u.Id, u => u);
        var primaryAdmin = users.FirstOrDefault(u => string.Equals(u.Role, "Admin", StringComparison.OrdinalIgnoreCase));

        var selectedUser = userId.HasValue && userId.Value > 0 && userMap.TryGetValue(userId.Value, out var u) ? u : null;
        var selectedIsAdmin = selectedUser != null && string.Equals(selectedUser.Role, "Admin", StringComparison.OrdinalIgnoreCase);

        bool MatchesUser(long? ownerId)
        {
            if (selectedUser == null) return true;
            if (selectedIsAdmin) return ownerId == selectedUser.Id || ownerId == null;
            return ownerId == selectedUser.Id;
        }

        string OwnerLabel(long? ownerId)
        {
            if (ownerId.HasValue && userMap.TryGetValue(ownerId.Value, out var owner))
                return $"{owner.FullName} ({owner.Role})";
            return primaryAdmin != null ? $"{primaryAdmin.FullName} (Admin)" : "Admin";
        }

        DateTime? fromUtc = fromDate.HasValue ? DateTime.SpecifyKind(fromDate.Value.Date, DateTimeKind.Utc) : null;
        DateTime? toUtc = toDate.HasValue ? DateTime.SpecifyKind(toDate.Value.Date.AddDays(1).AddTicks(-1), DateTimeKind.Utc) : null;

        bool MatchesDate(DateTime dt)
        {
            if (fromUtc.HasValue && dt < fromUtc.Value) return false;
            if (toUtc.HasValue && dt > toUtc.Value) return false;
            return true;
        }

        var events = new List<MonitoringActivityDto>();

        void AddEvt(long? ownerId, DateTime ts, string modName, string act, string reference, string desc)
        {
            if (!MatchesUser(ownerId) || !MatchesDate(ts)) return;
            events.Add(new MonitoringActivityDto
            {
                Timestamp = ts,
                UserName = OwnerLabel(ownerId),
                Module = modName,
                Action = act,
                RecordReference = reference,
                Description = desc,
                Result = "Success"
            });
        }

        foreach (var c in await _db.Clients.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            AddEvt(c.CreatedByUserId, c.CreatedAt, "Customers", "Created", $"CUST-{c.ClientId}", $"Created customer \"{c.CompanyName}\"");
            if (c.UpdatedAt > c.CreatedAt.AddSeconds(5))
                AddEvt(c.CreatedByUserId, c.UpdatedAt, "Customers", "Updated", $"CUST-{c.ClientId}", $"Updated customer \"{c.CompanyName}\"");
        }

        foreach (var qt in await _db.Quotations.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            AddEvt(qt.CreatedByUserId, qt.CreatedAt, "Quotations", "Created", qt.QuotationNumber, $"Created quotation for {qt.CustomerName}");
            if (qt.UpdatedAt > qt.CreatedAt.AddSeconds(5))
                AddEvt(qt.CreatedByUserId, qt.UpdatedAt, "Quotations", "Updated", qt.QuotationNumber, $"Updated quotation for {qt.CustomerName}");
        }

        foreach (var inv in await _db.Invoices.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            AddEvt(inv.CreatedByUserId, inv.CreatedAt, "Invoices", "Created", inv.InvoiceNumber, $"Created invoice for {inv.CustomerName} (Rs {inv.Total:N2})");
            if (inv.UpdatedAt > inv.CreatedAt.AddSeconds(5))
                AddEvt(inv.CreatedByUserId, inv.UpdatedAt, "Invoices", "Updated", inv.InvoiceNumber, $"Updated invoice {inv.InvoiceNumber} ({inv.CustomerName})");
        }

        foreach (var po in await _db.PrintingOrders.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            AddEvt(po.CreatedByUserId, po.CreatedAt, "Printing Orders", "Created", po.OrderNumber, $"Created printing order for {po.CustomerName} ({po.Status})");
        }

        foreach (var job in await _db.ProductionJobs.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            AddEvt(job.CreatedByUserId, job.CreatedAt, "Production Jobs", "Created", job.JobNumber, $"Created {job.ProductionType} production job ({job.Status})");
            if (job.CompletedAt.HasValue)
                AddEvt(job.CreatedByUserId, job.CompletedAt.Value, "Production Jobs", "Completed", job.JobNumber, $"Completed production job {job.JobNumber}");
        }

        foreach (var s in await _db.ProductionJobSheets.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            var jcRef = string.IsNullOrWhiteSpace(s.JobCardNumber) ? $"JS-{s.Id}" : s.JobCardNumber;
            AddEvt(s.CreatedByUserId, s.CreatedAt, "Job Sheets", "Created", jcRef, $"Created job sheet for {s.CustomerName}");
        }

        foreach (var sup in await _db.Suppliers.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            AddEvt(sup.CreatedByUserId, sup.CreatedAt, "Suppliers", "Created", $"SUP-{sup.Id}", $"Added supplier \"{sup.SupplierName}\"");
        }

        foreach (var bill in await _db.SupplierBills.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            AddEvt(bill.CreatedByUserId, bill.CreatedAt, "Supplier Bills", "Created", bill.InternalBillNumber, $"Recorded supplier bill {bill.SupplierInvoiceNumber} (Rs {bill.TotalAmount:N2})");
        }

        foreach (var rec in await _db.CustomerReceipts.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            AddEvt(rec.CreatedByUserId, rec.CreatedAt, "Customer Receipts", "Created", rec.ReceiptNumber, $"Recorded receipt ({rec.PaymentMethod}, Rs {rec.Amount:N2})");
        }

        foreach (var j in await _db.JournalEntries.IgnoreQueryFilters().AsNoTracking().ToListAsync())
        {
            AddEvt(j.CreatedByUserId, j.PostedAt ?? j.CreatedAt, "Journal Entries", j.Status == "Posted" ? "Posted" : "Created", j.JournalReference, $"{j.Description} (Rs {j.TotalDebit:N2})");
        }

        var modFilter = (module ?? "all").Trim().ToLowerInvariant();
        var actFilter = (action ?? "all").Trim().ToLowerInvariant();
        var q = (search ?? string.Empty).Trim().ToLowerInvariant();

        if (modFilter != "all")
            events = events.Where(e => e.Module.ToLowerInvariant().Contains(modFilter)).ToList();

        if (actFilter != "all")
            events = events.Where(e => e.Action.ToLowerInvariant() == actFilter).ToList();

        if (!string.IsNullOrWhiteSpace(q))
        {
            events = events.Where(e =>
                e.UserName.ToLowerInvariant().Contains(q) ||
                e.Module.ToLowerInvariant().Contains(q) ||
                e.Action.ToLowerInvariant().Contains(q) ||
                e.RecordReference.ToLowerInvariant().Contains(q) ||
                e.Description.ToLowerInvariant().Contains(q)
            ).ToList();
        }

        var ordered = events.OrderByDescending(e => e.Timestamp).Take(400).ToList();
        return Ok(new { totalCount = ordered.Count, events = ordered });
    }

    // ==================== 3. USER PERFORMANCE METRICS (VERIFIED DB COUNTS) ====================
    [HttpGet("performance")]
    public async Task<IActionResult> GetUserPerformance(
        [FromQuery] long? userId = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null)
    {
        var users = await _db.AdminUsers.AsNoTracking()
            .OrderByDescending(u => u.Role.ToLower() == "admin")
            .ThenBy(u => u.Id)
            .ToListAsync();

        if (userId.HasValue && userId.Value > 0)
            users = users.Where(u => u.Id == userId.Value).ToList();

        DateTime? fromUtc = fromDate.HasValue ? DateTime.SpecifyKind(fromDate.Value.Date, DateTimeKind.Utc) : null;
        DateTime? toUtc = toDate.HasValue ? DateTime.SpecifyKind(toDate.Value.Date.AddDays(1).AddTicks(-1), DateTimeKind.Utc) : null;

        bool InRange(DateTime dt)
        {
            if (fromUtc.HasValue && dt < fromUtc.Value) return false;
            if (toUtc.HasValue && dt > toUtc.Value) return false;
            return true;
        }

        var clients = (await _db.Clients.IgnoreQueryFilters().AsNoTracking().Where(x => x.DeletedAt == null).ToListAsync()).Where(x => InRange(x.CreatedAt)).ToList();
        var quotes = (await _db.Quotations.IgnoreQueryFilters().AsNoTracking().Where(x => x.DeletedAt == null).ToListAsync()).Where(x => InRange(x.CreatedAt)).ToList();
        var invoices = (await _db.Invoices.IgnoreQueryFilters().AsNoTracking().ToListAsync()).Where(x => InRange(x.CreatedAt)).ToList();
        var orders = (await _db.PrintingOrders.IgnoreQueryFilters().AsNoTracking().ToListAsync()).Where(x => InRange(x.CreatedAt)).ToList();
        var jobs = (await _db.ProductionJobs.IgnoreQueryFilters().AsNoTracking().ToListAsync()).Where(x => InRange(x.CreatedAt)).ToList();
        var sheets = (await _db.ProductionJobSheets.IgnoreQueryFilters().AsNoTracking().ToListAsync()).Where(x => InRange(x.CreatedAt)).ToList();
        var bills = (await _db.SupplierBills.IgnoreQueryFilters().AsNoTracking().ToListAsync()).Where(x => InRange(x.CreatedAt)).ToList();
        var receipts = (await _db.CustomerReceipts.IgnoreQueryFilters().AsNoTracking().ToListAsync()).Where(x => InRange(x.CreatedAt)).ToList();
        var journals = (await _db.JournalEntries.IgnoreQueryFilters().AsNoTracking().ToListAsync()).Where(x => InRange(x.CreatedAt)).ToList();

        var results = new List<UserPerformanceDto>();
        foreach (var u in users)
        {
            var isAdmin = string.Equals(u.Role, "Admin", StringComparison.OrdinalIgnoreCase);
            bool Owns(long? createdBy) => isAdmin ? (createdBy == u.Id || createdBy == null) : (createdBy == u.Id);

            var userJobs = jobs.Where(x => Owns(x.CreatedByUserId)).ToList();
            var assignedJobs = jobs.Where(x => x.AssignedToUserId == u.Id).ToList();
            var userInvoices = invoices.Where(x => Owns(x.CreatedByUserId)).ToList();

            results.Add(new UserPerformanceDto
            {
                UserId = u.Id,
                FullName = u.FullName,
                Email = u.Email,
                Role = u.Role,
                IsActive = u.IsActive,
                RecordScope = isAdmin ? "All (Admin Workspace)" : u.RecordScope,
                CustomersCreated = clients.Count(x => Owns(x.CreatedByUserId)),
                QuotationsCreated = quotes.Count(x => Owns(x.CreatedByUserId)),
                InvoicesCreated = userInvoices.Count,
                InvoicesPaid = userInvoices.Count(x => x.Balance <= 0),
                PrintingOrdersCreated = orders.Count(x => Owns(x.CreatedByUserId)),
                ProductionJobsCreated = userJobs.Count,
                ProductionJobsCompleted = userJobs.Count(x => string.Equals(x.Status, "Completed", StringComparison.OrdinalIgnoreCase)),
                ProductionJobsAssigned = assignedJobs.Count,
                JobSheetsCreated = sheets.Count(x => Owns(x.CreatedByUserId)),
                SupplierBillsCreated = bills.Count(x => Owns(x.CreatedByUserId)),
                ReceiptsRecorded = receipts.Count(x => Owns(x.CreatedByUserId)),
                JournalsPosted = journals.Count(x => Owns(x.CreatedByUserId) && string.Equals(x.Status, "Posted", StringComparison.OrdinalIgnoreCase))
            });
        }

        return Ok(new { users = results });
    }
}

public class MonitoringRecordDto
{
    public long RecordId { get; set; }
    public string Reference { get; set; } = string.Empty;
    public string Module { get; set; } = string.Empty;
    public string ModuleKey { get; set; } = string.Empty;
    public string EntityLabel { get; set; } = string.Empty;
    public string? SubLabel { get; set; }
    public long CreatedByUserId { get; set; }
    public string CreatedByName { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public string Status { get; set; } = string.Empty;
    public decimal? Amount { get; set; }
    public string Details { get; set; } = string.Empty;
}

public class MonitoringActivityDto
{
    public DateTime Timestamp { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string Module { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string RecordReference { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Result { get; set; } = "Success";
}

public class UserPerformanceDto
{
    public long UserId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public string RecordScope { get; set; } = "Own";
    public int CustomersCreated { get; set; }
    public int QuotationsCreated { get; set; }
    public int InvoicesCreated { get; set; }
    public int InvoicesPaid { get; set; }
    public int PrintingOrdersCreated { get; set; }
    public int ProductionJobsCreated { get; set; }
    public int ProductionJobsCompleted { get; set; }
    public int ProductionJobsAssigned { get; set; }
    public int JobSheetsCreated { get; set; }
    public int SupplierBillsCreated { get; set; }
    public int ReceiptsRecorded { get; set; }
    public int JournalsPosted { get; set; }
}
