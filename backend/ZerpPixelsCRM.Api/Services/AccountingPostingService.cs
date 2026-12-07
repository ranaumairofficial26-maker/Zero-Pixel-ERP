using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Interfaces;

namespace ZerpPixelsCRM.Api.Services;

public class AccountingPostingService : IAccountingPostingService
{
    private readonly AppDbContext _db;
    private readonly ILogger<AccountingPostingService> _logger;

    public AccountingPostingService(AppDbContext db, ILogger<AccountingPostingService> logger)
    {
        _db = db;
        _logger = logger;
    }

    public async Task SeedChartOfAccountsAsync()
    {
        var existingCodes = await _db.ChartOfAccounts
            .AsNoTracking()
            .Select(a => a.Code)
            .ToListAsync();

        var existingSet = new HashSet<string>(existingCodes, StringComparer.OrdinalIgnoreCase);
        var now = DateTime.UtcNow;

        var defaults = new List<ChartOfAccount>
        {
            // ASSETS (Normal Balance: Debit, except 1410 Contra-Asset: Credit)
            new() { Code = "1000", Name = "Cash in Hand", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 1, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1010", Name = "Bank Account", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 2, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1020", Name = "HM Bank", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 3, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1030", Name = "ZEROPIXEL - Bank Islami", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 4, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1040", Name = "Naveed Ahmad - HBL", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 5, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1510", Name = "Income Tax", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 14, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1520", Name = "Sales Tax", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 15, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1100", Name = "Accounts Receivable", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = true, DisplayOrder = 3, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1160", Name = "Employee Loans & Advances", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 4, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1200", Name = "Inventory — Raw Materials & Consumables", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = true, DisplayOrder = 5, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1210", Name = "Inventory — Finished Goods", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = true, DisplayOrder = 6, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1300", Name = "Prepaid Expenses", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 7, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1400", Name = "Printing Equipment & Machinery", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 8, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1410", Name = "Accumulated Depreciation — Equipment", Category = "ASSETS", NormalBalance = "Credit", IsContra = true, IsControl = false, DisplayOrder = 9, CreatedAt = now, UpdatedAt = now },
            new() { Code = "1500", Name = "Furniture & Fixtures", Category = "ASSETS", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 10, CreatedAt = now, UpdatedAt = now },

            // LIABILITIES (Normal Balance: Credit)
            new() { Code = "2000", Name = "Accounts Payable", Category = "LIABILITIES", NormalBalance = "Credit", IsContra = false, IsControl = true, DisplayOrder = 1, CreatedAt = now, UpdatedAt = now },
            new() { Code = "2100", Name = "Sales Tax Payable", Category = "LIABILITIES", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 2, CreatedAt = now, UpdatedAt = now },
            new() { Code = "2150", Name = "EOBI Payable", Category = "LIABILITIES", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 3, CreatedAt = now, UpdatedAt = now },
            new() { Code = "2160", Name = "Income Tax Payable", Category = "LIABILITIES", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 4, CreatedAt = now, UpdatedAt = now },
            new() { Code = "2200", Name = "Accrued Expenses Payable", Category = "LIABILITIES", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 5, CreatedAt = now, UpdatedAt = now },
            new() { Code = "2300", Name = "Loan Payable", Category = "LIABILITIES", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 6, CreatedAt = now, UpdatedAt = now },
            new() { Code = "2310", Name = "Long-Term Personal Loan", Category = "LIABILITIES", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 7, CreatedAt = now, UpdatedAt = now },

            // EQUITY (Normal Balance: Credit, except 3100 Owner's Drawings Contra-Equity: Debit)
            new() { Code = "3000", Name = "Owner's Capital", Category = "EQUITY", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 1, CreatedAt = now, UpdatedAt = now },
            new() { Code = "3100", Name = "Owner's Drawings", Category = "EQUITY", NormalBalance = "Debit", IsContra = true, IsControl = false, DisplayOrder = 2, CreatedAt = now, UpdatedAt = now },
            new() { Code = "3200", Name = "Retained Earnings", Category = "EQUITY", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 3, CreatedAt = now, UpdatedAt = now },
            new() { Code = "3300", Name = "Opening Balance Equity", Category = "EQUITY", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 4, CreatedAt = now, UpdatedAt = now },

            // INCOME (Normal Balance: Credit)
            new() { Code = "4000", Name = "Sales Revenue — Printing Services", Category = "INCOME", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 1, CreatedAt = now, UpdatedAt = now },
            new() { Code = "4010", Name = "Sales Revenue — Products", Category = "INCOME", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 2, CreatedAt = now, UpdatedAt = now },
            new() { Code = "4900", Name = "Other Income", Category = "INCOME", NormalBalance = "Credit", IsContra = false, IsControl = false, DisplayOrder = 3, CreatedAt = now, UpdatedAt = now },

            // EXPENSES (Normal Balance: Debit)
            new() { Code = "5000", Name = "Cost of Goods Sold — Materials Used", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 1, CreatedAt = now, UpdatedAt = now },
            new() { Code = "5100", Name = "Salaries & Wages", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 2, CreatedAt = now, UpdatedAt = now },
            new() { Code = "5110", Name = "Rent Expense", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 3, CreatedAt = now, UpdatedAt = now },
            new() { Code = "5120", Name = "Utilities Expense", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 4, CreatedAt = now, UpdatedAt = now },
            new() { Code = "5130", Name = "Printing Supplies & Consumables Expense", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 5, CreatedAt = now, UpdatedAt = now },
            new() { Code = "5140", Name = "Depreciation Expense", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 6, CreatedAt = now, UpdatedAt = now },
            new() { Code = "5150", Name = "Repairs & Maintenance", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 7, CreatedAt = now, UpdatedAt = now },
            new() { Code = "5160", Name = "Marketing & Advertising", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 8, CreatedAt = now, UpdatedAt = now },
            new() { Code = "5170", Name = "Bank Charges", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 9, CreatedAt = now, UpdatedAt = now },
            new() { Code = "5900", Name = "Miscellaneous Expense", Category = "EXPENSES", NormalBalance = "Debit", IsContra = false, IsControl = false, DisplayOrder = 10, CreatedAt = now, UpdatedAt = now }
        };

        var missing = defaults.Where(d => !existingSet.Contains(d.Code)).ToList();
        if (missing.Count > 0)
        {
            await _db.ChartOfAccounts.AddRangeAsync(missing);
            await _db.SaveChangesAsync();
            _logger.LogInformation("Seeded {Count} missing Chart of Accounts records.", missing.Count);
        }
    }

    public async Task<List<ChartOfAccountDto>> GetChartOfAccountsAsync(CancellationToken ct = default)
    {
        var accounts = await _db.ChartOfAccounts
            .AsNoTracking()
            .OrderBy(a => a.Code)
            .ToListAsync(ct);

        // Authoritative balances: ONLY Posted & Reversed entries (both original + reversing entry remain posted, Draft excluded)
        var postedSums = await _db.JournalLines
            .AsNoTracking()
            .Where(l => l.JournalEntry != null && (l.JournalEntry.Status == "Posted" || l.JournalEntry.Status == "Reversed"))
            .GroupBy(l => l.AccountId)
            .Select(g => new
            {
                AccountId = g.Key,
                TotalDebit = g.Sum(x => x.Debit),
                TotalCredit = g.Sum(x => x.Credit),
                Count = g.Count()
            })
            .ToDictionaryAsync(x => x.AccountId, ct);

        return accounts.Select(a =>
        {
            postedSums.TryGetValue(a.Id, out var sums);
            var dr = sums?.TotalDebit ?? 0m;
            var cr = sums?.TotalCredit ?? 0m;
            var balance = ComputeSignedNormalBalance(a.NormalBalance, dr, cr);

            return new ChartOfAccountDto
            {
                Id = a.Id,
                Code = a.Code,
                Name = a.Name,
                Category = a.Category,
                NormalBalance = a.NormalBalance,
                IsContra = a.IsContra,
                IsControl = a.IsControl,
                Description = a.Description,
                IsActive = a.IsActive,
                TotalDebit = Math.Round(dr, 2),
                TotalCredit = Math.Round(cr, 2),
                Balance = Math.Round(balance, 2),
                HasPostedActivity = (sums?.Count ?? 0) > 0
            };
        }).ToList();
    }

    public async Task<ChartOfAccountDto?> GetChartOfAccountByIdAsync(long id, CancellationToken ct = default)
    {
        var all = await GetChartOfAccountsAsync(ct);
        return all.FirstOrDefault(a => a.Id == id);
    }

    public async Task<ChartOfAccountDto> CreateChartOfAccountAsync(CreateChartOfAccountDto dto, CancellationToken ct = default)
    {
        var code = dto.Code?.Trim() ?? string.Empty;
        var name = dto.Name?.Trim() ?? string.Empty;
        var category = dto.Category?.Trim().ToUpperInvariant() ?? string.Empty;
        var allowedCategories = new[] { "ASSETS", "LIABILITIES", "EQUITY", "INCOME", "EXPENSES" };

        if (string.IsNullOrWhiteSpace(code))
            throw new ArgumentException("Account code is required.");
        if (code.Length > 20)
            throw new ArgumentException("Account code cannot exceed 20 characters.");
        if (!System.Text.RegularExpressions.Regex.IsMatch(code, "^[A-Za-z0-9.-]+$"))
            throw new ArgumentException("Account code may contain only letters, numbers, dots, and hyphens.");
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Account name is required.");
        if (name.Length > 150)
            throw new ArgumentException("Account name cannot exceed 150 characters.");
        if (!allowedCategories.Contains(category))
            throw new ArgumentException("Invalid account category.");
        if ((dto.Description?.Trim().Length ?? 0) > 500)
            throw new ArgumentException("Description cannot exceed 500 characters.");

        var normalizedCode = code.ToUpperInvariant();
        if (await _db.ChartOfAccounts.AnyAsync(a => a.Code.ToUpper() == normalizedCode, ct))
            throw new InvalidOperationException($"Account code '{code}' already exists. Please use a unique code.");

        var displayOrder = (await _db.ChartOfAccounts
            .Where(a => a.Category == category)
            .MaxAsync(a => (int?)a.DisplayOrder, ct) ?? 0) + 1;
        var now = DateTime.UtcNow;
        var entity = new ChartOfAccount
        {
            Code = normalizedCode,
            Name = name,
            Category = category,
            NormalBalance = category is "ASSETS" or "EXPENSES" ? "Debit" : "Credit",
            IsContra = false,
            IsControl = false,
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            IsActive = true,
            DisplayOrder = displayOrder,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.ChartOfAccounts.Add(entity);
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex)
        {
            throw new InvalidOperationException($"Account code '{code}' already exists. Please use a unique code.", ex);
        }

        return (await GetChartOfAccountByIdAsync(entity.Id, ct))!;
    }

    public async Task<ChartOfAccountDto> UpdateAccountMetadataAsync(long id, UpdateChartOfAccountDto dto, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(dto.Name))
            throw new ArgumentException("Account name is required.");

        var entity = await _db.ChartOfAccounts.FindAsync(new object[] { id }, ct)
            ?? throw new KeyNotFoundException($"Account with ID {id} not found.");

        // Protect Code, Category, NormalBalance, IsContra, IsControl & calculated Balance — only metadata editable
        entity.Name = dto.Name.Trim();
        entity.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        entity.IsActive = dto.IsActive;
        entity.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);
        return (await GetChartOfAccountByIdAsync(id, ct))!;
    }

    public async Task<AccountLedgerResponseDto?> GetAccountLedgerAsync(long accountId, CancellationToken ct = default)
    {
        var accountDto = await GetChartOfAccountByIdAsync(accountId, ct);
        if (accountDto == null) return null;

        var rawLines = await _db.JournalLines
            .AsNoTracking()
            .Include(l => l.JournalEntry)
            .Where(l => l.AccountId == accountId &&
                        l.JournalEntry != null &&
                        (l.JournalEntry.Status == "Posted" || l.JournalEntry.Status == "Reversed"))
            .OrderBy(l => l.JournalEntry!.PostingDate)
            .ThenBy(l => l.JournalEntry!.Id)
            .ThenBy(l => l.LineOrder)
            .ToListAsync(ct);

        decimal running = 0m;
        var ledgerLines = new List<AccountLedgerLineDto>();
        foreach (var l in rawLines)
        {
            var delta = ComputeSignedNormalBalance(accountDto.NormalBalance, l.Debit, l.Credit);
            running = Math.Round(running + delta, 2);

            ledgerLines.Add(new AccountLedgerLineDto
            {
                JournalEntryId = l.JournalEntryId,
                JournalReference = l.JournalEntry!.JournalReference,
                PostingDate = l.JournalEntry.PostingDate,
                SourceModule = l.JournalEntry.SourceModule,
                SourceDocumentReference = l.JournalEntry.SourceDocumentReference,
                Description = string.IsNullOrWhiteSpace(l.Description) ? l.JournalEntry.Description : l.Description,
                Debit = l.Debit,
                Credit = l.Credit,
                RunningBalance = running,
                Status = l.JournalEntry.Status
            });
        }

        return new AccountLedgerResponseDto
        {
            Account = accountDto,
            Lines = ledgerLines
        };
    }

    public async Task<List<JournalEntryDto>> GetJournalEntriesAsync(
        string? search = null,
        string? sourceModule = null,
        string? status = null,
        CancellationToken ct = default)
    {
        var query = _db.JournalEntries
            .AsNoTracking()
            .Include(j => j.Lines)
                .ThenInclude(l => l.Account)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(sourceModule) && !sourceModule.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var sm = sourceModule.Trim().ToLower();
            query = query.Where(j => j.SourceModule.ToLower() == sm);
        }

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var st = status.Trim().ToLower();
            query = query.Where(j => j.Status.ToLower() == st);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(j =>
                j.JournalReference.ToLower().Contains(s) ||
                j.Description.ToLower().Contains(s) ||
                (j.SourceDocumentReference != null && j.SourceDocumentReference.ToLower().Contains(s)) ||
                j.Lines.Any(l => l.Account != null && (l.Account.Code.ToLower().Contains(s) || l.Account.Name.ToLower().Contains(s))));
        }

        var list = await query
            .OrderByDescending(j => j.PostingDate)
            .ThenByDescending(j => j.Id)
            .Take(250)
            .ToListAsync(ct);

        return list.Select(MapJournalToDto).ToList();
    }

    public async Task<JournalEntryDto?> GetJournalEntryByIdAsync(long id, CancellationToken ct = default)
    {
        var entry = await _db.JournalEntries
            .AsNoTracking()
            .Include(j => j.Lines)
                .ThenInclude(l => l.Account)
            .FirstOrDefaultAsync(j => j.Id == id, ct);

        return entry == null ? null : MapJournalToDto(entry);
    }

    public async Task<JournalEntryDto> CreateManualJournalAsync(
        CreateManualJournalDto dto,
        string? createdBy,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(dto.Description))
            throw new ArgumentException("Journal description is required.");

        if (dto.Lines == null || dto.Lines.Count < 2)
            throw new ArgumentException("A manual journal entry must have at least two valid posting lines.");

        var accountIds = dto.Lines.Select(l => l.AccountId).Distinct().ToList();
        var accounts = await _db.ChartOfAccounts
            .Where(a => accountIds.Contains(a.Id) && a.IsActive)
            .ToDictionaryAsync(a => a.Id, ct);

        var lines = new List<JournalLine>();
        decimal totalDr = 0m;
        decimal totalCr = 0m;
        int order = 1;

        foreach (var l in dto.Lines)
        {
            var dr = Math.Round(l.Debit, 2);
            var cr = Math.Round(l.Credit, 2);
            if (dr < 0m || cr < 0m)
                throw new ArgumentException("Line debit and credit amounts must be non-negative.");
            if (dr > 0m && cr > 0m)
                throw new ArgumentException("A single journal line cannot have both positive debit and positive credit.");
            if (dr == 0m && cr == 0m)
                continue;

            if (!accounts.TryGetValue(l.AccountId, out var acc))
                throw new ArgumentException($"Account ID {l.AccountId} does not exist or is inactive.");

            if (acc.IsControl && !dto.AllowControlAdjustment)
                throw new InvalidOperationException($"Control account '{acc.Code} — {acc.Name}' is protected from unrestricted manual posting to preserve subledger reconciliation.");

            totalDr += dr;
            totalCr += cr;
            lines.Add(new JournalLine
            {
                AccountId = acc.Id,
                Description = string.IsNullOrWhiteSpace(l.Description) ? dto.Description.Trim() : l.Description.Trim(),
                Debit = dr,
                Credit = cr,
                LineOrder = order++
            });
        }

        if (lines.Count < 2)
            throw new ArgumentException("At least two non-zero lines are required.");

        totalDr = Math.Round(totalDr, 2);
        totalCr = Math.Round(totalCr, 2);
        if (totalDr <= 0m || totalDr != totalCr)
            throw new ArgumentException("Accounting posting failed: total debit and credit do not match.");

        var now = DateTime.UtcNow;
        var txDate = dto.TransactionDate == default
            ? now
            : DateTime.SpecifyKind(dto.TransactionDate, DateTimeKind.Utc);

        var entry = new JournalEntry
        {
            JournalReference = await GenerateNextJournalReferenceAsync(ct),
            PostingDate = now,
            TransactionDate = txDate,
            Description = dto.Description.Trim(),
            Status = dto.PostImmediately ? "Posted" : "Draft",
            SourceModule = "Manual",
            SourceEntityType = "ManualJournal",
            SourceDocumentReference = string.IsNullOrWhiteSpace(dto.Reference) ? null : dto.Reference.Trim(),
            PostingEventType = "ManualJournal",
            TotalDebit = totalDr,
            TotalCredit = totalCr,
            CreatedBy = createdBy ?? "Admin",
            CreatedAt = now,
            PostedBy = dto.PostImmediately ? (createdBy ?? "Admin") : null,
            PostedAt = dto.PostImmediately ? now : null,
            Lines = lines
        };

        await _db.JournalEntries.AddAsync(entry, ct);
        await _db.SaveChangesAsync(ct);

        return (await GetJournalEntryByIdAsync(entry.Id, ct))!;
    }

    public async Task<JournalEntryDto> PostDraftJournalAsync(long id, string? postedBy, CancellationToken ct = default)
    {
        var entry = await _db.JournalEntries
            .Include(j => j.Lines)
            .FirstOrDefaultAsync(j => j.Id == id, ct)
            ?? throw new KeyNotFoundException($"Journal entry {id} not found.");

        if (!entry.Status.Equals("Draft", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("This transaction has already been posted to the Journal.");

        var dr = Math.Round(entry.Lines.Sum(l => l.Debit), 2);
        var cr = Math.Round(entry.Lines.Sum(l => l.Credit), 2);
        if (dr <= 0m || dr != cr)
            throw new ArgumentException("Accounting posting failed: total debit and credit do not match.");

        entry.Status = "Posted";
        entry.TotalDebit = dr;
        entry.TotalCredit = cr;
        entry.PostedBy = postedBy ?? "Admin";
        entry.PostedAt = DateTime.UtcNow;
        entry.PostingDate = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);
        return (await GetJournalEntryByIdAsync(entry.Id, ct))!;
    }

    public async Task<JournalEntryDto> ReverseJournalEntryAsync(
        long id,
        string reason,
        string? reversedBy,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(reason) || reason.Trim().Length < 3)
            throw new ArgumentException("A reversal reason (minimum 3 characters) is required.");

        var original = await _db.JournalEntries
            .Include(j => j.Lines)
            .FirstOrDefaultAsync(j => j.Id == id, ct)
            ?? throw new KeyNotFoundException($"Journal entry {id} not found.");

        if (original.Status.Equals("Reversed", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("This journal entry has already been reversed.");

        if (!original.Status.Equals("Posted", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Only posted journal entries can be reversed.");

        var reversalKey = $"Reversal:{original.Id}";
        if (await _db.JournalEntries.AnyAsync(j => j.PostingKey == reversalKey, ct))
            throw new InvalidOperationException("A reversal entry already exists for this journal.");

        var now = DateTime.UtcNow;
        var reversalLines = original.Lines
            .OrderBy(l => l.LineOrder)
            .Select((l, idx) => new JournalLine
            {
                AccountId = l.AccountId,
                Description = $"Reversal of {original.JournalReference}: {l.Description}",
                Debit = l.Credit,
                Credit = l.Debit,
                LineOrder = idx + 1
            })
            .ToList();

        var reversal = new JournalEntry
        {
            JournalReference = await GenerateNextJournalReferenceAsync(ct),
            PostingDate = now,
            TransactionDate = now,
            Description = $"Reversal of {original.JournalReference} — {reason.Trim()}",
            Status = "Posted",
            SourceModule = original.SourceModule,
            SourceEntityType = original.SourceEntityType,
            SourceEntityId = original.SourceEntityId,
            SourceDocumentReference = original.SourceDocumentReference,
            PostingEventType = "Reversal",
            PostingKey = reversalKey,
            ReversedEntryId = original.Id,
            ReversalReason = reason.Trim(),
            TotalDebit = original.TotalCredit,
            TotalCredit = original.TotalDebit,
            CreatedBy = reversedBy ?? "Admin",
            CreatedAt = now,
            PostedBy = reversedBy ?? "Admin",
            PostedAt = now,
            Lines = reversalLines
        };

        // Preserve original journal lines and amounts intact; mark status Reversed
        original.Status = "Reversed";
        original.ReversalReason = reason.Trim();

        await _db.JournalEntries.AddAsync(reversal, ct);
        await _db.SaveChangesAsync(ct);

        return (await GetJournalEntryByIdAsync(reversal.Id, ct))!;
    }

    // =========================================================================
    // AUTOMATED SOURCE POSTINGS (IDEMPOTENT VIA UNIQUE POSTING KEY)
    // =========================================================================

    public async Task<JournalEntryDto?> PostSalesInvoiceAsync(long invoiceId, string? postedBy = null, CancellationToken ct = default)
    {
        var inv = await _db.Invoices.AsNoTracking().FirstOrDefaultAsync(i => i.Id == invoiceId, ct);
        if (inv == null || inv.Total <= 0m) return null;

        var postingKey = $"Invoice:{inv.Id}:InvoiceFinalized";
        if (await _db.JournalEntries.AnyAsync(j => j.PostingKey == postingKey, ct))
            return null;

        var ar = await RequireAccountByCodeAsync("1100", ct);
        var rev = await RequireAccountByCodeAsync("4000", ct);

        // Post ONLY inv.Total (never double-count carried-forward PreviousBalance as new revenue)
        var amt = Math.Round(inv.Total, 2);
        return await PersistAutoEntryAsync(
            sourceModule: "Sales",
            sourceEntityType: "Invoice",
            sourceEntityId: inv.Id,
            sourceDocRef: inv.InvoiceNumber,
            postingEventType: "InvoiceFinalized",
            postingKey: postingKey,
            txDate: inv.InvoiceDate,
            description: $"Sales Invoice {inv.InvoiceNumber} — {inv.CustomerName}",
            postedBy: postedBy,
            lines: new List<JournalLine>
            {
                new() { AccountId = ar.Id, Description = $"Accounts Receivable — {inv.CustomerName} ({inv.InvoiceNumber})", Debit = amt, Credit = 0m, LineOrder = 1 },
                new() { AccountId = rev.Id, Description = $"Printing Services Revenue ({inv.InvoiceNumber})", Debit = 0m, Credit = amt, LineOrder = 2 }
            },
            ct: ct);
    }

    public async Task<JournalEntryDto?> PostCustomerReceiptAsync(long receiptId, string? postedBy = null, CancellationToken ct = default)
    {
        var receipt = await _db.CustomerReceipts
            .Include(r => r.Customer)
            .Include(r => r.Allocations)
            .FirstOrDefaultAsync(r => r.Id == receiptId, ct);
        if (receipt == null || receipt.Amount <= 0m || receipt.Status == "Reversed") return null;

        var postingKey = $"CustomerReceipt:{receipt.Id}:ReceiptPosted";
        if (await _db.JournalEntries.AnyAsync(j => j.PostingKey == postingKey, ct))
            return null;

        ChartOfAccount cashOrBank;
        if (receipt.ReceivingAccountId.HasValue)
        {
            cashOrBank = await _db.ChartOfAccounts
                .FirstOrDefaultAsync(a => a.Id == receipt.ReceivingAccountId.Value, ct)
                ?? throw new InvalidOperationException("The selected receiving account no longer exists.");

            if (!cashOrBank.IsActive || !cashOrBank.Category.Equals("ASSETS", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Customer receipts can only be posted to an active Asset account.");
        }
        else
        {
            // Backward compatibility for receipts recorded before receiving-account selection was introduced.
            var isCash = (receipt.PaymentMethod ?? string.Empty).StartsWith("Cash", StringComparison.OrdinalIgnoreCase);
            cashOrBank = await RequireAccountByCodeAsync(isCash ? "1000" : "1010", ct);
        }
        var ar = await RequireAccountByCodeAsync("1100", ct);
        var custName = receipt.Customer?.CompanyName ?? $"Customer #{receipt.CustomerId}";
        var amt = Math.Round(receipt.Amount, 2);
        var incomeTaxAmount = Math.Round(receipt.Allocations.Sum(a => a.IncomeTaxAmount), 2);
        var salesTaxAmount = Math.Round(receipt.Allocations.Sum(a => a.SalesTaxAmount), 2);
        var netReceived = Math.Round(amt - incomeTaxAmount - salesTaxAmount, 2);
        if (netReceived < 0m)
            throw new InvalidOperationException("Receipt tax deductions cannot exceed the receipt amount.");

        var receiptLines = new List<JournalLine>();
        var lineOrder = 1;
        if (netReceived > 0m)
        {
            receiptLines.Add(new JournalLine
            {
                AccountId = cashOrBank.Id,
                Description = $"{receipt.PaymentMethod} received ({receipt.ReceiptNumber})",
                Debit = netReceived,
                Credit = 0m,
                LineOrder = lineOrder++
            });
        }
        if (incomeTaxAmount > 0m)
        {
            var incomeTax = await RequireAccountByCodeAsync("1510", ct);
            receiptLines.Add(new JournalLine
            {
                AccountId = incomeTax.Id,
                Description = $"Income Tax deducted at source ({receipt.ReceiptNumber})",
                Debit = incomeTaxAmount,
                Credit = 0m,
                LineOrder = lineOrder++
            });
        }
        if (salesTaxAmount > 0m)
        {
            var salesTax = await RequireAccountByCodeAsync("1520", ct);
            receiptLines.Add(new JournalLine
            {
                AccountId = salesTax.Id,
                Description = $"Sales Tax deducted at source ({receipt.ReceiptNumber})",
                Debit = salesTaxAmount,
                Credit = 0m,
                LineOrder = lineOrder++
            });
        }
        receiptLines.Add(new JournalLine
        {
            AccountId = ar.Id,
            Description = $"Receivable settled — {custName}",
            Debit = 0m,
            Credit = amt,
            LineOrder = lineOrder
        });

        var entry = await PersistAutoEntryAsync(
            sourceModule: "Receipts",
            sourceEntityType: "CustomerReceipt",
            sourceEntityId: receipt.Id,
            sourceDocRef: receipt.ReceiptNumber,
            postingEventType: "ReceiptPosted",
            postingKey: postingKey,
            txDate: receipt.ReceiptDate,
            description: $"Customer Receipt {receipt.ReceiptNumber} ({receipt.PaymentMethod}) — {custName}",
            postedBy: postedBy ?? receipt.CreatedBy,
            lines: receiptLines,
            ct: ct);

        receipt.AccountingIntegrationStatus = "Posted";
        await _db.SaveChangesAsync(ct);
        return entry;
    }

    public async Task<JournalEntryDto?> ReverseCustomerReceiptAsync(long receiptId, string reason, string? reversedBy = null, CancellationToken ct = default)
    {
        var origKey = $"CustomerReceipt:{receiptId}:ReceiptPosted";
        var orig = await _db.JournalEntries.FirstOrDefaultAsync(j => j.PostingKey == origKey, ct);
        if (orig == null || orig.Status == "Reversed") return null;

        var rev = await ReverseJournalEntryAsync(orig.Id, reason, reversedBy, ct);
        var receipt = await _db.CustomerReceipts.FindAsync(new object[] { receiptId }, ct);
        if (receipt != null)
        {
            receipt.AccountingIntegrationStatus = "Reversed";
            await _db.SaveChangesAsync(ct);
        }
        return rev;
    }

    public async Task<JournalEntryDto?> PostSupplierBillAsync(long billId, string? postedBy = null, CancellationToken ct = default)
    {
        var bill = await _db.SupplierBills
            .AsNoTracking()
            .Include(b => b.Supplier)
            .Include(b => b.Items)
            .FirstOrDefaultAsync(b => b.Id == billId, ct);
        if (bill == null || bill.TotalAmount <= 0m || bill.Status == "Cancelled") return null;

        var postingKey = $"SupplierBill:{bill.Id}:SupplierBillPosted";
        if (await _db.JournalEntries.AnyAsync(j => j.PostingKey == postingKey, ct))
            return null;

        var cogs = await RequireAccountByCodeAsync("5000", ct);
        var ap = await RequireAccountByCodeAsync("2000", ct);
        var supName = bill.Supplier?.SupplierName ?? $"Supplier #{bill.SupplierId}";
        var amt = Math.Round(bill.TotalAmount, 2);
        var liabilityAmounts = bill.Items.Count > 0
            ? bill.Items
                .GroupBy(i => i.AccountId ?? ap.Id)
                .ToDictionary(g => g.Key, g => Math.Round(g.Sum(i => i.Amount), 2))
            : new Dictionary<long, decimal> { [ap.Id] = amt };
        var liabilityAccounts = await _db.ChartOfAccounts
            .AsNoTracking()
            .Where(a => liabilityAmounts.Keys.Contains(a.Id))
            .ToDictionaryAsync(a => a.Id, ct);
        var lines = new List<JournalLine>
        {
            new() { AccountId = cogs.Id, Description = $"Production/Material Cost — {supName} ({bill.InternalBillNumber})", Debit = amt, Credit = 0m, LineOrder = 1 }
        };
        var lineOrder = 2;
        foreach (var liability in liabilityAmounts.OrderBy(x => liabilityAccounts.GetValueOrDefault(x.Key)?.Code))
        {
            var account = liabilityAccounts.GetValueOrDefault(liability.Key) ?? ap;
            lines.Add(new JournalLine
            {
                AccountId = account.Id,
                Description = $"{account.Name} — {supName}",
                Debit = 0m,
                Credit = liability.Value,
                LineOrder = lineOrder++
            });
        }

        return await PersistAutoEntryAsync(
            sourceModule: "Procurement",
            sourceEntityType: "SupplierBill",
            sourceEntityId: bill.Id,
            sourceDocRef: bill.InternalBillNumber,
            postingEventType: "SupplierBillPosted",
            postingKey: postingKey,
            txDate: bill.BillDate,
            description: $"Supplier Bill {bill.InternalBillNumber} ({bill.SupplierInvoiceNumber}) — {supName}",
            postedBy: postedBy,
            lines: lines,
            ct: ct);
    }

    public async Task<JournalEntryDto?> ReverseSupplierBillAsync(long billId, string reason, string? reversedBy = null, CancellationToken ct = default)
    {
        var origKey = $"SupplierBill:{billId}:SupplierBillPosted";
        var orig = await _db.JournalEntries.FirstOrDefaultAsync(j => j.PostingKey == origKey, ct);
        if (orig == null || orig.Status == "Reversed") return null;

        return await ReverseJournalEntryAsync(orig.Id, reason, reversedBy, ct);
    }

    public async Task<JournalEntryDto?> PostSupplierPaymentAsync(long paymentId, string? postedBy = null, CancellationToken ct = default)
    {
        var pay = await _db.SupplierPayments
            .AsNoTracking()
            .Include(p => p.Supplier)
            .Include(p => p.SupplierBill)
                .ThenInclude(b => b!.Items)
            .FirstOrDefaultAsync(p => p.Id == paymentId, ct);
        if (pay == null || pay.Amount <= 0m || pay.Status == "Reversed") return null;

        var postingKey = $"SupplierPayment:{pay.Id}:SupplierPaymentPosted";
        if (await _db.JournalEntries.AnyAsync(j => j.PostingKey == postingKey, ct))
            return null;

        var ap = await RequireAccountByCodeAsync("2000", ct);
        var isCash = (pay.PaymentMethod ?? string.Empty).StartsWith("Cash", StringComparison.OrdinalIgnoreCase);
        var cashOrBank = await RequireAccountByCodeAsync(isCash ? "1000" : "1010", ct);
        var supName = pay.Supplier?.SupplierName ?? $"Supplier #{pay.SupplierId}";
        var amt = Math.Round(pay.Amount, 2);

        var liabilityWeights = pay.SupplierBill?.Items.Count > 0
            ? pay.SupplierBill.Items
                .GroupBy(i => i.AccountId ?? ap.Id)
                .ToDictionary(g => g.Key, g => Math.Round(g.Sum(i => i.Amount), 2))
            : new Dictionary<long, decimal> { [ap.Id] = pay.SupplierBill?.TotalAmount ?? amt };
        var weightedTotal = liabilityWeights.Values.Sum();
        if (weightedTotal <= 0m)
        {
            liabilityWeights = new Dictionary<long, decimal> { [ap.Id] = amt };
            weightedTotal = amt;
        }

        var liabilityAccounts = await _db.ChartOfAccounts
            .AsNoTracking()
            .Where(a => liabilityWeights.Keys.Contains(a.Id))
            .ToDictionaryAsync(a => a.Id, ct);
        var orderedLiabilities = liabilityWeights
            .OrderBy(x => liabilityAccounts.GetValueOrDefault(x.Key)?.Code ?? ap.Code)
            .ToList();
        var paymentLines = new List<JournalLine>();
        var allocated = 0m;
        for (var index = 0; index < orderedLiabilities.Count; index++)
        {
            var liability = orderedLiabilities[index];
            var portion = index == orderedLiabilities.Count - 1
                ? Math.Round(amt - allocated, 2)
                : Math.Round(amt * liability.Value / weightedTotal, 2);
            if (portion <= 0m) continue;

            var account = liabilityAccounts.GetValueOrDefault(liability.Key) ?? ap;
            paymentLines.Add(new JournalLine
            {
                AccountId = account.Id,
                Description = $"{account.Name} settled — {supName} ({pay.PaymentNumber})",
                Debit = portion,
                Credit = 0m,
                LineOrder = paymentLines.Count + 1
            });
            allocated += portion;
        }
        paymentLines.Add(new JournalLine
        {
            AccountId = cashOrBank.Id,
            Description = $"{pay.PaymentMethod} paid ({pay.PaymentNumber})",
            Debit = 0m,
            Credit = amt,
            LineOrder = paymentLines.Count + 1
        });

        return await PersistAutoEntryAsync(
            sourceModule: "Procurement",
            sourceEntityType: "SupplierPayment",
            sourceEntityId: pay.Id,
            sourceDocRef: pay.PaymentNumber,
            postingEventType: "SupplierPaymentPosted",
            postingKey: postingKey,
            txDate: pay.PaymentDate,
            description: $"Supplier Payment {pay.PaymentNumber} ({pay.PaymentMethod}) — {supName}",
            postedBy: postedBy ?? pay.CreatedBy,
            lines: paymentLines,
            ct: ct);
    }

    public async Task<JournalEntryDto?> ReverseSupplierPaymentAsync(long paymentId, string reason, string? reversedBy = null, CancellationToken ct = default)
    {
        var origKey = $"SupplierPayment:{paymentId}:SupplierPaymentPosted";
        var orig = await _db.JournalEntries.FirstOrDefaultAsync(j => j.PostingKey == origKey, ct);
        if (orig == null || orig.Status == "Reversed") return null;

        return await ReverseJournalEntryAsync(orig.Id, reason, reversedBy, ct);
    }

    // =========================================================================
    // RECONCILIATION & DRY-RUN BACKFILL (READ-ONLY — NO AUTOMATIC BACKFILL)
    // =========================================================================

    public async Task<AccountingReconciliationReportDto> GetReconciliationReportAsync(CancellationToken ct = default)
    {
        var coa = await GetChartOfAccountsAsync(ct);
        var postedCount = await _db.JournalEntries.CountAsync(j => j.Status == "Posted" || j.Status == "Reversed", ct);
        var draftCount = await _db.JournalEntries.CountAsync(j => j.Status == "Draft", ct);
        var totalDr = await _db.JournalLines
            .Where(l => l.JournalEntry != null && (l.JournalEntry.Status == "Posted" || l.JournalEntry.Status == "Reversed"))
            .SumAsync(l => (decimal?)l.Debit, ct) ?? 0m;
        var totalCr = await _db.JournalLines
            .Where(l => l.JournalEntry != null && (l.JournalEntry.Status == "Posted" || l.JournalEntry.Status == "Reversed"))
            .SumAsync(l => (decimal?)l.Credit, ct) ?? 0m;

        var arJournal = coa.FirstOrDefault(a => a.Code == "1100")?.Balance ?? 0m;
        var apJournal = coa.FirstOrDefault(a => a.Code == "2000")?.Balance ?? 0m;
        var rawInvJournal = coa.FirstOrDefault(a => a.Code == "1200")?.Balance ?? 0m;
        var fgInvJournal = coa.FirstOrDefault(a => a.Code == "1210")?.Balance ?? 0m;

        var arSubledger = await _db.Invoices
            .AsNoTracking()
            .SumAsync(i => (decimal?)(i.Balance + (i.PreviousBalance ?? 0m)), ct) ?? 0m;

        var apSubledger = await _db.SupplierBills
            .AsNoTracking()
            .Where(b => b.Status != "Cancelled")
            .SumAsync(b => (decimal?)(b.TotalAmount - b.PaidAmount), ct) ?? 0m;

        arSubledger = Math.Round(arSubledger, 2);
        apSubledger = Math.Round(apSubledger, 2);

        var arDiff = Math.Round(arJournal - arSubledger, 2);
        var apDiff = Math.Round(apJournal - apSubledger, 2);

        return new AccountingReconciliationReportDto
        {
            GeneratedAt = DateTime.UtcNow,
            PostedJournalCount = postedCount,
            DraftJournalCount = draftCount,
            TotalPostedDebits = Math.Round(totalDr, 2),
            TotalPostedCredits = Math.Round(totalCr, 2),
            IsTrialBalanceBalanced = Math.Round(totalDr, 2) == Math.Round(totalCr, 2),
            Subledgers = new List<SubledgerReconciliationItemDto>
            {
                new()
                {
                    ControlAccountCode = "1100",
                    ControlAccountName = "Accounts Receivable",
                    JournalDerivedBalance = arJournal,
                    SubledgerBalance = arSubledger,
                    Difference = arDiff,
                    Status = arDiff == 0m ? "Reconciled" : "Discrepancy",
                    Notes = arDiff == 0m
                        ? "AR Control matches live customer invoice balances."
                        : "Difference reflects unposted historical invoices/receipts prior to GL activation (review Dry-Run Backfill before posting)."
                },
                new()
                {
                    ControlAccountCode = "2000",
                    ControlAccountName = "Accounts Payable",
                    JournalDerivedBalance = apJournal,
                    SubledgerBalance = apSubledger,
                    Difference = apDiff,
                    Status = apDiff == 0m ? "Reconciled" : "Discrepancy",
                    Notes = apDiff == 0m
                        ? "AP Control matches live active supplier bill balances."
                        : "Difference reflects unposted historical supplier bills/payments prior to GL activation (review Dry-Run Backfill before posting)."
                },
                new()
                {
                    ControlAccountCode = "1200",
                    ControlAccountName = "Inventory — Raw Materials & Consumables",
                    JournalDerivedBalance = rawInvJournal,
                    SubledgerBalance = null,
                    Difference = null,
                    Status = "PendingIntegration",
                    Notes = "Inventory stock movement & weighted-average valuation backend is not yet implemented."
                },
                new()
                {
                    ControlAccountCode = "1210",
                    ControlAccountName = "Inventory — Finished Goods",
                    JournalDerivedBalance = fgInvJournal,
                    SubledgerBalance = null,
                    Difference = null,
                    Status = "PendingIntegration",
                    Notes = "Finished goods inventory & WIP valuation backend is not yet implemented."
                }
            },
            ControlGaps = new List<string>
            {
                "Financial Period Locking / Year-End Close is not yet implemented (no closed-period posting lock).",
                "Inventory Stock Movements & Weighted-Average Costing backend module is not yet implemented.",
                "Payroll Runs & EOBI/Income Tax Withholding backend module is not yet implemented.",
                "Multi-bank GL account mapping (Bank Islami vs HBL separate GL sub-accounts) currently routes bank receipts/payments to 1010 Bank Account pending sub-account approval.",
                "Unallocated Customer Advance Liability account (separate from 1100 AR) requires approval if pre-invoice customer deposits are collected."
            }
        };
    }

    public async Task<BackfillDryRunReportDto> GetBackfillDryRunAsync(CancellationToken ct = default)
    {
        var postedKeys = new HashSet<string>(
            await _db.JournalEntries
                .AsNoTracking()
                .Where(j => j.PostingKey != null)
                .Select(j => j.PostingKey!)
                .ToListAsync(ct),
            StringComparer.OrdinalIgnoreCase);

        var items = new List<BackfillDryRunItemDto>();

        var invoices = await _db.Invoices.AsNoTracking().OrderBy(i => i.InvoiceDate).ToListAsync(ct);
        foreach (var inv in invoices)
        {
            if (inv.Total <= 0m) continue;
            var key = $"Invoice:{inv.Id}:InvoiceFinalized";
            var already = postedKeys.Contains(key);
            items.Add(new BackfillDryRunItemDto
            {
                SourceModule = "Sales",
                SourceEntityType = "Invoice",
                SourceEntityId = inv.Id,
                SourceDocumentReference = inv.InvoiceNumber,
                TransactionDate = inv.InvoiceDate,
                PostingEventType = "InvoiceFinalized",
                DebitAccount = "1100 — Accounts Receivable",
                CreditAccount = "4000 — Sales Revenue — Printing Services",
                Amount = inv.Total,
                AlreadyPosted = already,
                Eligibility = already ? "Already Posted" : "Eligible (Awaiting Approval)"
            });
        }

        var receipts = await _db.CustomerReceipts.AsNoTracking().Where(r => r.Status != "Reversed").OrderBy(r => r.ReceiptDate).ToListAsync(ct);
        foreach (var r in receipts)
        {
            if (r.Amount <= 0m) continue;
            var key = $"CustomerReceipt:{r.Id}:ReceiptPosted";
            var already = postedKeys.Contains(key);
            var isCash = (r.PaymentMethod ?? string.Empty).StartsWith("Cash", StringComparison.OrdinalIgnoreCase);
            items.Add(new BackfillDryRunItemDto
            {
                SourceModule = "Receipts",
                SourceEntityType = "CustomerReceipt",
                SourceEntityId = r.Id,
                SourceDocumentReference = r.ReceiptNumber,
                TransactionDate = r.ReceiptDate,
                PostingEventType = "ReceiptPosted",
                DebitAccount = isCash ? "1000 — Cash in Hand" : "1010 — Bank Account",
                CreditAccount = "1100 — Accounts Receivable",
                Amount = r.Amount,
                AlreadyPosted = already,
                Eligibility = already ? "Already Posted" : "Eligible (Awaiting Approval)"
            });
        }

        var bills = await _db.SupplierBills.AsNoTracking().Where(b => b.Status != "Cancelled").OrderBy(b => b.BillDate).ToListAsync(ct);
        foreach (var b in bills)
        {
            if (b.TotalAmount <= 0m) continue;
            var key = $"SupplierBill:{b.Id}:SupplierBillPosted";
            var already = postedKeys.Contains(key);
            items.Add(new BackfillDryRunItemDto
            {
                SourceModule = "Procurement",
                SourceEntityType = "SupplierBill",
                SourceEntityId = b.Id,
                SourceDocumentReference = b.InternalBillNumber,
                TransactionDate = b.BillDate,
                PostingEventType = "SupplierBillPosted",
                DebitAccount = "5000 — Cost of Goods Sold — Materials Used",
                CreditAccount = "2000 — Accounts Payable",
                Amount = b.TotalAmount,
                AlreadyPosted = already,
                Eligibility = already ? "Already Posted" : "Eligible (Awaiting Approval)"
            });
        }

        var payments = await _db.SupplierPayments.AsNoTracking().Where(p => p.Status != "Reversed").OrderBy(p => p.PaymentDate).ToListAsync(ct);
        foreach (var p in payments)
        {
            if (p.Amount <= 0m) continue;
            var key = $"SupplierPayment:{p.Id}:SupplierPaymentPosted";
            var already = postedKeys.Contains(key);
            var isCash = (p.PaymentMethod ?? string.Empty).StartsWith("Cash", StringComparison.OrdinalIgnoreCase);
            items.Add(new BackfillDryRunItemDto
            {
                SourceModule = "Procurement",
                SourceEntityType = "SupplierPayment",
                SourceEntityId = p.Id,
                SourceDocumentReference = p.PaymentNumber,
                TransactionDate = p.PaymentDate,
                PostingEventType = "SupplierPaymentPosted",
                DebitAccount = "2000 — Accounts Payable",
                CreditAccount = isCash ? "1000 — Cash in Hand" : "1010 — Bank Account",
                Amount = p.Amount,
                AlreadyPosted = already,
                Eligibility = already ? "Already Posted" : "Eligible (Awaiting Approval)"
            });
        }

        var unposted = items.Where(i => !i.AlreadyPosted).ToList();
        return new BackfillDryRunReportDto
        {
            GeneratedAt = DateTime.UtcNow,
            EligibleUnpostedCount = unposted.Count,
            AlreadyPostedCount = items.Count - unposted.Count,
            TotalProposedDebitCredit = Math.Round(unposted.Sum(i => i.Amount), 2),
            Items = items
        };
    }

    // =========================================================================
    // HELPERS
    // =========================================================================

    private static decimal ComputeSignedNormalBalance(string normalBalance, decimal debit, decimal credit)
    {
        return normalBalance.Equals("Credit", StringComparison.OrdinalIgnoreCase)
            ? (credit - debit)
            : (debit - credit);
    }

    private async Task<ChartOfAccount> RequireAccountByCodeAsync(string code, CancellationToken ct)
    {
        var acc = await _db.ChartOfAccounts.FirstOrDefaultAsync(a => a.Code == code && a.IsActive, ct);
        if (acc == null)
            throw new InvalidOperationException($"Accounting posting cannot continue because the required account mapping ({code}) is missing.");
        return acc;
    }

    private async Task<string> GenerateNextJournalReferenceAsync(CancellationToken ct)
    {
        var year = DateTime.UtcNow.Year;
        var prefix = $"JV-{year}-";
        var count = await _db.JournalEntries.IgnoreQueryFilters().CountAsync(j => j.JournalReference.StartsWith(prefix), ct);
        var candidate = $"{prefix}{(count + 1):D4}";
        while (await _db.JournalEntries.IgnoreQueryFilters().AnyAsync(j => j.JournalReference == candidate, ct))
        {
            count++;
            candidate = $"{prefix}{(count + 1):D4}";
        }
        return candidate;
    }

    private async Task<JournalEntryDto> PersistAutoEntryAsync(
        string sourceModule,
        string sourceEntityType,
        long sourceEntityId,
        string sourceDocRef,
        string postingEventType,
        string postingKey,
        DateTime txDate,
        string description,
        string? postedBy,
        List<JournalLine> lines,
        CancellationToken ct)
    {
        var totalDr = Math.Round(lines.Sum(l => l.Debit), 2);
        var totalCr = Math.Round(lines.Sum(l => l.Credit), 2);
        if (totalDr <= 0m || totalDr != totalCr)
            throw new InvalidOperationException("Accounting posting failed: total debit and credit do not match.");

        var now = DateTime.UtcNow;
        var txUtc = txDate.Kind == DateTimeKind.Utc ? txDate : DateTime.SpecifyKind(txDate, DateTimeKind.Utc);

        var entry = new JournalEntry
        {
            JournalReference = await GenerateNextJournalReferenceAsync(ct),
            PostingDate = now,
            TransactionDate = txUtc,
            Description = description,
            Status = "Posted",
            SourceModule = sourceModule,
            SourceEntityType = sourceEntityType,
            SourceEntityId = sourceEntityId,
            SourceDocumentReference = sourceDocRef,
            PostingEventType = postingEventType,
            PostingKey = postingKey,
            TotalDebit = totalDr,
            TotalCredit = totalCr,
            CreatedBy = postedBy ?? "System",
            CreatedAt = now,
            PostedBy = postedBy ?? "System",
            PostedAt = now,
            Lines = lines
        };

        await _db.JournalEntries.AddAsync(entry, ct);
        await _db.SaveChangesAsync(ct);

        return (await GetJournalEntryByIdAsync(entry.Id, ct))!;
    }

    private static JournalEntryDto MapJournalToDto(JournalEntry j) => new()
    {
        Id = j.Id,
        JournalReference = j.JournalReference,
        PostingDate = j.PostingDate,
        TransactionDate = j.TransactionDate,
        Description = j.Description,
        Status = j.Status,
        SourceModule = j.SourceModule,
        SourceEntityType = j.SourceEntityType,
        SourceEntityId = j.SourceEntityId,
        SourceDocumentReference = j.SourceDocumentReference,
        PostingEventType = j.PostingEventType,
        ReversedEntryId = j.ReversedEntryId,
        ReversalReason = j.ReversalReason,
        TotalDebit = j.TotalDebit,
        TotalCredit = j.TotalCredit,
        CreatedBy = j.CreatedBy,
        CreatedAt = j.CreatedAt,
        PostedBy = j.PostedBy,
        PostedAt = j.PostedAt,
        Lines = j.Lines
            .OrderBy(l => l.LineOrder)
            .Select(l => new JournalLineDto
            {
                Id = l.Id,
                AccountId = l.AccountId,
                AccountCode = l.Account?.Code ?? string.Empty,
                AccountName = l.Account?.Name ?? string.Empty,
                Category = l.Account?.Category ?? string.Empty,
                Description = l.Description,
                Debit = l.Debit,
                Credit = l.Credit
            })
            .ToList()
    };
}
