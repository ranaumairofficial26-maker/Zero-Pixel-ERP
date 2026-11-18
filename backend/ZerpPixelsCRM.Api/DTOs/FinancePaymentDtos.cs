namespace ZerpPixelsCRM.Api.DTOs;

public class FinancePaymentSummaryDto
{
    public FinanceMetricDto TotalSupplierPayments { get; set; } = new();
    public FinanceMetricDto PaidThisMonth { get; set; } = new();
    public decimal GrossPaidThisMonth { get; set; }
    public decimal ReversedThisMonth { get; set; }
    public FinanceMetricDto OutstandingPayables { get; set; } = new();
    public FinanceMetricDto OverduePayables { get; set; } = new();

    public int TotalPaymentTransactions { get; set; }
    public FinanceMetricDto CashPayments { get; set; } = new();
    public int CashPaymentCount { get; set; }
    public FinanceMetricDto BankTransferPayments { get; set; } = new();
    public int BankTransferPaymentCount { get; set; }
    public FinanceMetricDto ChequePayments { get; set; } = new();
    public int ChequePaymentCount { get; set; }

    public int ReversedPaymentTransactions { get; set; }
    public decimal ReversedPaymentsAmount { get; set; }

    public string ScopeNote { get; set; } = string.Empty;
}

public class FinancePaymentListItemDto
{
    public long Id { get; set; }
    public string PaymentNumber { get; set; } = string.Empty;
    public DateTime PaymentDate { get; set; }

    public long SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public string SupplierStatus { get; set; } = "Active";

    public long SupplierBillId { get; set; }
    public string InternalBillNumber { get; set; } = string.Empty;
    public string SupplierInvoiceNumber { get; set; } = string.Empty;
    public string? PurchaseOrderNumber { get; set; }

    public string PaymentMethod { get; set; } = string.Empty;
    public string? PaymentAccountReference { get; set; }
    public string? TransactionReference { get; set; }

    public decimal Amount { get; set; }
    public decimal ReversalAmount { get; set; }
    public decimal NetEffectiveAmount { get; set; }
    public string Status { get; set; } = "Posted"; // Posted | Reversed
    public string? ReversalReason { get; set; }
    public DateTime? ReversedAt { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class FinancePaymentListResponse
{
    public List<FinancePaymentListItemDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
}

public class FinancePaymentDetailDto
{
    public long Id { get; set; }
    public string PaymentNumber { get; set; } = string.Empty;
    public DateTime PaymentDate { get; set; }
    public decimal Amount { get; set; }
    public string AmountInWords { get; set; } = string.Empty;
    public string PaymentMethod { get; set; } = string.Empty;
    public string Status { get; set; } = "Posted";

    public long SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public string? SupplierContactPerson { get; set; }
    public string? SupplierPhone { get; set; }
    public string? SupplierEmail { get; set; }
    public string? SupplierAddress { get; set; }
    public string SupplierStatus { get; set; } = "Active";

    public string? PaymentAccountReference { get; set; }
    public string? TransactionReference { get; set; }
    public string? Notes { get; set; }
    public string CompanyAccountMappingStatus { get; set; } = "Accounting Integration Pending";

    public long SupplierBillId { get; set; }
    public string InternalBillNumber { get; set; } = string.Empty;
    public string SupplierInvoiceNumber { get; set; } = string.Empty;
    public string? PurchaseOrderNumber { get; set; }
    public string? BillDescription { get; set; }
    public DateTime BillDate { get; set; }
    public DateTime DueDate { get; set; }
    public decimal OriginalBillAmount { get; set; }
    public decimal PriorSettledAmount { get; set; }
    public decimal AllocatedPaymentAmount { get; set; }
    public decimal RemainingBalanceAfterPayment { get; set; }
    public decimal CurrentLiveBillBalance { get; set; }
    public string CurrentBillStatus { get; set; } = string.Empty;

    public string AttachmentsStatus { get; set; } = "Attachments Integration Pending";
    public string AccountingStatus { get; set; } = "Accounting Integration Pending";

    public string? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public string? ReversalReason { get; set; }
    public DateTime? ReversedAt { get; set; }
    public string? ReversedBy { get; set; }
    public string? RecordIntegrityHash { get; set; }
    public bool IsIntegrityVerified { get; set; }
}

public class SupplierOutstandingBillDto
{
    public long BillId { get; set; }
    public string InternalBillNumber { get; set; } = string.Empty;
    public string SupplierInvoiceNumber { get; set; } = string.Empty;
    public string? PurchaseOrderNumber { get; set; }
    public DateTime BillDate { get; set; }
    public DateTime DueDate { get; set; }
    public decimal OriginalBillAmount { get; set; }
    public decimal ValidPaidAmount { get; set; }
    public decimal OutstandingBalance { get; set; }
    public string PaymentStatus { get; set; } = "Unpaid";
    public bool IsOverdue { get; set; }
    public int DaysOverdue { get; set; }
}

public class SupplierPaymentFormContextDto
{
    public long SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public string? ContactPerson { get; set; }
    public string? PhoneNumber { get; set; }
    public string SupplierStatus { get; set; } = "Active";
    public string? ReceivingBankName { get; set; }
    public string? ReceivingAccountTitle { get; set; }
    public string? MaskedReceivingAccountNumber { get; set; }
    public decimal TotalOutstandingPayable { get; set; }
    public List<SupplierOutstandingBillDto> OutstandingBills { get; set; } = new();
}
