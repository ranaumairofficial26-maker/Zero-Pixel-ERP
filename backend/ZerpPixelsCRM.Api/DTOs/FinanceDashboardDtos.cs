namespace ZerpPixelsCRM.Api.DTOs;

/// <summary>Availability states used by every Finance Dashboard metric.</summary>
public static class FinanceMetricStatus
{
    public const string Available = "Available";
    public const string IntegrationPending = "IntegrationPending";
    public const string Error = "Error";
}

/// <summary>
/// A single monetary metric. Value is null unless Status is "Available";
/// a missing source never produces a numeric zero.
/// </summary>
public class FinanceMetricDto
{
    public string Status { get; set; } = FinanceMetricStatus.IntegrationPending;
    public decimal? Value { get; set; }
    public string? Message { get; set; }
}

public class FinanceProfitLossDto
{
    public string Status { get; set; } = FinanceMetricStatus.IntegrationPending;
    public string PeriodLabel { get; set; } = string.Empty;
    public string TimeZone { get; set; } = "Asia/Karachi";
    public decimal? MonthlyIncome { get; set; }
    public decimal? MonthlyExpenses { get; set; }
    public decimal? MonthlyNetProfitLoss { get; set; }
    public string? Message { get; set; }
}

public class FinanceLowStockAlertDto
{
    public string ItemName { get; set; } = string.Empty;
    public decimal AvailableStock { get; set; }
    public decimal ReorderLevel { get; set; }
    public string Unit { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty; // Out of Stock | Low Stock
}

public class FinanceLowStockSectionDto
{
    public string Status { get; set; } = FinanceMetricStatus.IntegrationPending;
    public string? Message { get; set; }
    public List<FinanceLowStockAlertDto> Items { get; set; } = new();
}

public class FinanceTransactionDto
{
    public DateTime Date { get; set; }
    public string ReferenceNumber { get; set; } = string.Empty;
    public string TransactionType { get; set; } = string.Empty; // Sales Invoice | Purchase Bill | Supplier Payment
    public string? Party { get; set; } // Customer / Supplier, null when not applicable
    public decimal Amount { get; set; }
    public string Status { get; set; } = string.Empty;

    /// <summary>"Outgoing" / "Incoming" only when the cash direction is established; otherwise null.</summary>
    public string? CashDirection { get; set; }
}

public class FinanceTransactionsSectionDto
{
    public string Status { get; set; } = FinanceMetricStatus.IntegrationPending;
    public string? Message { get; set; }
    public List<FinanceTransactionDto> Items { get; set; } = new();
}

public class FinanceDashboardDto
{
    public FinanceMetricDto CashBalance { get; set; } = new();
    public FinanceMetricDto BankBalance { get; set; } = new();
    public FinanceMetricDto AccountsReceivable { get; set; } = new();
    public FinanceMetricDto AccountsPayable { get; set; } = new();
    public FinanceMetricDto InventoryValuation { get; set; } = new();
    public FinanceProfitLossDto MonthlyProfitLoss { get; set; } = new();
    public FinanceLowStockSectionDto LowStockAlerts { get; set; } = new();
    public FinanceTransactionsSectionDto RecentTransactions { get; set; } = new();
    public DateTime GeneratedAtUtc { get; set; } = DateTime.UtcNow;
}
