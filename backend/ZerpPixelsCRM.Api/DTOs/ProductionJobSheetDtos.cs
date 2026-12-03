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
