namespace ZerpPixelsCRM.Api.DTOs;

public class FinancePurchaseBillSummaryDto
{
    public FinanceMetricDto TotalPurchaseBillsAmount { get; set; } = new();
    public FinanceMetricDto TotalPaidAmount { get; set; } = new();
    public FinanceMetricDto OutstandingPayables { get; set; } = new();
    public FinanceMetricDto OverdueAmount { get; set; } = new();
    public int TotalBillCount { get; set; }
    public int UnpaidBillCount { get; set; }
    public int PartiallyPaidBillCount { get; set; }
    public int PaidBillCount { get; set; }
    public string ScopeNote { get; set; } = string.Empty;
}

public class FinancePurchaseBillListItemDto
{
    public long Id { get; set; }
    public string InternalBillNumber { get; set; } = string.Empty;
    public string SupplierInvoiceNumber { get; set; } = string.Empty;
    public long SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public DateTime BillDate { get; set; }
    public DateTime DueDate { get; set; }
    public string Classification { get; set; } = "Operational (Pending)";
    public long? PurchaseOrderId { get; set; }
    public string? PurchaseOrderNumber { get; set; }
    public string? ProductionJobNumber { get; set; }
    public string? PrintingOrderNumber { get; set; }
    public decimal BillAmount { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal OutstandingBalance { get; set; }
    public string DocumentStatus { get; set; } = "Active"; // Active | Overdue | Cancelled
    public string PaymentStatus { get; set; } = "Unpaid";  // Unpaid | Partially Paid | Paid | Cancelled
}

public class FinancePurchaseBillListResponse
{
    public List<FinancePurchaseBillListItemDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
}

public class PurchaseBillPaymentItemDto
{
    public long Id { get; set; }
    public string PaymentNumber { get; set; } = string.Empty;
    public DateTime PaymentDate { get; set; }
    public string PaymentMethod { get; set; } = string.Empty;
    public string? TransactionReference { get; set; }
    public decimal Amount { get; set; }
    public string Status { get; set; } = string.Empty;
}

public class FinancePurchaseBillDetailDto
{
    public long Id { get; set; }
    public string InternalBillNumber { get; set; } = string.Empty;
    public string SupplierInvoiceNumber { get; set; } = string.Empty;
    public DateTime BillDate { get; set; }
    public DateTime DueDate { get; set; }
    public string? Description { get; set; }

    public long SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public string? SupplierContactPerson { get; set; }
    public string? SupplierPhone { get; set; }
    public string? SupplierEmail { get; set; }
    public string? SupplierAddress { get; set; }

    public long? PurchaseOrderId { get; set; }
    public string? PurchaseOrderNumber { get; set; }
    public long? ProductionJobId { get; set; }
    public string? ProductionJobNumber { get; set; }
    public long? PrintingOrderId { get; set; }
    public string? PrintingOrderNumber { get; set; }

    public decimal Subtotal { get; set; }
    public decimal BillAmount { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal OutstandingBalance { get; set; }
    public decimal OverdueAmount { get; set; }

    public string DocumentStatus { get; set; } = "Active";
    public string PaymentStatus { get; set; } = "Unpaid";
    public string Classification { get; set; } = "Operational (Classification Pending)";

    public string AccountingStatus { get; set; } = "Accounting Integration Pending";
    public string InventoryStatus { get; set; } = "Inventory Integration Pending";
    public string AttachmentsStatus { get; set; } = "Attachments Integration Pending";

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? CancelledAt { get; set; }

    public List<SupplierBillItemDto> Items { get; set; } = new();
    public List<PurchaseBillPaymentItemDto> Payments { get; set; } = new();
}
