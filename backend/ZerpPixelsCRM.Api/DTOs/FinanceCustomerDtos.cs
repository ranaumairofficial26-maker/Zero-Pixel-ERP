namespace ZerpPixelsCRM.Api.DTOs;

/// <summary>Customer financial information. Money metrics reuse FinanceMetricDto (Available | Partial | IntegrationPending | Error).</summary>
public class FinanceCustomerListItemDto
{
    public long CustomerId { get; set; }
    public string CompanyName { get; set; } = string.Empty;
    public string? ContactPerson { get; set; }
    public string Phone { get; set; } = string.Empty;
    public string? Email { get; set; }
    public bool IsActive { get; set; }
    public int TotalInvoices { get; set; }
    public decimal TotalInvoiced { get; set; }
    public decimal TotalReceived { get; set; }
    public decimal OutstandingBalance { get; set; }

    /// <summary>Outstanding | Settled | Credit | No Invoices</summary>
    public string FinancialStatus { get; set; } = string.Empty;
}

public class FinanceCustomerListResponse
{
    public List<FinanceCustomerListItemDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }

    /// <summary>Always "Partial": received amounts cover invoice advances only (no receipts source yet).</summary>
    public string ReceivedStatus { get; set; } = "Partial";
    public string? ReceivedNote { get; set; }
}

public class FinanceCustomerSummaryDto
{
    public int TotalCustomers { get; set; }
    public FinanceMetricDto TotalOutstandingReceivables { get; set; } = new();
    public int CustomersWithOutstandingBalance { get; set; }
    public FinanceMetricDto TotalOverdueAmount { get; set; } = new();
}

public class FinanceCustomerProfileDto
{
    public long CustomerId { get; set; }
    public string CompanyName { get; set; } = string.Empty;
    public string? ContactPerson { get; set; }
    public string Phone { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? Address { get; set; }
    public bool IsActive { get; set; }

    public int TotalInvoices { get; set; }
    public FinanceMetricDto TotalInvoiced { get; set; } = new();
    public FinanceMetricDto TotalReceived { get; set; } = new();
    public FinanceMetricDto OutstandingBalance { get; set; } = new();
    public FinanceMetricDto OverdueBalance { get; set; } = new();
    public FinanceMetricDto LastPaymentDate { get; set; } = new();
}

public class FinanceCustomerInvoiceDto
{
    public long InvoiceId { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public DateTime InvoiceDate { get; set; }

    /// <summary>Invoices do not store a due date, so this is always null.</summary>
    public DateTime? DueDate { get; set; }
    public decimal InvoiceAmount { get; set; }
    public decimal ReceivedAmount { get; set; }
    public decimal OutstandingBalance { get; set; }

    /// <summary>Unpaid | Partially Paid | Paid</summary>
    public string Status { get; set; } = string.Empty;
}

public class FinanceCustomerInvoicesResponse
{
    public List<FinanceCustomerInvoiceDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
    public string DueDateNote { get; set; } = "Invoices do not store a due date.";
}

public class FinanceCustomerReceiptDto
{
    public DateTime PaymentDate { get; set; }
    public string ReceiptReference { get; set; } = string.Empty;
    public string? RelatedInvoice { get; set; }
    public string PaymentMethod { get; set; } = string.Empty;
    public string? TransactionReference { get; set; }
    public decimal ReceivedAmount { get; set; }
    public string Status { get; set; } = string.Empty;
}

public class FinanceCustomerReceiptsResponse
{
    public string Status { get; set; } = FinanceMetricStatus.IntegrationPending;
    public string Message { get; set; } = "Customer Receipts integration pending.";
    public string? AdvanceNote { get; set; }
    public List<FinanceCustomerReceiptDto> Items { get; set; } = new();
}

public class FinanceCustomerLedgerEntryDto
{
    public DateTime Date { get; set; }
    public string ReferenceNumber { get; set; } = string.Empty;
    public string TransactionType { get; set; } = string.Empty; // Sales Invoice | Invoice Advance
    public string Description { get; set; } = string.Empty;
    public decimal Debit { get; set; }
    public decimal Credit { get; set; }
    public decimal RunningBalance { get; set; }
}

public class FinanceCustomerLedgerDto
{
    public long CustomerId { get; set; }
    public string CustomerName { get; set; } = string.Empty;

    /// <summary>"Partial": derived from invoices and invoice advances only.</summary>
    public string Status { get; set; } = "Partial";
    public string CoverageNote { get; set; } = string.Empty;

    public DateOnly? FromDate { get; set; }
    public DateOnly? ToDate { get; set; }

    public decimal OpeningBalance { get; set; }
    public decimal TotalDebit { get; set; }
    public decimal TotalCredit { get; set; }
    public decimal ClosingBalance { get; set; }

    public List<FinanceCustomerLedgerEntryDto> Items { get; set; } = new();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
    public int TotalPages { get; set; }
}

/// <summary>Everything the statement PDF needs; produced by the same service that feeds the screen ledger.</summary>
public class FinanceCustomerStatementDto
{
    public FinanceCustomerProfileDto Customer { get; set; } = new();
    public FinanceCustomerLedgerDto Ledger { get; set; } = new();
}
