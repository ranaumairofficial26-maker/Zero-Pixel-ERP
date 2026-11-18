using System.Security;
using System.Text;
using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Generates an Excel SpreadsheetML (.xls) export for Supplier Payments with typed numeric &amp; date cells,
/// spreadsheet formula-injection protection, and no sensitive unmasked bank details.
/// </summary>
public class SupplierPaymentExcelService
{
    public byte[] GenerateExcel(List<FinancePaymentListItemDto> payments, string filterSummary)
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
        sb.AppendLine(@"  <Worksheet ss:Name=""Supplier Payments"">");
        sb.AppendLine(@"    <Table>");

        AddRow(sb, Str("Zero Pixel ERP — Supplier Payments Export", "Bold"));
        AddRow(sb, Str("Generated At"), Str($"{generated:yyyy-MM-dd HH:mm} PKT"));
        AddRow(sb, Str("Applied Filters"), Str(filterSummary));
        AddRow(sb, Str("Total Records"), Num(payments.Count));
        AddRow(sb);

        AddRow(sb,
            Str("Payment Number", "Header"),
            Str("Payment Date", "Header"),
            Str("Supplier Name", "Header"),
            Str("Related Bill Number", "Header"),
            Str("Supplier Invoice #", "Header"),
            Str("PO #", "Header"),
            Str("Payment Method", "Header"),
            Str("Paying Account Reference", "Header"),
            Str("Transaction Reference", "Header"),
            Str("Payment Amount", "Header"),
            Str("Reversal Amount", "Header"),
            Str("Net Effective Amount", "Header"),
            Str("Payment Status", "Header"));

        decimal totalGross = 0m;
        decimal totalReversed = 0m;
        decimal totalNet = 0m;

        foreach (var p in payments)
        {
            var payDate = p.PaymentDate + CustomerLedgerBuilder.BusinessUtcOffset;
            totalGross += p.Amount;
            totalReversed += p.ReversalAmount;
            totalNet += p.NetEffectiveAmount;

            AddRow(sb,
                Str(p.PaymentNumber),
                DateCell(payDate),
                Str(p.SupplierName),
                Str(p.InternalBillNumber),
                Str(p.SupplierInvoiceNumber),
                Str(p.PurchaseOrderNumber ?? "Direct"),
                Str(p.PaymentMethod),
                Str(p.PaymentAccountReference ?? "—"),
                Str(p.TransactionReference ?? "—"),
                Num(p.Amount),
                Num(p.ReversalAmount),
                Num(p.NetEffectiveAmount, "MoneyBold"),
                Str(p.Status));
        }

        AddRow(sb);
        AddRow(sb,
            Str("Totals", "Bold"),
            Str(""), Str(""), Str(""), Str(""), Str(""), Str(""), Str(""), Str(""),
            Num(totalGross, "MoneyBold"),
            Num(totalReversed, "MoneyBold"),
            Num(totalNet, "MoneyBold"),
            Str(""));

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
