using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Services;

public class CustomerReceiptService : ICustomerReceiptService
{
    private readonly ICustomerReceiptRepository _receiptRepo;
    private readonly IFinanceCustomerService _customerService;
    private readonly IAccountingPostingService? _accountingService;

    public CustomerReceiptService(
        ICustomerReceiptRepository receiptRepo,
        IFinanceCustomerService customerService,
        IAccountingPostingService? accountingService = null)
    {
        _receiptRepo = receiptRepo;
        _customerService = customerService;
        _accountingService = accountingService;
    }

    public async Task<FinanceReceiptsListResponse> GetReceiptsAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? status,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        if (fromDate.HasValue && toDate.HasValue && fromDate.Value > toDate.Value)
            throw new ArgumentException("From Date cannot be later than To Date.");

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        if (!await _receiptRepo.IsSchemaReadyAsync(ct))
        {
            return new FinanceReceiptsListResponse
            {
                SchemaReady = false,
                SchemaNote = null,
                Page = page,
                PageSize = pageSize,
                TotalCount = 0,
                TotalPages = 0
            };
        }

        var (items, totalCount) = await _receiptRepo.GetReceiptsAsync(
            search, customerId, fromDate, toDate, status, page, pageSize, ct);

        var accountNames = _accountingService == null
            ? new Dictionary<long, string>()
            : (await _accountingService.GetChartOfAccountsAsync(ct))
                .ToDictionary(account => account.Id, account => account.Name);

        var dtos = items.Select(r => new ReceiptListDto
        {
            Id = r.Id,
            ReceiptNumber = r.ReceiptNumber,
            ReceiptDate = r.ReceiptDate,
            CustomerId = r.CustomerId,
            CustomerName = r.Customer?.CompanyName ?? string.Empty,
            InvoiceCount = r.Allocations.Count,
            RelatedInvoiceNumber = r.Allocations.Count == 1 ? r.Allocations.First().Invoice?.InvoiceNumber : null,
            PaymentMethod = r.PaymentMethod,
            ReceivingAccountLabel = r.ReceivingAccountId.HasValue
                ? accountNames.GetValueOrDefault(r.ReceivingAccountId.Value, r.PaymentMethod)
                : r.PaymentMethod,
            PaymentReference = r.PaymentReference,
            Amount = r.Amount,
            Status = r.Status
        }).ToList();

