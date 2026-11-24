using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using ZerpPixelsCRM.Api.Data;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Services;

/// <summary>Renders an A4 Supplier Payment Voucher PDF using QuestPDF from pre-calculated DTOs.</summary>
public class SupplierPaymentVoucherPdfService
{
    private readonly IHttpContextAccessor? _httpContextAccessor;

    public SupplierPaymentVoucherPdfService(IHttpContextAccessor? httpContextAccessor = null)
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

    static SupplierPaymentVoucherPdfService()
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

    public byte[] GenerateVoucherPdf(FinancePaymentDetailDto payment)
    {
        var branding = ResolveCurrentBranding();
        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(28, Unit.Point);
                page.DefaultTextStyle(x => x.FontFamily(Fonts.Arial).FontSize(9f).FontColor(TextDark));

                page.Header().Element(c => ComposeHeader(c, payment, branding));
                page.Content().Element(c => ComposeContent(c, payment));
                page.Footer().Element(c => ComposeFooter(c, payment));
            });
        });
        return document.GeneratePdf();
    }

    private static void ComposeHeader(IContainer container, FinancePaymentDetailDto payment, CompanyBrandingProfile? branding)
    {
        var payDateLocal = payment.PaymentDate + CustomerLedgerBuilder.BusinessUtcOffset;
        var generated = DateTime.UtcNow + CustomerLedgerBuilder.BusinessUtcOffset;
        var isReversed = string.Equals(payment.Status, "Reversed", StringComparison.OrdinalIgnoreCase);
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
                        c.Item().Text("Finance Department — Purchases & Payables").FontSize(8).FontColor(BrandPrimary);
                    });
                });

                row.RelativeItem(2).AlignRight().Column(c =>
                {
                    c.Item().Text("PAYMENT VOUCHER").FontSize(13).Bold().FontColor(isReversed ? DangerRed : BrandDark);
                    if (isReversed)
                    {
                        c.Item().PaddingTop(2).Background("#FEE2E2").PaddingVertical(2).PaddingHorizontal(6)
                            .Text("STATUS: REVERSED (VOID SETTLEMENT)").FontSize(8f).Bold().FontColor(DangerRed);
                    }
                    else
                    {
                        c.Item().Text("Internal Finance Accounting Record").FontSize(7.5f).FontColor(TextMuted);
                    }
                    c.Item().PaddingTop(3).Text($"Voucher #: {payment.PaymentNumber}").FontSize(9.5f).Bold().FontColor(BrandPrimary);
                    c.Item().Text($"Payment Date: {payDateLocal:dd MMM yyyy}").FontSize(8.5f).FontColor(TextDark);
                    c.Item().Text($"Generated: {generated:dd MMM yyyy HH:mm}").FontSize(7.5f).FontColor(TextMuted);
                });
            });

            col.Item().PaddingTop(8).LineHorizontal(1.2f).LineColor(isReversed ? DangerRed : BrandPrimary);
        });
    }

    private static void ComposeContent(IContainer container, FinancePaymentDetailDto payment)
    {
        var isReversed = string.Equals(payment.Status, "Reversed", StringComparison.OrdinalIgnoreCase);
        var generated = DateTime.UtcNow + CustomerLedgerBuilder.BusinessUtcOffset;

        container.PaddingTop(10).Column(col =>
        {
            if (isReversed)
            {
                var revAt = payment.ReversedAt.HasValue
                    ? (payment.ReversedAt.Value + CustomerLedgerBuilder.BusinessUtcOffset).ToString("dd MMM yyyy HH:mm")
                    : "N/A";
                col.Item().PaddingBottom(10).Border(1).BorderColor("#FECACA").Background("#FEF2F2").Padding(8)
                    .Text($"REVERSED ON {revAt} BY {payment.ReversedBy ?? "Admin"} — Reason: {payment.ReversalReason ?? "Not specified"}")
                    .FontSize(8.5f).Bold().FontColor(DangerRed);
            }

            // Paid To & Payment Information Cards
            col.Item().Row(row =>
            {
                row.RelativeItem(1).Border(0.75f).BorderColor(BorderColor).Background(BgLight).Padding(8).Column(c =>
                {
                    c.Item().Text("PAID TO (SUPPLIER)").FontSize(8).Bold().FontColor(BrandPrimary);
                    c.Item().PaddingTop(3).Text(payment.SupplierName).FontSize(10).Bold().FontColor(BrandDark);
                    c.Item().Text($"Supplier ID: #{payment.SupplierId}").FontSize(8).FontColor(TextMuted);
                    if (!string.IsNullOrWhiteSpace(payment.SupplierContactPerson))
                        c.Item().Text($"Contact: {payment.SupplierContactPerson}").FontSize(8.5f);
                    if (!string.IsNullOrWhiteSpace(payment.SupplierPhone))
                        c.Item().Text($"Phone: {payment.SupplierPhone}").FontSize(8.5f);
                    if (!string.IsNullOrWhiteSpace(payment.SupplierAddress))
                        c.Item().Text($"Address: {payment.SupplierAddress}").FontSize(8).FontColor(TextMuted);
                });

                row.ConstantItem(10);

                row.RelativeItem(1).Border(0.75f).BorderColor(BorderColor).Background(BgLight).Padding(8).Column(c =>
                {
                    c.Item().Text("PAYMENT INFORMATION").FontSize(8).Bold().FontColor(BrandPrimary);
                    c.Item().PaddingTop(3).Text($"Payment Method: {payment.PaymentMethod}").FontSize(8.5f).Bold();
                    c.Item().Text($"Paying Account: {payment.PaymentAccountReference ?? "Not Specified"}").FontSize(8.5f);
                    c.Item().Text($"Transaction / Cheque Ref: {payment.TransactionReference ?? "—"}").FontSize(8.5f);
                    c.Item().Text("Currency: PKR").FontSize(8.5f);
                    c.Item().Text($"Status: {payment.Status}").FontSize(8.5f).Bold()
                        .FontColor(isReversed ? DangerRed : SuccessGreen);
                });
            });

            // Allocation Table
            col.Item().PaddingTop(14).Text("PAYMENT ALLOCATION DETAILS").FontSize(9).Bold().FontColor(BrandDark);
            col.Item().PaddingTop(4).Table(table =>
            {
                table.ColumnsDefinition(cols =>
                {
                    cols.ConstantColumn(30);
                    cols.RelativeColumn(2);
                    cols.RelativeColumn(2);
                    cols.RelativeColumn(3);
                    cols.ConstantColumn(105);
                });

                table.Header(h =>
                {
                    void HeaderCell(string text, bool right = false)
                    {
                        var cell = h.Cell().Background(BrandDark).Padding(5);
                        if (right) cell.AlignRight().Text(text).FontSize(8).Bold().FontColor(Colors.White);
                        else cell.Text(text).FontSize(8).Bold().FontColor(Colors.White);
                    }

                    HeaderCell("Sr.");
                    HeaderCell("Bill Reference");
                    HeaderCell("Supplier Inv #");
                    HeaderCell("Description / PO");
                    HeaderCell("Allocated (PKR)", true);
                });

                var desc = !string.IsNullOrWhiteSpace(payment.BillDescription)
                    ? payment.BillDescription
                    : (!string.IsNullOrWhiteSpace(payment.PurchaseOrderNumber) ? $"PO: {payment.PurchaseOrderNumber}" : "Supplier Bill Settlement");

                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(6).Text("1");
                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(6).Text(payment.InternalBillNumber).Bold();
                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(6).Text(payment.SupplierInvoiceNumber);
                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(6).Text(desc).FontColor(TextMuted);
                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(6).AlignRight().Text($"PKR {payment.AllocatedPaymentAmount:N2}").Bold();
            });

            // Amount in Words + Settlement Summary
            col.Item().PaddingTop(12).Row(row =>
            {
                row.RelativeItem(3).PaddingRight(10).Column(c =>
                {
                    c.Item().Border(0.75f).BorderColor(BorderColor).Background(BgLight).Padding(8).Column(w =>
                    {
                        w.Item().Text("AMOUNT IN WORDS").FontSize(7.5f).Bold().FontColor(TextMuted);
                        w.Item().PaddingTop(2).Text(payment.AmountInWords).FontSize(9f).Bold().FontColor(BrandDark);
                    });

                    if (!string.IsNullOrWhiteSpace(payment.Notes))
                    {
                        c.Item().PaddingTop(8).Border(0.5f).BorderColor(BorderColor).Padding(6).Text(t =>
                        {
                            t.Span("Remarks: ").Bold().FontSize(8.5f);
                            t.Span(payment.Notes).FontSize(8.5f).FontColor(TextDark);
                        });
                    }
                });

                row.RelativeItem(2).Border(0.75f).BorderColor(BorderColor).Background(BgLight).Padding(8).Column(c =>
                {
                    void SummaryRow(string label, decimal amount, string? color = null, bool bold = false)
                    {
                        c.Item().PaddingVertical(2).Row(r =>
                        {
                            var lbl = r.RelativeItem().Text(label).FontSize(8f);
                            if (bold) lbl.Bold();
                            var val = r.RelativeItem().AlignRight().Text($"PKR {amount:N2}").FontSize(8.5f);
                            if (bold) val.Bold();
                            if (!string.IsNullOrEmpty(color)) val.FontColor(color);
                        });
                    }

                    SummaryRow("Original Bill Amount", payment.OriginalBillAmount);
                    SummaryRow("Prior Valid Settlements", payment.PriorSettledAmount);
                    SummaryRow(isReversed ? "Payment (Reversed)" : "This Payment Allocation", payment.AllocatedPaymentAmount, isReversed ? DangerRed : SuccessGreen, true);
                    c.Item().PaddingVertical(3).LineHorizontal(0.75f).LineColor(BorderColor);
                    SummaryRow("Bill Balance After Payment", payment.RemainingBalanceAfterPayment, BrandDark, true);
                    SummaryRow($"Live Bill Balance ({generated:dd MMM})", payment.CurrentLiveBillBalance, BrandPrimary);
                });
            });

            // Signature Lines
            col.Item().PaddingTop(32).Row(row =>
            {
                void SigBox(IContainer cell, string label, string? sub)
                {
                    cell.Column(c =>
                    {
                        c.Item().LineHorizontal(0.75f).LineColor(BorderColor);
                        c.Item().PaddingTop(4).Text(label).FontSize(8).Bold().FontColor(BrandDark);
                        if (!string.IsNullOrWhiteSpace(sub))
                            c.Item().Text(sub).FontSize(7.5f).FontColor(TextMuted);
                    });
                }

                row.RelativeItem().Element(c => SigBox(c, "Prepared By", payment.CreatedBy ?? "Finance User"));
                row.ConstantItem(24);
                row.RelativeItem().Element(c => SigBox(c, "Authorized By", "Finance Department"));
                row.ConstantItem(24);
                row.RelativeItem().Element(c => SigBox(c, "Received By", "Supplier / Representative"));
            });
        });
    }

    private static void ComposeFooter(IContainer container, FinancePaymentDetailDto payment)
    {
        container.Column(col =>
        {
            col.Item().LineHorizontal(0.5f).LineColor(BorderColor);
            col.Item().PaddingTop(4).Row(row =>
            {
                row.RelativeItem(3).Text(
                    "Internal Financial Record — This Payment Voucher is an internal accounting document and not independent proof of external bank transfer or supplier receipt.")
                    .FontSize(7f).FontColor(TextMuted);
                row.RelativeItem(1).AlignRight().Text(t =>
                {
                    t.Span("Page ").FontSize(7.5f).FontColor(TextMuted);
                    t.CurrentPageNumber().FontSize(7.5f).FontColor(TextMuted);
                    t.Span(" of ").FontSize(7.5f).FontColor(TextMuted);
                    t.TotalPages().FontSize(7.5f).FontColor(TextMuted);
                });
            });
        });
    }

    public byte[] GeneratePaymentsReportPdf(List<FinancePaymentListItemDto> payments, string filterSummary)
    {
        var generated = DateTime.UtcNow + CustomerLedgerBuilder.BusinessUtcOffset;
        var branding = ResolveCurrentBranding();
        var logo = (branding != null && branding.ShowHeaderLogo && branding.HeaderLogoBytes != null && branding.HeaderLogoBytes.Length > 0)
            ? branding.HeaderLogoBytes
            : null;
        var companyName = (branding != null && branding.ShowCompanyName && !string.IsNullOrWhiteSpace(branding.CompanyName))
            ? branding.CompanyName
            : null;
        var totalGross = Math.Round(payments.Sum(p => p.Amount), 2);
        var totalReversed = Math.Round(payments.Sum(p => p.ReversalAmount), 2);
        var totalNet = Math.Round(payments.Sum(p => p.NetEffectiveAmount), 2);

        var doc = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4.Landscape());
                page.Margin(24, Unit.Point);
                page.DefaultTextStyle(x => x.FontFamily(Fonts.Arial).FontSize(8.5f).FontColor(TextDark));

                page.Header().Column(col =>
                {
                    col.Item().Row(row =>
                    {
                        row.RelativeItem(3).Row(b =>
                        {
                            if (logo != null) b.ConstantItem(60).PaddingRight(8).Image(logo).FitArea();
                            b.RelativeItem().Column(c =>
                            {
                                if (!string.IsNullOrWhiteSpace(companyName))
                                    c.Item().Text(companyName).FontSize(14).Bold().FontColor(BrandDark);
                                c.Item().Text("Printing & Packaging Management").FontSize(7.5f).FontColor(TextMuted);
                                c.Item().Text("Finance Department — Purchases & Payables").FontSize(7.5f).FontColor(BrandPrimary);
                            });
                        });
                        row.RelativeItem(2).AlignRight().Column(c =>
                        {
                            c.Item().Text("SUPPLIER PAYMENTS REPORT").FontSize(13).Bold().FontColor(BrandDark);
                            c.Item().Text($"Scope: {filterSummary}").FontSize(8f).FontColor(TextMuted);
                            c.Item().Text($"Generated: {generated:dd MMM yyyy HH:mm} PKT ({payments.Count} records)").FontSize(7.5f).FontColor(TextMuted);
                        });
                    });
                    col.Item().PaddingTop(6).LineHorizontal(1f).LineColor(BrandPrimary);
                });

                page.Content().PaddingTop(8).Column(col =>
                {
                    col.Item().Border(0.75f).BorderColor(BorderColor).Background(BgLight).Padding(7).Row(r =>
                    {
                        r.RelativeItem().Text($"Gross Recorded: PKR {totalGross:N2}").Bold();
                        r.RelativeItem().AlignCenter().Text($"Reversed: PKR {totalReversed:N2}").FontColor(DangerRed);
                        r.RelativeItem().AlignRight().Text($"Net Effective Settled: PKR {totalNet:N2}").Bold().FontColor(SuccessGreen);
                    });

                    col.Item().PaddingTop(8).Table(table =>
                    {
                        table.ColumnsDefinition(cols =>
                        {
                            cols.ConstantColumn(80);
                            cols.ConstantColumn(60);
                            cols.RelativeColumn(2.2f);
                            cols.ConstantColumn(75);
                            cols.ConstantColumn(70);
                            cols.RelativeColumn(1.5f);
                            cols.RelativeColumn(1.5f);
                            cols.ConstantColumn(80);
                            cols.ConstantColumn(55);
                        });

                        table.Header(h =>
                        {
                            void HCell(string text, bool right = false)
                            {
                                var c = h.Cell().Background(BrandDark).Padding(5);
                                if (right) c.AlignRight().Text(text).FontSize(7.5f).Bold().FontColor(Colors.White);
                                else c.Text(text).FontSize(7.5f).Bold().FontColor(Colors.White);
                            }
                            HCell("Payment #");
                            HCell("Date");
                            HCell("Supplier");
                            HCell("Bill #");
                            HCell("Method");
                            HCell("Paying Account");
                            HCell("Transaction Ref");
                            HCell("Amount (PKR)", true);
                            HCell("Status");
                        });

                        if (payments.Count == 0)
                        {
                            table.Cell().ColumnSpan(9).BorderBottom(0.5f).BorderColor(BorderColor).Padding(10)
                                .AlignCenter().Text("No supplier payments found for the selected criteria.").FontColor(TextMuted);
                        }
                        else
                        {
                            foreach (var p in payments)
                            {
                                var dt = p.PaymentDate + CustomerLedgerBuilder.BusinessUtcOffset;
                                var isRev = string.Equals(p.Status, "Reversed", StringComparison.OrdinalIgnoreCase);
                                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.PaymentNumber).Bold();
                                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text($"{dt:dd MMM yyyy}");
                                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.SupplierName);
                                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.InternalBillNumber);
                                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.PaymentMethod);
                                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.PaymentAccountReference ?? "—").FontColor(TextMuted);
                                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).Text(p.TransactionReference ?? "—").FontColor(TextMuted);
                                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4).AlignRight()
                                    .Text($"{p.Amount:N2}").Bold().FontColor(isRev ? DangerRed : TextDark);
                                table.Cell().BorderBottom(0.5f).BorderColor(BorderColor).Padding(4)
                                    .Text(p.Status).Bold().FontColor(isRev ? DangerRed : SuccessGreen);
                            }
                        }
                    });
                });

                page.Footer().Row(r =>
                {
                    r.RelativeItem().Text("Supplier Payments Financial Report").FontSize(7f).FontColor(TextMuted);
                    r.RelativeItem().AlignRight().Text(t =>
                    {
                        t.Span("Page ").FontSize(7f).FontColor(TextMuted);
                        t.CurrentPageNumber().FontSize(7f).FontColor(TextMuted);
                        t.Span(" of ").FontSize(7f).FontColor(TextMuted);
                        t.TotalPages().FontSize(7f).FontColor(TextMuted);
                    });
                });
            });
        });

        return doc.GeneratePdf();
    }
}
