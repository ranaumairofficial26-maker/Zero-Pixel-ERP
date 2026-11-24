using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>Renders an A4 Purchase Bill Record PDF using QuestPDF (distinct from a supplier tax invoice).</summary>
public class PurchaseBillPdfService
{
    private readonly IHttpContextAccessor? _httpContextAccessor;

    public PurchaseBillPdfService(IHttpContextAccessor? httpContextAccessor = null)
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
    private static readonly string DangerRed = "#B91C1C";
    private static byte[]? _cachedLogoBytes;

    static PurchaseBillPdfService()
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

    public byte[] GeneratePdf(FinancePurchaseBillDetailDto bill)
    {
        var branding = ResolveCurrentBranding();
        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(28, Unit.Point);
                page.DefaultTextStyle(x => x.FontFamily(Fonts.Arial).FontSize(9f).FontColor(TextDark));

                page.Header().Element(c => ComposeHeader(c, bill, branding));
                page.Content().Element(c => ComposeContent(c, bill));
                page.Footer().Element(ComposeFooter);
            });
        });
        return document.GeneratePdf();
    }

    private static void ComposeHeader(IContainer container, FinancePurchaseBillDetailDto bill, CompanyBrandingProfile? branding)
    {
        var generated = DateTime.UtcNow + CustomerLedgerBuilder.BusinessUtcOffset;
        var logo = (branding != null && branding.ShowHeaderLogo && branding.HeaderLogoBytes != null && branding.HeaderLogoBytes.Length > 0)
            ? branding.HeaderLogoBytes
            : null;
        var companyName = (branding != null && branding.ShowCompanyName && !string.IsNullOrWhiteSpace(branding.CompanyName))
            ? branding.CompanyName
            : null;

        container.Column(col =>
        {
            col.Item().Row(row =>
            {
                row.RelativeItem(3).Row(brandRow =>
                {
                    if (logo != null)
                    {
                        brandRow.ConstantItem(64).PaddingRight(8).Image(logo).FitArea();
                    }
                    brandRow.RelativeItem().Column(c =>
                    {
                        if (!string.IsNullOrWhiteSpace(companyName))
                            c.Item().Text(companyName).FontSize(15).Bold().FontColor(BrandDark);
                        c.Item().Text("Printing & Packaging Management").FontSize(8).FontColor(TextMuted);
                        c.Item().Text("Finance Department — Purchases").FontSize(8).FontColor(BrandPrimary);
                    });
                });

                row.RelativeItem(2).AlignRight().Column(c =>
                {
                    c.Item().Text("PURCHASE BILL RECORD").FontSize(13).Bold().FontColor(BrandDark);
                    c.Item().Text("Internal Finance Accounting Copy").FontSize(7.5f).FontColor(TextMuted);
                    c.Item().PaddingTop(3).Text($"Bill #: {bill.InternalBillNumber}").FontSize(9.5f).Bold().FontColor(BrandPrimary);
                    c.Item().Text($"Supplier Inv #: {bill.SupplierInvoiceNumber}").FontSize(8.5f).FontColor(TextDark);
                    c.Item().Text($"Generated: {generated:dd MMM yyyy HH:mm}").FontSize(7.5f).FontColor(TextMuted);
                });
            });

            col.Item().PaddingTop(8).LineHorizontal(1.2f).LineColor(BrandPrimary);
        });
    }

    private static void ComposeContent(IContainer container, FinancePurchaseBillDetailDto bill)
    {
        var billDateLocal = bill.BillDate + CustomerLedgerBuilder.BusinessUtcOffset;
        var dueDateLocal = bill.DueDate + CustomerLedgerBuilder.BusinessUtcOffset;

        container.PaddingTop(10).Column(col =>
        {
            // Supplier & Bill Metadata Cards
            col.Item().Row(row =>
            {
                row.RelativeItem(1).Border(0.75f).BorderColor(BorderColor).Background(BgLight).Padding(8).Column(c =>
                {
                    c.Item().Text("SUPPLIER INFORMATION").FontSize(8).Bold().FontColor(BrandPrimary);
                    c.Item().PaddingTop(3).Text(bill.SupplierName).FontSize(10).Bold().FontColor(BrandDark);
                    if (!string.IsNullOrWhiteSpace(bill.SupplierContactPerson))
                        c.Item().Text($"Contact: {bill.SupplierContactPerson}").FontSize(8.5f);
                    if (!string.IsNullOrWhiteSpace(bill.SupplierPhone))
                        c.Item().Text($"Phone: {bill.SupplierPhone}").FontSize(8.5f);
                    if (!string.IsNullOrWhiteSpace(bill.SupplierEmail))
                        c.Item().Text($"Email: {bill.SupplierEmail}").FontSize(8.5f);
                    if (!string.IsNullOrWhiteSpace(bill.SupplierAddress))
                        c.Item().Text($"Address: {bill.SupplierAddress}").FontSize(8).FontColor(TextMuted);
                });

                row.ConstantItem(10);

                row.RelativeItem(1).Border(0.75f).BorderColor(BorderColor).Background(BgLight).Padding(8).Column(c =>
                {
                    c.Item().Text("BILL & TRACEABILITY").FontSize(8).Bold().FontColor(BrandPrimary);
                    c.Item().PaddingTop(3).Text($"Bill Date: {billDateLocal:dd MMM yyyy}").FontSize(8.5f);
                    c.Item().Text($"Due Date: {dueDateLocal:dd MMM yyyy}").FontSize(8.5f);
                    c.Item().Text($"Document Status: {bill.DocumentStatus}").FontSize(8.5f).Bold();
                    c.Item().Text($"Payment Status: {bill.PaymentStatus}").FontSize(8.5f).Bold();
                    c.Item().Text($"PO #: {bill.PurchaseOrderNumber ?? "Direct Bill"}").FontSize(8.5f);
                    if (!string.IsNullOrWhiteSpace(bill.ProductionJobNumber))
                        c.Item().Text($"Production Job #: {bill.ProductionJobNumber}").FontSize(8.5f);
                    if (!string.IsNullOrWhiteSpace(bill.PrintingOrderNumber))
                        c.Item().Text($"Printing Order #: {bill.PrintingOrderNumber}").FontSize(8.5f);
                });
            });

            if (!string.IsNullOrWhiteSpace(bill.Description))
            {
                col.Item().PaddingTop(8).Border(0.5f).BorderColor(BorderColor).Padding(6).Text(t =>
                {
                    t.Span("Notes: ").Bold().FontSize(8.5f);
                    t.Span(bill.Description).FontSize(8.5f).FontColor(TextDark);
                });
            }

            // Line Items Table
            col.Item().PaddingTop(12).Text("BILL LINE ITEMS").FontSize(9).Bold().FontColor(BrandDark);
            col.Item().PaddingTop(4).Table(table =>
            {
                table.ColumnsDefinition(cols =>
                {
                    cols.ConstantColumn(30);
                    cols.RelativeColumn(5);
                    cols.ConstantColumn(60);
                    cols.ConstantColumn(80);
                    cols.ConstantColumn(90);
                });

                table.Header(h =>
                {
                    void HeaderCell(string text, bool right = false)
                    {
                        var cell = h.Cell().Background(BrandDark).Padding(5);
                        if (right) cell.AlignRight().Text(text).FontSize(8).Bold().FontColor(Colors.White);
                        else cell.Text(text).FontSize(8).Bold().FontColor(Colors.White);
                    }

                    HeaderCell("#");
                    HeaderCell("Description");
                    HeaderCell("Qty", true);
                    HeaderCell("Rate", true);
                    HeaderCell("Amount", true);
                });

                if (bill.Items.Count == 0)
                {
                    table.Cell().ColumnSpan(5).BorderBottom(0.5f).BorderColor(BorderColor).Padding(8)
                        .AlignCenter().Text("No line items recorded.").FontColor(TextMuted);
                }
                else
                {
                    var idx = 1;
                    foreach (var item in bill.Items)
                    {
                        var bg = idx % 2 == 0 ? BgLight : "#FFFFFF";
                        table.Cell().Background(bg).BorderBottom(0.5f).BorderColor(BorderColor).Padding(5).Text($"{item.SerialNumber}");
                        table.Cell().Background(bg).BorderBottom(0.5f).BorderColor(BorderColor).Padding(5).Text(item.Description).Bold();
                        table.Cell().Background(bg).BorderBottom(0.5f).BorderColor(BorderColor).Padding(5).AlignRight().Text($"{item.Quantity:N2}");
                        table.Cell().Background(bg).BorderBottom(0.5f).BorderColor(BorderColor).Padding(5).AlignRight().Text($"PKR {item.Rate:N2}");
                        table.Cell().Background(bg).BorderBottom(0.5f).BorderColor(BorderColor).Padding(5).AlignRight().Text($"PKR {item.Amount:N2}").Bold();
                        idx++;
                    }
                }
            });

            // Financial Totals Box
            col.Item().PaddingTop(12).AlignRight().Width(240).Border(0.75f).BorderColor(BorderColor).Background(BgLight).Padding(8).Column(c =>
            {
                void SummaryRow(string label, decimal amount, string? color = null, bool bold = false)
                {
                    c.Item().PaddingVertical(2).Row(r =>
                    {
                        var lbl = r.RelativeItem().Text(label).FontSize(8.5f);
                        if (bold) lbl.Bold();
                        var val = r.RelativeItem().AlignRight().Text($"PKR {amount:N2}").FontSize(8.5f);
                        if (bold) val.Bold();
                        if (!string.IsNullOrEmpty(color)) val.FontColor(color);
                    });
                }

                SummaryRow("Bill Subtotal", bill.Subtotal);
                SummaryRow("Bill Total", bill.BillAmount, BrandDark, true);
                SummaryRow("Total Paid", bill.PaidAmount, SuccessGreen);
                c.Item().PaddingVertical(3).LineHorizontal(0.75f).LineColor(BorderColor);
                SummaryRow("Outstanding Balance", bill.OutstandingBalance, bill.OutstandingBalance > 0 ? BrandPrimary : SuccessGreen, true);
                if (bill.OverdueAmount > 0)
                    SummaryRow("Overdue Amount", bill.OverdueAmount, DangerRed, true);
            });

            // Payment History
            if (bill.Payments.Count > 0)
            {
                col.Item().PaddingTop(14).Text("LINKED SUPPLIER PAYMENTS").FontSize(9).Bold().FontColor(BrandDark);
                col.Item().PaddingTop(4).Table(table =>
                {
                    table.ColumnsDefinition(cols =>
                    {
                        cols.RelativeColumn(2);
                        cols.RelativeColumn(2);
                        cols.RelativeColumn(2);
                        cols.RelativeColumn(2);
                        cols.RelativeColumn(1.5f);
                        cols.ConstantColumn(85);
                    });

                    table.Header(h =>
                    {
                        void HeaderCell(string text, bool right = false)
                        {
                            var cell = h.Cell().Background("#334155").Padding(4);
                            if (right) cell.AlignRight().Text(text).FontSize(8).Bold().FontColor(Colors.White);
                            else cell.Text(text).FontSize(8).Bold().FontColor(Colors.White);
                        }

                        HeaderCell("Payment #");
                        HeaderCell("Date");
                        HeaderCell("Method");
                        HeaderCell("Reference");
                        HeaderCell("Status");
                        HeaderCell("Amount", true);
                    });

                    foreach (var p in bill.Payments)
                    {
                        var pDate = p.PaymentDate + CustomerLedgerBuilder.BusinessUtcOffset;
                        table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.PaymentNumber).Bold();
                        table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text($"{pDate:dd MMM yyyy}");
                        table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.PaymentMethod);
                        table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.TransactionReference ?? "—").FontColor(TextMuted);
                        table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.Status);
                        table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).AlignRight().Text($"PKR {p.Amount:N2}").Bold();
                    }
                });
            }
        });
    }

    private static void ComposeFooter(IContainer container)
    {
        container.Column(col =>
        {
            col.Item().LineHorizontal(0.5f).LineColor(BorderColor);
            col.Item().PaddingTop(4).Row(row =>
            {
                row.RelativeItem().Text("Internal Purchase Bill Record (Not a Supplier Tax Invoice)")
                    .FontSize(7.5f).FontColor(TextMuted);
                row.RelativeItem().AlignRight().Text(t =>
                {
                    t.Span("Page ").FontSize(7.5f).FontColor(TextMuted);
                    t.CurrentPageNumber().FontSize(7.5f).FontColor(TextMuted);
                    t.Span(" of ").FontSize(7.5f).FontColor(TextMuted);
                    t.TotalPages().FontSize(7.5f).FontColor(TextMuted);
                });
            });
        });
    }
}