        return new FinanceReceiptsListResponse
        {
            SchemaReady = true,
            Items = dtos,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount,
            TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        };
    }

    public async Task<ReceiptSummaryDto> GetSummaryAsync(
        string? search,
        long? customerId,
        DateOnly? fromDate,
        DateOnly? toDate,
        string? status,
        CancellationToken ct = default)
    {
        if (fromDate.HasValue && toDate.HasValue && fromDate.Value > toDate.Value)
            throw new ArgumentException("From Date cannot be later than To Date.");

        var periodLabel = BuildPeriodLabel(fromDate, toDate);
        decimal totalReceivables;
        if (customerId.HasValue && customerId.Value > 0)
        {
            var customer = await _customerService.GetProfileAsync(customerId.Value, ct);
            totalReceivables = customer?.OutstandingBalance.Value ?? 0m;
        }
        else
        {
            totalReceivables = await _customerService.GetTotalReceivablesAsync(ct);
        }

        if (!await _receiptRepo.IsSchemaReadyAsync(ct))
        {
            return new ReceiptSummaryDto
            {
                SchemaReady = false,
                PeriodLabel = periodLabel,
                TotalReceipts = new FinanceMetricDto { Status = FinanceMetricStatus.IntegrationPending, Message = "Receipts migration pending." },
                CashReceipts = new FinanceMetricDto { Status = FinanceMetricStatus.IntegrationPending, Message = "Receipts migration pending." },
                BankReceipts = new FinanceMetricDto { Status = FinanceMetricStatus.IntegrationPending, Message = "Receipts migration pending." },
                ReceiptsCount = 0,
                TotalOutstandingReceivables = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = totalReceivables }
            };
        }

        var (total, cash, bank, count) = await _receiptRepo.GetStatsAsync(
            search, customerId, fromDate, toDate, status, ct);

        return new ReceiptSummaryDto
        {
            SchemaReady = true,
            PeriodLabel = periodLabel,
            TotalReceipts = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = total },
            CashReceipts = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = cash },
            BankReceipts = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = bank },
            ReceiptsCount = count,
            TotalOutstandingReceivables = new FinanceMetricDto { Status = FinanceMetricStatus.Available, Value = totalReceivables }
        };
    }

    private static string BuildPeriodLabel(DateOnly? fromDate, DateOnly? toDate)
    {
        if (fromDate.HasValue && toDate.HasValue)
            return $"{fromDate.Value:dd MMM yyyy} - {toDate.Value:dd MMM yyyy}";
        if (fromDate.HasValue)
            return $"From {fromDate.Value:dd MMM yyyy}";
        if (toDate.HasValue)
            return $"Up to {toDate.Value:dd MMM yyyy}";
        return "All Time";
    }

    public async Task<List<OutstandingInvoiceDto>> GetOutstandingInvoicesAsync(long customerId, CancellationToken ct = default)
    {
        if (customerId <= 0)
            throw new ArgumentException("Customer ID must be a positive number.");

        if (!await _receiptRepo.IsSchemaReadyAsync(ct))
            return new List<OutstandingInvoiceDto>();

        return await _receiptRepo.GetOutstandingInvoicesAsync(customerId, ct);
    }

    public async Task<ReceiptDetailDto?> GetReceiptByIdAsync(long id, CancellationToken ct = default)
    {
        if (id <= 0) return null;
        if (!await _receiptRepo.IsSchemaReadyAsync(ct)) return null;

        var receipt = await _receiptRepo.GetByIdWithDetailsAsync(id, ct);
        if (receipt == null) return null;

        return MapToDetailDto(receipt, await ResolveReceivingAccountLabelAsync(receipt, ct));
    }

    public async Task<ReceiptDetailDto> CreateReceiptAsync(
        CreateReceiptRequestDto request,
        string? createdBy,
        CancellationToken ct = default)
    {
        if (!await _receiptRepo.IsSchemaReadyAsync(ct))
            throw new InvalidOperationException("Customer Receipts database tables are not yet applied. Please apply the approved receipts migration first.");

        if (request.CustomerId <= 0)
            throw new ArgumentException("Valid customer is required.");

        if (request.Amount <= 0)
            throw new ArgumentException("Receipt amount must be greater than zero.");

        if (!request.ReceivingAccountId.HasValue || request.ReceivingAccountId.Value <= 0)
            throw new ArgumentException("A receiving account is required.");

        if (_accountingService == null)
            throw new InvalidOperationException("Chart of Accounts integration is unavailable.");

        var receivingAccount = await _accountingService.GetChartOfAccountByIdAsync(request.ReceivingAccountId.Value, ct)
            ?? throw new ArgumentException("The selected receiving account does not exist.");
        if (!receivingAccount.IsActive || !receivingAccount.Category.Equals("ASSETS", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("The receiving account must be an active Asset account.");

        request.PaymentMethod = receivingAccount.Name.Length <= 30
            ? receivingAccount.Name
            : receivingAccount.Code;

        if (request.Allocations == null || request.Allocations.Count == 0)
            throw new ArgumentException("At least one invoice allocation is required.");

        if (request.Allocations.Any(a => a.AllocatedAmount <= 0))
            throw new ArgumentException("All allocated amounts must be greater than zero.");

        if (request.Allocations.Any(a => a.IncomeTaxAmount < 0 || a.SalesTaxAmount < 0))
            throw new ArgumentException("Income Tax and Sales Tax amounts cannot be negative.");

        if (request.Allocations.Any(a => a.IncomeTaxAmount + a.SalesTaxAmount > a.AllocatedAmount))
            throw new ArgumentException("Income Tax and Sales Tax cannot exceed the allocated invoice amount.");

        if (request.Allocations.Select(a => a.InvoiceId).Distinct().Count() != request.Allocations.Count)
            throw new ArgumentException("Duplicate invoice allocation rows are not allowed.");

        var totalAllocated = Math.Round(request.Allocations.Sum(a => a.AllocatedAmount), 2);
        var receiptAmount = Math.Round(request.Amount, 2);
        if (totalAllocated != receiptAmount)
            throw new ArgumentException("Total allocated amount must equal the receipt amount.");

        var created = await _receiptRepo.CreateReceiptAtomicAsync(request, createdBy, ct);
        if (_accountingService != null)
        {
            await _accountingService.PostCustomerReceiptAsync(created.Id, createdBy, ct);
            created.AccountingIntegrationStatus = "Posted";
        }
        return MapToDetailDto(created, receivingAccount.Name);
    }

    public async Task<ReceiptDetailDto?> ReverseReceiptAsync(
        long id,
        ReverseReceiptRequestDto request,
        string? reversedBy,
        CancellationToken ct = default)
    {
        if (id <= 0) throw new ArgumentException("Invalid receipt ID.");
        if (!await _receiptRepo.IsSchemaReadyAsync(ct))
            throw new InvalidOperationException("Customer Receipts database tables are not yet applied.");

        if (string.IsNullOrWhiteSpace(request.ReversalReason) || request.ReversalReason.Trim().Length < 3)
            throw new ArgumentException("Reversal reason is required (minimum 3 characters).");

        var reversed = await _receiptRepo.ReverseReceiptAtomicAsync(id, request.ReversalReason, reversedBy, ct);
        if (reversed != null && _accountingService != null)
        {
            await _accountingService.ReverseCustomerReceiptAsync(reversed.Id, request.ReversalReason, reversedBy, ct);
            reversed.AccountingIntegrationStatus = "Reversed";
        }
        return reversed == null
            ? null
            : MapToDetailDto(reversed, await ResolveReceivingAccountLabelAsync(reversed, ct));
    }

    public async Task<bool> DeleteReversedReceiptAsync(long id, string? deletedBy = null, CancellationToken ct = default)
    {
        if (id <= 0) throw new ArgumentException("Invalid receipt ID.");
        if (!await _receiptRepo.IsSchemaReadyAsync(ct))
            throw new InvalidOperationException("Customer Receipts database tables are not yet applied.");
        return await _receiptRepo.DeleteReversedReceiptAsync(id, deletedBy, ct);
    }

    private static ReceiptDetailDto MapToDetailDto(CustomerReceipt r, string? receivingAccountLabel = null)
    {
        return new ReceiptDetailDto
        {
            Id = r.Id,
            ReceiptNumber = r.ReceiptNumber,
            ReceiptDate = r.ReceiptDate,
            CustomerId = r.CustomerId,
            CustomerName = r.Customer?.CompanyName ?? string.Empty,
            CustomerPhone = r.Customer?.Phone,
            CustomerEmail = r.Customer?.Email,
            CustomerAddress = r.Customer?.Address,
            Amount = r.Amount,
            PaymentMethod = r.PaymentMethod,
            ReceivingAccountLabel = receivingAccountLabel ?? r.PaymentMethod,
            PaymentReference = r.PaymentReference,
            Remarks = r.Remarks,
            Status = r.Status,
            AccountingIntegrationStatus = r.AccountingIntegrationStatus,
            JournalReference = null,
            CreatedBy = r.CreatedBy,
            CreatedAt = r.CreatedAt,
            ReversalReference = r.Reversal?.ReversalReference,
            ReversalDate = r.Reversal?.ReversalDate,
            ReversalReason = r.Reversal?.ReversalReason,
            ReversedBy = r.Reversal?.ReversedBy,
            Allocations = r.Allocations
                .OrderBy(a => a.Id)
                .Select(a =>
                {
                    var inv = a.Invoice;
                    var isAdv = inv != null && (string.IsNullOrWhiteSpace(inv.AdjustmentType) || inv.AdjustmentType.Equals("advance", StringComparison.OrdinalIgnoreCase));
                    var invAdv = isAdv ? inv!.Advance : 0m;
                    var invAmount = inv != null ? Math.Round(inv.Balance + (inv.PreviousBalance ?? 0m) + invAdv, 2) : 0m;
                    var status = a.OutstandingAfter <= 0 ? "Paid" : "Partially Paid";

                    return new ReceiptAllocationDetailDto
                    {
                        InvoiceId = a.InvoiceId,
                        InvoiceNumber = inv?.InvoiceNumber ?? $"INV-{a.InvoiceId}",
                        InvoiceDate = inv?.InvoiceDate ?? r.ReceiptDate,
                        InvoiceAmount = invAmount,
                        OutstandingBefore = a.OutstandingBefore,
                        AllocatedAmount = a.AllocatedAmount,
                        IncomeTaxAmount = a.IncomeTaxAmount,
                        SalesTaxAmount = a.SalesTaxAmount,
                        OutstandingAfter = a.OutstandingAfter,
                        CurrentInvoiceStatus = status
                    };
                })
                .ToList()
        };
    }

    private async Task<string> ResolveReceivingAccountLabelAsync(CustomerReceipt receipt, CancellationToken ct)
    {
        if (!receipt.ReceivingAccountId.HasValue || _accountingService == null)
            return receipt.PaymentMethod;

        var account = await _accountingService.GetChartOfAccountByIdAsync(receipt.ReceivingAccountId.Value, ct);
        return account?.Name ?? receipt.PaymentMethod;
    }
}
