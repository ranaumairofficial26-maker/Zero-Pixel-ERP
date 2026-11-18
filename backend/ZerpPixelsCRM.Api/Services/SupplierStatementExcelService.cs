using System.Security;
using System.Text;
using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Generates an Excel SpreadsheetML (.xls) file with typed numeric &amp; date cells,
/// spreadsheet formula-injection protection, and no sensitive bank details.
/// </summary>
public class SupplierStatementExcelService
{
    public byte[] GenerateExcel(SupplierFullStatementDto statement)
    {
        var s = statement.Supplier;
        var l = statement.Ledger;
        var period = (l.FromDate, l.ToDate) switch
        {
            (not null, not null) => $"{l.FromDate.Value:yyyy-MM-dd} to {l.ToDate.Value:yyyy-MM-dd}",
            (not null, null) => $"From {l.FromDate.Value:yyyy-MM-dd}",
            (null, not null) => $"Up to {l.ToDate.Value:yyyy-MM-dd}",
            _ => "All Time"
        };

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
        sb.AppendLine(@"  <Worksheet ss:Name=""Supplier Statement"">");
        sb.AppendLine(@"    <Table>");

        AddRow(sb, Str("Supplier Statement of Account", "Bold"));
        AddRow(sb, Str("Supplier Name"), Str(s.SupplierName, "Bold"));
        AddRow(sb, Str("Contact Person"), Str(s.ContactPerson ?? ""));
        AddRow(sb, Str("Phone"), Str(s.PhoneNumber ?? ""));
        AddRow(sb, Str("Reporting Period"), Str(period));
        AddRow(sb, Str("Opening Payable"), Num(l.OpeningPayable, "MoneyBold"));
        AddRow(sb);

        AddRow(sb,
            Str("Date", "Header"),
            Str("Transaction Type", "Header"),
            Str("Reference Number", "Header"),
            Str("Description", "Header"),
            Str("Debit", "Header"),
            Str("Credit", "Header"),
            Str("Running Balance", "Header"));

        foreach (var item in l.Items)
        {
            var localDate = item.Date + CustomerLedgerBuilder.BusinessUtcOffset;
            AddRow(sb,
                DateCell(localDate),
                Str(item.TransactionType),
                Str(item.ReferenceNumber),
                Str(item.Description),
                Num(item.Debit),
                Num(item.Credit),
                Num(item.RunningPayableBalance, "MoneyBold"));
        }

        AddRow(sb);
        AddRow(sb, Str("Total Debit", "Bold"), Str(""), Str(""), Str(""), Num(l.TotalPeriodDebits, "MoneyBold"));
        AddRow(sb, Str("Total Credit", "Bold"), Str(""), Str(""), Str(""), Str(""), Num(l.TotalPeriodCredits, "MoneyBold"));
        AddRow(sb, Str("Closing Payable", "Bold"), Str(""), Str(""), Str(""), Str(""), Str(""), Num(l.ClosingPayable, "MoneyBold"));

        sb.AppendLine(@"    </Table>");
        sb.AppendLine(@"  </Worksheet>");
        sb.AppendLine(@"</Workbook>");

        return Encoding.UTF8.GetBytes(sb.ToString());
    }

    private static string SafeText(string? input)
    {
        if (string.IsNullOrEmpty(input)) return string.Empty;
        var trimmed = input.TrimStart();
        // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
        var sanitized = (trimmed.Length > 0 && (trimmed[0] == '=' || trimmed[0] == '+' || trimmed[0] == '-' || trimmed[0] == '@' || trimmed[0] == '\t' || trimmed[0] == '\r'))
            ? "'" + input
            : input;
        return SecurityElement.Escape(sanitized) ?? string.Empty;
    }

    private static string Str(string? val, string? style = null)
    {
        var attr = string.IsNullOrEmpty(style) ? "" : $@" ss:StyleID=""{style}""";
        return $@"<Cell{attr}><Data ss:Type=""String"">{SafeText(val)}</Data></Cell>";
    }

    private static string Num(decimal val, string style = "Money") =>
        $@"<Cell ss:StyleID=""{style}""><Data ss:Type=""Number"">{val:0.00}</Data></Cell>";

    private static string DateCell(DateTime dt) =>
        $@"<Cell ss:StyleID=""DateCell""><Data ss:Type=""DateTime"">{dt:yyyy-MM-ddTHH:mm:ss.000}</Data></Cell>";

    private static void AddRow(StringBuilder sb, params string[] cells)
    {
        sb.Append("      <Row>");
        foreach (var c in cells) sb.Append(c);
        sb.AppendLine("</Row>");
    }
}
