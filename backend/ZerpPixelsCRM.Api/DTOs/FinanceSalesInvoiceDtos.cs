namespace ZerpPixelsCRM.Api.DTOs;

public class FinanceSalesInvoiceSummaryDto
{
    public FinanceMetricDto TotalInvoicedAmount { get; set; } = new();
    public FinanceMetricDto TotalReceivedAmount { get; set; } = new();
    public FinanceMetricDto TotalOutstandingBalance { get; set; } = new();
    public FinanceMetricDto TotalOverdueAmount { get; set; } = new();
    public int TotalCount { get; set; }
}

public class FinanceSalesInvoiceListItemDto
{
    public long Id { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public DateTime InvoiceDate { get; set; }
    public DateTime? DueDate { get; set; }
    public long CustomerId { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public string? CompanyName { get; set; }
    public decimal InvoiceAmount { get; set; }
    public decimal ReceivedAmount { get; set; }
    public decimal OutstandingBalance { get; set; }
    public string DocumentStatus { get; set; } = "Operational";
    public string PaymentStatus { get; set; } = "Unpaid";
}

public class FinanceSalesInvoiceListResponse
{
    public List<FinanceSalesInvoiceListItemDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
    public string LifecycleNote { get; set; } =
        "Invoices currently share the operational ERP lifecycle. Draft/Posted/Void document states and Due Dates require schema approval.";
}

public class FinanceSalesInvoiceDetailDto
{
    public long Id { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public DateTime InvoiceDate { get; set; }
    public DateTime? DueDate { get; set; }
    public string? NtnNumber { get; set; }
    public string? ClientPoNumber { get; set; }

    public long CustomerId { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public string? CompanyName { get; set; }
    public string ContactNumber { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? BillingAddress { get; set; }

    public decimal Subtotal { get; set; }
    public string AdjustmentType { get; set; } = "advance";
    public decimal? AdjustmentRate { get; set; }
    public decimal AdjustmentAmount { get; set; }
    public decimal InvoiceAmount { get; set; }
    public decimal ReceivedAmount { get; set; }
    public decimal OutstandingBalance { get; set; }
    public decimal? PreviousBalance { get; set; }
    public string? Notes { get; set; }

    public string DocumentStatus { get; set; } = "Operational";
    public string PaymentStatus { get; set; } = "Unpaid";

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public string AccountingStatus { get; set; } = "Accounting Integration Pending";
    public string InventoryStatus { get; set; } = "Inventory Integration Pending";
    public string AttachmentsStatus { get; set; } = "Attachments Integration Pending";
    public string VoidControlStatus { get; set; } = "Controlled Void Integration Pending (Approvals module required)";

    public List<InvoiceItemDto> Items { get; set; } = new();
}
