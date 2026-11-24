using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>Renders an A4 Customer Payment Receipt Voucher using QuestPDF.</summary>
public class CustomerReceiptPdfService
{
    private readonly IHttpContextAccessor? _httpContextAccessor;

    public CustomerReceiptPdfService(IHttpContextAccessor? httpContextAccessor = null)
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
    private static readonly string DangerRed = "#B91C1C";
    private static byte[]? _cachedLogoBytes;

    static CustomerReceiptPdfService()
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

    public byte[] GenerateReceiptPdf(ReceiptDetailDto receipt)
    {
        var branding = ResolveCurrentBranding();
        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(28, Unit.Point);
                page.DefaultTextStyle(x => x.FontFamily(Fonts.Arial).FontSize(9f).FontColor(TextDark));

                page.Header().Element(c => ComposeHeader(c, receipt, branding));
                page.Content().Element(c => ComposeContent(c, receipt));
                page.Footer().Element(c => ComposeFooter(c, receipt));
            });
        });

        return document.GeneratePdf();
    }

    private static void ComposeHeader(IContainer container, ReceiptDetailDto receipt, CompanyBrandingProfile? branding)
    {
        var localDate = receipt.ReceiptDate + CustomerLedgerBuilder.BusinessUtcOffset;
        var isReversed = receipt.Status.Equals("Reversed", StringComparison.OrdinalIgnoreCase);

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
                    metaCol.Item().Text("CUSTOMER PAYMENT RECEIPT").FontSize(13).ExtraBold().FontColor(isReversed ? DangerRed : BrandPrimary);
                    if (isReversed)
                    {
                        metaCol.Item().PaddingTop(2).Background("#FEE2E2").PaddingVertical(2).PaddingHorizontal(6)
                            .Text("STATUS: REVERSED (NOT ACTIVE PROOF)").FontSize(8f).Bold().FontColor(DangerRed);
                    }
                    metaCol.Item().PaddingTop(4).Border(1).BorderColor(BorderColor).Background(BgLight).Padding(6).Column(box =>
                    {
                        box.Item().Row(r =>
                        {
                            r.RelativeItem().Text("Receipt No:").FontSize(8f).FontColor(TextMuted);
                            r.RelativeItem().AlignRight().Text(receipt.ReceiptNumber).FontSize(8.5f).Bold();
                        });
                        box.Item().PaddingTop(2).Row(r =>
                        {
                            r.RelativeItem().Text("Receipt Date:").FontSize(8f).FontColor(TextMuted);
                            r.RelativeItem().AlignRight().Text(localDate.ToString("dd MMM yyyy")).FontSize(8.5f);
                        });
                    });
                });
            });

            col.Item().PaddingTop(8).Border(1).BorderColor(BorderColor).Background(BgLight).Padding(8).Row(r =>
            {
                r.RelativeItem(3).Column(c =>
                {
                    c.Item().Text("Received From:").FontSize(7.5f).FontColor(TextMuted);
                    c.Item().Text(receipt.CustomerName).FontSize(10.5f).Bold().FontColor(BrandDark);
                    if (!string.IsNullOrWhiteSpace(receipt.CustomerAddress))
                        c.Item().Text(receipt.CustomerAddress).FontSize(8f).FontColor(TextMuted);
                    if (!string.IsNullOrWhiteSpace(receipt.CustomerPhone))
                        c.Item().Text($"Phone: {receipt.CustomerPhone}").FontSize(8f);
                });
                r.RelativeItem(2).AlignRight().Column(c =>
                {
                    c.Item().Text($"Payment Method: {receipt.PaymentMethod}").FontSize(8.5f).Bold();
                    c.Item().Text($"Receiving Account: {receipt.ReceivingAccountLabel}").FontSize(8f).FontColor(TextMuted);
                    if (!string.IsNullOrWhiteSpace(receipt.PaymentReference))
                        c.Item().Text($"Reference: {receipt.PaymentReference}").FontSize(8f);
                });
            });

            col.Item().PaddingBottom(8);
        });
    }

    private static void ComposeContent(IContainer container, ReceiptDetailDto receipt)
    {
        var isReversed = receipt.Status.Equals("Reversed", StringComparison.OrdinalIgnoreCase);

        container.Column(col =>
        {
            if (isReversed && !string.IsNullOrWhiteSpace(receipt.ReversalReason))
            {
                col.Item().PaddingBottom(8).Border(1).BorderColor("#FECACA").Background("#FEF2F2").Padding(8)
                    .Text($"REVERSED ({receipt.ReversalReference}): {receipt.ReversalReason}")
                    .FontSize(8.5f).Bold().FontColor(DangerRed);
            }

            col.Item().Table(table =>
            {
                table.ColumnsDefinition(columns =>
                {
                    columns.ConstantColumn(36);  // Sr
                    columns.RelativeColumn(2);   // Invoice Number
                    columns.ConstantColumn(90);  // Invoice Date
                    columns.ConstantColumn(110); // Allocated Amount
                });

                table.Header(header =>
                {
                    HeaderCell(header.Cell(), "Sr.");
                    HeaderCell(header.Cell(), "Invoice Number");
                    HeaderCell(header.Cell(), "Invoice Date");
                    HeaderCell(header.Cell(), "Allocated (PKR)", right: true);
                });

                int sr = 1;
                foreach (var a in receipt.Allocations)
                {
                    var invLocal = a.InvoiceDate + CustomerLedgerBuilder.BusinessUtcOffset;
                    BodyCell(table.Cell(), (sr++).ToString());
                    BodyCell(table.Cell(), a.InvoiceNumber, bold: true);
                    BodyCell(table.Cell(), invLocal.ToString("dd MMM yyyy"));
                    BodyCell(table.Cell(), $"{a.AllocatedAmount:N2}", right: true, bold: true);
                }
            });

            col.Item().PaddingTop(10).AlignRight().Border(1).BorderColor(BorderColor).Background(BgLight).Padding(8)
                .Text($"Total Received: Rs. {receipt.Amount:N2}")
                .FontSize(11f).Bold().FontColor(isReversed ? DangerRed : BrandDark);

            if (!string.IsNullOrWhiteSpace(receipt.Remarks))
            {
                col.Item().PaddingTop(10).Text($"Remarks: {receipt.Remarks}").FontSize(8.5f).FontColor(TextMuted);
            }
        });
    }

    private static void HeaderCell(IContainer container, string text, bool right = false)
    {
        var cell = container.Background(BrandDark).PaddingVertical(5).PaddingHorizontal(6);
        if (right) cell.AlignRight().Text(text).FontSize(8f).Bold().FontColor(Colors.White);
        else cell.Text(text).FontSize(8f).Bold().FontColor(Colors.White);
    }

    private static void BodyCell(IContainer container, string text, bool right = false, bool bold = false)
    {
        var cell = container.BorderBottom(1).BorderColor("#E2E8F0").PaddingVertical(5).PaddingHorizontal(6);
        var span = right ? cell.AlignRight().Text(text) : cell.Text(text);
        span.FontSize(8.5f).FontColor(TextDark);
        if (bold) span.Bold();
    }

    private static void ComposeFooter(IContainer container, ReceiptDetailDto receipt)
    {
        container.Row(row =>
        {
            row.RelativeItem().Text($"Recorded By: {receipt.CreatedBy ?? "Admin"}").FontSize(7.5f).FontColor(TextMuted);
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
