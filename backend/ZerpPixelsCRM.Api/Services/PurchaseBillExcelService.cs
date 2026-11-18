using System.Security;
using System.Text;
using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Generates an Excel SpreadsheetML (.xls) export for Purchase Bills with typed numeric &amp; date cells,
/// spreadsheet formula-injection protection, and no sensitive supplier bank details.
/// </summary>
public class PurchaseBillExcelService
{
    public byte[] GenerateExcel(List<FinancePurchaseBillListItemDto> bills, string filterSummary)
    {
        var generated = DateTime.UtcNow + CustomerLedgerBuilder.BusinessUtcOffset;
        var sb = new StringBuilder();
        sb.AppendLine(@"<?xml version=""1.0"" encoding=""utf-8""?>");
        sb.AppendLine(@"<?mso-application progid=""Excel.Sheet""?>");
        sb.AppendLine(@"<Workbook xmlns=""urn:schemas-microsoft-com:office:spreadsheet"" xmlns:ss=""urn:schemas-microsoft-com:office:spreadsheet"">");
        sb.AppendLine(@"  <Styles>");
        sb.AppendLine(@"    <Style ss:ID=""Header""><Font ss:Bold=""1""/><Interior ss:Color=""#E2E8F0"" ss:Pattern=""Solid""/></Style>");
        sb.AppendLine(@"    <Style ss:ID=""Bold""><Font ss:Bold=""1""/></Style>");
        sb.AppendLine(@"    <Style ss:ID=""Money""><NumberFormat ss:Format=""#,##0.00""/></Style>");
        sb.AppendLine(@"    <Style ss:ID=""MoneyBold""><Font ss:Bold=""1""/><NumberFormat ss:Format=""#,##0.00""/></Style>");
        sb.AppendLine(@"    <Style ss:ID=""DateCell""><NumberFormat ss:Format=""yyyy-mm-dd""/></Style>");
        sb.AppendLine(@"  </Styles>");
        sb.AppendLine(@"  <Worksheet ss:Name=""Purchase Bills"">");
        sb.AppendLine(@"    <Table>");

        AddRow(sb, Str("Zero Pixel ERP — Purchase Bills Export", "Bold"));
        AddRow(sb, Str("Generated At"), Str($"{generated:yyyy-MM-dd HH:mm} PKT"));
        AddRow(sb, Str("Applied Filters"), Str(filterSummary));
        AddRow(sb, Str("Total Records"), Num(bills.Count));
        AddRow(sb);

        AddRow(sb,
            Str("Bill #", "Header"),
            Str("Supplier Invoice #", "Header"),
            Str("Supplier", "Header"),
            Str("Bill Date", "Header"),
            Str("Due Date", "Header"),
            Str("Classification", "Header"),
            Str("PO #", "Header"),
            Str("Production Job #", "Header"),
            Str("Printing Order #", "Header"),
            Str("Bill Amount", "Header"),
            Str("Paid Amount", "Header"),
            Str("Outstanding", "Header"),
            Str("Document Status", "Header"),
            Str("Payment Status", "Header"));

        decimal totalBilled = 0m;
        decimal totalPaid = 0m;
        decimal totalOutstanding = 0m;

        foreach (var bill in bills)
        {
            var billDate = bill.BillDate + CustomerLedgerBuilder.BusinessUtcOffset;
            var dueDate = bill.DueDate + CustomerLedgerBuilder.BusinessUtcOffset;
            if (!string.Equals(bill.DocumentStatus, "Cancelled", StringComparison.OrdinalIgnoreCase))
            {
                totalBilled += bill.BillAmount;
                totalPaid += bill.PaidAmount;
                totalOutstanding += bill.OutstandingBalance;
            }

            AddRow(sb,
                Str(bill.InternalBillNumber),
                Str(bill.SupplierInvoiceNumber),
                Str(bill.SupplierName),
                DateCell(billDate),
                DateCell(dueDate),
                Str(bill.Classification),
                Str(bill.PurchaseOrderNumber ?? "Direct"),
                Str(bill.ProductionJobNumber ?? "—"),
                Str(bill.PrintingOrderNumber ?? "—"),
                Num(bill.BillAmount),
                Num(bill.PaidAmount),
                Num(bill.OutstandingBalance, "MoneyBold"),
                Str(bill.DocumentStatus),
                Str(bill.PaymentStatus));
        }

        AddRow(sb);
        AddRow(sb,
            Str("Totals (Active Bills)", "Bold"),
            Str(""), Str(""), Str(""), Str(""), Str(""), Str(""), Str(""), Str(""),
            Num(totalBilled, "MoneyBold"),
            Num(totalPaid, "MoneyBold"),
            Num(totalOutstanding, "MoneyBold"),
            Str(""), Str(""));

        sb.AppendLine(@"    </Table>");
        sb.AppendLine(@"  </Worksheet>");
        sb.AppendLine(@"</Workbook>");

        return Encoding.UTF8.GetBytes(sb.ToString());
    }

    private static void AddRow(StringBuilder sb, params string[] cells)
    {
        sb.Append("      <Row>");
        foreach (var c in cells) sb.Append(c);
        sb.AppendLine("</Row>");
    }

    private static string Str(string value, string? styleId = null)
    {
        var safe = SanitizeForSpreadsheet(value);
        var escaped = SecurityElement.Escape(safe) ?? string.Empty;
        var styleAttr = string.IsNullOrEmpty(styleId) ? "" : $@" ss:StyleID=""{styleId}""";
        return $@"<Cell{styleAttr}><Data ss:Type=""String"">{escaped}</Data></Cell>";
    }

    private static string Num(decimal value, string styleId = "Money")
    {
        return $@"<Cell ss:StyleID=""{styleId}""><Data ss:Type=""Number"">{value:0.00}</Data></Cell>";
    }

    private static string Num(int value)
    {
        return $@"<Cell><Data ss:Type=""Number"">{value}</Data></Cell>";
    }

    private static string DateCell(DateTime dt)
    {
        return $@"<Cell ss:StyleID=""DateCell""><Data ss:Type=""DateTime"">{dt:yyyy-MM-ddTHH:mm:ss.000}</Data></Cell>";
    }

    private static string SanitizeForSpreadsheet(string? value)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        var first = value[0];
        if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r')
        {
            return "'" + value;
        }
        return value;
    }
}
