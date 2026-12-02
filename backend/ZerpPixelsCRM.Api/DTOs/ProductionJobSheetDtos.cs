namespace ZerpPixelsCRM.Api.DTOs;

public class ProductionJobSheetDto
{
    public long Id { get; set; }
    public string JobCardNumber { get; set; } = string.Empty;
    public DateTime JobDate { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public string JobName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public string? PaperSize { get; set; }
    public string? PaperType { get; set; }
    public int? Gsm { get; set; }

    // Printing Details
    public string? PrintingSheetSize { get; set; }
    public string? PrintingColors { get; set; }
    public string? PrintingSide { get; set; }
    public string? PrintingMethod { get; set; }
    public string? PrintingMethodOther { get; set; }
    public string? PrintingMachine { get; set; }
    public string? PrintingOperator { get; set; }
    public DateTime? PrintingStartDate { get; set; }
    public DateTime? PrintingCompletionDate { get; set; }

    // Finishing Details
    public string? Lamination { get; set; }
    public string? LaminationOther { get; set; }
    public string? DieCutting { get; set; }
    public string? Binding { get; set; }
    public string? BindingOther { get; set; }
    public string? UvCoating { get; set; }
    public string? Packing { get; set; }
    public string? PackingInstructions { get; set; }

    // Special Instructions
    public string? SpecialInstructions { get; set; }

    // Approval
    public string? ProductionSupervisor { get; set; }
    public string? AuthorizedBy { get; set; }

    // Admin-only costing & extended specifications snapshot
    public string? CostSnapshotJson { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class SaveProductionJobSheetDto
{
    public string JobCardNumber { get; set; } = string.Empty;
    public DateTime? JobDate { get; set; }
    public string CustomerName { get; set; } = string.Empty;
    public string JobName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public string? PaperSize { get; set; }
    public string? PaperType { get; set; }
    public int? Gsm { get; set; }

    // Printing Details
    public string? PrintingSheetSize { get; set; }
    public string? PrintingColors { get; set; }
    public string? PrintingSide { get; set; }
    public string? PrintingMethod { get; set; }
    public string? PrintingMethodOther { get; set; }
    public string? PrintingMachine { get; set; }
    public string? PrintingOperator { get; set; }
    public DateTime? PrintingStartDate { get; set; }
    public DateTime? PrintingCompletionDate { get; set; }

    // Finishing Details
    public string? Lamination { get; set; }
    public string? LaminationOther { get; set; }
    public string? DieCutting { get; set; }
    public string? Binding { get; set; }
    public string? BindingOther { get; set; }
    public string? UvCoating { get; set; }
    public string? Packing { get; set; }
    public string? PackingInstructions { get; set; }

    // Special Instructions
    public string? SpecialInstructions { get; set; }

    // Approval
    public string? ProductionSupervisor { get; set; }
    public string? AuthorizedBy { get; set; }

    // Admin-only costing & extended specifications snapshot
    public string? CostSnapshotJson { get; set; }
}

public class ProductionProcessRateDto
{
    public long Id { get; set; }
    public string Process { get; set; } = string.Empty;
    public string OptionKey { get; set; } = string.Empty;
    public string OptionLabel { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public string Currency { get; set; } = "PKR";
    public string PricingUnit { get; set; } = string.Empty;
    public decimal MinimumCharge { get; set; }
    public DateTime EffectiveDate { get; set; }
    public string RateSource { get; set; } = string.Empty;
    public DateTime LastUpdated { get; set; }
    public bool IsActive { get; set; }
    public int DisplayOrder { get; set; }
}

public class UpdateProductionProcessRateDto
{
    public decimal Price { get; set; }
    public string? PricingUnit { get; set; }
    public decimal MinimumCharge { get; set; }
    public string? RateSource { get; set; }
    public bool IsActive { get; set; } = true;
}

public class CreateDieBlockMakingRateDto
{
    public string OptionLabel { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public string PricingUnit { get; set; } = "Job";
}

public class CreateBindingRateDto
{
    public string OptionLabel { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public string PricingUnit { get; set; } = "Book";
}

public class PaperCardPriceDto
{
    public int MaterialId { get; set; }
    public string MaterialName { get; set; } = string.Empty;
    public decimal RatePerKg { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class UpdatePaperCardPriceDto
{
    public decimal RatePerKg { get; set; }
}

public class CreatePaperCardPriceDto
{
    public string MaterialName { get; set; } = string.Empty;
    public decimal RatePerKg { get; set; }
}

public class PrintingMachinePriceDto
{
    public int Id { get; set; }
    public string MachineName { get; set; } = string.Empty;
    public decimal RatePerPlate { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class UpdatePrintingMachinePriceDto
{
    public decimal RatePerPlate { get; set; }
}

public class CreatePrintingMachinePriceDto
{
    public string MachineName { get; set; } = string.Empty;
    public decimal RatePerPlate { get; set; }
}

public class CalculateJobSheetCostRequestDto
{
    public int Quantity { get; set; }
    public string? PaperSize { get; set; }
    public string? PaperType { get; set; }
    public int? Gsm { get; set; }
    public decimal? WastagePercent { get; set; }

    // Printing Details
    public string? PrintingSheetSize { get; set; }
    public decimal? SheetLengthInches { get; set; }
    public decimal? SheetWidthInches { get; set; }
    public string? PrintingColors { get; set; }
    public string? PlateType { get; set; }
    public string? PrintingColorType { get; set; }
    public string? CustomInkNames { get; set; }
    public string? PrintingSide { get; set; }
    public string? PrintingMethod { get; set; }
    public string? PrintingMethodOther { get; set; }
    public decimal? CustomMethodRate { get; set; }
    public decimal? CustomMethodSetup { get; set; }
    public string? PrintingMachine { get; set; }
    public decimal? CustomMachinePrintRate { get; set; }
    public decimal? CustomMachinePlateRate { get; set; }
    public decimal? CustomMachineSetup { get; set; }
    public bool IncludeOperatorLabour { get; set; }
    public decimal? OperatorShifts { get; set; }
    public decimal? RushSurcharge { get; set; }

    // Finishing Details
    public string? Lamination { get; set; }
    public string? LaminationOther { get; set; }
    public string? LaminationSides { get; set; }
    public decimal? CustomLaminationRate { get; set; }

    public string? DieCutting { get; set; }
    public bool DieToolRequired { get; set; }
    public decimal? DieToolCost { get; set; }
    public int? DieCuttingQuantity { get; set; }
    public int? DieWastage { get; set; }
    public decimal? CustomDieRate { get; set; }

    public string? Binding { get; set; }
    public string? BindingOther { get; set; }
    public int? BindingQuantity { get; set; }
    public decimal? CustomBindingRate { get; set; }
    public decimal? BindingSetupCost { get; set; }

    public string? UvCoating { get; set; }
    public decimal? UvCoatedAreaSqFt { get; set; }
    public int? UvCoatedSides { get; set; }
    public decimal? UvSetupCharge { get; set; }
    public decimal? CustomUvRate { get; set; }

    public string? Packing { get; set; }
    public int? PackingUnitsCount { get; set; }
    public decimal? CustomPackingRate { get; set; }
    public decimal? DeliveryCharges { get; set; }

    // Margin & Pricing
    public decimal OverheadAmount { get; set; }
    public decimal ProfitPercent { get; set; }
    public decimal TaxPercent { get; set; }
    public decimal DiscountAmount { get; set; }
}

public class CalculatedStageResultDto
{
    public string Key { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Detail { get; set; } = string.Empty;
    public decimal AutoCost { get; set; }
}

public class CalculateJobSheetCostResponseDto
{
    public int RequiredPlates { get; set; }
    public decimal SheetAreaSqFt { get; set; }
    public List<CalculatedStageResultDto> Stages { get; set; } = new();
    public decimal TotalProductionCost { get; set; }
    public decimal CostPerPiece { get; set; }
    public decimal ProfitAmount { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal EstimatedSellingPrice { get; set; }
    public decimal SellingPricePerPiece { get; set; }
}
