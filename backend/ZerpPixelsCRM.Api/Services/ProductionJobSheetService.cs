using Microsoft.EntityFrameworkCore;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Entities;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Repositories.Interfaces;

namespace ZerpPixelsCRM.Api.Services;

public class ProductionJobSheetService : IProductionJobSheetService
{
    private const long MaximumJobSheetId = 70;
    private readonly IProductionJobSheetRepository _repo;
    private readonly IProductionProcessRateRepository _rateRepo;
    private readonly IProductionJobSheetDataRepository _db;

    public ProductionJobSheetService(
        IProductionJobSheetRepository repo,
        IProductionProcessRateRepository rateRepo,
        IProductionJobSheetDataRepository db)
    {
        _repo = repo;
        _rateRepo = rateRepo;
        _db = db;
    }

    public async Task<IEnumerable<ProductionJobSheetDto>> GetAllAsync(string? search = null)
    {
        var list = await _repo.GetAllAsync(search);
        return list.Select(MapToDto);
    }

    public async Task<ProductionJobSheetDto?> GetByIdAsync(long id)
    {
        var sheet = await _repo.GetByIdAsync(id);
        return sheet != null ? MapToDto(sheet) : null;
    }

    public async Task<ProductionJobSheetDto> SaveAsync(SaveProductionJobSheetDto dto, long? id = null)
    {
        if (dto.PrintingStartDate.HasValue && dto.PrintingCompletionDate.HasValue &&
            dto.PrintingCompletionDate.Value.Date < dto.PrintingStartDate.Value.Date)
        {
            throw new ArgumentException("Printing Completion Date cannot be earlier than Printing Start Date.");
        }

        ProductionJobSheet sheet;

        if (id.HasValue && id.Value > 0)
        {
            sheet = await _repo.GetByIdAsync(id.Value)
                ?? throw new KeyNotFoundException($"Production Job Sheet with ID {id.Value} not found.");

            ApplyDtoToEntity(dto, sheet);
            sheet = await _repo.UpdateAsync(sheet);
        }
        else
        {
            var existing = await _repo.GetByJobCardNumberAsync(dto.JobCardNumber);
            if (existing != null)
            {
                ApplyDtoToEntity(dto, existing);
                sheet = await _repo.UpdateAsync(existing);
            }
            else
            {
                var jobSheetLimitReached = await _db.ProductionJobSheets
                    .IgnoreQueryFilters()
                    .AnyAsync(s => s.Id >= MaximumJobSheetId);
                if (jobSheetLimitReached)
                {
                    throw new ArgumentException(
                        $"Production Job Sheet limit reached. New Job Sheets cannot be added after ID {MaximumJobSheetId}.");
                }

                sheet = new ProductionJobSheet();
                ApplyDtoToEntity(dto, sheet);
                sheet = await _repo.AddAsync(sheet);
            }
        }

        return MapToDto(sheet);
    }

    public async Task<bool> DeleteAsync(long id)
    {
        return await _repo.DeleteAsync(id);
    }

