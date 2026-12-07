using System.ComponentModel.DataAnnotations;

namespace ZerpPixelsCRM.Api.DTOs;

public class ReceiptAllocationRequestDto
{
    [Required]
    public long InvoiceId { get; set; }

    [Range(0.01, double.MaxValue, ErrorMessage = "Allocated amount must be greater than zero.")]
    public decimal AllocatedAmount { get; set; }

    [Range(0, double.MaxValue, ErrorMessage = "Income Tax amount cannot be negative.")]
    public decimal IncomeTaxAmount { get; set; }

    [Range(0, double.MaxValue, ErrorMessage = "Sales Tax amount cannot be negative.")]
    public decimal SalesTaxAmount { get; set; }
}

public class CreateReceiptRequestDto
{
    [Required]
    public long CustomerId { get; set; }

    [Required]
    public DateTime ReceiptDate { get; set; } = DateTime.UtcNow;

    [Required]
    [MaxLength(30)]
    public string PaymentMethod { get; set; } = "Cash";

    [Required]
    public long? ReceivingAccountId { get; set; }

    [MaxLength(150)]
    public string? PaymentReference { get; set; }

    [Range(0.01, double.MaxValue, ErrorMessage = "Receipt amount must be greater than zero.")]
    public decimal Amount { get; set; }

    [MaxLength(1000)]
    public string? Remarks { get; set; }

    [MaxLength(100)]
    public string? IdempotencyKey { get; set; }

    [Required]
    [MinLength(1, ErrorMessage = "At least one invoice allocation is required.")]
    public List<ReceiptAllocationRequestDto> Allocations { get; set; } = new();
}

public class ReverseReceiptRequestDto
{
    [Required]
    [MinLength(3, ErrorMessage = "Reversal reason must be at least 3 characters.")]
    [MaxLength(500)]
    public string ReversalReason { get; set; } = string.Empty;
}

public class OutstandingInvoiceDto
{
    public long InvoiceId { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public DateTime InvoiceDate { get; set; }
    public DateTime? DueDate { get; set; }
    public decimal InvoiceAmount { get; set; }
    public decimal PreviouslyReceived { get; set; }
    public decimal OutstandingBalance { get; set; }
}

public class ReceiptListDto
{
    public long Id { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public DateTime ReceiptDate { get; set; }
    public long CustomerId { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public int InvoiceCount { get; set; }
    public string? RelatedInvoiceNumber { get; set; }
    public string PaymentMethod { get; set; } = string.Empty;
    public string ReceivingAccountLabel { get; set; } = "Accounting Integration Pending";
    public string? PaymentReference { get; set; }
    public decimal Amount { get; set; }
    public string Status { get; set; } = "Recorded";
}

public class FinanceReceiptsListResponse
{
    public bool SchemaReady { get; set; } = true;
    public string? SchemaNote { get; set; }
    public List<ReceiptListDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
}

public class ReceiptSummaryDto
{
    public bool SchemaReady { get; set; } = true;
    public string PeriodLabel { get; set; } = string.Empty;
    public FinanceMetricDto TotalReceipts { get; set; } = new();
    public FinanceMetricDto CashReceipts { get; set; } = new();
    public FinanceMetricDto BankReceipts { get; set; } = new();
    public int ReceiptsCount { get; set; }
    public FinanceMetricDto TotalOutstandingReceivables { get; set; } = new();
}

public class ReceiptAllocationDetailDto
{
    public long InvoiceId { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public DateTime InvoiceDate { get; set; }
    public decimal InvoiceAmount { get; set; }
    public decimal OutstandingBefore { get; set; }
    public decimal AllocatedAmount { get; set; }
    public decimal IncomeTaxAmount { get; set; }
    public decimal SalesTaxAmount { get; set; }
    public decimal OutstandingAfter { get; set; }
    public string CurrentInvoiceStatus { get; set; } = string.Empty;
}

public class ReceiptDetailDto
{
    public long Id { get; set; }
    public string ReceiptNumber { get; set; } = string.Empty;
    public DateTime ReceiptDate { get; set; }
    public long CustomerId { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public string? CustomerPhone { get; set; }
    public string? CustomerEmail { get; set; }
    public string? CustomerAddress { get; set; }
    public decimal Amount { get; set; }
    public string PaymentMethod { get; set; } = string.Empty;
    public string ReceivingAccountLabel { get; set; } = "Accounting Integration Pending";
    public string? PaymentReference { get; set; }
    public string? Remarks { get; set; }
    public string Status { get; set; } = "Recorded";
    public string AccountingIntegrationStatus { get; set; } = "Pending";
    public string? JournalReference { get; set; }
    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }

    public string? ReversalReference { get; set; }
    public DateTime? ReversalDate { get; set; }
    public string? ReversalReason { get; set; }
    public string? ReversedBy { get; set; }

    public List<ReceiptAllocationDetailDto> Allocations { get; set; } = new();
}
