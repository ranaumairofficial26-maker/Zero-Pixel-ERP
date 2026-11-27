using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

public interface IProductionJobSheetService
{
    Task<IEnumerable<ProductionJobSheetDto>> GetAllAsync(string? search = null);
    Task<ProductionJobSheetDto?> GetByIdAsync(long id);
    Task<ProductionJobSheetDto> SaveAsync(SaveProductionJobSheetDto dto, long? id = null);
    Task<bool> DeleteAsync(long id);

    // Rate Master & Server-Side Cost Calculation
    Task SeedDefaultRatesAsync();
    Task<List<ProductionProcessRateDto>> GetProcessRatesAsync(bool activeOnly = true);
    Task<ProductionProcessRateDto> UpdateProcessRateAsync(long id, UpdateProductionProcessRateDto dto);
    Task<List<PaperCardPriceDto>> GetPaperCardPricesAsync();
    Task<PaperCardPriceDto> UpdatePaperCardPriceAsync(int materialId, UpdatePaperCardPriceDto dto);
    Task<List<PrintingMachinePriceDto>> GetPrintingMachinePricesAsync();
    Task<PrintingMachinePriceDto> UpdatePrintingMachinePriceAsync(int id, UpdatePrintingMachinePriceDto dto);
    Task<CalculateJobSheetCostResponseDto> CalculateJobCostAsync(CalculateJobSheetCostRequestDto request);
}