    public async Task SeedDefaultRatesAsync()
    {
        var now = DateTime.UtcNow;
        var src = "Default ERP Estimate (Editable)";
        var defaults = new List<ProductionProcessRate>
        {
            // 2.2 Printing Colors (illustrative per 1,000 press sheets, single-side reference only)
            new() { Process = "PrintingColor", OptionKey = "1 Color", OptionLabel = "1 Color", Price = 500m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },
            new() { Process = "PrintingColor", OptionKey = "2 Colors", OptionLabel = "2 Colors", Price = 1000m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 2 },
            new() { Process = "PrintingColor", OptionKey = "3 Colors", OptionLabel = "3 Colors", Price = 1500m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 3 },
            new() { Process = "PrintingColor", OptionKey = "4 Colors", OptionLabel = "4 Colors (CMYK)", Price = 2000m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 4 },
            new() { Process = "PrintingColor", OptionKey = "5 Colors", OptionLabel = "5 Colors", Price = 2500m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 5 },
            new() { Process = "PrintingColor", OptionKey = "6 Colors", OptionLabel = "6 Colors", Price = 3000m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 6 },
            new() { Process = "PrintingColor", OptionKey = "7 Colors", OptionLabel = "7 Colors", Price = 3500m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 7 },
            new() { Process = "PrintingColor", OptionKey = "8 Colors", OptionLabel = "8 Colors", Price = 4000m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 8 },
            new() { Process = "PrintingColor", OptionKey = "9 Colors", OptionLabel = "9 Colors", Price = 4500m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 9 },
            new() { Process = "PrintingColor", OptionKey = "10 Colors", OptionLabel = "10 Colors", Price = 5000m, PricingUnit = "1,000 Sheets", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 10 },

            // Spot color surcharge (multiplied by the selected spot-color count)
            new() { Process = "SpotColor", OptionKey = "Per Color", OptionLabel = "Spot Color", Price = 1000m, PricingUnit = "Color", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },
            new() { Process = "GroundColor", OptionKey = "Per Color", OptionLabel = "Ground Color", Price = 2000m, PricingUnit = "Color", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },

            // 2.4 Printing Methods
            new() { Process = "PrintingMethod", OptionKey = "Offset Printing", OptionLabel = "Offset Printing", Price = 350m, PricingUnit = "Color Rate Unit", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },
            new() { Process = "PrintingMethod", OptionKey = "Digital Printing B&W", OptionLabel = "Digital Printing B&W", Price = 12m, PricingUnit = "A4 Side", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 2 },
            new() { Process = "PrintingMethod", OptionKey = "Digital Printing Color", OptionLabel = "Digital Printing Color", Price = 40m, PricingUnit = "A4 Side", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 3 },
            new() { Process = "PrintingMethod", OptionKey = "Screen Printing", OptionLabel = "Screen Printing", Price = 30m, PricingUnit = "Impression", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 4 },

            // 2.6 Operator Labour (optional separate shift rate)
            new() { Process = "OperatorLabour", OptionKey = "Shift", OptionLabel = "Operator Labour (8-hr Shift)", Price = 2000m, PricingUnit = "Shift", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },

            // 3.1 Lamination (Gloss Rs. 2.75 & Matte Rs. 3.25 per square foot)
            new() { Process = "Lamination", OptionKey = "None", OptionLabel = "None", Price = 0m, PricingUnit = "Sq. Unit", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },
            new() { Process = "Lamination", OptionKey = "Gloss", OptionLabel = "Gloss Lamination", Price = 2.75m, PricingUnit = "Sq. Ft.", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 2 },
            new() { Process = "Lamination", OptionKey = "Matte", OptionLabel = "Matte Lamination", Price = 3.25m, PricingUnit = "Sq. Ft.", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 3 },
            new() { Process = "Lamination", OptionKey = "Soft Touch", OptionLabel = "Soft Touch Lamination", Price = 7m, PricingUnit = "Sq. Ft.", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 4 },
            new() { Process = "Lamination", OptionKey = "Velvet", OptionLabel = "Velvet Lamination", Price = 9m, PricingUnit = "Sq. Ft.", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 5 },

            // Die & Block Making
            new() { Process = "DieBlockMaking", OptionKey = "Die Making Computerized", OptionLabel = "Die Making Computerized", Price = 6m, PricingUnit = "Sq. In.", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },
            new() { Process = "DieBlockMaking", OptionKey = "Die Making Manual", OptionLabel = "Die Making Manual", Price = 6m, PricingUnit = "Sq. In.", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 2 },
            new() { Process = "DieBlockMaking", OptionKey = "Silver Block", OptionLabel = "Silver Block", Price = 80m, PricingUnit = "Sq. In.", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 3 },
            new() { Process = "DieBlockMaking", OptionKey = "Block Making", OptionLabel = "Block Making", Price = 0m, PricingUnit = "Job", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 4 },
            new() { Process = "DieBlockMaking", OptionKey = "Rubber Block", OptionLabel = "Rubber Block", Price = 0m, PricingUnit = "Job", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 5 },
            new() { Process = "DieBlockMaking", OptionKey = "Die Punching", OptionLabel = "Die Punching", Price = 0m, PricingUnit = "Job", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 6 },

            // 3.2 Die Cutting
            new() { Process = "DieCutting", OptionKey = "Not Required", OptionLabel = "Not Required", Price = 0m, PricingUnit = "Piece", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },
            new() { Process = "DieCutting", OptionKey = "Simple Die Cutting", OptionLabel = "Simple Die Cutting", Price = 2m, PricingUnit = "Piece", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 2 },
            new() { Process = "DieCutting", OptionKey = "Medium Die Cutting", OptionLabel = "Medium Die Cutting", Price = 4m, PricingUnit = "Piece", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 3 },
            new() { Process = "DieCutting", OptionKey = "Complex Die Cutting", OptionLabel = "Complex Die Cutting", Price = 8m, PricingUnit = "Piece", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 4 },
            new() { Process = "DieCutting", OptionKey = "Die Tool", OptionLabel = "New Die Tool Charge", Price = 4000m, PricingUnit = "Tool", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 5 },

            // Point 8: Binding / Finishing
            new() { Process = "Binding", OptionKey = "Plain Binding", OptionLabel = "Plain binding", Price = 20m, PricingUnit = "Book", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },
            new() { Process = "Binding", OptionKey = "Gum Binding", OptionLabel = "Gum binding", Price = 20m, PricingUnit = "Book", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 2 },
            new() { Process = "Binding", OptionKey = "Spiral Binding", OptionLabel = "Spiral Binding", Price = 40m, PricingUnit = "Book", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 3 },
            new() { Process = "Binding", OptionKey = "Hard Binding", OptionLabel = "Hard Binding", Price = 100m, PricingUnit = "Book", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 4 },
            new() { Process = "Binding", OptionKey = "Center pin", OptionLabel = "Center Pin", Price = 10m, PricingUnit = "Book", RateSource = "Admin Confirmed", EffectiveDate = now, LastUpdated = now, DisplayOrder = 5 },

            // 3.4 UV Coating
            new() { Process = "UvCoating", OptionKey = "Not Required", OptionLabel = "Not Required", Price = 0m, PricingUnit = "Sq. Ft.", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },
            new() { Process = "UvCoating", OptionKey = "Full UV Coating", OptionLabel = "Full UV Coating", Price = 5m, PricingUnit = "Sq. Ft.", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 2 },
            new() { Process = "UvCoating", OptionKey = "Spot UV Coating", OptionLabel = "Spot UV Coating", Price = 12m, PricingUnit = "Coated Sq. Ft.", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 3 },
            new() { Process = "UvCoating", OptionKey = "Raised UV", OptionLabel = "Raised UV", Price = 20m, PricingUnit = "Coated Sq. Ft.", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 4 },

            // 3.5 Packing
            new() { Process = "Packing", OptionKey = "Not Required", OptionLabel = "Not Required", Price = 0m, PricingUnit = "Bundle", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 1 },
            new() { Process = "Packing", OptionKey = "Basic Packing", OptionLabel = "Basic Packing", Price = 3m, PricingUnit = "Bundle", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 2 },
            new() { Process = "Packing", OptionKey = "Shrink Wrapping", OptionLabel = "Shrink Wrapping", Price = 10m, PricingUnit = "Bundle", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 3 },
            new() { Process = "Packing", OptionKey = "Carton Packing", OptionLabel = "Carton Packing", Price = 120m, PricingUnit = "Carton", RateSource = src, EffectiveDate = now, LastUpdated = now, DisplayOrder = 4 }
        };

        await _rateRepo.SeedMissingRatesAsync(defaults);

        var confirmedLaminationRates = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase)
        {
            ["Gloss"] = 2.75m,
            ["Matte"] = 3.25m
        };
        var laminationRates = await _db.ProductionProcessRates
            .Where(r => r.Process == "Lamination" && confirmedLaminationRates.Keys.Contains(r.OptionKey))
            .ToListAsync();
        var laminationRatesChanged = false;
        foreach (var rate in laminationRates)
        {
            var confirmedPrice = confirmedLaminationRates[rate.OptionKey];
            if (rate.Price == confirmedPrice && rate.PricingUnit == "Sq. Ft." && rate.RateSource == "Admin Confirmed")
                continue;

            rate.Price = confirmedPrice;
            rate.PricingUnit = "Sq. Ft.";
            rate.RateSource = "Admin Confirmed";
            rate.LastUpdated = now;
            laminationRatesChanged = true;
        }

