namespace ZerpPixelsCRM.Api.DTOs;

public class FinanceSupplierSummaryDto
{
    public int TotalSuppliers { get; set; }
    public int ActiveSuppliers { get; set; }
    public FinanceMetricDto TotalPurchaseBillsAmount { get; set; } = new();
    public FinanceMetricDto TotalPaymentsAmount { get; set; } = new();
    public FinanceMetricDto OutstandingPayables { get; set; } = new();
    public FinanceMetricDto OverduePayables { get; set; } = new();
    public string ScopeNote { get; set; } = string.Empty;
}

public class FinanceSupplierListItemDto
{
    public long SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public List<string> Services { get; set; } = new();
    public string? ContactPerson { get; set; }
    public string? PhoneNumber { get; set; }
    public decimal TotalPurchaseBills { get; set; }
    public decimal TotalPaidAmount { get; set; }
    public decimal OutstandingPayable { get; set; }
    public decimal OverdueAmount { get; set; }
    public string SupplierStatus { get; set; } = "Active";
    public string FinancialStatus { get; set; } = "No Bills"; // Overdue | Outstanding | Settled | Credit | No Bills
}

public class FinanceSupplierListResponse
{
    public List<FinanceSupplierListItemDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
}

public class SupplierRecentTxDto
{
    public DateTime Date { get; set; }
    public string TransactionType { get; set; } = string.Empty;
    public string ReferenceNumber { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public string Status { get; set; } = string.Empty;
}

public class FinanceSupplierProfileDto
{
    public long SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public string? ContactPerson { get; set; }
    public string? PhoneNumber { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public int? LeadTimeWorkingDays { get; set; }
    public string SupplierStatus { get; set; } = "Active";
    public List<string> Services { get; set; } = new();

    // Masked bank details from Supplier Master
    public string? BankName { get; set; }
    public string? AccountName { get; set; }
    public string? MaskedAccountNumber { get; set; }

    public FinanceMetricDto TotalPurchaseAmount { get; set; } = new();
    public FinanceMetricDto TotalPaidAmount { get; set; } = new();
    public FinanceMetricDto OutstandingPayable { get; set; } = new();
    public FinanceMetricDto OverdueAmount { get; set; } = new();
    public int TotalEligibleBills { get; set; }
    public int UnpaidBillCount { get; set; }
    public int PartiallyPaidBillCount { get; set; }
    public string? LatestPaymentDate { get; set; }
    public List<SupplierRecentTxDto> RecentTransactions { get; set; } = new();
}

public class SupplierLedgerEntryDto
{
    public DateTime Date { get; set; }
    public string TransactionType { get; set; } = string.Empty; // Purchase Bill | Supplier Payment | Payment Reversal
    public string ReferenceNumber { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal Debit { get; set; }
    public decimal Credit { get; set; }
    public decimal RunningPayableBalance { get; set; }
}

public class SupplierLedgerStatementDto
{
    public long SupplierId { get; set; }
    public string SupplierName { get; set; } = string.Empty;
    public string CoverageNote { get; set; } = string.Empty;
    public DateOnly? FromDate { get; set; }
    public DateOnly? ToDate { get; set; }
    public string? TransactionTypeFilter { get; set; }
    public bool IsFilteredSubset { get; set; }

    public decimal OpeningPayable { get; set; }
    public decimal TotalPeriodDebits { get; set; }
    public decimal TotalPeriodCredits { get; set; }
    public decimal ClosingPayable { get; set; }

    public List<SupplierLedgerEntryDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
}

public class SupplierPurchaseHistoryDto
{
    public long Id { get; set; }
    public string InternalBillNumber { get; set; } = string.Empty;
    public string SupplierInvoiceNumber { get; set; } = string.Empty;
    public DateTime BillDate { get; set; }
    public DateTime DueDate { get; set; }
    public decimal BillAmount { get; set; }
    public decimal PaidAmount { get; set; }
    public decimal OutstandingBalance { get; set; }
    public string DocumentStatus { get; set; } = string.Empty;
    public string PaymentStatus { get; set; } = string.Empty;
}

public class SupplierPurchaseHistoryResponse
{
    public List<SupplierPurchaseHistoryDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
}

public class SupplierPaymentHistoryDto
{
    public long Id { get; set; }
    public string PaymentNumber { get; set; } = string.Empty;
    public DateTime PaymentDate { get; set; }
    public long SupplierBillId { get; set; }
    public string RelatedBillReference { get; set; } = string.Empty;
    public string PaymentMethod { get; set; } = string.Empty;
    public string CompanyPayingAccount { get; set; } = "Accounting Integration Pending";
    public string? TransactionReference { get; set; }
    public decimal PaidAmount { get; set; }
    public string PaymentStatus { get; set; } = string.Empty;
}

public class SupplierPaymentHistoryResponse
{
    public List<SupplierPaymentHistoryDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
}

public class SupplierFullStatementDto
{
    public FinanceSupplierProfileDto Supplier { get; set; } = new();
    public SupplierLedgerStatementDto Ledger { get; set; } = new();
}
