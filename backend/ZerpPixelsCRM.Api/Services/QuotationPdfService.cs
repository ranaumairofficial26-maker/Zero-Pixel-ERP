using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using ZerpPixelsCRM.Api.Entities;

namespace ZerpPixelsCRM.Api.Services;

public class QuotationPdfService
{
    private static readonly string BrandPrimary = "#0099DD";
    private static readonly string TextDark = "#1E293B";
    private static readonly string TextMuted = "#64748B";
    private static readonly string BorderColor = "#E2E8F0";
    private static readonly string BgLight = "#F8FAFC";
    private static byte[]? _cachedLogoBytes;
    private static byte[]? _cachedSignatureBytes;

    private static byte[]? GetSignatureBytes()
    {
        if (_cachedSignatureBytes != null) return _cachedSignatureBytes;

        var paths = new[]
        {
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Assets", "zeropixel_signature.png"),
            Path.Combine(Directory.GetCurrentDirectory(), "Assets", "zeropixel_signature.png"),
            Path.Combine(Directory.GetCurrentDirectory(), "backend", "ZerpPixelsCRM.Api", "Assets", "zeropixel_signature.png"),
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "..", "..", "Assets", "zeropixel_signature.png")
        };

        foreach (var p in paths)
        {
            try
            {
                if (File.Exists(p))
                {
                    _cachedSignatureBytes = File.ReadAllBytes(p);
                    return _cachedSignatureBytes;
                }
            }
            catch {}
        }
        return null;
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
            catch {}
        }
        return null;
    }

    static QuotationPdfService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public byte[] GenerateQuotationPdf(Quotation quotation, QuotationRevision revision, CompanyBrandingProfile? branding = null)
    {
        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(35, Unit.Point);
                page.DefaultTextStyle(x => x.FontFamily(Fonts.Arial).FontSize(9.5f).FontColor(TextDark));

                page.Header().Element(c => ComposeHeader(c, quotation, revision, branding));
                page.Content().Element(c => ComposeContent(c, quotation, revision));
                page.Footer().Element(c => ComposeFooter(c, quotation, branding));
            });
        });

        return document.GeneratePdf();
    }

    private void ComposeHeader(IContainer container, Quotation quotation, QuotationRevision revision, CompanyBrandingProfile? branding)
    {
        var isAdminDoc = !quotation.CreatedByUserId.HasValue || quotation.CreatedByUserId == 1;
        var useCustom = branding != null && branding.ApplyToQuotations;

        container.Column(col =>
        {
            col.Item().Row(row =>
            {
                // Left: Workspace-Specific Company Branding
                row.RelativeItem().Column(brandCol =>
                {
                    if (useCustom)
                    {
                        if (branding!.ShowHeaderLogo && branding.HeaderLogoBytes != null && branding.HeaderLogoBytes.Length > 0)
                        {
                            var wMm = (float)Math.Clamp(branding.HeaderLogoDisplayWidthMm, 10m, 110m);
                            var hMm = (float)Math.Clamp(branding.HeaderLogoDisplayHeightMm, 8m, 45m);
                            brandCol.Item()
                                .MaxWidth(wMm, Unit.Millimetre)
                                .MaxHeight(hMm, Unit.Millimetre)
                                .Image(branding.HeaderLogoBytes)
                                .FitArea();
                        }

                        if (branding.ShowCompanyName && !string.IsNullOrWhiteSpace(branding.CompanyName))
                        {
                            brandCol.Item().PaddingTop(3).Text(branding.CompanyName).FontSize(15).Bold().FontColor(TextDark);
                        }

                        if (branding.ShowCompanyContact)
                        {
                            if (!string.IsNullOrWhiteSpace(branding.CompanyAddress))
                                brandCol.Item().PaddingTop(1).Text(branding.CompanyAddress).FontSize(8.2f).FontColor(TextMuted);

                            var contactParts = new List<string>();
                            if (!string.IsNullOrWhiteSpace(branding.CompanyPhone)) contactParts.Add(branding.CompanyPhone);
                            if (!string.IsNullOrWhiteSpace(branding.CompanyEmail)) contactParts.Add(branding.CompanyEmail);
                            if (!string.IsNullOrWhiteSpace(branding.CompanyWebsite)) contactParts.Add(branding.CompanyWebsite);
                            if (contactParts.Count > 0)
                                brandCol.Item().PaddingTop(1).Text(string.Join("  |  ", contactParts)).FontSize(8f).FontColor(TextMuted);

                            var regParts = new List<string>();
                            if (!string.IsNullOrWhiteSpace(branding.NtnNumber)) regParts.Add($"NTN: {branding.NtnNumber}");
                            if (!string.IsNullOrWhiteSpace(branding.StrnNumber)) regParts.Add($"STRN: {branding.StrnNumber}");
                            if (regParts.Count > 0)
                                brandCol.Item().PaddingTop(1).Text(string.Join("  |  ", regParts)).FontSize(7.8f).SemiBold().FontColor(TextDark);
                        }
                    }
                    else if (isAdminDoc && branding == null)
                    {
                        var logoBytes = GetLogoBytes();
                        if (logoBytes != null && logoBytes.Length > 0)
                        {
                            brandCol.Item().MaxWidth(185).Image(logoBytes).UseOriginalImage();
                        }
                        else
                        {
                            brandCol.Item().Row(r =>
                            {
                                r.AutoItem().Text("Zero Pixel ").FontSize(20).Bold().FontColor(TextDark);
                                r.AutoItem().Background(BrandPrimary).PaddingVertical(2).PaddingHorizontal(6).Text("ERP").FontSize(11).Bold().FontColor(Colors.White);
                            });
                            brandCol.Item().PaddingTop(2).Text("Global Perspective, Local Expertise").FontSize(8.5f).FontColor(TextMuted);
                        }
                    }
                });

                // Right: Document Title & Metadata
                row.RelativeItem().AlignRight().Column(metaCol =>
                {
                    metaCol.Item().Text("QUOTATION").FontSize(22).Bold().FontColor(BrandPrimary);
                    metaCol.Item().PaddingTop(4).Row(r =>
                    {
                        r.AutoItem().Text("Quote #: ").Bold();
                        r.AutoItem().Text(quotation.QuotationNumber);
                    });
                    metaCol.Item().Row(r =>
                    {
                        r.AutoItem().Text("Revision: ").Bold();
                        r.AutoItem().Text($"Rev {revision.RevisionNumber}");
                    });
                    metaCol.Item().Row(r =>
                    {
                        r.AutoItem().Text("Date: ").Bold();
                        r.AutoItem().Text(revision.QuotationDate.ToString("dd MMM yyyy"));
                    });
                    metaCol.Item().Row(r =>
                    {
                        r.AutoItem().Text("Valid Until: ").Bold();
                        r.AutoItem().Text(revision.ValidUntil.ToString("dd MMM yyyy"));
                    });
                });
            });

            col.Item().PaddingVertical(10).LineHorizontal(1).LineColor(BorderColor);
        });
    }

    private void ComposeContent(IContainer container, Quotation quotation, QuotationRevision revision)
    {
        container.Column(col =>
        {
            // Customer Snapshot Box
            col.Item().Row(row =>
            {
                row.RelativeItem(3).Border(1).BorderColor(BorderColor).Background(BgLight).Padding(10).Column(c =>
                {
                    c.Item().Text("QUOTATION FOR").FontSize(8).Bold().FontColor(BrandPrimary);
                    c.Item().PaddingTop(3).Text(quotation.CustomerName).FontSize(12).Bold().FontColor(TextDark);
                    if (!string.IsNullOrWhiteSpace(quotation.ContactPerson))
                    {
                        c.Item().Text($"Attention: {quotation.ContactPerson}").FontSize(9).FontColor(TextDark);
                    }
                    c.Item().Text($"Phone: {quotation.CustomerPhone}").FontSize(9).FontColor(TextDark);
                    if (!string.IsNullOrWhiteSpace(quotation.CustomerEmail))
                    {
                        c.Item().Text($"Email: {quotation.CustomerEmail}").FontSize(8.5f).FontColor(TextMuted);
                    }
                    if (!string.IsNullOrWhiteSpace(quotation.CustomerAddress))
                    {
                        c.Item().Text($"Address: {quotation.CustomerAddress}").FontSize(8.5f).FontColor(TextMuted);
                    }
                });

                row.Spacing(15);

                row.RelativeItem(2).Border(1).BorderColor(BorderColor).Background(BgLight).Padding(10).Column(c =>
                {
                    c.Item().Text("PROJECT DETAILS").FontSize(8).Bold().FontColor(BrandPrimary);
                    c.Item().PaddingTop(3).Row(r =>
                    {
                        r.AutoItem().Text("Type: ").Bold().FontSize(8.5f);
                        r.AutoItem().Text(quotation.QuotationType).FontSize(8.5f);
                    });
                    c.Item().Row(r =>
                    {
                        r.AutoItem().Text("Currency: ").Bold().FontSize(8.5f);
                        r.AutoItem().Text(quotation.Currency).FontSize(8.5f);
                    });
                    c.Item().Row(r =>
                    {
                        r.AutoItem().Text("Total Items: ").Bold().FontSize(8.5f);
                        r.AutoItem().Text(revision.Items.Count.ToString()).FontSize(8.5f);
                    });
                });
            });

            col.Item().PaddingTop(15);

            // Items Table
            col.Item().Table(table =>
            {
                table.ColumnsDefinition(columns =>
                {
                    columns.ConstantColumn(25); // #
                    columns.RelativeColumn(3);  // Product & Description
                    columns.RelativeColumn(3);  // Specifications
                    columns.ConstantColumn(45); // Qty
                    columns.ConstantColumn(40); // Unit
                    columns.ConstantColumn(75); // Rate
                    columns.ConstantColumn(80); // Total
                });

                // Table Header
                table.Header(header =>
                {
                    header.Cell().Background(BrandPrimary).Padding(5).Text("#").Bold().FontColor(Colors.White);
                    header.Cell().Background(BrandPrimary).Padding(5).Text("Product / Service").Bold().FontColor(Colors.White);
                    header.Cell().Background(BrandPrimary).Padding(5).Text("Specifications").Bold().FontColor(Colors.White);
                    header.Cell().Background(BrandPrimary).Padding(5).AlignRight().Text("Qty").Bold().FontColor(Colors.White);
                    header.Cell().Background(BrandPrimary).Padding(5).AlignCenter().Text("Unit").Bold().FontColor(Colors.White);
                    header.Cell().Background(BrandPrimary).Padding(5).AlignRight().Text("Rate (PKR)").Bold().FontColor(Colors.White);
                    header.Cell().Background(BrandPrimary).Padding(5).AlignRight().Text("Total (PKR)").Bold().FontColor(Colors.White);
                });

                // Table Rows
                int index = 1;
                foreach (var item in revision.Items.OrderBy(i => i.SortOrder).ThenBy(i => i.ItemId))
                {
                    var bg = index % 2 == 0 ? BgLight : "#FFFFFF";

                    table.Cell().Background(bg).Padding(5).Text(index.ToString());
                    table.Cell().Background(bg).Padding(5).Column(pc =>
                    {
                        pc.Item().Text(item.ProductName).Bold();
                        if (!string.IsNullOrWhiteSpace(item.ServiceCategory))
                        {
                            pc.Item().Text($"Service: {item.ServiceCategory}").FontSize(7.5f).Bold().FontColor(BrandPrimary);
                        }
                        if (!string.IsNullOrWhiteSpace(item.Description))
                        {
                            pc.Item().Text(item.Description).FontSize(8).FontColor(TextMuted);
                        }
                    });

                    // Build Specs string
                    table.Cell().Background(bg).Padding(5).Column(sc =>
                    {
                        if (!string.IsNullOrWhiteSpace(item.ServiceCategory))
                        {
                            sc.Item().Text(item.ServiceCategory).FontSize(8).Bold().FontColor(BrandPrimary);

                            if (!string.IsNullOrWhiteSpace(item.ServiceDetails))
                            {
                                try
                                {
                                    using var jsonDoc = System.Text.Json.JsonDocument.Parse(item.ServiceDetails);
                                    var root = jsonDoc.RootElement;

                                    if (item.ServiceCategory == "Website" || item.ServiceCategory.Contains("Web", StringComparison.OrdinalIgnoreCase))
                                    {
                                        if (root.TryGetProperty("pagesCount", out var pages))
                                        {
                                            sc.Item().Text($"Pages: {pages}").FontSize(7.5f).Bold();
                                        }
                                    }
                                    else if (item.ServiceCategory == "Marketing")
                                    {
                                        var mktSpecs = new List<string>();
                                        if (root.TryGetProperty("postsCount", out var posts) && posts.GetInt32() > 0)
                                            mktSpecs.Add($"{posts} Posts");
                                        if (root.TryGetProperty("videoCount", out var vids) && vids.GetInt32() > 0)
                                            mktSpecs.Add($"{vids} Videos");
                                        if (mktSpecs.Count > 0)
                                            sc.Item().Text(string.Join(" | ", mktSpecs)).FontSize(7.5f).Bold();
                                    }
                                }
                                catch
                                {
                                    // ignore JSON parse errors in PDF rendering
                                }
                            }

                            if (!string.IsNullOrWhiteSpace(item.Description))
                            {
                                sc.Item().Text(item.Description).FontSize(7.5f).FontColor(TextMuted);
                            }
                            return;
                        }

                        var specs = new List<string>();
                        if (!string.IsNullOrWhiteSpace(item.SizeDimensions)) specs.Add($"Size: {item.SizeDimensions}");
                        if (!string.IsNullOrWhiteSpace(item.Material)) specs.Add($"Material: {item.Material}");
                        if (!string.IsNullOrWhiteSpace(item.Gsm)) specs.Add($"GSM: {item.Gsm}");
                        if (!string.IsNullOrWhiteSpace(item.PrintingColor)) specs.Add($"Color: {item.PrintingColor}");
                        if (!string.IsNullOrWhiteSpace(item.Finishing)) specs.Add($"Finish: {item.Finishing}");

                        if (specs.Count > 0)
                        {
                            sc.Item().Text(string.Join(" | ", specs)).FontSize(8);
                        }
                        else
                        {
                            sc.Item().Text("Standard").FontSize(8).FontColor(TextMuted);
                        }
                    });

                    table.Cell().Background(bg).Padding(5).AlignRight().Text(item.Quantity.ToString("N0"));
                    table.Cell().Background(bg).Padding(5).AlignCenter().Text(item.Unit);
                    table.Cell().Background(bg).Padding(5).AlignRight().Text(item.UnitPrice.ToString("N2"));
                    table.Cell().Background(bg).Padding(5).AlignRight().Text(item.LineTotal.ToString("N2")).Bold();

                    index++;
                }
            });

            col.Item().PaddingTop(12);

            // Financial Summary Section (Right-aligned)
            col.Item().Row(row =>
            {
                // Left: Notes / Terms
                row.RelativeItem(3).Column(notesCol =>
                {
                    if (!string.IsNullOrWhiteSpace(revision.CustomerNotes))
                    {
                        notesCol.Item().Text("Customer Notes:").Bold().FontSize(8.5f);
                        notesCol.Item().PaddingTop(2).Text(revision.CustomerNotes).FontSize(8).FontColor(TextMuted);
                    }

                    notesCol.Item().PaddingTop(6).Text("Terms & Conditions:").Bold().FontSize(8.5f);
                    const string standardTerms =
                        "1. All creative tasks price are valid for 1 month.\n" +
                        "2. All printing tasks price are valid till subject to the paper rate change.\n" +
                        "3. We will revise our agreement details mutually if further revisions/iterations are required or any changes are required which might have any effect on time and cost.\n" +
                        "4. Payment will be made according to the following schedule:\n" +
                        "   a: 50% at the time of contract signing/order placement\n" +
                        "   b: 50% at the time of final delivery/before delivery\n" +
                        "5. Taxes are applicable as per the tangible/intangible (after discussion)\n" +
                        "6. The time duration for current task is as agreed working days on call\n" +
                        "7. Work will be started after confirmation of P.O with advance payment";
                    var isAdminQuotation = !quotation.CreatedByUserId.HasValue || quotation.CreatedByUserId == 1;
                    var resolvedTerms = !string.IsNullOrWhiteSpace(revision.TermsAndConditions)
                        ? revision.TermsAndConditions
                        : (isAdminQuotation ? standardTerms : string.Empty);
                    if (!string.IsNullOrWhiteSpace(resolvedTerms))
                    {
                        notesCol.Item().PaddingTop(2).Text(resolvedTerms).FontSize(7.8f).LineHeight(1.25f).FontColor(TextMuted);
                    }
                });

                row.Spacing(20);

                // Right: Financials (AlignTop keeps box compact instead of stretching to match Terms height)
                row.RelativeItem(2).AlignTop().Border(1).BorderColor(BorderColor).Background(BgLight).Padding(8).Column(calcCol =>
                {
                    calcCol.Item().Row(r =>
                    {
                        r.RelativeItem().Text("Subtotal:").FontSize(9);
                        r.RelativeItem().AlignRight().Text($"{quotation.Currency} {revision.Subtotal:N2}").FontSize(9);
                    });

                    if (revision.DiscountAmount > 0)
                    {
                        calcCol.Item().PaddingTop(3).Row(r =>
                        {
                            var discLabel = revision.DiscountType == "Percentage"
                                ? $"Discount ({revision.DiscountValue:0.##}%):"
                                : "Discount (Fixed):";
                            r.RelativeItem().Text(discLabel).FontSize(9).FontColor(Colors.Red.Darken2);
                            r.RelativeItem().AlignRight().Text($"-{quotation.Currency} {revision.DiscountAmount:N2}").FontSize(9).FontColor(Colors.Red.Darken2);
                        });
                    }

                    if (revision.TaxRate > 0)
                    {
                        calcCol.Item().PaddingTop(3).Row(r =>
                        {
                            r.RelativeItem().Text($"Tax ({revision.TaxRate:0.##}%):").FontSize(9);
                            r.RelativeItem().AlignRight().Text($"+{quotation.Currency} {revision.TaxAmount:N2}").FontSize(9);
                        });
                    }

                    calcCol.Item().PaddingVertical(4).LineHorizontal(1).LineColor(BorderColor);

                    calcCol.Item().Row(r =>
                    {
                        r.RelativeItem().Text("Grand Total:").FontSize(11).Bold().FontColor(BrandPrimary);
                        r.RelativeItem().AlignRight().Text($"{quotation.Currency} {revision.GrandTotal:N2}").FontSize(12).Bold().FontColor(BrandPrimary);
                    });
                });
            });
        });
    }

    private void ComposeFooter(IContainer container, Quotation quotation, CompanyBrandingProfile? branding)
    {
        var isAdminDoc = !quotation.CreatedByUserId.HasValue || quotation.CreatedByUserId == 1;
        var useCustom = branding != null && branding.ApplyToQuotations;

        container.Column(col =>
        {
            // Bottom-Left Branding Block: Footer Logo / Stamp + Authorized Signature + Person/Designation
            col.Item().PaddingBottom(6).AlignLeft().Column(sigCol =>
            {
                if (useCustom)
                {
                    var showStamp = branding!.ShowFooterStamp && branding.FooterStampBytes != null && branding.FooterStampBytes.Length > 0;
                    var showSig = branding.ShowAuthorizedSignature && branding.SignatureBytes != null && branding.SignatureBytes.Length > 0;
                    var showName = branding.ShowAuthorizedPersonName && !string.IsNullOrWhiteSpace(branding.AuthorizedPersonName);
                    var showDesig = branding.ShowDesignation && !string.IsNullOrWhiteSpace(branding.AuthorizedPersonDesignation);

                    if (showStamp || showSig)
                    {
                        sigCol.Item().AlignLeft().Row(imgRow =>
                        {
                            if (showStamp)
                            {
                                var sw = (float)Math.Clamp(branding.FooterStampDisplayWidthMm, 10m, 60m);
                                var sh = (float)Math.Clamp(branding.FooterStampDisplayHeightMm, 10m, 45m);
                                imgRow.AutoItem().PaddingRight(12)
                                    .MaxWidth(sw, Unit.Millimetre)
                                    .MaxHeight(sh, Unit.Millimetre)
                                    .Image(branding.FooterStampBytes!)
                                    .FitArea();
                            }
                            if (showSig)
                            {
                                var sigW = (float)Math.Clamp(branding.SignatureDisplayWidthMm, 15m, 80m);
                                var sigH = (float)Math.Clamp(branding.SignatureDisplayHeightMm, 8m, 35m);
                                imgRow.AutoItem()
                                    .MaxWidth(sigW, Unit.Millimetre)
                                    .MaxHeight(sigH, Unit.Millimetre)
                                    .Image(branding.SignatureBytes!)
                                    .FitArea();
                            }
                        });
                    }

                    if (showName)
                        sigCol.Item().PaddingTop(3).Text(branding.AuthorizedPersonName!).Bold().FontSize(8.5f).FontColor(TextDark);
                    if (showDesig)
                        sigCol.Item().Text(branding.AuthorizedPersonDesignation!).FontSize(7.8f).FontColor(TextMuted);
                }
                else if (isAdminDoc && branding == null)
                {
                    var sigBytes = GetSignatureBytes();
                    if (sigBytes != null && sigBytes.Length > 0)
                    {
                        sigCol.Item().AlignLeft().MaxWidth(120).Image(sigBytes).UseOriginalImage();
                    }
                    else
                    {
                        sigCol.Item().AlignLeft().Text("ZERO PIXEL").FontSize(11).Bold().FontColor(BrandPrimary);
                    }
                }
            });

            var disclaimer = useCustom
                ? (branding!.ShowFooterDisclaimer && !string.IsNullOrWhiteSpace(branding.FooterDisclaimer)
                    ? branding.FooterDisclaimer.Trim()
                    : null)
                : (isAdminDoc && branding == null
                    ? "This signature is valid for this digitally generated document only and is not authorized for any other use."
                    : null);

            col.Item().LineHorizontal(1).LineColor(BorderColor);
            col.Item().PaddingTop(5).Row(row =>
            {
                if (!string.IsNullOrWhiteSpace(disclaimer))
                {
                    row.RelativeItem(4)
                        .Text(disclaimer)
                        .FontSize(7.8f)
                        .SemiBold()
                        .FontColor("#334155");
                }
                else
                {
                    row.RelativeItem(4);
                }
                row.RelativeItem(1).AlignRight().Text(text =>
                {
                    text.Span("Page ").FontSize(7.5f).FontColor(TextMuted);
                    text.CurrentPageNumber().FontSize(7.5f).FontColor(TextMuted);
                    text.Span(" of ").FontSize(7.5f).FontColor(TextMuted);
                    text.TotalPages().FontSize(7.5f).FontColor(TextMuted);
                });
            });
        });
    }
}