        var dieBlockOrder = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase)
        {
            ["Die Making Computerized"] = 1,
            ["Die Making Manual"] = 2,
            ["Silver Block"] = 3,
            ["Block Making"] = 4,
            ["Rubber Block"] = 5,
            ["Die Punching"] = 6
        };
        var confirmedDieBlockRates = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase)
        {
            ["Die Making Computerized"] = 6m,
            ["Die Making Manual"] = 6m,
            ["Silver Block"] = 80m
        };
        var dieBlockRates = await _db.ProductionProcessRates
            .Where(r => r.Process == "DieBlockMaking" && dieBlockOrder.Keys.Contains(r.OptionKey))
            .ToListAsync();
        var dieBlockRatesChanged = false;
        foreach (var rate in dieBlockRates)
        {
            var requestedOrder = dieBlockOrder[rate.OptionKey];
            if (rate.DisplayOrder != requestedOrder)
            {
                rate.DisplayOrder = requestedOrder;
                rate.LastUpdated = now;
                dieBlockRatesChanged = true;
            }

            if (!confirmedDieBlockRates.TryGetValue(rate.OptionKey, out var requestedPrice))
                continue;
            if (rate.Price == requestedPrice && rate.PricingUnit == "Sq. In." && rate.RateSource == "Admin Confirmed")
                continue;

            rate.Price = requestedPrice;
            rate.PricingUnit = "Sq. In.";
            rate.RateSource = "Admin Confirmed";
            rate.LastUpdated = now;
            dieBlockRatesChanged = true;
        }

        var legacyBindingKeys = new[] { "None", "Perfect Binding", "Saddle Stitch", "Hardcover", "Wire-O" };
        var bindingRates = await _db.ProductionProcessRates
            .Where(r => r.Process == "Binding")
            .ToListAsync();

        var bindingRatesChanged = false;
        foreach (var legacyRate in bindingRates.Where(r => r.IsActive && legacyBindingKeys.Contains(r.OptionKey)))
        {
            legacyRate.IsActive = false;
            legacyRate.LastUpdated = now;
            bindingRatesChanged = true;
        }

        var requestedLabels = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["Plain Binding"] = "Plain binding",
            ["Gum Binding"] = "Gum binding",
            ["Spiral Binding"] = "Spiral Binding",
            ["Hard Binding"] = "Hard Binding",
            ["Center pin"] = "Center Pin"
        };
        var confirmedBindingPrices = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase)
        {
            ["Plain Binding"] = 20m,
            ["Gum Binding"] = 20m,
            ["Spiral Binding"] = 40m,
            ["Hard Binding"] = 100m,
            ["Center pin"] = 10m
        };
        foreach (var rate in bindingRates.Where(r => requestedLabels.ContainsKey(r.OptionKey)))
        {
            var requestedLabel = requestedLabels[rate.OptionKey];
            var requestedPrice = confirmedBindingPrices[rate.OptionKey];
            if (rate.OptionLabel == requestedLabel && rate.Price == requestedPrice &&
                rate.PricingUnit == "Book" && rate.RateSource == "Admin Confirmed")
                continue;

            rate.OptionLabel = requestedLabel;
            rate.Price = requestedPrice;
            rate.PricingUnit = "Book";
            rate.RateSource = "Admin Confirmed";
            rate.LastUpdated = now;
            bindingRatesChanged = true;
        }

        if (bindingRatesChanged || laminationRatesChanged || dieBlockRatesChanged)
        {
            await _db.SaveChangesAsync();
        }
    }

    public async Task<List<ProductionProcessRateDto>> GetProcessRatesAsync(bool activeOnly = true)
    {
        // Keep master rates self-healing for existing databases when a new
        // editable rate is introduced after the initial deployment.
        await SeedDefaultRatesAsync();
        var rates = await _rateRepo.GetAllAsync(activeOnly);
        return rates.Select(MapRateToDto).ToList();
    }

    public async Task<ProductionProcessRateDto> UpdateProcessRateAsync(long id, UpdateProductionProcessRateDto dto)
    {
        if (dto.Price < 0m)
            throw new ArgumentException("Rate price cannot be negative.");
        if (dto.MinimumCharge < 0m)
            throw new ArgumentException("Minimum charge cannot be negative.");

        var entity = await _rateRepo.GetByIdAsync(id)
            ?? throw new KeyNotFoundException($"Process rate with ID {id} not found.");

        entity.Price = Math.Round(dto.Price, 2, MidpointRounding.AwayFromZero);
        entity.MinimumCharge = Math.Round(dto.MinimumCharge, 2, MidpointRounding.AwayFromZero);
        if (!string.IsNullOrWhiteSpace(dto.PricingUnit))
            entity.PricingUnit = dto.PricingUnit.Trim();
        if (!string.IsNullOrWhiteSpace(dto.RateSource))
            entity.RateSource = dto.RateSource.Trim();
        entity.IsActive = dto.IsActive;
        entity.LastUpdated = DateTime.UtcNow;

        var updated = await _rateRepo.UpdateAsync(entity);
        return MapRateToDto(updated);
    }

    public async Task<ProductionProcessRateDto> CreateDieBlockMakingRateAsync(CreateDieBlockMakingRateDto dto)
    {
        var label = (dto.OptionLabel ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(label))
            throw new ArgumentException("Option name is required.");
        if (label.Length > 80)
            throw new ArgumentException("Option name cannot exceed 80 characters.");
        if (dto.Price < 0m)
            throw new ArgumentException("Rate price cannot be negative.");
        if (!string.IsNullOrWhiteSpace(dto.PricingUnit) && dto.PricingUnit.Trim().Length > 60)
            throw new ArgumentException("Pricing unit cannot exceed 60 characters.");

        var duplicate = await _db.ProductionProcessRates.FirstOrDefaultAsync(r =>
            r.Process == "DieBlockMaking" && r.OptionKey.ToLower() == label.ToLower());
        if (duplicate != null)
        {
            if (duplicate.IsActive)
                throw new ArgumentException($"Die & Block Making option '{label}' already exists.");

            duplicate.OptionLabel = label;
            duplicate.Price = Math.Round(dto.Price, 2, MidpointRounding.AwayFromZero);
            duplicate.PricingUnit = string.IsNullOrWhiteSpace(dto.PricingUnit) ? "Job" : dto.PricingUnit.Trim();
            duplicate.RateSource = "Admin Custom Rate";
            duplicate.IsActive = true;
            duplicate.LastUpdated = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return MapRateToDto(duplicate);
        }

        var nextOrder = (await _db.ProductionProcessRates
            .Where(r => r.Process == "DieBlockMaking")
            .MaxAsync(r => (int?)r.DisplayOrder) ?? 0) + 1;
        var now = DateTime.UtcNow;
        var entity = new ProductionProcessRate
        {
            Process = "DieBlockMaking",
            OptionKey = label,
            OptionLabel = label,
            Price = Math.Round(dto.Price, 2, MidpointRounding.AwayFromZero),
            PricingUnit = string.IsNullOrWhiteSpace(dto.PricingUnit) ? "Job" : dto.PricingUnit.Trim(),
            RateSource = "Admin Custom Rate",
            EffectiveDate = now,
            LastUpdated = now,
            IsActive = true,
            DisplayOrder = nextOrder
        };

        _db.ProductionProcessRates.Add(entity);
        await _db.SaveChangesAsync();
        return MapRateToDto(entity);
    }

    public async Task<bool> RemoveDieBlockMakingRateAsync(long id)
    {
        var entity = await _db.ProductionProcessRates.FirstOrDefaultAsync(r => r.Id == id);
        if (entity == null)
            return false;
        if (!entity.Process.Equals("DieBlockMaking", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Only Die & Block Making options can be removed here.");

        entity.IsActive = false;
        entity.LastUpdated = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<ProductionProcessRateDto> CreateBindingRateAsync(CreateBindingRateDto dto)
    {
        var label = (dto.OptionLabel ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(label))
            throw new ArgumentException("Option name is required.");
        if (label.Length > 80)
            throw new ArgumentException("Option name cannot exceed 80 characters.");
        if (dto.Price < 0m)
            throw new ArgumentException("Rate price cannot be negative.");
        if (!string.IsNullOrWhiteSpace(dto.PricingUnit) && dto.PricingUnit.Trim().Length > 60)
            throw new ArgumentException("Pricing unit cannot exceed 60 characters.");

        var duplicate = await _db.ProductionProcessRates.FirstOrDefaultAsync(r =>
            r.Process == "Binding" && r.OptionKey.ToLower() == label.ToLower());
        if (duplicate != null)
        {
            if (duplicate.IsActive)
                throw new ArgumentException($"Binding/Finishing option '{label}' already exists.");

            duplicate.OptionLabel = label;
            duplicate.Price = Math.Round(dto.Price, 2, MidpointRounding.AwayFromZero);
            duplicate.PricingUnit = string.IsNullOrWhiteSpace(dto.PricingUnit) ? "Book" : dto.PricingUnit.Trim();
            duplicate.RateSource = "Admin Custom Rate";
            duplicate.IsActive = true;
            duplicate.LastUpdated = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return MapRateToDto(duplicate);
        }

        var nextOrder = (await _db.ProductionProcessRates
            .Where(r => r.Process == "Binding")
            .MaxAsync(r => (int?)r.DisplayOrder) ?? 0) + 1;
        var now = DateTime.UtcNow;
        var entity = new ProductionProcessRate
        {
            Process = "Binding",
            OptionKey = label,
            OptionLabel = label,
            Price = Math.Round(dto.Price, 2, MidpointRounding.AwayFromZero),
            PricingUnit = string.IsNullOrWhiteSpace(dto.PricingUnit) ? "Book" : dto.PricingUnit.Trim(),
            RateSource = "Admin Custom Rate",
            EffectiveDate = now,
            LastUpdated = now,
            IsActive = true,
            DisplayOrder = nextOrder
        };

        _db.ProductionProcessRates.Add(entity);
        await _db.SaveChangesAsync();
        return MapRateToDto(entity);
    }

    public async Task<bool> RemoveBindingRateAsync(long id)
    {
        var entity = await _db.ProductionProcessRates.FirstOrDefaultAsync(r => r.Id == id);
        if (entity == null)
            return false;
        if (!entity.Process.Equals("Binding", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Only Binding/Finishing options can be removed here.");

        entity.IsActive = false;
        entity.LastUpdated = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<List<PaperCardPriceDto>> GetPaperCardPricesAsync()
    {
        return await _db.PrintingMaterials
            .AsNoTracking()
            .Where(m => m.IsActive)
            .OrderBy(m => m.MaterialName == "Art Paper" ? 1 : m.MaterialName == "Matt Paper" ? 2 : m.MaterialName == "Offset Paper" ? 3 : 4)
            .ThenBy(m => m.MaterialName)
            .Select(m => new PaperCardPriceDto
            {
                MaterialId = m.MaterialId,
                MaterialName = m.MaterialName,
                RatePerKg = m.DefaultRatePerKg ?? m.PacketPrice ?? 0m,
                UpdatedAt = m.UpdatedAt
            })
            .ToListAsync();
    }

    public async Task<PaperCardPriceDto> UpdatePaperCardPriceAsync(int materialId, UpdatePaperCardPriceDto dto)
    {
        if (dto.RatePerKg <= 0m)
            throw new ArgumentException("Rate per kg must be greater than zero.");

        var material = await _db.PrintingMaterials.FirstOrDefaultAsync(m => m.MaterialId == materialId)
            ?? throw new KeyNotFoundException($"Printing material with ID {materialId} not found.");

        material.DefaultRatePerKg = Math.Round(dto.RatePerKg, 2, MidpointRounding.AwayFromZero);
        material.PricingMethod = "RatePerKg";
        material.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return new PaperCardPriceDto
        {
            MaterialId = material.MaterialId,
            MaterialName = material.MaterialName,
            RatePerKg = material.DefaultRatePerKg.Value,
            UpdatedAt = material.UpdatedAt
        };
    }

    public async Task<PaperCardPriceDto> CreatePaperCardPriceAsync(CreatePaperCardPriceDto dto)
    {
        var name = (dto.MaterialName ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Paper or card name is required.");
        if (name.Length > 150)
            throw new ArgumentException("Paper or card name cannot exceed 150 characters.");
        if (dto.RatePerKg <= 0m)
            throw new ArgumentException("Rate per kg must be greater than zero.");

        var existing = await _db.PrintingMaterials.FirstOrDefaultAsync(m => m.MaterialName.ToLower() == name.ToLower());
        if (existing != null)
        {
            if (existing.IsActive)
                throw new ArgumentException($"Paper or card option '{name}' already exists.");
            existing.MaterialName = name;
            existing.DefaultRatePerKg = Math.Round(dto.RatePerKg, 2, MidpointRounding.AwayFromZero);
            existing.DefaultSheetsPerRim ??= 500;
            existing.DefaultConversionFactor ??= 3100m;
            existing.PricingMethod = "RatePerKg";
            existing.IsActive = true;
            existing.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return MapPaperCardPrice(existing);
        }

        var now = DateTime.UtcNow;
        var material = new PrintingMaterial
        {
            MaterialName = name,
            DefaultRatePerKg = Math.Round(dto.RatePerKg, 2, MidpointRounding.AwayFromZero),
            DefaultSheetsPerRim = 500,
            DefaultConversionFactor = 3100m,
            PricingMethod = "RatePerKg",
            IsActive = true,
            CreatedAt = now,
            UpdatedAt = now
        };
        _db.PrintingMaterials.Add(material);
        await _db.SaveChangesAsync();
        return MapPaperCardPrice(material);
    }

    public async Task<bool> RemovePaperCardPriceAsync(int materialId)
    {
        var material = await _db.PrintingMaterials.FirstOrDefaultAsync(m => m.MaterialId == materialId);
        if (material == null) return false;
        material.IsActive = false;
        material.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<List<PrintingMachinePriceDto>> GetPrintingMachinePricesAsync()
    {
        return await _db.PrintingMachineRates
            .AsNoTracking()
            .Where(m => m.IsActive)
            .OrderBy(m => m.DisplayOrder)
            .Select(m => new PrintingMachinePriceDto
            {
                Id = m.Id,
                MachineName = m.MachineName,
                RatePerPlate = m.PrintPerPlate,
                UpdatedAt = m.UpdatedAt
            })
            .ToListAsync();
    }

    public async Task<PrintingMachinePriceDto> UpdatePrintingMachinePriceAsync(
        int id,
        UpdatePrintingMachinePriceDto dto)
    {
        if (dto.RatePerPlate <= 0m)
            throw new ArgumentException("Rate per plate must be greater than zero.");

        var machine = await _db.PrintingMachineRates.FirstOrDefaultAsync(m => m.Id == id)
            ?? throw new KeyNotFoundException($"Printing machine with ID {id} not found.");

        machine.PrintPerPlate = Math.Round(dto.RatePerPlate, 2, MidpointRounding.AwayFromZero);
        machine.PrintPerSet = machine.PrintPerPlate * 4m;
        machine.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return new PrintingMachinePriceDto
        {
            Id = machine.Id,
            MachineName = machine.MachineName,
            RatePerPlate = machine.PrintPerPlate,
            UpdatedAt = machine.UpdatedAt
        };
    }

    public async Task<PrintingMachinePriceDto> CreatePrintingMachinePriceAsync(CreatePrintingMachinePriceDto dto)
    {
        var name = (dto.MachineName ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Printing machine name is required.");
        if (name.Length > 100)
            throw new ArgumentException("Printing machine name cannot exceed 100 characters.");
        if (dto.RatePerPlate <= 0m)
            throw new ArgumentException("Rate per plate must be greater than zero.");

        var existing = await _db.PrintingMachineRates.FirstOrDefaultAsync(m => m.MachineName.ToLower() == name.ToLower());
        if (existing != null)
        {
            if (existing.IsActive)
                throw new ArgumentException($"Printing machine '{name}' already exists.");
            existing.MachineName = name;
            existing.PrintPerPlate = Math.Round(dto.RatePerPlate, 2, MidpointRounding.AwayFromZero);
            existing.PrintPerSet = existing.PrintPerPlate * 4m;
            existing.IsActive = true;
            existing.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return MapPrintingMachinePrice(existing);
        }

        var nextOrder = (await _db.PrintingMachineRates.MaxAsync(m => (int?)m.DisplayOrder) ?? 0) + 1;
        var now = DateTime.UtcNow;
        var machine = new PrintingMachineRate
        {
            MachineName = name,
            PrintPerPlate = Math.Round(dto.RatePerPlate, 2, MidpointRounding.AwayFromZero),
            PrintPerSet = Math.Round(dto.RatePerPlate, 2, MidpointRounding.AwayFromZero) * 4m,
            PrintingPlate = 0m,
            PlatePerSet = 0m,
            DisplayOrder = nextOrder,
            IsActive = true,
            CreatedAt = now,
            UpdatedAt = now
        };
        _db.PrintingMachineRates.Add(machine);
        await _db.SaveChangesAsync();
        return MapPrintingMachinePrice(machine);
    }

    public async Task<bool> RemovePrintingMachinePriceAsync(int id)
    {
        var machine = await _db.PrintingMachineRates.FirstOrDefaultAsync(m => m.Id == id);
        if (machine == null) return false;
        machine.IsActive = false;
        machine.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return true;
    }

    private static ProductionProcessRateDto MapRateToDto(ProductionProcessRate rate) => new()
    {
        Id = rate.Id,
        Process = rate.Process,
        OptionKey = rate.OptionKey,
        OptionLabel = rate.OptionLabel,
        Price = rate.Price,
        Currency = rate.Currency,
        PricingUnit = rate.PricingUnit,
        MinimumCharge = rate.MinimumCharge,
        EffectiveDate = rate.EffectiveDate,
        RateSource = rate.RateSource,
        LastUpdated = rate.LastUpdated,
        IsActive = rate.IsActive,
        DisplayOrder = rate.DisplayOrder
    };

    private static PaperCardPriceDto MapPaperCardPrice(PrintingMaterial material) => new()
    {
        MaterialId = material.MaterialId,
        MaterialName = material.MaterialName,
        RatePerKg = material.DefaultRatePerKg ?? 0m,
        UpdatedAt = material.UpdatedAt
    };

    private static PrintingMachinePriceDto MapPrintingMachinePrice(PrintingMachineRate machine) => new()
    {
        Id = machine.Id,
        MachineName = machine.MachineName,
        RatePerPlate = machine.PrintPerPlate,
        UpdatedAt = machine.UpdatedAt
    };

    private static void ApplyDtoToEntity(SaveProductionJobSheetDto dto, ProductionJobSheet s)
    {
        s.JobCardNumber = dto.JobCardNumber.Trim();
        s.JobDate = dto.JobDate.HasValue
            ? DateTime.SpecifyKind(dto.JobDate.Value, DateTimeKind.Utc)
            : DateTime.UtcNow;
        s.CustomerName = dto.CustomerName.Trim();
        s.JobName = dto.JobName.Trim();
        s.Quantity = dto.Quantity;
        s.PaperSize = dto.PaperSize;
        s.PaperType = dto.PaperType;
        s.Gsm = dto.Gsm;

        s.PrintingSheetSize = dto.PrintingSheetSize;
        s.PrintingColors = dto.PrintingColors;
        s.PrintingSide = dto.PrintingSide;
        s.PrintingMethod = dto.PrintingMethod;
        s.PrintingMethodOther = dto.PrintingMethodOther;
        s.PrintingMachine = dto.PrintingMachine;
        s.PrintingOperator = dto.PrintingOperator;
        s.PrintingStartDate = dto.PrintingStartDate.HasValue
            ? DateTime.SpecifyKind(dto.PrintingStartDate.Value, DateTimeKind.Utc)
            : null;
        s.PrintingCompletionDate = dto.PrintingCompletionDate.HasValue
            ? DateTime.SpecifyKind(dto.PrintingCompletionDate.Value, DateTimeKind.Utc)
            : null;

        s.Lamination = dto.Lamination;
        s.LaminationOther = dto.LaminationOther;
        s.DieCutting = dto.DieCutting;
        s.Binding = dto.Binding;
        s.BindingOther = dto.BindingOther;
        s.UvCoating = dto.UvCoating;
        s.Packing = dto.Packing;
        s.PackingInstructions = dto.PackingInstructions;

        s.SpecialInstructions = dto.SpecialInstructions;
        s.ProductionSupervisor = dto.ProductionSupervisor;
        s.AuthorizedBy = dto.AuthorizedBy;
        if (dto.CostSnapshotJson != null)
        {
            s.CostSnapshotJson = dto.CostSnapshotJson;
        }
    }

    private static ProductionJobSheetDto MapToDto(ProductionJobSheet s) => new()
    {
        Id = s.Id,
        JobCardNumber = s.JobCardNumber,
        JobDate = s.JobDate,
        CustomerName = s.CustomerName,
        JobName = s.JobName,
        Quantity = s.Quantity,
        PaperSize = s.PaperSize,
        PaperType = s.PaperType,
        Gsm = s.Gsm,

        PrintingSheetSize = s.PrintingSheetSize,
        PrintingColors = s.PrintingColors,
        PrintingSide = s.PrintingSide,
        PrintingMethod = s.PrintingMethod,
        PrintingMethodOther = s.PrintingMethodOther,
        PrintingMachine = s.PrintingMachine,
        PrintingOperator = s.PrintingOperator,
        PrintingStartDate = s.PrintingStartDate,
        PrintingCompletionDate = s.PrintingCompletionDate,

        Lamination = s.Lamination,
        LaminationOther = s.LaminationOther,
        DieCutting = s.DieCutting,
        Binding = s.Binding,
        BindingOther = s.BindingOther,
        UvCoating = s.UvCoating,
        Packing = s.Packing,
        PackingInstructions = s.PackingInstructions,

        SpecialInstructions = s.SpecialInstructions,
        ProductionSupervisor = s.ProductionSupervisor,
        AuthorizedBy = s.AuthorizedBy,
        CostSnapshotJson = s.CostSnapshotJson,
        CreatedAt = s.CreatedAt,
        UpdatedAt = s.UpdatedAt
    };
}
