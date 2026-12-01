using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZerpPixelsCRM.Api.DTOs;
using ZerpPixelsCRM.Api.Interfaces;
using ZerpPixelsCRM.Api.Security;

namespace ZerpPixelsCRM.Api.Controllers;

[ApiController]
[Authorize]
[RequireModule("production")]
[Route("api/production-job-sheets")]
public class ProductionJobSheetsController : ControllerBase
{
    private readonly IProductionJobSheetService _service;

    public ProductionJobSheetsController(IProductionJobSheetService service)
    {
        _service = service;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<ProductionJobSheetDto>>> GetAll([FromQuery] string? search)
    {
        var list = await _service.GetAllAsync(search);
        return Ok(list);
    }

    [HttpGet("rates")]
    public async Task<ActionResult<List<ProductionProcessRateDto>>> GetRates([FromQuery] bool includeInactive = false)
    {
        var rates = await _service.GetProcessRatesAsync(!includeInactive);
        return Ok(rates);
    }

    [Authorize]
    [HttpPut("rates/{id:long}")]
    public async Task<ActionResult<ProductionProcessRateDto>> UpdateRate(long id, [FromBody] UpdateProductionProcessRateDto dto)
    {
        try
        {
            var updated = await _service.UpdateProcessRateAsync(id, dto);
            return Ok(updated);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("die-block-making-rates")]
    public async Task<ActionResult<ProductionProcessRateDto>> CreateDieBlockMakingRate(
        [FromBody] CreateDieBlockMakingRateDto dto)
    {
        try
        {
            var created = await _service.CreateDieBlockMakingRateAsync(dto);
            return Ok(created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("die-block-making-rates/{id:long}")]
    public async Task<ActionResult> RemoveDieBlockMakingRate(long id)
    {
        try
        {
            return await _service.RemoveDieBlockMakingRateAsync(id)
                ? NoContent()
                : NotFound(new { message = $"Die & Block Making option with ID {id} not found." });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("binding-rates")]
    public async Task<ActionResult<ProductionProcessRateDto>> CreateBindingRate(
        [FromBody] CreateBindingRateDto dto)
    {
        try
        {
            var created = await _service.CreateBindingRateAsync(dto);
            return Ok(created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("binding-rates/{id:long}")]
    public async Task<ActionResult> RemoveBindingRate(long id)
    {
        try
        {
            return await _service.RemoveBindingRateAsync(id)
                ? NoContent()
                : NotFound(new { message = $"Binding/Finishing option with ID {id} not found." });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("paper-card-prices")]
    public async Task<ActionResult<List<PaperCardPriceDto>>> GetPaperCardPrices()
    {
        return Ok(await _service.GetPaperCardPricesAsync());
    }

    [HttpPut("paper-card-prices/{materialId:int}")]
    public async Task<ActionResult<PaperCardPriceDto>> UpdatePaperCardPrice(
        int materialId,
        [FromBody] UpdatePaperCardPriceDto dto)
    {
        try
        {
            return Ok(await _service.UpdatePaperCardPriceAsync(materialId, dto));
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("paper-card-prices")]
    public async Task<ActionResult<PaperCardPriceDto>> CreatePaperCardPrice([FromBody] CreatePaperCardPriceDto dto)
    {
        try
        {
            return Ok(await _service.CreatePaperCardPriceAsync(dto));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("paper-card-prices/{materialId:int}")]
    public async Task<ActionResult> RemovePaperCardPrice(int materialId)
    {
        try
        {
            return await _service.RemovePaperCardPriceAsync(materialId)
                ? NoContent()
                : NotFound(new { message = $"Paper or card option with ID {materialId} not found." });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("printing-machine-prices")]
    public async Task<ActionResult<List<PrintingMachinePriceDto>>> GetPrintingMachinePrices()
    {
        return Ok(await _service.GetPrintingMachinePricesAsync());
    }

    [HttpPut("printing-machine-prices/{id:int}")]
    public async Task<ActionResult<PrintingMachinePriceDto>> UpdatePrintingMachinePrice(
        int id,
        [FromBody] UpdatePrintingMachinePriceDto dto)
    {
        try
        {
            return Ok(await _service.UpdatePrintingMachinePriceAsync(id, dto));
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("printing-machine-prices")]
    public async Task<ActionResult<PrintingMachinePriceDto>> CreatePrintingMachinePrice(
        [FromBody] CreatePrintingMachinePriceDto dto)
    {
        try
        {
            return Ok(await _service.CreatePrintingMachinePriceAsync(dto));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("printing-machine-prices/{id:int}")]
    public async Task<ActionResult> RemovePrintingMachinePrice(int id)
    {
        try
        {
            return await _service.RemovePrintingMachinePriceAsync(id)
                ? NoContent()
                : NotFound(new { message = $"Printing machine with ID {id} not found." });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("calculate-cost")]
    public async Task<ActionResult<CalculateJobSheetCostResponseDto>> CalculateCost([FromBody] CalculateJobSheetCostRequestDto request)
    {
        var result = await _service.CalculateJobCostAsync(request);
        return Ok(result);
    }

    [HttpGet("{id:long}")]
    public async Task<ActionResult<ProductionJobSheetDto>> GetById(long id)
    {
        var sheet = await _service.GetByIdAsync(id);
        if (sheet == null)
            return NotFound(new { message = $"Production Job Sheet with ID {id} not found." });

        return Ok(sheet);
    }

    [HttpPost]
    public async Task<ActionResult<ProductionJobSheetDto>> Create([FromBody] SaveProductionJobSheetDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.JobCardNumber))
            return BadRequest(new { message = "Job Card Number is required." });

        if (string.IsNullOrWhiteSpace(dto.CustomerName))
            return BadRequest(new { message = "Customer Name is required." });

        if (string.IsNullOrWhiteSpace(dto.JobName))
            return BadRequest(new { message = "Job Name is required." });

        if (dto.Quantity <= 0)
            return BadRequest(new { message = "Quantity must be greater than zero." });

        try
        {
            var created = await _service.SaveAsync(dto);
            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPut("{id:long}")]
    public async Task<ActionResult<ProductionJobSheetDto>> Update(long id, [FromBody] SaveProductionJobSheetDto dto)
    {
        try
        {
            var updated = await _service.SaveAsync(dto, id);
            return Ok(updated);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("{id:long}")]
    public async Task<ActionResult> Delete(long id)
    {
        var success = await _service.DeleteAsync(id);
        if (!success)
            return NotFound(new { message = $"Production Job Sheet with ID {id} not found." });

        return NoContent();
    }
}
