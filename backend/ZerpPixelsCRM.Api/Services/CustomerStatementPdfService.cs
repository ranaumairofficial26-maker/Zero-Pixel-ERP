using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>
/// Renders an A4 Customer Statement PDF from an already-calculated FinanceCustomerStatementDto.
/// Never recalculates financial balances independently.
/// </summary>
public class CustomerStatementPdfService
{
    private readonly IHttpContextAccessor? _httpContextAccessor;

    public CustomerStatementPdfService(IHttpContextAccessor? httpContextAccessor = null)
    {
        _httpContextAccessor = httpContextAccessor;
    }

    private CompanyBrandingProfile? ResolveCurrentBranding()
    {
        try
        {
            var sp = _httpContextAccessor?.HttpContext?.RequestServices;
            var user = sp?.GetService<ICurrentUserContext>();
            var db = sp?.GetService<AppDbContext>();
            if (user == null || db == null || user.UserId <= 0) return null;
            return db.CompanyBrandingProfiles.AsNoTracking().FirstOrDefault(b => b.UserId == user.UserId);
        }
        catch { return null; }
    }
    private static readonly string BrandPrimary = "#0284C7";
    private static readonly string BrandDark = "#0F172A";
    private static readonly string TextDark = "#1E293B";
    private static readonly string TextMuted = "#64748B";
    private static readonly string BorderColor = "#CBD5E1";
    private static readonly string BgLight = "#F8FAFC";
    private static readonly string SuccessGreen = "#15803D";
    private static byte[]? _cachedLogoBytes;

    static CustomerStatementPdfService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    private static byte[]? GetLogoBytes()
    {
        if (_cachedLogoBytes != null) return _cachedLogoBytes;

        var paths = new[]
        {
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Assets", "zeropixel_logo.png"),
            Path.Combine(Directory.GetCurrentDirectory(), "Assets", "zeropixel_logo.png"),
            Path.Combine(Directory.GetCurrentDirectory(), "backend", "ZerpPixelsCRM.Api", "Assets", "zeropixel_logo.png"),
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "..", "..", "Assets", "zeropixel_logo.png")
        };

        foreach (var p in paths)
        {
            try
            {
                if (File.Exists(p))
                {
                    _cachedLogoBytes = File.ReadAllBytes(p);
                    return _cachedLogoBytes;
                }
            }
            catch { }
        }
        return null;
    }

    public byte[] GenerateStatementPdf(FinanceCustomerStatementDto statement)
    {
        var branding = ResolveCurrentBranding();
        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(28, Unit.Point);
                page.DefaultTextStyle(x => x.FontFamily(Fonts.Arial).FontSize(9f).FontColor(TextDark));

                page.Header().Element(c => ComposeHeader(c, statement, branding));
                page.Content().Element(c => ComposeContent(c, statement));
                page.Footer().Element(c => ComposeFooter(c));
            });
        });

        return document.GeneratePdf();
    }

    private static void ComposeHeader(IContainer container, FinanceCustomerStatementDto statement, CompanyBrandingProfile? branding)
    {
        var customer = statement.Customer;
        var ledger = statement.Ledger;
        var periodText = (ledger.FromDate, ledger.ToDate) switch
        {
            (not null, not null) => $"{ledger.FromDate.Value:dd MMM yyyy} — {ledger.ToDate.Value:dd MMM yyyy}",
            (not null, null) => $"From {ledger.FromDate.Value:dd MMM yyyy}",
            (null, not null) => $"Up to {ledger.ToDate.Value:dd MMM yyyy}",
            _ => "All Time"
        };
        var generatedLocal = DateTime.UtcNow + CustomerLedgerBuilder.BusinessUtcOffset;

        container.Column(col =>
        {
            col.Item().Row(row =>
            {
                row.RelativeItem(3).Column(brandCol =>
                {
                    if (branding != null && branding.ShowHeaderLogo && branding.HeaderLogoBytes != null && branding.HeaderLogoBytes.Length > 0)
                    {
                        brandCol.Item().MaxWidth(160).Image(branding.HeaderLogoBytes);
                    }
                    if (branding != null && branding.ShowCompanyName && !string.IsNullOrWhiteSpace(branding.CompanyName))
                    {
                        brandCol.Item().PaddingTop(2).Text(branding.CompanyName).FontSize(15).Bold().FontColor(BrandDark);
                    }
                });

                row.RelativeItem(2).AlignRight().Column(metaCol =>
                {
                    metaCol.Item().Text("CUSTOMER STATEMENT").FontSize(15).ExtraBold().FontColor(BrandPrimary);
                    metaCol.Item().PaddingTop(4).Border(1).BorderColor(BorderColor).Background(BgLight).Padding(6).Column(box =>
                    {
                        box.Item().Row(r =>
                        {
                            r.RelativeItem().Text("Period:").FontSize(8f).FontColor(TextMuted);
                            r.RelativeItem().AlignRight().Text(periodText).FontSize(8f).Bold();
                        });
                        box.Item().PaddingTop(2).Row(r =>
                        {
                            r.RelativeItem().Text("Generated:").FontSize(8f).FontColor(TextMuted);
                            r.RelativeItem().AlignRight().Text($"{generatedLocal:dd MMM yyyy HH:mm}").FontSize(8f);
                        });
                    });
                });
            });

            col.Item().PaddingTop(8).Border(1).BorderColor(BorderColor).Background(BgLight).Padding(8).Row(r =>
            {
                r.RelativeItem(3).Column(c =>
                {
                    c.Item().Text(customer.CompanyName).FontSize(10.5f).Bold().FontColor(BrandDark);
                    if (!string.IsNullOrWhiteSpace(customer.ContactPerson))
                        c.Item().Text($"Contact: {customer.ContactPerson}").FontSize(8.5f).FontColor(TextMuted);
                    if (!string.IsNullOrWhiteSpace(customer.Address))
                        c.Item().Text(customer.Address).FontSize(8f).FontColor(TextMuted);
                });
                r.RelativeItem(2).AlignRight().Column(c =>
                {
                    if (!string.IsNullOrWhiteSpace(customer.Phone))
                        c.Item().Text($"Phone: {customer.Phone}").FontSize(8.5f);
                    if (!string.IsNullOrWhiteSpace(customer.Email))
                        c.Item().Text($"Email: {customer.Email}").FontSize(8.5f);
                    c.Item().Text($"Status: {(customer.IsActive ? "Active" : "Inactive")}").FontSize(8.5f).FontColor(TextMuted);
                });
            });

            col.Item().PaddingBottom(6);
        });
    }

    private static void ComposeContent(IContainer container, FinanceCustomerStatementDto statement)
    {
        var ledger = statement.Ledger;

        container.Column(col =>
        {
            // Period Summary Strip
            col.Item().PaddingBottom(10).Border(1).BorderColor(BorderColor).Background(BgLight).Padding(8).Row(row =>
            {
                SummaryCell(row.RelativeItem(), "Opening Balance", ledger.OpeningBalance);
                SummaryCell(row.RelativeItem(), "Total Debit", ledger.TotalDebit);
                SummaryCell(row.RelativeItem(), "Total Credit", ledger.TotalCredit, SuccessGreen);
                SummaryCell(row.RelativeItem(), "Closing Balance", ledger.ClosingBalance, BrandDark);
            });

            if (ledger.Items.Count == 0)
            {
                col.Item().PaddingVertical(20).AlignCenter().Text("No Transactions Found for the selected period.").FontSize(10).FontColor(TextMuted);
            }
            else
            {
                col.Item().Table(table =>
                {
                    table.ColumnsDefinition(columns =>
                    {
                        columns.ConstantColumn(68);  // Date
                        columns.ConstantColumn(92);  // Reference
                        columns.RelativeColumn(3);   // Description
                        columns.ConstantColumn(78);  // Debit
                        columns.ConstantColumn(78);  // Credit
                        columns.ConstantColumn(86);  // Running Balance
                    });

                    table.Header(header =>
                    {
                        HeaderCell(header.Cell(), "Date");
                        HeaderCell(header.Cell(), "Reference");
                        HeaderCell(header.Cell(), "Description");
                        HeaderCell(header.Cell(), "Debit (PKR)", right: true);
                        HeaderCell(header.Cell(), "Credit (PKR)", right: true);
                        HeaderCell(header.Cell(), "Balance (PKR)", right: true);
                    });

                    foreach (var item in ledger.Items)
                    {
                        var localDate = item.Date + CustomerLedgerBuilder.BusinessUtcOffset;
                        BodyCell(table.Cell(), localDate.ToString("dd MMM yyyy"));
                        BodyCell(table.Cell(), item.ReferenceNumber, bold: true);
                        BodyCell(table.Cell(), item.Description);
                        BodyCell(table.Cell(), item.Debit > 0 ? $"{item.Debit:N2}" : "—", right: true);
                        BodyCell(table.Cell(), item.Credit > 0 ? $"{item.Credit:N2}" : "—", right: true, color: item.Credit > 0 ? SuccessGreen : null);
                        BodyCell(table.Cell(), $"{item.RunningBalance:N2}", right: true, bold: true);
                    }
                });
            }

            if (!string.IsNullOrWhiteSpace(ledger.CoverageNote))
            {
                col.Item().PaddingTop(12).Border(1).BorderColor("#E2E8F0").Background(BgLight).Padding(8)
                    .Text($"Data Coverage Note: {ledger.CoverageNote}")
                    .FontSize(8f).FontColor(TextMuted);
            }
        });
    }

    private static void SummaryCell(IContainer container, string label, decimal amount, string? color = null)
    {
        container.Column(c =>
        {
            c.Item().Text(label).FontSize(7.5f).FontColor(TextMuted);
            c.Item().PaddingTop(2).Text($"Rs. {amount:N2}").FontSize(10f).Bold().FontColor(color ?? TextDark);
        });
    }

    private static void HeaderCell(IContainer container, string text, bool right = false)
    {
        var cell = container.Background(BrandDark).PaddingVertical(5).PaddingHorizontal(6);
        if (right) cell.AlignRight().Text(text).FontSize(8f).Bold().FontColor(Colors.White);
        else cell.Text(text).FontSize(8f).Bold().FontColor(Colors.White);
    }

    private static void BodyCell(IContainer container, string text, bool right = false, bool bold = false, string? color = null)
    {
        var cell = container.BorderBottom(1).BorderColor("#E2E8F0").PaddingVertical(5).PaddingHorizontal(6);
        var span = right ? cell.AlignRight().Text(text) : cell.Text(text);
        span.FontSize(8.2f).FontColor(color ?? TextDark);
        if (bold) span.Bold();
    }

    private static void ComposeFooter(IContainer container)
    {
        container.Row(row =>
        {
            row.RelativeItem().Text("Customer Financial Statement").FontSize(7.5f).FontColor(TextMuted);
            row.RelativeItem().AlignRight().Text(x =>
            {
                x.Span("Page ").FontSize(7.5f).FontColor(TextMuted);
                x.CurrentPageNumber().FontSize(7.5f).FontColor(TextMuted);
                x.Span(" of ").FontSize(7.5f).FontColor(TextMuted);
                x.TotalPages().FontSize(7.5f).FontColor(TextMuted);
            });
        });
    }
}
